import { describe, expect, it } from "vitest";
import { codeLabel } from "./codeLabel";

describe("codeLabel", () => {
  it("turns upper snake case into a sentence", () => {
    expect(codeLabel("ITEM_NOT_RECEIVED")).toBe("Item not received");
  });

  it("handles kebab case and stray spaces", () => {
    expect(codeLabel("  not-as-described ")).toBe("Not as described");
  });

  it("falls back when there is nothing to show", () => {
    expect(codeLabel(null)).toBe("—");
    expect(codeLabel("", "None")).toBe("None");
  });
});
