import type { TFunction } from "i18next";
import { taskErrorCode } from "@/lib/adminTasks";

export type OrgKind = "COMMUNITY" | "ASSOCIATION";
export const ORG_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "CHANGES_REQUESTED",
  "APPROVED",
  "REJECTED",
  "WITHDRAWN",
  "SPAM",
] as const;
export type OrgApplicationStatus = (typeof ORG_STATUSES)[number];

/** Statuses the review queue shows by default (contract v2: every open status; applying requires an account). */
export const QUEUE_DEFAULT_STATUSES: OrgApplicationStatus[] = ["SUBMITTED", "UNDER_REVIEW", "CHANGES_REQUESTED"];

export interface OrgDocument {
  documentRef: string;
  docType: string;
  filename: string;
  mime: string;
  sizeBytes: number;
  uploadedAt: string;
  viewUrl: string;
}

export interface OrgCreatedEntity {
  kind: OrgKind;
  id: string;
  name: string;
}

export interface OrgApplicationChecks {
  nameConflicts: string[];
  openApplicationsFromEmail: number;
  disposableEmailDomain: boolean;
  applicantHasAccount: boolean;
  applicantAccountAgeDays?: number | null;
}

export interface OrgHistoryEntry {
  fromStatus?: OrgApplicationStatus | null;
  toStatus: OrgApplicationStatus;
  actorLabel: string;
  note?: string | null;
  at: string;
}

export interface OrgApplicationRow {
  reference: string;
  kind: OrgKind;
  status: OrgApplicationStatus;
  name: string;
  country: string;
  contactName: string;
  requestVerifiedBadge: boolean;
  submittedAt?: string | null;
}

export interface OrgApplicationAdminView extends OrgApplicationRow {
  city?: string | null;
  description: string;
  publicLink?: string | null;
  contactEmail: string;
  contactRole: string;
  contactPhone?: string | null;
  decidedAt?: string | null;
  decidedByLabel?: string | null;
  decisionNote?: string | null;
  internalNote?: string | null;
  verifiedBadgeGranted: boolean;
  createdEntity?: OrgCreatedEntity | null;
  documents: OrgDocument[];
  checks: OrgApplicationChecks;
  history: OrgHistoryEntry[];
}

export type OrgAction = "startReview" | "requestChanges" | "approve" | "reject" | "markSpam";

const OPEN: ReadonlySet<OrgApplicationStatus> = new Set([
  "SUBMITTED",
  "UNDER_REVIEW",
  "CHANGES_REQUESTED",
]);

/** The actions an admin may take from `status` (contract §2). */
export function availableActions(status: OrgApplicationStatus): OrgAction[] {
  const actions: OrgAction[] = [];
  if (status === "SUBMITTED") actions.push("startReview");
  if (status === "SUBMITTED" || status === "UNDER_REVIEW") actions.push("requestChanges", "approve");
  if (status === "SUBMITTED" || status === "UNDER_REVIEW" || status === "CHANGES_REQUESTED") actions.push("reject");
  if (OPEN.has(status)) actions.push("markSpam");
  return actions;
}

/** Request-changes note and rejection reason are shown to the applicant: they must have content. */
export function isRequiredTextValid(text: string): boolean {
  return text.trim().length > 0;
}

/** The Verified checkbox needs evidence: at least one document. */
export function canGrantVerifiedBadge(documentCount: number): boolean {
  return documentCount > 0;
}

/** Communities need a type at approval; associations do not. */
export function isApproveValid(kind: OrgKind, communityTypeId: string): boolean {
  return kind === "ASSOCIATION" || communityTypeId.trim().length > 0;
}

/** Sum shown on the nav badge: everything waiting on an admin or a reply. */
export function totalOpenCount(counts?: { submitted: number; underReview: number; changesRequested: number } | null): number {
  if (!counts) return 0;
  return counts.submitted + counts.underReview + counts.changesRequested;
}

const KNOWN_ERROR_CODES = [
  "ALREADY_DECIDED",
  "NOT_FOUND",
  "VALIDATION_FAILED",
  "NAME_TAKEN",
  "RATE_LIMITED",
  "NOT_ENABLED",
] as const;

/** Friendly sentence for a failed admin operation. Never echoes server text. */
export function orgApplicationErrorMessage(err: unknown, t: TFunction): string {
  const code = taskErrorCode(err);
  if (code && (KNOWN_ERROR_CODES as readonly string[]).includes(code)) {
    return t(`orgApplications.errors.${code}`);
  }
  return t("orgApplications.errors.GENERIC");
}

export function isAlreadyDecided(err: unknown): boolean {
  return taskErrorCode(err) === "ALREADY_DECIDED";
}

export function statusVariant(status: OrgApplicationStatus): "pending" | "active" | "error" | "warning" | "inactive" | "info" {
  switch (status) {
    case "APPROVED":
      return "active";
    case "REJECTED":
    case "SPAM":
      return "error";
    case "CHANGES_REQUESTED":
      return "warning";
    case "SUBMITTED":
      return "pending";
    case "UNDER_REVIEW":
      return "info";
    default:
      return "inactive";
  }
}

/** Route to the created organisation's admin-hub detail page. */
export function organisationRoute(entity: Pick<OrgCreatedEntity, "kind" | "id">): string {
  return entity.kind === "COMMUNITY" ? `/communities/${entity.id}` : `/associations/${entity.id}`;
}

/** Only https links are opened from an applicant-supplied URL. */
export function safeExternalUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Country name in the admin's language for a stored ISO 3166-1 alpha-2 code; the code itself if it can't be named. */
export function countryDisplayName(code: string | null | undefined, locale: string): string {
  if (!code) return "—";
  const upper = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return code;
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(upper) ?? upper;
  } catch {
    return upper;
  }
}

/** Dates follow the admin's chosen language, not the browser's. */
export function formatOrgDate(iso: string | null | undefined, locale: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString(locale, { dateStyle: "medium" });
}

export function formatOrgDateTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
}
