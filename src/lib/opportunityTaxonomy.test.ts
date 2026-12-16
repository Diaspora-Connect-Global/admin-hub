import { describe, expect, it } from "vitest";
import { CompensationType, OpportunityCategory, OpportunityType } from "@/types/opportunities";
import {
  defaultCategoryForType,
  getSubCategoryOptions,
  payTypeAfterTypeChange,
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

  it("pre-fills a stipend for an internship and undoes it when the type changes again", () => {
    const { INTERNSHIP, EMPLOYMENT, VOLUNTEER, FELLOWSHIP } = OpportunityType;
    const { STIPEND, SALARY } = CompensationType;
    expect(payTypeAfterTypeChange(EMPLOYMENT, INTERNSHIP, "")).toBe(STIPEND);
    expect(payTypeAfterTypeChange(EMPLOYMENT, INTERNSHIP, SALARY)).toBe(SALARY);
    expect(payTypeAfterTypeChange(INTERNSHIP, VOLUNTEER, STIPEND)).toBe("");
    expect(payTypeAfterTypeChange(INTERNSHIP, EMPLOYMENT, STIPEND)).toBe("");
    expect(payTypeAfterTypeChange(INTERNSHIP, FELLOWSHIP, STIPEND)).toBe(STIPEND);
    expect(payTypeAfterTypeChange(INTERNSHIP, EMPLOYMENT, SALARY)).toBe(SALARY);
    expect(payTypeAfterTypeChange(FELLOWSHIP, EMPLOYMENT, STIPEND)).toBe(STIPEND);
  });
});
