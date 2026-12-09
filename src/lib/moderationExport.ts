import { buildCsv } from "@/lib/eventRegistrationCsv";

/** One report as the export sees it — already resolved to human text, never ids. */
export interface ModerationExportRow {
  type: string;
  status: string;
  reason: string;
  description?: string | null;
  reportedBy: string;
  target: string;
  reportedAt: string;
}

export interface ModerationExportHeaders {
  type: string;
  status: string;
  reason: string;
  description: string;
  reportedBy: string;
  target: string;
  reportedAt: string;
}

/**
 * CSV (BOM + CRLF) of the selected reports. Cells and headers go through
 * `buildCsv`, which prefixes `'` to anything starting with = + - @ tab or CR so
 * a reporter's text cannot run as a spreadsheet formula. Only the fields listed
 * here are ever written, so no id can leak into the file.
 */
export function buildModerationCsv(rows: ModerationExportRow[], h: ModerationExportHeaders): string {
  return buildCsv(
    [h.type, h.status, h.reason, h.description, h.reportedBy, h.target, h.reportedAt],
    rows.map((r) => [r.type, r.status, r.reason, r.description ?? "", r.reportedBy, r.target, r.reportedAt]),
  );
}

export function moderationExportFilename(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `moderation-reports-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.csv`;
}
