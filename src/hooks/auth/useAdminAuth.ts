/**
 * Auth state and actions for the admin session (Zustand store).
 * Use for protected routes and header logout.
 */

import { useSessionStore } from "@/stores/sessionStore";
import { clearSession } from "@/stores/session";

/** Roles that can use this admin portal (system-wide or scoped to a community / association). */
const SCOPED_PORTAL_ROLES = new Set(["COMMUNITY_ADMIN", "ASSOCIATION_ADMIN", "MODERATOR"]);

export type ScopedPortalRole = "COMMUNITY_ADMIN" | "ASSOCIATION_ADMIN" | "MODERATOR";

/** The permission a GLOBAL custom role needs to work the organisation-application queue. */
export const ORG_APPLICATION_REVIEW_PERMISSION = "community_applications.review";

type AuthProfile = {
  scopeType?: string | null;
  role?: { name?: string | null; scopeType?: string | null; permissions?: string[] | null } | null;
} | null | undefined;

/**
 * Mirrors the gateway's reviewer guard: SYSTEM_ADMIN / SUPER_ADMIN, or a GLOBAL role that is not a
 * community/association console role and holds exactly `community_applications.review` (the wildcard
 * `*` does not count there, so it does not count here either).
 */
export function canReviewOrgApplicationsFor(profile: AuthProfile): boolean {
  const roleName = profile?.role?.name?.toUpperCase() ?? "";
  if (roleName === "SYSTEM_ADMIN" || roleName === "SUPER_ADMIN") return true;
  if (!roleName || SCOPED_PORTAL_ROLES.has(roleName)) return false;
  const globalScope = profile?.scopeType === "GLOBAL" || profile?.role?.scopeType === "GLOBAL";
  return globalScope && (profile?.role?.permissions ?? []).some((p) => p?.trim() === ORG_APPLICATION_REVIEW_PERMISSION);
}

export function useAdminAuth() {
  const sessionId = useSessionStore((s) => s.sessionId);
  const userEmail = useSessionStore((s) => s.userEmail);
  const adminProfile = useSessionStore((s) => s.adminProfile);
  const roleName = adminProfile?.role?.name?.toUpperCase();
  const hasWildcardPermission = adminProfile?.role?.permissions?.includes("*") ?? false;
  const hasSystemRole = roleName === "SYSTEM_ADMIN" || roleName === "SUPER_ADMIN";
  const hasGlobalScope = adminProfile?.scopeType === "GLOBAL" || adminProfile?.role?.scopeType === "GLOBAL";
  const isCommunityAdmin = roleName === "COMMUNITY_ADMIN";
  const isAssociationAdmin = roleName === "ASSOCIATION_ADMIN";
  const isModerator = roleName === "MODERATOR";
  const isScopedPortalAdmin = !!roleName && SCOPED_PORTAL_ROLES.has(roleName);
  const scopedRole =
    roleName && SCOPED_PORTAL_ROLES.has(roleName) ? (roleName as ScopedPortalRole) : null;

  const logout = () => {
    clearSession();
  };

  return {
    sessionId,
    userEmail,
    adminProfile,
    isSystemAdmin: hasSystemRole || hasWildcardPermission || hasGlobalScope,
    /** SYSTEM_ADMIN / SUPER_ADMIN only: for actions the gateway limits to exactly those roles. */
    hasPlatformRole: hasSystemRole,
    /** Can work the organisation-application queue (same rule as the gateway). */
    canReviewOrgApplications: canReviewOrgApplicationsFor(adminProfile),
    /** Community, association, or moderator admin (non–system-wide). */
    isCommunityAdmin,
    isAssociationAdmin,
    isModerator,
    isScopedPortalAdmin,
    /** The scoped portal role name, or null for system-wide (or unrecognized) roles. */
    scopedRole,
    isAuthenticated: !!sessionId,
    logout,
  };
}

/** i18n key under `roles.*` for the current admin role label in the shell. */
export function getPortalRoleTranslationKey(
  roleName: string | undefined
): "roles.systemAdmin" | "roles.communityAdmin" | "roles.associationAdmin" | "roles.moderator" {
  const n = roleName?.toUpperCase() ?? "";
  if (n === "COMMUNITY_ADMIN") return "roles.communityAdmin";
  if (n === "ASSOCIATION_ADMIN") return "roles.associationAdmin";
  if (n === "MODERATOR") return "roles.moderator";
  return "roles.systemAdmin";
}
