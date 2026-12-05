import { describe, it, expect, vi, beforeAll } from "vitest";
import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import ContentModeration from "./ContentModeration";

const REPORT_ID = "4e1d2c3b-5a69-4f7e-8d9c-0b1a2f3e4d5c";
const POST_ID = "7a6b5c4d-3e2f-4a1b-9c8d-7e6f5a4b3c2d";
const REPORTER_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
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
  status: "PENDING",
  createdAt: "2026-12-03T08:00:00.000Z",
};

vi.mock("@/hooks/admin", () => ({
  useGetReports: () => ({
    data: { getReports: { items: [report], total: 1, limit: 20, offset: 0 } },
    loading: false,
    refetch: vi.fn(),
  }),
  useUpdateReportStatus: () => [vi.fn(), { loading: false }],
  useAdminRemoveContent: () => [vi.fn(), { loading: false }],
  useBulkRemoveContent: () => [vi.fn(), { loading: false }],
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

describe("ContentModeration never shows internal ids", () => {
  it("names the report by reporter and kind, in the list and the detail panel", async () => {
    render(
      <MemoryRouter>
        <ContentModeration />
      </MemoryRouter>,
    );

    const row = screen.getByText("Spam").closest("tr") as HTMLElement;
    expect(within(row).getByText("Ama Mensah")).toBeInTheDocument();
    expect(within(row).getAllByText("Post").length).toBeGreaterThan(0);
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
});
