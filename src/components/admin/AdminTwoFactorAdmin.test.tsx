import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "@/i18n";
import { canResetTwoFactor } from "@/lib/adminSecurity";
import { TwoFactorBadge } from "./TwoFactorBadge";
import { ResetTwoFactorDialog } from "./ResetTwoFactorDialog";
import { AdminSecurityError } from "@/services/networks/graphql/admin/accountSecurity";

const mocks = vi.hoisted(() => ({ reset: vi.fn(), toast: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }), toast: mocks.toast }));
vi.mock("@/services/networks/graphql/admin/accountSecurity", async (orig) => ({
  ...(await orig<typeof import("@/services/networks/graphql/admin/accountSecurity")>()),
  resetAdminTwoFactor: mocks.reset,
}));

const ME = { adminId: "me-id", email: "me@example.org" };
const other = { id: "other-id", email: "ama@example.org", twoFactorMethod: "TOTP" };

describe("canResetTwoFactor", () => {
  it("is offered to platform admins only", () => {
    expect(canResetTwoFactor({ hasPlatformRole: true, target: other, me: ME })).toBe(true);
    expect(canResetTwoFactor({ hasPlatformRole: false, target: other, me: ME })).toBe(false);
  });
  it("is never offered on your own row (by id or by email, any case)", () => {
    expect(canResetTwoFactor({ hasPlatformRole: true, target: { ...other, id: "me-id" }, me: ME })).toBe(false);
    expect(canResetTwoFactor({ hasPlatformRole: true, target: { ...other, email: "ME@Example.org " }, me: ME })).toBe(false);
  });
  it("is hidden when two-step is off, but offered when the method is unknown", () => {
    expect(canResetTwoFactor({ hasPlatformRole: true, target: { ...other, twoFactorMethod: "NONE" }, me: ME })).toBe(false);
    expect(canResetTwoFactor({ hasPlatformRole: true, target: { ...other, twoFactorMethod: undefined }, me: ME })).toBe(true);
  });
});

describe("TwoFactorBadge", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });
  it("shows Off / Email / Authenticator app, and nothing when the gateway sent no method", () => {
    const { rerender } = render(<TwoFactorBadge method="NONE" />);
    expect(screen.getByText("Off")).toBeInTheDocument();
    rerender(<TwoFactorBadge method="EMAIL" />);
    expect(screen.getByText("Email")).toBeInTheDocument();
    rerender(<TwoFactorBadge method="TOTP" />);
    expect(screen.getByText("Authenticator app")).toBeInTheDocument();
    rerender(<TwoFactorBadge method={undefined} />);
    expect(screen.queryByText("Off")).not.toBeInTheDocument();
  });
});

describe("ResetTwoFactorDialog", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    vi.clearAllMocks();
  });

  it("confirms, sends the optional reason, and reports success only when two-step is now off", async () => {
    mocks.reset.mockResolvedValue({ method: "NONE", totpSetupPending: false });
    const onDone = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ResetTwoFactorDialog target={{ id: "other-id", email: "ama@example.org" }} onClose={onClose} onDone={onDone} />);
    expect(screen.getByText(/ama@example\.org/)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("other-id");
    await user.type(screen.getByLabelText("Reason (optional)"), "Lost phone");
    await user.click(screen.getByRole("button", { name: "Reset two-step verification" }));

    await waitFor(() => expect(mocks.reset).toHaveBeenCalledWith("other-id", "Lost phone"));
    expect(onDone).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: expect.stringContaining("ama@example.org") }));
  });

  it("a refusal keeps the dialog open and shows no success", async () => {
    mocks.reset.mockRejectedValue(new AdminSecurityError("x", "ADMIN_CANNOT_RESET_SELF"));
    const onDone = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ResetTwoFactorDialog target={{ id: "other-id", email: "ama@example.org" }} onClose={onClose} onDone={onDone} />);
    await user.click(screen.getByRole("button", { name: "Reset two-step verification" }));
    expect(await screen.findByText("You can't reset your own two-step verification.")).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(mocks.toast).not.toHaveBeenCalled();
  });
});
