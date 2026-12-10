import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { securityErrorText } from "@/lib/adminSecurity";
import { resetAdminTwoFactor } from "@/services/networks/graphql/admin/accountSecurity";

interface Props {
  /** The admin to reset; the dialog is open while this is set. Only id (for the call) and email (shown). */
  target: { id: string; email: string } | null;
  onClose: () => void;
  onDone: () => void;
}

const REASON_MAX = 500;

export function ResetTwoFactorDialog({ target, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (target) {
      setReason("");
      setError(null);
    }
  }, [target]);

  const confirm = async () => {
    if (!target || busy) return;
    setError(null);
    setBusy(true);
    try {
      const status = await resetAdminTwoFactor(target.id, reason);
      // Only a reply that shows two-step is now off counts as done.
      if (status.method !== "NONE") {
        setError(t("adminSecurity.errors.generic"));
        return;
      }
      toast({ title: t("adminSecurity.admins.resetDone", { email: target.email }) });
      onDone();
      onClose();
    } catch (err) {
      if (mounted.current) setError(securityErrorText(t, err));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("adminSecurity.admins.resetTitle")}</DialogTitle>
          <DialogDescription>{t("adminSecurity.admins.resetBody", { email: target?.email ?? "" })}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="reset-2fa-reason">{t("adminSecurity.admins.reasonLabel")}</Label>
          <Textarea
            id="reset-2fa-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={REASON_MAX}
            rows={3}
            disabled={busy}
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t("adminSecurity.twoFactor.cancel")}
          </Button>
          <Button variant="destructive" onClick={() => void confirm()} disabled={busy}>
            {busy ? <Loader2 aria-hidden="true" className="h-4 w-4 mr-2 animate-spin" /> : null}
            {t("adminSecurity.admins.resetConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
