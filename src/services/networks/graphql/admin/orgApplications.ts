import { gql } from "@apollo/client";

/**
 * Community / association onboarding applications — admin side of the
 * org-onboarding contract (docs/org-onboarding/contract.md §7 in the backend
 * repo). The reference (`ORG-…`) is the only identifier shown to people; the
 * created entity's id is for routing only.
 */

export const ORG_APPLICATION_ADMIN_FIELDS = gql`
  fragment OrgApplicationAdminFields on OrgApplicationAdminView {
    reference
    kind
    status
    name
    country
    city
    description
    publicLink
    contactName
    contactEmail
    contactRole
    contactPhone
    requestVerifiedBadge
    submittedAt
    decidedAt
    decidedByLabel
    decisionNote
    internalNote
    verifiedBadgeGranted
    createdEntity {
      kind
      id
      name
    }
    documents {
      documentRef
      docType
      filename
      mime
      sizeBytes
      uploadedAt
      viewUrl
    }
    checks {
      nameConflicts
      openApplicationsFromEmail
      disposableEmailDomain
      applicantHasAccount
      applicantAccountAgeDays
    }
    history {
      fromStatus
      toStatus
      actorLabel
      note
      at
    }
  }
`;

/** The queue only needs the row fields, not documents/checks/history. */
export const ORG_APPLICATIONS = gql`
  query OrgApplications($filter: OrgApplicationFilter, $first: Int, $after: String) {
    orgApplications(filter: $filter, first: $first, after: $after) {
      edges {
        cursor
        node {
          reference
          kind
          status
          name
          country
          contactName
          requestVerifiedBadge
          submittedAt
        }
      }
      hasNextPage
      endCursor
    }
  }
`;

export const ORG_APPLICATION = gql`
  ${ORG_APPLICATION_ADMIN_FIELDS}
  query OrgApplication($reference: String!) {
    orgApplication(reference: $reference) {
      ...OrgApplicationAdminFields
    }
  }
`;

export const ORG_APPLICATION_COUNTS = gql`
  query OrgApplicationCounts {
    orgApplicationCounts {
      submitted
      underReview
      changesRequested
    }
  }
`;

export const START_ORG_APPLICATION_REVIEW = gql`
  ${ORG_APPLICATION_ADMIN_FIELDS}
  mutation StartOrgApplicationReview($reference: String!) {
    startOrgApplicationReview(reference: $reference) {
      ...OrgApplicationAdminFields
    }
  }
`;

export const REQUEST_ORG_APPLICATION_CHANGES = gql`
  ${ORG_APPLICATION_ADMIN_FIELDS}
  mutation RequestOrgApplicationChanges($reference: String!, $note: String!) {
    requestOrgApplicationChanges(reference: $reference, note: $note) {
      ...OrgApplicationAdminFields
    }
  }
`;

export const APPROVE_ORG_APPLICATION = gql`
  ${ORG_APPLICATION_ADMIN_FIELDS}
  mutation ApproveOrgApplication(
    $reference: String!
    $communityTypeId: ID
    $grantVerifiedBadge: Boolean
    $internalNote: String
  ) {
    approveOrgApplication(
      reference: $reference
      communityTypeId: $communityTypeId
      grantVerifiedBadge: $grantVerifiedBadge
      internalNote: $internalNote
    ) {
      application {
        ...OrgApplicationAdminFields
      }
      createdEntity {
        kind
        id
        name
      }
      adminInviteSent
    }
  }
`;

export const REJECT_ORG_APPLICATION = gql`
  ${ORG_APPLICATION_ADMIN_FIELDS}
  mutation RejectOrgApplication($reference: String!, $reason: String!, $internalNote: String) {
    rejectOrgApplication(reference: $reference, reason: $reason, internalNote: $internalNote) {
      ...OrgApplicationAdminFields
    }
  }
`;

export const MARK_ORG_APPLICATION_SPAM = gql`
  ${ORG_APPLICATION_ADMIN_FIELDS}
  mutation MarkOrgApplicationSpam($reference: String!, $internalNote: String) {
    markOrgApplicationSpam(reference: $reference, internalNote: $internalNote) {
      ...OrgApplicationAdminFields
    }
  }
`;

export const SET_ORGANISATION_VERIFIED = gql`
  mutation SetOrganisationVerified($kind: OrgKind!, $id: ID!, $verified: Boolean!) {
    setOrganisationVerified(kind: $kind, id: $id, verified: $verified)
  }
`;
