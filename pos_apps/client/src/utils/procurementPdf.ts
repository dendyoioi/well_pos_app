import jsPDF from 'jspdf';
import type { PurchaseOrder, StockTransfer } from '../types/purchasing';
import { formatRupiah } from './currency';

const formatDateId = (value?: string | null): string => {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

const sanitizePhoneForWa = (phone?: string | null): string | null => {
  if (!phone) return null;
  let digits = phone.replace(/[^0-9]/g, '');
  if (!digits) return null;
  if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  } else if (!digits.startsWith('62') && digits.startsWith('8')) {
    digits = `62${digits}`;
  }
  return digits.length >= 9 ? digits : null;
};

/**
 * Membangun tautan WhatsApp berisi ringkasan Purchase Order siap kirim ke supplier.
 */
export function buildPurchaseOrderWhatsAppUrl(po: PurchaseOrder): string | null {
  const waPhone = sanitizePhoneForWa(po.supplier?.phone);
  if (!waPhone) return null;

  const lines: string[] = [
    `Halo *${po.supplier?.name || 'Supplier'}*,`,
    '',
    `Kami mengirimkan Purchase Order baru melalui *Well POS*:`,
    `• No. PO: *${po.poNumber}*`,
    `• Tanggal: ${formatDateId(po.orderDate || po.createdAt)}`,
    `• Tujuan Pengiriman: ${po.outlet?.name || '-'}`,
  ];

  if (po.expectedDeliveryDate) {
    lines.push(`• Estimasi Tiba: ${formatDateId(po.expectedDeliveryDate)}`);
  }

  if (po.items && po.items.length > 0) {
    lines.push('', '*Rincian Pesanan:*');
    po.items.forEach((it, idx) => {
      const unit =
        Number(it.inventoryItem?.purchaseConversionFactor || 1) > 1 && it.inventoryItem?.purchaseUom
          ? it.inventoryItem.purchaseUom
          : it.inventoryItem?.canonicalUom || '';
      lines.push(
        `${idx + 1}. ${it.inventoryItem?.name || 'Item'} — ${it.quantityOrdered} ${unit} (@${formatRupiah(Number(it.unitCost || 0))})`
      );
    });
  }

  lines.push(
    '',
    `*Total Nilai PO: ${formatRupiah(Number(po.totalAmount || 0))}*`,
    po.notes ? `Catatan: ${po.notes}` : '',
    '',
    'Mohon konfirmasi ketersediaan dan jadwal pengirimannya. Terima kasih.'
  );

  const text = lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
}

/**
 * Unduh dokumen Purchase Order resmi format A4 (PDF).
 */
export function downloadPurchaseOrderPdf(po: PurchaseOrder): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 18;

  // Header band
  doc.setFillColor(30, 58, 138); // Deep Navy blue-900
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('PURCHASE ORDER (PO)', margin, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Well POS • Dokumen Pengadaan Resmi`, margin, 19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(po.poNumber, pageWidth - margin, 12, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Status: ${po.status}`, pageWidth - margin, 19, { align: 'right' });

  y = 36;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);

  // Meta grid (Supplier & Destination)
  const colRightX = pageWidth / 2 + 4;
  doc.setFont('helvetica', 'bold');
  doc.text('PEMASOK / SUPPLIER', margin, y);
  doc.text('TUJUAN PENGIRIMAN', colRightX, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.text(po.supplier?.name || '-', margin, y);
  doc.text(po.outlet?.name || '-', colRightX, y);
  y += 5;

  doc.setTextColor(100, 116, 139);
  doc.text(`Telp: ${po.supplier?.phone || '-'}`, margin, y);
  doc.text(`Tanggal PO: ${formatDateId(po.orderDate || po.createdAt)}`, colRightX, y);
  y += 5;

  doc.text(`Kode: ${po.supplier?.code || '-'}`, margin, y);
  doc.text(`Estimasi Tiba: ${formatDateId(po.expectedDeliveryDate)}`, colRightX, y);

  if (po.convertedFromRequests && po.convertedFromRequests.length > 0) {
    y += 5;
    doc.text(
      `Asal PR: ${po.convertedFromRequests.map((r) => r.prNumber).join(', ')}`,
      colRightX,
      y
    );
  }

  y += 10;

  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, pageWidth - margin * 2, 8, 'F');
  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('No', margin + 2, y + 5.5);
  doc.text('Barang / Bahan', margin + 12, y + 5.5);
  doc.text('Qty Pesan', 112, y + 5.5, { align: 'right' });
  doc.text('Qty Terima', 134, y + 5.5, { align: 'right' });
  doc.text('Harga Satuan', 162, y + 5.5, { align: 'right' });
  doc.text('Subtotal', pageWidth - margin - 2, y + 5.5, { align: 'right' });
  y += 10;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8.5);

  const items = po.items || [];
  items.forEach((it, idx) => {
    if (y > 255) {
      doc.addPage();
      y = 20;
    }
    const unit =
      Number(it.inventoryItem?.purchaseConversionFactor || 1) > 1 && it.inventoryItem?.purchaseUom
        ? it.inventoryItem.purchaseUom
        : it.inventoryItem?.canonicalUom || '';
    const sub = Number(it.subtotal ?? Number(it.quantityOrdered) * Number(it.unitCost));
    const nameLines = doc.splitTextToSize(it.inventoryItem?.name || 'Item', 74);

    doc.text(String(idx + 1), margin + 2, y + 4);
    doc.text(nameLines, margin + 12, y + 4);
    doc.text(`${it.quantityOrdered} ${unit}`, 112, y + 4, { align: 'right' });
    doc.text(`${it.quantityReceived} ${unit}`, 134, y + 4, { align: 'right' });
    doc.text(formatRupiah(Number(it.unitCost || 0)), 162, y + 4, { align: 'right' });
    doc.text(formatRupiah(sub), pageWidth - margin - 2, y + 4, { align: 'right' });

    const rowHeight = Math.max(8, nameLines.length * 4.5 + 3);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + rowHeight - 1, pageWidth - margin, y + rowHeight - 1);
    y += rowHeight;
  });

  // Grand total
  y += 4;
  doc.setFillColor(239, 246, 255);
  doc.rect(pageWidth - margin - 78, y, 78, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(30, 58, 138);
  doc.text('TOTAL PO:', pageWidth - margin - 74, y + 6.5);
  doc.text(formatRupiah(Number(po.totalAmount || 0)), pageWidth - margin - 2, y + 6.5, { align: 'right' });

  y += 18;
  if (po.notes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text('Catatan:', margin, y);
    doc.setFont('helvetica', 'normal');
    const noteLines = doc.splitTextToSize(po.notes, pageWidth - margin * 2);
    doc.text(noteLines, margin, y + 4.5);
    y += noteLines.length * 4.5 + 10;
  }

  // Signature blocks
  if (y > 245) {
    doc.addPage();
    y = 24;
  }
  const sigY = Math.max(y + 10, 230);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Dibuat oleh,', margin + 15, sigY, { align: 'center' });
  doc.text('Disetujui oleh,', pageWidth / 2, sigY, { align: 'center' });
  doc.text('Pemasok / Supplier,', pageWidth - margin - 18, sigY, { align: 'center' });

  doc.setDrawColor(148, 163, 184);
  doc.line(margin, sigY + 22, margin + 36, sigY + 22);
  doc.line(pageWidth / 2 - 18, sigY + 22, pageWidth / 2 + 18, sigY + 22);
  doc.line(pageWidth - margin - 36, sigY + 22, pageWidth - margin, sigY + 22);

  doc.save(`${po.poNumber.replace(/[/\\:*?"<>|]/g, '-')}.pdf`);
}

/**
 * Unduh dokumen Surat Jalan Transfer Antar Toko / Gudang format A4 (PDF).
 */
export function downloadTransferNotePdf(transfer: StockTransfer): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 18;

  // Header band
  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('SURAT JALAN TRANSFER STOK', margin, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Well POS • Bukti Distribusi Antar Toko & Gudang`, margin, 19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(transfer.transferNumber, pageWidth - margin, 12, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Status: ${transfer.status}`, pageWidth - margin, 19, { align: 'right' });

  y = 36;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);

  const colRightX = pageWidth / 2 + 4;
  doc.setFont('helvetica', 'bold');
  doc.text('LOKASI ASAL (PENGIRIM)', margin, y);
  doc.text('LOKASI TUJUAN (PENERIMA)', colRightX, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.text(transfer.sourceOutlet?.name || '-', margin, y);
  doc.text(transfer.targetOutlet?.name || '-', colRightX, y);
  y += 5;

  doc.setTextColor(100, 116, 139);
  doc.text(`Tanggal Kirim: ${formatDateId(transfer.dispatchedAt || transfer.createdAt)}`, margin, y);
  doc.text(`Tanggal Terima: ${formatDateId(transfer.receivedAt)}`, colRightX, y);

  y += 12;

  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, pageWidth - margin * 2, 8, 'F');
  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('No', margin + 2, y + 5.5);
  doc.text('Kode', margin + 12, y + 5.5);
  doc.text('Nama Barang / Bahan', margin + 40, y + 5.5);
  doc.text('Qty Dikirim', 142, y + 5.5, { align: 'right' });
  doc.text('Qty Diterima', 168, y + 5.5, { align: 'right' });
  doc.text('Selisih', pageWidth - margin - 2, y + 5.5, { align: 'right' });
  y += 10;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8.5);

  (transfer.items || []).forEach((it, idx) => {
    if (y > 255) {
      doc.addPage();
      y = 20;
    }
    const uom = it.inventoryItem?.canonicalUom || '';
    const sent = Number(it.quantityDispatched || 0);
    const recv = Number(it.quantityReceived || 0);
    const diff = transfer.status === 'RECEIVED' ? recv - sent : 0;
    const nameLines = doc.splitTextToSize(it.inventoryItem?.name || 'Item', 68);

    doc.text(String(idx + 1), margin + 2, y + 4);
    doc.text(it.inventoryItem?.itemCode || '-', margin + 12, y + 4);
    doc.text(nameLines, margin + 40, y + 4);
    doc.text(`${sent} ${uom}`, 142, y + 4, { align: 'right' });
    doc.text(transfer.status === 'RECEIVED' ? `${recv} ${uom}` : '-', 168, y + 4, { align: 'right' });
    doc.text(transfer.status === 'RECEIVED' ? (diff === 0 ? '0' : String(diff)) : '-', pageWidth - margin - 2, y + 4, { align: 'right' });

    const rowHeight = Math.max(8, nameLines.length * 4.5 + 3);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + rowHeight - 1, pageWidth - margin, y + rowHeight - 1);
    y += rowHeight;
  });

  y += 10;
  if (transfer.notes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text('Catatan:', margin, y);
    doc.setFont('helvetica', 'normal');
    const noteLines = doc.splitTextToSize(transfer.notes, pageWidth - margin * 2);
    doc.text(noteLines, margin, y + 4.5);
    y += noteLines.length * 4.5 + 12;
  }

  // 3 Signature blocks
  if (y > 245) {
    doc.addPage();
    y = 24;
  }
  const sigY = Math.max(y + 10, 230);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Pengirim (Asal),', margin + 18, sigY, { align: 'center' });
  doc.text('Kurir / Pengantar,', pageWidth / 2, sigY, { align: 'center' });
  doc.text('Penerima (Tujuan),', pageWidth - margin - 18, sigY, { align: 'center' });

  doc.setDrawColor(148, 163, 184);
  doc.line(margin, sigY + 22, margin + 36, sigY + 22);
  doc.line(pageWidth / 2 - 18, sigY + 22, pageWidth / 2 + 18, sigY + 22);
  doc.line(pageWidth - margin - 36, sigY + 22, pageWidth - margin, sigY + 22);

  doc.save(`SuratJalan-${transfer.transferNumber.replace(/[/\\:*?"<>|]/g, '-')}.pdf`);
}

export interface StockMovementPdfRow {
  createdAt: string;
  itemName: string;
  sku: string;
  outletName: string;
  typeLabel: string;
  quantity: number;
  unit: string;
  stockBefore: string;
  stockAfter: string;
  actorName: string;
  notes: string;
}

export interface StockMovementsPdfInput {
  rows: StockMovementPdfRow[];
  metrics: {
    totalRecords: number;
    totalInflow: number;
    totalOutflow: number;
    totalAdjustments: number;
  };
  filters: {
    outletLabel: string;
    typeLabel: string;
    periodLabel: string;
    tabLabel: string;
    searchQuery?: string;
  };
}

/**
 * Unduh laporan Riwayat & Kartu Mutasi Stok format A4 Landscape (PDF).
 */
export function downloadStockMovementsPdf(input: StockMovementsPdfInput): void {
  const { rows, metrics, filters } = input;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 297
  const pageHeight = doc.internal.pageSize.getHeight(); // 210
  const margin = 12;
  const contentWidth = pageWidth - margin * 2; // 273

  const drawHeader = () => {
    doc.setFillColor(30, 58, 138); // Deep Navy blue-900
    doc.rect(0, 0, pageWidth, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('LAPORAN RIWAYAT MUTASI STOK', margin, 10.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text('Well POS • Audit Trail Persediaan & Logistik', margin, 17);

    const printedAt = new Date().toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(`Dicetak: ${printedAt}`, pageWidth - margin, 10.5, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Kategori: ${filters.tabLabel}`, pageWidth - margin, 17, { align: 'right' });
  };

  // Definisi kolom (total = 273 mm)
  const cols = [
    { label: 'WAKTU', x: margin, w: 28, align: 'left' as const },
    { label: 'ITEM & SKU', x: margin + 28, w: 54, align: 'left' as const },
    { label: 'LOKASI', x: margin + 82, w: 34, align: 'left' as const },
    { label: 'TIPE MUTASI', x: margin + 116, w: 36, align: 'left' as const },
    { label: 'QTY', x: margin + 152, w: 22, align: 'right' as const },
    { label: 'SEBELUM -> SESUDAH', x: margin + 174, w: 31, align: 'center' as const },
    { label: 'PETUGAS', x: margin + 205, w: 24, align: 'left' as const },
    { label: 'CATATAN', x: margin + 229, w: 44, align: 'left' as const },
  ];

  const drawTableHeader = (startY: number): number => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, startY, contentWidth, 7.5, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, startY, pageWidth - margin, startY);
    doc.line(margin, startY + 7.5, pageWidth - margin, startY + 7.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(51, 65, 85);
    cols.forEach((c) => {
      if (c.align === 'right') {
        doc.text(c.label, c.x + c.w - 1.5, startY + 5, { align: 'right' });
      } else if (c.align === 'center') {
        doc.text(c.label, c.x + c.w / 2, startY + 5, { align: 'center' });
      } else {
        doc.text(c.label, c.x + 1.5, startY + 5);
      }
    });
    return startY + 7.5;
  };

  drawHeader();

  // Filter metadata strip
  let y = 30;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const filterParts = [
    `Lokasi: ${filters.outletLabel}`,
    `Tipe: ${filters.typeLabel}`,
    `Periode: ${filters.periodLabel}`,
  ];
  if (filters.searchQuery?.trim()) {
    filterParts.push(`Pencarian: "${filters.searchQuery.trim()}"`);
  }
  doc.text(filterParts.join('   |   '), margin, y);
  y += 5;

  // Compact KPI cards (4 boxes across 273 mm)
  const kpiGap = 4;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpis = [
    { label: 'TOTAL MUTASI', value: metrics.totalRecords.toLocaleString('id-ID'), color: [15, 23, 42] as const },
    { label: 'STOK MASUK', value: `+${metrics.totalInflow.toLocaleString('id-ID')}`, color: [4, 120, 87] as const },
    { label: 'STOK KELUAR', value: `-${metrics.totalOutflow.toLocaleString('id-ID')}`, color: [225, 29, 72] as const },
    { label: 'OPNAME / KOREKSI', value: metrics.totalAdjustments.toLocaleString('id-ID'), color: [180, 83, 9] as const },
  ];
  kpis.forEach((k, idx) => {
    const kx = margin + idx * (kpiW + kpiGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(kx, y, kpiW, 13, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, kx + 3.5, y + 4.5);
    doc.setFontSize(10.5);
    doc.setTextColor(k.color[0], k.color[1], k.color[2]);
    doc.text(k.value, kx + 3.5, y + 10.2);
  });
  y += 18;

  y = drawTableHeader(y);

  // Table rows
  rows.forEach((row, idx) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);

    const itemLines = doc.splitTextToSize(row.itemName, cols[1].w - 3);
    const outletLines = doc.splitTextToSize(row.outletName, cols[2].w - 3);
    const typeLines = doc.splitTextToSize(row.typeLabel, cols[3].w - 3);
    const actorLines = doc.splitTextToSize(row.actorName, cols[6].w - 3);
    const noteLines = doc.splitTextToSize(row.notes || '-', cols[7].w - 3);

    const maxLines = Math.max(
      itemLines.length + 1, // +1 untuk SKU di bawah nama
      outletLines.length,
      typeLines.length,
      actorLines.length,
      noteLines.length,
      1
    );
    const rowHeight = Math.max(7.5, maxLines * 3.3 + 2.8);

    if (y + rowHeight > pageHeight - 14) {
      doc.addPage('a4', 'landscape');
      drawHeader();
      y = drawTableHeader(30);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowHeight, 'F');
    }

    const textY = y + 4.1;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(51, 65, 85);
    doc.text(row.createdAt, cols[0].x + 1.5, textY);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(itemLines, cols[1].x + 1.5, textY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.1);
    doc.setTextColor(100, 116, 139);
    doc.text(row.sku, cols[1].x + 1.5, textY + itemLines.length * 3.3);

    doc.setFontSize(6.8);
    doc.setTextColor(51, 65, 85);
    doc.text(outletLines, cols[2].x + 1.5, textY);
    doc.text(typeLines, cols[3].x + 1.5, textY);

    const isPositive = row.quantity > 0;
    const isNegative = row.quantity < 0;
    doc.setFont('helvetica', 'bold');
    if (isPositive) doc.setTextColor(4, 120, 87);
    else if (isNegative) doc.setTextColor(225, 29, 72);
    else doc.setTextColor(51, 65, 85);
    const qtyPrefix = isPositive ? '+' : '';
    doc.text(
      `${qtyPrefix}${row.quantity.toLocaleString('id-ID')} ${row.unit}`,
      cols[4].x + cols[4].w - 1.5,
      textY,
      { align: 'right' }
    );

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(
      `${row.stockBefore} -> ${row.stockAfter}`,
      cols[5].x + cols[5].w / 2,
      textY,
      { align: 'center' }
    );

    doc.setTextColor(51, 65, 85);
    doc.text(actorLines, cols[6].x + 1.5, textY);
    doc.setTextColor(71, 85, 105);
    doc.text(noteLines, cols[7].x + 1.5, textY);

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);
    y += rowHeight;
  });

  // Footer page numbers on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      'Well POS — Laporan Riwayat Mutasi Stok',
      margin,
      pageHeight - 6
    );
    doc.text(
      `Halaman ${p} dari ${totalPages}`,
      pageWidth - margin,
      pageHeight - 6,
      { align: 'right' }
    );
  }

  doc.save(`kartu_mutasi_stok_${new Date().toISOString().slice(0, 10)}.pdf`);
}
