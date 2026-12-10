/**
 * Turns a pathname into the route PATTERN the activity log stores.
 *
 * Pure, no React. The route table below mirrors this console's react-router routes (src/App.tsx).
 * The pattern never carries personal data: query string and hash are dropped, uuid segments become
 * `[id]`, numeric segments `[n]`, and any other dynamic segment is replaced by the NAME of the
 * route's parameter (`/groups/[groupId]`), never its value. Anything that is not a known route
 * (404s, redirects, typos) returns null and is not tracked.
 */
export interface RoutePattern {
  route: string;
  /** uuids that were in the path, in order, at most MAX_ENTITY_IDS. */
  entityIds: string[];
}

export const MAX_ENTITY_IDS = 5;
const MAX_ROUTE_LENGTH = 200;
const ROUTE_RE = /^\/[A-Za-z0-9_\-[\]/.@]*$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC_RE = /^[0-9]+$/;

/** Every route this console serves; `[name]` is a dynamic segment. Keep in step with App.tsx. */
export const APP_ROUTE_PATTERNS: readonly string[] = [
  '/',
  '/login',
  '/profile',
  '/set-password',
  '/reset',
  '/reset-password',
  '/communities',
  '/communities/[id]',
  '/events',
  '/opportunities',
  '/associations',
  '/associations/[id]',
  '/community-applications',
  '/community-applications/[reference]',
  '/users',
  '/users/[id]',
  '/deletion-requests',
  '/kyc',
  '/chats',
  '/escrow',
  '/wallet',
  '/payouts',
  '/disputes',
  '/reports',
  '/settings',
  '/settings/ai',
  '/settings/otp',
  '/settings/categories',
  '/notifications',
  '/audit',
  '/activity-log',
  '/support',
  '/support/case-types',
  '/moderation',
  '/moderation/posts',
  '/circles',
  '/circles/plans',
  '/circles/[id]',
  '/tasks',
  '/vendors',
  '/vendors/verification',
  '/vendors/offering-changes',
  '/roles',
  '/health',
];

const PATTERNS: string[][] = APP_ROUTE_PATTERNS.filter((p) => p !== '/').map((p) => p.slice(1).split('/'));

function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

export function routePattern(pathnameOrUrl: string): RoutePattern | null {
  if (typeof pathnameOrUrl !== 'string' || pathnameOrUrl[0] !== '/' || pathnameOrUrl[1] === '/') return null;
  const pathname = pathnameOrUrl.split(/[?#]/, 1)[0];
  const segments = pathname.split('/').slice(1);
  if (segments.length > 1 && segments[segments.length - 1] === '') segments.pop(); // one trailing slash
  if (segments.some((s, i) => s === '' && !(i === 0 && segments.length === 1))) return null; // `//`
  if (segments.length === 1 && segments[0] === '') return { route: '/', entityIds: [] };

  const decoded: string[] = [];
  for (const s of segments) {
    const d = decode(s);
    if (d === null || d === '') return null;
    decoded.push(d);
  }

  // Most specific wins: `/circles/plans` is static, `/circles/[id]` is not.
  let match: string[] | undefined;
  let best = -1;
  for (const p of PATTERNS) {
    if (p.length !== decoded.length) continue;
    let statics = 0;
    let fits = true;
    for (let i = 0; i < p.length && fits; i++) {
      if (p[i].startsWith('[')) continue;
      if (p[i] === decoded[i]) statics++;
      else fits = false;
    }
    if (fits && statics > best) {
      best = statics;
      match = p;
    }
  }
  if (!match) return null;

  const entityIds: string[] = [];
  const out = match.map((want, i) => {
    if (!want.startsWith('[')) return want;
    const value = decoded[i];
    if (UUID_RE.test(value)) {
      if (entityIds.length < MAX_ENTITY_IDS) entityIds.push(value.toLowerCase());
      return '[id]';
    }
    if (NUMERIC_RE.test(value)) return '[n]';
    return want; // the route's own parameter name, never the value
  });

  const route = `/${out.join('/')}`;
  if (route.length > MAX_ROUTE_LENGTH || !ROUTE_RE.test(route)) return null;
  return { route, entityIds };
}
