import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { REJECT_REASON_MAX, REJECT_REASON_MIN } from "@/lib/vendorVerification";

const QUICK_REASONS = ["blurry", "expired", "nameMismatch", "wrongType"] as const;

interface Props {
  open: boolean;
  busy: boolean;
  documentLabel: string;
  onCancel: () => void;
  onSubmit: (reason: string) => void;
}

export function RejectDocumentDialog({ open, busy, documentLabel, onCancel, onSubmit }: Props) {
  const { t } = useTranslation();
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (open) setReason("");
  }, [open]);

  const trimmed = reason.trim();
  const valid = trimmed.length >= REJECT_REASON_MIN && trimmed.length <= REJECT_REASON_MAX;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("vendorReview.reject.title", { document: documentLabel })}</DialogTitle>
          <DialogDescription>{t("vendorReview.reject.description")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("vendorReview.reject.quickPicks")}>
            {QUICK_REASONS.map((key) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setReason(t(`vendorReview.reject.quick.${key}`))}
              >
                {t(`vendorReview.reject.quick.${key}`)}
              </Button>
            ))}
          </div>
          <div className="space-y-1">
            <Label htmlFor="vendor-doc-reject-reason">{t("vendorReview.reject.reasonLabel")}</Label>
            <Textarea
              id="vendor-doc-reject-reason"
              value={reason}
              maxLength={REJECT_REASON_MAX}
              rows={4}
              onChange={(e) => setReason(e.target.value)}
              aria-describedby="vendor-doc-reject-hint"
            />
            <p id="vendor-doc-reject-hint" className="text-xs text-muted-foreground">
              {t("vendorReview.reject.hint", { min: REJECT_REASON_MIN, max: REJECT_REASON_MAX, count: trimmed.length })}
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            {t("vendorReview.cancel")}
          </Button>
          <Button type="button" variant="destructive" disabled={!valid || busy} onClick={() => onSubmit(trimmed)}>
            {t("vendorReview.reject.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
