import { useMutation, useQuery } from "@apollo/client/react";
import {
  CREATE_ADMIN,
  GET_ADMIN_BY_ID,
  LIST_ADMINS,
  UPDATE_ADMIN_STATUS,
  ASSIGN_ADMIN_ROLE_MUTATION,
  REVOKE_ADMIN_ROLE_MUTATION,
  ADMIN_BAN_USER,
  ADMIN_SUSPEND_USER,
  ADMIN_UNSUSPEND_USER,
  ADMIN_SEND_PASSWORD_RESET_EMAIL,
  SET_USER_LEGAL_HOLD,
  ADMIN_UNBAN_USER,
  ADMIN_BAN_VENDOR,
  ADMIN_REMOVE_CONTENT,
  ADMIN_FORCE_RELEASE_ESCROW,
  ADMIN_RESOLVE_DISPUTE,
  BULK_BAN_USERS,
  BULK_REMOVE_CONTENT,
  BULK_UPDATE_REPORT_STATUS,
  BULK_REMOVE_REPORTED_CONTENT,
  GET_ROLE_DEFINITIONS,
  CREATE_ROLE_DEFINITION,
  UPDATE_ROLE_DEFINITION,
  DELETE_ROLE_DEFINITION,
  type AdminAccount,
  type CreateAdminInput,
  type UpdateAdminStatusInput,
  type AssignAdminRoleInput,
  type RoleDefinition,
  type CreateRoleDefinitionInput,
  type UpdateRoleDefinitionInput,
} from "@/services/networks/graphql/admin";

export function useCreateAdmin() {
  return useMutation<
    { createAdmin: { success: boolean; message: string; admin: AdminAccount } },
    { input: CreateAdminInput }
  >(CREATE_ADMIN);
}

export function useGetAdminById(adminId: string | null) {
  return useQuery<
    { getAdminById: { success: boolean; admin: AdminAccount } },
    { adminId: string }
  >(GET_ADMIN_BY_ID, {
    variables: { adminId: adminId || "" },
    skip: !adminId,
  });
}

export function useListAdmins(
  limit = 20,
  offset = 0,
  status?: string,
  adminType?: string
) {
  return useQuery<
    {
      listAdmins: {
        admins: AdminAccount[];
        total: number;
      };
    },
    { limit: number; offset: number; status?: string; adminType?: string }
  >(LIST_ADMINS, {
    variables: { limit, offset, status, adminType },
  });
}

export function useUpdateAdminStatus() {
  return useMutation<
    { updateAdminStatus: { success: boolean; message: string } },
    { input: UpdateAdminStatusInput }
  >(UPDATE_ADMIN_STATUS);
}

export function useAssignAdminRole() {
  return useMutation<
    {
      assignAdminRole: {
        success: boolean;
        message: string;
        assignment: {
          id: string;
          roleType: string;
          scopeType: string;
          scopeId?: string;
        };
      };
    },
    { input: AssignAdminRoleInput }
  >(ASSIGN_ADMIN_ROLE_MUTATION);
}

export function useRevokeAdminRole() {
  return useMutation<
    { revokeAdminRole: { success: boolean; message: string } },
    { roleAssignmentId: string; reason?: string }
  >(REVOKE_ADMIN_ROLE_MUTATION);
}

// ─── Enforcement Hooks ───────────────────────────────────────────────────────

export function useAdminBanUser() {
  return useMutation<
    { adminBanUser: { success: boolean; error?: string } },
    { userId: string; reason: string; permanent?: boolean }
  >(ADMIN_BAN_USER);
}

export function useAdminUnbanUser() {
  return useMutation<
    { adminUnbanUser: { success: boolean; message?: string } },
    { userId: string; reason?: string }
  >(ADMIN_UNBAN_USER);
}

/**
 * Account-status payload shared by suspend / unsuspend.
 *
 * Everything but `success` is nullable: a gateway that could not read back the
 * new state still reports whether the write landed. Treat a missing `status` as
 * "unknown", never as "active".
 */
export interface AccountStatusResponse {
  success: boolean;
  message?: string | null;
  /** "ACTIVE" | "SUSPENDED" | "BANNED" — a bare string on the wire. */
  status?: string | null;
  statusReason?: string | null;
  statusSetAt?: string | null;
  /** ISO date the suspension lapses; null for an indefinite suspension. */
  suspendedUntil?: string | null;
}

/** Suspend an account. Omit `durationDays` for an indefinite suspension. */
export function useAdminSuspendUser() {
  return useMutation<
    { adminSuspendUser: AccountStatusResponse },
    { userId: string; reason: string; durationDays?: number }
  >(ADMIN_SUSPEND_USER);
}

/** Lift a suspension. `reason` is optional and only feeds the audit trail. */
export function useAdminUnsuspendUser() {
  return useMutation<
    { adminUnsuspendUser: AccountStatusResponse },
    { userId: string; reason?: string }
  >(ADMIN_UNSUSPEND_USER);
}

/**
 * Mail the user a password-reset link.
 *
 * Returns only a masked address — the admin confirms the destination without
 * the console re-displaying the full email.
 */
export function useAdminSendPasswordResetEmail() {
  return useMutation<
    {
      adminSendPasswordResetEmail: {
        success: boolean;
        message?: string | null;
        sentToEmailMasked?: string | null;
      };
    },
    { userId: string }
  >(ADMIN_SEND_PASSWORD_RESET_EMAIL);
}

/**
 * Pin/release an account against the GDPR retention purge.
 *
 * Not an enforcement action like ban: a hold does not restrict the user at all,
 * it only stops their data being erased while a claim is live.
 */
export function useSetUserLegalHold() {
  return useMutation<
    {
      setUserLegalHold: {
        success: boolean;
        message?: string;
        legalHold: boolean;
        legalHoldReason?: string;
        legalHoldSetAt?: string;
      };
    },
    { userId: string; hold: boolean; reason?: string }
  >(SET_USER_LEGAL_HOLD);
}

export function useAdminBanVendor() {
  return useMutation<
    { adminBanVendor: { success: boolean; error?: string } },
    { vendorId: string; reason: string; permanent?: boolean }
  >(ADMIN_BAN_VENDOR);
}

export function useAdminRemoveContent() {
  return useMutation<
    { adminRemoveContent: { success: boolean; error?: string } },
    { contentType: string; contentId: string; reason: string; reportId?: string }
  >(ADMIN_REMOVE_CONTENT);
}

export function useAdminForceReleaseEscrow() {
  return useMutation<
    { adminForceReleaseEscrow: { success: boolean; error?: string } },
    { escrowId: string; reason: string }
  >(ADMIN_FORCE_RELEASE_ESCROW);
}

export function useAdminResolveDispute() {
  return useMutation<
    { adminResolveDispute: { success: boolean; error?: string } },
    { disputeId: string; outcome: string; notes?: string }
  >(ADMIN_RESOLVE_DISPUTE);
}

export function useBulkBanUsers() {
  return useMutation<
    { bulkBanUsers: { successCount: number; failureCount: number; failures: string[] } },
    { userIds: string[]; reason: string }
  >(BULK_BAN_USERS);
}

export function useBulkRemoveContent() {
  return useMutation<
    { bulkRemoveContent: { successCount: number; failureCount: number; failures: string[] } },
    { postIds: string[]; reason?: string }
  >(BULK_REMOVE_CONTENT);
}

export interface BulkReportActionResult {
  succeeded: number;
  failed: number;
  failures: Array<{ reportId: string; message: string }>;
}

export function useBulkUpdateReportStatus() {
  return useMutation<
    { bulkUpdateReportStatus: BulkReportActionResult },
    { input: { reportIds: string[]; newStatus: "RESOLVED" | "DISMISSED"; notes?: string } }
  >(BULK_UPDATE_REPORT_STATUS);
}

export function useBulkRemoveReportedContent() {
  return useMutation<
    { bulkRemoveReportedContent: BulkReportActionResult },
    { input: { reportIds: string[]; reason: string } }
  >(BULK_REMOVE_REPORTED_CONTENT);
}

// ─── Role Definition Hooks ────────────────────────────────────────────────────

export function useGetRoleDefinitions(scopeType?: string, scopeId?: string) {
  return useQuery<
    { getRoleDefinitions: { success: boolean; message?: string; roles: RoleDefinition[] } },
    { scopeType?: string; scopeId?: string; createdBy?: string }
  >(GET_ROLE_DEFINITIONS, {
    variables: { scopeType, scopeId },
  });
}

export function useCreateRoleDefinition() {
  return useMutation<
    { createRoleDefinition: { success: boolean; message: string } },
    { input: CreateRoleDefinitionInput }
  >(CREATE_ROLE_DEFINITION);
}

export function useUpdateRoleDefinition() {
  return useMutation<
    { updateRoleDefinition: boolean },
    { input: UpdateRoleDefinitionInput }
  >(UPDATE_ROLE_DEFINITION);
}

export function useDeleteRoleDefinition() {
  return useMutation<
    { deleteRoleDefinition: boolean },
    { roleId: string }
  >(DELETE_ROLE_DEFINITION);
}
