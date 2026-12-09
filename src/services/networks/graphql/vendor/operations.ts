import { gql } from "@apollo/client";

/**
 * Vendor Service — API Gateway GraphQL operations (vendor.resolver.ts).
 *
 * NOTE:
 * - Most operations require Authorization: Bearer <token> (GqlAuthGuard).
 * - createVendor is self-scoped by backend actor id.
 * - System admin views should always pass vendorId where supported.
 */

export type VendorType = "INDIVIDUAL" | "BUSINESS" | "COMMUNITY" | "ASSOCIATION";
export type VendorStatus = "DRAFT" | "ACTIVE" | "KYC_PENDING" | "SUSPENDED";

export interface VendorDTO {
  id: string;
  userId: string;
  type: VendorType;
  vendorType: VendorType;
  displayName: string;
  description?: string | null;
  status: VendorStatus;
  logoUrl?: string | null;
  rating?: number | null;
  completedOrders?: number | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface UploadUrlDTO {
  uploadUrl: string;
  readUrl: string;
  objectKey: string;
  expiresInSeconds?: number;
  [key: string]: unknown;
}

export interface VendorDashboardDTO {
  id?: string;
  vendorId?: string;
  userId?: string;
  displayName?: string;
  totalSales?: number;
  totalEarnings?: number;
  averageRating?: number;
  totalRatings?: number;
  completedOrders?: number;
  status?: string | null;
  openOrders?: number | null;
  /** Completed-order earnings per currency, integer minor units. Never summed across currencies. */
  earningsByCurrency?: Array<{ currency: string; amountMinor: number }> | null;
}

export interface VendorEligibilityDTO {
  vendorId?: string;
  canSell?: boolean;
  canReceivePayout?: boolean;
  isCompliant?: boolean;
  status?: string | null;
  payoutAccountCount?: number;
  verifiedPayoutAccounts?: number;
  activeSuspensionCount?: number;
}

export interface ProductDTO {
  id: string;
  vendorId?: string;
  status?: string | null;
  name?: string | null;
  title?: string | null;
  description?: string | null;
  price?: number | null;
  currency?: string | null;
  inventoryCount?: number | null;
  productType?: string | null;
  shippingProfileId?: string | null;
  downloadUrl?: string | null;
  images?: string[] | null;
  tags?: string[] | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ProductListPaginatedDTO {
  items: ProductDTO[];
  totalCount: number;
  [key: string]: unknown;
}

export interface ServicePackageDTO {
  id: string;
  vendorId?: string;
  status?: string | null;
  title?: string | null;
  name?: string | null;
  description?: string | null;
  basePrice?: number | null;
  currency?: string | null;
  estimatedDuration?: number | null;
  benefits?: string[] | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ServicePackageListPaginatedDTO {
  items: ServicePackageDTO[];
  total: number;
  limit?: number;
  offset?: number;
  [key: string]: unknown;
}

export interface VendorOrderDTO {
  id: string;
  vendorId?: string;
  buyerId?: string;
  status?: string | null;
  /** Order total, integer minor units of `currency`. */
  totalAmount?: number | null;
  currency?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface VendorOrderListPaginatedDTO {
  items: VendorOrderDTO[];
  totalCount: number;
  [key: string]: unknown;
}

export interface VendorSuspensionHistoryDTO {
  id: string;
  reason: string;
  suspendedBy: string;
  suspendedAt: string;
  reinstatedBy?: string | null;
  reinstatedAt?: string | null;
  isActive: boolean;
}

export interface ListVendorsQueryResult {
  listVendors: {
    vendors: VendorDTO[];
    total: number;
    limit?: number;
    offset?: number;
  };
}

export interface GetVendorSuspensionHistoryQueryResult {
  getVendorSuspensionHistory: VendorSuspensionHistoryDTO[];
}

export interface ApproveVendorKycMutationResult {
  approveVendorKyc: boolean;
}

export interface RejectVendorKycMutationResult {
  rejectVendorKyc: boolean;
}

export interface VerifyVendorMutationResult {
  verifyVendor: boolean;
}

export interface GetVendorQueryResult {
  getVendor: VendorDTO;
}

export interface GetMyVendorQueryResult {
  getMyVendor: VendorDTO;
}

export interface GetVendorDashboardQueryResult {
  getVendorDashboard: VendorDashboardDTO;
}

export interface GetVendorEligibilityQueryResult {
  getVendorEligibility: VendorEligibilityDTO;
}

export interface ListVendorProductsQueryResult {
  listVendorProducts: ProductListPaginatedDTO;
}

export interface ListVendorServicePackagesQueryResult {
  listVendorServicePackages: ServicePackageListPaginatedDTO;
}

export interface ListVendorOrdersQueryResult {
  listVendorOrders: VendorOrderListPaginatedDTO;
}

export interface CreateVendorMutationResult {
  createVendor: VendorDTO;
}

export interface SuspendVendorMutationResult {
  suspendVendor: boolean;
}

export interface ReinstateVendorMutationResult {
  reinstateVendor: boolean;
}

export interface RequestVendorUploadUrlMutationResult {
  requestVendorUploadUrl: UploadUrlDTO;
}

export const GET_VENDOR = gql`
  query GetVendor($vendorId: String!) {
    getVendor(vendorId: $vendorId) {
      id
      vendorType
      displayName
      description
      status
      createdAt
      updatedAt
    }
  }
`;

export const GET_MY_VENDOR = gql`
  query GetMyVendor {
    getMyVendor {
      id
      vendorType
      displayName
      description
      status
      createdAt
      updatedAt
    }
  }
`;

export const LIST_VENDORS = gql`
  query ListVendors($input: ListVendorsInput) {
    listVendors(input: $input) {
      vendors {
        id
        userId
        displayName
        description
        type
        vendorType
        status
        logoUrl
        rating
        completedOrders
        createdAt
        updatedAt
      }
      total
      limit
      offset
    }
  }
`;

export const GET_VENDOR_SUSPENSION_HISTORY = gql`
  query GetVendorSuspensionHistory($vendorId: String!) {
    getVendorSuspensionHistory(vendorId: $vendorId) {
      id
      reason
      suspendedBy
      suspendedAt
      reinstatedBy
      reinstatedAt
      isActive
    }
  }
`;

export const APPROVE_VENDOR_KYC = gql`
  mutation ApproveVendorKyc($vendorId: String!) {
    approveVendorKyc(vendorId: $vendorId)
  }
`;

export const REJECT_VENDOR_KYC = gql`
  mutation RejectVendorKyc($vendorId: String!, $reason: String!) {
    rejectVendorKyc(vendorId: $vendorId, reason: $reason)
  }
`;

export const VERIFY_VENDOR = gql`
  mutation VerifyVendor($vendorId: String!) {
    verifyVendor(vendorId: $vendorId)
  }
`;

export const SUSPEND_VENDOR = gql`
  mutation SuspendVendor($vendorId: String!, $reason: String!) {
    suspendVendor(vendorId: $vendorId, reason: $reason)
  }
`;

export const REINSTATE_VENDOR = gql`
  mutation ReinstateVendor($vendorId: String!) {
    reinstateVendor(vendorId: $vendorId)
  }
`;

export const GET_VENDOR_DASHBOARD = gql`
  query GetVendorDashboard($vendorId: String) {
    getVendorDashboard(vendorId: $vendorId) {
      id
      displayName
      status
      totalSales
      completedOrders
      openOrders
      averageRating
      totalRatings
      earningsByCurrency {
        currency
        amountMinor
      }
    }
  }
`;

export const GET_VENDOR_ELIGIBILITY = gql`
  query GetVendorEligibility($vendorId: String) {
    getVendorEligibility(vendorId: $vendorId) {
      vendorId
      status
      canSell
      canReceivePayout
      isCompliant
      payoutAccountCount
      verifiedPayoutAccounts
      activeSuspensionCount
    }
  }
`;

export const PUBLISH_PRODUCT = gql`
  mutation PublishProduct($productId: String!) {
    publishProduct(productId: $productId)
  }
`;

export const DELETE_PRODUCT = gql`
  mutation DeleteProduct($productId: String!) {
    deleteProduct(productId: $productId)
  }
`;

export const LIST_VENDOR_PRODUCTS = gql`
  query ListVendorProducts($vendorId: String, $status: String, $limit: Int, $offset: Int) {
    listVendorProducts(vendorId: $vendorId, status: $status, limit: $limit, offset: $offset) {
      totalCount
      items {
        id
        status
        title
        createdAt
        updatedAt
      }
    }
  }
`;

export const PUBLISH_SERVICE_PACKAGE = gql`
  mutation PublishServicePackage($packageId: String!) {
    publishServicePackage(packageId: $packageId)
  }
`;

export const REQUEST_PAYOUT = gql`
  mutation RequestPayout($vendorId: String!, $amount: Int!, $currency: String!) {
    requestPayout(vendorId: $vendorId, amount: $amount, currency: $currency)
  }
`;

export const LIST_VENDOR_ORDERS = gql`
  query ListVendorOrders($vendorId: String, $status: String, $limit: Int, $offset: Int) {
    listVendorOrders(vendorId: $vendorId, status: $status, limit: $limit, offset: $offset) {
      totalCount
      items {
        id
        status
        totalAmount
        currency
        createdAt
        updatedAt
      }
    }
  }
`;
