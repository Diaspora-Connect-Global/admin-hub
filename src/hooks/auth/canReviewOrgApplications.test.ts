import { describe, expect, it } from "vitest";
import { canReviewOrgApplicationsFor } from "./useAdminAuth";

const custom = (permissions: string[], scopeType = "GLOBAL", name = "Applications desk") => ({
  scopeType,
  role: { name, scopeType, permissions },
});

describe("canReviewOrgApplicationsFor (mirrors the gateway reviewer guard)", () => {
  it("lets SYSTEM_ADMIN and SUPER_ADMIN in", () => {
    expect(canReviewOrgApplicationsFor({ role: { name: "SYSTEM_ADMIN", permissions: [] } })).toBe(true);
    expect(canReviewOrgApplicationsFor({ role: { name: "super_admin", permissions: [] } })).toBe(true);
  });

  it("lets a GLOBAL custom role with the exact permission in", () => {
    expect(canReviewOrgApplicationsFor(custom(["community_applications.review"]))).toBe(true);
  });

  it("refuses the wildcard, other permissions, a non-GLOBAL scope and console roles", () => {
    expect(canReviewOrgApplicationsFor(custom(["*"]))).toBe(false);
    expect(canReviewOrgApplicationsFor(custom(["users.read"]))).toBe(false);
    expect(canReviewOrgApplicationsFor(custom(["community_applications.review"], "COMMUNITY"))).toBe(false);
    expect(canReviewOrgApplicationsFor(custom(["community_applications.review"], "GLOBAL", "COMMUNITY_ADMIN"))).toBe(false);
  });

  it("refuses when there is no profile", () => {
    expect(canReviewOrgApplicationsFor(null)).toBe(false);
    expect(canReviewOrgApplicationsFor(undefined)).toBe(false);
  });
});
