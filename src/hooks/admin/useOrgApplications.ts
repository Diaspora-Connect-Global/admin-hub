import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DocumentNode } from "graphql";
import { useApolloClient, useMutation, useQuery } from "@apollo/client/react";
import {
  APPROVE_ORG_APPLICATION,
  MARK_ORG_APPLICATION_SPAM,
  ORG_APPLICATION,
  ORG_APPLICATIONS,
  ORG_APPLICATION_COUNTS,
  REJECT_ORG_APPLICATION,
  REQUEST_ORG_APPLICATION_CHANGES,
  SET_ORGANISATION_VERIFIED,
  START_ORG_APPLICATION_REVIEW,
} from "@/services/networks/graphql/admin/orgApplications";
import type {
  OrgApplicationAdminView,
  OrgApplicationRow,
  OrgApplicationStatus,
  OrgCreatedEntity,
  OrgKind,
} from "@/lib/orgApplications";

export interface OrgApplicationFilterInput {
  status?: OrgApplicationStatus[];
  kind?: OrgKind;
  search?: string;
  requestedBadge?: boolean;
}

interface OrgApplicationsData {
  orgApplications: {
    edges: { cursor: string; node: OrgApplicationRow }[];
    hasNextPage: boolean;
    endCursor?: string | null;
  };
}

export const ORG_APPLICATIONS_PAGE_SIZE = 25;

/** Queue page; "Load more" appends the next keyset page (`after` = endCursor). */
export function useOrgApplications(filter: OrgApplicationFilterInput) {
  const query = useQuery<OrgApplicationsData>(ORG_APPLICATIONS, {
    variables: { filter, first: ORG_APPLICATIONS_PAGE_SIZE },
    fetchPolicy: "cache-and-network",
  });
  const { fetchMore } = query;
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<unknown>(null);
  const endCursor = query.data?.orgApplications.endCursor ?? null;
  const hasNextPage = !!query.data?.orgApplications.hasNextPage && !!endCursor;

  const loadMore = useCallback(async () => {
    if (!endCursor) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      await fetchMore({
        variables: { filter, first: ORG_APPLICATIONS_PAGE_SIZE, after: endCursor },
        updateQuery: (previous, { fetchMoreResult }) => {
          if (!fetchMoreResult) return previous;
          const seen = new Set(previous.orgApplications.edges.map((e) => e.node.reference));
          const added = fetchMoreResult.orgApplications.edges.filter((e) => !seen.has(e.node.reference));
          return {
            orgApplications: {
              ...fetchMoreResult.orgApplications,
              edges: [...previous.orgApplications.edges, ...added],
            },
          };
        },
      });
    } catch (err) {
      setMoreError(err);
    } finally {
      setLoadingMore(false);
    }
  }, [fetchMore, filter, endCursor]);

  return {
    rows: useMemo(() => query.data?.orgApplications.edges.map((e) => e.node) ?? [], [query.data]),
    hasNextPage,
    loading: query.loading,
    loadingMore,
    error: query.error ?? moreError,
    refetch: query.refetch,
    loadMore,
  };
}

export function useOrgApplication(reference: string | undefined) {
  return useQuery<{ orgApplication: OrgApplicationAdminView | null }>(ORG_APPLICATION, {
    variables: { reference: reference ?? "" },
    skip: !reference,
    // Document links expire after 15 min: never reuse a stale cached detail.
    fetchPolicy: "network-only",
  });
}

const COUNTS_POLL_MS = 120_000;
const FOCUS_MIN_GAP_MS = 30_000;

/** Counts for the nav badge: a slow poll while the tab is visible plus a refetch on focus. */
export function useOrgApplicationCounts(enabled = true) {
  const query = useQuery<{
    orgApplicationCounts: { submitted: number; underReview: number; changesRequested: number };
  }>(ORG_APPLICATION_COUNTS, { fetchPolicy: "cache-and-network", skip: !enabled });
  const { refetch } = query;
  const last = useRef(Date.now());

  useEffect(() => {
    if (!enabled) return undefined;
    const refresh = (force: boolean) => {
      const now = Date.now();
      if (!force && now - last.current < FOCUS_MIN_GAP_MS) return;
      last.current = now;
      void Promise.resolve(refetch()).catch((): undefined => undefined);
    };
    const onFocus = () => refresh(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh(true);
    }, COUNTS_POLL_MS);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
    };
  }, [enabled, refetch]);

  return query.data?.orgApplicationCounts ?? null;
}

interface ApprovalResult {
  application: OrgApplicationAdminView;
  createdEntity: OrgCreatedEntity;
  adminInviteSent: boolean;
}

/**
 * The admin Apollo client uses errorPolicy "all": a refused mutation RESOLVES
 * with `error`/`errors` and no data. Each action throws unless the result has
 * no errors AND carries data, so callers toast success only after it resolves.
 */
export function useOrgApplicationActions() {
  const client = useApolloClient();

  const run = useCallback(
    async <T,>(mutation: DocumentNode, variables: Record<string, unknown>, field: string): Promise<T> => {
      const result = (await client.mutate({ mutation, variables })) as unknown as {
        data?: Record<string, T | null> | null;
        error?: unknown;
        errors?: ReadonlyArray<unknown>;
      };
      if (result.error) throw result.error;
      if (result.errors?.length) throw { errors: result.errors };
      const payload = result.data?.[field];
      if (!payload) throw new Error("empty org application mutation result");
      return payload;
    },
    [client],
  );

  return useMemo(
    () => ({
      startReview: (reference: string) =>
        run<OrgApplicationAdminView>(START_ORG_APPLICATION_REVIEW, { reference }, "startOrgApplicationReview"),
      requestChanges: (reference: string, note: string) =>
        run<OrgApplicationAdminView>(REQUEST_ORG_APPLICATION_CHANGES, { reference, note }, "requestOrgApplicationChanges"),
      approve: (vars: {
        reference: string;
        communityTypeId?: string;
        grantVerifiedBadge?: boolean;
        internalNote?: string;
      }) => run<ApprovalResult>(APPROVE_ORG_APPLICATION, vars, "approveOrgApplication"),
      reject: (reference: string, reason: string, internalNote?: string) =>
        run<OrgApplicationAdminView>(REJECT_ORG_APPLICATION, { reference, reason, internalNote }, "rejectOrgApplication"),
      markSpam: (reference: string, internalNote?: string) =>
        run<OrgApplicationAdminView>(MARK_ORG_APPLICATION_SPAM, { reference, internalNote }, "markOrgApplicationSpam"),
    }),
    [run],
  );
}

export function useSetOrganisationVerified() {
  return useMutation<{ setOrganisationVerified: boolean }, { kind: OrgKind; id: string; verified: boolean }>(
    SET_ORGANISATION_VERIFIED,
  );
}
