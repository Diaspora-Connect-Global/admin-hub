import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ActivityLogActorKind, ActivityLogOutcome } from "@/services/networks/graphql/admin/activityLog";

const KIND_STYLE: Record<ActivityLogActorKind, string> = {
  USER: "bg-secondary text-secondary-foreground border-border",
  PLATFORM_ADMIN: "bg-primary/20 text-primary border-primary/30",
  ORG_ADMIN: "bg-info/20 text-info border-info/30",
  ANONYMOUS: "bg-muted text-muted-foreground border-border",
};

export function ActorKindBadge({ kind, className }: { kind: ActivityLogActorKind; className?: string }) {
  const { t } = useTranslation();
  return (
    <Badge variant="outline" className={cn("text-xs", KIND_STYLE[kind] ?? KIND_STYLE.USER, className)}>
      {t(`activity.actorKind.${kind}`)}
    </Badge>
  );
}

export function OutcomeBadge({ outcome, className }: { outcome: ActivityLogOutcome; className?: string }) {
  const { t } = useTranslation();
  return (
    <Badge
      variant="outline"
      className={cn(
        "text-xs",
        outcome === "SUCCESS"
          ? "bg-success/20 text-success border-success/30"
          : "bg-destructive/20 text-destructive border-destructive/30",
        className,
      )}
    >
      {t(`activity.outcome.${outcome}`)}
    </Badge>
  );
}
