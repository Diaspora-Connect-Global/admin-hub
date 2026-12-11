import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18n from "@/i18n";

const getStatus = vi.fn();
vi.mock("@/services/networks/graphql/admin/accountSecurity", () => ({
  getAdminTwoFactorStatus: () => getStatus(),
}));

import { TwoFactorRecommendationModal } from "./TwoFactorRecommendationModal";
import { clearTwoFactorPromptSeen, twoFactorPromptSeen } from "@/lib/twoFactorPrompt";

const Where = () => {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search + l.hash}</div>;
};

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="*" element={<><TwoFactorRecommendationModal /><Where /></>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(async () => {
  await i18n.changeLanguage("en");
  getStatus.mockReset();
  clearTwoFactorPromptSeen();
});
afterEach(() => clearTwoFactorPromptSeen());

describe("two-step recommendation modal", () => {
  it("shows when two-step is off, as a labelled dialog", async () => {
    getStatus.mockResolvedValue({ method: "NONE", totpSetupPending: false });
    renderAt("/");
    expect(await screen.findByRole("dialog", { name: /protect your admin account/i })).toBeTruthy();
  });

  it.each(["EMAIL", "TOTP"])("does not show when the method is %s", async (method) => {
    getStatus.mockResolvedValue({ method, totpSetupPending: false });
    renderAt("/");
    await waitFor(() => expect(getStatus).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not show when the status query fails", async () => {
    getStatus.mockRejectedValue(new Error("down"));
    renderAt("/");
    await waitFor(() => expect(getStatus).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("remind me later keeps it closed for the rest of the session, without asking again", async () => {
    getStatus.mockResolvedValue({ method: "NONE", totpSetupPending: false });
    const first = renderAt("/");
    fireEvent.click(await screen.findByRole("button", { name: /remind me later/i }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(twoFactorPromptSeen()).toBe(true);
    first.unmount();
    getStatus.mockClear();
    renderAt("/users");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(getStatus).not.toHaveBeenCalled();
  });

  it("Esc counts as remind me later", async () => {
    getStatus.mockResolvedValue({ method: "NONE", totpSetupPending: false });
    renderAt("/");
    fireEvent.keyDown(await screen.findByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(twoFactorPromptSeen()).toBe(true);
  });

  it("shows again at the next sign-in (flag cleared)", async () => {
    getStatus.mockResolvedValue({ method: "NONE", totpSetupPending: false });
    const first = renderAt("/");
    fireEvent.click(await screen.findByRole("button", { name: /remind me later/i }));
    first.unmount();
    clearTwoFactorPromptSeen();
    renderAt("/");
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("the button opens the profile with the two-factor card in view", async () => {
    getStatus.mockResolvedValue({ method: "NONE", totpSetupPending: false });
    renderAt("/");
    fireEvent.click(await screen.findByRole("button", { name: /turn on two-step verification/i }));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/profile#two-factor"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not cover the profile page itself", async () => {
    getStatus.mockResolvedValue({ method: "NONE", totpSetupPending: false });
    renderAt("/profile");
    await waitFor(() => expect(getStatus).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is not part of the sign-in route: /login has no guard, so nothing mounts it there", async () => {
    // ProtectedRoute is the only mount point; the public routes never render it.
    const src = await import("./ProtectedRoute?raw");
    expect(src.default).toContain("TwoFactorRecommendationModal");
    const app = await import("@/App?raw");
    expect(app.default).not.toContain("TwoFactorRecommendationModal");
  });
});
