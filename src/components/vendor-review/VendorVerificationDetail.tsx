import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BadgeCheck, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/hooks/use-toast";
import { useVendorReviewActions, useVendorVerificationDetail } from "@/hooks/admin/useVendorVerification";
import {
  VIEW_URL_MAX_AGE_MS,
  formatBytes,
  formatDateTime,
  offeringKey,
  serverErrorMessage,
  verificationStatusVariant,
} from "@/lib/vendorVerification";
import type { AdminVendorDocument } from "@/services/networks/graphql/vendor/verification";
import { DocumentStatusBadge } from "./DocumentStatusBadge";
import { RejectDocumentDialog } from "./RejectDocumentDialog";
import { VendorLogo } from "./VendorLogo";

interface Props {
  /** Opaque handle used only as an action argument; never rendered. */
  vendorId: string | null;
  onClose: () => void;
  /** Called after an approve/reject so the queue can refresh. */
  onChanged: () => void;
}

export function VendorVerificationDetail({ vendorId, onClose, onChanged }: Props) {
  const { t, i18n } = useTranslation();
  const { toast } = useToast();
  const actions = useVendorReviewActions();
  const { data, loading, error, refetch } = useVendorVerificationDetail(vendorId);
  const detail = data?.adminVendorVerification;

  // When the data (and so the signed links) was fetched; links expire after 5 minutes.
  const fetchedAt = useRef(Date.now());
  useEffect(() => {
    if (detail) fetchedAt.current = Date.now();
  }, [detail]);

  const [busyType, setBusyType] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<AdminVendorDocument | null>(null);

  const docLabel = (type: string) => t(`vendorReview.docType.${type}`);

  const decide = useCallback(
    async (doc: AdminVendorDocument, run: () => Promise<unknown>, successKey: string) => {
      setBusyType(doc.type);
      try {
        await run();
        toast({ title: t(successKey, { document: docLabel(doc.type) }) });
        setRejecting(null);
        onChanged();
      } catch (err) {
        toast({
          title: t("vendorReview.errors.actionFailed"),
          description: serverErrorMessage(err) || t("vendorReview.errors.generic"),
          variant: "destructive",
        });
      } finally {
        // Success or failure (e.g. someone else decided first): show the real state.
        try {
          await refetch();
        } catch {
          /* keep the last good copy */
        }
        setBusyType(null);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refetch, onChanged, t, toast],
  );

  const openDocument = async (doc: AdminVendorDocument) => {
    let url = doc.viewUrl ?? null;
    if (!url || Date.now() - fetchedAt.current > VIEW_URL_MAX_AGE_MS) {
      try {
        const fresh = await refetch();
        url = fresh.data?.adminVendorVerification.documents.find((d) => d.type === doc.type)?.viewUrl ?? null;
      } catch {
        url = null;
      }
    }
    if (!url) {
      toast({ title: t("vendorReview.errors.noLink"), variant: "destructive" });
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const checks = detail?.verifiedChecks ?? [];

  return (
    <>
      <Sheet open={!!vendorId} onOpenChange={(open) => !open && onClose()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            {detail ? (
              <div className="flex min-w-0 items-center gap-3 text-left">
                <VendorLogo name={detail.vendor.displayName} logoUrl={detail.vendor.logoUrl} className="h-12 w-12" />
                <div className="min-w-0">
                  <SheetTitle className="truncate">{detail.vendor.displayName}</SheetTitle>
                  <SheetDescription>
                    {t(`vendorReview.legalType.${detail.vendor.type}`, { defaultValue: detail.vendor.type })}
                    {" · "}
                    {t(offeringKey(detail.vendor.offering))}
                  </SheetDescription>
                </div>
              </div>
            ) : (
              <>
                <SheetTitle>{t("vendorReview.detail.title")}</SheetTitle>
                <SheetDescription>{t("vendorReview.detail.loading")}</SheetDescription>
              </>
            )}
          </SheetHeader>

          {error && !detail ? (
            <p role="alert" className="mt-4 text-sm text-destructive">
              {serverErrorMessage(error) || t("vendorReview.errors.generic")}
            </p>
          ) : null}
          {loading && !detail ? <p className="mt-4 text-sm text-muted-foreground">{t("vendorReview.detail.loading")}</p> : null}

          {detail ? (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge variant={verificationStatusVariant(detail.status)}>
                  {t(`vendorReview.status.${detail.status}`)}
                </StatusBadge>
                {checks.length === 0 ? (
                  <span className="text-sm text-muted-foreground">{t("vendorReview.checks.none")}</span>
                ) : (
                  checks.map((check) => (
                    <Badge key={check} variant="outline" className="gap-1">
                      <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                      {t(`vendorReview.checks.${check}`)}
                    </Badge>
                  ))
                )}
              </div>

              <ul className="space-y-3">
                {detail.documents.map((doc) => (
                  <li key={doc.type}>
                    <Card>
                      <CardContent className="space-y-3 p-4" aria-label={docLabel(doc.type)} role="group">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-medium">{docLabel(doc.type)}</h3>
                            <p className="text-xs text-muted-foreground">
                              {doc.required ? t("vendorReview.required") : t("vendorReview.optional")}
                            </p>
                          </div>
                          <DocumentStatusBadge status={doc.status} />
                        </div>

                        {doc.status === "NOT_SUBMITTED" ? (
                          <p className="text-sm text-muted-foreground">{t("vendorReview.doc.notSubmitted")}</p>
                        ) : (
                          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                            <dt className="text-muted-foreground">{t("vendorReview.doc.file")}</dt>
                            <dd className="min-w-0 break-words">
                              {doc.fileName ?? "—"}
                              {doc.sizeBytes != null ? ` (${formatBytes(doc.sizeBytes, i18n.language)})` : ""}
                            </dd>
                            <dt className="text-muted-foreground">{t("vendorReview.doc.uploaded")}</dt>
                            <dd>{formatDateTime(doc.uploadedAt, i18n.language)}</dd>
                            {doc.reviewedAt ? (
                              <>
                                <dt className="text-muted-foreground">{t("vendorReview.doc.reviewed")}</dt>
                                <dd>{formatDateTime(doc.reviewedAt, i18n.language)}</dd>
                              </>
                            ) : null}
                            <dt className="text-muted-foreground">{t("vendorReview.doc.submission")}</dt>
                            <dd>{t("vendorReview.doc.attempt", { count: doc.attempt })}</dd>
                          </dl>
                        )}

                        {doc.status === "REJECTED" && doc.rejectionReason ? (
                          <p className="rounded-md bg-destructive/10 p-2 text-sm">
                            <span className="font-medium">{t("vendorReview.doc.rejectionReason")}: </span>
                            {doc.rejectionReason}
                          </p>
                        ) : null}

                        {doc.status !== "NOT_SUBMITTED" ? (
                          <div className="flex flex-wrap gap-2">
                            <Button type="button" size="sm" variant="outline" onClick={() => void openDocument(doc)}>
                              <ExternalLink className="mr-1 h-4 w-4" aria-hidden="true" />
                              {t("vendorReview.doc.open")}
                            </Button>
                            {doc.status === "IN_REVIEW" ? (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={busyType !== null}
                                  onClick={() =>
                                    void decide(
                                      doc,
                                      () => actions.approveDocument(vendorId as string, doc.type),
                                      "vendorReview.toast.approved",
                                    )
                                  }
                                >
                                  {t("vendorReview.approve")}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  disabled={busyType !== null}
                                  onClick={() => setRejecting(doc)}
                                >
                                  {t("vendorReview.reject.button")}
                                </Button>
                              </>
                            ) : null}
                          </div>
                        ) : null}
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <RejectDocumentDialog
        open={!!rejecting}
        busy={busyType !== null}
        documentLabel={rejecting ? docLabel(rejecting.type) : ""}
        onCancel={() => setRejecting(null)}
        onSubmit={(reason) =>
          rejecting &&
          void decide(
            rejecting,
            () => actions.rejectDocument(vendorId as string, rejecting.type, reason),
            "vendorReview.toast.rejected",
          )
        }
      />
    </>
  );
}
