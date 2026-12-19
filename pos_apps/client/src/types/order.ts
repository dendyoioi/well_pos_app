import type { Product } from './product';
import type { ReceiptConfig } from './outlet';

export interface CartItem {
  cartItemId?: string; // unique key for items with different modifiers or multi-unit variants
  product: Product;
  quantity: number;
  discountAmount: number;
  selectedVariant?: {
    id: string;
    name: string;
    sku?: string;
    barcode?: string | null;
    price: number;
    inventoryQuantityMultiplier?: number;
  };
  selectedModifiers?: { groupName: string; option: any }[];
  itemNote?: string;
  customPrice?: number;
}

export type PaymentMethodType = 'CASH' | 'QRIS' | 'DEBIT' | 'CREDIT' | 'TRANSFER' | 'SPLIT' | 'DEBT';

export type OrderChannel = 'DINE_IN' | 'TAKEAWAY' | 'QR_MENU' | 'GOFOOD' | 'GRABFOOD' | 'SHOPEEFOOD' | 'DELIVERY' | 'DIRECT_STORE' | 'RETAIL';

export const ORDER_CHANNEL_LABELS: Record<OrderChannel, { label: string; badge: string; color: string; bg: string }> = {
  DINE_IN: { label: 'Dine In', badge: 'Makan di Tempat', color: '#16a34a', bg: '#dcfce7' },
  TAKEAWAY: { label: 'Takeaway', badge: 'Bawa Pulang', color: '#ea580c', bg: '#ffedd5' },
  QR_MENU: { label: 'QR Meja', badge: 'Pesan Mandiri QR', color: '#7c3aed', bg: '#f3e8ff' },
  GOFOOD: { label: 'GoFood', badge: 'GoFood Online', color: '#dc2626', bg: '#fee2e2' },
  GRABFOOD: { label: 'GrabFood', badge: 'GrabFood Online', color: '#15803d', bg: '#bbf7d0' },
  SHOPEEFOOD: { label: 'ShopeeFood', badge: 'ShopeeFood Online', color: '#ea580c', bg: '#ffedd5' },
  DELIVERY: { label: 'Kurir / Delivery', badge: 'Antar Toko', color: '#2563eb', bg: '#dbeafe' },
  DIRECT_STORE: { label: 'Drop-off Toko', badge: 'Drop-off Toko', color: '#0284c7', bg: '#e0f2fe' },
  RETAIL: { label: 'Penjualan Toko', badge: 'Kasir Retail', color: '#1e3a8a', bg: '#dbeafe' },
};

export interface PaymentPayload {
  method: PaymentMethodType;
  amountPaid: number;
  changeGiven?: number;
  qrisReference?: string;
  dueDate?: string;
  debtNotes?: string;
}

export interface CheckoutPayload {
  items: {
    productId: string;
    variantId?: string;
    quantity: number;
    discountAmount?: number;
    modifierItemIds?: string[];
    notes?: string;
  }[];
  channel?: OrderChannel | string;
  orderType?: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'RETAIL';
  tableNumber?: string;
  onlineOrderId?: string;
  notes?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  discountAmount?: number;
  taxRate?: number;
  taxAmount?: number;
  serviceCharge?: number;
  payment?: PaymentPayload;
  payments?: PaymentPayload[];
  existingOrderId?: string;
  shiftId?: string;
  outletId?: string;
  promotionId?: string;
  pointsToRedeem?: number;
  dueDate?: string;
  debtNotes?: string;
  offlineReferenceId?: string;
  clientRequestId?: string;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName?: string;
  variantName?: string;
  quantity: number;
  costPrice: number;
  unitPrice: number;
  discountAmount: number;
  subtotal: number;
  notes?: string | null;
  itemNote?: string | null;
  modifiers?: any[];
  modifiersSnapshot?: any;
  selectedModifiers?: any[];
  variant?: {
    name?: string;
    price?: number;
  };
  product?: {
    name: string;
    sku?: string;
    barcode?: string;
    unit: string;
  };
}

export interface Payment {
  id: string;
  method: string;
  paymentMethod?: string;
  amountPaid: number;
  amount?: number;
  changeGiven?: number;
  qrisReference?: string | null;
  status: string;
  createdAt: string;
}

export interface Order {
  id: string;
  invoiceNumber: string;
  queueNumber?: number | null;
  outletId: string;
  shiftId?: string | null;
  cashierId: string;
  customerName?: string | null;
  customerPhone?: string | null;
  customerEmail?: string | null;
  customerId?: string | null;
  tableNumber?: string | null;
  onlineOrderId?: string | null;
  customer?: {
    id: string;
    name: string;
    code?: string | null;
    phone?: string | null;
  } | null;
  subtotal: number;
  discountAmount: number;
  discountTotal?: number;
  taxAmount: number;
  taxTotal?: number;
  serviceCharge: number;
  serviceTotal?: number;
  grandTotal: number;
  totalAmount?: number;
  pointsEarned?: number;
  pointsRedeemed?: number;
  pointDiscountAmount?: number;
  channel?: OrderChannel | string;
  orderType?: string;
  orderStatus?: string;
  status?: string;
  paymentStatus: string;
  notes?: string | null;
  createdAt: string;
  updatedAt?: string;
  orderItems: OrderItem[];
  items?: OrderItem[];
  payments: Payment[];
  user?: {
    id: string;
    name: string;
    role?: string;
  };
  outlet?: {
    name: string;
    address: string | null;
    phone: string | null;
    receiptConfig?: ReceiptConfig | null;
  };
  cashier?: {
    id?: string;
    name: string;
    role?: string;
  };
}

export interface HoldOrderItem {
  cartItemId?: string;
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  customPrice?: number;
  discountAmount?: number;
  itemNote?: string;
  note?: string;
  selectedVariant?: CartItem['selectedVariant'];
  selectedModifiers?: CartItem['selectedModifiers'];
  selectedBundleItemIds?: string[];
}

export interface HoldOrder {
  id: string;
  outletId: string;
  cashierId: string;
  customerName?: string | null;
  channel?: OrderChannel | string;
  tableNumber?: string | null;
  note?: string | null;
  items: HoldOrderItem[];
  cartItems?: HoldOrderItem[];
  onDemandQuantities?: Record<string, number>;
  appliedPromotion?: any;
  totalAmount: number;
  createdAt: string;
  cashier?: {
    name: string;
  };
}

export interface OpenTabOrderItem {
  id: string;
  productId: string;
  variantId?: string | null;
  productName: string;
  variantName?: string | null;
  quantity: number;
  unitPrice: number;
  discountAmount?: number;
  subtotal: number;
  notes?: string | null;
  modifiers?: any[];
  modifiersSnapshot?: any[];
}

export interface OpenTabOrder {
  id: string;
  invoiceNumber: string;
  queueNumber?: number | null;
  outletId: string;
  cashierId: string;
  customerName?: string | null;
  customerPhone?: string | null;
  channel?: OrderChannel | string;
  tableNumber?: string | null;
  notes?: string | null;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  serviceCharge: number;
  grandTotal: number;
  orderStatus: string;
  paymentStatus: string;
  createdAt: string;
  cashier?: {
    name: string;
  };
  items: OpenTabOrderItem[];
}

export interface OpenTabPayload {
  items: {
    productId: string;
    quantity: number;
    discountAmount?: number;
    notes?: string;
  }[];
  channel?: OrderChannel | string;
  orderType?: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'RETAIL';
  tableNumber?: string;
  customerName?: string;
  customerPhone?: string;
  customerId?: string;
  notes?: string;
  discountAmount?: number;
  taxRate?: number;
  taxAmount?: number;
  serviceCharge?: number;
  outletId?: string;
  shiftId?: string;
  existingOrderId?: string | null;
}
