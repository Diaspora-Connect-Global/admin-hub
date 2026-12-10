import { useTranslation } from "react-i18next";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { asMethod } from "@/lib/adminSecurity";

/** An admin's two-step state in the account list. Nothing at all when the gateway did not send it. */
export function TwoFactorBadge({ method }: { method: string | null | undefined }) {
  const { t } = useTranslation();
  if (method == null) return <span className="text-muted-foreground text-sm">—</span>;
  const m = asMethod(method);
  if (m === "NONE") return <StatusBadge variant="inactive">{t("adminSecurity.twoFactor.statusOffShort")}</StatusBadge>;
  return (
    <StatusBadge variant="active">
      {m === "TOTP" ? t("adminSecurity.twoFactor.methodTotp") : t("adminSecurity.twoFactor.methodEmail")}
    </StatusBadge>
  );
}
