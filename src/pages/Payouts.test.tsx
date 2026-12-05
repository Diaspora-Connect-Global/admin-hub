import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import Payouts from "./Payouts";

const USER_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const VENDOR_ID = "9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b";
const VENDOR_OWNER_USER_ID = "4f3e2d1c-0b9a-4c8d-9e7f-6a5b4c3d2e1f";

// Every value a hook returns is the same object on every render.
const mocks = vi.hoisted(() => ({
  users: { data: { getUsers: { items: [{ id: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", displayName: "Ama Mensah", email: "ama@example.com" }] } }, loading: false },
  noUsers: { data: undefined as unknown, loading: false },
  vendors: {
    vendors: [{ id: "9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b", userId: "4f3e2d1c-0b9a-4c8d-9e7f-6a5b4c3d2e1f", displayName: "Kente House" }],
    loading: false,
  },
  noVendors: { vendors: [] as unknown[], loading: false },
  accounts: { data: undefined as unknown, loading: false, error: undefined as unknown },
  accountLookups: [] as Array<string | null>,
  request: vi.fn(),
  mutation: () => [vi.fn(), { loading: false }],
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("@/components/layout/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/layout/SectionTabs", () => ({ SectionTabs: (): null => null }));
vi.mock("@/hooks/useDebouncedValue", () => ({ useDebouncedValue: <T,>(value: T) => value }));
vi.mock("@/hooks/admin", () => ({
  useGetUsers: (options: { skip?: boolean }) => (options.skip ? mocks.noUsers : mocks.users),
  useListPayoutAccounts: (userId: string | null) => {
    mocks.accountLookups.push(userId);
    return mocks.accounts;
  },
  useAdminVerifyPayoutAccount: mocks.mutation,
  useAdminSetPrimaryPayoutAccount: mocks.mutation,
  useAdminDeletePayoutAccount: mocks.mutation,
  useRequestPayout: () => [mocks.request, { loading: false }],
}));
vi.mock("@/hooks/admin/useVendor", () => ({
  useListVendors: (_input: unknown, skip: boolean) => (skip ? mocks.noVendors : mocks.vendors),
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

beforeEach(() => {
  mocks.accountLookups = [];
  mocks.request.mockReset().mockResolvedValue({
    data: { adminRequestPayout: { id: "p1", amount: 1234, currency: "USD", status: "PENDING", failureReason: null } },
  });
});

function renderPage() {
  return render(
    <MemoryRouter>
      <Payouts />
    </MemoryRouter>,
  );
}

describe("Payouts finds people and vendors by name, never by a typed id", () => {
  it("shows a user's payout accounts after picking them by name", async () => {
    renderPage();
    expect(mocks.accountLookups.every((id) => id === null)).toBe(true);
    expect(screen.queryByPlaceholderText(/user id/i)).not.toBeInTheDocument();

    await userEvent.type(screen.getByRole("searchbox", { name: "User" }), "Ama");
    await userEvent.click(screen.getByRole("button", { name: /ama mensah/i }));

    expect(mocks.accountLookups[mocks.accountLookups.length - 1]).toBe(USER_ID);
    expect(screen.getByText("Showing the payout accounts of Ama Mensah")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(USER_ID);
  });

  it("requests a payout for a vendor picked by name, sending the vendor's user id", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: /request payout/i }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByPlaceholderText(/vendor id/i)).not.toBeInTheDocument();

    const submit = within(dialog).getByRole("button", { name: /request payout/i });
    expect(submit).toBeDisabled();

    await userEvent.type(within(dialog).getByRole("searchbox", { name: /vendor/i }), "Kente");
    await userEvent.click(within(dialog).getByRole("button", { name: /kente house/i }));
    await userEvent.type(within(dialog).getByLabelText(/amount/i), "12.34");
    expect(dialog.textContent).not.toContain(VENDOR_ID);
    expect(dialog.textContent).not.toContain(VENDOR_OWNER_USER_ID);

    await userEvent.click(submit);
    expect(mocks.request).toHaveBeenCalledTimes(1);
    const input = mocks.request.mock.calls[0][0].variables.input;
    // escrow-service matches payout accounts by the vendor's owning user.
    expect(input).toMatchObject({ vendorId: VENDOR_OWNER_USER_ID, amount: 1234, currency: "USD" });
    expect(typeof input.idempotencyKey).toBe("string");
  });
});
