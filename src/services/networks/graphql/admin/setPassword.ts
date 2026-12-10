import { requestAdminPasswordReset, resetAdminPassword } from "./accountSecurity";

/** Asks for a one-time reset code. Resolves for any address: the answer never says whether an admin uses it. */
export async function forgotPasswordRequest(email: string): Promise<void> {
  await requestAdminPasswordReset(email);
}

/** Consumes the code and sets the password. Throws an AdminSecurityError (with a `code`) when refused. */
export async function resetPasswordRequest(input: {
  email: string;
  resetCode: string;
  newPassword: string;
}): Promise<void> {
  await resetAdminPassword({ email: input.email, code: input.resetCode, newPassword: input.newPassword });
}
