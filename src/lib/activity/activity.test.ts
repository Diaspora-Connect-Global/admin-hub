import { describe, expect, it } from "vitest";
import { routePattern, APP_ROUTE_PATTERNS } from "./routePattern";
import * as T from "./tracker";

const U1 = "3f2b8c1e-5a4d-4e7b-9c1a-0d2e4f6a8b1c";
const U2 = "11111111-2222-4333-8444-555555555555";

type Case = [input: string, route: string | null, entityIds?: string[]];

const CASES: Case[] = [
  ["/", "/"],
  ["/login", "/login"],
  ["/users", "/users"],
  [`/users/${U1}`, "/users/[id]", [U1]],
  [`/users/${U1.toUpperCase()}`, "/users/[id]", [U1]],
  ["/users/not-a-uuid", "/users/[id]"],
  ["/users/123", "/users/[n]"],
  ["/communities", "/communities"],
  [`/communities/${U1}`, "/communities/[id]", [U1]],
  [`/associations/${U2}`, "/associations/[id]", [U2]],
  ["/community-applications/DP-2026-0042", "/community-applications/[reference]"],
  [`/circles/${U1}`, "/circles/[id]", [U1]],
  ["/circles/plans", "/circles/plans"],
  ["/settings/otp", "/settings/otp"],
  ["/vendors/verification", "/vendors/verification"],
  ["/vendors/offering-changes", "/vendors/offering-changes"],
  ["/activity-log?actor=jane%40x.com", "/activity-log"],
  ["/moderation/posts", "/moderation/posts"],
  ["/orders", null],
  // shared rules
  ["/login?expired=1&redirect=%2Fusers", "/login"],
  ["/set-password?token=abc.def.ghi&email=a@b.com", "/set-password"],
  ["/reset-password?token=secret", "/reset-password"],
  ["/settings/", "/settings"],
  ["/settings#section", "/settings"],
  ["/nope", null],
  ["/nope/deeper/path", null],
  ["//evil.com", null],
  ["https://x.y/settings", null],
  ["/settings//x", null],
  ["/%E0%A4%A", null],
  ["", null],
];

describe("routePattern", () => {
  it.each(CASES)("%s", (input, route, entityIds) => {
    const r = routePattern(input);
    expect(r ? r.route : null).toBe(route);
    if (r) {
      expect(r.route).toMatch(/^\/[A-Za-z0-9_\-[\]/.@]*$/);
      expect(r.route.length).toBeLessThanOrEqual(200);
      expect(r.entityIds).toEqual(entityIds ?? []);
    }
  });

  it("covers at least 15 real routes", () => {
    expect(APP_ROUTE_PATTERNS.length).toBeGreaterThanOrEqual(15);
    for (const p of APP_ROUTE_PATTERNS) {
      const sample = p.replace(/\[[^\]]+\]/g, U1);
      expect(routePattern(sample)?.route, p).toBeDefined();
    }
  });

  it("no personal data survives a non-uuid dynamic segment, a query or a hash", () => {
    const dynamic = APP_ROUTE_PATTERNS.filter((p) => p.includes("["));
    for (const p of dynamic) {
      const r = routePattern(p.replace(/\[[^\]]+\]/g, "jane.doe@example.com") + "?q=jane&email=jane@x.com#jane");
      expect(r?.route ?? "").not.toMatch(/jane|example|@x/);
      expect(r?.entityIds ?? []).toEqual([]);
    }
  });
});

/* ---------------------------- tracker ---------------------------- */
type Res = { ok: boolean; json: () => Promise<unknown> };
type Call = { url: string; init: RequestInit; body: { query: string; variables: { events: Ev[] } } };
type Ev = {
  route: string;
  visibleMs: number;
  totalMs: number;
  resumed: boolean;
  referrerRoute: string | null;
  entityIds?: string[];
};

const accepted = async (): Promise<Res> => ({ ok: true, json: async () => ({ data: { recordClientActivity: { accepted: true } } }) });

function makeEnv(overrides: Partial<T.TrackerEnv> = {}) {
  const st = { t: 1_700_000_000_000, visible: true, calls: [] as Call[], timers: [] as (() => void)[], cleared: 0 };
  let respond: () => Promise<Res> = accepted;
  const e: T.TrackerEnv = {
    endpoint: "https://api.test/graphql",
    getHeaders: () => ({ Authorization: "Bearer tok" }),
    now: () => st.t,
    isVisible: () => st.visible,
    fetch: (url, init) => {
      st.calls.push({ url, init, body: JSON.parse(String(init.body)) });
      return respond();
    },
    setInterval: (fn) => {
      st.timers.push(fn);
      return st.timers.length;
    },
    clearInterval: () => {
      st.cleared++;
    },
    ...overrides,
  };
  return { st, e, setRespond: (r: () => Promise<Res>) => (respond = r) };
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const evs = (c: Call) => c.body.variables.events;
const headersOf = (c: Call) => c.init.headers as Record<string, string>;

describe("tracker", () => {
  it("one visit: visible vs wall time, referrer, resumed segment, keepalive only while hiding", () => {
    const { st, e } = makeEnv();
    const tr = T.createTracker(e);
    tr.navigate("/users");
    st.t += 10_000;
    st.visible = false;
    tr.visibilityChanged();
    st.t += 60_000; // hidden 60 s
    st.visible = true;
    tr.visibilityChanged();
    st.t += 5_000;
    tr.navigate("/settings");
    const all = st.calls.flatMap(evs);
    expect(all).toHaveLength(2);
    expect([all[0].route, all[0].visibleMs, all[0].totalMs, all[0].resumed, all[0].referrerRoute]).toEqual([
      "/users", 10_000, 10_000, false, null,
    ]);
    expect([all[1].route, all[1].visibleMs, all[1].resumed]).toEqual(["/users", 5_000, true]);
    st.t += 3_000;
    tr.pageHide();
    const last = st.calls.flatMap(evs).at(-1)!;
    expect([last.route, last.referrerRoute, last.visibleMs]).toEqual(["/settings", "/users", 3_000]);
    expect(st.calls[0].init.keepalive).toBe(true); // sent while hiding
    expect(st.calls[1].init.keepalive).toBe(false); // sent on a route change
    expect(headersOf(st.calls[0]).Authorization).toBe("Bearer tok");
    expect(st.calls[0].url).toBe("https://api.test/graphql");
    expect(st.calls[0].body.query).toMatch(/recordClientActivity/);
  });

  it("totalMs counts hidden time, visibleMs does not", () => {
    const { st, e } = makeEnv();
    const tr = T.createTracker(e);
    tr.navigate("/users");
    st.t += 4_000;
    st.visible = false;
    tr.visibilityChanged();
    st.t += 6_000;
    tr.navigate("/settings"); // while hidden: the first segment was already finalised
    const [a] = st.calls.flatMap(evs);
    expect([a.visibleMs, a.totalMs]).toEqual([4_000, 4_000]);
  });

  it("same pathname does not start a new visit; an untracked route ends one", () => {
    const { st, e } = makeEnv();
    const tr = T.createTracker(e);
    tr.navigate("/users");
    st.t += 1000;
    tr.navigate("/users");
    expect(st.calls).toHaveLength(0);
    tr.navigate("/not-a-route");
    expect(st.calls.flatMap(evs)).toHaveLength(1);
    st.t += 1000;
    tr.pageHide();
    expect(st.calls.flatMap(evs)).toHaveLength(1);
  });

  it("opened in a background tab: no view until seen", () => {
    const { st, e } = makeEnv();
    st.visible = false;
    const tr = T.createTracker(e);
    tr.navigate("/users");
    st.t += 50_000;
    tr.pageHide();
    expect(st.calls).toHaveLength(0);
    st.visible = true;
    tr.visibilityChanged();
    st.t += 2_000;
    tr.pageHide();
    const ev = st.calls.flatMap(evs);
    expect(ev).toHaveLength(1);
    expect([ev[0].visibleMs, ev[0].resumed]).toEqual([2_000, false]);
  });

  it("clamps to 12 h", () => {
    const { st, e } = makeEnv();
    const tr = T.createTracker(e);
    tr.navigate("/users");
    st.t += 50 * 3600_000;
    tr.pageHide();
    const ev = st.calls.flatMap(evs)[0];
    expect([ev.visibleMs, ev.totalMs]).toEqual([43_200_000, 43_200_000]);
  });

  it("batches are at most 50 events and under 60 KB; a periodic flush timer is armed once", () => {
    const { st, e } = makeEnv({ fetch: (u, i) => { st.calls.push({ url: u, init: i, body: JSON.parse(String(i.body)) }); return new Promise(() => {}); } });
    const tr = T.createTracker(e);
    for (let i = 0; i < 120; i++) {
      tr.navigate(i % 2 ? "/users" : "/settings");
      st.t += 1000;
    }
    tr.pageHide();
    expect(st.calls.length).toBeGreaterThan(0);
    expect(st.calls.every((c) => evs(c).length <= T.MAX_BATCH)).toBe(true);
    expect(st.calls.every((c) => String(c.init.body).length <= T.MAX_BODY_BYTES)).toBe(true);
    expect(st.timers).toHaveLength(1);
  });

  it.each([
    ["http 500", async () => ({ ok: false, json: async () => ({}) })],
    ["graphql errors", async () => ({ ok: true, json: async () => ({ errors: [{ message: "x" }] }) })],
    ["accepted false", async () => ({ ok: true, json: async () => ({ data: { recordClientActivity: { accepted: false } } }) })],
    ["network error", async (): Promise<Res> => { throw new Error("offline"); }],
    ["bad json", async () => ({ ok: true, json: async (): Promise<unknown> => { throw new Error("json"); } })],
  ] as [string, () => Promise<Res>][])("stops silently on %s", async (_name, resp) => {
    const { st, e, setRespond } = makeEnv();
    setRespond(resp);
    const tr = T.createTracker(e);
    tr.navigate("/users");
    st.t += 1000;
    tr.navigate("/settings");
    await tick();
    await tick();
    expect(tr.isStopped()).toBe(true);
    expect(st.cleared).toBeGreaterThanOrEqual(1);
    const before = st.calls.length;
    st.t += 1000;
    tr.navigate("/users");
    tr.pageHide();
    tr.visibilityChanged();
    await tick();
    expect(st.calls.length).toBe(before); // no retry after stop
    expect(tr.queued()).toBe(0);
  });

  it("a synchronous fetch throw stops the tracker without throwing out", () => {
    const { st, e } = makeEnv();
    const tr = T.createTracker({ ...e, fetch: () => { throw new Error("x"); } });
    tr.navigate("/users");
    st.t += 1000;
    expect(() => tr.navigate("/settings")).not.toThrow();
    expect(tr.isStopped()).toBe(true);
  });

  it("a network failure while hiding drops that batch but does not stop the tracker", async () => {
    const { st, e, setRespond } = makeEnv();
    const tr = T.createTracker(e);
    setRespond(async (): Promise<Res> => { throw new Error("keepalive refused"); });
    tr.navigate("/users");
    st.t += 1000;
    st.visible = false;
    tr.visibilityChanged();
    await tick();
    await tick();
    expect(tr.isStopped()).toBe(false);
    setRespond(accepted);
    st.visible = true;
    tr.visibilityChanged();
    st.t += 2000;
    tr.navigate("/settings");
    await tick();
    expect(tr.isStopped()).toBe(false);
    expect(st.calls.at(-1)!.init.keepalive).toBe(false);
    expect(evs(st.calls.at(-1)!)[0].resumed).toBe(true);
  });

  it("signed out: no Authorization header is sent", () => {
    const { st, e } = makeEnv({ getHeaders: () => ({}) });
    const tr = T.createTracker(e);
    tr.navigate("/users");
    st.t += 500;
    tr.pageHide();
    expect(headersOf(st.calls[0]).Authorization).toBeUndefined();
  });

  it("uuid in the path is sent as an entity id, never in the route", () => {
    const { st, e } = makeEnv();
    const tr = T.createTracker(e);
    tr.navigate(`/users/${U1}`);
    st.t += 500;
    tr.pageHide();
    const ev = st.calls.flatMap(evs)[0];
    expect(ev.entityIds).toEqual([U1]);
    expect(ev.route).not.toContain(U1);
  });
});
