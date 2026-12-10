import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import i18n from "@/i18n";
import SetPassword from "./SetPassword";
import { AdminSecurityError } from "@/services/networks/graphql/admin/accountSecurity";

const mocks = vi.hoisted(() => ({ request: vi.fn(), reset: vi.fn() }));
vi.mock("@/services/networks/graphql/admin/accountSecurity", async (orig) => ({
  ...(await orig<typeof import("@/services/networks/graphql/admin/accountSecurity")>()),
  requestAdminPasswordReset: mocks.request,
  resetAdminPassword: mocks.reset,
}));

const GOOD = "Correct-Horse-9-Battery";

function LoginProbe() {
  const loc = useLocation();
  return <div>login page {loc.search}</div>;
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/set-password"]}>
      <Routes>
        <Route path="/set-password" element={<SetPassword />} />
        <Route path="/login" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Forgot password uses the admin-only reset", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    vi.clearAllMocks();
    mocks.request.mockResolvedValue(true);
    mocks.reset.mockResolvedValue(undefined);
  });

  it("requests a code with requestAdminPasswordReset and shows the neutral message", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText("Email address"), "boss@example.org");
    await user.click(screen.getByRole("button", { name: "Send me a code" }));

    expect(mocks.request).toHaveBeenCalledWith("boss@example.org");
    expect(await screen.findByRole("status")).toHaveTextContent("If an admin account uses this email, we've sent a code.");
  });

  it("shows the same neutral message whatever the server knows about the address", async () => {
    // The mutation resolves true for any address; the page must not branch on anything else.
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText("Email address"), "nobody@example.org");
    await user.click(screen.getByRole("button", { name: "Send me a code" }));
    expect(await screen.findByRole("status")).toHaveTextContent("If an admin account uses this email, we've sent a code.");
  });

  it("resets with resetAdminPassword and returns to sign-in with the confirmation flag", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText("Email address"), "boss@example.org");
    await user.click(screen.getByRole("button", { name: "Send me a code" }));
    await user.type(await screen.findByLabelText("One-time code"), "123456");
    await user.type(screen.getByLabelText("New password"), GOOD);
    await user.type(screen.getByLabelText("Confirm new password"), GOOD);
    await user.click(screen.getByRole("button", { name: "Set password" }));

    await waitFor(() =>
      expect(mocks.reset).toHaveBeenCalledWith({ email: "boss@example.org", code: "123456", newPassword: GOOD }),
    );
    expect(await screen.findByText(/login page \?passwordSet=1/)).toBeInTheDocument();
  });

  it("a refused code shows the translated message and does not leave the page", async () => {
    mocks.reset.mockRejectedValue(new AdminSecurityError("raw", "ADMIN_RESET_CODE_INVALID"));
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "I already have a code" }));
    await user.type(screen.getByLabelText("Email address"), "boss@example.org");
    await user.type(screen.getByLabelText("One-time code"), "000000");
    await user.type(screen.getByLabelText("New password"), GOOD);
    await user.type(screen.getByLabelText("Confirm new password"), GOOD);
    await user.click(screen.getByRole("button", { name: "Set password" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid, has expired or was already used/);
    expect(screen.queryByText(/login page/)).not.toBeInTheDocument();
  });
});
