// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

/** The server knows ACTIVE and SUSPENDED, needs a reason to suspend, and allows one holder per built-in role. */
const updateStatus = vi.hoisted(() => vi.fn());
const create = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/admin/useAdminAccounts", () => ({
  useUpdateAdminStatus: () => [updateStatus],
  useCreateAdmin: () => [create],
}));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));

import { CreateAdminModal } from "./CreateAdminModal";
import { UpdateAdminStatusModal } from "./UpdateAdminStatusModal";

beforeAll(() => {
  const proto = Element.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture ??= () => false;
  proto.releasePointerCapture ??= () => {};
  proto.scrollIntoView ??= () => {};
  (globalThis as unknown as Record<string, unknown>).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(() => {
  cleanup();
  updateStatus.mockReset();
  create.mockReset();
});

const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

describe("UpdateAdminStatusModal", () => {
  const open = (status: string) =>
    render(
      <UpdateAdminStatusModal
        admin={{ id: "adm-1", email: "a@b.org", status } as never}
        isOpen
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    );

  it("an active admin: offers suspending, only with a reason", async () => {
    updateStatus.mockResolvedValue({ data: { updateAdminStatus: { success: true } } });
    open("ACTIVE");
    expect(screen.getByRole("combobox").textContent).toBe("Suspended");
    expect(button("Update Status").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: " left the team " } });
    fireEvent.click(button("Update Status"));
    await waitFor(() => expect(updateStatus).toHaveBeenCalledTimes(1));
    expect(updateStatus).toHaveBeenCalledWith({
      variables: { input: { adminId: "adm-1", status: "SUSPENDED", reason: "left the team" } },
    });
  });

  it("a suspended admin: reactivates without a reason, and Inactive is gone", async () => {
    updateStatus.mockResolvedValue({ data: { updateAdminStatus: { success: true } } });
    open("SUSPENDED");
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Active", "Suspended"]);
    fireEvent.click(screen.getByRole("option", { name: "Active" }));
    fireEvent.click(button("Update Status"));
    await waitFor(() => expect(updateStatus).toHaveBeenCalledTimes(1));
    expect(updateStatus.mock.calls[0][0].variables.input).toMatchObject({ adminId: "adm-1", status: "ACTIVE" });
  });
});

describe("CreateAdminModal", () => {
  const COMMUNITY = "11111111-1111-4111-8111-11111111111a";
  const holder = {
    id: "adm-1", email: "a@b.org", status: "ACTIVE",
    roles: [{ id: "r-1", roleType: "COMMUNITY_ADMIN", scopeType: "COMMUNITY", scopeId: COMMUNITY }],
  } as never;

  it("says the role is taken before anything is sent, and allows one nobody holds", () => {
    render(<CreateAdminModal isOpen admins={[holder]} onClose={vi.fn()} onSuccess={vi.fn()} />);
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.change(screen.getByLabelText(/Scope ID/), { target: { value: ` ${COMMUNITY.toUpperCase()} ` } });
    expect(screen.getByRole("alert").textContent).toContain("This community already has an admin with the Community Admin role.");
    expect(button("Create Admin").disabled).toBe(true);

    fireEvent.keyDown(screen.getByRole("combobox", { name: "Admin Type" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("option", { name: "Moderator" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(button("Create Admin").disabled).toBe(false);
  });
});
