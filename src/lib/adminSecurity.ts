import type { TFunction } from "i18next";
import { toSecurityError } from "@/services/networks/graphql/admin/accountSecurity";

/** Codes the gateway can answer for the account-security operations (contract: admin-account-security). */
const KNOWN_CODES = new Set([
  "ADMIN_2FA_CODE_INVALID",
  "ADMIN_2FA_CODE_EXPIRED",
  "ADMIN_2FA_TOO_MANY_ATTEMPTS",
  "ADMIN_2FA_RESEND_COOLDOWN",
  "ADMIN_2FA_ALREADY_ENABLED",
  "ADMIN_2FA_NOT_ENABLED",
  "ADMIN_2FA_SETUP_NOT_STARTED",
  "ADMIN_2FA_UNAVAILABLE",
  "ADMIN_PASSWORD_INCORRECT",
  "ADMIN_PASSWORD_WEAK",
  "ADMIN_PROFILE_INVALID",
  "ADMIN_RESET_CODE_INVALID",
  "ADMIN_NOT_FOUND",
  "ADMIN_CANNOT_RESET_SELF",
  "ADMIN_ACCOUNT_LOCKED",
  "RATE_LIMITED",
  "UNAUTHENTICATED",
]);

export function errorCodeOf(err: unknown): string | undefined {
  return toSecurityError(err).code;
}

/** A translated, id-free sentence for any failure. Never shows the raw server message. */
export function securityErrorText(t: TFunction, err: unknown): string {
  const code = errorCodeOf(err);
  return code && KNOWN_CODES.has(code)
    ? t(`adminSecurity.errors.${code}`)
    : t("adminSecurity.errors.generic");
}

export const CODE_LENGTH = 6;

/** Keeps digits only, at most six (pasted codes often carry a space or dash). */
export function normaliseCode(value: string): string {
  return value.replace(/\D/g, "").slice(0, CODE_LENGTH);
}

export function isCompleteCode(value: string): boolean {
  return new RegExp(`^\\d{${CODE_LENGTH}}$`).test(value);
}

const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} '.\-]*$/u;
const PHONE_RE = /^\+[1-9]\d{6,14}$/;

/** A name is optional; when set: 1-60 characters, letters/marks, space, ' - . */
export function isValidName(value: string): boolean {
  const v = value.trim();
  return v === "" || (v.length <= 60 && NAME_RE.test(v));
}

/** Phone is optional; when set: E.164 (+, no spaces). Spaces and dashes typed by hand are tolerated. */
export function normalisePhone(value: string): string {
  return value.replace(/[\s\-()]/g, "");
}

export function isValidPhone(value: string): boolean {
  const v = normalisePhone(value);
  return v === "" || PHONE_RE.test(v);
}

export type TwoFactorMethod = "NONE" | "EMAIL" | "TOTP";

export function asMethod(value: string | null | undefined): TwoFactorMethod {
  return value === "EMAIL" || value === "TOTP" ? value : "NONE";
}

/**
 * "Reset two-factor" (lost phone) is for platform admins only (SYSTEM_ADMIN / SUPER_ADMIN, the
 * gateway's rule), never on your own account, and pointless when the target has it off.
 * An unknown method (older gateway) still offers it: the backend decides.
 */
export function canResetTwoFactor(input: {
  hasPlatformRole: boolean;
  target: { id: string; email: string; twoFactorMethod?: string | null };
  me: { adminId?: string | null; email?: string | null };
}): boolean {
  if (!input.hasPlatformRole) return false;
  const { target, me } = input;
  if (me.adminId && target.id === me.adminId) return false;
  if (me.email && target.email.trim().toLowerCase() === me.email.trim().toLowerCase()) return false;
  return target.twoFactorMethod == null || asMethod(target.twoFactorMethod) !== "NONE";
}
