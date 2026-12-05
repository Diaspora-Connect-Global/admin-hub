import { describe, it, expect, vi, beforeAll } from "vitest";
import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import VendorManagement from "./VendorManagement";

const VENDOR_ID = "a1b2c3d4-0000-4e5f-8a9b-0c1d2e3f4a5b";
const ORDER_ID = "0f1e2d3c-1111-4b5a-9c8d-7e6f5a4b3c2d";
const SUSPENDER_ID = "5a4b3c2d-2222-4e1f-8a9b-7c6d5e4f3a2b";
const REINSTATER_ID = "6b5c4d3e-3333-4f2a-9b8c-8d7e6f5a4b3c";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("@/components/layout/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/hooks/useUserLabels", () => ({
  useUserLabels: () =>
    new Map([
      [SUSPENDER_ID, "Esi Owusu"],
      [REINSTATER_ID, "Yaw Asante"],
    ]),
}));

const vendor = {
  id: VENDOR_ID,
  displayName: "Kente Corner",
  type: "INDIVIDUAL",
  status: "ACTIVE",
  rating: 4,
  createdAt: "2026-11-01T10:00:00.000Z",
};

vi.mock("@/hooks/admin/useVendor", () => ({
  useListVendors: () => ({ data: undefined as unknown, vendors: [vendor], total: 1, loading: false, error: undefined as unknown }),
  useGetVendorDashboard: () => ({ data: undefined as unknown }),
  useGetVendorEligibility: () => ({ data: undefined as unknown }),
  useListVendorProducts: () => ({ data: undefined as unknown }),
  useListVendorOrders: () => ({
    data: {
      listVendorOrders: {
        items: [{ id: ORDER_ID, status: "PAID", totalAmount: 5000, currency: "GHS", createdAt: "2026-11-20T10:00:00.000Z" }],
        total: 1,
      },
    },
  }),
  useSuspendVendor: () => [vi.fn()],
  useReinstateVendor: () => [vi.fn()],
  useGetVendorSuspensionHistory: () => ({
    suspensions: [
      // A reinstatement recorded without a date: the admin who did it is named, never shown as an id.
      { id: "s1", reason: "Fake listings", suspendedBy: SUSPENDER_ID, suspendedAt: "2026-11-05T10:00:00.000Z", reinstatedBy: REINSTATER_ID },
    ],
    loading: false,
  }),
  useApproveVendorKyc: () => [vi.fn(), { loading: false }],
  useRejectVendorKyc: () => [vi.fn(), { loading: false }],
  useVerifyVendor: () => [vi.fn(), { loading: false }],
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

describe("VendorManagement never shows internal ids", () => {
  it("lists vendors and their orders and suspensions without ids", async () => {
    render(
      <MemoryRouter>
        <VendorManagement />
      </MemoryRouter>,
    );

    const row = screen.getByText("Kente Corner").closest("tr") as HTMLElement;
    expect(row.textContent).not.toContain(VENDOR_ID);
    expect(screen.queryByText(/vendor id/i)).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText("Vendor name")).toBeInTheDocument();

    await userEvent.click(within(row).getByRole("button", { name: /^view$/i }));
    const panel = await screen.findByRole("dialog");
    expect(panel.textContent).not.toContain(VENDOR_ID);

    await userEvent.click(within(panel).getByRole("tab", { name: /orders/i }));
    expect(await within(panel).findByText(/5,000|5000/)).toBeInTheDocument();
    expect(panel.textContent).not.toContain(ORDER_ID);
    expect(within(panel).queryByText(/order id/i)).not.toBeInTheDocument();

    await userEvent.click(within(panel).getByRole("tab", { name: /history/i }));
    expect(await within(panel).findByText("Yaw Asante")).toBeInTheDocument();
    expect(within(panel).getByText("Esi Owusu")).toBeInTheDocument();
    expect(panel.textContent).not.toContain(REINSTATER_ID);
    expect(panel.textContent).not.toContain(SUSPENDER_ID);
  });
});
