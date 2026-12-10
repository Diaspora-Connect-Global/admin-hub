import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import i18n from "@/i18n";
import Login from "./Login";
import { useSessionStore } from "@/stores/sessionStore";
import { AdminSecurityError } from "@/services/networks/graphql/admin/accountSecurity";

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  completeTwoFactorLogin: vi.fn(),
  resend: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/services/networks/graphql/admin", () => ({
  login: mocks.login,
  completeTwoFactorLogin: mocks.completeTwoFactorLogin,
}));
vi.mock("@/services/networks/graphql/admin/accountSecurity", async (orig) => ({
  ...(await orig<typeof import("@/services/networks/graphql/admin/accountSecurity")>()),
  resendAdminTwoFactorLoginCode: mocks.resend,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }), toast: mocks.toast }));

const tokens = {
  accessToken: "access",
  refreshToken: "refresh",
  email: "boss@example.org",
  admin: { id: "x", userId: "y", scopeType: "GLOBAL", scopeId: null as string | null, isActive: true, role: null as null },
};

const challenge = (method: "EMAIL" | "TOTP") => ({
  ok: true as const,
  twoFactor: { method, token: "challenge-token", emailMasked: method === "EMAIL" ? "bo***@example.org" : null },
});

async function signInToChallenge(user: ReturnType<typeof userEvent.setup>, c: ReturnType<typeof challenge>) {
  mocks.login.mockResolvedValue(c);
  render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>,
  );
  await user.type(await screen.findByLabelText("Admin Email"), "boss@example.org");
  await user.type(screen.getByLabelText("Admin Password"), "Correct-Horse-9-Battery");
  await user.click(screen.getByRole("button", { name: "Login to Admin Dashboard" }));
}

describe("Login: two-step verification", () => {
  beforeAll(() => {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    vi.clearAllMocks();
    sessionStorage.clear();
    useSessionStore.getState().clearSession();
  });
  afterEach(() => vi.useRealTimers());

  it("EMAIL: names the masked address, counts down before Resend, then resends", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    mocks.resend.mockResolvedValue({ sent: true, emailMasked: "bo***@example.org", retryAfterSeconds: 45 });
    await signInToChallenge(user, challenge("EMAIL"));

    expect(await screen.findByText("We sent a code to bo***@example.org.")).toBeInTheDocument();
    const resend = screen.getByRole("button", { name: /Send a new code in 60s/ });
    expect(resend).toBeDisabled();
    const input = screen.getByLabelText("6-digit code");
    expect(input).toHaveAttribute("autocomplete", "one-time-code");

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    const ready = await screen.findByRole("button", { name: "Send a new code" });
    expect(ready).toBeEnabled();
    await user.click(ready);

    expect(mocks.resend).toHaveBeenCalledWith("challenge-token");
    expect(await screen.findByText("A new code is on its way.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Send a new code in 45s/ })).toBeDisabled();
  });

  it("TOTP: asks for the authenticator code, has no Resend, and signs in on success", async () => {
    const user = userEvent.setup();
    mocks.completeTwoFactorLogin.mockResolvedValue({ ok: true, data: tokens });
    await signInToChallenge(user, challenge("TOTP"));

    expect(await screen.findByText("Enter the 6-digit code from your authenticator app.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Send a new code/ })).not.toBeInTheDocument();
    const submit = screen.getByRole("button", { name: "Verify" });
    expect(submit).toBeDisabled(); // not until six digits
    await user.type(screen.getByLabelText("6-digit code"), "123 456");
    await user.click(submit);

    await waitFor(() =>
      expect(mocks.completeTwoFactorLogin).toHaveBeenCalledWith("boss@example.org", "challenge-token", "123456"),
    );
    // Signed in exactly like a password-only sign-in.
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Login Successful" })));
  });

  it("a wrong code shows the translated message and stays on the step", async () => {
    const user = userEvent.setup();
    mocks.completeTwoFactorLogin.mockResolvedValue({ ok: false, error: { code: "ADMIN_2FA_CODE_INVALID", message: "raw server text" } });
    await signInToChallenge(user, challenge("TOTP"));
    await user.type(await screen.findByLabelText("6-digit code"), "000000");
    await user.click(screen.getByRole("button", { name: "Verify" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("That code isn't right. Check it and try again.");
    expect(screen.queryByText(/raw server text/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("6-digit code")).toBeInTheDocument();
  });

  it("an expired code goes back to the password step with a notice", async () => {
    const user = userEvent.setup();
    mocks.completeTwoFactorLogin.mockResolvedValue({ ok: false, error: { code: "ADMIN_2FA_CODE_EXPIRED", message: "x" } });
    await signInToChallenge(user, challenge("EMAIL"));
    await user.type(await screen.findByLabelText("6-digit code"), "111111");
    await user.click(screen.getByRole("button", { name: "Verify" }));

    expect(await screen.findByText("Your sign-in code expired. Please sign in again.")).toBeInTheDocument();
    expect(screen.getByLabelText("Admin Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Admin Password")).toHaveValue("");
  });

  it("too many wrong codes also ends the challenge", async () => {
    const user = userEvent.setup();
    mocks.completeTwoFactorLogin.mockResolvedValue({ ok: false, error: { code: "ADMIN_2FA_TOO_MANY_ATTEMPTS", message: "x" } });
    await signInToChallenge(user, challenge("TOTP"));
    await user.type(await screen.findByLabelText("6-digit code"), "222222");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByText(/Too many wrong codes/)).toBeInTheDocument();
    expect(screen.getByLabelText("Admin Password")).toBeInTheDocument();
  });

  it("a resend refused by the cooldown keeps the step and restarts the wait", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    mocks.resend.mockRejectedValue(new AdminSecurityError("raw", "ADMIN_2FA_RESEND_COOLDOWN"));
    await signInToChallenge(user, challenge("EMAIL"));
    await screen.findByLabelText("6-digit code");
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    await user.click(await screen.findByRole("button", { name: "Send a new code" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Please wait a moment before asking for another code.");
    expect(screen.getByRole("button", { name: /Send a new code in \d+s/ })).toBeDisabled();
  });

  it("Back returns to the password step", async () => {
    const user = userEvent.setup();
    await signInToChallenge(user, challenge("TOTP"));
    await user.click(await screen.findByRole("button", { name: "Back" }));
    expect(screen.getByLabelText("Admin Password")).toBeInTheDocument();
    expect(screen.queryByLabelText("6-digit code")).not.toBeInTheDocument();
  });
});
