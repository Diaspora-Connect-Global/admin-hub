import { describe, it, expect, vi, beforeAll } from "vitest";
import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import ChatManagement from "./ChatManagement";

const GROUP_CONV_ID = "5c4b3a29-1807-4f6e-9d5c-4b3a29180765";
const ORPHAN_CONV_ID = "6d5c4b3a-2918-4a7f-8e6d-5c4b3a291876";
const FLAGGER_ID = "8f7e6d5c-4b3a-4291-8f7e-6d5c4b3a2918";
const DM_CONV_ID = "7e6d5c4b-3a29-4180-9f7e-6d5c4b3a2918";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("@/components/layout/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/settings/PrivateReplySettingsCard", () => ({ PrivateReplySettingsCard: (): null => null }));
vi.mock("@/hooks/useUserLabels", () => ({
  useUserLabels: () => new Map([[FLAGGER_ID, "Kofi Boateng"]]),
}));

const flagged = [
  { id: "f1", conversationId: GROUP_CONV_ID, status: "FLAGGED", flaggedBy: FLAGGER_ID, flagReason: "Harassment", createdAt: "2026-12-04T10:00:00.000Z" },
  { id: "f2", conversationId: ORPHAN_CONV_ID, status: "FLAGGED", flagReason: "Spam", createdAt: "2026-12-04T11:00:00.000Z" },
];

vi.mock("@/hooks/admin", () => ({
  useGetFlaggedConversations: () => ({
    data: { getFlaggedConversations: { conversations: flagged, total: 2 } },
    loading: false,
    refetch: vi.fn(),
  }),
  useListDMConversations: () => ({
    data: {
      listDMConversations: {
        items: [{ id: DM_CONV_ID, participant1Name: "Ama Mensah", participant2Name: "Yaw Owusu", messageCount: 9, flagged: false }],
        total: 1,
      },
    },
    loading: false,
  }),
  useListGroupConversations: () => ({
    data: {
      listGroupConversations: {
        items: [{ id: GROUP_CONV_ID, name: "Accra Tech Meetup", memberCount: 12, messageCount: 40, flagged: true }],
        total: 1,
      },
    },
    loading: false,
  }),
  useGetConversationMembers: () => ({ data: undefined as unknown, loading: false }),
  useReviewConversation: () => [vi.fn(), { loading: false }],
  useBanUserFromConversation: () => [vi.fn(), { loading: false }],
  useGetChatVolumeAnalytics: () => ({ data: undefined as unknown, loading: false }),
  useGetChatSettings: () => ({ data: undefined as unknown, loading: false }),
  useUpdateChatSetting: () => [vi.fn(), { loading: false }],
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

describe("ChatManagement never shows internal ids", () => {
  it("names who flagged a chat and which chat it is", async () => {
    render(
      <MemoryRouter>
        <ChatManagement />
      </MemoryRouter>,
    );

    // Dashboard tab: the flagger is named, never shown as an id.
    expect(screen.getAllByText("Kofi Boateng").length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toContain(FLAGGER_ID);

    await userEvent.click(screen.getByRole("tab", { name: /flagged chats/i }));
    const harassmentRow = (await screen.findByText("Harassment")).closest("tr") as HTMLElement;
    expect(within(harassmentRow).getByText("Accra Tech Meetup")).toBeInTheDocument();
    expect(within(harassmentRow).getByText("Kofi Boateng")).toBeInTheDocument();
    // A chat that is not in the loaded DM/group lists still gets a neutral name.
    const spamRow = screen.getByText("Spam").closest("tr") as HTMLElement;
    expect(within(spamRow).getByText("Conversation")).toBeInTheDocument();
    const table = harassmentRow.closest("table") as HTMLElement;
    expect(table.textContent).not.toContain(GROUP_CONV_ID);
    expect(table.textContent).not.toContain(ORPHAN_CONV_ID);
    expect(within(table).queryByText(/conversation id/i)).not.toBeInTheDocument();
  });

  // Flags carry no message reference, so the only way to delete one was to type a
  // message id nobody can see. Picking one would mean reading private chats.
  it("offers no way to delete a message by id", async () => {
    const prompt = vi.spyOn(window, "prompt");
    render(
      <MemoryRouter>
        <ChatManagement />
      </MemoryRouter>,
    );

    for (const name of [/conversation actions/i, /group actions/i]) {
      await userEvent.click(screen.getAllByRole("button", { name })[0]);
      const menu = await screen.findByRole("menu");
      expect(within(menu).queryByRole("menuitem", { name: /delete message/i })).not.toBeInTheDocument();
      await userEvent.keyboard("{Escape}");
    }
    expect(screen.queryByText(/delete message/i)).not.toBeInTheDocument();
    expect(prompt).not.toHaveBeenCalled();
    prompt.mockRestore();
  });
});
