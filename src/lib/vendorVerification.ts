import type {
  VendorDocumentStatus,
  VendorDocumentType,
  VendorOffering,
  VendorVerificationStatus,
} from "@/services/networks/graphql/vendor/verification";

export const VERIFICATION_FILTERS: VendorVerificationStatus[] = [
  "IN_REVIEW",
  "ACTION_NEEDED",
  "IN_PROGRESS",
  "VERIFIED",
  "NOT_STARTED",
];

export const DOCUMENT_TYPES: VendorDocumentType[] = ["GOVERNMENT_ID", "PROOF_OF_ADDRESS", "BUSINESS_REGISTRATION", "TAX_ID"];

/** A signed document link lasts 5 minutes: older data is refetched before opening. */
export const VIEW_URL_MAX_AGE_MS = 4 * 60 * 1000;

export const REJECT_REASON_MIN = 5;
export const REJECT_REASON_MAX = 500;

type Variant = "pending" | "active" | "error" | "warning" | "inactive" | "info";

export function verificationStatusVariant(status: VendorVerificationStatus): Variant {
  switch (status) {
    case "VERIFIED":
      return "active";
    case "IN_REVIEW":
      return "pending";
    case "ACTION_NEEDED":
      return "error";
    case "IN_PROGRESS":
      return "info";
    default:
      return "inactive";
  }
}

export function documentStatusVariant(status: VendorDocumentStatus): Variant {
  switch (status) {
    case "APPROVED":
      return "active";
    case "IN_REVIEW":
      return "pending";
    case "REJECTED":
      return "error";
    default:
      return "inactive";
  }
}

export function offeringKey(offering: VendorOffering): string {
  return `vendorReview.offering.${offering}`;
}

/** The server's own sentence for a failed action, or "" when there is none. */
export function serverErrorMessage(err: unknown): string {
  const e = err as {
    message?: string;
    errors?: ReadonlyArray<{ message?: string }>;
  } | null;
  const first = e?.errors?.[0]?.message;
  const raw = first || e?.message || "";
  // CombinedGraphQLErrors joins messages; strip a leading "operation:" label if one was added.
  return raw.trim();
}

export function formatBytes(bytes: number | null | undefined, locale: string): string {
  if (bytes == null || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  if (bytes < 1024 * 1024) return `${nf.format(bytes / 1024)} KB`;
  return `${nf.format(bytes / (1024 * 1024))} MB`;
}

export function formatRelative(iso: string | null | undefined, locale: string, now = Date.now()): string {
  if (!iso) return "—";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "—";
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const diffSec = Math.round((then - now) / 1000);
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, secs] of steps) {
    if (Math.abs(diffSec) >= secs) return rtf.format(Math.round(diffSec / secs), unit);
  }
  return rtf.format(0, "minute");
}

export function formatDateTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
}
