import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FileText,
  Plus,
  Search,
  RefreshCw,
  Truck,
  CheckCircle2,
  Clock,
  X,
  Package,
  Calendar,
  Send,
  Trash2,
  Eye,
  Boxes,
  ChevronDown,
  CreditCard,
  Download,
  MessageCircle,
} from 'lucide-react';
import { api, enterpriseCore4Api } from '../services/api';
import type {
  PurchaseOrder,
  PurchaseOrderStatus,
  CreatePurchaseOrderInput,
  ReceivePOItemInput,
} from '../types/purchasing';
import type { Supplier } from '../types/supplier';
import type { Outlet } from '../types/outlet';
import type { RecipeInventoryItem } from '../types/recipe';
import { INVENTORY_USAGE_LABELS } from '../types/recipe';
import type { User } from '../types/auth';
import { TablePagination } from '../components/TablePagination';
import { CurrencyInput, EmptyState, TableSkeleton } from '../components/ui';
import { ConfirmModal } from '../components/ConfirmModal';
import { useDialog } from '../context/DialogContext';
import { formatRupiah } from '../utils/currency';
import {
  downloadPurchaseOrderPdf,
  buildPurchaseOrderWhatsAppUrl,
} from '../utils/procurementPdf';
import { ProcurementRequestsPanel } from '../components/enterprise/ProcurementRequestsPanel';
import { SupplierInvoicesPanel } from '../components/enterprise/SupplierInvoicesPanel';
import { ApprovalLinePanel } from '../components/enterprise/ApprovalLinePanel';

interface PurchaseOrdersViewProps {
  activeOutlet?: Outlet | null;
  currentUser?: User | null;
}

export const PurchaseOrdersView: React.FC<PurchaseOrdersViewProps> = ({ activeOutlet, currentUser }) => {
  const dialog = useDialog();

  // Tab Utama: PO vs PR vs AP vs Alur Persetujuan
  type PurchasingMainTab = 'PO' | 'PR' | 'AP' | 'APPROVAL_LINE';
  const [mainTab, setMainTab] = useState<PurchasingMainTab>('PO');
  const canManageApprovalLine =
    currentUser?.role === 'OWNER' || currentUser?.role === 'ADMIN';

  // Data states
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [inventoryItems, setInventoryItems] = useState<RecipeInventoryItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [supplierFilter, setSupplierFilter] = useState<string>('ALL');
  const canViewAllOutlets =
    currentUser?.role === 'OWNER' || currentUser?.role === 'ADMIN';
  const [outletFilter, setOutletFilter] = useState<string>(
    canViewAllOutlets ? 'ALL' : activeOutlet?.id || 'ALL'
  );
  const [kpiSummary, setKpiSummary] = useState<{
    total: number;
    drafts: number;
    issued: number;
    partiallyReceived: number;
    received: number;
    cancelled: number;
    totalAmount: number;
  } | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Quick Create AP Invoice from PO
  const [apModalOpen, setApModalOpen] = useState<boolean>(false);
  const [apSourcePO, setApSourcePO] = useState<PurchaseOrder | null>(null);
  const [apSupplierRef, setApSupplierRef] = useState<string>('');
  const [apDueDate, setApDueDate] = useState<string>('');
  const [apTotalAmount, setApTotalAmount] = useState<number>(0);
  const [apNotes, setApNotes] = useState<string>('');
  const [submittingAP, setSubmittingAP] = useState<boolean>(false);

  const handleOpenCreateApFromPo = (po: PurchaseOrder) => {
    setDetailModalOpen(false);
    setApSourcePO(po);
    setApSupplierRef('');
    const due = new Date();
    due.setDate(due.getDate() + 14);
    setApDueDate(due.toISOString().slice(0, 10));
    setApTotalAmount(Number(po.totalAmount || 0));
    setApNotes(`Tagihan untuk PO #${po.poNumber}`);
    setApModalOpen(true);
  };

  const handleSubmitCreateApFromPo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apSourcePO) return;
    setSubmittingAP(true);
    try {
      const res = await enterpriseCore4Api.createSupplierInvoice({
        outletId: apSourcePO.outletId,
        supplierId: apSourcePO.supplierId,
        purchaseOrderId: apSourcePO.id,
        supplierInvoiceRef: apSupplierRef.trim() || null,
        dueDate: apDueDate || null,
        subtotal: apTotalAmount,
        totalAmount: apTotalAmount,
        notes: apNotes.trim() || null,
      });
      if (res.status === 'success') {
        dialog.toast(`Tagihan supplier #${res.data?.invoiceNumber || ''} berhasil dibuat dari PO #${apSourcePO.poNumber}`, 'success');
        setApModalOpen(false);
        setApSourcePO(null);
        await fetchOrders();
        setMainTab('AP');
      } else {
        dialog.alert({ title: 'Gagal', message: res.message || 'Gagal membuat tagihan supplier.', variant: 'danger' });
      }
    } catch (err: any) {
      dialog.alert({ title: 'Kesalahan', message: err?.message || 'Gagal membuat tagihan supplier.', variant: 'danger' });
    } finally {
      setSubmittingAP(false);
    }
  };

  // Modal: Create PO
  const [createModalOpen, setCreateModalOpen] = useState<boolean>(false);
  const [submittingPO, setSubmittingPO] = useState<boolean>(false);
  const [poFormOutletId, setPoFormOutletId] = useState<string>(activeOutlet?.id || '');
  const [poFormSupplierId, setPoFormSupplierId] = useState<string>('');
  const [poFormExpectedDate, setPoFormExpectedDate] = useState<string>('');
  const [poFormNotes, setPoFormNotes] = useState<string>('');
  const [poFormItems, setPoFormItems] = useState<
    Array<{
      inventoryItemId: string;
      quantityOrdered: number;
      unitCost: number;
      notes: string;
    }>
  >([]);

  // Modal: View Detail PO
  const [selectedPO, setSelectedPO] = useState<PurchaseOrder | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState<boolean>(false);

  // Modal: Receive Goods (Penerimaan Fisik)
  const [receiveModalOpen, setReceiveModalOpen] = useState<boolean>(false);
  const [receivingPO, setReceivingPO] = useState<PurchaseOrder | null>(null);
  const [submittingReceive, setSubmittingReceive] = useState<boolean>(false);
  const [receiveItemsData, setReceiveItemsData] = useState<
    Array<{
      purchaseOrderItemId: string;
      itemName: string;
      uom: string;
      canonicalUom?: string;
      purchaseUom?: string | null;
      purchaseConversionFactor?: number;
      ordered: number;
      alreadyReceived: number;
      remaining: number;
      quantityReceived: number;
      unitCost: number;
      batchNumber: string;
      expirationDate: string;
    }>
  >([]);

  // Modal: Cancel Confirm
  const [cancelModalOpen, setCancelModalOpen] = useState<boolean>(false);
  const [cancellingPO, setCancellingPO] = useState<PurchaseOrder | null>(null);
  const [submittingCancel, setSubmittingCancel] = useState<boolean>(false);

  // Initial Fetch Suppliers & Outlets
  useEffect(() => {
    const fetchPrerequisites = async () => {
      try {
        const [supRes, outRes] = await Promise.all([
          api.getSuppliers({ isActive: true }),
          api.getOutlets(),
        ]);
        if (supRes.status === 'success' && supRes.data) {
          setSuppliers(supRes.data);
        }
        if (outRes.status === 'success' && outRes.data) {
          setOutlets(outRes.data);
          if (!poFormOutletId && outRes.data.length > 0) {
            setPoFormOutletId(activeOutlet?.id || outRes.data[0].id);
          }
        }
      } catch (err) {
        console.error('Gagal mengambil data prasyarat PO:', err);
      }
    };
    fetchPrerequisites();
  }, [activeOutlet?.id, poFormOutletId]);

  // Load Inventory Items for Selected Outlet in Create Form
  useEffect(() => {
    if (!createModalOpen || !poFormOutletId) return;
    const loadItems = async () => {
      try {
        const res = await api.getRecipeInventoryItems(poFormOutletId, 'all', 'exclude_composite');
        if (res.status === 'success' && res.data) {
          setInventoryItems(res.data);
        }
      } catch (err) {
        console.error('Gagal mengambil bahan baku:', err);
      }
    };
    loadItems();
  }, [createModalOpen, poFormOutletId]);

  // Fetch Purchase Orders List
  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getPurchaseOrders({
        outletId: outletFilter === 'ALL' ? undefined : outletFilter,
        supplierId: supplierFilter === 'ALL' ? undefined : supplierFilter,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        search: searchQuery.trim() || undefined,
        page: currentPage,
        limit: pageSize,
      });

      if (res.status === 'success' && res.data) {
        setOrders(res.data);
        if (res.summary) {
          setKpiSummary(res.summary);
        }
        if (res.pagination) {
          setTotalCount(res.pagination.total);
        } else {
          setTotalCount(res.data.length);
        }
      }
    } catch (err) {
      console.error('Gagal mengambil data purchase orders:', err);
    } finally {
      setLoading(false);
    }
  }, [outletFilter, supplierFilter, statusFilter, searchQuery, currentPage, pageSize]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Hasil sudah difilter oleh backend (tetap simpan alias untuk kompatibilitas tabel)
  const filteredOrders = orders;

  // KPI Calculations (utamakan agregasi backend agar tidak terpotong pagination)
  const kpiStats = useMemo(() => {
    if (kpiSummary) {
      return {
        total: kpiSummary.total,
        drafts: kpiSummary.drafts,
        issued: kpiSummary.issued + kpiSummary.partiallyReceived,
        received: kpiSummary.received,
        totalAmount: kpiSummary.totalAmount,
      };
    }
    const total = orders.length;
    const drafts = orders.filter((o) => o.status === 'DRAFT').length;
    const issued = orders.filter(
      (o) => o.status === 'ISSUED' || o.status === 'PARTIALLY_RECEIVED'
    ).length;
    const received = orders.filter((o) => o.status === 'RECEIVED').length;
    const totalAmount = orders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);

    return { total, drafts, issued, received, totalAmount };
  }, [kpiSummary, orders]);

  // Status Badge Helper
  const renderStatusBadge = (status: PurchaseOrderStatus) => {
    switch (status) {
      case 'DRAFT':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            Draf
          </span>
        );
      case 'ISSUED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-900 border border-blue-200">
            <Send className="w-3.5 h-3.5 text-blue-800" />
            Diterbitkan
          </span>
        );
      case 'PARTIALLY_RECEIVED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <Truck className="w-3.5 h-3.5 text-amber-600" />
            Diterima Sebagian
          </span>
        );
      case 'RECEIVED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Selesai Diterima
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
            <X className="w-3.5 h-3.5 text-rose-600" />
            Dibatalkan
          </span>
        );
      default:
        return null;
    }
  };

  // Open Create PO Modal
  const handleOpenCreateModal = () => {
    setPoFormOutletId(activeOutlet?.id || outlets[0]?.id || '');
    setPoFormSupplierId(suppliers[0]?.id || '');
    setPoFormExpectedDate('');
    setPoFormNotes('');
    setPoFormItems([]);
    setCreateModalOpen(true);
  };

  // Add Item in Create PO Form
  const handleAddItemToPO = () => {
    if (inventoryItems.length === 0) {
      dialog.alert({ title: 'Peringatan', message: 'Tidak ada data bahan baku yang tersedia di outlet terpilih.', variant: 'warning' });
      return;
    }
    const firstItem = inventoryItems[0];
    setPoFormItems((prev) => [
      ...prev,
      {
        inventoryItemId: firstItem.id,
        quantityOrdered: 1,
        unitCost: firstItem.averageCost || 0,
        notes: '',
      },
    ]);
  };

  const handleRemoveItemFromPO = (index: number) => {
    setPoFormItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateItemField = (index: number, field: string, value: any) => {
    setPoFormItems((prev) => {
      const next = [...prev];
      const item = { ...next[index], [field]: value };
      if (field === 'inventoryItemId') {
        const found = inventoryItems.find((it) => it.id === value);
        if (found) {
          item.unitCost = found.averageCost || 0;
        }
      }
      next[index] = item;
      return next;
    });
  };

  // Submit Create PO
  const handleSavePurchaseOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poFormOutletId) {
      dialog.alert({ title: 'Validasi', message: 'Silakan pilih outlet tujuan penerimaan.', variant: 'warning' });
      return;
    }
    if (!poFormSupplierId) {
      dialog.alert({ title: 'Validasi', message: 'Silakan pilih pemasok (vendor).', variant: 'warning' });
      return;
    }
    if (poFormItems.length === 0) {
      dialog.alert({ title: 'Validasi', message: 'Daftar item PO minimal harus memiliki 1 bahan baku.', variant: 'warning' });
      return;
    }

    for (const it of poFormItems) {
      if (!it.inventoryItemId) {
        dialog.alert({ title: 'Validasi', message: 'Semua baris item wajib memilih bahan baku.', variant: 'warning' });
        return;
      }
      if (it.quantityOrdered <= 0) {
        dialog.alert({ title: 'Validasi', message: 'Jumlah kuantitas harus lebih dari 0.', variant: 'warning' });
        return;
      }
    }

    setSubmittingPO(true);
    try {
      const payload: CreatePurchaseOrderInput = {
        outletId: poFormOutletId,
        supplierId: poFormSupplierId,
        expectedDeliveryDate: poFormExpectedDate ? new Date(poFormExpectedDate).toISOString() : undefined,
        notes: poFormNotes.trim() || undefined,
        items: poFormItems.map((it) => ({
          inventoryItemId: it.inventoryItemId,
          quantityOrdered: Number(it.quantityOrdered),
          unitCost: Number(it.unitCost),
          notes: it.notes.trim() || undefined,
        })),
      };

      const res = await api.createPurchaseOrder(payload);
      if (res.status === 'success') {
        dialog.toast('Draf Purchase Order berhasil dibuat', 'success');
        setCreateModalOpen(false);
        fetchOrders();
      } else {
        dialog.alert({ title: 'Gagal', message: res.message || 'Gagal membuat purchase order.', variant: 'danger' });
      }
    } catch (err: any) {
      dialog.alert({ title: 'Kesalahan', message: err?.message || 'Terjadi kesalahan sistem saat membuat PO.', variant: 'danger' });
    } finally {
      setSubmittingPO(false);
    }
  };

  // Action: Issue PO (Kirim ke Pemasok)
  const handleIssuePO = async (po: PurchaseOrder) => {
    const confirmed = await dialog.confirm({
      title: 'Terbitkan Purchase Order',
      message: `Apakah Anda yakin ingin menerbitkan PO #${po.poNumber} ke pemasok ${po.supplier?.name}? Status PO akan berubah menjadi "Diterbitkan" (ISSUED) dan siap untuk penerimaan barang fisik.`,
      confirmText: 'Ya, Terbitkan PO',
      variant: 'info',
    });
    if (!confirmed) return;

    try {
      const res = await api.issuePurchaseOrder(po.id);
      if (res.status === 'success') {
        dialog.toast(`PO #${po.poNumber} berhasil diterbitkan`, 'success');
        fetchOrders();
        if (selectedPO?.id === po.id) {
          setDetailModalOpen(false);
        }
      } else {
        dialog.alert({ title: 'Gagal', message: res.message || 'Gagal menerbitkan purchase order.', variant: 'danger' });
      }
    } catch (err: any) {
      dialog.alert({ title: 'Kesalahan', message: err?.message || 'Terjadi kesalahan sistem.', variant: 'danger' });
    }
  };

  // Open Receive Goods Modal
  const handleOpenReceiveModal = (po: PurchaseOrder) => {
    setReceivingPO(po);
    const itemsData = (po.items || []).map((item) => {
      const ordered = item.quantityOrdered;
      const alreadyReceived = item.quantityReceived;
      const remaining = Math.max(0, ordered - alreadyReceived);
      const inv = item.inventoryItem;
      const factor = Number(inv?.purchaseConversionFactor || 1);
      const purchaseUom = factor > 1 && inv?.purchaseUom ? inv.purchaseUom : null;
      return {
        purchaseOrderItemId: item.id,
        itemName: inv?.name || 'Bahan Baku',
        uom: purchaseUom || inv?.canonicalUom || 'Satuan',
        canonicalUom: inv?.canonicalUom || 'Satuan',
        purchaseUom,
        purchaseConversionFactor: factor,
        ordered,
        alreadyReceived,
        remaining,
        quantityReceived: remaining, // default to receiving the remaining balance
        unitCost: item.unitCost,
        batchNumber: '',
        expirationDate: '',
      };
    });
    setReceiveItemsData(itemsData);
    setReceiveModalOpen(true);
  };

  // Submit Goods Receiving
  const handleSubmitReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receivingPO) return;

    const itemsToSubmit: ReceivePOItemInput[] = [];
    for (const item of receiveItemsData) {
      if (item.quantityReceived > 0) {
        itemsToSubmit.push({
          purchaseOrderItemId: item.purchaseOrderItemId,
          quantityReceived: Number(item.quantityReceived),
          unitCost: Number(item.unitCost),
          batchNumber: item.batchNumber.trim() || undefined,
          expirationDate: item.expirationDate ? new Date(item.expirationDate).toISOString() : undefined,
        });
      }
    }

    if (itemsToSubmit.length === 0) {
      dialog.alert({ title: 'Peringatan', message: 'Minimal harus menerima 1 item dengan kuantitas lebih dari 0.', variant: 'warning' });
      return;
    }

    setSubmittingReceive(true);
    try {
      const res = await api.receivePurchaseOrder(receivingPO.id, { items: itemsToSubmit });
      if (res.status === 'success') {
        dialog.toast(`Fisik barang PO #${receivingPO.poNumber} berhasil diterima!`, 'success');
        dialog.alert({
          title: 'Penerimaan Berhasil',
          message: `Fisik barang PO #${receivingPO.poNumber} berhasil diterima! Stok persediaan di outlet telah diperbarui dan Harga Pokok Rata-Rata (Moving Average Cost) telah dihitung ulang secara otomatis.`,
          variant: 'success',
        });
        setReceiveModalOpen(false);
        setDetailModalOpen(false);
        fetchOrders();
      } else {
        dialog.alert({ title: 'Gagal', message: res.message || 'Gagal memproses penerimaan barang.', variant: 'danger' });
      }
    } catch (err: any) {
      dialog.alert({ title: 'Kesalahan', message: err?.message || 'Terjadi kesalahan saat memproses penerimaan.', variant: 'danger' });
    } finally {
      setSubmittingReceive(false);
    }
  };

  // Action: Cancel PO
  const handleConfirmCancelPO = async () => {
    if (!cancellingPO) return;
    setSubmittingCancel(true);
    try {
      const res = await api.cancelPurchaseOrder(cancellingPO.id);
      if (res.status === 'success') {
        dialog.toast(`PO #${cancellingPO.poNumber} berhasil dibatalkan`, 'info');
        setCancelModalOpen(false);
        setDetailModalOpen(false);
        fetchOrders();
      } else {
        dialog.alert({ title: 'Gagal', message: res.message || 'Gagal membatalkan purchase order.', variant: 'danger' });
      }
    } catch (err: any) {
      dialog.alert({ title: 'Kesalahan', message: err?.message || 'Terjadi kesalahan sistem.', variant: 'danger' });
    } finally {
      setSubmittingCancel(false);
    }
  };

  // Calculate Subtotal for PO Form
  const poFormTotal = useMemo(() => {
    return poFormItems.reduce((acc, it) => acc + (it.quantityOrdered || 0) * (it.unitCost || 0), 0);
  }, [poFormItems]);

  return (
    <div className="space-y-4">
      {/* Header Ringkas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
            Pengadaan (PO)
          </h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Purchase Request, Purchase Order, Tagihan Supplier (AP), &amp; Alur Persetujuan
          </p>
        </div>

        {mainTab === 'PO' && (
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="h-9 px-3.5 rounded-xl bg-blue-900 hover:bg-blue-800 active:scale-95 text-white text-xs font-bold shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Buat PO</span>
          </button>
        )}
      </div>

      {/* Tab Underline Bersih */}
      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto scrollbar-none flex-nowrap">
        <button
          type="button"
          onClick={() => setMainTab('PO')}
          className={`relative px-4 py-2.5 font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            mainTab === 'PO' ? 'text-blue-900' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <span>Purchase Order (PO)</span>
          {mainTab === 'PO' && (
            <span className="absolute left-2 right-2 bottom-0 h-0.5 rounded-full bg-blue-900" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setMainTab('PR')}
          className={`relative px-4 py-2.5 font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            mainTab === 'PR' ? 'text-blue-900' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <span>Purchase Request (PR)</span>
          {mainTab === 'PR' && (
            <span className="absolute left-2 right-2 bottom-0 h-0.5 rounded-full bg-blue-900" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setMainTab('AP')}
          className={`relative px-4 py-2.5 font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            mainTab === 'AP' ? 'text-blue-900' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <span>Tagihan Supplier (AP)</span>
          {mainTab === 'AP' && (
            <span className="absolute left-2 right-2 bottom-0 h-0.5 rounded-full bg-blue-900" />
          )}
        </button>

        {canManageApprovalLine && (
          <button
            type="button"
            onClick={() => setMainTab('APPROVAL_LINE')}
            className={`relative px-4 py-2.5 font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              mainTab === 'APPROVAL_LINE' ? 'text-blue-900' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>Alur Persetujuan</span>
            {mainTab === 'APPROVAL_LINE' && (
              <span className="absolute left-2 right-2 bottom-0 h-0.5 rounded-full bg-blue-900" />
            )}
          </button>
        )}
      </div>

      {mainTab === 'PR' && (
        <ProcurementRequestsPanel activeOutlet={activeOutlet} currentUser={currentUser} />
      )}

      {mainTab === 'AP' && (
        <SupplierInvoicesPanel activeOutlet={activeOutlet} currentUser={currentUser} />
      )}

      {mainTab === 'APPROVAL_LINE' && canManageApprovalLine && (
        <ApprovalLinePanel />
      )}

      {mainTab === 'PO' && (
        <>
          {/* KPI Strip Kompak */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`text-left px-4 py-3 rounded-2xl bg-white border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                statusFilter === 'ALL'
                  ? 'border-blue-900/40 ring-1 ring-blue-900/10'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-500">Total PO</p>
                <p className="text-xl font-black font-mono text-slate-900 leading-tight mt-0.5">{kpiStats.total}</p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('DRAFT')}
              className={`text-left px-4 py-3 rounded-2xl bg-white border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                statusFilter === 'DRAFT'
                  ? 'border-slate-400 ring-1 ring-slate-400/20'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-500">Draf</p>
                <p className="text-xl font-black font-mono text-slate-800 leading-tight mt-0.5">{kpiStats.drafts}</p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('ISSUED')}
              className={`text-left px-4 py-3 rounded-2xl bg-white border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                statusFilter === 'ISSUED'
                  ? 'border-blue-900/40 ring-1 ring-blue-900/10'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-500">Menunggu Kirim</p>
                <p className="text-xl font-black font-mono text-blue-900 leading-tight mt-0.5">{kpiStats.issued}</p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('RECEIVED')}
              className={`text-left px-4 py-3 rounded-2xl bg-white border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                statusFilter === 'RECEIVED'
                  ? 'border-emerald-500/50 ring-1 ring-emerald-500/15'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-500">Selesai</p>
                <p className="text-xl font-black font-mono text-emerald-700 leading-tight mt-0.5">{kpiStats.received}</p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </button>

            <div className="px-4 py-3 rounded-2xl bg-white border border-slate-200 col-span-2 lg:col-span-1 flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 truncate">Total Nilai PO</p>
                <p className="text-lg font-black font-mono tracking-tight text-slate-900 leading-tight mt-0.5 truncate">
                  {formatRupiah(kpiStats.totalAmount)}
                </p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
                <Boxes className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Kartu Tabel Utama (Toolbar Filter 1 Baris + Tabel) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-3 sm:px-4 border-b border-slate-100 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nomor PO, pemasok, outlet..."
                  className="w-full h-9 pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-900/15 focus:border-blue-900 transition-all font-medium"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                <div className="relative">
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="h-9 pl-3 pr-9 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:bg-white focus:border-blue-900 cursor-pointer appearance-none"
                  >
                    <option value="ALL">Semua Status</option>
                    <option value="DRAFT">Draf</option>
                    <option value="ISSUED">Diterbitkan</option>
                    <option value="PARTIALLY_RECEIVED">Diterima Sebagian</option>
                    <option value="RECEIVED">Selesai</option>
                    <option value="CANCELLED">Dibatalkan</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <div className="relative">
                  <select
                    value={supplierFilter}
                    onChange={(e) => {
                      setSupplierFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="h-9 pl-3 pr-9 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:bg-white focus:border-blue-900 max-w-[180px] truncate cursor-pointer appearance-none"
                  >
                    <option value="ALL">Semua Pemasok</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <div className="relative">
                  <select
                    value={outletFilter}
                    onChange={(e) => {
                      setOutletFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="h-9 pl-3 pr-9 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:bg-white focus:border-blue-900 max-w-[180px] truncate cursor-pointer appearance-none"
                  >
                    <option value="ALL">Semua Lokasi</option>
                    {outlets.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} {o.isWarehouse ? '(Gudang)' : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1050px]">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                <th className="py-3.5 px-4 min-w-[190px] whitespace-nowrap">No. PO &amp; Tanggal</th>
                <th className="py-3.5 px-4 min-w-[180px] whitespace-nowrap">Pemasok</th>
                <th className="py-3.5 px-4 min-w-[170px] whitespace-nowrap">Toko / Outlet Tujuan</th>
                <th className="py-3.5 px-4 min-w-[120px] text-center whitespace-nowrap">Bahan Baku</th>
                <th className="py-3.5 px-4 min-w-[160px] text-right whitespace-nowrap">Total Nilai</th>
                <th className="py-3.5 px-4 min-w-[140px] text-center whitespace-nowrap">Status</th>
                <th className="py-3.5 px-4 pr-6 min-w-[150px] text-center whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {loading ? (
                <TableSkeleton rows={5} columns={7} actionCol />
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    <EmptyState
                      icon={<FileText className="w-7 h-7 text-blue-900" />}
                      title={orders.length === 0 ? 'Belum Ada Purchase Order' : 'Tidak Ada PO yang Cocok'}
                      description={
                        orders.length === 0
                          ? 'Mulai buat Purchase Order (PO) untuk mencatat pengadaan bahan baku dan memutakhirkan stok masuk outlet/gudang.'
                          : 'Tidak ada dokumen PO yang sesuai dengan filter atau kata kunci pencarian.'
                      }
                      actionLabel={orders.length === 0 ? 'Buat Purchase Order' : undefined}
                      onAction={orders.length === 0 ? handleOpenCreateModal : undefined}
                    />
                  </td>
                </tr>
              ) : (
                filteredOrders.map((po) => {
                  const itemCount = po.items?.length || po._count?.items || 0;
                  const dateStr = new Date(po.orderDate || po.createdAt).toLocaleDateString('id-ID', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  });

                  return (
                    <tr key={po.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-extrabold text-blue-950 font-mono text-xs">{po.poNumber}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{dateStr}</div>
                        {po.convertedFromRequests && po.convertedFromRequests.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setMainTab('PR')}
                            className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 text-[10px] font-bold font-mono transition-colors cursor-pointer"
                            title="Lihat Purchase Request asal"
                          >
                            <span>Asal: {po.convertedFromRequests[0].prNumber}</span>
                          </button>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 text-xs">{po.supplier?.name || '-'}</div>
                        <div className="text-[11px] text-slate-400 font-mono">{po.supplier?.code || ''}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-800 text-xs">{po.outlet?.name || '-'}</div>
                        {po.expectedDeliveryDate && (
                          <div className="text-[11px] text-blue-800 font-semibold flex items-center gap-1 mt-0.5 whitespace-nowrap">
                            <Calendar className="w-3 h-3" />
                            Estimasi:{' '}
                            {new Date(po.expectedDeliveryDate).toLocaleDateString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                            })}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[11px] whitespace-nowrap">
                          {itemCount} Bahan
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono">
                        <div className="font-extrabold text-slate-900 text-xs">
                          {formatRupiah(po.totalAmount || 0)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <div className="inline-flex flex-col items-center gap-1">
                          {renderStatusBadge(po.status)}
                          {po.supplierInvoices && po.supplierInvoices.length > 0 && (() => {
                            const hasPaidAll = po.supplierInvoices.every((i) => i.status === 'PAID');
                            const hasPartial = po.supplierInvoices.some((i) => i.status === 'PARTIAL');
                            const label = hasPaidAll ? 'AP: Lunas' : hasPartial ? 'AP: Sebagian' : 'AP: Belum Lunas';
                            const cls = hasPaidAll
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : hasPartial
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200';
                            return (
                              <button
                                type="button"
                                onClick={() => setMainTab('AP')}
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${cls}`}
                                title="Lihat daftar Tagihan Supplier (AP)"
                              >
                                {label}
                              </button>
                            );
                          })()}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 pr-6 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPO(po);
                              setDetailModalOpen(true);
                            }}
                            className="w-8 h-8 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors flex items-center justify-center cursor-pointer shadow-2xs"
                            title="Lihat Detail PO"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {po.status === 'DRAFT' && (
                            <button
                              type="button"
                              onClick={() => handleIssuePO(po)}
                              className="h-8 px-3 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                              title="Terbitkan ke Pemasok"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Kirim</span>
                            </button>
                          )}

                          {(po.status === 'ISSUED' || po.status === 'PARTIALLY_RECEIVED') && (
                            <button
                              type="button"
                              onClick={() => handleOpenReceiveModal(po)}
                              className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                              title="Penerimaan Fisik Barang"
                            >
                              <Package className="w-3.5 h-3.5" />
                              <span>Terima</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Canonical Pagination */}
        <TablePagination
          currentPage={currentPage}
          pageSize={pageSize}
          totalItems={totalCount}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
        />
      </div>

      {/* ========================================================================= */}
      {/* MODAL 1: BUAT PURCHASE ORDER (PO) BARU */}
      {/* ========================================================================= */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-4xl rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh]">
            <div className="p-4 sm:px-6 sm:py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-blue-50 text-blue-900 rounded-2xl border border-blue-100 shrink-0">
                  <FileText className="w-5 h-5 text-blue-900" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-blue-950 text-sm sm:text-base truncate">Buat Purchase Order (PO)</h3>
                  <p className="text-xs text-slate-500 font-medium truncate">
                    Pesan persediaan bahan baku baru kepada pemasok resmi
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePurchaseOrder} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
              {/* Header Info Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Outlet / Gudang Tujuan <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={poFormOutletId}
                      onChange={(e) => setPoFormOutletId(e.target.value)}
                      required
                      className="w-full h-10 pl-3.5 pr-9 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-blue-900/10 focus:border-blue-900 appearance-none cursor-pointer"
                    >
                      {outlets.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name} {o.isWarehouse ? '(Gudang)' : ''}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Pemasok (Supplier) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={poFormSupplierId}
                      onChange={(e) => setPoFormSupplierId(e.target.value)}
                      required
                      className="w-full h-10 pl-3.5 pr-9 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-blue-900/10 focus:border-blue-900 appearance-none cursor-pointer"
                    >
                      <option value="">-- Pilih Pemasok --</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.code})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Perkiraan Tiba (Opsional)
                  </label>
                  <input
                    type="date"
                    value={poFormExpectedDate}
                    onChange={(e) => setPoFormExpectedDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:ring-2 focus:ring-blue-900/10 focus:border-blue-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Catatan PO</label>
                <input
                  type="text"
                  value={poFormNotes}
                  onChange={(e) => setPoFormNotes(e.target.value)}
                  placeholder="Misal: Harap kirim sebelum jam 11 siang..."
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:ring-2 focus:ring-blue-900/10 focus:border-blue-900"
                />
              </div>

              {/* Items Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                    <Package className="w-4 h-4 text-blue-900" />
                    <span>Daftar Bahan Baku yang Dipesan</span>
                  </h4>
                  <button
                    type="button"
                    onClick={handleAddItemToPO}
                    className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Item</span>
                  </button>
                </div>

                {poFormItems.length === 0 ? (
                  <div className="p-6 border-2 border-dashed border-slate-200 rounded-2xl text-center text-slate-400 text-xs">
                    Belum ada bahan baku yang ditambahkan. Klik &quot;Tambah Item&quot; untuk memilih bahan.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {poFormItems.map((item, idx) => {
                      const selectedItem = inventoryItems.find((it) => it.id === item.inventoryItemId);
                      const subtotal = (item.quantityOrdered || 0) * (item.unitCost || 0);

                      return (
                        <div
                          key={idx}
                          className="p-3.5 bg-slate-50/80 border border-slate-200 rounded-2xl grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
                        >
                          <div className="sm:col-span-5">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                              Bahan Baku
                            </label>
                            <div className="relative">
                              <select
                                value={item.inventoryItemId}
                                onChange={(e) => handleUpdateItemField(idx, 'inventoryItemId', e.target.value)}
                                className="w-full h-10 pl-3 pr-8 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 appearance-none cursor-pointer"
                              >
                                {inventoryItems.map((it) => {
                                  const factor = Number(it.purchaseConversionFactor || 1);
                                  const uomLabel = factor > 1 && it.purchaseUom
                                    ? `1 ${it.purchaseUom} = ${factor.toLocaleString('id-ID')} ${it.canonicalUom}`
                                    : it.canonicalUom;
                                  return (
                                    <option key={it.id} value={it.id}>
                                      {it.name} ({uomLabel}) — {INVENTORY_USAGE_LABELS[it.usageType || 'RAW_MATERIAL']}
                                    </option>
                                  );
                                })}
                              </select>
                              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            </div>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                              Kuantitas ({Number(selectedItem?.purchaseConversionFactor || 1) > 1 && selectedItem?.purchaseUom ? selectedItem.purchaseUom : (selectedItem?.canonicalUom || 'Satuan')})
                            </label>
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={item.quantityOrdered}
                              onChange={(e) =>
                                handleUpdateItemField(idx, 'quantityOrdered', parseFloat(e.target.value) || 0)
                              }
                              className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 text-right"
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                              Harga Satuan Beli
                            </label>
                            <CurrencyInput
                              value={item.unitCost}
                              onChange={(val) => handleUpdateItemField(idx, 'unitCost', val)}
                              inputClassName="pl-12 pr-2.5 py-2 bg-white border-slate-200 rounded-xl text-xs font-bold text-slate-900 text-right"
                              prefixClassName="left-2 px-1.5 py-0.5 text-[10px]"
                            />
                          </div>

                          <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0">
                            <div className="text-right">
                              <span className="block text-[10px] font-bold text-slate-400 uppercase">
                                Subtotal
                              </span>
                              <span className="font-extrabold text-blue-950 text-xs">
                                {formatRupiah(subtotal)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveItemFromPO(idx)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Hapus baris item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Total Calculation Bar */}
              <div className="p-4 bg-blue-50/60 rounded-2xl border border-blue-100 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-blue-900 block">Total Estimasi Nilai PO</span>
                  <span className="text-[11px] text-blue-700">
                    {poFormItems.length} macam bahan baku
                  </span>
                </div>
                <div className="text-xl font-black text-blue-950">{formatRupiah(poFormTotal)}</div>
              </div>
              </div>

              <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="h-10 px-4 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold text-xs hover:bg-slate-50 transition-all cursor-pointer whitespace-nowrap flex items-center justify-center"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingPO}
                  className="h-10 px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-extrabold text-xs shadow-md shadow-blue-950/20 transition-all cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  {submittingPO ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Draf PO</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: DETAIL PURCHASE ORDER */}
      {/* ========================================================================= */}
      {detailModalOpen && selectedPO && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-3xl rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh]">
            <div className="p-4 sm:px-6 sm:py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-blue-50 text-blue-900 rounded-2xl border border-blue-100 shrink-0">
                  <FileText className="w-5 h-5 text-blue-900" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-extrabold text-blue-950 text-sm sm:text-base">
                      Detail PO #{selectedPO.poNumber}
                    </h3>
                    {renderStatusBadge(selectedPO.status)}
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-0.5 truncate">
                    Dibuat pada{' '}
                    {new Date(selectedPO.orderDate || selectedPO.createdAt).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
              {/* Info Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-400 font-medium block">Pemasok:</span>
                  <span className="font-bold text-slate-900 text-sm">
                    {selectedPO.supplier?.name}
                  </span>
                  <span className="text-slate-500 block text-[11px]">
                    {selectedPO.supplier?.phone || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium block">Outlet Tujuan:</span>
                  <span className="font-bold text-slate-900 text-sm">{selectedPO.outlet?.name}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium block">Perkiraan Tiba:</span>
                  <span className="font-bold text-slate-900">
                    {selectedPO.expectedDeliveryDate
                      ? new Date(selectedPO.expectedDeliveryDate).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })
                      : 'Belum ditentukan'}
                  </span>
                </div>
              </div>

              {selectedPO.notes && (
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-amber-900">
                  <span className="font-bold">Catatan:</span> {selectedPO.notes}
                </div>
              )}

              {/* Traceability: Asal PR & Status Tagihan (AP) */}
              {((selectedPO.convertedFromRequests && selectedPO.convertedFromRequests.length > 0) ||
                (selectedPO.supplierInvoices && selectedPO.supplierInvoices.length > 0)) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {selectedPO.convertedFromRequests && selectedPO.convertedFromRequests.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-blue-50/60 border border-blue-200 space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-blue-800 block">
                        Asal Pengajuan (PR)
                      </span>
                      {selectedPO.convertedFromRequests.map((pr) => (
                        <div key={pr.id} className="flex items-center justify-between gap-2">
                          <span className="font-mono font-extrabold text-blue-950">{pr.prNumber}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setDetailModalOpen(false);
                              setMainTab('PR');
                            }}
                            className="text-[11px] font-bold text-blue-900 hover:underline cursor-pointer"
                          >
                            Buka PR →
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedPO.supplierInvoices && selectedPO.supplierInvoices.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Tagihan Supplier (AP)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setDetailModalOpen(false);
                            setMainTab('AP');
                          }}
                          className="text-[11px] font-bold text-blue-900 hover:underline cursor-pointer"
                        >
                          Buka AP →
                        </button>
                      </div>
                      {selectedPO.supplierInvoices.map((inv) => (
                        <div key={inv.id} className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-slate-900">{inv.invoiceNumber}</span>
                          <span className="text-[11px] font-bold text-slate-600">
                            {inv.status === 'PAID' ? 'Lunas' : inv.status === 'PARTIAL' ? 'Sebagian' : 'Belum Lunas'} ({formatRupiah(Number(inv.remainingAmount))})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Items List Table */}
              <div className="space-y-2">
                <h4 className="font-extrabold text-slate-900 text-sm">Rincian Item Bahan Baku</h4>
                <div className="border border-slate-200 rounded-2xl overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs min-w-[560px]">
                    <thead>
                      <tr className="bg-slate-50 text-[11px] font-extrabold text-slate-500 uppercase border-b border-slate-200">
                        <th className="py-2.5 px-3">Bahan Baku</th>
                        <th className="py-2.5 px-3 text-right">Dipesan</th>
                        <th className="py-2.5 px-3 text-right">Diterima</th>
                        <th className="py-2.5 px-3 text-right">Harga Satuan</th>
                        <th className="py-2.5 px-3 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedPO.items?.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/60">
                          <td className="py-3 px-3">
                            <span className="font-bold text-slate-900 block">
                              {item.inventoryItem?.name || 'Bahan Baku'}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {item.inventoryItem?.itemCode || '-'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-slate-800">
                            <div>
                              {item.quantityOrdered} {Number(item.inventoryItem?.purchaseConversionFactor || 1) > 1 && item.inventoryItem?.purchaseUom ? item.inventoryItem.purchaseUom : (item.inventoryItem?.canonicalUom || '')}
                            </div>
                            {Number(item.inventoryItem?.purchaseConversionFactor || 1) > 1 && (
                              <span className="text-[10px] text-slate-400 font-mono block">
                                ({(Number(item.quantityOrdered) * Number(item.inventoryItem?.purchaseConversionFactor)).toLocaleString('id-ID')} {item.inventoryItem?.canonicalUom})
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <span
                              className={`font-bold ${
                                item.quantityReceived >= item.quantityOrdered
                                  ? 'text-emerald-600'
                                  : item.quantityReceived > 0
                                  ? 'text-amber-600'
                                  : 'text-slate-400'
                              }`}
                            >
                              {item.quantityReceived} {Number(item.inventoryItem?.purchaseConversionFactor || 1) > 1 && item.inventoryItem?.purchaseUom ? item.inventoryItem.purchaseUom : (item.inventoryItem?.canonicalUom || '')}
                            </span>
                            {Number(item.inventoryItem?.purchaseConversionFactor || 1) > 1 && Number(item.quantityReceived) > 0 && (
                              <span className="text-[10px] text-emerald-600 font-mono block">
                                ({(Number(item.quantityReceived) * Number(item.inventoryItem?.purchaseConversionFactor)).toLocaleString('id-ID')} {item.inventoryItem?.canonicalUom})
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right text-slate-600">
                            {formatRupiah(item.unitCost)}
                          </td>
                          <td className="py-3 px-3 text-right font-extrabold text-slate-900">
                            {formatRupiah(item.subtotal || item.quantityOrdered * item.unitCost)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-50/80 font-black text-sm text-slate-900 border-t border-slate-200">
                        <td colSpan={4} className="py-3 px-3 text-right">
                          Total Nilai PO:
                        </td>
                        <td className="py-3 px-3 text-right text-blue-950">
                          {formatRupiah(selectedPO.totalAmount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>

            {/* Actions Bar */}
            <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                {selectedPO.status !== 'CANCELLED' && selectedPO.status !== 'RECEIVED' && (
                  <button
                    type="button"
                    onClick={() => {
                      setCancellingPO(selectedPO);
                      setCancelModalOpen(true);
                    }}
                    className="w-full sm:w-auto h-10 px-4 rounded-xl text-rose-600 bg-white hover:bg-rose-50 font-bold text-xs transition-colors cursor-pointer border border-rose-200 whitespace-nowrap flex items-center justify-center"
                  >
                    Batalkan PO
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-wrap justify-end">
                <button
                  type="button"
                  onClick={() => downloadPurchaseOrderPdf(selectedPO)}
                  className="w-full sm:w-auto h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title="Unduh Purchase Order format A4 PDF"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Cetak PO (PDF)</span>
                </button>

                {selectedPO.supplier?.phone && buildPurchaseOrderWhatsAppUrl(selectedPO) && (
                  <a
                    href={buildPurchaseOrderWhatsAppUrl(selectedPO)!}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full sm:w-auto h-10 px-3.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    title="Kirim ringkasan PO via WhatsApp ke supplier"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>Kirim WA</span>
                  </a>
                )}

                {selectedPO.status === 'DRAFT' && (
                  <button
                    type="button"
                    onClick={() => handleIssuePO(selectedPO)}
                    className="w-full sm:w-auto h-10 px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>Terbitkan ke Pemasok</span>
                  </button>
                )}

                {(selectedPO.status === 'ISSUED' || selectedPO.status === 'PARTIALLY_RECEIVED') && (
                  <button
                    type="button"
                    onClick={() => handleOpenReceiveModal(selectedPO)}
                    className="w-full sm:w-auto h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Package className="w-4 h-4 shrink-0" />
                    <span>Terima Fisik Barang</span>
                  </button>
                )}

                {(selectedPO.status === 'PARTIALLY_RECEIVED' || selectedPO.status === 'RECEIVED') && (
                  <button
                    type="button"
                    onClick={() => handleOpenCreateApFromPo(selectedPO)}
                    className="w-full sm:w-auto h-10 px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <CreditCard className="w-4 h-4 shrink-0" />
                    <span>Buat Tagihan (AP)</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: PENERIMAAN FISIK BARANG (GOODS RECEIVING) */}
      {/* ========================================================================= */}
      {receiveModalOpen && receivingPO && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-4xl rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh]">
            <div className="p-4 sm:px-6 sm:py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-2xl border border-emerald-200 shrink-0">
                  <Package className="w-5 h-5 text-emerald-600" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-blue-950 text-sm sm:text-base truncate">
                    Penerimaan Barang Fisik PO #{receivingPO.poNumber}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium truncate">
                    Verifikasi fisik barang yang tiba, input nomor batch dan tanggal kadaluarsa
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReceiveModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReceive} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
              {/* Alert Notice regarding MAC */}
              <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-extrabold block">Pembaruan Nilai Persediaan Otomatis:</span>
                  Kuantitas yang Anda terima di sini akan langsung menambah stok persediaan di{' '}
                  <span className="font-bold underline">{receivingPO.outlet?.name}</span> dan
                  memperbarui Harga Pokok Rata-Rata (Moving Average Cost) berdasarkan harga beli aktual.
                </div>
              </div>

              {/* Receiving Items Table */}
              <div className="space-y-3">
                {receiveItemsData.map((item, idx) => (
                  <div
                    key={item.purchaseOrderItemId}
                    className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                      <div>
                        <span className="font-extrabold text-slate-900 text-sm">{item.itemName}</span>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Total Dipesan: <span className="font-bold text-slate-800">{item.ordered} {item.uom}</span>{' '}
                          | Sudah Masuk: <span className="font-bold text-emerald-700">{item.alreadyReceived} {item.uom}</span>{' '}
                          | Sisa Belum Tiba:{' '}
                          <span className="font-bold text-amber-700">{item.remaining} {item.uom}</span>
                        </div>
                        {item.purchaseConversionFactor && item.purchaseConversionFactor > 1 && (
                          <div className="text-[11px] font-bold text-blue-900 mt-1.5 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100 inline-block">
                            💡 Konversi Otomatis Gudang: 1 {item.uom} = {item.purchaseConversionFactor.toLocaleString('id-ID')} {item.canonicalUom} (Masuk Stok: +{(Number(item.quantityReceived || 0) * item.purchaseConversionFactor).toLocaleString('id-ID')} {item.canonicalUom})
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Qty Diterima Saat Ini ({item.uom}) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={item.quantityReceived}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            setReceiveItemsData((prev) => {
                              const next = [...prev];
                              next[idx].quantityReceived = val;
                              return next;
                            });
                          }}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-900 text-right focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Harga Satuan Aktual (HPP)
                        </label>
                        <CurrencyInput
                          value={item.unitCost}
                          onChange={(val) => {
                            setReceiveItemsData((prev) => {
                              const next = [...prev];
                              next[idx].unitCost = val;
                              return next;
                            });
                          }}
                          inputClassName="pl-12 pr-3 py-2 bg-white border-slate-200 rounded-xl text-xs font-bold text-slate-900 text-right focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                          prefixClassName="left-2 px-1.5 py-0.5 text-[10px]"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Nomor Batch / Lot
                        </label>
                        <input
                          type="text"
                          value={item.batchNumber}
                          placeholder="Misal: LOT-2026-001"
                          onChange={(e) => {
                            const val = e.target.value;
                            setReceiveItemsData((prev) => {
                              const next = [...prev];
                              next[idx].batchNumber = val;
                              return next;
                            });
                          }}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-medium text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Tanggal Kadaluarsa (Expired)
                        </label>
                        <input
                          type="date"
                          value={item.expirationDate}
                          onChange={(e) => {
                            const val = e.target.value;
                            setReceiveItemsData((prev) => {
                              const next = [...prev];
                              next[idx].expirationDate = val;
                              return next;
                            });
                          }}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-medium text-slate-900"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              </div>

              <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setReceiveModalOpen(false)}
                  className="h-10 px-4 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold text-xs hover:bg-slate-50 transition-all cursor-pointer whitespace-nowrap flex items-center justify-center"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingReceive}
                  className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md shadow-emerald-700/20 transition-all cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  {submittingReceive ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                      <span>Menyimpan Penerimaan...</span>
                    </>
                  ) : (
                    <span>Konfirmasi Terima Barang</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirm Cancel PO */}
      <ConfirmModal
        isOpen={cancelModalOpen}
        title="Batalkan Purchase Order"
        message={`Apakah Anda yakin ingin membatalkan PO #${cancellingPO?.poNumber}? Tindakan ini tidak dapat dibatalkan.`}
        confirmText="Ya, Batalkan PO"
        cancelText="Kembali"
        variant="danger"
        loading={submittingCancel}
        onConfirm={handleConfirmCancelPO}
        onClose={() => setCancelModalOpen(false)}
      />

      {/* Modal 4: Buat Tagihan Supplier (AP) dari PO */}
      {apModalOpen && apSourcePO && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh]">
            <div className="p-4 sm:px-6 sm:py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-blue-50 text-blue-900 rounded-2xl border border-blue-100 shrink-0">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-blue-950 text-sm sm:text-base truncate">
                    Buat Tagihan Supplier (AP)
                  </h3>
                  <p className="text-xs text-slate-500 font-medium truncate">
                    Rujukan PO #{apSourcePO.poNumber} • {apSourcePO.supplier?.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setApModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitCreateApFromPo} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Nomor Faktur Asli dari Supplier (Opsional)
                  </label>
                  <input
                    type="text"
                    value={apSupplierRef}
                    onChange={(e) => setApSupplierRef(e.target.value)}
                    placeholder="Contoh: INV/SUP/2026/0891"
                    className="w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/10 focus:border-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Total Nominal Tagihan (Rp) <span className="text-rose-500">*</span>
                  </label>
                  <CurrencyInput
                    value={apTotalAmount}
                    onChange={(val) => setApTotalAmount(val)}
                    placeholder="0"
                    inputClassName="h-10 py-2 bg-slate-50 border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-blue-900 focus:ring-2 focus:ring-blue-900/10"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Otomatis terisi dari nilai PO ({formatRupiah(Number(apSourcePO.totalAmount || 0))}), sesuaikan bila ada selisih faktur.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Tanggal Jatuh Tempo
                  </label>
                  <input
                    type="date"
                    value={apDueDate}
                    onChange={(e) => setApDueDate(e.target.value)}
                    className="w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/10 focus:border-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Catatan Tagihan
                  </label>
                  <textarea
                    rows={2}
                    value={apNotes}
                    onChange={(e) => setApNotes(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/10 focus:border-blue-900 resize-none"
                  />
                </div>
              </div>

              <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setApModalOpen(false)}
                  disabled={submittingAP}
                  className="h-10 px-4 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold text-xs hover:bg-slate-50 transition-all cursor-pointer flex items-center justify-center whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingAP || apTotalAmount <= 0}
                  className="h-10 px-5 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  {submittingAP ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4 shrink-0" />
                      <span>Terbitkan Tagihan AP</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
