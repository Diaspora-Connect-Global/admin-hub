import { useState } from "react";
import { Loader2 } from "lucide-react";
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

const STATUS_LABEL: Record<TaxonomySuggestionStatus, string> = {
  PENDING: "Pending",
  ADDED: "Added",
  DISMISSED: "Dismissed",
};

interface Props {
  index: TaxonomyIndex;
  isSuperAdmin: boolean;
  actions: Pick<Actions, "resolve">;
  formatDate: (iso: string) => string;
}

/** The "suggest a skill" queue. The API carries no user data, so none is shown. */
export function TaxonomySuggestions({ index, isSuperAdmin, actions, formatDate }: Props) {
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
      setActionError("Could not load more suggestions. Please try again.");
    } finally {
      setLoadingMore(false);
    }
  };

  const addAsSkill = async (skill: CreateTaxonomyItemInput) => {
    if (!adding) return { ok: false as const, code: null, error: null };
    const result = await actions.resolve({ id: adding.id, action: "ADD_AS_SKILL", skill });
    if (result.ok) toast({ title: "Skill added" });
    return result;
  };

  const dismiss = async () => {
    const target = dismissing;
    setDismissing(null);
    if (!target) return;
    setActionError(null);
    const result = await actions.resolve({ id: target.id, action: "DISMISS" });
    if (result.ok) toast({ title: "Suggestion dismissed" });
    else setActionError(taxonomyErrorMessage(result.code ?? result.error));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="tax-sugg-status">Status</Label>
          <select
            id="tax-sugg-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as TaxonomySuggestionStatus);
              setActionError(null);
            }}
            className="flex h-10 w-48 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {(Object.keys(STATUS_LABEL) as TaxonomySuggestionStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <p className="max-w-md text-xs text-muted-foreground">
          People type a skill when they pick Other. Identical texts in one sector are grouped and counted. Who suggested
          them is never shown.
        </p>
      </div>

      {actionError && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}

      {error && !data ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription className="flex items-center justify-between gap-3">
            Could not load the suggestions.
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : loading && !data ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading suggestions">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {status === "PENDING" ? "No suggestions are waiting for review." : `No ${STATUS_LABEL[status].toLowerCase()} suggestions.`}
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-2" aria-label="Skill suggestions">
          {items.map((s) => (
            <li key={s.id}>
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 space-y-1">
                    <p className="break-words font-medium">{s.text}</p>
                    <p className="text-sm text-muted-foreground">
                      Sector: {sectorName(s.sectorCode)} &middot; Suggested {s.count} {s.count === 1 ? "time" : "times"}{" "}
                      &middot; First {formatDate(s.firstSuggestedAt)} &middot; Last {formatDate(s.lastSuggestedAt)}
                    </p>
                    <div className="flex items-center gap-2">
                      <Badge variant={s.status === "PENDING" ? "secondary" : "outline"}>{STATUS_LABEL[s.status]}</Badge>
                      {s.status === "ADDED" && s.resolvedSkillCode && (
                        <span className="text-xs text-muted-foreground">
                          Added as <span className="font-mono">{s.resolvedSkillCode}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  {s.status === "PENDING" && (
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => setAdding(s)}>
                        Add as skill
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setDismissing(s)}>
                        Dismiss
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
            Load more
          </Button>
        </div>
      )}

      <TaxonomyItemDialog
        open={adding !== null}
        onOpenChange={(o) => !o && setAdding(null)}
        preset={{ level: "SKILL", parentCode: adding?.sectorCode, englishName: adding?.text }}
        index={index}
        isSuperAdmin={isSuperAdmin}
        submitLabel="Add as skill"
        onSubmit={addAsSkill}
      />

      <AlertDialog open={dismissing !== null} onOpenChange={(o) => !o && setDismissing(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Dismiss this suggestion?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{dismissing?.text}&rdquo; will be marked as dismissed and leave the pending list. Nothing is
              deleted; you can still find it under Dismissed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void dismiss()}>Dismiss</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
