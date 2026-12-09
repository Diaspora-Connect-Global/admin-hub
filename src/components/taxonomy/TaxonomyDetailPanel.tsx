import { useMemo, useState } from "react";
import { Loader2, Lock, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TaxonomySkillSectors } from "@/components/taxonomy/TaxonomySkillSectors";
import { useToast } from "@/hooks/use-toast";
import type { useTaxonomyActions } from "@/hooks/admin/useTaxonomy";
import type { TaxonomyNamesInput, UpdateTaxonomyItemInput } from "@/services/networks/graphql/admin/taxonomy";
import {
  NAME_LOCALES,
  NAME_MAX,
  REASON_MAX,
  namesProblem,
  parentOptions,
  problemText,
  reasonTooLong,
  retireImpact,
  taxonomyErrorMessage,
  type FormProblem,
  type ItemRecord,
  type NameLocale,
  type TaxonomyIndex,
} from "@/lib/taxonomy";
import type { TaxonomyLevel } from "@/services/networks/graphql/admin/taxonomy";

type Actions = ReturnType<typeof useTaxonomyActions>;

interface FormState {
  names: Record<NameLocale, string>;
  interest: boolean;
  sensitive: boolean;
  sensitiveReason: string;
  enabled: boolean;
  disabledReason: string;
  parentCode: string;
  position: string;
}

function initialState(rec: ItemRecord): FormState {
  const n = rec.names;
  return {
    names: { en: n.en ?? "", de: n.de ?? "", fr: n.fr ?? "", it: n.it ?? "", nl: n.nl ?? "" },
    interest: !!rec.interest,
    sensitive: !!rec.sensitive,
    sensitiveReason: rec.sensitiveReason ?? "",
    enabled: rec.enabled !== false,
    disabledReason: rec.disabledReason ?? "",
    parentCode: rec.parentCode ?? "",
    position: String(rec.position),
  };
}

type Confirm = "SENSITIVE_OFF" | "CHIP_ON" | "RETIRE" | null;

export interface PanelProps {
  rec: ItemRecord;
  index: TaxonomyIndex;
  isSuperAdmin: boolean;
  actions: Pick<Actions, "update" | "retire" | "restore" | "addSector" | "removeSector">;
  onAdd: (level: TaxonomyLevel, parentCode: string) => void;
  formatDate: (iso: string) => string;
}

/** Everything the update input needs, or the first problem found. */
export function buildUpdate(
  rec: ItemRecord,
  f: FormState,
): { input: UpdateTaxonomyItemInput | null; problem: FormProblem | null } {
  const en = f.names.en.trim();
  if (!en) return { input: null, problem: { key: "namesEnRequired", locale: "en", field: "name-en" } };
  const input: UpdateTaxonomyItemInput = { level: rec.level, code: rec.code };
  let changed = false;

  const orig = initialState(rec);
  if (NAME_LOCALES.some((l) => f.names[l].trim() !== orig.names[l].trim())) {
    // Same rules as the server (all five names for areas, sectors and chips, English for skills,
    // 120 characters each), checked only when the names are being changed, so an item that predates
    // the rule can still have its other fields edited.
    const issue = namesProblem(rec.level, f.names);
    if (issue) return { input: null, problem: issue };
    const names: TaxonomyNamesInput = { en };
    for (const l of NAME_LOCALES) {
      if (l === "en") continue;
      const v = f.names[l].trim();
      names[l] = v === "" ? null : v;
    }
    input.names = names;
    changed = true;
  }
  if ((rec.level === "AREA" || rec.level === "SECTOR") && f.interest !== orig.interest) {
    input.interest = f.interest;
    changed = true;
  }
  if (rec.level === "SKILL") {
    const reason = f.sensitiveReason.trim();
    if (f.sensitive !== orig.sensitive) {
      input.sensitive = f.sensitive;
      changed = true;
    }
    if (f.sensitive && (f.sensitive !== orig.sensitive || reason !== orig.sensitiveReason.trim())) {
      if (!reason) return { input: null, problem: { key: "sensitiveReasonRequired", field: "sensitive-reason" } };
      if (reasonTooLong(reason)) return { input: null, problem: { key: "reasonTooLong", field: "sensitive-reason" } };
      input.sensitiveReason = reason;
      changed = true;
    }
  }
  if (rec.level === "INTEREST_CHIP") {
    const reason = f.disabledReason.trim();
    if (f.enabled !== orig.enabled) {
      input.enabled = f.enabled;
      changed = true;
    }
    if (!f.enabled && (f.enabled !== orig.enabled || reason !== orig.disabledReason.trim())) {
      if (!reason) return { input: null, problem: { key: "disabledReasonRequired", field: "disabled-reason" } };
      if (reasonTooLong(reason)) return { input: null, problem: { key: "reasonTooLong", field: "disabled-reason" } };
      input.disabledReason = reason;
      changed = true;
    }
  }
  if (rec.level !== "AREA" && f.parentCode !== orig.parentCode) {
    input.parentCode = f.parentCode;
    changed = true;
  }
  if (f.position !== orig.position) {
    const pos = Number(f.position);
    if (f.position.trim() === "" || !Number.isInteger(pos) || pos < 0) {
      return { input: null, problem: { key: "positionInvalid", field: "position" } };
    }
    input.position = pos;
    changed = true;
  }
  return { input: changed ? input : null, problem: null };
}

type ListFormatCtor = new (
  locale: string,
  options: { style: "long"; type: "conjunction" },
) => { format: (items: string[]) => string };

/**
 * The extra sentence in the retire confirmation for an area or sector: how many sectors, skills and
 * interest chips people can pick today that drop out of the pickers with it. Null when none do.
 */
function retireChildrenText(t: ReturnType<typeof useTranslation>["t"], language: string, rec: ItemRecord, index: TaxonomyIndex) {
  if (rec.level !== "AREA" && rec.level !== "SECTOR") return null;
  const impact = retireImpact(index, rec);
  const parts: string[] = [];
  if (impact.sectors) parts.push(t("taxonomy.count.sectors", { count: impact.sectors }));
  if (impact.skills) parts.push(t("taxonomy.count.skills", { count: impact.skills }));
  if (impact.chips) parts.push(t("taxonomy.count.interestChips", { count: impact.chips }));
  if (parts.length === 0) return null;
  let list = parts.join(", ");
  // Intl.ListFormat (ES2021) is in every supported browser but not in this project's TS lib.
  const ListFormat = (Intl as typeof Intl & { ListFormat?: ListFormatCtor }).ListFormat;
  try {
    if (ListFormat) list = new ListFormat(language, { style: "long", type: "conjunction" }).format(parts);
  } catch {
    // An unknown locale tag: the comma-joined list still reads correctly.
  }
  const total = impact.sectors + impact.skills + impact.chips;
  return t("taxonomy.detail.retireChildren", { count: total, list });
}

export function TaxonomyDetailPanel({ rec, index, isSuperAdmin, actions, onAdd, formatDate }: PanelProps) {
  const { t, i18n } = useTranslation();
  const { toast } = useToast();
  const [f, setF] = useState<FormState>(() => initialState(rec));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);

  // A chip's state after this save decides whether the faith area is super admin only.
  const parents = useMemo(
    () => parentOptions(index, rec.level, "move", { chipEnabled: f.enabled }),
    [index, rec.level, f.enabled],
  );
  const { input, problem } = useMemo(() => buildUpdate(rec, f), [rec, f]);
  const orig = useMemo(() => initialState(rec), [rec]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

  // SUPER_ADMIN-only: switching a sensitive skill OFF, and any change to a chip's enabled state.
  const sensitiveLocked = rec.level === "SKILL" && !!rec.sensitive && !isSuperAdmin;
  const chipLocked = rec.level === "INTEREST_CHIP" && !isSuperAdmin;

  const run = async (fn: () => ReturnType<Actions["update"]>, successTitle: string) => {
    setBusy(true);
    setError(null);
    const result = await fn();
    setBusy(false);
    if (result.ok) toast({ title: successTitle });
    else setError(taxonomyErrorMessage(result.code ?? result.error));
    return result.ok;
  };

  const save = () => {
    if (!input) return;
    void run(() => actions.update(input), t("taxonomy.detail.saved"));
  };

  const onSaveClick = () => {
    if (!input) return;
    if (rec.level === "SKILL" && orig.sensitive && !f.sensitive) setConfirm("SENSITIVE_OFF");
    else if (rec.level === "INTEREST_CHIP" && !orig.enabled && f.enabled) setConfirm("CHIP_ON");
    else save();
  };

  const disabled = busy;
  const name = rec.names.en;
  const id = (s: string) => `tax-detail-${s}`;
  // A faith-area destination the server refuses for anyone but a super admin. The current parent is
  // where the item already is, so it is never marked or locked.
  const moveLocked = (p: { code: string; superOnly: boolean }) => p.superOnly && p.code !== orig.parentCode;
  const showFaithHint = !isSuperAdmin && parents.some(moveLocked);
  const retireChildren = confirm === "RETIRE" ? retireChildrenText(t, i18n.language, rec, index) : null;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-lg">{name}</CardTitle>
          <Badge variant="outline">{t(`taxonomy.level.${rec.level}`)}</Badge>
          {rec.retired && <Badge variant="outline">{t("taxonomy.badge.retired")}</Badge>}
          {rec.sensitive && <Badge variant="destructive">{t("taxonomy.badge.sensitive")}</Badge>}
          {rec.existing && <Badge variant="outline">{t("taxonomy.badge.existing")}</Badge>}
          {rec.level === "INTEREST_CHIP" && rec.enabled === false && (
            <Badge variant="destructive">{t("taxonomy.badge.disabledChip")}</Badge>
          )}
        </div>
        <CardDescription>
          {rec.retired && rec.retiredAt
            ? t("taxonomy.detail.retiredOn", { date: formatDate(rec.retiredAt) })
            : t("taxonomy.detail.liveHint")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {error && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {problem && (
          <p id={id("problem")} className="text-sm text-destructive" role="status">
            {problemText(problem)}
          </p>
        )}

        <div className="space-y-1.5">
          <Label htmlFor={id("code")}>{t("taxonomy.detail.code")}</Label>
          <Input id={id("code")} value={rec.code} readOnly className="font-mono" aria-describedby={id("code-hint")} />
          <p id={id("code-hint")} className="text-xs text-muted-foreground">
            {t("taxonomy.detail.codeHint")}
          </p>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">{t("taxonomy.detail.names")}</legend>
          {NAME_LOCALES.map((l) => (
            <div key={l} className="space-y-1">
              <Label htmlFor={id(`name-${l}`)}>
                {l === "en" || rec.level !== "SKILL"
                  ? t("taxonomy.detail.nameRequired", { language: t(`taxonomy.lang.${l}`) })
                  : t(`taxonomy.lang.${l}`)}
              </Label>
              <Input
                id={id(`name-${l}`)}
                value={f.names[l]}
                maxLength={NAME_MAX}
                required={l === "en" || rec.level !== "SKILL"}
                disabled={disabled}
                aria-invalid={problem?.field === `name-${l}`}
                aria-describedby={problem?.field === `name-${l}` ? id("problem") : undefined}
                onChange={(e) => set("names", { ...f.names, [l]: e.target.value })}
              />
            </div>
          ))}
        </fieldset>

        {(rec.level === "AREA" || rec.level === "SECTOR") && (
          <div className="flex items-center justify-between gap-3 rounded-md border p-3">
            <div>
              <Label htmlFor={id("interest")}>{t("taxonomy.detail.interest")}</Label>
              <p className="text-xs text-muted-foreground">{t("taxonomy.detail.interestHint")}</p>
            </div>
            <Switch
              id={id("interest")}
              checked={f.interest}
              disabled={disabled}
              onCheckedChange={(v) => set("interest", v)}
            />
          </div>
        )}

        {rec.level === "SKILL" && (
          <div className="space-y-3 rounded-md border p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label htmlFor={id("sensitive")} className="flex items-center gap-1.5">
                  {t("taxonomy.detail.sensitive")}
                  {sensitiveLocked && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                </Label>
                <p id={id("sensitive-hint")} className="text-xs text-muted-foreground">
                  {t("taxonomy.detail.sensitiveHint")}
                  {sensitiveLocked && ` ${t("taxonomy.detail.sensitiveLocked")}`}
                </p>
              </div>
              <Switch
                id={id("sensitive")}
                checked={f.sensitive}
                disabled={disabled || sensitiveLocked}
                aria-describedby={id("sensitive-hint")}
                onCheckedChange={(v) => set("sensitive", v)}
              />
            </div>
            {f.sensitive && (
              <div className="space-y-1">
                <Label htmlFor={id("sensitive-reason")}>{t("taxonomy.detail.reasonRequired")}</Label>
                <Textarea
                  id={id("sensitive-reason")}
                  value={f.sensitiveReason}
                  maxLength={REASON_MAX}
                  disabled={disabled}
                  aria-invalid={problem?.field === "sensitive-reason"}
                  aria-describedby={problem?.field === "sensitive-reason" ? id("problem") : undefined}
                  onChange={(e) => set("sensitiveReason", e.target.value)}
                />
              </div>
            )}
          </div>
        )}

        {rec.level === "INTEREST_CHIP" && (
          <div className="space-y-3 rounded-md border p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label htmlFor={id("enabled")} className="flex items-center gap-1.5">
                  {t("taxonomy.detail.enabled")}
                  {chipLocked && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                </Label>
                <p id={id("enabled-hint")} className="text-xs text-muted-foreground">
                  {t("taxonomy.detail.enabledHint")}
                  {chipLocked && ` ${t("taxonomy.detail.chipLocked")}`}
                </p>
              </div>
              <Switch
                id={id("enabled")}
                checked={f.enabled}
                disabled={disabled || chipLocked}
                aria-describedby={id("enabled-hint")}
                onCheckedChange={(v) => set("enabled", v)}
              />
            </div>
            {!f.enabled && (
              <div className="space-y-1">
                <Label htmlFor={id("disabled-reason")}>{t("taxonomy.detail.disabledReason")}</Label>
                <Textarea
                  id={id("disabled-reason")}
                  value={f.disabledReason}
                  maxLength={REASON_MAX}
                  disabled={disabled || chipLocked}
                  aria-invalid={problem?.field === "disabled-reason"}
                  aria-describedby={problem?.field === "disabled-reason" ? id("problem") : undefined}
                  onChange={(e) => set("disabledReason", e.target.value)}
                />
              </div>
            )}
          </div>
        )}

        {rec.level !== "AREA" && (
          <div className="space-y-1.5">
            <Label htmlFor={id("parent")}>{t(rec.level === "SKILL" ? "taxonomy.level.SECTOR" : "taxonomy.level.AREA")}</Label>
            <select
              id={id("parent")}
              value={f.parentCode}
              disabled={disabled}
              onChange={(e) => set("parentCode", e.target.value)}
              aria-describedby={showFaithHint ? `${id("parent-hint")} ${id("parent-faith")}` : id("parent-hint")}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {!parents.some((p) => p.code === f.parentCode) && <option value={f.parentCode}>{f.parentCode}</option>}
              {parents.map((p) => (
                <option key={p.code} value={p.code} disabled={moveLocked(p) && !isSuperAdmin}>
                  {moveLocked(p) ? `${p.label} (${t("taxonomy.sectors.superOnly")})` : p.label}
                </option>
              ))}
            </select>
            <p id={id("parent-hint")} className="text-xs text-muted-foreground">
              {t("taxonomy.detail.moveHint")}
            </p>
            {showFaithHint && (
              <p id={id("parent-faith")} className="flex items-center gap-1 text-xs text-muted-foreground">
                <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                {t(
                  rec.level === "SKILL"
                    ? "taxonomy.detail.faithSkillHint"
                    : rec.level === "INTEREST_CHIP"
                      ? "taxonomy.detail.faithChipHint"
                      : "taxonomy.detail.faithSectorHint",
                )}
              </p>
            )}
          </div>
        )}

        {rec.level === "SKILL" && (
          <TaxonomySkillSectors rec={rec} index={index} isSuperAdmin={isSuperAdmin} actions={actions} />
        )}

        <div className="space-y-1.5">
          <Label htmlFor={id("position")}>{t("taxonomy.detail.position")}</Label>
          <Input
            id={id("position")}
            type="number"
            min={0}
            step={1}
            value={f.position}
            disabled={disabled}
            onChange={(e) => set("position", e.target.value)}
            aria-invalid={problem?.field === "position"}
            aria-describedby={problem?.field === "position" ? id("problem") : undefined}
            className="w-28"
          />
          <p className="text-xs text-muted-foreground">{t("taxonomy.detail.positionHint")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={onSaveClick} disabled={disabled || !input || !!problem}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("taxonomy.detail.save")}
          </Button>
          {rec.retired ? (
            <Button
              variant="outline"
              disabled={disabled}
              onClick={() => void run(() => actions.restore(rec.level, rec.code), t("taxonomy.detail.restored"))}
            >
              {t("taxonomy.detail.restore")}
            </Button>
          ) : (
            <Button variant="outline" disabled={disabled} onClick={() => setConfirm("RETIRE")}>
              {t("taxonomy.detail.retire")}
            </Button>
          )}
        </div>

        {(rec.level === "AREA" || rec.level === "SECTOR") && (
          <div className="flex flex-wrap gap-2 border-t pt-4">
            {rec.level === "AREA" && (
              <>
                <Button variant="secondary" size="sm" onClick={() => onAdd("SECTOR", rec.code)}>
                  <Plus className="mr-1 h-4 w-4" /> {t("taxonomy.addLevel.SECTOR")}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => onAdd("INTEREST_CHIP", rec.code)}>
                  <Plus className="mr-1 h-4 w-4" /> {t("taxonomy.addLevel.INTEREST_CHIP")}
                </Button>
              </>
            )}
            {rec.level === "SECTOR" && (
              <Button variant="secondary" size="sm" onClick={() => onAdd("SKILL", rec.code)}>
                <Plus className="mr-1 h-4 w-4" /> {t("taxonomy.addLevel.SKILL")}
              </Button>
            )}
          </div>
        )}
      </CardContent>

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "SENSITIVE_OFF" && t("taxonomy.detail.sensitiveOffTitle")}
              {confirm === "CHIP_ON" && t("taxonomy.detail.chipOnTitle")}
              {confirm === "RETIRE" && t("taxonomy.detail.retireTitle", { name })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "SENSITIVE_OFF" && t("taxonomy.detail.sensitiveOffBody")}
              {confirm === "CHIP_ON" && t("taxonomy.detail.chipOnBody")}
              {confirm === "RETIRE" && t("taxonomy.detail.retireBody")}
              {retireChildren && ` ${retireChildren}`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("taxonomy.detail.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const c = confirm;
                setConfirm(null);
                if (c === "RETIRE") void run(() => actions.retire(rec.level, rec.code), t("taxonomy.detail.retired"));
                else save();
              }}
            >
              {confirm === "RETIRE" ? t("taxonomy.detail.retire") : t("taxonomy.detail.applyChange")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
