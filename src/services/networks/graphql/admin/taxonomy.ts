import { gql } from "@apollo/client";

/**
 * Category list ("taxonomy") admin: area -> sector -> skill, plus interest chips, and the
 * "suggest a skill" review queue. SYSTEM_ADMIN / SUPER_ADMIN only (server-gated).
 *
 * Contract: taxonomy-admin-final-schema.graphql (backend PR #93, merged 2026-12-07).
 * Every admin write carries `expectedVersion` (the tree version the admin was looking at).
 * Nothing is ever deleted: there is retire / restore only, and no delete operation here.
 * Item codes are the category identifiers admins manage; they are not user ids.
 */

// ---------- Types (mirror the contract) ----------

export type TaxonomyLevel = "AREA" | "SECTOR" | "SKILL" | "INTEREST_CHIP";
export type TaxonomySuggestionStatus = "PENDING" | "ADDED" | "DISMISSED";
export type TaxonomySuggestionAction = "ADD_AS_SKILL" | "DISMISS";

export interface TaxonomyNames {
  en: string;
  de?: string | null;
  fr?: string | null;
  it?: string | null;
  nl?: string | null;
}

export interface TaxonomyAdminSkill {
  code: string;
  names: TaxonomyNames;
  sensitive: boolean;
  sensitiveReason: string | null;
  existing: boolean;
  /** Codes of the sectors the skill is ALSO listed in (its home sector is not repeated). */
  alsoIn: string[];
  position: number;
  retiredAt: string | null;
}
export interface TaxonomyAdminSector {
  code: string;
  areaCode: string;
  names: TaxonomyNames;
  interest: boolean;
  position: number;
  retiredAt: string | null;
  skills: TaxonomyAdminSkill[];
}
export interface TaxonomyAdminArea {
  code: string;
  names: TaxonomyNames;
  interest: boolean;
  position: number;
  retiredAt: string | null;
  sectors: TaxonomyAdminSector[];
}
export interface TaxonomyAdminInterestChip {
  code: string;
  areaCode: string;
  names: TaxonomyNames;
  enabled: boolean;
  disabledReason: string | null;
  position: number;
  retiredAt: string | null;
}
export interface TaxonomyAdminTree {
  areas: TaxonomyAdminArea[];
  interestChips: TaxonomyAdminInterestChip[];
  version: number;
}

export interface TaxonomySuggestion {
  id: string;
  sectorCode: string;
  text: string;
  count: number;
  firstSuggestedAt: string;
  lastSuggestedAt: string;
  status: TaxonomySuggestionStatus;
  resolvedSkillCode: string | null;
}
export interface TaxonomySuggestionPage {
  items: TaxonomySuggestion[];
  nextCursor: string | null;
}

export interface TaxonomyNamesInput {
  en: string;
  de?: string | null;
  fr?: string | null;
  it?: string | null;
  nl?: string | null;
}
export interface CreateTaxonomyItemInput {
  level: TaxonomyLevel;
  code: string;
  parentCode?: string | null;
  names: TaxonomyNamesInput;
  interest?: boolean;
  sensitive?: boolean;
  sensitiveReason?: string | null;
  enabled?: boolean;
  disabledReason?: string | null;
  expectedVersion?: number;
}
export interface UpdateTaxonomyItemInput {
  level: TaxonomyLevel;
  code: string;
  parentCode?: string | null;
  names?: TaxonomyNamesInput;
  interest?: boolean;
  sensitive?: boolean;
  sensitiveReason?: string | null;
  enabled?: boolean;
  disabledReason?: string | null;
  position?: number;
  expectedVersion?: number;
}
export interface ResolveTaxonomySuggestionInput {
  id: string;
  action: TaxonomySuggestionAction;
  skill?: CreateTaxonomyItemInput;
}

// ---------- Documents ----------

const NAMES = `names { en de fr it nl }`;

export const TAXONOMY_ADMIN_TREE_FIELDS = gql`
  fragment TaxonomyAdminTreeFields on TaxonomyAdminTree {
    version
    areas {
      code
      ${NAMES}
      interest
      position
      retiredAt
      sectors {
        code
        areaCode
        ${NAMES}
        interest
        position
        retiredAt
        skills {
          code
          ${NAMES}
          sensitive
          sensitiveReason
          existing
          alsoIn
          position
          retiredAt
        }
      }
    }
    interestChips {
      code
      areaCode
      ${NAMES}
      enabled
      disabledReason
      position
      retiredAt
    }
  }
`;

export const ADMIN_TAXONOMY = gql`
  query AdminTaxonomy {
    adminTaxonomy {
      ...TaxonomyAdminTreeFields
    }
  }
  ${TAXONOMY_ADMIN_TREE_FIELDS}
`;

export const ADMIN_TAXONOMY_SUGGESTIONS = gql`
  query AdminTaxonomySuggestions($status: TaxonomySuggestionStatus, $first: Int, $after: String) {
    adminTaxonomySuggestions(status: $status, first: $first, after: $after) {
      items {
        id
        sectorCode
        text
        count
        firstSuggestedAt
        lastSuggestedAt
        status
        resolvedSkillCode
      }
      nextCursor
    }
  }
`;

export const ADMIN_CREATE_TAXONOMY_ITEM = gql`
  mutation AdminCreateTaxonomyItem($input: CreateTaxonomyItemInput!) {
    adminCreateTaxonomyItem(input: $input) {
      ...TaxonomyAdminTreeFields
    }
  }
  ${TAXONOMY_ADMIN_TREE_FIELDS}
`;

export const ADMIN_UPDATE_TAXONOMY_ITEM = gql`
  mutation AdminUpdateTaxonomyItem($input: UpdateTaxonomyItemInput!) {
    adminUpdateTaxonomyItem(input: $input) {
      ...TaxonomyAdminTreeFields
    }
  }
  ${TAXONOMY_ADMIN_TREE_FIELDS}
`;

export const ADMIN_RETIRE_TAXONOMY_ITEM = gql`
  mutation AdminRetireTaxonomyItem($level: TaxonomyLevel!, $code: String!, $expectedVersion: Int) {
    adminRetireTaxonomyItem(level: $level, code: $code, expectedVersion: $expectedVersion) {
      ...TaxonomyAdminTreeFields
    }
  }
  ${TAXONOMY_ADMIN_TREE_FIELDS}
`;

export const ADMIN_RESTORE_TAXONOMY_ITEM = gql`
  mutation AdminRestoreTaxonomyItem($level: TaxonomyLevel!, $code: String!, $expectedVersion: Int) {
    adminRestoreTaxonomyItem(level: $level, code: $code, expectedVersion: $expectedVersion) {
      ...TaxonomyAdminTreeFields
    }
  }
  ${TAXONOMY_ADMIN_TREE_FIELDS}
`;

export const ADMIN_ADD_TAXONOMY_SKILL_SECTOR = gql`
  mutation AdminAddTaxonomySkillSector($skillCode: String!, $sectorCode: String!, $expectedVersion: Int) {
    adminAddTaxonomySkillSector(skillCode: $skillCode, sectorCode: $sectorCode, expectedVersion: $expectedVersion) {
      ...TaxonomyAdminTreeFields
    }
  }
  ${TAXONOMY_ADMIN_TREE_FIELDS}
`;

export const ADMIN_REMOVE_TAXONOMY_SKILL_SECTOR = gql`
  mutation AdminRemoveTaxonomySkillSector($skillCode: String!, $sectorCode: String!, $expectedVersion: Int) {
    adminRemoveTaxonomySkillSector(skillCode: $skillCode, sectorCode: $sectorCode, expectedVersion: $expectedVersion) {
      ...TaxonomyAdminTreeFields
    }
  }
  ${TAXONOMY_ADMIN_TREE_FIELDS}
`;

export const ADMIN_RESOLVE_TAXONOMY_SUGGESTION = gql`
  mutation AdminResolveTaxonomySuggestion($input: ResolveTaxonomySuggestionInput!) {
    adminResolveTaxonomySuggestion(input: $input) {
      id
      sectorCode
      text
      count
      firstSuggestedAt
      lastSuggestedAt
      status
      resolvedSkillCode
    }
  }
`;
