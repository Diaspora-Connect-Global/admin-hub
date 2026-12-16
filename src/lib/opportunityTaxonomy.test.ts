import { describe, expect, it } from "vitest";
import { OpportunityCategory, OpportunityType } from "@/types/opportunities";
import {
  defaultCategoryForType,
  getSubCategoryOptions,
} from "./opportunityTaxonomy";

describe("opportunity taxonomy", () => {
  it("maps every opportunity type to a category", () => {
    for (const type of Object.values(OpportunityType)) {
      expect(defaultCategoryForType[type], type).toBeTruthy();
    }
  });

  it("files an internship under Employment & Career", () => {
    expect(defaultCategoryForType[OpportunityType.INTERNSHIP]).toBe(
      OpportunityCategory.EMPLOYMENT_CAREER,
    );
  });

  it("no longer offers internships as a sub-category but keeps the others", () => {
    const values = getSubCategoryOptions(OpportunityCategory.EMPLOYMENT_CAREER).map((o) => o.value);
    expect(values).not.toContain("internships");
    expect(values).toEqual(["vocational-training", "graduate-trainee-programs", "career-fairs"]);
  });
});
