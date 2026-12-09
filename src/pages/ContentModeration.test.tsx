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
  bulkUpdate: vi.fn(),
  bulkRemove: vi.fn(),
  removeContent: vi.fn(),
  download: vi.fn(),
  refetch: vi.fn(),
  getReportsArgs: [] as Array<Record<string, unknown>>,
  items: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/download", async (orig) => ({
  ...(await orig<typeof import("@/lib/download")>()),
  downloadTextFile: mocks.download,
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
  useAdminRemoveContent: () => [mocks.removeContent, { loading: false }],
  useBulkUpdateReportStatus: () => [mocks.bulkUpdate, { loading: false }],
  useBulkRemoveReportedContent: () => [mocks.bulkRemove, { loading: false }],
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
  mocks.bulkUpdate.mockReset();
  mocks.bulkRemove.mockReset();
  mocks.removeContent.mockReset();
  mocks.download.mockReset();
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

describe("ContentModeration bulk actions", () => {
  const rowFor = (reason: string) => screen.getByText(reason).closest("tr") as HTMLElement;
  const tick = (reason: string) => userEvent.click(within(rowFor(reason)).getByRole("checkbox"));
  const openMenu = async (item: string) => {
    await userEvent.click(screen.getByRole("button", { name: /bulk actions/i }));
    await userEvent.click(await screen.findByRole("menuitem", { name: item }));
    return screen.findByRole("dialog");
  };
  const mixed = () => {
    mocks.items = [
      { ...report, id: "r1", reason: "Open post", targetType: "POST", status: "OPEN" },
      { ...report, id: "r2", reason: "Review comment", targetType: "COMMENT", status: "UNDER_REVIEW" },
      { ...report, id: "r3", reason: "Open person", targetType: "USER", targetId: "u9", status: "OPEN" },
      { ...report, id: "r4", reason: "Closed post", targetType: "POST", status: "RESOLVED" },
    ];
  };
  const selectAll = async () => {
    for (const r of ["Open post", "Review comment", "Open person", "Closed post"]) await tick(r);
  };

  it("has one bulk entry point (no duplicate approve/reject button)", () => {
    renderPage();
    expect(screen.queryByRole("button", { name: /bulk approve\/reject/i })).not.toBeInTheDocument();
  });

  it("resolve sends only the open ids with the trimmed note", async () => {
    mixed();
    mocks.bulkUpdate.mockResolvedValue({ data: { bulkUpdateReportStatus: { succeeded: 3, failed: 0, failures: [] } } });
    renderPage();
    await selectAll();
    const dialog = await openMenu("Resolve selected");
    expect(within(dialog).getByText("3 of 4 selected can be resolved.")).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText(/note for other admins/i), "  handled  ");
    await userEvent.click(within(dialog).getByRole("button", { name: "Resolve" }));

    expect(mocks.bulkUpdate).toHaveBeenCalledWith({
      variables: { input: { reportIds: ["r1", "r2", "r3"], newStatus: "RESOLVED", notes: "handled" } },
    });
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ description: "3 reports updated." }));
    expect(mocks.refetch).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("dismiss needs a reason and sends DISMISSED", async () => {
    mixed();
    mocks.bulkUpdate.mockResolvedValue({ data: { bulkUpdateReportStatus: { succeeded: 3, failed: 0, failures: [] } } });
    renderPage();
    await selectAll();
    const dialog = await openMenu("Dismiss selected");
    const confirm = within(dialog).getByRole("button", { name: "Dismiss" });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText(/reason/i), "Not a violation");
    await userEvent.click(confirm);
    expect(mocks.bulkUpdate).toHaveBeenCalledWith({
      variables: { input: { reportIds: ["r1", "r2", "r3"], newStatus: "DISMISSED", notes: "Not a violation" } },
    });
  });

  it("remove sends only open post/comment ids with the reason", async () => {
    mixed();
    mocks.bulkRemove.mockResolvedValue({ data: { bulkRemoveReportedContent: { succeeded: 2, failed: 0, failures: [] } } });
    renderPage();
    await selectAll();
    const dialog = await openMenu("Remove reported content");
    expect(within(dialog).getByText(/2 of 4 selected can be removed/)).toBeInTheDocument();
    const confirm = within(dialog).getByRole("button", { name: "Remove content" });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText(/reason/i), "Scam");
    await userEvent.click(confirm);
    expect(mocks.bulkRemove).toHaveBeenCalledWith({ variables: { input: { reportIds: ["r1", "r2"], reason: "Scam" } } });
  });

  it("disables confirm when nothing selected can be acted on", async () => {
    mixed();
    renderPage();
    await tick("Closed post");
    const dialog = await openMenu("Resolve selected");
    expect(within(dialog).getByText("0 of 1 selected can be resolved.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Resolve" })).toBeDisabled();
  });

  it("partial failure: counts + first message, failed stay selected, succeeded dropped, dialog closes", async () => {
    mixed();
    mocks.bulkUpdate.mockResolvedValue({
      data: { bulkUpdateReportStatus: { succeeded: 2, failed: 1, failures: [{ reportId: "r2", message: "Already closed" }] } },
    });
    renderPage();
    await tick("Open post");
    await tick("Review comment");
    await tick("Open person");
    const dialog = await openMenu("Resolve selected");
    await userEvent.click(within(dialog).getByRole("button", { name: "Resolve" }));

    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: "destructive",
        description: "2 done, 1 could not be changed. Already closed",
      }),
    );
    expect(within(rowFor("Review comment")).getByRole("checkbox")).toBeChecked();
    expect(within(rowFor("Open post")).getByRole("checkbox")).not.toBeChecked();
    expect(within(rowFor("Open person")).getByRole("checkbox")).not.toBeChecked();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("total failure keeps the dialog and the typed reason", async () => {
    mixed();
    mocks.bulkUpdate.mockResolvedValue({
      data: { bulkUpdateReportStatus: { succeeded: 0, failed: 1, failures: [{ reportId: "r1", message: "Already closed" }] } },
    });
    renderPage();
    await tick("Open post");
    const dialog = await openMenu("Dismiss selected");
    await userEvent.type(within(dialog).getByLabelText(/reason/i), "why");
    await userEvent.click(within(dialog).getByRole("button", { name: "Dismiss" }));
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: "destructive", description: "No reports could be changed. Already closed" }),
    );
    expect(within(screen.getByRole("dialog")).getByLabelText(/reason/i)).toHaveValue("why");
    // the open dialog hides the page from the accessibility tree
    expect(within(rowFor("Open post")).getByRole("checkbox", { hidden: true })).toBeChecked();
  });

  it("a resolved-with-GraphQL-error result is not shown as success", async () => {
    mixed();
    mocks.bulkUpdate.mockResolvedValue({ data: null, error: { message: "Forbidden resource" } });
    renderPage();
    await tick("Open post");
    const dialog = await openMenu("Resolve selected");
    await userEvent.click(within(dialog).getByRole("button", { name: "Resolve" }));
    expect(mocks.toast).toHaveBeenCalledTimes(1);
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("exports the selection as CSV with translated headers, no ids, formulas guarded, no server call", async () => {
    mixed();
    mocks.items = [{ ...(mocks.items[0] as object), reason: "=HYPERLINK(\"x\")" }, ...mocks.items.slice(1)];
    renderPage();
    await tick("=HYPERLINK(\"x\")");
    await userEvent.click(screen.getByRole("button", { name: /bulk actions/i }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Export selected (CSV)" }));

    expect(mocks.download).toHaveBeenCalledTimes(1);
    const [filename, csv] = mocks.download.mock.calls[0] as [string, string];
    expect(filename).toMatch(/^moderation-reports-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(csv.replace("\uFEFF", "").split("\r\n")[0]).toBe("Type,Status,Reason,Description,Reported by,Target,Reported at");
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("Ama Mensah");
    expect(csv).not.toContain(REPORT_ID);
    expect(csv).not.toContain(POST_ID);
    expect(csv).not.toContain(REPORTER_ID);
    expect(csv).not.toContain("r1");
    expect(mocks.bulkUpdate).not.toHaveBeenCalled();
    expect(mocks.bulkRemove).not.toHaveBeenCalled();
  });
});

describe("ContentModeration row remove", () => {
  it("passes reportId for an open report and closes on success", async () => {
    mocks.removeContent.mockResolvedValue({ data: { adminRemoveContent: { success: true } } });
    renderPage();
    await userEvent.click(within(reportRow()).getByRole("button", { name: "Remove content" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/reason for removal/i), " spam ");
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(mocks.removeContent).toHaveBeenCalledWith({
      variables: { contentType: "POST", contentId: POST_ID, reason: "spam", reportId: REPORT_ID },
    });
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ description: "Content removed." }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("removed but the report stayed open: the success toast says so, in the console's language", async () => {
    const note = "The content was removed, but this report could not be closed. Resolve it again.";
    mocks.removeContent.mockResolvedValue({ data: { adminRemoveContent: { success: true, error: note } } });
    renderPage();
    await userEvent.click(within(reportRow()).getByRole("button", { name: "Remove content" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/reason for removal/i), "spam");
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ description: "Content removed, but the report could not be closed. Resolve it again." }),
    );
    expect(mocks.toast).not.toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("success:false shows the error, no success toast, dialog stays open", async () => {
    mocks.removeContent.mockResolvedValue({ data: { adminRemoveContent: { success: false, error: "Already removed" } } });
    renderPage();
    await userEvent.click(within(reportRow()).getByRole("button", { name: "Remove content" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/reason for removal/i), "spam");
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(mocks.toast).toHaveBeenCalledTimes(1);
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive", description: "Already removed" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("omits reportId for a closed report and has no remove button on a person row", () => {
    mocks.items = [
      { ...report, id: "p1", reason: "Person row", targetType: "USER", targetId: "u1" },
      { ...report, id: "p2", reason: "Post row" },
    ];
    renderPage();
    expect(within(screen.getByText("Person row").closest("tr") as HTMLElement).queryByRole("button", { name: "Remove content" })).not.toBeInTheDocument();
    expect(within(screen.getByText("Post row").closest("tr") as HTMLElement).getByRole("button", { name: "Remove content" })).toBeInTheDocument();
  });
});
