import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@/i18n";
import AssociationDetail from "./AssociationDetail";

const ASSOCIATION_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const ASSOCIATION_TYPE_ID = "7e6f5a4b-3c2d-4e1f-9a8b-7c6d5e4f3a2b";
const COMMUNITY_ID = "c0ffee00-1234-4abc-9def-0123456789ab";

const mocks = vi.hoisted(() => ({
  association: {
    data: {
      getAssociation: {
        id: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
        name: "Ghana Nurses Abroad",
        // The type's name did not resolve: the page must not fall back to its id.
        associationTypeId: "7e6f5a4b-3c2d-4e1f-9a8b-7c6d5e4f3a2b",
        associationType: null as unknown,
        countriesServed: [] as string[],
      },
    },
    loading: false,
    refetch: (): void => undefined,
  },
  link: vi.fn(),
  communityCalls: [] as Array<{ searchTerm?: string; skip?: boolean }>,
  mutation: () => [vi.fn(), { loading: false }],
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("@/components/layout/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/orgApplications/VerifiedToggle", () => ({ VerifiedToggle: (): null => null }));
vi.mock("@/components/JoinPolicyBanner", () => ({ JoinPolicyBanner: (): null => null }));
vi.mock("@/components/association/AssociationServicesTab", () => ({ AssociationServicesTab: (): null => null }));
vi.mock("@/hooks/useUserLabels", () => ({ useUserLabels: () => new Map() }));

vi.mock("@/hooks/admin/useAssociation", () => ({
  // Same object on every render: the page syncs its edit form from `association`
  // in an effect, so a fresh object per call would re-render forever.
  useGetAssociation: () => mocks.association,
  useGetAssociationMembers: () => ({ data: undefined as unknown, loading: false, refetch: vi.fn() }),
  useGetPendingMembershipRequests: () => ({ data: undefined as unknown, refetch: vi.fn() }),
  useApproveMembership: mocks.mutation,
  useRejectMembership: mocks.mutation,
  useRemoveMember: mocks.mutation,
  useInviteMember: mocks.mutation,
  useLinkAssociation: () => [mocks.link, { loading: false }],
  useUnlinkAssociation: mocks.mutation,
  useGetAssociationAvatarUploadUrl: mocks.mutation,
  useGetAssociationCoverUploadUrl: mocks.mutation,
  useUpdateAssociation: mocks.mutation,
  useAssignAssociationAdmin: mocks.mutation,
}));

vi.mock("@/hooks/admin", () => ({
  useGetUsers: () => ({ data: undefined as unknown }),
  useListCommunities: (options: { searchTerm?: string; skip?: boolean }) => {
    mocks.communityCalls.push(options);
    return {
      data: options.skip
        ? undefined
        : {
            listCommunities: {
              communities: [
                { id: COMMUNITY_ID, name: "Accra Diaspora Hub", communityType: { id: "t", name: "City community" }, locationCountry: "GH" },
              ],
              total: 1,
            },
          },
      loading: false,
    };
  },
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
  mocks.link.mockReset().mockResolvedValue({ data: { linkAssociation: { success: true } } });
  mocks.communityCalls = [];
});

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[`/associations/${ASSOCIATION_ID}`]}>
      <Routes>
        <Route path="/associations/:id" element={<AssociationDetail />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("AssociationDetail never shows internal ids", () => {
  it("does not fall back to the association type id", () => {
    const { container } = renderPage();
    expect(screen.getAllByText("Ghana Nurses Abroad").length).toBeGreaterThan(0);
    expect(container.textContent).not.toContain(ASSOCIATION_TYPE_ID);
    expect(container.textContent).not.toContain(ASSOCIATION_ID);
  });

  it("links a community picked by name, never a typed id", async () => {
    renderPage();
    expect(mocks.communityCalls.every((call) => call.skip === true)).toBe(true);

    await userEvent.click(screen.getAllByRole("button", { name: /link community/i })[0]);
    const dialog = await screen.findByRole("dialog", { name: /link association to communities/i });
    expect(within(dialog).queryByPlaceholderText(/uuid/i)).not.toBeInTheDocument();
    expect(dialog.textContent).not.toContain(COMMUNITY_ID);

    const linkButton = within(dialog).getByRole("button", { name: /^link$/i });
    expect(linkButton).toBeDisabled();

    await userEvent.type(within(dialog).getByLabelText(/find a community/i), "Accra");
    const option = within(dialog).getByRole("button", { name: /accra diaspora hub/i });
    expect(within(option).getByText(/City community · Ghana/)).toBeInTheDocument();
    await userEvent.click(option);
    expect(option).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(linkButton);
    expect(mocks.link).toHaveBeenCalledWith({
      variables: { input: { associationId: ASSOCIATION_ID, communityId: COMMUNITY_ID } },
    });
  });
});
