export interface Supplier {
  id: string;
  tenantId?: string;
  code: string;
  name: string;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  taxId?: string | null;
  paymentTermsDays: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: {
    purchaseOrders?: number;
  };
  summary?: {
    activePoCount: number;
    totalPoAmount: number;
    unpaidInvoicesCount: number;
    totalApRemaining: number;
  };
}

export interface SupplierFormData {
  code: string;
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
  taxId?: string;
  paymentTermsDays?: number;
  isActive?: boolean;
}
