import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApolloClient, useQuery } from "@apollo/client/react";
import {
  ADMIN_ACTIVITY_LOG,
  type ActivityLogEntry,
  type ActivityLogFilter,
  type AdminActivityLogData,
  type AdminActivityLogVars,
} from "@/services/networks/graphql/admin/activityLog";
import { throwIfGraphQLErrors } from "@/lib/graphqlErrors";

export const ACTIVITY_LOG_PAGE_SIZE = 50;

/** Drops empty filter fields so the Apollo cache key does not churn on every keystroke. */
export function cleanActivityFilter(filter: ActivityLogFilter): ActivityLogFilter {
  return Object.fromEntries(
    Object.entries(filter).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== ""),
  ) as ActivityLogFilter;
}

/**
 * The activity log, keyset-paginated: page one comes from `useQuery`, "load more"
 * appends the page behind `nextCursor`. No totals, no page numbers.
 *
 * `errorPolicy: "none"` on purpose. The admin client defaults to "all", under
 * which a refused query resolves with partial/empty data and an error beside it;
 * for an oversight log, "no activity" and "the request failed" are different
 * facts, so a failure must surface as `error` and never as an empty table.
 */
export function useActivityLog(filter: ActivityLogFilter, options: { skip?: boolean } = {}) {
  const client = useApolloClient();
  const cleaned = useMemo(() => cleanActivityFilter(filter), [filter]);
  const key = JSON.stringify(cleaned);

  const first = useQuery<AdminActivityLogData, AdminActivityLogVars>(ADMIN_ACTIVITY_LOG, {
    variables: { filter: cleaned, limit: ACTIVITY_LOG_PAGE_SIZE },
    skip: options.skip ?? false,
    errorPolicy: "none",
    fetchPolicy: "network-only",
    notifyOnNetworkStatusChange: true,
  });

  const [more, setMore] = useState<{ key: string; items: ActivityLogEntry[]; cursor: string | null } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<unknown>(null);
  const keyRef = useRef(key);
  keyRef.current = key;

  // New filters (or a refetch) invalidate whatever was appended.
  useEffect(() => {
    setMore(null);
    setLoadMoreError(null);
  }, [key, first.data]);

  const page = first.data?.adminActivityLog;
  const appended = more && more.key === key ? more : null;
  const items = useMemo(() => [...(page?.items ?? []), ...(appended?.items ?? [])], [page, appended]);
  const nextCursor = appended ? appended.cursor : (page?.nextCursor ?? null);

  const loadMore = useCallback(async () => {
    if (!nextCursor || loadingMore) return;
    const requestKey = key;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const result = await client.query<AdminActivityLogData, AdminActivityLogVars>({
        query: ADMIN_ACTIVITY_LOG,
        variables: { filter: cleaned, limit: ACTIVITY_LOG_PAGE_SIZE, cursor: nextCursor },
        fetchPolicy: "network-only",
        errorPolicy: "none",
      });
      throwIfGraphQLErrors(result, "adminActivityLog");
      const next = result.data?.adminActivityLog;
      if (!next) throw new Error("adminActivityLog: empty response");
      if (keyRef.current !== requestKey) return; // filters changed meanwhile
      setMore((prev) => ({
        key: requestKey,
        items: [...(prev && prev.key === requestKey ? prev.items : []), ...next.items],
        cursor: next.nextCursor ?? null,
      }));
    } catch (e) {
      setLoadMoreError(e);
    } finally {
      setLoadingMore(false);
    }
  }, [client, cleaned, key, nextCursor, loadingMore]);

  return {
    items,
    nextCursor,
    loading: first.loading && !first.data,
    error: first.error,
    loadingMore,
    loadMoreError,
    loadMore,
    refetch: () => first.refetch(),
  };
}
