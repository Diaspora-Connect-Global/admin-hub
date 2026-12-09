import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import type { ReactNode } from "react";
import { cleanup, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import VendorOfferingChanges from "./VendorOfferingChanges";
import { fake, expectNoIds } from "@/test/fakeApollo";

const REQUEST_ID = "c3d4e5f6-2222-4a7b-8c1d-2e3f4a5b6c7d";
const VENDOR_ID = "a1b2c3d4-0000-4e5f-8a9b-0c1d2e3f4a5b";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@apollo/client/react", async () => (await import("@/test/fakeApollo")).fakeApolloModule);
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }), toast }));
vi.mock("@/components/layout/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/layout/SectionTabs", () => ({ SectionTabs: (): null => null }));

const request = (over: Record<string, unknown> = {}) => ({
  id: REQUEST_ID,
  status: "PENDING",
  fromOffering: "PRODUCTS",
  toOffering: "SERVICES",
  reason: "I only sell services now",
  decisionNote: null as string | null,
  requestedAt: "2026-12-07T09:00:00.000Z",
  decidedAt: null as string | null,
  liveListingsToUnpublish: 3,
  vendor: { id: VENDOR_ID, displayName: "Kente Corner", type: "BUSINESS", offering: "PRODUCTS", logoUrl: null as string | null },
  ...over,
});

beforeAll(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
  window.HTMLElement.prototype.releasePointerCapture = vi.fn();
});

afterEach(cleanup);

const calls: Record<string, unknown>[] = [];

beforeEach(() => {
  fake.reset();
  toast.mockClear();
  calls.length = 0;
  fake.queries.AdminVendorOfferingChangeRequests = (vars) => {
    calls.push(vars);
    if (vars.status === "APPROVED") {
      return {
        adminVendorOfferingChangeRequests: {
          items: [request({ status: "APPROVED", decisionNote: "Fine by us", decidedAt: "2026-12-08T09:00:00.000Z" })],
          nextCursor: null,
        },
      };
    }
    return { adminVendorOfferingChangeRequests: { items: [request()], nextCursor: null } };
  };
  fake.mutate.mockResolvedValue({ data: { adminDecideVendorOfferingChange: request({ status: "APPROVED" }) } });
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <VendorOfferingChanges />
    </MemoryRouter>,
  );

describe("vendor offering change requests", () => {
  it("shows the change, the reason, and the unpublish warning, with no ids", async () => {
    renderPage();
    const row = (await screen.findAllByText("Kente Corner"))[0].closest("li") as HTMLElement;
    expect(row.textContent).toContain("Products → Services");
    expect(row.textContent).toContain("I only sell services now");
    expect(within(row).getByText("3 live listings will be unpublished")).toBeInTheDocument();
    expect(calls[0]).toMatchObject({ status: "PENDING" });
    expectNoIds();
  });

  it("hides the warning when nothing would be unpublished", async () => {
    fake.queries.AdminVendorOfferingChangeRequests = () => ({
      adminVendorOfferingChangeRequests: { items: [request({ liveListingsToUnpublish: 0 })], nextCursor: null },
    });
    renderPage();
    await screen.findAllByText("Kente Corner");
    expect(screen.queryByText(/will be unpublished/)).not.toBeInTheDocument();
  });

  it("approves with an optional note", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /^approve kente/i }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/note for the vendor/i), "Welcome aboard");
    await userEvent.click(within(dialog).getByRole("button", { name: "Approve" }));
    await waitFor(() =>
      expect(fake.mutate).toHaveBeenCalledWith(
        expect.objectContaining({ variables: { requestId: REQUEST_ID, approve: true, note: "Welcome aboard" } }),
      ),
    );
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Change approved." })));
  });

  it("rejects without a note", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /^reject kente/i }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Reject" }));
    await waitFor(() =>
      expect(fake.mutate).toHaveBeenCalledWith(
        expect.objectContaining({ variables: { requestId: REQUEST_ID, approve: false, note: undefined } }),
      ),
    );
  });

  it("shows the decision note and date for decided requests", async () => {
    renderPage();
    await screen.findAllByText("Kente Corner");
    await userEvent.click(screen.getByRole("button", { name: "Approved" }));
    expect(await screen.findByText("Fine by us")).toBeInTheDocument();
    expect(screen.getByText(/^Decided /)).toBeInTheDocument();
    expect(screen.queryByText(/will be unpublished/)).not.toBeInTheDocument();
    expectNoIds();
  });
});
