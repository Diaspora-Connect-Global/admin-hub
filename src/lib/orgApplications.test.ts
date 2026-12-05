import { describe, it, expect } from "vitest";
import type { TFunction } from "i18next";
import {
  countryDisplayName,
  formatOrgDate,
  formatOrgDateTime,
  ORG_STATUSES,
  availableActions,
  canGrantVerifiedBadge,
  isAlreadyDecided,
  isApproveValid,
  isRequiredTextValid,
  orgApplicationErrorMessage,
  organisationRoute,
  safeExternalUrl,
  totalOpenCount,
} from "./orgApplications";

const t = ((key: string) => key) as unknown as TFunction;
const gqlError = (code: string) => ({ errors: [{ message: "x", extensions: { code } }] });

describe("availableActions (contract §2)", () => {
  it.each([
    ["SUBMITTED", ["startReview", "requestChanges", "approve", "reject", "markSpam"]],
    ["UNDER_REVIEW", ["requestChanges", "approve", "reject", "markSpam"]],
    ["CHANGES_REQUESTED", ["reject", "markSpam"]],
    ["APPROVED", []],
    ["REJECTED", []],
    ["WITHDRAWN", []],
    ["SPAM", []],
  ] as const)("%s allows %j", (status, expected) => {
    expect(availableActions(status)).toEqual(expected);
  });

  it("covers every status", () => {
    expect(ORG_STATUSES).toHaveLength(7); // contract v2: no EMAIL_UNVERIFIED (applying requires an account)
  });
});

describe("validation", () => {
  it("requires non-blank text for request-changes notes and rejection reasons", () => {
    expect(isRequiredTextValid("")).toBe(false);
    expect(isRequiredTextValid("   \n ")).toBe(false);
    expect(isRequiredTextValid(" please add a link ")).toBe(true);
  });

  it("allows the Verified badge only with at least one document", () => {
    expect(canGrantVerifiedBadge(0)).toBe(false);
    expect(canGrantVerifiedBadge(1)).toBe(true);
  });

  it("needs a community type for communities only", () => {
    expect(isApproveValid("COMMUNITY", "")).toBe(false);
    expect(isApproveValid("COMMUNITY", "type-1")).toBe(true);
    expect(isApproveValid("ASSOCIATION", "")).toBe(true);
  });
});

describe("error mapping", () => {
  it("maps known codes to translation keys and detects ALREADY_DECIDED", () => {
    expect(orgApplicationErrorMessage(gqlError("ALREADY_DECIDED"), t)).toBe("orgApplications.errors.ALREADY_DECIDED");
    expect(isAlreadyDecided(gqlError("ALREADY_DECIDED"))).toBe(true);
    expect(isAlreadyDecided(gqlError("NOT_FOUND"))).toBe(false);
  });

  it("never echoes unknown server text", () => {
    expect(orgApplicationErrorMessage(gqlError("SOMETHING_NEW"), t)).toBe("orgApplications.errors.GENERIC");
    expect(orgApplicationErrorMessage(new Error("boom 123e4567-e89b-12d3-a456-426614174000"), t)).toBe(
      "orgApplications.errors.GENERIC",
    );
  });
});

describe("helpers", () => {
  it("sums the open counts for the nav badge", () => {
    expect(totalOpenCount(null)).toBe(0);
    expect(totalOpenCount({ submitted: 2, underReview: 1, changesRequested: 3 })).toBe(6);
  });

  it("routes to the created organisation", () => {
    expect(organisationRoute({ kind: "COMMUNITY", id: "c1" })).toBe("/communities/c1");
    expect(organisationRoute({ kind: "ASSOCIATION", id: "a1" })).toBe("/associations/a1");
  });

  it("only opens https public links", () => {
    expect(safeExternalUrl("https://example.org/x")).toBe("https://example.org/x");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("http://example.org")).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
  });
});

describe("country and date display", () => {
  it("names a stored alpha-2 country in the admin's language", () => {
    expect(countryDisplayName("BE", "en")).toBe("Belgium");
    expect(countryDisplayName("be", "fr")).toBe("Belgique");
    expect(countryDisplayName("GH", "de")).toBe("Ghana");
  });

  it("falls back to what was stored when it is not an alpha-2 code", () => {
    expect(countryDisplayName("XYZ", "en")).toBe("XYZ");
    expect(countryDisplayName(null, "en")).toBe("—");
  });

  it("formats dates in the admin's language, not the browser's", () => {
    const iso = "2026-12-15T12:00:00Z";
    expect(formatOrgDate(iso, "en")).toBe("Dec 15, 2026");
    expect(formatOrgDate(iso, "de")).toBe("15.12.2026");
    expect(formatOrgDateTime(iso, "fr")).toMatch(/déc/);
    expect(formatOrgDate("not a date", "en")).toBe("—");
    expect(formatOrgDateTime(undefined, "en")).toBe("—");
  });
});
