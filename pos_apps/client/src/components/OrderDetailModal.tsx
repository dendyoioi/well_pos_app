import React from 'react';
import {
  X,
  Receipt,
  Banknote,
  QrCode,
  Printer,
  Ban,
  UtensilsCrossed,
  CheckCircle2,
  Copy,
  AlertTriangle,
  PackageX,
  Clock,
  Shirt,
  RotateCcw,
  ChevronDown,
  Loader2,
  Landmark,
  CreditCard,
} from 'lucide-react';
import type { Order, OrderChannel } from '../types/order';
import { ORDER_CHANNEL_LABELS } from '../types/order';
import { api } from '../services/api';
import { formatPaymentMethodLabel } from '../utils/paymentMethod';

interface OrderDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  onViewReceipt: (order: Order) => void;
  onAppendOrder?: (order: Order) => void;
  onVoidOrder?: (order: Order) => void;
  onVoidItem?: (order: Order, item: any) => void;
  isLaundryMode?: boolean;
  isRetailMode?: boolean;
  currentUserRole?: string;
  onReturnSuccess?: (message: string) => void;
}

export const OrderDetailModal: React.FC<OrderDetailModalProps> = ({
  isOpen,
  onClose,
  order,
  onViewReceipt,
  onAppendOrder,
  onVoidOrder,
  onVoidItem,
  isLaundryMode = false,
  isRetailMode = false,
  currentUserRole,
  onReturnSuccess,
}) => {
  const [copied, setCopied] = React.useState(false);
  const [isReturnMode, setIsReturnMode] = React.useState(false);
  const [returnQuantities, setReturnQuantities] = React.useState<Record<string, number>>({});
  const [returnRestockFlags, setReturnRestockFlags] = React.useState<Record<string, boolean>>({});
  const [returnReason, setReturnReason] = React.useState<'CUSTOMER_RETURN' | 'DAMAGED_GOODS' | 'WRONG_ITEM' | 'BILLING_ERROR'>('CUSTOMER_RETURN');
  const [refundMethod, setRefundMethod] = React.useState<'CASH' | 'TRANSFER' | 'QRIS'>('CASH');
  const [returnNotes, setReturnNotes] = React.useState('');
  const [supervisorPin, setSupervisorPin] = React.useState('');
  const [returnSubmitting, setReturnSubmitting] = React.useState(false);
  const [returnError, setReturnError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!isOpen || !order) {
      setIsReturnMode(false);
      setReturnError(null);
      setSupervisorPin('');
      setReturnNotes('');
      return;
    }
    const itemsList = (order as any).orderItems || order.items || [];
    const initQty: Record<string, number> = {};
    const initRestock: Record<string, boolean> = {};
    itemsList.forEach((it: any) => {
      initQty[it.id] = 0;
      initRestock[it.id] = true;
    });
    setReturnQuantities(initQty);
    setReturnRestockFlags(initRestock);
    setReturnReason('CUSTOMER_RETURN');
    setRefundMethod('CASH');
    setIsReturnMode(false);
    setReturnError(null);
  }, [isOpen, order?.id]);

  if (!isOpen || !order) return null;

  const isOrderRetail =
    isRetailMode ||
    String((order as any).orderType || '').toUpperCase() === 'RETAIL' ||
    String(order.channel || '').toUpperCase() === 'RETAIL';
  const isCashierRole = (currentUserRole || '').toUpperCase() === 'CASHIER';
  const returnableOrderItems: any[] = (order as any).orderItems || order.items || [];
  const canProcessReturn =
    isOrderRetail &&
    !isLaundryMode &&
    order.orderStatus !== 'VOIDED' &&
    (order.paymentStatus === 'PAID' || order.paymentStatus === 'PARTIALLY_REFUNDED');

  const estimatedReturnTotal = returnableOrderItems.reduce((sum, it) => {
    const q = returnQuantities[it.id] || 0;
    if (q <= 0) return sum;
    const netPrice = Math.max(0, Number(it.unitPrice ?? it.price ?? 0) - Number(it.discountAmount || 0));
    return sum + netPrice * q;
  }, 0);

  const handleSubmitReturn = async () => {
    const selectedItems = returnableOrderItems
      .filter((it) => (returnQuantities[it.id] || 0) > 0)
      .map((it) => ({
        orderItemId: it.id,
        quantity: returnQuantities[it.id],
        restockItem: Boolean(returnRestockFlags[it.id]),
      }));

    if (selectedItems.length === 0) {
      setReturnError('Pilih minimal 1 barang dengan jumlah retur lebih dari 0.');
      return;
    }
    if (isCashierRole && supervisorPin.trim().length < 4) {
      setReturnError('Masukkan PIN Khusus Supervisor / Owner untuk menyetujui retur.');
      return;
    }

    setReturnSubmitting(true);
    setReturnError(null);
    try {
      const res = await api.returnOrderItems(order.id, {
        items: selectedItems,
        reason: returnReason,
        refundMethod,
        notes: returnNotes.trim() || undefined,
        supervisorPin: supervisorPin.trim() || undefined,
      });
      if (res.status !== 'success') {
        setReturnError(res.message || 'Gagal memproses retur barang.');
        return;
      }
      setIsReturnMode(false);
      onClose();
      onReturnSuccess?.(res.message || 'Retur barang berhasil diproses.');
    } catch (err: any) {
      setReturnError(err.message || 'Terjadi kesalahan saat memproses retur barang.');
    } finally {
      setReturnSubmitting(false);
    }
  };

  const isOrderLaundry = isLaundryMode || (order as any).serviceType === 'LAUNDRY' || Boolean((order as any).laundryType) || Boolean((order as any).perfumeVariant);
  const isVoided = order.orderStatus === 'VOIDED';
  const isDineIn = order.channel === 'DINE_IN';
  const isSusulan =
    order.notes?.includes('SUSULAN') ||
    order.notes?.includes('TAMBAHAN') ||
    order.customerName?.includes('Susulan');

  const channelKey = (order.channel || (isOrderLaundry ? 'TAKEAWAY' : 'DINE_IN')) as OrderChannel;
  const channelInfo = ORDER_CHANNEL_LABELS[channelKey] || {
    label: order.channel || (isOrderLaundry ? 'Drop-off Toko' : 'Dine In'),
    color: '#1e3a8a',
    bg: '#dbeafe',
  };

  const isUnpaid = order.paymentStatus === 'UNPAID' || !order.payments || order.payments.length === 0;
  const payment = order.payments?.[0];
  const paymentMethod = isUnpaid ? 'BELUM BAYAR' : (payment?.method || (payment as any)?.paymentMethod || 'CASH');

  const handleCopyInvoice = () => {
    if (order.invoiceNumber) {
      navigator.clipboard.writeText(order.invoiceNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const formattedDate = new Date(order.createdAt).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const formattedTime = new Date(order.createdAt).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="bg-white w-full max-w-2xl max-h-[92dvh] sm:max-h-[88vh] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
      >
        {/* Header Modal */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-900 text-white flex items-center justify-center shrink-0 shadow-xs">
              {isOrderLaundry ? <Shirt className="w-5 h-5" /> : <Receipt className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-black text-blue-950 font-mono tracking-tight truncate">
                  {order.invoiceNumber}
                </h3>
                <button
                  type="button"
                  onClick={handleCopyInvoice}
                  title="Salin Nomor Faktur"
                  className="p-1 hover:bg-slate-200 text-slate-500 hover:text-slate-800 rounded-md transition-colors cursor-pointer"
                >
                  {copied ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>

                {isVoided ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                    VOID / DIBATALKAN
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    LUNAS (PAID)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                <span>{formattedDate}</span>
                <span>•</span>
                <span>{formattedTime} WIB</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 hover:bg-slate-200/80 rounded-xl text-slate-400 hover:text-slate-700 transition-colors cursor-pointer shrink-0"
            title="Tutup Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4 text-xs sm:text-sm">
          {/* VOID Banner Alert */}
          {isVoided && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-900">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <div className="font-black text-rose-800 uppercase tracking-wide">
                  Transaksi Ini Telah Dibatalkan (VOID)
                </div>
                <div className="text-rose-700 leading-relaxed">
                  {order.notes || 'Transaksi telah dibatalkan oleh kasir dengan persetujuan supervisor.'}
                </div>
              </div>
            </div>
          )}

          {/* Susulan / Menu Tambahan Banner */}
          {isSusulan && !isOrderLaundry && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-2.5 text-amber-900">
              <UtensilsCrossed className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <div className="font-black text-amber-800">
                  PESANAN SUSULAN / MENU TAMBAHAN
                </div>
                <div className="text-amber-700 font-medium">
                  {order.notes || 'Pesanan tambahan untuk tagihan meja yang telah diproses.'}
                </div>
              </div>
            </div>
          )}

          {/* Meta Info Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                {isOrderLaundry ? 'Saluran Layanan' : 'Saluran Penjualan'}
              </div>
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-black"
                style={{
                  color: isOrderLaundry ? '#1e3a8a' : channelInfo.color,
                  backgroundColor: isOrderLaundry ? '#dbeafe' : channelInfo.bg,
                }}
              >
                {isOrderLaundry
                  ? (order.channel === 'DELIVERY' ? 'Antar-Jemput' : 'Drop-off Toko')
                  : channelInfo.label}
              </span>
            </div>

            {!isOrderLaundry ? (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Meja / Antrean
                </div>
                <div className="font-black text-slate-900">
                  {order.tableNumber ? `Meja ${order.tableNumber}` : order.queueNumber ? `Antrean #${order.queueNumber}` : '-'}
                </div>
              </div>
            ) : (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Jenis Layanan
                </div>
                <div className="font-black text-blue-950 truncate">
                  {(order as any).laundryType || 'Laundry & Kiloan'}
                </div>
              </div>
            )}

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Pelanggan
              </div>
              <div className="font-bold text-slate-900 truncate">
                {order.customerName || order.customer?.name || 'Umum (Walk-in)'}
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Kasir
              </div>
              <div className="font-bold text-slate-900 truncate">
                {order.cashier?.name || 'Kasir Toko'}
              </div>
            </div>
          </div>

          {/* Items Detail Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider px-1">
              <span>{isOrderLaundry ? 'Daftar Layanan / Cucian' : 'Daftar Menu / Produk'} ({order.orderItems?.length || 0} Item)</span>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">{isOrderLaundry ? 'Layanan Cucian' : 'Produk'}</th>
                      <th className="py-2.5 px-2 text-right">Harga Satuan</th>
                      <th className="py-2.5 px-2 text-center">Qty</th>
                      <th className="py-2.5 px-2 text-right">Diskon</th>
                      <th className="py-2.5 px-3 text-right">Subtotal</th>
                      {!isVoided && onVoidItem && (
                        <th className="py-2.5 px-2 text-center">Aksi</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {order.orderItems?.map((item: any, idx) => {
                      const itemDisc = Number(item.discountAmount || 0);
                      const unitPrice = Number(item.unitPrice || 0);
                      const subtotal = Number(item.subtotal || 0);
                      const prodName = item.product?.name || item.productName || item.name || (isOrderLaundry ? 'Layanan Cucian' : 'Produk');
                      const variantName = item.variantName || item.productVariant?.name;
                      const rawMods = item.modifiers || item.modifiersSnapshot || item.selectedModifiers || [];
                      const mods = Array.isArray(rawMods) ? rawMods : [];
                      const itemNotes = item.notes || item.itemNote;

                      return (
                        <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-2.5 px-3 font-semibold text-slate-900 align-top">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span>{prodName}</span>
                              {variantName && (
                                <span className="text-[10px] text-blue-900 font-extrabold bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                                  {variantName}
                                </span>
                              )}
                            </div>
                            {mods.length > 0 && (
                              <div className="flex items-center gap-1 flex-wrap mt-1">
                                {mods.map((m: any, mIdx: number) => {
                                  const mName = typeof m === 'string' ? m : (m.option?.name || m.name || '');
                                  const mPrice = typeof m === 'string' ? 0 : Number(m.option?.priceDelta || m.priceAdjustment || m.price_adjustment || 0);
                                  if (!mName) return null;
                                  return (
                                    <span
                                      key={mIdx}
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200/80 font-normal"
                                    >
                                      <span className="text-slate-400 font-bold">+</span>
                                      <span>{mName}</span>
                                      {mPrice > 0 && (
                                        <span className="text-emerald-700 font-bold text-[9px] ml-0.5">
                                          (+Rp {mPrice.toLocaleString('id-ID')})
                                        </span>
                                      )}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                            {itemNotes && (
                              <div className="text-[10px] text-slate-400 font-normal italic mt-0.5">
                                Catatan: {itemNotes}
                              </div>
                            )}
                            {item.sku && (
                              <div className="text-[10px] text-slate-400 font-mono font-normal">{item.sku}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right text-slate-600">
                            Rp {unitPrice.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 px-2 text-center font-bold text-slate-900">
                            {item.quantity}
                          </td>
                          <td className="py-2.5 px-2 text-right">
                            {itemDisc > 0 ? (
                              <span className="text-rose-600 font-semibold">
                                -Rp {(itemDisc * item.quantity).toLocaleString('id-ID')}
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-black text-slate-900">
                            Rp {subtotal.toLocaleString('id-ID')}
                          </td>
                          {!isVoided && onVoidItem && (
                            <td className="py-2.5 px-2 text-center">
                              <button
                                type="button"
                                onClick={() => onVoidItem(order, item)}
                                title="Batalkan item ini (Otorisasi Supervisor)"
                                className="inline-flex items-center gap-1 px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[10px] font-bold transition-all active:scale-95 cursor-pointer"
                              >
                                <PackageX className="w-3 h-3 text-amber-700" />
                                <span>Batal</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Rincian Finansial & Pembayaran */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {/* Payment Method Details */}
            <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-2xl space-y-2">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                {isUnpaid ? (
                  <Clock className="w-4 h-4 text-amber-600" />
                ) : paymentMethod === 'CASH' ? (
                  <Banknote className="w-4 h-4 text-emerald-600" />
                ) : ['BANK_TRANSFER', 'TRANSFER'].includes(String(paymentMethod || '').toUpperCase()) ? (
                  <Landmark className="w-4 h-4 text-sky-700" />
                ) : paymentMethod === 'QRIS' ? (
                  <QrCode className="w-4 h-4 text-indigo-600" />
                ) : (
                  <CreditCard className="w-4 h-4 text-slate-600" />
                )}
                <span>Informasi Pembayaran</span>
              </div>

              <div className="space-y-1.5 text-xs text-slate-700">
                <div className="flex justify-between">
                  <span className="text-slate-500">Metode:</span>
                  <span className={`font-bold ${isUnpaid ? 'text-amber-700' : 'text-slate-900'}`}>
                    {formatPaymentMethodLabel(paymentMethod, order.paymentStatus)}
                  </span>
                </div>
                {isUnpaid && (
                  <div className="text-[11px] font-semibold text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200 mt-1">
                    {isOrderLaundry
                      ? 'Pesanan ini belum diselesaikan pembayarannya (Nota Laundry Belum Lunas / Bayar Nanti).'
                      : 'Pesanan ini belum diselesaikan pembayarannya (Meja Aktif / Open Bill).'}
                  </div>
                )}

                {order.payments?.map((p: any, idx) => {
                  const m = p.method || p.paymentMethod || 'CASH';
                  const mUpper = String(m).toUpperCase();
                  const amtPaid = Number(p.amountPaid || p.amount || order.grandTotal);
                  const chgGiven = Number(p.changeGiven || (order as any).changeAmount || 0);
                  const bankSnap = p.metadata;

                  return (
                    <div key={idx} className="space-y-1 pt-1 border-t border-slate-200/60">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Nominal Bayar ({formatPaymentMethodLabel(m, order.paymentStatus)}):</span>
                        <span className="font-bold text-slate-900">
                          Rp {amtPaid.toLocaleString('id-ID')}
                        </span>
                      </div>
                      {mUpper === 'CASH' && chgGiven > 0 && (
                        <div className="flex justify-between text-emerald-700 font-bold">
                          <span>Kembalian:</span>
                          <span>Rp {chgGiven.toLocaleString('id-ID')}</span>
                        </div>
                      )}
                      {(mUpper === 'BANK_TRANSFER' || mUpper === 'TRANSFER') && bankSnap?.bankName && (
                        <div className="flex justify-between text-[11px] text-slate-600">
                          <span>Rekening Tujuan:</span>
                          <span className="font-semibold text-right">
                            {bankSnap.bankName}
                            {bankSnap.accountNumber ? ` (${bankSnap.accountNumber})` : ''}
                          </span>
                        </div>
                      )}
                      {p.referenceNumber && (
                        <div className="flex justify-between text-[11px] text-slate-500 font-mono">
                          <span>
                            {mUpper === 'BANK_TRANSFER' || mUpper === 'TRANSFER'
                              ? 'Ref Transfer:'
                              : mUpper === 'QRIS'
                              ? 'Ref QRIS:'
                              : 'Ref Pembayaran:'}
                          </span>
                          <span>{p.referenceNumber}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Financial Summary */}
            <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-2xl space-y-1.5 text-xs">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider pb-1 border-b border-slate-200/60">
                Ringkasan Biaya
              </div>

              <div className="flex justify-between text-slate-600">
                <span>Subtotal:</span>
                <span>Rp {Number(order.subtotal || 0).toLocaleString('id-ID')}</span>
              </div>

              {Number(order.discountAmount || 0) > 0 && (
                <div className="flex justify-between text-rose-600 font-semibold">
                  <span>Diskon Promo:</span>
                  <span>-Rp {Number(order.discountAmount).toLocaleString('id-ID')}</span>
                </div>
              )}

              {Number(order.serviceCharge || 0) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Biaya Layanan:</span>
                  <span>+Rp {Number(order.serviceCharge).toLocaleString('id-ID')}</span>
                </div>
              )}

              {Number(order.taxAmount || 0) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>{isOrderLaundry ? 'Pajak (PPN):' : 'Pajak (PB1):'}</span>
                  <span>+Rp {Number(order.taxAmount).toLocaleString('id-ID')}</span>
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 flex justify-between items-baseline font-black">
                <span className="text-slate-800 text-xs uppercase">Grand Total:</span>
                <span className="text-base sm:text-lg text-blue-950 font-mono">
                  Rp {Number(order.grandTotal || 0).toLocaleString('id-ID')}
                </span>
              </div>
            </div>
          </div>

          {/* Notes / Catatan Tambahan (jika ada dan bukan void) */}
          {order.notes && !isVoided && !isSusulan && !isReturnMode && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-0.5">
              <span className="font-bold text-slate-500 uppercase text-[10px]">Catatan Faktur:</span>
              <p className="text-slate-700 italic">{order.notes}</p>
            </div>
          )}

          {/* Panel Inline Retur Barang Retail (Zero Stacked Modals) */}
          {isReturnMode && (
            <div className="p-4 bg-blue-50/60 border border-blue-200 rounded-2xl space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-blue-200/70">
                <div className="flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-blue-900" />
                  <h4 className="text-xs sm:text-sm font-black text-blue-950">
                    Form Retur / Refund Barang Fisik
                  </h4>
                </div>
                <span className="text-[11px] font-mono font-bold text-blue-900">
                  Est. Refund: Rp {estimatedReturnTotal.toLocaleString('id-ID')}
                </span>
              </div>

              {returnError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{returnError}</span>
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  Pilih Barang &amp; Opsi Restock
                </label>
                {returnableOrderItems.map((it) => {
                  const maxQty = Number(it.quantity || 1);
                  const curQty = returnQuantities[it.id] || 0;
                  const isRestock = Boolean(returnRestockFlags[it.id]);
                  const itemName = it.product?.name || it.productName || 'Produk';
                  return (
                    <div
                      key={it.id}
                      className="p-3 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 truncate">{itemName}</p>
                        <p className="text-[11px] text-slate-500">
                          Dibeli: {maxQty} • Rp {Number(it.unitPrice ?? it.price ?? 0).toLocaleString('id-ID')}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 flex-wrap">
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isRestock}
                            onChange={(e) =>
                              setReturnRestockFlags((prev) => ({ ...prev, [it.id]: e.target.checked }))
                            }
                            className="rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                          />
                          <span>Kembalikan ke Stok</span>
                        </label>
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-slate-500 font-bold">Qty:</span>
                          <input
                            type="number"
                            min={0}
                            max={maxQty}
                            value={curQty}
                            onChange={(e) => {
                              const v = Math.min(maxQty, Math.max(0, parseInt(e.target.value, 10) || 0));
                              setReturnQuantities((prev) => ({ ...prev, [it.id]: v }));
                            }}
                            className="w-14 px-2 py-1 text-center text-xs font-mono font-bold bg-slate-50 border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Alasan Retur</label>
                  <div className="relative">
                    <select
                      value={returnReason}
                      onChange={(e) => {
                        const val = e.target.value as any;
                        setReturnReason(val);
                        if (val === 'DAMAGED_GOODS') {
                          const nextFlags: Record<string, boolean> = {};
                          returnableOrderItems.forEach((it) => {
                            nextFlags[it.id] = false;
                          });
                          setReturnRestockFlags(nextFlags);
                        }
                      }}
                      className="w-full pl-3 pr-10 py-2 appearance-none bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900/20"
                    >
                      <option value="CUSTOMER_RETURN">Pelanggan Batal / Tukar Barang</option>
                      <option value="DAMAGED_GOODS">Barang Rusak / Cacat (Tidak Restock)</option>
                      <option value="WRONG_ITEM">Salah Scan / Salah Barang</option>
                      <option value="BILLING_ERROR">Kesalahan Input Kasir</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Metode Pengembalian Dana</label>
                  <div className="relative">
                    <select
                      value={refundMethod}
                      onChange={(e) => setRefundMethod(e.target.value as any)}
                      className="w-full pl-3 pr-10 py-2 appearance-none bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900/20"
                    >
                      <option value="CASH">Tunai (Potong Kas Laci Shift)</option>
                      <option value="TRANSFER">Transfer Bank</option>
                      <option value="QRIS">Refund QRIS / E-Wallet</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className={isCashierRole ? '' : 'sm:col-span-2'}>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Catatan Retur (Opsional)</label>
                  <input
                    type="text"
                    value={returnNotes}
                    onChange={(e) => setReturnNotes(e.target.value)}
                    placeholder="Contoh: Segel masih utuh, pelanggan ganti ukuran"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900/20"
                  />
                </div>
                {isCashierRole && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      PIN Khusus Supervisor / Owner *
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      value={supervisorPin}
                      onChange={(e) => setSupervisorPin(e.target.value)}
                      placeholder="Masukkan PIN Otorisasi"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900/20"
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Quick Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between gap-2 flex-wrap shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {isReturnMode ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setIsReturnMode(false);
                  setReturnError(null);
                }}
                disabled={returnSubmitting}
                className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="button"
                onClick={handleSubmitReturn}
                disabled={returnSubmitting}
                className="h-10 px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-xs transition-all cursor-pointer disabled:opacity-60"
              >
                {returnSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    <span>Proses Retur Barang</span>
                  </>
                )}
              </button>
            </>
          ) : (
            <>
          <div className="flex items-center gap-2 flex-wrap">
            {/* Cetak Struk */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onViewReceipt(order);
              }}
              className="h-10 px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs sm:text-sm flex items-center gap-2 transition-all shadow-xs active:scale-95 cursor-pointer"
              title="Lihat Pratinjau Struk Termal"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>Lihat Struk</span>
            </button>

            {/* Retur Barang Retail */}
            {canProcessReturn && (
              <button
                type="button"
                onClick={() => setIsReturnMode(true)}
                className="h-10 px-4 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-bold text-xs sm:text-sm flex items-center gap-2 transition-all shadow-xs active:scale-95 cursor-pointer"
                title="Retur / Refund Barang Fisik dengan Opsi Restock"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Retur Barang</span>
              </button>
            )}

            {/* Order Susulan (HANYA jika DINE IN & BUKAN LAUNDRY & TIDAK VOIDED & BELUM BAYAR / UNPAID) */}
            {onAppendOrder && !isOrderLaundry && !isOrderRetail && isDineIn && !isVoided && order.paymentStatus === 'UNPAID' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onAppendOrder(order);
                }}
                className="h-10 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold text-xs sm:text-sm flex items-center gap-2 transition-all shadow-xs active:scale-95 cursor-pointer"
                title="Buat Pesanan Susulan untuk Meja Ini (Khusus Belum Bayar)"
              >
                <UtensilsCrossed className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Pesanan Susulan</span>
              </button>
            )}

            {/* Void Order (HANYA jika TIDAK VOIDED) */}
            {onVoidOrder && !isVoided && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onVoidOrder(order);
                }}
                className="h-10 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs sm:text-sm flex items-center gap-2 transition-all shadow-xs active:scale-95 cursor-pointer"
                title="Batalkan Transaksi (Approval Supervisor)"
              >
                <Ban className="w-4 h-4 shrink-0" />
                <span>Void</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            Tutup
          </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
