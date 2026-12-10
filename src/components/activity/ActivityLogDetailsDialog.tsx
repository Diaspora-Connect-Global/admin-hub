import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { ActivityLogEntry } from "@/services/networks/graphql/admin/activityLog";
import { appLabel, argsToRows, clientSummary, formatActivityTime, formatDuration, humanizeCode, maskIds } from "./activityLogFormat";
import { ActorKindBadge, OutcomeBadge } from "./ActivityBadges";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      <div className="break-words text-sm">{children}</div>
    </div>
  );
}

/** Every field of one activity entry. No id is rendered; uuids anywhere are masked. */
export function ActivityLogDetailsDialog({
  entry,
  onClose,
}: {
  entry: ActivityLogEntry | null;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const linked = t("activity.linkedRecord");
  const mask = (s: string | null | undefined) => (s ? maskIds(s, linked) : "—");
  const rows = entry ? argsToRows(entry.argsJson, linked) : [];
  const client = entry?.operationType === "CLIENT" ? clientSummary(entry.argsJson, linked) : null;
  const actionLabel = entry ? (client ? t("activity.pageView") : mask(entry.actionLabel)) : "";

  return (
    <Dialog open={!!entry} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-xl overflow-y-auto bg-card border-border">
        <DialogHeader>
          <DialogTitle>{t("activity.details.title")}</DialogTitle>
          <DialogDescription>{actionLabel}</DialogDescription>
        </DialogHeader>
        {entry && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={t("activity.col.time")}>{formatActivityTime(entry.occurredAt, i18n.language)}</Field>
              <Field label={t("activity.col.outcome")}>
                <OutcomeBadge outcome={entry.outcome} />
                {entry.errorCode && <span className="ml-2 font-mono text-xs">{mask(entry.errorCode)}</span>}
              </Field>
              <Field label={t("activity.col.actor")}>
                <div>{mask(entry.actorLabel) === "—" ? t("common.unknownUser") : mask(entry.actorLabel)}</div>
                {entry.actorEmail && <div className="text-xs text-muted-foreground">{entry.actorEmail}</div>}
                <ActorKindBadge kind={entry.actorKind} className="mt-1" />
              </Field>
              <Field label={t("activity.col.action")}>
                <div>{actionLabel}</div>
                <div className="font-mono text-xs text-muted-foreground">{mask(entry.action)}</div>
              </Field>
              <Field label={t("activity.col.target")}>
                <div>{entry.targetLabel ? mask(entry.targetLabel) : humanizeCode(mask(entry.targetType))}</div>
                {entry.targetType && entry.targetLabel && (
                  <div className="text-xs text-muted-foreground">{humanizeCode(mask(entry.targetType))}</div>
                )}
              </Field>
              {client && (
                <>
                  <Field label={t("activity.details.route")}>
                    <span className="font-mono text-xs">{client.route || "—"}</span>
                  </Field>
                  <Field label={t("activity.details.timeOnPage")}>{formatDuration(client.visibleMs, t)}</Field>
                  <Field label={t("activity.details.totalTime")}>{formatDuration(client.totalMs, t)}</Field>
                </>
              )}
              <Field label={t("activity.details.operation")}>{t(`activity.operationType.${entry.operationType}`)}</Field>
              <Field label={t("activity.col.app")}>{appLabel(entry.clientApp, t)}</Field>
              <Field label={t("activity.col.ip")}>
                <span className="font-mono text-xs">{entry.ipAddress ?? "—"}</span>
              </Field>
              <Field label={t("activity.details.duration")}>
                {entry.durationMs != null ? `${entry.durationMs} ms` : "—"}
              </Field>
              <div className="sm:col-span-2">
                <Field label={t("activity.details.userAgent")}>
                  <span className="font-mono text-xs">{mask(entry.userAgent)}</span>
                </Field>
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs text-muted-foreground">{t("activity.details.arguments")}</span>
              {rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("activity.details.noArguments")}</p>
              ) : (
                <dl className="divide-y divide-border rounded-md border border-border text-sm">
                  {rows.map((row, i) => (
                    <div key={`${row.key}-${i}`} className="grid grid-cols-1 gap-1 px-3 py-2 sm:grid-cols-3 sm:gap-3">
                      <dt className="break-words font-mono text-xs text-muted-foreground">{row.key}</dt>
                      <dd className="break-words sm:col-span-2">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {entry.actorUserId && (
                <Button asChild variant="outline" size="sm">
                  <Link to={`/users/${entry.actorUserId}`}>{t("activity.details.openActor")}</Link>
                </Button>
              )}
              {entry.targetUserId && (
                <Button asChild variant="outline" size="sm">
                  <Link to={`/users/${entry.targetUserId}`}>{t("activity.details.openTarget")}</Link>
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={onClose}>
                {t("common.close")}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
