/**
 * Admin account security: sign-in second step, profile, password, two-factor, admin-only reset.
 *
 * Every function here either returns the data or throws {@link AdminSecurityError} carrying the
 * gateway's `extensions.code` (ADMIN_2FA_CODE_INVALID, RATE_LIMITED, ...). Apollo runs with
 * `errorPolicy: "all"`, so a refused mutation RESOLVES with an error instead of rejecting: that
 * is turned into a throw here, so no caller can show a success it did not get.
 *
 * Secrets (codes, passwords, the TOTP secret, the QR image) only travel through these calls;
 * nothing is stored or logged.
 */
import { gql } from "@apollo/client";
import { adminClient } from "./client";

export class AdminSecurityError extends Error {
  readonly code: string | undefined;
  constructor(message: string, code?: string) {
    super(message);
    this.name = "AdminSecurityError";
    this.code = code;
  }
}

type GqlErr = { message?: string; extensions?: { code?: unknown } };

function firstGraphQLError(err: unknown): GqlErr | undefined {
  const e = err as { errors?: GqlErr[]; graphQLErrors?: GqlErr[] } | undefined;
  return e?.errors?.[0] ?? e?.graphQLErrors?.[0];
}

/** Turns any Apollo failure shape (resolved `error`/`errors`, or a thrown error) into one error. */
export function toSecurityError(err: unknown): AdminSecurityError {
  if (err instanceof AdminSecurityError) return err;
  const first = firstGraphQLError(err);
  const code = typeof first?.extensions?.code === "string" ? first.extensions.code : undefined;
  const message = first?.message ?? (err as { message?: string } | undefined)?.message ?? "Request failed";
  return new AdminSecurityError(message, code);
}

async function mutate<T>(mutation: ReturnType<typeof gql>, variables?: Record<string, unknown>): Promise<T> {
  let result: { data?: T | null; error?: unknown; errors?: unknown };
  try {
    result = (await adminClient.mutate<T>({ mutation, variables })) as typeof result;
  } catch (e) {
    throw toSecurityError(e);
  }
  if (result.error) throw toSecurityError(result.error);
  const errors = result.errors as GqlErr[] | undefined;
  if (errors?.length) throw toSecurityError({ errors });
  if (!result.data) throw new AdminSecurityError("Empty response");
  return result.data;
}

async function query<T>(q: ReturnType<typeof gql>): Promise<T> {
  let result: { data?: T | null; error?: unknown; errors?: unknown };
  try {
    result = (await adminClient.query<T>({ query: q, fetchPolicy: "network-only" })) as typeof result;
  } catch (e) {
    throw toSecurityError(e);
  }
  if (result.error) throw toSecurityError(result.error);
  const errors = result.errors as GqlErr[] | undefined;
  if (errors?.length) throw toSecurityError({ errors });
  if (!result.data) throw new AdminSecurityError("Empty response");
  return result.data;
}

/* ---------------------------------------------------------------- sign-in second step */

export const ADMIN_LOGIN_RESPONSE_FIELDS = `
  success
  message
  error
  accessToken
  refreshToken
  requiresTwoFactor
  twoFactorMethod
  twoFactorToken
  twoFactorEmailMasked
  admin {
    id
    userId
    scopeType
    scopeId
    isActive
    role {
      id
      name
      scopeType
      permissions
      description
    }
  }
`;

export const COMPLETE_ADMIN_TWO_FACTOR_LOGIN = gql`
  mutation CompleteAdminTwoFactorLogin($twoFactorToken: String!, $code: String!) {
    completeAdminTwoFactorLogin(twoFactorToken: $twoFactorToken, code: $code) {
      ${ADMIN_LOGIN_RESPONSE_FIELDS}
    }
  }
`;

export const RESEND_ADMIN_TWO_FACTOR_LOGIN_CODE = gql`
  mutation ResendAdminTwoFactorLoginCode($twoFactorToken: String!) {
    resendAdminTwoFactorLoginCode(twoFactorToken: $twoFactorToken) {
      sent
      emailMasked
      retryAfterSeconds
    }
  }
`;

export interface AdminLoginPayload {
  success: boolean;
  message: string | null;
  error: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  requiresTwoFactor?: boolean | null;
  twoFactorMethod?: string | null;
  twoFactorToken?: string | null;
  twoFactorEmailMasked?: string | null;
  admin: {
    id: string;
    userId: string;
    scopeType: string;
    scopeId: string | null;
    isActive: boolean;
    role: {
      id: string;
      name: string;
      scopeType: string;
      permissions: string[];
      description: string | null;
    } | null;
  } | null;
}

export interface CodeSent {
  sent: boolean;
  emailMasked: string | null;
  retryAfterSeconds: number;
}

export async function completeAdminTwoFactorLogin(twoFactorToken: string, code: string): Promise<AdminLoginPayload> {
  const data = await mutate<{ completeAdminTwoFactorLogin: AdminLoginPayload }>(COMPLETE_ADMIN_TWO_FACTOR_LOGIN, {
    twoFactorToken,
    code,
  });
  return data.completeAdminTwoFactorLogin;
}

export async function resendAdminTwoFactorLoginCode(twoFactorToken: string): Promise<CodeSent> {
  const data = await mutate<{ resendAdminTwoFactorLoginCode: CodeSent }>(RESEND_ADMIN_TWO_FACTOR_LOGIN_CODE, {
    twoFactorToken,
  });
  return data.resendAdminTwoFactorLoginCode;
}

/* ---------------------------------------------------------------- forgot password */

export const REQUEST_ADMIN_PASSWORD_RESET = gql`
  mutation RequestAdminPasswordReset($email: String!) {
    requestAdminPasswordReset(email: $email)
  }
`;

export const RESET_ADMIN_PASSWORD = gql`
  mutation ResetAdminPassword($email: String!, $code: String!, $newPassword: String!) {
    resetAdminPassword(email: $email, code: $code, newPassword: $newPassword)
  }
`;

/** Always resolves true for any address (the gateway never says whether the account exists). */
export async function requestAdminPasswordReset(email: string): Promise<boolean> {
  const data = await mutate<{ requestAdminPasswordReset: boolean }>(REQUEST_ADMIN_PASSWORD_RESET, { email });
  return data.requestAdminPasswordReset === true;
}

export async function resetAdminPassword(input: { email: string; code: string; newPassword: string }): Promise<void> {
  const data = await mutate<{ resetAdminPassword: boolean }>(RESET_ADMIN_PASSWORD, input);
  if (data.resetAdminPassword !== true) throw new AdminSecurityError("Reset refused", "ADMIN_RESET_CODE_INVALID");
}

/* ---------------------------------------------------------------- profile */

export const GET_CURRENT_ADMIN = gql`
  query GetCurrentAdmin {
    getCurrentAdmin {
      firstName
      lastName
      email
      phone
      twoFactorEnabled
      twoFactorMethod
    }
  }
`;

export const UPDATE_ADMIN_PROFILE = gql`
  mutation UpdateAdminProfile($input: UpdateAdminProfileInput!) {
    updateAdminProfile(input: $input) {
      success
      message
    }
  }
`;

export const UPDATE_ADMIN_PASSWORD = gql`
  mutation UpdateAdminPassword($currentPassword: String!, $newPassword: String!) {
    updateAdminPassword(currentPassword: $currentPassword, newPassword: $newPassword) {
      success
      message
    }
  }
`;

export interface AdminProfile {
  firstName: string | null;
  lastName: string | null;
  email: string;
  phone: string | null;
  twoFactorEnabled: boolean;
  twoFactorMethod: string;
}

export interface CommonResult {
  success: boolean;
  message: string | null;
}

export async function getCurrentAdmin(): Promise<AdminProfile> {
  const data = await query<{ getCurrentAdmin: AdminProfile | null }>(GET_CURRENT_ADMIN);
  if (!data.getCurrentAdmin) throw new AdminSecurityError("Profile not found", "ADMIN_NOT_FOUND");
  return data.getCurrentAdmin;
}

export async function updateAdminProfile(input: {
  firstName: string;
  lastName: string;
  phone: string;
}): Promise<CommonResult> {
  const data = await mutate<{ updateAdminProfile: CommonResult }>(UPDATE_ADMIN_PROFILE, { input });
  return data.updateAdminProfile;
}

export async function updateAdminPassword(currentPassword: string, newPassword: string): Promise<CommonResult> {
  const data = await mutate<{ updateAdminPassword: CommonResult }>(UPDATE_ADMIN_PASSWORD, {
    currentPassword,
    newPassword,
  });
  return data.updateAdminPassword;
}

/* ---------------------------------------------------------------- two-factor management */

export const ADMIN_TWO_FACTOR_STATUS = gql`
  query AdminTwoFactorStatus {
    adminTwoFactorStatus {
      method
      totpSetupPending
    }
  }
`;

export const START_ADMIN_TOTP_SETUP = gql`
  mutation StartAdminTotpSetup {
    startAdminTotpSetup {
      secret
      otpauthUrl
      qrCodeDataUrl
    }
  }
`;

export const CONFIRM_ADMIN_TOTP_SETUP = gql`
  mutation ConfirmAdminTotpSetup($code: String!) {
    confirmAdminTotpSetup(code: $code) {
      method
      totpSetupPending
    }
  }
`;

export const SEND_ADMIN_TWO_FACTOR_EMAIL_CODE = gql`
  mutation SendAdminTwoFactorEmailCode($purpose: String!) {
    sendAdminTwoFactorEmailCode(purpose: $purpose) {
      sent
      emailMasked
      retryAfterSeconds
    }
  }
`;

export const CONFIRM_ADMIN_EMAIL_TWO_FACTOR = gql`
  mutation ConfirmAdminEmailTwoFactor($code: String!) {
    confirmAdminEmailTwoFactor(code: $code) {
      method
      totpSetupPending
    }
  }
`;

export const DISABLE_ADMIN_TWO_FACTOR = gql`
  mutation DisableAdminTwoFactor($currentPassword: String!, $code: String!) {
    disableAdminTwoFactor(currentPassword: $currentPassword, code: $code) {
      method
      totpSetupPending
    }
  }
`;

export const RESET_ADMIN_TWO_FACTOR = gql`
  mutation ResetAdminTwoFactor($adminId: ID!, $reason: String) {
    resetAdminTwoFactor(adminId: $adminId, reason: $reason) {
      method
      totpSetupPending
    }
  }
`;

export interface TwoFactorStatus {
  method: "NONE" | "EMAIL" | "TOTP" | string;
  totpSetupPending: boolean;
}

export interface TotpSetup {
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
}

export async function getAdminTwoFactorStatus(): Promise<TwoFactorStatus> {
  const data = await query<{ adminTwoFactorStatus: TwoFactorStatus }>(ADMIN_TWO_FACTOR_STATUS);
  return data.adminTwoFactorStatus;
}

export async function startAdminTotpSetup(): Promise<TotpSetup> {
  return (await mutate<{ startAdminTotpSetup: TotpSetup }>(START_ADMIN_TOTP_SETUP)).startAdminTotpSetup;
}

export async function confirmAdminTotpSetup(code: string): Promise<TwoFactorStatus> {
  return (await mutate<{ confirmAdminTotpSetup: TwoFactorStatus }>(CONFIRM_ADMIN_TOTP_SETUP, { code }))
    .confirmAdminTotpSetup;
}

export async function sendAdminTwoFactorEmailCode(purpose: "ENABLE" | "DISABLE"): Promise<CodeSent> {
  return (await mutate<{ sendAdminTwoFactorEmailCode: CodeSent }>(SEND_ADMIN_TWO_FACTOR_EMAIL_CODE, { purpose }))
    .sendAdminTwoFactorEmailCode;
}

export async function confirmAdminEmailTwoFactor(code: string): Promise<TwoFactorStatus> {
  return (await mutate<{ confirmAdminEmailTwoFactor: TwoFactorStatus }>(CONFIRM_ADMIN_EMAIL_TWO_FACTOR, { code }))
    .confirmAdminEmailTwoFactor;
}

export async function disableAdminTwoFactor(currentPassword: string, code: string): Promise<TwoFactorStatus> {
  return (
    await mutate<{ disableAdminTwoFactor: TwoFactorStatus }>(DISABLE_ADMIN_TWO_FACTOR, { currentPassword, code })
  ).disableAdminTwoFactor;
}

export async function resetAdminTwoFactor(adminId: string, reason?: string): Promise<TwoFactorStatus> {
  return (
    await mutate<{ resetAdminTwoFactor: TwoFactorStatus }>(RESET_ADMIN_TWO_FACTOR, {
      adminId,
      reason: reason?.trim() || null,
    })
  ).resetAdminTwoFactor;
}
