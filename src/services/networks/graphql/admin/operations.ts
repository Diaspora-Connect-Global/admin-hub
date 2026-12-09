import { gql } from "@apollo/client";

/**
 * Fragment and operation definitions for the Admin Service.
 * Use these with useQuery / useMutation from @apollo/client, or adminClient.query/mutate.
 */

// --- Fragments (reusable field sets) ---

export const ADMIN_ROLE_FIELDS = gql`
  fragment AdminRoleFields on AdminRole {
    id
    userId
    roleType
    scopeType
    scopeId
    grantedBy
    grantedAt
    revokedAt
    revokedBy
    revocationReason
  }
`;

export const REPORT_FIELDS = gql`
  fragment ReportFields on Report {
    id
    reporterId
    targetType
    targetId
    reason
    description
    status
    createdAt
    reviewedBy
    reviewedAt
    resolutionNotes
  }
`;

export const MODERATION_ACTION_FIELDS = gql`
  fragment ModerationActionFields on ModerationAction {
    id
    adminId
    adminRole
    actionType
    targetType
    targetId
    reason
    metadata
    createdAt
    scopeType
    scopeId
    relatedReportId
  }
`;

// --- Queries ---

export const GET_MY_ROLES = gql`
  ${ADMIN_ROLE_FIELDS}
  query GetMyRoles {
    getMyRoles {
      ...AdminRoleFields
    }
  }
`;

export const GET_ADMIN_ROLES = gql`
  ${ADMIN_ROLE_FIELDS}
  query GetAdminRoles($userId: ID, $scopeType: ScopeType, $scopeId: ID) {
    getAdminRoles(userId: $userId, scopeType: $scopeType, scopeId: $scopeId) {
      ...AdminRoleFields
    }
  }
`;

export const CHECK_PERMISSION = gql`
  query CheckPermission(
    $requiredRole: AdminRoleType!
    $targetScopeType: ScopeType
    $targetScopeId: ID
    $action: ModerationActionType
  ) {
    checkPermission(
      requiredRole: $requiredRole
      targetScopeType: $targetScopeType
      targetScopeId: $targetScopeId
      action: $action
    ) {
      allowed
      reason
      effectiveRole
    }
  }
`;

export const GET_REPORTS = gql`
  ${REPORT_FIELDS}
  query GetReports(
    $status: ReportStatus
    $targetType: TargetType
    $limit: Int
    $offset: Int
  ) {
    getReports(
      status: $status
      targetType: $targetType
      limit: $limit
      offset: $offset
    ) {
      items {
        ...ReportFields
      }
      total
      limit
      offset
    }
  }
`;

export const GET_REPORT = gql`
  ${REPORT_FIELDS}
  query GetReport($reportId: ID!) {
    getReport(reportId: $reportId) {
      ...ReportFields
    }
  }
`;

export const GET_MODERATION_ACTIONS = gql`
  ${MODERATION_ACTION_FIELDS}
  query GetModerationActions(
    $adminId: ID
    $actionType: ModerationActionType
    $targetType: TargetType
    $targetId: ID
    $limit: Int
    $offset: Int
  ) {
    getModerationActions(
      adminId: $adminId
      actionType: $actionType
      targetType: $targetType
      targetId: $targetId
      limit: $limit
      offset: $offset
    ) {
      items {
        ...ModerationActionFields
      }
      total
      limit
      offset
    }
  }
`;

export const GET_CONTENT_PRIORITIES = gql`
  query GetContentPriorities(
    $priorityLevel: PriorityLevel
    $scopeType: ScopeType
    $scopeId: ID
  ) {
    getContentPriorities(
      priorityLevel: $priorityLevel
      scopeType: $scopeType
      scopeId: $scopeId
    ) {
      id
      postId
      priorityLevel
      expiresAt
      createdBy
      createdAt
      reason
    }
  }
`;

/**
 * Live membership counts for one community (community-service counts the rows).
 *
 * `postCount` is deliberately not selected: community-service does not own posts
 * and always returns 0 for it, so showing it would state a false fact. (This
 * document used to ask for `activeMembers` / `pendingRequests`, which the schema
 * does not have — it failed validation on every call.)
 */
export const GET_COMMUNITY_STATS = gql`
  query GetCommunityStats($communityId: ID!) {
    getCommunityStats(communityId: $communityId) {
      memberCount
      pendingRequestCount
    }
  }
`;

export interface CommunityStatsData {
  getCommunityStats: { memberCount: number; pendingRequestCount: number } | null;
}

export const GET_ASSOCIATION_STATS = gql`
  query GetAssociationStats($associationId: ID!) {
    getAssociationStats(associationId: $associationId) {
      memberCount
      activeMembers
      pendingRequests
      postCount
    }
  }
`;

export const GET_AUDIT_LOGS = gql`
  query GetAuditLogs(
    $actorId: String
    $action: String
    $resourceType: String
    $resourceId: String
    $fromDate: String
    $toDate: String
    $limit: Int
    $offset: Int
  ) {
    getAuditLogs(
      actorId: $actorId
      action: $action
      resourceType: $resourceType
      resourceId: $resourceId
      fromDate: $fromDate
      toDate: $toDate
      limit: $limit
      offset: $offset
    ) {
      items {
        id
        # actorId / resourceId are the durable uuids the audit trail is built on
        # and what this query FILTERS by — keep them for deep links, but render
        # actorLabel / resourceLabel. The gateway resolves both per page.
        actorId
        actorName
        actorEmail
        actorLabel
        action
        resourceType
        resourceId
        resourceName
        resourceLabel
        createdAt
        ipAddress
      }
      total
      limit
      offset
    }
  }
`;

/**
 * The signed-in platform admin's notifications that are DIRECTED to platform
 * admins (reports/moderation, KYC review, system and GDPR alerts, ...). This is
 * what feeds the bell. Not the personal inbox, and never other users' rows.
 */
export const GET_MY_ADMIN_NOTIFICATIONS = gql`
  query MyAdminNotifications($limit: Int, $offset: Int) {
    myAdminNotifications(scope: PLATFORM, limit: $limit, offset: $offset) {
      notifications {
        id
        type
        title
        message
        body
        data
        read
        isRead
        actionUrl
        link
        imageUrl
        createdAt
        readAt
      }
      total
      limit
      offset
      unreadCount
    }
  }
`;

export const MARK_MY_ADMIN_NOTIFICATIONS_READ = gql`
  mutation MarkMyAdminNotificationsRead {
    markMyAdminNotificationsRead(scope: PLATFORM) {
      success
      message
    }
  }
`;

export const GET_NOTIFICATIONS_WITH_META = gql`
  query GetNotificationsWithMeta($limit: Int, $offset: Int) {
    getNotificationsWithMeta(limit: $limit, offset: $offset) {
      notifications {
        id
        userId
        recipientId
        type
        title
        message
        body
        data
        read
        isRead
        actionUrl
        link
        imageUrl
        createdAt
        readAt
      }
      total
      limit
      offset
      unreadCount
    }
  }
`;

export const GET_UNREAD_NOTIFICATION_COUNT = gql`
  query GetUnreadNotificationCount {
    getUnreadNotificationCount {
      count
    }
  }
`;

export const GET_UNREAD_NOTIFICATIONS = gql`
  query GetUnreadNotifications {
    getUnreadNotifications {
      id
      type
      title
      message
      link
      actionUrl
      createdAt
    }
  }
`;

// --- Mutations ---

/** Admin login. No auth header required; returns accessToken (Bearer) and refreshToken. */
export const ADMIN_LOGIN = gql`
  mutation AdminLogin($input: AdminLoginInput!) {
    adminLogin(input: $input) {
      success
      message
      error
      accessToken
      refreshToken
      admin {
        id
        userId
        scopeType
        scopeId
        isActive
        role {
          id
          name
          scopeType
          permissions
          description
        }
      }
    }
  }
`;

export const REFRESH_TOKEN = gql`
  mutation RefreshToken($refreshToken: String!) {
    refreshToken(refreshToken: $refreshToken) {
      accessToken
      refreshToken
      sessionToken
    }
  }
`;

export const LOGOUT = gql`
  mutation Logout($sessionId: String, $logoutAll: Boolean) {
    logout(sessionId: $sessionId, logoutAllSessions: $logoutAll) {
      success
      message
    }
  }
`;

export const ASSIGN_ADMIN_ROLE = gql`
  mutation AssignAdminRole($input: AssignAdminRoleInput!) {
    assignAdminRole(input: $input) {
      success
      message
    }
  }
`;

export const REVOKE_ADMIN_ROLE = gql`
  mutation RevokeAdminRole($roleId: ID!, $reason: String!) {
    revokeAdminRole(roleId: $roleId, reason: $reason) {
      success
      message
    }
  }
`;

export const CREATE_REPORT = gql`
  mutation CreateReport($input: CreateReportInput!) {
    createReport(input: $input) {
      success
      message
      id
    }
  }
`;

export const UPDATE_REPORT_STATUS = gql`
  mutation UpdateReportStatus($input: UpdateReportStatusInput!) {
    updateReportStatus(input: $input) {
      success
      message
    }
  }
`;

export const BAN_USER = gql`
  mutation BanUser($input: BanUserInput!) {
    banUser(input: $input) {
      success
      message
    }
  }
`;

export const UNBAN_USER = gql`
  mutation UnbanUser($input: UnbanUserInput!) {
    unbanUser(input: $input) {
      success
      message
    }
  }
`;

export const DELETE_POST = gql`
  mutation DeletePost(
    $postId: ID!
    $reason: String!
    $relatedReportId: ID
  ) {
    deletePost(
      postId: $postId
      reason: $reason
      relatedReportId: $relatedReportId
    ) {
      success
      message
    }
  }
`;

export const BOOST_CONTENT = gql`
  mutation BoostContent(
    $postId: ID!
    $priorityLevel: PriorityLevel!
    $expiresAt: DateTime
    $reason: String
    $scopeType: ScopeType
    $scopeId: ID
  ) {
    boostContent(
      postId: $postId
      priorityLevel: $priorityLevel
      expiresAt: $expiresAt
      reason: $reason
      scopeType: $scopeType
      scopeId: $scopeId
    ) {
      success
      message
    }
  }
`;

export const UNBOOST_CONTENT = gql`
  mutation UnboostContent($priorityId: ID!) {
    unboostContent(priorityId: $priorityId)
  }
`;

export const MARK_NOTIFICATION_AS_READ = gql`
  mutation MarkNotificationAsRead($notificationId: String!) {
    markNotificationAsRead(notificationId: $notificationId) {
      success
      message
    }
  }
`;

export const MARK_ALL_NOTIFICATIONS_AS_READ = gql`
  mutation MarkAllNotificationsAsRead {
    markAllNotificationsAsRead {
      success
      message
    }
  }
`;

export const DELETE_NOTIFICATION = gql`
  mutation DeleteNotification($notificationId: String!) {
    deleteNotification(notificationId: $notificationId) {
      success
      message
    }
  }
`;

export const DELETE_ALL_NOTIFICATIONS = gql`
  mutation DeleteAllNotifications {
    deleteAllNotifications {
      success
      message
    }
  }
`;

// ============================================================================
// Notification Listing Operations
// ============================================================================

export const LIST_PUSH_NOTIFICATIONS = gql`
  query ListPushNotifications($filters: ListPushNotificationsFilters) {
    listPushNotifications(filters: $filters) {
      items {
        id
        title
        type
        recipientCount
        status
        sentAt
        openRate
      }
      total
    }
  }
`;

export const LIST_IN_APP_NOTIFICATIONS = gql`
  query ListInAppNotifications($filters: ListInAppNotificationsFilters) {
    listInAppNotifications(filters: $filters) {
      items {
        id
        title
        type
        priority
        targetAudience
        active
        viewCount
        createdAt
      }
      total
    }
  }
`;

export const LIST_NOTIFICATION_TEMPLATES = gql`
  query ListNotificationTemplates($filters: ListNotificationTemplatesFilters) {
    listNotificationTemplates(filters: $filters) {
      items {
        id
        name
        type
        category
        usageCount
        status
        lastUpdatedAt
      }
      total
    }
  }
`;

export const GET_NOTIFICATION_ANALYTICS = gql`
  query GetNotificationAnalytics($period: String!) {
    getNotificationAnalytics(period: $period) {
      volumeByDay {
        date
        pushCount
        inAppCount
        emailCount
      }
      deliveryRateByHour {
        hour
        deliveredPct
        failedPct
      }
      typeDistribution {
        type
        count
      }
    }
  }
`;

// --- TypeScript interfaces for the notification listing responses ---

export interface AdminPushNotificationItem {
  id: string;
  title: string;
  type: string;
  recipientCount: number;
  status: string;
  sentAt?: string;
  openRate?: number;
}

export interface AdminPushNotificationListResponse {
  items: AdminPushNotificationItem[];
  total: number;
}

export interface AdminInAppNotificationItem {
  id: string;
  title: string;
  type: string;
  priority: string;
  targetAudience: string;
  active: boolean;
  viewCount: number;
  createdAt: string;
}

export interface AdminInAppNotificationListResponse {
  items: AdminInAppNotificationItem[];
  total: number;
}

export interface AdminNotificationTemplateItem {
  id: string;
  name: string;
  type: string;
  category: string;
  usageCount: number;
  status: string;
  lastUpdatedAt?: string;
}

export interface AdminNotificationTemplateListResponse {
  items: AdminNotificationTemplateItem[];
  total: number;
}

export interface NotificationVolumeByDay {
  date: string;
  pushCount: number;
  inAppCount: number;
  emailCount: number;
}

export interface NotificationDeliveryRateByHour {
  hour: number;
  deliveredPct: number;
  failedPct: number;
}

export interface NotificationTypeDistribution {
  type: string;
  count: number;
}

export interface NotificationAnalyticsData {
  volumeByDay: NotificationVolumeByDay[];
  deliveryRateByHour: NotificationDeliveryRateByHour[];
  typeDistribution: NotificationTypeDistribution[];
}

/** CommunityType (list communities response). */
export interface CommunityType {
  id: string;
  name: string;
  description?: string;
  isEmbassy?: boolean;
}

/** Community (listCommunities / getCommunity(id) response). */
export interface Community {
  id: string;
  name: string;
  description?: string;
  visibility: string;
  joinPolicy: string;
  paymentType?: string;
  address?: string;
  assignedAdminIds?: string[];
  avatarUrl?: string;
  coverImageUrl?: string;
  communityRules?: string;
  communityType?: CommunityType;
  communityTypeId?: string;
  contactEmail?: string;
  contactPhone?: string;
  countriesServed?: string[];
  createdAt: string;
  defaultGroupId?: string;
  embassyCountry?: string;
  groupCreationPermission?: string;
  locationCountry?: string;
  memberCount?: number;
  membershipStatus?: string;
  priceAmount?: number;
  priceCurrency?: string;
  updatedAt?: string;
  website?: string;
  whoCanPost?: string;
  /** Member-facing services enabled for this community. Null/undefined on legacy records. */
  enabledServices?: string[] | null;
  /** True while a platform suspension is in force (content, joining and discovery closed). */
  isSuspended?: boolean | null;
  /** Verified badge (org-onboarding contract §3/§7). */
  isVerified?: boolean | null;
}

/** CommunityListResponse (listCommunities). */
export interface CommunityListResponse {
  communities: Community[];
  total: number;
}

/** Result of listCommunities query. */
export interface ListCommunitiesQueryResult {
  listCommunities: CommunityListResponse;
}

/** listCommunities(limit, offset, searchTerm, visibility, communityTypeId). */
export const LIST_COMMUNITIES = gql`
  query ListCommunities($limit: Int, $offset: Int, $searchTerm: String, $visibility: String, $communityTypeId: String) {
    listCommunities(limit: $limit, offset: $offset, searchTerm: $searchTerm, visibility: $visibility, communityTypeId: $communityTypeId) {
      communities {
        id
        name
        description
        visibility
        joinPolicy
        communityTypeId
        communityType {
          id
          name
          isEmbassy
        }
        countriesServed
        embassyCountry
        locationCountry
        memberCount
        membershipStatus
        createdAt
        isSuspended
      }
      total
    }
  }
`;

/** createCommunity input (Community Service API). */
export interface CreateCommunityInput {
  name: string;
  description: string;
  visibility: "PUBLIC" | "PRIVATE" | "HIDDEN";
  joinPolicy: "OPEN" | "APPROVAL" | "INVITE_ONLY" | "PAID";
  paymentType: "NONE" | "ONE_TIME" | "SUBSCRIPTION";
  communityTypeId: string;
  priceAmount?: number;
  priceCurrency?: string;
  assignedAdminIds?: string[];
  whoCanPost?: "ADMIN_ONLY" | "ALL_MEMBERS";
  groupCreationPermission?: string;
  countriesServed?: string[];
  communityRules?: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  address?: string;
  embassyCountry?: string | null;
  locationCountry?: string | null;
  communityAdmins?: Array<{
    email: string;
    password: string;
  }>;
  /** Member-facing services enabled at creation. Defaults applied by the create dialog. */
  enabledServices?: string[];
}

/** getCommunity(id: ID!): Community! */
export interface GetCommunityQueryResult {
  getCommunity: Community;
}

export const GET_COMMUNITY = gql`
  query GetCommunity($id: ID!) {
    getCommunity(id: $id) {
      id
      name
      description
      visibility
      joinPolicy
      paymentType
      communityTypeId
      communityType {
        id
        name
        description
        isEmbassy
      }
      address
      assignedAdminIds
      avatarUrl
      coverImageUrl
      communityRules
      contactEmail
      contactPhone
      countriesServed
      createdAt
      defaultGroupId
      embassyCountry
      groupCreationPermission
      locationCountry
      memberCount
      membershipStatus
      priceAmount
      priceCurrency
      updatedAt
      website
      whoCanPost
      enabledServices
      isSuspended
      isVerified
    }
  }
`;

/** Result of suspendCommunity / unsuspendCommunity (CommunityOperationResponse). */
export interface CommunitySuspensionResult {
  success: boolean;
  message?: string | null;
  timestamp?: string | null;
}

/**
 * Platform takedown of a whole community (platform admins only). Leaves
 * visibility, join policy and memberships untouched, so unsuspending restores
 * the community exactly as it was. `reason` is optional.
 */
export const SUSPEND_COMMUNITY = gql`
  mutation SuspendCommunity($input: SuspendCommunityInput!) {
    suspendCommunity(input: $input) {
      success
      message
      timestamp
    }
  }
`;

/** Lifts a platform suspension (platform admins only). */
export const UNSUSPEND_COMMUNITY = gql`
  mutation UnsuspendCommunity($input: UnsuspendCommunityInput!) {
    unsuspendCommunity(input: $input) {
      success
      message
      timestamp
    }
  }
`;

/** createCommunity mutation result. */
export interface CreateCommunityMutationResult {
  createCommunity: {
    id: string;
    name: string;
    description?: string;
    visibility: string;
    joinPolicy: string;
    paymentType?: string;
    priceAmount?: number | null;
    priceCurrency?: string | null;
    communityTypeId: string;
    whoCanPost?: string;
    groupCreationPermission?: string;
    countriesServed?: string[];
    communityRules?: string;
    contactEmail?: string;
    contactPhone?: string;
    website?: string;
    address?: string;
    embassyCountry?: string | null;
    locationCountry?: string | null;
    enabledServices?: string[] | null;
    createdAt: string;
  };
}

/** createCommunity(input: CreateCommunityInput!): Community! */
export const CREATE_COMMUNITY = gql`
  mutation CreateCommunity($input: CreateCommunityInput!) {
    createCommunity(input: $input) {
      id
      name
      description
      visibility
      joinPolicy
      paymentType
      priceAmount
      priceCurrency
      communityTypeId
      whoCanPost
      groupCreationPermission
      countriesServed
      communityRules
      contactEmail
      contactPhone
      website
      address
      embassyCountry
      locationCountry
      enabledServices
      createdAt
    }
  }
`;

/** Nested group on association detail query. */
export interface AssociationDefaultGroup {
  id: string;
  name: string;
  description?: string | null;
  privacy?: string | null;
  memberCount?: number | null;
}

/** Current user's membership on association (from getAssociation). */
export interface AssociationMyMembership {
  isMember?: boolean | null;
  role?: string | null;
  status?: string | null;
  joinedAt?: string | null;
}

/** Association (Community Service). */
export interface Association {
  id: string;
  name: string;
  /** Verified badge (org-onboarding contract §3/§7). */
  isVerified?: boolean | null;
  description?: string;
  visibility: "PUBLIC" | "PRIVATE";
  joinPolicy: "OPEN" | "REQUEST" | "APPROVAL" | "INVITE_ONLY" | "PAID";
  paymentType?: "NONE" | "ONE_TIME" | "SUBSCRIPTION";
  priceAmount?: number;
  priceCurrency?: string;
  whoCanPost?: string;
  associationTypeId?: string;
  associationType?: {
    id: string;
    name: string;
    description?: string | null;
  } | null;
  defaultGroupId?: string;
  defaultGroup?: AssociationDefaultGroup | null;
  memberCount?: number;
  membershipStatus?: string;
  myMembership?: AssociationMyMembership | null;
  avatarUrl?: string;
  coverImageUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  address?: string;
  countriesServed?: string[];
  createdAt?: string;
  updatedAt?: string;
  /** Member-facing services enabled for this association. Null/undefined on legacy records. */
  enabledServices?: string[] | null;
}

/** discoverAssociations(limit, offset, searchTerm). */
export const DISCOVER_ASSOCIATIONS = gql`
  query DiscoverAssociations($limit: Int, $offset: Int, $searchTerm: String) {
    discoverAssociations(limit: $limit, offset: $offset, searchTerm: $searchTerm) {
      associations {
        id
        name
        description
        avatarUrl
      }
      total
    }
  }
`;

/** RequestMembershipInput (entityId, entityType per EntityType enum). */
export interface RequestMembershipInput {
  entityId: string;
  entityType: "COMMUNITY" | "ASSOCIATION";
}

/** requestMembership(input: RequestMembershipInput!). */
export const REQUEST_MEMBERSHIP = gql`
  mutation RequestMembership($input: RequestMembershipInput!) {
    requestMembership(input: $input) {
      isMember
      status
    }
  }
`;

export interface CreateAssociationInput {
  name: string;
  description?: string;
  associationTypeId: string;
  joinPolicy: "OPEN" | "REQUEST" | "APPROVAL" | "INVITE_ONLY" | "PAID";
  visibility: "PUBLIC" | "PRIVATE";
  paymentType?: "NONE" | "ONE_TIME" | "SUBSCRIPTION";
  priceAmount?: number;
  priceCurrency?: string;
  whoCanPost?: string;
  countriesServed?: string[];
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  address?: string;
  communityIds?: string[];
  adminEmail?: string;
  adminPassword?: string;
  associationAdmins?: { email: string; password: string }[];
  /** Member-facing services enabled at creation. Defaults applied by the create dialog. */
  enabledServices?: string[];
}

export interface UpdateAssociationInput {
  id?: string;
  associationId?: string;
  name?: string;
  description?: string;
  joinPolicy?: "OPEN" | "REQUEST" | "APPROVAL" | "INVITE_ONLY" | "PAID";
  visibility?: "PUBLIC" | "PRIVATE";
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  address?: string;
  countriesServed?: string[];
  avatarKey?: string;
  coverKey?: string;
}

export interface AssociationMember {
  userId: string;
  role?: string;
  status: string;
  joinedAt?: string;
}

export interface MembershipActionInput {
  entityId: string;
  entityType: "COMMUNITY" | "ASSOCIATION";
  userId: string;
  reason?: string;
}

// The gateway's ApproveMembershipInput/RejectMembershipInput use DIFFERENT id
// field names (startUserId vs targetUserId) — not `userId`. These match the
// GraphQL schema exactly so the mutation variables validate.
export interface ApproveMembershipActionInput {
  entityId: string;
  entityType: "COMMUNITY" | "ASSOCIATION";
  startUserId: string;
}

export interface RejectMembershipActionInput {
  entityId: string;
  entityType: "COMMUNITY" | "ASSOCIATION";
  targetUserId: string;
  reason?: string;
}

export const CREATE_ASSOCIATION = gql`
  mutation CreateAssociation($input: CreateAssociationInput!) {
    createAssociation(input: $input) {
      id
      name
      defaultGroupId
      joinPolicy
      visibility
      createdAt
    }
  }
`;

/** updateCommunityServices(input: { communityId, services }): Community */
export interface UpdateCommunityServicesInput {
  communityId: string;
  services: string[];
}

export const UPDATE_COMMUNITY_SERVICES = gql`
  mutation UpdateCommunityServices($input: UpdateCommunityServicesInput!) {
    updateCommunityServices(input: $input) {
      id
      enabledServices
    }
  }
`;

/** updateAssociationServices(input: { associationId, services }): Association */
export interface UpdateAssociationServicesInput {
  associationId: string;
  services: string[];
}

export const UPDATE_ASSOCIATION_SERVICES = gql`
  mutation UpdateAssociationServices($input: UpdateAssociationServicesInput!) {
    updateAssociationServices(input: $input) {
      id
      enabledServices
    }
  }
`;

export const ASSIGN_MEMBER_ROLE = gql`
  mutation AssignMemberRole(
    $userId: ID!
    $entityId: ID!
    $entityType: String!
    $role: String!
  ) {
    assignMemberRole(
      userId: $userId
      entityId: $entityId
      entityType: $entityType
      role: $role
    ) {
      success
      message
    }
  }
`;

// ─── Admin Account Management ────────────────────────────────────────────

export interface AdminAccount {
  id: string;
  email: string;
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  adminType: "SYSTEM_ADMIN" | "COMMUNITY_ADMIN" | "ASSOCIATION_ADMIN" | "MODERATOR";
  roles: Array<{
    id: string;
    roleType: string;
    scopeType: "GLOBAL" | "COMMUNITY" | "ASSOCIATION";
    scopeId?: string;
  }>;
  permissions?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateAdminInput {
  email: string;
  password: string;
  adminType: "SYSTEM_ADMIN" | "COMMUNITY_ADMIN" | "ASSOCIATION_ADMIN" | "MODERATOR";
  scopeType: "GLOBAL" | "COMMUNITY" | "ASSOCIATION";
  scopeId?: string;
}

export interface UpdateAdminStatusInput {
  adminId: string;
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  reason?: string;
}

export interface AssignAdminRoleInput {
  adminId: string;
  roleType: string;
  scopeType: "GLOBAL" | "COMMUNITY" | "ASSOCIATION";
  scopeId?: string;
}

export const CREATE_ADMIN = gql`
  mutation CreateAdmin($input: CreateAdminInput!) {
    createAdmin(input: $input) {
      success
      message
      admin {
        id
        email
        status
        adminType
        roles {
          id
          roleType
          scopeType
          scopeId
        }
        permissions
      }
    }
  }
`;

export const GET_ADMIN_BY_ID = gql`
  query GetAdminById($adminId: String!) {
    getAdminById(adminId: $adminId) {
      success
      admin {
        id
        email
        status
        adminType
        roles {
          id
          roleType
          scopeType
          scopeId
        }
        permissions
        createdAt
        updatedAt
      }
    }
  }
`;

export const LIST_ADMINS = gql`
  query ListAdmins($limit: Int, $offset: Int, $status: String, $adminType: String) {
    listAdmins(limit: $limit, offset: $offset, status: $status, adminType: $adminType) {
      admins {
        id
        email
        status
        adminType
        roles {
          id
          roleType
          scopeType
          scopeId
        }
        createdAt
      }
      total
    }
  }
`;

export const UPDATE_ADMIN_STATUS = gql`
  mutation UpdateAdminStatus($input: UpdateAdminStatusInput!) {
    updateAdminStatus(input: $input) {
      success
      message
    }
  }
`;

export const ASSIGN_ADMIN_ROLE_MUTATION = gql`
  mutation AssignAdminRole($input: AssignAdminRoleInput!) {
    assignAdminRole(input: $input) {
      success
      message
      assignment {
        id
        roleType
        scopeType
        scopeId
      }
    }
  }
`;

export const REVOKE_ADMIN_ROLE_MUTATION = gql`
  mutation RevokeAdminRole($roleAssignmentId: String!, $reason: String) {
    revokeAdminRole(roleAssignmentId: $roleAssignmentId, reason: $reason) {
      success
      message
    }
  }
`;

// ─── Community Type Management ────────────────────────────────────────────

export interface CommunityType {
  id: string;
  name: string;
  description?: string;
  isEmbassy?: boolean;
  createdAt?: string;
}

export interface CreateCommunityTypeInput {
  name: string;
  description?: string;
  isEmbassy?: boolean;
}

export const CREATE_COMMUNITY_TYPE = gql`
  mutation CreateCommunityType($input: CreateCommunityTypeInput!) {
    createCommunityType(input: $input) {
      id
      name
      description
      isEmbassy
    }
  }
`;

export const LIST_COMMUNITY_TYPES = gql`
  query ListCommunityTypes {
    listCommunityTypes {
      id
      name
      description
      isEmbassy
    }
  }
`;

export const DELETE_COMMUNITY_TYPE = gql`
  mutation DeleteCommunityType($id: String!) {
    deleteCommunityType(id: $id) {
      success
      message
    }
  }
`;

// ─── Association Type Management ────────────────────────────────────────────

export interface AssociationType {
  id: string;
  name: string;
  description?: string;
  createdAt?: string;
}

export interface CreateAssociationTypeInput {
  name: string;
  description?: string;
}

export const CREATE_ASSOCIATION_TYPE = gql`
  mutation CreateAssociationType($input: CreateAssociationTypeInput!) {
    createAssociationType(input: $input) {
      id
      name
      description
    }
  }
`;

export const LIST_ASSOCIATION_TYPES = gql`
  query ListAssociationTypes {
    listAssociationTypes {
      id
      name
      description
    }
  }
`;

export const DELETE_ASSOCIATION_TYPE = gql`
  mutation DeleteAssociationType($id: String!) {
    deleteAssociationType(id: $id) {
      success
      message
    }
  }
`;

// ─── Association Management ──────────────────────────────────────────────────

export const GET_ASSOCIATION = gql`
  query GetAssociation($id: ID!) {
    getAssociation(id: $id) {
      id
      name
      description
      visibility
      joinPolicy
      avatarUrl
      coverImageUrl
      createdAt
      updatedAt
      memberCount
      associationTypeId
      contactEmail
      contactPhone
      website
      address
      countriesServed
      enabledServices
      defaultGroupId
      isVerified
      associationType {
        id
        name
        description
      }
      myMembership {
        isMember
        role
        status
        joinedAt
      }
      membershipStatus
      defaultGroup {
        id
        name
        description
        privacy
        memberCount
      }
    }
  }
`;

export const SEARCH_ASSOCIATIONS = gql`
  query SearchAssociations($input: SearchAssociationsInput) {
    searchAssociations(input: $input) {
      associations {
        id
        name
        description
        memberCount
        joinPolicy
        visibility
        associationTypeId
        contactEmail
        contactPhone
        website
        address
        countriesServed
        membershipStatus
        avatarUrl
        coverImageUrl
        createdAt
      }
      total
      page
      limit
    }
  }
`;

export const UPDATE_ASSOCIATION = gql`
  mutation UpdateAssociation($input: UpdateAssociationInput!) {
    updateAssociation(input: $input) {
      id
      name
      joinPolicy
      visibility
      updatedAt
    }
  }
`;

export const LINK_ASSOCIATION = gql`
  mutation LinkAssociation($input: LinkAssociationInput!) {
    linkAssociation(input: $input) {
      success
      message
    }
  }
`;

export const UNLINK_ASSOCIATION = gql`
  mutation UnlinkAssociation($input: UnlinkAssociationInput!) {
    unlinkAssociation(input: $input) {
      success
      message
    }
  }
`;

export const APPROVE_MEMBERSHIP = gql`
  mutation ApproveMembership($input: ApproveMembershipInput!) {
    approveMembership(input: $input) {
      success
      message
    }
  }
`;

export const REJECT_MEMBERSHIP = gql`
  mutation RejectMembership($input: RejectMembershipInput!) {
    rejectMembership(input: $input) {
      success
      message
    }
  }
`;

export const REMOVE_MEMBER = gql`
  mutation RemoveMember($input: RemoveMemberInput!) {
    removeMember(input: $input) {
      success
      message
    }
  }
`;

export const INVITE_MEMBER = gql`
  mutation InviteMember($input: InviteMemberInput!) {
    inviteMember(input: $input) {
      success
      message
    }
  }
`;

export const GET_ASSOCIATION_MEMBERS = gql`
  query GetAssociationMembers(
    $associationId: ID!
    $page: Int
    $limit: Int
    $offset: Int
    $status: String
  ) {
    getAssociationMembers(
      associationId: $associationId
      page: $page
      limit: $limit
      offset: $offset
      status: $status
    ) {
      members {
        userId
        role
        status
        joinedAt
      }
      total
      hasMore
      page
    }
  }
`;

export const GET_PENDING_MEMBERSHIP_REQUESTS = gql`
  query GetPendingMembershipRequests(
    $entityId: ID!
    $entityType: String!
    $limit: Int
    $offset: Int
  ) {
    getPendingMembershipRequests(
      entityId: $entityId
      entityType: $entityType
      limit: $limit
      offset: $offset
    ) {
      requests {
        userId
        requestedAt
        message
      }
      total
      hasMore
    }
  }
`;

export const GET_ASSOCIATION_AVATAR_UPLOAD_URL = gql`
  mutation GetAssociationAvatarUploadUrl(
    $associationId: ID!
    $filename: String!
    $contentType: String!
  ) {
    getAssociationAvatarUploadUrl(
      associationId: $associationId
      filename: $filename
      contentType: $contentType
    ) {
      uploadUrl
      fileUrl
    }
  }
`;

/** Banner / cover image; mirrors avatar upload shape (`uploadUrl` + `fileUrl`). */
export const GET_ASSOCIATION_COVER_UPLOAD_URL = gql`
  mutation GetAssociationCoverUploadUrl(
    $associationId: ID!
    $filename: String!
    $contentType: String!
  ) {
    getAssociationCoverUploadUrl(
      associationId: $associationId
      filename: $filename
      contentType: $contentType
    ) {
      uploadUrl
      fileUrl
    }
  }
`;

// ─── Enforcement (Admin Module — Cross-Service) ──────────────────────────────

/** Platform-level user ban (cross-service). Different from community-scoped BanUser. */
export const ADMIN_BAN_USER = gql`
  mutation AdminBanUser($userId: String!, $reason: String!, $permanent: Boolean) {
    adminBanUser(userId: $userId, reason: $reason, permanent: $permanent) {
      success
      error
    }
  }
`;

/**
 * Suspend a user account — reversible enforcement, weaker than a ban.
 *
 * `durationDays` is optional: omit it for an indefinite suspension that ends
 * only when an admin lifts it. When set, the server returns `suspendedUntil`
 * so the console can show the expiry instead of implying it is permanent.
 */
export const ADMIN_SUSPEND_USER = gql`
  mutation AdminSuspendUser($userId: ID!, $reason: String!, $durationDays: Int) {
    adminSuspendUser(userId: $userId, reason: $reason, durationDays: $durationDays) {
      success
      message
      status
      statusReason
      statusSetAt
      suspendedUntil
    }
  }
`;

/** Lift a suspension. `reason` is optional and is kept for the audit trail. */
export const ADMIN_UNSUSPEND_USER = gql`
  mutation AdminUnsuspendUser($userId: ID!, $reason: String) {
    adminUnsuspendUser(userId: $userId, reason: $reason) {
      success
      message
      status
      statusReason
      statusSetAt
      suspendedUntil
    }
  }
`;

/**
 * Trigger the platform's password-reset email for a user.
 *
 * The admin never sees or sets the password: the server mails a reset link and
 * returns only a MASKED address (`j***@example.com`), enough to confirm the
 * mail went to the intended account without the console echoing the full
 * address back into an admin screenshot.
 */
export const ADMIN_SEND_PASSWORD_RESET_EMAIL = gql`
  mutation AdminSendPasswordResetEmail($userId: ID!) {
    adminSendPasswordResetEmail(userId: $userId) {
      success
      message
      sentToEmailMasked
    }
  }
`;

/**
 * Set / clear a MANUAL legal hold on a user account (GDPR Art. 17(3)(e)).
 *
 * A held account is skipped by the nightly retention purge and re-evaluated the
 * next night, so a hold DEFERS a deletion — it never cancels it. `reason` is
 * required by the server when `hold` is true; it is what the audit ledger keeps.
 */
export const SET_USER_LEGAL_HOLD = gql`
  mutation SetUserLegalHold($userId: ID!, $hold: Boolean!, $reason: String) {
    setUserLegalHold(userId: $userId, hold: $hold, reason: $reason) {
      success
      message
      legalHold
      legalHoldReason
      legalHoldSetAt
    }
  }
`;

/**
 * Lists users who have requested account deletion (GDPR "delete my account").
 * `status` filters by deletion lifecycle stage: PENDING_DELETION (in the 30-day
 * reversible grace window) or PURGING (window expired, cascade erase in flight).
 * Dates are ISO strings; `legalHold` true means a hold is deferring the purge.
 */
export const ADMIN_LIST_DELETION_REQUESTS = gql`
  query AdminListDeletionRequests($limit: Int, $offset: Int, $status: String) {
    adminListDeletionRequests(limit: $limit, offset: $offset, status: $status) {
      items {
        userId
        email
        deletionStatus
        deletionScheduledAt
        purgeAfter
        daysRemaining
        deletionReason
        legalHold
        legalHoldReason
      }
      total
      hasMore
    }
  }
`;

export const ADMIN_BAN_VENDOR = gql`
  mutation AdminBanVendor($vendorId: String!, $reason: String!, $permanent: Boolean) {
    adminBanVendor(vendorId: $vendorId, reason: $reason, permanent: $permanent) {
      success
      error
    }
  }
`;

/** contentType: USER | POST | COMMENT | COMMUNITY | ASSOCIATION | MESSAGE | VENDOR */
export const ADMIN_REMOVE_CONTENT = gql`
  mutation AdminRemoveContent($contentType: String!, $contentId: String!, $reason: String!, $reportId: ID) {
    adminRemoveContent(contentType: $contentType, contentId: $contentId, reason: $reason, reportId: $reportId) {
      success
      error
    }
  }
`;

/** Resolve or dismiss up to 100 reports in one call; per-report refusals come back in `failures`. */
export const BULK_UPDATE_REPORT_STATUS = gql`
  mutation BulkUpdateReportStatus($input: BulkUpdateReportStatusInput!) {
    bulkUpdateReportStatus(input: $input) {
      succeeded
      failed
      failures {
        reportId
        message
      }
    }
  }
`;

/** Remove the reported post/comment of up to 100 reports and close each report as resolved. */
export const BULK_REMOVE_REPORTED_CONTENT = gql`
  mutation BulkRemoveReportedContent($input: BulkRemoveReportedContentInput!) {
    bulkRemoveReportedContent(input: $input) {
      succeeded
      failed
      failures {
        reportId
        message
      }
    }
  }
`;

export const ADMIN_FORCE_RELEASE_ESCROW = gql`
  mutation AdminForceReleaseEscrow($escrowId: String!, $reason: String!) {
    adminForceReleaseEscrow(escrowId: $escrowId, reason: $reason) {
      success
      error
    }
  }
`;

export const ADMIN_RESOLVE_DISPUTE = gql`
  mutation AdminResolveDispute($disputeId: String!, $outcome: String!, $notes: String) {
    adminResolveDispute(disputeId: $disputeId, outcome: $outcome, notes: $notes) {
      success
      error
    }
  }
`;

export const BULK_BAN_USERS = gql`
  mutation BulkBanUsers($userIds: [String]!, $reason: String!) {
    bulkBanUsers(userIds: $userIds, reason: $reason) {
      successCount
      failureCount
      failures
    }
  }
`;

export const BULK_REMOVE_CONTENT = gql`
  mutation BulkRemoveContent($postIds: [String]!, $reason: String) {
    bulkRemoveContent(postIds: $postIds, reason: $reason) {
      successCount
      failureCount
      failures
    }
  }
`;

// ─── Role Definitions ────────────────────────────────────────────────────────

export interface RoleDefinition {
  id: string;
  name: string;
  description?: string;
  scopeType: string;
  scopeId: string;
  permissions: string[];
  isSystem: boolean;
}

export interface CreateRoleDefinitionInput {
  name: string;
  description?: string;
  scopeType: string;
  scopeId: string;
  permissions: string[];
}

export const GET_ROLE_DEFINITIONS = gql`
  query GetRoleDefinitions($scopeType: String, $scopeId: String, $createdBy: String) {
    getRoleDefinitions(scopeType: $scopeType, scopeId: $scopeId, createdBy: $createdBy) {
      success
      message
      roles {
        id
        name
        description
        scopeType
        scopeId
        permissions
        isSystem
      }
    }
  }
`;

export const CREATE_ROLE_DEFINITION = gql`
  mutation CreateRoleDefinition($input: CreateRoleDefinitionInput!) {
    createRoleDefinition(input: $input) {
      success
      message
    }
  }
`;

export interface UpdateRoleDefinitionInput {
  roleId: string;
  name: string;
  description?: string;
  permissions: string[];
}

export const UPDATE_ROLE_DEFINITION = gql`
  mutation UpdateRoleDefinition($input: UpdateRoleDefinitionInput!) {
    updateRoleDefinition(input: $input)
  }
`;

export const DELETE_ROLE_DEFINITION = gql`
  mutation DeleteRoleDefinition($roleId: String!) {
    deleteRoleDefinition(roleId: $roleId)
  }
`;

// ─── Extended Community Operations ───────────────────────────────────────────

export interface UpdateCommunityInput {
  name?: string;
  description?: string;
  whoCanPost?: string;
  groupCreationPermission?: string;
  countriesServed?: string[];
  communityRules?: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  address?: string;
  embassyCountry?: string;
  locationCountry?: string;
  communityTypeId?: string;
}

export interface CommunityMutationPayload {
  success: boolean;
  community?: {
    id: string;
    name: string;
    description?: string;
    communityTypeId?: string;
    whoCanPost?: string;
    groupCreationPermission?: string;
    countriesServed?: string[];
    communityRules?: string;
    contactEmail?: string;
    contactPhone?: string;
    website?: string;
    address?: string;
    embassyCountry?: string | null;
    locationCountry?: string | null;
  } | null;
  errors: string[];
}

export const UPDATE_COMMUNITY = gql`
  mutation UpdateCommunity($id: ID!, $input: UpdateCommunityInput!) {
    updateCommunity(id: $id, input: $input) {
      success
      community {
        id
        name
        description
        communityTypeId
        whoCanPost
        groupCreationPermission
        countriesServed
        communityRules
        contactEmail
        contactPhone
        website
        address
        embassyCountry
        locationCountry
      }
      errors
    }
  }
`;

export interface UpdateCommunityVisibilityInput {
  communityId: string;
  visibility: string;
}

export interface UpdateCommunityJoinPolicyInput {
  communityId: string;
  joinPolicy: string;
  priceAmount?: number | null;
  priceCurrency?: string | null;
  paymentType?: string | null;
}

export const UPDATE_COMMUNITY_VISIBILITY = gql`
  mutation UpdateCommunityVisibility($input: UpdateCommunityVisibilityInput!) {
    updateCommunityVisibility(input: $input) {
      id
      visibility
    }
  }
`;

export const UPDATE_COMMUNITY_JOIN_POLICY = gql`
  mutation UpdateCommunityJoinPolicy($input: UpdateCommunityJoinPolicyInput!) {
    updateCommunityJoinPolicy(input: $input) {
      id
      joinPolicy
      priceAmount
      priceCurrency
    }
  }
`;

/** assignCommunityAdmin / assignAssociationAdmin (entity-scoped admin provisioning). */
export interface AssignAdminInput {
  entityId: string;
  email: string;
  password: string;
}

export interface AssignAdminPayload {
  success: boolean;
  adminId?: string;
  email?: string;
  message?: string;
}

export const ASSIGN_COMMUNITY_ADMIN = gql`
  mutation AssignCommunityAdmin($input: AssignAdminInput!) {
    assignCommunityAdmin(input: $input) {
      success
      adminId
      email
      message
    }
  }
`;

export const ASSIGN_ASSOCIATION_ADMIN = gql`
  mutation AssignAssociationAdmin($input: AssignAdminInput!) {
    assignAssociationAdmin(input: $input) {
      success
      adminId
      email
      message
    }
  }
`;

/**
 * Lean association lookup for pickers: platform admins see every association
 * (`searchAssociations` runs as super admin), searched server-side by name.
 * Only what a picker shows — no contact details ride along.
 */
export const SEARCH_ASSOCIATION_OPTIONS = gql`
  query SearchAssociationOptions($input: SearchAssociationsInput) {
    searchAssociations(input: $input) {
      associations {
        id
        name
      }
      total
    }
  }
`;

export interface AssociationOption {
  id: string;
  name: string;
}

export interface SearchAssociationOptionsData {
  searchAssociations: { associations: AssociationOption[]; total: number } | null;
}

/**
 * One community's record as an inline export. `fileName` is not selected: the
 * server builds it from the community id, and a download bar is somewhere a
 * person reads it — the client names the file after the community instead.
 */
export const EXPORT_COMMUNITY_DATA = gql`
  mutation ExportCommunityData($communityId: ID!, $format: String) {
    exportCommunityData(communityId: $communityId, format: $format) {
      success
      format
      content
    }
  }
`;

/** Several communities' records as one inline export. Always pass `ids` — without them the server exports an arbitrary first 100. */
export const BULK_EXPORT_COMMUNITIES = gql`
  mutation BulkExportCommunities($ids: [ID!], $format: String) {
    bulkExportCommunities(ids: $ids, format: $format) {
      success
      format
      content
    }
  }
`;

export interface CommunityExportPayload {
  success: boolean;
  format: string;
  content: string;
}

export const SOFT_DELETE_COMMUNITY = gql`
  mutation SoftDeleteCommunity($communityId: ID!) {
    softDeleteCommunity(communityId: $communityId) {
      success
      message
      deletedAt
    }
  }
`;

export const RESTORE_COMMUNITY = gql`
  mutation RestoreCommunity($communityId: ID!) {
    restoreCommunity(communityId: $communityId) {
      success
      message
      restoredAt
    }
  }
`;

export const SEARCH_COMMUNITIES_ADVANCED = gql`
  query SearchCommunitiesAdvanced(
    $searchTerm: String
    $communityTypeId: String
    $visibility: String
    $country: String
    $limit: Int
    $offset: Int
  ) {
    searchCommunitiesAdvanced(
      searchTerm: $searchTerm
      communityTypeId: $communityTypeId
      visibility: $visibility
      country: $country
      limit: $limit
      offset: $offset
    ) {
      communities {
        id
        name
        description
        visibility
        joinPolicy
        communityTypeId
        communityType { id name isEmbassy }
        memberCount
        createdAt
        avatarUrl
      }
      total
    }
  }
`;

// ─── Community Moderation ─────────────────────────────────────────────────────

/** Community-scoped ban (different from platform-level ADMIN_BAN_USER). */
export const COMMUNITY_BAN_USER = gql`
  mutation CommunityBanUser($userId: String!, $entityId: String!, $entityType: String!, $reason: String) {
    banUser(input: { userId: $userId, entityId: $entityId, entityType: $entityType, reason: $reason }) {
      success
      message
      bannedAt
    }
  }
`;

export const COMMUNITY_UNBAN_USER = gql`
  mutation CommunityUnbanUser($userId: String!, $entityId: String!, $entityType: String!) {
    unbanUser(input: { userId: $userId, entityId: $entityId, entityType: $entityType }) {
      success
      message
      unbannedAt
    }
  }
`;

export const SUSPEND_MEMBER = gql`
  mutation SuspendMember($userId: String!, $entityId: String!, $entityType: String!, $reason: String) {
    suspendMember(input: { userId: $userId, entityId: $entityId, entityType: $entityType, reason: $reason }) {
      success
      message
      suspendedAt
    }
  }
`;

export const UNSUSPEND_MEMBER = gql`
  mutation UnsuspendMember($userId: String!, $entityId: String!, $entityType: String!) {
    unsuspendMember(input: { userId: $userId, entityId: $entityId, entityType: $entityType }) {
      success
      message
      unsuspendedAt
    }
  }
`;

export const TRANSFER_OWNERSHIP = gql`
  mutation TransferOwnership(
    $currentOwnerId: String!
    $newOwnerId: String!
    $entityId: String!
    $entityType: String!
  ) {
    transferOwnership(input: {
      currentOwnerId: $currentOwnerId
      newOwnerId: $newOwnerId
      entityId: $entityId
      entityType: $entityType
    }) {
      success
      message
      timestamp
    }
  }
`;

export const GET_MODERATION_LOGS = gql`
  query GetModerationLogs($entityId: ID!, $entityType: String!, $limit: Int, $offset: Int) {
    getModerationLogs(entityId: $entityId, entityType: $entityType, limit: $limit, offset: $offset) {
      id
      entityId
      entityType
      action
      performedBy
      targetUser
      details
      createdAt
    }
  }
`;

/**
 * NOTE: getBannedUsers returns a BARE ARRAY ([BannedUser!]!) with a hard 200-row
 * server cap and NO pagination wrapper — no `total`, no `hasMore`. Do not add
 * limit/offset/hasMore here; there is nothing on the schema to select. If ban
 * lists ever need paging, the gateway must first wrap this in a response type.
 */
export const GET_BANNED_USERS_LIST = gql`
  query GetBannedUsers($entityId: ID!, $entityType: String!) {
    getBannedUsers(entityId: $entityId, entityType: $entityType) {
      userId
      bannedBy
      reason
      bannedAt
    }
  }
`;

/**
 * NOTE: getSuspendedUsers returns a BARE ARRAY ([SuspendedUser!]!) with a hard
 * 200-row server cap and NO pagination wrapper — same as getBannedUsers above.
 * No `hasMore`/`total` to select; left un-paginated by design.
 */
export const GET_SUSPENDED_USERS_LIST = gql`
  query GetSuspendedUsers($entityId: ID!, $entityType: String!) {
    getSuspendedUsers(entityId: $entityId, entityType: $entityType) {
      userId
      suspendedBy
      reason
      suspendedAt
    }
  }
`;

export const LIST_COMMUNITY_MEMBERS = gql`
  query ListCommunityMembers($communityId: ID!, $limit: Int, $offset: Int) {
    listCommunityMembers(communityId: $communityId, limit: $limit, offset: $offset) {
      members {
        userId
        role
        status
        joinedAt
      }
      total
      hasMore
    }
  }
`;

export const LIST_COMMUNITY_ADMINS = gql`
  query ListCommunityAdmins($communityId: ID!, $limit: Int, $offset: Int) {
    listCommunityAdmins(communityId: $communityId, limit: $limit, offset: $offset) {
      admins {
        id
        email
        status
        adminType
        roles {
          id
          roleType
          scopeType
          scopeId
        }
      }
    }
  }
`;

export const LIST_COMMUNITY_ASSOCIATIONS = gql`
  query ListCommunityAssociations($communityId: ID!, $limit: Int, $offset: Int) {
    listCommunityAssociations(communityId: $communityId, limit: $limit, offset: $offset) {
      associations {
        id
        name
        description
      }
      total
    }
  }
`;

export const LIST_ASSOCIATION_MEMBERS = gql`
  query ListAssociationMembers($associationId: ID!, $limit: Int, $offset: Int) {
    listAssociationMembers(associationId: $associationId, limit: $limit, offset: $offset) {
      members {
        userId
        role
        status
        joinedAt
      }
      total
      hasMore
    }
  }
`;

export const SEARCH_MEMBERS = gql`
  query SearchMembers($entityId: ID!, $entityType: String!, $searchTerm: String!, $limit: Int) {
    searchMembers(entityId: $entityId, entityType: $entityType, searchTerm: $searchTerm, limit: $limit) {
      userId
      role
      status
      joinedAt
    }
  }
`;

// ─── Community / Association Upload URLs ─────────────────────────────────────

export const GET_COMMUNITY_AVATAR_UPLOAD_URL = gql`
  mutation GetCommunityAvatarUploadUrl($communityId: ID!, $filename: String!, $contentType: String!) {
    getCommunityAvatarUploadUrl(communityId: $communityId, filename: $filename, contentType: $contentType) {
      uploadUrl
      fileUrl
    }
  }
`;

export const GET_COMMUNITY_COVER_UPLOAD_URL = gql`
  mutation GetCommunityCoverUploadUrl($communityId: ID!, $filename: String!, $contentType: String!) {
    getCommunityCoverUploadUrl(communityId: $communityId, filename: $filename, contentType: $contentType) {
      uploadUrl
      fileUrl
    }
  }
`;

export const DELETE_ENTITY_IMAGE = gql`
  mutation DeleteEntityImage($entityId: ID!, $entityType: String!, $imageType: String!) {
    deleteEntityImage(entityId: $entityId, entityType: $entityType, imageType: $imageType) {
      success
      message
      timestamp
    }
  }
`;

// ─── Dispute & Escrow Management ──────────────────────────────────────────────

export interface AdminDispute {
  id: string;
  paymentIntentId?: string;
  escrowId?: string;
  status: "OPEN" | "UNDER_REVIEW" | "RESOLVED" | "CLOSED" | "ESCALATED";
  reason?: string;
  description?: string;
  resolution?: string;
  raisedBy?: string;
  resolvedBy?: string;
  createdAt: string;
  resolvedAt?: string;
  // Extended display fields used in the UI table / detail sheet
  type?: string;
  title_summary?: string;
  priority?: string;
  raised_by?: string;
  assigned_admin?: string;
  related_entity?: string;
  created_at?: string;
}

export interface AdminEscrow {
  id: string;
  paymentIntentId?: string;
  status:
    | "PENDING"
    | "HELD"
    | "RELEASED"
    | "REFUNDED"
    | "FROZEN"
    | "DISPUTED";
  totalAmount: number;
  /** Convenience alias some views read instead of totalAmount. */
  amount?: number;
  releasedAmount?: number;
  remainingAmount?: number;
  currency?: string;
  releaseMode?: string;
  disputeId?: string;
  buyerId?: string;
  sellerId?: string;
  frozenAt?: string;
  releasedAt?: string;
  createdAt: string;
}

export const ADMIN_LIST_DISPUTES = gql`
  query AdminListDisputes($status: String, $page: Int, $limit: Int) {
    adminListDisputes(status: $status, page: $page, limit: $limit) {
      disputes {
        id
        paymentIntentId
        escrowId
        status
        reason
        description
        resolution
        raisedBy
        resolvedBy
        createdAt
        resolvedAt
      }
      total
    }
  }
`;

export const ADMIN_LIST_ESCROWS = gql`
  query AdminListEscrows($status: String, $page: Int, $limit: Int) {
    adminListEscrows(status: $status, page: $page, limit: $limit) {
      escrows {
        id
        paymentIntentId
        status
        totalAmount
        releasedAmount
        remainingAmount
        currency
        releaseMode
        disputeId
        frozenAt
        createdAt
      }
      total
    }
  }
`;

// ── Escrow Attachments ────────────────────────────────────────────────────────

export interface EscrowAttachment {
  id: string;
  escrowId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  uploadedById: string;
  uploadedByName: string;
  url: string;
  createdAt: string;
}

export interface EscrowAttachmentListResponse {
  items: EscrowAttachment[];
  total: number;
}

export const GET_ESCROW_ATTACHMENTS = gql`
  query GetEscrowAttachments($escrowId: String!, $limit: Int, $offset: Int) {
    getEscrowAttachments(escrowId: $escrowId, limit: $limit, offset: $offset) {
      items {
        id
        escrowId
        fileName
        fileType
        fileSize
        uploadedById
        uploadedByName
        url
        createdAt
      }
      total
    }
  }
`;

export const ADMIN_FREEZE_ESCROW = gql`
  mutation AdminFreezeEscrow($escrowId: String!, $disputeId: String!, $reason: String!) {
    adminFreezeEscrow(escrowId: $escrowId, disputeId: $disputeId, reason: $reason) {
      success
      message
    }
  }
`;

export const ADMIN_UNFREEZE_ESCROW = gql`
  mutation AdminUnfreezeEscrow($escrowId: String!, $disputeId: String!) {
    adminUnfreezeEscrow(escrowId: $escrowId, disputeId: $disputeId) {
      success
      message
    }
  }
`;

export const ADMIN_UNBAN_USER = gql`
  mutation AdminUnbanUser($userId: String!, $reason: String) {
    adminUnbanUser(userId: $userId, reason: $reason) {
      success
      message
    }
  }
`;

// ─── System Alerts & Performance Metrics ─────────────────────────────────────

export interface SystemAlert {
  id: string;
  type: string;
  component: string;
  severity: string;
  timestamp: string;
  status: string;
  message?: string;
}

export const GET_SYSTEM_ALERTS = gql`
  query GetSystemAlerts {
    getSystemAlerts {
      id
      type
      component
      severity
      timestamp
      status
      message
    }
  }
`;

export const ACKNOWLEDGE_ALERT = gql`
  mutation AcknowledgeAlert($id: ID!, $note: String!) {
    acknowledgeAlert(id: $id, note: $note) {
      success
      message
    }
  }
`;

export interface PerformanceMetricPoint {
  label: string;
  value: number;
  unit?: string;
  timestamp?: string;
}

export const GET_PERFORMANCE_METRICS = gql`
  query GetPerformanceMetrics {
    getPerformanceMetrics {
      label
      value
      unit
      timestamp
    }
  }
`;

// ─── Community Engagement Stats (time-series + top communities) ──────────────

export interface EngagementDataPoint {
  date: string;
  posts: number;
  reactions: number;
  comments: number;
}

export interface CommunityEngagementStatFull {
  communityId: string;
  communityName: string;
  posts: number;
  reactions: number;
  comments: number;
  activeMembers: number;
}

export interface CommunityEngagementStatsData {
  byDay: EngagementDataPoint[];
  topCommunities: CommunityEngagementStatFull[];
}

export const GET_COMMUNITY_ENGAGEMENT_STATS = gql`
  query GetCommunityEngagementStats($period: String) {
    getCommunityEngagementStatsFull(period: $period) {
      byDay {
        date
        posts
        reactions
        comments
      }
      topCommunities {
        communityId
        communityName
        posts
        reactions
        comments
        activeMembers
      }
    }
  }
`;

// ─── Association Ranking ──────────────────────────────────────────────────────

export interface AssociationRankingItem {
  associationId: string;
  associationName: string;
  communityName: string;
  posts: number;
  opportunities: number;
  vendors: number;
  reactions: number;
}

export interface AssociationRankingData {
  items: AssociationRankingItem[];
}

export const GET_TOP_ASSOCIATIONS = gql`
  query GetTopAssociations($limit: Int) {
    getTopAssociations(limit: $limit) {
      items {
        associationId
        associationName
        communityName
        posts
        opportunities
        vendors
        reactions
      }
    }
  }
`;

// ─── Dashboard Stats & System Health ─────────────────────────────────────────

export interface DashboardStats {
  totalUsers: number;
  activeUsers: number;
  totalVendors: number;
  activeVendors: number;
  totalOrders: number;
  pendingOrders: number;
  openDisputes: number;
  pendingEscrows: number;
  totalCommunities: number;
  totalAssociations: number;
  activeModerationCases: number;
  pendingBanAppeals: number;
  generatedAt: string;
}

export interface SystemHealthService {
  service: string;
  // Backend may report any of these states; the UI normalizes via toLowerCase().
  status: "healthy" | "up" | "warning" | "degraded" | "down";
  latencyMs?: number;
  error?: string;
  category?: string;
}

export interface SystemHealth {
  overallStatus: "healthy" | "degraded";
  services: SystemHealthService[];
  checkedAt: string;
}

export interface AnalyticsDayPoint {
  date: string;
  value: number;
}

export interface PlatformAnalytics {
  period: string;
  contentRemovedCount: number;
  usersBanned: number;
  registrationsByDay: AnalyticsDayPoint[];
  ordersByDay: AnalyticsDayPoint[];
  generatedAt: string;
}

export const GET_DASHBOARD_STATS = gql`
  query GetDashboardStats {
    getDashboardStats {
      totalUsers
      activeUsers
      totalVendors
      activeVendors
      totalOrders
      pendingOrders
      openDisputes
      pendingEscrows
      totalCommunities
      totalAssociations
      activeModerationCases
      pendingBanAppeals
      generatedAt
    }
  }
`;

export const GET_SYSTEM_HEALTH = gql`
  query GetSystemHealth {
    getSystemHealth {
      overallStatus
      services {
        service
        status
        latencyMs
        error
        category
      }
      checkedAt
    }
  }
`;

export const GET_PLATFORM_ANALYTICS = gql`
  query GetPlatformAnalytics($period: String!) {
    getPlatformAnalytics(period: $period) {
      period
      contentRemovedCount
      usersBanned
      registrationsByDay {
        date
        value
      }
      ordersByDay {
        date
        value
      }
      generatedAt
    }
  }
`;

// ─── Platform Settings ────────────────────────────────────────────────────────

export interface PlatformSetting {
  key: string;
  value: string;
  category: string;
  description?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface SetPlatformSettingInput {
  key: string;
  value: string;
}

export const GET_PLATFORM_SETTINGS = gql`
  query GetPlatformSettings($category: String) {
    getPlatformSettings(category: $category) {
      key
      value
      category
      description
      updatedBy
      updatedAt
    }
  }
`;

export const SET_PLATFORM_SETTING = gql`
  mutation SetPlatformSetting($input: SetPlatformSettingInput!) {
    setPlatformSetting(input: $input) {
      key
      value
      category
      updatedBy
      updatedAt
    }
  }
`;

export const GET_PLATFORM_SETTING = gql`
  query GetPlatformSetting($key: String!) {
    getPlatformSetting(key: $key) {
      key
      value
      category
      description
      updatedBy
      updatedAt
    }
  }
`;

export interface SetBatchPlatformSettingsInput {
  settings: SetPlatformSettingInput[];
}

export const SET_BATCH_PLATFORM_SETTINGS = gql`
  mutation SetBatchPlatformSettings($input: SetBatchPlatformSettingsInput!) {
    setBatchPlatformSettings(input: $input) {
      key
      value
      category
      updatedBy
      updatedAt
    }
  }
`;

// ─── Broadcast / Campaign Notifications ──────────────────────────────────────

export interface BroadcastCampaign {
  id: string;
  title: string;
  body: string;
  targetAudience: "ALL_USERS" | "VENDORS" | "SPECIFIC_USERS";
  status: "DRAFT" | "SENT" | "FAILED" | "SCHEDULED";
  sentBy?: string;
  recipientCount?: number;
  createdAt: string;
  sentAt?: string;
  /** Channels the campaign was/will be delivered on (PUSH, IN_APP, EMAIL). Nullable in output. */
  channels?: string[] | null;
  /** ISO timestamp for a scheduled send; null/absent = sent immediately. */
  scheduledAt?: string | null;
}

export interface SendBroadcastInput {
  title: string;
  body: string;
  targetAudience: "ALL_USERS" | "VENDORS" | "SPECIFIC_USERS";
  targetUserIds?: string[];
  /** Delivery channels; values from "PUSH","IN_APP","EMAIL". Default ["PUSH","IN_APP"]. */
  channels?: string[];
  /** ISO timestamp; null/absent = send now. */
  scheduledAt?: string | null;
}

export const GET_BROADCAST_CAMPAIGNS = gql`
  query GetBroadcastCampaigns($page: Int, $limit: Int) {
    getBroadcastCampaigns(page: $page, limit: $limit) {
      campaigns {
        id
        title
        body
        targetAudience
        status
        sentBy
        recipientCount
        createdAt
        sentAt
        channels
        scheduledAt
      }
      total
    }
  }
`;

export const SEND_BROADCAST = gql`
  mutation SendBroadcast($input: SendBroadcastInput!) {
    sendBroadcast(input: $input) {
      id
      title
      body
      targetAudience
      status
      sentBy
      recipientCount
      createdAt
      sentAt
      channels
      scheduledAt
    }
  }
`;

// ─── Admin Notification Creation (create in-app alert + template) ─────────────

export interface CreateInAppNotificationInput {
  title: string;
  body: string;
  type: string;
  priority: string;
  targetAudience: string;
  active: boolean;
}

export const CREATE_IN_APP_NOTIFICATION = gql`
  mutation CreateInAppNotification($input: CreateInAppNotificationInput!) {
    createInAppNotification(input: $input) {
      id
      title
      type
      priority
      targetAudience
      active
      viewCount
      createdAt
    }
  }
`;

export interface CreateNotificationTemplateInput {
  name: string;
  type: string;
  category: string;
  titleTemplate?: string;
  bodyTemplate: string;
}

export const CREATE_NOTIFICATION_TEMPLATE = gql`
  mutation CreateNotificationTemplate($input: CreateNotificationTemplateInput!) {
    createNotificationTemplate(input: $input) {
      id
      name
      type
      category
      usageCount
      status
      lastUpdatedAt
    }
  }
`;

// ─── Support Ticketing ────────────────────────────────────────────────────────
// @deprecated legacy ticket model — replaced by support cases (support-service).
// See the "Support Cases (support-service)" block at the bottom of this file and
// src/hooks/admin/useSupportCases.ts. Kept in place to avoid breaking any code
// still pointing at the legacy gateway endpoints.

export interface TicketMessage {
  id: string;
  ticketId?: string;
  senderId: string;
  senderType: string;
  message: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  subject: string;
  description?: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  category: "GENERAL" | "PAYMENT" | "ACCOUNT" | "VENDOR" | "CONTENT" | "OTHER";
  submittedBy?: string;
  assignedTo?: string;
  createdAt: string;
  resolvedAt?: string;
  messages?: TicketMessage[];
}

export interface CreateSupportTicketInput {
  subject: string;
  description: string;
  category?: string;
  priority?: string;
}

export interface UpdateSupportTicketInput {
  ticketId: string;
  status?: string;
  priority?: string;
  assignedTo?: string;
}

export const GET_SUPPORT_TICKETS = gql`
  query GetSupportTickets($status: String, $page: Int, $limit: Int) {
    getSupportTickets(status: $status, page: $page, limit: $limit) {
      tickets {
        id
        subject
        description
        status
        priority
        category
        submittedBy
        assignedTo
        createdAt
        resolvedAt
        messages { id ticketId senderId senderType message createdAt }
      }
      total
    }
  }
`;

export const GET_SUPPORT_TICKET = gql`
  query GetSupportTicket($ticketId: ID!) {
    getSupportTicket(ticketId: $ticketId) {
      id
      subject
      description
      status
      priority
      category
      submittedBy
      assignedTo
      createdAt
      resolvedAt
      messages { id senderId senderType message createdAt }
    }
  }
`;

export const CREATE_SUPPORT_TICKET = gql`
  mutation CreateSupportTicket($input: CreateSupportTicketInput!) {
    createSupportTicket(input: $input) {
      id
      subject
      status
      priority
      category
      createdAt
    }
  }
`;

export const UPDATE_SUPPORT_TICKET = gql`
  mutation UpdateSupportTicket($input: UpdateSupportTicketInput!) {
    updateSupportTicket(input: $input) {
      success
      message
    }
  }
`;

export const REPLY_TO_SUPPORT_TICKET = gql`
  mutation ReplyToSupportTicket($ticketId: ID!, $message: String!) {
    replyToSupportTicket(ticketId: $ticketId, message: $message) {
      id
      ticketId
      senderId
      senderType
      message
      createdAt
    }
  }
`;

export const DELETE_SUPPORT_TICKET = gql`
  mutation DeleteSupportTicket($ticketId: String!) {
    deleteSupportTicket(ticketId: $ticketId)
  }
`;

export const BULK_UPDATE_TICKET_STATUS = gql`
  mutation BulkUpdateTicketStatus($ticketIds: [String!]!, $status: String!) {
    bulkUpdateTicketStatus(ticketIds: $ticketIds, status: $status)
  }
`;

export const BULK_ASSIGN_TICKETS = gql`
  mutation BulkAssignTickets($ticketIds: [String!]!, $assigneeId: String!) {
    bulkAssignTickets(ticketIds: $ticketIds, assigneeId: $assigneeId)
  }
`;

export interface BulkUpdateTicketStatusInput {
  ticketIds: string[];
  status: string;
}

export interface BulkAssignTicketsInput {
  ticketIds: string[];
  assigneeId: string;
}

// ─── Chat Management ──────────────────────────────────────────────────────────

export interface FlaggedConversation {
  id: string;
  conversationId: string;
  status: "FLAGGED" | "REVIEWED" | "SUSPENDED" | "ACTIVE";
  flaggedBy?: string;
  flagReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface ChatSetting {
  key: string;
  value: string;
  description?: string;
  updatedBy?: string;
}

export const GET_FLAGGED_CONVERSATIONS = gql`
  query GetFlaggedConversations($status: String, $page: Int, $limit: Int) {
    getFlaggedConversations(status: $status, page: $page, limit: $limit) {
      conversations {
        id
        conversationId
        status
        flaggedBy
        flagReason
        reviewedBy
        reviewedAt
        createdAt
      }
      total
    }
  }
`;

export const GET_CHAT_SETTINGS = gql`
  query GetChatSettings {
    getChatSettings {
      key
      value
      description
      updatedBy
    }
  }
`;

export const FLAG_CONVERSATION = gql`
  mutation FlagConversation($conversationId: ID!, $reason: String!) {
    flagConversation(conversationId: $conversationId, reason: $reason) {
      success
      message
    }
  }
`;

export const REVIEW_CONVERSATION = gql`
  mutation ReviewConversation($id: ID!, $newStatus: String!) {
    reviewConversation(id: $id, newStatus: $newStatus) {
      success
      message
    }
  }
`;

export const UPDATE_CHAT_SETTING = gql`
  mutation UpdateChatSetting($input: UpdateChatSettingAdminInput!) {
    updateChatSetting(input: $input) {
      key
      value
      description
      updatedBy
    }
  }
`;

// ─── Private Replies (platform-wide group-chat private-reply rules) ──────────

/** NOBODY = fixed membership once started; STARTER = the person who opened it (default); GROUP_ADMINS = owner/admins of the group. */
export type PrivateReplyMemberManagement = "NOBODY" | "STARTER" | "GROUP_ADMINS";

export interface PrivateReplySettings {
  maxMembers: number;
  memberManagement: PrivateReplyMemberManagement;
  newMembersSeeHistory: boolean;
  /** ISO timestamp; null/undefined if never changed. */
  updatedAt?: string | null;
  /** Display name only — never a user id. Null if never changed. */
  updatedByName?: string | null;
}

export interface UpdatePrivateReplySettingsInput {
  maxMembers: number;
  memberManagement: PrivateReplyMemberManagement;
  newMembersSeeHistory: boolean;
}

export const GET_ADMIN_PRIVATE_REPLY_SETTINGS = gql`
  query AdminPrivateReplySettings {
    adminPrivateReplySettings {
      maxMembers
      memberManagement
      newMembersSeeHistory
      updatedAt
      updatedByName
    }
  }
`;

export const UPDATE_PRIVATE_REPLY_SETTINGS = gql`
  mutation UpdatePrivateReplySettings($input: UpdatePrivateReplySettingsInput!) {
    updatePrivateReplySettings(input: $input) {
      maxMembers
      memberManagement
      newMembersSeeHistory
      updatedAt
      updatedByName
    }
  }
`;

// ─── Admin Conversation Listing ───────────────────────────────────────────

export interface AdminDMConversationItem {
  id: string;
  participant1Id: string;
  participant1Name?: string;
  participant2Id: string;
  participant2Name?: string;
  messageCount: number;
  lastMessageAt?: string;
  flagged: boolean;
  createdAt?: string;
}

export interface AdminDMConversationsData {
  items: AdminDMConversationItem[];
  total: number;
}

export interface AdminGroupConversationItem {
  id: string;
  name: string;
  groupId?: string;
  communityId?: string;
  memberCount: number;
  messageCount: number;
  createdBy?: string;
  lastMessageAt?: string;
  flagged: boolean;
  createdAt?: string;
}

export interface AdminGroupConversationsData {
  items: AdminGroupConversationItem[];
  total: number;
}

export interface ConversationMemberItem {
  userId: string;
  displayName: string;
  avatarUrl?: string;
  joinedAt?: string;
  role: string;
}

export const LIST_DM_CONVERSATIONS = gql`
  query ListDMConversations($filters: AdminDMConversationsFilters) {
    listDMConversations(filters: $filters) {
      items {
        id
        participant1Id
        participant1Name
        participant2Id
        participant2Name
        messageCount
        lastMessageAt
        flagged
        createdAt
      }
      total
    }
  }
`;

export const LIST_GROUP_CONVERSATIONS = gql`
  query ListGroupConversations($filters: AdminGroupConversationsFilters) {
    listGroupConversations(filters: $filters) {
      items {
        id
        name
        groupId
        communityId
        memberCount
        messageCount
        createdBy
        lastMessageAt
        flagged
        createdAt
      }
      total
    }
  }
`;

export const GET_CONVERSATION_MEMBERS = gql`
  query GetConversationMembers($conversationId: ID!) {
    getConversationMembers(conversationId: $conversationId) {
      userId
      displayName
      avatarUrl
      joinedAt
      role
    }
  }
`;

export const DELETE_MESSAGE = gql`
  mutation DeleteMessage($messageId: String!, $conversationId: String!) {
    deleteMessage(messageId: $messageId, conversationId: $conversationId)
  }
`;

export const BAN_USER_FROM_CONVERSATION = gql`
  mutation BanUserFromConversation($conversationId: String!, $userId: String!, $reason: String) {
    banUserFromConversation(conversationId: $conversationId, userId: $userId, reason: $reason)
  }
`;

// ─── Chat Volume Analytics ─────────────────────────────────────────────────

export interface ChatVolumeDataPoint {
  date: string;
  dm: number;
  group: number;
}

export interface ActiveChatStat {
  chatId: string;
  chatName: string;
  /** "DM" | "GROUP" */
  chatType: string;
  memberCount: number;
  messageCount: number;
  lastActiveAt: string;
}

export interface ChatVolumeAnalyticsData {
  byDay: ChatVolumeDataPoint[];
  dmCount: number;
  groupCount: number;
  totalMessages: number;
  topActiveChats: ActiveChatStat[];
}

export const GET_CHAT_VOLUME_ANALYTICS = gql`
  query GetChatVolumeAnalytics($period: String) {
    getChatVolumeAnalytics(period: $period) {
      byDay {
        date
        dm
        group
      }
      dmCount
      groupCount
      totalMessages
      topActiveChats {
        chatId
        chatName
        chatType
        memberCount
        messageCount
        lastActiveAt
      }
    }
  }
`;

// ─── User Sub-Resources ───────────────────────────────────────────────────────

export const GET_USER_POSTS = gql`
  query GetUserPosts($userId: String!, $limit: Int, $offset: Int) {
    getUserPosts(userId: $userId, limit: $limit, offset: $offset) {
      items {
        id
        content
        postType
        communityId
        communityName
        likeCount
        commentCount
        createdAt
        status
      }
      total
    }
  }
`;

export const GET_USER_GROUPS = gql`
  query GetUserGroups($userId: String!, $limit: Int, $offset: Int) {
    getUserGroups(userId: $userId, limit: $limit, offset: $offset) {
      items {
        id
        name
        communityId
        communityName
        memberCount
        role
        joinedAt
      }
      total
    }
  }
`;

export const GET_USER_OPPORTUNITIES = gql`
  query GetUserOpportunities($userId: String!, $limit: Int, $offset: Int) {
    getUserOpportunities(userId: $userId, limit: $limit, offset: $offset) {
      items {
        id
        title
        type
        communityId
        communityName
        status
        applicants
        postedAt
      }
      total
    }
  }
`;

export const GET_USER_TRANSACTIONS = gql`
  query GetUserTransactions($userId: String!, $limit: Int, $offset: Int) {
    getUserTransactions(userId: $userId, limit: $limit, offset: $offset) {
      items {
        id
        type
        amount
        currency
        status
        description
        createdAt
      }
      total
    }
  }
`;

// ─── Admin post moderation: engagement breakdown + who reacted ───────────────

/**
 * Aggregate reaction counts for one post. `getUserPosts` carries only
 * likeCount/commentCount and drops shares and saves on the floor; this carries
 * all four, so the post-detail view can show the full picture.
 *
 * SUPER_ADMIN / SYSTEM_ADMIN only on the gateway.
 */
export const ADMIN_GET_POST_ENGAGEMENT = gql`
  query AdminGetPostEngagement($postId: ID!) {
    adminGetPostEngagement(postId: $postId) {
      postId
      likes
      shares
      saves
      comments
      happy
      hopeful
      sad
      reactorDetailAvailable
    }
  }
`;

/**
 * WHO reacted to a post — one row per reaction, paginated.
 *
 * PRIVACY: `type` may be SAVE, which post-feed-service treats as a PRIVATE
 * bookmark. Showing it to a platform admin investigating a post is the intended
 * use; it must never be surfaced on a non-admin screen. Label it as private
 * wherever it is rendered.
 *
 * `type` is validated server-side — an unknown value comes back as
 * INVALID_ARGUMENT rather than silently returning every reaction, so only pass
 * LIKE / SHARE / SAVE or omit it. `limit` is clamped to 100 by the backend and
 * the applied limit/offset are echoed back on the response.
 *
 * The list field is `items` (NOT `reactions`) — taken from the gateway's
 * `AdminPostReactionList` object type, which also carries `avatarUrl`.
 */
export const ADMIN_LIST_POST_REACTIONS = gql`
  query AdminListPostReactions($postId: ID!, $type: String, $limit: Int, $offset: Int, $reactionType: String) {
    adminListPostReactions(postId: $postId, type: $type, limit: $limit, offset: $offset, reactionType: $reactionType) {
      items {
        userId
        type
        reactionType
        createdAt
        displayName
        avatarUrl
      }
      total
      limit
      offset
    }
  }
`;

export interface AdminPostEngagementBreakdown {
  postId: string;
  likes: number;
  shares: number;
  saves: number;
  comments: number;
  /** Per-reaction breakdown. `likes` is the TOTAL and may exceed happy+hopeful+sad (untyped legacy likes). */
  happy: number;
  hopeful: number;
  sad: number;
  /** Whether per-reactor rows are reachable at all. Permanently true today. */
  reactorDetailAvailable: boolean;
}

export interface AdminPostReaction {
  userId: string;
  /** LIKE | SHARE | SAVE */
  type: string;
  /** HAPPY | HOPEFUL | SAD on a LIKE row; null for an untyped legacy like (shown as Happy) or SHARE/SAVE. */
  reactionType?: string | null;
  createdAt: string;
  /** Null for a GDPR-erased or unresolvable account — render "Unknown user", never the id. */
  displayName?: string | null;
  avatarUrl?: string | null;
}

export interface AdminPostReactionList {
  items: AdminPostReaction[];
  /** Total matching the filter, not the page length. */
  total: number;
  /** Echoed back as the server applied them (limit is clamped to 100). */
  limit: number;
  offset: number;
}

// ─── Platform-wide post & comment moderation ────────────────────────────────

/**
 * Every post on the platform, filterable.
 *
 * This is the moderation index the console never had: before it, a post was
 * only reachable through a report someone had filed, or by already knowing
 * whose profile to open. SUPER_ADMIN / SYSTEM_ADMIN only.
 *
 * PRIVACY: spans every visibility (including ONLY_ME and private community
 * posts) and every status (including DRAFT). Never render this data outside an
 * admin screen.
 */
export const ADMIN_LIST_POSTS = gql`
  query AdminListPosts($filter: AdminPostFilterInput) {
    adminListPosts(filter: $filter) {
      items {
        id
        text
        authorType
        authorId
        authorName
        authorAvatarUrl
        visibility
        status
        likeCount
        commentCount
        shareCount
        saveCount
        attachmentCount
        attachments {
          id
          type
          mimeType
          url
          width
          height
        }
        createdAt
        updatedAt
      }
      total
      limit
      offset
    }
  }
`;

/**
 * Every comment under one post, including soft-deleted ones (`isDeleted`).
 *
 * Root comments and replies arrive in ONE flat list — a reply carries
 * `parentId`; nest client-side if you want a thread view.
 */
export const ADMIN_LIST_POST_COMMENTS = gql`
  query AdminListPostComments($postId: ID!, $limit: Int, $offset: Int) {
    adminListPostComments(postId: $postId, limit: $limit, offset: $offset) {
      items {
        id
        postId
        authorId
        authorName
        authorAvatarUrl
        text
        parentId
        likeCount
        replyCount
        isDeleted
        createdAt
        updatedAt
      }
      total
      limit
      offset
    }
  }
`;

/**
 * Take a post off the feed WITHOUT destroying it (PUBLISHED -> HIDDEN).
 *
 * Reversible via ADMIN_RESTORE_POST. Prefer this over ADMIN_REMOVE_CONTENT when
 * the call is "probably fine, but off the feed while we check" — removal
 * soft-deletes the post and cascades to its comments, engagement and feed rows,
 * and there is no console undo for that.
 */
export const ADMIN_HIDE_POST = gql`
  mutation AdminHidePost($postId: ID!, $reason: String) {
    adminHidePost(postId: $postId, reason: $reason) {
      success
      message
    }
  }
`;

/** Undo of ADMIN_HIDE_POST (HIDDEN -> PUBLISHED). */
export const ADMIN_RESTORE_POST = gql`
  mutation AdminRestorePost($postId: ID!) {
    adminRestorePost(postId: $postId) {
      success
      message
    }
  }
`;

export interface AdminPostFilterInput {
  searchTerm?: string;
  /** USER | COMMUNITY | ASSOCIATION | SYSTEM_ADMIN */
  authorType?: string;
  authorId?: string;
  /** EVERYONE | FRIENDS | ONLY_ME | COMMUNITY | ASSOCIATION */
  visibility?: string;
  /** DRAFT | PUBLISHED | HIDDEN | REMOVED | ARCHIVED */
  status?: string;
  includeDeleted?: boolean;
  limit?: number;
  offset?: number;
}

export interface AdminPostAttachment {
  id: string;
  /** IMAGE | VIDEO | DOCUMENT */
  type: string;
  mimeType: string;
  url: string;
  width?: number | null;
  height?: number | null;
}

export interface AdminPost {
  id: string;
  text?: string | null;
  authorType: string;
  authorId: string;
  /** Null for a GDPR-erased or unresolvable account — render "Unknown user", never the id. */
  authorName?: string | null;
  authorAvatarUrl?: string | null;
  visibility?: string | null;
  status?: string | null;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  saveCount: number;
  attachmentCount: number;
  attachments?: AdminPostAttachment[] | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface AdminPostListResponse {
  items: AdminPost[];
  total: number;
  limit: number;
  offset: number;
}

export interface AdminPostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName?: string | null;
  authorAvatarUrl?: string | null;
  text?: string | null;
  /** Null for a root comment; the parent's id for a reply. */
  parentId?: string | null;
  likeCount: number;
  replyCount: number;
  /** Already taken down — shown struck through, not hidden. */
  isDeleted: boolean;
  createdAt: string;
  updatedAt?: string | null;
}

export interface AdminPostCommentListResponse {
  items: AdminPostComment[];
  total: number;
  limit: number;
  offset: number;
}

// TypeScript interfaces for user sub-resource responses

export interface UserPost {
  id: string;
  content?: string;
  postType?: string;
  communityId?: string;
  communityName?: string;
  likeCount: number;
  commentCount: number;
  createdAt: string;
  /** DRAFT | PUBLISHED | HIDDEN | FLAGGED | REMOVED — the admin view returns all five. */
  status?: string;
  /**
   * EVERYONE | FRIENDS | ONLY_ME | COMMUNITY | ASSOCIATION.
   *
   * NOT SELECTED BY `GET_USER_POSTS`, and therefore always undefined today: the
   * gateway's `UserPost` object type exposes no `visibility` field — verified
   * against the deployed schema, where selecting it fails validation and would
   * take the whole Posts tab down with it. The admin query now *returns* posts
   * at every visibility, it just does not say which one. Declared here so the
   * UI renders the real value the moment the gateway adds the field; until then
   * the UI shows an explicit "unknown" rather than implying the post is public.
   */
  visibility?: string;
}

export interface UserPostListResponse {
  items: UserPost[];
  total: number;
}

export interface UserGroup {
  id: string;
  name: string;
  communityId?: string;
  communityName?: string;
  memberCount: number;
  role?: string;
  joinedAt?: string;
}

export interface UserGroupListResponse {
  items: UserGroup[];
  total: number;
}

export interface UserOpportunity {
  id: string;
  title: string;
  type?: string;
  communityId?: string;
  communityName?: string;
  status?: string;
  applicants: number;
  postedAt?: string;
}

export interface UserOpportunityListResponse {
  items: UserOpportunity[];
  total: number;
}

export interface UserTransaction {
  id: string;
  type?: string;
  amount: number;
  currency?: string;
  status?: string;
  description?: string;
  createdAt: string;
}

export interface UserTransactionListResponse {
  items: UserTransaction[];
  total: number;
}

// ─── Vendor Sales Analytics ───────────────────────────────────────────────────

export interface SalesDataPoint {
  date: string;
  sales: number;
  orders: number;
}

export interface VendorSalesStat {
  vendorId: string;
  vendorName: string;
  productsSold: number;
  revenue: number;
  currency: string;
  rating?: number;
}

export interface VendorSalesAnalyticsResponse {
  byDay: SalesDataPoint[];
  topVendors: VendorSalesStat[];
  totalRevenue: number;
  totalOrders: number;
}

export const GET_VENDOR_SALES_ANALYTICS = gql`
  query GetVendorSalesAnalytics($period: String) {
    getVendorSalesAnalytics(period: $period) {
      byDay {
        date
        sales
        orders
      }
      topVendors {
        vendorId
        vendorName
        productsSold
        revenue
        currency
        rating
      }
      totalRevenue
      totalOrders
    }
  }
`;

// ─── Community Sub-Resources (admin view) ────────────────────────────────────

/**
 * Fetch posts belonging to a specific community (admin view).
 * TODO: Backend resolver `getCommunityPosts(communityId, limit, offset)` must be
 * exposed on the admin-gateway before this query will resolve. The expected response
 * shape mirrors the existing `getUserPosts` sub-resource pattern.
 */
export interface CommunityPost {
  id: string;
  authorId?: string;
  authorName?: string;
  content?: string;
  postType?: string;
  mediaCount?: number;
  likeCount: number;
  commentCount: number;
  createdAt: string;
  status?: string;
}

export interface CommunityPostListResponse {
  items: CommunityPost[];
  total: number;
}

export const GET_COMMUNITY_POSTS_ADMIN = gql`
  query GetCommunityPostsAdmin($communityId: String!, $limit: Int, $offset: Int) {
    getCommunityPosts(communityId: $communityId, limit: $limit, offset: $offset) {
      items {
        id
        authorId
        authorName
        content
        postType
        mediaCount
        likeCount
        commentCount
        createdAt
        status
      }
      total
    }
  }
`;

/**
 * Fetch vendor products listed under a specific community (admin view).
 * TODO: Backend resolver `getCommunityProducts(communityId, limit, offset)` must be
 * exposed on the admin-gateway. Shape matches `listVendorProducts` in the vendor service.
 */
export interface CommunityProduct {
  id: string;
  vendorId?: string;
  vendorName?: string;
  name?: string;
  title?: string;
  price?: number;
  currency?: string;
  inventoryCount?: number;
  productType?: string;
  status?: string;
  createdAt?: string;
}

export interface CommunityProductListResponse {
  items: CommunityProduct[];
  total: number;
}

export const GET_COMMUNITY_PRODUCTS_ADMIN = gql`
  query GetCommunityProductsAdmin($communityId: String!, $limit: Int, $offset: Int) {
    getCommunityProducts(communityId: $communityId, limit: $limit, offset: $offset) {
      items {
        id
        vendorId
        vendorName
        name
        title
        price
        currency
        inventoryCount
        productType
        status
        createdAt
      }
      total
    }
  }
`;

// ─── AI Configuration (post classification) ─────────────────────────────────
//
// Backed by api-gateway's AiModule. Every mutation/query below is server-side
// gated to `SYSTEM_ADMIN` / `SUPER_ADMIN`; the admin hub re-gates client-side
// via the route's role check so non-system admins never see the page.
//

export type AiProviderType = "OPENAI" | "GROQ" | "OPENROUTER" | "HUGGINGFACE";

export type AiBackfillJobStatus =
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export interface ClassifierConfig {
  id: string;
  taskType: string;
  taxonomy: string[];
  promptTemplate: string;
  temperature: number;
  maxTopics: number;
  minConfidence: number;
  providerOrder: string[];
  isActive: boolean;
  version: number;
  updatedAt: string;
}

export interface UpdateClassifierConfigInput {
  taxonomy?: string[];
  promptTemplate?: string;
  temperature?: number;
  maxTopics?: number;
  minConfidence?: number;
  providerOrder?: string[];
  isActive?: boolean;
}

export interface PostClassification {
  postId: string;
  categories: string[];
  topics: string[];
  confidence: number;
  providerUsed: string;
  modelUsed: string;
  classifierVersion: number;
  classifiedAt: string;
}

export interface BackfillJob {
  id: string;
  status: AiBackfillJobStatus;
  processed: number;
  succeeded: number;
  failed: number;
  startedAt: string;
  finishedAt?: string | null;
  dryRun: boolean;
  lastError?: string | null;
}

export interface StartBackfillInput {
  batchSize?: number;
  maxBatches?: number;
  since?: string;
  onlyMissing?: boolean;
  dryRun?: boolean;
}

export const AI_CLASSIFIER_CONFIG_FIELDS = gql`
  fragment AiClassifierConfigFields on ClassifierConfig {
    id
    taskType
    taxonomy
    promptTemplate
    temperature
    maxTopics
    minConfidence
    providerOrder
    isActive
    version
    updatedAt
  }
`;

export const AI_POST_CLASSIFICATION_FIELDS = gql`
  fragment AiPostClassificationFields on PostClassification {
    postId
    categories
    topics
    confidence
    providerUsed
    modelUsed
    classifierVersion
    classifiedAt
  }
`;

export const AI_BACKFILL_JOB_FIELDS = gql`
  fragment AiBackfillJobFields on BackfillJob {
    id
    status
    processed
    succeeded
    failed
    startedAt
    finishedAt
    dryRun
    lastError
  }
`;

export const AI_GET_CLASSIFIER_CONFIG = gql`
  ${AI_CLASSIFIER_CONFIG_FIELDS}
  query AiGetClassifierConfig {
    aiGetClassifierConfig {
      ...AiClassifierConfigFields
    }
  }
`;

export const AI_GET_POST_CLASSIFICATION = gql`
  ${AI_POST_CLASSIFICATION_FIELDS}
  query AiGetPostClassification($postId: ID!) {
    aiGetPostClassification(postId: $postId) {
      ...AiPostClassificationFields
    }
  }
`;

export const AI_GET_BACKFILL_JOB = gql`
  ${AI_BACKFILL_JOB_FIELDS}
  query AiGetBackfillJob($jobId: ID!) {
    aiGetBackfillJob(jobId: $jobId) {
      ...AiBackfillJobFields
    }
  }
`;

export const AI_UPDATE_CLASSIFIER_CONFIG = gql`
  ${AI_CLASSIFIER_CONFIG_FIELDS}
  mutation AiUpdateClassifierConfig($input: UpdateClassifierConfigInput!) {
    aiUpdateClassifierConfig(input: $input) {
      ...AiClassifierConfigFields
    }
  }
`;

export const AI_SET_PRIMARY_PROVIDER = gql`
  ${AI_CLASSIFIER_CONFIG_FIELDS}
  mutation AiSetPrimaryProvider($provider: ProviderType!) {
    aiSetPrimaryProvider(provider: $provider) {
      ...AiClassifierConfigFields
    }
  }
`;

export const AI_CLASSIFY_POST = gql`
  ${AI_POST_CLASSIFICATION_FIELDS}
  mutation AiClassifyPost($postId: ID!) {
    aiClassifyPost(postId: $postId) {
      ...AiPostClassificationFields
    }
  }
`;

export const AI_START_BACKFILL = gql`
  ${AI_BACKFILL_JOB_FIELDS}
  mutation AiStartBackfill($input: StartBackfillInput!) {
    aiStartBackfill(input: $input) {
      ...AiBackfillJobFields
    }
  }
`;

// ─── Payment Provider Keys ──────────────────────────────────────────────────
//
// Backed by api-gateway's payment-provider-credential admin operations. Every
// mutation/query below is server-side gated to `SYSTEM_ADMIN` / `SUPER_ADMIN`;
// the admin hub re-gates client-side via the route's role check so non-system
// admins never see the page.
//
// SECURITY: `apiKey` / `apiSecret` / `webhookSecret` on the input types are

export type PaymentProviderType = "STRIPE" | "PAYPAL" | "PAYSTACK";

export type KycProviderType = "ONFIDO" | "ITSME" | "SUMSUB";

// ===== Support Cases (support-service) =====
//
// New CASE model that replaces the legacy ticket model above. The api-gateway
// support resolver maps proto snake_case -> camelCase, so every field below is
// camelCase. Enums are plain strings on the wire (proto-loader runs with
// `enums: String`). The system-admin `allCases` query returns the paginated
// `AllCasesResponse` wrapper `{ cases, total }`, NOT a bare array.
//
// Gateway query/mutation names (from support.resolver.ts):
//   Queries:   allCases, supportCase, caseInternalNotes, caseEvidence,
//              caseStatusHistory, adminCaseTypes
//   Mutations: assignCase, updateCaseStatus, addCaseInternalNote,
//              requestCaseEvidenceUploadUrl, addCaseEvidence,
//              createSupportCaseType, updateSupportCaseType,
//              deactivateSupportCaseType
// -----------------------------------------------------------------------------

export type CaseStatus =
  | "SUBMITTED"
  | "ASSIGNED"
  | "INVESTIGATING"
  | "RESOLVED"
  | "CLOSED"
  | "REOPENED"
  | "REJECTED"
  | "CANCELLED";

export type OwnerType = "COMMUNITY" | "ASSOCIATION" | "MARKETPLACE" | "SYSTEM";

export type CasePriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type EvidenceKind = "PHOTO" | "VIDEO" | "PDF" | "VOICE" | "OTHER";

export interface SupportCaseLocation {
  label?: string | null;
  lat?: number | null;
  lng?: number | null;
}

export interface SupportCaseStatusHistoryEntry {
  id: string;
  caseId: string;
  fromStatus?: string | null;
  toStatus: string;
  actorUserId?: string | null;
  reason?: string | null;
  createdAt: string;
}

export interface SupportCaseSummary {
  id: string;
  caseNumber: string;
  ownerType: string;
  ownerEntityId?: string | null;
  category?: string | null;
  title: string;
  priority?: string | null;
  status: string;
  reporterUserId: string;
  assigneeUserId?: string | null;
  submittedAt?: string | null;
  updatedAt?: string | null;
}

export interface SupportCase {
  id: string;
  caseNumber: string;
  ownerType: string;
  ownerEntityId?: string | null;
  caseTypeId?: string | null;
  category?: string | null;
  title: string;
  description?: string | null;
  priority?: string | null;
  status: string;
  reporterUserId: string;
  assigneeUserId?: string | null;
  location?: SupportCaseLocation | null;
  conversationId?: string | null;
  linkedDisputeId?: string | null;
  linkedEscrowId?: string | null;
  linkedOrderId?: string | null;
  linkedVendorId?: string | null;
  resolutionSummary?: string | null;
  submittedAt?: string | null;
  assignedAt?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  statusHistory: SupportCaseStatusHistoryEntry[];
}

export interface AllCasesResponse {
  allCases: {
    cases: SupportCaseSummary[];
    total: number;
  };
}

export interface SupportCaseType {
  id: string;
  ownerType: string;
  ownerEntityId?: string | null;
  code: string;
  displayName: string;
  description?: string | null;
  defaultPriority?: string | null;
  slaHours?: number | null;
  caseNumberPrefix?: string | null;
  isActive: boolean;
  sortOrder?: number | null;
  version?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupportCaseNote {
  id: string;
  caseId: string;
  authorUserId: string;
  body: string;
  createdAt: string;
}

export interface SupportCaseEvidence {
  id: string;
  caseId: string;
  uploaderUserId: string;
  storageKey?: string | null;
  mimeType?: string | null;
  fileName?: string | null;
  sizeBytes?: number | null;
  kind?: string | null;
  confirmed: boolean;
  readUrl?: string | null;
  uploadedAt: string;
}

export interface SupportEvidenceUploadUrl {
  evidenceId: string;
  uploadUrl: string;
  readUrl?: string | null;
  storageKey?: string | null;
  expiresAt?: string | null;
}

export interface CreateSupportCaseTypeInput {
  ownerType: OwnerType;
  ownerEntityId?: string;
  code: string;
  displayName: string;
  description?: string;
  defaultPriority?: CasePriority;
  slaHours?: number;
  caseNumberPrefix?: string;
  sortOrder?: number;
}

export interface UpdateSupportCaseTypeInput {
  id: string;
  displayName?: string;
  description?: string;
  defaultPriority?: CasePriority;
  slaHours?: number;
  caseNumberPrefix?: string;
  sortOrder?: number;
  isActive?: boolean;
}

// --- Fragments ---

export const SUPPORT_CASE_SUMMARY_FIELDS = gql`
  fragment SupportCaseSummaryFields on SupportCaseSummary {
    id
    caseNumber
    ownerType
    ownerEntityId
    category
    title
    priority
    status
    reporterUserId
    assigneeUserId
    submittedAt
    updatedAt
  }
`;

export const SUPPORT_CASE_FIELDS = gql`
  fragment SupportCaseFields on SupportCase {
    id
    caseNumber
    ownerType
    ownerEntityId
    caseTypeId
    category
    title
    description
    priority
    status
    reporterUserId
    assigneeUserId
    location {
      label
      lat
      lng
    }
    conversationId
    linkedDisputeId
    linkedEscrowId
    linkedOrderId
    linkedVendorId
    resolutionSummary
    submittedAt
    assignedAt
    resolvedAt
    closedAt
    createdAt
    updatedAt
    statusHistory {
      id
      caseId
      fromStatus
      toStatus
      actorUserId
      reason
      createdAt
    }
  }
`;

export const SUPPORT_CASE_TYPE_FIELDS = gql`
  fragment SupportCaseTypeFields on SupportCaseType {
    id
    ownerType
    ownerEntityId
    code
    displayName
    description
    defaultPriority
    slaHours
    caseNumberPrefix
    isActive
    sortOrder
    version
    createdAt
    updatedAt
  }
`;

// --- Queries ---

export const ALL_CASES = gql`
  ${SUPPORT_CASE_SUMMARY_FIELDS}
  query AllCases(
    $ownerType: SupportOwnerType
    $status: SupportCaseStatus
    $priority: SupportPriority
    $limit: Int
    $offset: Int
  ) {
    allCases(
      ownerType: $ownerType
      status: $status
      priority: $priority
      limit: $limit
      offset: $offset
    ) {
      cases {
        ...SupportCaseSummaryFields
      }
      total
    }
  }
`;

export const SUPPORT_CASE = gql`
  ${SUPPORT_CASE_FIELDS}
  query SupportCase($id: ID!) {
    supportCase(id: $id) {
      ...SupportCaseFields
    }
  }
`;

export const CASE_INTERNAL_NOTES = gql`
  query CaseInternalNotes($caseId: ID!, $limit: Int, $offset: Int) {
    caseInternalNotes(caseId: $caseId, limit: $limit, offset: $offset) {
      id
      caseId
      authorUserId
      body
      createdAt
    }
  }
`;

export const CASE_EVIDENCE = gql`
  query CaseEvidence($caseId: ID!) {
    caseEvidence(caseId: $caseId) {
      id
      caseId
      uploaderUserId
      storageKey
      mimeType
      fileName
      sizeBytes
      kind
      confirmed
      readUrl
      uploadedAt
    }
  }
`;

export const CASE_STATUS_HISTORY = gql`
  query CaseStatusHistory($caseId: ID!) {
    caseStatusHistory(caseId: $caseId) {
      id
      caseId
      fromStatus
      toStatus
      actorUserId
      reason
      createdAt
    }
  }
`;

export const ADMIN_CASE_TYPES = gql`
  ${SUPPORT_CASE_TYPE_FIELDS}
  query AdminCaseTypes($ownerType: SupportOwnerType, $ownerEntityId: String) {
    adminCaseTypes(ownerType: $ownerType, ownerEntityId: $ownerEntityId) {
      ...SupportCaseTypeFields
    }
  }
`;

// --- Mutations ---

export const ASSIGN_CASE = gql`
  ${SUPPORT_CASE_FIELDS}
  mutation AssignCase($caseId: ID!, $assigneeUserId: ID!) {
    assignCase(caseId: $caseId, assigneeUserId: $assigneeUserId) {
      ...SupportCaseFields
    }
  }
`;

export const UPDATE_CASE_STATUS = gql`
  ${SUPPORT_CASE_FIELDS}
  mutation UpdateCaseStatus(
    $caseId: ID!
    $targetStatus: SupportCaseStatus!
    $reason: String
    $resolutionSummary: String
  ) {
    updateCaseStatus(
      caseId: $caseId
      targetStatus: $targetStatus
      reason: $reason
      resolutionSummary: $resolutionSummary
    ) {
      ...SupportCaseFields
    }
  }
`;

export const ADD_CASE_INTERNAL_NOTE = gql`
  mutation AddCaseInternalNote($input: AddCaseInternalNoteInput!) {
    addCaseInternalNote(input: $input) {
      id
      caseId
      authorUserId
      body
      createdAt
    }
  }
`;

export const REQUEST_CASE_EVIDENCE_UPLOAD_URL = gql`
  mutation RequestCaseEvidenceUploadUrl(
    $caseId: ID!
    $contentType: String!
    $fileName: String!
  ) {
    requestCaseEvidenceUploadUrl(
      caseId: $caseId
      contentType: $contentType
      fileName: $fileName
    ) {
      evidenceId
      uploadUrl
      readUrl
      storageKey
      expiresAt
    }
  }
`;

export const ADD_CASE_EVIDENCE = gql`
  mutation AddCaseEvidence($caseId: ID!, $evidenceId: ID!, $sizeBytes: Int) {
    addCaseEvidence(caseId: $caseId, evidenceId: $evidenceId, sizeBytes: $sizeBytes) {
      id
      caseId
      uploaderUserId
      storageKey
      mimeType
      fileName
      sizeBytes
      kind
      confirmed
      readUrl
      uploadedAt
    }
  }
`;

export const CREATE_SUPPORT_CASE_TYPE = gql`
  ${SUPPORT_CASE_TYPE_FIELDS}
  mutation CreateSupportCaseType($input: CreateSupportCaseTypeInput!) {
    createSupportCaseType(input: $input) {
      ...SupportCaseTypeFields
    }
  }
`;

export const UPDATE_SUPPORT_CASE_TYPE = gql`
  ${SUPPORT_CASE_TYPE_FIELDS}
  mutation UpdateSupportCaseType($input: UpdateSupportCaseTypeInput!) {
    updateSupportCaseType(input: $input) {
      ...SupportCaseTypeFields
    }
  }
`;

export const DEACTIVATE_SUPPORT_CASE_TYPE = gql`
  ${SUPPORT_CASE_TYPE_FIELDS}
  mutation DeactivateSupportCaseType($id: ID!) {
    deactivateSupportCaseType(id: $id) {
      ...SupportCaseTypeFields
    }
  }
`;
// ===== End Support Cases (support-service) =====

// ===== Escrow Wallet / Ledger / Payout (escrow-service) =====
//
// Admin-only surface over escrow-service's WalletService / PayoutAccountService /
// PayoutService, exposed by api-gateway's EscrowAdminResolver. All operations
// require SUPER_ADMIN / SYSTEM_ADMIN (enforced server-side by the gateway guards).
// Field names mirror the gateway DTOs in
//   services/api-gateway/src/escrow-admin/dto/escrow-admin.types.ts
//
// CURRENCY UNITS (these differ per type — do NOT confuse them):
//   - AdminWalletBalance.{availableBalance,escrowBalance,totalBalance} and
//     AdminLedgerEntry.amount are GraphQL `Float` = DECIMAL currency
//     (e.g. 12.34 == $12.34). Format directly; do NOT divide by 100.
//   - AdminPayout.amount and AdminRequestPayoutInput.amount are GraphQL `Int` =
//     MINOR units (e.g. 1234 == $12.34). Divide by 100 to display; multiply a
//     user-entered major-unit amount by 100 to build the request.
//
// Payout accounts expose only `accountIdentifierMasked` (last-4); there is no
// raw account number on this surface.
// -----------------------------------------------------------------------------

// --- TS result types ---

export interface WalletBalance {
  ownerId: string;
  ownerType: string;
  /** Decimal currency (Float), NOT minor units. */
  availableBalance: number;
  /** Decimal currency (Float), NOT minor units. */
  escrowBalance: number;
  /** Decimal currency (Float), NOT minor units. */
  totalBalance: number;
  currency: string;
}

export interface LedgerEntry {
  id: string;
  batchId?: string | null;
  entryType?: string | null;
  /** Decimal currency (Float), NOT minor units. */
  amount: number;
  createdAt?: string | null;
}

export interface LedgerHistoryResponse {
  entries: LedgerEntry[];
  total: number;
}

export interface PayoutAccount {
  id: string;
  userId: string;
  accountType?: string | null;
  provider?: string | null;
  /** Last-4 masked identifier only — never a raw account number. */
  accountIdentifierMasked?: string | null;
  accountHolderName?: string | null;
  isVerified: boolean;
  isPrimary: boolean;
  currency?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface PayoutAccountListResponse {
  payoutAccounts: PayoutAccount[];
  total: number;
}

export interface Payout {
  id: string;
  vendorId: string;
  /** Minor units (Int), e.g. 1234 == $12.34. Divide by 100 to display. */
  amount: number;
  currency: string;
  status: string;
  providerReference?: string | null;
  failureReason?: string | null;
  createdAt?: string | null;
}

/** Input for adminRequestPayout. `amount` is MINOR units (Int). */
export interface AdminRequestPayoutInput {
  vendorId: string;
  /** Minor units (Int), e.g. 1234 == $12.34. */
  amount: number;
  currency: string;
  idempotencyKey: string;
}

// --- Fragments ---

export const ADMIN_WALLET_BALANCE_FIELDS = gql`
  fragment AdminWalletBalanceFields on AdminWalletBalance {
    ownerId
    ownerType
    availableBalance
    escrowBalance
    totalBalance
    currency
  }
`;

export const ADMIN_LEDGER_ENTRY_FIELDS = gql`
  fragment AdminLedgerEntryFields on AdminLedgerEntry {
    id
    batchId
    entryType
    amount
    createdAt
  }
`;

export const ADMIN_PAYOUT_ACCOUNT_FIELDS = gql`
  fragment AdminPayoutAccountFields on AdminPayoutAccount {
    id
    userId
    accountType
    provider
    accountIdentifierMasked
    accountHolderName
    isVerified
    isPrimary
    currency
    createdAt
    updatedAt
  }
`;

export const ADMIN_PAYOUT_FIELDS = gql`
  fragment AdminPayoutFields on AdminPayout {
    id
    vendorId
    amount
    currency
    status
    providerReference
    failureReason
    createdAt
  }
`;

// --- Queries ---

export const ADMIN_GET_WALLET_BALANCE = gql`
  ${ADMIN_WALLET_BALANCE_FIELDS}
  query AdminGetWalletBalance($ownerId: ID!, $ownerType: String!) {
    adminGetWalletBalance(ownerId: $ownerId, ownerType: $ownerType) {
      ...AdminWalletBalanceFields
    }
  }
`;

export const ADMIN_GET_TRANSACTION_HISTORY = gql`
  ${ADMIN_LEDGER_ENTRY_FIELDS}
  query AdminGetTransactionHistory(
    $ownerId: ID!
    $ownerType: String!
    $limit: Int
    $offset: Int
  ) {
    adminGetTransactionHistory(
      ownerId: $ownerId
      ownerType: $ownerType
      limit: $limit
      offset: $offset
    ) {
      entries {
        ...AdminLedgerEntryFields
      }
      total
    }
  }
`;

export const ADMIN_LIST_PAYOUT_ACCOUNTS = gql`
  ${ADMIN_PAYOUT_ACCOUNT_FIELDS}
  query AdminListPayoutAccounts($userId: ID!) {
    adminListPayoutAccounts(userId: $userId) {
      payoutAccounts {
        ...AdminPayoutAccountFields
      }
      total
    }
  }
`;

export const ADMIN_GET_PAYOUT_ACCOUNT = gql`
  ${ADMIN_PAYOUT_ACCOUNT_FIELDS}
  query AdminGetPayoutAccount($id: ID!) {
    adminGetPayoutAccount(id: $id) {
      ...AdminPayoutAccountFields
    }
  }
`;

// --- Mutations ---

export const ADMIN_VERIFY_PAYOUT_ACCOUNT = gql`
  ${ADMIN_PAYOUT_ACCOUNT_FIELDS}
  mutation AdminVerifyPayoutAccount(
    $payoutAccountId: ID!
    $verificationCode: String!
  ) {
    adminVerifyPayoutAccount(
      payoutAccountId: $payoutAccountId
      verificationCode: $verificationCode
    ) {
      ...AdminPayoutAccountFields
    }
  }
`;

export const ADMIN_SET_PRIMARY_PAYOUT_ACCOUNT = gql`
  ${ADMIN_PAYOUT_ACCOUNT_FIELDS}
  mutation AdminSetPrimaryPayoutAccount($payoutAccountId: ID!) {
    adminSetPrimaryPayoutAccount(payoutAccountId: $payoutAccountId) {
      ...AdminPayoutAccountFields
    }
  }
`;

export const ADMIN_DELETE_PAYOUT_ACCOUNT = gql`
  mutation AdminDeletePayoutAccount($payoutAccountId: ID!) {
    adminDeletePayoutAccount(payoutAccountId: $payoutAccountId)
  }
`;

export const ADMIN_REQUEST_PAYOUT = gql`
  ${ADMIN_PAYOUT_FIELDS}
  mutation AdminRequestPayout($input: AdminRequestPayoutInput!) {
    adminRequestPayout(input: $input) {
      ...AdminPayoutFields
    }
  }
`;
// ===== End Escrow Wallet / Ledger / Payout (escrow-service) =====

// ===== Circles: platform oversight + plan catalogue (circle-service) ========
//
// The whole `CircleAdminService` tier is @Roles('SYSTEM_ADMIN','SUPER_ADMIN').
//
// WHAT THIS TIER CANNOT DO, BY DESIGN: there is no rpc to open, vote on or
// override a motion, and none to add or remove a member. A circle governs
// itself; the platform can only suspend, unsuspend or dissolve the whole thing
// (reserved for illegality), move it between plans, and read its audit trail.
// If a console control seems to want to reach inside a circle, the answer is
// that it is deliberately out of scope — not that an operation is missing.
//
// ENUMS TRAVEL AS BARE DOMAIN STRINGS. `Circle.status` is "ACTIVE"/"SUSPENDED",
// and `CircleSubscription.status` is "ACTIVE"/"PAST_DUE"/"CANCELLED"/"EXPIRED"
// — NOT the proto's prefixed `SUBSCRIPTION_ACTIVE` spelling. circle-service
// stores and emits the bare domain value (`SubscriptionStatusValue.ACTIVE`);
// only the proto enum carries the prefix. Compare against the bare form.

/**
 * Every field of a circle as the platform sees it.
 *
 * `memberCount` is computed at read time from active memberships — there is no
 * stored counter to drift.
 */
export const ADMIN_CIRCLE_FIELDS = gql`
  fragment AdminCircleFields on Circle {
    id
    circleNumber
    name
    handle
    tagline
    description
    avatarUrl
    bannerUrl
    discoverable
    joinMode
    status
    founderUserId
    memberCount
    createdAt
    updatedAt
    archivedAt
  }
`;

/**
 * One capability grant on a plan or a subscription snapshot.
 *
 * READ `hasIntValue` BEFORE `intValue`. On an INT entitlement `hasIntValue:
 * false` means UNLIMITED, not zero — `intValue` is then 0 only because proto3
 * has no null. Rendering it as a limit of 0 turns an unlimited plan into one
 * that permits nothing.
 */
export const ADMIN_CIRCLE_ENTITLEMENT_FIELDS = gql`
  fragment AdminCircleEntitlementFields on CircleEntitlement {
    key
    valueKind
    intValue
    hasIntValue
    boolValue
  }
`;

/** `amountMinor` is an INTEGER in minor units. Divide by 100 only to display. */
export const ADMIN_CIRCLE_PLAN_FIELDS = gql`
  ${ADMIN_CIRCLE_ENTITLEMENT_FIELDS}
  fragment AdminCirclePlanFields on CirclePlan {
    id
    code
    name
    description
    ownerKind
    isDefault
    isActive
    sortOrder
    version
    prices {
      id
      planId
      currency
      interval
      amountMinor
    }
    entitlements {
      ...AdminCircleEntitlementFields
    }
  }
`;

/**
 * `entitlements` here is the snapshot taken AT PURCHASE, not a live read of the
 * plan — editing or deactivating a plan can never retroactively shrink what a
 * circle already has. `planCode` is for display only; never branch on it.
 */
export const ADMIN_CIRCLE_SUBSCRIPTION_FIELDS = gql`
  ${ADMIN_CIRCLE_ENTITLEMENT_FIELDS}
  fragment AdminCircleSubscriptionFields on CircleSubscription {
    id
    ownerType
    ownerId
    planId
    planCode
    planVersion
    currency
    amountMinor
    interval
    status
    purchasedByUserId
    cancelAtPeriodEnd
    currentPeriodStart
    currentPeriodEnd
    createdAt
    entitlements {
      ...AdminCircleEntitlementFields
    }
  }
`;

/**
 * THE ONLY READ THAT SEES SUSPENDED AND NON-DISCOVERABLE CIRCLES.
 *
 * The user-facing `searchCircles` runs against partial indexes restricted to
 * `status='ACTIVE'` and `discoverable=true`, so it structurally cannot return
 * the circles an oversight console exists to find. Never substitute it here: a
 * suspended circle would simply vanish from the list with no error.
 *
 * Returns a plain list with NO total — page with limit/offset and infer
 * "there may be more" from a full page.
 */
export const ADMIN_LIST_CIRCLES = gql`
  ${ADMIN_CIRCLE_FIELDS}
  query AdminCircles($status: CircleStatus, $query: String, $limit: Int, $offset: Int) {
    adminCircles(status: $status, query: $query, limit: $limit, offset: $offset) {
      ...AdminCircleFields
    }
  }
`;

export const ADMIN_GET_CIRCLE = gql`
  ${ADMIN_CIRCLE_FIELDS}
  query AdminCircle($circleId: ID!) {
    adminCircle(circleId: $circleId) {
      ...AdminCircleFields
    }
  }
`;

/**
 * Suspend a circle. `reason` is REQUIRED by the schema and required for a
 * better reason than that: a suspension has no motion behind it — no vote, no
 * proposer, no tally — so the written reason is the entire record of why the
 * platform acted. Reserved for illegality, never for settling a circle's own
 * internal disputes.
 *
 * Also drops the circle out of discovery for free (the search index is partial
 * on `status='ACTIVE'`).
 */
export const ADMIN_SUSPEND_CIRCLE = gql`
  ${ADMIN_CIRCLE_FIELDS}
  mutation AdminSuspendCircle($circleId: ID!, $reason: String!) {
    adminSuspendCircle(circleId: $circleId, reason: $reason) {
      ...AdminCircleFields
    }
  }
`;

/** Lifts a suspension. `reason` is optional here — nothing is being taken away. */
export const ADMIN_UNSUSPEND_CIRCLE = gql`
  ${ADMIN_CIRCLE_FIELDS}
  mutation AdminUnsuspendCircle($circleId: ID!, $reason: String) {
    adminUnsuspendCircle(circleId: $circleId, reason: $reason) {
      ...AdminCircleFields
    }
  }
`;

/** Terminal and irreversible. `reason` required — see ADMIN_SUSPEND_CIRCLE. */
export const ADMIN_DISSOLVE_CIRCLE = gql`
  ${ADMIN_CIRCLE_FIELDS}
  mutation AdminDissolveCircle($circleId: ID!, $reason: String!) {
    adminDissolveCircle(circleId: $circleId, reason: $reason) {
      ...AdminCircleFields
    }
  }
`;

/**
 * Cross-circle subscription listing.
 *
 * NOTE — the schema also accepts `status: CircleSubscriptionStatus`, and this
 * document deliberately does not use it. That enum's values are the PREFIXED
 * proto spellings (`SUBSCRIPTION_ACTIVE`), the gateway forwards them verbatim,
 * and circle-service compares them against the bare domain value stored in the
 * column (`ACTIVE`) — so every value the schema will accept matches zero rows.
 * A filter that silently returns nothing is worse than no filter, so status is
 * shown as a column and filtered on the client. Send `planId` instead; that one
 * is resolved server-side to the plan code and works.
 */
export const ADMIN_LIST_CIRCLE_SUBSCRIPTIONS = gql`
  ${ADMIN_CIRCLE_SUBSCRIPTION_FIELDS}
  query AdminCircleSubscriptions($planId: ID, $limit: Int, $offset: Int) {
    adminCircleSubscriptions(planId: $planId, limit: $limit, offset: $offset) {
      ...AdminCircleSubscriptionFields
    }
  }
`;

/** The one ACTIVE subscription for a circle. Every circle always has exactly one. */
export const ADMIN_GET_CIRCLE_SUBSCRIPTION = gql`
  ${ADMIN_CIRCLE_SUBSCRIPTION_FIELDS}
  query AdminCircleSubscription($circleId: ID!) {
    adminCircleSubscription(circleId: $circleId) {
      ...AdminCircleSubscriptionFields
    }
  }
`;

/**
 * Confer a paid plan. In v1 this is the only route onto one — circles cannot be
 * charged yet — so a grant is how a paid tier is given. Omit `expiresAt` for an
 * open-ended grant.
 */
export const ADMIN_GRANT_CIRCLE_SUBSCRIPTION = gql`
  ${ADMIN_CIRCLE_SUBSCRIPTION_FIELDS}
  mutation AdminGrantCircleSubscription($input: GrantCircleSubscriptionInput!) {
    adminGrantCircleSubscription(input: $input) {
      ...AdminCircleSubscriptionFields
    }
  }
`;

/**
 * End a grant early. The circle drops back to the default free plan's caps —
 * existing members and projects are KEPT and only new ones are refused. Nothing
 * is ever evicted for a downgrade.
 */
export const ADMIN_FORCE_EXPIRE_CIRCLE_SUBSCRIPTION = gql`
  ${ADMIN_CIRCLE_SUBSCRIPTION_FIELDS}
  mutation AdminForceExpireCircleSubscription($subscriptionId: ID!, $reason: String!) {
    adminForceExpireCircleSubscription(subscriptionId: $subscriptionId, reason: $reason) {
      ...AdminCircleSubscriptionFields
    }
  }
`;

/**
 * The one place oversight looks inside a circle, and it is read-only.
 *
 * `seq` is gap-free per circle and each event hashes its predecessor, so
 * `chainVerified: false` means the trail has been tampered with — surface it
 * loudly rather than rendering the events as if they were trustworthy.
 */
export const ADMIN_CIRCLE_AUDIT_TRAIL = gql`
  query AdminCircleAuditTrail($circleId: ID!, $since: String) {
    adminCircleAuditTrail(circleId: $circleId, since: $since) {
      events {
        id
        circleId
        seq
        eventType
        actorUserId
        subjectType
        subjectId
        payloadJson
        occurredAt
      }
      chainVerified
    }
  }
`;

/** The catalogue including deactivated plans — the admin-only listing. */
export const ADMIN_LIST_CIRCLE_PLANS = gql`
  ${ADMIN_CIRCLE_PLAN_FIELDS}
  query AdminCirclePlans($ownerKind: CircleOwnerType, $includeInactive: Boolean) {
    adminCirclePlans(ownerKind: $ownerKind, includeInactive: $includeInactive) {
      ...AdminCirclePlanFields
    }
  }
`;

export const ADMIN_CREATE_CIRCLE_PLAN = gql`
  ${ADMIN_CIRCLE_PLAN_FIELDS}
  mutation AdminCreateCirclePlan($input: CreateCirclePlanInput!) {
    adminCreateCirclePlan(input: $input) {
      ...AdminCirclePlanFields
    }
  }
`;

/**
 * Rename / re-describe / re-order. Deliberately cannot change `code`, prices or
 * entitlements — and editing a plan never rewrites what a circle already holds,
 * because entitlements are snapshotted onto the subscription at purchase.
 */
export const ADMIN_UPDATE_CIRCLE_PLAN = gql`
  ${ADMIN_CIRCLE_PLAN_FIELDS}
  mutation AdminUpdateCirclePlan($input: UpdateCirclePlanInput!) {
    adminUpdateCirclePlan(input: $input) {
      ...AdminCirclePlanFields
    }
  }
`;

/**
 * Retire a plan from the catalogue. Circles already on it keep their snapshot.
 *
 * THE DEFAULT FREE PLAN CANNOT BE DEACTIVATED. Every new circle gets its free
 * subscription in the same transaction as the circle itself, so removing the
 * default would leave new circles with no entitlements at all — an unrecoverable
 * state. circle-service refuses it; the console must refuse it too rather than
 * offering a button that returns an error.
 */
export const ADMIN_DEACTIVATE_CIRCLE_PLAN = gql`
  ${ADMIN_CIRCLE_PLAN_FIELDS}
  mutation AdminDeactivateCirclePlan($planId: ID!) {
    adminDeactivateCirclePlan(planId: $planId) {
      ...AdminCirclePlanFields
    }
  }
`;

/**
 * Set one (currency, interval) price. `amountMinor` is an INTEGER in minor
 * units — multiply by 100 exactly once, at the input field.
 *
 * Prices are set deliberately per currency and are NEVER derived from an FX
 * rate. A yearly price is its own number, not 12x the monthly one.
 */
export const ADMIN_SET_CIRCLE_PLAN_PRICE = gql`
  ${ADMIN_CIRCLE_PLAN_FIELDS}
  mutation AdminSetCirclePlanPrice($input: SetCirclePlanPriceInput!) {
    adminSetCirclePlanPrice(input: $input) {
      ...AdminCirclePlanFields
    }
  }
`;

/**
 * Set one entitlement on a plan.
 *
 * `hasIntValue` is forwarded exactly as sent, and FALSE MEANS UNLIMITED. Omit
 * it (or send false) on an INT entitlement and the plan grants no ceiling at
 * all — which is right for the free plan's uncapped keys and wrong everywhere
 * else. Never derive it from "the number box is empty".
 */
export const ADMIN_SET_CIRCLE_PLAN_ENTITLEMENT = gql`
  ${ADMIN_CIRCLE_PLAN_FIELDS}
  mutation AdminSetCirclePlanEntitlement($input: SetCirclePlanEntitlementInput!) {
    adminSetCirclePlanEntitlement(input: $input) {
      ...AdminCirclePlanFields
    }
  }
`;

/** Bare domain values, as stored — not the proto's prefixed spellings. */
export interface AdminCircle {
  id: string;
  circleNumber?: string | null;
  name: string;
  handle?: string | null;
  tagline?: string | null;
  description?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  discoverable: boolean;
  /** INVITE_ONLY | REQUEST */
  joinMode: string;
  /** ACTIVE | DORMANT | SUSPENDED | ARCHIVED | DISSOLVED */
  status: string;
  founderUserId?: string | null;
  memberCount: number;
  createdAt?: string | null;
  updatedAt?: string | null;
  archivedAt?: string | null;
}

export interface AdminCircleEntitlement {
  /** CircleEntitlementKey — MAX_MEMBERS, CHAT_HISTORY_DAYS, CUSTOM_BRANDING, ... */
  key: string;
  /** INT | BOOL */
  valueKind: string;
  /** Meaningless unless `hasIntValue` is true. */
  intValue: number;
  /** false => UNLIMITED for an INT entitlement, NOT zero. */
  hasIntValue: boolean;
  boolValue: boolean;
}

export interface AdminCirclePlanPrice {
  id: string;
  planId: string;
  currency: string;
  /** MONTH | YEAR | ONE_TIME | NONE */
  interval: string;
  /** INTEGER minor units. */
  amountMinor: number;
}

export interface AdminCirclePlan {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  ownerKind?: string | null;
  /** Exactly one per owner kind, and it cannot be deactivated. */
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
  version: number;
  prices: AdminCirclePlanPrice[];
  entitlements: AdminCircleEntitlement[];
}

export interface AdminCircleSubscription {
  id: string;
  ownerType: string;
  /** The circle id. */
  ownerId: string;
  planId: string;
  /** Display only. */
  planCode?: string | null;
  planVersion: number;
  currency?: string | null;
  /** INTEGER minor units. */
  amountMinor: number;
  interval?: string | null;
  /** ACTIVE | PAST_DUE | CANCELLED | EXPIRED — bare, not SUBSCRIPTION_ACTIVE. */
  status: string;
  purchasedByUserId?: string | null;
  cancelAtPeriodEnd: boolean;
  currentPeriodStart?: string | null;
  currentPeriodEnd?: string | null;
  createdAt?: string | null;
  /** Snapshotted at purchase, not a live read of the plan. */
  entitlements: AdminCircleEntitlement[];
}

export interface AdminCircleAuditEvent {
  id: string;
  circleId: string;
  /** Gap-free per circle; a gap is itself evidence of tampering. */
  seq: number;
  eventType: string;
  /** Null after a GDPR erasure — the chain still verifies. */
  actorUserId?: string | null;
  subjectType?: string | null;
  subjectId?: string | null;
  payloadJson?: string | null;
  occurredAt?: string | null;
}

export interface AdminCircleAuditTrailPage {
  events: AdminCircleAuditEvent[];
  /** false => the hash chain does not verify. Surface it loudly. */
  chainVerified: boolean;
}

export interface CreateCirclePlanInput {
  code: string;
  name: string;
  description?: string;
  ownerKind?: string;
  sortOrder?: number;
}

export interface UpdateCirclePlanInput {
  planId: string;
  name?: string;
  description?: string;
  sortOrder?: number;
}

export interface SetCirclePlanPriceInput {
  planId: string;
  currency: string;
  /** MONTH | YEAR | ONE_TIME | NONE */
  interval: string;
  /** INTEGER minor units. */
  amountMinor: number;
}

export interface SetCirclePlanEntitlementInput {
  planId: string;
  key: string;
  /** INT | BOOL */
  valueKind: string;
  intValue?: number;
  /** false => UNLIMITED. Always send it explicitly for an INT entitlement. */
  hasIntValue?: boolean;
  boolValue?: boolean;
}

export interface GrantCircleSubscriptionInput {
  circleId: string;
  planId: string;
  reason?: string;
  /** ISO-8601. Omit for an open-ended grant. */
  expiresAt?: string;
}
// ===== End Circles (circle-service) =========================================

// ===== OTP Delivery (auth-service, via api-gateway) ==========================
// Per-channel country policy for one-time verification codes. Server default:
// email ALL / sms NONE. Server rule (not client-enforced): a country allowed by
// neither channel still gets its code by EMAIL, so nobody is locked out.

export type OtpChannelMode = "ALL" | "NONE" | "LIST";

export interface OtpChannelPolicy {
  mode: OtpChannelMode;
  /** ISO 3166-1 alpha-2, uppercase. Only meaningful when mode === "LIST". */
  countries: string[];
}

export interface OtpSettings {
  email: OtpChannelPolicy;
  sms: OtpChannelPolicy;
  /** ISO timestamp; null/undefined if never changed. */
  updatedAt?: string | null;
  /** Display name only — never a user id. Null if never changed. */
  updatedByName?: string | null;
}

export interface OtpChannelPolicyInput {
  mode: OtpChannelMode;
  countries: string[];
}

export interface UpdateOtpSettingsInput {
  email: OtpChannelPolicyInput;
  sms: OtpChannelPolicyInput;
}

export const GET_ADMIN_OTP_SETTINGS = gql`
  query AdminOtpSettings {
    adminOtpSettings {
      email {
        mode
        countries
      }
      sms {
        mode
        countries
      }
      updatedAt
      updatedByName
    }
  }
`;

export const UPDATE_OTP_SETTINGS = gql`
  mutation UpdateOtpSettings($input: UpdateOtpSettingsInput!) {
    updateOtpSettings(input: $input) {
      email {
        mode
        countries
      }
      sms {
        mode
        countries
      }
      updatedAt
      updatedByName
    }
  }
`;
// ===== End OTP Delivery =======================================================
