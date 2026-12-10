/**
 * Page-view tracker: which pages a person opens and how long they stay.
 *
 * No React, nothing on the render path. One PAGE_VIEW per visit, timed with the Page Visibility
 * API (visibleMs = visible time only, totalMs = wall time). A visit is finalised on route change,
 * when the tab becomes hidden and on pagehide; becoming visible again on the same page starts a new
 * segment with `resumed: true`. Events are queued (max 200, oldest dropped) and sent to the
 * gateway's `recordClientActivity` in batches of at most 50, every 30 s and on every finalise.
 * Any failure of a normal send (network, HTTP, GraphQL error, `accepted: false`) stops the tracker for
 * the rest of the session, silently. It never throws. Sends made while the page is being hidden or
 * unloaded use `keepalive` so they outlive the page; browsers may refuse a keepalive request that
 * needs a CORS preflight (ours do: authorization header), so a NETWORK failure there only drops that
 * batch and never stops the tracker. A server answer (HTTP error, GraphQL error, not accepted) still does.
 *
 * Plain TypeScript with injected environment so it can run under node in the check script.
 */
import { routePattern } from './routePattern';

export interface ActivityEvent {
  kind: 'PAGE_VIEW';
  route: string;
  entityIds?: string[];
  referrerRoute: string | null;
  startedAt: string;
  visibleMs: number;
  totalMs: number;
  resumed: boolean;
}

export interface TrackerEnv {
  endpoint: string;
  /** Called at send time so a sign-in/sign-out is picked up. Return only headers to add. */
  getHeaders: () => Record<string, string>;
  now: () => number;
  isVisible: () => boolean;
  fetch: (url: string, init: RequestInit) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
  debug?: (message: string) => void;
}

export const MAX_QUEUE = 200;
export const MAX_BATCH = 50;
export const FLUSH_INTERVAL_MS = 30_000;
export const MAX_BODY_BYTES = 60_000;
export const MAX_MS = 43_200_000; // 12 h, the contract's ceiling

const MUTATION =
  'mutation RecordClientActivity($events:[ClientActivityEventInput!]!){recordClientActivity(events:$events){accepted}}';

interface Visit {
  key: string;
  route: string;
  entityIds: string[];
  referrerRoute: string | null;
  startedAt: number;
  visibleMs: number;
  visibleSince: number | null;
  resumed: boolean;
}

export interface Tracker {
  /** The pathname changed (or first load). Untracked paths finalise the visit and start nothing. */
  navigate(pathname: string): void;
  visibilityChanged(): void;
  pageHide(): void;
  flush(): void;
  stop(): void;
  isStopped(): boolean;
  queued(): number;
}

export function createTracker(env: TrackerEnv): Tracker {
  let stopped = false;
  let current: Visit | null = null;
  let resumable: Visit | null = null; // the visit to resume when the tab becomes visible again
  let lastRoute: string | null = null;
  let queue: ActivityEvent[] = [];
  let timer: unknown = null;

  const stop = () => {
    stopped = true;
    queue = [];
    current = null;
    resumable = null;
    if (timer !== null) env.clearInterval(timer);
    timer = null;
  };

  const finalise = () => {
    const v = current;
    if (!v) return;
    current = null;
    const t = env.now();
    const visibleMs = Math.min(MAX_MS, Math.max(0, v.visibleMs + (v.visibleSince === null ? 0 : t - v.visibleSince)));
    const totalMs = Math.min(MAX_MS, Math.max(visibleMs, t - v.startedAt));
    v.visibleMs = visibleMs;
    if (visibleMs === 0) return; // never on screen: not a view
    const ev: ActivityEvent = {
      kind: 'PAGE_VIEW',
      route: v.route,
      referrerRoute: v.referrerRoute,
      startedAt: new Date(v.startedAt).toISOString(),
      visibleMs: Math.round(visibleMs),
      totalMs: Math.round(totalMs),
      resumed: v.resumed,
    };
    if (v.entityIds.length) ev.entityIds = v.entityIds;
    queue.push(ev);
    if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
  };

  const send = (batch: ActivityEvent[], unloading: boolean) => {
    let body = JSON.stringify({ query: MUTATION, variables: { events: batch } });
    while (body.length > MAX_BODY_BYTES && batch.length > 1) {
      queue.unshift(...batch.splice(Math.ceil(batch.length / 2)));
      body = JSON.stringify({ query: MUTATION, variables: { events: batch } });
    }
    const fail = (why: string) => {
      env.debug?.(`activity tracker stopped: ${why}`);
      stop();
    };
    try {
      env
        .fetch(env.endpoint, {
          method: 'POST',
          keepalive: unloading,
          credentials: 'include',
          headers: { 'content-type': 'application/json', ...env.getHeaders() },
          body,
        })
        .then(async (res) => {
          if (!res.ok) return fail('http');
          const json = (await res.json()) as {
            errors?: unknown[];
            data?: { recordClientActivity?: { accepted?: boolean } };
          };
          if (json.errors?.length) return fail('graphql');
          if (json.data?.recordClientActivity?.accepted !== true) return fail('not accepted');
        })
        .catch(() => (unloading ? env.debug?.('activity batch dropped while unloading') : fail('network')));
    } catch {
      fail('sync');
    }
  };

  const flush = (unloading = false) => {
    if (stopped) return;
    while (queue.length > 0 && !stopped) send(queue.splice(0, MAX_BATCH), unloading);
  };

  const ensureTimer = () => {
    if (timer === null && !stopped) timer = env.setInterval(() => flush(), FLUSH_INTERVAL_MS);
  };

  const begin = (key: string, route: string, entityIds: string[], referrer: string | null, resumed: boolean) => {
    const visible = env.isVisible();
    const t = env.now();
    current = {
      key,
      route,
      entityIds,
      referrerRoute: referrer,
      startedAt: t,
      visibleMs: 0,
      visibleSince: visible ? t : null,
      resumed,
    };
    resumable = null;
  };

  const guard = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A) => {
    if (stopped) return;
    try {
      fn(...a);
    } catch {
      stop();
    }
  };

  return {
    navigate: guard((pathname: string) => {
      if (current && current.key === pathname) return;
      if (!current && resumable && resumable.key === pathname) return; // hidden on this page already
      const prior = current ?? resumable;
      finalise();
      const parsed = routePattern(pathname);
      if (!parsed) {
        current = null;
        resumable = null;
        flush();
        return;
      }
      const referrer = prior ? prior.route : lastRoute;
      lastRoute = parsed.route;
      begin(pathname, parsed.route, parsed.entityIds, referrer, false);
      if (!env.isVisible()) {
        // Opened in the background: wait for it to be seen; nothing runs meanwhile.
        resumable = current;
        current = null;
      }
      ensureTimer();
      flush();
    }),
    visibilityChanged: guard(() => {
      if (env.isVisible()) {
        const r = resumable;
        if (!r) {
          if (current && current.visibleSince === null) current.visibleSince = env.now();
          return;
        }
        begin(r.key, r.route, r.entityIds, r.referrerRoute, r.visibleMs > 0 || r.resumed);
      } else if (current) {
        const v = current;
        finalise();
        resumable = v;
        flush(true);
      }
    }),
    pageHide: guard(() => {
      if (current) {
        const v = current;
        finalise();
        resumable = v;
      }
      flush(true);
    }),
    flush: guard(() => flush()),
    stop,
    isStopped: () => stopped,
    queued: () => queue.length,
  };
}

/* ------------------------------------------------------------------ */
/* Browser wiring: one singleton per page load. */
/* ------------------------------------------------------------------ */
let singleton: Tracker | null = null;

export function startActivityTracker(opts: {
  endpoint: string;
  getHeaders: () => Record<string, string>;
}): Tracker | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  if (singleton) return singleton;
  const tracker = createTracker({
    endpoint: opts.endpoint,
    getHeaders: opts.getHeaders,
    now: () => Date.now(),
    isVisible: () => document.visibilityState === 'visible',
    fetch: (url, init) => window.fetch(url, init),
    setInterval: (fn, ms) => window.setInterval(fn, ms),
    clearInterval: (h) => window.clearInterval(h as number),
  });
  const onVisibility = () => tracker.visibilityChanged();
  const onHide = () => tracker.pageHide();
  document.addEventListener('visibilitychange', onVisibility, { passive: true });
  window.addEventListener('pagehide', onHide, { passive: true });
  singleton = tracker;
  return tracker;
}
