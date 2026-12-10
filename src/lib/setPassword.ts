/**
 * Logic for the public "set your password" / forgot-password page.
 *
 * Admin accounts have their OWN reset (not the shared user reset, which tries a user account
 * first and so reset the wrong password for admins who also have a user account):
 * `requestAdminPasswordReset(email)` always succeeds, whether or not an admin uses the address,
 * and `resetAdminPassword(email, code, newPassword)` refuses with an `extensions.code`.
 *
 * Kept free of React and of any GraphQL client so it can be unit-tested; the page injects
 * the two requests.
 */

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Same character class auth-service accepts as a "special character".
const SPECIAL_RE = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/;

export type SetPasswordErrorKey =
  | "errEmail"
  | "errCode"
  | "errTooShort"
  | "errTooLong"
  | "errUpper"
  | "errLower"
  | "errNumber"
  | "errSpecial"
  | "errMismatch"
  | "errInvalidCode"
  | "errWeak"
  | "errGeneric"
  | "errSend"
  | "errRateLimited";

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

/** Mirrors auth-service's password strength rule (length 12-128, upper, lower, digit, symbol). */
export function passwordIssue(password: string): SetPasswordErrorKey | null {
  if (password.length < PASSWORD_MIN_LENGTH) return "errTooShort";
  if (password.length > PASSWORD_MAX_LENGTH) return "errTooLong";
  if (!/[A-Z]/.test(password)) return "errUpper";
  if (!/[a-z]/.test(password)) return "errLower";
  if (!/[0-9]/.test(password)) return "errNumber";
  if (!SPECIAL_RE.test(password)) return "errSpecial";
  return null;
}

export interface SetPasswordParams {
  email: string;
  code: string;
}

/** Optional prefill from the link (`?email=` and `?code=`); never trusted beyond prefilling. */
export function readSetPasswordParams(search: string): SetPasswordParams {
  const params = new URLSearchParams(search);
  const clean = (v: string | null, max: number) => (v ?? "").trim().slice(0, max);
  return { email: clean(params.get("email"), 254), code: clean(params.get("code"), 32) };
}

function codeOf(err: unknown): string | undefined {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : undefined;
}

export function classifyFailure(err: unknown): SetPasswordErrorKey {
  switch (codeOf(err)) {
    case "ADMIN_RESET_CODE_INVALID":
      return "errInvalidCode";
    case "ADMIN_PASSWORD_WEAK":
      return "errWeak";
    case "RATE_LIMITED":
      return "errRateLimited";
    default:
      return "errGeneric";
  }
}

export interface SetPasswordApi {
  /** Resolves when the request went through (it never says whether the address is an admin). */
  forgotPassword: (email: string) => Promise<void>;
  /** Resolves on success; throws (with a `code`) when the code or password is refused. */
  resetPassword: (input: { email: string; resetCode: string; newPassword: string }) => Promise<void>;
}

export type SetPasswordOutcome = { ok: true } | { ok: false; error: SetPasswordErrorKey };

export async function requestCode(email: string, api: SetPasswordApi): Promise<SetPasswordOutcome> {
  if (!isValidEmail(email)) return { ok: false, error: "errEmail" };
  try {
    await api.forgotPassword(email.trim());
    return { ok: true };
  } catch (err) {
    return { ok: false, error: codeOf(err) === "RATE_LIMITED" ? "errRateLimited" : "errSend" };
  }
}

export async function submitNewPassword(
  input: { email: string; code: string; password: string; confirm: string },
  api: SetPasswordApi,
): Promise<SetPasswordOutcome> {
  if (!isValidEmail(input.email)) return { ok: false, error: "errEmail" };
  if (!input.code.trim()) return { ok: false, error: "errCode" };
  const issue = passwordIssue(input.password);
  if (issue) return { ok: false, error: issue };
  if (input.password !== input.confirm) return { ok: false, error: "errMismatch" };
  try {
    await api.resetPassword({
      email: input.email.trim(),
      resetCode: input.code.trim(),
      newPassword: input.password,
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: classifyFailure(err) };
  }
}

/** Where the sign-in page's "Forgot password?" goes: the real one-time-code flow. The typed
 *  email travels in router state, never in the URL (URLs are logged). */
export const FORGOT_PASSWORD_PATH = "/set-password";

export function forgotPasswordNavigation(email: string): { to: string; state: { email: string } } {
  return { to: FORGOT_PASSWORD_PATH, state: { email: email.trim().slice(0, 254) } };
}

/** Reads the email handed over by {@link forgotPasswordNavigation}; anything else is ignored. */
export function emailFromNavState(state: unknown): string {
  const email = (state as { email?: unknown } | null)?.email;
  return typeof email === "string" ? email.trim().slice(0, 254) : "";
}
