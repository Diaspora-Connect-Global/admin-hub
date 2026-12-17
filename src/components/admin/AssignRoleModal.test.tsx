// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

/** The API requires `scopeId`: leaving it out refused every global (System Admin) assignment. */
const assign = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/admin/useAdminAccounts", () => ({ useAssignAdminRole: () => [assign] }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));

import { AssignRoleModal } from "./AssignRoleModal";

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
  assign.mockReset();
});

const pick = (label: string, option: string) => {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(screen.getByRole("option", { name: option }));
};

describe("AssignRoleModal", () => {
  it("sends an empty scope id for a global role", async () => {
    assign.mockResolvedValue({ data: { assignAdminRole: { success: true } } });
    const onSuccess = vi.fn();
    render(<AssignRoleModal admin={{ id: "adm-1", email: "a@b.org" } as never} isOpen onClose={vi.fn()} onSuccess={onSuccess} />);
    pick("Role Type", "System Admin");
    pick("Scope Type", "Global");
    fireEvent.click(screen.getByRole("button", { name: "Assign Role" }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(assign).toHaveBeenCalledWith({
      variables: { input: { adminId: "adm-1", roleType: "SYSTEM_ADMIN", scopeType: "GLOBAL", scopeId: "" } },
    });
  });
});
