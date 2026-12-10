import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { BadgeCheck } from "lucide-react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiSelect } from "@/components/ui/multi-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useOrgApplications, type OrgApplicationFilterInput } from "@/hooks/admin/useOrgApplications";
import {
  ORG_STATUSES,
  QUEUE_DEFAULT_STATUSES,
  statusVariant,
  type OrgApplicationStatus,
  type OrgKind,
  countryDisplayName,
  formatOrgDate,
} from "@/lib/orgApplications";

const SEARCH_DEBOUNCE_MS = 400;

export default function CommunityApplications() {
  const { t, i18n } = useTranslation();
  const [statuses, setStatuses] = useState<string[]>(QUEUE_DEFAULT_STATUSES);
  const [kind, setKind] = useState<"ALL" | OrgKind>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [badgeOnly, setBadgeOnly] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Stable object: the query hook's callbacks depend on it.
  const filter = useMemo<OrgApplicationFilterInput>(
    () => ({
      status: statuses.length ? (statuses as OrgApplicationStatus[]) : undefined,
      kind: kind === "ALL" ? undefined : kind,
      search: search || undefined,
      requestedBadge: badgeOnly ? true : undefined,
    }),
    [statuses, kind, search, badgeOnly],
  );

  const { rows, hasNextPage, loading, loadingMore, error, loadMore } = useOrgApplications(filter);
  const statusOptions = ORG_STATUSES.map((s) => ({ value: s, label: t(`orgApplications.status.${s}`) }));

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-foreground">{t("orgApplications.queue.title")}</h1>
          <p className="text-muted-foreground">{t("orgApplications.queue.subtitle")}</p>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto] md:items-end">
          <div className="space-y-1">
            <Label htmlFor="org-app-search">{t("orgApplications.queue.search")}</Label>
            <Input
              id="org-app-search"
              type="search"
              value={searchInput}
              maxLength={80}
              placeholder={t("orgApplications.queue.searchPlaceholder")}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <span id="org-app-status-label" className="text-sm font-medium leading-none">
              {t("orgApplications.queue.statusFilter")}
            </span>
            <MultiSelect
              aria-labelledby="org-app-status-label"
              options={statusOptions}
              selected={statuses}
              onChange={setStatuses}
              placeholder={t("orgApplications.queue.allStatuses")}
              searchPlaceholder={t("orgApplications.queue.searchStatuses")}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="org-app-kind">{t("orgApplications.queue.kindFilter")}</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
              <SelectTrigger id="org-app-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t("orgApplications.queue.allKinds")}</SelectItem>
                <SelectItem value="COMMUNITY">{t("orgApplications.kind.COMMUNITY")}</SelectItem>
                <SelectItem value="ASSOCIATION">{t("orgApplications.kind.ASSOCIATION")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2 pb-2">
            <Checkbox id="org-app-badge-only" checked={badgeOnly} onCheckedChange={(v) => setBadgeOnly(v === true)} />
            <Label htmlFor="org-app-badge-only">{t("orgApplications.queue.badgeOnly")}</Label>
          </div>
        </div>

        <Card className="glass">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border/50 hover:bg-transparent">
                    <TableHead>{t("orgApplications.columns.reference")}</TableHead>
                    <TableHead>{t("orgApplications.columns.kind")}</TableHead>
                    <TableHead>{t("orgApplications.columns.name")}</TableHead>
                    <TableHead>{t("orgApplications.columns.country")}</TableHead>
                    <TableHead>{t("orgApplications.columns.contact")}</TableHead>
                    <TableHead>{t("orgApplications.columns.submitted")}</TableHead>
                    <TableHead>{t("orgApplications.columns.status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                        {t("orgApplications.queue.loading")}
                      </TableCell>
                    </TableRow>
                  ) : error && rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} role="alert" className="py-8 text-center text-destructive">
                        {t("orgApplications.queue.error")}
                      </TableCell>
                    </TableRow>
                  ) : rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                        {t("orgApplications.queue.empty")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    rows.map((row) => (
                      <TableRow key={row.reference} className="border-border/50">
                        <TableCell className="whitespace-nowrap font-mono text-sm">
                          <Link
                            to={`/community-applications/${encodeURIComponent(row.reference)}`}
                            className="text-primary underline-offset-4 hover:underline"
                          >
                            {row.reference}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{t(`orgApplications.kind.${row.kind}`)}</Badge>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-foreground">{row.name}</div>
                          {row.requestVerifiedBadge && (
                            <div className="mt-1 inline-flex items-center gap-1 text-xs text-info">
                              <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                              {t("orgApplications.queue.badgeRequested")}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{countryDisplayName(row.country, i18n.language)}</TableCell>
                        <TableCell className="text-muted-foreground">{row.contactName}</TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">{formatOrgDate(row.submittedAt, i18n.language)}</TableCell>
                        <TableCell>
                          <StatusBadge variant={statusVariant(row.status)}>
                            {t(`orgApplications.status.${row.status}`)}
                          </StatusBadge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
            {(hasNextPage || (error && rows.length > 0)) && (
              <div className="flex flex-col gap-2 border-t border-border/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p role="alert" className="text-sm text-destructive">
                  {error ? t("orgApplications.queue.error") : ""}
                </p>
                {hasNextPage && (
                  <Button variant="outline" size="sm" disabled={loadingMore} onClick={() => void loadMore()}>
                    {loadingMore ? t("orgApplications.queue.loading") : t("orgApplications.queue.loadMore")}
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
