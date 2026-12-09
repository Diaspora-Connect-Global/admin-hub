import { useCallback, useMemo, useState } from "react";
import type { DocumentNode } from "graphql";
import { useApolloClient, useQuery } from "@apollo/client/react";
import {
  ADMIN_APPROVE_VENDOR_DOCUMENT,
  ADMIN_DECIDE_VENDOR_OFFERING_CHANGE,
  ADMIN_REJECT_VENDOR_DOCUMENT,
  ADMIN_VENDOR_OFFERING_CHANGE_REQUESTS,
  ADMIN_VENDOR_VERIFICATION,
  ADMIN_VENDOR_VERIFICATION_QUEUE,
  type AdminVendorVerification,
  type AdminVendorVerificationItem,
  type VendorDocumentType,
  type VendorOfferingChangeRequest,
  type VendorOfferingChangeStatus,
  type VendorVerificationStatus,
} from "@/services/networks/graphql/vendor/verification";

export const VERIFICATION_PAGE_SIZE = 25;

interface KeysetPage<T> {
  items: T[];
  nextCursor?: string | null;
}

/** Shared keyset "Load more": appends the next page, skipping rows already shown. */
function useKeysetList<TItem>(
  query: DocumentNode,
  field: string,
  variables: Record<string, unknown>,
  keyOf: (item: TItem) => string,
) {
  const result = useQuery<Record<string, KeysetPage<TItem>>>(query, {
    variables: { ...variables, first: VERIFICATION_PAGE_SIZE },
    fetchPolicy: "cache-and-network",
  });
  const { fetchMore } = result;
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<unknown>(null);
  const page = result.data?.[field];
  const nextCursor = page?.nextCursor ?? null;

  const loadMore = useCallback(async () => {
    if (!nextCursor) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      await fetchMore({
        variables: { ...variables, first: VERIFICATION_PAGE_SIZE, after: nextCursor },
        updateQuery: (previous, { fetchMoreResult }) => {
          if (!fetchMoreResult) return previous;
          const before = previous[field]?.items ?? [];
          const seen = new Set(before.map(keyOf));
          const added = fetchMoreResult[field].items.filter((i) => !seen.has(keyOf(i)));
          return { [field]: { ...fetchMoreResult[field], items: [...before, ...added] } } as typeof previous;
        },
      });
    } catch (err) {
      setMoreError(err);
    } finally {
      setLoadingMore(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchMore, nextCursor, field, keyOf, JSON.stringify(variables)]);

  return {
    items: useMemo(() => page?.items ?? [], [page]),
    hasMore: !!nextCursor,
    loading: result.loading,
    loadingMore,
    error: result.error ?? moreError,
    refetch: result.refetch,
    loadMore,
  };
}

const queueKey = (i: AdminVendorVerificationItem) => i.vendor.id;
const requestKey = (r: VendorOfferingChangeRequest) => r.id;

export function useVendorVerificationQueue(status: VendorVerificationStatus) {
  return useKeysetList<AdminVendorVerificationItem>(
    ADMIN_VENDOR_VERIFICATION_QUEUE,
    "adminVendorVerificationQueue",
    { status },
    queueKey,
  );
}

export function useVendorOfferingChangeRequests(status: VendorOfferingChangeStatus) {
  return useKeysetList<VendorOfferingChangeRequest>(
    ADMIN_VENDOR_OFFERING_CHANGE_REQUESTS,
    "adminVendorOfferingChangeRequests",
    { status },
    requestKey,
  );
}

/** Detail of one vendor. Never cached: document links expire after 5 minutes. */
export function useVendorVerificationDetail(vendorId: string | null) {
  return useQuery<{ adminVendorVerification: AdminVendorVerification }>(ADMIN_VENDOR_VERIFICATION, {
    variables: { vendorId: vendorId ?? "" },
    skip: !vendorId,
    fetchPolicy: "network-only",
  });
}

/**
 * The admin Apollo client uses errorPolicy "all": a refused mutation RESOLVES
 * with `error` and no data. Throw unless the result carries data and no errors.
 */
export function useVendorReviewActions() {
  const client = useApolloClient();

  const run = useCallback(
    async (mutation: DocumentNode, variables: Record<string, unknown>, field: string) => {
      const result = (await client.mutate({ mutation, variables })) as unknown as {
        data?: Record<string, unknown> | null;
        error?: unknown;
        errors?: ReadonlyArray<unknown>;
      };
      if (result.error) throw result.error;
      if (result.errors?.length) throw { errors: result.errors };
      if (!result.data?.[field]) throw new Error("empty result");
      return result.data[field];
    },
    [client],
  );

  return useMemo(
    () => ({
      approveDocument: (vendorId: string, type: VendorDocumentType) =>
        run(ADMIN_APPROVE_VENDOR_DOCUMENT, { vendorId, type }, "adminApproveVendorDocument"),
      rejectDocument: (vendorId: string, type: VendorDocumentType, reason: string) =>
        run(ADMIN_REJECT_VENDOR_DOCUMENT, { vendorId, type, reason }, "adminRejectVendorDocument"),
      decideOfferingChange: (requestId: string, approve: boolean, note?: string) =>
        run(ADMIN_DECIDE_VENDOR_OFFERING_CHANGE, { requestId, approve, note: note || undefined }, "adminDecideVendorOfferingChange"),
    }),
    [run],
  );
}
