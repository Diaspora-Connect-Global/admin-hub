import { gql } from "@apollo/client";

/**
 * Vendor verification documents and offering-change requests (admin side).
 * Contract: vendor-offering contract of 2026-12-08. SYSTEM_ADMIN / SUPER_ADMIN only.
 * Ids (`vendor.id`, `request.id`) are opaque action handles and are never rendered.
 */

export type VendorOffering = "PRODUCTS" | "SERVICES" | "BOTH";
export type VendorVerificationStatus = "NOT_STARTED" | "IN_PROGRESS" | "IN_REVIEW" | "ACTION_NEEDED" | "VERIFIED";
export type VendorDocumentType = "GOVERNMENT_ID" | "PROOF_OF_ADDRESS" | "BUSINESS_REGISTRATION" | "TAX_ID";
export type VendorDocumentStatus = "NOT_SUBMITTED" | "IN_REVIEW" | "APPROVED" | "REJECTED";
export type VendorOfferingChangeStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type VendorVerifiedCheck = "ID_VERIFIED" | "ADDRESS_VERIFIED" | "REGISTERED_BUSINESS";

export interface VendorSummary {
  id: string;
  displayName: string;
  type: string;
  offering: VendorOffering;
  logoUrl?: string | null;
}

export interface VendorDocumentSummary {
  type: VendorDocumentType;
  status: VendorDocumentStatus;
  required: boolean;
  fileName?: string | null;
  uploadedAt?: string | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  attempt: number;
}

export interface AdminVendorDocument extends VendorDocumentSummary {
  contentType?: string | null;
  sizeBytes?: number | null;
  /** Signed GET, valid 5 minutes. */
  viewUrl?: string | null;
}

export interface AdminVendorVerificationItem {
  vendor: VendorSummary;
  status: VendorVerificationStatus;
  lastSubmittedAt?: string | null;
  documents: VendorDocumentSummary[];
}

export interface AdminVendorVerificationPage {
  items: AdminVendorVerificationItem[];
  nextCursor?: string | null;
}

export interface AdminVendorVerification {
  vendor: VendorSummary;
  status: VendorVerificationStatus;
  documents: AdminVendorDocument[];
  /** Amendment 1: checks the vendor has earned. Omitted by a backend that predates it. */
  verifiedChecks?: VendorVerifiedCheck[] | null;
}

export interface VendorOfferingChangeRequest {
  id: string;
  status: VendorOfferingChangeStatus;
  fromOffering: VendorOffering;
  toOffering: VendorOffering;
  reason?: string | null;
  decisionNote?: string | null;
  requestedAt: string;
  decidedAt?: string | null;
  liveListingsToUnpublish?: number | null;
  vendor?: VendorSummary | null;
}

export interface VendorOfferingChangeRequestPage {
  items: VendorOfferingChangeRequest[];
  nextCursor?: string | null;
}

const VENDOR_SUMMARY_FIELDS = `id displayName type offering logoUrl`;
const DOC_SUMMARY_FIELDS = `type status required fileName uploadedAt reviewedAt rejectionReason attempt`;
const REQUEST_FIELDS = `
  id status fromOffering toOffering reason decisionNote requestedAt decidedAt liveListingsToUnpublish
  vendor { ${VENDOR_SUMMARY_FIELDS} }
`;

export const ADMIN_VENDOR_VERIFICATION_QUEUE = gql`
  query AdminVendorVerificationQueue($status: VendorVerificationStatus, $first: Int, $after: String) {
    adminVendorVerificationQueue(status: $status, first: $first, after: $after) {
      items {
        vendor { ${VENDOR_SUMMARY_FIELDS} }
        status
        lastSubmittedAt
        documents { ${DOC_SUMMARY_FIELDS} }
      }
      nextCursor
    }
  }
`;

export const ADMIN_VENDOR_VERIFICATION = gql`
  query AdminVendorVerification($vendorId: ID!) {
    adminVendorVerification(vendorId: $vendorId) {
      vendor { ${VENDOR_SUMMARY_FIELDS} }
      status
      verifiedChecks
      documents { ${DOC_SUMMARY_FIELDS} contentType sizeBytes viewUrl }
    }
  }
`;

export const ADMIN_APPROVE_VENDOR_DOCUMENT = gql`
  mutation AdminApproveVendorDocument($vendorId: ID!, $type: VendorDocumentType!) {
    adminApproveVendorDocument(vendorId: $vendorId, type: $type) { ${DOC_SUMMARY_FIELDS} }
  }
`;

export const ADMIN_REJECT_VENDOR_DOCUMENT = gql`
  mutation AdminRejectVendorDocument($vendorId: ID!, $type: VendorDocumentType!, $reason: String!) {
    adminRejectVendorDocument(vendorId: $vendorId, type: $type, reason: $reason) { ${DOC_SUMMARY_FIELDS} }
  }
`;

export const ADMIN_VENDOR_OFFERING_CHANGE_REQUESTS = gql`
  query AdminVendorOfferingChangeRequests($status: VendorOfferingChangeStatus, $first: Int, $after: String) {
    adminVendorOfferingChangeRequests(status: $status, first: $first, after: $after) {
      items { ${REQUEST_FIELDS} }
      nextCursor
    }
  }
`;

export const ADMIN_DECIDE_VENDOR_OFFERING_CHANGE = gql`
  mutation AdminDecideVendorOfferingChange($requestId: ID!, $approve: Boolean!, $note: String) {
    adminDecideVendorOfferingChange(requestId: $requestId, approve: $approve, note: $note) { ${REQUEST_FIELDS} }
  }
`;
