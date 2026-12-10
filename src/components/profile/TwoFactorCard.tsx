import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Copy, KeyRound, Loader2, Mail, ShieldCheck, Smartphone } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CodeInput } from "@/components/auth/CodeInput";
import { toast } from "@/hooks/use-toast";
import { useCountdown } from "@/hooks/useCountdown";
import { asMethod, isCompleteCode, securityErrorText, type TwoFactorMethod } from "@/lib/adminSecurity";
import {
  confirmAdminEmailTwoFactor,
  confirmAdminTotpSetup,
  disableAdminTwoFactor,
  getAdminTwoFactorStatus,
  sendAdminTwoFactorEmailCode,
  startAdminTotpSetup,
  type TotpSetup,
  type TwoFactorStatus,
} from "@/services/networks/graphql/admin/accountSecurity";

type View = "idle" | "app" | "email" | "disable";

/** Only an inline PNG from our own gateway is ever put in an <img>. */
const QR_PREFIX = "data:image/png;base64,";
const RESEND_FALLBACK_SECONDS = 60;

export function TwoFactorCard() {
  const { t } = useTranslation();
  const [method, setMethod] = useState<TwoFactorMethod | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [view, setView] = useState<View>("idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Held in component state only: dropped on cancel, success or unmount, never stored.
  const [setup, setSetup] = useState<TotpSetup | null>(null);
  const [emailTarget, setEmailTarget] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [seconds, startCountdown] = useCountdown(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const loadStatus = useCallback(async () => {
    setLoadFailed(false);
    try {
      const status = await getAdminTwoFactorStatus();
      if (mounted.current) setMethod(asMethod(status.method));
    } catch {
      if (mounted.current) setLoadFailed(true);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const reset = () => {
    setView("idle");
    setError(null);
    setSetup(null);
    setEmailTarget(null);
    setEmailSent(false);
    setCode("");
    setPassword("");
  };

  /** Runs one request: busy flag, translated error, and a guard against an unmounted card. */
  const run = async (fn: () => Promise<void>): Promise<boolean> => {
    setError(null);
    setBusy(true);
    try {
      await fn();
      return true;
    } catch (err) {
      if (mounted.current) setError(securityErrorText(t, err));
      return false;
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const finish = (status: TwoFactorStatus, expected: TwoFactorMethod, doneKey: string) => {
    // A reply that does not show the method we asked for is not a success.
    if (asMethod(status.method) !== expected) {
      setError(t("adminSecurity.errors.generic"));
      return;
    }
    setMethod(expected);
    reset();
    toast({ title: t(doneKey) });
  };

  /* ---- authenticator app ---- */
  const beginApp = () =>
    run(async () => {
      const started = await startAdminTotpSetup();
      if (!started.qrCodeDataUrl.startsWith(QR_PREFIX)) throw new Error("bad QR");
      setSetup(started);
      setCode("");
      setView("app");
    });

  const confirmApp = (e: FormEvent) => {
    e.preventDefault();
    if (!isCompleteCode(code)) return;
    void run(async () => finish(await confirmAdminTotpSetup(code), "TOTP", "adminSecurity.twoFactor.enabledApp"));
  };

  const copySecret = async () => {
    try {
      await navigator.clipboard.writeText(setup?.secret ?? "");
      toast({ title: t("adminSecurity.twoFactor.copied") });
    } catch {
      toast({ title: t("adminSecurity.twoFactor.copyFailed"), variant: "destructive" });
    }
  };

  /* ---- email codes ---- */
  const sendEmailCode = async (purpose: "ENABLE" | "DISABLE") => {
    const ok = await run(async () => {
      const sent = await sendAdminTwoFactorEmailCode(purpose);
      setEmailTarget(sent.emailMasked);
      setEmailSent(true);
      startCountdown(sent.retryAfterSeconds > 0 ? sent.retryAfterSeconds : RESEND_FALLBACK_SECONDS);
    });
    if (ok && mounted.current && purpose === "ENABLE") {
      setCode("");
      setView("email");
    }
  };

  const confirmEmail = (e: FormEvent) => {
    e.preventDefault();
    if (!isCompleteCode(code)) return;
    void run(async () => finish(await confirmAdminEmailTwoFactor(code), "EMAIL", "adminSecurity.twoFactor.enabledEmail"));
  };

  /* ---- turn off ---- */
  const submitDisable = (e: FormEvent) => {
    e.preventDefault();
    if (!password || !isCompleteCode(code)) return;
    void run(async () => finish(await disableAdminTwoFactor(password, code), "NONE", "adminSecurity.twoFactor.disabled"));
  };

  const statusBadge =
    method === null ? null : method === "NONE" ? (
      <StatusBadge variant="inactive">{t("adminSecurity.twoFactor.statusOff")}</StatusBadge>
    ) : (
      <StatusBadge variant="active">
        {method === "TOTP" ? t("adminSecurity.twoFactor.statusTotp") : t("adminSecurity.twoFactor.statusEmail")}
      </StatusBadge>
    );

  const errorLine = error && (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );

  const resendLabel = seconds > 0 ? t("adminSecurity.login.resendIn", { seconds }) : t("adminSecurity.login.resend");

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-lg flex items-center gap-2">
            <ShieldCheck aria-hidden="true" className="h-5 w-5" />
            {t("adminSecurity.twoFactor.title")}
          </CardTitle>
          {statusBadge}
        </div>
        <CardDescription>{t("adminSecurity.twoFactor.intro")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {method === null && !loadFailed && (
          <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            {t("adminSecurity.profile.loading")}
          </div>
        )}
        {loadFailed && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {t("adminSecurity.twoFactor.loadError")}
            </p>
            <Button variant="outline" size="sm" onClick={() => void loadStatus()}>
              {t("adminSecurity.profile.retry")}
            </Button>
          </div>
        )}

        {/* Choices */}
        {method !== null && view === "idle" && (
          <div className="space-y-4">
            {method !== "TOTP" && (
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-border p-4 space-y-2">
                  <h3 className="font-medium flex items-center gap-2">
                    <Smartphone aria-hidden="true" className="h-4 w-4" />
                    {t("adminSecurity.twoFactor.optionAppTitle")}
                  </h3>
                  <p className="text-sm text-muted-foreground">{t("adminSecurity.twoFactor.optionAppBody")}</p>
                  <Button onClick={() => void beginApp()} disabled={busy}>
                    {method === "EMAIL" ? t("adminSecurity.twoFactor.switchToApp") : t("adminSecurity.twoFactor.setUpApp")}
                  </Button>
                </div>
                {method === "NONE" && (
                  <div className="rounded-lg border border-border p-4 space-y-2">
                    <h3 className="font-medium flex items-center gap-2">
                      <Mail aria-hidden="true" className="h-4 w-4" />
                      {t("adminSecurity.twoFactor.optionEmailTitle")}
                    </h3>
                    <p className="text-sm text-muted-foreground">{t("adminSecurity.twoFactor.optionEmailBody")}</p>
                    <Button variant="outline" onClick={() => void sendEmailCode("ENABLE")} disabled={busy}>
                      {t("adminSecurity.twoFactor.setUpEmail")}
                    </Button>
                  </div>
                )}
              </div>
            )}
            {method === "EMAIL" && (
              <p className="text-sm text-muted-foreground">{t("adminSecurity.twoFactor.emailOnNote")}</p>
            )}
            {method === "TOTP" && (
              <p className="text-sm text-muted-foreground">{t("adminSecurity.twoFactor.appOnNote")}</p>
            )}
            {errorLine}
            {method !== "NONE" && (
              <Button
                variant="outline"
                onClick={() => {
                  reset();
                  setView("disable");
                }}
                disabled={busy}
              >
                {t("adminSecurity.twoFactor.turnOff")}
              </Button>
            )}
          </div>
        )}

        {/* Authenticator app set-up */}
        {view === "app" && setup && (
          <form onSubmit={confirmApp} className="space-y-4 max-w-md" noValidate>
            <p className="text-sm">{t("adminSecurity.twoFactor.scan")}</p>
            <img
              src={setup.qrCodeDataUrl}
              alt={t("adminSecurity.twoFactor.qrAlt")}
              className="h-44 w-44 rounded-md border border-border bg-white p-2"
            />
            <div className="space-y-2">
              <Label htmlFor="tf-secret">{t("adminSecurity.twoFactor.manual")}</Label>
              <div className="flex gap-2">
                <Input id="tf-secret" readOnly value={setup.secret} className="font-mono text-sm" />
                <Button type="button" variant="outline" onClick={() => void copySecret()}>
                  <Copy aria-hidden="true" className="h-4 w-4 mr-2" />
                  {t("adminSecurity.twoFactor.copy")}
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="tf-code">{t("adminSecurity.twoFactor.enterAppCode")}</Label>
              <CodeInput id="tf-code" value={code} onChange={setCode} disabled={busy} autoFocus />
            </div>
            {errorLine}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy || !isCompleteCode(code)}>
                {t("adminSecurity.twoFactor.confirm")}
              </Button>
              <Button type="button" variant="ghost" onClick={reset} disabled={busy}>
                {t("adminSecurity.twoFactor.cancel")}
              </Button>
            </div>
          </form>
        )}

        {/* Email codes set-up */}
        {view === "email" && (
          <form onSubmit={confirmEmail} className="space-y-4 max-w-md" noValidate>
            <p className="text-sm" role="status">
              {emailTarget
                ? t("adminSecurity.twoFactor.emailSent", { email: emailTarget })
                : t("adminSecurity.twoFactor.emailSentNoMask")}
            </p>
            <div className="space-y-2">
              <Label htmlFor="tf-email-code">{t("adminSecurity.codeLabel")}</Label>
              <CodeInput id="tf-email-code" value={code} onChange={setCode} disabled={busy} autoFocus />
            </div>
            {errorLine}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={busy || !isCompleteCode(code)}>
                {t("adminSecurity.twoFactor.confirm")}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void sendEmailCode("ENABLE")}
                disabled={busy || seconds > 0}
              >
                {resendLabel}
              </Button>
              <Button type="button" variant="ghost" onClick={reset} disabled={busy}>
                {t("adminSecurity.twoFactor.cancel")}
              </Button>
            </div>
          </form>
        )}

        {/* Turn off */}
        {view === "disable" && method && method !== "NONE" && (
          <form onSubmit={submitDisable} className="space-y-4 max-w-md" noValidate>
            <h3 className="font-medium flex items-center gap-2">
              <KeyRound aria-hidden="true" className="h-4 w-4" />
              {t("adminSecurity.twoFactor.disableTitle")}
            </h3>
            <p className="text-sm text-muted-foreground">{t("adminSecurity.twoFactor.disableBody")}</p>
            <div className="space-y-2">
              <Label htmlFor="tf-password">{t("adminSecurity.profile.currentPassword")}</Label>
              <Input
                id="tf-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
              />
            </div>
            {method === "EMAIL" && (
              <div className="space-y-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void sendEmailCode("DISABLE")}
                  disabled={busy || seconds > 0}
                >
                  {seconds > 0
                    ? t("adminSecurity.login.resendIn", { seconds })
                    : emailSent
                      ? t("adminSecurity.login.resend")
                      : t("adminSecurity.twoFactor.sendCode")}
                </Button>
                {emailSent && (
                  <p role="status" className="text-sm text-muted-foreground">
                    {emailTarget
                      ? t("adminSecurity.twoFactor.emailSentShort", { email: emailTarget })
                      : t("adminSecurity.twoFactor.emailSentNoMask")}
                  </p>
                )}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="tf-disable-code">
                {method === "TOTP"
                  ? t("adminSecurity.twoFactor.codeTotp")
                  : t("adminSecurity.twoFactor.codeEmail")}
              </Label>
              <CodeInput id="tf-disable-code" value={code} onChange={setCode} disabled={busy} />
            </div>
            {errorLine}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="destructive" disabled={busy || !password || !isCompleteCode(code)}>
                {t("adminSecurity.twoFactor.turnOff")}
              </Button>
              <Button type="button" variant="ghost" onClick={reset} disabled={busy}>
                {t("adminSecurity.twoFactor.cancel")}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
