import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/hooks/admin/useTaxonomy";
import type { CreateTaxonomyItemInput, TaxonomyLevel } from "@/services/networks/graphql/admin/taxonomy";
import {
  CODE_RE,
  LEVEL_LABEL,
  LOCALE_LABEL,
  NAME_LOCALES,
  NAME_MAX,
  REASON_MAX,
  itemKey,
  namesProblem,
  needsAllNames,
  parentLevel,
  parentOptions,
  problemText,
  reasonTooLong,
  suggestCode,
  taxonomyErrorMessage,
  type FormProblem,
  type NameLocale,
  type TaxonomyIndex,
} from "@/lib/taxonomy";

export interface ItemDialogPreset {
  level: TaxonomyLevel;
  parentCode?: string;
  englishName?: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preset: ItemDialogPreset;
  index: TaxonomyIndex;
  isSuperAdmin: boolean;
  submitLabel?: string;
  onSubmit: (input: CreateTaxonomyItemInput) => Promise<ActionResult>;
}

/** Add an area / sector / skill / interest chip. The body remounts for every opening (see `key`). */
export function TaxonomyItemDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {props.open && <DialogBody {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function DialogBody({ onOpenChange, preset, index, isSuperAdmin, submitLabel, onSubmit }: Props) {
  const { t } = useTranslation();
  const { level } = preset;
  const [names, setNames] = useState<Record<NameLocale, string>>({
    en: preset.englishName ?? "",
    de: "",
    fr: "",
    it: "",
    nl: "",
  });
  const [code, setCode] = useState(() => suggestCode(preset.englishName ?? "", level));
  const [codeTouched, setCodeTouched] = useState(false);
  const [parentCode, setParentCode] = useState(preset.parentCode ?? "");
  const [interest, setInterest] = useState(false);
  const [sensitive, setSensitive] = useState(false);
  const [sensitiveReason, setSensitiveReason] = useState("");
  // Only a super admin may create an enabled chip: anyone else starts it switched off, with a reason.
  const [enabled, setEnabled] = useState(isSuperAdmin);
  const [disabledReason, setDisabledReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [parentError, setParentError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const parents = useMemo(() => parentOptions(index, level), [index, level]);
  const needsParent = parentLevel(level) !== null;
  const taken = index.items.has(itemKey(level, code));
  const codeInvalid = code !== "" && !CODE_RE.test(code);

  const onNameEn = (v: string) => {
    setNames((n) => ({ ...n, en: v }));
    if (!codeTouched) setCode(suggestCode(v, level));
    setCodeError(null);
  };

  const enName = names.en.trim();
  const allNames = needsAllNames(level);
  const problems: FormProblem[] = [];
  const nameIssue = namesProblem(level, names);
  if (nameIssue) problems.push(nameIssue);
  const textProblems: string[] = [];
  if (!CODE_RE.test(code)) textProblems.push("Enter a valid code.");
  if (taken) textProblems.push("That code is already in use.");
  if (needsParent && !parentCode) textProblems.push("Choose where it goes.");
  if (sensitive && !sensitiveReason.trim())
    problems.push({ key: "sensitiveReasonRequired", field: "sensitive-reason" });
  if (level === "INTEREST_CHIP" && !enabled && !disabledReason.trim())
    problems.push({ key: "disabledReasonRequired", field: "disabled-reason" });
  if (sensitive && reasonTooLong(sensitiveReason)) problems.push({ key: "reasonTooLong", field: "sensitive-reason" });
  if (level === "INTEREST_CHIP" && !enabled && reasonTooLong(disabledReason))
    problems.push({ key: "reasonTooLong", field: "disabled-reason" });
  const problemFor = (field: string) => (submitted ? problems.find((p) => p.field === field) : undefined);
  const firstProblem = problems[0] ? problemText(problems[0]) : textProblems[0];
  const hasProblems = problems.length > 0 || textProblems.length > 0;

  const submit = async () => {
    setSubmitted(true);
    if (hasProblems) return;
    const input: CreateTaxonomyItemInput = {
      level,
      code,
      names: { en: enName },
    };
    for (const l of NAME_LOCALES) {
      const v = names[l].trim();
      if (l !== "en" && v) input.names[l] = v;
    }
    if (needsParent) input.parentCode = parentCode;
    if (level === "AREA" || level === "SECTOR") input.interest = interest;
    if (level === "SKILL" && sensitive) {
      input.sensitive = true;
      input.sensitiveReason = sensitiveReason.trim();
    }
    // A chip is sent switched off (with its reason) unless a super admin chose to enable it.
    if (level === "INTEREST_CHIP" && !enabled) {
      input.enabled = false;
      input.disabledReason = disabledReason.trim();
    }
    setBusy(true);
    setCodeError(null);
    setParentError(null);
    setFormError(null);
    const result = await onSubmit(input);
    setBusy(false);
    if (result.ok) {
      onOpenChange(false);
      return;
    }
    const msg = taxonomyErrorMessage(result.code ?? result.error);
    if (result.code === "TAXONOMY_CODE_TAKEN" || result.code === "TAXONOMY_CODE_INVALID") setCodeError(msg);
    else if (result.code === "TAXONOMY_PARENT_UNKNOWN") setParentError(msg);
    else setFormError(msg);
  };

  const inlineCodeError =
    codeError ??
    (taken ? "That code is already in use. Edit it to make it unique." : null) ??
    null;
  const clientCodeError = codeInvalid
    ? "Use capital letters, digits and underscores only, starting with a letter (2 to 64 characters)."
    : null;
  const shownCodeError = inlineCodeError ?? clientCodeError ?? (submitted && !code ? "Enter a code." : null);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="space-y-4"
      noValidate
    >
      <DialogHeader>
        <DialogTitle>Add {LEVEL_LABEL[level].toLowerCase()}</DialogTitle>
        <DialogDescription>
          Items are never deleted: you can retire one later, and people who already have it keep it.
        </DialogDescription>
      </DialogHeader>

      {formError && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      {needsParent && (
        <div className="space-y-1.5">
          <Label htmlFor="tax-new-parent">{level === "SKILL" ? "Sector" : "Area"}</Label>
          <select
            id="tax-new-parent"
            value={parentCode}
            onChange={(e) => {
              setParentCode(e.target.value);
              setParentError(null);
            }}
            aria-invalid={!!parentError}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Choose…</option>
            {parents.map((p) => (
              <option key={p.code} value={p.code}>
                {p.label}
              </option>
            ))}
          </select>
          {parentError && <p className="text-sm text-destructive">{parentError}</p>}
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="tax-new-name-en">English name (required)</Label>
        <Input
          id="tax-new-name-en"
          value={names.en}
          maxLength={NAME_MAX}
          onChange={(e) => onNameEn(e.target.value)}
          aria-invalid={!!problemFor("name-en")}
          aria-describedby={problemFor("name-en") ? "tax-new-problem" : undefined}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="tax-new-code">Code</Label>
        <Input
          id="tax-new-code"
          value={code}
          maxLength={64}
          className="font-mono"
          onChange={(e) => {
            setCodeTouched(true);
            setCode(e.target.value.toUpperCase());
            setCodeError(null);
          }}
          aria-invalid={!!shownCodeError}
          aria-describedby="tax-new-code-hint tax-new-code-error"
        />
        <p id="tax-new-code-hint" className="text-xs text-muted-foreground">
          Suggested from the English name. You can edit it now, but it can never be changed after you save, because
          people&apos;s saved profiles refer to it.
        </p>
        <p id="tax-new-code-error" role={shownCodeError ? "alert" : undefined} className="text-sm text-destructive">
          {shownCodeError}
        </p>
      </div>

      <details className="rounded-md border p-3" open={allNames || undefined}>
        <summary className="cursor-pointer text-sm font-medium">
          {allNames ? t("taxonomy.translationsRequired") : t("taxonomy.translationsOptional")}
        </summary>
        <div className="mt-3 space-y-3">
          {NAME_LOCALES.filter((l) => l !== "en").map((l) => (
            <div key={l} className="space-y-1">
              <Label htmlFor={`tax-new-name-${l}`}>{LOCALE_LABEL[l]}</Label>
              <Input
                id={`tax-new-name-${l}`}
                value={names[l]}
                maxLength={NAME_MAX}
                required={allNames}
                onChange={(e) => setNames((n) => ({ ...n, [l]: e.target.value }))}
                aria-invalid={!!problemFor(`name-${l}`)}
                aria-describedby={problemFor(`name-${l}`) ? "tax-new-problem" : undefined}
              />
            </div>
          ))}
        </div>
      </details>

      {(level === "AREA" || level === "SECTOR") && (
        <div className="flex items-center justify-between gap-3 rounded-md border p-3">
          <Label htmlFor="tax-new-interest">Can be picked as a personal interest</Label>
          <Switch id="tax-new-interest" checked={interest} onCheckedChange={setInterest} />
        </div>
      )}

      {level === "SKILL" && (
        <div className="space-y-3 rounded-md border p-3">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="tax-new-sensitive">Sensitive (involves children or vulnerable adults)</Label>
            <Switch id="tax-new-sensitive" checked={sensitive} onCheckedChange={setSensitive} />
          </div>
          {sensitive && (
            <div className="space-y-1">
              <Label htmlFor="tax-new-sensitive-reason">Reason (required)</Label>
              <Textarea
                id="tax-new-sensitive-reason"
                value={sensitiveReason}
                maxLength={REASON_MAX}
                onChange={(e) => setSensitiveReason(e.target.value)}
                aria-invalid={!!problemFor("sensitive-reason")}
                aria-describedby={problemFor("sensitive-reason") ? "tax-new-problem" : undefined}
              />
            </div>
          )}
        </div>
      )}

      {level === "INTEREST_CHIP" && (
        <div className="space-y-3 rounded-md border p-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor="tax-new-enabled">Enabled</Label>
              {!isSuperAdmin && (
                <p id="tax-new-enabled-hint" className="text-xs text-muted-foreground">
                  {t("taxonomy.chipStartsDisabledHint")}
                </p>
              )}
            </div>
            <Switch
              id="tax-new-enabled"
              checked={enabled}
              disabled={!isSuperAdmin}
              aria-describedby={!isSuperAdmin ? "tax-new-enabled-hint" : undefined}
              onCheckedChange={setEnabled}
            />
          </div>
          {!enabled && (
            <div className="space-y-1">
              <Label htmlFor="tax-new-disabled-reason">Reason it is off (required)</Label>
              <Textarea
                id="tax-new-disabled-reason"
                value={disabledReason}
                maxLength={REASON_MAX}
                onChange={(e) => setDisabledReason(e.target.value)}
                aria-invalid={!!problemFor("disabled-reason")}
                aria-describedby={problemFor("disabled-reason") ? "tax-new-problem" : undefined}
              />
            </div>
          )}
        </div>
      )}

      {submitted && hasProblems && (
        <p id="tax-new-problem" className="text-sm text-destructive" role="status">
          {firstProblem}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {submitLabel ?? "Add"}
        </Button>
      </DialogFooter>
    </form>
  );
}
