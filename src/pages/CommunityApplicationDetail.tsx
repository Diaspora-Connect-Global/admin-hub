import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AlertTriangle, ArrowLeft, BadgeCheck, CheckCircle2, ExternalLink, FileText, Loader2 } from "lucide-react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/hooks/use-toast";
import { useOrgApplication, useOrgApplicationActions } from "@/hooks/admin/useOrgApplications";
import {
  ApproveDialog,
  RequiredNoteDialog,
  SpamDialog,
  type ApproveValues,
} from "@/components/orgApplications/OrgApplicationDialogs";
import {
  availableActions,
  isAlreadyDecided,
  orgApplicationErrorMessage,
  organisationRoute,
  safeExternalUrl,
  statusVariant,
  type OrgAction,
  type OrgApplicationAdminView,
  type OrgCreatedEntity,
  countryDisplayName,
  formatOrgDateTime,
} from "@/lib/orgApplications";

const fmtSize = (bytes: number) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground break-words">{children}</dd>
    </div>
  );
}

type DialogKind = "changes" | "approve" | "reject" | "spam" | null;

export default function CommunityApplicationDetail() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { reference } = useParams<{ reference: string }>();
  const { data, loading, error, refetch } = useOrgApplication(reference);
  const actions = useOrgApplicationActions();
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [busy, setBusy] = useState(false);
  const [approval, setApproval] = useState<{ entity: OrgCreatedEntity; adminInviteSent: boolean } | null>(null);

  const app = data?.orgApplication ?? null;

  const reload = async () => {
    try {
      await refetch();
    } catch {
      // The page keeps the last good copy; the next action or reload will retry.
    }
  };

  /** Runs one admin action; success toast only after the mutation truly resolved with data. */
  const perform = async (successKey: string, fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      const result = await fn();
      setDialog(null);
      toast({ title: t(successKey) });
      await reload();
      return result;
    } catch (err) {
      toast({
        title: t("orgApplications.errors.actionFailed"),
        description: orgApplicationErrorMessage(err, t),
        variant: "destructive",
      });
      if (isAlreadyDecided(err)) {
        setDialog(null);
        await reload();
      }
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  const doApprove = async (values: ApproveValues) => {
    if (!app) return;
    const result = (await perform("orgApplications.toast.approved", () =>
      actions.approve({ reference: app.reference, ...values }),
    )) as { createdEntity: OrgCreatedEntity; adminInviteSent: boolean } | undefined;
    if (result) setApproval({ entity: result.createdEntity, adminInviteSent: result.adminInviteSent });
  };

  if (loading && !app) {
    return (
      <AdminLayout>
        <p className="py-12 text-center text-muted-foreground">{t("orgApplications.detail.loading")}</p>
      </AdminLayout>
    );
  }

  if (!app) {
    return (
      <AdminLayout>
        <div className="space-y-4 py-12 text-center">
          <p role="alert" className={error ? "text-destructive" : "text-muted-foreground"}>
            {error ? t("orgApplications.detail.error") : t("orgApplications.detail.notFound")}
          </p>
          <Button variant="outline" onClick={() => navigate("/community-applications")}>
            {t("orgApplications.detail.back")}
          </Button>
        </div>
      </AdminLayout>
    );
  }

  const available = availableActions(app.status);
  const has = (a: OrgAction) => available.includes(a);
  const link = safeExternalUrl(app.publicLink);
  const entity = approval?.entity ?? app.createdEntity ?? null;

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start gap-4">
          <Button variant="ghost" size="icon" aria-label={t("orgApplications.detail.back")} onClick={() => navigate("/community-applications")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl sm:text-2xl font-semibold text-foreground">{app.name}</h1>
              <Badge variant="outline">{t(`orgApplications.kind.${app.kind}`)}</Badge>
              <StatusBadge variant={statusVariant(app.status)}>{t(`orgApplications.status.${app.status}`)}</StatusBadge>
              {app.requestVerifiedBadge && (
                <span className="inline-flex items-center gap-1 text-sm text-info">
                  <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                  {t("orgApplications.queue.badgeRequested")}
                </span>
              )}
            </div>
            <p className="mt-1 font-mono text-sm text-muted-foreground">{app.reference}</p>
          </div>
          {available.length > 0 && (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("orgApplications.actions.group")}>
              {has("startReview") && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => void perform("orgApplications.toast.reviewStarted", () => actions.startReview(app.reference))}
                >
                  {t("orgApplications.actions.startReview")}
                </Button>
              )}
              {has("requestChanges") && (
                <Button variant="outline" disabled={busy} onClick={() => setDialog("changes")}>
                  {t("orgApplications.actions.requestChanges")}
                </Button>
              )}
              {has("approve") && (
                <Button disabled={busy} onClick={() => setDialog("approve")}>
                  {t("orgApplications.actions.approve")}
                </Button>
              )}
              {has("reject") && (
                <Button variant="destructive" disabled={busy} onClick={() => setDialog("reject")}>
                  {t("orgApplications.actions.reject")}
                </Button>
              )}
              {has("markSpam") && (
                <Button variant="outline" disabled={busy} onClick={() => setDialog("spam")}>
                  {t("orgApplications.actions.markSpam")}
                </Button>
              )}
            </div>
          )}
        </div>

        {entity && (
          <Alert>
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <AlertTitle>{t("orgApplications.approved.title", { name: entity.name })}</AlertTitle>
            <AlertDescription className="space-y-2">
              <Link to={organisationRoute(entity)} className="text-primary underline underline-offset-4">
                {t(`orgApplications.approved.open.${entity.kind}`)}
              </Link>
              {approval && !approval.adminInviteSent && (
                <p role="alert" className="flex items-center gap-2 text-warning">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  {t("orgApplications.approved.inviteFailed")}
                </p>
              )}
            </AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <ApplicationFields app={app} link={link} />
            <DocumentsCard app={app} onRefresh={reload} />
            <HistoryCard app={app} />
          </div>
          <div className="space-y-6">
            <ChecksCard app={app} />
            <NotesCard app={app} />
          </div>
        </div>
      </div>

      <RequiredNoteDialog
        mode="changes"
        open={dialog === "changes"}
        busy={busy}
        onOpenChange={(o) => !o && setDialog(null)}
        onSubmit={(note) => void perform("orgApplications.toast.changesRequested", () => actions.requestChanges(app.reference, note))}
      />
      <RequiredNoteDialog
        mode="reject"
        open={dialog === "reject"}
        busy={busy}
        onOpenChange={(o) => !o && setDialog(null)}
        onSubmit={(reason) => void perform("orgApplications.toast.rejected", () => actions.reject(app.reference, reason))}
      />
      <ApproveDialog
        open={dialog === "approve"}
        busy={busy}
        kind={app.kind}
        documentCount={app.documents.length}
        onOpenChange={(o) => !o && setDialog(null)}
        onSubmit={(values) => void doApprove(values)}
      />
      <SpamDialog
        open={dialog === "spam"}
        busy={busy}
        onOpenChange={(o) => !o && setDialog(null)}
        onSubmit={(note) => void perform("orgApplications.toast.spam", () => actions.markSpam(app.reference, note))}
      />
    </AdminLayout>
  );
}

function ApplicationFields({ app, link }: { app: OrgApplicationAdminView; link: string | null }) {
  const { t, i18n } = useTranslation();
  return (
    <Card className="glass">
      <CardHeader>
        <CardTitle className="text-base">{t("orgApplications.detail.application")}</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("orgApplications.columns.country")}>
            {countryDisplayName(app.country, i18n.language)}
            {app.city ? `, ${app.city}` : ""}
          </Field>
          <Field label={t("orgApplications.columns.submitted")}>{formatOrgDateTime(app.submittedAt, i18n.language)}</Field>
          <div className="sm:col-span-2">
            <Field label={t("orgApplications.detail.description")}>
              <span className="whitespace-pre-wrap">{app.description}</span>
            </Field>
          </div>
          <Field label={t("orgApplications.detail.publicLink")}>
            {link ? (
              <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline underline-offset-4">
                {link}
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                <span className="sr-only">{t("orgApplications.detail.opensNewTab")}</span>
              </a>
            ) : app.publicLink ? (
              <span className="text-muted-foreground">{app.publicLink}</span>
            ) : (
              "—"
            )}
          </Field>
          <Field label={t("orgApplications.detail.contactName")}>{app.contactName}</Field>
          <Field label={t("orgApplications.detail.contactRole")}>{app.contactRole}</Field>
          <Field label={t("orgApplications.detail.contactEmail")}>{app.contactEmail}</Field>
          <Field label={t("orgApplications.detail.contactPhone")}>{app.contactPhone || "—"}</Field>
        </dl>
      </CardContent>
    </Card>
  );
}

function DocumentsCard({ app, onRefresh }: { app: OrgApplicationAdminView; onRefresh: () => Promise<void> }) {
  const { t } = useTranslation();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <Card className="glass">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{t("orgApplications.detail.documents")}</CardTitle>
        {app.documents.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              await onRefresh();
              setRefreshing(false);
            }}
          >
            {refreshing && <Loader2 className="mr-2 h-3 w-3 animate-spin" aria-hidden="true" />}
            {t("orgApplications.detail.refreshLinks")}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {app.documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("orgApplications.detail.noDocuments")}</p>
        ) : (
          <>
            <p className="mb-3 text-xs text-muted-foreground">{t("orgApplications.detail.linksExpire")}</p>
            <ul className="divide-y divide-border/50">
              {app.documents.map((doc) => (
                <li key={doc.documentRef} className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{doc.filename}</p>
                      <p className="text-xs text-muted-foreground">
                        {t(`orgApplications.docType.${doc.docType}`, { defaultValue: doc.docType })} · {fmtSize(doc.sizeBytes)}
                      </p>
                    </div>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <a href={doc.viewUrl} target="_blank" rel="noopener noreferrer">
                      {t("orgApplications.detail.open")}
                      <span className="sr-only"> {doc.filename} {t("orgApplications.detail.opensNewTab")}</span>
                    </a>
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function HistoryCard({ app }: { app: OrgApplicationAdminView }) {
  const { t, i18n } = useTranslation();
  return (
    <Card className="glass">
      <CardHeader>
        <CardTitle className="text-base">{t("orgApplications.detail.history")}</CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="space-y-3">
          {app.history.map((entry, index) => (
            <li key={`${entry.at}-${index}`} className="rounded-md bg-muted/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-medium text-foreground">
                  {t(`orgApplications.status.${entry.toStatus}`)}
                  <span className="font-normal text-muted-foreground"> · {entry.actorLabel}</span>
                </span>
                <time className="text-xs text-muted-foreground" dateTime={entry.at}>
                  {formatOrgDateTime(entry.at, i18n.language)}
                </time>
              </div>
              {entry.note && <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{entry.note}</p>}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

function ChecksCard({ app }: { app: OrgApplicationAdminView }) {
  const { t } = useTranslation();
  const c = app.checks;
  const row = (label: string, value: ReactNode, warn = false) => (
    <li className={`flex items-start justify-between gap-3 rounded-md px-2 py-1.5 text-sm ${warn ? "bg-warning/15" : ""}`}>
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium text-foreground">{value}</span>
    </li>
  );
  return (
    <Card className="glass">
      <CardHeader>
        <CardTitle className="text-base">{t("orgApplications.checks.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-1">
          {row(
            t("orgApplications.checks.nameConflicts"),
            c.nameConflicts.length ? c.nameConflicts.join(", ") : t("orgApplications.checks.none"),
            c.nameConflicts.length > 0,
          )}
          {row(t("orgApplications.checks.openFromEmail"), c.openApplicationsFromEmail, c.openApplicationsFromEmail > 1)}
          {row(
            t("orgApplications.checks.disposable"),
            c.disposableEmailDomain ? t("orgApplications.checks.yes") : t("orgApplications.checks.no"),
            c.disposableEmailDomain,
          )}
          {row(
            t("orgApplications.checks.hasAccount"),
            c.applicantHasAccount
              ? c.applicantAccountAgeDays != null
                ? t("orgApplications.checks.accountAge", { count: c.applicantAccountAgeDays })
                : t("orgApplications.checks.yes")
              : t("orgApplications.checks.no"),
          )}
        </ul>
      </CardContent>
    </Card>
  );
}

function NotesCard({ app }: { app: OrgApplicationAdminView }) {
  const { t, i18n } = useTranslation();
  if (!app.decisionNote && !app.internalNote && !app.decidedByLabel) return null;
  return (
    <Card className="glass">
      <CardHeader>
        <CardTitle className="text-base">{t("orgApplications.detail.decision")}</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="space-y-4">
          {app.decidedByLabel && (
            <Field label={t("orgApplications.detail.decidedBy")}>
              {app.decidedByLabel} · {formatOrgDateTime(app.decidedAt, i18n.language)}
            </Field>
          )}
          {app.verifiedBadgeGranted && (
            <Field label={t("orgApplications.verified.label")}>{t("orgApplications.detail.badgeGranted")}</Field>
          )}
          {app.decisionNote && (
            <Field label={t("orgApplications.detail.decisionNote")}>
              <span className="whitespace-pre-wrap">{app.decisionNote}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{t("orgApplications.detail.shownToApplicant")}</span>
            </Field>
          )}
          {app.internalNote && (
            <Field label={t("orgApplications.internalNoteLabel")}>
              <span className="whitespace-pre-wrap">{app.internalNote}</span>
            </Field>
          )}
        </dl>
      </CardContent>
    </Card>
  );
}
