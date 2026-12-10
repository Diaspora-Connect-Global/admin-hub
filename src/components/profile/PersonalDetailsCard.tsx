import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { isValidName, isValidPhone, normalisePhone, securityErrorText } from "@/lib/adminSecurity";
import { updateAdminProfile, type AdminProfile } from "@/services/networks/graphql/admin/accountSecurity";

export function PersonalDetailsCard({ profile }: { profile: AdminProfile }) {
  const { t } = useTranslation();
  const [firstName, setFirstName] = useState(profile.firstName ?? "");
  const [lastName, setLastName] = useState(profile.lastName ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ name?: boolean; phone?: boolean }>({});

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const bad = {
      name: !isValidName(firstName) || !isValidName(lastName),
      phone: !isValidPhone(phone),
    };
    setFieldErrors(bad);
    if (bad.name || bad.phone) return;

    setBusy(true);
    try {
      const result = await updateAdminProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: normalisePhone(phone),
      });
      if (!result.success) {
        setError(t("adminSecurity.profile.saveFailed"));
        return;
      }
      toast({ title: t("adminSecurity.profile.saved") });
    } catch (err) {
      setError(securityErrorText(t, err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t("adminSecurity.profile.personalTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4 max-w-xl" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="pf-first">{t("adminSecurity.profile.firstName")}</Label>
              <Input
                id="pf-first"
                autoComplete="given-name"
                maxLength={60}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                aria-invalid={fieldErrors.name || undefined}
                disabled={busy}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pf-last">{t("adminSecurity.profile.lastName")}</Label>
              <Input
                id="pf-last"
                autoComplete="family-name"
                maxLength={60}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                aria-invalid={fieldErrors.name || undefined}
                disabled={busy}
              />
            </div>
          </div>
          {fieldErrors.name && (
            <p role="alert" className="text-sm text-destructive">
              {t("adminSecurity.profile.errName")}
            </p>
          )}
          <div className="space-y-2">
            <Label htmlFor="pf-phone">{t("adminSecurity.profile.phone")}</Label>
            <Input
              id="pf-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+233201234567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-describedby="pf-phone-hint"
              aria-invalid={fieldErrors.phone || undefined}
              disabled={busy}
            />
            <p id="pf-phone-hint" className="text-xs text-muted-foreground">
              {t("adminSecurity.profile.phoneHint")}
            </p>
            {fieldErrors.phone && (
              <p role="alert" className="text-sm text-destructive">
                {t("adminSecurity.profile.errPhone")}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="pf-email">{t("adminSecurity.profile.email")}</Label>
            <Input id="pf-email" type="email" value={profile.email} readOnly aria-describedby="pf-email-hint" />
            <p id="pf-email-hint" className="text-xs text-muted-foreground">
              {t("adminSecurity.profile.emailHint")}
            </p>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy}>
            {busy ? (
              <>
                <Loader2 aria-hidden="true" className="h-4 w-4 mr-2 animate-spin" />
                {t("adminSecurity.profile.saving")}
              </>
            ) : (
              t("adminSecurity.profile.save")
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
