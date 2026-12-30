import type { AuthResponse, User } from '../types/auth';
import type { Category, Product, StockMovement, LowStockProduct } from '../types/product';
import type { CheckoutPayload, Order, HoldOrder, OpenTabOrder, OpenTabPayload } from '../types/order';
import type { Customer, CustomerFormData, CustomerSummaryStats, CustomerPointLedger } from '../types/customer';
import type { Outlet, OutletFee, SalesChannelConfig, PaymentConfig, OutletLoyaltyConfig, ReceiptConfig } from '../types/outlet';
import type { QrTable, QrMenuSettings, QrLiveOrder, PublicMenuResponse } from '../types/qr_menu';
import type { ModifierGroup, UpsertModifierGroupInput } from '../types/modifier';
import type { Recipe, UpsertRecipeInput, RecipeInventoryItem } from '../types/recipe';
import type { Supplier, SupplierFormData } from '../types/supplier';
import type { Promotion, PromotionFormData } from '../types/promotion';
import type {
  PurchaseOrder,
  CreatePurchaseOrderInput,
  ReceivePOInput,
  StockTransfer,
  CreateStockTransferInput,
  ExpiryAlertBatch,
} from '../types/purchasing';
import type {
  LaundryCommissionConfig,
  LaundryCommissionReport,
  StaffCashAdvance,
  LaundryAutoReminderResult,
  LaundryPerfume,
  LaundryMachine,
  LaundryIncident,
  WorkShiftTemplate,
  StaffWorkSchedule,
  StaffPerformanceReview,
  StaffPerformanceItem,
  PublicOrderComplaintData,
  SubmitPublicOrderComplaintPayload,
  LaundrySortingConfig,
  LaundryGarmentCountItem,
} from '../types/laundry';
import type {
  BusinessItem,
  CreateBusinessPayload,
  UpdateBusinessPayload,
  OwnerTokenSummary,
} from '../types/business';
import type {
  CustomerLaundryPreferences,
  CustomerPreferencesResponse,
  QcChecklistData,
  OrderWeightUpdateResponse,
  OrderQcUpdateResponse,
  LaundryLostAndFoundItem,
  OutletServicePricingItem,
  LaundryServicePriceHistoryItem,
  LostAndFoundCategory,
  LostAndFoundStatus,
} from '../types/laundry_core';
import type {
  LaundryBatchRecord,
  LaundryBatchStage,
  LaundryColorGroup,
  LaundryTrackedItem,
  LaundryOrderItemsResponse,
  PartialHandoverResponse,
  SmartProductionQueueResponse,
  GarmentCategory,
  TrackedItemStage,
} from '../types/laundry_core2';
import type {
  PublicPortalOutletInfo,
  PublicPortalSessionResponse,
  PublicPortalMeResponse,
  LaundryPickupRequestRecord,
  DriverBoardResponse,
  NotificationAutomationRuleItem,
  NotificationDispatchLogItem,
  NotificationChannel,
  PickupRequestStatus,
} from '../types/laundry_core3';
import type {
  PurchaseRequestRecord,
  PurchaseRequestSummary,
  SupplierInvoiceRecord,
  SupplierInvoicePaymentRecord,
  SupplierInvoiceSummary,
  StaffOvertimeRecord,
  StaffLeaveRecord,
  StaffPayrollSlipRecord,
  PayrollSummary,
  GlobalAuditLogRecord,
} from '../types/enterprise_core4';

const TOKEN_KEY = 'pos_auth_token';
const USER_KEY = 'pos_auth_user';
const PLATFORM_TOKEN_KEY = 'platform_auth_token';
const PLATFORM_USER_KEY = 'platform_auth_user';

export const authStorage = {
  getToken: (): string | null => localStorage.getItem(TOKEN_KEY),
  getUser: (): User | null => {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  },
  saveSession: (token: string, user: User) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clearSession: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
};

// Intersepsi otomatis jika sesi perangkat dicabut oleh pemilik toko (Force Logout)
if (typeof window !== 'undefined' && window.fetch) {
  const nativeFetch = window.fetch;
  window.fetch = async (...args) => {
    const response = await nativeFetch(...args);
    if (response.status === 401) {
      try {
        const clone = response.clone();
        clone.json().then((body) => {
          if (body?.code === 'SESSION_REVOKED') {
            authStorage.clearSession();
            window.dispatchEvent(
              new CustomEvent('auth:session_revoked', {
                detail: {
                  message:
                    body.message ||
                    'Sesi login perangkat Anda telah dicabut oleh pemilik toko. Silakan login kembali.',
                },
              })
            );
          }
        }).catch(() => {});
      } catch {
        // Abaikan clone error
      }
    }
    return response;
  };
}

const PAIRED_DEVICE_KEY = 'wellpos_paired_device';

export interface PairedDeviceContext {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  outletId: string;
  outletName: string;
  pairedAt: string;
  pairingToken?: string;
}

export const pairedDeviceStorage = {
  get: (): PairedDeviceContext | null => {
    const raw = localStorage.getItem(PAIRED_DEVICE_KEY);
    return raw ? JSON.parse(raw) : null;
  },
  set: (data: PairedDeviceContext) => {
    localStorage.setItem(PAIRED_DEVICE_KEY, JSON.stringify(data));
  },
  clear: () => {
    localStorage.removeItem(PAIRED_DEVICE_KEY);
  },
};

export const platformStorage = {
  getToken: (): string | null => localStorage.getItem(PLATFORM_TOKEN_KEY),
  getUser: (): any | null => {
    const raw = localStorage.getItem(PLATFORM_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  },
  saveSession: (token: string, user: any) => {
    localStorage.setItem(PLATFORM_TOKEN_KEY, token);
    localStorage.setItem(PLATFORM_USER_KEY, JSON.stringify(user));
  },
  clearSession: () => {
    localStorage.removeItem(PLATFORM_TOKEN_KEY);
    localStorage.removeItem(PLATFORM_USER_KEY);
  },
};

export interface PlatformNotification {
  id: string;
  title: string;
  message: string;
  type: 'MAINTENANCE' | 'INFO' | 'WARNING' | 'UPDATE';
  target: 'ALL' | 'SPECIFIC';
  targetTenantId?: string | null;
  targetTenantName?: string | null;
  expiresAt?: string | null;
  createdAt: string;
  createdBy?: string;
  isActive: boolean;
}

const authHeader = (): Record<string, string> => {
  const token = authStorage.getToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const user = authStorage.getUser();
  const paired = pairedDeviceStorage.get();
  const tenantId = user?.tenantId || paired?.tenantId;
  if (tenantId) {
    headers['x-tenant-id'] = tenantId;
  }
  const outletId = user?.outletId || paired?.outletId;
  if (outletId) {
    headers['x-outlet-id'] = outletId;
  }
  return headers;
};

const platformAuthHeader = (): Record<string, string> => {
  const token = platformStorage.getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const api = {
  getSystemStatus: async (): Promise<{
    status: string;
    data?: {
      maintenanceMode: boolean;
      maintenanceMessage: string;
      estimatedEndTime: string | null;
      activatedAt: string | null;
    };
    message?: string;
  }> => {
    const res = await fetch('/api/platform/system-status');
    return res.json();
  },

  // ----------------------------------------------------
  // AUTENTIKASI
  // ----------------------------------------------------
  loginWithPassword: async (email: string, password: string): Promise<AuthResponse> => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return res.json();
  },

  requestPasswordReset: async (
    email: string
  ): Promise<{ status: string; message: string; retryAfter?: number }> => {
    const res = await fetch('/api/auth/password/reset/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    return res.json();
  },

  confirmPasswordReset: async (payload: {
    email: string;
    otp: string;
    newPassword: string;
  }): Promise<{ status: string; message: string; remainingAttempts?: number }> => {
    const res = await fetch('/api/auth/password/reset/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  loginWithPin: async (
    pin: string,
    userCode?: string,   // ID Staff kasir (5 digit, misal: 10001)
    email?: string,
    outletId?: string,
    tenantId?: string
  ): Promise<AuthResponse> => {
    const res = await fetch('/api/auth/pin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin, userCode, email, outletId, tenantId }),
    });
    return res.json();
  },

  pairDevice: async (tenantSlug: string, staffCode: string, authPin: string): Promise<{
    status: string;
    message: string;
    data?: {
      tenant: { id: string; businessName: string; slug: string; phone?: string };
      outlets: Array<{ id: string; name: string; address?: string; phone?: string }>;
      authorizedBy: string;
      pairingToken?: string;
      token?: string;
      user?: any;
    };
  }> => {
    const res = await fetch('/api/auth/pair-device', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenantSlug, staffCode, authPin }),
    });
    return res.json();
  },

  getPairedOutletCashiers: async (
    tenantId: string,
    outletId?: string
  ): Promise<{
    status: string;
    data: Array<{ id: string; name: string; role: string; email: string; userCode?: string }>;
  }> => {
    const query = new URLSearchParams({ tenantId });
    if (outletId) query.append('outletId', outletId);
    const headers: Record<string, string> = { ...authHeader() };
    const pairingToken = pairedDeviceStorage.get()?.pairingToken;
    if (pairingToken) {
      headers['X-Pairing-Token'] = pairingToken;
    }
    const res = await fetch(`/api/auth/paired-cashiers?${query.toString()}`, { headers });
    return res.json();
  },

  getProfile: async (): Promise<{ status: string; data?: User; message?: string }> => {
    const res = await fetch('/api/auth/me', {
      headers: authHeader(),
    });
    return res.json();
  },

  checkHealth: async (): Promise<{ status: string; message: string }> => {
    const res = await fetch('/api/health');
    return res.json();
  },

  // ----------------------------------------------------
  // KATEGORI
  // ----------------------------------------------------
  getCategories: async (outletId?: string, isActive?: string, hasProductsOnly?: boolean): Promise<{ status: string; data: Category[] }> => {
    const query = new URLSearchParams();
    if (outletId) query.append('outletId', outletId);
    if (isActive) query.append('isActive', isActive);
    if (hasProductsOnly) query.append('hasProductsOnly', 'true');
    const url = `/api/categories${query.toString() ? `?${query.toString()}` : ''}`;
    const res = await fetch(url, {
      headers: authHeader(),
    });
    return res.json();
  },

  createCategory: async (name: string): Promise<{ status: string; data?: Category; message?: string }> => {
    const res = await fetch('/api/categories', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify({ name }),
    });
    return res.json();
  },

  updateCategory: async (id: string, name: string): Promise<{ status: string; data?: Category; message?: string }> => {
    const res = await fetch(`/api/categories/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify({ name }),
    });
    return res.json();
  },

  deleteCategory: async (id: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/categories/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // PRODUK
  // ----------------------------------------------------
  getProducts: async (params?: { search?: string; categoryId?: string; outletId?: string; isActive?: string }): Promise<{ status: string; data: Product[] }> => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.categoryId) query.append('categoryId', params.categoryId);
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.isActive) query.append('isActive', params.isActive);

    const res = await fetch(`/api/products?${query.toString()}`, {
      headers: authHeader(),
    });
    const result = await res.json();
    if (result.status === 'success' && Array.isArray(result.data)) {
      result.data = result.data.map((p: Product) => {
        if (p.description && typeof p.description === 'string' && p.description.startsWith('{')) {
          try {
            const parsed = JSON.parse(p.description);
            if (parsed && typeof parsed === 'object') {
              return {
                ...p,
                description: parsed.text !== undefined ? parsed.text : p.description,
                modifiers: (p.modifiers && p.modifiers.length > 0)
                  ? p.modifiers
                  : (Array.isArray(parsed.modifiers) ? parsed.modifiers : undefined),
              };
            }
          } catch (e) {
            // fallback plain description
          }
        }
        return p;
      });
    }
    return result;
  },

  createProduct: async (data: any): Promise<{ status: string; data?: Product; message?: string; errors?: any }> => {
    const res = await fetch('/api/products', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateProduct: async (id: string, data: any): Promise<{ status: string; data?: Product; message?: string }> => {
    const res = await fetch(`/api/products/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getProductDeleteInfo: async (
    id: string,
    outletId?: string
  ): Promise<{
    status: string;
    data?: {
      id: string;
      name: string;
      categoryName?: string;
      outletName: string;
      currentStock: number;
      transactionCount: number;
      hasTransactions: boolean;
    };
    message?: string;
  }> => {
    const url = outletId ? `/api/products/${id}/delete-info?outletId=${outletId}` : `/api/products/${id}/delete-info`;
    const res = await fetch(url, {
      headers: authHeader(),
    });
    return res.json();
  },

  deleteProduct: async (id: string, outletId?: string): Promise<{ status: string; message?: string }> => {
    const url = outletId ? `/api/products/${id}?outletId=${outletId}` : `/api/products/${id}`;
    const res = await fetch(url, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  getBundleItems: async (productId: string): Promise<{
    status: string;
    data?: {
      productId: string;
      productName: string;
      productType: string;
      estimatedHpp: number;
      bundleItems: Array<{
        id: string;
        childProductId: string;
        childVariantId?: string | null;
        childProductName: string;
        childProductType: string;
        childUnit: string;
        childImageUrl?: string | null;
        childVariantName: string;
        childSku: string;
        childBarcode?: string | null;
        childBasePrice: number;
        childAverageCost: number;
        quantity: number;
        slotName?: string | null;
        priceAdjustment?: number;
        isDefault?: boolean;
        costAllocationPercent?: number | null;
      }>;
    };
    message?: string;
  }> => {
    const res = await fetch(`/api/products/${productId}/bundle-items`, {
      headers: authHeader(),
    });
    return res.json();
  },

  updateBundleItems: async (
    productId: string,
    bundleItems: Array<{
      childProductId: string;
      childVariantId?: string | null;
      quantity: number;
      slotName?: string | null;
      priceAdjustment?: number;
      isDefault?: boolean;
      costAllocationPercent?: number | null;
    }>
  ): Promise<{ status: string; message: string }> => {
    const res = await fetch(`/api/products/${productId}/bundle-items`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify({ bundleItems }),
    });
    return res.json();
  },

  getPriceTiers: async (productId: string): Promise<{
    status: string;
    data?: {
      productId: string;
      productName: string;
      priceTiers: Array<{
        id: string;
        variantId?: string | null;
        variantName: string;
        minQuantity: number;
        tierPrice: number;
        basePrice?: number | null;
      }>;
    };
    message?: string;
  }> => {
    const res = await fetch(`/api/products/${productId}/price-tiers`, {
      headers: authHeader(),
    });
    return res.json();
  },

  updatePriceTiers: async (
    productId: string,
    priceTiers: Array<{
      variantId?: string | null;
      minQuantity: number;
      tierPrice: number;
    }>
  ): Promise<{ status: string; message: string }> => {
    const res = await fetch(`/api/products/${productId}/price-tiers`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify({ priceTiers }),
    });
    return res.json();
  },

  updateProductVariants: async (
    productId: string,
    variants: Array<{
      id?: string;
      name: string;
      sku: string;
      barcode?: string | null;
      price: number;
      inventoryQuantityMultiplier: number;
    }>
  ): Promise<{ status: string; message?: string; data?: { variants: any[] } }> => {
    const res = await fetch(`/api/products/${productId}/variants`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify({ variants }),
    });
    return res.json();
  },

  lookupProductByBarcode: async (
    code: string,
    outletId?: string
  ): Promise<{ status: string; message?: string; data?: { product: Product; matchedVariant: any } }> => {
    const params = new URLSearchParams({ code: code.trim() });
    if (outletId) params.set('outletId', outletId);
    const res = await fetch(`/api/products/lookup-barcode?${params.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  bulkProductAction: async (data: {
    action: 'DELETE' | 'SET_STATUS' | 'CHANGE_CATEGORY';
    productIds: string[];
    isActive?: boolean;
    categoryId?: string;
    outletId?: string;
  }): Promise<{ status: string; message: string }> => {
    const res = await fetch('/api/products/bulk-action', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  bulkImportProducts: async (data: {
    items: Array<{
      name: string;
      sku: string;
      barcode?: string | null;
      categoryName?: string | null;
      costPrice: number;
      basePrice: number;
      unit?: string;
      description?: string | null;
      initialStock?: number;
      minStockAlert?: number;
    }>;
    outletId?: string;
  }): Promise<{
    status: string;
    message: string;
    data?: {
      total: number;
      created: number;
      updated: number;
      failed: number;
      errors: Array<{ sku: string; name: string; error: string }>;
    };
  }> => {
    const res = await fetch('/api/products/bulk-import', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getAvailableProductsForOutlet: async (
    outletId: string,
    search?: string
  ): Promise<{ status: string; data: any[]; message?: string }> => {
    const query = new URLSearchParams({ outletId });
    if (search) query.append('search', search);
    const res = await fetch(`/api/products/available-for-outlet?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  assignProductsToOutlet: async (data: {
    outletId: string;
    assignments: { productId: string; initialStock: number; customPrice?: number }[];
  }): Promise<{ status: string; message?: string }> => {
    const res = await fetch('/api/products/assign-to-outlet', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // INVENTORI & MUTASI KARTU STOK
  // ----------------------------------------------------
  recordStockIn: async (data: {
    productId?: string;
    inventoryItemId?: string;
    quantity: number;
    notes?: string;
    poNumber?: string;
    supplierName?: string;
    newCostPrice?: number;
    usePurchaseUom?: boolean;
    outletId?: string;
  }): Promise<any> => {
    const res = await fetch('/api/inventory/stock-in', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  recordStockOut: async (data: {
    productId: string;
    quantity: number;
    notes?: string;
    outletId?: string;
  }): Promise<any> => {
    const res = await fetch('/api/inventory/stock-out', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  recordStockAdjustment: async (data: {
    productId?: string;
    inventoryItemId?: string;
    actualStock: number;
    notes: string;
    outletId?: string;
  }): Promise<any> => {
    const res = await fetch('/api/inventory/adjustment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  recordBulkStockAdjustment: async (data: {
    outletId?: string;
    generalNotes?: string;
    items: Array<{
      productId?: string;
      inventoryItemId?: string;
      actualStock: number;
      notes?: string;
    }>;
  }): Promise<{ status: string; message: string; data?: any }> => {
    const res = await fetch('/api/inventory/bulk-adjustment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  recordBulkStockIn: async (data: {
    outletId?: string;
    supplierName?: string;
    poNumber?: string;
    generalNotes?: string;
    items: Array<{
      productId?: string;
      inventoryItemId?: string;
      quantity: number;
      newCostPrice?: number;
      notes?: string;
    }>;
  }): Promise<{ status: string; message: string; data?: any }> => {
    const res = await fetch('/api/inventory/bulk-stock-in', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  recordBulkStockOut: async (data: {
    outletId?: string;
    generalReason?: string;
    generalNotes?: string;
    items: Array<{
      productId?: string;
      inventoryItemId?: string;
      quantity: number;
      reason?: string;
      notes?: string;
    }>;
  }): Promise<{ status: string; message: string; data?: any }> => {
    const res = await fetch('/api/inventory/bulk-stock-out', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  recordBulkTransfer: async (data: {
    sourceOutletId: string;
    targetOutletId: string;
    transferNumber?: string;
    generalNotes?: string;
    items: Array<{
      productId?: string;
      inventoryItemId?: string;
      quantity: number;
      notes?: string;
    }>;
  }): Promise<{ status: string; message: string; data?: any }> => {
    const res = await fetch('/api/inventory/bulk-transfer', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  transferStock: async (data: {
    productId?: string;
    inventoryItemId?: string;
    sourceOutletId: string;
    targetOutletId: string;
    quantity: number;
    notes?: string;
  }): Promise<{ status: string; message: string; data?: any }> => {
    const res = await fetch('/api/inventory/transfer', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getStockMovements: async (params?: {
    productId?: string;
    outletId?: string;
    type?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
  }): Promise<{ status: string; data: StockMovement[] }> => {
    const query = new URLSearchParams();
    if (params?.productId) query.append('productId', params.productId);
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.type) query.append('type', params.type);
    if (params?.search) query.append('search', params.search);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.limit) query.append('limit', params.limit.toString());

    const res = await fetch(`/api/inventory/movements?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getLowStockProducts: async (): Promise<{ status: string; data: LowStockProduct[] }> => {
    const res = await fetch('/api/inventory/low-stock', {
      headers: authHeader(),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // TRANSAKSI PENJUALAN KASIR (CHECKOUT & ORDERS)
  // ----------------------------------------------------
  checkoutOrder: async (
    payload: CheckoutPayload,
    options?: { idempotencyKey?: string }
  ): Promise<{ status: string; data?: Order; message?: string }> => {
    const key =
      options?.idempotencyKey ||
      (payload as any).clientRequestId ||
      (payload as any).offlineReferenceId ||
      (payload as any).idempotencyKey;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...authHeader(),
    };

    if (key) {
      headers['X-Idempotency-Key'] = key;
      headers['Idempotency-Key'] = key;
    }

    const res = await fetch('/api/orders/checkout', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  getOrders: async (params?: { search?: string; channel?: string; outletId?: string; shiftId?: string; cashierId?: string; startDate?: string; endDate?: string; limit?: number; page?: number }): Promise<{ status: string; data: Order[]; meta?: any }> => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.channel && params.channel !== 'ALL') query.append('channel', params.channel);
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.shiftId) query.append('shiftId', params.shiftId);
    if (params?.cashierId) query.append('cashierId', params.cashierId);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.limit) query.append('limit', params.limit.toString());
    if (params?.page) query.append('page', params.page.toString());

    const res = await fetch(`/api/orders?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getOrderById: async (id: string): Promise<{ status: string; data?: Order; message?: string }> => {
    const res = await fetch(`/api/orders/${id}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  sendOrderEmail: async (orderId: string, email: string): Promise<{ status: string; message: string; previewUrl?: string }> => {
    const res = await fetch(`/api/orders/${orderId}/send-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify({ email }),
    });
    return res.json();
  },

  sendOrderWhatsApp: async (orderId: string, recipientPhone?: string): Promise<{ status: string; message: string; data?: any }> => {
    const res = await fetch(`/api/orders/${orderId}/send-whatsapp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify({ recipientPhone }),
    });
    return res.json();
  },

  voidOrder: async (
    orderId: string,
    payload: { pin?: string; reason: string; notes?: string }
  ): Promise<{ status: string; code?: string; message: string; data?: any }> => {
    const res = await fetch(`/api/orders/${orderId}/void`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  voidOrderItem: async (
    orderId: string,
    payload: { orderItemId: string; quantityToVoid?: number; pin?: string; reason: string; notes?: string }
  ): Promise<{ status: string; code?: string; message: string; data?: any }> => {
    const res = await fetch(`/api/orders/${orderId}/void-item`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  returnOrderItems: async (
    orderId: string,
    payload: {
      items: Array<{ orderItemId: string; quantity: number; restockItem: boolean }>;
      reason: 'CUSTOMER_RETURN' | 'DAMAGED_GOODS' | 'WRONG_ITEM' | 'DISSATISFIED_SERVICE' | 'BILLING_ERROR';
      refundMethod?: 'CASH' | 'TRANSFER' | 'QRIS';
      notes?: string;
      supervisorPin?: string;
    }
  ): Promise<{ status: string; message: string; data?: any }> => {
    const res = await fetch(`/api/orders/${orderId}/return`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  voidLaundryOrder: async (
    orderId: string,
    payload: { pin: string; reason: string; notes?: string }
  ): Promise<{ status: string; code?: string; message: string; data?: { orderId: string; invoiceNumber: string; approvedBy: string } }> => {
    const res = await fetch(`/api/laundry/orders/${orderId}/void`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  // Fitur Tahan Pesanan Kasir (Hold Orders)
  holdOrder: async (data: {
    outletId?: string;
    customerName?: string;
    channel?: string;
    tableNumber?: string;
    note?: string;
    items: any[];
    onDemandQuantities?: Record<string, number>;
    appliedPromotion?: any;
    totalAmount: number;
  }): Promise<{ status: string; data?: HoldOrder; message?: string }> => {
    const res = await fetch('/api/orders/hold', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getHoldOrders: async (outletId?: string): Promise<{ status: string; data: HoldOrder[]; message?: string }> => {
    const query = new URLSearchParams();
    if (outletId) query.append('outletId', outletId);

    const res = await fetch(`/api/orders/hold?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  deleteHoldOrder: async (id: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/orders/hold/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  // Fitur Tagihan Meja Terbuka (Open Tab / Bayar Nanti)
  createOpenTab: async (data: OpenTabPayload): Promise<{ status: string; data?: OpenTabOrder; message?: string }> => {
    const res = await fetch('/api/orders/open-tab', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getOpenTabs: async (outletId?: string): Promise<{ status: string; data: OpenTabOrder[]; message?: string }> => {
    const query = new URLSearchParams();
    if (outletId) query.append('outletId', outletId);

    const res = await fetch(`/api/orders/open-tabs?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  cancelOpenTab: async (id: string, reason?: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/orders/${id}/cancel-tab`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify({ reason }),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // MANAJEMEN SHIFT KASIR (X/Z REPORT)
  // ----------------------------------------------------
  startShift: async (data: { startingCash: number; notes?: string; outletId?: string }): Promise<any> => {
    const res = await fetch('/api/shifts/start', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getCurrentShift: async (): Promise<any> => {
    const res = await fetch('/api/shifts/current', {
      headers: authHeader(),
    });
    return res.json();
  },

  getXReport: async (): Promise<any> => {
    const res = await fetch('/api/shifts/x-report', {
      headers: authHeader(),
    });
    return res.json();
  },

  closeShift: async (data: { actualCash: number; notes?: string }): Promise<any> => {
    const res = await fetch('/api/shifts/close', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getShiftHistory: async (outletId?: string, params?: { startDate?: string; endDate?: string; limit?: number }): Promise<any> => {
    const query = new URLSearchParams();
    if (outletId) query.append('outletId', outletId);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.limit) query.append('limit', params.limit.toString());

    const res = await fetch(`/api/shifts?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getShifts: async (params?: { outletId?: string; startDate?: string; endDate?: string; limit?: number }): Promise<any> => {
    const query = new URLSearchParams();
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.limit) query.append('limit', params.limit.toString());

    const res = await fetch(`/api/shifts?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getShiftById: async (id: string): Promise<any> => {
    const res = await fetch(`/api/shifts/${id}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  recordCashMovement: async (data: { type?: 'CASH_OUT' | 'CASH_IN'; category: string; amount: number; notes: string }): Promise<any> => {
    const res = await fetch('/api/shifts/cash-movement', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getCashMovements: async (shiftId?: string): Promise<any> => {
    const query = new URLSearchParams();
    if (shiftId) query.append('shiftId', shiftId);
    const res = await fetch(`/api/shifts/cash-movements?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  // Setoran Kas Shift ke Pusat / Bank (P2)
  createShiftCashDeposit: async (data: {
    shiftId: string;
    amount: number;
    targetAccount: string;
    referenceNumber?: string;
    proofPhotoUrl?: string;
    notes?: string;
  }): Promise<any> => {
    const res = await fetch('/api/shifts/deposits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getShiftCashDeposits: async (params?: {
    outletId?: string;
    shiftId?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }): Promise<any> => {
    const query = new URLSearchParams();
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.shiftId) query.append('shiftId', params.shiftId);
    if (params?.status) query.append('status', params.status);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));

    const res = await fetch(`/api/shifts/deposits?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  verifyShiftCashDeposit: async (
    id: string,
    data: { status: 'VERIFIED' | 'REJECTED'; rejectionReason?: string }
  ): Promise<any> => {
    const res = await fetch(`/api/shifts/deposits/${id}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // LAPORAN FINANSIAL & AKUNTANSI SEDERHANA
  // ----------------------------------------------------
  getFinancialReport: async (params?: { startDate?: string; endDate?: string; outletId?: string }): Promise<any> => {
    const query = new URLSearchParams();
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.outletId) query.append('outletId', params.outletId);

    const res = await fetch(`/api/reports/financial?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getShiftDiscrepanciesReport: async (params?: { startDate?: string; endDate?: string; outletId?: string }): Promise<any> => {
    const query = new URLSearchParams();
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.outletId) query.append('outletId', params.outletId);

    const res = await fetch(`/api/reports/shifts?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getProductPerformanceReport: async (params?: {
    startDate?: string;
    endDate?: string;
    outletId?: string;
    sortBy?: 'volume' | 'revenue' | 'profit';
    limit?: number;
  }): Promise<any> => {
    const query = new URLSearchParams();
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.sortBy) query.append('sortBy', params.sortBy);
    if (params?.limit) query.append('limit', String(params.limit));

    const res = await fetch(`/api/reports/product-performance?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getDeadStockReport: async (params?: { days?: number; outletId?: string }): Promise<any> => {
    const query = new URLSearchParams();
    if (params?.days) query.append('days', String(params.days));
    if (params?.outletId) query.append('outletId', params.outletId);

    const res = await fetch(`/api/reports/dead-stock?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getRetailStockValuation: async (params?: { outletId?: string }): Promise<{
    status: string;
    data?: {
      totalSkus: number;
      totalUnits: number;
      totalCostValuation: number;
      totalRetailValuation: number;
      potentialGrossProfit: number;
      potentialMarginPercent: number;
      lowStockCount: number;
      outOfStockCount: number;
      byCategory: Array<{
        categoryName: string;
        skuCount: number;
        totalUnits: number;
        costValue: number;
        retailValue: number;
      }>;
    };
    message?: string;
  }> => {
    const query = new URLSearchParams();
    if (params?.outletId) query.append('outletId', params.outletId);
    const res = await fetch(`/api/reports/stock-valuation?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  exportAnalyticsReport: async (
    type: 'pnl' | 'products' | 'shifts' | 'deadstock',
    params?: { startDate?: string; endDate?: string }
  ): Promise<Blob> => {
    const query = new URLSearchParams();
    query.append('type', type);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);

    const res = await fetch(`/api/reports/export?${query.toString()}`, {
      headers: authHeader(),
    });
    if (!res.ok) {
      throw new Error('Gagal mengunduh file ekspor laporan');
    }
    return res.blob();
  },

  getCashFlowReport: async (params?: { startDate?: string; endDate?: string; outletId?: string }): Promise<any> => {
    const query = new URLSearchParams();
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.outletId) query.append('outletId', params.outletId);

    const res = await fetch(`/api/reports/cash-flow?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getSalesPerformanceReport: async (params?: { startDate?: string; endDate?: string; outletId?: string }): Promise<any> => {
    const query = new URLSearchParams();
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.outletId) query.append('outletId', params.outletId);

    const res = await fetch(`/api/reports/sales-performance?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getCustomerDebts: async (params?: {
    search?: string;
    status?: string;
    customerId?: string;
    outletId?: string;
    page?: number;
    limit?: number;
  }): Promise<any> => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.status) query.append('status', params.status);
    if (params?.customerId) query.append('customerId', params.customerId);
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.page) query.append('page', params.page.toString());
    if (params?.limit) query.append('limit', params.limit.toString());

    const res = await fetch(`/api/customers/debts?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getCustomerDebtDetail: async (debtId: string): Promise<any> => {
    const res = await fetch(`/api/customers/debts/${debtId}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  payCustomerDebt: async (
    debtId: string,
    data: { amount: number; paymentMethod?: string; shiftId?: string; notes?: string; referenceNumber?: string }
  ): Promise<any> => {
    const res = await fetch(`/api/customers/debts/${debtId}/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // MANAJEMEN PENGGUNA & STAF
  // ----------------------------------------------------
  getUsers: async (): Promise<{ status: string; data?: any[]; message?: string }> => {
    const res = await fetch('/api/users', {
      headers: authHeader(),
    });
    return res.json();
  },

  getNextUserCode: async (role?: string): Promise<{ status: string; data?: { userCode: string; role: string }; message?: string }> => {
    const query = role ? `?role=${encodeURIComponent(role)}` : '';
    const res = await fetch(`/api/users/next-code${query}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createUser: async (data: {
    name: string;
    email: string;
    password?: string;
    userCode?: string;
    pin: string;
    voidPin?: string | null;
    role: string;
    customRoleId?: string | null;
    outletId?: string | null;
    canCashOut?: boolean;
  }): Promise<any> => {
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateUser: async (
    id: string,
    data: {
      name?: string;
      email?: string;
      password?: string;
      userCode?: string;
      pin?: string | null;
      voidPin?: string | null;
      clearVoidPin?: boolean;
      role?: string;
      customRoleId?: string | null;
      isActive?: boolean;
      outletId?: string | null;
      canCashOut?: boolean;
    }
  ): Promise<any> => {
    const res = await fetch(`/api/users/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deleteUser: async (id: string): Promise<any> => {
    const res = await fetch(`/api/users/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  revokeUserSession: async (userId: string): Promise<{ status: string; message: string; data?: any }> => {
    const res = await fetch(`/api/users/${userId}/revoke-session`, {
      method: 'POST',
      headers: authHeader(),
    });
    return res.json();
  },

  forceLogoutUser: async (userId: string): Promise<{ status: string; message: string; data?: any }> => {
    const res = await fetch(`/api/users/${userId}/force-logout`, {
      method: 'POST',
      headers: authHeader(),
    });
    return res.json();
  },

  revokeAllSessions: async (excludeCurrent: boolean = true): Promise<{ status: string; message: string; data?: any }> => {
    const res = await fetch('/api/users/revoke-all-sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify({ excludeCurrent }),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // MANAJEMEN AKSES & PERAN (RBAC)
  // ----------------------------------------------------
  getSystemPermissions: async (): Promise<{ status: string; data?: any[]; message?: string }> => {
    const res = await fetch('/api/users/roles/permissions', {
      headers: authHeader(),
    });
    return res.json();
  },

  getRoles: async (): Promise<{ status: string; data?: any[]; message?: string }> => {
    const res = await fetch('/api/users/roles', {
      headers: authHeader(),
    });
    return res.json();
  },

  createRole: async (data: any): Promise<any> => {
    const res = await fetch('/api/users/roles', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateRole: async (id: string, data: any): Promise<any> => {
    const res = await fetch(`/api/users/roles/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deleteRole: async (id: string): Promise<any> => {
    const res = await fetch(`/api/users/roles/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // SAAS MULTI-TENANT & ONBOARDING KLIEN
  // ----------------------------------------------------
  sendRegistrationOtp: async (data: {
    email: string;
    name?: string;
  }): Promise<{
    status: string;
    message?: string;
    data?: { email: string; expiresInSeconds: number; previewUrl?: string };
  }> => {
    const res = await fetch('/api/saas/otp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  verifyRegistrationOtp: async (data: {
    email: string;
    otp: string;
  }): Promise<{
    status: string;
    message?: string;
    data?: { email: string; isVerified: boolean };
  }> => {
    const res = await fetch('/api/saas/otp/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  saasRegister: async (data: {
    firstName: string;
    lastName?: string;
    phone: string;
    email: string;
    password: string;
    confirmPassword?: string;
    businessName?: string;
    ownerName?: string;
    promoCode?: string;
  }): Promise<{
    status: string;
    data?: {
      tenant: any;
      user: any;
      payment?: {
        invoiceNumber: string;
        amount: number;
        discountAmount: number;
        bonusTokens: number;
        isFree: boolean;
        qrString?: string;
        paymentUrl?: string;
        expiredAt?: string;
        isSandbox?: boolean;
      };
    };
    message?: string;
    errors?: any;
  }> => {
    const res = await fetch('/api/saas/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getPublicPlatformConfig: async (): Promise<{
    status: string;
    data?: {
      registrationFee: number;
      registrationBonusTokens: number;
      tokenPrice: number;
      minTokenPurchase: number;
      packages: any[];
    };
    message?: string;
  }> => {
    const res = await fetch('/api/saas/public-config');
    return res.json();
  },

  validateRegistrationPromo: async (code: string): Promise<{
    status: string;
    data?: {
      code: string;
      name: string;
      type: string;
      value: number;
      originalFee: number;
      discountAmount: number;
      bonusTokens: number;
      totalBonusTokens: number;
      finalAmount: number;
      isFree: boolean;
    };
    message?: string;
  }> => {
    const res = await fetch(`/api/saas/promos/validate-registration?code=${encodeURIComponent(code.trim().toUpperCase())}`);
    return res.json();
  },

  getPublicPromos: async (): Promise<{
    status: string;
    data?: Array<{
      id: string;
      code: string;
      name: string;
      description?: string | null;
      type: 'DISCOUNT_PERCENT' | 'DISCOUNT_FIXED' | 'BONUS_TOKENS';
      value: number;
      minSpend: number;
      maxDiscount?: number | null;
      scope: 'ALL' | 'REGISTRATION' | 'TOPUP';
      validUntil?: string | null;
      isPublished: boolean;
      isActive: boolean;
    }>;
    message?: string;
  }> => {
    const res = await fetch('/api/saas/promos/public');
    return res.json();
  },

  createInitialStore: async (data: {
    merchantName: string;
    storeName: string;
    address: string;
    phone?: string;
    industries: string[];
  }): Promise<{ status: string; data?: any; message?: string; errors?: any }> => {
    const res = await fetch('/api/saas/stores/create-initial', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  saasOnboard: async (data: {
    outletId: string;
    address?: string;
    phone?: string;
    warehouse?: {
      name: string;
      address?: string;
      phone?: string;
    };
    receiptSize?: string;
    receiptFooter?: string;
    spvName?: string;
    spvPin?: string;
    cashierName?: string;
    cashierPin?: string;
    initialProduct?: {
      name: string;
      categoryName: string;
      unit: string;
      costPrice: number;
      basePrice: number;
      storeStock?: number;
      warehouseStock?: number;
      initialStock?: number;
      isUnlimited: boolean;
    };
    seedSampleProducts?: boolean;
  }): Promise<{ status: string; data?: any; message?: string; errors?: any }> => {
    const res = await fetch('/api/saas/onboarding', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  saasSubscription: async (): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/saas/subscription', {
      headers: authHeader(),
    });
    return res.json();
  },

  getMySubscription: async (): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/saas/subscription', {
      headers: authHeader(),
    });
    return res.json();
  },

  getMyInvoices: async (): Promise<{ status: string; data?: any[]; message?: string }> => {
    const res = await fetch('/api/saas/invoices', {
      headers: authHeader(),
    });
    return res.json();
  },

  cancelInvoice: async (invoiceNumber: string): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch(`/api/saas/invoices/${encodeURIComponent(invoiceNumber)}/cancel`, {
      method: 'POST',
      headers: authHeader(),
    });
    return res.json();
  },

  topUpTokens: async (data: {
    tokenAmount: number;
    promoCode?: string;
    paymentMethod?: string;
  }): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/saas/subscription/top-up', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  validateTenantPromo: async (params: {
    code: string;
    tokenAmount?: number;
  }): Promise<{ status: string; data?: any; message?: string }> => {
    const query = new URLSearchParams();
    query.append('code', params.code);
    if (params.tokenAmount) query.append('tokenAmount', params.tokenAmount.toString());

    const res = await fetch(`/api/saas/promos/validate?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getPlatformPaymentConfigForOwner: async (): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/saas/payment-config', {
      headers: authHeader(),
    });
    return res.json();
  },

  getTenantNotifications: async (): Promise<{ status: string; data?: PlatformNotification[]; message?: string }> => {
    const res = await fetch('/api/saas/notifications', {
      headers: authHeader(),
    });
    return res.json();
  },

  checkPakasirInvoiceStatus: async (invoiceNumber: string): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch(`/api/saas/pakasir/status/${encodeURIComponent(invoiceNumber)}`);
    return res.json();
  },

  simulatePakasirSandboxPayment: async (invoiceNumber: string): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/saas/pakasir/simulate-sandbox-pay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invoiceNumber }),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // LEVEL 1: SAAS PLATFORM (INTERNAL WELL POS)
  // ----------------------------------------------------
  platformLogin: async (email: string, password: string): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/platform/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return res.json();
  },

  getPlatformDashboard: async (): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/platform/dashboard', {
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  getPlatformTenants: async (params?: { search?: string; status?: string }): Promise<{ status: string; data?: any[]; message?: string }> => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.status) query.append('status', params.status);

    const res = await fetch(`/api/platform/tenants?${query.toString()}`, {
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  updateTenantStatus: async (id: string, status: string, notes?: string): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch(`/api/platform/tenants/${id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...platformAuthHeader(),
      },
      body: JSON.stringify({ status, notes }),
    });
    return res.json();
  },

  getPlatformPlans: async (): Promise<{ status: string; data?: any[]; message?: string }> => {
    const res = await fetch('/api/platform/plans', {
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  getPlatformTenantDetail: async (id: string): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch(`/api/platform/tenants/${id}`, {
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  updateTenantSubscription: async (
    id: string,
    planId?: string,
    durationDays?: number | null,
    planCode?: string,
    extraOptions?: {
      neverExpires?: boolean;
      tokenAmount?: number;
      notes?: string;
      paymentMethod?: string;
      promoCode?: string;
      discountAmount?: number;
      amount?: number;
    }
  ): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch(`/api/platform/tenants/${id}/subscription`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...platformAuthHeader(),
      },
      body: JSON.stringify({
        planId,
        durationDays: durationDays ?? undefined,
        planCode,
        neverExpires: extraOptions?.neverExpires ?? true,
        tokenAmount: extraOptions?.tokenAmount,
        notes: extraOptions?.notes,
        paymentMethod: extraOptions?.paymentMethod,
        promoCode: extraOptions?.promoCode,
        discountAmount: extraOptions?.discountAmount,
        amount: extraOptions?.amount,
      }),
    });
    return res.json();
  },

  impersonateTenant: async (id: string, outletId?: string): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch(`/api/platform/tenants/${id}/impersonate`, {
      method: 'POST',
      headers: { ...platformAuthHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ outletId }),
    });
    return res.json();
  },

  togglePlatformOutletStatus: async (outletId: string, isActive?: boolean): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch(`/api/platform/outlets/${outletId}/status`, {
      method: 'PATCH',
      headers: { ...platformAuthHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive }),
    });
    return res.json();
  },

  resetTenantOwnerPassword: async (id: string): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch(`/api/platform/tenants/${id}/reset-password`, {
      method: 'POST',
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // PLATFORM SAAS BILLING, INVOICE & MUTASI TOKEN
  // ----------------------------------------------------
  getPlatformInvoices: async (params?: { search?: string; status?: string }): Promise<{ status: string; data?: any[]; message?: string }> => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.status) query.append('status', params.status);
    const res = await fetch(`/api/platform/invoices?${query.toString()}`, {
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  verifyPlatformInvoicePayment: async (id: string, paymentChannel?: string, paymentProofUrl?: string): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch(`/api/platform/invoices/${id}/verify-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...platformAuthHeader() },
      body: JSON.stringify({ paymentChannel, paymentProofUrl }),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // PLATFORM SAAS STAFF & RBAC MANAGEMENT
  // ----------------------------------------------------
  getPlatformUsers: async (): Promise<{ status: string; data?: any[]; message?: string }> => {
    const res = await fetch('/api/platform/users', { headers: platformAuthHeader() });
    return res.json();
  },

  createPlatformUser: async (data: { name: string; email: string; password: string; role: string }): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/platform/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...platformAuthHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updatePlatformUser: async (id: string, data: { name?: string; role?: string; password?: string }): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch(`/api/platform/users/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...platformAuthHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deletePlatformUser: async (id: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/platform/users/${id}`, {
      method: 'DELETE',
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // PLATFORM SAAS B2B PROMO VOUCHERS
  // ----------------------------------------------------
  getPlatformPromos: async (): Promise<{ status: string; data?: any[]; message?: string }> => {
    const res = await fetch('/api/platform/promos', { headers: platformAuthHeader() });
    return res.json();
  },

  createPlatformPromo: async (data: {
    code: string;
    name: string;
    description?: string;
    type: 'DISCOUNT_PERCENT' | 'DISCOUNT_FIXED' | 'BONUS_TOKENS';
    value: number;
    scope?: 'ALL' | 'REGISTRATION' | 'TOPUP';
    minSpend?: number;
    maxDiscount?: number | null;
    usageLimit?: number | null;
    validUntil?: string | null;
    isPublished?: boolean;
  }): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/platform/promos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...platformAuthHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updatePlatformPromo: async (
    id: string,
    data: {
      name?: string;
      description?: string | null;
      type?: 'DISCOUNT_PERCENT' | 'DISCOUNT_FIXED' | 'BONUS_TOKENS';
      value?: number;
      scope?: 'ALL' | 'REGISTRATION' | 'TOPUP';
      minSpend?: number;
      maxDiscount?: number | null;
      usageLimit?: number | null;
      validUntil?: string | null;
      isActive?: boolean;
      isPublished?: boolean;
    }
  ): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch(`/api/platform/promos/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...platformAuthHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  togglePlatformPromo: async (id: string): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch(`/api/platform/promos/${id}/toggle`, {
      method: 'PATCH',
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  togglePublishPlatformPromo: async (id: string): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch(`/api/platform/promos/${id}/toggle-publish`, {
      method: 'PATCH',
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  deletePlatformPromo: async (id: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/platform/promos/${id}`, {
      method: 'DELETE',
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  getPlatformPaymentSettings: async (): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/platform/payment-config', {
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  updatePlatformPaymentSettings: async (data: any): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/platform/payment-config', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...platformAuthHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getPlatformWhatsAppSettings: async (): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/platform/whatsapp/settings', {
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  updatePlatformWhatsAppSettings: async (data: any): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/platform/whatsapp/settings', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...platformAuthHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  testPlatformWhatsAppConnection: async (data: { apiKey?: string; testPhone?: string; phone?: string; message?: string }): Promise<{ status: string; device?: any; testSend?: any; message?: string; data?: any }> => {
    const res = await fetch('/api/platform/whatsapp/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...platformAuthHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // PENGELOLAAN NOTIFIKASI & PENGUMUMAN SUPERADMIN
  // ----------------------------------------------------
  getPlatformNotifications: async (): Promise<{ status: string; data?: PlatformNotification[]; message?: string }> => {
    const res = await fetch('/api/platform/notifications', {
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  createPlatformNotification: async (data: {
    title: string;
    message: string;
    type: 'MAINTENANCE' | 'INFO' | 'WARNING' | 'UPDATE';
    target: 'ALL' | 'SPECIFIC';
    targetTenantId?: string | null;
    targetTenantName?: string | null;
    expiresAt?: string | null;
    sendEmailBroadcast?: boolean;
  }): Promise<{ status: string; data?: PlatformNotification; message?: string }> => {
    const res = await fetch('/api/platform/notifications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...platformAuthHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deletePlatformNotification: async (id: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/platform/notifications/${id}`, {
      method: 'DELETE',
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // MODE PEMELIHARAAN SISTEM (MAINTENANCE MODE)
  // ----------------------------------------------------
  getMaintenanceConfig: async (): Promise<{
    status: string;
    data?: {
      maintenanceMode: boolean;
      maintenanceMessage: string;
      estimatedEndTime: string | null;
      activatedAt: string | null;
      activatedBy: string | null;
    };
    message?: string;
  }> => {
    const res = await fetch('/api/platform/system/maintenance', {
      headers: platformAuthHeader(),
    });
    return res.json();
  },

  updateMaintenanceMode: async (data: {
    enabled: boolean;
    message?: string;
    estimatedEndTime?: string | null;
  }): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/platform/system/maintenance', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...platformAuthHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // OUTLET TOKO (OUTLETS) & BIAYA DINAMIS
  // ----------------------------------------------------
  getOutlets: async (businessId?: string): Promise<{ status: string; data: Outlet[]; message?: string }> => {
    const url = businessId ? `/api/outlets?businessId=${encodeURIComponent(businessId)}` : '/api/outlets';
    const res = await fetch(url, {
      headers: authHeader(),
    });
    return res.json();
  },

  getOutletById: async (id: string): Promise<{ status: string; data?: Outlet; message?: string }> => {
    const res = await fetch(`/api/outlets/${id}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createOutlet: async (data: {
    name: string;
    address?: string;
    phone?: string;
    isWarehouse?: boolean;
    feesConfig?: OutletFee[];
    businessId?: string | null;
    industries?: string[];
  }): Promise<{ status: string; data?: Outlet; message?: string }> => {
    const res = await fetch('/api/outlets', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateOutlet: async (
    id: string,
    data: {
      name?: string;
      address?: string;
      phone?: string;
      isWarehouse?: boolean;
      isActive?: boolean;
      googleReviewUrl?: string | null;
      receiptConfig?: Partial<ReceiptConfig>;
      loyaltyConfig?: OutletLoyaltyConfig;
      [key: string]: any;
    }
  ): Promise<{ status: string; data?: Outlet; message?: string }> => {
    const res = await fetch(`/api/outlets/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateOutletFees: async (
    id: string,
    feesConfig: OutletFee[],
    supervisorPin?: string
  ): Promise<{ status: string; data?: OutletFee[]; message?: string }> => {
    const res = await fetch(`/api/outlets/${id}/fees`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify({ feesConfig, supervisorPin }),
    });
    return res.json();
  },

  updateOutletChannels: async (
    id: string,
    channelsConfig: SalesChannelConfig[],
    supervisorPin?: string
  ): Promise<{ status: string; data?: SalesChannelConfig[]; message?: string }> => {
    const res = await fetch(`/api/outlets/${id}/channels`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify({ channelsConfig, supervisorPin }),
    });
    return res.json();
  },

  updateOutletPaymentConfig: async (
    id: string,
    paymentConfig: PaymentConfig
  ): Promise<{ status: string; data?: PaymentConfig; message?: string }> => {
    const res = await fetch(`/api/outlets/${id}/payment-config`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify({ paymentConfig }),
    });
    return res.json();
  },

  // ==========================================
  // BUKU MENU QR & SELF-ORDERING API
  // ==========================================
  getQrTables: async (outletId?: string): Promise<{ status: string; data?: QrTable[]; message?: string }> => {
    const url = outletId ? `/api/qr-menu/tables?outletId=${outletId}` : '/api/qr-menu/tables';
    const res = await fetch(url, { headers: authHeader() });
    return res.json();
  },

  createQrTable: async (data: {
    outletId: string;
    tableNumber: string;
    name?: string;
    section?: string;
    capacity?: number;
  }): Promise<{ status: string; data?: QrTable; message?: string }> => {
    const res = await fetch('/api/qr-menu/tables', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateQrTable: async (
    id: string,
    data: {
      tableNumber?: string;
      name?: string;
      section?: string;
      capacity?: number;
      status?: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED';
    }
  ): Promise<{ status: string; data?: QrTable; message?: string }> => {
    const res = await fetch(`/api/qr-menu/tables/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deleteQrTable: async (id: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/qr-menu/tables/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  getQrMenuSettings: async (outletId: string): Promise<{ status: string; data?: QrMenuSettings; message?: string }> => {
    const res = await fetch(`/api/qr-menu/settings?outletId=${outletId}`, { headers: authHeader() });
    return res.json();
  },

  updateQrMenuSettings: async (
    data: Partial<QrMenuSettings> & { outletId: string }
  ): Promise<{ status: string; data?: QrMenuSettings; message?: string }> => {
    const res = await fetch('/api/qr-menu/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getQrLiveOrders: async (outletId?: string): Promise<{ status: string; data?: QrLiveOrder[]; message?: string }> => {
    const url = outletId ? `/api/qr-menu/orders?outletId=${outletId}` : '/api/qr-menu/orders';
    const res = await fetch(url, { headers: authHeader() });
    return res.json();
  },

  updateQrOrderStatus: async (orderId: string, status: string): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch(`/api/qr-menu/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify({ status }),
    });
    return res.json();
  },

  getPublicQrMenu: async (outletId: string, tableCode?: string): Promise<{ status: string; data?: PublicMenuResponse; message?: string }> => {
    const url = tableCode ? `/api/qr-menu/public/${outletId}?table=${tableCode}` : `/api/qr-menu/public/${outletId}`;
    const res = await fetch(url);
    return res.json();
  },

  submitPublicQrOrder: async (data: {
    outletId: string;
    tableNumber: string;
    customerName: string;
    customerPhone?: string;
    notes?: string;
    items: Array<{
      productId: string;
      variantId?: string;
      productName: string;
      variantName?: string;
      quantity: number;
      unitPrice: number;
      notes?: string;
      modifiers?: Array<{
        groupName: string;
        option: {
          id: string;
          name: string;
          priceDelta: number;
        };
      }>;
    }>;
  }): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/qr-menu/public/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // MODIFIERS & TOPPING (F&B)
  // ----------------------------------------------------
  getModifierGroups: async (): Promise<{ status: string; data: ModifierGroup[]; message?: string }> => {
    const res = await fetch('/api/modifiers', { headers: authHeader() });
    return res.json();
  },

  upsertModifierGroup: async (
    data: UpsertModifierGroupInput
  ): Promise<{ status: string; data?: ModifierGroup; message?: string }> => {
    const res = await fetch('/api/modifiers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deleteModifierGroup: async (id: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/modifiers/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  linkProductModifiers: async (
    productId: string,
    modifierGroupIds: string[]
  ): Promise<{ status: string; message?: string }> => {
    const res = await fetch('/api/modifiers/link-product', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify({ productId, modifierGroupIds }),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // RECIPES / BILL OF MATERIALS (BOM)
  // ----------------------------------------------------
  getRecipes: async (outletId?: string): Promise<{ status: string; data: Recipe[]; message?: string }> => {
    const url = outletId ? `/api/recipes?outletId=${outletId}` : '/api/recipes';
    const res = await fetch(url, { headers: authHeader() });
    return res.json();
  },

  getRecipeInventoryItems: async (
    outletId?: string,
    scope?: 'outlet' | 'all',
    filter?: 'raw_only' | 'exclude_composite' | 'all',
    usageType?: 'RAW_MATERIAL' | 'FINISHED_GOOD' | 'BOTH' | 'SUPPLY'
  ): Promise<{ status: string; data: RecipeInventoryItem[]; message?: string; meta?: any }> => {
    const params = new URLSearchParams();
    if (outletId) params.append('outletId', outletId);
    if (scope) params.append('scope', scope);
    if (filter) params.append('filter', filter);
    if (usageType) params.append('usageType', usageType);
    const queryStr = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`/api/recipes/inventory-items${queryStr}`, { headers: authHeader() });
    return res.json();
  },

  createInventoryItem: async (data: {
    name: string;
    itemCode?: string;
    canonicalUom: string;
    purchaseUom?: string | null;
    purchaseConversionFactor?: number;
    averageCost?: number;
    reorderPoint?: number;
    usageType?: 'RAW_MATERIAL' | 'FINISHED_GOOD' | 'BOTH' | 'SUPPLY';
    initialStock?: number;
    outletId?: string;
  }): Promise<{ status: string; data?: RecipeInventoryItem; message?: string }> => {
    const res = await fetch('/api/recipes/inventory-items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateInventoryItem: async (
    id: string,
    data: {
      name?: string;
      itemCode?: string;
      canonicalUom?: string;
      purchaseUom?: string | null;
      purchaseConversionFactor?: number;
      averageCost?: number;
      reorderPoint?: number;
      usageType?: 'RAW_MATERIAL' | 'FINISHED_GOOD' | 'BOTH' | 'SUPPLY';
    }
  ): Promise<{ status: string; data?: RecipeInventoryItem; message?: string }> => {
    const res = await fetch(`/api/recipes/inventory-items/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getRecipeByVariantId: async (variantId: string): Promise<{ status: string; data?: Recipe; message?: string }> => {
    const res = await fetch(`/api/recipes/variant/${variantId}`, { headers: authHeader() });
    return res.json();
  },

  upsertRecipe: async (
    data: UpsertRecipeInput
  ): Promise<{ status: string; data?: Recipe; message?: string }> => {
    const res = await fetch('/api/recipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deleteRecipe: async (id: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/recipes/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  // ==========================================
  // SUPPLIERS
  // ==========================================
  getSuppliers: async (params?: { search?: string; isActive?: boolean }): Promise<{ status: string; data?: Supplier[]; message?: string }> => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.isActive !== undefined) query.append('isActive', String(params.isActive));
    const res = await fetch(`/api/suppliers?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createSupplier: async (data: SupplierFormData): Promise<{ status: string; data?: Supplier; message?: string }> => {
    const res = await fetch('/api/suppliers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateSupplier: async (id: string, data: Partial<SupplierFormData>): Promise<{ status: string; data?: Supplier; message?: string }> => {
    const res = await fetch(`/api/suppliers/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deleteSupplier: async (id: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/suppliers/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  // ==========================================
  // PROMOTIONS & VOUCHERS
  // ==========================================
  getPromotions: async (params?: { search?: string; isActive?: boolean; scope?: 'ORDER' | 'ITEM' }): Promise<{ status: string; data?: { promotions: Promotion[]; total: number } | Promotion[]; message?: string }> => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.isActive !== undefined) query.append('isActive', String(params.isActive));
    if (params?.scope) query.append('scope', params.scope);
    const res = await fetch(`/api/promotions?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getActiveItemDiscounts: async (): Promise<{ status: string; data?: import('../types/promotion').ActiveItemDiscount[]; message?: string }> => {
    const res = await fetch('/api/promotions/active-items', {
      headers: authHeader(),
    });
    return res.json();
  },

  createPromotion: async (data: PromotionFormData): Promise<{ status: string; data?: Promotion; message?: string }> => {
    const res = await fetch('/api/promotions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updatePromotion: async (id: string, data: Partial<PromotionFormData>): Promise<{ status: string; data?: Promotion; message?: string }> => {
    const res = await fetch(`/api/promotions/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deletePromotion: async (id: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/promotions/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  getPromotionById: async (id: string): Promise<{ status: string; data?: Promotion & { usages?: any[]; items?: any[] }; message?: string }> => {
    const res = await fetch(`/api/promotions/${id}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  // ==========================================
  // PURCHASE ORDERS (PENGADAAN)
  // ==========================================
  getPurchaseOrders: async (params?: {
    outletId?: string;
    supplierId?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    status: string;
    data?: PurchaseOrder[];
    summary?: {
      total: number;
      drafts: number;
      issued: number;
      partiallyReceived: number;
      received: number;
      cancelled: number;
      totalAmount: number;
    };
    pagination?: { total: number; page: number; limit: number; totalPages: number };
    message?: string;
  }> => {
    const query = new URLSearchParams();
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.supplierId) query.append('supplierId', params.supplierId);
    if (params?.status) query.append('status', params.status);
    if (params?.search) query.append('search', params.search);
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));
    const res = await fetch(`/api/purchasing/orders?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getPurchaseOrderById: async (id: string): Promise<{ status: string; data?: PurchaseOrder; message?: string }> => {
    const res = await fetch(`/api/purchasing/orders/${id}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createPurchaseOrder: async (data: CreatePurchaseOrderInput): Promise<{ status: string; data?: PurchaseOrder; message?: string }> => {
    const res = await fetch('/api/purchasing/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  issuePurchaseOrder: async (id: string): Promise<{ status: string; data?: PurchaseOrder; message?: string }> => {
    const res = await fetch(`/api/purchasing/orders/${id}/issue`, {
      method: 'POST',
      headers: authHeader(),
    });
    return res.json();
  },

  receivePurchaseOrder: async (id: string, data: ReceivePOInput): Promise<{ status: string; data?: PurchaseOrder; message?: string }> => {
    const res = await fetch(`/api/purchasing/orders/${id}/receive`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  cancelPurchaseOrder: async (id: string): Promise<{ status: string; data?: PurchaseOrder; message?: string }> => {
    const res = await fetch(`/api/purchasing/orders/${id}/cancel`, {
      method: 'POST',
      headers: authHeader(),
    });
    return res.json();
  },

  // ==========================================
  // STOCK TRANSFERS (TRANSFER ANTAR TOKO / OUTLET)
  // ==========================================
  getStockTransfers: async (params?: {
    sourceOutletId?: string;
    targetOutletId?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    status: string;
    data?: StockTransfer[];
    summary?: {
      total: number;
      drafts: number;
      inTransit: number;
      received: number;
      cancelled: number;
    };
    pagination?: { total: number; page: number; limit: number; totalPages: number };
    message?: string;
  }> => {
    const query = new URLSearchParams();
    if (params?.sourceOutletId) query.append('sourceOutletId', params.sourceOutletId);
    if (params?.targetOutletId) query.append('targetOutletId', params.targetOutletId);
    if (params?.status) query.append('status', params.status);
    if (params?.search) query.append('search', params.search);
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));
    const res = await fetch(`/api/transfers?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getStockTransferById: async (id: string): Promise<{ status: string; data?: StockTransfer; message?: string }> => {
    const res = await fetch(`/api/transfers/${id}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createStockTransfer: async (data: CreateStockTransferInput): Promise<{ status: string; data?: StockTransfer; message?: string }> => {
    const res = await fetch('/api/transfers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  dispatchStockTransfer: async (id: string): Promise<{ status: string; data?: StockTransfer; message?: string }> => {
    const res = await fetch(`/api/transfers/${id}/dispatch`, {
      method: 'POST',
      headers: authHeader(),
    });
    return res.json();
  },

  receiveStockTransfer: async (
    id: string,
    items?: Array<{ transferItemId: string; quantityReceived: number }>
  ): Promise<{ status: string; data?: StockTransfer; message?: string }> => {
    const res = await fetch(`/api/transfers/${id}/receive`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(items ? { items } : {}),
    });
    return res.json();
  },

  cancelStockTransfer: async (
    id: string,
    reason?: string
  ): Promise<{ status: string; data?: StockTransfer; message?: string }> => {
    const res = await fetch(`/api/transfers/${id}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(reason ? { reason } : {}),
    });
    return res.json();
  },

  // ==========================================
  // EXPIRY ALERTS
  // ==========================================
  getExpiryAlerts: async (params?: { days?: number; outletId?: string }): Promise<{
    status: string;
    data?: ExpiryAlertBatch[];
    message?: string;
  }> => {
    const query = new URLSearchParams();
    if (params?.days) query.append('days', String(params.days));
    if (params?.outletId) query.append('outletId', params.outletId);
    const res = await fetch(`/api/inventory/expiry-alerts?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  // ==========================================
  // MODUL POS LAUNDRY & DRY CLEAN (EPIC-30)
  // ==========================================
  getLaundryServices: async (outletId?: string): Promise<any> => {
    const query = outletId ? `?outletId=${outletId}` : '';
    const res = await fetch(`/api/laundry/services${query}`, { headers: authHeader() });
    return res.json();
  },

  createLaundryService: async (data: any): Promise<any> => {
    const res = await fetch('/api/laundry/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateLaundryService: async (id: string, data: any): Promise<any> => {
    const res = await fetch(`/api/laundry/services/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deleteLaundryService: async (id: string): Promise<any> => {
    const res = await fetch(`/api/laundry/services/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  getLaundryServiceBom: async (serviceId: string): Promise<any> => {
    const res = await fetch(`/api/laundry/services/${serviceId}/bom`, { headers: authHeader() });
    return res.json();
  },

  saveLaundryServiceBom: async (
    serviceId: string,
    data: {
      bomItems: Array<{
        inventoryItemId: string;
        quantityPerUnit: number;
        consumptionBasis: 'PER_UNIT' | 'PER_ORDER';
        notes?: string;
      }>;
    }
  ): Promise<any> => {
    const res = await fetch(`/api/laundry/services/${serviceId}/bom`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getLaundryRacks: async (outletId?: string): Promise<any> => {
    const url = outletId ? `/api/laundry/racks?outletId=${outletId}` : '/api/laundry/racks';
    const res = await fetch(url, { headers: authHeader() });
    return res.json();
  },

  createLaundryRack: async (data: any): Promise<any> => {
    const res = await fetch('/api/laundry/racks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateLaundryRack: async (id: string, data: any): Promise<any> => {
    const res = await fetch(`/api/laundry/racks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deleteLaundryRack: async (id: string): Promise<any> => {
    const res = await fetch(`/api/laundry/racks/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  getLaundryOrders: async (outletId?: string, status?: string): Promise<any> => {
    const searchParams = new URLSearchParams();
    if (outletId) searchParams.append('outletId', outletId);
    if (status) searchParams.append('status', status);
    const res = await fetch(`/api/laundry/orders?${searchParams.toString()}`, { headers: authHeader() });
    return res.json();
  },

  createLaundryOrder: async (
    data: any,
    options?: { idempotencyKey?: string }
  ): Promise<any> => {
    const key =
      options?.idempotencyKey ||
      data?.clientRequestId ||
      data?.offlineReferenceId ||
      data?.idempotencyKey;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...authHeader(),
    };

    if (key) {
      headers['X-Idempotency-Key'] = key;
      headers['Idempotency-Key'] = key;
    }

    const res = await fetch('/api/laundry/orders', {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateLaundryOrderStatus: async (
    id: string,
    data: {
      status: string;
      rackCode?: string | null;
      pickedUpBy?: string | null;
      paymentMethod?: 'CASH' | 'QRIS' | 'TRANSFER';
      referenceNumber?: string | null;
      bankAccountId?: string | null;
      bankAccountSnapshot?: {
        bankName?: string | null;
        accountNumber?: string | null;
        accountHolder?: string | null;
        notes?: string | null;
      } | null;
      packageCount?: number;
      packageNotes?: string | null;
    }
  ): Promise<any> => {
    const res = await fetch(`/api/laundry/orders/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  sendLaundryWhatsApp: async (id: string, data?: { type?: 'READY' | 'COMPLETED'; phoneOverride?: string }): Promise<any> => {
    const res = await fetch(`/api/laundry/orders/${id}/send-whatsapp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data || {}),
    });
    return res.json();
  },

  rewashLaundryOrder: async (
    id: string,
    data: { reason: string; notes?: string; targetStage?: string; operatorName?: string }
  ): Promise<any> => {
    const res = await fetch(`/api/laundry/orders/${id}/rewash`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getLaundryManifests: async (params?: {
    sourceOutletId?: string;
    targetOutletId?: string;
    status?: string;
    direction?: string;
  }): Promise<any> => {
    const query = new URLSearchParams();
    if (params?.sourceOutletId) query.append('sourceOutletId', params.sourceOutletId);
    if (params?.targetOutletId) query.append('targetOutletId', params.targetOutletId);
    if (params?.status) query.append('status', params.status);
    if (params?.direction) query.append('direction', params.direction);
    const res = await fetch(`/api/laundry/manifests?${query.toString()}`, { headers: authHeader() });
    return res.json();
  },

  createLaundryManifest: async (data: any): Promise<any> => {
    const res = await fetch('/api/laundry/manifests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  receiveLaundryManifest: async (id: string, data?: { receivedBy?: string }): Promise<any> => {
    const res = await fetch(`/api/laundry/manifests/${id}/receive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data || {}),
    });
    return res.json();
  },

  getAvailableOrdersForManifest: async (outletId: string, direction: 'TO_WORKSHOP' | 'TO_OUTLET' = 'TO_WORKSHOP'): Promise<any> => {
    const res = await fetch(`/api/laundry/manifests/available-orders?outletId=${outletId}&direction=${direction}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getLaundryWorkshops: async (): Promise<any> => {
    const res = await fetch('/api/laundry/workshops', { headers: authHeader() });
    return res.json();
  },

  toggleOutletWorkshopMode: async (id: string, isWorkshop: boolean): Promise<any> => {
    const res = await fetch(`/api/laundry/workshops/${id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify({ isWorkshop }),
    });
    return res.json();
  },

  advanceLaundryStage: async (
    id: string,
    data: {
      nextStage: string;
      action?: 'START' | 'COMPLETE';
      operatorId?: string;
      operatorName?: string;
      notes?: string;
      rackCode?: string;
      pickedUpBy?: string;
      paymentMethod?: 'CASH' | 'QRIS' | 'TRANSFER';
      referenceNumber?: string | null;
      bankAccountId?: string | null;
      bankAccountSnapshot?: {
        bankName?: string | null;
        accountNumber?: string | null;
        accountHolder?: string | null;
        notes?: string | null;
      } | null;
      machineName?: string;
      packageCount?: number;
      packageNotes?: string | null;
    }
  ): Promise<any> => {
    const res = await fetch(`/api/laundry/orders/${id}/advance-stage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getLaundryDepositConfig: async (outletId?: string): Promise<any> => {
    const query = outletId ? `?outletId=${encodeURIComponent(outletId)}` : '';
    const res = await fetch(`/api/laundry/deposit-config${query}`, { headers: authHeader() });
    return res.json();
  },

  updateLaundryDepositConfig: async (data: { outletId?: string; packages: any[]; expiryPolicy: 'ACCUMULATE' | 'EXPIRE' }): Promise<any> => {
    const res = await fetch('/api/laundry/deposit-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getLaundryStageLogs: async (id: string): Promise<any> => {
    const res = await fetch(`/api/laundry/orders/${id}/stage-logs`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getLaundryProductionKpi: async (params?: {
    startDate?: string;
    endDate?: string;
    operatorId?: string;
  }): Promise<any> => {
    const query = new URLSearchParams();
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.operatorId) query.append('operatorId', params.operatorId);
    const res = await fetch(`/api/laundry/production-kpi?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // PENGATURAN TAHAPAN PRODUKSI TOKO (OWNER CUSTOM STAGES)
  // ----------------------------------------------------
  getLaundryStageSettings: async (): Promise<any> => {
    const res = await fetch('/api/laundry/stage-settings', {
      headers: authHeader(),
    });
    return res.json();
  },

  updateLaundryStageSettings: async (stages: any[]): Promise<any> => {
    const res = await fetch('/api/laundry/stage-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify({ stages }),
    });
    return res.json();
  },

  resetLaundryStageSettings: async (): Promise<any> => {
    const res = await fetch('/api/laundry/stage-settings/reset', {
      method: 'POST',
      headers: authHeader(),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // MANAJEMEN KATEGORI LAYANAN LAUNDRY (PIN, URUTAN & REASSIGN)
  // ----------------------------------------------------
  getLaundryCategories: async (): Promise<any> => {
    const res = await fetch('/api/laundry/categories', {
      headers: authHeader(),
    });
    return res.json();
  },

  updateLaundryCategories: async (
    categories: Array<{ key: string; label: string; isPinned: boolean; sortOrder: number }>
  ): Promise<any> => {
    const res = await fetch('/api/laundry/categories', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify({ categories }),
    });
    return res.json();
  },

  reassignLaundryCategory: async (data: {
    sourceCategory: string;
    targetCategory: string;
    targetLabel?: string;
  }): Promise<any> => {
    const res = await fetch('/api/laundry/categories/reassign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deleteLaundryCategory: async (categoryKey: string): Promise<any> => {
    const res = await fetch(`/api/laundry/categories/${encodeURIComponent(categoryKey)}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // SORTIR PAKAIAN & QUALITY CONTROL (QC)
  // ----------------------------------------------------
  uploadLaundryConditionPhoto: async (data: {
    image: string;
    caption?: string;
    stage?: string;
  }): Promise<any> => {
    const res = await fetch('/api/laundry/upload-photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getLaundrySortingConfig: async (): Promise<any> => {
    const res = await fetch('/api/laundry/sorting-config', {
      headers: authHeader(),
    });
    return res.json();
  },

  updateLaundrySortingConfig: async (config: LaundrySortingConfig): Promise<any> => {
    const res = await fetch('/api/laundry/sorting-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(config),
    });
    return res.json();
  },

  saveLaundrySortingData: async (
    id: string,
    data: {
      garmentCounts: LaundryGarmentCountItem[];
      defects?: string[];
      defectNotes?: string;
      conditionPhotos?: { url: string; caption?: string; stage?: string; uploadedBy?: string; uploadedAt?: string }[];
      operatorName?: string;
      advanceToNext?: boolean;
    }
  ): Promise<any> => {
    const res = await fetch(`/api/laundry/orders/${id}/sort`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // DOMPET LAUNDRY PELANGGAN (DEPOSIT SALDO & KUOTA KILOAN)
  // ----------------------------------------------------
  getCustomerLaundryWallet: async (customerId: string): Promise<any> => {
    const res = await fetch(`/api/laundry/customers/${customerId}/wallet`, {
      headers: authHeader(),
    });
    return res.json();
  },

  topupCustomerLaundryWallet: async (customerId: string, data: any): Promise<any> => {
    const res = await fetch(`/api/laundry/customers/${customerId}/wallet/topup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // PUBLIC TRACKING VIA QR STRUK NOTA
  // ----------------------------------------------------
  getPublicLaundryTracking: async (invoiceNumber: string): Promise<any> => {
    const res = await fetch(`/api/laundry/public/track/${encodeURIComponent(invoiceNumber)}`);
    return res.json();
  },

  submitPublicLaundryFeedback: async (
    invoiceNumber: string,
    data: { rating: number; category?: string; comment?: string; photoUrl?: string }
  ): Promise<any> => {
    const res = await fetch(`/api/laundry/public/track/${encodeURIComponent(invoiceNumber)}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  trackGoogleReviewClick: async (invoiceNumber: string): Promise<any> => {
    const res = await fetch(`/api/laundry/public/track/${encodeURIComponent(invoiceNumber)}/feedback/google-click`, {
      method: 'PATCH',
    });
    return res.json();
  },

  // ----------------------------------------------------
  // MODUL DELIVERY PELANGGAN & ONGKIR OTOMATIS
  // ----------------------------------------------------
  getLaundryDeliveryConfig: async (outletId?: string): Promise<any> => {
    const params = outletId ? `?outletId=${encodeURIComponent(outletId)}` : '';
    const res = await fetch(`/api/laundry/delivery-config${params}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  updateLaundryDeliveryConfig: async (data: { outletId: string; config?: any; [key: string]: any }): Promise<any> => {
    const res = await fetch('/api/laundry/delivery-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getLaundryDeliveries: async (params?: {
    outletId?: string;
    status?: string;
    search?: string;
  }): Promise<any> => {
    const query = new URLSearchParams();
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.status) query.append('status', params.status);
    if (params?.search) query.append('search', params.search);
    const queryString = query.toString() ? `?${query.toString()}` : '';

    const res = await fetch(`/api/laundry/deliveries${queryString}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  updateLaundryDeliveryStatus: async (
    orderId: string,
    data: {
      deliveryStatus: string;
      courierName?: string;
      courierPhone?: string;
      deliveryProofPhotoUrl?: string;
      deliveryNotes?: string;
      collectCodPayment?: boolean;
      codPaymentMethod?: string;
      referenceNumber?: string | null;
      bankAccountId?: string | null;
      bankAccountSnapshot?: {
        bankName?: string | null;
        accountNumber?: string | null;
        accountHolder?: string | null;
        notes?: string | null;
      } | null;
    }
  ): Promise<any> => {
    const res = await fetch(`/api/laundry/deliveries/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // MODUL KOMISI OTOMATIS STAF PRODUKSI & KURIR
  // ----------------------------------------------------
  getLaundryCommissionConfig: async (outletId?: string): Promise<{
    status: string;
    data: { outletId?: string; outletName?: string; config: LaundryCommissionConfig };
    message?: string;
  }> => {
    const params = outletId ? `?outletId=${encodeURIComponent(outletId)}` : '';
    const res = await fetch(`/api/laundry/commission-config${params}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  updateLaundryCommissionConfig: async (data: {
    outletId?: string;
    config: Partial<LaundryCommissionConfig>;
  }): Promise<{ status: string; message: string; data?: LaundryCommissionConfig }> => {
    const res = await fetch('/api/laundry/commission-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getLaundryCommissions: async (params?: {
    outletId?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
  }): Promise<{
    status: string;
    data: LaundryCommissionReport;
    message?: string;
  }> => {
    const query = new URLSearchParams();
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.search) query.append('search', params.search);
    const queryString = query.toString() ? `?${query.toString()}` : '';

    const res = await fetch(`/api/laundry/commissions${queryString}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  recordLaundryCommissionPayout: async (payload: {
    outletId: string;
    staffName: string;
    staffId?: string;
    amount: number;
    deductCashAdvanceAmount?: number;
    periodLabel?: string;
    notes?: string;
  }): Promise<{
    status: string;
    message: string;
    data?: any;
  }> => {
    const res = await fetch('/api/laundry/commissions/payout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  // Modul Kasbon Karyawan Laundry / Staf (P2)
  getStaffCashAdvances: async (params?: {
    outletId?: string;
    status?: string;
    search?: string;
  }): Promise<{
    status: string;
    data: StaffCashAdvance[];
    summary?: { totalActiveDebt: number; countPending: number };
    message?: string;
  }> => {
    const query = new URLSearchParams();
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.status) query.append('status', params.status);
    if (params?.search) query.append('search', params.search);
    const queryString = query.toString() ? `?${query.toString()}` : '';

    const res = await fetch(`/api/laundry/cash-advances${queryString}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createStaffCashAdvance: async (data: {
    outletId: string;
    staffId?: string;
    staffName: string;
    amount: number;
    reason?: string;
    deductFromOpenShift?: boolean;
  }): Promise<{
    status: string;
    message: string;
    data?: StaffCashAdvance;
  }> => {
    const res = await fetch('/api/laundry/cash-advances', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  repayStaffCashAdvance: async (
    id: string,
    data: { amount: number; notes?: string }
  ): Promise<{
    status: string;
    message: string;
    data?: any;
  }> => {
    const res = await fetch(`/api/laundry/cash-advances/${id}/repay`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // Auto-Reminder WA Berjadwal (P2)
  runLaundryAutoReminders: async (data: {
    outletId?: string;
    dryRun?: boolean;
  }): Promise<{
    status: string;
    message: string;
    data?: LaundryAutoReminderResult;
  }> => {
    const res = await fetch('/api/laundry/reminders/run', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getLaundryDashboardSummary: async (params?: {
    outletId?: string;
    startDate?: string;
    endDate?: string;
    granularity?: 'DAY' | 'MONTH';
  }): Promise<{
    status: string;
    data: any;
    message?: string;
  }> => {
    const query = new URLSearchParams();
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.granularity) query.append('granularity', params.granularity);
    const queryString = query.toString() ? `?${query.toString()}` : '';

    const res = await fetch(`/api/laundry/dashboard-summary${queryString}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // RETENSI & KEPUASAN PELANGGAN (FEEDBACK & WIN-BACK)
  // ----------------------------------------------------
  getLaundryFeedbacks: async (params?: {
    outletId?: string;
    status?: string;
    onlyComplaints?: boolean;
    minRating?: number;
    maxRating?: number;
    startDate?: string;
    endDate?: string;
  }): Promise<{ status: string; data: any[]; message?: string }> => {
    const query = new URLSearchParams();
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.status) query.append('status', params.status);
    if (params?.onlyComplaints !== undefined) query.append('onlyComplaints', String(params.onlyComplaints));
    if (params?.minRating) query.append('minRating', String(params.minRating));
    if (params?.maxRating) query.append('maxRating', String(params.maxRating));
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    const queryString = query.toString() ? `?${query.toString()}` : '';

    const res = await fetch(`/api/laundry/feedbacks${queryString}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  resolveLaundryFeedback: async (
    id: string,
    data: { status: 'IN_REVIEW' | 'RESOLVED'; resolutionNotes?: string }
  ): Promise<{ status: string; data: any; message?: string }> => {
    const res = await fetch(`/api/laundry/feedbacks/${id}/resolve`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getDormantLaundryCustomers: async (params?: {
    outletId?: string;
    inactiveDays?: number;
  }): Promise<{ status: string; data: any[]; count?: number; message?: string }> => {
    const query = new URLSearchParams();
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.inactiveDays) query.append('inactiveDays', String(params.inactiveDays));
    const queryString = query.toString() ? `?${query.toString()}` : '';

    const res = await fetch(`/api/laundry/customers/dormant${queryString}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  sendCustomerWinback: async (
    customerId: string,
    data: { outletId?: string; promoId?: string; customMessage?: string; force?: boolean }
  ): Promise<{ status: string; data?: any; message?: string; targetPhone?: string }> => {
    const res = await fetch(`/api/laundry/customers/${customerId}/send-winback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getLaundryPerfumes: async (includeInactive?: boolean): Promise<{ status: string; data: LaundryPerfume[]; message?: string }> => {
    const res = await fetch(`/api/laundry/perfumes${includeInactive ? '?includeInactive=true' : ''}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createLaundryPerfume: async (data: Partial<LaundryPerfume>): Promise<{ status: string; data?: LaundryPerfume; message?: string }> => {
    const res = await fetch('/api/laundry/perfumes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateLaundryPerfume: async (id: string, data: Partial<LaundryPerfume>): Promise<{ status: string; data?: LaundryPerfume; message?: string }> => {
    const res = await fetch(`/api/laundry/perfumes/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deleteLaundryPerfume: async (id: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/laundry/perfumes/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  getLaundryMachines: async (outletId?: string): Promise<{ status: string; data: LaundryMachine[]; message?: string }> => {
    const query = outletId ? `?outletId=${outletId}` : '';
    const res = await fetch(`/api/laundry/machines${query}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createLaundryMachine: async (data: Partial<LaundryMachine>): Promise<{ status: string; data?: LaundryMachine; message?: string }> => {
    const res = await fetch('/api/laundry/machines', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateLaundryMachine: async (id: string, data: Partial<LaundryMachine>): Promise<{ status: string; data?: LaundryMachine; message?: string }> => {
    const res = await fetch(`/api/laundry/machines/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deleteLaundryMachine: async (id: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/laundry/machines/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  // --- Modul Manajemen Insiden Pakaian Rusak / Hilang (Fase B) ---
  getLaundryIncidents: async (params?: {
    outletId?: string;
    status?: string;
    incidentType?: string;
    responsibleStaffId?: string;
    orderId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<{ status: string; data: LaundryIncident[]; message?: string }> => {
    const query = new URLSearchParams();
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.status) query.append('status', params.status);
    if (params?.incidentType) query.append('incidentType', params.incidentType);
    if (params?.responsibleStaffId) query.append('responsibleStaffId', params.responsibleStaffId);
    if (params?.orderId) query.append('orderId', params.orderId);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    const res = await fetch(`/api/laundry/incidents?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createLaundryIncident: async (data: {
    outletId: string;
    orderId: string;
    incidentType: string;
    itemDescription: string;
    stage?: string;
    machineName?: string;
    responsibleStaffId?: string;
    notes?: string;
    photoUrls?: string[];
    estimatedCompensation?: number;
  }): Promise<{ status: string; data?: LaundryIncident; message?: string }> => {
    const res = await fetch('/api/laundry/incidents', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateLaundryIncident: async (
    id: string,
    data: {
      status?: string;
      approvedCompensation?: number;
      resolutionNotes?: string;
    }
  ): Promise<{ status: string; data?: LaundryIncident; message?: string }> => {
    const res = await fetch(`/api/laundry/incidents/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  generateLaundryIncidentClaimToken: async (
    id: string
  ): Promise<{ status: string; data?: { id: string; customerClaimToken: string }; message?: string }> => {
    const res = await fetch(`/api/laundry/incidents/${id}/claim-token`, {
      method: 'POST',
      headers: authHeader(),
    });
    return res.json();
  },

  settleLaundryIncident: async (
    id: string,
    data: {
      triggerRewash: boolean;
      refundAmount: number;
      compensationAmount: number;
      payoutMethod?: 'CASH_DRAWER' | 'BANK_TRANSFER' | 'CUSTOMER_WALLET' | null;
      payoutReference?: string | null;
      resolutionNotes: string;
    }
  ): Promise<{ status: string; data?: LaundryIncident; message?: string }> => {
    const res = await fetch(`/api/laundry/incidents/${id}/settle`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // --- Endpoint Publik Klaim & Bukti Insiden Pelanggan (Tanpa Auth Header) ---
  getPublicIncidentClaim: async (token: string): Promise<any> => {
    const res = await fetch(`/api/laundry/public/incident-claim/${encodeURIComponent(token)}`);
    return res.json();
  },

  uploadPublicIncidentClaimPhoto: async (token: string, image: string): Promise<any> => {
    const res = await fetch(`/api/laundry/public/incident-claim/${encodeURIComponent(token)}/photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image }),
    });
    return res.json();
  },

  submitPublicIncidentClaimEvidence: async (
    token: string,
    data: {
      claimantName: string;
      claimantPhone: string;
      evidenceNotes: string;
      photoUrls: string[];
      bankInfo?: {
        bankName: string;
        accountNumber: string;
        accountHolder: string;
      } | null;
      agreedToTerms: boolean;
    }
  ): Promise<any> => {
    const res = await fetch(`/api/laundry/public/incident-claim/${encodeURIComponent(token)}/evidence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // --- Endpoint Publik Portal Keluhan Pelanggan 1x24 Jam (Anti-Fiktif) ---
  getPublicOrderComplaint: async (
    invoiceNumber: string
  ): Promise<{ status: string; data?: PublicOrderComplaintData; message?: string; httpStatus: number }> => {
    const res = await fetch(`/api/laundry/public/complaint/${encodeURIComponent(invoiceNumber)}`);
    const json = await res.json().catch(() => ({}));
    return { ...json, httpStatus: res.status };
  },

  uploadPublicOrderComplaintPhoto: async (
    invoiceNumber: string,
    image: string
  ): Promise<{ status: string; data?: { url: string }; message?: string; httpStatus: number }> => {
    const res = await fetch(`/api/laundry/public/complaint/${encodeURIComponent(invoiceNumber)}/photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image }),
    });
    const json = await res.json().catch(() => ({}));
    return { ...json, httpStatus: res.status };
  },

  submitPublicOrderComplaint: async (
    invoiceNumber: string,
    payload: SubmitPublicOrderComplaintPayload
  ): Promise<{
    status: string;
    data?: { incidentId: string; customerClaimToken: string; status: string };
    message?: string;
    errors?: Record<string, string[]>;
    httpStatus: number;
  }> => {
    const res = await fetch(`/api/laundry/public/complaint/${encodeURIComponent(invoiceNumber)}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    return { ...json, httpStatus: res.status };
  },

  // --- Modul Evaluasi Performa Karyawan (Fase B) ---
  getStaffPerformance: async (params?: {
    outletId?: string;
    startDate?: string;
    endDate?: string;
    role?: string;
  }): Promise<{
    status: string;
    data: {
      period: { startDate: string; endDate: string };
      evaluations: StaffPerformanceItem[];
    };
    message?: string;
  }> => {
    const query = new URLSearchParams();
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.role) query.append('role', params.role);
    const res = await fetch(`/api/laundry/staff-performance?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createStaffPerformanceReview: async (data: {
    outletId: string;
    userId: string;
    periodStart: string;
    periodEnd: string;
    disciplineScore: number;
    productivityScore: number;
    qualityScore: number;
    customerScore: number;
    overallScore: number;
    grade: string;
    reviewerNotes?: string;
  }): Promise<{ status: string; data?: StaffPerformanceReview; message?: string }> => {
    const res = await fetch('/api/laundry/staff-performance/reviews', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getStaffPerformanceReviews: async (params?: {
    outletId?: string;
    userId?: string;
  }): Promise<{ status: string; data: StaffPerformanceReview[]; message?: string }> => {
    const query = new URLSearchParams();
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.userId) query.append('userId', params.userId);
    const res = await fetch(`/api/laundry/staff-performance/reviews?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  // ----------------------------------------------------
  // OWNER PORTAL & MULTI-BUSINESS HUB
  // ----------------------------------------------------
  getBusinesses: async (): Promise<{ status: string; data: BusinessItem[]; message?: string }> => {
    return businessApi.getBusinesses();
  },
  createBusiness: async (
    data: CreateBusinessPayload
  ): Promise<{ status: string; data: { business: BusinessItem; outlet: any }; message?: string }> => {
    return businessApi.createBusiness(data);
  },
  updateBusiness: async (
    id: string,
    data: UpdateBusinessPayload
  ): Promise<{ status: string; data: BusinessItem; message?: string }> => {
    return businessApi.updateBusiness(id, data);
  },
  getBusinessTokenSummary: async (): Promise<{
    status: string;
    data: OwnerTokenSummary;
    message?: string;
  }> => {
    return businessApi.getBusinessTokenSummary();
  },
};

// ----------------------------------------------------
// OWNER PORTAL & MULTI-BUSINESS HUB API CLIENT
// ----------------------------------------------------
export const businessApi = {
  getBusinesses: async (): Promise<{ status: string; data: BusinessItem[]; message?: string }> => {
    const res = await fetch('/api/businesses', {
      headers: authHeader(),
    });
    return res.json();
  },

  createBusiness: async (
    data: CreateBusinessPayload
  ): Promise<{ status: string; data: { business: BusinessItem; outlet: any }; message?: string }> => {
    const res = await fetch('/api/businesses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateBusiness: async (
    id: string,
    data: UpdateBusinessPayload
  ): Promise<{ status: string; data: BusinessItem; message?: string }> => {
    const res = await fetch(`/api/businesses/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getBusinessTokenSummary: async (): Promise<{
    status: string;
    data: OwnerTokenSummary;
    message?: string;
  }> => {
    const res = await fetch('/api/businesses/token-summary', {
      headers: authHeader(),
    });
    return res.json();
  },
};

// ----------------------------------------------------
// MANAJEMEN PELANGGAN (CUSTOMER / MEMBER CRM)
// ----------------------------------------------------
export const customerApi = {
  getCustomers: async (params?: {
    search?: string;
    sortBy?: string;
    sortOrder?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    status: string;
    data: Customer[];
    summary: CustomerSummaryStats;
    pagination: { page: number; limit: number; totalRecords: number; totalPages: number };
    message?: string;
  }> => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.sortBy) query.append('sortBy', params.sortBy);
    if (params?.sortOrder) query.append('sortOrder', params.sortOrder);
    if (params?.page) query.append('page', params.page.toString());
    if (params?.limit) query.append('limit', params.limit.toString());

    const res = await fetch(`/api/customers?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getCustomerById: async (id: string): Promise<{ status: string; data?: Customer; message?: string }> => {
    const res = await fetch(`/api/customers/${id}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createCustomer: async (data: CustomerFormData): Promise<{ status: string; data?: Customer; message?: string }> => {
    const res = await fetch('/api/customers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateCustomer: async (id: string, data: CustomerFormData): Promise<{ status: string; data?: Customer; message?: string }> => {
    const res = await fetch(`/api/customers/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deleteCustomer: async (id: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/customers/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  getPointsHistory: async (id: string): Promise<{ status: string; customer?: any; data?: CustomerPointLedger[]; message?: string }> => {
    const res = await fetch(`/api/customers/${id}/points-history`, {
      headers: authHeader(),
    });
    return res.json();
  },

  adjustPoints: async (
    id: string,
    data: { deltaPoints: number; notes: string; type?: string }
  ): Promise<{ status: string; message?: string; data?: any }> => {
    const res = await fetch(`/api/customers/${id}/adjust-points`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getDebts: async (params?: {
    search?: string;
    status?: string;
    customerId?: string;
    outletId?: string;
    page?: number;
    limit?: number;
  }): Promise<any> => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.status) query.append('status', params.status);
    if (params?.customerId) query.append('customerId', params.customerId);
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.page) query.append('page', params.page.toString());
    if (params?.limit) query.append('limit', params.limit.toString());

    const res = await fetch(`/api/customers/debts?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getDebtDetail: async (debtId: string): Promise<any> => {
    const res = await fetch(`/api/customers/debts/${debtId}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  payDebt: async (
    debtId: string,
    data: { amount: number; paymentMethod?: string; shiftId?: string; notes?: string; referenceNumber?: string }
  ): Promise<any> => {
    const res = await fetch(`/api/customers/debts/${debtId}/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },
};

export const supplierApi = {
  getSuppliers: api.getSuppliers,
  createSupplier: api.createSupplier,
  updateSupplier: api.updateSupplier,
  deleteSupplier: api.deleteSupplier,
};

export const promotionApi = {
  getPromotions: api.getPromotions,
  getActiveItemDiscounts: api.getActiveItemDiscounts,
  getPromotionById: api.getPromotionById,
  createPromotion: api.createPromotion,
  updatePromotion: api.updatePromotion,
  deletePromotion: api.deletePromotion,
};

export const purchasingApi = {
  getPurchaseOrders: api.getPurchaseOrders,
  getPurchaseOrderById: api.getPurchaseOrderById,
  createPurchaseOrder: api.createPurchaseOrder,
  issuePurchaseOrder: api.issuePurchaseOrder,
  receivePurchaseOrder: api.receivePurchaseOrder,
  cancelPurchaseOrder: api.cancelPurchaseOrder,
};

export const stockTransferApi = {
  getStockTransfers: api.getStockTransfers,
  getStockTransferById: api.getStockTransferById,
  createStockTransfer: api.createStockTransfer,
  dispatchStockTransfer: api.dispatchStockTransfer,
  receiveStockTransfer: api.receiveStockTransfer,
  cancelStockTransfer: api.cancelStockTransfer,
};

export const attendanceApi = {
  getTodayAttendance: async (outletId?: string): Promise<any> => {
    const url = outletId ? `/api/attendance/today?outletId=${outletId}` : '/api/attendance/today';
    const res = await fetch(url, {
      headers: authHeader(),
    });
    return res.json();
  },

  clockIn: async (data: {
    outletId: string;
    userId: string;
    pin?: string;
    notes?: string;
  }): Promise<any> => {
    const res = await fetch('/api/attendance/clock-in', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  clockOut: async (data: {
    outletId: string;
    userId: string;
    pin?: string;
    notes?: string;
  }): Promise<any> => {
    const res = await fetch('/api/attendance/clock-out', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  getAttendanceReport: async (params?: {
    outletId?: string;
    userId?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }): Promise<any> => {
    const searchParams = new URLSearchParams();
    if (params?.outletId) searchParams.append('outletId', params.outletId);
    if (params?.userId) searchParams.append('userId', params.userId);
    if (params?.startDate) searchParams.append('startDate', params.startDate);
    if (params?.endDate) searchParams.append('endDate', params.endDate);
    if (params?.page) searchParams.append('page', String(params.page));
    if (params?.limit) searchParams.append('limit', String(params.limit));

    const res = await fetch(`/api/attendance/report?${searchParams.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  updateAttendanceConfig: async (data: {
    outletId: string;
    timezone?: string;
    standardClockIn?: string;
    standardClockOut?: string;
    lateToleranceMinutes?: number;
  }): Promise<any> => {
    const res = await fetch('/api/attendance/config', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  autoSyncTimezone: async (data: {
    outletId: string;
    clientTimezone: string;
  }): Promise<any> => {
    const res = await fetch('/api/attendance/sync-timezone', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // --- Modul Master Template Shift Kerja (Fase B) ---
  getWorkShiftTemplates: async (outletId: string): Promise<{ status: string; data: WorkShiftTemplate[]; message?: string }> => {
    const res = await fetch(`/api/attendance/shift-templates?outletId=${encodeURIComponent(outletId)}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createWorkShiftTemplate: async (data: Partial<WorkShiftTemplate> & { outletId: string }): Promise<{ status: string; data?: WorkShiftTemplate; message?: string }> => {
    const res = await fetch('/api/attendance/shift-templates', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  updateWorkShiftTemplate: async (id: string, data: Partial<WorkShiftTemplate>): Promise<{ status: string; data?: WorkShiftTemplate; message?: string }> => {
    const res = await fetch(`/api/attendance/shift-templates/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  deleteWorkShiftTemplate: async (id: string): Promise<{ status: string; message?: string }> => {
    const res = await fetch(`/api/attendance/shift-templates/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return res.json();
  },

  // --- Modul Roster Jadwal Kerja & Auto-Penjadwalan (Fase B) ---
  getStaffWorkSchedules: async (params: {
    outletId: string;
    startDate: string;
    endDate: string;
    userId?: string;
  }): Promise<{ status: string; data: StaffWorkSchedule[]; message?: string }> => {
    const query = new URLSearchParams();
    query.append('outletId', params.outletId);
    query.append('startDate', params.startDate);
    query.append('endDate', params.endDate);
    if (params.userId) query.append('userId', params.userId);
    const res = await fetch(`/api/attendance/schedules?${query.toString()}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  bulkUpsertStaffWorkSchedules: async (data: {
    outletId: string;
    schedules: Array<{
      userId: string;
      scheduleDate: string;
      shiftTemplateId?: string | null;
      isOffDay?: boolean;
      notes?: string | null;
    }>;
  }): Promise<{ status: string; data?: any; message?: string }> => {
    const res = await fetch('/api/attendance/schedules/bulk-upsert', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  autoGenerateStaffWorkSchedules: async (data: {
    outletId: string;
    startDate: string;
    endDate: string;
    shiftTemplateIds?: string[];
    minStaffPerShift?: number;
    offDaysPerWeek?: number;
    staffIds?: string[];
    overwriteExisting?: boolean;
  }): Promise<{
    status: string;
    message?: string;
    data?: {
      summary: Array<{ userId: string; name: string; role: string; totalShifts: number; totalOffDays: number }>;
      count: number;
      schedules: StaffWorkSchedule[];
    };
  }> => {
    const res = await fetch('/api/attendance/schedules/auto-generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(data),
    });
    return res.json();
  },
};

// ============================================================================
// LAUNDRY CORE ENGINE — PHASE 1 PRECISION API CLIENT
// ============================================================================
export const laundryCoreApi = {
  // A. Preferensi Pelanggan & Nomor Alternatif
  getCustomerPreferences: async (
    customerId: string
  ): Promise<{ status: string; data: CustomerPreferencesResponse; message?: string }> => {
    const res = await fetch(`/api/laundry/core/customers/${customerId}/preferences`, {
      headers: authHeader(),
    });
    return res.json();
  },

  updateCustomerPreferences: async (
    customerId: string,
    payload: {
      laundryPreferences?: CustomerLaundryPreferences;
      secondaryPhones?: string[];
    }
  ): Promise<{ status: string; data: CustomerPreferencesResponse; message?: string }> => {
    const res = await fetch(`/api/laundry/core/customers/${customerId}/preferences`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  // B. Berat Awal vs Berat Final & QC Checklist
  updateOrderWeight: async (
    orderId: string,
    payload: {
      finalWeightKg: number;
      weightDiffReason?: string;
      syncTotalWeight?: boolean;
    }
  ): Promise<{ status: string; data: OrderWeightUpdateResponse; message?: string }> => {
    const res = await fetch(`/api/laundry/core/orders/${orderId}/weight`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  updateOrderQc: async (
    orderId: string,
    payload: {
      qcStatus: 'PASSED' | 'REWASH_REQUIRED';
      qcChecklist: QcChecklistData;
      qcAfterPhotos?: string[];
    }
  ): Promise<{ status: string; data: OrderQcUpdateResponse; message?: string }> => {
    const res = await fetch(`/api/laundry/core/orders/${orderId}/qc`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  // C. Lost & Found
  getLostAndFound: async (params?: {
    outletId?: string;
    status?: string;
    itemCategory?: string;
    search?: string;
  }): Promise<{ status: string; data: LaundryLostAndFoundItem[]; message?: string }> => {
    const query = new URLSearchParams();
    if (params?.outletId) query.append('outletId', params.outletId);
    if (params?.status) query.append('status', params.status);
    if (params?.itemCategory) query.append('itemCategory', params.itemCategory);
    if (params?.search) query.append('search', params.search);

    const queryString = query.toString() ? `?${query.toString()}` : '';
    const res = await fetch(`/api/laundry/core/lost-and-found${queryString}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createLostAndFound: async (payload: {
    outletId: string;
    orderId?: string | null;
    customerId?: string | null;
    itemCategory: LostAndFoundCategory;
    itemName: string;
    description?: string | null;
    photoUrl?: string | null;
    storageLocation?: string | null;
    notes?: string | null;
  }): Promise<{ status: string; data: LaundryLostAndFoundItem; message?: string }> => {
    const res = await fetch('/api/laundry/core/lost-and-found', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  updateLostAndFound: async (
    id: string,
    payload: {
      status?: LostAndFoundStatus;
      claimedByName?: string | null;
      storageLocation?: string | null;
      notes?: string | null;
    }
  ): Promise<{ status: string; data: LaundryLostAndFoundItem; message?: string }> => {
    const res = await fetch(`/api/laundry/core/lost-and-found/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  // D. Outlet Pricing & Price History
  getOutletServicesPricing: async (
    outletId: string
  ): Promise<{
    status: string;
    data: { outletId: string; outletName: string; services: OutletServicePricingItem[] };
    message?: string;
  }> => {
    const res = await fetch(`/api/laundry/core/services/outlet-prices?outletId=${outletId}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  setOutletServicePrice: async (
    serviceId: string,
    payload: {
      outletId: string;
      priceOverride: number | null;
      expressMultiplierOverride?: number | null;
      isAvailable?: boolean;
      reason?: string;
    }
  ): Promise<{
    status: string;
    data: {
      serviceId: string;
      outletId: string;
      basePrice: number;
      oldEffectivePrice: number;
      newEffectivePrice: number;
      priceOverride: number | null;
      isAvailable: boolean;
    };
    message?: string;
  }> => {
    const res = await fetch(`/api/laundry/core/services/${serviceId}/outlet-price`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  getServicePriceHistory: async (
    serviceId: string,
    outletId?: string
  ): Promise<{ status: string; data: LaundryServicePriceHistoryItem[]; message?: string }> => {
    const query = outletId ? `?outletId=${outletId}` : '';
    const res = await fetch(`/api/laundry/core/services/${serviceId}/price-history${query}`, {
      headers: authHeader(),
    });
    return res.json();
  },
};

// ============================================================================
// LAUNDRY CORE ENGINE — PHASE 2 WORKSHOP & TRACEABILITY API CLIENT
// ============================================================================
export const laundryCore2Api = {
  // A. Laundry Batch Management
  getBatches: async (params?: {
    outletId?: string;
    status?: string;
    stage?: string;
  }): Promise<{ status: string; data: LaundryBatchRecord[]; message?: string }> => {
    const searchParams = new URLSearchParams();
    if (params?.outletId) searchParams.append('outletId', params.outletId);
    if (params?.status) searchParams.append('status', params.status);
    if (params?.stage) searchParams.append('stage', params.stage);
    const queryString = searchParams.toString();
    const res = await fetch(`/api/laundry/core2/batches${queryString ? `?${queryString}` : ''}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createBatch: async (payload: {
    outletId: string;
    stage: LaundryBatchStage;
    machineId?: string | null;
    colorGroup?: LaundryColorGroup | null;
    orderIds: string[];
    notes?: string | null;
    autoStart?: boolean;
  }): Promise<{ status: string; data: LaundryBatchRecord; message?: string }> => {
    const res = await fetch('/api/laundry/core2/batches', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  updateBatchStatus: async (
    batchId: string,
    payload: {
      status: 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
      notes?: string | null;
    }
  ): Promise<{ status: string; data: LaundryBatchRecord; message?: string }> => {
    const res = await fetch(`/api/laundry/core2/batches/${batchId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  // B. Item-Level Tracking & Quick Scan
  getOrderItems: async (
    orderId: string
  ): Promise<{ status: string; data: LaundryOrderItemsResponse; message?: string }> => {
    const res = await fetch(`/api/laundry/core2/orders/${orderId}/items`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createOrderItems: async (
    orderId: string,
    items: Array<{
      garmentName: string;
      category?: GarmentCategory | null;
      color?: string | null;
      brand?: string | null;
      specialTreatment?: string | null;
      photoUrl?: string | null;
      notes?: string | null;
    }>
  ): Promise<{ status: string; data: LaundryTrackedItem[]; message?: string }> => {
    const res = await fetch(`/api/laundry/core2/orders/${orderId}/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify({ items }),
    });
    return res.json();
  },

  scanItemByTag: async (
    tagCode: string
  ): Promise<{ status: string; data: LaundryTrackedItem; message?: string }> => {
    const res = await fetch(`/api/laundry/core2/items/scan/${encodeURIComponent(tagCode)}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  updateItem: async (
    itemId: string,
    payload: {
      currentStage?: TrackedItemStage;
      rackCode?: string | null;
      specialTreatment?: string | null;
      notes?: string | null;
    }
  ): Promise<{ status: string; data: LaundryTrackedItem; message?: string }> => {
    const res = await fetch(`/api/laundry/core2/items/${itemId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  // C. Split Order & Partial Handover
  partialHandover: async (
    orderId: string,
    payload: {
      itemIds: string[];
      receivedByName: string;
      notes?: string | null;
    }
  ): Promise<{ status: string; data: PartialHandoverResponse; message?: string }> => {
    const res = await fetch(`/api/laundry/core2/orders/${orderId}/partial-handover`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  // D. Smart Production Queue
  getProductionQueue: async (params?: {
    outletId?: string;
    stage?: string;
  }): Promise<SmartProductionQueueResponse> => {
    const searchParams = new URLSearchParams();
    if (params?.outletId) searchParams.append('outletId', params.outletId);
    if (params?.stage) searchParams.append('stage', params.stage);
    const queryString = searchParams.toString();
    const res = await fetch(
      `/api/laundry/core2/production-queue${queryString ? `?${queryString}` : ''}`,
      {
        headers: authHeader(),
      }
    );
    return res.json();
  },
};

// ============================================================================
// LAUNDRY CORE ENGINE PHASE 3: GROWTH, SELF-SERVICE & AUTOMATION
// ============================================================================

export const publicLaundryPortalApi = {
  getOutletInfo: async (
    outletId: string
  ): Promise<{ status: string; data: PublicPortalOutletInfo; message?: string }> => {
    const res = await fetch(`/api/public/laundry/portal/outlet/${encodeURIComponent(outletId)}`);
    return res.json();
  },

  createSession: async (payload: {
    outletId: string;
    phone: string;
  }): Promise<{ status: string; data: PublicPortalSessionResponse; message?: string }> => {
    const res = await fetch('/api/public/laundry/portal/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  getMe: async (
    portalToken: string
  ): Promise<{ status: string; data: PublicPortalMeResponse; message?: string }> => {
    const res = await fetch('/api/public/laundry/portal/me', {
      headers: { Authorization: `Bearer ${portalToken}` },
    });
    return res.json();
  },

  createPickupRequest: async (
    portalToken: string,
    payload: {
      customerName: string;
      customerPhone?: string;
      pickupAddress: string;
      pickupNotes?: string | null;
      preferredPickupAt?: string | null;
      estimatedWeightKg?: number | null;
      serviceCategory?: string | null;
    }
  ): Promise<{ status: string; data: LaundryPickupRequestRecord; message?: string }> => {
    const res = await fetch('/api/public/laundry/portal/pickup-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${portalToken}`,
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },
};

export const laundryCore3Api = {
  getPickupRequests: async (params?: {
    outletId?: string;
    status?: string;
  }): Promise<{ status: string; data: LaundryPickupRequestRecord[]; message?: string }> => {
    const searchParams = new URLSearchParams();
    if (params?.outletId) searchParams.append('outletId', params.outletId);
    if (params?.status) searchParams.append('status', params.status);
    const queryString = searchParams.toString();
    const res = await fetch(`/api/laundry/core3/pickup-requests${queryString ? `?${queryString}` : ''}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  assignPickupRequest: async (
    id: string,
    payload: {
      courierName?: string | null;
      courierPhone?: string | null;
      assignedDriverId?: string | null;
      routeOrder?: number | null;
      status?: PickupRequestStatus;
    }
  ): Promise<{ status: string; data: LaundryPickupRequestRecord; message?: string }> => {
    const res = await fetch(`/api/laundry/core3/pickup-requests/${id}/assign`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  markPickupFailedAttempt: async (
    id: string,
    payload: {
      reason: string;
      rescheduledAt?: string | null;
    }
  ): Promise<{ status: string; data: LaundryPickupRequestRecord; message?: string }> => {
    const res = await fetch(`/api/laundry/core3/pickup-requests/${id}/failed-attempt`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  getDriverBoard: async (
    outletId?: string
  ): Promise<{ status: string; data: DriverBoardResponse; message?: string }> => {
    const searchParams = new URLSearchParams();
    if (outletId) searchParams.append('outletId', outletId);
    const queryString = searchParams.toString();
    const res = await fetch(`/api/laundry/core3/driver-board${queryString ? `?${queryString}` : ''}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  markOrderDeliveryFailed: async (
    orderId: string,
    payload: {
      reason: string;
      rescheduledAt?: string | null;
    }
  ): Promise<{ status: string; data: any; message?: string }> => {
    const res = await fetch(`/api/laundry/core3/orders/${orderId}/delivery-failed`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  getAutomationRules: async (
    outletId?: string
  ): Promise<{ status: string; data: NotificationAutomationRuleItem[]; message?: string }> => {
    const searchParams = new URLSearchParams();
    if (outletId) searchParams.append('outletId', outletId);
    const queryString = searchParams.toString();
    const res = await fetch(`/api/laundry/core3/automation/rules${queryString ? `?${queryString}` : ''}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  updateAutomationRule: async (
    eventKey: string,
    payload: {
      outletId?: string | null;
      isEnabled: boolean;
      channels: NotificationChannel[];
      messageTemplate: string;
    }
  ): Promise<{ status: string; data: NotificationAutomationRuleItem; message?: string }> => {
    const res = await fetch(`/api/laundry/core3/automation/rules/${encodeURIComponent(eventKey)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  getNotificationLogs: async (params?: {
    outletId?: string;
    eventKey?: string;
    status?: string;
  }): Promise<{ status: string; data: NotificationDispatchLogItem[]; summary: { total: number; totalSent: number; totalFailed: number; totalSkipped: number }; message?: string }> => {
    const searchParams = new URLSearchParams();
    if (params?.outletId) searchParams.append('outletId', params.outletId);
    if (params?.eventKey) searchParams.append('eventKey', params.eventKey);
    if (params?.status && params.status !== 'ALL') searchParams.append('status', params.status);
    const queryString = searchParams.toString();
    const res = await fetch(`/api/laundry/core3/automation/logs${queryString ? `?${queryString}` : ''}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  retryNotificationLog: async (
    logId: string
  ): Promise<{ status: string; data: NotificationDispatchLogItem; message?: string }> => {
    const res = await fetch(`/api/laundry/core3/automation/logs/${logId}/retry`, {
      method: 'POST',
      headers: authHeader(),
    });
    return res.json();
  },

  simulateNotification: async (payload: {
    outletId?: string | null;
    eventKey: string;
    recipientName?: string | null;
    recipientPhone?: string | null;
    recipientEmail?: string | null;
    messageTemplate?: string | null;
    channels?: NotificationChannel[] | null;
    sendRealTest?: boolean;
    variables?: Record<string, any>;
  }): Promise<{ status: string; data: NotificationDispatchLogItem[]; renderedMessage?: string; message?: string }> => {
    const res = await fetch('/api/laundry/core3/automation/simulate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },
};

export const enterpriseCore4Api = {
  // A. Procurement 6-Stage
  getPurchaseRequests: async (params?: { outletId?: string; status?: string; search?: string }): Promise<{
    status: string;
    data: PurchaseRequestRecord[];
    summary: PurchaseRequestSummary;
    message?: string;
  }> => {
    const searchParams = new URLSearchParams();
    if (params?.outletId) searchParams.append('outletId', params.outletId);
    if (params?.status && params.status !== 'ALL') searchParams.append('status', params.status);
    if (params?.search) searchParams.append('search', params.search);
    const queryString = searchParams.toString();
    const res = await fetch(`/api/enterprise/core4/procurement/requests${queryString ? `?${queryString}` : ''}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createPurchaseRequest: async (payload: {
    outletId: string;
    storageLocationId?: string | null;
    priority?: 'NORMAL' | 'URGENT';
    neededByDate?: string | null;
    notes?: string | null;
    items: Array<{
      inventoryItemId: string;
      quantityRequested?: number;
      quantity?: number;
      estimatedUnitCost?: number;
      unitCost?: number;
      notes?: string | null;
    }>;
  }): Promise<{ status: string; data: PurchaseRequestRecord; message?: string }> => {
    const res = await fetch('/api/enterprise/core4/procurement/requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  reviewPurchaseRequest: async (
    id: string,
    payload: { status?: 'APPROVED' | 'REJECTED'; decision?: 'APPROVED' | 'REJECTED'; rejectionReason?: string | null }
  ): Promise<{ status: string; data: PurchaseRequestRecord; message?: string }> => {
    const res = await fetch(`/api/enterprise/core4/procurement/requests/${id}/review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  convertToPurchaseOrder: async (
    id: string,
    payload: {
      supplierId: string;
      storageLocationId?: string | null;
      expectedDeliveryDate?: string | null;
      notes?: string | null;
    }
  ): Promise<{
    status: string;
    data: { purchaseRequest: PurchaseRequestRecord; purchaseOrder: any };
    message?: string;
  }> => {
    const res = await fetch(`/api/enterprise/core4/procurement/requests/${id}/convert-to-po`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  getApprovalFlowRules: async (moduleName: string = 'PURCHASE_REQUEST'): Promise<{
    status: string;
    data: any[];
    message?: string;
  }> => {
    const res = await fetch(
      `/api/enterprise/core4/procurement/approval-rules?module=${encodeURIComponent(moduleName)}`,
      { headers: authHeader() }
    );
    return res.json();
  },

  saveApprovalFlowRules: async (payload: {
    module?: string;
    rules: Array<{
      stepName: string;
      approverRole?: string | null;
      approverUserId?: string | null;
      minAmount: number;
      isActive: boolean;
    }>;
  }): Promise<{ status: string; data?: any[]; message?: string }> => {
    const res = await fetch('/api/enterprise/core4/procurement/approval-rules', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  getProcurementActionBadges: async (outletId?: string): Promise<{
    status: string;
    data?: {
      pendingPrCount: number;
      inTransitTransferCount: number;
      dueApCount: number;
      totalBadge: number;
    };
  }> => {
    const q = outletId ? `?outletId=${encodeURIComponent(outletId)}` : '';
    const res = await fetch(`/api/enterprise/core4/procurement/action-badges${q}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getRestockSuggestions: async (outletId?: string): Promise<{
    status: string;
    data?: Array<{
      inventoryItemId: string;
      itemCode: string;
      name: string;
      canonicalUom: string;
      onHand: number;
      inTransitQty: number;
      reorderPoint: number;
      targetLevel: number;
      suggestedQty: number;
      estimatedUnitCost: number;
    }>;
    inTransitMap?: Record<string, number>;
    message?: string;
  }> => {
    const q = outletId ? `?outletId=${encodeURIComponent(outletId)}` : '';
    const res = await fetch(`/api/enterprise/core4/procurement/restock-suggestions${q}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  getSupplierInvoices: async (params?: {
    outletId?: string;
    status?: string;
    supplierId?: string;
    search?: string;
  }): Promise<{
    status: string;
    data: SupplierInvoiceRecord[];
    summary: SupplierInvoiceSummary;
    message?: string;
  }> => {
    const searchParams = new URLSearchParams();
    if (params?.outletId) searchParams.append('outletId', params.outletId);
    if (params?.status && params.status !== 'ALL') searchParams.append('status', params.status);
    if (params?.supplierId) searchParams.append('supplierId', params.supplierId);
    if (params?.search) searchParams.append('search', params.search);
    const queryString = searchParams.toString();
    const res = await fetch(`/api/enterprise/core4/procurement/invoices${queryString ? `?${queryString}` : ''}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createSupplierInvoice: async (payload: {
    outletId?: string;
    supplierId?: string;
    purchaseOrderId?: string | null;
    invoiceNumber?: string;
    supplierInvoiceRef?: string | null;
    invoiceDate?: string;
    dueDate?: string | null;
    amount?: number;
    subtotal?: number;
    taxAmount?: number;
    discountAmount?: number;
    totalAmount?: number;
    notes?: string | null;
  }): Promise<{ status: string; data: SupplierInvoiceRecord; message?: string }> => {
    const res = await fetch('/api/enterprise/core4/procurement/invoices', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  paySupplierInvoice: async (
    id: string,
    payload: {
      amount: number;
      paymentMethod?: string;
      referenceNumber?: string | null;
      notes?: string | null;
    }
  ): Promise<{
    status: string;
    data: { payment: SupplierInvoicePaymentRecord; invoice: SupplierInvoiceRecord };
    message?: string;
  }> => {
    const res = await fetch(`/api/enterprise/core4/procurement/invoices/${id}/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  // B. Workforce Enterprise
  getOvertimeRequests: async (params?: {
    outletId?: string;
    status?: string;
    userId?: string;
    month?: string;
  }): Promise<{
    status: string;
    data: StaffOvertimeRecord[];
    summary: { totalRequests: number; pendingCount: number; approvedHours: number; totalApprovedPay: number };
    message?: string;
  }> => {
    const searchParams = new URLSearchParams();
    if (params?.outletId) searchParams.append('outletId', params.outletId);
    if (params?.status && params.status !== 'ALL') searchParams.append('status', params.status);
    if (params?.userId) searchParams.append('userId', params.userId);
    if (params?.month) searchParams.append('month', params.month);
    const queryString = searchParams.toString();
    const res = await fetch(`/api/enterprise/core4/workforce/overtimes${queryString ? `?${queryString}` : ''}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createOvertimeRequest: async (payload: {
    outletId?: string;
    userId?: string;
    workDate?: string;
    overtimeDate?: string;
    startTime?: string;
    endTime?: string;
    hours?: number;
    durationHours?: number;
    hourlyRate?: number;
    reason?: string | null;
  }): Promise<{ status: string; data: StaffOvertimeRecord; message?: string }> => {
    const res = await fetch('/api/enterprise/core4/workforce/overtimes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  reviewOvertimeRequest: async (
    id: string,
    payload: { status?: 'APPROVED' | 'REJECTED'; decision?: 'APPROVED' | 'REJECTED'; rejectionReason?: string | null }
  ): Promise<{ status: string; data: StaffOvertimeRecord; message?: string }> => {
    const res = await fetch(`/api/enterprise/core4/workforce/overtimes/${id}/review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  getLeaveRequests: async (params?: {
    outletId?: string;
    status?: string;
    userId?: string;
    leaveType?: string;
  }): Promise<{
    status: string;
    data: StaffLeaveRecord[];
    summary: { totalRequests: number; pendingCount: number; approvedDays: number };
    message?: string;
  }> => {
    const searchParams = new URLSearchParams();
    if (params?.outletId) searchParams.append('outletId', params.outletId);
    if (params?.status && params.status !== 'ALL') searchParams.append('status', params.status);
    if (params?.userId) searchParams.append('userId', params.userId);
    if (params?.leaveType) searchParams.append('leaveType', params.leaveType);
    const queryString = searchParams.toString();
    const res = await fetch(`/api/enterprise/core4/workforce/leaves${queryString ? `?${queryString}` : ''}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  createLeaveRequest: async (payload: {
    outletId?: string;
    userId?: string;
    leaveType?: string;
    startDate: string;
    endDate: string;
    totalDays?: number;
    durationDays?: number;
    reason?: string | null;
  }): Promise<{ status: string; data: StaffLeaveRecord; message?: string }> => {
    const res = await fetch('/api/enterprise/core4/workforce/leaves', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  reviewLeaveRequest: async (
    id: string,
    payload: { status?: 'APPROVED' | 'REJECTED'; decision?: 'APPROVED' | 'REJECTED'; rejectionReason?: string | null }
  ): Promise<{ status: string; data: StaffLeaveRecord; message?: string }> => {
    const res = await fetch(`/api/enterprise/core4/workforce/leaves/${id}/review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  getPayrollSlips: async (params?: {
    outletId?: string;
    periodYear?: number;
    periodMonth?: number;
    userId?: string;
    status?: string;
  }): Promise<{
    status: string;
    data: StaffPayrollSlipRecord[];
    summary: PayrollSummary;
    message?: string;
  }> => {
    const searchParams = new URLSearchParams();
    if (params?.outletId) searchParams.append('outletId', params.outletId);
    if (params?.periodYear) searchParams.append('periodYear', String(params.periodYear));
    if (params?.periodMonth) searchParams.append('periodMonth', String(params.periodMonth));
    if (params?.userId) searchParams.append('userId', params.userId);
    if (params?.status && params.status !== 'ALL') searchParams.append('status', params.status);
    const queryString = searchParams.toString();
    const res = await fetch(`/api/enterprise/core4/workforce/payroll${queryString ? `?${queryString}` : ''}`, {
      headers: authHeader(),
    });
    return res.json();
  },

  generatePayrollSlip: async (payload: {
    outletId: string;
    userId: string;
    periodYear: number;
    periodMonth: number;
    baseSalary?: number;
    allowances?: number;
    commissionPay?: number;
    bonusAmount?: number;
    cashAdvanceDeduction?: number;
    deductions?: number;
    otherDeduction?: number;
    autoPullOvertime?: boolean;
    autoPullCashAdvance?: boolean;
    notes?: string | null;
  }): Promise<{ status: string; data: StaffPayrollSlipRecord; message?: string }> => {
    const res = await fetch('/api/enterprise/core4/workforce/payroll/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  updatePayrollSlipStatus: async (
    id: string,
    payload: {
      status: 'FINALIZED' | 'PAID';
      paymentMethod?: string | null;
      paymentReference?: string | null;
      paidAt?: string | null;
      notes?: string | null;
    }
  ): Promise<{ status: string; data: StaffPayrollSlipRecord; message?: string }> => {
    const res = await fetch(`/api/enterprise/core4/workforce/payroll/${id}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  // C. Global Audit Trail
  getGlobalAuditLogs: async (params?: {
    outletId?: string;
    module?: string;
    action?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    status: string;
    data: GlobalAuditLogRecord[];
    total: number;
    limit: number;
    offset: number;
    summary: Record<string, number>;
    message?: string;
  }> => {
    const searchParams = new URLSearchParams();
    if (params?.outletId) searchParams.append('outletId', params.outletId);
    if (params?.module && params.module !== 'ALL') searchParams.append('module', params.module);
    if (params?.action) searchParams.append('action', params.action);
    if (params?.search) searchParams.append('search', params.search);
    if (params?.limit) searchParams.append('limit', String(params.limit));
    if (params?.offset) searchParams.append('offset', String(params.offset));
    const queryString = searchParams.toString();
    const res = await fetch(`/api/enterprise/core4/audit-logs${queryString ? `?${queryString}` : ''}`, {
      headers: authHeader(),
    });
    return res.json();
  },
};





