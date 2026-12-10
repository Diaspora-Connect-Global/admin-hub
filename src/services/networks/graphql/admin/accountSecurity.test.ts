import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({ mutate: vi.fn(), query: vi.fn() }));
vi.mock("./client", () => ({ adminClient: { mutate: mocks.mutate, query: mocks.query } }));

import {
  AdminSecurityError,
  completeAdminTwoFactorLogin,
  getCurrentAdmin,
  updateAdminProfile,
  disableAdminTwoFactor,
  resetAdminTwoFactor,
} from "./accountSecurity";

/** Apollo v4 under errorPolicy "all": a refused call RESOLVES with a CombinedGraphQLErrors-like `error`. */
const resolvedRefusal = (code: string) => ({
  data: null as null,
  error: { message: "refused", errors: [{ message: "refused", extensions: { code } }] },
});

describe("accountSecurity", () => {
  beforeEach(() => vi.clearAllMocks());

  it("turns a resolved-with-error mutation into a thrown AdminSecurityError carrying the code", async () => {
    mocks.mutate.mockResolvedValue(resolvedRefusal("ADMIN_2FA_CODE_INVALID"));
    await expect(completeAdminTwoFactorLogin("t", "123456")).rejects.toMatchObject({
      name: "AdminSecurityError",
      code: "ADMIN_2FA_CODE_INVALID",
    });
  });

  it("also handles the v3-style top-level errors array and thrown errors", async () => {
    mocks.mutate.mockResolvedValueOnce({ data: null, errors: [{ message: "x", extensions: { code: "RATE_LIMITED" } }] });
    await expect(updateAdminProfile({ firstName: "A", lastName: "B", phone: "" })).rejects.toMatchObject({ code: "RATE_LIMITED" });
    mocks.mutate.mockRejectedValueOnce({ graphQLErrors: [{ message: "x", extensions: { code: "ADMIN_PASSWORD_INCORRECT" } }] });
    await expect(disableAdminTwoFactor("pw", "123456")).rejects.toMatchObject({ code: "ADMIN_PASSWORD_INCORRECT" });
    mocks.mutate.mockRejectedValueOnce(new Error("network down"));
    await expect(disableAdminTwoFactor("pw", "123456")).rejects.toBeInstanceOf(AdminSecurityError);
  });

  it("returns the payload on success and sends the documented variables", async () => {
    mocks.mutate.mockResolvedValue({ data: { resetAdminTwoFactor: { method: "NONE", totpSetupPending: false } } });
    await expect(resetAdminTwoFactor("admin-1", "  lost phone ")).resolves.toEqual({ method: "NONE", totpSetupPending: false });
    expect(mocks.mutate.mock.calls[0][0].variables).toEqual({ adminId: "admin-1", reason: "lost phone" });
  });

  it("queries with network-only and fails on an error result", async () => {
    mocks.query.mockResolvedValue(resolvedRefusal("UNAUTHENTICATED"));
    await expect(getCurrentAdmin()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(mocks.query.mock.calls[0][0].fetchPolicy).toBe("network-only");
  });

  it("treats an empty reply as a failure, never a success", async () => {
    mocks.mutate.mockResolvedValue({ data: null });
    await expect(completeAdminTwoFactorLogin("t", "123456")).rejects.toBeInstanceOf(AdminSecurityError);
  });
});
