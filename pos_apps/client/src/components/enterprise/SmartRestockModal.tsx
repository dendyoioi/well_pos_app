import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  X,
  CheckCircle2,
  AlertCircle,
  Truck,
  RefreshCw,
} from 'lucide-react';
import { enterpriseCore4Api } from '../../services/api';
import { formatRupiah } from '../../utils/currency';
import { useDialog } from '../../context/DialogContext';
import type { Outlet } from '../../types/outlet';

export interface RestockSuggestionItem {
  inventoryItemId: string;
  itemCode: string;
  name: string;
  canonicalUom: string;
  onHand: number;
  inTransitQty: number;
  reorderPoint: number;
  targetLevel: number;
  suggestedQty: number;
  estimatedUnitCost: number;
}

interface SmartRestockModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeOutlet?: Outlet | null;
  suggestions: RestockSuggestionItem[];
  loading: boolean;
  onSuccess: () => void;
}

export const SmartRestockModal: React.FC<SmartRestockModalProps> = ({
  isOpen,
  onClose,
  activeOutlet,
  suggestions,
  loading,
  onSuccess,
}) => {
  const dialog = useDialog();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState<string>('');
  const [priority, setPriority] = useState<'NORMAL' | 'URGENT'>('NORMAL');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const nextIds = new Set<string>();
    const nextQty: Record<string, number> = {};
    suggestions.forEach((s) => {
      nextIds.add(s.inventoryItemId);
      nextQty[s.inventoryItemId] = s.suggestedQty;
    });
    setSelectedIds(nextIds);
    setQtyMap(nextQty);
    setNotes(
      `Restock otomatis berdasarkan batas minimum stok (${activeOutlet?.name || 'Lokasi Aktif'})`
    );
    setPriority('NORMAL');
    setError(null);
  }, [isOpen, suggestions, activeOutlet?.name]);

  if (!isOpen) return null;

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedItems = suggestions.filter((s) => selectedIds.has(s.inventoryItemId));
  const totalEstimate = selectedItems.reduce(
    (sum, s) => sum + Math.max(0, qtyMap[s.inventoryItemId] ?? s.suggestedQty) * s.estimatedUnitCost,
    0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!activeOutlet?.id) {
      setError('Outlet / gudang aktif belum dipilih.');
      return;
    }
    if (selectedItems.length === 0) {
      setError('Pilih minimal 1 item untuk diajukan menjadi Purchase Request.');
      return;
    }

    const itemsPayload = selectedItems.map((s) => ({
      inventoryItemId: s.inventoryItemId,
      quantityRequested: Math.max(1, Number(qtyMap[s.inventoryItemId] ?? s.suggestedQty)),
      estimatedUnitCost: s.estimatedUnitCost,
      notes: s.inTransitQty > 0 ? `Ada ${s.inTransitQty} ${s.canonicalUom} dalam perjalanan` : null,
    }));

    setSubmitting(true);
    try {
      const res = await enterpriseCore4Api.createPurchaseRequest({
        outletId: activeOutlet.id,
        priority,
        notes: notes.trim() || null,
        items: itemsPayload,
      });

      if (res.status === 'success') {
        dialog.toast(
          `Smart Restock berhasil membuat PR #${res.data?.prNumber || res.data?.code || ''}!`,
          'success'
        );
        onSuccess();
        onClose();
      } else {
        setError(res.message || 'Gagal mengajukan Purchase Request.');
      }
    } catch (err: any) {
      setError(err?.message || 'Terjadi kesalahan saat membuat PR.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white w-full sm:max-w-3xl rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh]">
        {/* Header */}
        <div className="p-4 sm:px-6 sm:py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 bg-blue-50 text-blue-900 rounded-2xl border border-blue-100 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-blue-950 text-sm sm:text-base truncate">
                Smart Restock (Auto-PR)
              </h3>
              <p className="text-xs text-slate-500 font-medium truncate">
                Saran pembelian otomatis untuk item di bawah batas minimum • {activeOutlet?.name || 'Lokasi Aktif'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {loading ? (
              <div className="p-10 text-center text-xs text-slate-500">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-900" />
                Menghitung saran restock dan stok dalam perjalanan...
              </div>
            ) : suggestions.length === 0 ? (
              <div className="p-10 text-center border border-dashed border-emerald-200 bg-emerald-50/40 rounded-2xl space-y-2">
                <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
                <p className="text-sm font-extrabold text-slate-900">Semua Stok Aman!</p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Tidak ada item yang berada di bawah batas minimum (reorder point) setelah memperhitungkan stok dalam perjalanan.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Prioritas PR</label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPriority('NORMAL')}
                        className={`flex-1 h-9 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          priority === 'NORMAL'
                            ? 'bg-blue-900 text-white border-blue-900'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Normal
                      </button>
                      <button
                        type="button"
                        onClick={() => setPriority('URGENT')}
                        className={`flex-1 h-9 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          priority === 'URGENT'
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Urgent
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Catatan Pengajuan</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:border-blue-900"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  {suggestions.map((s) => {
                    const checked = selectedIds.has(s.inventoryItemId);
                    const qty = qtyMap[s.inventoryItemId] ?? s.suggestedQty;
                    return (
                      <div
                        key={s.inventoryItemId}
                        className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                          checked ? 'bg-blue-50/40 border-blue-200' : 'bg-slate-50/60 border-slate-200 opacity-75'
                        }`}
                      >
                        <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleItem(s.inventoryItemId)}
                            className="mt-1 rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                          />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                              {s.name}
                            </p>
                            <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                              <span className="font-mono">{s.itemCode}</span>
                              <span>• Stok: <strong className="text-rose-700">{s.onHand}</strong> / Min: {s.reorderPoint} {s.canonicalUom}</span>
                              {s.inTransitQty > 0 && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-100 text-blue-900 font-bold text-[10px]">
                                  <Truck className="w-3 h-3" />
                                  +{s.inTransitQty} dlm perjalanan
                                </span>
                              )}
                            </p>
                          </div>
                        </label>

                        <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                          <span className="text-[11px] font-semibold text-slate-500">Ajukan:</span>
                          <input
                            type="number"
                            min={1}
                            step="any"
                            disabled={!checked}
                            value={qty}
                            onChange={(e) =>
                              setQtyMap((prev) => ({
                                ...prev,
                                [s.inventoryItemId]: Math.max(0, parseFloat(e.target.value) || 0),
                              }))
                            }
                            className="w-20 h-9 px-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-black text-right text-slate-900 focus:outline-none focus:border-blue-900 disabled:bg-slate-100"
                          />
                          <span className="text-[11px] font-semibold text-slate-500 min-w-[36px]">
                            {s.canonicalUom}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600">
                    Estimasi Total ({selectedItems.length} item dipilih)
                  </span>
                  <span className="text-base font-black font-mono text-blue-950">
                    {formatRupiah(totalEstimate)}
                  </span>
                </div>
              </>
            )}
          </div>

          <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-10 px-4 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold text-xs hover:bg-slate-50 cursor-pointer flex items-center justify-center whitespace-nowrap"
            >
              Tutup
            </button>
            {suggestions.length > 0 && (
              <button
                type="submit"
                disabled={submitting || selectedItems.length === 0}
                className="h-10 px-5 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                    <span>Mengajukan PR...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Ajukan PR ({selectedItems.length})</span>
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
