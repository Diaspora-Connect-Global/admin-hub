import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import i18n from "@/i18n";
import ContentModeration from "./ContentModeration";

const REPORT_ID = "4e1d2c3b-5a69-4f7e-8d9c-0b1a2f3e4d5c";
const POST_ID = "7a6b5c4d-3e2f-4a1b-9c8d-7e6f5a4b3c2d";
const REPORTER_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

const mocks = vi.hoisted(() => ({
  toast: vi.fn(),
  updateReportStatus: vi.fn(),
  refetch: vi.fn(),
  getReportsArgs: [] as Array<Record<string, unknown>>,
  items: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }), toast: mocks.toast }));
vi.mock("@/components/layout/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/layout/SectionTabs", () => ({ SectionTabs: (): null => null }));
vi.mock("@/hooks/useUserLabels", () => ({
  useUserLabels: () => new Map([[REPORTER_ID, "Ama Mensah"]]),
}));

const report = {
  id: REPORT_ID,
  reporterId: REPORTER_ID,
  targetType: "POST",
  targetId: POST_ID,
  reason: "Spam",
  description: "Selling fake tickets",
  status: "OPEN",
  createdAt: "2026-12-03T08:00:00.000Z",
};

vi.mock("@/hooks/admin", () => ({
  useGetReports: (args: Record<string, unknown>) => {
    mocks.getReportsArgs.push(args);
    return {
      data: { getReports: { items: mocks.items, total: mocks.items.length, limit: 50, offset: 0 } },
      loading: false,
      refetch: mocks.refetch,
    };
  },
  useUpdateReportStatus: () => [mocks.updateReportStatus, { loading: false }],
  useAdminRemoveContent: () => [vi.fn(), { loading: false }],
  useBulkRemoveContent: () => [vi.fn(), { loading: false }],
}));

beforeAll(async () => {
  await i18n.changeLanguage("en");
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
  mocks.toast.mockReset();
  mocks.updateReportStatus.mockReset();
  mocks.refetch.mockReset();
  mocks.getReportsArgs.length = 0;
  mocks.items = [report];
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <ContentModeration />
    </MemoryRouter>,
  );

const reportRow = () => screen.getByText("Spam").closest("tr") as HTMLElement;

describe("ContentModeration never shows internal ids", () => {
  it("names the report by reporter and kind, in the list and the detail panel", async () => {
    renderPage();

    const row = reportRow();
    expect(within(row).getByText("Ama Mensah")).toBeInTheDocument();
    expect(within(row).getAllByText("Post").length).toBeGreaterThan(0);
    expect(within(row).getByText("Open")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(REPORT_ID.slice(0, 8));
    expect(document.body.textContent).not.toContain(POST_ID);
    expect(screen.queryByText(/report id/i)).not.toBeInTheDocument();

    await userEvent.click(within(row).getByRole("button", { name: /^view$/i }));
    const panel = await screen.findByRole("dialog");
    expect(within(panel).getByText(/selling fake tickets/i)).toBeInTheDocument();
    expect(panel.textContent).not.toContain(REPORT_ID.slice(0, 8));
    expect(panel.textContent).not.toContain(POST_ID);
    expect(panel.textContent).not.toContain(REPORTER_ID);
  });

  it("shows an unknown reporter (an erased account) as unknown, not blank and not an id", () => {
    mocks.items = [{ ...report, reporterId: null }];
    renderPage();
    expect(within(reportRow()).getByText("Unknown user")).toBeInTheDocument();
  });
});

describe("ContentModeration resolves and dismisses through the case-backed queue", () => {
  it("sends the gateway's input shape and confirms only when the backend says it worked", async () => {
    mocks.updateReportStatus.mockResolvedValue({ data: { updateReportStatus: { success: true, message: "ok" } } });
    renderPage();

    await userEvent.click(within(reportRow()).getByRole("button", { name: "Resolve report" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/note for other admins/i), "  removed the post  ");
    await userEvent.click(within(dialog).getByRole("button", { name: "Resolve" }));

    expect(mocks.updateReportStatus).toHaveBeenCalledWith({
      variables: { input: { reportId: REPORT_ID, newStatus: "RESOLVED", notes: "removed the post" } },
    });
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ description: "Report resolved." }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("dismisses with the reason as the note", async () => {
    mocks.updateReportStatus.mockResolvedValue({ data: { updateReportStatus: { success: true } } });
    renderPage();

    await userEvent.click(within(reportRow()).getByRole("button", { name: "Dismiss report" }));
    const dialog = await screen.findByRole("dialog");
    const dismiss = within(dialog).getByRole("button", { name: "Dismiss" });
    expect(dismiss).toBeDisabled(); // a reason is required
    await userEvent.type(within(dialog).getByLabelText(/why is no action needed/i), "Not spam");
    await userEvent.click(dismiss);

    expect(mocks.updateReportStatus).toHaveBeenCalledWith({
      variables: { input: { reportId: REPORT_ID, newStatus: "DISMISSED", notes: "Not spam" } },
    });
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ description: "Report dismissed." }));
  });

  it("a refusal (closed by someone else meanwhile) shows the reason, never a success, and keeps the note", async () => {
    mocks.updateReportStatus.mockResolvedValue({
      data: { updateReportStatus: { success: false, message: "Someone else changed this report. Refresh and try again." } },
    });
    renderPage();

    await userEvent.click(within(reportRow()).getByRole("button", { name: "Resolve report" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/note for other admins/i), "my note");
    await userEvent.click(within(dialog).getByRole("button", { name: "Resolve" }));

    expect(mocks.toast).toHaveBeenCalledTimes(1);
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: "destructive", description: expect.stringMatching(/someone else changed/i) }),
    );
    expect(mocks.refetch).toHaveBeenCalled();
    expect(within(screen.getByRole("dialog")).getByLabelText(/note for other admins/i)).toHaveValue("my note");
  });

  it("a GraphQL error resolved under errorPolicy 'all' is not shown as a success", async () => {
    mocks.updateReportStatus.mockResolvedValue({ data: null, error: { message: "Forbidden resource" } });
    renderPage();

    await userEvent.click(within(reportRow()).getByRole("button", { name: "Resolve report" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Resolve" }));

    expect(mocks.toast).toHaveBeenCalledTimes(1);
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive" }));
  });

  it("offers resolve/dismiss on open cases only", () => {
    mocks.items = [
      { ...report, id: "a", reason: "Open one", status: "UNDER_REVIEW" },
      { ...report, id: "b", reason: "Closed one", status: "DISMISSED" },
    ];
    renderPage();
    const open = screen.getByText("Open one").closest("tr") as HTMLElement;
    const closed = screen.getByText("Closed one").closest("tr") as HTMLElement;
    expect(within(open).getByText("In review")).toBeInTheDocument();
    expect(within(open).getByRole("button", { name: "Resolve report" })).toBeInTheDocument();
    expect(within(closed).getByText("Dismissed")).toBeInTheDocument();
    expect(within(closed).queryByRole("button", { name: "Resolve report" })).not.toBeInTheDocument();
  });

  it("filters with values the gateway enums accept", async () => {
    renderPage();
    expect(mocks.getReportsArgs.at(-1)).toMatchObject({ status: undefined, targetType: undefined });

    await userEvent.click(screen.getByRole("combobox", { name: "Status" }));
    await userEvent.click(await screen.findByRole("option", { name: "In review" }));
    expect(mocks.getReportsArgs.at(-1)).toMatchObject({ status: "UNDER_REVIEW" });

    await userEvent.click(screen.getByRole("combobox", { name: "Content Type" }));
    const options = (await screen.findAllByRole("option")).map((o) => o.textContent);
    expect(options).toEqual(["All types", "Post", "Comment", "Person", "Community", "Association"]);
    await userEvent.click(screen.getByRole("option", { name: "Comment" }));
    expect(mocks.getReportsArgs.at(-1)).toMatchObject({ status: "UNDER_REVIEW", targetType: "COMMENT" });
  });
});
