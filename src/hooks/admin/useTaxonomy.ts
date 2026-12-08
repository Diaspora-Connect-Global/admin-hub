import { useCallback } from "react";
import type { ApolloCache } from "@apollo/client";
import { useQuery, useMutation } from "@apollo/client/react";
import {
  ADMIN_TAXONOMY,
  ADMIN_TAXONOMY_SUGGESTIONS,
  ADMIN_CREATE_TAXONOMY_ITEM,
  ADMIN_UPDATE_TAXONOMY_ITEM,
  ADMIN_RETIRE_TAXONOMY_ITEM,
  ADMIN_RESTORE_TAXONOMY_ITEM,
  ADMIN_RESOLVE_TAXONOMY_SUGGESTION,
  ADMIN_ADD_TAXONOMY_SKILL_SECTOR,
  ADMIN_REMOVE_TAXONOMY_SKILL_SECTOR,
  type TaxonomyAdminTree,
  type TaxonomyLevel,
  type TaxonomySuggestion,
  type TaxonomySuggestionPage,
  type TaxonomySuggestionStatus,
  type CreateTaxonomyItemInput,
  type UpdateTaxonomyItemInput,
  type ResolveTaxonomySuggestionInput,
} from "@/services/networks/graphql/admin/taxonomy";
import { useToast } from "@/hooks/use-toast";
import i18n from "@/i18n";
import { taxonomyErrorCode, taxonomyErrorMessage } from "@/lib/taxonomy";

export function useAdminTaxonomy() {
  return useQuery<{ adminTaxonomy: TaxonomyAdminTree }>(ADMIN_TAXONOMY, {
    notifyOnNetworkStatusChange: true,
  });
}

export const SUGGESTIONS_PAGE_SIZE = 50;

export function useTaxonomySuggestions(status: TaxonomySuggestionStatus) {
  return useQuery<{ adminTaxonomySuggestions: TaxonomySuggestionPage }>(ADMIN_TAXONOMY_SUGGESTIONS, {
    variables: { status, first: SUGGESTIONS_PAGE_SIZE },
    notifyOnNetworkStatusChange: true,
  });
}

export type ActionResult = { ok: boolean; code?: string | null; error?: unknown };

/**
 * The admin Apollo client uses `errorPolicy: "all"`, so a refused mutation RESOLVES with
 * `data: null` and the failure on `result.error` (v4) or `result.errors` (v3-style). Callers must
 * never toast success unless this says ok.
 */
export function failureOf(result: unknown, field: string): unknown | null {
  const r = result as { data?: Record<string, unknown> | null; error?: unknown; errors?: unknown[] } | undefined;
  if (r?.error) return r.error;
  if (r?.errors?.length) return { errors: r.errors };
  if (!r?.data || !r.data[field]) return new Error("missing result");
  return null;
}

/**
 * Mutations for the category list. The tree mutations return the whole updated tree, which is
 * written straight into the `adminTaxonomy` query so the screen refreshes from the server's answer.
 */
export function useTaxonomyActions() {
  const [createItem] = useMutation<{ adminCreateTaxonomyItem: TaxonomyAdminTree }, { input: CreateTaxonomyItemInput }>(
    ADMIN_CREATE_TAXONOMY_ITEM,
  );
  const [updateItem] = useMutation<{ adminUpdateTaxonomyItem: TaxonomyAdminTree }, { input: UpdateTaxonomyItemInput }>(
    ADMIN_UPDATE_TAXONOMY_ITEM,
  );
  const [retireItem] = useMutation<
    { adminRetireTaxonomyItem: TaxonomyAdminTree },
    { level: TaxonomyLevel; code: string; expectedVersion?: number }
  >(ADMIN_RETIRE_TAXONOMY_ITEM);
  const [restoreItem] = useMutation<
    { adminRestoreTaxonomyItem: TaxonomyAdminTree },
    { level: TaxonomyLevel; code: string; expectedVersion?: number }
  >(ADMIN_RESTORE_TAXONOMY_ITEM);
  const [addSkillSector] = useMutation<
    { adminAddTaxonomySkillSector: TaxonomyAdminTree },
    { skillCode: string; sectorCode: string; expectedVersion?: number }
  >(ADMIN_ADD_TAXONOMY_SKILL_SECTOR);
  const [removeSkillSector] = useMutation<
    { adminRemoveTaxonomySkillSector: TaxonomyAdminTree },
    { skillCode: string; sectorCode: string; expectedVersion?: number }
  >(ADMIN_REMOVE_TAXONOMY_SKILL_SECTOR);
  const [resolveSuggestion] = useMutation<
    { adminResolveTaxonomySuggestion: TaxonomySuggestion },
    { input: ResolveTaxonomySuggestionInput }
  >(ADMIN_RESOLVE_TAXONOMY_SUGGESTION, {
    refetchQueries: [ADMIN_TAXONOMY, ADMIN_TAXONOMY_SUGGESTIONS],
    awaitRefetchQueries: true,
  });
  const { data: treeData, refetch } = useAdminTaxonomy();
  // The tree version the admin is looking at: sent with every write so the server can refuse a
  // change made on top of a list somebody else has since edited.
  const version = treeData?.adminTaxonomy?.version;
  const { toast } = useToast();

  const writeTree = useCallback(
    (cache: ApolloCache, tree?: TaxonomyAdminTree) => {
      if (tree) cache.writeQuery({ query: ADMIN_TAXONOMY, data: { adminTaxonomy: tree } });
    },
    [],
  );

  // Someone else changed the list: bring the latest one in and say so. Never retried silently:
  // the admin reviews the new list and applies the change again. A toast, because the reload
  // re-renders the editor and would wipe an inline message.
  const onConflict = useCallback((): void => {
    void refetch().catch((): undefined => undefined);
    toast({
      title: i18n.t("taxonomy.conflictTitle"),
      description: taxonomyErrorMessage("TAXONOMY_VERSION_CONFLICT"),
      variant: "destructive",
    });
  }, [refetch, toast]);

  const settle = useCallback(
    async (run: () => Promise<unknown>, field: string): Promise<ActionResult> => {
      try {
        const result = await run();
        const failure = failureOf(result, field);
        if (failure) {
          const code = taxonomyErrorCode(failure);
          // Someone else changed the list: bring the latest one in.
          if (code === "TAXONOMY_VERSION_CONFLICT") onConflict();
          return { ok: false, code, error: failure };
        }
        return { ok: true };
      } catch (error) {
        const code = taxonomyErrorCode(error);
        if (code === "TAXONOMY_VERSION_CONFLICT") onConflict();
        return { ok: false, code, error };
      }
    },
    [onConflict],
  );

  const withVersion = <T extends { expectedVersion?: number }>(input: T): T =>
    version != null && input.expectedVersion == null ? { ...input, expectedVersion: version } : input;

  return {
    create: (input: CreateTaxonomyItemInput) =>
      settle(
        () =>
          createItem({
            variables: { input: withVersion(input) },
            update: (cache, { data }) => writeTree(cache, data?.adminCreateTaxonomyItem),
          }),
        "adminCreateTaxonomyItem",
      ),
    update: (input: UpdateTaxonomyItemInput) =>
      settle(
        () =>
          updateItem({
            variables: { input: withVersion(input) },
            update: (cache, { data }) => writeTree(cache, data?.adminUpdateTaxonomyItem),
          }),
        "adminUpdateTaxonomyItem",
      ),
    retire: (level: TaxonomyLevel, code: string) =>
      settle(
        () =>
          retireItem({
            variables: { level, code, ...(version != null && { expectedVersion: version }) },
            update: (cache, { data }) => writeTree(cache, data?.adminRetireTaxonomyItem),
          }),
        "adminRetireTaxonomyItem",
      ),
    restore: (level: TaxonomyLevel, code: string) =>
      settle(
        () =>
          restoreItem({
            variables: { level, code, ...(version != null && { expectedVersion: version }) },
            update: (cache, { data }) => writeTree(cache, data?.adminRestoreTaxonomyItem),
          }),
        "adminRestoreTaxonomyItem",
      ),
    // "Also listed under": both answer with the whole new tree, written straight into the cache.
    addSector: (skillCode: string, sectorCode: string) =>
      settle(
        () =>
          addSkillSector({
            variables: { skillCode, sectorCode, ...(version != null && { expectedVersion: version }) },
            update: (cache, { data }) => writeTree(cache, data?.adminAddTaxonomySkillSector),
          }),
        "adminAddTaxonomySkillSector",
      ),
    removeSector: (skillCode: string, sectorCode: string) =>
      settle(
        () =>
          removeSkillSector({
            variables: { skillCode, sectorCode, ...(version != null && { expectedVersion: version }) },
            update: (cache, { data }) => writeTree(cache, data?.adminRemoveTaxonomySkillSector),
          }),
        "adminRemoveTaxonomySkillSector",
      ),
    resolve: (input: ResolveTaxonomySuggestionInput) =>
      settle(
        () =>
          resolveSuggestion({
            variables: { input: input.skill ? { ...input, skill: withVersion(input.skill) } : input },
          }),
        "adminResolveTaxonomySuggestion",
      ),
  };
}
