import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { startActivityTracker } from "@/lib/activity/tracker";
import { getAccessToken, getDevUserId, DEV_USER_ID_HEADER_KEY } from "@/stores/session";
import { ADMIN_GRAPHQL_HTTP_URI } from "@/services/networks/graphql/admin/constants";

/** The headers the Apollo authLink (graphql/admin/client.ts) adds: bearer token only when signed in. */
function headers(): Record<string, string> {
  const h: Record<string, string> = {};
  const token = getAccessToken();
  if (token) h["Authorization"] = `Bearer ${token}`;
  const devUserId = getDevUserId();
  if (import.meta.env.DEV && devUserId) h[DEV_USER_ID_HEADER_KEY] = devUserId;
  return h;
}

/**
 * Records which pages are opened and for how long (see src/lib/activity/tracker.ts).
 * Mounted once inside the router; renders nothing and holds no state.
 */
export default function ActivityTracker(): null {
  const { pathname } = useLocation();

  useEffect(() => {
    startActivityTracker({ endpoint: ADMIN_GRAPHQL_HTTP_URI, getHeaders: headers })?.navigate(pathname);
  }, [pathname]);

  return null;
}
