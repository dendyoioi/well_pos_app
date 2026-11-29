import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Layers,
  Search,
  Archive,
  ChevronRight,
  ChevronDown,
  Phone,
  Printer,
  CheckCircle2,
  AlertCircle,
  Coins,
  Send,
  Truck,
  Scale,
  Clock,
  QrCode,
  AlertOctagon,
  RotateCcw,
  ShieldAlert,
  PackageSearch,
  Tag,
  Bell,
  Ban,
  X,
  KeyRound,
  Lock,
  AlertTriangle,
  Wallet,
  MoreHorizontal,
  Package,
} from 'lucide-react';
import type { Outlet } from '../types/outlet';
import { api, authStorage } from '../services/api';
import { useDialog } from '../context/DialogContext';
import type { LaundryQueueOrder, LaundryRack } from '../types/laundry';
import { LAUNDRY_11_STAGES } from '../types/laundry';
import { LaundryReceiptModal } from '../components/laundry/LaundryReceiptModal';
import { LaundryStageTrackerModal } from '../components/laundry/LaundryStageTrackerModal';
import { LaundrySortingModal } from '../components/LaundrySortingModal';
import { LaundryBarcodeScannerModal } from '../components/laundry/LaundryBarcodeScannerModal';
import { LaundryRewashModal } from '../components/laundry/LaundryRewashModal';
import { LaundryIncidentModal } from '../components/laundry/LaundryIncidentModal';
import { LaundryQcAndWeightModal } from '../components/laundry/LaundryQcAndWeightModal';
import { LaundryLostAndFoundDrawer } from '../components/laundry/LaundryLostAndFoundDrawer';
import { LaundryTagScannerModal } from '../components/laundry/LaundryTagScannerModal';
import { LaundryItemTrackingModal } from '../components/laundry/LaundryItemTrackingModal';
import { NotificationAutomationModal } from '../components/laundry/NotificationAutomationModal';
import { WhatsAppSendPreviewModal, FloatingToast } from '../components/ui';

interface LaundryQueueViewProps {
  activeOutlet: Outlet | null;
}

const PIPELINE_COLUMNS = [
  { key: 'RECEIVED', label: '1. Diterima (Drop-off)', color: 'border-slate-300 bg-slate-50 text-slate-800' },
  { key: 'WASHING_DRYING', label: '2. Cuci & Kering', color: 'border-blue-300 bg-blue-50 text-blue-900' },
  { key: 'IRONING_PACKING', label: '3. Setrika & Packing', color: 'border-indigo-300 bg-indigo-50 text-indigo-900' },
  { key: 'READY_FOR_PICKUP', label: '4. Siap Ambil (Di Rak)', color: 'border-emerald-300 bg-emerald-50 text-emerald-900' },
  { key: 'COMPLETED', label: '5. Selesai (Diambil)', color: 'border-slate-200 bg-slate-100 text-slate-600' },
] as const;

export const LaundryQueueView: React.FC<LaundryQueueViewProps> = ({ activeOutlet }) => {
  const dialog = useDialog();
  const currentUser = authStorage.getUser();
  const canAccessAutomation = ['OWNER', 'ADMIN', 'SUPERVISOR'].includes(currentUser?.role || '');
  const [automationModalOpen, setAutomationModalOpen] = useState(false);

  const [orders, setOrders] = useState<LaundryQueueOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [actionMenuOrder, setActionMenuOrder] = useState<LaundryQueueOrder | null>(null);
  const [slaFilter, setSlaFilter] = useState<'ALL' | 'DUE_TODAY' | 'OVERDUE'>('ALL');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [racks, setRacks] = useState<LaundryRack[]>([]);
  const [mobileActiveStage, setMobileActiveStage] = useState<string>('RECEIVED');

  // State Modal Struk Thermal
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [selectedOrderForReceipt, setSelectedOrderForReceipt] = useState<LaundryQueueOrder | null>(null);

  // State Modal Penempatan Rak
  const [rackAssignModalOpen, setRackAssignModalOpen] = useState(false);
  const [targetOrderForRack, setTargetOrderForRack] = useState<LaundryQueueOrder | null>(null);
  const [chosenRackCode, setChosenRackCode] = useState('');
  const [rackPackageCount, setRackPackageCount] = useState<number>(1);
  const [rackPackageNotes, setRackPackageNotes] = useState<string>('');
  const [assigningRack, setAssigningRack] = useState(false);

  // State Modal Penyerahan Cucian (Handover & Pelunasan)
  const [handoverModalOpen, setHandoverModalOpen] = useState(false);
  const [targetOrderForHandover, setTargetOrderForHandover] = useState<LaundryQueueOrder | null>(null);
  const [handoverPayMethod, setHandoverPayMethod] = useState<'CASH' | 'QRIS' | 'TRANSFER'>('CASH');
  const [pickedUpByName, setPickedUpByName] = useState('');
  const [handoverPackageConfirmed, setHandoverPackageConfirmed] = useState<boolean>(false);
  const [processingHandover, setProcessingHandover] = useState(false);

  // State Notifikasi Toast WhatsApp Manual (wa.me) & Modal Pratinjau WA
  const [waToast, setWaToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [waPreviewData, setWaPreviewData] = useState<{
    senderName: string;
    recipientName?: string;
    phone?: string | null;
    message: string;
    invoiceNumber: string;
  } | null>(null);

  // State Modal Tracking 11 Tahapan Produksi & QC
  const [stageTrackerModalOpen, setStageTrackerModalOpen] = useState(false);
  const [selectedOrderForTracker, setSelectedOrderForTracker] = useState<LaundryQueueOrder | null>(null);

  // State Modal Sortir & QC Rincian Helai
  const [sortingModalOpen, setSortingModalOpen] = useState(false);
  const [selectedOrderForSorting, setSelectedOrderForSorting] = useState<LaundryQueueOrder | null>(null);

  // State Modal Klaim Garansi Cuci Ulang (Rewash Rp 0)
  const [rewashModalOpen, setRewashModalOpen] = useState(false);
  const [selectedOrderForRewash, setSelectedOrderForRewash] = useState<LaundryQueueOrder | null>(null);

  // State Modal Lapor Insiden Pakaian Rusak / Hilang
  const [incidentModalOpen, setIncidentModalOpen] = useState(false);
  const [selectedOrderForIncident, setSelectedOrderForIncident] = useState<LaundryQueueOrder | null>(null);

  // State Modal Void Order Laundry Pra-Produksi (Wajib PIN Khusus Void)
  const LAUNDRY_VOID_REASONS = [
    'Salah Input Layanan / Berat',
    'Pelanggan Batal Drop-off',
    'Duplikat Transaksi',
    'Salah Pilih Pelanggan / Metode Bayar',
    'Lainnya',
  ];
  const [voidModalOrder, setVoidModalOrder] = useState<LaundryQueueOrder | null>(null);
  const [voidReasonOption, setVoidReasonOption] = useState<string>('Salah Input Layanan / Berat');
  const [voidCustomReason, setVoidCustomReason] = useState('');
  const [voidNotes, setVoidNotes] = useState('');
  const [voidPin, setVoidPin] = useState('');
  const [voidSubmitting, setVoidSubmitting] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);

  const canVoidOrder = (item: LaundryQueueOrder): boolean => {
    return (
      item.status === 'RECEIVED' &&
      (!item.currentStage || item.currentStage === 'DROP_OFF') &&
      !item.isSorted &&
      (!item.transferStatus || item.transferStatus === 'AT_OUTLET')
    );
  };

  const handleOpenVoidModal = (item: LaundryQueueOrder) => {
    setVoidModalOrder(item);
    setVoidReasonOption('Salah Input Layanan / Berat');
    setVoidCustomReason('');
    setVoidNotes('');
    setVoidPin('');
    setVoidError(null);
  };

  const handleConfirmVoidLaundryOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidModalOrder || voidSubmitting) return;
    setVoidError(null);

    const finalReason = voidReasonOption === 'Lainnya' ? voidCustomReason.trim() : voidReasonOption;
    if (finalReason.length < 3) {
      setVoidError('Alasan pembatalan (void) wajib diisi minimal 3 karakter.');
      return;
    }
    if (!/^\d{6}$/.test(voidPin.trim())) {
      setVoidError('PIN Khusus Otorisasi Void wajib berupa 6 digit angka.');
      return;
    }

    setVoidSubmitting(true);
    try {
      const targetOrderId = voidModalOrder.orderId || voidModalOrder.id;
      const res = await api.voidLaundryOrder(targetOrderId, {
        reason: finalReason,
        notes: voidNotes.trim() || undefined,
        pin: voidPin.trim(),
      });

      if (res.status === 'success') {
        dialog.toast(`Nota ${voidModalOrder.invoiceNumber} berhasil di-void.`, 'success');
        setVoidModalOrder(null);
        await fetchOrders();
      } else {
        setVoidError(res.message || 'Gagal membatalkan (void) nota laundry.');
      }
    } catch (err: any) {
      setVoidError(err?.message || 'Terjadi gangguan jaringan saat memproses void.');
    } finally {
      setVoidSubmitting(false);
    }
  };

  // State Modal QC Checklist & Berat Final (Core Phase 1)
  const [qcModalOpen, setQcModalOpen] = useState(false);
  const [selectedOrderForQc, setSelectedOrderForQc] = useState<LaundryQueueOrder | null>(null);

  // State Drawer Lost & Found (Core Phase 1)
  const [lostAndFoundOpen, setLostAndFoundOpen] = useState(false);

  // State Core Phase 2 (Item Tracking & Scan)
  const [tagScannerOpen, setTagScannerOpen] = useState(false);
  const [itemTrackingModalOpen, setItemTrackingModalOpen] = useState(false);
  const [selectedOrderForTracking, setSelectedOrderForTracking] = useState<{
    id: string;
    invoiceNumber: string;
    customerName?: string;
  } | null>(null);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const res = await api.getLaundryOrders(activeOutlet?.id);
      if (res.status === 'success' && Array.isArray(res.data)) {
        setOrders(res.data);
      }
    } catch {
      // Abaikan jika offline
    } finally {
      setLoading(false);
    }
  };

  const fetchRacks = async () => {
    try {
      const rackRes = await api.getLaundryRacks(activeOutlet?.id);
      if (rackRes.status === 'success' && Array.isArray(rackRes.data)) {
        setRacks(rackRes.data);
      }
    } catch {
      // Abaikan
    }
  };

  useEffect(() => {
    fetchOrders();
    fetchRacks();

    const handleOrderCreated = () => {
      fetchOrders();
    };
    window.addEventListener('wellpos:laundry_order_created', handleOrderCreated);
    return () => {
      window.removeEventListener('wellpos:laundry_order_created', handleOrderCreated);
    };
  }, [activeOutlet?.id]);

  const handleAdvanceStatus = async (order: LaundryQueueOrder) => {
    const nextStatusMap: Record<string, string> = {
      RECEIVED: 'WASHING_DRYING',
      WASHING_DRYING: 'IRONING_PACKING',
      IRONING_PACKING: 'READY_FOR_PICKUP',
      READY_FOR_PICKUP: 'COMPLETED',
      COMPLETED: 'COMPLETED',
    };

    const nextStatus = nextStatusMap[order.status];
    if (!nextStatus || nextStatus === order.status) return;

    // Jika beralih ke READY_FOR_PICKUP, minta alokasi rak
    if (nextStatus === 'READY_FOR_PICKUP') {
      setTargetOrderForRack(order);
      setChosenRackCode(order.rackCode || racks[0]?.code || 'RAK-A1');
      setRackPackageCount(Math.max(1, Number(order.packageCount || 1)));
      setRackPackageNotes(order.packageNotes || '');
      setRackAssignModalOpen(true);
      return;
    }

    // Jika beralih ke COMPLETED (penyerahan ke pelanggan)
    if (nextStatus === 'COMPLETED') {
      setTargetOrderForHandover(order);
      setPickedUpByName(order.customerName);
      setHandoverPackageConfirmed(false);
      setHandoverModalOpen(true);
      return;
    }

    try {
      await api.updateLaundryOrderStatus(order.orderId, {
        status: nextStatus,
      });
      fetchOrders();
    } catch {
      dialog.toast('Gagal memperbarui status pengerjaan cucian', 'error');
    }
  };

  const handleConfirmRackAssignment = async () => {
    if (!targetOrderForRack) return;
    try {
      setAssigningRack(true);
      await api.updateLaundryOrderStatus(targetOrderForRack.orderId, {
        status: 'READY_FOR_PICKUP',
        rackCode: chosenRackCode.trim() || undefined,
        packageCount: Math.max(1, Number(rackPackageCount || 1)),
        packageNotes: rackPackageNotes.trim() || null,
      });
      setRackAssignModalOpen(false);
      setTargetOrderForRack(null);
      fetchOrders();
      setWaToast({
        message: 'Status Siap Ambil & nomor rak tersimpan! Klik "Kirim WA Siap Ambil" untuk memberi tahu pelanggan.',
        type: 'success',
      });
    } catch {
      dialog.toast('Gagal menetapkan nomor rak simpan', 'error');
    } finally {
      setAssigningRack(false);
    }
  };

  const handleConfirmHandover = async () => {
    if (!targetOrderForHandover) return;
    try {
      setProcessingHandover(true);
      await api.updateLaundryOrderStatus(targetOrderForHandover.orderId, {
        status: 'COMPLETED',
        pickedUpBy: pickedUpByName.trim() || targetOrderForHandover.customerName,
        paymentMethod: handoverPayMethod,
      });
      setHandoverModalOpen(false);
      setTargetOrderForHandover(null);
      fetchOrders();
      setWaToast({
        message: 'Cucian berhasil diserahkan kepada pelanggan!',
        type: 'success',
      });
    } catch {
      dialog.toast('Gagal menyelesaikan penyerahan pakaian', 'error');
    } finally {
      setProcessingHandover(false);
    }
  };

  const handleSendWhatsAppReady = (order: LaundryQueueOrder) => {
    const outletName = activeOutlet?.name || 'Well POS Laundry';
    const totalAmount = Number(order.grandTotal || 0);
    const paidAmount = Number(order.paidAmount || 0);
    const remaining = Math.max(0, totalAmount - paidAmount);
    const isPaid = order.paymentStatus === 'PAID' || remaining <= 0;
    const trackingUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/track/${encodeURIComponent(order.invoiceNumber)}`
        : `https://wellpos.id/track/${encodeURIComponent(order.invoiceNumber)}`;

    const message = [
      `Halo Kak *${order.customerName || 'Pelanggan'}*,`,
      `Cucian Anda di *${outletName}* sudah selesai dan *SIAP DIAMBIL* ✨`,
      ``,
      `• No. Nota: *${order.invoiceNumber}*`,
      ...(order.rackCode ? [`• Lokasi Rak: *${order.rackCode}*`] : []),
      ...((order.packageCount || 1) > 1 ? [`• Jumlah Kemasan: *${order.packageCount} Bungkusan*`] : []),
      `• Status Pembayaran: *${isPaid ? 'LUNAS' : `BELUM LUNAS (Sisa: Rp ${remaining.toLocaleString('id-ID')})`}*`,
      ``,
      `🔍 Pantau detail nota di:`,
      trackingUrl,
      ``,
      `Terima kasih telah menggunakan layanan *${outletName}*!`,
    ].join('\n');

    setWaPreviewData({
      senderName: outletName,
      recipientName: order.customerName || 'Pelanggan',
      phone: order.customerPhone,
      message,
      invoiceNumber: order.invoiceNumber,
    });
  };

  // Evaluasi Status SLA Pesanan
  const getSlaStatus = (order: LaundryQueueOrder): 'OVERDUE' | 'DUE_TODAY' | 'NORMAL' => {
    if (!order.estimatedReadyAt || order.status === 'COMPLETED') return 'NORMAL';
    const now = new Date();
    const est = new Date(order.estimatedReadyAt);
    if (est.getTime() < now.getTime()) return 'OVERDUE';
    if (
      est.getDate() === now.getDate() &&
      est.getMonth() === now.getMonth() &&
      est.getFullYear() === now.getFullYear()
    ) {
      return 'DUE_TODAY';
    }
    return 'NORMAL';
  };

  const slaStats = useMemo(() => {
    let dueTodayCount = 0;
    let overdueCount = 0;
    orders.forEach((o) => {
      if (o.status === 'COMPLETED') return;
      const sla = getSlaStatus(o);
      if (sla === 'OVERDUE') overdueCount++;
      else if (sla === 'DUE_TODAY') dueTodayCount++;
    });
    return { dueTodayCount, overdueCount };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((item) => {
      if (slaFilter !== 'ALL') {
        const sla = getSlaStatus(item);
        if (slaFilter === 'OVERDUE' && sla !== 'OVERDUE') return false;
        if (slaFilter === 'DUE_TODAY' && sla !== 'DUE_TODAY') return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      return (
        item.invoiceNumber.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        (item.customerPhone && item.customerPhone.includes(q)) ||
        (item.rackCode && item.rackCode.toLowerCase().includes(q))
      );
    });
  }, [orders, slaFilter, searchQuery]);

  return (
    <div className="space-y-5 pb-28 sm:pb-16 font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-xs">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1 min-w-0 flex-wrap">
            <div className="w-8 h-8 rounded-xl bg-blue-900 text-white flex items-center justify-center font-bold shrink-0 shadow-sm">
              <Layers className="w-4 h-4 shrink-0" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-blue-950 tracking-tight">
              Antrian &amp; Status Pengerjaan Cucian
            </h2>
            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-blue-50 text-blue-900 border border-blue-200 shrink-0">
              {activeOutlet?.name || 'Toko Aktif'}
            </span>
          </div>
          <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
            Pantau pergerakan cucian mulai dari penimbangan drop-off kasir, proses mesin cuci, meja setrika, hingga penempatan nomor rak pengambilan.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full xl:w-auto shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              searchInputRef.current?.focus();
            }}
            className="flex items-center gap-1.5 w-full sm:w-auto"
          >
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Masukkan No. Nota / Order ID, nama, HP, atau rak..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-900 focus:ring-2 focus:ring-blue-900/10 rounded-xl text-[13px] sm:text-sm font-medium outline-none transition-all"
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors shrink-0 cursor-pointer active:scale-95 whitespace-nowrap"
              title="Cari Order ID / Pelanggan Lintas Tahap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Cari</span>
            </button>
          </form>

          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-900 hover:bg-blue-800 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors shrink-0 cursor-pointer active:scale-95 whitespace-nowrap"
            title="Pindai QR/Barcode Struk Nota Induk"
          >
            <QrCode className="w-4 h-4 text-blue-200" />
            <span>Scan Nota</span>
          </button>

          {/* Core Phase 2: Scan Tag Pakaian */}
          <button
            type="button"
            onClick={() => setTagScannerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 font-extrabold text-xs rounded-xl shadow-xs transition-colors shrink-0 cursor-pointer active:scale-95 whitespace-nowrap"
            title="Pindai QR/Barcode Label Tag per Potong Pakaian via Kamera / Scanner USB"
          >
            <Tag className="w-4 h-4 text-sky-700" />
            <span>Scan Tag Pakaian</span>
          </button>

          <button
            type="button"
            onClick={() => setLostAndFoundOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200 font-bold text-xs rounded-xl shadow-xs transition-colors shrink-0 cursor-pointer whitespace-nowrap"
            title="Inventaris Barang Temuan di Saku & Pakaian Tak Bertuan (Lost & Found)"
          >
            <PackageSearch className="w-4 h-4 text-purple-700" />
            <span>Lost &amp; Found</span>
          </button>

          {/* Core Phase 3: Otomasi Notifikasi */}
          {canAccessAutomation && (
            <button
              type="button"
              onClick={() => setAutomationModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-bold text-xs rounded-xl shadow-xs transition-colors shrink-0 cursor-pointer whitespace-nowrap"
              title="Atur Aturan Otomasi & Template Notifikasi Pelanggan"
            >
              <Bell className="w-4 h-4 text-amber-600" />
              <span>Otomasi Notifikasi</span>
            </button>
          )}
        </div>
      </div>

      {/* SLA Instant Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none flex-nowrap pb-1">
        <span className="text-xs font-bold text-slate-500 flex items-center gap-1 shrink-0">
          <Clock className="w-3.5 h-3.5" />
          <span>Filter SLA:</span>
        </span>

        <button
          type="button"
          onClick={() => setSlaFilter('ALL')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            slaFilter === 'ALL'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <span>Semua Status</span>
          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/10">
            {orders.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSlaFilter('DUE_TODAY')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            slaFilter === 'DUE_TODAY'
              ? 'bg-amber-500 text-white shadow-xs'
              : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
          }`}
        >
          <Clock className="w-3 h-3" />
          <span>Jatuh Tempo Hari Ini</span>
          <span
            className={`text-[10px] font-mono font-black px-1.5 py-0.2 rounded-full ${
              slaFilter === 'DUE_TODAY' ? 'bg-black/20 text-white' : 'bg-amber-200 text-amber-900'
            }`}
          >
            {slaStats.dueTodayCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSlaFilter('OVERDUE')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            slaFilter === 'OVERDUE'
              ? 'bg-rose-600 text-white shadow-xs'
              : 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-200'
          }`}
        >
          <AlertOctagon className="w-3 h-3" />
          <span>Terlambat (Overdue SLA)</span>
          <span
            className={`text-[10px] font-mono font-black px-1.5 py-0.2 rounded-full ${
              slaFilter === 'OVERDUE' ? 'bg-black/20 text-white' : 'bg-rose-200 text-rose-900'
            }`}
          >
            {slaStats.overdueCount}
          </span>
        </button>
      </div>

      {/* Mobile Stage Selector Pill Tabs (< md) */}
      <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none flex-nowrap">
        {PIPELINE_COLUMNS.map((col) => {
          const count = filteredOrders.filter((i) => i.status === col.key).length;
          const isActive = mobileActiveStage === col.key;
          return (
            <button
              key={col.key}
              type="button"
              onClick={() => setMobileActiveStage(col.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                isActive
                  ? 'bg-blue-900 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <span>{col.label.replace(/^\d+\.\s*/, '')}</span>
              <span
                className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Info Banner Hasil Pencarian Lintas-Tahap */}
      {searchQuery.trim().length > 0 && !loading && (
        <div className="bg-blue-50/80 border border-blue-200 rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
          <span className="text-blue-950 font-semibold">
            Menampilkan <strong>{filteredOrders.length}</strong> hasil pencarian lintas tahap untuk{' '}
            <span className="font-mono font-bold">&ldquo;{searchQuery.trim()}&rdquo;</span>
          </span>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="text-blue-900 hover:text-blue-700 font-extrabold underline underline-offset-2 shrink-0 cursor-pointer"
          >
            Reset
          </button>
        </div>
      )}

      {/* Kanban Pipeline Board */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs font-semibold animate-pulse">
          Memuat antrean cucian aktif...
        </div>
      ) : searchQuery.trim().length > 0 && filteredOrders.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
          <Search className="w-8 h-8 text-slate-300 mx-auto" />
          <div>
            <p className="text-sm font-extrabold text-slate-800">
              Nota atau cucian tidak ditemukan di semua tahap
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Tidak ada hasil cocok untuk &ldquo;{searchQuery.trim()}&rdquo;. Periksa kembali nomor nota, nama pelanggan, nomor HP, atau kode rak.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
          >
            <span>Tampilkan Semua Antrean</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-col md:flex-row md:overflow-x-auto md:snap-x 2xl:grid 2xl:grid-cols-5 gap-3.5 items-start pb-3 2xl:pb-0 2xl:overflow-visible w-full">
          {PIPELINE_COLUMNS.map((col) => {
            const colItems = filteredOrders.filter((i) => i.status === col.key);
            const isSearching = searchQuery.trim().length > 0;
            const mobileVisibilityClass = isSearching
              ? colItems.length > 0
                ? 'flex'
                : 'hidden md:flex'
              : mobileActiveStage === col.key
              ? 'flex'
              : 'hidden md:flex';

            return (
              <div
                key={col.key}
                className={`bg-slate-50/80 rounded-2xl border border-slate-200 p-3 flex flex-col min-h-[440px] w-full md:w-auto md:min-w-[270px] xl:min-w-[250px] md:snap-start flex-1 ${mobileVisibilityClass}`}
              >
                {/* Column Header */}
                <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-200">
                  <span className="text-xs font-extrabold text-slate-800">{col.label}</span>
                  <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 shadow-2xs">
                    {colItems.length}
                  </span>
                </div>

                {/* Cards list */}
                <div className="space-y-2.5 flex-1 overflow-y-auto">
                  {colItems.length === 0 ? (
                    <div className="py-12 text-center text-slate-400 text-xs">
                      <span>Tidak ada antrean</span>
                    </div>
                  ) : (
                    colItems.map((item) => {
                      const isPaid = item.paymentStatus === 'PAID';
                      const isPartial = item.paymentStatus === 'PARTIALLY_PAID';
                      const slaStatus = getSlaStatus(item);

                      return (
                        <div
                          key={item.id}
                          className={`bg-white rounded-2xl border p-3.5 shadow-xs space-y-2 hover:border-blue-300 transition-all text-xs ${
                            slaStatus === 'OVERDUE'
                              ? 'border-rose-300 ring-1 ring-rose-200'
                              : slaStatus === 'DUE_TODAY'
                              ? 'border-amber-300'
                              : 'border-slate-200'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono font-bold text-blue-950 text-[11px]">
                                {item.invoiceNumber}
                              </span>
                              {item.isDepositCustomer ? (
                                <span
                                  className="inline-flex items-center gap-1 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200"
                                  title="Pelanggan memiliki / membayar dengan Saldo Deposit atau Kuota Kiloan"
                                >
                                  <Wallet className="w-2.5 h-2.5 shrink-0" />
                                  <span>{item.depositLabel || 'DEPOSIT'}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                  REGULER
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap justify-end">
                              {Boolean(item.defectNotes && item.defectNotes.includes('[REWASH/GARANSI:')) && (
                                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-600 text-white border border-rose-700 flex items-center gap-1 shadow-2xs">
                                  <RotateCcw className="w-2.5 h-2.5" />
                                  <span>GARANSI / REWASH</span>
                                </span>
                              )}

                              {Boolean(item.hasOpenIncident || (item.incidentCount && item.incidentCount > 0)) && (
                                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-1 shadow-2xs">
                                  <ShieldAlert className="w-2.5 h-2.5 text-rose-600" />
                                  <span>Insiden ({item.incidentCount || 1})</span>
                                </span>
                              )}

                              {slaStatus === 'OVERDUE' ? (
                                <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-0.5">
                                  <AlertOctagon className="w-2.5 h-2.5 text-rose-600" />
                                  <span>Terlambat</span>
                                </span>
                              ) : slaStatus === 'DUE_TODAY' ? (
                                <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-0.5">
                                  <Clock className="w-2.5 h-2.5 text-amber-600" />
                                  <span>Hari Ini</span>
                                </span>
                              ) : null}

                              <span
                                className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded border ${
                                  isPaid
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : isPartial
                                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                                    : 'bg-rose-50 text-rose-800 border-rose-200'
                                }`}
                              >
                                {isPaid ? 'LUNAS' : isPartial ? 'DP' : 'BELUM BAYAR'}
                              </span>

                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedOrderForReceipt(item);
                                  setReceiptModalOpen(true);
                                }}
                                className="text-slate-400 hover:text-blue-900 transition-colors p-1 cursor-pointer"
                                title="Cetak Struk Thermal"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div>
                            <p className="font-extrabold text-slate-900 leading-tight">{item.customerName}</p>
                            {item.customerPhone && (
                              <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                                <Phone className="w-2.5 h-2.5" />
                                {item.customerPhone}
                              </p>
                            )}
                          </div>

                          <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-slate-600 truncate max-w-[140px]" title={item.serviceSummary || item.serviceName}>
                              {item.serviceSummary || item.serviceName}
                            </span>
                            <span className="font-bold text-blue-950 shrink-0">
                              {item.totalWeightKg ? `${item.totalWeightKg} Kg` : `${item.totalPieces} Pcs`}
                            </span>
                          </div>

                          {/* Indikator Ringkas Tahapan & Status */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrderForTracker(item);
                              setStageTrackerModalOpen(true);
                            }}
                            className="w-full text-left px-2 py-1 rounded-lg bg-blue-50/80 hover:bg-blue-100/80 border border-blue-200/80 text-blue-950 text-[10px] font-bold flex items-center justify-between transition-colors cursor-pointer"
                            title="Klik untuk membuka alur 11 tahapan & check-in operator"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                              <span className="truncate">
                                {LAUNDRY_11_STAGES.find((s) => s.key === item.currentStage)?.label || item.currentStage || '1. Drop-off'}
                              </span>
                            </div>
                            <span className="text-[9px] text-blue-700 font-extrabold uppercase shrink-0">Tahapan</span>
                          </button>

                          {(item.isSorted ||
                            item.rackCode ||
                            (item as any).qcStatus ||
                            (item as any).finalWeightKg != null ||
                            (item.transferStatus && item.transferStatus !== 'AT_OUTLET')) && (
                            <div className="flex items-center gap-1 flex-wrap">
                              {item.isSorted && (
                                <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  ✓ Sortir ({item.garmentCounts ? Object.values(item.garmentCounts).reduce((a: any, b: any) => Number(a) + Number(b), 0) : item.totalPieces} Pcs)
                                </span>
                              )}
                              {item.rackCode && (
                                <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-emerald-50 text-emerald-900 border border-emerald-200 inline-flex items-center gap-1">
                                  <Archive className="w-2.5 h-2.5 text-emerald-700" />
                                  <span>Rak {item.rackCode}</span>
                                </span>
                              )}
                              {(item.packageCount || 1) > 1 && (
                                <span
                                  title={item.packageNotes || ''}
                                  className="px-1.5 py-0.5 rounded text-[9.5px] font-black bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1"
                                >
                                  <span>📦 {item.packageCount} Bungkusan</span>
                                </span>
                              )}
                              {(item as any).qcStatus === 'PASSED' && (
                                <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  ✓ QC Lolos
                                </span>
                              )}
                              {(item as any).qcStatus === 'REWASH_REQUIRED' && (
                                <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                  Perlu Rewash
                                </span>
                              )}
                              {(item as any).finalWeightKg != null && (
                                <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                  Akhir: {(item as any).finalWeightKg} kg
                                </span>
                              )}
                              {item.transferStatus && item.transferStatus !== 'AT_OUTLET' && (
                                <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-purple-50 text-purple-900 border border-purple-200 inline-flex items-center gap-1">
                                  <Truck className="w-2.5 h-2.5 text-purple-700" />
                                  <span>
                                    {item.transferStatus === 'IN_TRANSIT_TO_WORKSHOP'
                                      ? 'OTW Workshop'
                                      : item.transferStatus === 'AT_WORKSHOP'
                                      ? 'Di Workshop'
                                      : item.transferStatus === 'IN_TRANSIT_TO_OUTLET'
                                      ? 'OTW Balik'
                                      : item.transferStatus}
                                  </span>
                                </span>
                              )}
                            </div>
                          )}

                          <div className="pt-1 flex items-center justify-between text-[10px] text-slate-400">
                            <span>Aroma: {item.perfumeVariant}</span>
                            <span className="font-bold text-slate-700">Rp {item.grandTotal.toLocaleString('id-ID')}</span>
                          </div>

                          {/* Baris Aksi Ringkas: 1 Tombol Utama + 1 Tombol Unik "Aksi" */}
                          <div className="flex items-center gap-2 pt-1.5">
                            {item.status !== 'COMPLETED' && (
                              <button
                                type="button"
                                onClick={() => handleAdvanceStatus(item)}
                                className="flex-1 min-h-[42px] sm:min-h-[34px] py-1.5 px-2.5 bg-blue-900 hover:bg-blue-800 text-white font-extrabold rounded-xl text-xs sm:text-[11px] flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95"
                              >
                                <span className="truncate">
                                  {item.status === 'IRONING_PACKING'
                                    ? 'Masukkan ke Rak'
                                    : item.status === 'READY_FOR_PICKUP'
                                    ? 'Serahkan'
                                    : 'Lanjut Tahap'}
                                </span>
                                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setActionMenuOrder(item)}
                              className={`${
                                item.status === 'COMPLETED' ? 'w-full' : 'shrink-0'
                              } min-h-[42px] sm:min-h-[34px] px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl font-bold text-xs sm:text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer active:scale-95`}
                              title="Buka menu aksi lanjutan untuk nota ini"
                            >
                              <MoreHorizontal className="w-4 h-4 text-slate-600 shrink-0" />
                              <span>Aksi</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Action Menu Bottom Sheet / Compact Modal */}
      {actionMenuOrder && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4 animate-fadeIn"
          onClick={() => setActionMenuOrder(null)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 max-h-[92dvh] sm:max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Sheet */}
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-extrabold text-sm text-blue-950">
                    {actionMenuOrder.invoiceNumber}
                  </span>
                  {actionMenuOrder.isDepositCustomer ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                      <Wallet className="w-3 h-3" />
                      <span>{actionMenuOrder.depositLabel || 'DEPOSIT'}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-600 border border-slate-300/70">
                      REGULER
                    </span>
                  )}
                </div>
                <p className="text-xs font-semibold text-slate-600 truncate mt-0.5">
                  {actionMenuOrder.customerName}
                  {actionMenuOrder.customerPhone ? ` • ${actionMenuOrder.customerPhone}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionMenuOrder(null)}
                aria-label="Tutup menu aksi"
                className="p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Daftar Aksi Sekunder */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-4 space-y-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {/* 1. Tracking 11 Tahapan & Operator */}
              <button
                type="button"
                onClick={() => {
                  const target = actionMenuOrder;
                  setActionMenuOrder(null);
                  setSelectedOrderForTracker(target);
                  setStageTrackerModalOpen(true);
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-blue-50/70 hover:bg-blue-100/80 border border-blue-200 text-blue-950 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Layers className="w-4 h-4 text-blue-800 shrink-0" />
                  <span>Tracking 11 Tahapan &amp; Operator</span>
                </span>
                <ChevronRight className="w-4 h-4 text-blue-600 shrink-0" />
              </button>

              {/* 2. Sortir & QC Helai */}
              <button
                type="button"
                onClick={() => {
                  const target = actionMenuOrder;
                  setActionMenuOrder(null);
                  setSelectedOrderForSorting(target);
                  setSortingModalOpen(true);
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white hover:bg-amber-50 border border-slate-200 hover:border-amber-200 text-slate-800 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Scale className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Sortir &amp; QC Helai</span>
                </span>
                {actionMenuOrder.isSorted ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Selesai
                  </span>
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </button>

              {/* 3. QC Checklist & Berat Final */}
              <button
                type="button"
                onClick={() => {
                  const target = actionMenuOrder;
                  setActionMenuOrder(null);
                  setSelectedOrderForQc(target);
                  setQcModalOpen(true);
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-200 text-slate-800 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" />
                  <span>QC Checklist &amp; Berat Final</span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {/* 4. Item & Tag Pakaian */}
              <button
                type="button"
                onClick={() => {
                  const target = actionMenuOrder;
                  setActionMenuOrder(null);
                  setSelectedOrderForTracking({
                    id: target.orderId,
                    invoiceNumber: target.invoiceNumber,
                    customerName: target.customerName,
                  });
                  setItemTrackingModalOpen(true);
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-200 text-slate-800 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Tag className="w-4 h-4 text-sky-700 shrink-0" />
                  <span>Item &amp; Tag Pakaian</span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {/* 5. Cetak Struk & Tag Produksi */}
              <button
                type="button"
                onClick={() => {
                  const target = actionMenuOrder;
                  setActionMenuOrder(null);
                  setSelectedOrderForReceipt(target);
                  setReceiptModalOpen(true);
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Printer className="w-4 h-4 text-slate-700 shrink-0" />
                  <span>Cetak Struk &amp; Tag Produksi</span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {/* 6. Kirim WA Siap Ambil (Saat READY_FOR_PICKUP) */}
              {actionMenuOrder.status === 'READY_FOR_PICKUP' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = actionMenuOrder;
                    setActionMenuOrder(null);
                    handleSendWhatsAppReady(target);
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-xs font-extrabold flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Send className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Kirim WA Siap Ambil</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-emerald-600 shrink-0" />
                </button>
              )}

              {/* 7. Cuci Ulang (Garansi Rp 0) */}
              {(actionMenuOrder.status === 'READY_FOR_PICKUP' || actionMenuOrder.status === 'COMPLETED') && (
                <button
                  type="button"
                  onClick={() => {
                    const target = actionMenuOrder;
                    setActionMenuOrder(null);
                    setSelectedOrderForRewash(target);
                    setRewashModalOpen(true);
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-rose-50/70 hover:bg-rose-100 border border-rose-200 text-rose-900 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <RotateCcw className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Cuci Ulang (Garansi Rp 0)</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-rose-500 shrink-0" />
                </button>
              )}

              {/* 8. Lapor Insiden */}
              <button
                type="button"
                onClick={() => {
                  const target = actionMenuOrder;
                  setActionMenuOrder(null);
                  setSelectedOrderForIncident(target);
                  setIncidentModalOpen(true);
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-amber-50/60 hover:bg-amber-100/70 border border-amber-200 text-amber-950 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Lapor Insiden</span>
                </span>
                <ChevronRight className="w-4 h-4 text-amber-600 shrink-0" />
              </button>

              {/* 9. Void / Batalkan Nota (Hanya Pra-Produksi) */}
              {canVoidOrder(actionMenuOrder) && (
                <button
                  type="button"
                  onClick={() => {
                    const target = actionMenuOrder;
                    setActionMenuOrder(null);
                    handleOpenVoidModal(target);
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 text-xs font-extrabold flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Ban className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Void / Batalkan Nota</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-rose-600 shrink-0" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Cetak Struk Thermal */}
      {receiptModalOpen && selectedOrderForReceipt && (
        <LaundryReceiptModal
          isOpen={receiptModalOpen}
          onClose={() => {
            setReceiptModalOpen(false);
            setSelectedOrderForReceipt(null);
          }}
          order={selectedOrderForReceipt}
          outlet={activeOutlet}
        />
      )}

      {/* Modal Alokasi Rak Simpan saat cucian Siap Ambil */}
      {rackAssignModalOpen && targetOrderForRack && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
                <Archive className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Alokasikan ke Rak Penyimpanan</h3>
                <p className="text-xs text-slate-500">Nota {targetOrderForRack.invoiceNumber} — {targetOrderForRack.customerName}</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Pilih Kode Rak / Hanger
              </label>
              <div className="relative">
                <select
                  value={chosenRackCode}
                  onChange={(e) => setChosenRackCode(e.target.value)}
                  className="w-full px-3 py-2 pr-10 text-sm rounded-xl border border-slate-200 bg-white font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900 appearance-none"
                >
                  {racks.map((r) => (
                    <option key={r.id} value={r.code}>
                      {r.code} ({r.name}) — Slot: {r.currentCount || 0}/{r.capacity}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-amber-700" />
                  <span>Jumlah Pengemasan / Bungkusan</span>
                </label>
                <span className="text-[10px] font-bold text-amber-800">{rackPackageCount} koli</span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {[1, 2, 3, 4].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setRackPackageCount(num)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black border transition-all cursor-pointer ${
                      rackPackageCount === num
                        ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                        : 'bg-white text-slate-700 border-amber-200 hover:bg-amber-100/70'
                    }`}
                  >
                    {num}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={rackPackageCount}
                  onChange={(e) => setRackPackageCount(Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1)))}
                  className="w-18 px-2.5 py-1.5 text-xs rounded-lg border border-amber-300 bg-white font-mono font-bold text-center text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                  aria-label="Jumlah Pengemasan Custom"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                  Catatan Rincian Kemasan (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Contoh: 2 plastik kiloan + 1 hanger jas"
                  value={rackPackageNotes}
                  onChange={(e) => setRackPackageNotes(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-amber-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRackAssignModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={assigningRack}
                onClick={handleConfirmRackAssignment}
                className="px-5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs disabled:opacity-50"
              >
                {assigningRack ? 'Menyimpan...' : 'Simpan & Siap Ambil'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Penyerahan Cucian ke Pelanggan (Handover & Pelunasan) */}
      {handoverModalOpen && targetOrderForHandover && (() => {
        const remaining = Math.max(0, targetOrderForHandover.grandTotal - (targetOrderForHandover.paidAmount || 0));
        const needPayment = remaining > 0;
        const handoverPkgCount = Math.max(1, Number(targetOrderForHandover.packageCount || 1));
        const requiresPkgVerification = handoverPkgCount > 1;

        return (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4">
            <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 space-y-4 max-h-[92dvh] overflow-y-auto">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center font-bold">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Penyerahan Cucian ke Pelanggan</h3>
                  <p className="text-xs text-slate-500">
                    Nota {targetOrderForHandover.invoiceNumber}
                    {targetOrderForHandover.rackCode ? ` • Rak ${targetOrderForHandover.rackCode}` : ''}
                    {` • ${handoverPkgCount} Bungkusan`}
                  </p>
                </div>
              </div>

              {requiresPkgVerification && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border-2 border-amber-400 space-y-2.5 text-xs">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-black text-amber-950 uppercase tracking-tight">
                        PERHATIAN: Terdapat {handoverPkgCount} Pengemasan / Bungkusan
                      </p>
                      <p className="text-[11px] text-amber-900 font-semibold">
                        Lokasi Rak: <span className="font-mono font-black">{targetOrderForHandover.rackCode || '-'}</span>
                        {targetOrderForHandover.packageNotes ? ` • Rincian: ${targetOrderForHandover.packageNotes}` : ''}
                      </p>
                    </div>
                  </div>
                  <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={handoverPackageConfirmed}
                      onChange={(e) => setHandoverPackageConfirmed(e.target.checked)}
                      className="w-4 h-4 text-blue-900 rounded mt-0.5 cursor-pointer shrink-0"
                    />
                    <span className="text-[11px] font-bold text-slate-800 leading-snug">
                      Semua {handoverPkgCount} bungkusan sudah dicek lengkap &amp; siap diserahkan
                    </span>
                  </label>
                </div>
              )}

              {/* Status Tagihan */}
              {needPayment ? (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-rose-900 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" /> Ada Sisa Tagihan:
                    </span>
                    <span className="font-black text-sm text-rose-700">
                      Rp {remaining.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <p className="text-[11px] text-rose-800 leading-snug">
                    Pelanggan wajib melunasi sisa tagihan sebelum pakaian diserahkan.
                  </p>

                  <div className="pt-2 border-t border-rose-200/80">
                    <label className="block text-[11px] font-bold text-rose-900 mb-1">
                      Metode Pelunasan Kasir
                    </label>
                    <div className="relative">
                      <select
                        value={handoverPayMethod}
                        onChange={(e) => setHandoverPayMethod(e.target.value as any)}
                        className="w-full px-3 py-1.5 pr-10 text-xs rounded-xl border border-rose-300 bg-white text-slate-800 font-semibold focus:outline-none appearance-none"
                      >
                        <option value="CASH">Tunai (Cash)</option>
                        <option value="QRIS">QRIS Statis / Dinamis</option>
                        <option value="TRANSFER">Transfer Bank</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Tagihan sudah LUNAS sepenuhnya. Pakaian siap diserahkan.</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Penerima Pakaian
                </label>
                <input
                  type="text"
                  value={pickedUpByName}
                  onChange={(e) => setPickedUpByName(e.target.value)}
                  placeholder="Nama orang yang mengambil pakaian"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-900 font-medium"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setHandoverModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={processingHandover || (requiresPkgVerification && !handoverPackageConfirmed)}
                  onClick={handleConfirmHandover}
                  className="px-5 py-2 text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white rounded-xl shadow-xs disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
                >
                  {needPayment && <Coins className="w-3.5 h-3.5" />}
                  <span>{processingHandover ? 'Memproses...' : needPayment ? 'Lunasi & Serahkan' : 'Serahkan Pakaian'}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal 11 Tahapan Produksi & QC Riil */}
      <LaundryStageTrackerModal
        isOpen={stageTrackerModalOpen}
        onClose={() => setStageTrackerModalOpen(false)}
        order={selectedOrderForTracker}
        onStageUpdated={() => {
          fetchOrders();
        }}
      />

      {/* Modal Sortir & QC Rincian Helai + Cetak Slip */}
      <LaundrySortingModal
        isOpen={sortingModalOpen}
        onClose={() => setSortingModalOpen(false)}
        order={selectedOrderForSorting}
        onSaved={() => {
          fetchOrders();
        }}
      />

      {/* Modal Barcode Scanner Nota */}
      {scannerOpen && (
        <LaundryBarcodeScannerModal
          isOpen={scannerOpen}
          onClose={() => setScannerOpen(false)}
          orders={orders}
          onOrderFound={(order) => {
            setSearchQuery(order.invoiceNumber);
            setScannerOpen(false);
            setWaToast({
              message: `Nota ${order.invoiceNumber} (${order.customerName}) ditemukan!`,
              type: 'success',
            });
          }}
        />
      )}

      {/* Modal Klaim Garansi Cuci Ulang (Rewash Rp 0) */}
      {rewashModalOpen && selectedOrderForRewash && (
        <LaundryRewashModal
          isOpen={rewashModalOpen}
          onClose={() => {
            setRewashModalOpen(false);
            setSelectedOrderForRewash(null);
          }}
          order={selectedOrderForRewash}
          onSuccess={() => {
            fetchOrders();
            fetchRacks();
            setWaToast({
              message: `Garansi cuci ulang (Rewash Rp 0) untuk Nota ${selectedOrderForRewash.invoiceNumber} berhasil diaktifkan!`,
              type: 'success',
            });
          }}
        />
      )}

      {/* Modal Lapor Insiden Produksi */}
      {incidentModalOpen && selectedOrderForIncident && (
        <LaundryIncidentModal
          isOpen={incidentModalOpen}
          onClose={() => {
            setIncidentModalOpen(false);
            setSelectedOrderForIncident(null);
          }}
          order={selectedOrderForIncident}
          outletId={activeOutlet?.id || ''}
          onSuccess={() => {
            fetchOrders();
            setWaToast({
              message: 'Laporan insiden berhasil dicatat',
              type: 'success',
            });
          }}
        />
      )}

      {/* Modal QC Checklist Pasca-Cuci & Berat Final (Core Phase 1) */}
      {qcModalOpen && selectedOrderForQc && (
        <LaundryQcAndWeightModal
          isOpen={qcModalOpen}
          onClose={() => {
            setQcModalOpen(false);
            setSelectedOrderForQc(null);
          }}
          orderId={selectedOrderForQc.orderId}
          invoiceNumber={selectedOrderForQc.invoiceNumber}
          customerName={selectedOrderForQc.customerName}
          initialWeightKg={(selectedOrderForQc as any).initialWeightKg ?? selectedOrderForQc.totalWeightKg}
          finalWeightKg={(selectedOrderForQc as any).finalWeightKg}
          currentQcChecklist={(selectedOrderForQc as any).qcChecklist}
          currentQcStatus={(selectedOrderForQc as any).qcStatus}
          onSaved={() => fetchOrders()}
        />
      )}

      {/* Drawer Lost & Found (Core Phase 1) */}
      {activeOutlet && (
        <LaundryLostAndFoundDrawer
          isOpen={lostAndFoundOpen}
          onClose={() => setLostAndFoundOpen(false)}
          activeOutletId={activeOutlet.id}
          activeOutletName={activeOutlet.name}
        />
      )}

      {/* Modal Quick Tag Scanner (Core Phase 2) */}
      {tagScannerOpen && (
        <LaundryTagScannerModal
          isOpen={tagScannerOpen}
          onClose={() => setTagScannerOpen(false)}
          onStageChanged={() => fetchOrders()}
        />
      )}

      {/* Modal Item-Level Tracking (Core Phase 2) */}
      {itemTrackingModalOpen && selectedOrderForTracking && (
        <LaundryItemTrackingModal
          isOpen={itemTrackingModalOpen}
          onClose={() => {
            setItemTrackingModalOpen(false);
            setSelectedOrderForTracking(null);
          }}
          orderId={selectedOrderForTracking.id}
          invoiceNumber={selectedOrderForTracking.invoiceNumber}
          customerName={selectedOrderForTracking.customerName}
          onUpdated={() => fetchOrders()}
        />
      )}

      {/* Modal Otomasi Notifikasi (Core Phase 3) */}
      <NotificationAutomationModal
        isOpen={automationModalOpen}
        onClose={() => setAutomationModalOpen(false)}
        activeOutlet={activeOutlet}
      />

      {/* Modal Pratinjau Simulasi Kirim WhatsApp Siap Ambil */}
      <WhatsAppSendPreviewModal
        isOpen={Boolean(waPreviewData)}
        onClose={() => setWaPreviewData(null)}
        title="Pratinjau Pesan WA Siap Ambil"
        subtitle={waPreviewData ? `No. Nota ${waPreviewData.invoiceNumber}` : undefined}
        senderName={waPreviewData?.senderName || activeOutlet?.name || 'Well POS Laundry'}
        recipientName={waPreviewData?.recipientName}
        initialPhone={waPreviewData?.phone}
        initialMessage={waPreviewData?.message || ''}
        onSent={() => {
          setWaToast({ message: 'Membuka WhatsApp dengan pesan cucian Siap Ambil...', type: 'success' });
        }}
      />

      {/* Modal Konfirmasi Void Order Laundry Pra-Produksi */}
      {voidModalOrder && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
          onClick={() => !voidSubmitting && setVoidModalOrder(null)}
        >
          <div
            className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-rose-100 max-h-[92dvh] sm:max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal */}
            <div className="px-5 py-4 bg-rose-50/80 border-b border-rose-100 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <Ban className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-extrabold text-rose-950 truncate">
                    Void / Batalkan Nota Laundry
                  </h3>
                  <p className="text-[11px] text-rose-700 font-medium truncate">
                    Otorisasi PIN Khusus Void (Pra-Produksi)
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={voidSubmitting}
                onClick={() => setVoidModalOrder(null)}
                aria-label="Tutup modal void"
                className="p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmVoidLaundryOrder} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
                {/* Ringkasan Nota */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">No. Nota:</span>
                    <span className="font-mono font-extrabold text-slate-900">{voidModalOrder.invoiceNumber}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Pelanggan:</span>
                    <span className="font-bold text-slate-800">{voidModalOrder.customerName || 'Pelanggan'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Total / Pembayaran:</span>
                    <span className="font-extrabold text-rose-700">
                      Rp {Number(voidModalOrder.grandTotal || 0).toLocaleString('id-ID')} •{' '}
                      {voidModalOrder.paymentStatus === 'PAID'
                        ? 'LUNAS'
                        : voidModalOrder.paymentStatus === 'PARTIALLY_PAID'
                        ? 'DP'
                        : 'BELUM BAYAR'}
                    </span>
                  </div>
                </div>

                {/* Info Banner */}
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900 leading-relaxed">
                  <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    Void hanya berlaku sebelum cucian masuk produksi. Pembayaran tunai, deposit, atau kuota yang tercatat akan otomatis dikembalikan.
                  </span>
                </div>

                {/* Pilihan Cepat Alasan Void */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Alasan Pembatalan (Void) <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {LAUNDRY_VOID_REASONS.map((r) => {
                      const active = voidReasonOption === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setVoidReasonOption(r)}
                          className={`px-3 py-2 rounded-xl border text-left text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                            active
                              ? 'bg-rose-50 border-rose-300 text-rose-900'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span>{r}</span>
                          {active && <CheckCircle2 className="w-4 h-4 text-rose-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  {voidReasonOption === 'Lainnya' && (
                    <input
                      type="text"
                      value={voidCustomReason}
                      onChange={(e) => setVoidCustomReason(e.target.value)}
                      placeholder="Tuliskan alasan pembatalan nota..."
                      className="w-full mt-1.5 px-3.5 py-2 rounded-xl border border-rose-200 text-xs focus:border-rose-500 outline-none"
                    />
                  )}
                </div>

                {/* Catatan Opsional */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Catatan Tambahan (Opsional)</label>
                  <textarea
                    rows={2}
                    value={voidNotes}
                    onChange={(e) => setVoidNotes(e.target.value)}
                    placeholder="Keterangan tambahan untuk log audit..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:border-blue-900 outline-none resize-none"
                  />
                </div>

                {/* Input Wajib PIN Khusus Void */}
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <label className="block text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-rose-600" />
                    <span>PIN Khusus Otorisasi Void (6-Digit)</span>
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={voidPin}
                    onChange={(e) => setVoidPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    autoComplete="off"
                    className="w-full px-4 py-2.5 text-center font-mono text-base tracking-[0.35em] font-black border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:border-rose-600 focus:ring-2 focus:ring-rose-500/20 outline-none"
                  />
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Masukkan 6-digit PIN Khusus Void milik Owner/Admin/Supervisor (berbeda dari PIN Akses login).
                  </p>
                </div>

                {voidError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <span>{voidError}</span>
                  </div>
                )}
              </div>

              {/* Sticky Footer */}
              <div className="p-4 sm:px-5 bg-slate-50 border-t border-slate-200 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={voidSubmitting}
                  onClick={() => setVoidModalOrder(null)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={voidSubmitting || voidPin.trim().length !== 6}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                >
                  {voidSubmitting ? (
                    <span>Memproses Void...</span>
                  ) : (
                    <>
                      <Ban className="w-3.5 h-3.5" />
                      <span>Konfirmasi Void Nota</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Floating Feedback Toast WhatsApp Gateway */}
      <FloatingToast
        toast={waToast}
        onClose={() => setWaToast(null)}
        durationMs={3500}
      />
    </div>
  );
};
