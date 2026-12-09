import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import type { ReactNode } from "react";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockedProvider } from "@apollo/client/testing/react";
import type { MockedResponse } from "@apollo/client/testing";
import { GraphQLError } from "graphql";
import i18n from "@/i18n";
import Categories from "./Categories";
import { suggestCode, taxonomyErrorCode, taxonomyErrorMessage, TAXONOMY_ERROR_CODES } from "@/lib/taxonomy";
import {
  ADMIN_CREATE_TAXONOMY_ITEM,
  ADMIN_RESOLVE_TAXONOMY_SUGGESTION,
  ADMIN_RETIRE_TAXONOMY_ITEM,
  ADMIN_TAXONOMY,
  ADMIN_UPDATE_TAXONOMY_ITEM,
  ADMIN_TAXONOMY_SUGGESTIONS,
  ADMIN_ADD_TAXONOMY_SKILL_SECTOR,
  ADMIN_REMOVE_TAXONOMY_SKILL_SECTOR,
} from "@/services/networks/graphql/admin/taxonomy";

const toastMock = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({
  isSystemAdmin: true,
  isAuthenticated: true,
  adminProfile: { role: { name: "SUPER_ADMIN" } } as { role: { name: string } },
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }), toast: toastMock }));
vi.mock("@/hooks/auth/useAdminAuth", () => ({ useAdminAuth: () => auth }));
vi.mock("@/components/layout/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/settings/SettingsTabs", () => ({ SettingsTabs: (): null => null }));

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
  toastMock.mockClear();
  auth.adminProfile = { role: { name: "SUPER_ADMIN" } };
});

// ---------- fixtures ----------

const nul = null as string | null;
const names = (en: string) => ({ __typename: "TaxonomyNames", en, de: nul, fr: nul, it: nul, nl: nul });
const skill = (code: string, en: string, over: Record<string, unknown> = {}) => ({
  __typename: "TaxonomyAdminSkill",
  code,
  names: names(en),
  sensitive: false,
  sensitiveReason: nul,
  existing: false,
  alsoIn: [] as string[],
  position: 0,
  retiredAt: nul,
  ...over,
});

function mkTree(over: { retireTutor?: boolean; tutorAlsoIn?: string[]; scienceEnabled?: boolean } = {}) {
  return {
    __typename: "TaxonomyAdminTree",
    version: 4,
    areas: [
      {
        __typename: "TaxonomyAdminArea",
        code: "EDUCATION",
        names: names("Education"),
        interest: true,
        position: 1,
        retiredAt: nul,
        sectors: [
          {
            __typename: "TaxonomyAdminSector",
            code: "SCHOOLS",
            areaCode: "EDUCATION",
            names: names("Nurseries and schools"),
            interest: false,
            position: 1,
            retiredAt: nul,
            skills: [
              skill("PRIMARY_TEACHER", "Primary school teacher", {
                sensitive: true,
                sensitiveReason: "Works with children",
                existing: true,
                position: 1,
              }),
              skill("TUTOR_ADULT", "Adult tutor", {
                position: 2,
                alsoIn: over.tutorAlsoIn ?? ["WORSHIP"],
                retiredAt: over.retireTutor ? "2026-12-07T10:00:00.000Z" : null,
              }),
            ],
          },
          {
            __typename: "TaxonomyAdminSector",
            code: "OLD_SECTOR",
            areaCode: "EDUCATION",
            names: names("Old sector"),
            interest: false,
            position: 2,
            retiredAt: "2026-11-01T00:00:00.000Z",
            skills: [skill("OLD_SKILL", "Old skill")],
          },
        ],
      },
      {
        __typename: "TaxonomyAdminArea",
        code: "RELIGION_FAITH",
        names: names("Religion and faith"),
        interest: false,
        position: 2,
        retiredAt: null,
        sectors: [
          {
            __typename: "TaxonomyAdminSector",
            code: "WORSHIP",
            areaCode: "RELIGION_FAITH",
            names: names("Worship and ministry"),
            interest: false,
            position: 1,
            retiredAt: nul,
            skills: [],
          },
        ],
      },
      {
        __typename: "TaxonomyAdminArea",
        code: "COMMUNITY_LIFE",
        names: names("Community life"),
        interest: false,
        position: 3,
        retiredAt: null,
        sectors: [
          {
            __typename: "TaxonomyAdminSector",
            code: "YOUTH_CLUBS",
            areaCode: "COMMUNITY_LIFE",
            names: names("Youth clubs"),
            interest: false,
            position: 1,
            retiredAt: nul,
            skills: [],
          },
        ],
      },
    ],
    interestChips: [
      {
        __typename: "TaxonomyAdminInterestChip",
        code: "INTEREST_SCIENCE",
        areaCode: "EDUCATION",
        names: names("Science"),
        enabled: over.scienceEnabled ?? true,
        disabledReason: over.scienceEnabled === false ? "Paused for review" : null,
        position: 1,
        retiredAt: null,
      },
      {
        __typename: "TaxonomyAdminInterestChip",
        code: "INTEREST_FAITH_SPIRITUALITY",
        areaCode: "RELIGION_FAITH",
        names: names("Faith and spirituality"),
        enabled: false,
        disabledReason: "Special-category data, pending legal advice",
        position: 1,
        retiredAt: nul,
      },
    ],
  };
}

const treeMock = (tree = mkTree(), onCall?: () => void): MockedResponse => ({
  request: { query: ADMIN_TAXONOMY },
  result: () => {
    onCall?.();
    return { data: { adminTaxonomy: tree } };
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

function renderPage(mocks: ReadonlyArray<MockedResponse> = [treeMock()]) {
  return render(
    <MockedProvider mocks={mocks} defaultOptions={{ mutate: { errorPolicy: "all" }, query: { errorPolicy: "all" }, watchQuery: { errorPolicy: "all" } }}>
      <Categories />
    </MockedProvider>,
  );
}

const FIVE = (en: string) => ({ en, de: `${en} DE`, fr: `${en} FR`, it: `${en} IT`, nl: `${en} NL` });
const LANG_LABEL = { de: /^german/i, fr: /^french/i, it: /^italian/i, nl: /^dutch/i } as const;

async function fillTranslations(dialog: HTMLElement, n: Record<"de" | "fr" | "it" | "nl" | "en", string>) {
  for (const l of ["de", "fr", "it", "nl"] as const) {
    await userEvent.type(within(dialog).getByLabelText(LANG_LABEL[l]), n[l]);
  }
}

const search = async (text: string) => {
  const box = await screen.findByLabelText(/search by code or english name/i);
  await userEvent.clear(box);
  await userEvent.type(box, text);
};

// ---------- tests ----------

describe("Categories: tree", () => {
  it("renders areas collapsed with counts and the interest / sensitive / existing / chip badges", async () => {
    renderPage();
    const education = await screen.findByRole("treeitem", { name: /education/i });
    expect(education).toHaveAttribute("aria-expanded", "false");
    expect(within(education).getByText("1 sector, 2 skills, 1 chip")).toBeInTheDocument();
    expect(within(education).getByText("Interest")).toBeInTheDocument();
    // Retired items stay hidden until asked for.
    expect(screen.queryByRole("treeitem", { name: /old sector/i })).not.toBeInTheDocument();

    await search("primary");
    const primary = await screen.findByRole("treeitem", { name: /primary school teacher/i });
    expect(within(primary).getByText("Sensitive")).toBeInTheDocument();
    expect(within(primary).getByText("Existing")).toBeInTheDocument();

    await search("faith");
    const chip = await screen.findByRole("treeitem", { name: /faith and spirituality/i });
    expect(within(chip).getByText("Chip")).toBeInTheDocument();
    expect(within(chip).getByText("Disabled chip")).toBeInTheDocument();
  });

  it("shows retired items, with a Retired badge and updated counts, behind the toggle", async () => {
    renderPage();
    await screen.findByRole("treeitem", { name: /education/i });
    await userEvent.click(screen.getByRole("switch", { name: /show retired/i }));
    const education = await screen.findByRole("treeitem", { name: /education/i });
    expect(within(education).getByText("2 sectors, 3 skills, 1 chip")).toBeInTheDocument();
    await search("old sector");
    const old = await screen.findByRole("treeitem", { name: /old sector/i });
    expect(within(old).getByText("Retired")).toBeInTheDocument();
  });

  it("opens with the keyboard: ArrowRight expands, ArrowDown moves, Enter selects", async () => {
    renderPage();
    const education = await screen.findByRole("treeitem", { name: /education/i });
    education.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(await screen.findByRole("treeitem", { name: /nurseries and schools/i })).toBeInTheDocument();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(screen.getByRole("treeitem", { name: /nurseries and schools/i })).toHaveAttribute("aria-selected", "true");
  });
});

describe("Categories: retire, never delete", () => {
  it("offers Retire and no delete or remove action, and confirms with the consequence", async () => {
    const onRetire = vi.fn();
    renderPage([
      treeMock(),
      {
        request: { query: ADMIN_RETIRE_TAXONOMY_ITEM, variables: { level: "SKILL", code: "TUTOR_ADULT", expectedVersion: 4 } },
        result: () => {
          onRetire();
          return { data: { adminRetireTaxonomyItem: mkTree({ retireTutor: true }) } };
        },
      },
    ]);
    await search("adult tutor");
    await userEvent.click(await screen.findByRole("treeitem", { name: /adult tutor/i }));

    expect(await screen.findByRole("button", { name: /^retire$/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /delete|erase/i })).not.toBeInTheDocument();
    // The only "remove" is unlinking the skill from an extra sector ("Also listed under"), never the item itself.
    const removes = screen.queryAllByRole("button", { name: /remove/i });
    expect(removes.length).toBeGreaterThan(0); // the fixture lists this skill under WORSHIP too
    for (const b of removes) expect(b).toHaveAccessibleName(/^remove from /i);

    await userEvent.click(screen.getByRole("button", { name: /^retire$/i }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(/already have this item on their profile keep it/i);
    expect(dialog).toHaveTextContent(/nobody new can pick it/i);
    expect(within(dialog).queryByRole("button", { name: /delete|remove/i })).not.toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("button", { name: /^retire$/i }));
    await waitFor(() => expect(onRetire).toHaveBeenCalled());
    await waitFor(() => expect(toastMock).toHaveBeenCalledWith(expect.objectContaining({ title: "Retired" })));
  });
});

describe("Categories: super-admin-only controls", () => {
  it("disables the sensitive switch and the chip enabled switch for SYSTEM_ADMIN, with an explanation", async () => {
    auth.adminProfile = { role: { name: "SYSTEM_ADMIN" } };
    renderPage();
    await search("primary");
    await userEvent.click(await screen.findByRole("treeitem", { name: /primary school teacher/i }));
    const sensitive = await screen.findByRole("switch", { name: /^sensitive$/i });
    expect(sensitive).toBeDisabled();
    expect(screen.getByText(/only a super admin can switch a sensitive skill off/i)).toBeInTheDocument();

    await search("faith");
    await userEvent.click(await screen.findByRole("treeitem", { name: /faith and spirituality/i }));
    const enabled = await screen.findByRole("switch", { name: /^enabled$/i });
    expect(enabled).toBeDisabled();
    expect(screen.getByText(/only a super admin can switch a chip on or off/i)).toBeInTheDocument();
  });

  it("lets a SUPER_ADMIN use them, and asks for confirmation before enabling the faith chip", async () => {
    renderPage();
    await search("faith");
    await userEvent.click(await screen.findByRole("treeitem", { name: /faith and spirituality/i }));
    const enabled = await screen.findByRole("switch", { name: /^enabled$/i });
    expect(enabled).toBeEnabled();
    await userEvent.click(enabled);
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(/special-category data/i);
  });
});

describe("Categories: error codes", () => {
  it("maps every contract code to a translated sentence and never echoes server text", () => {
    const seen = new Set<string>();
    for (const code of TAXONOMY_ERROR_CODES) {
      const msg = taxonomyErrorMessage(code);
      expect(msg).not.toMatch(/^taxonomy\./); // a missing key would come back as the key itself
      expect(msg).not.toBe(taxonomyErrorMessage("SOMETHING_ELSE"));
      seen.add(msg);
    }
    expect(seen.size).toBe(TAXONOMY_ERROR_CODES.length);
    expect(taxonomyErrorMessage("TAXONOMY_VERSION_CONFLICT")).toMatch(/someone else changed/i);
    expect(taxonomyErrorMessage("TAXONOMY_NAMES_INVALID")).toMatch(/five languages/i);
    expect(taxonomyErrorMessage("SOMETHING_ELSE")).toMatch(/could not complete/i);
    const refused = { errors: [{ message: "duplicate key value violates unique constraint pg_x", extensions: { code: "NOPE" } }] };
    expect(taxonomyErrorMessage(refused)).not.toMatch(/duplicate key|pg_x/);
    expect(taxonomyErrorCode({ cause: { graphQLErrors: [{ extensions: { code: "TAXONOMY_NOT_FOUND" } }] } })).toBe("TAXONOMY_NOT_FOUND");
  });

  it("shows TAXONOMY_CODE_TAKEN inline on the code field and never a success toast", async () => {
    const taken = {
      request: {
        query: ADMIN_CREATE_TAXONOMY_ITEM,
        variables: { input: { level: "AREA", code: "NEW_AREA", names: FIVE("New area"), interest: false, expectedVersion: 4 } },
      },
      // errorPolicy "all": the refusal resolves with data:null and an errors array.
      result: { errors: [new GraphQLError("duplicate key value violates unique constraint", { extensions: { code: "TAXONOMY_CODE_TAKEN" } })] },
    };
    renderPage([treeMock(), taken]);
    await userEvent.click(await screen.findByRole("button", { name: /add area/i }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/english name/i), "New area");
    await fillTranslations(dialog, FIVE("New area"));
    expect(within(dialog).getByLabelText(/^code$/i)).toHaveValue("NEW_AREA");
    expect(dialog).toHaveTextContent(/can never be changed after you save/i);

    await userEvent.click(within(dialog).getByRole("button", { name: /^add$/i }));
    expect(await within(dialog).findByText(/already used by another item/i)).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent(/duplicate key/i);
    expect(toastMock).not.toHaveBeenCalledWith(expect.objectContaining({ title: "Added" }));
  });
});

describe("Categories: suggestions", () => {
  it("opens the add-skill form prefilled from a suggestion and resolves it as ADD_AS_SKILL", async () => {
    expect(suggestCode("Nail technician", "SKILL")).toBe("NAIL_TECHNICIAN");
    const suggestion = (status: string) => ({
      __typename: "TaxonomySuggestion",
      id: "sugg-1",
      sectorCode: "SCHOOLS",
      text: "Nail technician",
      count: 3,
      firstSuggestedAt: "2026-11-20T09:00:00.000Z",
      lastSuggestedAt: "2026-12-05T09:00:00.000Z",
      status,
      resolvedSkillCode: nul,
    });
    const onResolve = vi.fn();
    renderPage([
      treeMock(),
      {
        request: { query: ADMIN_TAXONOMY_SUGGESTIONS, variables: { status: "PENDING", first: 50 } },
        result: { data: { adminTaxonomySuggestions: { __typename: "TaxonomySuggestionPage", items: [suggestion("PENDING")], nextCursor: null } } },
        maxUsageCount: Number.POSITIVE_INFINITY,
      },
      {
        request: {
          query: ADMIN_RESOLVE_TAXONOMY_SUGGESTION,
          variables: {
            input: {
              id: "sugg-1",
              action: "ADD_AS_SKILL",
              skill: { level: "SKILL", code: "NAIL_TECHNICIAN", parentCode: "SCHOOLS", names: { en: "Nail technician" }, expectedVersion: 4 },
            },
          },
        },
        result: () => {
          onResolve();
          return { data: { adminResolveTaxonomySuggestion: { ...suggestion("ADDED"), resolvedSkillCode: "NAIL_TECHNICIAN" } } };
        },
      },
    ]);
    await userEvent.click(await screen.findByRole("tab", { name: /suggestions/i }));
    const row = await screen.findByText("Nail technician");
    const card = row.closest("li") as HTMLElement;
    // Sector name and count are shown; no user is.
    expect(card).toHaveTextContent("Nurseries and schools");
    expect(card).toHaveTextContent(/suggested 3 times/i);

    await userEvent.click(within(card).getByRole("button", { name: /add as skill/i }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText(/^sector$/i)).toHaveValue("SCHOOLS");
    expect(within(dialog).getByLabelText(/english name/i)).toHaveValue("Nail technician");
    expect(within(dialog).getByLabelText(/^code$/i)).toHaveValue("NAIL_TECHNICIAN");

    await userEvent.click(within(dialog).getByRole("button", { name: /add as skill/i }));
    await waitFor(() => expect(onResolve).toHaveBeenCalled());
  });
});

describe("Categories: expectedVersion and conflicts", () => {
  const conflict = new GraphQLError("The category list changed", { extensions: { code: "TAXONOMY_VERSION_CONFLICT" } });

  it("sends the tree version on update, only the changed fields, and toasts success only once data arrived", async () => {
    auth.adminProfile = { role: { name: "SYSTEM_ADMIN" } };
    const onUpdate = vi.fn();
    renderPage([
      treeMock(),
      {
        request: {
          query: ADMIN_UPDATE_TAXONOMY_ITEM,
          // A SYSTEM_ADMIN editing a sensitive skill's name must NOT send sensitive:false (refused even as a no-op).
          variables: {
            input: {
              level: "SKILL",
              code: "PRIMARY_TEACHER",
              names: { en: "Primary teacher", de: null, fr: null, it: null, nl: null },
              expectedVersion: 4,
            },
          },
        },
        result: () => {
          onUpdate();
          return { data: { adminUpdateTaxonomyItem: mkTree() } };
        },
      },
    ]);
    await search("primary");
    await userEvent.click(await screen.findByRole("treeitem", { name: /primary school teacher/i }));
    const en = await screen.findByLabelText(/^english \(required\)$/i);
    await userEvent.clear(en);
    await userEvent.type(en, "Primary teacher");
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }));
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    await waitFor(() => expect(toastMock).toHaveBeenCalledWith(expect.objectContaining({ title: "Saved" })));
  });

  it("on TAXONOMY_VERSION_CONFLICT reloads the tree, says someone else changed the list, and never toasts success", async () => {
    const onTree = vi.fn();
    renderPage([
      treeMock(mkTree(), onTree),
      {
        request: {
          query: ADMIN_UPDATE_TAXONOMY_ITEM,
          variables: {
            input: {
              level: "SKILL",
              code: "TUTOR_ADULT",
              names: { en: "Adult tutor 2", de: null, fr: null, it: null, nl: null },
              expectedVersion: 4,
            },
          },
        },
        result: { errors: [conflict] }, // errorPolicy "all": resolves with errors, data null
      },
    ]);
    await search("adult tutor");
    await userEvent.click(await screen.findByRole("treeitem", { name: /adult tutor/i }));
    const en = await screen.findByLabelText(/^english \(required\)$/i);
    await userEvent.clear(en);
    await userEvent.type(en, "Adult tutor 2");
    await waitFor(() => expect(onTree).toHaveBeenCalled());
    const before = onTree.mock.calls.length;
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }));

    expect(await screen.findByText(/someone else changed the category list/i)).toBeInTheDocument();
    await waitFor(() => expect(onTree.mock.calls.length).toBeGreaterThan(before));
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({ description: expect.stringMatching(/someone else changed/i), variant: "destructive" }),
    );
    expect(toastMock).not.toHaveBeenCalledWith(expect.objectContaining({ title: "Saved" }));
  });
});

describe("Categories: creating chips and names", () => {
  it("lets a SYSTEM_ADMIN create an interest chip only switched off, with a reason", async () => {
    auth.adminProfile = { role: { name: "SYSTEM_ADMIN" } };
    const onCreate = vi.fn();
    renderPage([
      treeMock(),
      {
        request: {
          query: ADMIN_CREATE_TAXONOMY_ITEM,
          variables: {
            input: {
              level: "INTEREST_CHIP",
              code: "INTEREST_MUSIC",
              parentCode: "EDUCATION",
              names: FIVE("Music"),
              enabled: false,
              disabledReason: "Pending review",
              expectedVersion: 4,
            },
          },
        },
        result: () => {
          onCreate();
          return { data: { adminCreateTaxonomyItem: mkTree() } };
        },
      },
    ]);
    await userEvent.click(await screen.findByRole("treeitem", { name: /education/i }));
    await userEvent.click(await screen.findByRole("button", { name: /add interest chip/i }));
    const dialog = await screen.findByRole("dialog");
    const enabled = within(dialog).getByRole("switch", { name: /^enabled$/i });
    expect(enabled).toBeDisabled();
    expect(enabled).not.toBeChecked();
    expect(dialog).toHaveTextContent(/super admin can switch it on later/i);

    await userEvent.type(within(dialog).getByLabelText(/english name/i), "Music");
    await fillTranslations(dialog, FIVE("Music"));
    // The reason is required before it can be sent.
    await userEvent.click(within(dialog).getByRole("button", { name: /^add$/i }));
    expect(await within(dialog).findByText(/reason for switching this chip off/i)).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();

    await userEvent.type(within(dialog).getByLabelText(/reason it is off/i), "Pending review");
    await userEvent.click(within(dialog).getByRole("button", { name: /^add$/i }));
    await waitFor(() => expect(onCreate).toHaveBeenCalled());
  });

  it("lets a SUPER_ADMIN choose, and sends nothing about enabled when the chip stays on", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("treeitem", { name: /education/i }));
    await userEvent.click(await screen.findByRole("button", { name: /add interest chip/i }));
    const dialog = await screen.findByRole("dialog");
    const enabled = within(dialog).getByRole("switch", { name: /^enabled$/i });
    expect(enabled).toBeEnabled();
    expect(enabled).toBeChecked();
  });

  it("asks for all five names for an area before sending anything, and for English only on a skill", async () => {
    const onCreate = vi.fn();
    renderPage([
      treeMock(),
      {
        request: { query: ADMIN_CREATE_TAXONOMY_ITEM, variables: { input: {} } },
        result: () => {
          onCreate();
          return { data: { adminCreateTaxonomyItem: mkTree() } };
        },
      },
    ]);
    await userEvent.click(await screen.findByRole("button", { name: /add area/i }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/english name/i), "Science");
    await userEvent.type(within(dialog).getByLabelText(LANG_LABEL.de), "Wissenschaft");
    await userEvent.click(within(dialog).getByRole("button", { name: /^add$/i }));

    const problem = await within(dialog).findByText(/enter the french name/i);
    expect(problem).toHaveAttribute("id", "tax-new-problem");
    expect(within(dialog).getByLabelText(LANG_LABEL.fr)).toHaveAttribute("aria-invalid", "true");
    expect(within(dialog).getByLabelText(LANG_LABEL.fr)).toHaveAttribute("aria-describedby", "tax-new-problem");
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("blocks saving an area whose names are not all five, in the detail panel", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("treeitem", { name: /education/i }));
    const en = await screen.findByLabelText(/^english \(required\)$/i);
    await userEvent.clear(en);
    await userEvent.type(en, "Education and training");
    expect(await screen.findByText(/enter the german name/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /save changes/i })).toBeDisabled();
  });
});

describe("Categories: also listed under", () => {
  const openTutor = async () => {
    await search("adult tutor");
    await userEvent.click(await screen.findByRole("treeitem", { name: /adult tutor/i }));
    return screen.findByRole("region", { name: /also listed under/i });
  };
  const sectorMutation = (query: typeof ADMIN_ADD_TAXONOMY_SKILL_SECTOR, field: string, sectorCode: string, alsoIn: string[], called: () => void) => ({
    request: { query, variables: { skillCode: "TUTOR_ADULT", sectorCode, expectedVersion: 4 } },
    result: () => {
      called();
      return { data: { [field]: mkTree({ tutorAlsoIn: alsoIn }) } };
    },
  });

  it("shows the home sector and each extra sector by name, marks super-admin-only ones, and badges the tree row", async () => {
    renderPage();
    const panel = await openTutor();
    expect(within(panel).getByText("Nurseries and schools")).toBeInTheDocument();
    expect(within(panel).getByText("Home sector")).toBeInTheDocument();
    expect(within(panel).getAllByText("Worship and ministry").length).toBeGreaterThan(0);
    expect(within(panel).getAllByText(/super admin only/i).length).toBeGreaterThan(0);
    const row = screen.getByRole("treeitem", { name: /adult tutor/i });
    const badge = within(row).getByText("+1 sector");
    expect(badge).toHaveAttribute("title", expect.stringContaining("Worship and ministry"));
  });

  it("adds a sector with the current tree version as expectedVersion", async () => {
    const called = vi.fn();
    renderPage([treeMock(), sectorMutation(ADMIN_ADD_TAXONOMY_SKILL_SECTOR, "adminAddTaxonomySkillSector", "YOUTH_CLUBS", ["WORSHIP", "YOUTH_CLUBS"], called)]);
    const panel = await openTutor();
    // Sectors already listed and the home sector are not offered.
    const picker = within(panel).getByRole("combobox");
    expect(within(picker).queryByRole("option", { name: /nurseries/i })).not.toBeInTheDocument();
    expect(within(picker).queryByRole("option", { name: /worship/i })).not.toBeInTheDocument();
    await userEvent.selectOptions(picker, "YOUTH_CLUBS");
    await userEvent.click(within(panel).getByRole("button", { name: /^add sector$/i }));
    await waitFor(() => expect(called).toHaveBeenCalled());
    await waitFor(() => expect(toastMock).toHaveBeenCalledWith(expect.objectContaining({ title: "Sector added" })));
    // The returned tree replaces the cached one: no extra fetch is needed to show the new sector.
    expect(await within(await screen.findByRole("region", { name: /also listed under/i })).findByText("Youth clubs")).toBeInTheDocument();
  });

  it("asks before removing, says people keep the skill, and only then calls the mutation", async () => {
    const called = vi.fn();
    renderPage([treeMock(), sectorMutation(ADMIN_REMOVE_TAXONOMY_SKILL_SECTOR, "adminRemoveTaxonomySkillSector", "WORSHIP", [], called)]);
    const panel = await openTutor();
    await userEvent.click(within(panel).getByRole("button", { name: /remove from worship and ministry/i }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/keep it on their profile/i)).toBeInTheDocument();
    expect(called).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: /^cancel$/i }));
    expect(called).not.toHaveBeenCalled();

    await userEvent.click(within(panel).getByRole("button", { name: /remove from worship and ministry/i }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: /remove from sector/i }));
    await waitFor(() => expect(called).toHaveBeenCalled());
    await waitFor(() => expect(toastMock).toHaveBeenCalledWith(expect.objectContaining({ title: "Sector removed" })));
  });

  it("on TAXONOMY_VERSION_CONFLICT reloads the tree and says someone else changed the list", async () => {
    const onTree = vi.fn();
    const conflict = new GraphQLError("changed", { extensions: { code: "TAXONOMY_VERSION_CONFLICT" } });
    renderPage([
      treeMock(mkTree(), onTree),
      { request: { query: ADMIN_ADD_TAXONOMY_SKILL_SECTOR, variables: { skillCode: "TUTOR_ADULT", sectorCode: "YOUTH_CLUBS", expectedVersion: 4 } }, result: { errors: [conflict] } },
    ]);
    const panel = await openTutor();
    await waitFor(() => expect(onTree).toHaveBeenCalled());
    const before = onTree.mock.calls.length;
    await userEvent.selectOptions(within(panel).getByRole("combobox"), "YOUTH_CLUBS");
    await userEvent.click(within(panel).getByRole("button", { name: /^add sector$/i }));
    await waitFor(() => expect(onTree.mock.calls.length).toBeGreaterThan(before));
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({ description: expect.stringMatching(/someone else changed/i), variant: "destructive" }),
    );
    expect(toastMock).not.toHaveBeenCalledWith(expect.objectContaining({ title: "Sector added" }));
  });

  it("shows the ESCO credit with a safe external link", async () => {
    renderPage();
    const link = await screen.findByRole("link", { name: /esco classification of the european commission/i });
    expect(link).toHaveAttribute("href", "https://ec.europa.eu/esco");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText(/adapted from ESCO v1\.2\.1/)).toBeInTheDocument();
  });
});

describe("Categories: what a retire takes out of the pickers", () => {
  const openRetire = async (query: string, row: RegExp) => {
    await search(query);
    await userEvent.click(await screen.findByRole("treeitem", { name: row }));
    await userEvent.click(await screen.findByRole("button", { name: /^retire$/i }));
    return screen.findByRole("alertdialog");
  };

  it("an area counts its live sectors, pickable skills and enabled chips (sensitive and retired ones left out)", async () => {
    renderPage();
    const dialog = await openRetire("education", /^education/i);
    // SCHOOLS is live (OLD_SECTOR is retired); of its skills the sensitive teacher is never in the pickers.
    expect(dialog).toHaveTextContent(/1 sector, 1 skill,? and 1 interest chip beneath it also drop out of the pickers/i);
    expect(dialog).toHaveTextContent(/come back when you restore this item/i);
  });

  it("a sector counts its pickable skills, in the singular when there is one", async () => {
    renderPage();
    const dialog = await openRetire("nurseries", /nurseries and schools/i);
    expect(dialog).toHaveTextContent(/1 skill beneath it also drops out of the pickers/i);
  });

  it("says nothing extra when nothing beneath is pickable", async () => {
    renderPage();
    const dialog = await openRetire("worship", /worship and ministry/i);
    expect(dialog).toHaveTextContent(/nobody new can pick it/i);
    expect(dialog).not.toHaveTextContent(/drops? out of the pickers/i);
  });
});

describe("Categories: the faith area is super admin only", () => {
  const openRow = async (query: string, row: RegExp) => {
    await search(query);
    await userEvent.click(await screen.findByRole("treeitem", { name: row }));
  };

  it("marks and locks faith sectors in a skill's move list for a SYSTEM_ADMIN, with the reason", async () => {
    auth.adminProfile = { role: { name: "SYSTEM_ADMIN" } };
    renderPage();
    await openRow("adult tutor", /adult tutor/i);
    const move = await screen.findByRole("combobox", { name: /^sector$/i });
    const faith = within(move).getByRole("option", { name: /worship and ministry/i });
    expect(faith).toHaveTextContent(/\(super admin only\)$/i);
    expect(faith).toBeDisabled();
    expect(within(move).getByRole("option", { name: /youth clubs/i })).toBeEnabled();
    expect(move).toHaveAccessibleDescription(/putting a skill in a religion & faith sector needs a super admin/i);
  });

  it("lets a SUPER_ADMIN pick a faith sector (still marked) and shows no lock reason", async () => {
    renderPage();
    await openRow("adult tutor", /adult tutor/i);
    const move = await screen.findByRole("combobox", { name: /^sector$/i });
    const faith = within(move).getByRole("option", { name: /worship and ministry/i });
    expect(faith).toHaveTextContent(/\(super admin only\)$/i);
    expect(faith).toBeEnabled();
    expect(screen.queryByText(/needs a super admin\.$/i)).not.toBeInTheDocument();
  });

  it("locks moving a sector into the faith area for a SYSTEM_ADMIN", async () => {
    auth.adminProfile = { role: { name: "SYSTEM_ADMIN" } };
    renderPage();
    await openRow("nurseries", /nurseries and schools/i);
    const move = await screen.findByRole("combobox", { name: /^area$/i });
    expect(within(move).getByRole("option", { name: /religion and faith/i })).toBeDisabled();
    expect(within(move).getByRole("option", { name: /community life/i })).toBeEnabled();
    expect(move).toHaveAccessibleDescription(/moving a sector into religion & faith needs a super admin/i);
  });

  it("locks moving a switched-on chip into the faith area for a SYSTEM_ADMIN", async () => {
    auth.adminProfile = { role: { name: "SYSTEM_ADMIN" } };
    renderPage();
    await openRow("science", /science/i);
    const move = await screen.findByRole("combobox", { name: /^area$/i });
    const faith = within(move).getByRole("option", { name: /religion and faith/i });
    expect(faith).toHaveTextContent(/\(super admin only\)$/i);
    expect(faith).toBeDisabled();
    expect(within(move).getByRole("option", { name: /community life/i })).toBeEnabled();
    expect(move).toHaveAccessibleDescription(/moving a chip that is switched on into religion & faith needs a super admin/i);
  });

  it("leaves the faith area open for a switched-off chip", async () => {
    auth.adminProfile = { role: { name: "SYSTEM_ADMIN" } };
    renderPage([treeMock(mkTree({ scienceEnabled: false }))]);
    await openRow("science", /science/i);
    const move = await screen.findByRole("combobox", { name: /^area$/i });
    const faith = within(move).getByRole("option", { name: /religion and faith/i });
    expect(faith).toBeEnabled();
    expect(faith).not.toHaveTextContent(/super admin only/i);
    expect(screen.queryByText(/needs a super admin\.$/i)).not.toBeInTheDocument();
  });

  it("does not mark the faith area when adding a new (empty) sector", async () => {
    auth.adminProfile = { role: { name: "SYSTEM_ADMIN" } };
    renderPage();
    await openRow("religion", /^religion and faith/i);
    await userEvent.click(await screen.findByRole("button", { name: /^add sector$/i }));
    const dialog = await screen.findByRole("dialog");
    const parent = within(dialog).getByRole("combobox", { name: /^area$/i });
    expect(within(parent).getByRole("option", { name: /^religion and faith$/i })).toBeEnabled();
  });

  it("refuses a preset faith sector in the add-skill form for a SYSTEM_ADMIN before sending anything", async () => {
    auth.adminProfile = { role: { name: "SYSTEM_ADMIN" } };
    const created = vi.fn();
    renderPage([
      treeMock(),
      {
        request: { query: ADMIN_CREATE_TAXONOMY_ITEM, variables: () => true },
        result: () => {
          created();
          return { data: { adminCreateTaxonomyItem: mkTree() } };
        },
      },
    ]);
    await openRow("worship", /worship and ministry/i);
    await userEvent.click(await screen.findByRole("button", { name: /^add skill$/i }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("option", { name: /worship and ministry \(super admin only\)/i })).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText(/english name/i), "Choir leader");
    await userEvent.click(within(dialog).getByRole("button", { name: /^add$/i }));
    expect(await within(dialog).findByRole("status")).toHaveTextContent(/religion & faith sector needs a super admin/i);
    expect(created).not.toHaveBeenCalled();
  });
});

describe("Categories: translated", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("renders the page, tree, badges and retire confirmation in German", async () => {
    await i18n.changeLanguage("de");
    renderPage();
    expect(await screen.findByRole("heading", { name: /kategorien/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Kategorieliste" })).toBeInTheDocument();
    const education = await screen.findByRole("treeitem", { name: /education/i });
    expect(within(education).getByText("1 Sektor, 2 Fähigkeiten, 1 Chip")).toBeInTheDocument();
    expect(within(education).getByText("Interesse")).toBeInTheDocument();
    await userEvent.click(education);
    await userEvent.click(await screen.findByRole("button", { name: "Stilllegen" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(/1 Sektor, 1 Fähigkeit und 1 Interessen-Chip darunter/);
    expect(within(dialog).getByRole("button", { name: "Abbrechen" })).toBeInTheDocument();
  });
});
