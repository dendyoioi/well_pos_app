/**
 * ESC/POS Command Generator for Direct Thermal Receipt Printing
 * Compatible with 58mm (32 cols) and 80mm (48 cols) Bluetooth thermal printers
 * (Epson, Panda, Goojprt, Iware, MPT-II, RPP02N, Xprinter, etc.)
 */

import { formatPaymentMethodLabel } from './paymentMethod';

export interface EscPosOptions {
  paperSize?: '58mm' | '80mm';
  showQueueNumber?: boolean;
  showWatermark?: boolean;
  footerText?: string;
}

export class EscPosBuilder {
  private buffer: number[] = [];
  private cols: number;

  constructor(paperSize: '58mm' | '80mm' = '58mm') {
    this.cols = paperSize === '58mm' ? 32 : 48;
    this.init();
  }

  /** ESC @ : Inisialisasi printer */
  init(): this {
    this.buffer.push(0x1b, 0x40);
    return this;
  }

  /** ESC a n : Perataan teks (0 = Kiri, 1 = Tengah, 2 = Kanan) */
  align(alignment: 'left' | 'center' | 'right'): this {
    const val = alignment === 'center' ? 1 : alignment === 'right' ? 2 : 0;
    this.buffer.push(0x1b, 0x61, val);
    return this;
  }

  /** ESC E n : Huruf tebal / bold */
  bold(enable: boolean = true): this {
    this.buffer.push(0x1b, 0x45, enable ? 1 : 0);
    return this;
  }

  /** GS ! n : Ukuran font (normal vs double height/width) */
  size(size: 'normal' | 'double' | 'large'): this {
    if (size === 'double') {
      this.buffer.push(0x1d, 0x21, 0x11); // Double width & double height
    } else if (size === 'large') {
      this.buffer.push(0x1d, 0x21, 0x22); // Triple
    } else {
      this.buffer.push(0x1d, 0x21, 0x00); // Normal
    }
    return this;
  }

  /** Text biasa + newline */
  text(str: string): this {
    const bytes = new TextEncoder().encode(str);
    for (let i = 0; i < bytes.length; i++) {
      this.buffer.push(bytes[i]);
    }
    return this;
  }

  line(str: string = ''): this {
    this.text(str);
    this.buffer.push(0x0a);
    return this;
  }

  feed(lines: number = 1): this {
    for (let i = 0; i < lines; i++) {
      this.buffer.push(0x0a);
    }
    return this;
  }

  /** Garis pemisah putus-putus atau solid */
  divider(char: string = '-'): this {
    this.line(char.repeat(this.cols));
    return this;
  }

  /** Format 2 kolom: Kiri & Kanan (contoh: "Kopi Susu x2       44.000") */
  twoColumns(left: string, right: string): this {
    const maxLeftLen = this.cols - right.length - 1;
    let safeLeft = left;
    if (safeLeft.length > maxLeftLen) {
      safeLeft = safeLeft.substring(0, maxLeftLen);
    }
    const spaceCount = Math.max(1, this.cols - safeLeft.length - right.length);
    this.line(safeLeft + ' '.repeat(spaceCount) + right);
    return this;
  }

  /** ESC p : Sinyal pemicu laci kasir (Cash Drawer Kick) */
  kickDrawer(): this {
    this.buffer.push(0x1b, 0x70, 0x00, 0x19, 0xfa);
    return this;
  }

  /** GS ( k : Cetak QR Code ESC/POS standar */
  qrCode(data: string, size: number = 6): this {
    const bytes = new TextEncoder().encode(data);
    const len = bytes.length + 3;
    const pL = len % 256;
    const pH = Math.floor(len / 256);

    // 1. Set model (Model 2)
    this.buffer.push(0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00);
    // 2. Set module size (1-16)
    this.buffer.push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, Math.min(16, Math.max(1, size)));
    // 3. Set error correction level (48=L, 49=M, 50=Q, 51=H)
    this.buffer.push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31);
    // 4. Store data
    this.buffer.push(0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30, ...bytes);
    // 5. Print QR Code
    this.buffer.push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30);
    return this;
  }

  /** GS V : Potong kertas (Cut paper) jika printer mendukung cutter */
  cut(): this {
    this.feed(3);
    this.buffer.push(0x1d, 0x56, 0x41, 0x03);
    return this;
  }

  /** Mengembalikan buffer mentah Uint8Array */
  toUint8Array(): Uint8Array {
    return new Uint8Array(this.buffer);
  }
}

/**
 * Helper untuk menyusun struk transaksi belanja POS lengkap dalam format ESC/POS
 */
export function buildReceiptEscPos(order: any, options: EscPosOptions = {}): Uint8Array {
  const paperSize = options.paperSize || '58mm';
  const builder = new EscPosBuilder(paperSize);

  // 1. Header Toko
  builder.align('center');
  builder.bold(true).size('double').line(order.outlet?.name || 'WELL POS TOKO');
  builder.bold(false).size('normal');
  if (order.outlet?.address) {
    builder.line(order.outlet.address);
  }
  if (order.outlet?.phone) {
    builder.line(`Telp: ${order.outlet.phone}`);
  }

  builder.divider('-');

  // 2. Nomor Antrean (Jika ada)
  if (options.showQueueNumber !== false && order.queueNumber !== undefined && order.queueNumber !== null) {
    builder.bold(true).line(`NO. ANTREAN: #${String(order.queueNumber).padStart(2, '0')}`);
    builder.bold(false);
    builder.divider('-');
  }

  // 3. Info Transaksi
  builder.align('left');
  builder.twoColumns('No. Faktur:', `#${order.invoiceNumber || '-'}`);
  const dateStr = order.createdAt ? new Date(order.createdAt).toLocaleString('id-ID') : new Date().toLocaleString('id-ID');
  builder.twoColumns('Waktu:', dateStr);
  const isRetailOrder =
    String(order.orderType || '').toUpperCase() === 'RETAIL' ||
    String(order.channel || '').toUpperCase() === 'RETAIL';

  if (order.user?.name || order.cashierName) {
    builder.twoColumns('Kasir:', order.user?.name || order.cashierName);
  }
  if (!isRetailOrder && order.tableNumber) {
    builder.twoColumns('Meja:', String(order.tableNumber));
  }
  if (order.customer?.name || order.customerName) {
    builder.twoColumns('Pelanggan:', order.customer?.name || order.customerName);
  }

  builder.divider('-');

  // 4. Daftar Item Pesanan
  const items = order.orderItems || order.items || [];
  for (const it of items) {
    const rawName = it.product?.name || it.productName || it.name || 'Produk';
    const variantName = it.variantName || it.variant?.name;
    const hasVariant = Boolean(variantName && variantName !== 'Default' && variantName !== 'Standar');
    const pName = hasVariant ? `${rawName} (${variantName})` : rawName;
    const qty = it.quantity || 1;
    const rawPriceEach = Number(it.unitPrice ?? it.price ?? 0);
    const subtotal = Number(it.subtotal ?? (rawPriceEach > 0 ? rawPriceEach * qty : 0));
    const itemDisc = Number(it.discountAmount || 0);

    // Modifiers / Pilihan Tambahan
    const mods = it.modifiers || it.modifiersSnapshot || it.selectedModifiers || [];
    let totalModPerUnit = 0;
    if (Array.isArray(mods) && mods.length > 0) {
      for (const m of mods) {
        if (m?.option?.priceDelta) totalModPerUnit += Number(m.option.priceDelta);
        else if (m?.priceAdjustment || m?.price_adjustment) totalModPerUnit += Number(m.priceAdjustment || m.price_adjustment);
      }
    }
    const basePriceEach = Math.max(0, rawPriceEach - totalModPerUnit);

    builder.bold(true).twoColumns(`${pName}`, `Rp ${subtotal.toLocaleString('id-ID')}`);
    builder.bold(false);

    // Keterangan harga satuan dasar
    if (basePriceEach > 0) {
      builder.line(`  ${qty} x Rp ${basePriceEach.toLocaleString('id-ID')}`);
    }

    if (Array.isArray(mods) && mods.length > 0) {
      for (const m of mods) {
        let modName = '';
        let modPrice = 0;
        let groupLabel = '';

        if (typeof m === 'string') {
          modName = m;
        } else if (m?.option) {
          modName = m.option.name;
          modPrice = Number(m.option.priceDelta || 0);
          if (m.modifierGroup?.name) {
            groupLabel = `[${m.modifierGroup.name}] `;
          }
        } else if (m?.name) {
          modName = m.name;
          modPrice = Number(m.priceAdjustment || m.price_adjustment || 0);
          const gName = m.group_name || m.groupName || m.slotName || m.slot_name;
          if (gName) {
            groupLabel = `[${gName}] `;
          }
        }
        if (modName) {
          const priceTag = modPrice > 0 ? (qty > 1 ? ` (+Rp ${(modPrice * qty).toLocaleString('id-ID')})` : ` (+Rp ${modPrice.toLocaleString('id-ID')})`) : '';
          builder.line(`  + ${groupLabel}${modName}${priceTag}`);
        }
      }
    }

    if (itemDisc > 0) {
      const discPercent = (basePriceEach || rawPriceEach) > 0 ? Math.round((itemDisc / (basePriceEach || rawPriceEach)) * 100) : 0;
      const percentTag = discPercent > 0 ? ` (${discPercent}%)` : '';
      builder.line(`  Diskon Item${percentTag}: -Rp ${(itemDisc * qty).toLocaleString('id-ID')}`);
    }

    const itemNote = it.notes || it.itemNote;
    if (itemNote) {
      builder.line(`  Catatan: ${itemNote}`);
    }
  }

  builder.divider('-');

  // 5. Rincian Finansial (Subtotal, Diskon, Pajak, Total)
  builder.twoColumns('Subtotal:', `Rp ${Number(order.subtotal || 0).toLocaleString('id-ID')}`);

  if (Number(order.discountAmount || 0) > 0) {
    builder.twoColumns('Diskon:', `-Rp ${Number(order.discountAmount).toLocaleString('id-ID')}`);
  }

  if (Number(order.taxAmount || 0) > 0) {
    builder.twoColumns('Pajak (PB1/PPN):', `+Rp ${Number(order.taxAmount).toLocaleString('id-ID')}`);
  }

  if (Number(order.serviceCharge || 0) > 0) {
    builder.twoColumns('Biaya Layanan:', `+Rp ${Number(order.serviceCharge).toLocaleString('id-ID')}`);
  }

  builder.bold(true).size('double');
  builder.twoColumns('TOTAL:', `Rp ${Number(order.grandTotal || 0).toLocaleString('id-ID')}`);
  builder.bold(false).size('normal');

  builder.divider('-');

  // 6. Metode Pembayaran
  const payments = order.payments || [];
  if (payments.length > 0) {
    for (const p of payments) {
      const method = p.method || p.paymentMethod || '';
      const upperM = String(method).toUpperCase();
      const paid = Number(p.amountPaid ?? p.amount ?? order.grandTotal ?? 0);
      const change = Number(p.changeGiven ?? p.cashChange ?? 0);

      if (method) {
        const methodLabel = formatPaymentMethodLabel(method, order.paymentStatus);
        builder.twoColumns(`Bayar (${methodLabel}):`, `Rp ${paid.toLocaleString('id-ID')}`);
      } else {
        builder.twoColumns('Pembayaran:', `Rp ${paid.toLocaleString('id-ID')}`);
      }
      if (upperM === 'CASH' && change > 0) {
        builder.twoColumns('Kembalian:', `Rp ${change.toLocaleString('id-ID')}`);
      }
      const bankSnap = p.metadata || order.paymentBankSnapshot;
      if ((upperM === 'BANK_TRANSFER' || upperM === 'TRANSFER') && bankSnap?.bankName) {
        builder.line(`Bank: ${bankSnap.bankName}${bankSnap.accountNumber ? ` (${bankSnap.accountNumber})` : ''}`);
      }
      if (p.qrisReference) {
        builder.line(`Ref QRIS: ${p.qrisReference}`);
      }
      const refNum = p.referenceNumber || order.paymentReferenceNumber;
      if (refNum && refNum !== p.qrisReference) {
        builder.line(`${upperM === 'BANK_TRANSFER' || upperM === 'TRANSFER' ? 'Ref Transfer' : 'Ref Bayar'}: ${refNum}`);
      }
    }
  } else {
    builder.twoColumns('Pembayaran:', order.paymentStatus === 'UNPAID' ? 'BELUM BAYAR' : 'LUNAS');
  }

  // 6.5. QR Code Tracking Publik (Khusus Mode Laundry)
  const isLaundryOrder = Boolean(
    (order.invoiceNumber && String(order.invoiceNumber).startsWith('LD-')) ||
    order.laundryDetail ||
    order.perfumeVariant
  );
  if (isLaundryOrder && order.invoiceNumber) {
    const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://wellpos.id';
    const trackingUrl = `${origin}/track/${encodeURIComponent(order.invoiceNumber)}`;
    builder.divider('-');
    builder.align('center');
    builder.line('Scan QR: Pantau Status Cucian');
    builder.qrCode(trackingUrl, paperSize === '58mm' ? 5 : 6);
    builder.line(`/track/${order.invoiceNumber}`);
  }

  // 7. Footer Struk
  builder.divider('-');
  builder.align('center');
  const footer = options.footerText !== undefined && options.footerText !== null
    ? options.footerText
    : 'Terima kasih atas kunjungan Anda!';
  const footerLines = footer.split('\n');
  for (const fLine of footerLines) {
    if (fLine.trim()) {
      builder.line(fLine.trim());
    }
  }
  if (options.showWatermark !== false) {
    builder.line('Powered by Well POS');
    builder.line('wellpos.id');
  }

  // Berikan spasi kosong & potong
  builder.feed(4);
  builder.cut();

  return builder.toUint8Array();
}

/**
 * Struk uji coba thermal singkat
 */
export function buildTestPrintEscPos(paperSize: '58mm' | '80mm' = '58mm', deviceLabel: string = 'Hardware'): Uint8Array {
  const builder = new EscPosBuilder(paperSize);
  builder.align('center');
  builder.bold(true).size('double').line('WELL POS');
  builder.bold(false).size('normal');
  builder.line('Sistem Kasir & Stok Modern');
  builder.divider('=');
  builder.bold(true).line('TEST PRINT THERMAL OK!');
  builder.bold(false);
  builder.line(`Perangkat: ${deviceLabel}`);
  builder.line(`Format Kertas: ${paperSize}`);
  builder.line(new Date().toLocaleString('id-ID'));
  builder.divider('-');
  builder.line('Printer thermal terhubung');
  builder.line('dan siap digunakan untuk kasir.');
  builder.feed(4);
  builder.cut();
  return builder.toUint8Array();
}

/**
 * Slip Rekapitulasi Murni X-Report (Laporan Berjalan) & Z-Report (Tutup Shift)
 * Murni ringkasan finansial kas & omzet TANPA rincian daftar transaksi per nota (Kebijakan Rule 13).
 */
export function buildXZReportEscPos(
  reportData: any,
  type: 'X' | 'Z',
  options: EscPosOptions = {}
): Uint8Array {
  const paperSize = options.paperSize || '58mm';
  const builder = new EscPosBuilder(paperSize);

  const outletName = typeof reportData.outlet === 'string'
    ? reportData.outlet
    : reportData.outlet?.name || 'WELL POS OUTLET';
  const outletAddr = typeof reportData.outlet === 'object' ? reportData.outlet?.address : '';

  // 1. Header
  builder.align('center');
  builder.bold(true).size('double').line(outletName);
  builder.bold(false).size('normal');
  if (outletAddr) {
    builder.line(outletAddr);
  }
  builder.divider('=');

  // 2. Judul Laporan (<= 24 karakter agar dijamin 1 baris di semua printer 58mm)
  builder.bold(true);
  if (type === 'X') {
    builder.line('LAPORAN SHIFT (X-REPORT)');
    builder.line('STATUS: SHIFT SEDANG BERJALAN');
  } else {
    builder.line('TUTUP SHIFT (Z-REPORT)');
    builder.line('STATUS: SHIFT RESMI DITUTUP');
  }
  builder.bold(false);
  builder.divider('-');

  // Helper format DD/MM/YY HH.mm (14 karakter, muat 1 baris di 58mm/32 kolom)
  const formatShiftDateTime = (dateInput: string | Date): string => {
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return '-';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yy = String(d.getFullYear()).slice(-2);
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yy} ${hh}.${min}`;
  };

  // 3. Info Shift & Kasir
  builder.align('left');
  const cashierLabel =
    typeof reportData.cashier === 'string' && reportData.cashier.trim()
      ? reportData.cashier.trim()
      : typeof reportData.cashier?.name === 'string' && reportData.cashier.name.trim()
        ? reportData.cashier.name.trim()
        : typeof reportData.cashierName === 'string' && reportData.cashierName.trim()
          ? reportData.cashierName.trim()
          : '-';
  builder.twoColumns('Kasir:', cashierLabel);
  if (reportData.shiftId) {
    builder.twoColumns('ID Shift:', `#${String(reportData.shiftId).slice(0, 8)}`);
  }
  if (reportData.startTime) {
    builder.twoColumns('Buka:', formatShiftDateTime(reportData.startTime));
  }
  if (type === 'Z' && reportData.endTime) {
    builder.twoColumns('Tutup:', formatShiftDateTime(reportData.endTime));
  } else if (reportData.generatedAt) {
    builder.twoColumns('Dicetak:', formatShiftDateTime(reportData.generatedAt));
  }

  builder.divider('-');

  // 4. POSISI UANG KAS DI LACI (CASH DRAWER RECONCILIATION)
  builder.bold(true).line('POSISI UANG KAS LACI:');
  builder.bold(false);

  const startingCash = Number(reportData.cashDrawer?.startingCash || 0);
  const cashSales = Number(reportData.cashDrawer?.totalCashSales ?? reportData.cashDrawer?.cashSales ?? 0);
  const debtCashIn = Number(reportData.totalDebtCashIn ?? reportData.cashDrawer?.totalDebtCashIn ?? 0);
  const totalCashIn = Number(reportData.cashDrawer?.totalCashIn || 0);
  const totalCashOut = Number(reportData.cashDrawer?.totalCashOut || 0);
  const expectedCash = Number(reportData.cashDrawer?.expectedCash ?? reportData.cashDrawer?.expectedCashInDrawer ?? 0);

  builder.twoColumns('  Modal Awal (Cash):', `Rp ${startingCash.toLocaleString('id-ID')}`);
  builder.twoColumns('  + Penjualan Tunai:', `Rp ${cashSales.toLocaleString('id-ID')}`);
  if (debtCashIn > 0) {
    builder.twoColumns('  + Pelunasan Kasbon:', `Rp ${debtCashIn.toLocaleString('id-ID')}`);
  }
  if (totalCashIn > 0) {
    builder.twoColumns('  + Kas Masuk (In):', `Rp ${totalCashIn.toLocaleString('id-ID')}`);
  }
  if (totalCashOut > 0) {
    builder.twoColumns('  - Kas Keluar (Out):', `Rp ${totalCashOut.toLocaleString('id-ID')}`);
  }
  builder.divider('-');
  builder.bold(true).twoColumns('Total Kas Sistem:', `Rp ${expectedCash.toLocaleString('id-ID')}`);
  builder.bold(false);

  // Jika Z-Report: tampilkan uang fisik & selisih kas
  if (type === 'Z' && reportData.cashDrawer?.actualCash !== undefined) {
    const actualCash = Number(reportData.cashDrawer.actualCash || 0);
    const diff = Number(reportData.cashDrawer.difference || 0);
    const diffSign = diff > 0 ? '+' : '';

    builder.twoColumns('Kas Fisik Aktual:', `Rp ${actualCash.toLocaleString('id-ID')}`);
    builder.bold(true);
    if (diff === 0) {
      builder.twoColumns('Status Selisih:', 'SEIMBANG (Rp 0)');
    } else if (diff > 0) {
      builder.twoColumns('Selisih Kas (+):', `${diffSign}Rp ${diff.toLocaleString('id-ID')} (LEBIH)`);
    } else {
      builder.twoColumns('Selisih Kas (-):', `Rp ${diff.toLocaleString('id-ID')} (KURANG)`);
    }
    builder.bold(false);
  }

  builder.divider('-');

  // 5. REKAPITULASI OMSET & METODE PEMBAYARAN
  builder.bold(true).line('RINGKASAN OMSET & METODE:');
  builder.bold(false);

  const qrisSales = Number(
    reportData.nonCashSummary?.totalQrisSales ??
    reportData.paymentSummary?.qrisSales ??
    0
  );
  const transferSales = Number(
    reportData.nonCashSummary?.totalTransferSales ??
    reportData.paymentSummary?.transferSales ??
    0
  );
  const otherNonCash = Number(
    reportData.nonCashSummary?.totalOtherNonCashSales ??
    reportData.paymentSummary?.otherNonCashSales ??
    0
  );
  const totalRevenue = Number(
    reportData.nonCashSummary?.totalRevenue ??
    reportData.paymentSummary?.netRevenue ??
    (cashSales + qrisSales + transferSales + otherNonCash)
  );

  builder.twoColumns('  Tunai (Cash):', `Rp ${cashSales.toLocaleString('id-ID')}`);
  builder.twoColumns('  QRIS:', `Rp ${qrisSales.toLocaleString('id-ID')}`);
  builder.twoColumns('  Transfer Bank:', `Rp ${transferSales.toLocaleString('id-ID')}`);
  if (otherNonCash > 0) {
    builder.twoColumns('  Non-Tunai Lainnya:', `Rp ${otherNonCash.toLocaleString('id-ID')}`);
  }
  builder.divider('-');
  builder.bold(true).twoColumns('TOTAL OMSET (NET):', `Rp ${totalRevenue.toLocaleString('id-ID')}`);
  builder.bold(false);

  // 6. STATISTIK PENJUALAN
  const totalTx = Number(
    reportData.totalTransactions ??
    reportData.transactionSummary?.totalOrders ??
    0
  );
  if (totalTx > 0) {
    builder.divider('-');
    builder.twoColumns('Jumlah Transaksi:', `${totalTx} Nota`);
    const avgTicket = Math.round(totalRevenue / totalTx);
    builder.twoColumns('Rata-rata per Nota:', `Rp ${avgTicket.toLocaleString('id-ID')}`);
  }

  // 6.5 PIUTANG AKTIF / BAYAR NANTI (Pure Summary)
  if (reportData.receivablesSummary && reportData.receivablesSummary.unpaidCount > 0) {
    builder.divider('-');
    builder.bold(true).line('PIUTANG AKTIF / BAYAR NANTI:');
    builder.bold(false);
    builder.twoColumns('  Nota Belum Lunas:', `${reportData.receivablesSummary.unpaidCount} Nota`);
    builder.twoColumns('  Total Piutang:', `Rp ${Number(reportData.receivablesSummary.totalReceivables).toLocaleString('id-ID')}`);
  }

  // 7. Kolom Pengesahan Tanda Tangan
  builder.divider('-');
  builder.align('center');
  builder.line('LEMBAR PENGESAHAN:');
  builder.feed(1);
  if (paperSize === '58mm') {
    builder.twoColumns('Kasir,', 'Spv / Owner,');
    builder.feed(3);
    builder.twoColumns('(...........)', '(...........)');
  } else {
    builder.twoColumns('Kasir Bertugas,', 'Supervisor/Owner,');
    builder.feed(3);
    builder.twoColumns('(...............)', '(...............)');
  }

  // 8. Footer Watermark
  builder.feed(1);
  builder.line('Well POS - Pure Financial Slip');
  builder.feed(4);
  builder.cut();

  return builder.toUint8Array();
}

/**
 * Helper untuk mencetak "Tag Produksi / Tanda Keranjang" thermal ringkas tanpa harga/tagihan
 */
export function buildLaundryProductionTagEscPos(order: any, options: EscPosOptions = {}): Uint8Array {
  const paperSize = options.paperSize || '58mm';
  const builder = new EscPosBuilder(paperSize);

  // 1. Header Tag
  builder.align('center');
  builder.bold(true).line('*** TAG KERANJANG PRODUKSI ***');
  builder.bold(false).line(order.outlet?.name || 'WELL POS LAUNDRY');
  builder.divider('=');

  // 2. Invoice Besar & QR Code
  builder.bold(true).size('double').line(order.invoiceNumber || 'NO-INVOICE');
  builder.bold(false).size('normal');
  builder.feed(1);
  if (order.invoiceNumber) {
    builder.qrCode(order.invoiceNumber, paperSize === '58mm' ? 5 : 7);
    builder.feed(1);
  }

  // 3. Info Operasional
  builder.align('left');
  builder.divider('-');
  builder.twoColumns('Pelanggan:', order.customerName || order.customer?.name || 'Umum');
  if (order.serviceName) {
    builder.twoColumns('Layanan:', order.serviceName);
  }
  const weightStr = order.totalWeightKg ? `${order.totalWeightKg} Kg` : '-';
  const hasSortedGarments = Array.isArray(order.garmentCounts) && order.garmentCounts.length > 0;
  const hasPieces = Boolean(order.isSorted || hasSortedGarments || (order.totalPieces || 0) > 0);
  if (hasPieces) {
    builder.twoColumns('Berat / Helai:', `${weightStr} / ${order.totalPieces || 0} Pcs`);
  } else {
    builder.twoColumns('Berat / Status:', `${weightStr} (Menunggu Sortir)`);
  }
  builder.twoColumns('Parfum:', order.perfumeVariant || 'Reguler');

  if (hasSortedGarments) {
    builder.divider('-');
    builder.bold(true).line('RINCIAN SORTIR:');
    builder.bold(false);
    for (const g of order.garmentCounts) {
      if (g && Number(g.qty) > 0) {
        builder.twoColumns(`- ${g.type}`, `${g.qty} ${g.unit || 'Pcs'}`);
      }
    }
  }

  if (order.rackCode) {
    builder.twoColumns('Lokasi Rak:', order.rackCode);
  }

  // 4. SLA Target
  builder.divider('-');
  const deadlineStr = order.estimatedReadyAt
    ? new Date(order.estimatedReadyAt).toLocaleString('id-ID', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Sesuai Jadwal';
  builder.bold(true).twoColumns('DEADLINE SLA:', deadlineStr);
  builder.bold(false);

  // 5. Kendala QC / Catatan
  if (
    (Array.isArray(order.defects) && order.defects.length > 0) ||
    order.defectNotes ||
    order.customerNotes
  ) {
    builder.divider('-');
    builder.bold(true).line('CATATAN SORTIR / QC:');
    builder.bold(false);
    if (Array.isArray(order.defects) && order.defects.length > 0) {
      builder.line(`Kendala: ${order.defects.join(', ')}`);
    }
    if (order.defectNotes) {
      builder.line(`QC: ${order.defectNotes}`);
    }
    if (order.customerNotes) {
      builder.line(`Catatan: ${order.customerNotes}`);
    }
  }

  // 6. Footer Tag
  builder.divider('=');
  builder.align('center');
  builder.line('* Tempel pada keranjang cucian *');
  builder.feed(3);
  builder.cut();

  return builder.toUint8Array();
}
