import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DocumentStatusBadge } from "@/components/vendor-review/DocumentStatusBadge";
import { VendorLogo } from "@/components/vendor-review/VendorLogo";
import { VendorVerificationDetail } from "@/components/vendor-review/VendorVerificationDetail";
import { useVendorVerificationQueue } from "@/hooks/admin/useVendorVerification";
import {
  VERIFICATION_FILTERS,
  formatRelative,
  offeringKey,
  serverErrorMessage,
  verificationStatusVariant,
} from "@/lib/vendorVerification";
import type { VendorVerificationStatus } from "@/services/networks/graphql/vendor/verification";

export default function VendorVerificationQueue() {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<VendorVerificationStatus>("IN_REVIEW");
  // Opaque action handle for the open detail; never rendered.
  const [openVendor, setOpenVendor] = useState<string | null>(null);
  const { items, hasMore, loading, loadingMore, error, refetch, loadMore } = useVendorVerificationQueue(status);

  return (
    <AdminLayout>
      <div className="space-y-6">
        <SectionTabs section="vendors" labelKey="nav.vendors" />
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-foreground">{t("vendorReview.queue.title")}</h1>
          <p className="text-muted-foreground">{t("vendorReview.queue.subtitle")}</p>
        </div>

        <div role="group" aria-label={t("vendorReview.queue.filter")} className="flex flex-wrap gap-2">
          {VERIFICATION_FILTERS.map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={value === status ? "default" : "outline"}
              aria-pressed={value === status}
              onClick={() => setStatus(value)}
            >
              {t(`vendorReview.queue.filters.${value}`)}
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
          <p className="text-sm text-muted-foreground">{t("vendorReview.queue.empty")}</p>
        ) : null}

        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.vendor.id}>
              <Card>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <VendorLogo name={item.vendor.displayName} logoUrl={item.vendor.logoUrl} />
                    <div className="min-w-0 space-y-1">
                      <p className="truncate font-medium">{item.vendor.displayName}</p>
                      <p className="text-sm text-muted-foreground">
                        {t(`vendorReview.legalType.${item.vendor.type}`, { defaultValue: item.vendor.type })}
                        {" · "}
                        {t(offeringKey(item.vendor.offering))}
                        {" · "}
                        {t("vendorReview.queue.lastSubmitted", { when: formatRelative(item.lastSubmittedAt, i18n.language) })}
                      </p>
                      <ul className="flex flex-wrap gap-1" aria-label={t("vendorReview.queue.documents")}>
                        {item.documents.map((doc) => (
                          <li key={doc.type} className="flex items-center gap-1 text-xs text-muted-foreground">
                            <span>{t(`vendorReview.docTypeShort.${doc.type}`)}</span>
                            <DocumentStatusBadge status={doc.status} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <StatusBadge variant={verificationStatusVariant(item.status)}>
                      {t(`vendorReview.status.${item.status}`)}
                    </StatusBadge>
                    <Button type="button" size="sm" onClick={() => setOpenVendor(item.vendor.id)}>
                      {t("vendorReview.queue.review")}
                      <span className="sr-only"> {item.vendor.displayName}</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>

        {hasMore ? (
          <Button type="button" variant="outline" disabled={loadingMore} onClick={() => void loadMore()}>
            {t("vendorReview.loadMore")}
          </Button>
        ) : null}
      </div>

      <VendorVerificationDetail
        vendorId={openVendor}
        onClose={() => setOpenVendor(null)}
        onChanged={() => void refetch()}
      />
    </AdminLayout>
  );
}
