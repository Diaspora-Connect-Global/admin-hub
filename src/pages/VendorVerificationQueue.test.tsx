import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import type { ReactNode } from "react";
import { cleanup, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import VendorVerificationQueue from "./VendorVerificationQueue";
import { fake, expectNoIds } from "@/test/fakeApollo";

const VENDOR_ID = "a1b2c3d4-0000-4e5f-8a9b-0c1d2e3f4a5b";
const VENDOR_2_ID = "b2c3d4e5-1111-4f6a-9b0c-1d2e3f4a5b6c";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@apollo/client/react", async () => (await import("@/test/fakeApollo")).fakeApolloModule);
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }), toast }));
vi.mock("@/components/layout/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/layout/SectionTabs", () => ({ SectionTabs: (): null => null }));

const doc = (type: string, status: string, extra: Record<string, unknown> = {}) => ({
  type,
  status,
  required: type !== "BUSINESS_REGISTRATION",
  fileName: status === "NOT_SUBMITTED" ? null : `${type.toLowerCase()}.pdf`,
  uploadedAt: status === "NOT_SUBMITTED" ? null : "2026-12-08T10:00:00.000Z",
  reviewedAt: null as string | null,
  rejectionReason: null as string | null,
  attempt: status === "NOT_SUBMITTED" ? 0 : 1,
  contentType: "application/pdf",
  sizeBytes: 2048,
  viewUrl: status === "NOT_SUBMITTED" ? null : `https://storage.example/${type}?sig=one`,
  ...extra,
});

const item = (id: string, name: string) => ({
  vendor: { id, displayName: name, type: "BUSINESS", offering: "BOTH", logoUrl: null as string | null },
  status: "IN_REVIEW",
  lastSubmittedAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
  documents: [doc("GOVERNMENT_ID", "IN_REVIEW"), doc("PROOF_OF_ADDRESS", "APPROVED"), doc("BUSINESS_REGISTRATION", "NOT_SUBMITTED"), doc("TAX_ID", "REJECTED")],
});

const detailPayload = (viewSuffix = "one") => ({
  adminVendorVerification: {
    vendor: item(VENDOR_ID, "Kente Corner").vendor,
    status: "IN_REVIEW",
    verifiedChecks: ["ID_VERIFIED"],
    documents: [
      doc("GOVERNMENT_ID", "IN_REVIEW", { viewUrl: `https://storage.example/GOVERNMENT_ID?sig=${viewSuffix}` }),
      doc("PROOF_OF_ADDRESS", "APPROVED", { reviewedAt: "2026-12-08T12:00:00.000Z" }),
      doc("BUSINESS_REGISTRATION", "NOT_SUBMITTED"),
      doc("TAX_ID", "REJECTED", { attempt: 2, rejectionReason: "Document has expired" }),
    ],
  },
});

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

const queueCalls: Record<string, unknown>[] = [];

beforeEach(() => {
  fake.reset();
  toast.mockClear();
  queueCalls.length = 0;
  fake.queries.AdminVendorVerificationQueue = (vars) => {
    queueCalls.push(vars);
    if (vars.after) return { adminVendorVerificationQueue: { items: [item(VENDOR_2_ID, "Accra Crafts")], nextCursor: null } };
    return { adminVendorVerificationQueue: { items: [item(VENDOR_ID, "Kente Corner")], nextCursor: "cursor-1" } };
  };
  fake.queries.AdminVendorVerification = () => detailPayload();
  fake.mutate.mockResolvedValue({ data: { adminApproveVendorDocument: { type: "GOVERNMENT_ID" }, adminRejectVendorDocument: { type: "GOVERNMENT_ID" } } });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <VendorVerificationQueue />
    </MemoryRouter>,
  );

async function openDetail() {
  renderPage();
  await userEvent.click(await screen.findByRole("button", { name: /^review/i }));
  return screen.findByRole("dialog");
}

describe("vendor document review queue", () => {
  it("lists vendors waiting for review with name, type, offering, status chips and no ids", async () => {
    renderPage();
    const name = (await screen.findAllByText("Kente Corner"))[0];
    const row = name.closest("li") as HTMLElement;
    expect(row.textContent).toContain("Business");
    expect(row.textContent).toContain("Products and services");
    expect(row.textContent).toMatch(/3 hours ago|hace 3 horas/i);
    expect(within(row).getByText("Approved")).toBeInTheDocument();
    expect(within(row).getByText("Not submitted")).toBeInTheDocument();
    expect(within(row).getByText("Rejected")).toBeInTheDocument();
    expect(queueCalls[0]).toMatchObject({ status: "IN_REVIEW", first: 25 });
    expectNoIds();
  });

  it("switches filter and appends the next page with Load more", async () => {
    renderPage();
    await screen.findAllByText("Kente Corner");
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect((await screen.findAllByText("Accra Crafts")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Kente Corner").length).toBeGreaterThan(0);
    expect(queueCalls.some((v) => v.after === "cursor-1")).toBe(true);
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Action needed" }));
    await waitFor(() => expect(queueCalls.some((v) => v.status === "ACTION_NEEDED")).toBe(true));
    expectNoIds();
  });
});

describe("vendor verification detail", () => {
  it("shows all four documents, earned checks, and decision buttons only for documents in review", async () => {
    const panel = await openDetail();
    expect(await within(panel).findByText("ID verified")).toBeInTheDocument();
    for (const label of ["Government ID", "Proof of address", "Business registration", "Tax ID"]) {
      expect(within(panel).getByRole("group", { name: label })).toBeInTheDocument();
    }
    const business = within(panel).getByRole("group", { name: "Business registration" });
    expect(business.textContent).toContain("Optional");
    expect(business.textContent).toContain("Not submitted");
    expect(within(business).queryByRole("button")).not.toBeInTheDocument();

    const tax = within(panel).getByRole("group", { name: "Tax ID" });
    expect(tax.textContent).toContain("Submission number 2");
    expect(tax.textContent).toContain("Document has expired");
    expect(within(tax).queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();

    const gov = within(panel).getByRole("group", { name: "Government ID" });
    expect(within(gov).getByRole("button", { name: "Approve" })).toBeInTheDocument();
    expect(within(gov).getByRole("button", { name: "Reject" })).toBeInTheDocument();
    expect(gov.textContent).toContain("government_id.pdf");
    expectNoIds();
  });

  it("approves with the vendor and document type", async () => {
    const panel = await openDetail();
    const gov = await within(panel).findByRole("group", { name: "Government ID" });
    await userEvent.click(within(gov).getByRole("button", { name: "Approve" }));
    await waitFor(() =>
      expect(fake.mutate).toHaveBeenCalledWith(expect.objectContaining({ variables: { vendorId: VENDOR_ID, type: "GOVERNMENT_ID" } })),
    );
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Government ID approved." })));
  });

  it("requires a reason to reject, offers quick picks, and sends the reason", async () => {
    const panel = await openDetail();
    const gov = await within(panel).findByRole("group", { name: "Government ID" });
    await userEvent.click(within(gov).getByRole("button", { name: "Reject" }));
    const dialog = await screen.findByRole("dialog", { name: /reject government id/i });
    const submit = within(dialog).getByRole("button", { name: "Reject document" });
    expect(submit).toBeDisabled();

    await userEvent.type(within(dialog).getByLabelText("Reason"), "bad");
    expect(submit).toBeDisabled();

    await userEvent.click(within(dialog).getByRole("button", { name: "Image is blurry or cut off" }));
    expect(within(dialog).getByLabelText("Reason")).toHaveValue("Image is blurry or cut off");
    expect(submit).toBeEnabled();
    await userEvent.click(submit);

    await waitFor(() =>
      expect(fake.mutate).toHaveBeenCalledWith(
        expect.objectContaining({ variables: { vendorId: VENDOR_ID, type: "GOVERNMENT_ID", reason: "Image is blurry or cut off" } }),
      ),
    );
  });

  it("toasts the server's message when a decision fails", async () => {
    fake.mutate.mockResolvedValue({ error: { message: "This document is not in review." } });
    const panel = await openDetail();
    const gov = await within(panel).findByRole("group", { name: "Government ID" });
    await userEvent.click(within(gov).getByRole("button", { name: "Approve" }));
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: "This document is not in review.", variant: "destructive" })),
    );
  });

  it("opens the document in a new tab with noopener, using the current link when fresh", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const panel = await openDetail();
    const gov = await within(panel).findByRole("group", { name: "Government ID" });
    await userEvent.click(within(gov).getByRole("button", { name: "Open document" }));
    await waitFor(() => expect(open).toHaveBeenCalledWith("https://storage.example/GOVERNMENT_ID?sig=one", "_blank", "noopener,noreferrer"));
  });

  it("fetches a fresh link when the data is older than about 4 minutes", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const panel = await openDetail();
    const gov = await within(panel).findByRole("group", { name: "Government ID" });
    fake.queries.AdminVendorVerification = () => detailPayload("two");
    const real = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(real + 5 * 60 * 1000);
    await userEvent.click(within(gov).getByRole("button", { name: "Open document" }));
    await waitFor(() => expect(open).toHaveBeenCalledWith("https://storage.example/GOVERNMENT_ID?sig=two", "_blank", "noopener,noreferrer"));
  });
});
