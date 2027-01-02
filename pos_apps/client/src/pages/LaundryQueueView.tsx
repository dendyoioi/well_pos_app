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
  Eye,
  Sparkles,
  LayoutGrid,
  Columns3,
} from 'lucide-react';
import type { Outlet } from '../types/outlet';
import { api, authStorage, laundryCore3Api } from '../services/api';
import { useDialog } from '../context/DialogContext';
import type { LaundryQueueOrder, ProductionStageDefinition } from '../types/laundry';
import { DEFAULT_PRODUCTION_STAGES } from '../types/laundry';
import {
  normalizeLaundryStageKey,
  resolveOrderOperationalContext,
  evaluateLaundrySlaStatus,
  compareOrdersBySlaPriority,
} from '../utils/laundryStageHelper';
import { summarizeGarmentUnits } from '../utils/laundrySorting';
import { LaundryReceiptModal } from '../components/laundry/LaundryReceiptModal';
import { LaundryStageTrackerModal } from '../components/laundry/LaundryStageTrackerModal';
import { LaundryBarcodeScannerModal } from '../components/laundry/LaundryBarcodeScannerModal';
import { LaundryRewashModal } from '../components/laundry/LaundryRewashModal';
import { LaundryIncidentModal } from '../components/laundry/LaundryIncidentModal';
import { LaundryLostAndFoundDrawer } from '../components/laundry/LaundryLostAndFoundDrawer';
import { LaundryItemTrackingModal } from '../components/laundry/LaundryItemTrackingModal';
import { NotificationAutomationModal } from '../components/laundry/NotificationAutomationModal';
import { WhatsAppSendPreviewModal, FloatingToast } from '../components/ui';
import { BankTransferSelector } from '../components/laundry/BankTransferSelector';
import {
  getOutletBankTransferConfig,
  formatPaymentMethodLabel,
  type BankAccountSnapshot,
} from '../utils/paymentMethod';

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
  const [stages, setStages] = useState<ProductionStageDefinition[]>(DEFAULT_PRODUCTION_STAGES);
  const [readyWaTemplate, setReadyWaTemplate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [actionMenuOrder, setActionMenuOrder] = useState<LaundryQueueOrder | null>(null);
  const [slaFilter, setSlaFilter] = useState<'ALL' | 'DUE_TODAY' | 'OVERDUE'>('ALL');
  const [sortBy, setSortBy] = useState<'SLA_PRIORITY' | 'NEWEST'>('SLA_PRIORITY');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [mobileActiveStage, setMobileActiveStage] = useState<string>('RECEIVED');
  const [desktopViewMode, setDesktopViewMode] = useState<'BOARD' | 'GRID'>('BOARD');
  const [gridStageFilter, setGridStageFilter] = useState<string>('ALL');

  // State Modal Struk Thermal
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [selectedOrderForReceipt, setSelectedOrderForReceipt] = useState<LaundryQueueOrder | null>(null);
  const [receiptInitialTab, setReceiptInitialTab] = useState<'RECEIPT' | 'PRODUCTION_TAG'>('RECEIPT');

  // State Modal Penyerahan Cucian (Handover & Pelunasan)
  const [handoverModalOpen, setHandoverModalOpen] = useState(false);
  const [targetOrderForHandover, setTargetOrderForHandover] = useState<LaundryQueueOrder | null>(null);
  const [handoverPayMethod, setHandoverPayMethod] = useState<'CASH' | 'QRIS' | 'TRANSFER'>('CASH');
  const [handoverBankAccountId, setHandoverBankAccountId] = useState<string>('');
  const [handoverBankAccountSnapshot, setHandoverBankAccountSnapshot] = useState<BankAccountSnapshot | null>(null);
  const [handoverTransferRef, setHandoverTransferRef] = useState<string>('');
  const [pickedUpByName, setPickedUpByName] = useState('');
  const [handoverPackageConfirmed, setHandoverPackageConfirmed] = useState<boolean>(false);
  const [processingHandover, setProcessingHandover] = useState(false);

  const bankTransferConfig = useMemo(() => getOutletBankTransferConfig(activeOutlet), [activeOutlet]);
  const isTransferActive = bankTransferConfig ? bankTransferConfig.isActive !== false : true;
  const isQrisActive = activeOutlet?.paymentConfig?.qris ? activeOutlet.paymentConfig.qris.isActive !== false : true;

  // State Notifikasi Toast WhatsApp Manual (wa.me) & Modal Pratinjau WA
  const [waToast, setWaToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [waPreviewData, setWaPreviewData] = useState<{
    senderName: string;
    recipientName?: string;
    phone?: string | null;
    message: string;
    invoiceNumber: string;
  } | null>(null);

  // State Modal Tracking Tahapan Produksi & QC (Mode Read-Only)
  const [stageTrackerModalOpen, setStageTrackerModalOpen] = useState(false);
  const [selectedOrderForTracker, setSelectedOrderForTracker] = useState<LaundryQueueOrder | null>(null);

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
    const canonStage = normalizeLaundryStageKey(item.currentStage || 'DROP_OFF');
    return (
      item.status === 'RECEIVED' &&
      (!canonStage || ['DROP_OFF', 'LABEL', 'SORTIR'].includes(canonStage)) &&
      !item.isSorted &&
      !item.inProgressStageKey &&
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

  // State Drawer Lost & Found (Core Phase 1)
  const [lostAndFoundOpen, setLostAndFoundOpen] = useState(false);

  // State Core Phase 2 (Item Tracking)
  const [itemTrackingModalOpen, setItemTrackingModalOpen] = useState(false);
  const [selectedOrderForTracking, setSelectedOrderForTracking] = useState<{
    id: string;
    invoiceNumber: string;
    customerName?: string;
  } | null>(null);

  const fetchOrders = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [res, stagesRes, rulesRes] = await Promise.all([
        api.getLaundryOrders(activeOutlet?.id),
        api.getLaundryStageSettings ? api.getLaundryStageSettings().catch(() => null) : Promise.resolve(null),
        laundryCore3Api.getAutomationRules(activeOutlet?.id).catch(() => null),
      ]);
      if (res.status === 'success' && Array.isArray(res.data)) {
        setOrders(res.data);
      }
      if (stagesRes && stagesRes.status === 'success' && Array.isArray(stagesRes.data) && stagesRes.data.length > 0) {
        setStages(stagesRes.data);
      }
      if (rulesRes && rulesRes.status === 'success' && Array.isArray(rulesRes.data)) {
        const readyRule = rulesRes.data.find((r) => r.eventKey === 'ORDER_READY');
        setReadyWaTemplate(readyRule?.messageTemplate?.trim() || null);
      }
    } catch {
      // Abaikan jika offline
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders(false);

    const handleSyncEvent = () => {
      fetchOrders(true);
    };
    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        fetchOrders(true);
      }
    };
    const pollInterval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchOrders(true);
    }, 25000);

    window.addEventListener('wellpos:laundry_order_created', handleSyncEvent);
    window.addEventListener('wellpos:laundry_stage_updated', handleSyncEvent);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(pollInterval);
      window.removeEventListener('wellpos:laundry_order_created', handleSyncEvent);
      window.removeEventListener('wellpos:laundry_stage_updated', handleSyncEvent);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeOutlet?.id]);

  const handleOpenHandover = (order: LaundryQueueOrder) => {
    setTargetOrderForHandover(order);
    setPickedUpByName(order.customerName);
    setHandoverPackageConfirmed(false);
    setHandoverTransferRef('');
    setHandoverModalOpen(true);
  };

  const handleConfirmHandover = async () => {
    if (!targetOrderForHandover) return;
    const remaining = Math.max(0, targetOrderForHandover.grandTotal - (targetOrderForHandover.paidAmount || 0));
    if (remaining > 0 && handoverPayMethod === 'TRANSFER') {
      if (!navigator.onLine) {
        dialog.toast('Pelunasan via Transfer Bank membutuhkan koneksi internet aktif.', 'error');
        return;
      }
      if (bankTransferConfig?.requireReferenceNumber && !handoverTransferRef.trim()) {
        dialog.toast('Nomor referensi transfer wajib diisi sesuai pengaturan Toko/Outlet.', 'error');
        return;
      }
    }
    try {
      setProcessingHandover(true);
      await api.updateLaundryOrderStatus(targetOrderForHandover.orderId, {
        status: 'COMPLETED',
        pickedUpBy: pickedUpByName.trim() || targetOrderForHandover.customerName,
        paymentMethod: handoverPayMethod,
        ...(remaining > 0 && handoverPayMethod === 'TRANSFER'
          ? {
              referenceNumber: handoverTransferRef.trim() || undefined,
              bankAccountId: handoverBankAccountId || undefined,
              bankAccountSnapshot: handoverBankAccountSnapshot || undefined,
            }
          : {}),
      });
      setHandoverModalOpen(false);
      setTargetOrderForHandover(null);
      setHandoverTransferRef('');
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

    const paymentSummary = isPaid
      ? 'LUNAS'
      : `BELUM LUNAS (Sisa: Rp ${remaining.toLocaleString('id-ID')})`;

    let message = '';
    if (readyWaTemplate) {
      const vars: Record<string, string> = {
        customerName: order.customerName || 'Pelanggan',
        outletName,
        invoiceNumber: order.invoiceNumber,
        rackCode: order.rackCode || 'Area Pengambilan',
        estimatedReadyAt: order.estimatedReadyAt
          ? new Date(order.estimatedReadyAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
          : '-',
        packageCount: String(order.packageCount || 1),
        paymentStatus: paymentSummary,
        trackingUrl,
      };
      message = readyWaTemplate.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => vars[key] ?? '');
      if ((order.packageCount || 1) > 1 && !readyWaTemplate.includes('packageCount')) {
        message += `\n• Jumlah Kemasan: *${order.packageCount} Bungkusan*`;
      }
      if (!readyWaTemplate.includes('paymentStatus')) {
        message += `\n• Status Pembayaran: *${paymentSummary}*`;
      }
      if (!readyWaTemplate.includes('trackingUrl') && !message.includes('/track/')) {
        message += `\n\n🔍 Pantau detail nota di:\n${trackingUrl}`;
      }
    } else {
      message = [
        `Halo Kak *${order.customerName || 'Pelanggan'}*,`,
        `Cucian Anda di *${outletName}* sudah selesai dan *SIAP DIAMBIL* ✨`,
        ``,
        `• No. Nota: *${order.invoiceNumber}*`,
        ...(order.rackCode ? [`• Lokasi Rak: *${order.rackCode}*`] : []),
        ...((order.packageCount || 1) > 1 ? [`• Jumlah Kemasan: *${order.packageCount} Bungkusan*`] : []),
        `• Status Pembayaran: *${paymentSummary}*`,
        ``,
        `🔍 Pantau detail nota di:`,
        trackingUrl,
        ``,
        `Terima kasih telah menggunakan layanan *${outletName}*!`,
      ].join('\n');
    }

    setWaPreviewData({
      senderName: outletName,
      recipientName: order.customerName || 'Pelanggan',
      phone: order.customerPhone,
      message,
      invoiceNumber: order.invoiceNumber,
    });
  };

  const getSlaStatus = (order: LaundryQueueOrder) => evaluateLaundrySlaStatus(order);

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
    const matched = orders.filter((item) => {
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
        (item.customerPhone && item.customerPhone.toLowerCase().includes(q)) ||
        (item.rackCode && item.rackCode.toLowerCase().includes(q)) ||
        item.serviceName.toLowerCase().includes(q) ||
        (item.serviceSummary && item.serviceSummary.toLowerCase().includes(q))
      );
    });

    if (sortBy === 'SLA_PRIORITY') {
      return [...matched].sort(compareOrdersBySlaPriority);
    }
    return matched;
  }, [orders, slaFilter, searchQuery, sortBy]);

  const renderQueueCard = (item: LaundryQueueOrder, showStageLabelBadge = false) => {
    const isPaid = item.paymentStatus === 'PAID';
    const isPartial = item.paymentStatus === 'PARTIALLY_PAID';
    const slaStatus = getSlaStatus(item);
    const colMeta = PIPELINE_COLUMNS.find((c) => c.key === item.status);

    const opCtx = resolveOrderOperationalContext(item, stages);
    const {
      isInProgress,
      isReadyRack,
      isDone,
      queueBadgeLabel: displayLabel,
    } = opCtx;

    const pillTone = isInProgress
      ? 'bg-blue-900 hover:bg-blue-800 border-blue-900 text-white shadow-2xs'
      : isReadyRack || isDone
      ? 'bg-emerald-50/90 hover:bg-emerald-100/80 border-emerald-200/90 text-emerald-950'
      : 'bg-amber-50/90 hover:bg-amber-100/80 border-amber-200/90 text-amber-950';

    return (
      <div
        key={item.id}
        className={`bg-white rounded-2xl border p-3.5 shadow-2xs hover:shadow-md hover:border-blue-300 transition-all flex flex-col justify-between gap-2.5 text-xs ${
          slaStatus === 'OVERDUE'
            ? 'border-rose-300 ring-1 ring-rose-100'
            : slaStatus === 'DUE_TODAY'
              ? 'border-amber-300'
              : 'border-slate-200/90'
        }`}
      >
        <div className="space-y-2.5">
          {/* Baris 1: No Nota Utuh + Tipe Customer + Cetak Struk */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <span className="font-mono font-black text-blue-950 text-[12px] tracking-tight whitespace-nowrap">
                {item.invoiceNumber}
              </span>
              {item.isDepositCustomer ? (
                <span
                  className="inline-flex items-center gap-1 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 shrink-0"
                  title="Pelanggan memiliki / membayar dengan Saldo Deposit atau Kuota Kiloan"
                >
                  <Wallet className="w-2.5 h-2.5 shrink-0" />
                  <span>{item.depositLabel || 'DEPOSIT'}</span>
                </span>
              ) : (
                <span className="inline-flex items-center text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                  REGULER
                </span>
              )}
              {showStageLabelBadge && colMeta && (
                <span className={`inline-flex items-center text-[9px] font-extrabold px-2 py-0.5 rounded-full border shrink-0 ${colMeta.color}`}>
                  {colMeta.label}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedOrderForReceipt(item);
                setReceiptInitialTab('RECEIPT');
                setReceiptModalOpen(true);
              }}
              className="w-7 h-7 rounded-lg text-slate-400 hover:text-blue-900 hover:bg-blue-50 transition-colors flex items-center justify-center cursor-pointer shrink-0"
              title="Cetak Struk Thermal"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Baris 2: Badge Pembayaran, SLA, Rewash & Insiden (Rapih & Anti-Pecah) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`text-[9.5px] font-extrabold px-2 py-0.5 rounded-md border whitespace-nowrap ${
                isPaid
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : isPartial
                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              {isPaid
                ? `LUNAS${item.paymentMethod && item.paymentMethod !== 'UNPAID' ? ` • ${formatPaymentMethodLabel(item.paymentMethod, item.paymentStatus)}` : ''}`
                : isPartial
                  ? `DP${item.paymentMethod && item.paymentMethod !== 'UNPAID' ? ` • ${formatPaymentMethodLabel(item.paymentMethod, item.paymentStatus)}` : ''}`
                  : 'BELUM BAYAR'}
            </span>

            {slaStatus === 'OVERDUE' ? (
              <span className="text-[9.5px] font-black uppercase px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-300 inline-flex items-center gap-1 whitespace-nowrap">
                <AlertOctagon className="w-2.5 h-2.5 text-rose-600 shrink-0" />
                <span>Terlambat</span>
              </span>
            ) : slaStatus === 'DUE_TODAY' ? (
              <span className="text-[9.5px] font-black uppercase px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300 inline-flex items-center gap-1 whitespace-nowrap">
                <Clock className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                <span>Hari Ini</span>
              </span>
            ) : null}

            {Boolean(item.defectNotes && item.defectNotes.includes('[REWASH/GARANSI:')) && (
              <span className="text-[9.5px] font-black uppercase px-2 py-0.5 rounded-md bg-rose-600 text-white border border-rose-700 inline-flex items-center gap-1 whitespace-nowrap">
                <RotateCcw className="w-2.5 h-2.5 shrink-0" />
                <span>GARANSI / REWASH</span>
              </span>
            )}

            {Boolean(item.hasOpenIncident || (item.incidentCount && item.incidentCount > 0)) && (
              <span className="text-[9.5px] font-black uppercase px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-300 inline-flex items-center gap-1 whitespace-nowrap">
                <ShieldAlert className="w-2.5 h-2.5 text-rose-600 shrink-0" />
                <span>Insiden ({item.incidentCount || 1})</span>
              </span>
            )}
          </div>

          {/* Baris 3: Identitas Pelanggan */}
          <div>
            <p className="font-extrabold text-[13.5px] text-slate-900 leading-snug break-words">
              {item.customerName}
            </p>
            {item.customerPhone && (
              <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                <span>{item.customerPhone}</span>
              </p>
            )}
          </div>

          {/* Baris 4: Ringkasan Layanan, Berat, Parfum & Harga */}
          <div className="rounded-xl bg-slate-50/90 border border-slate-100 px-2.5 py-2 space-y-1">
            <div className="flex items-start justify-between gap-2 text-[11.5px]">
              <span
                className="font-semibold text-slate-700 leading-snug break-words min-w-0 flex-1"
                title={item.serviceSummary || item.serviceName}
              >
                {item.serviceSummary || item.serviceName}
              </span>
              <span className="font-mono font-extrabold text-blue-950 shrink-0 whitespace-nowrap">
                {item.totalWeightKg ? `${item.totalWeightKg} Kg` : `${item.totalPieces} Pcs`}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-500 pt-0.5 border-t border-slate-200/60">
              <span className="truncate">Aroma: {item.perfumeVariant || 'Tanpa Parfum'}</span>
              <span className="font-mono font-extrabold text-slate-800 shrink-0">
                Rp {item.grandTotal.toLocaleString('id-ID')}
              </span>
            </div>
          </div>

          {/* Baris 5: Indikator Status 4-Warna (Read-Only -> Buka Detail SOP) */}
          <button
            type="button"
            onClick={() => {
              setSelectedOrderForTracker(item);
              setStageTrackerModalOpen(true);
            }}
            className={`w-full text-left px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-start justify-between gap-2 transition-colors cursor-pointer ${pillTone}`}
            title="Klik untuk melihat progres tahapan & audit trail (Read-Only)"
          >
            <div className="flex items-start gap-1.5 min-w-0 flex-1">
              {isInProgress ? (
                <Clock className="w-3.5 h-3.5 text-sky-300 animate-spin shrink-0 mt-0.5" />
              ) : isReadyRack || isDone ? (
                <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0 mt-1" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-amber-600 animate-spin shrink-0 mt-0.5" />
              )}
              <span className="leading-snug break-words">{displayLabel}</span>
            </div>
            <span
              className={`text-[9px] font-extrabold uppercase shrink-0 mt-0.5 ${
                isInProgress ? 'text-sky-200' : 'text-blue-800'
              }`}
            >
              Detail
            </span>
          </button>

          {/* Baris 6: Chip Sortir, Rak, Koli, QC, Berat Akhir, Transfer Workshop */}
          {(item.isSorted ||
            item.rackCode ||
            (item.packageCount || 1) > 1 ||
            (item as any).qcStatus === 'PASSED' ||
            (item as any).qcStatus === 'REWASH_REQUIRED' ||
            (item as any).finalWeightKg != null ||
            (item.transferStatus && item.transferStatus !== 'AT_OUTLET')) && (
            <div className="flex items-center gap-1 flex-wrap">
              {item.isSorted && (
                <span className="px-2 py-0.5 rounded-md text-[9.5px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  ✓ Sortir ({summarizeGarmentUnits(item.garmentCounts, item.totalPieces).formatted})
                </span>
              )}
              {item.rackCode && (
                <span className="px-2 py-0.5 rounded-md text-[9.5px] font-bold bg-emerald-50 text-emerald-900 border border-emerald-200 inline-flex items-center gap-1">
                  <Archive className="w-2.5 h-2.5 text-emerald-700" />
                  <span>Rak {item.rackCode}</span>
                </span>
              )}
              {(item.packageCount || 1) > 1 && (
                <span
                  title={item.packageNotes || ''}
                  className="px-2 py-0.5 rounded-md text-[9.5px] font-black bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1"
                >
                  <span>📦 {item.packageCount} Bungkusan</span>
                </span>
              )}
              {(item as any).qcStatus === 'PASSED' && (
                <span className="px-2 py-0.5 rounded-md text-[9.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  ✓ QC Lolos
                </span>
              )}
              {(item as any).qcStatus === 'REWASH_REQUIRED' && (
                <span className="px-2 py-0.5 rounded-md text-[9.5px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                  Perlu Rewash
                </span>
              )}
              {(item as any).finalWeightKg != null && (
                <span className="px-2 py-0.5 rounded-md text-[9.5px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  Akhir: {(item as any).finalWeightKg} kg
                </span>
              )}
              {item.transferStatus && item.transferStatus !== 'AT_OUTLET' && (
                <span className="px-2 py-0.5 rounded-md text-[9.5px] font-bold bg-purple-50 text-purple-900 border border-purple-200 inline-flex items-center gap-1">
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
        </div>

        {/* Footer Aksi Kartu */}
        <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
          {item.status === 'READY_FOR_PICKUP' ? (
            <button
              type="button"
              onClick={() => handleOpenHandover(item)}
              className="flex-1 min-h-[40px] sm:min-h-[36px] py-1.5 px-3 bg-blue-900 hover:bg-blue-800 text-white font-extrabold rounded-xl text-xs flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95 shadow-2xs"
            >
              <span>Serahkan</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          ) : item.status !== 'COMPLETED' ? (
            <button
              type="button"
              onClick={() => {
                setSelectedOrderForTracker(item);
                setStageTrackerModalOpen(true);
              }}
              className="flex-1 min-h-[40px] sm:min-h-[36px] py-1.5 px-3 bg-blue-50 hover:bg-blue-100 text-blue-950 border border-blue-200 font-extrabold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95"
              title="Lihat progres tahapan produksi & audit trail (Read-Only)"
            >
              <Eye className="w-3.5 h-3.5 text-blue-800 shrink-0" />
              <span>Lihat Progres</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setActionMenuOrder(item)}
            className={`${
              item.status === 'COMPLETED' ? 'w-full' : 'shrink-0'
            } min-h-[40px] sm:min-h-[36px] px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer active:scale-95`}
            title="Buka menu aksi lanjutan untuk nota ini"
          >
            <MoreHorizontal className="w-4 h-4 text-slate-600 shrink-0" />
            <span>Aksi</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 pb-28 sm:pb-16 font-sans animate-fadeIn">
      {/* Header Command Card Proporsional */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-2xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-2xl bg-blue-900 text-white flex items-center justify-center font-bold shrink-0 shadow-sm">
              <Layers className="w-5 h-5 shrink-0" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-xl font-black text-blue-950 tracking-tight">
                  Antrian &amp; Status Pengerjaan Cucian
                </h2>
                <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-900 border border-blue-200 shrink-0">
                  {activeOutlet?.name || 'Toko Aktif'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Papan pantau front-desk &amp; kasir (read-only): pantau progres workshop, cetak struk/tag, hubungi pelanggan, dan selesaikan serah terima.
              </p>
            </div>
          </div>

          {/* View Switcher Desktop/Tablet: Board Kanban vs Grid Kartu */}
          <div className="hidden md:inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 shrink-0 self-start sm:self-center">
            <button
              type="button"
              onClick={() => setDesktopViewMode('BOARD')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                desktopViewMode === 'BOARD'
                  ? 'bg-white text-blue-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Tampilan Papan Kanban 5 Kolom"
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setDesktopViewMode('GRID')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                desktopViewMode === 'GRID'
                  ? 'bg-white text-blue-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Tampilan Grid Kartu Rapi"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Grid</span>
            </button>
          </div>
        </div>

        {/* Toolbar Pencarian & Aksi */}
        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              searchInputRef.current?.focus();
            }}
            className="flex items-center gap-2 w-full lg:max-w-md"
          >
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Cari No. Nota, pelanggan, HP, atau rak..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-10 pl-9 pr-8 bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-900 focus:ring-2 focus:ring-blue-900/10 rounded-xl text-[13px] font-medium outline-none transition-all"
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
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors shrink-0 cursor-pointer active:scale-95 whitespace-nowrap"
              title="Cari Order ID / Pelanggan Lintas Tahap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Cari</span>
            </button>
          </form>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:flex-wrap">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 bg-blue-900 hover:bg-blue-800 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors shrink-0 cursor-pointer active:scale-95 whitespace-nowrap"
              title="Pindai QR/Barcode Struk Nota Induk"
            >
              <QrCode className="w-4 h-4 text-blue-200" />
              <span>Scan Nota</span>
            </button>

            <button
              type="button"
              onClick={() => setLostAndFoundOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200 font-bold text-xs rounded-xl shadow-2xs transition-colors shrink-0 cursor-pointer whitespace-nowrap"
              title="Inventaris Barang Temuan di Saku & Pakaian Tak Bertuan (Lost & Found)"
            >
              <PackageSearch className="w-4 h-4 text-purple-700" />
              <span>Lost &amp; Found</span>
            </button>

            {canAccessAutomation && (
              <button
                type="button"
                onClick={() => setAutomationModalOpen(true)}
                className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 h-10 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-bold text-xs rounded-xl shadow-2xs transition-colors shrink-0 cursor-pointer whitespace-nowrap"
                title="Atur Aturan Otomasi & Template Notifikasi Pelanggan"
              >
                <Bell className="w-4 h-4 text-amber-600" />
                <span>Otomasi Notifikasi</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Ringkasan Pipeline 5 Tahap + Filter SLA */}
      <div className="space-y-2.5">
        {/* Desktop & Tablet: 5 Kartu Ringkasan Tahap (Klik untuk fokus di mode Grid) */}
        <div className="hidden md:flex md:overflow-x-auto lg:grid lg:grid-cols-5 gap-2.5 scrollbar-none pb-0.5 lg:pb-0">
          {PIPELINE_COLUMNS.map((col, idx) => {
            const count = filteredOrders.filter((i) => i.status === col.key).length;
            const isGridSelected = desktopViewMode === 'GRID' && gridStageFilter === col.key;
            const topAccent =
              idx === 0
                ? 'bg-slate-400'
                : idx === 1
                  ? 'bg-blue-600'
                  : idx === 2
                    ? 'bg-indigo-600'
                    : idx === 3
                      ? 'bg-emerald-600'
                      : 'bg-slate-300';

            return (
              <button
                key={col.key}
                type="button"
                onClick={() => {
                  if (desktopViewMode === 'GRID' && gridStageFilter === col.key) {
                    setGridStageFilter('ALL');
                  } else {
                    setDesktopViewMode('GRID');
                    setGridStageFilter(col.key);
                  }
                }}
                className={`relative overflow-hidden text-left px-3.5 py-2.5 rounded-2xl border transition-all cursor-pointer min-w-[160px] lg:min-w-0 shrink-0 lg:shrink ${
                  isGridSelected
                    ? 'bg-blue-900 border-blue-900 text-white shadow-sm'
                    : 'bg-white border-slate-200 hover:border-blue-300 text-slate-800 shadow-2xs'
                }`}
                title="Klik untuk memfokuskan tahap ini dalam tampilan Grid"
              >
                <span className={`absolute top-0 left-0 right-0 h-1 ${isGridSelected ? 'bg-amber-400' : topAccent}`} />
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className={`text-[11px] font-extrabold leading-tight ${isGridSelected ? 'text-white' : 'text-slate-700'}`}>
                    {col.label}
                  </span>
                  <span
                    className={`font-mono text-xs font-black px-2 py-0.5 rounded-full shrink-0 ${
                      isGridSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    {count}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Bar Filter SLA (+ Reset Tahap saat di mode Grid) */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 overflow-x-auto md:overflow-visible scrollbar-none flex-nowrap md:flex-wrap pb-0.5 max-w-full">
            {desktopViewMode === 'GRID' && gridStageFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setGridStageFilter('ALL')}
                className="hidden md:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Semua Tahap</span>
                <X className="w-3 h-3" />
              </button>
            )}

            <span className="text-xs font-bold text-slate-500 flex items-center gap-1 shrink-0">
              <Clock className="w-3.5 h-3.5" />
              <span>Filter SLA:</span>
            </span>

            <button
              type="button"
              onClick={() => setSlaFilter('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                slaFilter === 'ALL'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <span>Semua Status</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/15">
                {orders.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSlaFilter('DUE_TODAY')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                slaFilter === 'DUE_TODAY'
                  ? 'bg-amber-500 text-white shadow-2xs'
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
                  ? 'bg-rose-600 text-white shadow-2xs'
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

            <button
              type="button"
              onClick={() => setSortBy((prev) => (prev === 'SLA_PRIORITY' ? 'NEWEST' : 'SLA_PRIORITY'))}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 border ${
                sortBy === 'SLA_PRIORITY'
                  ? 'bg-blue-50 text-blue-950 border-blue-200'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border-slate-200'
              }`}
              title="Ubah urutan kartu (Prioritas SLA terdekat vs Terbaru)"
            >
              <Clock className="w-3 h-3 text-blue-800" />
              <span>Urut: {sortBy === 'SLA_PRIORITY' ? 'Prioritas SLA' : 'Terbaru'}</span>
            </button>
          </div>

          <span className="hidden sm:inline text-xs font-semibold text-slate-400">
            Menampilkan {filteredOrders.length} cucian
          </span>
        </div>
      </div>

      {/* Mobile Stage Selector Pill Tabs (< md) */}
      <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none flex-nowrap">
        {PIPELINE_COLUMNS.map((col) => {
          const count = filteredOrders.filter((i) => i.status === col.key).length;
          const isActive = mobileActiveStage === col.key;
          return (
            <button
              key={col.key}
              type="button"
              onClick={() => setMobileActiveStage(col.key)}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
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

      {/* Content Area: Loading / Empty / Grid or Kanban Board */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs font-semibold bg-white rounded-3xl border border-slate-200 animate-pulse">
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
      ) : desktopViewMode === 'GRID' ? (
        <>
          <div className="hidden md:block">
            {(() => {
              const gridItems =
                gridStageFilter === 'ALL'
                  ? filteredOrders
                  : filteredOrders.filter((i) => i.status === gridStageFilter);

              if (gridItems.length === 0) {
                return (
                  <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-400 text-xs">
                    Tidak ada antrean pada tahap ini.
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 items-stretch">
                  {gridItems.map((item) => renderQueueCard(item, gridStageFilter === 'ALL'))}
                </div>
              );
            })()}
          </div>

          <div className="md:hidden space-y-3">
            {(() => {
              const mobileItems =
                searchQuery.trim().length > 0
                  ? filteredOrders
                  : filteredOrders.filter((i) => i.status === mobileActiveStage);
              if (mobileItems.length === 0) {
                return (
                  <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-400 text-xs">
                    Tidak ada antrean di tahap ini
                  </div>
                );
              }
              return mobileItems.map((item) => renderQueueCard(item, searchQuery.trim().length > 0));
            })()}
          </div>
        </>
      ) : (
        <div className="flex flex-col md:flex-row md:overflow-x-auto md:snap-x 2xl:grid 2xl:grid-cols-5 gap-3.5 items-start pb-3 2xl:pb-0 2xl:overflow-visible w-full">
          {PIPELINE_COLUMNS.map((col, idx) => {
            const colItems = filteredOrders.filter((i) => i.status === col.key);
            const isSearching = searchQuery.trim().length > 0;
            const mobileVisibilityClass = isSearching
              ? colItems.length > 0
                ? 'flex'
                : 'hidden md:flex'
              : mobileActiveStage === col.key
                ? 'flex'
                : 'hidden md:flex';
            const colAccent =
              idx === 0
                ? 'bg-slate-400'
                : idx === 1
                  ? 'bg-blue-600'
                  : idx === 2
                    ? 'bg-indigo-600'
                    : idx === 3
                      ? 'bg-emerald-600'
                      : 'bg-slate-300';

            return (
              <div
                key={col.key}
                className={`relative overflow-hidden bg-slate-50/90 rounded-2xl border border-slate-200 p-3 pt-3.5 flex flex-col min-h-[420px] w-full md:w-auto md:min-w-[295px] 2xl:min-w-0 md:snap-start flex-1 ${mobileVisibilityClass}`}
              >
                <span className={`absolute top-0 left-0 right-0 h-1 ${colAccent}`} />
                {/* Column Header */}
                <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-200/80">
                  <span className="text-xs font-extrabold text-slate-800">{col.label}</span>
                  <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 shadow-2xs">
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
                    colItems.map((item) => renderQueueCard(item, false))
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

            {/* Daftar Aksi Sekunder Front-Desk & Kasir */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-4 space-y-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {/* 1. Lihat Detail Tahapan & Audit Trail (Read-Only) */}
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
                  <Eye className="w-4 h-4 text-blue-800 shrink-0" />
                  <span>Lihat Detail Tahapan &amp; Audit Trail</span>
                </span>
                <ChevronRight className="w-4 h-4 text-blue-600 shrink-0" />
              </button>

              {/* 2. Pintasan ke Stasiun Produksi (Workshop) */}
              {actionMenuOrder.status !== 'READY_FOR_PICKUP' && actionMenuOrder.status !== 'COMPLETED' && (
                <button
                  type="button"
                  onClick={() => {
                    setActionMenuOrder(null);
                    window.dispatchEvent(new CustomEvent('wellpos:navigate_tab', { detail: 'laundry_production' }));
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-slate-800 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-indigo-700 shrink-0" />
                    <span>Buka di Stasiun Produksi</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              )}

              {/* 3. Item & Tag Pakaian */}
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
                  setReceiptInitialTab('RECEIPT');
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
          initialTab={receiptInitialTab}
          requireDropoffLabel={Boolean(
            selectedOrderForReceipt &&
              !selectedOrderForReceipt.isLabelPrinted &&
              ['DROP_OFF', 'LABEL', 'TAGGING'].includes(String(selectedOrderForReceipt.currentStage || '').toUpperCase())
          )}
          onLabelConfirmed={() => {
            fetchOrders();
          }}
        />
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
                        {isQrisActive && <option value="QRIS">QRIS Statis / Dinamis</option>}
                        {isTransferActive && <option value="TRANSFER">Transfer Bank</option>}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  {handoverPayMethod === 'TRANSFER' && (
                    <div className="pt-1">
                      <BankTransferSelector
                        bankTransferConfig={bankTransferConfig}
                        selectedAccountId={handoverBankAccountId}
                        onSelectAccount={(id, snap) => {
                          setHandoverBankAccountId(id);
                          setHandoverBankAccountSnapshot(snap);
                        }}
                        referenceNumber={handoverTransferRef}
                        onChangeReferenceNumber={setHandoverTransferRef}
                        compact
                      />
                    </div>
                  )}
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

      {/* Modal Pantau Tahapan Produksi & Audit Trail (Read-Only) */}
      <LaundryStageTrackerModal
        isOpen={stageTrackerModalOpen}
        onClose={() => setStageTrackerModalOpen(false)}
        order={selectedOrderForTracker}
        readOnly={true}
        bankTransferConfig={bankTransferConfig}
        isQrisActive={isQrisActive}
        onPrintTag={(targetOrder) => {
          setStageTrackerModalOpen(false);
          setSelectedOrderForTracker(null);
          setSelectedOrderForReceipt(targetOrder);
          setReceiptInitialTab('PRODUCTION_TAG');
          setReceiptModalOpen(true);
        }}
        onGoToProduction={() => {
          window.dispatchEvent(new CustomEvent('wellpos:navigate_tab', { detail: 'laundry_production' }));
        }}
        onStageUpdated={() => {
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

      {/* Drawer Lost & Found (Core Phase 1) */}
      {activeOutlet && (
        <LaundryLostAndFoundDrawer
          isOpen={lostAndFoundOpen}
          onClose={() => setLostAndFoundOpen(false)}
          activeOutletId={activeOutlet.id}
          activeOutletName={activeOutlet.name}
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
                          className={`px-3 py-2 rounded-xl border text-left text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${active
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
