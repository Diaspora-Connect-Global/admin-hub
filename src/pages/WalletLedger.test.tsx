import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import WalletLedger from "./WalletLedger";

const USER_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const VENDOR_ID = "9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b";
const PLATFORM_WALLET_OWNER_ID = "00000000-0000-4000-8000-0000000000f0";

// Every value a hook returns is the same object on every render.
const mocks = vi.hoisted(() => ({
  users: { data: { getUsers: { items: [{ id: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", displayName: "Ama Mensah", email: "ama@example.com" }] } }, loading: false },
  noUsers: { data: undefined as unknown, loading: false },
  vendors: { vendors: [{ id: "9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b", userId: "u-1", displayName: "Kente House" }], loading: false },
  noVendors: { vendors: [] as unknown[], loading: false },
  empty: { data: undefined as unknown, loading: false, error: undefined as unknown },
  walletLookups: [] as Array<[string | null, string | null]>,
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("@/components/layout/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/layout/SectionTabs", () => ({ SectionTabs: (): null => null }));
vi.mock("@/hooks/useDebouncedValue", () => ({ useDebouncedValue: <T,>(value: T) => value }));
vi.mock("@/hooks/admin", () => ({
  useGetUsers: (options: { skip?: boolean }) => (options.skip ? mocks.noUsers : mocks.users),
  useGetWalletBalance: (ownerId: string | null, ownerType: string | null) => {
    mocks.walletLookups.push([ownerId, ownerType]);
    return mocks.empty;
  },
  useGetTransactionHistory: () => mocks.empty,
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
  mocks.walletLookups = [];
});

const lastLookup = () => mocks.walletLookups[mocks.walletLookups.length - 1];

function renderPage() {
  return render(
    <MemoryRouter>
      <WalletLedger />
    </MemoryRouter>,
  );
}

async function chooseOwnerType(name: RegExp) {
  await userEvent.click(screen.getByRole("combobox", { name: /owner type/i }));
  await userEvent.click(await screen.findByRole("option", { name }));
}

describe("WalletLedger finds a wallet by name, never by a typed id", () => {
  it("looks up a user's wallet from a name search", async () => {
    renderPage();
    expect(lastLookup()).toEqual([null, null]);
    expect(screen.queryByPlaceholderText(/owner id/i)).not.toBeInTheDocument();

    await userEvent.type(screen.getByRole("searchbox", { name: "Owner" }), "Ama");
    const option = screen.getByRole("button", { name: /ama mensah/i });
    await userEvent.click(option);

    expect(lastLookup()).toEqual([USER_ID, "user"]);
    expect(option).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Showing the wallet of Ama Mensah")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(USER_ID);
  });

  it("looks up a vendor's wallet by the vendor's own id", async () => {
    renderPage();
    await chooseOwnerType(/^vendor$/i);
    await userEvent.type(screen.getByRole("searchbox", { name: "Owner" }), "Kente");
    await userEvent.click(screen.getByRole("button", { name: /kente house/i }));

    expect(lastLookup()).toEqual([VENDOR_ID, "vendor"]);
    expect(document.body.textContent).not.toContain(VENDOR_ID);
  });

  it("opens the platform wallet without asking for anything", async () => {
    renderPage();
    await chooseOwnerType(/^platform$/i);

    expect(lastLookup()).toEqual([PLATFORM_WALLET_OWNER_ID, "platform"]);
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(screen.getByText("Showing the wallet of Platform wallet")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(PLATFORM_WALLET_OWNER_ID);
  });
});
