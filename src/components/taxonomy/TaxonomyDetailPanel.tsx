import { useMemo, useState } from "react";
import { Loader2, Lock, Plus } from "lucide-react";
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
  LEVEL_LABEL,
  LOCALE_LABEL,
  NAME_LOCALES,
  NAME_MAX,
  REASON_MAX,
  namesProblem,
  parentOptions,
  problemText,
  reasonTooLong,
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

export function TaxonomyDetailPanel({ rec, index, isSuperAdmin, actions, onAdd, formatDate }: PanelProps) {
  const { toast } = useToast();
  const [f, setF] = useState<FormState>(() => initialState(rec));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);

  const parents = useMemo(() => parentOptions(index, rec.level), [index, rec.level]);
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
    void run(() => actions.update(input), "Saved");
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

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-lg">{name}</CardTitle>
          <Badge variant="outline">{LEVEL_LABEL[rec.level]}</Badge>
          {rec.retired && <Badge variant="outline">Retired</Badge>}
          {rec.sensitive && <Badge variant="destructive">Sensitive</Badge>}
          {rec.existing && <Badge variant="outline">Existing</Badge>}
          {rec.level === "INTEREST_CHIP" && rec.enabled === false && <Badge variant="destructive">Disabled chip</Badge>}
        </div>
        <CardDescription>
          {rec.retired && rec.retiredAt
            ? `Retired on ${formatDate(rec.retiredAt)}. People who already have it keep it; nobody new can pick it.`
            : "Changes apply to the pickers once saved. Nothing here is ever deleted."}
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
          <Label htmlFor={id("code")}>Code</Label>
          <Input id={id("code")} value={rec.code} readOnly className="font-mono" aria-describedby={id("code-hint")} />
          <p id={id("code-hint")} className="text-xs text-muted-foreground">
            The code never changes once an item exists. People&apos;s saved profiles refer to it.
          </p>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Names</legend>
          {NAME_LOCALES.map((l) => (
            <div key={l} className="space-y-1">
              <Label htmlFor={id(`name-${l}`)}>
                {LOCALE_LABEL[l]}
                {l === "en" || rec.level !== "SKILL" ? " (required)" : ""}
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
              <Label htmlFor={id("interest")}>Can be picked as a personal interest</Label>
              <p className="text-xs text-muted-foreground">
                Off means it only describes organisations or jobs.
              </p>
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
                  Sensitive
                  {sensitiveLocked && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                </Label>
                <p id={id("sensitive-hint")} className="text-xs text-muted-foreground">
                  Sensitive skills involve children or vulnerable adults. They stay hidden from profile pickers and from
                  search until ID, reference and good-conduct checks exist.
                  {sensitiveLocked && " Only a super admin can switch a sensitive skill off."}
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
                <Label htmlFor={id("sensitive-reason")}>Reason (required)</Label>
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
                  Enabled
                  {chipLocked && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                </Label>
                <p id={id("enabled-hint")} className="text-xs text-muted-foreground">
                  A disabled chip is kept in the data but nobody can pick it.
                  {chipLocked && " Only a super admin can switch a chip on or off."}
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
                <Label htmlFor={id("disabled-reason")}>Reason it is off (required)</Label>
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
            <Label htmlFor={id("parent")}>{rec.level === "SKILL" ? "Sector" : "Area"}</Label>
            <select
              id={id("parent")}
              value={f.parentCode}
              disabled={disabled}
              onChange={(e) => set("parentCode", e.target.value)}
              aria-describedby={id("parent-hint")}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {!parents.some((p) => p.code === f.parentCode) && <option value={f.parentCode}>{f.parentCode}</option>}
              {parents.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.label}
                </option>
              ))}
            </select>
            <p id={id("parent-hint")} className="text-xs text-muted-foreground">
              Moving this item only changes where people find it in the pickers. Saved profiles keep what they have and
              are not changed.
            </p>
          </div>
        )}

        {rec.level === "SKILL" && (
          <TaxonomySkillSectors rec={rec} index={index} isSuperAdmin={isSuperAdmin} actions={actions} />
        )}

        <div className="space-y-1.5">
          <Label htmlFor={id("position")}>Position</Label>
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
          <p className="text-xs text-muted-foreground">Lower numbers are listed first.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={onSaveClick} disabled={disabled || !input || !!problem}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save changes
          </Button>
          {rec.retired ? (
            <Button
              variant="outline"
              disabled={disabled}
              onClick={() => void run(() => actions.restore(rec.level, rec.code), "Restored")}
            >
              Restore
            </Button>
          ) : (
            <Button variant="outline" disabled={disabled} onClick={() => setConfirm("RETIRE")}>
              Retire
            </Button>
          )}
        </div>

        {(rec.level === "AREA" || rec.level === "SECTOR") && (
          <div className="flex flex-wrap gap-2 border-t pt-4">
            {rec.level === "AREA" && (
              <>
                <Button variant="secondary" size="sm" onClick={() => onAdd("SECTOR", rec.code)}>
                  <Plus className="mr-1 h-4 w-4" /> Add sector
                </Button>
                <Button variant="secondary" size="sm" onClick={() => onAdd("INTEREST_CHIP", rec.code)}>
                  <Plus className="mr-1 h-4 w-4" /> Add interest chip
                </Button>
              </>
            )}
            {rec.level === "SECTOR" && (
              <Button variant="secondary" size="sm" onClick={() => onAdd("SKILL", rec.code)}>
                <Plus className="mr-1 h-4 w-4" /> Add skill
              </Button>
            )}
          </div>
        )}
      </CardContent>

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "SENSITIVE_OFF" && "Make this skill available to everyone?"}
              {confirm === "CHIP_ON" && "Switch this interest chip on?"}
              {confirm === "RETIRE" && `Retire ${name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "SENSITIVE_OFF" &&
                "Sensitive skills involve children and vulnerable adults. Once this is not sensitive, anyone can add it to their profile and be found through it, even though the ID check, references and good-conduct certificate do not exist yet."}
              {confirm === "CHIP_ON" &&
                "Interest chips can be switched off for legal reasons. The Faith & spirituality chip is off because personal faith interests are special-category data (GDPR Art. 9). Switch a chip on only after legal advice. Once on, every user can pick it."}
              {confirm === "RETIRE" &&
                "People who already have this item on their profile keep it, but nobody new can pick it. Nothing is deleted, and you can restore it at any time."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const c = confirm;
                setConfirm(null);
                if (c === "RETIRE") void run(() => actions.retire(rec.level, rec.code), "Retired");
                else save();
              }}
            >
              {confirm === "RETIRE" ? "Retire" : "Yes, apply the change"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
