import { CheckCircle2, Circle, Clock, XCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { documentStatusVariant } from "@/lib/vendorVerification";
import type { VendorDocumentStatus } from "@/services/networks/graphql/vendor/verification";

const ICONS = { APPROVED: CheckCircle2, IN_REVIEW: Clock, REJECTED: XCircle, NOT_SUBMITTED: Circle } as const;

/** Status as text plus an icon, never colour alone. */
export function DocumentStatusBadge({ status }: { status: VendorDocumentStatus }) {
  const { t } = useTranslation();
  const Icon = ICONS[status];
  return (
    <StatusBadge variant={documentStatusVariant(status)} className="gap-1">
      <Icon className="h-3 w-3" aria-hidden="true" />
      {t(`vendorReview.docStatus.${status}`)}
    </StatusBadge>
  );
}
