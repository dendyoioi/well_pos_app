import jsPDF from 'jspdf';
import { formatPaymentMethodLabel } from './paymentMethod';

const formatCurrency = (amount: number): string =>
  `Rp ${Math.round(Number(amount || 0)).toLocaleString('id-ID')}`;

const formatDateTimeId = (value?: string | Date | null): string => {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatTimeId = (value?: string | Date | null): string => {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Ekspor rincian lengkap shift kasir beserta daftar transaksi per nota ke PDF A4.
 * Mematuhi kebijakan Rule #13: detail transaksi per nota dicetak di kertas besar A4,
 * bukan pada slip thermal Z-Report.
 */
export function downloadShiftDetailPdf(shift: any): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;

  const shiftShortId = String(shift?.id || '').slice(0, 8) || '-';
  const cashierName =
    shift?.cashier?.name ||
    shift?.user?.name ||
    shift?.cashierName ||
    'Kasir';
  const outletName =
    shift?.outlet?.name ||
    shift?.outletName ||
    'Toko / Outlet';
  const statusLabel = shift?.status || '-';

  const startingCash = Number(shift?.startingCash || 0);
  const cashSales = Number(shift?.stats?.cashSales || 0);
  const nonCashSales = Number(
    shift?.stats?.nonCashSales ?? shift?.stats?.qrisSales ?? 0
  );
  const totalRevenue = Number(
    shift?.stats?.totalRevenue ?? cashSales + nonCashSales
  );
  const expectedCash = Number(
    shift?.expectedCash ?? shift?.expectedEnding ?? startingCash + cashSales
  );
  const actualCash =
    shift?.actualCash != null
      ? Number(shift.actualCash)
      : shift?.actualEnding != null
      ? Number(shift.actualEnding)
      : null;
  const difference =
    shift?.difference != null
      ? Number(shift.difference)
      : shift?.cashDifference != null
      ? Number(shift.cashDifference)
      : actualCash != null
      ? actualCash - expectedCash
      : 0;

  const orders: any[] = Array.isArray(shift?.orders) ? shift.orders : [];
  const soldItems: any[] = Array.isArray(shift?.soldItemsSummary)
    ? shift.soldItemsSummary
    : [];
  const debtPayments: any[] = Array.isArray(shift?.debtPayments)
    ? shift.debtPayments
    : [];

  const drawHeader = (compact = false) => {
    doc.setFillColor(30, 58, 138); // Deep Navy blue-900
    doc.rect(0, 0, pageWidth, compact ? 18 : 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(compact ? 11 : 14);
    doc.text('RINCIAN SHIFT KASIR & DAFTAR TRANSAKSI (A4)', margin, compact ? 10.5 : 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(
      `Well POS  •  ${outletName}  •  Shift #${shiftShortId}`,
      margin,
      compact ? 15 : 17.5
    );
    if (!compact) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(`Status: ${statusLabel}`, pageWidth - margin, 11, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(
        `Dicetak: ${formatDateTimeId(new Date())}`,
        pageWidth - margin,
        17.5,
        { align: 'right' }
      );
    }
  };

  drawHeader(false);
  let y = 30;

  // Meta Shift Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 16, 2, 2, 'FD');
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text('TOKO / OUTLET', margin + 3.5, y + 4.5);
  doc.text('KASIR', margin + 52, y + 4.5);
  doc.text('WAKTU BUKA', margin + 96, y + 4.5);
  doc.text('WAKTU TUTUP', margin + 142, y + 4.5);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text(doc.splitTextToSize(outletName, 45)[0] || '-', margin + 3.5, y + 10.5);
  doc.text(doc.splitTextToSize(cashierName, 40)[0] || '-', margin + 52, y + 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.text(formatDateTimeId(shift?.startTime), margin + 96, y + 10.5);
  doc.text(
    shift?.endTime ? formatDateTimeId(shift.endTime) : 'Masih Berjalan',
    margin + 142,
    y + 10.5
  );
  y += 20;

  // KPI Financial Summary (4 columns x 2 rows)
  const kpiGap = 3;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpis = [
    { label: 'MODAL AWAL', value: formatCurrency(startingCash), color: [15, 23, 42] as const },
    { label: 'PENJUALAN TUNAI', value: formatCurrency(cashSales), color: [4, 120, 87] as const },
    { label: 'NON-TUNAI', value: formatCurrency(nonCashSales), color: [30, 58, 138] as const },
    { label: 'TOTAL OMSET SHIFT', value: formatCurrency(totalRevenue), color: [30, 58, 138] as const },
    { label: 'KAS SEHARUSNYA', value: formatCurrency(expectedCash), color: [15, 23, 42] as const },
    {
      label: 'KAS FISIK AKTUAL',
      value: actualCash != null ? formatCurrency(actualCash) : '-',
      color: [15, 23, 42] as const,
    },
    {
      label: 'SELISIH KAS',
      value:
        actualCash != null
          ? `${difference > 0 ? '+' : ''}${formatCurrency(difference)}`
          : '-',
      color:
        difference === 0
          ? ([4, 120, 87] as const)
          : difference > 0
          ? ([29, 78, 216] as const)
          : ([190, 18, 60] as const),
    },
    {
      label: 'TOTAL TRANSAKSI',
      value: `${Number(shift?.stats?.totalOrders ?? orders.length)} Nota`,
      color: [15, 23, 42] as const,
    },
  ];

  kpis.forEach((k, idx) => {
    const row = Math.floor(idx / 4);
    const col = idx % 4;
    const kx = margin + col * (kpiW + kpiGap);
    const ky = y + row * 15;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(kx, ky, kpiW, 12.5, 1.8, 1.8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, kx + 3, ky + 4.3);
    doc.setFontSize(9);
    doc.setTextColor(k.color[0], k.color[1], k.color[2]);
    doc.text(k.value, kx + 3, ky + 9.6);
  });
  y += 33;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 14) {
      doc.addPage('a4', 'portrait');
      drawHeader(true);
      y = 24;
      return true;
    }
    return false;
  };

  // Section: Daftar Transaksi Per Nota
  const ordCols = [
    { label: 'NO', x: margin, w: 9, align: 'center' as const },
    { label: 'NO. INVOICE', x: margin + 9, w: 48, align: 'left' as const },
    { label: 'WAKTU', x: margin + 57, w: 18, align: 'center' as const },
    { label: 'METODE BAYAR', x: margin + 75, w: 38, align: 'left' as const },
    { label: 'PELANGGAN / KANAL', x: margin + 113, w: 41, align: 'left' as const },
    { label: 'TOTAL (RP)', x: margin + 154, w: 32, align: 'right' as const },
  ];

  const drawOrdersHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 7, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y + 7, pageWidth - margin, y + 7);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(71, 85, 105);
    ordCols.forEach((c) => {
      const tx =
        c.align === 'right'
          ? c.x + c.w - 1.5
          : c.align === 'center'
          ? c.x + c.w / 2
          : c.x + 1.5;
      doc.text(c.label, tx, y + 4.6, { align: c.align });
    });
    y += 7;
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 58, 138);
  doc.text(`DAFTAR TRANSAKSI PER NOTA (${orders.length} NOTA)`, margin, y);
  y += 4;
  drawOrdersHeader();

  if (orders.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Tidak ada transaksi lunas pada sesi shift ini.', margin + 2, y + 6);
    y += 12;
  } else {
    orders.forEach((ord, idx) => {
      const methodRaw = ord.paymentMethod || ord.payments?.[0]?.method || 'CASH';
      const methodText = formatPaymentMethodLabel(methodRaw, ord.paymentStatus);
      const custOrChannel = [ord.customerName, ord.channel || ord.orderType]
        .filter(Boolean)
        .join(' • ');
      const invLines = doc.splitTextToSize(String(ord.invoiceNumber || '-'), ordCols[1].w - 2);
      const methodLines = doc.splitTextToSize(methodText, ordCols[3].w - 2);
      const custLines = doc.splitTextToSize(custOrChannel || '-', ordCols[4].w - 2);
      const maxLines = Math.max(invLines.length, methodLines.length, custLines.length, 1);
      const rowH = Math.max(6.2, maxLines * 3.1 + 2.2);

      if (ensureSpace(rowH)) {
        drawOrdersHeader();
      }

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, rowH, 'F');
      }

      const ty = y + 4;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.9);
      doc.setTextColor(100, 116, 139);
      doc.text(String(idx + 1), ordCols[0].x + ordCols[0].w / 2, ty, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(invLines, ordCols[1].x + 1.5, ty);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(formatTimeId(ord.createdAt), ordCols[2].x + ordCols[2].w / 2, ty, {
        align: 'center',
      });
      doc.text(methodLines, ordCols[3].x + 1.5, ty);
      doc.text(custLines, ordCols[4].x + 1.5, ty);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30, 58, 138);
      doc.text(
        formatCurrency(Number(ord.grandTotal || 0)),
        ordCols[5].x + ordCols[5].w - 1.5,
        ty,
        { align: 'right' }
      );

      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + rowH, pageWidth - margin, y + rowH);
      y += rowH;
    });

    // Total Row
    ensureSpace(8);
    doc.setFillColor(239, 246, 255);
    doc.rect(margin, y, contentWidth, 7.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(30, 58, 138);
    doc.text(`TOTAL (${orders.length} Nota)`, margin + 3, y + 4.8);
    doc.text(
      formatCurrency(orders.reduce((s, o) => s + Number(o.grandTotal || 0), 0)),
      pageWidth - margin - 1.5,
      y + 4.8,
      { align: 'right' }
    );
    y += 12;
  }

  // Section: Rekap Item Terjual
  if (soldItems.length > 0) {
    ensureSpace(16);
    const drawSoldHeader = () => {
      doc.setFillColor(241, 245, 249);
      doc.rect(margin, y, contentWidth, 6.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(71, 85, 105);
      doc.text('PRODUK / ITEM', margin + 2, y + 4.4);
      doc.text('QTY', margin + 124, y + 4.4, { align: 'right' });
      doc.text('TOTAL PENJUALAN', pageWidth - margin - 1.5, y + 4.4, { align: 'right' });
      y += 6.5;
    };

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 58, 138);
    doc.text(`REKAP ITEM TERJUAL (${soldItems.length} ITEM)`, margin, y);
    y += 4;
    drawSoldHeader();

    soldItems.forEach((it, idx) => {
      const nameLines = doc.splitTextToSize(String(it.productName || 'Produk'), 108);
      const rowH = Math.max(5.8, nameLines.length * 3.1 + 2);
      if (ensureSpace(rowH)) {
        drawSoldHeader();
      }
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, rowH, 'F');
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(15, 23, 42);
      doc.text(nameLines, margin + 2, y + 3.8);
      doc.setFont('helvetica', 'bold');
      doc.text(String(it.quantity || 0), margin + 124, y + 3.8, { align: 'right' });
      doc.setTextColor(30, 58, 138);
      doc.text(
        formatCurrency(Number(it.totalAmount || 0)),
        pageWidth - margin - 1.5,
        y + 3.8,
        { align: 'right' }
      );
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + rowH, pageWidth - margin, y + rowH);
      y += rowH;
    });
    y += 6;
  }

  // Section: Pelunasan Kasbon Tunai
  if (debtPayments.length > 0) {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(4, 120, 87);
    doc.text(`PELUNASAN KASBON TUNAI (${debtPayments.length})`, margin, y);
    y += 4;
    debtPayments.forEach((dp, idx) => {
      if (ensureSpace(6)) {
        y += 0;
      }
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, 5.8, 'F');
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(15, 23, 42);
      doc.text(String(dp.customerName || 'Pelanggan'), margin + 2, y + 3.8);
      doc.setTextColor(100, 116, 139);
      doc.text(formatTimeId(dp.createdAt), margin + 124, y + 3.8, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(4, 120, 87);
      doc.text(formatCurrency(Number(dp.amount || 0)), pageWidth - margin - 1.5, y + 3.8, {
        align: 'right',
      });
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + 5.8, pageWidth - margin, y + 5.8);
      y += 5.8;
    });
  }

  // Footer page numbers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Well POS — Rincian Transaksi Shift #${shiftShortId} (Dokumen Audit A4)`,
      margin,
      pageHeight - 6
    );
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - margin, pageHeight - 6, {
      align: 'right',
    });
  }

  doc.save(`rincian_shift_${shiftShortId}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
