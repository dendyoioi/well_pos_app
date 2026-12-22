import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Clock,
  User,
  Archive,
  Send,
  Sparkles,
  FileText,
  AlertCircle,
  Tag,
  Filter,
  Flame,
  Waves,
  Wind,
  Layers,
  Package,
  Scale,
  ChevronDown,
  AlertTriangle,
  ShieldAlert,
  Wrench,
  Eye,
  ArrowRight,
} from 'lucide-react';
import type {
  LaundryQueueOrder,
  LaundryStageLog,
  LaundryProductionStageKey,
  LaundryMachine,
  ProductionStageDefinition,
} from '../../types/laundry';
import type { BankTransferConfig } from '../../types/outlet';
import { LAUNDRY_11_STAGES } from '../../types/laundry';
import { api } from '../../services/api';
import { BankTransferSelector } from './BankTransferSelector';
import type { BankAccountSnapshot } from '../../utils/paymentMethod';

const TRACKER_STAGE_ALIAS: Record<string, string> = {
  TAGGING: 'LABEL',
  SORTING: 'SORTIR',
  WASHING: 'CUCI',
  DRYING: 'KERING',
  IRONING: 'SETRIKA',
  FOLDING: 'LIPAT',
  PACKING: 'PENGEMASAN',
};

const normalizeTrackerStage = (raw?: string | null): string => {
  const upper = String(raw || '').trim().toUpperCase();
  return TRACKER_STAGE_ALIAS[upper] || upper;
};

interface LaundryStageTrackerModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: LaundryQueueOrder | null;
  onStageUpdated: () => void;
  readOnly?: boolean;
  hideHandover?: boolean;
  onGoToProduction?: () => void;
  onPrintTag?: (order: LaundryQueueOrder) => void;
  bankTransferConfig?: BankTransferConfig | null;
  isQrisActive?: boolean;
}

export const LaundryStageTrackerModal: React.FC<LaundryStageTrackerModalProps> = ({
  isOpen,
  onClose,
  order,
  onStageUpdated,
  readOnly = false,
  hideHandover = false,
  onGoToProduction,
  onPrintTag,
  bankTransferConfig,
  isQrisActive = true,
}) => {
  const [logs, setLogs] = useState<LaundryStageLog[]>([]);
  const [resolvedStages, setResolvedStages] = useState<ProductionStageDefinition[] | null>(null);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [operatorName, setOperatorName] = useState('');
  const [stageNotes, setStageNotes] = useState('');
  const [targetRackCode, setTargetRackCode] = useState('RAK-A1');
  const [pickedUpByName, setPickedUpByName] = useState('');
  const [handoverPaymentMethod, setHandoverPaymentMethod] = useState<'CASH' | 'QRIS' | 'TRANSFER'>('CASH');
  const [handoverBankAccountId, setHandoverBankAccountId] = useState<string>('');
  const [handoverBankAccountSnapshot, setHandoverBankAccountSnapshot] = useState<BankAccountSnapshot | null>(null);
  const [handoverTransferRef, setHandoverTransferRef] = useState<string>('');
  const [machineName, setMachineName] = useState('');
  const [machines, setMachines] = useState<LaundryMachine[]>([]);
  const [packageCount, setPackageCount] = useState<number>(1);
  const [packageNotes, setPackageNotes] = useState<string>('');
  const [handoverPkgConfirmed, setHandoverPkgConfirmed] = useState<boolean>(false);
  const [advancing, setAdvancing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchStageLogs = async () => {
    if (!order) return;
    try {
      setLoadingLogs(true);
      setErrorMsg(null);
      const res = await api.getLaundryStageLogs(order.orderId || order.id);
      if (res.status === 'success' && res.data) {
        if (Array.isArray(res.data.logs)) {
          setLogs(res.data.logs);
        }
        if (Array.isArray(res.data.stages) && res.data.stages.length > 0) {
          setResolvedStages(res.data.stages);
        } else {
          setResolvedStages(null);
        }
        if (typeof res.data.packageCount === 'number' && res.data.packageCount >= 1) {
          setPackageCount(res.data.packageCount);
        }
        if (res.data.packageNotes !== undefined) {
          setPackageNotes(res.data.packageNotes || '');
        }
      }
    } catch {
      setErrorMsg('Gagal memuat riwayat log tahapan');
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    if (isOpen && order) {
      setTargetRackCode(order.rackCode || 'RAK-A1');
      setPickedUpByName(order.customerName || '');
      setPackageCount(Math.max(1, Number(order.packageCount || 1)));
      setPackageNotes(order.packageNotes || '');
      setHandoverPkgConfirmed(false);
      setHandoverTransferRef('');
      fetchStageLogs();
      api.getLaundryMachines()
        .then((res) => {
          if (res.status === 'success' && Array.isArray(res.data)) {
            setMachines(res.data);
          }
        })
        .catch(() => {});
    }
  }, [isOpen, order?.orderId]);

  if (!isOpen || !order) return null;

  const dynamicStepperStages = (() => {
    if (resolvedStages && resolvedStages.length > 0) {
      const middle = resolvedStages.map((s, idx) => ({
        key: s.key,
        sequence: idx + 2,
        label: `${idx + 2}. ${s.name}`,
        shortLabel: s.name,
        macroStatus: s.macroStatus || 'RECEIVED',
        description: s.description || `Tahap ${s.name}`,
      }));
      const totalLen = middle.length + 3;
      return [
        {
          key: 'DROP_OFF',
          sequence: 1,
          label: '1. Drop-off (Timbang)',
          shortLabel: 'Drop-off',
          macroStatus: 'RECEIVED',
          description: 'Penerimaan & timbangan awal kasir',
        },
        ...middle,
        {
          key: 'RACK_STORAGE',
          sequence: totalLen - 1,
          label: `${totalLen - 1}. Masuk Rak (Siap Ambil)`,
          shortLabel: 'Di Rak',
          macroStatus: 'READY_FOR_PICKUP',
          description: 'Penempatan ke slot rak simpan & notifikasi pelanggan',
        },
        {
          key: 'HANDOVER',
          sequence: totalLen,
          label: `${totalLen}. Penyerahan (Selesai)`,
          shortLabel: 'Selesai',
          macroStatus: 'COMPLETED',
          description: 'Penyerahan pakaian bersih ke pelanggan & pelunasan kasir',
        },
      ];
    }
    return LAUNDRY_11_STAGES.map((s) => ({ ...s }));
  })();

  // Tentukan tahapan aktif saat ini dengan normalisasi alias key
  const currentStageKey = (order.currentStage || 'DROP_OFF') as LaundryProductionStageKey;
  const canonicalCurrent = normalizeTrackerStage(currentStageKey);
  const currentStageIndexRaw = dynamicStepperStages.findIndex(
    (s) => normalizeTrackerStage(s.key) === canonicalCurrent
  );
  const currentStageIndex = currentStageIndexRaw >= 0 ? currentStageIndexRaw : 0;
  const nextStage =
    currentStageIndex < dynamicStepperStages.length - 1
      ? dynamicStepperStages[currentStageIndex + 1]
      : null;

  const isCompleted = canonicalCurrent === 'HANDOVER';
  const remainingAmount = Math.max(0, order.grandTotal - (order.paidAmount || 0));
  const needPayment = remainingAmount > 0;
  const nextCanonKey = normalizeTrackerStage(nextStage?.key);
  const isPackingOrRackNext = nextCanonKey === 'PENGEMASAN' || nextCanonKey === 'RACK_STORAGE';
  const isWashingNext = nextCanonKey === 'CUCI';
  const isDryingNext = nextCanonKey === 'KERING';
  const effectivePackageCount = Math.max(1, Number(packageCount || order.packageCount || 1));
  const effectivePackageNotes = packageNotes.trim() || order.packageNotes || '';
  const requiresHandoverPkgCheck = nextCanonKey === 'HANDOVER' && effectivePackageCount > 1;

  const handleAdvanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nextStage) return;
    if (requiresHandoverPkgCheck && !handoverPkgConfirmed) {
      setErrorMsg(`Harap centang konfirmasi kelengkapan ${effectivePackageCount} bungkusan terlebih dahulu.`);
      return;
    }

    if (nextCanonKey === 'HANDOVER' && needPayment && handoverPaymentMethod === 'TRANSFER') {
      if (!navigator.onLine) {
        setErrorMsg('Pelunasan via Transfer Bank memerlukan koneksi internet aktif.');
        return;
      }
      if (bankTransferConfig?.requireReferenceNumber && !handoverTransferRef.trim()) {
        setErrorMsg('Nomor referensi transfer wajib diisi sesuai pengaturan Toko/Outlet.');
        return;
      }
    }

    try {
      setAdvancing(true);
      setErrorMsg(null);

      const payload: any = {
        nextStage: nextStage.key,
        operatorName: operatorName.trim() || undefined,
        notes: stageNotes.trim() || undefined,
      };

      if (isPackingOrRackNext) {
        payload.packageCount = effectivePackageCount;
        payload.packageNotes = packageNotes.trim() || null;
      }

      if (nextCanonKey === 'RACK_STORAGE') {
        payload.rackCode = targetRackCode.trim() || 'RAK-A1';
      }

      if (isWashingNext || isDryingNext) {
        if (machineName.trim()) {
          payload.machineName = machineName.trim().toUpperCase();
        }
      }

      if (nextCanonKey === 'HANDOVER') {
        payload.pickedUpBy = pickedUpByName.trim() || order.customerName;
        if (needPayment) {
          payload.paymentMethod = handoverPaymentMethod;
          if (handoverPaymentMethod === 'TRANSFER') {
            payload.referenceNumber = handoverTransferRef.trim() || undefined;
            payload.bankAccountId = handoverBankAccountId || undefined;
            payload.bankAccountSnapshot = handoverBankAccountSnapshot || undefined;
          }
        }
      }

      const res = await api.advanceLaundryStage(order.orderId || order.id, payload);
      if (res.status === 'success') {
        setOperatorName('');
        setStageNotes('');
        setMachineName('');
        setHandoverPkgConfirmed(false);
        onStageUpdated();
        fetchStageLogs();
        if (nextCanonKey === 'HANDOVER') {
          onClose();
        }
      } else {
        setErrorMsg(res.message || 'Gagal memajukan tahapan produksi');
      }
    } catch {
      setErrorMsg('Terjadi gangguan jaringan saat memproses tahapan');
    } finally {
      setAdvancing(false);
    }
  };

  const getStageIcon = (key: string) => {
    switch (normalizeTrackerStage(key)) {
      case 'DROP_OFF':
        return <Scale className="w-3.5 h-3.5" />;
      case 'LABEL':
        return <Tag className="w-3.5 h-3.5" />;
      case 'SORTIR':
        return <Filter className="w-3.5 h-3.5" />;
      case 'CLEANING':
        return <Sparkles className="w-3.5 h-3.5" />;
      case 'SPOTTING':
        return <ShieldAlert className="w-3.5 h-3.5" />;
      case 'DETAILING':
        return <Wrench className="w-3.5 h-3.5" />;
      case 'CUCI':
        return <Waves className="w-3.5 h-3.5" />;
      case 'KERING':
        return <Wind className="w-3.5 h-3.5" />;
      case 'SETRIKA':
      case 'EXTRA_SETRIKA':
        return <Flame className="w-3.5 h-3.5" />;
      case 'LIPAT':
        return <Layers className="w-3.5 h-3.5" />;
      case 'PENGEMASAN':
        return <Package className="w-3.5 h-3.5" />;
      case 'RACK_STORAGE':
        return <Archive className="w-3.5 h-3.5" />;
      case 'HANDOVER':
        return <CheckCircle2 className="w-3.5 h-3.5" />;
      default:
        return <CheckCircle2 className="w-3.5 h-3.5" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4 animate-fadeIn">
      <div className="w-full sm:max-w-3xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[94dvh] sm:max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header Modal */}
        <div className="p-3.5 sm:p-5 border-b border-slate-100 flex items-start sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center font-bold shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-slate-900 text-sm">Alur Tahapan Produksi &amp; Quality Control</h3>
                <span className="font-mono text-xs font-bold text-blue-900 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200">
                  #{order.invoiceNumber}
                </span>
                {effectivePackageCount > 1 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-black">
                    <Package className="w-3 h-3 shrink-0" />
                    <span>{effectivePackageCount} Bungkusan</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5 break-words">
                {order.customerName} • {order.serviceName} ({order.totalWeightKg ? `${order.totalWeightKg} Kg` : `${order.totalPieces} Pcs`}) • Aroma: {order.perfumeVariant}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="text-slate-400 hover:text-slate-600 text-sm font-bold w-8 h-8 rounded-lg flex items-center justify-center shrink-0 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Konten Scrollable */}
        <div className="p-3.5 sm:p-6 overflow-y-auto overflow-x-hidden overscroll-contain flex-1 space-y-4 sm:space-y-6">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Stepper Visual Tahapan Produksi Dinamis */}
          <div className="bg-slate-50 p-3.5 sm:p-4 rounded-2xl border border-slate-200/80">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-black uppercase tracking-wider text-slate-600 min-w-0">
                Tracking Tahapan SOP Layanan ({dynamicStepperStages.length} Tahap)
              </span>
              <span className="shrink-0 whitespace-nowrap px-2 py-0.5 rounded-full bg-blue-100/80 text-blue-900 text-[11px] font-bold">
                Tahap {currentStageIndex + 1} dari {dynamicStepperStages.length}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 sm:gap-2.5">
              {dynamicStepperStages.map((stg, idx) => {
                const stgCanon = normalizeTrackerStage(stg.key);
                const logForStage = logs.find((l) => normalizeTrackerStage(l.stage) === stgCanon);
                const isPassed = idx < currentStageIndex || (idx === currentStageIndex && isCompleted);
                const isCurrent = idx === currentStageIndex && !isCompleted;

                return (
                  <div
                    key={stg.key}
                    className={`min-w-0 overflow-hidden p-2.5 rounded-xl border transition-all text-xs flex flex-col justify-between ${
                      isCurrent
                        ? 'border-blue-900 bg-blue-900 text-white shadow-xs'
                        : isPassed
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                        : 'border-slate-200 bg-white text-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 mb-1 min-w-0">
                      <div className="min-w-0 flex-1 flex items-center gap-1.5 font-bold">
                        <span className={`shrink-0 ${isCurrent ? 'text-white' : isPassed ? 'text-emerald-700' : 'text-slate-400'}`}>
                          {getStageIcon(stg.key)}
                        </span>
                        <span className="block truncate" title={stg.shortLabel}>{stg.shortLabel}</span>
                      </div>
                      {isPassed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                      {isCurrent && <Clock className="w-3.5 h-3.5 text-sky-300 animate-spin shrink-0" />}
                    </div>

                    <div className="min-w-0 text-[10px] leading-tight">
                      {logForStage ? (
                        <div className={`min-w-0 ${isCurrent ? 'text-blue-100' : 'text-slate-500'}`}>
                          <div className="font-semibold truncate">{logForStage.operatorName || 'Staf'}</div>
                          {logForStage.durationMinutes !== null && logForStage.durationMinutes !== undefined && logForStage.durationMinutes > 0 && (
                            <div className="text-[9px] opacity-80">{logForStage.durationMinutes} menit</div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] opacity-60">Menunggu</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mode Pantau (Read-Only) atau Form Check-in Tahap Berikutnya untuk Operator */}
          {readOnly ? (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-900 flex items-center justify-center shrink-0">
                  <Eye className="w-4 h-4" />
                </div>
                <p className="text-xs text-slate-700 leading-relaxed font-medium">
                  <strong className="text-slate-900">Mode Pantau (Read-Only):</strong> Eksekusi perpindahan tahap produksi dilakukan di menu <strong className="text-blue-900">Stasiun Produksi (Workshop)</strong>.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                {onPrintTag && ['DROP_OFF', 'LABEL', 'SORTIR'].includes(canonicalCurrent) && (
                  <button
                    type="button"
                    onClick={() => onPrintTag(order)}
                    title="Cetak Tag Produksi via thermal Bluetooth/USB, RawBT Android, atau cetak sistem"
                    className="w-full sm:w-auto px-3.5 py-2 min-h-[38px] rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                  >
                    <Tag className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                    <span>Cetak Tag Produksi</span>
                  </button>
                )}
                {onGoToProduction && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToProduction();
                    }}
                    className="w-full sm:w-auto px-3.5 py-2 min-h-[38px] rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                  >
                    <span>Buka Stasiun Produksi</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                )}
              </div>
            </div>
          ) : !isCompleted && nextStage && hideHandover && nextCanonKey === 'HANDOVER' ? (
            <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-3.5 sm:p-4 flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-blue-900 text-white flex items-center justify-center shrink-0">
                <Archive className="w-4 h-4" />
              </div>
              <p className="text-xs text-blue-950 leading-relaxed font-medium">
                Cucian sudah di rak. Penyerahan &amp; pelunasan dilakukan oleh Kasir di menu <strong>Antrean &amp; Status</strong>.
              </p>
            </div>
          ) : !isCompleted && nextStage ? (
            <form onSubmit={handleAdvanceSubmit} className="bg-blue-50/60 p-3.5 sm:p-5 rounded-2xl border border-blue-200/80 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="w-7 h-7 rounded-lg bg-blue-900 text-white flex items-center justify-center font-bold text-xs shrink-0">
                    {nextStage.sequence}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="font-black text-blue-950 text-xs leading-snug">
                      Check-in Selesai: {nextStage.label}
                    </h4>
                    <p className="text-[11px] text-blue-900/80 mt-0.5 leading-snug">{nextStage.description}</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Input Nama Operator / Staf yang Mengerjakan */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Operator Staf (KPI &amp; Borongan) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Pak Joko (Setrika)"
                      value={operatorName}
                      onChange={(e) => setOperatorName(e.target.value)}
                      className="w-full pl-10 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900 font-medium"
                    />
                  </div>
                </div>

                {/* Khusus Tahap Masuk Rak: Alokasi Nomor Rak */}
                {nextCanonKey === 'RACK_STORAGE' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nomor Slot Rak Penyimpanan <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Archive className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        placeholder="Contoh: RAK-A1 atau HGR-02"
                        value={targetRackCode}
                        onChange={(e) => setTargetRackCode(e.target.value)}
                        className="w-full pl-10 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900 font-mono font-bold uppercase"
                      />
                    </div>
                  </div>
                )}

                {/* Khusus Tahap Packing / Masuk Rak: Jumlah Pengemasan / Bungkusan (Koli) */}
                {isPackingOrRackNext && (
                  <div className="sm:col-span-2 p-3 bg-amber-50/70 rounded-xl border border-amber-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-amber-700" />
                        <span>Jumlah Pengemasan / Bungkusan (Koli)</span>
                      </label>
                      <span className="text-[10px] font-bold text-amber-800">Default 1 bungkusan</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[1, 2, 3, 4].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setPackageCount(num)}
                          className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-black border transition-all cursor-pointer ${
                            packageCount === num
                              ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                              : 'bg-white text-slate-700 border-amber-200 hover:bg-amber-100/70'
                          }`}
                        >
                          {num} Bungkusan
                        </button>
                      ))}
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={packageCount}
                        onChange={(e) => setPackageCount(Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1)))}
                        className="w-20 min-h-[34px] px-2.5 py-1.5 text-xs rounded-lg border border-amber-300 bg-white font-mono font-bold text-center text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                        aria-label="Jumlah Pengemasan Custom"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                        Rincian Kemasan (Opsional)
                      </label>
                      <input
                        type="text"
                        placeholder="Contoh: 2 plastik kiloan + 1 hanger jas"
                        value={packageNotes}
                        onChange={(e) => setPackageNotes(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs rounded-xl border border-amber-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900 font-medium"
                      />
                    </div>
                  </div>
                )}

                {/* Khusus Tahap Cuci & Pengering: Pemilihan / Input Nomor Mesin */}
                {(isWashingNext || isDryingNext) && (
                  <div className="sm:col-span-2 p-3 bg-blue-50/60 rounded-xl border border-blue-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-blue-950">
                        {isWashingNext ? 'Nomor Mesin Cuci (Washer)' : 'Nomor Mesin Pengering (Dryer)'}
                      </label>
                      <span className="text-[10px] text-blue-700 font-semibold">Pilih cepat atau ketik manual</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(() => {
                        const targetType = isWashingNext ? 'WASHER' : 'DRYER';
                        const filtered = machines.filter((m) => m.machineType === targetType);
                        const list = filtered.length > 0
                          ? filtered
                          : (isWashingNext
                              ? ['W-01', 'W-02', 'W-03', 'W-04']
                              : ['D-01', 'D-02', 'D-03', 'D-04']
                            ).map((c) => ({ id: c, code: c, name: c, machineType: targetType, status: 'ACTIVE' as const }));

                        return list.map((m) => {
                          const isMaintenance = m.status === 'MAINTENANCE';
                          return (
                            <button
                              key={m.id || m.code}
                              type="button"
                              disabled={isMaintenance}
                              onClick={() => setMachineName(m.code)}
                              className={`px-3 py-1.5 min-h-[34px] text-xs font-black rounded-lg border transition-all cursor-pointer ${
                                machineName === m.code
                                  ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                                  : isMaintenance
                                  ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                                  : 'bg-white text-blue-900 border-blue-200 hover:bg-blue-100'
                              }`}
                              title={isMaintenance ? `${m.code} sedang servis` : m.name}
                            >
                              <span>{m.code}</span>
                              {isMaintenance && <span className="ml-1 text-[8px] text-rose-500 font-sans">(Servis)</span>}
                            </button>
                          );
                        });
                      })()}
                    </div>
                    <input
                      type="text"
                      placeholder={isWashingNext ? 'Contoh: W-01 atau Washer-02' : 'Contoh: D-01 atau Dryer-03'}
                      value={machineName}
                      onChange={(e) => setMachineName(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-xl border border-blue-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900 font-mono font-bold uppercase"
                    />
                  </div>
                )}

                {/* Khusus Tahap Penyerahan (Stage 11): Nama Pengambil */}
                {nextStage.key === 'HANDOVER' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Orang yang Mengambil Pakaian <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={pickedUpByName}
                      onChange={(e) => setPickedUpByName(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900 font-medium"
                    />
                  </div>
                )}

                {/* Catatan Operator */}
                <div className={nextStage.key === 'RACK_STORAGE' || nextStage.key === 'HANDOVER' ? 'sm:col-span-2' : ''}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Catatan QC / Kendala Tahapan (Opsional)
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Pakaian kancing lepas dari awal / noda kerah bersih sempurna"
                    value={stageNotes}
                    onChange={(e) => setStageNotes(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900 font-medium"
                  />
                </div>
              </div>

              {/* Notifikasi Khusus Handover: Sisa Tagihan Kasir & Pemilihan Metode Bayar */}
              {nextStage.key === 'HANDOVER' && needPayment && (
                <div className="p-3.5 bg-rose-50 rounded-2xl border border-rose-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-rose-900 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" /> Sisa Tagihan Wajib Dilunasi:
                    </span>
                    <span className="font-black text-sm text-rose-700">
                      Rp {remainingAmount.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-rose-200/80">
                    <label className="block text-[11px] font-bold text-rose-900 mb-1">
                      Metode Pembayaran Pelunasan
                    </label>
                    <div className="relative">
                      <select
                        value={handoverPaymentMethod}
                        onChange={(e) => setHandoverPaymentMethod(e.target.value as any)}
                        className="w-full px-3 py-1.5 pr-10 text-xs rounded-xl border border-rose-300 bg-white text-slate-800 font-semibold focus:outline-none appearance-none cursor-pointer"
                      >
                        <option value="CASH">Tunai (Cash)</option>
                        {isQrisActive && <option value="QRIS">QRIS Statis / Dinamis</option>}
                        {(bankTransferConfig ? bankTransferConfig.isActive !== false : true) && (
                          <option value="TRANSFER">Transfer Bank</option>
                        )}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  {handoverPaymentMethod === 'TRANSFER' && (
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
              )}

              {/* Peringatan Wajib Multi-Pengemasan saat Handover */}
              {requiresHandoverPkgCheck && (
                <div className="p-3.5 bg-amber-50 border-2 border-amber-400 rounded-2xl space-y-2.5 text-xs">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-black text-amber-950 uppercase tracking-tight">
                        PERHATIAN SERAH TERIMA: Nota ini terdiri dari {effectivePackageCount} Pengemasan / Bungkusan
                      </p>
                      <p className="text-[11px] text-amber-900 font-semibold">
                        Lokasi Rak: <span className="font-mono font-black">{order.rackCode || targetRackCode || '-'}</span>
                        {effectivePackageNotes ? ` • Rincian: ${effectivePackageNotes}` : ''}
                      </p>
                    </div>
                  </div>
                  <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={handoverPkgConfirmed}
                      onChange={(e) => setHandoverPkgConfirmed(e.target.checked)}
                      className="w-4 h-4 text-blue-900 rounded mt-0.5 cursor-pointer shrink-0"
                    />
                    <span className="text-[11px] font-bold text-slate-800 leading-snug">
                      Saya sudah mengecek seluruh {effectivePackageCount} bungkusan lengkap diserahkan ke pelanggan
                    </span>
                  </label>
                </div>
              )}

              {onPrintTag && (nextCanonKey === 'LABEL' || ['DROP_OFF', 'LABEL', 'SORTIR'].includes(canonicalCurrent)) && (
                <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-amber-950">
                      Siap Cetak Tag Keranjang Produksi
                    </div>
                    <p className="text-[11px] text-amber-900/90 leading-snug mt-0.5">
                      Cetak label QR nota via printer thermal Bluetooth/USB, RawBT Android, atau cetak sistem.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPrintTag(order)}
                    title="Cetak Tag Produksi via thermal Bluetooth/USB, RawBT Android, atau cetak sistem"
                    className="w-full sm:w-auto px-4 py-2 min-h-[38px] rounded-xl bg-white hover:bg-amber-100 border border-amber-300 text-amber-950 text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-2xs transition-colors"
                  >
                    <Tag className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                    <span>Cetak Tag Produksi</span>
                  </button>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
                <button
                  type="submit"
                  disabled={advancing || (requiresHandoverPkgCheck && !handoverPkgConfirmed)}
                  className="w-full sm:w-auto justify-center px-5 py-2.5 bg-blue-900 hover:bg-blue-800 text-white rounded-xl text-xs font-bold shadow-xs disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {advancing
                      ? 'Menyimpan Log...'
                      : `Selesaikan ${nextStage.label}`}
                  </span>
                </button>
              </div>
            </form>
          ) : null}

          {/* Tabel Log Audit Trail Riil (Responsif: Tabel Desktop + Kartu Vertikal Mobile) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5 min-w-0">
                <FileText className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                <span>Audit Trail Riwayat Pengerjaan Operator</span>
              </span>
              <span className="text-[10px] font-semibold text-slate-500 shrink-0 whitespace-nowrap">
                {logs.length} Log Tercatat
              </span>
            </div>

            {loadingLogs ? (
              <div className="p-6 text-center text-xs text-slate-400">Memuat log pengerjaan...</div>
            ) : logs.length === 0 ? (
              <div className="p-6 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-400">
                Belum ada log pengerjaan yang tercatat.
              </div>
            ) : (
              <>
                {/* Tampilan Desktop */}
                <div className="hidden sm:block border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 text-[10.5px] font-bold text-slate-600 border-b border-slate-100">
                      <tr>
                        <th className="py-2.5 px-3">Tahapan</th>
                        <th className="py-2.5 px-3">Operator Staf</th>
                        <th className="py-2.5 px-3">Waktu Selesai</th>
                        <th className="py-2.5 px-3">Durasi</th>
                        <th className="py-2.5 px-3">Catatan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px] text-slate-700">
                      {logs.map((lg) => {
                        const lgCanon = normalizeTrackerStage(lg.stage);
                        const dynStg = dynamicStepperStages.find((s) => normalizeTrackerStage(s.key) === lgCanon);
                        const fallbackStg = LAUNDRY_11_STAGES.find((s) => normalizeTrackerStage(s.key) === lgCanon);
                        const stgLabel = dynStg?.label || fallbackStg?.label || lg.stage;
                        return (
                          <tr key={lg.id} className="hover:bg-slate-50/50">
                            <td className="py-2 px-3 font-bold text-slate-900">
                              <div>{stgLabel}</div>
                              {lg.machineName && (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-blue-100 text-blue-900 text-[9.5px] font-mono font-bold mt-0.5">
                                  Mesin: {lg.machineName}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 font-semibold text-blue-950">
                              {lg.operatorName || 'Staf Kasir'}
                            </td>
                            <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                              {lg.completedAt ? new Date(lg.completedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '-'}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-600 whitespace-nowrap">
                              {lg.durationMinutes ? `${lg.durationMinutes} menit` : '-'}
                            </td>
                            <td className="py-2 px-3 text-slate-500 italic break-words max-w-[240px]">
                              {lg.notes || '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Tampilan Mobile */}
                <div className="sm:hidden space-y-2.5">
                  {logs.map((lg) => {
                    const lgCanon = normalizeTrackerStage(lg.stage);
                    const dynStg = dynamicStepperStages.find((s) => normalizeTrackerStage(s.key) === lgCanon);
                    const fallbackStg = LAUNDRY_11_STAGES.find((s) => normalizeTrackerStage(s.key) === lgCanon);
                    const stgLabel = dynStg?.label || fallbackStg?.label || lg.stage;
                    const completedTime = lg.completedAt
                      ? new Date(lg.completedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                      : null;

                    return (
                      <div key={lg.id} className="p-3 rounded-xl border border-slate-200 bg-white space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold text-slate-900 text-xs leading-snug min-w-0 flex-1">
                            {stgLabel}
                          </span>
                          {(completedTime || lg.durationMinutes) && (
                            <span className="shrink-0 whitespace-nowrap px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              {[
                                completedTime,
                                lg.durationMinutes ? `${lg.durationMinutes} mnt` : null,
                              ]
                                .filter(Boolean)
                                .join(' • ')}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
                          <span className="font-semibold text-blue-950 flex items-center gap-1 min-w-0">
                            <User className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{lg.operatorName || 'Staf Kasir'}</span>
                          </span>
                          {lg.machineName && (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-blue-100 text-blue-900 text-[9.5px] font-mono font-bold shrink-0">
                              Mesin: {lg.machineName}
                            </span>
                          )}
                        </div>

                        {lg.notes && (
                          <p className="text-[11px] text-slate-600 italic leading-relaxed break-words bg-slate-50 px-2.5 py-1.5 rounded-lg">
                            {lg.notes}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer Modal */}
        <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))] flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 sm:py-2 bg-white sm:bg-transparent border border-slate-200 sm:border-0 text-xs font-bold text-slate-700 hover:bg-slate-200 rounded-xl cursor-pointer transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
