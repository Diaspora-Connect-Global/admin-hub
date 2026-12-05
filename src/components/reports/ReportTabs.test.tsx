import { describe, it, expect, vi, beforeAll } from "vitest";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import { Tabs } from "@/components/ui/tabs";
import { DisputesReportTab } from "./DisputesReportTab";
import { EscrowReportTab } from "./EscrowReportTab";
import { SystemReportTab } from "./SystemReportTab";
import { ChatsReportTab } from "./ChatsReportTab";

const DISPUTE_ID = "d1500000-aaaa-4bbb-8ccc-123456789abc";
const ESCROW_ID = "0b7c4d2e-1f3a-4b5c-8d9e-0a1b2c3d4e5f";
const INTENT_ID = "9f8e7d6c-5b4a-4c3d-9e2f-1a0b9c8d7e6f";
const EVENT_ID = "e7e7e7e7-0000-4aaa-8bbb-cccccccccccc";
const RESOURCE_ID = "3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c";
const CHAT_ID = "5c4b3a29-1807-4f6e-9d5c-4b3a29180765";

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

function inTab(value: string, children: ReactNode) {
  return render(
    <MemoryRouter>
      <Tabs value={value}>{children}</Tabs>
    </MemoryRouter>,
  );
}

/** First 8 characters of an id: what the old truncated columns showed. */
const shortId = (id: string) => id.slice(0, 8);

describe("report tabs never show internal ids", () => {
  it("disputes", () => {
    const { container } = inTab(
      "disputes",
      <DisputesReportTab
        disputeSummary={{ total: 1, open: 1, resolved: 0, resolutionRate: 0, avgResolutionDays: null }}
        disputeStatusData={[]}
        disputes={[
          { id: DISPUTE_ID, escrowId: ESCROW_ID, paymentIntentId: INTENT_ID, status: "OPEN", reason: "Item never arrived", createdAt: "2026-12-02T09:00:00.000Z" },
        ]}
      />,
    );
    expect(screen.getByText("Item never arrived")).toBeInTheDocument();
    for (const id of [DISPUTE_ID, ESCROW_ID, INTENT_ID]) expect(container.textContent).not.toContain(shortId(id));
  });

  it("escrow", () => {
    const { container } = inTab(
      "escrow",
      <EscrowReportTab
        escrowSummary={{ totalValue: 120, pendingCount: 1, releasedCount: 0, currency: "GHS" }}
        escrowStatusData={[]}
        escrows={[{ id: ESCROW_ID, amount: 120, currency: "GHS", status: "HELD", createdAt: "2026-12-01T10:00:00.000Z" }]}
      />,
    );
    expect(screen.getAllByText(/120\.00/).length).toBeGreaterThan(0);
    expect(container.textContent).not.toContain(shortId(ESCROW_ID));
    expect(screen.queryByText(/transaction id/i)).not.toBeInTheDocument();
  });

  it("system audit events, including a resource with no name", () => {
    const { container } = inTab(
      "system",
      <SystemReportTab
        systemHealthPieData={[]}
        services={[]}
        auditItems={[
          { id: EVENT_ID, actorLabel: "Ama Mensah", action: "FREEZE", resourceType: "ESCROW", resourceId: RESOURCE_ID, createdAt: "2026-12-03T08:00:00.000Z" },
        ]}
      />,
    );
    expect(screen.getByText("Ama Mensah")).toBeInTheDocument();
    expect(screen.getByText("ESCROW")).toBeInTheDocument();
    expect(container.textContent).not.toContain(shortId(EVENT_ID));
    expect(container.textContent).not.toContain(shortId(RESOURCE_ID));
  });

  it("active chats", () => {
    const { container } = inTab(
      "chats",
      <ChatsReportTab
        chatPeriod="last_30_days"
        setChatPeriod={vi.fn()}
        chatAnalyticsLoading={false}
        chatAnalyticsData={null}
        chatVolumeByDay={[]}
        chatTypePieData={[]}
        topActiveChats={[
          { chatId: CHAT_ID, chatName: "Accra Tech Meetup", chatType: "GROUP", memberCount: 12, messageCount: 40, lastActiveAt: "2026-12-04T10:00:00.000Z" },
        ]}
      />,
    );
    expect(screen.getByText("Accra Tech Meetup")).toBeInTheDocument();
    expect(container.textContent).not.toContain(shortId(CHAT_ID));
    expect(screen.queryByText(/chat id/i)).not.toBeInTheDocument();
  });
});
