import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  Search,
  Filter,
  Waves,
  Flame,
  Package,
  CheckCircle2,
  AlertTriangle,
  Check,
  Shield,
  Clock,
  Play,
  QrCode,
  AlertOctagon,
  RotateCcw,
  Archive,
  Wrench,
  Plus,
  Trash2,
  Edit2,
  X,
  Loader2,
  ChevronDown,
  ShieldAlert,
  Layers,
  Tag,
} from 'lucide-react';
import type { Outlet } from '../types/outlet';
import { api, authStorage } from '../services/api';
import type { LaundryQueueOrder, ProductionStageDefinition, LaundryMachine, LaundryRack } from '../types/laundry';
import { DEFAULT_PRODUCTION_STAGES } from '../types/laundry';
import { LaundrySortingModal } from '../components/LaundrySortingModal';
import { LaundryBarcodeScannerModal } from '../components/laundry/LaundryBarcodeScannerModal';
import { LaundryRewashModal } from '../components/laundry/LaundryRewashModal';
import { LaundryIncidentModal } from '../components/laundry/LaundryIncidentModal';
import { LaundryIncidentManagementModal } from '../components/laundry/LaundryIncidentManagementModal';
import { LaundryBatchBoardModal } from '../components/laundry/LaundryBatchBoardModal';
import { LaundryTagScannerModal } from '../components/laundry/LaundryTagScannerModal';
import { LaundryItemTrackingModal } from '../components/laundry/LaundryItemTrackingModal';
import { LaundryStageTrackerModal } from '../components/laundry/LaundryStageTrackerModal';
import { LaundryQcAndWeightModal } from '../components/laundry/LaundryQcAndWeightModal';
import { LaundryReceiptModal } from '../components/laundry/LaundryReceiptModal';
import { SmartProductionQueuePanel } from '../components/laundry/SmartProductionQueuePanel';
import { useDialog } from '../context/DialogContext';
import { FloatingToast } from '../components/ui';
import { getOutletBankTransferConfig } from '../utils/paymentMethod';
import { summarizeGarmentUnits } from '../utils/laundrySorting';
import {
  normalizeLaundryStageKey,
  mapStageToStationBucket,
  resolveOrderOperationalContext,
  pickPreferredRackCode,
  pickPreferredMachineCode,
  evaluateLaundrySlaStatus,
  compareOrdersBySlaPriority,
} from '../utils/laundryStageHelper';

const normalizeProdStage = normalizeLaundryStageKey;

interface LaundryProductionViewProps {
  activeOutlet: Outlet | null;
}

type StationFilter = 'ALL' | 'SORTING' | 'WASHING_DRYING' | 'IRONING_FOLDING' | 'PACKING_RACK';
type SlaFilter = 'ALL' | 'DUE_TODAY' | 'OVERDUE';

export const LaundryProductionView: React.FC<LaundryProductionViewProps> = ({ activeOutlet }) => {
  const dialog = useDialog();
  const [orders, setOrders] = useState<LaundryQueueOrder[]>([]);
  const [stages, setStages] = useState<ProductionStageDefinition[]>(DEFAULT_PRODUCTION_STAGES);
  const [loading, setLoading] = useState(true);
  const [activeStation, setActiveStation] = useState<StationFilter>('ALL');
  const [slaFilter, setSlaFilter] = useState<SlaFilter>('ALL');
  const [sortBy, setSortBy] = useState<'SLA_PRIORITY' | 'NEWEST'>('SLA_PRIORITY');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrderForSorting, setSelectedOrderForSorting] = useState<LaundryQueueOrder | null>(null);
  const [selectedOrderForRewash, setSelectedOrderForRewash] = useState<LaundryQueueOrder | null>(null);
  const [rewashModalOpen, setRewashModalOpen] = useState(false);
  const [advancingId, setAdvancingId] = useState<string | null>(null);
  const [selectedMachines, setSelectedMachines] = useState<Record<string, string>>({});
  const [packingPackageCounts, setPackingPackageCounts] = useState<Record<string, number>>({});
  const [packingPackageNotes, setPackingPackageNotes] = useState<Record<string, string>>({});
  const [packingRackCodes, setPackingRackCodes] = useState<Record<string, string>>({});
  const [racks, setRacks] = useState<LaundryRack[]>([]);
  const [stageTrackerModalOpen, setStageTrackerModalOpen] = useState(false);
  const [selectedOrderForTracker, setSelectedOrderForTracker] = useState<LaundryQueueOrder | null>(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [selectedOrderForReceipt, setSelectedOrderForReceipt] = useState<LaundryQueueOrder | null>(null);
  const [receiptInitialTab, setReceiptInitialTab] = useState<'RECEIPT' | 'PRODUCTION_TAG'>('PRODUCTION_TAG');
  const [qcModalOpen, setQcModalOpen] = useState(false);
  const [selectedOrderForQc, setSelectedOrderForQc] = useState<LaundryQueueOrder | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [selectedOrderForIncident, setSelectedOrderForIncident] = useState<LaundryQueueOrder | null>(null);
  const [incidentModalOpen, setIncidentModalOpen] = useState(false);
  const [incidentManagementOpen, setIncidentManagementOpen] = useState(false);

  // Core Phase 2 State
  const [productionViewTab, setProductionViewTab] = useState<'STATION' | 'PRIORITY_QUEUE'>('STATION');
  const [batchBoardModalOpen, setBatchBoardModalOpen] = useState(false);
  const [tagScannerModalOpen, setTagScannerModalOpen] = useState(false);
  const [itemTrackingModalOpen, setItemTrackingModalOpen] = useState(false);
  const [selectedOrderForTracking, setSelectedOrderForTracking] = useState<{
    id: string;
    invoiceNumber: string;
    customerName?: string;
  } | null>(null);
  const [selectedBatchOrderIds, setSelectedBatchOrderIds] = useState<string[]>([]);

  // Master Mesin (Washer / Dryer)
  const [machines, setMachines] = useState<LaundryMachine[]>([]);
  const [loadingMachines, setLoadingMachines] = useState(false);
  const [manageMachinesModalOpen, setManageMachinesModalOpen] = useState(false);
  const [editingMachine, setEditingMachine] = useState<LaundryMachine | null>(null);
  const [machineFormCode, setMachineFormCode] = useState('');
  const [machineFormName, setMachineFormName] = useState('');
  const [machineFormType, setMachineFormType] = useState<'WASHER' | 'DRYER'>('WASHER');
  const [machineFormCapacity, setMachineFormCapacity] = useState('10');
  const [machineFormStatus, setMachineFormStatus] = useState<'ACTIVE' | 'MAINTENANCE' | 'INACTIVE'>('ACTIVE');
  const [savingMachine, setSavingMachine] = useState(false);

  const currentUser = authStorage.getUser();
  const canManageMachines = Boolean(
    currentUser && ['OWNER', 'ADMIN', 'SUPERVISOR'].includes(currentUser.role)
  );

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setFeedback({ message, type });
  };

  const fetchData = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [ordersRes, stagesRes, machinesRes, racksRes] = await Promise.all([
        api.getLaundryOrders(activeOutlet?.id),
        api.getLaundryStageSettings ? api.getLaundryStageSettings().catch(() => null) : Promise.resolve(null),
        api.getLaundryMachines(activeOutlet?.id).catch(() => null),
        api.getLaundryRacks(activeOutlet?.id).catch(() => null),
      ]);

      if (ordersRes.status === 'success' && Array.isArray(ordersRes.data)) {
        setOrders(ordersRes.data);
      }
      if (stagesRes && stagesRes.status === 'success' && Array.isArray(stagesRes.data)) {
        setStages(stagesRes.data);
      }
      if (machinesRes && machinesRes.status === 'success' && Array.isArray(machinesRes.data)) {
        setMachines(machinesRes.data);
      }
      if (racksRes && racksRes.status === 'success' && Array.isArray(racksRes.data)) {
        setRacks(racksRes.data);
      }
    } catch (err: any) {
      console.error('Error fetching production data:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const refreshMachines = async () => {
    try {
      setLoadingMachines(true);
      const res = await api.getLaundryMachines(activeOutlet?.id);
      if (res.status === 'success' && Array.isArray(res.data)) {
        setMachines(res.data);
      }
    } catch {
      // Ignore
    } finally {
      setLoadingMachines(false);
    }
  };

  const handleSaveMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!machineFormCode.trim() || !machineFormName.trim()) {
      dialog.toast('Kode dan nama mesin wajib diisi', 'error');
      return;
    }
    setSavingMachine(true);
    try {
      if (editingMachine) {
        const res = await api.updateLaundryMachine(editingMachine.id, {
          name: machineFormName.trim(),
          machineType: machineFormType,
          capacityKg: parseFloat(machineFormCapacity) || 10,
          status: machineFormStatus,
        });
        if (res.status === 'success') {
          showToast(`Mesin ${machineFormCode} berhasil diperbarui!`);
          refreshMachines();
          setEditingMachine(null);
          setMachineFormCode('');
          setMachineFormName('');
        } else {
          dialog.toast(res.message || 'Gagal memperbarui mesin', 'error');
        }
      } else {
        const res = await api.createLaundryMachine({
          outletId: activeOutlet?.id,
          code: machineFormCode.trim().toUpperCase(),
          name: machineFormName.trim(),
          machineType: machineFormType,
          capacityKg: parseFloat(machineFormCapacity) || 10,
          status: machineFormStatus,
        });
        if (res.status === 'success') {
          showToast(`Mesin baru ${machineFormCode} berhasil ditambahkan!`);
          refreshMachines();
          setMachineFormCode('');
          setMachineFormName('');
        } else {
          dialog.toast(res.message || 'Gagal menambahkan mesin', 'error');
        }
      }
    } catch (err: any) {
      dialog.toast(err.message || 'Terjadi kesalahan sistem', 'error');
    } finally {
      setSavingMachine(false);
    }
  };

  const handleToggleMachineStatus = async (machine: LaundryMachine) => {
    const nextStatus = machine.status === 'ACTIVE' ? 'MAINTENANCE' : 'ACTIVE';
    try {
      const res = await api.updateLaundryMachine(machine.id, { status: nextStatus });
      if (res.status === 'success') {
        showToast(`Status mesin ${machine.code} diubah menjadi ${nextStatus === 'ACTIVE' ? 'Aktif' : 'Maintenance'}`);
        refreshMachines();
      }
    } catch (err: any) {
      dialog.toast(err.message || 'Gagal mengubah status mesin', 'error');
    }
  };

  const handleDeleteMachine = async (machine: LaundryMachine) => {
    const confirmed = await dialog.confirm({
      title: 'Hapus Mesin',
      message: `Yakin ingin menghapus mesin ${machine.code} (${machine.name})?`,
      variant: 'danger',
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
    });
    if (!confirmed) return;
    try {
      const res = await api.deleteLaundryMachine(machine.id);
      if (res.status === 'success') {
        showToast(`Mesin ${machine.code} berhasil dihapus`);
        refreshMachines();
      }
    } catch (err: any) {
      dialog.toast(err.message || 'Gagal menghapus mesin', 'error');
    }
  };

  useEffect(() => {
    fetchData(false);

    const handleSyncEvent = () => {
      fetchData(true);
    };
    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        fetchData(true);
      }
    };
    const pollInterval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchData(true);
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

  // Evaluasi Status SLA Pesanan
  const getSlaStatus = (order: LaundryQueueOrder) => evaluateLaundrySlaStatus(order);

  // Statistik SLA (khusus antrean kerja workshop aktif)
  const slaStats = useMemo(() => {
    let dueTodayCount = 0;
    let overdueCount = 0;
    orders.forEach((o) => {
      if (o.status === 'COMPLETED' || o.status === 'READY_FOR_PICKUP') return;
      if (normalizeProdStage(o.currentStage) === 'RACK_STORAGE') return;
      const sla = getSlaStatus(o);
      if (sla === 'OVERDUE') overdueCount++;
      else if (sla === 'DUE_TODAY') dueTodayCount++;
    });
    return { dueTodayCount, overdueCount };
  }, [orders]);

  const getOrderStageContext = (order: LaundryQueueOrder) =>
    resolveOrderOperationalContext(order, stages);

  const mapStageToStation = (rawKey?: string | null): Exclude<StationFilter, 'ALL'> =>
    mapStageToStationBucket(rawKey, stages);

  // Filter Antrean Berdasarkan Stasiun Kerja, SLA & Pencarian (Fokus Workshop: exclude yang sudah masuk rak/selesai)
  const filteredOrders = useMemo(() => {
    const matched = orders.filter((order) => {
      if (order.status === 'COMPLETED' || order.status === 'READY_FOR_PICKUP') return false;
      if (normalizeProdStage(order.currentStage) === 'RACK_STORAGE') return false;

      // Filter SLA
      if (slaFilter !== 'ALL') {
        const sla = getSlaStatus(order);
        if (slaFilter === 'OVERDUE' && sla !== 'OVERDUE') return false;
        if (slaFilter === 'DUE_TODAY' && sla !== 'DUE_TODAY') return false;
      }

      // Filter Pencarian (seragam dengan Antrean: nota, nama, HP, rak, layanan)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesInv = order.invoiceNumber.toLowerCase().includes(q);
        const matchesCust = order.customerName.toLowerCase().includes(q);
        const matchesPhone = Boolean(order.customerPhone && order.customerPhone.toLowerCase().includes(q));
        const matchesRack = Boolean(order.rackCode && order.rackCode.toLowerCase().includes(q));
        const matchesSrv =
          order.serviceName.toLowerCase().includes(q) ||
          Boolean(order.serviceSummary && order.serviceSummary.toLowerCase().includes(q));
        if (!matchesInv && !matchesCust && !matchesPhone && !matchesRack && !matchesSrv) return false;
      }

      if (activeStation === 'ALL') return true;
      const ctx = getOrderStageContext(order);
      return mapStageToStation(ctx.stationStageKey) === activeStation;
    });

    if (sortBy === 'SLA_PRIORITY') {
      return [...matched].sort(compareOrdersBySlaPriority);
    }
    return matched;
  }, [orders, activeStation, slaFilter, searchQuery, stages, sortBy]);

  // Statistik Cepat Stasiun
  const stats = useMemo(() => {
    let sortingCount = 0;
    let washDryCount = 0;
    let ironFoldCount = 0;
    let packRackCount = 0;

    orders.forEach((o) => {
      if (o.status === 'COMPLETED' || o.status === 'READY_FOR_PICKUP') return;
      if (normalizeProdStage(o.currentStage) === 'RACK_STORAGE') return;
      const station = mapStageToStation(getOrderStageContext(o).stationStageKey);
      if (station === 'SORTING') sortingCount++;
      else if (station === 'WASHING_DRYING') washDryCount++;
      else if (station === 'IRONING_FOLDING') ironFoldCount++;
      else if (station === 'PACKING_RACK') packRackCount++;
    });

    return {
      total: sortingCount + washDryCount + ironFoldCount + packRackCount,
      sortingCount,
      washDryCount,
      ironFoldCount,
      packRackCount,
    };
  }, [orders, stages]);

  // Fungsi Eksekusi Mulai / Selesaikan Tahap SOP
  const handleStageAction = async (
    order: LaundryQueueOrder,
    targetStageObj: { key: string; name: string },
    action: 'START' | 'COMPLETE'
  ) => {
    const targetStageKey = targetStageObj.key;
    const canonTarget = normalizeProdStage(targetStageKey);
    const isTargetRack = canonTarget === 'RACK_STORAGE';
    const isPackingStage = canonTarget === 'PENGEMASAN' || isTargetRack;
    const targetOrderId = order.orderId || order.id;

    try {
      setAdvancingId(order.id);
      const isWashing = canonTarget === 'CUCI';
      const isDrying = canonTarget === 'KERING';
      const ctx = getOrderStageContext(order);
      const machine =
        selectedMachines[order.id] ||
        ctx.activeMachine ||
        (isWashing
          ? pickPreferredMachineCode(machines, 'WASHER') || undefined
          : isDrying
          ? pickPreferredMachineCode(machines, 'DRYER') || undefined
          : undefined);
      const pkgCount = isPackingStage
        ? Math.max(1, packingPackageCounts[order.id] ?? order.packageCount ?? 1)
        : undefined;
      const pkgNote = isPackingStage
        ? (packingPackageNotes[order.id] ?? order.packageNotes ?? '')
        : undefined;
      const chosenRack = isTargetRack
        ? (packingRackCodes[order.id] ?? pickPreferredRackCode(order.rackCode, racks)).trim() || undefined
        : undefined;

      const res = await api.advanceLaundryStage(targetOrderId, {
        nextStage: targetStageKey,
        action,
        machineName: machine,
        ...(isPackingStage
          ? {
              packageCount: pkgCount,
              packageNotes: pkgNote && pkgNote.trim() ? pkgNote.trim() : null,
            }
          : {}),
        ...(action === 'COMPLETE' && isTargetRack && chosenRack
          ? {
              rackCode: chosenRack,
            }
          : {}),
        notes:
          action === 'START'
            ? machine
              ? `Mulai proses ${targetStageObj.name} pada mesin ${machine}`
              : `Mulai proses ${targetStageObj.name}`
            : isTargetRack
            ? chosenRack
              ? `Pengemasan selesai (${pkgCount || 1} bungkusan) -> masuk Rak ${chosenRack}`
              : `Pengemasan selesai (${pkgCount || 1} bungkusan) -> Siap Diambil`
            : machine
            ? `Proses ${targetStageObj.name} pada mesin ${machine} selesai`
            : `Proses ${targetStageObj.name} selesai`,
      });
      if (res.status === 'success') {
        showToast(
          action === 'START'
            ? `Nota ${order.invoiceNumber}: mulai memproses ${targetStageObj.name}${machine ? ` (${machine})` : ''}`
            : isTargetRack
            ? `Nota ${order.invoiceNumber} selesai diproses${chosenRack ? ` & masuk ke Rak ${chosenRack}` : ''} (${pkgCount || 1} bungkusan)`
            : `Nota ${order.invoiceNumber}: ${targetStageObj.name} selesai dikerjakan`
        );
        fetchData(true);
        window.dispatchEvent(new CustomEvent('wellpos:laundry_stage_updated'));
      } else {
        showToast(res.message || 'Gagal memperbarui tahapan', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Terjadi kesalahan sistem', 'error');
    } finally {
      setAdvancingId(null);
    }
  };

  return (
    <div className="space-y-4 pb-28 sm:pb-16 font-sans animate-fadeIn">
      {/* Header Command Card Proporsional */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-2xs space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-blue-900 text-white flex items-center justify-center shadow-sm shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-xl font-black text-slate-900 tracking-tight">
                  Stasiun Produksi &amp; Pabrikasi
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-50 text-blue-900 border border-blue-200 whitespace-nowrap shrink-0">
                  Mode Operator Stasiun
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed max-w-2xl">
                Ruang kerja tim produksi (cuci, kering, setrika, sortir, &amp; packing) terisolasi dari transaksi kasir.
              </p>
            </div>
          </div>

          {/* Segmented Mode Switcher: Stasiun Workshop vs Prioritas SLA & Batch */}
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 shrink-0 self-start lg:self-center">
            <button
              type="button"
              onClick={() => setProductionViewTab('STATION')}
              className={`py-1.5 px-3 rounded-lg text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                productionViewTab === 'STATION'
                  ? 'bg-white text-blue-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Stasiun Workshop</span>
            </button>
            <button
              type="button"
              onClick={() => setProductionViewTab('PRIORITY_QUEUE')}
              className={`py-1.5 px-3 rounded-lg text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                productionViewTab === 'PRIORITY_QUEUE'
                  ? 'bg-white text-blue-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Prioritas SLA &amp; Batch</span>
            </button>
          </div>
        </div>

        {/* Toolbar Pencarian & Aksi Workshop */}
        <div className="pt-3 border-t border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
          <div className="relative w-full xl:max-w-[235px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nota, pelanggan, layanan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 h-10 text-[13px] font-medium rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-900 focus:ring-2 focus:ring-blue-900/10 focus:outline-none transition-all"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:flex-wrap">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 bg-blue-900 hover:bg-blue-800 text-white rounded-xl text-xs font-extrabold shadow-xs transition-all cursor-pointer shrink-0 active:scale-95 whitespace-nowrap"
              title="Pindai QR / Barcode Nota dengan Scanner USB atau Kamera"
            >
              <QrCode className="w-4 h-4 text-blue-200" />
              <span>Scan Nota</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedBatchOrderIds([]);
                setBatchBoardModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 active:scale-95 whitespace-nowrap"
              title="Kelola & Jalankan Batch Mesin Cuci/Dryer"
            >
              <Layers className="w-4 h-4 text-sky-700" />
              <span>Batch Mesin</span>
            </button>

            <button
              type="button"
              onClick={() => setTagScannerModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 active:scale-95 whitespace-nowrap"
              title="Pindai Tag QR/Barcode Satuan Pakaian"
            >
              <Tag className="w-4 h-4 text-blue-700" />
              <span>Scan Tag</span>
            </button>

            {canManageMachines && (
              <button
                type="button"
                onClick={() => {
                  setEditingMachine(null);
                  setMachineFormCode('');
                  setMachineFormName('');
                  setMachineFormType('WASHER');
                  setMachineFormCapacity('10');
                  setMachineFormStatus('ACTIVE');
                  setManageMachinesModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 active:scale-95 whitespace-nowrap"
                title="Kelola Master Nomor & Status Mesin Outlet"
              >
                <Wrench className="w-4 h-4 text-slate-500" />
                <span>Mesin ({machines.length})</span>
              </button>
            )}

            {canManageMachines && (
              <button
                type="button"
                onClick={() => setIncidentManagementOpen(true)}
                className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 h-10 px-3.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 active:scale-95 whitespace-nowrap"
                title="Manajemen Insiden Produksi & Komplain Ganti Rugi"
              >
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                <span>Insiden ({orders.reduce((sum, o) => sum + (o.incidentCount || 0), 0)})</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {productionViewTab === 'PRIORITY_QUEUE' ? (
        <SmartProductionQueuePanel
          activeOutletId={activeOutlet?.id || ''}
          onOpenBatchWithOrders={(orderIds) => {
            setSelectedBatchOrderIds(orderIds);
            setBatchBoardModalOpen(true);
          }}
          onOpenItemTracking={(order) => {
            setSelectedOrderForTracking(order);
            setItemTrackingModalOpen(true);
          }}
        />
      ) : (
        <>
      {/* Kartu KPI Interaktif Stasiun (Klik untuk filter / klik ulang untuk Semua Stasiun) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {[
          {
            key: 'SORTING' as const,
            title: '1. Sortir & QC',
            subtitle: 'Hitung helai & kendala',
            count: stats.sortingCount,
            accent: 'bg-blue-600',
            icon: <Filter className="w-4 h-4" />,
            iconColor: 'text-blue-900',
            activeSub: 'text-blue-200',
          },
          {
            key: 'WASHING_DRYING' as const,
            title: '2. Cuci & Kering',
            subtitle: 'Mesin washer & dryer',
            count: stats.washDryCount,
            accent: 'bg-indigo-600',
            icon: <Waves className="w-4 h-4" />,
            iconColor: 'text-indigo-600',
            activeSub: 'text-indigo-200',
          },
          {
            key: 'IRONING_FOLDING' as const,
            title: '3. Setrika & Lipat',
            subtitle: 'Boiler uap & folding',
            count: stats.ironFoldCount,
            accent: 'bg-amber-500',
            icon: <Flame className="w-4 h-4" />,
            iconColor: 'text-amber-600',
            activeSub: 'text-amber-200',
          },
          {
            key: 'PACKING_RACK' as const,
            title: '4. Packing & Rak',
            subtitle: 'Parfum, segel & rak',
            count: stats.packRackCount,
            accent: 'bg-emerald-600',
            icon: <Package className="w-4 h-4" />,
            iconColor: 'text-emerald-600',
            activeSub: 'text-emerald-200',
          },
        ].map((card) => {
          const isSelected = activeStation === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setActiveStation((prev) => (prev === card.key ? 'ALL' : card.key))}
              className={`relative overflow-hidden text-left p-3 sm:p-3.5 rounded-2xl border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-blue-900 text-white border-blue-900 shadow-md shadow-blue-900/15'
                  : 'bg-white border-slate-200 hover:border-blue-300 text-slate-800 shadow-2xs'
              }`}
              title={`Filter ${card.title} (klik ulang untuk Semua Stasiun)`}
            >
              <span className={`absolute top-0 left-0 right-0 h-1 ${isSelected ? 'bg-amber-400' : card.accent}`} />
              <div className="flex items-center justify-between gap-2 mb-1 pt-0.5">
                <span className={isSelected ? card.activeSub : card.iconColor}>{card.icon}</span>
                <span className={`font-mono text-lg sm:text-xl font-black leading-none ${isSelected ? 'text-white' : 'text-slate-900'}`}>
                  {card.count}
                </span>
              </div>
              <div className="font-extrabold text-xs leading-snug">{card.title}</div>
              <div className={`text-[10.5px] leading-snug mt-0.5 ${isSelected ? card.activeSub : 'text-slate-500'}`}>
                {card.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* Bar Filter Tunggal Terpadu: Semua Stasiun + SLA + Ringkasan Jumlah */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 overflow-x-auto md:overflow-visible scrollbar-none flex-nowrap md:flex-wrap pb-0.5 max-w-full">
          <button
            type="button"
            onClick={() => setActiveStation('ALL')}
            className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              activeStation === 'ALL'
                ? 'bg-blue-900 text-white shadow-2xs'
                : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <span>Semua Stasiun</span>
            <span
              className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                activeStation === 'ALL' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {stats.total}
            </span>
          </button>

          <span className="h-4 w-px bg-slate-200 shrink-0 hidden sm:inline-block" />

          <button
            type="button"
            onClick={() => setSlaFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              slaFilter === 'ALL'
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <span>Semua Jadwal</span>
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-black/15">
              {stats.total}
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

        <span className="text-xs text-slate-400 font-semibold">
          Menampilkan {filteredOrders.length} nota cucian aktif
        </span>
      </div>

      {/* Grid Kartu Pengerjaan Stasiun (Proporsional: 1 col mobile, 2 col tablet/laptop, 3 col wide desktop) */}
      {loading ? (
        <div className="p-16 text-center text-slate-400 bg-white rounded-3xl border border-slate-200">
          <div className="inline-block w-8 h-8 border-3 border-blue-900 border-t-transparent rounded-full animate-spin mb-3" />
          <p className="font-bold text-sm">Memuat antrean stasiun produksi...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="p-14 text-center bg-white border border-slate-200 rounded-3xl space-y-2 shadow-2xs">
          <CheckCircle2 className="w-11 h-11 text-emerald-500 mx-auto" />
          <h3 className="font-black text-slate-800 text-base">Tidak Ada Antrean di Stasiun Ini</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {slaFilter !== 'ALL'
              ? 'Tidak ada pesanan cucian yang sesuai dengan filter SLA yang dipilih.'
              : 'Seluruh cucian pada stasiun ini sudah selesai dikerjakan atau berpindah ke stasiun berikutnya.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4 items-stretch">
          {filteredOrders.map((order) => {
            const stageCtx = getOrderStageContext(order);
            const canonStage = stageCtx.canonCurrent;
            const targetStage = stageCtx.targetStage;
            const targetCanon = targetStage ? normalizeProdStage(targetStage.key) : canonStage;
            const isInProgress = stageCtx.mode === 'IN_PROGRESS';
            const needsMandatoryLabel = !stageCtx.isLabelDone && !order.isSorted && canonStage === 'LABEL';
            const needsSorting = !order.isSorted && !needsMandatoryLabel;
            const isNextTargetRack = targetCanon === 'RACK_STORAGE';
            const isAtSorting =
              canonStage === 'DROP_OFF' || canonStage === 'LABEL' || canonStage === 'SORTIR';
            const isWashing = targetCanon === 'CUCI';
            const isDrying = targetCanon === 'KERING';
            const isAtPacking = targetCanon === 'PENGEMASAN';
            const showPackingAndRackBox =
              !needsMandatoryLabel &&
              !needsSorting &&
              (isAtPacking || isNextTargetRack);
            const cardPkgCount = packingPackageCounts[order.id] ?? order.packageCount ?? 1;
            const cardPkgNotes = packingPackageNotes[order.id] ?? order.packageNotes ?? '';
            const defaultRackCode = pickPreferredRackCode(order.rackCode, racks);
            const cardRackCode = packingRackCodes[order.id] ?? defaultRackCode;
            const isAdvancing = advancingId === order.id;
            const slaStatus = getSlaStatus(order);
            const currentMachineTag =
              selectedMachines[order.id] ||
              stageCtx.activeMachine ||
              (isWashing
                ? pickPreferredMachineCode(machines, 'WASHER')
                : isDrying
                ? pickPreferredMachineCode(machines, 'DRYER')
                : '');

            const resolvedBadgeName = stageCtx.productionBadgeLabel;

            const stageBadgeClass = isInProgress
              ? 'bg-blue-900 hover:bg-blue-800 text-white border-blue-900'
              : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300';

            return (
              <div
                key={order.id}
                className={`bg-white rounded-3xl border p-4 sm:p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between space-y-3 sm:space-y-4 ${
                  slaStatus === 'OVERDUE'
                    ? 'border-rose-300 ring-1 ring-rose-200'
                    : slaStatus === 'DUE_TODAY'
                    ? 'border-amber-300'
                    : 'border-slate-200'
                }`}
              >
                {/* Header Kartu */}
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="font-mono text-xs font-black text-blue-950 block whitespace-nowrap">
                        {order.invoiceNumber}
                      </span>
                      <h4 className="font-black text-slate-900 text-sm leading-snug break-words">{order.customerName}</h4>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0 max-w-[48%]">
                      {Boolean(order.defectNotes && order.defectNotes.includes('[REWASH/GARANSI:')) && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-rose-600 text-white border border-rose-700 flex items-center gap-1 shadow-2xs">
                          <RotateCcw className="w-2.5 h-2.5 shrink-0" />
                          <span>GARANSI / REWASH</span>
                        </span>
                      )}

                      {Boolean(order.hasOpenIncident || (order.incidentCount && order.incidentCount > 0)) && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-1 shadow-2xs">
                          <ShieldAlert className="w-2.5 h-2.5 text-rose-600 shrink-0" />
                          <span>Insiden ({order.incidentCount || 1})</span>
                        </span>
                      )}

                      {(order.packageCount || 1) > 1 && (
                        <span
                          title={order.packageNotes || undefined}
                          className="px-2 py-0.5 rounded-full text-[9.5px] font-black bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1"
                        >
                          <Package className="w-2.5 h-2.5 text-amber-700 shrink-0" />
                          <span>{order.packageCount} Bungkusan</span>
                        </span>
                      )}

                      {/* SLA Alert Badge */}
                      {slaStatus === 'OVERDUE' ? (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-300 flex items-center gap-1 whitespace-nowrap">
                          <AlertOctagon className="w-2.5 h-2.5 text-rose-600 shrink-0" />
                          <span>Terlambat SLA</span>
                        </span>
                      ) : slaStatus === 'DUE_TODAY' ? (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-300 flex items-center gap-1 whitespace-nowrap">
                          <Clock className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                          <span>Hari Ini</span>
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Badge Tahapan Aktif Full-Width (Anti-Terpotong & Anti-Menyempitkan Header) */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOrderForTracker(order);
                      setStageTrackerModalOpen(true);
                    }}
                    title="Klik untuk melihat Detail SOP, Check-in Operator & Audit Trail"
                    className={`w-full px-3 py-1.5 rounded-xl text-[10.5px] font-black uppercase tracking-wide border cursor-pointer transition-colors flex items-start justify-between gap-2 text-left leading-snug ${stageBadgeClass}`}
                  >
                    <span className="inline-flex items-start gap-1.5 min-w-0 flex-1">
                      <Clock
                        className={`w-3 h-3 animate-spin shrink-0 mt-0.5 ${
                          isInProgress ? 'text-sky-300' : 'text-amber-600'
                        }`}
                      />
                      <span className="break-words">{resolvedBadgeName}</span>
                    </span>
                    <span className={`text-[9px] font-extrabold uppercase shrink-0 mt-0.5 ${isInProgress ? 'text-sky-200' : 'text-blue-800'}`}>
                      Detail
                    </span>
                  </button>

                  {/* Info Layanan & Timbangan */}
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs space-y-1">
                    <div className="flex items-start justify-between gap-2 font-bold text-slate-700">
                      <span className="min-w-0 flex-1 leading-snug break-words" title={order.serviceSummary || order.serviceName}>
                        {order.serviceSummary || order.serviceName}
                      </span>
                      <span className="font-mono text-blue-950 font-black shrink-0">
                        {order.totalWeightKg ? `${order.totalWeightKg} Kg` : `${order.totalPieces} Pcs`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Aroma Parfum:</span>
                      <span className="font-semibold text-purple-900">{order.perfumeVariant || 'Tanpa Parfum'}</span>
                    </div>
                    {order.rackCode && (
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>Slot Rak Simpan:</span>
                        <span className="font-mono font-black text-emerald-800">{order.rackCode}</span>
                      </div>
                    )}
                    {order.estimatedReadyAt && (
                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5 border-t border-slate-200/60">
                        <span>Target Selesai:</span>
                        <span className={`font-mono font-bold ${
                          slaStatus === 'OVERDUE' ? 'text-rose-700' : slaStatus === 'DUE_TODAY' ? 'text-amber-800' : 'text-slate-700'
                        }`}>
                          {new Date(order.estimatedReadyAt).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Status Sortir & QC Alert */}
                  {order.isSorted ? (
                    <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-[11px] text-emerald-900 flex items-center justify-between">
                      <span className="font-bold flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Sortir Selesai ({summarizeGarmentUnits(order.garmentCounts, order.totalPieces).formatted})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedOrderForSorting(order)}
                        className="text-[10px] font-extrabold text-blue-900 underline hover:text-blue-950 cursor-pointer p-1"
                      >
                        Lihat Helai
                      </button>
                    </div>
                  ) : isAtSorting ? (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Belum dihitung sortir helai pakaian</span>
                    </div>
                  ) : null}

                  {/* Warning jika ada defect */}
                  {Array.isArray(order.defects) && order.defects.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-900 space-y-1">
                      <div className="font-extrabold flex items-center gap-1">
                        <Shield className="w-3.5 h-3.5 text-rose-600" />
                        <span>Catatan QC Kendala:</span>
                      </div>
                      <div className="text-[10px] text-rose-800 italic">
                        {order.defectNotes || order.defects.join(', ')}
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Action Buttons with Mobile-Ergonomic Touch Targets (>= 44px) */}
                <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
                  {showPackingAndRackBox && (
                    <div className="w-full bg-amber-50/80 p-2.5 rounded-2xl border border-amber-200 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-amber-950">
                        <span className="flex items-center gap-1">
                          <Package className="w-3.5 h-3.5 text-amber-700" />
                          <span>Jumlah Pengemasan / Bungkusan</span>
                        </span>
                        <span className="font-mono font-black text-amber-900">{cardPkgCount} koli</span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[1, 2, 3, 4].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() =>
                              setPackingPackageCounts((prev) => ({ ...prev, [order.id]: num }))
                            }
                            className={`px-2.5 py-1 min-h-[30px] rounded-lg text-[11px] font-black border transition-all cursor-pointer ${
                              cardPkgCount === num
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
                          value={cardPkgCount}
                          onChange={(e) => {
                            const val = Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1));
                            setPackingPackageCounts((prev) => ({ ...prev, [order.id]: val }));
                          }}
                          className="w-16 px-2 py-1 text-[11px] rounded-lg border border-amber-300 bg-white font-mono font-bold text-center text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                          aria-label="Jumlah Pengemasan Custom"
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="Catatan rincian kemasan (cth: 2 plastik + 1 hanger)"
                        value={cardPkgNotes}
                        onChange={(e) =>
                          setPackingPackageNotes((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 text-[11px] rounded-xl border border-amber-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
                      />
                      <div>
                        <label className="block text-[11px] font-bold text-amber-950 mb-1">
                          Alokasi Kode Rak Simpan
                        </label>
                        {racks.length > 0 ? (
                          <div className="relative">
                            <select
                              value={cardRackCode}
                              onChange={(e) =>
                                setPackingRackCodes((prev) => ({ ...prev, [order.id]: e.target.value }))
                              }
                              aria-label="Alokasi Kode Rak Simpan"
                              className="w-full px-2.5 py-1.5 pr-10 text-xs rounded-xl border border-amber-300 bg-white font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900 appearance-none cursor-pointer"
                            >
                              {cardRackCode && !racks.some((r) => r.code === cardRackCode) && (
                                <option value={cardRackCode}>{cardRackCode}</option>
                              )}
                              {racks.map((r) => {
                                const isFull = (r.currentCount || 0) >= (r.capacity || 1);
                                return (
                                  <option key={r.id} value={r.code}>
                                    {r.code} ({r.name}) — Slot: {r.currentCount || 0}/{r.capacity}
                                    {isFull ? ' [Penuh]' : ''}
                                  </option>
                                );
                              })}
                            </select>
                            <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                          </div>
                        ) : (
                          <input
                            type="text"
                            placeholder="Ketik kode rak opsional (belum ada master rak)"
                            value={cardRackCode}
                            onChange={(e) =>
                              setPackingRackCodes((prev) => ({
                                ...prev,
                                [order.id]: e.target.value.toUpperCase(),
                              }))
                            }
                            aria-label="Alokasi Kode Rak Simpan"
                            className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-amber-300 bg-white font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900"
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {!needsMandatoryLabel && !needsSorting && (isWashing || isDrying) && (
                    <div className="w-full bg-slate-50 p-2.5 rounded-2xl border border-slate-200/80">
                      <div className="flex items-center justify-between text-[11px] mb-2 font-bold text-slate-600">
                        <span>Pilih Nomor Mesin ({isWashing ? 'Cuci' : 'Pengering'}):</span>
                        <span className="font-mono font-black text-blue-900 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                          {currentMachineTag || 'Opsional'}
                        </span>
                      </div>
                      {(() => {
                        const targetType = isWashing ? 'WASHER' : 'DRYER';
                        const machineList = machines.filter((m) => m.machineType === targetType);
                        if (machineList.length === 0) {
                          return (
                            <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2 bg-white px-2.5 py-2 rounded-xl border border-slate-200">
                              <span>
                                Belum ada mesin {isWashing ? 'cuci' : 'pengering'} terdaftar.
                              </span>
                              {canManageMachines && (
                                <button
                                  type="button"
                                  onClick={() => setManageMachinesModalOpen(true)}
                                  className="text-blue-900 font-bold underline shrink-0 cursor-pointer"
                                >
                                  Kelola Mesin
                                </button>
                              )}
                            </div>
                          );
                        }
                        return (
                          <div className="grid grid-cols-4 gap-1.5">
                            {machineList.map((m) => {
                              const isSelected = currentMachineTag === m.code;
                              const isMaintenance = m.status === 'MAINTENANCE';
                              return (
                                <button
                                  key={m.id || m.code}
                                  type="button"
                                  disabled={isMaintenance}
                                  onClick={() => setSelectedMachines((prev) => ({ ...prev, [order.id]: m.code }))}
                                  className={`py-1.5 text-center font-mono font-black text-xs rounded-xl transition-all cursor-pointer relative ${
                                    isSelected
                                      ? 'bg-blue-900 text-white shadow-xs'
                                      : isMaintenance
                                      ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-60'
                                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                                  }`}
                                  title={isMaintenance ? `${m.code} sedang servis / maintenance` : m.name}
                                >
                                  {m.code}
                                  {isMaintenance && (
                                    <span className="block text-[8px] font-sans font-bold text-rose-500 leading-none">
                                      Servis
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 sm:flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOrderForTracker(order);
                        setStageTrackerModalOpen(true);
                      }}
                      className="h-9 min-h-[38px] px-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0"
                      title="Lihat alur SOP, input nama operator, dan Audit Trail"
                    >
                      <Layers className="w-3.5 h-3.5 text-blue-800 shrink-0" />
                      <span>Detail SOP</span>
                    </button>

                    {(canonStage === 'DROP_OFF' || canonStage === 'LABEL' || canonStage === 'SORTIR') && (
                      <button
                        type="button"
                        onClick={() => {
                          setStageTrackerModalOpen(false);
                          setSelectedOrderForTracker(null);
                          setSelectedOrderForReceipt(order);
                          setReceiptInitialTab('PRODUCTION_TAG');
                          setReceiptModalOpen(true);
                        }}
                        className="h-9 min-h-[38px] px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0"
                        title="Cetak Tag Produksi (Keranjang) via Thermal Bluetooth/USB, RawBT Android, atau Cetak Sistem"
                      >
                        <Tag className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                        <span>Cetak Tag</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOrderForQc(order);
                        setQcModalOpen(true);
                      }}
                      className={`h-9 min-h-[38px] px-2.5 rounded-xl border font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0 ${
                        (order as any).qcStatus === 'PASSED'
                          ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-200'
                          : 'bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-900 border-slate-200 hover:border-blue-200'
                      }`}
                      title="Input QC Checklist & Timbang Berat Final Pasca-Cuci"
                    >
                      <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${(order as any).qcStatus === 'PASSED' ? 'text-emerald-600' : 'text-blue-700'}`} />
                      <span>QC &amp; Berat</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOrderForIncident(order);
                        setIncidentModalOpen(true);
                      }}
                      className="h-9 min-h-[38px] px-2.5 rounded-xl bg-slate-50 hover:bg-rose-50 text-slate-700 hover:text-rose-800 font-bold text-[11px] flex items-center justify-center gap-1 border border-slate-200 hover:border-rose-200 cursor-pointer transition-colors shrink-0"
                      title="Lapor Pakaian Rusak / Hilang"
                    >
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>Insiden</span>
                    </button>

                    {(order.status === 'READY_FOR_PICKUP' || order.status === 'COMPLETED') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedOrderForRewash(order);
                          setRewashModalOpen(true);
                        }}
                        className="col-span-2 sm:col-span-1 h-9 min-h-[38px] px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-[11px] flex items-center justify-center gap-1 border border-rose-200 cursor-pointer transition-colors shrink-0"
                        title="Klaim Garansi Cuci Ulang (Rp 0)"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span>Cuci Ulang</span>
                      </button>
                    )}
                  </div>

                  {needsMandatoryLabel ? (
                    <button
                      type="button"
                      onClick={() => {
                        setStageTrackerModalOpen(false);
                        setSelectedOrderForTracker(null);
                        setSelectedOrderForReceipt(order);
                        setReceiptInitialTab('PRODUCTION_TAG');
                        setReceiptModalOpen(true);
                      }}
                      className="w-full h-11 sm:h-10 min-h-[44px] rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs shadow-md shadow-amber-500/20 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Tag className="w-4 h-4 shrink-0" />
                      <span>Cetak Label Keranjang (Wajib)</span>
                    </button>
                  ) : needsSorting ? (
                    <button
                      type="button"
                      onClick={() => setSelectedOrderForSorting(order)}
                      className="w-full h-11 sm:h-10 min-h-[44px] rounded-2xl bg-blue-900 hover:bg-blue-800 text-white font-extrabold text-xs shadow-md shadow-blue-900/20 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Filter className="w-4 h-4 shrink-0" />
                      <span>Buka Form Sortir &amp; QC</span>
                    </button>
                  ) : canonStage === 'RACK_STORAGE' || order.status === 'READY_FOR_PICKUP' ? (
                    <div className="w-full min-h-[44px] py-2 px-3 rounded-2xl bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 text-center">
                      <Archive className="w-4 h-4 text-blue-900 shrink-0" />
                      <span className="leading-snug break-words">
                        {order.rackCode ? `Siap Diambil di Kasir (Rak: ${order.rackCode})` : 'Siap Diambil di Kasir'}
                      </span>
                    </div>
                  ) : isInProgress && targetStage ? (
                    <button
                      type="button"
                      onClick={() => handleStageAction(order, targetStage, 'COMPLETE')}
                      disabled={isAdvancing}
                      className="w-full min-h-[44px] py-2 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 text-center"
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span className="leading-snug break-words">
                        {isAdvancing ? 'Menyimpan...' : `Selesaikan ${targetStage.name}`}
                      </span>
                    </button>
                  ) : targetStage && isNextTargetRack ? (
                    <button
                      type="button"
                      onClick={() => handleStageAction(order, targetStage, 'COMPLETE')}
                      disabled={isAdvancing}
                      className="w-full min-h-[44px] py-2 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 text-center"
                    >
                      <Archive className="w-4 h-4 shrink-0" />
                      <span className="leading-snug break-words">
                        {isAdvancing
                          ? 'Memproses...'
                          : cardRackCode
                          ? `Selesai & Masuk Rak (${cardRackCode})`
                          : 'Selesai Packing & Siap Ambil'}
                      </span>
                    </button>
                  ) : targetStage ? (
                    <button
                      type="button"
                      onClick={() => handleStageAction(order, targetStage, 'START')}
                      disabled={isAdvancing}
                      className="w-full min-h-[44px] py-2 px-3 rounded-2xl bg-blue-900 hover:bg-blue-800 text-white font-extrabold text-xs shadow-md shadow-blue-900/20 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 text-center"
                    >
                      <Play className="w-4 h-4 shrink-0" />
                      <span className="leading-snug break-words">
                        {isAdvancing ? 'Memulai...' : `Mulai Proses ${targetStage.name}`}
                      </span>
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
      </>
      )}

      {/* Modal Batch Mesin (Core Phase 2) */}
      {batchBoardModalOpen && (
        <LaundryBatchBoardModal
          isOpen={batchBoardModalOpen}
          onClose={() => setBatchBoardModalOpen(false)}
          activeOutletId={activeOutlet?.id || ''}
          preselectedOrderIds={selectedBatchOrderIds}
          onBatchUpdated={() => fetchData()}
        />
      )}

      {/* Modal Quick Tag Scanner (Core Phase 2) */}
      {tagScannerModalOpen && (
        <LaundryTagScannerModal
          isOpen={tagScannerModalOpen}
          onClose={() => setTagScannerModalOpen(false)}
          onStageChanged={() => fetchData()}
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
          onUpdated={() => fetchData()}
        />
      )}

      {/* Modal Form Sortir Pakaian */}
      {selectedOrderForSorting && (
        <LaundrySortingModal
          isOpen={!!selectedOrderForSorting}
          onClose={() => setSelectedOrderForSorting(null)}
          order={selectedOrderForSorting}
          storeName={activeOutlet?.name || 'Well POS Laundry'}
          storeAddress={activeOutlet?.address || ''}
          storePhone={activeOutlet?.phone || ''}
          onSorted={() => {
            fetchData(true);
        window.dispatchEvent(new CustomEvent('wellpos:laundry_stage_updated'));
            setSelectedOrderForSorting(null);
          }}
          onPrintTag={(targetOrder) => {
            setSelectedOrderForSorting(null);
            setSelectedOrderForReceipt(targetOrder);
            setReceiptInitialTab('PRODUCTION_TAG');
            setReceiptModalOpen(true);
          }}
        />
      )}

      {/* Modal Barcode Scanner (Smart Scan Workshop) */}
      {scannerOpen && (
        <LaundryBarcodeScannerModal
          isOpen={scannerOpen}
          onClose={() => setScannerOpen(false)}
          orders={orders}
          onOrderFound={(order) => {
            setScannerOpen(false);
            setActiveStation('ALL');
            setSlaFilter('ALL');
            setSearchQuery(order.invoiceNumber);

            const ctx = getOrderStageContext(order);
            const canon = ctx.canonCurrent;
            if (order.status === 'READY_FOR_PICKUP' || order.status === 'COMPLETED' || canon === 'RACK_STORAGE') {
              setSelectedOrderForTracker(order);
              setStageTrackerModalOpen(true);
              showToast(`Nota ${order.invoiceNumber} sudah di ${order.rackCode ? `Rak ${order.rackCode}` : 'Kasir / Selesai'}`);
            } else if (!ctx.isLabelDone && !order.isSorted && canon === 'LABEL') {
              setSelectedOrderForReceipt(order);
              setReceiptInitialTab('PRODUCTION_TAG');
              setReceiptModalOpen(true);
              showToast(`Nota ${order.invoiceNumber} belum dicetak label keranjangnya`);
            } else if (!order.isSorted && ['DROP_OFF', 'SORTIR', 'LABEL'].includes(canon)) {
              setSelectedOrderForSorting(order);
              showToast(`Nota ${order.invoiceNumber} ditemukan — silakan isi Sortir & QC`);
            } else {
              setSelectedOrderForTracker(order);
              setStageTrackerModalOpen(true);
              showToast(`Nota ${order.invoiceNumber} ditemukan — memuat rincian sortir & tahapan`);
            }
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
            fetchData(true);
        window.dispatchEvent(new CustomEvent('wellpos:laundry_stage_updated'));
            showToast(`Garansi cuci ulang Nota ${selectedOrderForRewash.invoiceNumber} berhasil diaktifkan!`);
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
            fetchData(true);
        window.dispatchEvent(new CustomEvent('wellpos:laundry_stage_updated'));
            showToast('Laporan insiden berhasil dicatat');
          }}
        />
      )}

      {/* Modal Manajemen Insiden Produksi (Owner / Supervisor) */}
      {incidentManagementOpen && (
        <LaundryIncidentManagementModal
          isOpen={incidentManagementOpen}
          onClose={() => setIncidentManagementOpen(false)}
          outletId={activeOutlet?.id || ''}
        />
      )}

      {/* Modal Detail SOP & Check-in Operator (Mode Eksekusi Produksi, Tanpa Handover) */}
      <LaundryStageTrackerModal
        isOpen={stageTrackerModalOpen}
        onClose={() => {
          setStageTrackerModalOpen(false);
          setSelectedOrderForTracker(null);
        }}
        order={selectedOrderForTracker}
        readOnly={false}
        hideHandover={true}
        bankTransferConfig={getOutletBankTransferConfig(activeOutlet)}
        isQrisActive={activeOutlet?.paymentConfig?.qris ? activeOutlet.paymentConfig.qris.isActive !== false : true}
        onPrintTag={(targetOrder) => {
          setStageTrackerModalOpen(false);
          setSelectedOrderForTracker(null);
          setSelectedOrderForReceipt(targetOrder);
          setReceiptInitialTab('PRODUCTION_TAG');
          setReceiptModalOpen(true);
        }}
        onOpenSorting={(targetOrder) => {
          setStageTrackerModalOpen(false);
          setSelectedOrderForTracker(null);
          setSelectedOrderForSorting(targetOrder);
        }}
        onStageUpdated={() => fetchData()}
      />

      {/* Modal Cetak Tag Produksi & Struk Thermal */}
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
          fetchData(true);
        window.dispatchEvent(new CustomEvent('wellpos:laundry_stage_updated'));
        }}
      />

      {/* Modal QC Checklist & Berat Final Pasca-Cuci */}
      {qcModalOpen && selectedOrderForQc && (
        <LaundryQcAndWeightModal
          isOpen={qcModalOpen}
          onClose={() => {
            setQcModalOpen(false);
            setSelectedOrderForQc(null);
          }}
          orderId={selectedOrderForQc.orderId || selectedOrderForQc.id}
          invoiceNumber={selectedOrderForQc.invoiceNumber}
          customerName={selectedOrderForQc.customerName}
          initialWeightKg={(selectedOrderForQc as any).initialWeightKg ?? selectedOrderForQc.totalWeightKg}
          finalWeightKg={(selectedOrderForQc as any).finalWeightKg}
          currentQcChecklist={(selectedOrderForQc as any).qcChecklist}
          currentQcStatus={(selectedOrderForQc as any).qcStatus}
          onSaved={() => fetchData()}
        />
      )}

      {/* Modal Kelola Mesin Outlet (Washer & Dryer) */}
      {manageMachinesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92dvh] sm:max-h-[90vh] flex flex-col">
            {/* Header Modal */}
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0 bg-slate-50/50">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-blue-100 border border-blue-200 text-blue-900 flex items-center justify-center font-bold shrink-0">
                  <Wrench className="w-4 h-4 text-blue-900" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-slate-900 truncate">
                    Kelola Mesin Cuci &amp; Pengering
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    Master nomor mesin operasional &amp; status perawatan / servis
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setManageMachinesModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
              {/* Form Tambah / Edit Mesin */}
              <form onSubmit={handleSaveMachine} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-900 text-xs">
                    {editingMachine ? `Edit Mesin ${editingMachine.code}` : '+ Tambah Mesin Baru'}
                  </span>
                  {editingMachine && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMachine(null);
                        setMachineFormCode('');
                        setMachineFormName('');
                      }}
                      className="text-[11px] text-slate-500 hover:text-slate-800 font-bold cursor-pointer"
                    >
                      Batal Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-700 mb-1">Kode Mesin *</label>
                    <input
                      type="text"
                      required
                      disabled={Boolean(editingMachine)}
                      placeholder="Misal: W-05"
                      value={machineFormCode}
                      onChange={(e) => setMachineFormCode(e.target.value.toUpperCase())}
                      className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 font-mono font-bold bg-white uppercase disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-700 mb-1">Nama / Merk *</label>
                    <input
                      type="text"
                      required
                      placeholder="Misal: Washer LG 15 Kg"
                      value={machineFormName}
                      onChange={(e) => setMachineFormName(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 font-semibold bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-700 mb-1">Jenis Mesin *</label>
                    <div className="relative">
                      <select
                        value={machineFormType}
                        onChange={(e) => setMachineFormType(e.target.value as any)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 font-bold bg-white appearance-none pr-8 cursor-pointer"
                      >
                        <option value="WASHER">Washer (Cuci)</option>
                        <option value="DRYER">Dryer (Kering)</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-700 mb-1">Kapasitas (Kg)</label>
                    <input
                      type="number"
                      step={0.5}
                      min={1}
                      value={machineFormCapacity}
                      onChange={(e) => setMachineFormCapacity(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 font-bold bg-white"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-1">
                  <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
                    <label className="text-[11px] font-bold text-slate-600 whitespace-nowrap">Status Awal:</label>
                    <div className="relative flex-1 sm:flex-none">
                      <select
                        value={machineFormStatus}
                        onChange={(e) => setMachineFormStatus(e.target.value as any)}
                        className="h-9 w-full sm:w-auto text-xs px-2.5 rounded-lg border border-slate-300 font-bold bg-white appearance-none pr-7 cursor-pointer"
                      >
                        <option value="ACTIVE">Aktif (Bisa Dipakai)</option>
                        <option value="MAINTENANCE">Maintenance / Servis</option>
                        <option value="INACTIVE">Nonaktif</option>
                      </select>
                      <ChevronDown className="w-3 h-3 text-slate-400 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={savingMachine}
                    className="h-9 px-4 w-full sm:w-auto bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white font-black text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    {savingMachine ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : <Plus className="w-3.5 h-3.5 shrink-0" />}
                    <span>{editingMachine ? 'Simpan Perubahan' : 'Tambah Mesin'}</span>
                  </button>
                </div>
              </form>

              {/* Daftar Mesin Saat Ini */}
              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 text-xs font-bold text-slate-700">
                  <span>Daftar Mesin Outlet ({machines.length} Unit)</span>
                  <span className="text-[10px] text-slate-400 font-normal">Klik tombol status untuk mengubah Aktif / Maintenance</span>
                </div>

                {loadingMachines ? (
                  <div className="p-8 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-900" />
                    <span>Memuat daftar mesin...</span>
                  </div>
                ) : machines.length === 0 ? (
                  <div className="p-6 text-center text-slate-400 bg-slate-50 rounded-2xl border border-slate-200">
                    Belum ada mesin terdaftar. Mesin standar akan dibuat otomatis saat pertama kali dibuka.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {machines.map((m) => {
                      const isMaintenance = m.status === 'MAINTENANCE';
                      return (
                        <div
                          key={m.id}
                          className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-2 ${
                            isMaintenance
                              ? 'bg-amber-50/60 border-amber-200'
                              : 'bg-white border-slate-200 shadow-2xs'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-black text-xs text-blue-950 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                                {m.code}
                              </span>
                              <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                m.machineType === 'WASHER' ? 'bg-blue-50 text-blue-800' : 'bg-purple-50 text-purple-800'
                              }`}>
                                {m.machineType === 'WASHER' ? 'Washer' : 'Dryer'}
                              </span>
                              <span className="text-[10px] text-slate-400 font-medium">
                                {Number(m.capacityKg)} Kg
                              </span>
                            </div>
                            <div className="font-extrabold text-xs text-slate-800 truncate mt-0.5">
                              {m.name}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleMachineStatus(m)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-all ${
                                isMaintenance
                                  ? 'bg-amber-500 text-white border-amber-500 hover:bg-amber-600'
                                  : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                              }`}
                              title="Klik untuk ubah status mesin"
                            >
                              {isMaintenance ? 'Servis' : 'Aktif'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMachine(m);
                                setMachineFormCode(m.code);
                                setMachineFormName(m.name);
                                setMachineFormType(m.machineType);
                                setMachineFormCapacity(String(m.capacityKg));
                                setMachineFormStatus(m.status);
                              }}
                              className="p-1 rounded-lg text-slate-400 hover:text-blue-900 hover:bg-slate-100 cursor-pointer"
                              title="Edit Mesin"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMachine(m)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 cursor-pointer"
                              title="Hapus Mesin"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Action Footer */}
            <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))] flex items-center justify-end">
              <button
                type="button"
                onClick={() => setManageMachinesModalOpen(false)}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-bold text-xs cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      <FloatingToast
        toast={feedback}
        onClose={() => setFeedback(null)}
        durationMs={3500}
      />
    </div>
  );
};
