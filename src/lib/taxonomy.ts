import i18n from "@/i18n";
import type {
  TaxonomyAdminTree,
  TaxonomyLevel,
  TaxonomyNames,
} from "@/services/networks/graphql/admin/taxonomy";

/** Input limits (the server stays the authority; these keep the form honest). */
export const NAME_MAX = 120;
export const REASON_MAX = 300;
export const CODE_RE = /^[A-Z][A-Z0-9_]{1,63}$/;

export const NAME_LOCALES = ["en", "de", "fr", "it", "nl"] as const;
export type NameLocale = (typeof NAME_LOCALES)[number];
// Level and language names are translated: `taxonomy.level.<LEVEL>` and `taxonomy.lang.<locale>`.

// ---------- Codes ----------

/** UPPER_SNAKE code suggested from an English name. May still be invalid (e.g. too short). */
export function suggestCode(name: string, level?: TaxonomyLevel): string {
  let code = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!code) return "";
  if (level === "INTEREST_CHIP" && !code.startsWith("INTEREST_")) code = `INTEREST_${code}`;
  if (!/^[A-Z]/.test(code)) code = `X_${code}`;
  return code.slice(0, 64).replace(/_+$/g, "");
}

export function isValidCode(code: string): boolean {
  return CODE_RE.test(code);
}

// ---------- Errors ----------

/**
 * Every error code the category list can answer with. Messages are looked up BY CODE in the
 * translations (`taxonomy.errors.<CODE>`); the server's English text is never shown.
 */
export const TAXONOMY_ERROR_CODES = [
  "TAXONOMY_CODE_TAKEN",
  "TAXONOMY_CODE_INVALID",
  "TAXONOMY_PARENT_UNKNOWN",
  "TAXONOMY_NOT_FOUND",
  "TAXONOMY_REASON_REQUIRED",
  "TAXONOMY_SUPER_ADMIN_REQUIRED",
  "TAXONOMY_VERSION_CONFLICT",
  "TAXONOMY_NAMES_INVALID",
  "TAXONOMY_INPUT_INVALID",
  "TAXONOMY_UNAVAILABLE",
  "TAXONOMY_SKILL_SECTOR_INVALID",
  "TAXONOMY_SECTOR_UNKNOWN",
] as const;

interface MaybeGraphQLError {
  errors?: ReadonlyArray<{ extensions?: { code?: unknown } }>;
  graphQLErrors?: ReadonlyArray<{ extensions?: { code?: unknown } }>;
  cause?: unknown;
}

/** Pulls `extensions.code` out of an Apollo error (v3 `graphQLErrors` or v4 `errors`). */
export function taxonomyErrorCode(err: unknown): string | null {
  if (!err || typeof err !== "object") return null;
  const e = err as MaybeGraphQLError;
  for (const item of e.errors ?? e.graphQLErrors ?? []) {
    const code = item?.extensions?.code;
    if (typeof code === "string") return code;
  }
  return e.cause ? taxonomyErrorCode(e.cause) : null;
}

/** A translated sentence for a contract error code. Unknown codes get the generic one; never echoes server text. */
export function taxonomyErrorMessage(codeOrError: unknown): string {
  const code = typeof codeOrError === "string" ? codeOrError : taxonomyErrorCode(codeOrError);
  const known = code !== null && (TAXONOMY_ERROR_CODES as readonly string[]).includes(code);
  return i18n.t(known ? `taxonomy.errors.${code}` : "taxonomy.errors.GENERIC");
}

// ---------- Name / reason validation (mirrors the server rules) ----------

/** Areas, sectors and interest chips need all five names; skills need English only. */
export const needsAllNames = (level: TaxonomyLevel) => level !== "SKILL";

/** A form problem: a translation key under `taxonomy.`, plus the field it belongs to (for aria wiring). */
export interface FormProblem {
  key: "namesEnRequired" | "namesAllRequired" | "nameTooLong" | "reasonTooLong" | "sensitiveReasonRequired" | "disabledReasonRequired" | "positionInvalid";
  /** Name locale this refers to, if any; the UI shows the language's name. */
  locale?: NameLocale;
  field: string;
}
export type NamesProblem = FormProblem & { locale: NameLocale };

/** Translates a form problem. */
export function problemText(p: FormProblem): string {
  return i18n.t(`taxonomy.${p.key}`, {
    language: p.locale ? i18n.t(`taxonomy.lang.${p.locale}`) : "",
    max: p.key === "reasonTooLong" ? REASON_MAX : NAME_MAX,
  });
}

/** First problem in a set of names for this level, or null. Values are trimmed before checking. */
export function namesProblem(level: TaxonomyLevel, names: Record<NameLocale, string>): NamesProblem | null {
  for (const l of NAME_LOCALES) {
    const v = names[l].trim();
    const field = `name-${l}`;
    if (v.length > NAME_MAX) return { key: "nameTooLong", locale: l, field };
    if (!v && l === "en") return { key: "namesEnRequired", locale: l, field };
    if (!v && needsAllNames(level)) return { key: "namesAllRequired", locale: l, field };
  }
  return null;
}

export const reasonTooLong = (reason: string) => reason.trim().length > REASON_MAX;

// ---------- Index over the admin tree ----------

export interface ItemRecord {
  key: string;
  level: TaxonomyLevel;
  code: string;
  parentCode: string | null;
  names: TaxonomyNames;
  position: number;
  retired: boolean;
  retiredAt: string | null;
  interest?: boolean;
  sensitive?: boolean;
  sensitiveReason?: string | null;
  existing?: boolean;
  /** Skills: codes of the other sectors it is listed in. */
  alsoIn?: string[];
  enabled?: boolean;
  disabledReason?: string | null;
  /** Keys of children, in display order (sectors then chips for an area). */
  children: string[];
}

export interface TaxonomyIndex {
  items: Map<string, ItemRecord>;
  roots: string[];
  /** Search text per item (lower-cased code + English name). */
  haystack: Map<string, string>;
}

export const itemKey = (level: TaxonomyLevel, code: string) => `${level}:${code}`;

export function buildIndex(tree: TaxonomyAdminTree | null | undefined): TaxonomyIndex {
  const items = new Map<string, ItemRecord>();
  const haystack = new Map<string, string>();
  const roots: string[] = [];
  if (!tree) return { items, roots, haystack };

  const add = (rec: ItemRecord) => {
    items.set(rec.key, rec);
    haystack.set(rec.key, `${rec.code} ${rec.names.en}`.toLowerCase());
  };
  const byPos = <T extends { position: number; code: string }>(a: T, b: T) =>
    a.position - b.position || a.code.localeCompare(b.code);

  for (const area of [...tree.areas].sort(byPos)) {
    const areaKey = itemKey("AREA", area.code);
    const children: string[] = [];
    for (const sector of [...area.sectors].sort(byPos)) {
      const sKey = itemKey("SECTOR", sector.code);
      const skillKeys: string[] = [];
      for (const skill of [...sector.skills].sort(byPos)) {
        const kKey = itemKey("SKILL", skill.code);
        skillKeys.push(kKey);
        add({
          key: kKey,
          level: "SKILL",
          code: skill.code,
          parentCode: sector.code,
          names: skill.names,
          position: skill.position,
          retired: !!skill.retiredAt,
          retiredAt: skill.retiredAt,
          sensitive: skill.sensitive,
          sensitiveReason: skill.sensitiveReason,
          existing: skill.existing,
          alsoIn: skill.alsoIn ?? [],
          children: [],
        });
      }
      children.push(sKey);
      add({
        key: sKey,
        level: "SECTOR",
        code: sector.code,
        parentCode: area.code,
        names: sector.names,
        position: sector.position,
        retired: !!sector.retiredAt,
        retiredAt: sector.retiredAt,
        interest: sector.interest,
        children: skillKeys,
      });
    }
    for (const chip of tree.interestChips.filter((c) => c.areaCode === area.code).sort(byPos)) {
      const cKey = itemKey("INTEREST_CHIP", chip.code);
      children.push(cKey);
      add({
        key: cKey,
        level: "INTEREST_CHIP",
        code: chip.code,
        parentCode: area.code,
        names: chip.names,
        position: chip.position,
        retired: !!chip.retiredAt,
        retiredAt: chip.retiredAt,
        enabled: chip.enabled,
        disabledReason: chip.disabledReason,
        children: [],
      });
    }
    roots.push(areaKey);
    add({
      key: areaKey,
      level: "AREA",
      code: area.code,
      parentCode: null,
      names: area.names,
      position: area.position,
      retired: !!area.retiredAt,
      retiredAt: area.retiredAt,
      interest: area.interest,
      children,
    });
  }
  return { items, roots, haystack };
}

// ---------- Visible rows (collapsed by default, search-aware) ----------

export interface TreeRow {
  key: string;
  level: TaxonomyLevel;
  code: string;
  label: string;
  depth: number; // 1-based, for aria-level
  hasChildren: boolean;
  expanded: boolean;
  retired: boolean;
  /** Counts shown on areas and sectors. */
  sectorCount?: number;
  skillCount?: number;
  chipCount?: number;
  posInSet: number;
  setSize: number;
  parentKey: string | null;
  interest?: boolean;
  sensitive?: boolean;
  existing?: boolean;
  enabled?: boolean;
  /** Skills listed in other sectors: those sectors' English names (for the "+N sectors" badge). */
  alsoInNames?: string[];
}

export interface RowOptions {
  expanded: ReadonlySet<string>;
  query: string;
  showRetired: boolean;
}

function counts(index: TaxonomyIndex, rec: ItemRecord, showRetired: boolean) {
  const live = (k: string) => showRetired || !index.items.get(k)!.retired;
  if (rec.level === "SECTOR") {
    return { skillCount: rec.children.filter(live).length };
  }
  if (rec.level === "AREA") {
    let sectors = 0;
    let skills = 0;
    let chips = 0;
    for (const ck of rec.children) {
      if (!live(ck)) continue;
      const child = index.items.get(ck)!;
      if (child.level === "SECTOR") {
        sectors += 1;
        skills += child.children.filter(live).length;
      } else chips += 1;
    }
    return { sectorCount: sectors, skillCount: skills, chipCount: chips };
  }
  return {};
}

export function visibleRows(index: TaxonomyIndex, opts: RowOptions): TreeRow[] {
  const q = opts.query.trim().toLowerCase();
  const memo = new Map<string, boolean>();

  /** Does this node, or anything beneath it, match the query? */
  const subtreeMatches = (key: string): boolean => {
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    const rec = index.items.get(key)!;
    let hit = (index.haystack.get(key) ?? "").includes(q);
    if (!hit) hit = rec.children.some((c) => (opts.showRetired || !index.items.get(c)!.retired) && subtreeMatches(c));
    memo.set(key, hit);
    return hit;
  };

  const rows: TreeRow[] = [];
  const walk = (keys: string[], depth: number, parentKey: string | null) => {
    const list = keys.filter((k) => {
      if (!opts.showRetired && index.items.get(k)!.retired) return false;
      return !q || subtreeMatches(k);
    });
    list.forEach((key, i) => {
      const rec = index.items.get(key)!;
      const visibleChildren = rec.children.some((c) => opts.showRetired || !index.items.get(c)!.retired);
      const hasChildren = visibleChildren && rec.children.length > 0;
      // A search opens every ancestor of a match; otherwise only what the admin opened.
      const expanded = hasChildren && (q ? rec.children.some(subtreeMatches) : opts.expanded.has(key));
      rows.push({
        key,
        level: rec.level,
        code: rec.code,
        label: rec.names.en,
        depth,
        hasChildren,
        expanded,
        retired: rec.retired,
        ...counts(index, rec, opts.showRetired),
        posInSet: i + 1,
        setSize: list.length,
        parentKey,
        interest: rec.interest,
        sensitive: rec.sensitive,
        existing: rec.existing,
        enabled: rec.enabled,
        alsoInNames: rec.alsoIn?.length
          ? rec.alsoIn.map((c) => index.items.get(itemKey("SECTOR", c))?.names.en).filter((n): n is string => !!n)
          : undefined,
      });
      if (expanded) walk(rec.children, depth + 1, key);
    });
  };
  walk(index.roots, 1, null);
  return rows;
}

// ---------- Parents ----------

/** The Religion & faith area: putting a skill in one of its sectors needs a super admin. */
export const FAITH_AREA_CODE = "RELIGION_FAITH";

export interface ParentOption {
  code: string;
  label: string;
  /** Only a super admin may put the item here (the server refuses anyone else). */
  superOnly: boolean;
}

/**
 * Valid parents for a level: sector/chip -> areas, skill -> sectors. Retired parents are left out.
 * `superOnly` mirrors the server's faith-area rule: a skill created in or moved to a sector of the
 * faith area, a sector MOVED into the faith area (it carries its skills), and a chip MOVED into the
 * faith area while it is switched on (`chipEnabled`: its state after the change) need a super admin.
 * Creating an empty sector there does not, nor does creating a chip (anyone but a super admin
 * creates chips switched off).
 */
export function parentOptions(
  index: TaxonomyIndex,
  level: TaxonomyLevel,
  purpose: "create" | "move",
  opts: { chipEnabled?: boolean } = {},
): ParentOption[] {
  if (level === "AREA") return [];
  const out: ParentOption[] = [];
  for (const rec of index.items.values()) {
    if (rec.retired) continue;
    if (level === "SKILL" && rec.level === "SECTOR") {
      const area = index.items.get(itemKey("AREA", rec.parentCode ?? ""));
      out.push({
        code: rec.code,
        label: `${area?.names.en ?? ""} › ${rec.names.en}`,
        superOnly: rec.parentCode === FAITH_AREA_CODE,
      });
    } else if ((level === "SECTOR" || level === "INTEREST_CHIP") && rec.level === "AREA") {
      out.push({
        code: rec.code,
        label: rec.names.en,
        superOnly:
          purpose === "move" &&
          rec.code === FAITH_AREA_CODE &&
          (level === "SECTOR" || (level === "INTEREST_CHIP" && !!opts.chipEnabled)),
      });
    }
  }
  return out.sort((a, b) => a.label.localeCompare(b.label));
}

/** What drops out of the public pickers when this area or sector is retired. */
export interface RetireImpact {
  sectors: number;
  skills: number;
  chips: number;
}

/**
 * Children that people can pick today and could not once this item is retired: live sectors,
 * live non-sensitive skills (sensitive ones are never in the pickers) and live enabled chips.
 * The children keep their own state and come back when the parent is restored.
 */
export function retireImpact(index: TaxonomyIndex, rec: ItemRecord): RetireImpact {
  const impact: RetireImpact = { sectors: 0, skills: 0, chips: 0 };
  const pickableSkills = (sector: ItemRecord) =>
    sector.children.filter((k) => {
      const skill = index.items.get(k);
      return !!skill && !skill.retired && !skill.sensitive;
    }).length;
  if (rec.level === "SECTOR") {
    impact.skills = pickableSkills(rec);
  } else if (rec.level === "AREA") {
    for (const ck of rec.children) {
      const child = index.items.get(ck);
      if (!child || child.retired) continue;
      if (child.level === "SECTOR") {
        impact.sectors += 1;
        impact.skills += pickableSkills(child);
      } else if (child.enabled !== false) impact.chips += 1;
    }
  }
  return impact;
}

export interface SectorOption {
  code: string;
  label: string;
  superOnly: boolean;
}

/** Non-retired sectors a skill could additionally be listed in, with the super-admin rule marked. */
export function sectorOptions(index: TaxonomyIndex, exclude: ReadonlySet<string>): SectorOption[] {
  const out: SectorOption[] = [];
  for (const areaKey of index.roots) {
    const area = index.items.get(areaKey);
    if (!area || area.retired) continue;
    for (const sKey of area.children) {
      const sec = index.items.get(sKey);
      if (!sec || sec.level !== "SECTOR" || sec.retired || exclude.has(sec.code)) continue;
      out.push({ code: sec.code, label: `${area.names.en} › ${sec.names.en}`, superOnly: area.code === FAITH_AREA_CODE });
    }
  }
  return out.sort((a, b) => a.label.localeCompare(b.label));
}

export function parentLevel(level: TaxonomyLevel): TaxonomyLevel | null {
  if (level === "SKILL") return "SECTOR";
  if (level === "SECTOR" || level === "INTEREST_CHIP") return "AREA";
  return null;
}

export const trimmed = (s: string) => s.trim();
