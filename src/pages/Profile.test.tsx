import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import i18n from "@/i18n";
import Profile from "./Profile";
import { useSessionStore } from "@/stores/sessionStore";
import { AdminSecurityError } from "@/services/networks/graphql/admin/accountSecurity";

const mocks = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  updateAdminProfile: vi.fn(),
  updateAdminPassword: vi.fn(),
  getAdminTwoFactorStatus: vi.fn(),
  startAdminTotpSetup: vi.fn(),
  confirmAdminTotpSetup: vi.fn(),
  sendAdminTwoFactorEmailCode: vi.fn(),
  confirmAdminEmailTwoFactor: vi.fn(),
  disableAdminTwoFactor: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/components/layout/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }), toast: mocks.toast }));
vi.mock("@/services/networks/graphql/admin/accountSecurity", async (orig) => ({
  ...(await orig<typeof import("@/services/networks/graphql/admin/accountSecurity")>()),
  getCurrentAdmin: mocks.getCurrentAdmin,
  updateAdminProfile: mocks.updateAdminProfile,
  updateAdminPassword: mocks.updateAdminPassword,
  getAdminTwoFactorStatus: mocks.getAdminTwoFactorStatus,
  startAdminTotpSetup: mocks.startAdminTotpSetup,
  confirmAdminTotpSetup: mocks.confirmAdminTotpSetup,
  sendAdminTwoFactorEmailCode: mocks.sendAdminTwoFactorEmailCode,
  confirmAdminEmailTwoFactor: mocks.confirmAdminEmailTwoFactor,
  disableAdminTwoFactor: mocks.disableAdminTwoFactor,
}));

const GOOD = "Correct-Horse-9-Battery";
const NEW_PW = "Another-Horse-7-Staple";
const profile = {
  firstName: "Ama",
  lastName: "Mensah",
  email: "ama@example.org",
  phone: null as string | null,
  twoFactorEnabled: false,
  twoFactorMethod: "NONE",
};

function LoginProbe() {
  const loc = useLocation();
  return <div>login page {loc.search}</div>;
}

function renderProfile() {
  return render(
    <MemoryRouter initialEntries={["/profile"]}>
      <Routes>
        <Route path="/profile" element={<Profile />} />
        <Route path="/login" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

const status = (method: string) => ({ method, totpSetupPending: false });

describe("Profile", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    vi.clearAllMocks();
    useSessionStore.getState().setAccessToken("token");
    mocks.getCurrentAdmin.mockResolvedValue(profile);
    mocks.getAdminTwoFactorStatus.mockResolvedValue(status("NONE"));
  });

  describe("personal details", () => {
    it("loads the details, shows the email read-only, and saves names and phone", async () => {
      mocks.updateAdminProfile.mockResolvedValue({ success: true, message: null });
      const user = userEvent.setup();
      renderProfile();
      expect(await screen.findByLabelText("First name")).toHaveValue("Ama");
      expect(screen.getByLabelText("Email")).toHaveAttribute("readonly");

      await user.clear(screen.getByLabelText("Last name"));
      await user.type(screen.getByLabelText("Last name"), "Boateng");
      await user.type(screen.getByLabelText("Phone (optional)"), "+233 20 123 4567");
      await user.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() =>
        expect(mocks.updateAdminProfile).toHaveBeenCalledWith({
          firstName: "Ama",
          lastName: "Boateng",
          phone: "+233201234567",
        }),
      );
      expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Profile updated." }));
    });

    it("never says saved when the call resolved with success false", async () => {
      mocks.updateAdminProfile.mockResolvedValue({ success: false, message: "nope" });
      const user = userEvent.setup();
      renderProfile();
      await screen.findByLabelText("First name");
      await user.click(screen.getByRole("button", { name: "Save changes" }));
      expect(await screen.findByText("We couldn't save your changes. Please try again.")).toBeInTheDocument();
      expect(mocks.toast).not.toHaveBeenCalled();
    });

    it("never says saved when the call is refused (thrown error), and refuses a bad phone locally", async () => {
      mocks.updateAdminProfile.mockRejectedValue(new AdminSecurityError("x", "ADMIN_PROFILE_INVALID"));
      const user = userEvent.setup();
      renderProfile();
      await screen.findByLabelText("First name");
      await user.type(screen.getByLabelText("Phone (optional)"), "0201234567");
      await user.click(screen.getByRole("button", { name: "Save changes" }));
      expect(await screen.findByText(/international format, starting with \+/)).toBeInTheDocument();
      expect(mocks.updateAdminProfile).not.toHaveBeenCalled();

      await user.clear(screen.getByLabelText("Phone (optional)"));
      await user.click(screen.getByRole("button", { name: "Save changes" }));
      expect(await screen.findByText(/Some of your details aren't valid/)).toBeInTheDocument();
      expect(mocks.toast).not.toHaveBeenCalled();
    });
  });

  describe("password", () => {
    const fill = async (user: ReturnType<typeof userEvent.setup>, next = NEW_PW, confirm = NEW_PW) => {
      await screen.findByLabelText("First name");
      await user.type(screen.getByLabelText("Current password"), GOOD);
      await user.type(screen.getAllByLabelText("New password")[0], next);
      await user.type(screen.getByLabelText("Confirm new password"), confirm);
      await user.click(screen.getByRole("button", { name: "Change password" }));
    };

    it("signs the admin out and sends them to sign in again after a change", async () => {
      mocks.updateAdminPassword.mockResolvedValue({ success: true, message: null });
      const user = userEvent.setup();
      renderProfile();
      await fill(user);
      await waitFor(() => expect(mocks.updateAdminPassword).toHaveBeenCalledWith(GOOD, NEW_PW));
      expect(await screen.findByText(/login page \?passwordSet=1/)).toBeInTheDocument();
      expect(useSessionStore.getState().sessionId).toBeNull();
    });

    it("stays signed in and shows the reason when the current password is wrong", async () => {
      mocks.updateAdminPassword.mockRejectedValue(new AdminSecurityError("x", "ADMIN_PASSWORD_INCORRECT"));
      const user = userEvent.setup();
      renderProfile();
      await fill(user);
      expect(await screen.findByText("That password isn't right.")).toBeInTheDocument();
      expect(useSessionStore.getState().sessionId).toBe("token");
    });

    it("checks the rules and the confirmation before calling the server", async () => {
      const user = userEvent.setup();
      renderProfile();
      await fill(user, NEW_PW, NEW_PW + "x");
      expect(await screen.findByText("The two passwords do not match.")).toBeInTheDocument();
      expect(mocks.updateAdminPassword).not.toHaveBeenCalled();
    });
  });

  describe("two-step verification", () => {
    it("off: offers both methods and explains them", async () => {
      renderProfile();
      expect(await screen.findByRole("button", { name: "Set up authenticator app" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Send me a code" })).toBeInTheDocument();
      expect(screen.getByText(/Codes come from your phone/)).toBeInTheDocument();
      expect(screen.getByText(/Anyone who can open your mailbox can read it/)).toBeInTheDocument();
    });

    it("authenticator app: shows the QR and key, then confirms with a 6-digit code", async () => {
      mocks.startAdminTotpSetup.mockResolvedValue({
        secret: "JBSWY3DPEHPK3PXP",
        otpauthUrl: "otpauth://totp/x",
        qrCodeDataUrl: "data:image/png;base64,AAAA",
      });
      mocks.confirmAdminTotpSetup.mockResolvedValue(status("TOTP"));
      const user = userEvent.setup();
      renderProfile();
      await user.click(await screen.findByRole("button", { name: "Set up authenticator app" }));

      const qr = await screen.findByAltText("QR code for your authenticator app");
      expect(qr).toHaveAttribute("src", "data:image/png;base64,AAAA");
      expect(screen.getByLabelText("Can't scan? Enter this key in the app by hand:")).toHaveValue("JBSWY3DPEHPK3PXP");
      const confirm = screen.getByRole("button", { name: "Confirm" });
      expect(confirm).toBeDisabled();
      await user.type(screen.getByLabelText("Then enter the 6-digit code the app shows"), "654321");
      await user.click(confirm);

      await waitFor(() => expect(mocks.confirmAdminTotpSetup).toHaveBeenCalledWith("654321"));
      expect(await screen.findByText("On: authenticator app")).toBeInTheDocument();
      // Secret and QR are gone once it is on.
      expect(screen.queryByAltText("QR code for your authenticator app")).not.toBeInTheDocument();
      expect(screen.queryByDisplayValue("JBSWY3DPEHPK3PXP")).not.toBeInTheDocument();
    });

    it("refuses a QR that is not an inline PNG", async () => {
      mocks.startAdminTotpSetup.mockResolvedValue({ secret: "S", otpauthUrl: "o", qrCodeDataUrl: "https://evil.example/qr.png" });
      const user = userEvent.setup();
      renderProfile();
      await user.click(await screen.findByRole("button", { name: "Set up authenticator app" }));
      expect(await screen.findByText("Something went wrong. Please try again.")).toBeInTheDocument();
      expect(screen.queryByAltText("QR code for your authenticator app")).not.toBeInTheDocument();
    });

    it("authenticator app: a wrong code is reported and nothing turns on", async () => {
      mocks.startAdminTotpSetup.mockResolvedValue({ secret: "S", otpauthUrl: "o", qrCodeDataUrl: "data:image/png;base64,AAAA" });
      mocks.confirmAdminTotpSetup.mockRejectedValue(new AdminSecurityError("x", "ADMIN_2FA_CODE_INVALID"));
      const user = userEvent.setup();
      renderProfile();
      await user.click(await screen.findByRole("button", { name: "Set up authenticator app" }));
      await user.type(await screen.findByLabelText("Then enter the 6-digit code the app shows"), "111111");
      await user.click(screen.getByRole("button", { name: "Confirm" }));
      expect(await screen.findByText("That code isn't right. Check it and try again.")).toBeInTheDocument();
      expect(screen.queryByText("On: authenticator app")).not.toBeInTheDocument();
      expect(mocks.toast).not.toHaveBeenCalled();
    });

    it("email codes: sends the code for ENABLE, then confirms it", async () => {
      mocks.sendAdminTwoFactorEmailCode.mockResolvedValue({ sent: true, emailMasked: "am***@example.org", retryAfterSeconds: 60 });
      mocks.confirmAdminEmailTwoFactor.mockResolvedValue(status("EMAIL"));
      const user = userEvent.setup();
      renderProfile();
      await user.click(await screen.findByRole("button", { name: "Send me a code" }));
      expect(mocks.sendAdminTwoFactorEmailCode).toHaveBeenCalledWith("ENABLE");
      expect(await screen.findByText(/We sent a code to am\*\*\*@example\.org\. Enter it/)).toBeInTheDocument();
      await user.type(screen.getByLabelText("6-digit code"), "246810");
      await user.click(screen.getByRole("button", { name: "Confirm" }));
      await waitFor(() => expect(mocks.confirmAdminEmailTwoFactor).toHaveBeenCalledWith("246810"));
      expect(await screen.findByText("On: codes by email")).toBeInTheDocument();
    });

    it("a reply that does not show the requested method is not treated as success", async () => {
      mocks.sendAdminTwoFactorEmailCode.mockResolvedValue({ sent: true, emailMasked: null, retryAfterSeconds: 60 });
      mocks.confirmAdminEmailTwoFactor.mockResolvedValue(status("NONE"));
      const user = userEvent.setup();
      renderProfile();
      await user.click(await screen.findByRole("button", { name: "Send me a code" }));
      await user.type(await screen.findByLabelText("6-digit code"), "246810");
      await user.click(screen.getByRole("button", { name: "Confirm" }));
      expect(await screen.findByText("Something went wrong. Please try again.")).toBeInTheDocument();
      expect(screen.queryByText("On: codes by email")).not.toBeInTheDocument();
    });

    it("on by email: can switch to the authenticator app (no email option offered)", async () => {
      mocks.getAdminTwoFactorStatus.mockResolvedValue(status("EMAIL"));
      renderProfile();
      expect(await screen.findByRole("button", { name: "Switch to authenticator app" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Send me a code" })).not.toBeInTheDocument();
    });

    it("turn off (EMAIL): password, a code requested for DISABLE, then disableAdminTwoFactor", async () => {
      mocks.getAdminTwoFactorStatus.mockResolvedValue(status("EMAIL"));
      mocks.sendAdminTwoFactorEmailCode.mockResolvedValue({ sent: true, emailMasked: "am***@example.org", retryAfterSeconds: 60 });
      mocks.disableAdminTwoFactor.mockResolvedValue(status("NONE"));
      const user = userEvent.setup();
      renderProfile();
      await user.click(await screen.findByRole("button", { name: "Turn off" }));
      await user.type(screen.getByLabelText("Current password", { selector: "#tf-password" }), GOOD);
      await user.click(screen.getByRole("button", { name: "Send code" }));
      expect(mocks.sendAdminTwoFactorEmailCode).toHaveBeenCalledWith("DISABLE");
      await user.type(screen.getByLabelText("Code from your email"), "135790");
      const form = screen.getByLabelText("Code from your email").closest("form")!;
      await user.click(within(form).getByRole("button", { name: "Turn off" }));

      await waitFor(() => expect(mocks.disableAdminTwoFactor).toHaveBeenCalledWith(GOOD, "135790"));
      expect(await screen.findByText("Off")).toBeInTheDocument();
      expect(await screen.findByRole("button", { name: "Set up authenticator app" })).toBeInTheDocument();
    });

    it("turn off (TOTP): no Send code button, the code comes from the app", async () => {
      mocks.getAdminTwoFactorStatus.mockResolvedValue(status("TOTP"));
      mocks.disableAdminTwoFactor.mockResolvedValue(status("NONE"));
      const user = userEvent.setup();
      renderProfile();
      await user.click(await screen.findByRole("button", { name: "Turn off" }));
      expect(screen.queryByRole("button", { name: "Send code" })).not.toBeInTheDocument();
      await user.type(screen.getByLabelText("Current password", { selector: "#tf-password" }), GOOD);
      await user.type(screen.getByLabelText("Code from your authenticator app"), "112233");
      const form = screen.getByLabelText("Code from your authenticator app").closest("form")!;
      await user.click(within(form).getByRole("button", { name: "Turn off" }));
      await waitFor(() => expect(mocks.disableAdminTwoFactor).toHaveBeenCalledWith(GOOD, "112233"));
    });

    it("turn off: a wrong password stays on and says so", async () => {
      mocks.getAdminTwoFactorStatus.mockResolvedValue(status("TOTP"));
      mocks.disableAdminTwoFactor.mockRejectedValue(new AdminSecurityError("x", "ADMIN_PASSWORD_INCORRECT"));
      const user = userEvent.setup();
      renderProfile();
      await user.click(await screen.findByRole("button", { name: "Turn off" }));
      await user.type(screen.getByLabelText("Current password", { selector: "#tf-password" }), "wrong");
      await user.type(screen.getByLabelText("Code from your authenticator app"), "112233");
      const form = screen.getByLabelText("Code from your authenticator app").closest("form")!;
      await user.click(within(form).getByRole("button", { name: "Turn off" }));
      expect(await screen.findByText("That password isn't right.")).toBeInTheDocument();
      expect(screen.getByText("On: authenticator app")).toBeInTheDocument();
    });
  });

  it("shows no ids anywhere on the page", async () => {
    const { container } = renderProfile();
    await screen.findByLabelText("First name");
    expect(container.textContent).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  });
});
