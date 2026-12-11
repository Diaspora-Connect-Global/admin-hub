import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/button";
import { PersonalDetailsCard } from "@/components/profile/PersonalDetailsCard";
import { PasswordCard } from "@/components/profile/PasswordCard";
import { TwoFactorCard } from "@/components/profile/TwoFactorCard";
import { getCurrentAdmin, type AdminProfile } from "@/services/networks/graphql/admin/accountSecurity";

/** The signed-in admin's own details and sign-in security. Open to every admin role. */
export default function Profile() {
  const { t } = useTranslation();
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [failed, setFailed] = useState(false);
  const mounted = useRef(true);
  const { hash } = useLocation();
  const twoFactorRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const p = await getCurrentAdmin();
      if (mounted.current) setProfile(p);
    } catch {
      if (mounted.current) setFailed(true);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  // Arriving from the two-step recommendation: bring the card into view once it has rendered.
  useEffect(() => {
    if (hash !== "#two-factor") return;
    const id = window.setTimeout(() => twoFactorRef.current?.scrollIntoView?.({ block: "center" }), 150);
    return () => window.clearTimeout(id);
  }, [hash]);

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-3xl">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">{t("adminSecurity.profile.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("adminSecurity.profile.subtitle")}</p>
        </div>

        {!profile && !failed && (
          <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            {t("adminSecurity.profile.loading")}
          </div>
        )}
        {failed && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {t("adminSecurity.profile.loadError")}
            </p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              {t("adminSecurity.profile.retry")}
            </Button>
          </div>
        )}
        {profile && <PersonalDetailsCard profile={profile} />}
        <PasswordCard />
        <div id="two-factor" ref={twoFactorRef} className="scroll-mt-24">
          <TwoFactorCard />
        </div>
      </div>
    </AdminLayout>
  );
}
