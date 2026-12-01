import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { useOrgApplicationCounts } from "@/hooks/admin/useOrgApplications";
import { totalOpenCount } from "@/lib/orgApplications";

/** Count next to the "Applications" nav entry. Digits are decorative; the accessible text says what they mean. */
export function OrgApplicationsNavBadge({ collapsed = false }: { collapsed?: boolean }) {
  const { t } = useTranslation();
  const counts = useOrgApplicationCounts();
  const total = totalOpenCount(counts);
  if (total <= 0) return null;
  return (
    <span
      className={cn(
        "inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground",
        collapsed ? "absolute right-1 top-0" : "ml-auto",
      )}
    >
      <span className="sr-only">{t("orgApplications.nav.badge", { count: total })}</span>
      <span aria-hidden="true">{total > 99 ? "99+" : total}</span>
    </span>
  );
}
