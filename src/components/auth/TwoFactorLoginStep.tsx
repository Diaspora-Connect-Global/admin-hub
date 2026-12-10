import { useRef, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { CodeInput } from "@/components/auth/CodeInput";
import { useCountdown } from "@/hooks/useCountdown";
import { errorCodeOf, isCompleteCode, securityErrorText } from "@/lib/adminSecurity";
import { resendAdminTwoFactorLoginCode } from "@/services/networks/graphql/admin/accountSecurity";
import type { TwoFactorChallenge } from "@/services/networks/graphql/admin";

/** Error codes that end the challenge: the only way on is to sign in with the password again. */
export const CHALLENGE_ENDED_CODES = new Set(["ADMIN_2FA_CODE_EXPIRED", "ADMIN_2FA_TOO_MANY_ATTEMPTS"]);

/** The first code was sent when the password was accepted; the server's cooldown is 60 s. */
const FIRST_SEND_COOLDOWN_SECONDS = 60;
/** Used when the server refuses a resend with a cooldown but does not say how long is left. */
const COOLDOWN_FALLBACK_SECONDS = 30;

interface Props {
  challenge: TwoFactorChallenge;
  /** Resolves with an error code when the code was refused, or null when signed in. */
  onSubmit: (code: string) => Promise<{ code?: string } | null>;
  /** The challenge is over (expired / too many attempts / user went back). */
  onExit: (reason: "back" | "expired" | "tooMany") => void;
}

export function TwoFactorLoginStep({ challenge, onSubmit, onExit }: Props) {
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [emailMasked, setEmailMasked] = useState(challenge.emailMasked);
  const [seconds, startCountdown] = useCountdown(challenge.method === "EMAIL" ? FIRST_SEND_COOLDOWN_SECONDS : 0);
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isCompleteCode(code) || busy) return;
    setError(null);
    setInfo(null);
    setBusy(true);
    const failure = await onSubmit(code);
    setBusy(false);
    if (!failure) return;
    if (failure.code === "ADMIN_2FA_CODE_EXPIRED") return onExit("expired");
    if (failure.code === "ADMIN_2FA_TOO_MANY_ATTEMPTS") return onExit("tooMany");
    setError(failure.code && failure.code in ERROR_KEYS ? t(ERROR_KEYS[failure.code]) : t("adminSecurity.errors.generic"));
    setCode("");
    inputRef.current?.focus();
  };

  const resend = async () => {
    if (seconds > 0 || busy) return;
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const sent = await resendAdminTwoFactorLoginCode(challenge.token);
      setEmailMasked(sent.emailMasked ?? emailMasked);
      startCountdown(sent.retryAfterSeconds > 0 ? sent.retryAfterSeconds : FIRST_SEND_COOLDOWN_SECONDS);
      setInfo(t("adminSecurity.login.resent"));
    } catch (err) {
      const errCode = errorCodeOf(err);
      if (errCode && CHALLENGE_ENDED_CODES.has(errCode)) {
        onExit(errCode === "ADMIN_2FA_CODE_EXPIRED" ? "expired" : "tooMany");
        return;
      }
      if (errCode === "ADMIN_2FA_RESEND_COOLDOWN") startCountdown(COOLDOWN_FALLBACK_SECONDS);
      setError(securityErrorText(t, err));
    } finally {
      setBusy(false);
    }
  };

  const isEmail = challenge.method === "EMAIL";

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <p id="2fa-prompt" className="text-sm text-muted-foreground">
        {isEmail
          ? t("adminSecurity.login.emailPrompt", { email: emailMasked ?? "" })
          : t("adminSecurity.login.totpPrompt")}
      </p>
      <div className="space-y-2">
        <Label htmlFor="2fa-code">{t("adminSecurity.codeLabel")}</Label>
        <CodeInput
          id="2fa-code"
          ref={inputRef}
          value={code}
          onChange={setCode}
          disabled={busy}
          autoFocus
          aria-describedby={error ? "2fa-error 2fa-prompt" : "2fa-prompt"}
          aria-invalid={!!error}
        />
      </div>
      {error && (
        <p id="2fa-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {info && (
        <p role="status" className="text-sm text-muted-foreground">
          {info}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={busy || !isCompleteCode(code)}>
        {busy ? (
          <>
            <Loader2 aria-hidden="true" className="h-4 w-4 mr-2 animate-spin" />
            {t("adminSecurity.login.verifying")}
          </>
        ) : (
          t("adminSecurity.login.verify")
        )}
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {isEmail ? (
          <button
            type="button"
            onClick={() => void resend()}
            disabled={seconds > 0 || busy}
            className="text-sm text-primary hover:underline disabled:opacity-50 disabled:no-underline"
          >
            {seconds > 0 ? t("adminSecurity.login.resendIn", { seconds }) : t("adminSecurity.login.resend")}
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => onExit("back")}
          disabled={busy}
          className="text-sm text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          {t("adminSecurity.login.back")}
        </button>
      </div>
    </form>
  );
}

const ERROR_KEYS: Record<string, string> = {
  ADMIN_2FA_CODE_INVALID: "adminSecurity.errors.ADMIN_2FA_CODE_INVALID",
  ADMIN_2FA_RESEND_COOLDOWN: "adminSecurity.errors.ADMIN_2FA_RESEND_COOLDOWN",
  ADMIN_2FA_UNAVAILABLE: "adminSecurity.errors.ADMIN_2FA_UNAVAILABLE",
  RATE_LIMITED: "adminSecurity.errors.RATE_LIMITED",
};
