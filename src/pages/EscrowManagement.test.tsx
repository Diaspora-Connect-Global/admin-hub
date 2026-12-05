import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import EscrowManagement from "./EscrowManagement";

const ESCROW_ID = "0b7c4d2e-1f3a-4b5c-8d9e-0a1b2c3d4e5f";
const INTENT_ID = "9f8e7d6c-5b4a-4c3d-9e2f-1a0b9c8d7e6f";
const DISPUTE_ID = "d1500000-aaaa-4bbb-8ccc-123456789abc";
const OTHER_DISPUTE_ID = "d2600000-aaaa-4bbb-8ccc-123456789abc";

const mocks = vi.hoisted(() => ({
  toast: vi.fn(),
  freezeEscrow: vi.fn(),
  disputes: [] as unknown[],
  disputeSkips: [] as Array<boolean | undefined>,
}));

const escrow = {
  id: ESCROW_ID,
  paymentIntentId: INTENT_ID,
  status: "HELD",
  totalAmount: 120,
  currency: "GHS",
  createdAt: "2026-12-01T10:00:00.000Z",
};

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }), toast: mocks.toast }));
vi.mock("@/components/layout/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/layout/SectionTabs", () => ({ SectionTabs: (): null => null }));

vi.mock("@/hooks/admin", () => ({
  useAdminListEscrows: () => ({
    data: { adminListEscrows: { escrows: [escrow], total: 1 } },
    loading: false,
    refetch: vi.fn(),
  }),
  useAdminListDisputes: (options: { skip?: boolean }) => {
    mocks.disputeSkips.push(options.skip);
    return {
      data: options.skip ? undefined : { adminListDisputes: { disputes: mocks.disputes, total: mocks.disputes.length } },
      loading: false,
    };
  },
  useAdminForceReleaseEscrow: () => [vi.fn(), { loading: false }],
  useAdminFreezeEscrow: () => [mocks.freezeEscrow, { loading: false }],
  useAdminUnfreezeEscrow: () => [vi.fn(), { loading: false }],
  useGetAuditLogs: () => ({ data: undefined as unknown }),
  useGetEscrowAttachments: () => ({ data: undefined as unknown, loading: false }),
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
  mocks.freezeEscrow.mockReset().mockResolvedValue({ data: { adminFreezeEscrow: { success: true } } });
  mocks.disputes = [];
  mocks.disputeSkips = [];
});

function renderPage() {
  return render(
    <MemoryRouter>
      <EscrowManagement />
    </MemoryRouter>,
  );
}

async function openFreezeDialog() {
  const row = screen.getByText(/120\.00/).closest("tr") as HTMLElement;
  const buttons = within(row).getAllByRole("button");
  await userEvent.click(buttons[buttons.length - 1]);
  await userEvent.click(await screen.findByRole("menuitem", { name: /freeze escrow/i }));
  return screen.findByRole("dialog", { name: /freeze escrow/i });
}

describe("EscrowManagement never shows internal ids", () => {
  it("lists escrows without their escrow or payment ids", () => {
    const { container } = renderPage();
    expect(screen.getByText(/120\.00/)).toBeInTheDocument();
    expect(container.textContent).not.toContain(ESCROW_ID);
    expect(container.textContent).not.toContain(INTENT_ID);
    expect(screen.queryByText(/escrow id/i)).not.toBeInTheDocument();
  });

  it("does not fetch disputes until the freeze dialog opens", () => {
    renderPage();
    expect(mocks.disputeSkips.every((skip) => skip === true)).toBe(true);
  });

  it("freezes against the escrow's dispute chosen by reason, never a typed id", async () => {
    mocks.disputes = [
      { id: DISPUTE_ID, escrowId: ESCROW_ID, status: "OPEN", reason: "ITEM_NOT_RECEIVED", createdAt: "2026-12-02T09:00:00.000Z" },
      { id: OTHER_DISPUTE_ID, escrowId: "someone-else", status: "OPEN", reason: "OTHER", createdAt: "2026-12-02T09:00:00.000Z" },
    ];
    renderPage();
    const dialog = await openFreezeDialog();

    expect(within(dialog).queryByRole("textbox", { name: /dispute/i })).not.toBeInTheDocument();
    expect(within(dialog).getByText(/item not received/i)).toBeInTheDocument();
    expect(dialog.textContent).not.toContain(DISPUTE_ID);
    expect(dialog.textContent).not.toContain(ESCROW_ID);

    await userEvent.type(within(dialog).getByLabelText(/reason \*/i), "Buyer says it never arrived");
    await userEvent.click(within(dialog).getByRole("button", { name: /^freeze escrow$/i }));

    expect(mocks.freezeEscrow).toHaveBeenCalledWith({
      variables: { escrowId: ESCROW_ID, disputeId: DISPUTE_ID, reason: "Buyer says it never arrived" },
    });
    const toastText = JSON.stringify(mocks.toast.mock.calls);
    expect(toastText).not.toContain(ESCROW_ID);
  });

  it("explains that a dispute is needed when the escrow has none", async () => {
    mocks.disputes = [
      { id: OTHER_DISPUTE_ID, escrowId: "someone-else", status: "OPEN", reason: "OTHER", createdAt: "2026-12-02T09:00:00.000Z" },
    ];
    renderPage();
    const dialog = await openFreezeDialog();

    expect(within(dialog).getByRole("status")).toHaveTextContent(/no dispute was found/i);
    await userEvent.type(within(dialog).getByLabelText(/reason \*/i), "Suspicious");
    expect(within(dialog).getByRole("button", { name: /^freeze escrow$/i })).toBeDisabled();
  });
});
