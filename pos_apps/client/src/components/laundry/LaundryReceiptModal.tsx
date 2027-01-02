import React, { useState, useRef, useEffect } from 'react';
import {
  Printer,
  Smartphone,
  Monitor,
  X,
  Archive,
  Clock,
  Tag,
  Bluetooth,
  ExternalLink,
  Copy,
  Check,
  QrCode,
  MessageCircle,
  MoreHorizontal,
  ChevronUp,
} from 'lucide-react';
import type { LaundryQueueOrder } from '../../types/laundry';
import type { Outlet } from '../../types/outlet';
import { api, authStorage } from '../../services/api';
import { useThermalPrinterHub } from '../../hooks/useThermalPrinterHub';
import { printElementViaThermalIframe } from '../../utils/thermalPrinter';
import { buildLaundryProductionTagEscPos, buildReceiptEscPos } from '../../utils/escpos';
import { useDialog } from '../../context/DialogContext';
import { WhatsAppSendPreviewModal } from '../ui/WhatsAppSendPreviewModal';
import { generateQrDataUrl } from '../../utils/qrGenerator';
import { summarizeGarmentUnits } from '../../utils/laundrySorting';
import {
  formatPaymentMethodLabel,
  getDefaultBankAccount,
  getOutletBankTransferConfig,
} from '../../utils/paymentMethod';

interface LaundryReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: LaundryQueueOrder | null;
  outlet?: Outlet | null;
  initialTab?: 'RECEIPT' | 'PRODUCTION_TAG';
  requireDropoffLabel?: boolean;
  onLabelConfirmed?: (orderId: string) => void;
}

export const LaundryReceiptModal: React.FC<LaundryReceiptModalProps> = ({
  isOpen,
  onClose,
  order,
  outlet,
  initialTab = 'RECEIPT',
  requireDropoffLabel = false,
  onLabelConfirmed,
}) => {
  const dialog = useDialog();
  const [paperSize, setPaperSize] = useState<'58mm' | '80mm'>('58mm');
  const [activeTab, setActiveTab] = useState<'RECEIPT' | 'PRODUCTION_TAG'>(initialTab);
  const [printStatusMsg, setPrintStatusMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [waPreviewOpen, setWaPreviewOpen] = useState(false);
  const [waPreviewMessage, setWaPreviewMessage] = useState('');
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [labelConfirmed, setLabelConfirmed] = useState(false);
  const [confirmingLabel, setConfirmingLabel] = useState(false);
  const [showUnprintedCloseWarn, setShowUnprintedCloseWarn] = useState(false);
  const [trackingQrDataUrl, setTrackingQrDataUrl] = useState('');
  const [tagQrDataUrl, setTagQrDataUrl] = useState('');
  const receiptPrintRef = useRef<HTMLDivElement>(null);
  const actionMenuRef = useRef<HTMLDivElement>(null);
  const printerHub = useThermalPrinterHub();

  const trackingUrl = order
    ? typeof window !== 'undefined'
      ? `${window.location.origin}/track/${encodeURIComponent(order.invoiceNumber)}`
      : `https://wellpos.id/track/${encodeURIComponent(order.invoiceNumber)}`
    : '';

  const complaintUrl = order
    ? typeof window !== 'undefined'
      ? `${window.location.origin}/complaint/${encodeURIComponent(order.invoiceNumber)}`
      : `https://wellpos.id/complaint/${encodeURIComponent(order.invoiceNumber)}`
    : '';

  useEffect(() => {
    if (!isOpen || !order?.invoiceNumber) {
      setTrackingQrDataUrl('');
      setTagQrDataUrl('');
      return;
    }

    let active = true;
    Promise.all([
      generateQrDataUrl(trackingUrl, 180),
      generateQrDataUrl(order.invoiceNumber, 160),
    ])
      .then(([trackingQr, tagQr]) => {
        if (!active) return;
        setTrackingQrDataUrl(trackingQr);
        setTagQrDataUrl(tagQr);
      })
      .catch((err) => {
        console.error('Failed to generate local QR codes:', err);
      });

    return () => {
      active = false;
    };
  }, [isOpen, order?.invoiceNumber, trackingUrl]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setLabelConfirmed(Boolean(order?.isLabelPrinted));
      setShowUnprintedCloseWarn(false);
    } else {
      setActionMenuOpen(false);
      setShowUnprintedCloseWarn(false);
    }
  }, [isOpen, initialTab, order?.id, order?.isLabelPrinted]);

  const confirmDropoffLabelDone = async () => {
    if (!order || labelConfirmed || confirmingLabel) return;
    const targetOrderId = order.orderId || order.id;
    try {
      setConfirmingLabel(true);
      const currentUser = authStorage.getUser();
      const res = await api.advanceLaundryStage(targetOrderId, {
        nextStage: 'LABEL',
        action: 'COMPLETE',
        operatorName: currentUser?.name || 'Kasir Drop-off',
        notes: 'Label / tag keranjang dicetak & ditempel saat Drop-off',
      });
      if (res.status === 'success') {
        setLabelConfirmed(true);
        setShowUnprintedCloseWarn(false);
        onLabelConfirmed?.(targetOrderId);
        window.dispatchEvent(new CustomEvent('wellpos:laundry_order_created'));
      }
    } catch {
      // Offline / network edge case: keep UI responsive
    } finally {
      setConfirmingLabel(false);
    }
  };

  const handleRequestClose = () => {
    if (requireDropoffLabel && !labelConfirmed && !showUnprintedCloseWarn) {
      setShowUnprintedCloseWarn(true);
      setActiveTab('PRODUCTION_TAG');
      return;
    }
    onClose();
  };

  useEffect(() => {
    if (!actionMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (actionMenuRef.current && !actionMenuRef.current.contains(event.target as Node)) {
        setActionMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActionMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [actionMenuOpen]);

  if (!isOpen || !order) return null;

  const handleCopyLink = () => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(trackingUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleDownloadQrCard = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 780;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background kartu putih bersih
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Header Background Deep Navy
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, canvas.width, 115);

    // Nama Outlet
    const storeTitle = outlet?.name || (order as any)?.outlet?.name || 'WELL POS LAUNDRY';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(storeTitle.toUpperCase(), canvas.width / 2, 50);

    ctx.fillStyle = '#93c5fd';
    ctx.font = '15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('KARTU PELACAKAN STATUS CUCIAN', canvas.width / 2, 84);

    // Badge Nomor Invoice
    ctx.fillStyle = '#f8fafc';
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(50, 140, 500, 56, 14);
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      ctx.fillRect(50, 140, 500, 56);
      ctx.strokeRect(50, 140, 500, 56);
    }

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(order.invoiceNumber, canvas.width / 2, 176);

    // Info Pelanggan
    const custName = order.customerName ? `Pelanggan: ${order.customerName}` : '';
    if (custName) {
      ctx.fillStyle = '#475569';
      ctx.font = '15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(custName, canvas.width / 2, 226);
    }

    // Teks Ajakan Scan
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('Scan untuk Lacak Status Cucian', canvas.width / 2, 265);

    const qrUrl = (await generateQrDataUrl(trackingUrl, 350)) || trackingQrDataUrl;
    if (!qrUrl) return;
    const qrImg = new Image();

    const triggerDownload = () => {
      try {
        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = `QR-Tracking-${order.invoiceNumber}.png`;
        link.href = dataUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } catch {
        const fallbackLink = document.createElement('a');
        fallbackLink.href = qrUrl;
        fallbackLink.download = `QR-Tracking-${order.invoiceNumber}.png`;
        fallbackLink.target = '_blank';
        document.body.appendChild(fallbackLink);
        fallbackLink.click();
        document.body.removeChild(fallbackLink);
      }
    };

    qrImg.onload = () => {
      // Box bingkai putih untuk QR
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(150, 290, 300, 300);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.strokeRect(150, 290, 300, 300);
      ctx.drawImage(qrImg, 160, 300, 280, 280);

      // Teks URL Pelacakan
      ctx.fillStyle = '#64748b';
      ctx.font = '13px monospace';
      ctx.fillText(trackingUrl, canvas.width / 2, 630);

      // Footer
      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText('Simpan kartu ini atau scan dengan kamera HP Anda', canvas.width / 2, 675);
      ctx.fillText('Well POS Laundry • Real-time Order Tracking', canvas.width / 2, 700);

      triggerDownload();
    };

    qrImg.onerror = () => {
      triggerDownload();
    };

    qrImg.src = qrUrl;
  };

  const is58mm = paperSize === '58mm';
  const remainingAmount = Math.max(0, order.grandTotal - (order.paidAmount || 0));
  const isPaid = order.paymentStatus === 'PAID' || remainingAmount === 0;
  const latestPayment = (() => {
    if (!Array.isArray(order.payments) || order.payments.length === 0) return null;
    const withTimestamp = order.payments.filter((p) => Boolean((p as any)?.createdAt));
    if (withTimestamp.length > 0) {
      return withTimestamp.reduce((latest, cur) =>
        new Date((cur as any).createdAt).getTime() > new Date((latest as any).createdAt).getTime()
          ? cur
          : latest
      );
    }
    return order.payments[0];
  })();
  const effectivePaymentMethod: string | null =
    latestPayment?.paymentMethod ||
    (latestPayment as any)?.method ||
    order.paymentMethod ||
    (isPaid ? null : 'UNPAID');
  const effectiveBankSnap = latestPayment?.metadata || order.paymentBankSnapshot || null;
  const effectiveRefNum = latestPayment?.referenceNumber || order.paymentReferenceNumber || null;
  const isTransferPayment =
    String(effectivePaymentMethod || '').toUpperCase() === 'BANK_TRANSFER' ||
    String(effectivePaymentMethod || '').toUpperCase() === 'TRANSFER';
  const defaultOutletBank = getDefaultBankAccount(getOutletBankTransferConfig(outlet));

  const handlePrintCustomerReceipt = async () => {
    const tabChanged = activeTab !== 'RECEIPT';
    setActiveTab('RECEIPT');
    if (!trackingQrDataUrl) {
      const generated = await generateQrDataUrl(trackingUrl, 180);
      setTrackingQrDataUrl(generated);
      await new Promise((r) => setTimeout(r, 40));
    } else if (tabChanged) {
      await new Promise((r) => setTimeout(r, 80));
    }
    setPrintStatusMsg('Memproses pencetakan nota...');
    try {
      const res = await printerHub.printReceipt(
        {
          ...order,
          outlet: outlet || (order as any).outlet,
        },
        { paperSize }
      );
      if (res.mode === 'bluetooth' || res.mode === 'usb') {
        setPrintStatusMsg(`✓ Berhasil dikirim ke printer ${res.mode.toUpperCase()}`);
      } else {
        setPrintStatusMsg('✓ Dialog cetak terbuka');
      }
      setTimeout(() => setPrintStatusMsg(null), 3000);
    } catch {
      printElementViaThermalIframe('thermal-receipt-content', { paperWidth: paperSize });
      setPrintStatusMsg('Fallback ke cetak sistem');
      setTimeout(() => setPrintStatusMsg(null), 3000);
    }
  };

  const handlePrintProductionTag = async () => {
    const tabChanged = activeTab !== 'PRODUCTION_TAG';
    setActiveTab('PRODUCTION_TAG');
    if (!tagQrDataUrl) {
      const generated = await generateQrDataUrl(order.invoiceNumber, 160);
      setTagQrDataUrl(generated);
      await new Promise((r) => setTimeout(r, 40));
    } else if (tabChanged) {
      await new Promise((r) => setTimeout(r, 80));
    }
    setPrintStatusMsg('Memproses pencetakan tag...');
    try {
      const res = await printerHub.printLaundryProductionTag(
        {
          ...order,
          outlet: outlet || (order as any).outlet,
        },
        { paperSize }
      );
      if (res.mode === 'bluetooth' || res.mode === 'usb') {
        setPrintStatusMsg(`✓ Tag berhasil dikirim ke printer ${res.mode.toUpperCase()}`);
      } else {
        setPrintStatusMsg('✓ Dialog cetak terbuka');
      }
      setTimeout(() => setPrintStatusMsg(null), 3000);
    } catch {
      printElementViaThermalIframe('production-tag-printable', { paperWidth: paperSize });
      setPrintStatusMsg('Fallback ke cetak sistem');
      setTimeout(() => setPrintStatusMsg(null), 3000);
    }
    if (!labelConfirmed) {
      await confirmDropoffLabelDone();
    }
  };

  const handlePrintRawBt = (type: 'RECEIPT' | 'PRODUCTION_TAG') => {
    try {
      const printableOrder = {
        ...order,
        outlet: outlet || (order as any).outlet,
      };
      const rawBytes =
        type === 'PRODUCTION_TAG'
          ? buildLaundryProductionTagEscPos(printableOrder, { paperSize })
          : buildReceiptEscPos(printableOrder, { paperSize });
      printerHub.printViaRawBt(rawBytes);
    } catch {
      window.print();
    }
    if (type === 'PRODUCTION_TAG' && !labelConfirmed) {
      confirmDropoffLabelDone();
    }
  };

  const handleShareWhatsApp = () => {
    const itemsSummary = order.items && order.items.length > 0
      ? order.items.map((it) => {
          let line = `• ${it.name} (${it.quantity} ${it.unit}): Rp ${it.subtotal.toLocaleString('id-ID')}`;
          if (it.addons && it.addons.length > 0) {
            const addonText = it.addons.map(a => `  + ${a.name} (+Rp ${a.total.toLocaleString('id-ID')})`).join('\n');
            line += `\n${addonText}`;
          }
          return line;
        }).join('\n')
      : `• ${order.serviceName} (${order.totalWeightKg ? `${order.totalWeightKg} Kg` : `${order.totalPieces} Pcs`})`;

    const dType = (order.deliveryType as string) || '';
    let deliveryModaText = 'Moda: *🧺 Ambil di Toko*\n';
    if (dType === 'PICKUP_ONLY') {
      deliveryModaText = `Moda: *🛵 Jemput Cucian Saja*\nAlamat: ${order.customerAddress || '-'}\n`;
    } else if (dType === 'DELIVERY_ONLY' || dType === 'DELIVERY') {
      deliveryModaText = `Moda: *🛵 Antar ke Alamat Pelanggan*\nAlamat: ${order.customerAddress || '-'}\n`;
    } else if (dType === 'PICKUP_AND_DELIVERY') {
      deliveryModaText = `Moda: *🛵 Antar-Jemput Bolak-Balik*\nAlamat: ${order.customerAddress || '-'}\n`;
    }

    const message = `*TANDA TERIMA LAUNDRY — ${outlet?.name || 'WELL LAUNDRY'}*
No. Nota: *${order.invoiceNumber}*
Pelanggan: ${order.customerName}
${deliveryModaText}Aroma: ${order.perfumeVariant}
${order.rackCode ? `Lokasi Rak: *${order.rackCode}*\n` : ''}Estimasi Selesai: *${order.estimatedReadyAt ? new Date(order.estimatedReadyAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : 'Sesuai Jadwal'}*

*Rincian Cucian:*
${itemsSummary}

${order.deliveryFee ? `Biaya Delivery: Rp ${order.deliveryFee.toLocaleString('id-ID')}\n` : ''}Total Biaya: Rp ${order.grandTotal.toLocaleString('id-ID')}
Terbayar: Rp ${(order.paidAmount || 0).toLocaleString('id-ID')}
Status Pembayaran: *${isPaid ? 'LUNAS' : `BELUM LUNAS (Sisa: Rp ${remainingAmount.toLocaleString('id-ID')})`}*${
      (isPaid || (order.paidAmount || 0) > 0) && effectivePaymentMethod && effectivePaymentMethod !== 'UNPAID'
        ? `\nMetode Pembayaran: ${formatPaymentMethodLabel(effectivePaymentMethod, order.paymentStatus)}${
            isTransferPayment && effectiveBankSnap?.bankName
              ? ` (${effectiveBankSnap.bankName}${effectiveBankSnap.accountNumber ? ` • ${effectiveBankSnap.accountNumber}` : ''})`
              : ''
          }${effectiveRefNum ? `\nRef. Transfer: ${effectiveRefNum}` : ''}`
        : ''
    }${
      !isPaid && defaultOutletBank
        ? `\n\n💳 *Info Transfer Bank (${defaultOutletBank.bankName}):*\nNo. Rek: *${defaultOutletBank.accountNumber}* (a.n. ${defaultOutletBank.accountHolder})`
        : ''
    }

🔍 *Pantau Status Cucian Live:*
${trackingUrl}

🛡️ *Form Keluhan & Garansi (Aktif 1x24 Jam setelah selesai):*
${complaintUrl}

Harap simpan pesan tanda terima ini saat pengambilan cucian. Terima kasih!`;

    setWaPreviewMessage(message);
    setWaPreviewOpen(true);
  };

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4 animate-fadeIn">
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[94dvh] sm:max-h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center font-bold">
              {activeTab === 'PRODUCTION_TAG' ? <Tag className="w-5 h-5" /> : <Printer className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="font-bold text-slate-900 text-sm">
                  {activeTab === 'PRODUCTION_TAG' ? 'Tag Keranjang Produksi' : 'Cetak Struk & Tanda Terima'}
                </h3>
                {printerHub.isConnected ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                    <Bluetooth className="w-2.5 h-2.5 text-emerald-600" />
                    <span>{printerHub.deviceName || 'Thermal'}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600">
                    <Printer className="w-2.5 h-2.5 text-slate-400" />
                    <span>Cetak Sistem</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">Nota {order.invoiceNumber} — {order.customerName}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Ukuran Kertas Selector */}
            <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setPaperSize('58mm')}
                className={`px-2 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                  is58mm ? 'bg-blue-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="w-3 h-3" />
                <span>58mm</span>
              </button>
              <button
                type="button"
                onClick={() => setPaperSize('80mm')}
                className={`px-2 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                  !is58mm ? 'bg-blue-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Monitor className="w-3 h-3" />
                <span>80mm</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleRequestClose}
              className="text-slate-400 hover:text-slate-600 text-sm font-bold p-1 ml-1 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Banner Wajib Cetak Label Drop-off */}
        {requireDropoffLabel && (
          <div
            className={`px-4 py-2.5 border-b text-xs shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              labelConfirmed
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : showUnprintedCloseWarn
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              <Tag
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  labelConfirmed
                    ? 'text-emerald-600'
                    : showUnprintedCloseWarn
                    ? 'text-rose-600'
                    : 'text-amber-700'
                }`}
              />
              <div className="min-w-0">
                {labelConfirmed ? (
                  <span className="font-bold block">
                    ✓ Label keranjang selesai dicetak/dikonfirmasi — order siap masuk antrean Sortir &amp; QC.
                  </span>
                ) : showUnprintedCloseWarn ? (
                  <span className="font-bold block">
                    Wajib Drop-off: Label keranjang belum dicetak! Cetak label di bawah atau konfirmasi jika sudah ditempel manual.
                  </span>
                ) : (
                  <span className="font-bold block">
                    Wajib Drop-off: Cetak &amp; tempel Label Keranjang (Tag Produksi) sebelum dikirim ke Sortir &amp; QC.
                  </span>
                )}
              </div>
            </div>
            {!labelConfirmed ? (
              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={handlePrintProductionTag}
                  disabled={confirmingLabel}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-black cursor-pointer transition-colors"
                >
                  {confirmingLabel ? 'Menyimpan...' : 'Cetak Label Wajib'}
                </button>
                <button
                  type="button"
                  onClick={confirmDropoffLabelDone}
                  disabled={confirmingLabel}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-amber-950 text-[11px] font-bold cursor-pointer transition-colors"
                >
                  Sudah Ditempel
                </button>
                {showUnprintedCloseWarn && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-100 border border-rose-300 text-rose-800 text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    Tutup Nanti
                  </button>
                )}
              </div>
            ) : null}
          </div>
        )}

        {/* Tab Switcher: Nota Pelanggan vs Tag Produksi */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-4 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('RECEIPT')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'RECEIPT'
                ? 'border-blue-900 text-blue-900 bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Nota Pelanggan</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('PRODUCTION_TAG')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'PRODUCTION_TAG'
                ? 'border-blue-900 text-blue-900 bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Tag Produksi (Keranjang)</span>
          </button>
        </div>

        {/* Scrollable Receipt Preview Area */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 bg-slate-100/60 flex justify-center items-start">
          <div
            ref={receiptPrintRef}
            id={activeTab === 'PRODUCTION_TAG' ? 'production-tag-printable' : 'thermal-receipt-content'}
            className={`bg-[#fffdfa] border border-slate-300/80 p-5 shadow-lg text-slate-900 font-mono text-xs leading-snug space-y-3 transition-all rounded-sm print:m-0 print:border-none print:shadow-none ${
              is58mm ? 'w-64 max-w-full text-[10px]' : 'w-80 max-w-full text-[11px]'
            }`}
          >
            {activeTab === 'PRODUCTION_TAG' ? (
              /* ==================================================== */
              /* TAMPILAN TAG PRODUKSI / TANDA KERANJANG (OPERASIONAL) */
              /* ==================================================== */
              <>
                <div className="text-center space-y-0.5">
                  <div className="text-[9px] font-black tracking-widest text-blue-950 uppercase">
                    *** TAG KERANJANG PRODUKSI ***
                  </div>
                  <div className="font-extrabold text-xs uppercase text-slate-900">
                    {outlet?.name || 'WELL POS LAUNDRY'}
                  </div>
                </div>

                <div className="border-b-2 border-dashed border-slate-900 my-2" />

                {/* Box Nomor Nota Besar & QR Code */}
                <div className="border-2 border-slate-900 p-2 text-center rounded bg-slate-50 space-y-2">
                  <div className="text-lg font-black text-slate-900 tracking-wider">
                    {order.invoiceNumber}
                  </div>
                  <div className="flex justify-center py-1 text-center">
                    {tagQrDataUrl ? (
                      <img
                        src={tagQrDataUrl}
                        alt={order.invoiceNumber}
                        className={`receipt-qr-img block mx-auto object-contain border border-slate-200 rounded p-1 bg-white ${
                          is58mm ? 'w-[72px] h-[72px]' : 'w-[84px] h-[84px]'
                        }`}
                      />
                    ) : (
                      <div
                        className={`mx-auto flex items-center justify-center border border-slate-200 rounded bg-white text-[8px] text-slate-400 ${
                          is58mm ? 'w-[72px] h-[72px]' : 'w-[84px] h-[84px]'
                        }`}
                      >
                        Memuat QR...
                      </div>
                    )}
                  </div>
                  <div className="text-[9px] font-bold text-slate-600">
                    Pindai QR di Stasiun Cuci / Pengering
                  </div>
                </div>

                {/* Info Operasional */}
                <div className="space-y-1.5 text-[10px] text-slate-800 pt-1">
                  <div className="flex justify-between border-b border-dotted border-slate-300 pb-1">
                    <span className="text-slate-500 font-bold">Pelanggan:</span>
                    <span className="font-black text-slate-900">{order.customerName}</span>
                  </div>

                  <div className="flex justify-between border-b border-dotted border-slate-300 pb-1">
                    <span className="text-slate-500 font-bold">Layanan:</span>
                    <span className="font-bold text-slate-900 text-right">{order.serviceName}</span>
                  </div>

                  <div className="flex justify-between gap-2 border-b border-dotted border-slate-300 pb-1">
                    <span className="text-slate-500 font-bold shrink-0">Bobot &amp; Sortir:</span>
                    <span className="font-black text-blue-950 text-right">
                      {order.totalWeightKg ? `${order.totalWeightKg} Kg` : '-'}
                      {order.isSorted ||
                      (Array.isArray(order.garmentCounts) && order.garmentCounts.length > 0) ||
                      (order.totalPieces || 0) > 0
                        ? ` • ${summarizeGarmentUnits(order.garmentCounts, order.totalPieces).formatted}`
                        : ' • Menunggu Sortir'}
                    </span>
                  </div>

                  {Array.isArray(order.garmentCounts) && order.garmentCounts.length > 0 && (
                    <div className="p-1.5 rounded bg-emerald-50/80 border border-emerald-200 space-y-0.5 text-[9px]">
                      <div className="font-black text-emerald-900 uppercase">Rincian Item Sortir:</div>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-slate-800">
                        {order.garmentCounts.map((g, idx) => (
                          <div key={`${g.type}-${idx}`} className="flex justify-between gap-1">
                            <span className="truncate">{g.type}</span>
                            <span className="font-bold shrink-0">
                              {g.qty} {g.unit || 'Pcs'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-between border-b border-dotted border-slate-300 pb-1">
                    <span className="text-slate-500 font-bold">Aroma Parfum:</span>
                    <span className="font-bold text-purple-950">{order.perfumeVariant || 'Tanpa Parfum'}</span>
                  </div>

                  {order.rackCode && (
                    <div className="flex justify-between border-b border-dotted border-slate-300 pb-1 bg-emerald-50 px-1 py-0.5 rounded">
                      <span className="text-emerald-800 font-black">Lokasi Rak:</span>
                      <span className="font-black text-emerald-950">{order.rackCode}</span>
                    </div>
                  )}

                  {/* Target SLA Deadline */}
                  <div className="p-1.5 rounded bg-amber-50 border border-amber-300 text-center mt-2">
                    <div className="text-[9px] font-black uppercase text-amber-900">
                      TARGET DEADLINE SELESAI (SLA):
                    </div>
                    <div className="text-xs font-black text-amber-950 mt-0.5">
                      {order.estimatedReadyAt
                        ? new Date(order.estimatedReadyAt).toLocaleString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Sesuai Antrean'}
                    </div>
                  </div>

                  {/* Catatan QC & Sortir */}
                  {((Array.isArray(order.defects) && order.defects.length > 0) ||
                    order.defectNotes ||
                    order.customerNotes) && (
                    <div className="p-1.5 rounded bg-rose-50 border border-rose-200 space-y-1 text-[9px] mt-2">
                      <div className="font-black text-rose-900">CATATAN SORTIR / QC KENDALA:</div>
                      {Array.isArray(order.defects) && order.defects.length > 0 && (
                        <div className="text-rose-950 font-bold">
                          Kendala: {order.defects.join(', ')}
                        </div>
                      )}
                      {order.defectNotes && (
                        <div className="italic text-rose-900">"{order.defectNotes}"</div>
                      )}
                      {order.customerNotes && (
                        <div className="text-slate-600">Ket: {order.customerNotes}</div>
                      )}
                    </div>
                  )}
                </div>

                <div className="border-b-2 border-dashed border-slate-900 my-2" />

                <div className="text-center text-[9px] font-bold text-slate-500">
                  * Tempelkan pada keranjang cucian di workshop *
                </div>
              </>
            ) : (
              /* ==================================================== */
              /* TAMPILAN NOTA RESMI PELANGGAN (STRUK NOTA LENGKAP)    */
              /* ==================================================== */
              <>
                {/* Header Toko */}
            <div className="text-center space-y-0.5">
              <div className="font-black text-sm uppercase tracking-wide text-blue-950">
                {outlet?.name || 'WELL POS LAUNDRY'}
              </div>
              <div className="text-[10px] text-slate-600">
                {outlet?.address || 'Layanan Binatu & Dry Clean Profesional'}
              </div>
              {outlet?.phone && (
                <div className="text-[10px] text-slate-600">
                  Telp / WA: {outlet.phone}
                </div>
              )}
            </div>

            <div className="border-b border-dashed border-slate-400 my-2" />

            {/* Kotak Nomor Nota & Status */}
            <div className="border border-slate-900 p-2 text-center rounded bg-slate-50">
              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-600">
                TANDA TERIMA CUCIAN
              </div>
              <div className="text-base font-black text-slate-900 tracking-wider">
                {order.invoiceNumber}
              </div>
              {order.rackCode && (
                <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[10px] font-black">
                  <Archive className="w-3 h-3" />
                  <span>RAK: {order.rackCode}</span>
                </div>
              )}
            </div>

            {/* Info Pelanggan & Waktu */}
            <div className="space-y-1 text-[10px] text-slate-700">
              <div className="flex justify-between">
                <span>Pelanggan:</span>
                <span className="font-bold text-slate-900">{order.customerName}</span>
              </div>
              {order.customerPhone && (
                <div className="flex justify-between">
                  <span>No. Telp:</span>
                  <span>{order.customerPhone}</span>
                </div>
              )}
              {order.customerAddress && (
                <div className="flex justify-between items-start text-[9.5px]">
                  <span className="shrink-0">
                    {String(order.deliveryType) === 'PICKUP_ONLY'
                      ? '🛵 Jemput di:'
                      : String(order.deliveryType) === 'PICKUP_AND_DELIVERY'
                      ? '🛵 Antar-Jemput:'
                      : String(order.deliveryType) === 'DELIVERY_ONLY' || String(order.deliveryType) === 'DELIVERY'
                      ? '🛵 Antar ke:'
                      : 'Alamat:'}
                  </span>
                  <span className="font-semibold text-slate-800 text-right pl-2 leading-tight">
                    {order.customerAddress}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Tgl Terima:</span>
                <span>{new Date(order.createdAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <div className="flex justify-between text-blue-950 font-bold">
                <span>Est. Selesai:</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-2.5 h-2.5" />
                  {order.estimatedReadyAt ? new Date(order.estimatedReadyAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '48 Jam'}
                </span>
              </div>
            </div>

            <div className="border-b border-dashed border-slate-400 my-2" />

            {/* Rincian Pakaian & Treatment */}
            <div className="space-y-2">
              {order.items && order.items.length > 0 ? (
                order.items.map((it, idx) => (
                  <div key={idx} className="space-y-0.5 border-b border-dotted border-slate-200 pb-1.5 last:border-b-0 last:pb-0">
                    <div className="flex justify-between font-bold text-slate-900">
                      <span>{it.name}</span>
                      <span>Rp {it.subtotal.toLocaleString('id-ID')}</span>
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-600 pl-2">
                      <span>Jumlah / Bobot:</span>
                      <span className="font-bold text-slate-800">
                        {it.quantity} {it.unit}
                      </span>
                    </div>
                    {it.addons && it.addons.length > 0 && (
                      <div className="pl-2 space-y-0.5 pt-0.5">
                        {it.addons.map((ad, adIdx) => (
                          <div key={adIdx} className="flex justify-between text-[9.5px] text-purple-800 font-medium">
                            <span>+ {ad.name}</span>
                            <span>+Rp {ad.total.toLocaleString('id-ID')}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {it.notes && (
                      <div className="text-[9px] text-slate-500 italic pl-2">
                        {it.notes}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <>
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>{order.serviceName}</span>
                    <span>Rp {order.grandTotal.toLocaleString('id-ID')}</span>
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-600 pl-2">
                    <span>Bobot / Helai:</span>
                    <span className="font-bold text-slate-800">
                      {order.totalWeightKg ? `${order.totalWeightKg} Kg` : `${order.totalPieces} Pcs`}
                    </span>
                  </div>
                </>
              )}

              <div className="flex justify-between text-[10px] text-slate-600 pl-2 pt-1 border-t border-slate-100">
                <span>Aroma Parfum:</span>
                <span className="font-bold text-slate-800">{order.perfumeVariant}</span>
              </div>
              {order.customerNotes && (
                <div className="text-[9.5px] text-slate-600 bg-amber-50/70 p-1.5 rounded border border-amber-200/60 mt-1">
                  Catatan: {order.customerNotes}
                </div>
              )}
            </div>

            <div className="border-b border-dashed border-slate-400 my-2" />

            {/* Rekap Finansial (Lunas vs DP) */}
            <div className="space-y-1 text-[10px]">
              {order.deliveryFee !== undefined && order.deliveryFee > 0 && (
                <div className="flex justify-between text-blue-900 font-bold">
                  <span>🛵 Ongkos Antar-Jemput:</span>
                  <span>Rp {order.deliveryFee.toLocaleString('id-ID')}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-700">
                <span>Total Biaya:</span>
                <span className="font-bold text-slate-900">Rp {order.grandTotal.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between text-slate-700">
                <span>Terbayar:</span>
                <span>Rp {(order.paidAmount || 0).toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between font-black text-xs pt-1 border-t border-slate-300">
                <span>SISA TAGIHAN:</span>
                <span className={isPaid ? 'text-emerald-700' : 'text-rose-600'}>
                  {isPaid ? 'Rp 0 (LUNAS)' : `Rp ${remainingAmount.toLocaleString('id-ID')}`}
                </span>
              </div>
              {(isPaid || (order.paidAmount || 0) > 0) &&
                effectivePaymentMethod &&
                effectivePaymentMethod !== 'UNPAID' && (
                  <div className="pt-1 space-y-0.5 text-[9.5px] text-slate-600 border-t border-dotted border-slate-300">
                    <div className="flex justify-between">
                      <span>Metode Bayar:</span>
                      <span className="font-bold text-slate-800">
                        {formatPaymentMethodLabel(effectivePaymentMethod, order.paymentStatus)}
                      </span>
                    </div>
                    {isTransferPayment && effectiveBankSnap?.bankName && (
                      <div className="flex justify-between">
                        <span>Rekening:</span>
                        <span className="font-semibold text-slate-800 text-right">
                          {effectiveBankSnap.bankName}
                          {effectiveBankSnap.accountNumber ? ` (${effectiveBankSnap.accountNumber})` : ''}
                        </span>
                      </div>
                    )}
                    {effectiveRefNum && (
                      <div className="flex justify-between">
                        <span>Ref. Transfer:</span>
                        <span className="font-mono font-semibold text-slate-800">{effectiveRefNum}</span>
                      </div>
                    )}
                  </div>
                )}
              {!isPaid && defaultOutletBank && (
                <div className="mt-1.5 pt-1 border-t border-dotted border-slate-300 text-[9px] text-slate-600 space-y-0.5">
                  <div className="font-bold text-slate-800">Info Pembayaran Transfer:</div>
                  <div>
                    {defaultOutletBank.bankName} • {defaultOutletBank.accountNumber}
                  </div>
                  <div>a.n. {defaultOutletBank.accountHolder}</div>
                </div>
              )}
            </div>

            <div className="border-b border-dashed border-slate-400 my-2" />

            {/* Blok QR Code Tracking Live Pelanggan */}
            <div className="border border-slate-900/80 p-2.5 text-center rounded bg-slate-50 space-y-1.5 my-2">
              <div className="text-[9px] font-black uppercase tracking-wider text-blue-950">
                PANTAU STATUS CUCIAN LIVE
              </div>
              <div className="flex justify-center py-0.5 text-center">
                {trackingQrDataUrl ? (
                  <img
                    src={trackingQrDataUrl}
                    alt="QR Tracking"
                    className={`receipt-qr-img block mx-auto object-contain border border-slate-200 rounded p-1 bg-white ${
                      is58mm ? 'w-[72px] h-[72px]' : 'w-[84px] h-[84px]'
                    }`}
                  />
                ) : (
                  <div
                    className={`mx-auto flex items-center justify-center border border-slate-200 rounded bg-white text-[8px] text-slate-400 ${
                      is58mm ? 'w-[72px] h-[72px]' : 'w-[84px] h-[84px]'
                    }`}
                  >
                    Memuat QR...
                  </div>
                )}
              </div>
              <div className="text-[9px] font-bold text-slate-700">
                Pindai QR untuk pantau status cucian live
              </div>
              <div className="text-[8px] font-mono text-slate-500 break-all">
                /track/{order.invoiceNumber}
              </div>
            </div>

            <div className="border-b border-dashed border-slate-400 my-2" />

            {/* Syarat & Ketentuan Laundry & Klausa Garansi */}
            <div className="text-[8.5px] text-slate-500 leading-tight space-y-1 text-left">
              <p className="font-bold text-slate-700">Syarat &amp; Ketentuan:</p>
              {outlet?.receiptConfig?.laundryTerms ? (
                <div className="whitespace-pre-line text-[8px] pl-1 text-slate-600">
                  {outlet.receiptConfig.laundryTerms}
                </div>
              ) : (
                <ol className="list-decimal pl-3 space-y-0.5">
                  <li>Pengambilan pakaian wajib menunjukkan nota / bukti WA ini.</li>
                  <li>Komplain maksimal 1x24 jam setelah cucian diambil dengan membawa nota dan pakaian belum dicuci ulang.</li>
                  <li>Pakaian yang tidak diambil dalam tempo 30 hari di luar tanggung jawab pihak laundry.</li>
                  <li>Ganti rugi maksimal 5x biaya cuci untuk pakaian rusak/hilang sesuai investigasi tim laundry.</li>
                </ol>
              )}
            </div>

            <div className="text-center text-[9px] text-slate-500 pt-2 border-t border-slate-200">
              Terima kasih atas kepercayaan Anda di {outlet?.name || 'Toko Kami'}!
            </div>
          </>
        )}
      </div>
    </div>

    {/* Sticky Action Footer (1 Clean Row: Aksi + Primary Print) */}
    <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2">
      {printStatusMsg && (
        <div className="text-[11px] font-bold text-blue-900 bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-200 text-center animate-fadeIn">
          {printStatusMsg}
        </div>
      )}

      <div className="relative flex items-center gap-2.5">
        {/* Tombol Aksi Sekunder + Popover Menu */}
        <div ref={actionMenuRef} className="relative shrink-0">
          {actionMenuOpen && (
            <div
              role="menu"
              aria-label="Menu aksi nota"
              className="absolute bottom-full left-0 mb-2 w-64 sm:w-72 bg-white rounded-2xl border border-slate-200 shadow-xl p-1.5 z-30 space-y-0.5 animate-fadeIn"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setActionMenuOpen(false);
                  handleShareWhatsApp();
                }}
                className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-bold text-slate-800 hover:bg-emerald-50 hover:text-emerald-900 flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Kirim via WhatsApp</span>
              </button>

              {activeTab === 'RECEIPT' ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActionMenuOpen(false);
                    handlePrintProductionTag();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-bold text-slate-800 hover:bg-amber-50 hover:text-amber-900 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Tag className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Cetak Tag Produksi</span>
                </button>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActionMenuOpen(false);
                    handlePrintCustomerReceipt();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-bold text-slate-800 hover:bg-blue-50 hover:text-blue-950 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-blue-900 shrink-0" />
                  <span>Cetak Nota Pelanggan</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  handleCopyLink();
                  dialog.toast('Link tracking disalin ke clipboard', 'success');
                  setActionMenuOpen(false);
                }}
                className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-bold text-slate-800 hover:bg-slate-100 flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-emerald-700">Tersalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>Salin Link Tracking</span>
                  </>
                )}
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setActionMenuOpen(false);
                  handleDownloadQrCard();
                }}
                className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-bold text-slate-800 hover:bg-slate-100 flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-blue-900 shrink-0" />
                <span>Unduh Kartu QR</span>
              </button>

              <div className="border-t border-slate-100 my-1" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setActionMenuOpen(false);
                  handlePrintRawBt(activeTab);
                }}
                className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-bold text-slate-700 hover:bg-slate-100 flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <ExternalLink className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Cetak via RawBT (Android)</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setActionMenuOpen((prev) => !prev)}
            aria-expanded={actionMenuOpen}
            aria-haspopup="menu"
            className="px-4 py-2.5 min-h-[42px] rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <MoreHorizontal className="w-4 h-4 text-slate-600" />
            <span>Aksi</span>
            <ChevronUp
              className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
                actionMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {/* Tombol Cetak Utama Dinamis Sesuai Tab Aktif */}
        {activeTab === 'PRODUCTION_TAG' ? (
          <button
            type="button"
            onClick={handlePrintProductionTag}
            className="flex-1 px-4 py-2.5 min-h-[42px] text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            title="Cetak Tag Produksi untuk keranjang pakaian"
          >
            <Tag className="w-4 h-4" />
            <span>Cetak Tag Produksi</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handlePrintCustomerReceipt}
            className="flex-1 px-4 py-2.5 min-h-[42px] text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            title="Cetak Nota Resmi untuk Pelanggan"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Nota Pelanggan</span>
          </button>
        )}
      </div>
    </div>
      </div>
    </div>

    <WhatsAppSendPreviewModal
      isOpen={waPreviewOpen}
      onClose={() => setWaPreviewOpen(false)}
      title="Pratinjau Nota WhatsApp"
      subtitle={`No. Nota ${order.invoiceNumber}`}
      senderName={outlet?.name || 'WELL POS LAUNDRY'}
      recipientName={order.customerName}
      initialPhone={order.customerPhone}
      initialMessage={waPreviewMessage}
      onSent={() => dialog.toast('Membuka WhatsApp dengan nota siap kirim...', 'success')}
    />
    </>
  );
};
