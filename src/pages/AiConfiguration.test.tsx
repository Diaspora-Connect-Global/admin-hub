import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import AiConfiguration from "./AiConfiguration";

const POST_ID = "3c2b1a09-8f7e-4d6c-9b5a-493827160504";

// Every value a hook returns is the same object on every render.
const mocks = vi.hoisted(() => ({
  auth: { isSystemAdmin: true, isAuthenticated: true },
  config: { data: undefined as unknown, loading: false, refetch: (): void => undefined },
  job: { data: undefined as unknown, loading: false },
  posts: {
    data: {
      adminListPosts: {
        items: [
          {
            id: "3c2b1a09-8f7e-4d6c-9b5a-493827160504",
            text: "Looking for a nurse job in Kumasi this spring",
            authorName: "Abena Owusu",
            createdAt: "2026-12-01T09:00:00.000Z",
          },
        ],
      },
    },
    loading: false,
  },
  noPosts: { data: undefined as unknown, loading: false },
  classify: vi.fn(),
  classifyState: { loading: false, data: undefined as unknown, reset: (): void => undefined },
  mutation: () => [vi.fn(), { loading: false }],
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("@/hooks/auth/useAdminAuth", () => ({ useAdminAuth: () => mocks.auth }));
vi.mock("@/components/layout/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/settings/SettingsTabs", () => ({ SettingsTabs: (): null => null }));
vi.mock("@/components/admin/AiClassifierConfigModal", () => ({ AiClassifierConfigModal: (): null => null }));
vi.mock("@/hooks/useDebouncedValue", () => ({ useDebouncedValue: <T,>(value: T) => value }));
vi.mock("@/hooks/admin", () => ({
  useAiGetClassifierConfig: () => mocks.config,
  useAiSetPrimaryProvider: mocks.mutation,
  useAiStartBackfill: mocks.mutation,
  useAiGetBackfillJob: () => mocks.job,
  useAiClassifyPost: () => [mocks.classify, mocks.classifyState],
  useAdminListPosts: (_filter: unknown, options: { skip?: boolean }) => (options.skip ? mocks.noPosts : mocks.posts),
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
  mocks.classify.mockReset().mockResolvedValue({ data: {} });
});

describe("AiConfiguration re-classifies a post picked by its text", () => {
  it("never asks for a post id", async () => {
    render(
      <MemoryRouter>
        <AiConfiguration />
      </MemoryRouter>,
    );
    expect(screen.queryByPlaceholderText(/post id|uuid/i)).not.toBeInTheDocument();
    const reclassify = screen.getByRole("button", { name: /re-classify/i });
    expect(reclassify).toBeDisabled();

    await userEvent.type(screen.getByRole("searchbox", { name: "Post" }), "nurse");
    const option = screen.getByRole("button", { name: /looking for a nurse job/i });
    expect(option).toHaveTextContent("Abena Owusu");
    await userEvent.click(option);
    expect(document.body.textContent).not.toContain(POST_ID);

    await userEvent.click(reclassify);
    expect(mocks.classify).toHaveBeenCalledWith({ variables: { postId: POST_ID } });
  });
});
