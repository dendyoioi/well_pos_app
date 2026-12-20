import React, { useState, useEffect } from 'react';
import {
  FileText,
  Printer,
  X,
  Banknote,
  CreditCard,
  AlertCircle,
  Loader2,
  Wallet,
  Zap,
  CheckCircle2,
  Landmark,
} from 'lucide-react';
import { api } from '../services/api';
import type { XReportData } from '../types/shift';
import { printElementViaThermalIframe } from '../utils/thermalPrinter';
import { useThermalPrinterHub } from '../hooks/useThermalPrinterHub';

interface XReportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const XReportModal: React.FC<XReportModalProps> = ({ isOpen, onClose }) => {
  const [data, setData] = useState<XReportData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>('80mm');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchXReport = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getXReport();
      if (res.status === 'success') {
        setData(res.data);
      } else {
        setErrorMsg(res.message || 'Gagal memuat X-Report');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Terjadi kesalahan jaringan');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchXReport();
    }
  }, [isOpen]);

  const printerHub = useThermalPrinterHub();
  const [printSuccessMsg, setPrintSuccessMsg] = useState<string | null>(null);
  const [printErrMsg, setPrintErrMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleDirectPrint = async () => {
    if (!data) return;
    setPrintErrMsg(null);
    setPrintSuccessMsg(null);
    try {
      if (!printerHub.isConnected) {
        // Coba auto reconnect dulu
        const reconnected = await printerHub.tryAutoReconnect();
        if (!reconnected) {
          if (printerHub.connectionType === 'usb' && printerHub.isUsbSupported) {
            const ok = await printerHub.connectUsb();
            if (!ok) return;
          } else if (printerHub.isBluetoothSupported) {
            const ok = await printerHub.connectBluetooth();
            if (!ok) return;
          }
        }
      }

      const res = await printerHub.printXZReport(data, 'X', {
        paperSize: paperWidth,
      });

      if (res.mode === 'bluetooth' || res.mode === 'usb') {
        setPrintSuccessMsg(`✓ Slip X-Report Berhasil Dicetak ke Printer ${res.mode === 'bluetooth' ? 'Bluetooth' : 'USB'}!`);
        setTimeout(() => setPrintSuccessMsg(null), 3500);
      }
    } catch (err: any) {
      setPrintErrMsg(err.message || 'Gagal mencetak ke printer');
      setTimeout(() => setPrintErrMsg(null), 4000);
    }
  };

  const handleBrowserPrint = () => {
    printElementViaThermalIframe('x-report-printable', {
      paperWidth,
      title: `X-Report Laporan Berjalan - ${data?.outlet?.name || 'Well POS'}`,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh]">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-950 text-white p-4 sm:p-5 flex items-center justify-between no-print shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-800 flex items-center justify-center text-blue-200 shrink-0">
              <FileText className="w-5 h-5 stroke-[2.5] shrink-0" />
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-800/80 text-[10px] font-bold text-blue-200 uppercase tracking-wider mb-0.5">
                X-Report
              </div>
              <h3 className="font-black text-base text-white truncate">Laporan Berjalan Kasir</h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Paper Width Toggle */}
            <div className="flex items-center bg-blue-950/80 rounded-xl p-0.5 border border-blue-800/80 text-[11px] font-bold">
              <button
                onClick={() => setPaperWidth('58mm')}
                className={`px-2 py-1 rounded-lg transition-all ${
                  paperWidth === '58mm' ? 'bg-blue-800 text-white shadow-xs' : 'text-blue-200 hover:text-white'
                }`}
              >
                58mm
              </button>
              <button
                onClick={() => setPaperWidth('80mm')}
                className={`px-2 py-1 rounded-lg transition-all ${
                  paperWidth === '80mm' ? 'bg-blue-800 text-white shadow-xs' : 'text-blue-200 hover:text-white'
                }`}
              >
                80mm
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-blue-200 hover:text-white hover:bg-blue-800/60 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Receipt Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 bg-slate-100 flex justify-center">
          {loading && !data ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400 gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-blue-900" />
              <span className="text-xs font-semibold">Mengambil data X-Report...</span>
            </div>
          ) : errorMsg ? (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-3 text-rose-700 text-xs font-semibold my-auto">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          ) : data ? (
            <div
              id="x-report-printable"
              className={`bg-white p-4 sm:p-6 shadow-md rounded-2xl border border-slate-200 font-mono text-slate-900 space-y-4 w-full ${
                paperWidth === '58mm' ? 'max-w-[280px] text-[11px]' : 'max-w-[360px] text-xs'
              }`}
            >
              {/* Slip Header */}
              <div className="text-center border-b border-dashed border-slate-300 pb-3">
                <h4 className="font-extrabold text-sm uppercase tracking-tight text-slate-900">
                  {data.outlet.name}
                </h4>
                {data.outlet.address && (
                  <p className="text-[10px] text-slate-500 mt-0.5">{data.outlet.address}</p>
                )}
                <div className="mt-2 py-1 bg-slate-100 rounded-lg text-[10px] font-bold tracking-wider text-slate-700">
                  *** LAPORAN BERJALAN KASIR (X-REPORT) ***
                </div>
              </div>

              {/* Meta Info */}
              <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-3">
                <div className="flex justify-between">
                  <span className="text-slate-500">Kasir:</span>
                  <span className="font-bold">
                    {typeof data.cashier === 'string' && data.cashier.trim()
                      ? data.cashier.trim()
                      : typeof (data.cashier as any)?.name === 'string' && (data.cashier as any).name.trim()
                        ? (data.cashier as any).name.trim()
                        : typeof (data as any).cashierName === 'string' && (data as any).cashierName.trim()
                          ? (data as any).cashierName.trim()
                          : 'Kasir'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Waktu Buka:</span>
                  <span>
                    {new Date(data.startTime).toLocaleString('id-ID', {
                      day: '2-digit',
                      month: '2-digit',
                      year: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Waktu Cetak:</span>
                  <span>
                    {new Date(data.generatedAt).toLocaleString('id-ID', {
                      day: '2-digit',
                      month: '2-digit',
                      year: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Status Shift:</span>
                  <span className="font-bold text-emerald-600">SEDANG BERJALAN (OPEN)</span>
                </div>
              </div>

              {/* Cash Drawer Status */}
              <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-3">
                <div className="font-bold text-slate-800 uppercase text-[10px] tracking-wider mb-1">
                  1. POSISI KAS DI LACI (DRAWER)
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Modal Awal Kas:</span>
                  <span className="font-semibold">
                    Rp {data.cashDrawer.startingCash.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">(+) Penjualan Tunai:</span>
                  <span className="font-semibold text-emerald-700">
                    Rp {data.cashDrawer.cashSales.toLocaleString('id-ID')}
                  </span>
                </div>
                {data.cashDrawer.totalDebtCashIn && data.cashDrawer.totalDebtCashIn > 0 ? (
                  <div className="flex justify-between text-emerald-700">
                    <span>(+) Pelunasan Kasbon:</span>
                    <span className="font-semibold">
                      +Rp {data.cashDrawer.totalDebtCashIn.toLocaleString('id-ID')}
                    </span>
                  </div>
                ) : null}
                {data.cashDrawer.totalCashIn && data.cashDrawer.totalCashIn > 0 ? (
                  <div className="flex justify-between">
                    <span className="text-slate-600">(+) Kas Masuk:</span>
                    <span className="font-semibold text-emerald-700">
                      +Rp {data.cashDrawer.totalCashIn.toLocaleString('id-ID')}
                    </span>
                  </div>
                ) : null}
                {data.cashDrawer.totalCashOut && data.cashDrawer.totalCashOut > 0 ? (
                  <div className="flex justify-between text-rose-700">
                    <span className="text-slate-600">(-) Pengeluaran Kasir:</span>
                    <span className="font-semibold text-rose-700">
                      -Rp {data.cashDrawer.totalCashOut.toLocaleString('id-ID')}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between pt-1 border-t border-slate-200 font-extrabold text-blue-950">
                  <span>Estimasi Kas di Laci:</span>
                  <span className="text-sm">
                    Rp {data.cashDrawer.expectedCashInDrawer.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>

              {/* Rincian Pengeluaran Kasir jika ada */}
              {data.cashMovements && data.cashMovements.length > 0 && (
                <div className="space-y-1 text-[10px] border-b border-dashed border-slate-300 pb-3">
                  <div className="font-bold text-slate-800 uppercase tracking-wider mb-1">
                    RINCIAN PENGELUARAN KASIR
                  </div>
                  {data.cashMovements.map((m: any) => (
                    <div key={m.id} className="flex justify-between text-slate-600">
                      <span className="truncate max-w-[180px]">{m.category} ({m.notes})</span>
                      <span className={`font-mono font-medium ${m.type === 'CASH_OUT' ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {m.type === 'CASH_OUT' ? '-' : '+'}Rp {Number(m.amount).toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Pelunasan Kasbon Pelanggan jika ada */}
              {data.debtPayments && data.debtPayments.length > 0 && (
                <div className="space-y-1 text-[10px] border-b border-dashed border-slate-300 pb-3">
                  <div className="font-bold text-slate-800 uppercase tracking-wider mb-1 flex items-center gap-1">
                    <Wallet className="w-3 h-3 text-emerald-700" />
                    <span>PELUNASAN KASBON TUNAI ({data.debtPayments.length})</span>
                  </div>
                  {data.debtPayments.map((dp) => (
                    <div key={dp.id} className="flex justify-between text-slate-700 py-0.5">
                      <span className="truncate max-w-[190px]">{dp.customerName}</span>
                      <span className="font-mono font-semibold text-emerald-700">
                        +Rp {Number(dp.amount).toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Payment Summary */}
              <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-3">
                <div className="font-bold text-slate-800 uppercase text-[10px] tracking-wider mb-1">
                  2. REKAP OMSET PENJUALAN
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-600 flex items-center gap-1">
                    <Banknote className="w-3 h-3" /> Penjualan Tunai:
                  </span>
                  <span className="font-semibold">
                    Rp {data.paymentSummary.cashSales.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-600 flex items-center gap-1">
                    <CreditCard className="w-3 h-3" /> Penjualan QRIS:
                  </span>
                  <span className="font-semibold">
                    Rp {data.paymentSummary.qrisSales.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-600 flex items-center gap-1">
                    <Landmark className="w-3 h-3" /> Penjualan Transfer Bank:
                  </span>
                  <span className="font-semibold">
                    Rp {Number(data.paymentSummary.transferSales || 0).toLocaleString('id-ID')}
                  </span>
                </div>
                {Number(data.paymentSummary.otherNonCashSales || 0) > 0 && (
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 flex items-center gap-1">
                      <CreditCard className="w-3 h-3" /> Non-Tunai Lainnya:
                    </span>
                    <span className="font-semibold">
                      Rp {Number(data.paymentSummary.otherNonCashSales || 0).toLocaleString('id-ID')}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-1 border-t border-slate-200 font-black text-slate-900">
                  <span>Total Omset Bersih:</span>
                  <span className="text-sm text-blue-900">
                    Rp {data.paymentSummary.netRevenue.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>

              {/* Transaction Metrics */}
              <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-3 text-slate-600">
                <div className="flex justify-between">
                  <span>Total Faktur Berhasil:</span>
                  <span className="font-bold text-slate-900">
                    {data.transactionSummary.totalOrders} Transaksi
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Subtotal Penjualan:</span>
                  <span>Rp {data.transactionSummary.totalGrossSales.toLocaleString('id-ID')}</span>
                </div>
                {data.transactionSummary.totalDiscounts > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>Total Diskon Kasir:</span>
                    <span>-Rp {data.transactionSummary.totalDiscounts.toLocaleString('id-ID')}</span>
                  </div>
                )}
                {data.transactionSummary.totalService > 0 && (
                  <div className="flex justify-between">
                    <span>Biaya Layanan:</span>
                    <span>Rp {data.transactionSummary.totalService.toLocaleString('id-ID')}</span>
                  </div>
                )}
                {data.transactionSummary.totalTax > 0 && (
                  <div className="flex justify-between">
                    <span>PPN (11%):</span>
                    <span>Rp {data.transactionSummary.totalTax.toLocaleString('id-ID')}</span>
                  </div>
                )}
              </div>

              {/* Catatan Kasir jika ada */}
              {data.notes && data.notes !== 'Buka shift kasir harian' && (
                <div className="border-t border-dashed border-slate-300 pt-2 text-[10px] text-slate-600 italic">
                  <span className="font-bold not-italic text-slate-700">Catatan Kasir: </span>
                  {data.notes}
                </div>
              )}

              {/* Footer */}
              <div className="text-center pt-1 text-[10px] text-slate-400">
                <p>Dokumen ini adalah laporan sementara (X-Report).</p>
                <p>Shift kasir masih aktif dan belum ditutup.</p>
              </div>
            </div>
          ) : null}
        </div>

        {/* Modal Footer Actions */}
        <div className="p-4 sm:px-5 bg-white border-t border-slate-200 flex flex-col gap-2.5 no-print shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {printSuccessMsg && (
            <div className="text-[11px] font-bold text-center text-emerald-700 bg-emerald-50 border border-emerald-200 py-1.5 px-3 rounded-xl animate-in fade-in flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>{printSuccessMsg}</span>
            </div>
          )}
          {printErrMsg && (
            <div className="text-[11px] font-bold text-center text-rose-700 bg-rose-50 border border-rose-200 py-1.5 px-3 rounded-xl animate-in fade-in">
              {printErrMsg}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 w-full sm:w-auto px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0 whitespace-nowrap flex items-center justify-center"
            >
              Tutup
            </button>

            <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
              {/* Tombol Cadangan Browser */}
              <button
                type="button"
                onClick={handleBrowserPrint}
                disabled={!data}
                className="h-10 px-3 border border-slate-200 hover:border-blue-300 bg-white hover:bg-blue-50/50 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
                title="Cetak via dialog browser standar"
              >
                <Printer className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>Browser</span>
              </button>

              {/* Tombol Utama: Direct Hardware (Bluetooth / USB) Print */}
              <button
                type="button"
                onClick={handleDirectPrint}
                disabled={!data || printerHub.isPrinting}
                className={`h-10 flex-1 sm:flex-initial min-w-0 px-3.5 sm:px-5 rounded-xl text-xs font-black shadow-md transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer active:scale-[0.99] ${
                  printerHub.isConnected
                    ? 'bg-blue-900 hover:bg-blue-950 text-white shadow-blue-900/20'
                    : 'bg-slate-900 hover:bg-slate-800 text-white shadow-slate-900/20'
                }`}
              >
                {printerHub.isPrinting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-blue-200 shrink-0" />
                    <span className="truncate">Mencetak X-Report...</span>
                  </>
                ) : printerHub.isConnected ? (
                  <>
                    <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="truncate">
                      Cetak {printerHub.connectionType === 'usb' ? 'USB' : 'BT'} ({printerHub.deviceName || paperWidth})
                    </span>
                  </>
                ) : printerHub.deviceName ? (
                  <>
                    <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="truncate">Sambungkan &amp; Cetak</span>
                  </>
                ) : (
                  <>
                    <Printer className="w-4 h-4 text-blue-300 shrink-0" />
                    <span className="truncate">Hubungkan &amp; Cetak ({paperWidth})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
