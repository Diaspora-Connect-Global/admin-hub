import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useTaxonomySuggestions, type useTaxonomyActions } from "@/hooks/admin/useTaxonomy";
import type {
  CreateTaxonomyItemInput,
  TaxonomySuggestion,
  TaxonomySuggestionStatus,
} from "@/services/networks/graphql/admin/taxonomy";
import { itemKey, taxonomyErrorMessage, type TaxonomyIndex } from "@/lib/taxonomy";
import { TaxonomyItemDialog } from "./TaxonomyItemDialog";

type Actions = ReturnType<typeof useTaxonomyActions>;

const STATUSES: readonly TaxonomySuggestionStatus[] = ["PENDING", "ADDED", "DISMISSED"];

interface Props {
  index: TaxonomyIndex;
  isSuperAdmin: boolean;
  actions: Pick<Actions, "resolve">;
  formatDate: (iso: string) => string;
}

/** The "suggest a skill" queue. The API carries no user data, so none is shown. */
export function TaxonomySuggestions({ index, isSuperAdmin, actions, formatDate }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [status, setStatus] = useState<TaxonomySuggestionStatus>("PENDING");
  const { data, loading, error, refetch, fetchMore } = useTaxonomySuggestions(status);
  const [adding, setAdding] = useState<TaxonomySuggestion | null>(null);
  const [dismissing, setDismissing] = useState<TaxonomySuggestion | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const page = data?.adminTaxonomySuggestions;
  const items = page?.items ?? [];
  const sectorName = (code: string) => index.items.get(itemKey("SECTOR", code))?.names.en ?? code;

  const loadMore = async () => {
    if (!page?.nextCursor) return;
    setLoadingMore(true);
    try {
      await fetchMore({
        variables: { after: page.nextCursor },
        updateQuery: (prev, { fetchMoreResult }) => {
          if (!fetchMoreResult) return prev;
          return {
            adminTaxonomySuggestions: {
              ...fetchMoreResult.adminTaxonomySuggestions,
              items: [...prev.adminTaxonomySuggestions.items, ...fetchMoreResult.adminTaxonomySuggestions.items],
            },
          };
        },
      });
    } catch {
      setActionError(t("taxonomy.suggestions.loadMoreFailed"));
    } finally {
      setLoadingMore(false);
    }
  };

  const addAsSkill = async (skill: CreateTaxonomyItemInput) => {
    if (!adding) return { ok: false as const, code: null, error: null };
    const result = await actions.resolve({ id: adding.id, action: "ADD_AS_SKILL", skill });
    if (result.ok) toast({ title: t("taxonomy.suggestions.skillAdded") });
    return result;
  };

  const dismiss = async () => {
    const target = dismissing;
    setDismissing(null);
    if (!target) return;
    setActionError(null);
    const result = await actions.resolve({ id: target.id, action: "DISMISS" });
    if (result.ok) toast({ title: t("taxonomy.suggestions.dismissed") });
    else setActionError(taxonomyErrorMessage(result.code ?? result.error));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="tax-sugg-status">{t("taxonomy.suggestions.statusLabel")}</Label>
          <select
            id="tax-sugg-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as TaxonomySuggestionStatus);
              setActionError(null);
            }}
            className="flex h-10 w-48 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`taxonomy.suggestions.status.${s}`)}
              </option>
            ))}
          </select>
        </div>
        <p className="max-w-md text-xs text-muted-foreground">{t("taxonomy.suggestions.intro")}</p>
      </div>

      {actionError && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}

      {error && !data ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription className="flex items-center justify-between gap-3">
            {t("taxonomy.suggestions.loadFailed")}
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              {t("taxonomy.page.tryAgain")}
            </Button>
          </AlertDescription>
        </Alert>
      ) : loading && !data ? (
        <div className="space-y-2" aria-busy="true" aria-label={t("taxonomy.suggestions.loading")}>
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {t(`taxonomy.suggestions.empty.${status}`)}
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-2" aria-label={t("taxonomy.suggestions.listLabel")}>
          {items.map((s) => (
            <li key={s.id}>
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 space-y-1">
                    <p className="break-words font-medium">{s.text}</p>
                    <p className="text-sm text-muted-foreground">
                      {t("taxonomy.suggestions.meta", {
                        sector: sectorName(s.sectorCode),
                        count: s.count,
                        first: formatDate(s.firstSuggestedAt),
                        last: formatDate(s.lastSuggestedAt),
                      })}
                    </p>
                    <div className="flex items-center gap-2">
                      <Badge variant={s.status === "PENDING" ? "secondary" : "outline"}>
                        {t(`taxonomy.suggestions.status.${s.status}`)}
                      </Badge>
                      {s.status === "ADDED" && s.resolvedSkillCode && (
                        <span className="text-xs text-muted-foreground">
                          {t("taxonomy.suggestions.addedAs")} <span className="font-mono">{s.resolvedSkillCode}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  {s.status === "PENDING" && (
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => setAdding(s)}>
                        {t("taxonomy.suggestions.addAsSkill")}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setDismissing(s)}>
                        {t("taxonomy.suggestions.dismiss")}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {page?.nextCursor && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => void loadMore()} disabled={loadingMore}>
            {loadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("taxonomy.suggestions.loadMore")}
          </Button>
        </div>
      )}

      <TaxonomyItemDialog
        open={adding !== null}
        onOpenChange={(o) => !o && setAdding(null)}
        preset={{ level: "SKILL", parentCode: adding?.sectorCode, englishName: adding?.text }}
        index={index}
        isSuperAdmin={isSuperAdmin}
        submitLabel={t("taxonomy.suggestions.addAsSkill")}
        onSubmit={addAsSkill}
      />

      <AlertDialog open={dismissing !== null} onOpenChange={(o) => !o && setDismissing(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("taxonomy.suggestions.dismissTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("taxonomy.suggestions.dismissBody", { text: dismissing?.text ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("taxonomy.detail.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void dismiss()}>{t("taxonomy.suggestions.dismiss")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
