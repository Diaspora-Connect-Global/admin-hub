import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getAdminTwoFactorStatus } from "@/services/networks/graphql/admin/accountSecurity";
import {
  TWO_FACTOR_SETTINGS_PATH,
  markTwoFactorPromptSeen,
  twoFactorPromptSeen,
} from "@/lib/twoFactorPrompt";

/**
 * Once per sign-in session, offers two-step verification to an admin who has none.
 * Mounted inside the signed-in route guard only, so it never appears on /login or
 * /set-password. A failed status query shows nothing. Radix supplies the focus trap, the
 * labelling and Esc, which counts as "Remind me later".
 */
export function TwoFactorRecommendationModal() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [dismissed, setDismissed] = useState(twoFactorPromptSeen);

  const { data } = useQuery({
    queryKey: ["adminTwoFactorStatusPrompt"],
    queryFn: getAdminTwoFactorStatus,
    enabled: !dismissed,
    retry: false,
    staleTime: Infinity,
  });

  const open = !dismissed && pathname !== "/profile" && data?.method === "NONE";

  const close = () => {
    markTwoFactorPromptSeen();
    setDismissed(true);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck aria-hidden="true" className="h-5 w-5 text-primary" />
            {t("adminSecurity.twoFactor.prompt.title")}
          </DialogTitle>
          <DialogDescription>{t("adminSecurity.twoFactor.prompt.body")}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={close}>
            {t("adminSecurity.twoFactor.prompt.later")}
          </Button>
          <Button
            onClick={() => {
              close();
              navigate(TWO_FACTOR_SETTINGS_PATH);
            }}
          >
            {t("adminSecurity.twoFactor.prompt.turnOn")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
