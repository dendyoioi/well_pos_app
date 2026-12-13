import { jsPDF } from 'jspdf';
import type { Order, OrderChannel } from '../types/order';
import { ORDER_CHANNEL_LABELS } from '../types/order';

/**
 * Generator Dokumen PDF Struk Transaksi Kasir
 * Mendukung format thermal roll 58mm & 80mm
 */
export const generateReceiptPdf = (
  order: Order,
  paperSize: '58mm' | '80mm' = '80mm',
  isFree: boolean = false,
  showWatermark?: boolean
) => {
  const widthMm = paperSize === '58mm' ? 58 : 80;
  
  // Hitung perkiraan tinggi konten berdasarkan jumlah item
  const baseHeight = order.orderStatus === 'VOIDED' ? 140 : 110;
  const itemHeight = (order.orderItems?.length || 1) * 12;
  const totalHeight = Math.max(160, baseHeight + itemHeight);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [widthMm, totalHeight],
  });

  const margin = 4;
  const contentWidth = widthMm - margin * 2;
  let y = 8;

  // Set Font Monospace
  doc.setFont('courier', 'bold');

  // Header Toko
  doc.setFontSize(paperSize === '58mm' ? 10 : 12);
  doc.text(order.outlet?.name || 'POS TOKO UTAMA', widthMm / 2, y, { align: 'center' });
  y += 4.5;

  doc.setFont('courier', 'normal');
  doc.setFontSize(paperSize === '58mm' ? 7 : 8);
  if (order.outlet?.address) {
    const addressLines = doc.splitTextToSize(order.outlet.address, contentWidth);
    doc.text(addressLines, widthMm / 2, y, { align: 'center' });
    y += addressLines.length * 3.5;
  }
  if (order.outlet?.phone) {
    doc.text(`Telp: ${order.outlet.phone}`, widthMm / 2, y, { align: 'center' });
    y += 4;
  }

  // Divider Line
  const drawDashedLine = (currentY: number) => {
    doc.setLineDashPattern([1, 1], 0);
    doc.setDrawColor(180, 180, 180);
    doc.line(margin, currentY, widthMm - margin, currentY);
  };

  drawDashedLine(y);
  y += 4;

  // Nomor Antrean Panggilan (Jika Aktif)
  if (order.queueNumber !== undefined && order.queueNumber !== null) {
    const boxHeight = paperSize === '58mm' ? 12 : 14;
    doc.setLineDashPattern([1, 1], 0);
    doc.setDrawColor(80, 80, 80);
    doc.rect(margin + 2, y, contentWidth - 4, boxHeight);

    doc.setFont('courier', 'bold');
    doc.setFontSize(paperSize === '58mm' ? 7 : 8);
    doc.text('NOMOR ANTRIAN', widthMm / 2, y + 4, { align: 'center' });

    doc.setFontSize(paperSize === '58mm' ? 13 : 15);
    doc.text(`#${String(order.queueNumber).padStart(2, '0')}`, widthMm / 2, y + (paperSize === '58mm' ? 9.5 : 11), { align: 'center' });
    y += boxHeight + 3;
    drawDashedLine(y);
    y += 4;
  }

  // Watermark / Label jika Transaksi VOIDED
  if (order.orderStatus === 'VOIDED') {
    doc.setFont('courier', 'bold');
    doc.setFontSize(paperSize === '58mm' ? 8 : 10);
    doc.setTextColor(220, 38, 38);
    doc.text('*** VOID / DIBATALKAN ***', widthMm / 2, y, { align: 'center' });
    doc.setTextColor(0, 0, 0);
    doc.setFont('courier', 'normal');
    y += 4;
    drawDashedLine(y);
    y += 4;
  }

  // Label jika Transaksi Pesanan Tambahan / Susulan
  if (order.notes?.includes('SUSULAN') || order.notes?.includes('TAMBAHAN') || order.customerName?.includes('Susulan')) {
    doc.setFont('courier', 'bold');
    doc.setFontSize(paperSize === '58mm' ? 7.5 : 9);
    doc.setTextColor(180, 83, 9);
    doc.text('*** MENU TAMBAHAN / SUSULAN ***', widthMm / 2, y, { align: 'center' });
    doc.setTextColor(0, 0, 0);
    doc.setFont('courier', 'normal');
    y += 3.5;
    if (order.notes) {
      doc.setFontSize(paperSize === '58mm' ? 6 : 7);
      const splitNote = doc.splitTextToSize(order.notes, contentWidth);
      doc.text(splitNote, widthMm / 2, y, { align: 'center' });
      y += splitNote.length * 3;
    }
    drawDashedLine(y);
    y += 4;
  }

  // Info Faktur & Saluran
  doc.setFontSize(paperSize === '58mm' ? 7 : 8);
  doc.text(`No: ${order.invoiceNumber}`, margin, y);
  y += 3.5;

  // Saluran Pesanan Badge
  const isRetailOrder =
    String((order as any).orderType || '').toUpperCase() === 'RETAIL' ||
    String(order.channel || '').toUpperCase() === 'RETAIL';
  const channelKey = (isRetailOrder ? 'RETAIL' : (order.channel || 'DINE_IN')) as OrderChannel;
  const channelInfo = ORDER_CHANNEL_LABELS[channelKey] || { label: order.channel || 'Penjualan Toko' };
  doc.setFont('courier', 'bold');
  doc.text(`Saluran: [${channelInfo.label.toUpperCase()}]`, margin, y);
  doc.setFont('courier', 'normal');
  y += 3.5;

  // Meja (Dine In) jika ada — disembunyikan pada struk Retail
  if (!isRetailOrder && order.tableNumber) {
    doc.setFont('courier', 'bold');
    doc.text(`Meja   : ${order.tableNumber}`, margin, y);
    doc.setFont('courier', 'normal');
    y += 3.5;
  }

  // ID Pesanan Driver / Online Delivery jika ada
  const onlineOrderMatch = order.notes?.match(/\[(?:[A-Z0-9_]+)\s+#([^\]]+)\]/i);
  const driverOrderId = order.onlineOrderId || (onlineOrderMatch ? onlineOrderMatch[1] : null);
  if (driverOrderId) {
    doc.setFont('courier', 'bold');
    doc.text(`ID Driver/Order: #${driverOrderId}`, margin, y);
    doc.setFont('courier', 'normal');
    y += 3.5;
  }

  const dateStr = new Date(order.createdAt).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  doc.text(`Tgl: ${dateStr}`, margin, y);
  y += 3.5;

  doc.text(`Kasir: ${order.cashier?.name || 'Kasir'}`, margin, y);
  y += 3.5;

  if (order.customerName || order.customer?.name) {
    const custName = order.customer?.name || order.customerName;
    const memberCode = order.customer?.code ? ` [${order.customer.code}]` : '';
    doc.text(`Plg: ${custName}${memberCode}`, margin, y);
    y += 3.5;
    if (order.customerPhone || order.customer?.phone) {
      const phone = order.customer?.phone || order.customerPhone;
      doc.text(`WA : ${phone}`, margin, y);
      y += 3.5;
    }
  }

  drawDashedLine(y);
  y += 4;

  // Line Items
  order.orderItems?.forEach((item) => {
    doc.setFont('courier', 'bold');
    doc.setFontSize(paperSize === '58mm' ? 7 : 8);
    const rawName = item.product?.name || item.productName || 'Produk';
    const variantName = item.variantName || item.variant?.name;
    const hasVariant = Boolean(variantName && variantName !== 'Default' && variantName !== 'Standar');
    const itemName = hasVariant ? `${rawName} (${variantName})` : rawName;
    const splitName = doc.splitTextToSize(itemName, contentWidth);
    doc.text(splitName, margin, y);
    y += splitName.length * 3.2;

    const mods = item.modifiers || item.modifiersSnapshot || item.selectedModifiers || [];
    let totalModPerUnit = 0;
    if (Array.isArray(mods) && mods.length > 0) {
      for (const m of mods) {
        if (m?.option?.priceDelta) totalModPerUnit += Number(m.option.priceDelta);
        else if (m?.priceAdjustment || m?.price_adjustment) totalModPerUnit += Number(m.priceAdjustment || m.price_adjustment);
      }
    }
    const rawUnitPrice = Number(item.unitPrice ?? (item as any).price ?? 0);
    const basePriceEach = Math.max(0, rawUnitPrice - totalModPerUnit);

    doc.setFont('courier', 'normal');
    doc.setFontSize(paperSize === '58mm' ? 6.5 : 7.5);
    const qtyPrice = `${item.quantity} x ${basePriceEach.toLocaleString('id-ID')}`;
    const subtotalStr = Number(item.subtotal).toLocaleString('id-ID');
    doc.text(qtyPrice, margin + 2, y);
    doc.text(subtotalStr, widthMm - margin, y, { align: 'right' });
    y += 3.2;

    // Modifiers breakdown in PDF
    if (Array.isArray(mods) && mods.length > 0) {
      mods.forEach((m: any) => {
        const modName = typeof m === 'string' ? m : (m.option?.name || m.name || '');
        const modPrice = typeof m === 'string' ? 0 : Number(m.option?.priceDelta || m.priceAdjustment || m.price_adjustment || 0);
        if (modName) {
          const modText = `+ ${modName}${modPrice > 0 ? ` (+Rp ${modPrice.toLocaleString('id-ID')})` : ''}`;
          doc.text(modText, margin + 2, y);
          y += 3.0;
        }
      });
    }

    if (Number(item.discountAmount || 0) > 0) {
      const itemDisc = Number(item.discountAmount || 0);
      const discPercent = (basePriceEach || rawUnitPrice) > 0 ? Math.round((itemDisc / (basePriceEach || rawUnitPrice)) * 100) : 0;
      const percentTag = discPercent > 0 ? ` (${discPercent}%)` : '';
      const discStr = `Diskon Item${percentTag}: -Rp ${Number(itemDisc * item.quantity).toLocaleString('id-ID')}`;
      doc.text(discStr, margin + 2, y);
      y += 3.2;
    }

    const itemNote = item.notes || item.itemNote;
    if (itemNote) {
      doc.text(`Catatan: ${itemNote}`, margin + 2, y);
      y += 3.0;
    }
  });

  drawDashedLine(y);
  y += 4;

  // Summary Calculations
  doc.setFontSize(paperSize === '58mm' ? 7 : 8);

  const printRow = (label: string, value: string, isBold = false) => {
    if (isBold) doc.setFont('courier', 'bold');
    else doc.setFont('courier', 'normal');
    doc.text(label, margin, y);
    doc.text(value, widthMm - margin, y, { align: 'right' });
    y += 3.8;
  };

  printRow('Subtotal:', `Rp ${Number(order.subtotal).toLocaleString('id-ID')}`);

  if (order.discountAmount > 0) {
    printRow('Diskon:', `-Rp ${Number(order.discountAmount).toLocaleString('id-ID')}`);
  }
  if (Number(order.pointsRedeemed || 0) > 0) {
    printRow('Tukar Poin:', `-Rp ${Number(order.pointDiscountAmount || (order.pointsRedeemed || 0) * 100).toLocaleString('id-ID')}`);
  }
  if (order.serviceCharge > 0) {
    printRow('Biaya/Layanan:', `+Rp ${Number(order.serviceCharge).toLocaleString('id-ID')}`);
  }
  if (order.taxAmount > 0) {
    printRow('Pajak (PB1/PPN):', `+Rp ${Number(order.taxAmount).toLocaleString('id-ID')}`);
  }
  if (Number(order.pointsEarned || 0) > 0) {
    printRow('Poin Didapat:', `+${order.pointsEarned} Poin`);
  }

  y += 1;
  drawDashedLine(y);
  y += 4;

  doc.setFontSize(paperSize === '58mm' ? 8.5 : 9.5);
  printRow('TOTAL:', `Rp ${Number(order.grandTotal).toLocaleString('id-ID')}`, true);

  y += 1;
  drawDashedLine(y);
  y += 4;

  // Pembayaran & Kembalian
  const payment = order.payments?.[0];
  if (payment) {
    doc.setFontSize(paperSize === '58mm' ? 7 : 8);
    printRow('Metode:', payment.method);
    printRow('Bayar:', `Rp ${Number(payment.amountPaid).toLocaleString('id-ID')}`);
    if (payment.method === 'CASH') {
      printRow('Kembalian:', `Rp ${Number(payment.changeGiven).toLocaleString('id-ID')}`, true);
    }
    if (payment.qrisReference) {
      printRow('Ref QRIS:', payment.qrisReference);
    }
  }

  y += 2;
  drawDashedLine(y);
  y += 5;

  // Footer Message
  doc.setFont('courier', 'normal');
  doc.setFontSize(paperSize === '58mm' ? 6 : 7);

  if (order.orderStatus === 'VOIDED') {
    doc.setTextColor(220, 38, 38);
    doc.setFont('courier', 'bold');
    doc.text('*** BUKTI FISIK PEMBATALAN TRANSAKSI ***', widthMm / 2, y, { align: 'center' });
    y += 3.5;
    doc.setFont('courier', 'normal');
    doc.setTextColor(60, 60, 60);
    doc.text('Wajib diarsipkan di laci kasir untuk audit shift', widthMm / 2, y, { align: 'center' });
    y += 5;

    // Kolom Tanda Tangan Kasir & Supervisor
    const colWidth = (widthMm - margin * 2) / 2;
    const col1X = margin + colWidth / 2;
    const col2X = margin + colWidth + colWidth / 2;

    doc.setFontSize(paperSize === '58mm' ? 6 : 7);
    doc.text('Kasir Bertugas', col1X, y, { align: 'center' });
    doc.text('Supervisor/Owner', col2X, y, { align: 'center' });
    y += 12;

    doc.text('( .................... )', col1X, y, { align: 'center' });
    doc.text('( .................... )', col2X, y, { align: 'center' });
    y += 4;
    doc.setTextColor(0, 0, 0);
  } else {
    doc.text('Terima kasih atas kunjungan Anda!', widthMm / 2, y, { align: 'center' });
    y += 3;
    doc.text('Bukti pembayaran yang sah', widthMm / 2, y, { align: 'center' });
  }

  const shouldShowWatermark =
    showWatermark !== undefined
      ? showWatermark
      : (order.outlet?.receiptConfig?.showWatermark !== false || isFree);

  if (shouldShowWatermark) {
    y += 3.5;
    doc.setFont('courier', 'bold');
    doc.setFontSize(paperSize === '58mm' ? 5.5 : 6.5);
    doc.text('Powered by Well POS', widthMm / 2, y, { align: 'center' });
    y += 2.8;
    doc.setFont('courier', 'normal');
    doc.setFontSize(paperSize === '58mm' ? 4.8 : 5.8);
    doc.text('wellpos.id', widthMm / 2, y, { align: 'center' });
  }

  // Unduh File PDF
  const cleanInv = order.invoiceNumber.replace(/\//g, '-');
  const prefix = order.orderStatus === 'VOIDED' ? 'SlipVoid_' : 'Struk_';
  doc.save(`${prefix}${cleanInv}.pdf`);
};
