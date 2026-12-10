import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ActivityLogList } from "@/components/activity/ActivityLogList";
import type { ActivityLogFilter } from "@/services/networks/graphql/admin/activityLog";

type Direction = "by" | "to";

/**
 * Activity tab on the user page: what this user did (`actorUserId`) or what was
 * done to them (`targetId`). The id only travels as a query variable. The tab
 * content mounts only while the tab is open, so nothing is fetched until then.
 */
export function UserActivityTab({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const [direction, setDirection] = useState<Direction>("by");
  const filter: ActivityLogFilter = direction === "by" ? { actorUserId: userId } : { targetId: userId };

  return (
    <TabsContent value="activity" className="space-y-4">
      <Card className="glass">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("users.detail.activity.title")}</CardTitle>
          <CardDescription>{t("users.detail.activity.description")}</CardDescription>
          <div className="flex flex-wrap gap-2 pt-2" role="group" aria-label={t("users.detail.activity.direction")}>
            {(["by", "to"] as const).map((d) => (
              <Button
                key={d}
                type="button"
                size="sm"
                variant={direction === d ? "secondary" : "outline"}
                aria-pressed={direction === d}
                onClick={() => setDirection(d)}
              >
                {t(`users.detail.activity.${d === "by" ? "doneBy" : "doneTo"}`)}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <ActivityLogList key={direction} filter={filter} />
        </CardContent>
      </Card>
    </TabsContent>
  );
}
