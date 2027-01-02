import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Filter,
  Plus,
  Minus,
  AlertTriangle,
  Printer,
  CheckCircle2,
  FileText,
  UserCheck,
  Scale,
  Sparkles,
  Layers,
  Camera,
  Upload,
  Trash2,
  Loader2,
  Search,
  ShieldAlert,
  Info,
  Tag,
} from 'lucide-react';
import { api } from '../services/api';
import { compressImage } from '../utils/imageCompressor';
import { FloatingToast } from './ui';
import type {
  LaundryGarmentCountItem,
  LaundryQueueOrder,
  LaundrySortingConfig,
  LaundrySortingItem,
} from '../types/laundry';
import {
  DEFAULT_LAUNDRY_SORTING_CONFIG,
  getDefectBadgeClasses,
  normalizeSortingConfig,
  summarizeGarmentUnits,
} from '../utils/laundrySorting';

interface LaundrySortingModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: LaundryQueueOrder | null;
  storeName?: string;
  storeAddress?: string;
  storePhone?: string;
  onSorted?: () => void;
  onSaved?: () => void;
  onPrintTag?: (order: LaundryQueueOrder) => void;
}

interface SortingEntryState {
  key: string;
  itemId?: string;
  groupId: string;
  groupName: string;
  type: string;
  unit: string;
  icon?: string;
  materialTag?: string;
  isSensitive?: boolean;
  qty: number;
  isLegacyExtra?: boolean;
}

export const LaundrySortingModal: React.FC<LaundrySortingModalProps> = ({
  isOpen,
  onClose,
  order,
  storeName = 'Well POS Laundry',
  storeAddress = 'Jl. Toko Laundry',
  storePhone = '-',
  onSorted,
  onSaved,
  onPrintTag,
}) => {
  const [sortingConfig, setSortingConfig] = useState<LaundrySortingConfig>(() =>
    normalizeSortingConfig(DEFAULT_LAUNDRY_SORTING_CONFIG)
  );
  const [loadingConfig, setLoadingConfig] = useState(false);

  const [entries, setEntries] = useState<Record<string, SortingEntryState>>({});
  const [activeGroupFilter, setActiveGroupFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [defects, setDefects] = useState<string[]>([]);
  const [defectNotes, setDefectNotes] = useState('');
  const [operatorName, setOperatorName] = useState('');
  const [conditionPhotos, setConditionPhotos] = useState<
    Array<{ url: string; caption?: string; stage?: string; uploadedBy?: string; uploadedAt?: string }>
  >([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showSlipPreview, setShowSlipPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setFeedback({ message, type });
  };

  const buildInitialEntries = (
    cfg: LaundrySortingConfig,
    savedCounts?: LaundryGarmentCountItem[] | null
  ): Record<string, SortingEntryState> => {
    const next: Record<string, SortingEntryState> = {};
    const activeGroups = (cfg.groups || []).filter((g) => g.isActive !== false);

    // 1. Siapkan seluruh item master aktif (nilai awal 0)
    const itemById = new Map<string, { item: LaundrySortingItem; groupId: string; groupName: string }>();
    const itemByLowerName = new Map<string, { item: LaundrySortingItem; groupId: string; groupName: string }>();

    for (const grp of activeGroups) {
      for (const it of (grp.items || []).filter((i) => i.isActive !== false)) {
        itemById.set(it.id, { item: it, groupId: grp.id, groupName: grp.name });
        itemByLowerName.set(it.name.trim().toLowerCase(), {
          item: it,
          groupId: grp.id,
          groupName: grp.name,
        });
        next[it.id] = {
          key: it.id,
          itemId: it.id,
          groupId: grp.id,
          groupName: grp.name,
          type: it.name,
          unit: it.unit || 'Pcs',
          icon: it.icon || grp.icon,
          materialTag: it.materialTag,
          isSensitive: Boolean(it.isSensitive),
          qty: 0,
        };
      }
    }

    // 2. Pulihkan qty dari order.garmentCounts (backward-compatible format lama & baru)
    if (Array.isArray(savedCounts)) {
      savedCounts.forEach((gc: any, idx: number) => {
        const qty = Math.max(0, Math.round(Number(gc?.qty) || 0));
        const rawType = typeof gc?.type === 'string' ? gc.type.trim() : '';
        if (!rawType || qty <= 0) return;

        const match =
          (gc.itemId && itemById.get(gc.itemId)) ||
          itemByLowerName.get(rawType.toLowerCase());

        if (match) {
          next[match.item.id] = {
            ...next[match.item.id],
            qty,
            // Pertahankan snapshot unit/materialTag/isSensitive jika pernah tersimpan khusus di nota ini
            unit: (typeof gc.unit === 'string' && gc.unit.trim()) ? gc.unit.trim() : match.item.unit,
            materialTag:
              typeof gc.materialTag === 'string' && gc.materialTag.trim()
                ? gc.materialTag.trim()
                : match.item.materialTag,
            isSensitive:
              gc.isSensitive !== undefined ? Boolean(gc.isSensitive) : Boolean(match.item.isSensitive),
          };
        } else {
          // Item lama / sudah dihapus dari master -> masukkan ke grup "Item Tersimpan Lainnya"
          const legacyKey = `legacy:${gc.itemId || rawType.toLowerCase()}#${idx}`;
          next[legacyKey] = {
            key: legacyKey,
            itemId: typeof gc.itemId === 'string' ? gc.itemId : undefined,
            groupId: '__LEGACY__',
            groupName: (typeof gc.groupName === 'string' && gc.groupName.trim()) ? gc.groupName.trim() : 'Lainnya',
            type: rawType,
            unit: (typeof gc.unit === 'string' && gc.unit.trim()) ? gc.unit.trim() : 'Pcs',
            icon: '📦',
            materialTag: typeof gc.materialTag === 'string' && gc.materialTag.trim() ? gc.materialTag.trim() : undefined,
            isSensitive: Boolean(gc.isSensitive),
            qty,
            isLegacyExtra: true,
          };
        }
      });
    }

    return next;
  };

  useEffect(() => {
    if (!isOpen || !order) return;
    let mounted = true;

    setActiveGroupFilter('ALL');
    setSearchQuery('');
    setDefects(Array.isArray(order.defects) ? order.defects : []);
    setDefectNotes(order.defectNotes || '');
    setOperatorName(order.sortedBy || '');
    setConditionPhotos(Array.isArray(order.conditionPhotos) ? order.conditionPhotos : []);
    setShowSlipPreview(false);

    // Inisialisasi langsung dengan preset agar responsif, lalu sinkronkan dengan konfigurasi tenant dari backend
    const fallbackCfg = normalizeSortingConfig(DEFAULT_LAUNDRY_SORTING_CONFIG);
    setSortingConfig(fallbackCfg);
    setEntries(buildInitialEntries(fallbackCfg, order.garmentCounts));

    setLoadingConfig(true);
    api
      .getLaundrySortingConfig()
      .then((res) => {
        if (!mounted) return;
        if (res.status === 'success' && res.data) {
          const liveCfg = normalizeSortingConfig(res.data);
          setSortingConfig(liveCfg);
          setEntries(buildInitialEntries(liveCfg, order.garmentCounts));
        }
      })
      .catch(() => {
        // Fallback offline tetap menggunakan DEFAULT_LAUNDRY_SORTING_CONFIG
      })
      .finally(() => {
        if (mounted) setLoadingConfig(false);
      });

    return () => {
      mounted = false;
    };
  }, [order?.id, order?.orderId, isOpen]);

  const activeGroups = useMemo(
    () => (sortingConfig.groups || []).filter((g) => g.isActive !== false),
    [sortingConfig]
  );

  const legacyExtraEntries = useMemo(
    () => Object.values(entries).filter((e) => e.isLegacyExtra && e.qty > 0),
    [entries]
  );

  const countedEntries = useMemo(
    () => Object.values(entries).filter((e) => e.qty > 0),
    [entries]
  );

  const unitSummary = useMemo(
    () =>
      summarizeGarmentUnits(
        countedEntries.map((e) => ({
          itemId: e.itemId,
          groupId: e.groupId,
          groupName: e.groupName,
          type: e.type,
          unit: e.unit,
          qty: e.qty,
          materialTag: e.materialTag,
          isSensitive: e.isSensitive,
        })),
        0
      ),
    [countedEntries]
  );

  const activeDefectOptions = useMemo(() => {
    const active = (sortingConfig.defectOptions || []).filter((d) => d.isActive !== false);
    const knownKeys = new Set(active.map((d) => d.key));
    const extras = defects
      .filter((k) => !knownKeys.has(k))
      .map((k) => {
        const fromAll = (sortingConfig.defectOptions || []).find((d) => d.key === k)
          || DEFAULT_LAUNDRY_SORTING_CONFIG.defectOptions.find((d) => d.key === k);
        return fromAll || { key: k, label: k, tone: 'slate' as const, isActive: true };
      });
    return [...active, ...extras];
  }, [sortingConfig.defectOptions, defects]);

  const satuanReceiptItems = useMemo(() => {
    if (!Array.isArray(order?.items)) return [];
    return order.items.filter(
      (it) => String((it as any)?.pricingBasis || '').toUpperCase() === 'SATUAN'
    );
  }, [order?.items]);

  if (!isOpen || !order) return null;

  const handleIncrement = (entryKey: string, delta: number) => {
    setEntries((prev) => {
      const cur = prev[entryKey];
      if (!cur) return prev;
      return {
        ...prev,
        [entryKey]: {
          ...cur,
          qty: Math.max(0, (cur.qty || 0) + delta),
        },
      };
    });
  };

  const handleToggleDefect = (key: string) => {
    setDefects((prev) =>
      prev.includes(key) ? prev.filter((d) => d !== key) : [...prev, key]
    );
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (conditionPhotos.length >= 4) {
      showToast('Maksimal 4 foto dokumentasi kondisi per nota', 'error');
      return;
    }

    if (!file.type.startsWith('image/')) {
      showToast('Format berkas harus berupa gambar (JPG, PNG, WebP)', 'error');
      return;
    }

    setUploadingPhoto(true);
    try {
      const compressed = await compressImage(file, {
        maxWidth: 800,
        maxHeight: 800,
        quality: 0.8,
        mimeType: 'image/webp',
      });

      const res = await api.uploadLaundryConditionPhoto({
        image: compressed.dataUrl,
        caption: 'Kondisi sortir awal',
        stage: 'SORTING',
      });

      if (res.status === 'success' && res.data?.url) {
        setConditionPhotos((prev) => [...prev, res.data]);
        showToast('Foto kondisi berhasil ditambahkan');
      } else {
        showToast(res.message || 'Gagal mengunggah foto', 'error');
      }
    } catch (err: any) {
      showToast(err?.message || 'Gagal memproses foto', 'error');
    } finally {
      setUploadingPhoto(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleRemovePhoto = (index: number) => {
    setConditionPhotos((prev) => prev.filter((_, idx) => idx !== index));
    showToast('Foto kondisi dihapus');
  };

  const handleUpdatePhotoCaption = (index: number, caption: string) => {
    setConditionPhotos((prev) =>
      prev.map((photo, idx) => (idx === index ? { ...photo, caption } : photo))
    );
  };

  const handleSave = async (advanceToNext: boolean = false) => {
    try {
      setSaving(true);
      const garmentCountsArray: LaundryGarmentCountItem[] = countedEntries.map((e) => ({
        ...(e.itemId ? { itemId: e.itemId } : {}),
        ...(e.groupId && e.groupId !== '__LEGACY__' ? { groupId: e.groupId } : {}),
        groupName: e.groupName,
        type: e.type,
        unit: e.unit || 'Pcs',
        qty: e.qty,
        ...(e.materialTag ? { materialTag: e.materialTag } : {}),
        ...(e.isSensitive !== undefined ? { isSensitive: e.isSensitive } : {}),
      }));

      const res = await api.saveLaundrySortingData(order.id || order.orderId, {
        garmentCounts: garmentCountsArray,
        defects,
        defectNotes: defectNotes.trim(),
        conditionPhotos,
        operatorName: operatorName.trim() || 'Kasir / Operator',
        advanceToNext,
      });

      if (res.status === 'success') {
        showToast(
          advanceToNext
            ? 'Sortir selesai & nota dialihkan ke Stasiun Cuci!'
            : 'Hasil sortir & QC berhasil disimpan!'
        );
        if (onSorted) onSorted();
        if (onSaved) onSaved();
        setTimeout(() => onClose(), 800);
      } else {
        showToast(res.message || 'Gagal menyimpan data sortir', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Terjadi kesalahan sistem saat menyimpan', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePrintSlip = () => {
    window.print();
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchesFilter = (entry: SortingEntryState) => {
    if (activeGroupFilter === 'COUNTED' && entry.qty <= 0) return false;
    if (
      activeGroupFilter !== 'ALL' &&
      activeGroupFilter !== 'COUNTED' &&
      entry.groupId !== activeGroupFilter
    ) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      entry.type.toLowerCase().includes(normalizedQuery) ||
      (entry.materialTag || '').toLowerCase().includes(normalizedQuery) ||
      entry.groupName.toLowerCase().includes(normalizedQuery)
    );
  };

  // Susun daftar grup beserta item yang lolos filter
  const visibleGroupBlocks: Array<{
    groupId: string;
    groupName: string;
    icon?: string;
    items: SortingEntryState[];
  }> = [];

  for (const grp of activeGroups) {
    const grpItems = (grp.items || [])
      .filter((it) => it.isActive !== false)
      .map((it) => entries[it.id])
      .filter((e): e is SortingEntryState => Boolean(e && matchesFilter(e)));

    if (grpItems.length > 0) {
      visibleGroupBlocks.push({
        groupId: grp.id,
        groupName: grp.name,
        icon: grp.icon,
        items: grpItems,
      });
    }
  }

  const filteredLegacyExtras = legacyExtraEntries.filter(matchesFilter);
  if (filteredLegacyExtras.length > 0) {
    visibleGroupBlocks.push({
      groupId: '__LEGACY__',
      groupName: 'Item Tersimpan Lainnya',
      icon: '📦',
      items: filteredLegacyExtras,
    });
  }

  const resolveDefectLabel = (key: string) =>
    sortingConfig.defectOptions.find((o) => o.key === key)?.label ||
    DEFAULT_LAUNDRY_SORTING_CONFIG.defectOptions.find((o) => o.key === key)?.label ||
    key;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] sm:max-h-[90vh] flex flex-col overflow-hidden animate-fadeIn">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0 bg-slate-50/50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-blue-900 text-white flex items-center justify-center shadow-md shadow-blue-900/20 shrink-0">
              <Filter className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-black text-slate-900 text-sm sm:text-base">
                  Sortir &amp; Quality Control (QC)
                </h3>
                <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded-full bg-blue-50 text-blue-900 border border-blue-200">
                  {order.invoiceNumber}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {order.customerName} &bull; {order.serviceName} ({order.totalWeightKg || 0} Kg)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal sortir"
            className="w-8 h-8 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center font-bold text-sm transition-colors cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto overflow-x-hidden overscroll-contain flex-1 space-y-5 text-xs">
          {/* Ringkasan Multi-Satuan & Timbangan */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-2.5">
              <Scale className="w-4 h-4 text-blue-900 shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] text-slate-500 font-bold block">Berat Kasir</span>
                <span className="font-mono text-sm font-black text-slate-900">
                  {order.totalWeightKg ? `${order.totalWeightKg} Kg` : '-'}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-blue-50 border border-blue-200 flex items-center gap-2.5">
              <Layers className="w-4 h-4 text-blue-900 shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] text-blue-900 font-bold block">Rekap Sortir</span>
                <span className="font-mono text-xs sm:text-sm font-black text-blue-950 break-words leading-tight block">
                  {unitSummary.isEmpty ? '0 Pcs' : unitSummary.formatted}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-purple-50 border border-purple-200 flex items-center gap-2.5 col-span-2 sm:col-span-1">
              <Sparkles className="w-4 h-4 text-purple-900 shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] text-purple-900 font-bold block">Aroma Parfum</span>
                <span className="font-bold text-xs text-purple-950 truncate block">
                  {order.perfumeVariant || 'Reguler'}
                </span>
              </div>
            </div>
          </div>

          {/* Info Banner Layanan Satuan dari Nota Kasir */}
          {satuanReceiptItems.length > 0 && (
            <div className="p-3 rounded-2xl bg-sky-50/80 border border-sky-200 text-blue-950 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-blue-900 shrink-0 mt-0.5" />
              <div className="min-w-0 text-[11px] leading-relaxed">
                <span className="font-black block">
                  Nota ini memuat item layanan Satuan dari kasir:
                </span>
                <span className="text-slate-700 font-semibold">
                  {satuanReceiptItems
                    .map((it) => `${it.name || (it as any).productName || 'Item'} (${it.quantity} ${it.unit || 'Pcs'})`)
                    .join(', ')}
                </span>
                <span className="block text-slate-500 mt-0.5">
                  Hitung fisik sortir di bawah digunakan untuk verifikasi QC &amp; serah terima tanpa mengubah tarif nota.
                </span>
              </div>
            </div>
          )}

          {/* SECTION 1: COUNTER ITEM SORTIR PER GRUP */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-black text-slate-900 text-xs">
                  Rincian Item Sortir {loadingConfig && <span className="text-slate-400 font-medium">(Menyelaraskan...)</span>}
                </h4>
                <p className="text-[11px] text-slate-500">
                  Hitung fisik pakaian/linen sesuai satuan masing-masing untuk bukti serah terima
                </p>
              </div>
              <span className="font-mono text-[11px] font-black px-2.5 py-1 rounded-xl bg-slate-100 text-slate-800 border border-slate-200">
                {unitSummary.isEmpty ? 'Belum Ada Item Terhitung' : `${unitSummary.formatted} Terhitung`}
              </span>
            </div>

            {/* Search & Filter Grup Horizontal */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama item, bahan (Sutra, Jeans), atau grup..."
                  className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-900"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setActiveGroupFilter('ALL')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                    activeGroupFilter === 'ALL'
                      ? 'bg-blue-900 text-white border-blue-900 shadow-2xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Semua
                </button>

                <button
                  type="button"
                  onClick={() => setActiveGroupFilter('COUNTED')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                    activeGroupFilter === 'COUNTED'
                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  Terhitung ({countedEntries.length})
                </button>

                {activeGroups.map((grp) => {
                  const grpQtyCount = (grp.items || []).reduce(
                    (sum, it) => sum + (entries[it.id]?.qty || 0),
                    0
                  );
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => setActiveGroupFilter(grp.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 border transition-all cursor-pointer inline-flex items-center gap-1 ${
                        activeGroupFilter === grp.id
                          ? 'bg-blue-900 text-white border-blue-900 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {grp.icon && <span>{grp.icon}</span>}
                      <span>{grp.name}</span>
                      {grpQtyCount > 0 && (
                        <span
                          className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[9.5px] font-black ${
                            activeGroupFilter === grp.id
                              ? 'bg-white/20 text-white'
                              : 'bg-blue-100 text-blue-900'
                          }`}
                        >
                          {grpQtyCount}
                        </span>
                      )}
                    </button>
                  );
                })}

                {legacyExtraEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveGroupFilter('__LEGACY__')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                      activeGroupFilter === '__LEGACY__'
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-amber-50 text-amber-900 border-amber-200'
                    }`}
                  >
                    📦 Item Tersimpan Lainnya ({legacyExtraEntries.length})
                  </button>
                )}
              </div>
            </div>

            {/* Daftar Kartu Item Tergrup */}
            {visibleGroupBlocks.length === 0 ? (
              <div className="p-6 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-slate-500 text-xs">
                {activeGroupFilter === 'COUNTED'
                  ? 'Belum ada item yang dihitung. Tekan + pada item untuk mulai menghitung.'
                  : 'Tidak ada item sortir yang sesuai filter pencarian.'}
              </div>
            ) : (
              <div className="space-y-3.5">
                {visibleGroupBlocks.map((block) => (
                  <div key={block.groupId} className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-600 px-0.5">
                      <span>{block.icon || '📦'}</span>
                      <span>{block.groupName}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {block.items.map((entry) => (
                        <div
                          key={entry.key}
                          className={`p-2.5 rounded-2xl border flex items-center justify-between gap-2 transition-all ${
                            entry.qty > 0
                              ? 'bg-blue-50/40 border-blue-200 shadow-2xs'
                              : entry.isSensitive
                                ? 'bg-purple-50/25 border-purple-200/70'
                                : 'bg-white border-slate-200'
                          }`}
                        >
                          <div className="flex items-start gap-2 min-w-0 flex-1">
                            <span className="text-base shrink-0 mt-0.5">{entry.icon || '📦'}</span>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-slate-900 text-xs leading-tight break-words">
                                  {entry.type}
                                </span>
                                <span className="text-[9.5px] font-black px-1.5 py-0.2 rounded bg-blue-50 text-blue-900 border border-blue-200 shrink-0">
                                  {entry.unit}
                                </span>
                              </div>
                              {(entry.materialTag || entry.isSensitive) && (
                                <div className="flex items-center gap-1 flex-wrap">
                                  {entry.materialTag && (
                                    <span className="text-[9.5px] font-semibold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                      {entry.materialTag}
                                    </span>
                                  )}
                                  {entry.isSensitive && (
                                    <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-amber-100/80 text-purple-900 border border-purple-200 inline-flex items-center gap-0.5">
                                      <ShieldAlert className="w-2.5 h-2.5 text-purple-700 shrink-0" />
                                      <span>Sensitif</span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleIncrement(entry.key, -1)}
                              disabled={entry.qty <= 0}
                              className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-30 text-slate-700 flex items-center justify-center font-black transition-colors cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-7 text-center font-mono font-black text-xs text-slate-900">
                              {entry.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleIncrement(entry.key, 1)}
                              className="w-8 h-8 rounded-lg bg-blue-900 hover:bg-blue-800 text-white flex items-center justify-center font-black transition-colors cursor-pointer shadow-2xs"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SECTION 2: PEMERIKSAAN KENDALA FISIK & QC */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <div>
              <h4 className="font-black text-slate-900 text-xs flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>Pemeriksaan Kendala Fisik &amp; Catatan Khusus</span>
              </h4>
              <p className="text-[11px] text-slate-500">
                Centang jika ada kendala agar tercatat resmi di nota sortir dan QR tracking pelanggan
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {activeDefectOptions.map((opt) => {
                const isChecked = defects.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleToggleDefect(opt.key)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                      isChecked
                        ? `${getDefectBadgeClasses(opt.tone)} shadow-xs ring-1 ring-amber-300 font-extrabold`
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>{isChecked ? '✓' : '+'}</span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Keterangan Detail Kendala / Catatan Perawatan Khusus
              </label>
              <textarea
                rows={2}
                value={defectNotes}
                onChange={(e) => setDefectNotes(e.target.value)}
                placeholder="Contoh: Kemeja putih kancing ke-2 hilang, noda getah pisang di bagian lengan bawah, bahan sutra halus..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-900 focus:outline-none bg-slate-50 focus:bg-white font-medium"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Nama Petugas Sortir
                </label>
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    placeholder="Nama operator sortir..."
                    className="w-full px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-300 bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => setShowSlipPreview(!showSlipPreview)}
                  className="w-full h-9 rounded-xl border border-slate-300 hover:bg-slate-100 font-bold text-xs text-slate-700 flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-900" />
                  <span>{showSlipPreview ? 'Tutup Pratinjau Slip' : 'Lihat Pratinjau Slip Sortir'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* SECTION 3: BUKTI FOTO KONDISI PAKAIAN ANTI-KOMPLAIN */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              onChange={handlePhotoFileChange}
              className="hidden"
            />
            <input
              type="file"
              ref={cameraInputRef}
              accept="image/*"
              capture="environment"
              onChange={handlePhotoFileChange}
              className="hidden"
            />

            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-black text-slate-900 text-xs flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-blue-900" />
                  <span>Bukti Foto Kondisi Pakaian (Anti-Komplain)</span>
                </h4>
                <p className="text-[11px] text-slate-500">
                  Dokumentasikan kondisi cacat/noda awal. Tampil otomatis di halaman QR tracking pelanggan
                </p>
              </div>
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 shrink-0">
                {conditionPhotos.length} / 4 Foto
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                disabled={conditionPhotos.length >= 4 || uploadingPhoto}
                className="flex-1 py-2 px-3 rounded-xl border border-blue-200 bg-blue-50/60 hover:bg-blue-100 text-blue-900 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
              >
                {uploadingPhoto ? (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-900" />
                ) : (
                  <Camera className="w-4 h-4 text-blue-900" />
                )}
                <span>Ambil Foto Kamera</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={conditionPhotos.length >= 4 || uploadingPhoto}
                className="flex-1 py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Upload className="w-4 h-4 text-slate-500" />
                <span>Pilih dari Galeri</span>
              </button>
            </div>

            {conditionPhotos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                {conditionPhotos.map((photo, idx) => (
                  <div
                    key={idx}
                    className="relative group rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 flex flex-col shadow-2xs"
                  >
                    <div className="relative aspect-square w-full bg-slate-200 overflow-hidden">
                      <img
                        src={photo.url}
                        alt={photo.caption || `Kondisi ${idx + 1}`}
                        className="w-full h-full object-cover transition-transform group-hover:scale-105"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(idx)}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-lg bg-rose-600/90 text-white flex items-center justify-center hover:bg-rose-700 transition-colors shadow-xs cursor-pointer"
                        title="Hapus foto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="p-1.5 bg-white border-t border-slate-100">
                      <input
                        type="text"
                        value={photo.caption || ''}
                        onChange={(e) => handleUpdatePhotoCaption(idx, e.target.value)}
                        placeholder="Ket: Noda kerah..."
                        className="w-full text-[10px] font-medium text-slate-700 bg-transparent px-1 py-0.5 border-b border-transparent focus:border-blue-900 focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* PRATINJAU SLIP SORTIR MANUAL (THERMAL 58MM / 80MM) */}
          {showSlipPreview && (
            <div className="p-4 rounded-2xl bg-slate-100 border border-slate-300 space-y-3 animate-fadeIn">
              <div className="flex items-center justify-between border-b border-slate-300 pb-2">
                <span className="font-mono text-[10px] font-black uppercase tracking-wider text-slate-600">
                  Pratinjau Kertas Nota Sortir (Thermal 58mm/80mm)
                </span>
                <button
                  type="button"
                  onClick={handlePrintSlip}
                  className="px-3 py-1 rounded-lg bg-blue-900 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs hover:bg-blue-800"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Slip</span>
                </button>
              </div>

              <div
                id="printable-sorting-slip"
                className="max-w-xs mx-auto bg-white p-4 rounded-xl border border-slate-300 shadow-md font-mono text-[11px] text-slate-900 space-y-2 leading-relaxed"
              >
                <div className="text-center pb-2 border-b border-dashed border-slate-300">
                  <div className="font-extrabold text-sm uppercase">{storeName}</div>
                  <div className="text-[10px] text-slate-600">{storeAddress}</div>
                  <div className="text-[10px] text-slate-600">Telp: {storePhone}</div>
                  <div className="mt-1 font-bold text-xs bg-slate-100 py-0.5 rounded">
                    *** SLIP REKAP SORTIR &amp; QC ***
                  </div>
                </div>

                <div className="space-y-0.5 text-[10px]">
                  <div className="flex justify-between">
                    <span>No. Nota:</span>
                    <span className="font-bold">{order.invoiceNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Pelanggan:</span>
                    <span className="font-bold">{order.customerName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Layanan:</span>
                    <span className="font-bold">{order.serviceName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Timbangan:</span>
                    <span className="font-bold">{order.totalWeightKg || 0} Kg</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Parfum:</span>
                    <span className="font-bold">{order.perfumeVariant || 'Reguler'}</span>
                  </div>
                </div>

                {/* Tabel Rincian Item Multi-Satuan */}
                <div className="border-t border-b border-dashed border-slate-300 py-1.5 space-y-1">
                  <div className="flex justify-between font-bold text-[10px]">
                    <span>JENIS ITEM</span>
                    <span>JUMLAH</span>
                  </div>
                  {countedEntries.map((e) => (
                    <div key={e.key} className="flex justify-between gap-2 text-[10px]">
                      <span className="min-w-0 break-words">
                        {e.type}
                        {e.materialTag ? ` (${e.materialTag})` : ''}
                      </span>
                      <span className="font-bold shrink-0">
                        {e.qty} {e.unit || 'Pcs'}
                      </span>
                    </div>
                  ))}
                  <div className="pt-1 border-t border-dotted border-slate-200 space-y-0.5">
                    <div className="font-extrabold text-[10px]">TOTAL PER SATUAN:</div>
                    {unitSummary.totalsByUnit.length > 0 ? (
                      unitSummary.totalsByUnit.map((u) => (
                        <div key={u.unit} className="flex justify-between font-extrabold text-[11px]">
                          <span>Total {u.unit}:</span>
                          <span>
                            {u.total} {u.unit}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="flex justify-between font-extrabold text-[11px]">
                        <span>Total:</span>
                        <span>0 Pcs</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Catatan Kendala */}
                {(defects.length > 0 || defectNotes) && (
                  <div className="border-b border-dashed border-slate-300 pb-1.5 space-y-0.5 text-[10px]">
                    <div className="font-bold text-rose-700">CATATAN KENDALA FISIK:</div>
                    {defects.map((d) => (
                      <div key={d} className="text-rose-600 font-semibold">
                        &bull; {resolveDefectLabel(d)}
                      </div>
                    ))}
                    {defectNotes && <div className="italic text-slate-700 mt-0.5">"{defectNotes}"</div>}
                  </div>
                )}

                <div className="text-center pt-1 text-[9px] text-slate-500 space-y-0.5">
                  <div>Petugas Sortir: {operatorName || 'Operator'}</div>
                  <div>Waktu: {new Date().toLocaleString('id-ID')}</div>
                  <div className="italic text-[8px] mt-1">Disematkan pada keranjang kontainer produksi</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Action Footer */}
        <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 shrink-0 flex flex-wrap items-center justify-between gap-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-200 transition-all text-xs cursor-pointer"
            >
              Batal
            </button>
            {onPrintTag && (
              <button
                type="button"
                onClick={() => onPrintTag(order)}
                title="Cetak Tag Produksi (Keranjang) via Thermal Bluetooth/USB, RawBT Android, atau Cetak Sistem"
                className="px-3.5 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 font-extrabold text-xs transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Tag className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                <span>Cetak Tag</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSave(false)}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 font-extrabold text-xs transition-all cursor-pointer shadow-2xs"
            >
              <span>{saving ? 'Menyimpan...' : 'Simpan Saja'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-extrabold text-xs shadow-md shadow-blue-900/20 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'Memproses...' : 'Simpan & Lanjut ke Cuci'}</span>
            </button>
          </div>
        </div>
      </div>

      <FloatingToast
        toast={feedback}
        onClose={() => setFeedback(null)}
        durationMs={3500}
      />
    </div>
  );
};
