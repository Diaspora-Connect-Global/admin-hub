import { describe, it, expect, vi, beforeAll } from "vitest";
import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import DisputesResolution from "./DisputesResolution";

const DISPUTE_ID = "d1500000-aaaa-4bbb-8ccc-123456789abc";
const RAISER_ID = "2b3c4d5e-6f70-4a8b-9c0d-1e2f3a4b5c6d";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("@/components/layout/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/layout/SectionTabs", () => ({ SectionTabs: (): null => null }));
vi.mock("@/hooks/useUserLabels", () => ({
  useUserLabels: () => new Map([[RAISER_ID, "Akosua Boateng"]]),
}));

const dispute = {
  id: DISPUTE_ID,
  status: "OPEN",
  reason: "ITEM_NOT_RECEIVED",
  description: "Parcel never arrived",
  raisedBy: RAISER_ID,
  createdAt: "2026-12-02T09:00:00.000Z",
};

vi.mock("@/hooks/admin", () => ({
  useAdminListDisputes: () => ({
    data: { adminListDisputes: { disputes: [dispute], total: 1 } },
    loading: false,
    refetch: vi.fn(),
  }),
  useAdminResolveDispute: () => [vi.fn(), { loading: false }],
  useGetAuditLogs: () => ({ data: undefined as unknown }),
  useListAdmins: () => ({ data: undefined as unknown, loading: false }),
}));

beforeAll(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
  window.HTMLElement.prototype.releasePointerCapture = vi.fn();
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

describe("DisputesResolution never shows internal ids", () => {
  it("names each dispute by its reason, in the list and the detail panel", async () => {
    render(
      <MemoryRouter>
        <DisputesResolution />
      </MemoryRouter>,
    );

    const row = screen.getByText("Item not received").closest("tr") as HTMLElement;
    expect(within(row).getByText("Parcel never arrived")).toBeInTheDocument();
    expect(within(row).getByText("Akosua Boateng")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(DISPUTE_ID);
    expect(screen.queryByText(/dispute id/i)).not.toBeInTheDocument();

    await userEvent.click(within(row).getByRole("button", { name: /view dispute/i }));
    const panel = await screen.findByRole("dialog");
    expect(within(panel).getAllByText("Item not received").length).toBeGreaterThan(0);
    expect(panel.textContent).not.toContain(DISPUTE_ID);
    expect(panel.textContent).not.toContain(RAISER_ID);
    expect(within(panel).queryByText(/dispute id/i)).not.toBeInTheDocument();
  });
});
