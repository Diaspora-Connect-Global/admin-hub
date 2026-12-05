import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockedProvider } from "@apollo/client/testing/react";
import i18n from "@/i18n";
import { ORG_APPLICATION_COUNTS } from "@/services/networks/graphql/admin/orgApplications";
import { LIST_COMMUNITY_TYPES } from "@/services/networks/graphql/admin";
import { ApproveDialog, RequiredNoteDialog } from "./OrgApplicationDialogs";
import { OrgApplicationsNavBadge } from "./OrgApplicationsNavBadge";

beforeAll(async () => {
  await i18n.changeLanguage("en");
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
});

const typesMock = {
  request: { query: LIST_COMMUNITY_TYPES },
  result: { data: { listCommunityTypes: [{ __typename: "CommunityType", id: "t1", name: "Cultural", description: "", isEmbassy: false }] } },
};

describe("RequiredNoteDialog", () => {
  it.each(["changes", "reject"] as const)("blocks an empty %s text and announces it", async (mode) => {
    const onSubmit = vi.fn();
    render(<RequiredNoteDialog open busy={false} mode={mode} onOpenChange={vi.fn()} onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole("button", { name: /send request|reject application/i }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("This field is required.");
    expect(screen.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
  });

  it("submits the trimmed text", async () => {
    const onSubmit = vi.fn();
    render(<RequiredNoteDialog open busy={false} mode="reject" onOpenChange={vi.fn()} onSubmit={onSubmit} />);
    await userEvent.type(screen.getByRole("textbox"), "  not a real group ");
    await userEvent.click(screen.getByRole("button", { name: /reject application/i }));
    expect(onSubmit).toHaveBeenCalledWith("not a real group");
  });
});

describe("ApproveDialog", () => {
  const renderDialog = (kind: "COMMUNITY" | "ASSOCIATION", documentCount: number, onSubmit = vi.fn()) =>
    render(
      <MockedProvider mocks={[typesMock]}>
        <ApproveDialog open busy={false} kind={kind} documentCount={documentCount} onOpenChange={vi.fn()} onSubmit={onSubmit} />
      </MockedProvider>,
    );

  it("disables the badge checkbox when there are no documents", () => {
    renderDialog("ASSOCIATION", 0);
    expect(screen.getByRole("checkbox", { name: /grant verified badge/i })).toBeDisabled();
  });

  it("enables the badge checkbox with documents and passes the choice on (association needs no type)", async () => {
    const onSubmit = vi.fn();
    renderDialog("ASSOCIATION", 2, onSubmit);
    const box = screen.getByRole("checkbox", { name: /grant verified badge/i });
    expect(box).toBeEnabled();
    await userEvent.click(box);
    await userEvent.click(screen.getByRole("button", { name: /approve and create/i }));
    expect(onSubmit).toHaveBeenCalledWith({ communityTypeId: undefined, grantVerifiedBadge: true, internalNote: undefined });
  });

  it("requires a community type for communities", async () => {
    const onSubmit = vi.fn();
    renderDialog("COMMUNITY", 0, onSubmit);
    await userEvent.click(screen.getByRole("button", { name: /approve and create/i }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a community type to continue.");
  });
});

describe("dialogs start empty on every open", () => {
  it("clears the text after a close that bypasses the dialog (Cancel or a successful submit)", async () => {
    const props = { busy: false, mode: "reject" as const, onOpenChange: vi.fn(), onSubmit: vi.fn() };
    const { rerender } = render(<RequiredNoteDialog open {...props} />);
    await userEvent.type(screen.getByRole("textbox"), "left over");
    rerender(<RequiredNoteDialog open={false} {...props} />);
    rerender(<RequiredNoteDialog open {...props} />);
    expect(screen.getByRole("textbox")).toHaveValue("");
  });
});

describe("community types are fetched only when needed", () => {
  const counted = () => {
    const result = vi.fn(() => typesMock.result);
    return { mock: { request: typesMock.request, result }, result };
  };
  const renderApprove = (kind: "COMMUNITY" | "ASSOCIATION", open: boolean, mock: ReturnType<typeof counted>["mock"]) =>
    render(
      <MockedProvider mocks={[mock]}>
        <ApproveDialog open={open} busy={false} kind={kind} documentCount={0} onOpenChange={vi.fn()} onSubmit={vi.fn()} />
      </MockedProvider>,
    );

  it("does not fetch them for an association", async () => {
    const { mock, result } = counted();
    renderApprove("ASSOCIATION", true, mock);
    await new Promise((r) => setTimeout(r, 20));
    expect(result).not.toHaveBeenCalled();
  });

  it("does not fetch them while the dialog is closed", async () => {
    const { mock, result } = counted();
    renderApprove("COMMUNITY", false, mock);
    await new Promise((r) => setTimeout(r, 20));
    expect(result).not.toHaveBeenCalled();
  });

  it("fetches them for an open community approval", async () => {
    const { mock, result } = counted();
    renderApprove("COMMUNITY", true, mock);
    await new Promise((r) => setTimeout(r, 20));
    expect(result).toHaveBeenCalled();
  });
});

describe("OrgApplicationsNavBadge", () => {
  const counts = (submitted: number, underReview: number, changesRequested: number) => ({
    request: { query: ORG_APPLICATION_COUNTS },
    result: { data: { orgApplicationCounts: { __typename: "OrgApplicationCounts", submitted, underReview, changesRequested } } },
  });

  it("shows submitted + under review + changes requested", async () => {
    render(
      <MockedProvider mocks={[counts(2, 1, 4)]}>
        <OrgApplicationsNavBadge />
      </MockedProvider>,
    );
    expect(await screen.findByText("7 applications waiting")).toBeInTheDocument();
  });

  it("renders nothing when there is nothing waiting", async () => {
    const { container } = render(
      <MockedProvider mocks={[counts(0, 0, 0)]}>
        <OrgApplicationsNavBadge />
      </MockedProvider>,
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(container).toBeEmptyDOMElement();
  });
});
