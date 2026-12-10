import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAdminAuth } from "@/hooks/auth/useAdminAuth";
import { PASSWORD_MAX_LENGTH, passwordIssue } from "@/lib/setPassword";
import { securityErrorText } from "@/lib/adminSecurity";
import { updateAdminPassword } from "@/services/networks/graphql/admin/accountSecurity";

export function PasswordCard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { logout } = useAdminAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!current) return setError(t("adminSecurity.profile.errCurrentPassword"));
    const issue = passwordIssue(next);
    if (issue) return setError(t(`setPassword.${issue}`));
    if (next !== confirm) return setError(t("setPassword.errMismatch"));

    setBusy(true);
    try {
      const result = await updateAdminPassword(current, next);
      if (!result.success) {
        setError(t("adminSecurity.profile.passwordFailed"));
        return;
      }
      // The old password and every session end here: sign in again with the new one.
      logout();
      navigate("/login?passwordSet=1", { replace: true });
    } catch (err) {
      setError(securityErrorText(t, err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t("adminSecurity.profile.passwordTitle")}</CardTitle>
        <CardDescription>{t("adminSecurity.profile.passwordIntro")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4 max-w-xl" noValidate>
          <div className="space-y-2">
            <Label htmlFor="pw-current">{t("adminSecurity.profile.currentPassword")}</Label>
            <Input
              id="pw-current"
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              maxLength={PASSWORD_MAX_LENGTH + 1}
              disabled={busy}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pw-new">{t("setPassword.newPassword")}</Label>
            <Input
              id="pw-new"
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              maxLength={PASSWORD_MAX_LENGTH + 1}
              aria-describedby="pw-rules"
              disabled={busy}
            />
            <p id="pw-rules" className="text-xs text-muted-foreground">
              {t("setPassword.rules")}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pw-confirm">{t("setPassword.confirmPassword")}</Label>
            <Input
              id="pw-confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              maxLength={PASSWORD_MAX_LENGTH + 1}
              disabled={busy}
            />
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
                {t("adminSecurity.profile.changing")}
              </>
            ) : (
              t("adminSecurity.profile.changePassword")
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
