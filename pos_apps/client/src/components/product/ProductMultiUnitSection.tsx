import React from 'react';
import { Plus, Trash2, Barcode, Layers, Sparkles } from 'lucide-react';
import { CurrencyInput } from '../ui/CurrencyInput';

export interface MultiUnitVariantRow {
  id?: string;
  name: string;
  sku: string;
  barcode: string;
  price: number;
  inventoryQuantityMultiplier: number;
}

interface ProductMultiUnitSectionProps {
  baseUnit: string;
  baseSku: string;
  basePrice: number;
  baseCostPrice: number;
  variants: MultiUnitVariantRow[];
  setVariants: React.Dispatch<React.SetStateAction<MultiUnitVariantRow[]>>;
}

const PRESET_UNITS = [
  { name: 'Pack', code: 'PCK', multiplier: 6 },
  { name: 'Lusin', code: 'LSN', multiplier: 12 },
  { name: 'Karton', code: 'KRT', multiplier: 24 },
];

function generateEan13(): string {
  return '899' + Math.floor(1000000000 + Math.random() * 9000000000).toString();
}

export const ProductMultiUnitSection: React.FC<ProductMultiUnitSectionProps> = ({
  baseUnit,
  baseSku,
  basePrice,
  baseCostPrice,
  variants,
  setVariants,
}) => {
  const handleAddVariant = (preset?: { name: string; code: string; multiplier: number }) => {
    const idx = variants.length + 1;
    const unitName = preset?.name || `Satuan ${idx}`;
    const multiplier = preset?.multiplier || 12;
    const skuSuffix = preset?.code || `U${idx}`;
    const cleanBaseSku = (baseSku || 'SKU').trim().toUpperCase();
    const suggestedPrice = basePrice > 0 ? Math.round(basePrice * multiplier) : 0;

    setVariants((prev) => [
      ...prev,
      {
        name: unitName,
        sku: `${cleanBaseSku}-${skuSuffix}`,
        barcode: generateEan13(),
        price: suggestedPrice,
        inventoryQuantityMultiplier: multiplier,
      },
    ]);
  };

  const handleUpdate = (index: number, patch: Partial<MultiUnitVariantRow>) => {
    setVariants((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)));
  };

  const handleRemove = (index: number) => {
    setVariants((prev) => prev.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-4">
      {/* Info Banner */}
      <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 space-y-2">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-blue-900 text-white flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-xs sm:text-sm font-black text-blue-950">
              Multi-Satuan Jual Retail (Berbagi 1 Stok Dasar)
            </h4>
            <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed mt-0.5">
              Jual produk yang sama dalam satuan lebih besar (seperti <strong>Pack</strong>,{' '}
              <strong>Lusin</strong>, atau <strong>Karton</strong>) dengan barcode &amp; harga berbeda.
              Setiap penjualan otomatis memotong stok satuan dasar (<strong>{baseUnit || 'Pcs'}</strong>) sesuai konversi isi.
            </p>
          </div>
        </div>
      </div>

      {/* Quick Presets + Add Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-500 mr-1">Tambah Cepat:</span>
          {PRESET_UNITS.map((preset) => (
            <button
              key={preset.code}
              type="button"
              onClick={() => handleAddVariant(preset)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-900 border border-slate-200 hover:border-blue-200 text-[11px] font-bold transition-colors cursor-pointer"
            >
              {preset.name} ({preset.multiplier} {baseUnit || 'Pcs'})
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => handleAddVariant()}
          className="px-3.5 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Satuan</span>
        </button>
      </div>

      {/* Variant Rows */}
      {variants.length === 0 ? (
        <div className="p-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 text-center space-y-1.5">
          <p className="text-xs font-bold text-slate-700">
            Belum ada satuan tambahan (hanya satuan dasar: 1 {baseUnit || 'Pcs'})
          </p>
          <p className="text-[11px] text-slate-500">
            Klik tombol tambah di atas jika produk ini juga dijual per Pack, Lusin, atau Karton.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {variants.map((row, idx) => {
            const unitCostEstimate = baseCostPrice * (row.inventoryQuantityMultiplier || 1);
            const margin = row.price - unitCostEstimate;
            return (
              <div
                key={row.id || `variant-row-${idx}`}
                className="p-4 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-900 border border-blue-200 text-[11px] font-black">
                      Satuan #{idx + 1}
                    </span>
                    <span className="text-xs font-bold text-slate-700">
                      1 {row.name || 'Satuan'} = {row.inventoryQuantityMultiplier || 1} {baseUnit || 'Pcs'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    title="Hapus satuan ini"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Nama Satuan *
                    </label>
                    <input
                      type="text"
                      value={row.name}
                      onChange={(e) => handleUpdate(idx, { name: e.target.value })}
                      placeholder="Contoh: Karton / Pack / Lusin"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Isi Konversi ({baseUnit || 'Pcs'}) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      step="1"
                      value={row.inventoryQuantityMultiplier}
                      onChange={(e) =>
                        handleUpdate(idx, {
                          inventoryQuantityMultiplier: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Harga Jual Satuan *
                    </label>
                    <CurrencyInput
                      value={row.price}
                      onChange={(val) => handleUpdate(idx, { price: val })}
                      placeholder="0"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      SKU Satuan *
                    </label>
                    <input
                      type="text"
                      value={row.sku}
                      onChange={(e) => handleUpdate(idx, { sku: e.target.value })}
                      placeholder="Contoh: AIR-600-KRT"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                      required
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Barcode Satuan (Opsional / Scan Dus)
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Barcode className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={row.barcode}
                          onChange={(e) => handleUpdate(idx, { barcode: e.target.value })}
                          placeholder="Scan atau generate EAN-13"
                          className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUpdate(idx, { barcode: generateEan13() })}
                        className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                        title="Generate Barcode EAN-13 Otomatis"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-blue-900" />
                        <span>Acak</span>
                      </button>
                    </div>
                  </div>
                </div>

                {baseCostPrice > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                    <span className="text-slate-500">
                      Estimasi Modal ({row.inventoryQuantityMultiplier} {baseUnit || 'Pcs'}):{' '}
                      <strong className="font-mono text-slate-700">
                        Rp {unitCostEstimate.toLocaleString('id-ID')}
                      </strong>
                    </span>
                    <span
                      className={`font-bold font-mono ${
                        margin >= 0 ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      Margin: {margin >= 0 ? '+' : ''}Rp {margin.toLocaleString('id-ID')}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
