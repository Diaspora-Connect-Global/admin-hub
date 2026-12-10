import { gql } from "@apollo/client";

/**
 * Activity log (admin-service via the gateway's `adminActivityLog`). Contract:
 * docs/activity-log/contract.md in the backend repo.
 *
 * `actorUserId` / `targetUserId` are durable references for links and filters.
 * NEVER render them (product rule), and mask every uuid inside `argsJson`.
 */

export type ActivityLogActorKind = "USER" | "PLATFORM_ADMIN" | "ORG_ADMIN" | "ANONYMOUS";
export type ActivityLogOutcome = "SUCCESS" | "FAILURE";
export type ActivityLogOperationType = "MUTATION" | "QUERY" | "REST" | "CLIENT";

export interface ActivityLogEntry {
  id: string;
  occurredAt: string;
  actorKind: ActivityLogActorKind;
  actorUserId?: string | null;
  actorLabel: string;
  actorEmail?: string | null;
  action: string;
  actionLabel: string;
  operationType: ActivityLogOperationType;
  targetType?: string | null;
  targetUserId?: string | null;
  targetLabel?: string | null;
  argsJson: string;
  outcome: ActivityLogOutcome;
  errorCode?: string | null;
  durationMs?: number | null;
  clientApp: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface ActivityLogPage {
  items: ActivityLogEntry[];
  nextCursor?: string | null;
}

export interface ActivityLogFilter {
  actorUserId?: string;
  actorKind?: ActivityLogActorKind;
  action?: string;
  outcome?: ActivityLogOutcome;
  operationType?: ActivityLogOperationType;
  clientApp?: string;
  targetId?: string;
  identifier?: string;
  from?: string;
  to?: string;
}

export interface AdminActivityLogData {
  adminActivityLog: ActivityLogPage;
}

export interface AdminActivityLogVars {
  filter?: ActivityLogFilter;
  limit?: number;
  cursor?: string;
}

export const ADMIN_ACTIVITY_LOG = gql`
  query AdminActivityLog($filter: ActivityLogFilter, $limit: Int, $cursor: String) {
    adminActivityLog(filter: $filter, limit: $limit, cursor: $cursor) {
      items {
        id
        occurredAt
        actorKind
        actorUserId
        actorLabel
        actorEmail
        action
        actionLabel
        operationType
        targetType
        targetUserId
        targetLabel
        argsJson
        outcome
        errorCode
        durationMs
        clientApp
        ipAddress
        userAgent
      }
      nextCursor
    }
  }
`;
