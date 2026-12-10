/**
 * Admin login via adminLogin GraphQL mutation.
 * Returns accessToken (use as Bearer), refreshToken, and admin info.
 */

import { adminClient } from "./client";
import { ADMIN_LOGIN, LOGOUT } from "./operations";
import { exchangeRefreshTokenForSession } from "./refreshAccessToken";
import { completeAdminTwoFactorLogin, toSecurityError, type AdminLoginPayload } from "./accountSecurity";
import { getAccessToken, clearSession } from "@/stores/session";
import { decodeJwt } from "@/lib/jwt";
import { logger } from "@/lib/logger";

const log = logger.child("AdminAuth");

function logTokenRoleDiagnostics(accessToken: string, admin: AdminUserInfo | null) {
  const payload = decodeJwt(accessToken);
  if (!payload || !admin) return;

  const tokenRoles = Array.isArray(payload.roles)
    ? payload.roles.filter((role): role is string => typeof role === "string")
    : typeof payload.role === "string"
      ? [payload.role]
      : [];

  const adminRoleName = admin.role?.name;
  const tokenScopeType = typeof payload.scopeType === "string"
    ? payload.scopeType
    : typeof payload.scope === "string"
      ? payload.scope
      : undefined;

  const hasRoleMismatch = !!adminRoleName && tokenRoles.length > 0 && !tokenRoles.includes(adminRoleName);
  const hasScopeMismatch = !!admin.scopeType && !!tokenScopeType && tokenScopeType !== admin.scopeType;

  if (hasRoleMismatch || hasScopeMismatch) {
    log.warn("Admin login role/token mismatch detected", {
      adminRole: adminRoleName ?? "",
      adminScopeType: admin.scopeType,
      tokenRoles: tokenRoles.join(","),
      tokenScopeType: tokenScopeType ?? "",
    });
  }
}

interface LogoutMutationData {
  logout: {
    success: boolean;
    message: string;
  };
}

export interface AdminRoleInfo {
  id: string;
  name: string;
  scopeType: string;
  permissions: string[];
  description?: string | null;
}

export interface AdminUserInfo {
  id: string;
  userId: string;
  scopeType: string;
  scopeId: string | null;
  isActive: boolean;
  role: AdminRoleInfo | null;
}

export interface LoginResponse {
  /** Use as Authorization: Bearer <accessToken> (expires ~15 min). */
  accessToken: string;
  /** Use for token refresh (expires ~8 hours). */
  refreshToken: string | null;
  email: string;
  admin: AdminUserInfo | null;
}

export interface LoginError {
  code?: string;
  message: string;
}

/** The password was right and this admin has a second step: no tokens yet, only a challenge. */
export interface TwoFactorChallenge {
  method: "EMAIL" | "TOTP";
  /** Opaque, single-use, short-lived: held in component state only, never stored. */
  token: string;
  emailMasked: string | null;
}

export type LoginResult =
  | { ok: true; data: LoginResponse; twoFactor?: undefined }
  | { ok: true; twoFactor: TwoFactorChallenge; data?: undefined }
  | { ok: false; error: LoginError };

function toLoginResult(data: AdminLoginPayload, email: string): LoginResult {
  if (data.requiresTwoFactor && data.twoFactorToken) {
    return {
      ok: true,
      twoFactor: {
        method: data.twoFactorMethod === "TOTP" ? "TOTP" : "EMAIL",
        token: data.twoFactorToken,
        emailMasked: data.twoFactorEmailMasked ?? null,
      },
    };
  }
  if (!data.success || !data.accessToken) {
    const message = data.error ?? data.message ?? "Login failed";
    return { ok: false, error: { code: "LOGIN_FAILED", message } };
  }

  logTokenRoleDiagnostics(data.accessToken, data.admin ?? null);

  return {
    ok: true,
    data: {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken ?? null,
      email,
      admin: data.admin ?? null,
    },
  };
}

export async function login(email: string, password: string): Promise<LoginResult> {
  try {
    const result = await adminClient.mutate<{ adminLogin: AdminLoginPayload }>({
      mutation: ADMIN_LOGIN,
      variables: { input: { email, password } },
    });

    const data = result.data?.adminLogin;
    const gqlErrors = (result as { errors?: Array<{ message: string; extensions?: { code?: string } }> }).errors;
    if (!data) {
      const first = gqlErrors?.[0];
      const msg = first?.message ?? result.error?.message ?? "Login failed";
      return { ok: false, error: { code: first?.extensions?.code ?? "LOGIN_FAILED", message: msg } };
    }

    return toLoginResult(data, email);
  } catch (e) {
    const err = e as { graphQLErrors?: Array<{ message: string }>; message?: string };
    const message = err.graphQLErrors?.[0]?.message ?? err.message ?? "Network error";
    return { ok: false, error: { code: "LOGIN_FAILED", message } };
  }
}

/**
 * Second sign-in step. Success is exactly a normal sign-in; a refusal carries the gateway's
 * `extensions.code` (ADMIN_2FA_CODE_INVALID, ADMIN_2FA_CODE_EXPIRED, ...) in `error.code`.
 */
export async function completeTwoFactorLogin(
  email: string,
  twoFactorToken: string,
  code: string,
): Promise<LoginResult> {
  try {
    const payload = await completeAdminTwoFactorLogin(twoFactorToken, code);
    const r = toLoginResult(payload, email);
    // A second challenge here would loop forever; treat anything but tokens as a failure.
    if (r.ok && !r.data) return { ok: false, error: { code: "LOGIN_FAILED", message: "Login failed" } };
    return r;
  } catch (e) {
    const err = toSecurityError(e);
    return { ok: false, error: { code: err.code ?? "LOGIN_FAILED", message: err.message } };
  }
}

/**
 * Refresh session when the access token expires (fetch-based; safe from Apollo link cycles).
 */
export async function refreshSession(): Promise<
  { ok: true; data: { accessToken: string; refreshToken: string } } | { ok: false; error: LoginError }
> {
  const result = await exchangeRefreshTokenForSession();
  if (result.ok) return result;
  // `result` is narrowed to the failure variant here; RefreshError and LoginError
  // are structurally identical, so the error object maps directly.
  return result;
}

/**
 * Logout and invalidate session
 */
export async function logout(): Promise<{ ok: boolean; error?: LoginError }> {
  try {
    const accessToken = getAccessToken();
    if (accessToken) {
      await adminClient.mutate<LogoutMutationData>({
        mutation: LOGOUT,
        variables: {
          sessionId: accessToken,
          logoutAll: false,
        },
      });
    }
    clearSession();
    return { ok: true };
  } catch (e) {
    // Still clear local session even if server call fails
    clearSession();
    const err = e as { message?: string };
    return { ok: false, error: { code: "LOGOUT_FAILED", message: err.message ?? "Logout failed" } };
  }
}

