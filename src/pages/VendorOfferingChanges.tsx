import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle } from "lucide-react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Textarea } from "@/components/ui/textarea";
import { VendorLogo } from "@/components/vendor-review/VendorLogo";
import { useToast } from "@/hooks/use-toast";
import { useVendorOfferingChangeRequests, useVendorReviewActions } from "@/hooks/admin/useVendorVerification";
import { formatDateTime, offeringKey, serverErrorMessage } from "@/lib/vendorVerification";
import type { VendorOfferingChangeRequest, VendorOfferingChangeStatus } from "@/services/networks/graphql/vendor/verification";

const FILTERS: VendorOfferingChangeStatus[] = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"];
const NOTE_MAX = 500;

export default function VendorOfferingChanges() {
  const { t, i18n } = useTranslation();
  const { toast } = useToast();
  const actions = useVendorReviewActions();
  const [status, setStatus] = useState<VendorOfferingChangeStatus>("PENDING");
  const { items, hasMore, loading, loadingMore, error, refetch, loadMore } = useVendorOfferingChangeRequests(status);
  const [deciding, setDeciding] = useState<{ request: VendorOfferingChangeRequest; approve: boolean } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const startDecision = (request: VendorOfferingChangeRequest, approve: boolean) => {
    setNote("");
    setDeciding({ request, approve });
  };

  const submit = async () => {
    if (!deciding) return;
    setBusy(true);
    try {
      await actions.decideOfferingChange(deciding.request.id, deciding.approve, note.trim() || undefined);
      toast({ title: t(deciding.approve ? "vendorReview.changes.toast.approved" : "vendorReview.changes.toast.rejected") });
      setDeciding(null);
    } catch (err) {
      toast({
        title: t("vendorReview.errors.actionFailed"),
        description: serverErrorMessage(err) || t("vendorReview.errors.generic"),
        variant: "destructive",
      });
    } finally {
      setBusy(false);
      try {
        await refetch();
      } catch {
        /* keep the last good copy */
      }
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <SectionTabs section="vendors" labelKey="nav.vendors" />
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-foreground">{t("vendorReview.changes.title")}</h1>
          <p className="text-muted-foreground">{t("vendorReview.changes.subtitle")}</p>
        </div>

        <div role="group" aria-label={t("vendorReview.queue.filter")} className="flex flex-wrap gap-2">
          {FILTERS.map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={value === status ? "default" : "outline"}
              aria-pressed={value === status}
              onClick={() => setStatus(value)}
            >
              {t(`vendorReview.changes.filters.${value}`)}
            </Button>
          ))}
        </div>

        {error && items.length === 0 ? (
          <p role="alert" className="text-sm text-destructive">
            {serverErrorMessage(error) || t("vendorReview.errors.generic")}
          </p>
        ) : null}
        {loading && items.length === 0 ? <p className="text-sm text-muted-foreground">{t("vendorReview.queue.loading")}</p> : null}
        {!loading && !error && items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("vendorReview.changes.empty")}</p>
        ) : null}

        <ul className="space-y-3">
          {items.map((request) => {
            const unpublish = request.liveListingsToUnpublish ?? 0;
            const name = request.vendor?.displayName ?? "—";
            return (
              <li key={request.id}>
                <Card>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <VendorLogo name={name} logoUrl={request.vendor?.logoUrl} />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{name}</p>
                          <p className="text-sm">
                            {t(offeringKey(request.fromOffering))} → {t(offeringKey(request.toOffering))}
                          </p>
                        </div>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {t("vendorReview.changes.requestedOn", { when: formatDateTime(request.requestedAt, i18n.language) })}
                      </p>
                    </div>

                    <p className="text-sm">
                      <span className="font-medium">{t("vendorReview.changes.reason")}: </span>
                      {request.reason?.trim() || t("vendorReview.changes.noReason")}
                    </p>

                    {request.status === "PENDING" && unpublish > 0 ? (
                      <p className="flex items-center gap-2 rounded-md bg-warning/20 p-2 text-sm">
                        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {t("vendorReview.changes.unpublish", { count: unpublish })}
                      </p>
                    ) : null}

                    {request.status === "PENDING" ? (
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" onClick={() => startDecision(request, true)}>
                          {t("vendorReview.approve")}
                          <span className="sr-only"> {name}</span>
                        </Button>
                        <Button type="button" size="sm" variant="destructive" onClick={() => startDecision(request, false)}>
                          {t("vendorReview.reject.button")}
                          <span className="sr-only"> {name}</span>
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-1 text-sm">
                        <StatusBadge variant={request.status === "APPROVED" ? "active" : request.status === "REJECTED" ? "error" : "inactive"}>
                          {t(`vendorReview.changes.status.${request.status}`)}
                        </StatusBadge>
                        <p>
                          <span className="font-medium">{t("vendorReview.changes.decisionNote")}: </span>
                          {request.decisionNote?.trim() || t("vendorReview.changes.noNote")}
                        </p>
                        <p className="text-muted-foreground">
                          {t("vendorReview.changes.decidedOn", { when: formatDateTime(request.decidedAt, i18n.language) })}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>

        {hasMore ? (
          <Button type="button" variant="outline" disabled={loadingMore} onClick={() => void loadMore()}>
            {t("vendorReview.loadMore")}
          </Button>
        ) : null}
      </div>

      <Dialog open={!!deciding} onOpenChange={(open) => !open && !busy && setDeciding(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t(deciding?.approve ? "vendorReview.changes.approveTitle" : "vendorReview.changes.rejectTitle")}
            </DialogTitle>
            <DialogDescription>
              {deciding
                ? `${deciding.request.vendor?.displayName ?? ""}: ${t(offeringKey(deciding.request.fromOffering))} → ${t(offeringKey(deciding.request.toOffering))}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            <Label htmlFor="vendor-offering-note">{t("vendorReview.changes.noteLabel")}</Label>
            <Textarea
              id="vendor-offering-note"
              value={note}
              maxLength={NOTE_MAX}
              rows={3}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setDeciding(null)}>
              {t("vendorReview.cancel")}
            </Button>
            <Button
              type="button"
              variant={deciding?.approve ? "default" : "destructive"}
              disabled={busy}
              onClick={() => void submit()}
            >
              {t(deciding?.approve ? "vendorReview.approve" : "vendorReview.reject.button")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
