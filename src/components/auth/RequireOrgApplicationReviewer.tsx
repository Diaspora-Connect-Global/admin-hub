import { Navigate, Outlet } from "react-router-dom";
import { useAdminAuth } from "@/hooks/auth/useAdminAuth";

/**
 * The organisation-application pages: only for admins the gateway lets work the queue
 * (SYSTEM_ADMIN / SUPER_ADMIN, or a GLOBAL role with `community_applications.review`).
 * Anyone else would only get an error page and a nav badge failing every poll.
 * A session without a stored profile falls through, as in RequireSystemAdmin (the backend still enforces).
 */
export function RequireOrgApplicationReviewer() {
  const { adminProfile, canReviewOrgApplications } = useAdminAuth();

  if (adminProfile && !canReviewOrgApplications) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
