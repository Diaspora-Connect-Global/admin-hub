import { looksLikeId } from "@/lib/userLabel";

const UUID_ANYWHERE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/**
 * PRODUCT RULE: ids are never shown. Replaces every uuid inside `text` with the
 * translated "linked record" label; a value that is only an id fragment is
 * replaced whole.
 */
export function maskIds(text: string, linkedRecord: string): string {
  if (looksLikeId(text)) return linkedRecord;
  return text.replace(UUID_ANYWHERE, linkedRecord);
}

export interface ArgRow {
  key: string;
  value: string;
}

function scalar(value: unknown, linkedRecord: string): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return maskIds(value, linkedRecord);
  return String(value);
}

function flatten(value: unknown, path: string, linkedRecord: string, out: ArgRow[]): void {
  if (Array.isArray(value)) {
    if (value.length === 0) out.push({ key: path, value: "[]" });
    value.forEach((v, i) => flatten(v, `${path}[${i}]`, linkedRecord, out));
  } else if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0 && path) out.push({ key: path, value: "{}" });
    for (const [k, v] of entries) {
      flatten(v, path ? `${path}.${maskIds(k, linkedRecord)}` : maskIds(k, linkedRecord), linkedRecord, out);
    }
  } else {
    out.push({ key: path || "—", value: scalar(value, linkedRecord) });
  }
}

/** The sanitised arguments as a flat, readable key/value list with every uuid masked. */
export function argsToRows(argsJson: string | null | undefined, linkedRecord: string): ArgRow[] {
  if (!argsJson || !argsJson.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(argsJson);
  } catch {
    return [{ key: "—", value: maskIds(argsJson, linkedRecord) }];
  }
  const rows: ArgRow[] = [];
  flatten(parsed, "", linkedRecord, rows);
  return rows;
}

export function formatActivityTime(iso: string, locale: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString(locale, { dateStyle: "medium", timeStyle: "medium" });
}

export interface ClientSummary {
  route: string;
  visibleMs: number | null;
  totalMs: number | null;
}

const asMs = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

/** Route + timings of a browser page view (operationType CLIENT), read from the sanitised args. */
export function clientSummary(argsJson: string | null | undefined, linkedRecord: string): ClientSummary {
  let a: Record<string, unknown> = {};
  try {
    const p = JSON.parse(argsJson || "{}");
    if (p && typeof p === "object") a = p as Record<string, unknown>;
  } catch {
    /* fall through to the empty summary */
  }
  const route = typeof a.route === "string" ? maskIds(a.route, linkedRecord) : "";
  return { route, visibleMs: asMs(a.visibleMs), totalMs: asMs(a.totalMs) };
}

type Tr = (key: string, opts?: Record<string, unknown>) => string;

/** "45 s", "2 min 14 s", "1 h 05 min". */
export function formatDuration(ms: number | null, t: Tr): string {
  if (ms === null) return "—";
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return t("activity.duration.hm", { h, m: String(m).padStart(2, "0") });
  if (m > 0) return t("activity.duration.ms", { m, s });
  return t("activity.duration.s", { s });
}

const KNOWN_APPS = new Set(["WEB", "ADMIN_HUB", "COMMUNITY_HUB", "ASSOCIATION_HUB", "UNKNOWN"]);

/** The app a request came from, as a translated name ("Web app"), never the raw code. */
export function appLabel(clientApp: string | null | undefined, t: Tr): string {
  if (!clientApp) return "—";
  return KNOWN_APPS.has(clientApp) ? t(`activity.app.${clientApp}`) : humanizeCode(clientApp);
}

/** An UPPER_SNAKE code ("SERVICE_REQUEST") read as words ("Service request"); anything else unchanged. */
export function humanizeCode(code: string): string {
  if (!/^[A-Z][A-Z0-9_]*$/.test(code)) return code;
  const words = code.toLowerCase().replace(/_+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
