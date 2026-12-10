import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ApolloClient, ApolloLink, InMemoryCache, Observable } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import i18n from "@/i18n";
import ActivityLog from "./ActivityLog";
import { Tabs } from "@/components/ui/tabs";
import { UserActivityTab } from "@/components/user/UserActivityTab";
import { appLabel, argsToRows, humanizeCode, maskIds } from "@/components/activity/activityLogFormat";

vi.mock("@/components/layout/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const ACTOR_ID = "a1111111-1111-4111-8111-111111111111";
const TARGET_ID = "b2222222-2222-4222-8222-222222222222";
const POST_ID = "c3333333-3333-4333-8333-333333333333";
const OTHER_ID = "d4444444-4444-4444-8444-444444444444";
const NEXT_ID = "e5555555-5555-4555-8555-555555555555";
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

type Vars = { filter?: Record<string, unknown>; limit?: number; cursor?: string };
let respond: (vars: Vars) => unknown;
const calls: Vars[] = [];

const entry = (over: Record<string, unknown> = {}) => ({
  __typename: "ActivityLogEntry",
  id: "row-1",
  occurredAt: "2026-12-10T10:00:00.000Z",
  actorKind: "USER",
  actorUserId: ACTOR_ID,
  actorLabel: "Ama Mensah",
  actorEmail: null as string | null,
  action: "createPost",
  actionLabel: "Create post",
  operationType: "MUTATION",
  targetType: "Post",
  targetUserId: TARGET_ID,
  targetLabel: "Kofi Boateng",
  argsJson: JSON.stringify({ postId: POST_ID, body: "hello", nested: { owner: OTHER_ID, tags: ["a", POST_ID] } }),
  outcome: "SUCCESS",
  errorCode: null as string | null,
  durationMs: 12,
  clientApp: "web",
  ipAddress: "203.0.113.7",
  userAgent: `Mozilla/5.0 (session ${OTHER_ID})`,
  ...over,
});

const page = (items: unknown[], nextCursor: string | null = null) => ({
  data: { adminActivityLog: { __typename: "ActivityLogPage", items, nextCursor } },
});

const link = new ApolloLink(
  (op) =>
    new Observable((obs) => {
      calls.push(op.variables as Vars);
      Promise.resolve().then(() => {
        try {
          obs.next(respond(op.variables as Vars) as never);
          obs.complete();
        } catch (e) {
          obs.error(e);
        }
      });
    }),
);

const renderWith = (ui: ReactNode) => {
  const client = new ApolloClient({ cache: new InMemoryCache(), link });
  return render(
    <ApolloProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </ApolloProvider>,
  );
};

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
  calls.length = 0;
  respond = () => page([entry()]);
});

const lastFilter = () => calls[calls.length - 1]?.filter ?? {};

describe("ActivityLog page", () => {
  it("renders the rows of the response and never a uuid", async () => {
    renderWith(<ActivityLog />);
    expect((await screen.findAllByText("Create post")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Ama Mensah").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Kofi Boateng").length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(UUID_RE);
    expect(calls[0]).toMatchObject({ limit: 50 });
    expect(calls[0].cursor).toBeUndefined();
  });

  it("changes the query variables when filters change", async () => {
    const user = userEvent.setup();
    renderWith(<ActivityLog />);
    await screen.findAllByText("Create post");

    await user.click(screen.getByRole("combobox", { name: "Outcome" }));
    await user.click(await screen.findByRole("option", { name: "Failure" }));
    await waitFor(() => expect(lastFilter()).toMatchObject({ outcome: "FAILURE" }));

    await user.type(screen.getByLabelText("Action"), "banUser");
    await waitFor(() => expect(lastFilter()).toMatchObject({ outcome: "FAILURE", action: "banUser" }));

    await user.type(screen.getByLabelText("Email or phone"), "ama@example.org");
    await waitFor(() => expect(lastFilter()).toMatchObject({ identifier: "ama@example.org" }));

    await user.click(screen.getByRole("combobox", { name: "Date range" }));
    await user.click(await screen.findByRole("option", { name: "Last 7 days" }));
    await waitFor(() => expect(typeof lastFilter().from).toBe("string"));
  });

  it("'Load more' passes the cursor and appends the next page", async () => {
    respond = (vars) =>
      vars.cursor === "CUR-2"
        ? page([entry({ id: "row-2", actionLabel: "Delete post", action: "deletePost" })], null)
        : page([entry()], "CUR-2");
    const user = userEvent.setup();
    renderWith(<ActivityLog />);
    await screen.findAllByText("Create post");

    await user.click(screen.getByRole("button", { name: "Load more" }));
    await waitFor(() => expect(calls.some((c) => c.cursor === "CUR-2")).toBe(true));
    expect((await screen.findAllByText("Delete post")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Create post").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("shows an error state, not an empty table, when the request fails", async () => {
    respond = () => ({ errors: [{ message: "Forbidden resource" }] });
    renderWith(<ActivityLog />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("No activity found")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("shows the empty state for a genuinely empty page", async () => {
    respond = () => page([]);
    renderWith(<ActivityLog />);
    expect(await screen.findByText("No activity found")).toBeInTheDocument();
  });

  it("masks every uuid in the details dialog and links to the user pages", async () => {
    const user = userEvent.setup();
    renderWith(<ActivityLog />);
    const rows = await screen.findAllByText("Create post");
    await user.click(rows[0]);
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByText("postId")).toBeInTheDocument();
    expect(within(dialog).getByText("nested.owner")).toBeInTheDocument();
    expect(within(dialog).getAllByText("Linked record").length).toBeGreaterThanOrEqual(3);
    expect(within(dialog).getByText("hello")).toBeInTheDocument();
    // No uuid anywhere in the whole document, dialog and page together.
    expect(document.body.textContent).not.toMatch(UUID_RE);
    expect(document.body.innerHTML).not.toContain(ACTOR_ID.slice(0, 8) + " ");

    const actorLink = within(dialog).getByRole("link", { name: "Open the person who did it" });
    expect(actorLink).toHaveAttribute("href", `/users/${ACTOR_ID}`);
    expect(within(dialog).getByRole("link", { name: "Open the person it was done to" })).toHaveAttribute(
      "href",
      `/users/${TARGET_ID}`,
    );
  });
});

describe("UserActivityTab", () => {
  it("switches between actorUserId and targetId", async () => {
    const user = userEvent.setup();
    renderWith(
      <Tabs defaultValue="activity">
        <UserActivityTab userId={ACTOR_ID} />
      </Tabs>,
    );
    await screen.findAllByText("Create post");
    expect(lastFilter()).toEqual({ actorUserId: ACTOR_ID });

    await user.click(screen.getByRole("button", { name: "Done to this user" }));
    await waitFor(() => expect(lastFilter()).toEqual({ targetId: ACTOR_ID }));
    expect(screen.getByRole("button", { name: "Done to this user" })).toHaveAttribute("aria-pressed", "true");
    expect(document.body.textContent).not.toMatch(UUID_RE);

    await user.click(screen.getByRole("button", { name: "Done by this user" }));
    await waitFor(() => expect(lastFilter()).toEqual({ actorUserId: ACTOR_ID }));
  });
});

describe("page views (CLIENT)", () => {
  it("renders route and time on page, masks ids, and the filter offers Pages opened", async () => {
    respond = () =>
      page([
        entry({
          id: "pv-1",
          operationType: "CLIENT",
          action: "PAGE_VIEW",
          actionLabel: "PAGE_VIEW",
          targetUserId: null,
          targetLabel: null,
          argsJson: JSON.stringify({ route: `/communities/[id]/${POST_ID}`, visibleMs: 134000, totalMs: 3700000 }),
        }),
      ]);
    const user = userEvent.setup();
    renderWith(<ActivityLog />);
    const rows = await screen.findAllByText("Opened page");
    expect(screen.getAllByText(/\/communities\/\[id\]\/Linked record · 2 min 14 s on page/).length).toBeGreaterThan(0);
    await user.click(rows[0]);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("2 min 14 s")).toBeInTheDocument();
    expect(within(dialog).getByText("1 h 01 min")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(UUID_RE);
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("combobox", { name: "Operation type" }));
    await user.click(await screen.findByRole("option", { name: "Pages opened" }));
    await waitFor(() => expect(lastFilter()).toMatchObject({ operationType: "CLIENT" }));
  });
});

describe("masking helpers", () => {
  it("masks uuids in text, keys and nested values; leaves other values", () => {
    expect(maskIds(`user ${NEXT_ID} did it`, "X")).toBe("user X did it");
    expect(maskIds(NEXT_ID, "X")).toBe("X");
    const rows = argsToRows(JSON.stringify({ [NEXT_ID]: 1, list: [POST_ID], n: 3, none: null }), "X");
    expect(rows).toEqual([
      { key: "X", value: "1" },
      { key: "list[0]", value: "X" },
      { key: "n", value: "3" },
      { key: "none", value: "—" },
    ]);
    expect(argsToRows("not json " + POST_ID, "X")).toEqual([{ key: "—", value: "not json X" }]);
  });
});

describe("label helpers", () => {
  it("names the app in words and reads UPPER_SNAKE codes as words", () => {
    const t = (k: string) => i18n.t(k, { lng: "en" });
    expect(appLabel("WEB", t)).toBe("Web app");
    expect(appLabel("ADMIN_HUB", t)).toBe("Admin hub");
    expect(appLabel("UNKNOWN", t)).toBe("Other");
    expect(appLabel("NEW_APP", t)).toBe("New app");
    expect(appLabel(null, t)).toBe("—");
    expect(humanizeCode("SERVICE_REQUEST")).toBe("Service request");
    expect(humanizeCode("POST")).toBe("Post");
    expect(humanizeCode("Post")).toBe("Post");
    expect(humanizeCode("[linked record]")).toBe("[linked record]");
  });
});
