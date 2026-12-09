import { memo, useCallback, useEffect, useRef } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { TFunction } from "i18next";
import type { TreeRow } from "@/lib/taxonomy";

interface TreeProps {
  rows: TreeRow[];
  selectedKey: string | null;
  /** The row that holds the roving tab stop. */
  focusKey: string | null;
  onFocusKey: (key: string) => void;
  onSelect: (key: string) => void;
  onToggle: (key: string, open?: boolean) => void;
}

function countText(row: TreeRow, t: TFunction): string | null {
  if (row.level === "AREA") {
    return [
      t("taxonomy.count.sectors", { count: row.sectorCount ?? 0 }),
      t("taxonomy.count.skills", { count: row.skillCount ?? 0 }),
      t("taxonomy.count.chips", { count: row.chipCount ?? 0 }),
    ].join(", ");
  }
  if (row.level === "SECTOR") return t("taxonomy.count.skills", { count: row.skillCount ?? 0 });
  return null;
}

interface RowProps {
  row: TreeRow;
  selected: boolean;
  tabbable: boolean;
  onFocusKey: (key: string) => void;
  onSelect: (key: string) => void;
  onToggle: (key: string, open?: boolean) => void;
}

const TreeRowItem = memo(function TreeRowItem({ row, selected, tabbable, onFocusKey, onSelect, onToggle }: RowProps) {
  const { t } = useTranslation();
  const counts = countText(row, t);
  const extra = row.alsoInNames ?? [];
  return (
    <li
      role="treeitem"
      id={`tax-${row.key}`}
      data-key={row.key}
      aria-level={row.depth}
      aria-posinset={row.posInSet}
      aria-setsize={row.setSize}
      aria-expanded={row.hasChildren ? row.expanded : undefined}
      aria-selected={selected}
      tabIndex={tabbable ? 0 : -1}
      onFocus={() => onFocusKey(row.key)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(row.key);
      }}
      style={{ paddingLeft: `${(row.depth - 1) * 1.25 + 0.5}rem` }}
      className={cn(
        "flex cursor-pointer items-start gap-2 rounded-md py-1.5 pr-2 text-sm outline-none",
        "focus-visible:ring-2 focus-visible:ring-ring hover:bg-muted/60",
        selected && "bg-primary/10 font-medium ring-1 ring-primary/40",
        row.retired && "text-muted-foreground",
      )}
    >
      {row.hasChildren ? (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          className="mt-px shrink-0 rounded p-0.5 hover:bg-muted"
          onClick={(e) => {
            e.stopPropagation();
            onToggle(row.key);
          }}
        >
          {row.expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
      ) : (
        <span className="inline-block h-5 w-5 shrink-0" aria-hidden="true" />
      )}
      {/* The name gets its own line and wraps, so the code, counts and badges never squeeze it out. */}
      <span className="min-w-0 flex-1">
        <span className={cn("block break-words", row.retired && "line-through")}>{row.label}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="sr-only">{t(`taxonomy.level.${row.level}`)}.</span>
          <span className="break-all font-mono">{row.code}</span>
          {counts && <span>{counts}</span>}
          {row.retired && <Badge variant="outline">{t("taxonomy.badge.retired")}</Badge>}
          {row.interest && <Badge variant="secondary">{t("taxonomy.badge.interest")}</Badge>}
          {row.level === "INTEREST_CHIP" && <Badge variant="secondary">{t("taxonomy.badge.chip")}</Badge>}
          {row.level === "INTEREST_CHIP" && row.enabled === false && (
            <Badge variant="destructive">{t("taxonomy.badge.disabledChip")}</Badge>
          )}
          {row.sensitive && <Badge variant="destructive">{t("taxonomy.badge.sensitive")}</Badge>}
          {row.existing && <Badge variant="outline">{t("taxonomy.badge.existing")}</Badge>}
          {extra.length > 0 && (
            <Badge variant="outline" title={t("taxonomy.sectors.alsoInTitle", { sectors: extra.join(", ") })}>
              {t("taxonomy.sectors.alsoInBadge", { count: extra.length })}
            </Badge>
          )}
        </span>
      </span>
    </li>
  );
});

/**
 * Accessible tree (flat list of `treeitem`s with aria-level, the WAI-ARIA tree pattern with a
 * roving tab stop). Arrow keys move, Right/Left open/close or step in/out, Home/End jump,
 * Enter/Space select.
 */
export function TaxonomyTree({ rows, selectedKey, focusKey, onFocusKey, onSelect, onToggle }: TreeProps) {
  const { t } = useTranslation();
  const listRef = useRef<HTMLUListElement>(null);
  const pendingFocus = useRef<string | null>(null);

  const findRow = useCallback(
    (key: string) =>
      Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-key]") ?? []).find((el) => el.dataset.key === key) ?? null,
    [],
  );

  const focusRow = useCallback(
    (key: string) => {
      pendingFocus.current = key;
      onFocusKey(key);
      findRow(key)?.focus();
    },
    [onFocusKey, findRow],
  );

  // After a re-render (expand/collapse) put DOM focus back on the row we moved to.
  useEffect(() => {
    if (pendingFocus.current) {
      findRow(pendingFocus.current)?.focus();
      pendingFocus.current = null;
    }
  });

  const tabKey = rows.some((r) => r.key === focusKey) ? focusKey : (rows[0]?.key ?? null);

  const onKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    const currentKey = (e.target as HTMLElement).closest<HTMLElement>("[data-key]")?.dataset.key;
    if (!currentKey) return;
    const i = rows.findIndex((r) => r.key === currentKey);
    if (i < 0) return;
    const row = rows[i];
    switch (e.key) {
      case "ArrowDown":
        if (i < rows.length - 1) focusRow(rows[i + 1].key);
        break;
      case "ArrowUp":
        if (i > 0) focusRow(rows[i - 1].key);
        break;
      case "Home":
        focusRow(rows[0].key);
        break;
      case "End":
        focusRow(rows[rows.length - 1].key);
        break;
      case "ArrowRight":
        if (row.hasChildren && !row.expanded) onToggle(row.key, true);
        else if (row.hasChildren && rows[i + 1]?.parentKey === row.key) focusRow(rows[i + 1].key);
        break;
      case "ArrowLeft":
        if (row.hasChildren && row.expanded) onToggle(row.key, false);
        else if (row.parentKey) focusRow(row.parentKey);
        break;
      case "Enter":
      case " ":
        onSelect(row.key);
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  return (
    <ul
      ref={listRef}
      role="tree"
      aria-label={t("taxonomy.page.treeLabel")}
      onKeyDown={onKeyDown}
      className="max-h-[70vh] space-y-0.5 overflow-y-auto pr-1"
    >
      {rows.map((row) => (
        <TreeRowItem
          key={row.key}
          row={row}
          selected={row.key === selectedKey}
          tabbable={row.key === tabKey}
          onFocusKey={onFocusKey}
          onSelect={onSelect}
          onToggle={onToggle}
        />
      ))}
    </ul>
  );
}
