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
