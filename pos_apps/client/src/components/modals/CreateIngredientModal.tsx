import React, { useState, useEffect } from 'react';
import {
  X,
  Package,
  AlertCircle,
  Save,
  Loader2,
  Calculator,
  Sparkles,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { api } from '../../services/api';
import { CurrencyInput, SearchableSelect } from '../ui';
import type { RecipeInventoryItem, InventoryUsageType } from '../../types/recipe';

interface CreateIngredientModalProps {
  isOpen: boolean;
  onClose: () => void;
  outletId?: string;
  onSuccess: () => void;
  isLaundryMode?: boolean;
  initialData?: RecipeInventoryItem | null;
}

interface ConversionPreset {
  label: string;
  purchaseUom: string;
  factor: number;
  canonicalUom?: string;
}

interface RoleConfig {
  label: string;
  desc: string;
  codeLabel: string;
  codePlaceholder: string;
  nameLabel: string;
  namePlaceholder: string;
  uomLabel: string;
  defaultUom: string;
  defaultPurchaseUom: string;
  defaultFactor: number;
  defaultUseConversion: boolean;
  defaultReorderPoint: number;
  conversionTitle: string;
  conversionDesc: string;
  conversionBadge?: string;
  costLabel: (uom: string) => string;
  costHelper: string;
  infoText: string;
  infoClass: string;
  activeCardClass: string;
  activeBadgeClass: string;
  purchaseChips: string[];
  presets: ConversionPreset[];
}

const GENERAL_UOM_OPTIONS: { value: string; label: string }[] = [
  { value: 'PCS', label: 'PCS — Satuan / Buah' },
  { value: 'BOTOL', label: 'BOTOL — Botol' },
  { value: 'PACK', label: 'PACK — Kemasan / Pack' },
  { value: 'BOX', label: 'BOX — Kotak / Box' },
  { value: 'UNIT', label: 'UNIT — Unit' },
  { value: 'BUNGKUS', label: 'BUNGKUS — Bungkus' },
  { value: 'SACHET', label: 'SACHET — Sachet' },
  { value: 'ROLL', label: 'ROLL — Roll / Gulung' },
  { value: 'CUP', label: 'CUP — Gelas / Cup' },
  { value: 'GRAM', label: 'GRAM — Gram (Berat)' },
  { value: 'KG', label: 'KG — Kilogram' },
  { value: 'ML', label: 'ML — Mililiter (Cairan)' },
  { value: 'LITER', label: 'LITER — Liter' },
];

const LAUNDRY_UOM_OPTIONS: { value: string; label: string }[] = [
  { value: 'ML', label: 'ML — Mililiter (Cairan)' },
  { value: 'GRAM', label: 'GRAM — Gram (Bubuk)' },
  { value: 'PCS', label: 'PCS — Satuan (Plastik/Hanger)' },
  { value: 'LITER', label: 'LITER — Liter' },
  { value: 'KG', label: 'KG — Kilogram' },
];

const ROLE_CONFIGS: Record<InventoryUsageType, RoleConfig> = {
  RAW_MATERIAL: {
    label: 'Bahan Baku',
    desc: 'Untuk resep / BOM / olahan dapur',
    codeLabel: 'Kode Bahan (Opsional)',
    codePlaceholder: 'Auto jika kosong (RAW-001)',
    nameLabel: 'Nama Bahan Baku',
    namePlaceholder: 'Contoh: Susu UHT Fresh, Sirup Aren, Bubuk Matcha...',
    uomLabel: 'Satuan Dasar (Takaran Pakai)',
    defaultUom: 'GRAM',
    defaultPurchaseUom: 'PACK',
    defaultFactor: 1000,
    defaultUseConversion: true,
    defaultReorderPoint: 100,
    conversionTitle: 'Konversi Satuan Beli ke Satuan Pakai',
    conversionDesc:
      'Aktif jika satuan saat belanja (mis. 1 Botol / 1 Kg) berbeda dari satuan pemakaian resep (mis. ML / Gram).',
    conversionBadge: 'Konversi Beli → Pakai',
    costLabel: (uom) => `Estimasi HPP per ${uom}`,
    costHelper: 'Biaya modal bahan baku per satuan dasar',
    infoText: 'Siap dipilih di menu Resep / BOM serta pengadaan (PR/PO).',
    infoClass: 'bg-amber-50/80 border-amber-200 text-amber-900',
    activeCardClass: 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/15',
    activeBadgeClass: 'bg-amber-100 text-amber-800',
    purchaseChips: ['PACK', 'BOTOL', 'KG', 'DUS', 'BOX', 'LITER'],
    presets: [
      { label: '1 Botol = 1.000 ML', purchaseUom: 'BOTOL', factor: 1000, canonicalUom: 'ML' },
      { label: '1 Liter = 1.000 ML', purchaseUom: 'LITER', factor: 1000, canonicalUom: 'ML' },
      { label: '1 Kg = 1.000 Gram', purchaseUom: 'KG', factor: 1000, canonicalUom: 'GRAM' },
      { label: '1 Pack = 500 Gram', purchaseUom: 'PACK', factor: 500, canonicalUom: 'GRAM' },
      { label: '1 Dus = 24 Pcs', purchaseUom: 'DUS', factor: 24, canonicalUom: 'PCS' },
      { label: '1 Pack = 100 Pcs', purchaseUom: 'PACK', factor: 100, canonicalUom: 'PCS' },
    ],
  },
  FINISHED_GOOD: {
    label: 'Produk Jadi',
    desc: 'Barang dagang siap jual retail',
    codeLabel: 'Kode Produk / SKU (Opsional)',
    codePlaceholder: 'Auto jika kosong (FG-001)',
    nameLabel: 'Nama Produk Jadi',
    namePlaceholder: 'Contoh: Tumbler Stainless 350ml, Kopi Susu Botol 250ml...',
    uomLabel: 'Satuan Simpan / Jual',
    defaultUom: 'PCS',
    defaultPurchaseUom: 'DUS',
    defaultFactor: 24,
    defaultUseConversion: false,
    defaultReorderPoint: 5,
    conversionTitle: 'Konversi Pembelian Grosir / Karton',
    conversionDesc:
      'Opsional — isi jika Anda belanja dalam dus/karton namun menyimpan & menjual per satuan (mis. 1 Dus = 24 Botol).',
    costLabel: (uom) => `Harga Beli / HPP per ${uom}`,
    costHelper: 'Modal pokok per unit barang jadi',
    infoText:
      'Dicatat sebagai stok gudang & HPP terlebih dahulu. Harga jual dan tautan ke Kasir bersifat opsional melalui menu Daftar Produk.',
    infoClass: 'bg-emerald-50/80 border-emerald-200 text-emerald-900',
    activeCardClass: 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/15',
    activeBadgeClass: 'bg-emerald-100 text-emerald-800',
    purchaseChips: ['DUS', 'BOX', 'KARTON', 'PACK', 'LUSIN'],
    presets: [
      { label: '1 Dus = 24 Pcs', purchaseUom: 'DUS', factor: 24, canonicalUom: 'PCS' },
      { label: '1 Dus = 12 Botol', purchaseUom: 'DUS', factor: 12, canonicalUom: 'BOTOL' },
      { label: '1 Lusin = 12 Pcs', purchaseUom: 'LUSIN', factor: 12, canonicalUom: 'PCS' },
      { label: '1 Box = 10 Pack', purchaseUom: 'BOX', factor: 10, canonicalUom: 'PACK' },
      { label: '1 Karton = 48 Pcs', purchaseUom: 'KARTON', factor: 48, canonicalUom: 'PCS' },
    ],
  },
  BOTH: {
    label: 'Keduanya (Hybrid)',
    desc: 'Bisa dijual langsung & dipakai resep',
    codeLabel: 'Kode Item (Opsional)',
    codePlaceholder: 'Auto jika kosong (HYB-001)',
    nameLabel: 'Nama Item Hybrid',
    namePlaceholder: 'Contoh: Biji Kopi House Blend 250g, Susu Full Cream 1L...',
    uomLabel: 'Satuan Dasar Penyimpanan',
    defaultUom: 'PACK',
    defaultPurchaseUom: 'DUS',
    defaultFactor: 12,
    defaultUseConversion: true,
    defaultReorderPoint: 10,
    conversionTitle: 'Konversi Satuan Beli & Pemakaian',
    conversionDesc:
      'Gunakan bila Anda kulakan dalam kemasan besar lalu menjual atau meraciknya dalam satuan lebih kecil.',
    conversionBadge: 'Konversi Jual & Resep',
    costLabel: (uom) => `Harga Beli / HPP per ${uom}`,
    costHelper: 'Modal dasar per satuan penyimpanan',
    infoText:
      'Item muncul di Resep/BOM sekaligus dapat ditautkan ke Katalog Produk Kasir (harga jual diatur di Daftar Produk).',
    infoClass: 'bg-indigo-50/80 border-indigo-200 text-indigo-900',
    activeCardClass: 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/15',
    activeBadgeClass: 'bg-indigo-100 text-indigo-800',
    purchaseChips: ['PACK', 'DUS', 'KG', 'BOX', 'BOTOL'],
    presets: [
      { label: '1 Pack = 250 Gram', purchaseUom: 'PACK', factor: 250, canonicalUom: 'GRAM' },
      { label: '1 Kg = 1.000 Gram', purchaseUom: 'KG', factor: 1000, canonicalUom: 'GRAM' },
      { label: '1 Dus = 12 Botol', purchaseUom: 'DUS', factor: 12, canonicalUom: 'BOTOL' },
      { label: '1 Botol = 1.000 ML', purchaseUom: 'BOTOL', factor: 1000, canonicalUom: 'ML' },
      { label: '1 Box = 10 Pack', purchaseUom: 'BOX', factor: 10, canonicalUom: 'PACK' },
    ],
  },
  SUPPLY: {
    label: 'Operasional',
    desc: 'Cup, tisu, plastik, sabun alat',
    codeLabel: 'Kode Perlengkapan (Opsional)',
    codePlaceholder: 'Auto jika kosong (SUP-001)',
    nameLabel: 'Nama Perlengkapan Operasional',
    namePlaceholder: 'Contoh: Cup Kertas 12oz, Tisu Wajah, Lakban, Sabun Mesin...',
    uomLabel: 'Satuan Simpan / Pakai',
    defaultUom: 'PCS',
    defaultPurchaseUom: 'PACK',
    defaultFactor: 50,
    defaultUseConversion: false,
    defaultReorderPoint: 10,
    conversionTitle: 'Konversi Pembelian Grosir Perlengkapan',
    conversionDesc:
      'Opsional — aktifkan jika belanja per pack/dus/ball namun menghitung stok pemakaian per satuan kecil.',
    costLabel: (uom) => `Harga Beli per ${uom}`,
    costHelper: 'Estimasi biaya operasional per satuan',
    infoText:
      'Khusus kebutuhan internal gudang & outlet (PR, PO, Transfer, Opname). Tidak muncul di dropdown Resep maupun Kasir.',
    infoClass: 'bg-slate-100 border-slate-200 text-slate-700',
    activeCardClass: 'border-slate-600 bg-slate-100/90 ring-2 ring-slate-400/20',
    activeBadgeClass: 'bg-slate-200 text-slate-800',
    purchaseChips: ['PACK', 'DUS', 'BALL', 'BOX', 'ROLL'],
    presets: [
      { label: '1 Pack = 50 Pcs', purchaseUom: 'PACK', factor: 50, canonicalUom: 'PCS' },
      { label: '1 Pack = 100 Pcs', purchaseUom: 'PACK', factor: 100, canonicalUom: 'PCS' },
      { label: '1 Dus = 1.000 Pcs', purchaseUom: 'DUS', factor: 1000, canonicalUom: 'PCS' },
      { label: '1 Dus = 24 Roll', purchaseUom: 'DUS', factor: 24, canonicalUom: 'ROLL' },
      { label: '1 Botol = 1.000 ML', purchaseUom: 'BOTOL', factor: 1000, canonicalUom: 'ML' },
    ],
  },
};

const LAUNDRY_CONFIG = {
  codeLabel: 'Kode Bahan (Opsional)',
  codePlaceholder: 'Auto jika kosong (RAW-001)',
  nameLabel: 'Nama Bahan Cuci / Perlengkapan',
  namePlaceholder: 'Contoh: Deterjen Cair Matic, Parfum Lavender, Softener Ultra...',
  uomLabel: 'Satuan Dasar (Takaran Pakai)',
  conversionTitle: 'Konversi Satuan Pembelian (Kulakan / Belanja Supplier)',
  conversionDesc:
    'Tentukan kemasan saat belanja (misal 1 Jerigen) dan berapa isi takaran dasarnya (misal 4.500 ML). Sistem otomatis mengkonversi saat barang masuk.',
  conversionBadge: 'BoM Takaran Presisi',
  costLabel: (uom: string) => `Estimasi Biaya Dasar (HPP per ${uom})`,
  costHelper: 'Biaya modal per takaran pemakaian cucian',
  purchaseChips: ['JERIGEN', 'BOTOL', 'SAK', 'DUS', 'KARTON', 'PACK'],
  presets: [
    { label: '1 Jerigen = 4.500 ML (4,5 Liter)', purchaseUom: 'JERIGEN', factor: 4500, canonicalUom: 'ML' },
    { label: '1 Jerigen = 5.000 ML (5 Liter)', purchaseUom: 'JERIGEN', factor: 5000, canonicalUom: 'ML' },
    { label: '1 Botol = 1.000 ML (1 Liter)', purchaseUom: 'BOTOL', factor: 1000, canonicalUom: 'ML' },
    { label: '1 Sak = 25.000 Gram (25 Kg)', purchaseUom: 'SAK', factor: 25000, canonicalUom: 'GRAM' },
    { label: '1 Dus = 24 Pcs', purchaseUom: 'DUS', factor: 24, canonicalUom: 'PCS' },
    { label: '1 Pack = 100 Pcs', purchaseUom: 'PACK', factor: 100, canonicalUom: 'PCS' },
  ] as ConversionPreset[],
};

export const CreateIngredientModal: React.FC<CreateIngredientModalProps> = ({
  isOpen,
  onClose,
  outletId,
  onSuccess,
  isLaundryMode = false,
  initialData = null,
}) => {
  const [usageType, setUsageType] = useState<InventoryUsageType>('RAW_MATERIAL');
  const [name, setName] = useState('');
  const [itemCode, setItemCode] = useState('');
  const [canonicalUom, setCanonicalUom] = useState(isLaundryMode ? 'ML' : 'GRAM');
  const [useConversion, setUseConversion] = useState(true);
  const [purchaseUom, setPurchaseUom] = useState(isLaundryMode ? 'JERIGEN' : 'PACK');
  const [purchaseConversionFactor, setPurchaseConversionFactor] = useState<number>(isLaundryMode ? 4500 : 1000);
  const [averageCost, setAverageCost] = useState<number>(0);
  const [initialStock, setInitialStock] = useState<number>(0);
  const [reorderPoint, setReorderPoint] = useState<number>(100);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isEditing = !!initialData?.id;

  useEffect(() => {
    if (initialData) {
      const initRole = (initialData.usageType || 'RAW_MATERIAL') as InventoryUsageType;
      const initFactor = Number(initialData.purchaseConversionFactor || 1);
      const hasConv = Boolean(initialData.purchaseUom) && initFactor > 1;
      setUsageType(initRole);
      setName(initialData.name || '');
      setItemCode(initialData.itemCode || '');
      setCanonicalUom(initialData.canonicalUom || (isLaundryMode ? 'ML' : ROLE_CONFIGS[initRole].defaultUom));
      setUseConversion(isLaundryMode ? true : hasConv);
      setPurchaseUom(
        initialData.purchaseUom ||
          (isLaundryMode ? 'JERIGEN' : ROLE_CONFIGS[initRole].defaultPurchaseUom)
      );
      setPurchaseConversionFactor(initFactor > 1 ? initFactor : isLaundryMode ? 4500 : ROLE_CONFIGS[initRole].defaultFactor);
      setAverageCost(Number(initialData.averageCost || 0));
      setReorderPoint(Number(initialData.reorderPoint ?? ROLE_CONFIGS[initRole].defaultReorderPoint));
      setInitialStock(0);
    } else {
      const defaultRole: InventoryUsageType = 'RAW_MATERIAL';
      const cfg = ROLE_CONFIGS[defaultRole];
      setUsageType(defaultRole);
      setName('');
      setItemCode('');
      setCanonicalUom(isLaundryMode ? 'ML' : cfg.defaultUom);
      setUseConversion(isLaundryMode ? true : cfg.defaultUseConversion);
      setPurchaseUom(isLaundryMode ? 'JERIGEN' : cfg.defaultPurchaseUom);
      setPurchaseConversionFactor(isLaundryMode ? 4500 : cfg.defaultFactor);
      setAverageCost(0);
      setInitialStock(0);
      setReorderPoint(isLaundryMode ? 100 : cfg.defaultReorderPoint);
    }
    setErrorMsg('');
  }, [initialData, isOpen, isLaundryMode]);

  if (!isOpen) return null;

  const activeRoleCfg = ROLE_CONFIGS[usageType];
  const uomOptions = isLaundryMode ? LAUNDRY_UOM_OPTIONS : GENERAL_UOM_OPTIONS;
  const hasCurrentUomInOptions = uomOptions.some((o) => o.value === canonicalUom);

  const handleSelectRole = (nextRole: InventoryUsageType) => {
    setUsageType(nextRole);
    // Saat mode tambah baru, sesuaikan default satuan, reorder point, dan konversi agar relevan
    if (!isEditing && !isLaundryMode) {
      const cfg = ROLE_CONFIGS[nextRole];
      setCanonicalUom(cfg.defaultUom);
      setUseConversion(cfg.defaultUseConversion);
      setPurchaseUom(cfg.defaultPurchaseUom);
      setPurchaseConversionFactor(cfg.defaultFactor);
      setReorderPoint(cfg.defaultReorderPoint);
    }
  };

  const applyPreset = (preset: ConversionPreset) => {
    setPurchaseUom(preset.purchaseUom);
    setPurchaseConversionFactor(preset.factor);
    if (preset.canonicalUom) setCanonicalUom(preset.canonicalUom);
    setUseConversion(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg(
        isLaundryMode
          ? 'Nama bahan cuci wajib diisi'
          : `${activeRoleCfg.nameLabel} wajib diisi`
      );
      return;
    }

    const conversionEnabled = isLaundryMode || useConversion;
    const factor =
      conversionEnabled && Number(purchaseConversionFactor) > 0
        ? Number(purchaseConversionFactor)
        : 1;
    const finalPurchaseUom = conversionEnabled
      ? purchaseUom?.trim().toUpperCase() || null
      : null;

    setSubmitting(true);
    setErrorMsg('');

    try {
      if (initialData?.id) {
        const res = await api.updateInventoryItem(initialData.id, {
          name: name.trim(),
          itemCode: itemCode.trim() || undefined,
          canonicalUom,
          purchaseUom: finalPurchaseUom,
          purchaseConversionFactor: factor,
          averageCost: Number(averageCost) || 0,
          reorderPoint: Number(reorderPoint) || 0,
          usageType: isLaundryMode ? initialData.usageType || 'RAW_MATERIAL' : usageType,
        });

        if (res.status === 'success') {
          onSuccess();
          onClose();
        } else {
          setErrorMsg(res.message || 'Gagal memperbarui item persediaan');
        }
      } else {
        const res = await api.createInventoryItem({
          name: name.trim(),
          itemCode: itemCode.trim() || undefined,
          canonicalUom,
          purchaseUom: finalPurchaseUom,
          purchaseConversionFactor: factor,
          averageCost: Number(averageCost) || 0,
          reorderPoint: Number(reorderPoint) || 0,
          usageType: isLaundryMode ? 'RAW_MATERIAL' : usageType,
          initialStock: Number(initialStock) || 0,
          outletId,
        });

        if (res.status === 'success') {
          onSuccess();
          onClose();
        } else {
          setErrorMsg(res.message || 'Gagal mendaftarkan item persediaan');
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Terjadi kesalahan sistem');
    } finally {
      setSubmitting(false);
    }
  };

  const conversionEnabled = isLaundryMode || useConversion;
  const factorNumber = conversionEnabled ? Number(purchaseConversionFactor) || 1 : 1;
  const effectiveCostPerPurchaseUom = Math.round(Number(averageCost || 0) * factorNumber);
  const currentConversionTitle = isLaundryMode
    ? LAUNDRY_CONFIG.conversionTitle
    : activeRoleCfg.conversionTitle;
  const currentConversionDesc = isLaundryMode
    ? LAUNDRY_CONFIG.conversionDesc
    : activeRoleCfg.conversionDesc;
  const currentConversionBadge = isLaundryMode
    ? LAUNDRY_CONFIG.conversionBadge
    : activeRoleCfg.conversionBadge;
  const currentPresets = isLaundryMode ? LAUNDRY_CONFIG.presets : activeRoleCfg.presets;
  const currentPurchaseChips = isLaundryMode
    ? LAUNDRY_CONFIG.purchaseChips
    : activeRoleCfg.purchaseChips;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-xl w-full overflow-hidden shadow-2xl border border-slate-100 animate-in fade-in zoom-in duration-200 flex flex-col max-h-[92dvh] sm:max-h-[90vh]">
        {/* Header - Sticky */}
        <div className="px-6 py-4 sm:py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/60 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-blue-100 text-blue-900 flex items-center justify-center shadow-xs shrink-0">
              <Package className="w-5 h-5 shrink-0" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 truncate">
                {isEditing
                  ? `Edit Master: ${initialData.name}`
                  : isLaundryMode
                  ? 'Tambah Bahan Cuci & Perlengkapan'
                  : 'Tambah Item Persediaan Baru'}
              </h2>
              <p className="text-xs text-slate-500 font-medium truncate">
                {isLaundryMode
                  ? 'Konversi satuan beli (Jerigen/Sak) ke takaran pakai (ML/Gram)'
                  : 'Form menyesuaikan otomatis sesuai peran item yang dipilih'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center border border-slate-200 transition-all cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Container */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Scrollable Form Body */}
          <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 overscroll-contain">
            {errorMsg && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-semibold text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Peran / Klasifikasi Item (Opsi B — khusus non-Laundry) */}
            {!isLaundryMode && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Peran / Klasifikasi Item <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(Object.keys(ROLE_CONFIGS) as InventoryUsageType[]).map((roleKey) => {
                    const cfg = ROLE_CONFIGS[roleKey];
                    const isSelected = usageType === roleKey;
                    return (
                      <button
                        key={roleKey}
                        type="button"
                        onClick={() => handleSelectRole(roleKey)}
                        className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? cfg.activeCardClass
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">{cfg.label}</span>
                          {isSelected && (
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${cfg.activeBadgeClass}`}
                            >
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                              Dipilih
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-normal text-slate-500 mt-0.5 leading-snug">{cfg.desc}</p>
                      </button>
                    );
                  })}
                </div>

                {/* Info Kontekstual Peran Aktif */}
                <div
                  className={`flex items-start gap-2 px-3 py-2 rounded-xl border text-[11px] font-normal leading-snug ${activeRoleCfg.infoClass}`}
                >
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{activeRoleCfg.infoText}</span>
                </div>
              </div>
            )}

            {/* Nama Item */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {isLaundryMode ? LAUNDRY_CONFIG.nameLabel : activeRoleCfg.nameLabel}{' '}
                <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  isLaundryMode ? LAUNDRY_CONFIG.namePlaceholder : activeRoleCfg.namePlaceholder
                }
                className="w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-blue-900/15 focus:border-blue-900 transition-all outline-none"
              />
            </div>

            {/* Kode & Satuan Dasar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {isLaundryMode ? LAUNDRY_CONFIG.codeLabel : activeRoleCfg.codeLabel}
                </label>
                <input
                  type="text"
                  value={itemCode}
                  onChange={(e) => setItemCode(e.target.value)}
                  placeholder={
                    isLaundryMode ? LAUNDRY_CONFIG.codePlaceholder : activeRoleCfg.codePlaceholder
                  }
                  className="w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-blue-900/15 focus:border-blue-900 transition-all outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 whitespace-nowrap">
                  {isLaundryMode ? LAUNDRY_CONFIG.uomLabel : activeRoleCfg.uomLabel}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <SearchableSelect
                  value={canonicalUom}
                  onChange={(val) => setCanonicalUom(val)}
                  allowEmpty={false}
                  accentColor="blue"
                  placeholder="Pilih satuan..."
                  searchPlaceholder="Cari satuan (mis. PCS, BOTOL, GRAM)..."
                  emptyMessage="Satuan tidak ditemukan"
                  triggerClassName="h-10 rounded-xl text-sm bg-slate-50 border-slate-200"
                  options={[
                    ...(!hasCurrentUomInOptions && canonicalUom
                      ? [{ value: canonicalUom, label: canonicalUom }]
                      : []),
                    ...uomOptions.map((opt) => {
                      const [code, desc] = opt.label.split(' — ');
                      return {
                        value: opt.value,
                        label: code || opt.value,
                        sublabel: desc || undefined,
                      };
                    }),
                  ]}
                />
              </div>
            </div>

            {/* SEKSI: KONVERSI SATUAN BELI (Adaptif & Opsional di non-Laundry) */}
            {!isLaundryMode && !useConversion ? (
              <label className="flex items-center justify-between gap-3 p-3.5 bg-slate-50 hover:bg-blue-50/40 rounded-2xl border border-slate-200 cursor-pointer transition-colors">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-white border border-slate-200 text-blue-900 flex items-center justify-center shrink-0">
                    <Calculator className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-900">
                      Gunakan Konversi Satuan Beli (Opsional)
                    </span>
                    <span className="block text-[11px] font-normal text-slate-500">
                      Saat ini 1 beli = 1 {canonicalUom}. Aktifkan jika kulakan dalam dus/pack/karton.
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={useConversion}
                  onChange={(e) => setUseConversion(e.target.checked)}
                  className="w-4 h-4 rounded accent-blue-900 shrink-0 cursor-pointer"
                />
              </label>
            ) : (
              <div className="p-4 bg-blue-50/60 rounded-2xl border border-blue-200 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Calculator className="w-4 h-4 text-blue-900 shrink-0" />
                    <span className="text-xs font-extrabold text-blue-950 truncate">
                      {currentConversionTitle}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {currentConversionBadge && (
                      <span className="text-[10px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full whitespace-nowrap">
                        {currentConversionBadge}
                      </span>
                    )}
                    {!isLaundryMode && (
                      <button
                        type="button"
                        onClick={() => setUseConversion(false)}
                        className="text-[10px] font-bold text-slate-500 hover:text-slate-800 underline cursor-pointer whitespace-nowrap"
                      >
                        Matikan
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {currentConversionDesc}
                </p>

                {/* Chips Preset Cepat */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Pilihan Preset Cepat:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {currentPresets.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className="px-2 py-1 rounded-lg bg-white hover:bg-blue-100 text-[11px] font-bold text-blue-900 border border-blue-200 transition-all cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Satuan Beli Kemasan (Purchase UoM)
                    </label>
                    <input
                      type="text"
                      value={purchaseUom}
                      onChange={(e) => setPurchaseUom(e.target.value.toUpperCase())}
                      placeholder="Contoh: DUS, BOX, PACK, BOTOL..."
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 uppercase"
                    />
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {currentPurchaseChips.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setPurchaseUom(chip)}
                          className={`text-[10px] px-1.5 py-0.5 rounded font-bold transition-all cursor-pointer ${
                            purchaseUom === chip
                              ? 'bg-blue-900 text-white'
                              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Isi per 1 {purchaseUom || 'Kemasan'}
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="any"
                        min="0.0001"
                        value={purchaseConversionFactor}
                        onChange={(e) => setPurchaseConversionFactor(Number(e.target.value))}
                        placeholder="1"
                        className="w-full pl-3 pr-16 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400 pointer-events-none">
                        {canonicalUom}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1">
                      Otomatis dikonversi saat barang masuk / PO
                    </p>
                  </div>
                </div>

                {/* Banner Review Konversi */}
                <div className="p-2.5 bg-white rounded-xl border border-blue-200/80 flex items-center justify-between gap-2 text-xs font-semibold text-blue-950">
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles className="w-4 h-4 text-blue-800 shrink-0" />
                    <span className="truncate">
                      Formula: <b>1 {purchaseUom || 'Satuan Beli'}</b> ={' '}
                      <b>{factorNumber.toLocaleString('id-ID')} {canonicalUom}</b>
                    </span>
                  </div>
                  {averageCost > 0 && factorNumber > 1 && (
                    <span className="text-[11px] font-bold text-emerald-700 font-mono whitespace-nowrap shrink-0">
                      Rp {effectiveCostPerPurchaseUom.toLocaleString('id-ID')} / {purchaseUom}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* HPP & Reorder Point */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {isLaundryMode
                    ? LAUNDRY_CONFIG.costLabel(canonicalUom)
                    : activeRoleCfg.costLabel(canonicalUom)}
                </label>
                <CurrencyInput
                  value={averageCost}
                  onChange={(val) => setAverageCost(val)}
                  placeholder="0"
                  inputClassName="h-10 pl-14 py-2 bg-slate-50 border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-blue-900 focus:ring-2 focus:ring-blue-900/15"
                />
                <p className="text-[11px] font-normal text-slate-500 mt-1">
                  {isLaundryMode ? LAUNDRY_CONFIG.costHelper : activeRoleCfg.costHelper}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Batas Alert Stok Minimum ({canonicalUom})
                </label>
                <input
                  type="number"
                  min="0"
                  value={reorderPoint}
                  onChange={(e) => setReorderPoint(Number(e.target.value))}
                  className="w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-900/15 focus:border-blue-900 transition-all outline-none"
                />
                <p className="text-[11px] font-normal text-slate-500 mt-1">
                  Peringatan saat stok mulai menipis
                </p>
              </div>
            </div>

            {/* Saldo Stok Awal (hanya saat tambah baru) */}
            {!isEditing && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Saldo Stok Awal di Lokasi Aktif ({canonicalUom})
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    value={initialStock}
                    onChange={(e) => setInitialStock(Number(e.target.value))}
                    placeholder="0 jika belum ada fisik di gudang/toko"
                    className="w-full h-10 pl-3.5 pr-16 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-blue-900/15 focus:border-blue-900 transition-all outline-none"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400 pointer-events-none">
                    {canonicalUom}
                  </span>
                </div>
                {conversionEnabled && factorNumber > 1 && initialStock > 0 && (
                  <p className="text-[11px] text-blue-700 font-medium mt-1">
                    Setara dengan {(initialStock / factorNumber).toFixed(2)} {purchaseUom}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons - Sticky Bottom with Safe Area */}
          <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 active:scale-95 text-white text-xs font-bold shadow-md shadow-blue-900/20 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{isEditing ? 'Perbarui Item' : 'Simpan Item'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
