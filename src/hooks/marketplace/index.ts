/**
 * Marketplace Service hooks.
 * Auth: Bearer JWT on all guarded operations.
 */
import { useQuery, useMutation } from "@apollo/client/react";
import {
  GET_MARKETPLACE_PRODUCT, SEARCH_PRODUCTS,
  GET_MARKETPLACE_SERVICE, SEARCH_MARKETPLACE_SERVICES,
  GET_MARKETPLACE_ORDER,
  MY_ORDER_STATS, VENDOR_ORDER_STATS,
  UNPUBLISH_PRODUCT,
  CREATE_MARKETPLACE_SERVICE, PUBLISH_MARKETPLACE_SERVICE,
  DELETE_MARKETPLACE_SERVICE, CREATE_PRODUCT_ORDER, CREATE_SERVICE_ORDER,
  CANCEL_MARKETPLACE_ORDER, CONFIRM_ORDER_DELIVERY, COMPLETE_MARKETPLACE_ORDER,
  type MarketplaceProduct, type MarketplaceService, type MarketplaceOrder,
  type OrderStats, type SearchProductsInput, type SearchServicesInput,
  type CreateProductOrderInput, type CreateServiceOrderInput,
} from "@/services/networks/graphql/marketplace";

type ProductListResult = { success: boolean; products: MarketplaceProduct[]; total: number; page: number; limit: number };
type ServiceListResult = { success: boolean; services: MarketplaceService[]; total: number; page: number; limit: number };
type OrderListResult = { success: boolean; orders: MarketplaceOrder[]; total: number; page: number; limit: number };

export function useGetMarketplaceProduct(productId: string | null) {
  return useQuery<{ getProduct: { success: boolean; message?: string; product: MarketplaceProduct } }>(
    GET_MARKETPLACE_PRODUCT, { variables: { product_id: productId ?? "" }, skip: !productId }
  );
}

export function useSearchProducts(input: SearchProductsInput, skip = false) {
  return useQuery<{ searchProducts: ProductListResult }>(
    SEARCH_PRODUCTS, { variables: { input }, skip }
  );
}

export function useGetMarketplaceService(serviceId: string | null) {
  return useQuery<{ getMarketplaceService: { success: boolean; message?: string; service: MarketplaceService } }>(
    GET_MARKETPLACE_SERVICE, { variables: { service_id: serviceId ?? "" }, skip: !serviceId }
  );
}

export function useSearchMarketplaceServices(input: SearchServicesInput, skip = false) {
  return useQuery<{ searchMarketplaceServices: ServiceListResult }>(
    SEARCH_MARKETPLACE_SERVICES, { variables: { input }, skip }
  );
}

export function useGetMarketplaceOrder(orderId: string | null) {
  return useQuery<{ getMarketplaceOrder: { success: boolean; message?: string; order: MarketplaceOrder } }>(
    GET_MARKETPLACE_ORDER, { variables: { order_id: orderId ?? "" }, skip: !orderId }
  );
}

export function useMyOrderStats() {
  return useQuery<{ myOrderStats: { success: boolean; stats: OrderStats } }>(MY_ORDER_STATS);
}

export function useVendorOrderStats(vendorId: string | null) {
  return useQuery<{ vendorOrderStats: { success: boolean; stats: OrderStats } }>(
    VENDOR_ORDER_STATS, { variables: { vendor_id: vendorId ?? "" }, skip: !vendorId }
  );
}

export function useUnpublishProduct() {
  return useMutation<{ unpublishProduct: { success: boolean; message?: string; product: MarketplaceProduct } }, { product_id: string }>(UNPUBLISH_PRODUCT);
}

export function useCreateMarketplaceService() {
  return useMutation<{ createMarketplaceService: { success: boolean; message?: string; service: MarketplaceService } }>(CREATE_MARKETPLACE_SERVICE);
}

export function usePublishMarketplaceService() {
  return useMutation<{ publishMarketplaceService: { success: boolean; message?: string; service: MarketplaceService } }, { service_id: string }>(PUBLISH_MARKETPLACE_SERVICE);
}

export function useDeleteMarketplaceService() {
  return useMutation<{ deleteMarketplaceService: { success: boolean; message: string } }, { service_id: string }>(DELETE_MARKETPLACE_SERVICE);
}

export function useCreateProductOrder() {
  return useMutation<{ createProductOrder: { success: boolean; message?: string; order: MarketplaceOrder } }, { input: CreateProductOrderInput }>(CREATE_PRODUCT_ORDER);
}

export function useCreateServiceOrder() {
  return useMutation<{ createServiceOrder: { success: boolean; message?: string; order: MarketplaceOrder } }, { input: CreateServiceOrderInput }>(CREATE_SERVICE_ORDER);
}

export function useCancelMarketplaceOrder() {
  return useMutation<{ cancelMarketplaceOrder: { success: boolean; message?: string; order: MarketplaceOrder } }, { order_id: string; reason?: string }>(CANCEL_MARKETPLACE_ORDER);
}

export function useConfirmOrderDelivery() {
  return useMutation<{ confirmOrderDelivery: { success: boolean; message?: string; order: MarketplaceOrder } }, { order_id: string }>(CONFIRM_ORDER_DELIVERY);
}

export function useCompleteMarketplaceOrder() {
  return useMutation<{ completeMarketplaceOrder: { success: boolean; message?: string; order: MarketplaceOrder } }, { order_id: string }>(COMPLETE_MARKETPLACE_ORDER);
}
