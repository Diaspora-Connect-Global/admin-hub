import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { subDays, startOfDay } from "date-fns";
import { Search } from "lucide-react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ActivityLogList } from "@/components/activity/ActivityLogList";
import type {
  ActivityLogActorKind,
  ActivityLogFilter,
  ActivityLogOperationType,
  ActivityLogOutcome,
} from "@/services/networks/graphql/admin/activityLog";

const ALL = "all";
const ACTOR_KINDS: ActivityLogActorKind[] = ["USER", "PLATFORM_ADMIN", "ORG_ADMIN", "ANONYMOUS"];
const OUTCOMES: ActivityLogOutcome[] = ["SUCCESS", "FAILURE"];
const OPERATIONS: ActivityLogOperationType[] = ["MUTATION", "QUERY", "REST", "CLIENT"];
const RANGES = ["all", "today", "7days", "30days"] as const;
type Range = (typeof RANGES)[number];

function rangeToIso(range: Range): { from?: string } {
  const now = new Date();
  if (range === "today") return { from: startOfDay(now).toISOString() };
  if (range === "7days") return { from: subDays(now, 7).toISOString() };
  if (range === "30days") return { from: subDays(now, 30).toISOString() };
  return {};
}

/** Follows `value` after `delay` ms so typing does not fire a request per keystroke. */
function useDebounced(value: string, delay = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return v;
}

function FilterField({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={htmlFor} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

export default function ActivityLog() {
  const { t } = useTranslation();
  const [actorKind, setActorKind] = useState(ALL);
  const [outcome, setOutcome] = useState(ALL);
  const [operationType, setOperationType] = useState(ALL);
  const [range, setRange] = useState<Range>("all");
  const [clientApp, setClientApp] = useState("");
  const [action, setAction] = useState("");
  const [identifier, setIdentifier] = useState("");

  const dClientApp = useDebounced(clientApp);
  const dAction = useDebounced(action);
  const dIdentifier = useDebounced(identifier);

  // `from` is computed when the preset changes, not on every render, so the
  // query variables (and Apollo's cache key) stay stable.
  const from = useMemo(() => rangeToIso(range).from, [range]);

  const filter = useMemo<ActivityLogFilter>(
    () => ({
      actorKind: actorKind === ALL ? undefined : (actorKind as ActivityLogActorKind),
      outcome: outcome === ALL ? undefined : (outcome as ActivityLogOutcome),
      operationType: operationType === ALL ? undefined : (operationType as ActivityLogOperationType),
      clientApp: dClientApp.trim() || undefined,
      action: dAction.trim() || undefined,
      identifier: dIdentifier.trim() || undefined,
      from,
    }),
    [actorKind, outcome, operationType, dClientApp, dAction, dIdentifier, from],
  );

  const trigger = "w-full bg-secondary border-border";

  return (
    <AdminLayout>
      <div className="space-y-6 p-0 sm:p-6">
        <div>
          <h1 className="text-xl font-semibold text-foreground sm:text-2xl">{t("activity.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("activity.subtitle")}</p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FilterField label={t("activity.filter.actorKind")}>
            <Select value={actorKind} onValueChange={setActorKind}>
              <SelectTrigger className={trigger} aria-label={t("activity.filter.actorKind")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-popover border-border">
                <SelectItem value={ALL}>{t("activity.filter.any")}</SelectItem>
                {ACTOR_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {t(`activity.actorKind.${k}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FilterField>

          <FilterField label={t("activity.filter.outcome")}>
            <Select value={outcome} onValueChange={setOutcome}>
              <SelectTrigger className={trigger} aria-label={t("activity.filter.outcome")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-popover border-border">
                <SelectItem value={ALL}>{t("activity.filter.any")}</SelectItem>
                {OUTCOMES.map((o) => (
                  <SelectItem key={o} value={o}>
                    {t(`activity.outcome.${o}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FilterField>

          <FilterField label={t("activity.filter.operationType")}>
            <Select value={operationType} onValueChange={setOperationType}>
              <SelectTrigger className={trigger} aria-label={t("activity.filter.operationType")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-popover border-border">
                <SelectItem value={ALL}>{t("activity.filter.any")}</SelectItem>
                {OPERATIONS.map((o) => (
                  <SelectItem key={o} value={o}>
                    {t(`activity.operationType.${o}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FilterField>

          <FilterField label={t("activity.filter.dateRange")}>
            <Select value={range} onValueChange={(v) => setRange(v as Range)}>
              <SelectTrigger className={trigger} aria-label={t("activity.filter.dateRange")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-popover border-border">
                {RANGES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {t(`activity.range.${r}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FilterField>

          <FilterField label={t("activity.filter.app")} htmlFor="activity-app">
            <Input
              id="activity-app"
              value={clientApp}
              onChange={(e) => setClientApp(e.target.value)}
              placeholder={t("activity.filter.appPlaceholder")}
              className="bg-secondary border-border"
            />
          </FilterField>

          <FilterField label={t("activity.filter.action")} htmlFor="activity-action">
            <Input
              id="activity-action"
              value={action}
              onChange={(e) => setAction(e.target.value)}
              placeholder={t("activity.filter.actionPlaceholder")}
              className="bg-secondary border-border font-mono text-sm"
            />
          </FilterField>

          <div className="sm:col-span-2">
            <FilterField label={t("activity.filter.identifier")} htmlFor="activity-identifier">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="activity-identifier"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={t("activity.filter.identifierPlaceholder")}
                  className="bg-secondary border-border pl-10"
                />
              </div>
            </FilterField>
          </div>
        </div>

        <ActivityLogList filter={filter} />
      </div>
    </AdminLayout>
  );
}
