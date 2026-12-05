import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useListCommunityTypes } from "@/hooks/admin/useEntityTypes";
import {
  canGrantVerifiedBadge,
  isApproveValid,
  isRequiredTextValid,
  type OrgKind,
} from "@/lib/orgApplications";

const NOTE_MAX = 1000;

interface BaseProps {
  open: boolean;
  busy: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Request changes / reject: one required text the applicant will read. */
export function RequiredNoteDialog({
  open,
  busy,
  onOpenChange,
  mode,
  onSubmit,
}: BaseProps & { mode: "changes" | "reject"; onSubmit: (text: string) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  // Start empty on every open. Closing through Cancel or after a successful submit does not go through
  // the Dialog's onOpenChange, so clearing only there left the last text in place for the next application.
  useEffect(() => {
    if (open) {
      setText("");
      setTouched(false);
    }
  }, [open]);
  const invalid = touched && !isRequiredTextValid(text);
  const prefix = mode === "changes" ? "orgApplications.requestChangesDialog" : "orgApplications.rejectDialog";
  const fieldId = `org-app-${mode}-text`;

  const submit = () => {
    setTouched(true);
    if (!isRequiredTextValid(text)) return;
    onSubmit(text.trim());
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setText("");
          setTouched(false);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(`${prefix}.title`)}</DialogTitle>
          <DialogDescription>{t(`${prefix}.description`)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor={fieldId}>{t(`${prefix}.label`)}</Label>
          <Textarea
            id={fieldId}
            value={text}
            maxLength={NOTE_MAX}
            required
            aria-required="true"
            aria-invalid={invalid}
            aria-describedby={invalid ? `${fieldId}-error` : undefined}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => setTouched(true)}
            rows={5}
          />
          <p id={`${fieldId}-error`} role="alert" className="min-h-5 text-sm text-destructive">
            {invalid ? t("orgApplications.required") : ""}
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {t("orgApplications.cancel")}
          </Button>
          <Button variant={mode === "reject" ? "destructive" : "default"} onClick={submit} disabled={busy}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {t(`${prefix}.submit`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface ApproveValues {
  communityTypeId?: string;
  grantVerifiedBadge: boolean;
  internalNote?: string;
}

export function ApproveDialog({
  open,
  busy,
  onOpenChange,
  kind,
  documentCount,
  onSubmit,
}: BaseProps & { kind: OrgKind; documentCount: number; onSubmit: (values: ApproveValues) => void }) {
  const { t } = useTranslation();
  // Only a community approval picks a type, and only while the dialog is open.
  const { data, loading: typesLoading } = useListCommunityTypes({ skip: !open || kind !== "COMMUNITY" });
  const types = data?.listCommunityTypes ?? [];
  const [typeId, setTypeId] = useState("");
  const [badge, setBadge] = useState(false);
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setTypeId("");
      setBadge(false);
      setNote("");
      setTouched(false);
    }
  }, [open]);
  const badgeAllowed = canGrantVerifiedBadge(documentCount);
  const typeInvalid = touched && !isApproveValid(kind, typeId);

  const submit = () => {
    setTouched(true);
    if (!isApproveValid(kind, typeId)) return;
    onSubmit({
      communityTypeId: kind === "COMMUNITY" ? typeId : undefined,
      grantVerifiedBadge: badgeAllowed && badge,
      internalNote: note.trim() || undefined,
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setTypeId("");
          setBadge(false);
          setNote("");
          setTouched(false);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("orgApplications.approveDialog.title")}</DialogTitle>
          <DialogDescription>{t(`orgApplications.approveDialog.description.${kind}`)}</DialogDescription>
        </DialogHeader>

        {kind === "COMMUNITY" && (
          <div className="space-y-2">
            <Label htmlFor="org-app-type">{t("orgApplications.approveDialog.typeLabel")}</Label>
            <Select value={typeId} onValueChange={setTypeId} disabled={typesLoading}>
              <SelectTrigger
                id="org-app-type"
                aria-required="true"
                aria-invalid={typeInvalid}
                aria-describedby={typeInvalid ? "org-app-type-error" : undefined}
              >
                <SelectValue placeholder={t("orgApplications.approveDialog.typePlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {types.map((type) => (
                  <SelectItem key={type.id} value={type.id}>
                    {type.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p id="org-app-type-error" role="alert" className="min-h-5 text-sm text-destructive">
              {typeInvalid ? t("orgApplications.approveDialog.typeRequired") : ""}
            </p>
          </div>
        )}

        <div className="flex items-start gap-3">
          <Checkbox
            id="org-app-badge"
            checked={badgeAllowed && badge}
            disabled={!badgeAllowed}
            onCheckedChange={(v) => setBadge(v === true)}
            aria-describedby="org-app-badge-help"
          />
          <div className="space-y-1">
            <Label htmlFor="org-app-badge">{t("orgApplications.approveDialog.badgeLabel")}</Label>
            <p id="org-app-badge-help" className="text-sm text-muted-foreground">
              {badgeAllowed
                ? t("orgApplications.approveDialog.badgeHelp")
                : t("orgApplications.approveDialog.badgeNoDocuments")}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="org-app-approve-note">{t("orgApplications.internalNoteLabel")}</Label>
          <Textarea
            id="org-app-approve-note"
            value={note}
            maxLength={NOTE_MAX}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {t("orgApplications.cancel")}
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {t("orgApplications.approveDialog.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SpamDialog({
  open,
  busy,
  onOpenChange,
  onSubmit,
}: BaseProps & { onSubmit: (internalNote?: string) => void }) {
  const { t } = useTranslation();
  const [note, setNote] = useState("");
  useEffect(() => {
    if (open) setNote("");
  }, [open]);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setNote("");
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("orgApplications.spamDialog.title")}</DialogTitle>
          <DialogDescription>{t("orgApplications.spamDialog.description")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="org-app-spam-note">{t("orgApplications.internalNoteLabel")}</Label>
          <Textarea
            id="org-app-spam-note"
            value={note}
            maxLength={NOTE_MAX}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {t("orgApplications.cancel")}
          </Button>
          <Button variant="destructive" onClick={() => onSubmit(note.trim() || undefined)} disabled={busy}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {t("orgApplications.spamDialog.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
