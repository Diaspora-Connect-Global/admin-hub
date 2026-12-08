import { useMemo, useState } from "react";
import { Loader2, Lock, Plus, X } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import type { ActionResult } from "@/hooks/admin/useTaxonomy";
import { FAITH_AREA_CODE, itemKey, sectorOptions, taxonomyErrorMessage, type ItemRecord, type TaxonomyIndex } from "@/lib/taxonomy";

/** More matches than this are narrowed by typing: keeps the native list small with ~94 sectors. */
const OPTION_CAP = 100;

interface Props {
  rec: ItemRecord;
  index: TaxonomyIndex;
  isSuperAdmin: boolean;
  actions: {
    addSector: (skillCode: string, sectorCode: string) => Promise<ActionResult>;
    removeSector: (skillCode: string, sectorCode: string) => Promise<ActionResult>;
  };
}

/**
 * "Also listed under" for one skill: its home sector, the extra sectors, add and remove.
 * The server enforces who may do what (religion sectors and sensitive skills need a super admin);
 * the "Super admin only" marks are a courtesy so nobody is surprised by a refusal.
 */
export function TaxonomySkillSectors({ rec, index, isSuperAdmin, actions }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [filter, setFilter] = useState("");
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const alsoIn = rec.alsoIn ?? [];
  const sensitive = !!rec.sensitive;
  const sectorName = (code: string) => index.items.get(itemKey("SECTOR", code))?.names.en ?? code;
  const isFaith = (code: string) => {
    const sec = index.items.get(itemKey("SECTOR", code));
    return sec?.parentCode === FAITH_AREA_CODE;
  };
  const needsSuper = (code: string) => sensitive || isFaith(code);

  const options = useMemo(() => {
    const exclude = new Set<string>(alsoIn);
    if (rec.parentCode) exclude.add(rec.parentCode);
    return sectorOptions(index, exclude);
  }, [index, rec.parentCode, alsoIn]);

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
    return list.slice(0, OPTION_CAP);
  }, [options, filter]);

  const finish = (result: ActionResult, successTitle: string) => {
    setBusy(false);
    if (result.ok) {
      setError(null);
      toast({ title: successTitle });
    } else setError(taxonomyErrorMessage(result.code ?? result.error));
    return result.ok;
  };

  const add = async () => {
    if (!pick) return;
    setBusy(true);
    setError(null);
    const ok = finish(await actions.addSector(rec.code, pick), t("taxonomy.sectors.added"));
    if (ok) {
      setPick("");
      setFilter("");
    }
  };

  const remove = async (code: string) => {
    setBusy(true);
    setError(null);
    finish(await actions.removeSector(rec.code, code), t("taxonomy.sectors.removed"));
  };

  const superOnlyMark = (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <Lock className="h-3 w-3" aria-hidden="true" />
      {t("taxonomy.sectors.superOnly")}
    </span>
  );

  return (
    <section className="space-y-3 rounded-md border p-3" aria-labelledby="tax-sectors-title">
      <div>
        <h3 id="tax-sectors-title" className="text-sm font-medium">
          {t("taxonomy.sectors.title")}
        </h3>
        <p className="text-xs text-muted-foreground">{t("taxonomy.sectors.hint")}</p>
      </div>

      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <ul className="space-y-1.5" aria-label={t("taxonomy.sectors.title")}>
        <li className="flex flex-wrap items-center gap-2 text-sm">
          <span className="break-words">{sectorName(rec.parentCode ?? "")}</span>
          <Badge variant="secondary">{t("taxonomy.sectors.home")}</Badge>
        </li>
        {alsoIn.map((code) => (
          <li key={code} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="break-words">{sectorName(code)}</span>
              {needsSuper(code) && superOnlyMark}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              aria-label={t("taxonomy.sectors.removeFrom", { sector: sectorName(code) })}
              onClick={() => setRemoving(code)}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </li>
        ))}
        {alsoIn.length === 0 && <li className="text-xs text-muted-foreground">{t("taxonomy.sectors.none")}</li>}
      </ul>

      <div className="space-y-2 border-t pt-3">
        <Label htmlFor="tax-sector-filter">{t("taxonomy.sectors.add")}</Label>
        <Input
          id="tax-sector-filter"
          type="search"
          value={filter}
          maxLength={80}
          disabled={busy}
          placeholder={t("taxonomy.sectors.filter")}
          onChange={(e) => {
            setFilter(e.target.value);
            setPick("");
          }}
        />
        <select
          aria-label={t("taxonomy.sectors.choose")}
          value={pick}
          disabled={busy}
          onChange={(e) => setPick(e.target.value)}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">{shown.length === 0 ? t("taxonomy.sectors.noMatch") : t("taxonomy.sectors.choose")}</option>
          {shown.map((o) => {
            const locked = (o.superOnly || sensitive) && !isSuperAdmin;
            return (
              <option key={o.code} value={o.code} disabled={locked}>
                {o.superOnly || sensitive ? `${o.label} (${t("taxonomy.sectors.superOnly")})` : o.label}
              </option>
            );
          })}
        </select>
        {sensitive && <p className="text-xs text-muted-foreground">{t("taxonomy.sectors.sensitiveNote")}</p>}
        <Button type="button" size="sm" variant="secondary" disabled={busy || !pick} onClick={() => void add()}>
          {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Plus className="mr-1 h-4 w-4" />}
          {t("taxonomy.sectors.addButton")}
        </Button>
      </div>

      <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("taxonomy.sectors.removeTitle", { skill: rec.names.en, sector: removing ? sectorName(removing) : "" })}
            </AlertDialogTitle>
            <AlertDialogDescription>{t("taxonomy.sectors.removeBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("taxonomy.sectors.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const code = removing;
                setRemoving(null);
                if (code) void remove(code);
              }}
            >
              {t("taxonomy.sectors.removeConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
