import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LoadingState, ErrorState, EmptyState } from "@/components/common/StateViews";
import { friendlyErrorMessage } from "@/lib/graphqlErrors";
import { Loader2 } from "lucide-react";
import type { ActivityLogEntry } from "@/services/networks/graphql/admin/activityLog";
import { useActivityLog } from "@/hooks/admin/useActivityLog";
import type { ActivityLogFilter } from "@/services/networks/graphql/admin/activityLog";
import { appLabel, clientSummary, formatActivityTime, formatDuration, humanizeCode, maskIds } from "./activityLogFormat";
import { ActorKindBadge, OutcomeBadge } from "./ActivityBadges";
import { ActivityLogDetailsDialog } from "./ActivityLogDetailsDialog";

/**
 * The activity table + states + "Load more" + details dialog, shared by the
 * Activity log page and the user-detail Activity tab. A failed request is an
 * error state, never an empty table. Phones get stacked cards, desktops a table.
 */
export function ActivityLogList({ filter }: { filter: ActivityLogFilter }) {
  const { t, i18n } = useTranslation();
  const log = useActivityLog(filter);
  const [selected, setSelected] = useState<ActivityLogEntry | null>(null);
  const linked = t("activity.linkedRecord");
  const mask = (s: string | null | undefined) => (s ? maskIds(s, linked) : "");

  const actorOf = (e: ActivityLogEntry) => mask(e.actorLabel) || t("common.unknownUser");
  // A page view reads "Opened page" + its route pattern + time on page; other rows as recorded.
  const actionOf = (e: ActivityLogEntry) => (e.operationType === "CLIENT" ? t("activity.pageView") : mask(e.actionLabel));
  const targetOf = (e: ActivityLogEntry) => {
    if (e.operationType !== "CLIENT") return mask(e.targetLabel) || (e.targetType ? humanizeCode(mask(e.targetType)) : "") || "—";
    const c = clientSummary(e.argsJson, linked);
    return [c.route || "—", c.visibleMs !== null ? t("activity.timeOnPageShort", { time: formatDuration(c.visibleMs, t) }) : ""]
      .filter(Boolean)
      .join(" · ");
  };

  if (log.loading) return <LoadingState rows={6} />;
  if (log.error) return <ErrorState message={friendlyErrorMessage(log.error)} onRetry={() => log.refetch()} />;
  if (log.items.length === 0) {
    return <EmptyState title={t("activity.empty")} message={t("activity.emptyHint")} />;
  }

  return (
    <div className="space-y-4">
      {/* Phones, tablets and narrow laptops (the sidebar takes 256 px): one card per entry. */}
      <ul className="space-y-2 xl:hidden" aria-label={t("activity.title")}>
        {log.items.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              onClick={() => setSelected(e)}
              className="w-full min-w-0 rounded-lg border border-border bg-card p-3 text-left hover:bg-secondary/50"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 break-words text-sm font-medium">{actionOf(e)}</span>
                <OutcomeBadge outcome={e.outcome} className="shrink-0" />
              </div>
              <div className="mt-1 break-words text-xs text-muted-foreground">
                {actorOf(e)} · {targetOf(e)}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <ActorKindBadge kind={e.actorKind} />
                <span>{formatActivityTime(e.occurredAt, i18n.language)}</span>
                <span>{appLabel(e.clientApp, t)}</span>
              </div>
            </button>
          </li>
        ))}
      </ul>

      {/* Desktop: table. */}
      <div className="hidden overflow-x-auto rounded-lg border border-border xl:block">
        <Table>
          <TableHeader>
            <TableRow className="border-border bg-muted/50 hover:bg-transparent">
              {(["time", "actor", "action", "target", "outcome", "app", "ip"] as const).map((c) => (
                <TableHead key={c} className={c === "ip" || c === "app" ? "hidden text-muted-foreground 2xl:table-cell" : "text-muted-foreground"}>
                  {t(`activity.col.${c}`)}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {log.items.map((e) => (
              <TableRow
                key={e.id}
                className="cursor-pointer border-border hover:bg-secondary/50"
                tabIndex={0}
                onClick={() => setSelected(e)}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter" || ev.key === " ") {
                    ev.preventDefault();
                    setSelected(e);
                  }
                }}
              >
                <TableCell className="min-w-[96px] max-w-[120px] text-xs text-muted-foreground">
                  {formatActivityTime(e.occurredAt, i18n.language)}
                  {/* The app gets its own column only on very wide screens. */}
                  <span className="mt-1 block whitespace-nowrap 2xl:hidden">{appLabel(e.clientApp, t)}</span>
                </TableCell>
                <TableCell className="max-w-[170px] text-sm">
                  <span className="block truncate" title={actorOf(e)}>
                    {actorOf(e)}
                  </span>
                  <ActorKindBadge kind={e.actorKind} className="mt-1" />
                </TableCell>
                <TableCell className="max-w-[170px] text-sm">
                  <span className="block truncate" title={actionOf(e)}>
                    {actionOf(e)}
                  </span>
                </TableCell>
                <TableCell className="max-w-[170px] text-sm">
                  <span className="block truncate" title={targetOf(e)}>
                    {targetOf(e)}
                  </span>
                </TableCell>
                <TableCell>
                  <OutcomeBadge outcome={e.outcome} />
                  {e.errorCode && <span className="mt-1 block font-mono text-xs text-muted-foreground">{mask(e.errorCode)}</span>}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-xs 2xl:table-cell">{appLabel(e.clientApp, t)}</TableCell>
                <TableCell className="hidden font-mono text-xs text-muted-foreground 2xl:table-cell">{e.ipAddress ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {log.loadMoreError != null && (
        <p role="alert" className="text-sm text-destructive">
          {t("activity.loadMoreFailed")}
        </p>
      )}
      {log.nextCursor && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => log.loadMore()} disabled={log.loadingMore} className="gap-2">
            {log.loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
            {log.loadingMore ? t("activity.loadingMore") : t("activity.loadMore")}
          </Button>
        </div>
      )}

      <ActivityLogDetailsDialog entry={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
