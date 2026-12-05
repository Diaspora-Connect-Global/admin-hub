import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface SearchPickerOption {
  id: string;
  label: string;
  detail?: string | null;
}

interface SearchPickerProps {
  inputId: string;
  label: string;
  placeholder: string;
  /** What the admin has typed. */
  value: string;
  onValueChange: (value: string) => void;
  options: SearchPickerOption[];
  loading?: boolean;
  selectedId?: string | null;
  onSelect: (option: SearchPickerOption) => void;
}

/**
 * Find a record by name and pick it. Replaces "type the ID" boxes: ids are never
 * shown, so nobody could type one. The option's id stays internal.
 */
export function SearchPicker({
  inputId,
  label,
  placeholder,
  value,
  onValueChange,
  options,
  loading = false,
  selectedId = null,
  onSelect,
}: SearchPickerProps) {
  const { t } = useTranslation();
  const searching = value.trim().length > 0;

  return (
    <div className="space-y-1.5">
      <Label htmlFor={inputId}>{label}</Label>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          id={inputId}
          type="search"
          placeholder={placeholder}
          className="pl-10 bg-card border-border"
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          autoComplete="off"
        />
      </div>
      {searching && (
        <div className="max-h-56 overflow-y-auto rounded-md border border-border/50 divide-y divide-border/40">
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={selectedId === option.id}
              onClick={() => onSelect(option)}
              className={`flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-muted/50 ${
                selectedId === option.id ? "bg-primary/10" : ""
              }`}
            >
              <span className="font-medium">{option.label}</span>
              {option.detail && <span className="text-xs text-muted-foreground">{option.detail}</span>}
            </button>
          ))}
          {options.length === 0 && (
            <p className="px-3 py-4 text-sm text-muted-foreground" role="status">
              {loading ? t("common.searching") : t("common.noMatches")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
