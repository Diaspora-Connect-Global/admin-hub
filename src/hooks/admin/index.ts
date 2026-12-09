/**
 * Admin service GraphQL hooks. Use the shared admin client (Bearer from session).
 * Replace stub hooks with real operations from @/services/admin when backend is ready.
 */

import { gql } from "@apollo/client";
import { useQuery, useMutation, useApolloClient } from "@apollo/client/react";
import {
  GET_MY_ROLES,
  GET_REPORTS,
  GET_REPORT,
  CHECK_PERMISSION,
  UPDATE_REPORT_STATUS,
  GET_ADMIN_ROLES,
  GET_MODERATION_ACTIONS,
  GET_CONTENT_PRIORITIES,
  GET_COMMUNITY_STATS,
  GET_ASSOCIATION_STATS,
  GET_AUDIT_LOGS,
  ADMIN_LOGIN,
  ASSIGN_ADMIN_ROLE,
  REVOKE_ADMIN_ROLE,
  CREATE_REPORT,
  BAN_USER,
  UNBAN_USER,
  DELETE_POST,
  BOOST_CONTENT,
  UNBOOST_CONTENT,
  GET_COMMUNITY,
  LIST_COMMUNITIES,
  SUSPEND_COMMUNITY,
  UNSUSPEND_COMMUNITY,
  DISCOVER_ASSOCIATIONS,
  SEARCH_ASSOCIATION_OPTIONS,
  EXPORT_COMMUNITY_DATA,
  BULK_EXPORT_COMMUNITIES,
  CREATE_COMMUNITY,
  CREATE_ASSOCIATION,
  REQUEST_MEMBERSHIP,
  ASSIGN_MEMBER_ROLE,
} from "@/services/networks/graphql/admin";

export function useGetMyRoles() {
  return useQuery(GET_MY_ROLES);
}

export interface ReportListItem {
  id: string;
  reporterId: string;
  targetType: string;
  targetId: string;
  reason: string;
  description?: string | null;
  status: string;
  createdAt: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  resolutionNotes?: string | null;
}

export interface GetReportsResponse {
  getReports: {
    items: ReportListItem[];
    total: number;
  };
}

export function useGetReports(options: {
  status?: string;
  targetType?: string;
  limit?: number;
  offset?: number;
}) {
  return useQuery<GetReportsResponse>(GET_REPORTS, {
    variables: {
      status: options.status ?? undefined,
      targetType: options.targetType ?? undefined,
      limit: options.limit ?? 20,
      offset: options.offset ?? 0,
    },
  });
}

export function useGetReport(reportId: string | null) {
  return useQuery(GET_REPORT, {
    variables: { reportId: reportId ?? "" },
    skip: !reportId,
  });
}

export function useCheckPermission(variables: {
  requiredRole: string;
  targetScopeType?: string;
  targetScopeId?: string;
  action?: string;
}) {
  return useQuery(CHECK_PERMISSION, {
    variables: {
      requiredRole: variables.requiredRole,
      targetScopeType: variables.targetScopeType ?? undefined,
      targetScopeId: variables.targetScopeId ?? undefined,
      action: variables.action ?? undefined,
    },
  });
}

export function useUpdateReportStatus() {
  return useMutation(UPDATE_REPORT_STATUS);
}

export function useLoginMutation() {
  return useMutation(ADMIN_LOGIN);
}

export function useGetAdminRoles(variables: {
  userId?: string | null;
  scopeType?: string | null;
  scopeId?: string | null;
}) {
  return useQuery(GET_ADMIN_ROLES, {
    variables: {
      userId: variables.userId ?? undefined,
      scopeType: variables.scopeType ?? undefined,
      scopeId: variables.scopeId ?? undefined,
    },
  });
}

export interface ModerationActionItem {
  id: string;
  adminId?: string | null;
  adminRole?: string | null;
  actionType?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  reason?: string | null;
  metadata?: string | null;
  createdAt?: string | null;
  scopeType?: string | null;
  scopeId?: string | null;
  relatedReportId?: string | null;
}

export interface GetModerationActionsResponse {
  getModerationActions: {
    items: ModerationActionItem[];
    total: number;
  };
}

/**
 * `skip` matters here: every filter argument is nullable, so a call made before
 * its target id is known drops the filters and returns the PLATFORM-WIDE
 * moderation log. Anything scoping to a single target must pass
 * `skip: !targetId`.
 *
 * `errorPolicy: "all"` because the target-scoped backend is still landing — the
 * tab that uses this should degrade to an empty list, not blow up the page.
 */
export function useGetModerationActions(options: {
  adminId?: string | null;
  actionType?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  limit?: number;
  offset?: number;
  skip?: boolean;
}) {
  return useQuery<GetModerationActionsResponse>(GET_MODERATION_ACTIONS, {
    variables: {
      adminId: options.adminId ?? undefined,
      actionType: options.actionType ?? undefined,
      targetType: options.targetType ?? undefined,
      targetId: options.targetId ?? undefined,
      limit: options.limit ?? 20,
      offset: options.offset ?? 0,
    },
    skip: options.skip ?? false,
    errorPolicy: "all",
  });
}

export function useGetContentPriorities(variables: {
  priorityLevel?: string | null;
  scopeType?: string | null;
  scopeId?: string | null;
}) {
  return useQuery(GET_CONTENT_PRIORITIES, {
    variables: {
      priorityLevel: variables.priorityLevel ?? undefined,
      scopeType: variables.scopeType ?? undefined,
      scopeId: variables.scopeId ?? undefined,
    },
  });
}

/** Live member / pending-request counts; re-read every time it mounts so a stats view never shows a stale count. */
export function useGetCommunityStats(communityId: string | null) {
  return useQuery<import("@/services/networks/graphql/admin").CommunityStatsData>(GET_COMMUNITY_STATS, {
    variables: { communityId: communityId ?? "" },
    skip: !communityId,
    fetchPolicy: "network-only",
  });
}

export function useGetAssociationStats(associationId: string | null) {
  return useQuery(GET_ASSOCIATION_STATS, {
    variables: { associationId: associationId ?? "" },
    skip: !associationId,
  });
}

export interface AuditLogItem {
  id: string;
  /** Durable uuid — what `getAuditLogs(actorId:)` filters on. Do NOT render it. */
  actorId: string;
  /** Profile name, when the admin also has a platform profile. */
  actorName?: string | null;
  /** `admin_accounts.email`. Empty only if that account has been deleted. */
  actorEmail?: string | null;
  /**
   * Ready-to-render actor: `Full Name (email)`, degrading to name alone, email
   * alone, then the raw id. Non-null — always safe to render directly.
   */
  actorLabel: string;
  action: string;
  resourceType: string;
  /** Durable uuid — a filter/deep-link reference, not a display value. */
  resourceId: string;
  /** `target.name` when the writer recorded one; usually empty. */
  resourceName?: string | null;
  /**
   * Ready-to-render target, in words: the user's name and email, a post
   * excerpt, a community/vendor name, or "Admin session". Degrades to
   * `<Type> #<short ref>` when the entity is deleted or its service is down —
   * never to a bare uuid. Non-null.
   */
  resourceLabel: string;
  createdAt: string;
  ipAddress?: string | null;
}

export interface GetAuditLogsResponse {
  getAuditLogs: {
    items: AuditLogItem[];
    total: number;
  };
}

/**
 * `skip` is not optional in spirit: every filter is nullable, so calling this
 * with `actorId: null` (e.g. before a user is selected) silently returns the
 * GLOBAL audit log rather than nothing. Any scoped caller must pass
 * `skip: !<the id it filters on>`.
 */
export function useGetAuditLogs(options: {
  actorId?: string | null;
  action?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  limit?: number;
  offset?: number;
  skip?: boolean;
}) {
  return useQuery<GetAuditLogsResponse>(GET_AUDIT_LOGS, {
    skip: options.skip ?? false,
    variables: {
      actorId: options.actorId ?? undefined,
      action: options.action ?? undefined,
      resourceType: options.resourceType ?? undefined,
      resourceId: options.resourceId ?? undefined,
      fromDate: options.fromDate ?? undefined,
      toDate: options.toDate ?? undefined,
      limit: options.limit ?? 50,
      offset: options.offset ?? 0,
    },
  });
}

export function useAssignAdminRole() {
  return useMutation(ASSIGN_ADMIN_ROLE);
}
export function useRevokeAdminRole() {
  return useMutation(REVOKE_ADMIN_ROLE);
}
export function useCreateReport() {
  return useMutation(CREATE_REPORT);
}
export function useBanUser() {
  return useMutation(BAN_USER);
}
export function useUnbanUser() {
  return useMutation(UNBAN_USER);
}
export function useDeletePost() {
  return useMutation(DELETE_POST);
}
export function useBoostContent() {
  return useMutation(BOOST_CONTENT);
}
export function useUnboostContent() {
  return useMutation(UNBOOST_CONTENT);
}

export function useGetCommunity(id: string | null) {
  return useQuery<import("@/services/networks/graphql/admin").GetCommunityQueryResult>(GET_COMMUNITY, {
    variables: { id: id ?? "" },
    skip: !id,
  });
}

/** Platform suspension of a community. Callers must check the result (errorPolicy "all"). */
export function useSuspendCommunity() {
  return useMutation<{
    suspendCommunity: import("@/services/networks/graphql/admin").CommunitySuspensionResult;
  }>(SUSPEND_COMMUNITY);
}

export function useUnsuspendCommunity() {
  return useMutation<{
    unsuspendCommunity: import("@/services/networks/graphql/admin").CommunitySuspensionResult;
  }>(UNSUSPEND_COMMUNITY);
}

/** Association picker: server-side name search, first page only. Pass `skip` until the picker is shown. */
export function useSearchAssociationOptions(searchTerm: string, options: { skip?: boolean; limit?: number } = {}) {
  return useQuery<import("@/services/networks/graphql/admin").SearchAssociationOptionsData>(
    SEARCH_ASSOCIATION_OPTIONS,
    {
      // No `searchTerm` key at all when empty, so the cache key (and request) stays stable.
      variables: {
        input: { ...(searchTerm ? { searchTerm } : {}), limit: options.limit ?? 20, page: 1 },
      },
      skip: options.skip,
      fetchPolicy: "cache-and-network",
    },
  );
}

/** One community's record as an inline export. Callers must check the result (errorPolicy "all"). */
export function useExportCommunityData() {
  return useMutation<
    { exportCommunityData: import("@/services/networks/graphql/admin").CommunityExportPayload | null },
    { communityId: string; format?: string }
  >(EXPORT_COMMUNITY_DATA);
}

/** Several communities as one inline export. Always send `ids`. Callers must check the result. */
export function useBulkExportCommunities() {
  return useMutation<
    { bulkExportCommunities: import("@/services/networks/graphql/admin").CommunityExportPayload | null },
    { ids: string[]; format?: string }
  >(BULK_EXPORT_COMMUNITIES);
}

export function useListCommunities(options: {
  limit?: number;
  offset?: number;
  searchTerm?: string;
  visibility?: string;
  communityTypeId?: string;
  skip?: boolean;
}) {
  const { limit = 20, offset = 0, searchTerm, visibility, communityTypeId, skip } = options;
  return useQuery<import("@/services/networks/graphql/admin").ListCommunitiesQueryResult>(LIST_COMMUNITIES, {
    variables: {
      limit,
      offset,
      searchTerm: searchTerm || undefined,
      visibility: visibility || undefined,
      communityTypeId: communityTypeId || undefined,
    },
    skip,
  });
}

export function useDiscoverAssociations(options: {
  limit?: number;
  offset?: number;
  searchTerm?: string;
}) {
  return useQuery(DISCOVER_ASSOCIATIONS, {
    variables: {
      limit: options.limit ?? 20,
      offset: options.offset ?? 0,
      searchTerm: options.searchTerm ?? undefined,
    },
  });
}

export function useRequestMembership() {
  return useMutation(REQUEST_MEMBERSHIP);
}

export function useCreateCommunity() {
  return useMutation<import("@/services/networks/graphql/admin").CreateCommunityMutationResult>(CREATE_COMMUNITY);
}
export function useCreateAssociation() {
  return useMutation(CREATE_ASSOCIATION);
}
export function useAssignMemberRole() {
  return useMutation(ASSIGN_MEMBER_ROLE);
}

export function useForgotPassword() {
  return useMutation(gql`
    mutation ForgotPassword($email: String!) {
      forgotPassword(email: $email) {
        success
        message
      }
    }
  `);
}

interface GetUsersResponse {
  getUsers?: {
    items?: Array<{ id: string; email: string; displayName?: string; createdAt: string }>;
    total?: number;
    limit?: number;
    offset?: number;
  };
}

export function useGetUsers(options?: {
  limit?: number;
  offset?: number;
  search?: string;
  skip?: boolean;
}) {
  return useQuery<GetUsersResponse>(
    gql`
      query GetUsers($limit: Int, $offset: Int, $search: String) {
        getUsers(limit: $limit, offset: $offset, search: $search) {
          items { id email displayName createdAt }
          total
          limit
          offset
        }
      }
    `,
    {
      variables: {
        limit: options?.limit ?? 20,
        offset: options?.offset ?? 0,
        search: options?.search ?? undefined,
      },
      skip: options?.skip ?? true,
    }
  );
}

export function useAdminClient() {
  return useApolloClient();
}

export {
  dashboardDateRangeToAnalyticsPeriod,
  useGetDashboardStats,
  useGetSystemHealth,
  useGetPlatformAnalytics,
  useAdminListDisputes,
  useAdminListEscrows,
  useAdminFreezeEscrow,
  useAdminUnfreezeEscrow,
  useAdminForceReleaseEscrow,
  useAdminResolveDispute,
  useGetSystemAlerts,
  useAcknowledgeAlert,
  useGetPerformanceMetrics,
  type DashboardStats,
  type SystemHealth,
  type PlatformAnalytics,
  type AdminDispute,
  type AdminEscrow,
  type SystemAlert,
  type PerformanceMetricPoint,
} from "./useDashboard";

export {
  useGetPlatformSettings,
  useGetPlatformSetting,
  useSetPlatformSetting,
  useSetBatchPlatformSettings,
  type PlatformSetting,
  type SetPlatformSettingInput,
  type SetBatchPlatformSettingsInput,
} from "./usePlatformSettings";

export {
  useGetBroadcastCampaigns,
  useSendBroadcast,
  type BroadcastCampaign,
} from "./useBroadcast";

// @deprecated legacy ticket model — replaced by support cases (useSupportCases).
export {
  useGetSupportTickets,
  useGetSupportTicket,
  useCreateSupportTicket,
  useUpdateSupportTicket,
  useReplyToSupportTicket,
  useDeleteSupportTicket,
  useBulkUpdateTicketStatus,
  useBulkAssignTickets,
  type SupportTicket,
  type TicketMessage,
} from "./useSupportTickets";

export {
  useAllCases,
  useSupportCase,
  useCaseInternalNotes,
  useCaseEvidence,
  useCaseStatusHistory,
  useAdminCaseTypes,
  useAssignCase,
  useUpdateCaseStatus,
  useAddCaseInternalNote,
  useRequestCaseEvidenceUploadUrl,
  useAddCaseEvidence,
  useCreateCaseType,
  useUpdateCaseType,
  useDeactivateCaseType,
  type AllCasesFilters,
  type AllCasesResponse,
  type SupportCase,
  type SupportCaseSummary,
  type SupportCaseNote,
  type SupportCaseEvidence,
  type SupportCaseStatusHistoryEntry,
  type SupportCaseType,
  type SupportEvidenceUploadUrl,
  type CaseStatus,
  type OwnerType,
  type CasePriority,
  type CreateSupportCaseTypeInput,
  type UpdateSupportCaseTypeInput,
} from "./useSupportCases";

export {
  useGetFlaggedConversations,
  useGetChatSettings,
  useFlagConversation,
  useReviewConversation,
  useUpdateChatSetting,
  useAdminPrivateReplySettings,
  useUpdatePrivateReplySettings,
  useListDMConversations,
  useListGroupConversations,
  useGetConversationMembers,
  useDeleteMessage,
  useBanUserFromConversation,
  type FlaggedConversation,
  type ChatSetting,
  type PrivateReplySettings,
  type PrivateReplyMemberManagement,
  type UpdatePrivateReplySettingsInput,
  type AdminDMConversationItem,
  type AdminGroupConversationItem,
  type ConversationMemberItem,
} from "./useChatManagement";

export {
  useCreateAdmin,
  useGetAdminById,
  useListAdmins,
  useUpdateAdminStatus,
  useAssignAdminRole as useAssignAdminRoleMutation,
  useRevokeAdminRole as useRevokeAdminRoleMutation,
  useAdminBanUser,
  useSetUserLegalHold,
  useAdminUnbanUser,
  useAdminSuspendUser,
  useAdminUnsuspendUser,
  useAdminSendPasswordResetEmail,
  type AccountStatusResponse,
  useAdminBanVendor,
  useAdminRemoveContent,
  useBulkBanUsers,
  useBulkRemoveContent,
  useBulkUpdateReportStatus,
  useBulkRemoveReportedContent,
  type BulkReportActionResult,
  useGetRoleDefinitions,
  useCreateRoleDefinition,
  useUpdateRoleDefinition,
  useDeleteRoleDefinition,
} from "./useAdminAccounts";

export {
  useAdminListDeletionRequests,
  type DeletionRequestItem,
  type AdminListDeletionRequestsData,
} from "./useDeletionRequests";

export {
  useListPushNotifications,
  useListInAppNotifications,
  useListNotificationTemplates,
  useGetNotificationAnalytics,
  useCreateInAppNotification,
  useCreateNotificationTemplate,
  type CreateInAppNotificationInput,
  type CreateNotificationTemplateInput,
} from "./useNotificationListing";

export {
  useGetCommunityEngagementStats,
  useGetTopAssociations,
} from "./useCommunityAnalytics";

export {
  useGetEscrowAttachments,
  type EscrowAttachment,
  type EscrowAttachmentListResponse,
} from "./useEscrowAttachments";

export {
  useUpdateCommunity,
  useUpdateCommunityVisibility,
  useUpdateCommunityJoinPolicy,
  useAssignCommunityAdmin,
  useAssignAssociationAdmin,
  useSoftDeleteCommunity,
  useRestoreCommunity,
  useLinkAssociation,
  useSearchCommunitiesAdvanced,
  useCommunityBanUser,
  useCommunityUnbanUser,
  useSuspendMember,
  useUnsuspendMember,
  useTransferOwnership,
  useGetModerationLogs,
  useGetBannedUsersList,
  useGetSuspendedUsersList,
  useListCommunityMembers,
  useListCommunityAdmins,
  useListCommunityAssociations,
  useListAssociationMembers,
  useSearchMembers,
  useGetCommunityAvatarUploadUrl,
  useGetCommunityCoverUploadUrl,
  useDeleteEntityImage,
  useUpdateCommunityServices,
  useUpdateAssociationServices,
} from "./useAssociation";

export {
  useGetUserPosts,
  useGetUserGroups,
  useGetUserOpportunities,
  useGetUserTransactions,
  useGetCommunityPostsAdmin,
  useGetCommunityProductsAdmin,
  useAdminGetPostEngagement,
  useAdminListPostReactions,
  POST_REACTION_TYPES,
  type PostReactionType,
  type AdminPostEngagementBreakdown,
  type AdminPostReaction,
  type AdminPostReactionList,
  type UserPost,
  type UserPostListResponse,
  type UserGroupListResponse,
  type UserOpportunityListResponse,
  type UserTransactionListResponse,
  type CommunityPost,
  type CommunityPostListResponse,
  type CommunityProduct,
  type CommunityProductListResponse,
} from "./useUserSubResources";

export {
  useAdminListPosts,
  useAdminListPostComments,
  useAdminHidePost,
  useAdminRestorePost,
  POST_STATUSES,
  POST_VISIBILITIES,
  POST_AUTHOR_TYPES,
  type AdminPost,
  type AdminPostAttachment,
  type AdminPostFilterInput,
  type AdminPostListResponse,
  type AdminPostComment,
  type AdminPostCommentListResponse,
} from "./useAdminPostModeration";

export {
  useGetVendorSalesAnalytics,
  type VendorSalesAnalyticsResponse,
} from "./useVendorAnalytics";

export {
  useListVendors,
  useGetVendor,
  useGetMyVendor,
  useGetVendorDashboard,
  useGetVendorEligibility,
  useListVendorProducts,
  useListVendorOrders,
  useSuspendVendor,
  useReinstateVendor,
  useGetVendorSuspensionHistory,
  useApproveVendorKyc,
  useRejectVendorKyc,
  useVerifyVendor,
  type ListVendorsInput,
} from "./useVendor";

export {
  useGetChatVolumeAnalytics,
  type ChatVolumeAnalyticsData,
  type ChatVolumeDataPoint,
  type ActiveChatStat,
} from "./useChatAnalytics";

export {
  useAiGetClassifierConfig,
  useAiGetPostClassification,
  useAiGetBackfillJob,
  useAiUpdateClassifierConfig,
  useAiSetPrimaryProvider,
  useAiClassifyPost,
  useAiStartBackfill,
  type ClassifierConfig as AiClassifierConfig,
  type PostClassification as AiPostClassification,
  type BackfillJob as AiBackfillJob,
  type UpdateClassifierConfigInput as AiUpdateClassifierConfigInput,
  type StartBackfillInput as AiStartBackfillInput,
  type AiProviderType,
} from "./useAiConfig";


// ===== Escrow Wallet / Ledger / Payout (escrow-service) =====
export {
  useGetWalletBalance,
  useGetTransactionHistory,
  type WalletBalance,
  type LedgerHistoryResponse,
} from "./useWallet";

export {
  useListPayoutAccounts,
  useAdminVerifyPayoutAccount,
  useAdminSetPrimaryPayoutAccount,
  useAdminDeletePayoutAccount,
  type PayoutAccount,
  type PayoutAccountListResponse,
} from "./usePayoutAccounts";

export {
  useRequestPayout,
  type Payout,
  type AdminRequestPayoutInput,
} from "./usePayouts";
// ===== End Escrow Wallet / Ledger / Payout (escrow-service) =====

// ===== Circles: platform oversight + plan catalogue (circle-service) =====
export {
  useAdminCircles,
  useAdminCircle,
  useAdminSuspendCircle,
  useAdminUnsuspendCircle,
  useAdminDissolveCircle,
  useAdminCircleSubscriptions,
  useAdminCircleSubscription,
  useAdminGrantCircleSubscription,
  useAdminForceExpireCircleSubscription,
  useAdminCircleAuditTrail,
  CIRCLE_STATUSES,
  CIRCLE_SUBSCRIPTION_STATUSES,
  CIRCLE_JOIN_MODES,
  type AdminCircle,
  type AdminCircleSubscription,
  type AdminCircleAuditTrailPage,
  type GrantCircleSubscriptionInput,
} from "./useCircles";

export {
  useAdminCirclePlans,
  useAdminCreateCirclePlan,
  useAdminUpdateCirclePlan,
  useAdminDeactivateCirclePlan,
  useAdminSetCirclePlanPrice,
  useAdminSetCirclePlanEntitlement,
  canDeactivatePlan,
  buildEntitlementInput,
  describeEntitlement,
  findEntitlement,
  findPrice,
  isUnlimited,
  CIRCLE_PRICE_INTERVALS,
  CIRCLE_ENTITLEMENT_KEYS,
  type AdminCirclePlan,
  type AdminCircleEntitlement,
  type AdminCirclePlanPrice,
  type CircleEntitlementKey,
  type CreateCirclePlanInput,
  type UpdateCirclePlanInput,
  type SetCirclePlanPriceInput,
  type SetCirclePlanEntitlementInput,
} from "./useCirclePlans";
// ===== End Circles (circle-service) =====

export {
  useAdminOtpSettings,
  useUpdateOtpSettings,
  type OtpSettings,
  type OtpChannelPolicy,
  type OtpChannelMode,
  type UpdateOtpSettingsInput,
} from "./useOtpSettings";
