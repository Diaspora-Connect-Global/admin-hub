import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ListTree, Loader2, Plus, RefreshCw, Search } from "lucide-react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { SettingsTabs } from "@/components/settings/SettingsTabs";
import { TaxonomyDetailPanel } from "@/components/taxonomy/TaxonomyDetailPanel";
import { TaxonomyItemDialog, type ItemDialogPreset } from "@/components/taxonomy/TaxonomyItemDialog";
import { TaxonomySuggestions } from "@/components/taxonomy/TaxonomySuggestions";
import { TaxonomyTree } from "@/components/taxonomy/TaxonomyTree";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useAdminAuth } from "@/hooks/auth/useAdminAuth";
import { useAdminTaxonomy, useTaxonomyActions } from "@/hooks/admin/useTaxonomy";
import { formatDate } from "@/lib/adminTasks";
import { buildIndex, itemKey, parentLevel, visibleRows } from "@/lib/taxonomy";
import type { CreateTaxonomyItemInput, TaxonomyLevel } from "@/services/networks/graphql/admin/taxonomy";

const ROW_PAGE = 300;

/**
 * "Categories": the platform's category list (area > sector > skill, plus interest chips) and the
 * "suggest a skill" review queue. System-admin only (the route sits behind RequireSystemAdmin, and
 * the server enforces the roles). Some controls need SUPER_ADMIN and are disabled for SYSTEM_ADMIN.
 * There is no delete anywhere: items are retired and restored.
 */
export default function Categories() {
  const { isSystemAdmin, isAuthenticated, adminProfile } = useAdminAuth();
  const { t, i18n } = useTranslation();
  const { toast } = useToast();
  const isSuperAdmin = adminProfile?.role?.name?.toUpperCase() === "SUPER_ADMIN";

  const { data, loading, error, refetch } = useAdminTaxonomy();
  const actions = useTaxonomyActions();
  const index = useMemo(() => buildIndex(data?.adminTaxonomy), [data?.adminTaxonomy]);

  const [searchInput, setSearchInput] = useState("");
  const [showRetired, setShowRetired] = useState(false);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [adding, setAdding] = useState<ItemDialogPreset | null>(null);

  const query = useDebouncedValue(searchInput.trim().slice(0, 120), 200);

  const rows = useMemo(
    () => visibleRows(index, { expanded, query, showRetired }),
    [index, expanded, query, showRetired],
  );

  // With ~3,200 skills a broad search (or several open sectors) can match thousands of rows; only
  // the first page is rendered and "Show more" adds the next one, so the tree DOM stays small.
  const [rowLimit, setRowLimit] = useState(ROW_PAGE);
  useEffect(() => setRowLimit(ROW_PAGE), [query, showRetired]);
  const shownRows = useMemo(() => (rows.length > rowLimit ? rows.slice(0, rowLimit) : rows), [rows, rowLimit]);

  const onToggle = useCallback((key: string, open?: boolean) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      const want = open ?? !prev.has(key);
      if (want) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);
  const detailRef = useRef<HTMLDivElement>(null);
  const onSelect = useCallback((key: string) => {
    setSelectedKey(key);
    // Below lg the details sit under the whole list: bring them into view, or a tap seems to do nothing.
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" }));
    }
  }, []);

  const selected = selectedKey ? index.items.get(selectedKey) : undefined;
  const formatD = useCallback((iso: string) => formatDate(iso, i18n.language), [i18n.language]);

  const handleCreate = async (input: CreateTaxonomyItemInput) => {
    const result = await actions.create(input);
    if (result.ok) {
      toast({ title: t("taxonomy.page.added") });
      const pl: TaxonomyLevel | null = parentLevel(input.level);
      if (pl && input.parentCode) {
        const parentKey = itemKey(pl, input.parentCode);
        onToggle(parentKey, true);
        const grand = index.items.get(parentKey)?.parentCode;
        if (grand) onToggle(itemKey("AREA", grand), true);
      }
      setSelectedKey(itemKey(input.level, input.code));
    }
    return result;
  };

  if (isAuthenticated && !isSystemAdmin) return <Navigate to="/" replace />;

  const nothing = !loading && !error && data && index.roots.length === 0;

  return (
    <AdminLayout>
      <div className="space-y-6 p-0 sm:p-6">
        <div>
          <h1 className="flex items-center gap-2 text-xl sm:text-2xl font-semibold text-foreground">
            <ListTree className="h-6 w-6 text-primary" />
            {t("taxonomy.page.title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("taxonomy.page.description")}</p>
        </div>

        <SettingsTabs />

        <Tabs defaultValue="list">
          <TabsList>
            <TabsTrigger value="list">{t("taxonomy.page.tabList")}</TabsTrigger>
            <TabsTrigger value="suggestions">{t("taxonomy.page.tabSuggestions")}</TabsTrigger>
          </TabsList>

          <TabsContent value="list" className="space-y-4">
            <div className="flex flex-wrap items-end gap-4">
              <div className="min-w-0 w-full flex-1 space-y-1.5 sm:min-w-[14rem]">
                <Label htmlFor="tax-search">{t("taxonomy.page.search")}</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="tax-search"
                    type="search"
                    value={searchInput}
                    maxLength={120}
                    onChange={(e) => setSearchInput(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 pb-2">
                <Switch id="tax-show-retired" checked={showRetired} onCheckedChange={setShowRetired} />
                <Label htmlFor="tax-show-retired">{t("taxonomy.page.showRetired")}</Label>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => void refetch()} disabled={loading}>
                  {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                  {t("taxonomy.page.reload")}
                </Button>
                <Button onClick={() => setAdding({ level: "AREA" })}>
                  <Plus className="mr-1 h-4 w-4" /> {t("taxonomy.addLevel.AREA")}
                </Button>
              </div>
            </div>

            {error && !data ? (
              <Alert variant="destructive" role="alert">
                <AlertDescription className="flex items-center justify-between gap-3">
                  {t("taxonomy.page.loadFailed")}
                  <Button size="sm" variant="outline" onClick={() => void refetch()}>
                    {t("taxonomy.page.tryAgain")}
                  </Button>
                </AlertDescription>
              </Alert>
            ) : loading && !data ? (
              <div className="space-y-2" aria-busy="true" aria-label={t("taxonomy.page.loading")}>
                {Array.from({ length: 7 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </div>
            ) : nothing ? (
              <Card>
                <CardContent className="space-y-3 py-10 text-center">
                  <p className="text-sm text-muted-foreground">{t("taxonomy.page.empty")}</p>
                  <Button onClick={() => setAdding({ level: "AREA" })}>{t("taxonomy.page.addFirstArea")}</Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                <div>
                  {rows.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground" role="status">
                      {t("taxonomy.page.noMatch", { query })}
                      {!showRetired && ` ${t("taxonomy.page.retiredHidden")}`}
                    </p>
                  ) : (
                    <TaxonomyTree
                      rows={shownRows}
                      selectedKey={selectedKey}
                      focusKey={focusKey}
                      onFocusKey={setFocusKey}
                      onSelect={onSelect}
                      onToggle={onToggle}
                    />
                  )}
                  {rows.length > shownRows.length && (
                    <div className="flex flex-col items-center gap-1 py-3">
                      <p className="text-xs text-muted-foreground" role="status">
                        {t("taxonomy.showingRows", { shown: shownRows.length, total: rows.length })}
                      </p>
                      <Button variant="outline" size="sm" onClick={() => setRowLimit((n) => n + ROW_PAGE)}>
                        {t("taxonomy.showMore")}
                      </Button>
                    </div>
                  )}
                </div>
                {/* On wide screens the details stay beside the list while it scrolls (64px sticky header above). */}
                <div ref={detailRef} className="scroll-mt-20 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto">
                  {selected ? (
                    <TaxonomyDetailPanel
                      key={`${selected.key}|${JSON.stringify([
                        selected.names,
                        selected.position,
                        selected.parentCode,
                        selected.interest,
                        selected.sensitive,
                        selected.sensitiveReason,
                        selected.enabled,
                        selected.disabledReason,
                        selected.retiredAt,
                      ])}`}
                      rec={selected}
                      index={index}
                      isSuperAdmin={isSuperAdmin}
                      actions={actions}
                      onAdd={(level, parentCode) => setAdding({ level, parentCode })}
                      formatDate={formatD}
                    />
                  ) : (
                    <Card>
                      <CardContent className="py-10 text-center text-sm text-muted-foreground">
                        {t("taxonomy.page.chooseItem")}
                      </CardContent>
                    </Card>
                  )}
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="suggestions">
            <TaxonomySuggestions index={index} isSuperAdmin={isSuperAdmin} actions={actions} formatDate={formatD} />
          </TabsContent>
        </Tabs>

        <p className="border-t pt-4 text-xs text-muted-foreground">
          <a
            href="https://ec.europa.eu/esco"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-foreground"
          >
            {t("taxonomy.escoCredit")}
          </a>{" "}
          {t("taxonomy.escoVersion")}
        </p>
      </div>

      <TaxonomyItemDialog
        open={adding !== null}
        onOpenChange={(o) => !o && setAdding(null)}
        preset={adding ?? { level: "AREA" }}
        index={index}
        isSuperAdmin={isSuperAdmin}
        onSubmit={handleCreate}
      />
    </AdminLayout>
  );
}
