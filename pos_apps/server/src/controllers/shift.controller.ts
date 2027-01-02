import { Request, Response } from 'express';
import { z } from 'zod';
import { ShiftStatus, PaymentMethod, CashMovementType, Role } from '@prisma/client';
import { prisma } from '../config/prisma';

const startShiftSchema = z.object({
  startingCash: z.number().min(0, 'Modal awal kas tidak boleh negatif'),
  notes: z.string().optional(),
  outletId: z.string().uuid().optional(),
});

const closeShiftSchema = z.object({
  actualCash: z.number().min(0, 'Uang fisik di laci tidak boleh negatif'),
  notes: z.string().optional(),
});

const cashMovementSchema = z.object({
  type: z.enum(['CASH_OUT', 'CASH_IN']).default('CASH_OUT'),
  category: z.string().min(1, 'Kategori mutasi kas wajib dipilih/diisi'),
  amount: z.number().positive('Nominal mutasi kas harus lebih besar dari 0'),
  notes: z.string().min(3, 'Keterangan mutasi kas minimal 3 karakter'),
});

/**
 * Controller: Buka Shift Baru Kasir (Start Shift)
 * @route POST /api/shifts/start
 */
export const startShift = async (req: Request, res: Response) => {
  try {
    const parseResult = startShiftSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        status: 'error',
        message: 'Validasi modal awal gagal',
        errors: parseResult.error.flatten().fieldErrors,
      });
    }

    const cashierId = req.user?.id;
    if (!cashierId) {
      return res.status(401).json({ status: 'error', message: 'Kasir belum terautentikasi' });
    }

    let tenantId: string | undefined = req.user?.tenantId || req.tenantId;
    let targetOutletId = parseResult.data.outletId || req.user?.outletId;
    if (!targetOutletId) {
      const defaultOutlet = tenantId
        ? await prisma.outlet.findFirst({
            where: { tenantId },
            select: { id: true },
          })
        : null;
      targetOutletId = defaultOutlet?.id;
    }

    if (!targetOutletId) {
      return res.status(400).json({ status: 'error', message: 'Outlet tidak ditemukan' });
    }

    if (!tenantId && targetOutletId) {
      const outlet = await prisma.outlet.findUnique({
        where: { id: targetOutletId },
        select: { tenantId: true },
      });
      tenantId = outlet?.tenantId;
    }
    // Fix K3: Jangan fallback ke tenant pertama — tolak dengan 401
    if (!tenantId) {
      return res.status(401).json({ status: 'error', message: 'Konteks tenant tidak ditemukan. Pastikan Anda sudah login.' });
    }

    // Cek apakah kasir sudah memiliki shift yang masih berstatus OPEN
    const existingOpenShift = await prisma.shift.findFirst({
      where: {
        userId: cashierId,
        status: ShiftStatus.OPEN,
      },
      include: { outlet: { select: { name: true } }, user: { select: { name: true } } },
    });

    if (existingOpenShift) {
      return res.status(200).json({
        status: 'success',
        message: 'Kasir sudah memiliki sesi shift aktif yang sedang berjalan',
        data: existingOpenShift,
      });
    }

    const { startingCash, notes } = parseResult.data;

    const newShift = await prisma.shift.create({
      data: {
        tenantId: tenantId!,
        outletId: targetOutletId,
        userId: cashierId,
        startingCash,
        status: ShiftStatus.OPEN,
        notes: notes || 'Buka shift kasir harian',
      },
      include: {
        outlet: { select: { name: true } },
        user: { select: { name: true } },
      },
    });

    return res.status(201).json({
      status: 'success',
      message: 'Sesi shift kasir berhasil dibuka',
      data: newShift,
    });
  } catch (error: any) {
    console.error('Error saat membuka shift kasir:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal membuka shift kasir' });
  }
};

/**
 * Controller: Mendapatkan status shift aktif kasir saat ini
 * @route GET /api/shifts/current
 */
export const getCurrentShift = async (req: Request, res: Response) => {
  try {
    const cashierId = req.user?.id;
    if (!cashierId) {
      return res.status(401).json({ status: 'error', message: 'Kasir belum terautentikasi' });
    }

    const activeShift = await prisma.shift.findFirst({
      where: {
        userId: cashierId,
        status: ShiftStatus.OPEN,
      },
      include: {
        outlet: { select: { name: true, address: true, phone: true } },
        user: { select: { name: true, email: true } },
      },
    });

    if (!activeShift) {
      return res.status(200).json({
        status: 'success',
        data: null,
        message: 'Tidak ada sesi shift aktif',
      });
    }

    // Ambil rekap transaksi berjalan selama shift ini (termasuk DP dan pelunasan lintas-shift, kecualikan pelunasan kasbon agar tidak double count)
    const paymentRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT pt.payment_method as "paymentMethod", pt.amount
       FROM "payment_transactions" pt
       JOIN "orders" o ON o.id = pt.order_id
       WHERE COALESCE(pt.shift_id, o.shift_id) = $1 
         AND pt.status = 'CAPTURED' 
         AND o.order_status NOT IN ('CANCELLED', 'VOIDED')
         AND (pt.reference_number IS NULL OR pt.reference_number NOT LIKE 'DEBT-PAY-%')
         AND (pt.metadata IS NULL OR (pt.metadata->>'debtPaymentId') IS NULL);`,
      activeShift.id
    );

    let cashSalesTotal = 0;
    let cashSalesCount = 0;
    let qrisSalesTotal = 0;
    let qrisSalesCount = 0;
    let transferSalesTotal = 0;
    let transferSalesCount = 0;
    let otherNonCashSalesTotal = 0;
    let otherNonCashSalesCount = 0;

    paymentRows.forEach((p) => {
      const amt = Number(p.amount);
      const pm = String(p.paymentMethod || '').toUpperCase();
      if (pm === 'CASH') {
        cashSalesTotal += amt;
        cashSalesCount += 1;
      } else if (pm === 'QRIS') {
        qrisSalesTotal += amt;
        qrisSalesCount += 1;
      } else if (pm === 'BANK_TRANSFER' || pm === 'TRANSFER') {
        transferSalesTotal += amt;
        transferSalesCount += 1;
      } else {
        otherNonCashSalesTotal += amt;
        otherNonCashSalesCount += 1;
      }
    });

    const nonCashSalesTotal = qrisSalesTotal + transferSalesTotal + otherNonCashSalesTotal;
    const nonCashSalesCount = qrisSalesCount + transferSalesCount + otherNonCashSalesCount;
    const totalRevenue = cashSalesTotal + nonCashSalesTotal;

    const countRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT count(*)::int as count FROM "orders" 
       WHERE shift_id = $1 AND order_status NOT IN ('CANCELLED', 'VOIDED');`,
      activeShift.id
    );
    const totalOrders = countRows[0]?.count || 0;

    // Ambil mutasi kas (pengeluaran kasir & kas masuk tambahan)
    const cashMovements = await prisma.cashMovement.findMany({
      where: {
        shiftId: activeShift.id,
        tenantId: activeShift.tenantId,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, userCode: true } },
      },
    });

    let totalCashOut = 0;
    let totalCashIn = 0;
    cashMovements.forEach((cm) => {
      if (cm.type === 'CASH_OUT') {
        totalCashOut += Number(cm.amount);
      } else if (cm.type === 'CASH_IN') {
        // Kecualikan DEBT_REPAYMENT agar tidak double count dengan totalDebtCashIn
        if (cm.category !== 'DEBT_REPAYMENT') {
          totalCashIn += Number(cm.amount);
        }
      }
    });

    // Ambil transaksi pelunasan piutang/kasbon pelanggan tunai selama shift
    const debtCashRows = await prisma.customerDebtPayment.findMany({
      where: {
        OR: [
          { shiftId: activeShift.id },
          {
            outletId: activeShift.outletId,
            cashierId: activeShift.userId,
            createdAt: { gte: activeShift.startTime, lte: activeShift.endTime || new Date() },
          },
        ],
        paymentMethod: 'CASH',
      },
      include: {
        debt: {
          include: {
            customer: { select: { id: true, name: true, phone: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const totalDebtCashIn = debtCashRows.reduce((sum, d) => sum + Number(d.amount), 0);
    const formattedDebtPayments = debtCashRows.map((d) => ({
      id: d.id,
      amount: Number(d.amount),
      customerName: d.debt?.customer?.name || 'Pelanggan',
      notes: d.notes,
      createdAt: d.createdAt,
    }));

    // Ambil seluruh daftar transaksi/pesanan selama shift berjalan
    const shiftOrders = await prisma.order.findMany({
      where: {
        shiftId: activeShift.id,
        orderStatus: { notIn: ['CANCELLED', 'VOIDED'] },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        payments: {
          where: { status: 'CAPTURED' },
          select: { paymentMethod: true, amount: true },
        },
      },
    });

    const formattedOrders = shiftOrders.map((o) => {
      const primaryPayment = o.payments[0]?.paymentMethod || 'CASH';
      return {
        id: o.id,
        invoiceNumber: o.invoiceNumber,
        orderType: o.orderType,
        channel: o.channel || o.orderType || 'DINE_IN',
        orderStatus: o.orderStatus,
        paymentStatus: o.paymentStatus,
        grandTotal: Number(o.totalAmount),
        subtotal: Number(o.subtotal),
        discountAmount: Number(o.discountTotal),
        taxAmount: Number(o.taxTotal),
        createdAt: o.createdAt,
        customerName: o.customer?.name || null,
        tableNumber: o.tableNumber || null,
        paymentMethod: primaryPayment,
        payments: o.payments.map((pt) => ({
          method: pt.paymentMethod,
          amount: Number(pt.amount),
        })),
      };
    });

    const startingCash = Number(activeShift.startingCash);
    const expectedCash = startingCash + cashSalesTotal + totalCashIn + totalDebtCashIn - totalCashOut;

    return res.status(200).json({
      status: 'success',
      data: {
        ...activeShift,
        cashier: { name: activeShift.user.name, email: activeShift.user.email },
        startingCash,
        stats: {
          totalOrders,
          cashSalesTotal,
          cashSalesCount,
          qrisSalesTotal,
          qrisSalesCount,
          transferSalesTotal,
          transferSalesCount,
          otherNonCashSalesTotal,
          otherNonCashSalesCount,
          nonCashSalesTotal,
          nonCashSalesCount,
          totalRevenue,
          totalCashOut,
          totalCashIn,
          totalDebtCashIn,
          expectedCash,
        },
        orders: formattedOrders,
        debtPayments: formattedDebtPayments,
        totalDebtCashIn,
        cashMovements,
      },
    });
  } catch (error: any) {
    console.error('Error saat mengambil shift aktif:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal memuat status shift aktif' });
  }
};

/**
 * Controller: Laporan Berjalan Kasir (X-Report)
 * @route GET /api/shifts/x-report
 */
export const getXReport = async (req: Request, res: Response) => {
  try {
    const cashierId = req.user?.id;
    if (!cashierId) {
      return res.status(401).json({ status: 'error', message: 'Kasir belum terautentikasi' });
    }

    const activeShift = await prisma.shift.findFirst({
      where: {
        userId: cashierId,
        status: ShiftStatus.OPEN,
      },
      include: {
        outlet: true,
        user: { select: { name: true, email: true } },
      },
    });

    if (!activeShift) {
      return res.status(404).json({
        status: 'error',
        message: 'Tidak ada sesi shift aktif untuk menghasilkan X-Report',
      });
    }

    const paymentRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT pt.payment_method as "paymentMethod", pt.amount
       FROM "payment_transactions" pt
       JOIN "orders" o ON o.id = pt.order_id
       WHERE COALESCE(pt.shift_id, o.shift_id) = $1 
         AND pt.status = 'CAPTURED' 
         AND o.order_status NOT IN ('CANCELLED', 'VOIDED')
         AND (pt.reference_number IS NULL OR pt.reference_number NOT LIKE 'DEBT-PAY-%')
         AND (pt.metadata IS NULL OR (pt.metadata->>'debtPaymentId') IS NULL);`,
      activeShift.id
    );

    const shiftOrders = await prisma.order.findMany({
      where: {
        shiftId: activeShift.id,
        orderStatus: { notIn: ['CANCELLED', 'VOIDED'] },
      },
      include: {
        payments: {
          where: { status: 'CAPTURED' },
          select: { paymentMethod: true, amount: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    let totalGrossSales = 0;
    let totalDiscounts = 0;
    let totalTax = 0;
    let totalService = 0;
    let totalCashSales = 0;
    let totalQrisSales = 0;
    let totalTransferSales = 0;
    let transferSalesCount = 0;
    let totalOtherNonCashSales = 0;

    shiftOrders.forEach((o) => {
      totalGrossSales += Number(o.subtotal || 0);
      totalDiscounts += Number(o.discountTotal || 0);
      totalTax += Number(o.taxTotal || 0);
      totalService += Number(o.serviceTotal || 0);
    });

    paymentRows.forEach((p) => {
      const amt = Number(p.amount || 0);
      const pm = String(p.paymentMethod || '').toUpperCase();
      if (pm === 'CASH') {
        totalCashSales += amt;
      } else if (pm === 'QRIS') {
        totalQrisSales += amt;
      } else if (pm === 'BANK_TRANSFER' || pm === 'TRANSFER') {
        totalTransferSales += amt;
        transferSalesCount += 1;
      } else {
        totalOtherNonCashSales += amt;
      }
    });

    const totalNonCashSales = totalQrisSales + totalTransferSales + totalOtherNonCashSales;
    const netRevenue = totalCashSales + totalNonCashSales;

    const unpaidLaundryOrders = shiftOrders.filter(
      (o) => o.paymentStatus === 'UNPAID' || o.paymentStatus === 'PARTIALLY_PAID'
    );
    const totalUnpaidReceivables = unpaidLaundryOrders.reduce((sum, o) => {
      const tot = Number(o.totalAmount || 0);
      const paid = Number(o.paidAmount || 0);
      return sum + Math.max(0, tot - paid);
    }, 0);

    const allOrders = shiftOrders.map((o) => {
      const primaryPayment = o.payments[0]?.paymentMethod || (o.paymentStatus === 'UNPAID' ? 'UNPAID' : 'CASH');
      return {
        invoiceNumber: o.invoiceNumber,
        createdAt: o.createdAt,
        grandTotal: Number(o.totalAmount || 0),
        paymentMethod: primaryPayment,
      };
    });
    const recentOrders = allOrders.slice(0, 20);

    // Ambil mutasi kas shift
    const cashMovements = await prisma.cashMovement.findMany({
      where: {
        shiftId: activeShift.id,
        tenantId: activeShift.tenantId,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, userCode: true } },
      },
    });

    let totalCashOut = 0;
    let totalCashIn = 0;
    cashMovements.forEach((cm) => {
      if (cm.type === 'CASH_OUT') {
        totalCashOut += Number(cm.amount);
      } else if (cm.type === 'CASH_IN') {
        // Kecualikan DEBT_REPAYMENT agar tidak double count dengan totalDebtCashIn
        if (cm.category !== 'DEBT_REPAYMENT') {
          totalCashIn += Number(cm.amount);
        }
      }
    });

    // Ambil pelunasan kasbon pelanggan tunai selama shift
    const debtCashRows = await prisma.customerDebtPayment.findMany({
      where: {
        OR: [
          { shiftId: activeShift.id },
          {
            outletId: activeShift.outletId,
            cashierId: activeShift.userId,
            createdAt: { gte: activeShift.startTime, lte: activeShift.endTime || new Date() },
          },
        ],
        paymentMethod: 'CASH',
      },
      include: {
        debt: {
          include: {
            customer: { select: { id: true, name: true, phone: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const totalDebtCashIn = debtCashRows.reduce((sum, d) => sum + Number(d.amount), 0);
    const formattedDebtPayments = debtCashRows.map((d) => ({
      id: d.id,
      amount: Number(d.amount),
      customerName: d.debt?.customer?.name || 'Pelanggan',
      notes: d.notes,
      createdAt: d.createdAt,
    }));

    const startingCash = Number(activeShift.startingCash);
    const expectedCashInDrawer = startingCash + totalCashSales + totalCashIn + totalDebtCashIn - totalCashOut;

    return res.status(200).json({
      status: 'success',
      data: {
        reportType: 'X-REPORT (Laporan Berjalan Kasir)',
        shiftId: activeShift.id,
        status: activeShift.status,
        startTime: activeShift.startTime,
        generatedAt: new Date(),
        outlet: {
          name: activeShift.outlet.name,
          address: activeShift.outlet.address,
        },
        cashier: activeShift.user.name,
        cashDrawer: {
          startingCash,
          cashSales: totalCashSales,
          totalCashOut,
          totalCashIn,
          totalDebtCashIn,
          expectedCashInDrawer,
        },
        debtPayments: formattedDebtPayments,
        totalDebtCashIn,
        cashMovements,
        paymentSummary: {
          cashSales: totalCashSales,
          qrisSales: totalQrisSales,
          transferSales: totalTransferSales,
          transferSalesCount,
          otherNonCashSales: totalOtherNonCashSales,
          nonCashSales: totalNonCashSales,
          netRevenue,
        },
        receivablesSummary: {
          unpaidCount: unpaidLaundryOrders.length,
          totalReceivables: totalUnpaidReceivables,
        },
        transactionSummary: {
          totalOrders: shiftOrders.length,
          totalGrossSales,
          totalDiscounts,
          totalTax,
          totalService,
        },
        notes: activeShift.notes,
        recentOrders,
        allOrders,
      },
    });
  } catch (error: any) {
    console.error('Error saat menghasilkan X-Report:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal membuat X-Report' });
  }
};

/**
 * Controller: Tutup Shift Kasir & Rekap Kas Fisik (Z-Report)
 * @route POST /api/shifts/close
 */
export const closeShift = async (req: Request, res: Response) => {
  try {
    const parseResult = closeShiftSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        status: 'error',
        message: 'Validasi uang fisik gagal',
        errors: parseResult.error.flatten().fieldErrors,
      });
    }

    const cashierId = req.user?.id;
    if (!cashierId) {
      return res.status(401).json({ status: 'error', message: 'Kasir belum terautentikasi' });
    }

    const activeShift = await prisma.shift.findFirst({
      where: {
        userId: cashierId,
        status: ShiftStatus.OPEN,
      },
      include: {
        outlet: true,
        user: { select: { name: true } },
      },
    });

    if (!activeShift) {
      return res.status(404).json({
        status: 'error',
        message: 'Tidak ditemukan sesi shift aktif yang dapat ditutup',
      });
    }

    // Validasi Integritas Operasional: Kasir DILARANG tutup shift jika masih ada tagihan belum lunas (Open Tab / UNPAID)
    // Pengecualian: Outlet berindustri LAUNDRY diizinkan tutup shift dengan order UNPAID / PARTIALLY_PAID
    const outletIndustries = (activeShift.outlet.industries as any) || [];
    const isLaundryOutlet = Array.isArray(outletIndustries)
      ? outletIndustries.some((i) => typeof i === 'string' && (i.toLowerCase().includes('laundry') || i.toLowerCase().includes('cuci') || i.toLowerCase().includes('dry clean')))
      : typeof outletIndustries === 'string' && (outletIndustries.toLowerCase().includes('laundry') || outletIndustries.toLowerCase().includes('cuci'));

    const unpaidOrders = await prisma.order.findMany({
      where: {
        shiftId: activeShift.id,
        paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] },
        orderStatus: { notIn: ['CANCELLED', 'VOIDED'] },
      },
      select: {
        id: true,
        invoiceNumber: true,
        tableNumber: true,
        totalAmount: true,
        paidAmount: true,
        paymentStatus: true,
      },
    });

    if (!isLaundryOutlet) {
      const strictUnpaid = unpaidOrders.filter((o) => o.paymentStatus === 'UNPAID');
      if (strictUnpaid.length > 0) {
        const invoiceList = strictUnpaid
          .map((o) => o.invoiceNumber || o.id.slice(0, 8))
          .join(', ');
        return res.status(400).json({
          status: 'error',
          code: 'UNPAID_ORDERS_REMAINING',
          message: `Tutup shift ditolak: Masih terdapat ${strictUnpaid.length} tagihan belum dibayar (${invoiceList}). Harap selesaikan pembayaran atau batalkan pesanan terlebih dahulu sebelum menutup shift.`,
          data: { unpaidOrders: strictUnpaid },
        });
      }
    }

    const { actualCash, notes } = parseResult.data;

    // Hitung rekap seluruh pembayaran yang ditangkap (CAPTURED) pada shift ini (termasuk DP dan pelunasan lintas-shift)
    const paymentRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT pt.payment_method as "paymentMethod", pt.amount
       FROM "payment_transactions" pt
       JOIN "orders" o ON o.id = pt.order_id
       WHERE COALESCE(pt.shift_id, o.shift_id) = $1 
         AND pt.status = 'CAPTURED' 
         AND o.order_status NOT IN ('CANCELLED', 'VOIDED')
         AND (pt.reference_number IS NULL OR pt.reference_number NOT LIKE 'DEBT-PAY-%')
         AND (pt.metadata IS NULL OR (pt.metadata->>'debtPaymentId') IS NULL);`,
      activeShift.id
    );

    let totalCashSales = 0;
    let totalQrisSales = 0;
    let totalTransferSales = 0;
    let transferSalesCount = 0;
    let totalOtherNonCashSales = 0;

    paymentRows.forEach((p) => {
      const amt = Number(p.amount);
      const pm = String(p.paymentMethod || '').toUpperCase();
      if (pm === 'CASH') {
        totalCashSales += amt;
      } else if (pm === 'QRIS') {
        totalQrisSales += amt;
      } else if (pm === 'BANK_TRANSFER' || pm === 'TRANSFER') {
        totalTransferSales += amt;
        transferSalesCount += 1;
      } else {
        totalOtherNonCashSales += amt;
      }
    });

    const totalNonCashSales = totalQrisSales + totalTransferSales + totalOtherNonCashSales;
    const totalRevenue = totalCashSales + totalNonCashSales;

    const countRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT count(*)::int as count FROM "orders" 
       WHERE shift_id = $1 AND order_status NOT IN ('CANCELLED', 'VOIDED');`,
      activeShift.id
    );
    const totalOrders = countRows[0]?.count || 0;

    // ─── Breakdown omset per channel penjualan ───────────────────────────────
    const channelRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT COALESCE(o.channel, o.order_type, 'DINE_IN') as channel, COUNT(*)::int as count,
              COALESCE(SUM(o.grand_total), 0) as revenue
       FROM "orders" o
       WHERE o.shift_id = $1 AND o.order_status NOT IN ('CANCELLED', 'VOIDED')
       GROUP BY COALESCE(o.channel, o.order_type, 'DINE_IN')
       ORDER BY revenue DESC;`,
      activeShift.id
    );

    // ─── Rata-rata nilai transaksi (Average Order Value) ─────────────────────
    const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;

    // Hitung total piutang belum tertagih (untuk Laundry)
    const totalUnpaidReceivables = unpaidOrders.reduce((sum, o) => {
      const tot = Number(o.totalAmount || 0);
      const paid = Number(o.paidAmount || 0);
      return sum + Math.max(0, tot - paid);
    }, 0);

    // Ambil mutasi kas pada shift ini
    const cashMovements = await prisma.cashMovement.findMany({
      where: {
        shiftId: activeShift.id,
        tenantId: activeShift.tenantId,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, userCode: true } },
      },
    });

    let totalCashOut = 0;
    let totalCashIn = 0;
    cashMovements.forEach((cm) => {
      if (cm.type === 'CASH_OUT') {
        totalCashOut += Number(cm.amount);
      } else if (cm.type === 'CASH_IN') {
        // Kecualikan DEBT_REPAYMENT agar tidak double count dengan totalDebtCashIn
        if (cm.category !== 'DEBT_REPAYMENT') {
          totalCashIn += Number(cm.amount);
        }
      }
    });

    // Ambil transaksi pelunasan piutang/kasbon pelanggan tunai selama shift
    const debtCashRows = await prisma.customerDebtPayment.findMany({
      where: {
        OR: [
          { shiftId: activeShift.id },
          {
            outletId: activeShift.outletId,
            cashierId: activeShift.userId,
            createdAt: { gte: activeShift.startTime, lte: activeShift.endTime || new Date() },
          },
        ],
        paymentMethod: 'CASH',
      },
      include: {
        debt: {
          include: {
            customer: { select: { id: true, name: true, phone: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const totalDebtCashIn = debtCashRows.reduce((sum, d) => sum + Number(d.amount), 0);
    const formattedDebtPayments = debtCashRows.map((d) => ({
      id: d.id,
      amount: Number(d.amount),
      customerName: d.debt?.customer?.name || 'Pelanggan',
      notes: d.notes,
      createdAt: d.createdAt,
    }));

    // Ambil seluruh daftar pesanan selama shift ini untuk rincian Z-Report
    const shiftOrders = await prisma.order.findMany({
      where: {
        shiftId: activeShift.id,
        paymentStatus: { in: ['PAID', 'PARTIALLY_PAID'] },
        orderStatus: { notIn: ['CANCELLED', 'VOIDED'] },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        payments: {
          where: { status: 'CAPTURED' },
          select: { paymentMethod: true, amount: true },
        },
      },
    });

    const formattedOrders = shiftOrders.map((o) => {
      const primaryPayment = o.payments[0]?.paymentMethod || 'CASH';
      return {
        id: o.id,
        invoiceNumber: o.invoiceNumber,
        orderType: o.orderType,
        channel: o.channel || o.orderType || 'DINE_IN',
        orderStatus: o.orderStatus,
        paymentStatus: o.paymentStatus,
        grandTotal: Number(o.totalAmount),
        subtotal: Number(o.subtotal),
        discountAmount: Number(o.discountTotal),
        taxAmount: Number(o.taxTotal),
        createdAt: o.createdAt,
        customerName: o.customer?.name || null,
        tableNumber: o.tableNumber || null,
        paymentMethod: primaryPayment,
        payments: o.payments.map((pt) => ({
          method: pt.paymentMethod,
          amount: Number(pt.amount),
        })),
      };
    });

    const startingCash = Number(activeShift.startingCash);
    const expectedCash = startingCash + totalCashSales + totalCashIn + totalDebtCashIn - totalCashOut;
    const difference = actualCash - expectedCash; // Selisih: positif (lebih), negatif (kurang), 0 (cocok)

    const endTime = new Date();

    // Gabungkan catatan pembukaan shift & penutupan shift agar tidak saling menimpa
    const openingNotes =
      activeShift.notes &&
      activeShift.notes !== 'Buka shift kasir harian' &&
      !activeShift.notes.startsWith('Tutup shift.')
        ? activeShift.notes.trim()
        : '';
    const closingNotes = notes?.trim() || '';

    let combinedNotes = '';
    if (openingNotes && closingNotes) {
      combinedNotes = `[Buka: ${openingNotes}] • [Tutup: ${closingNotes}]`;
    } else if (closingNotes) {
      combinedNotes = closingNotes;
    } else if (openingNotes) {
      combinedNotes = `[Buka: ${openingNotes}]`;
    } else {
      combinedNotes = `Tutup shift. Kas fisik: Rp ${actualCash.toLocaleString('id-ID')}. Kas keluar: Rp ${totalCashOut.toLocaleString('id-ID')}. Pelunasan kasbon: Rp ${totalDebtCashIn.toLocaleString('id-ID')}. Selisih: Rp ${difference.toLocaleString('id-ID')}`;
    }

    const closedShift = await prisma.shift.update({
      where: { id: activeShift.id },
      data: {
        endTime,
        expectedEnding: expectedCash,
        actualEnding: actualCash,
        cashDifference: difference,
        status: ShiftStatus.CLOSED,
        notes: combinedNotes,
      },
      include: {
        outlet: true,
        user: { select: { name: true } },
      },
    });

    return res.status(200).json({
      status: 'success',
      message: 'Sesi shift berhasil ditutup (Z-Report tersimpan)',
      data: {
        reportType: 'Z-REPORT (Laporan Tutup Shift Kasir)',
        shiftId: closedShift.id,
        startTime: closedShift.startTime,
        endTime: closedShift.endTime,
        outlet: closedShift.outlet.name,
        cashier: closedShift.user.name,
        cashDrawer: {
          startingCash,
          totalCashSales,
          totalCashOut,
          totalCashIn,
          totalDebtCashIn,
          expectedCash,
          actualCash,
          difference,
          differenceLabel:
            difference === 0 ? 'COCOK (Pas)' : difference > 0 ? 'LEBIH (+)' : 'KURANG (-)',
        },
        debtPayments: formattedDebtPayments,
        totalDebtCashIn,
        cashMovements,
        nonCashSummary: {
          totalQrisSales,
          totalTransferSales,
          transferSalesCount,
          totalOtherNonCashSales,
          totalNonCashSales,
          totalRevenue,
          avgOrderValue,
        },
        receivablesSummary: {
          unpaidCount: unpaidOrders.length,
          totalReceivables: totalUnpaidReceivables,
        },
        channelBreakdown: channelRows.map((r) => ({
          channel: r.channel,
          count: Number(r.count),
          revenue: Number(r.revenue),
        })),
        totalTransactions: totalOrders,
        orders: formattedOrders,
        notes: closedShift.notes,
      },
    });
  } catch (error: any) {
    console.error('Error saat menutup shift kasir:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal menutup shift kasir' });
  }
};

/**
 * Controller: Mengambil riwayat shift kasir cabang
 * @route GET /api/shifts
 */
export const getShiftHistory = async (req: Request, res: Response) => {
  try {
    const userTenantId = req.user?.tenantId;
    let targetOutletId = (req.query.outletId as string) || req.user?.outletId;
    if (req.query.outletId === 'ALL') {
      targetOutletId = undefined;
    }

    const userRole = req.user?.role;
    const isPrivileged = userRole && ([Role.OWNER, Role.ADMIN, Role.SUPERVISOR] as Role[]).includes(userRole);

    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;
    const dateFilter: any = {};
    if (startDate) dateFilter.gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      dateFilter.lte = end;
    }

    const shifts = await prisma.shift.findMany({
      where: {
        ...(userTenantId ? { tenantId: userTenantId } : {}),
        outletId: targetOutletId || undefined,
        ...(!isPrivileged && req.user ? { userId: req.user.id } : {}),
        ...(startDate || endDate ? { startTime: dateFilter } : {}),
      },
      include: {
        user: { select: { name: true, email: true } },
        outlet: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: Number(req.query.limit) || 100,
    });

    const formatted = shifts.map((s) => ({
      id: s.id,
      cashier: s.user.name,
      cashierName: s.user.name,
      cashierEmail: s.user.email,
      outlet: s.outlet.name,
      outletName: s.outlet.name,
      startTime: s.startTime,
      endTime: s.endTime,
      startingCash: Number(s.startingCash),
      expectedCash: s.expectedEnding !== null ? Number(s.expectedEnding) : null,
      expectedEnding: s.expectedEnding !== null ? Number(s.expectedEnding) : null,
      actualCash: s.actualEnding !== null ? Number(s.actualEnding) : null,
      actualEnding: s.actualEnding !== null ? Number(s.actualEnding) : null,
      difference: s.cashDifference !== null ? Number(s.cashDifference) : null,
      cashDifference: s.cashDifference !== null ? Number(s.cashDifference) : null,
      status: s.status,
      notes: s.notes,
      createdAt: s.createdAt,
    }));

    return res.status(200).json({
      status: 'success',
      data: formatted,
    });
  } catch (error: any) {
    console.error('Error saat memuat riwayat shift:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal memuat riwayat shift' });
  }
};

/**
 * Controller: Mengambil detail shift spesifik beserta daftar ordernya
 * @route GET /api/shifts/:id
 */
export const getShiftById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userTenantId = req.user?.tenantId;

    const shift = await prisma.shift.findFirst({
      where: {
        id,
        ...(userTenantId ? { tenantId: userTenantId } : {}),
      },
      include: {
        user: { select: { name: true, email: true } },
        outlet: { select: { name: true, address: true, phone: true } },
      },
    });

    if (!shift) {
      return res.status(404).json({ status: 'error', message: 'Data shift tidak ditemukan' });
    }

    const orderRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT o.id, o.grand_total as "grandTotal", o.invoice_number as "invoiceNumber", o.created_at,
              o.order_status as "orderStatus",
              pt.payment_method as "paymentMethod", pt.amount
       FROM "payment_transactions" pt
       JOIN "orders" o ON o.id = pt.order_id
       WHERE COALESCE(pt.shift_id, o.shift_id) = $1 
         AND pt.status = 'CAPTURED' 
         AND o.order_status NOT IN ('CANCELLED', 'VOIDED')
         AND (pt.reference_number IS NULL OR pt.reference_number NOT LIKE 'DEBT-PAY-%')
         AND (pt.metadata IS NULL OR (pt.metadata->>'debtPaymentId') IS NULL);`,
      id
    );

    let cashSales = 0;
    let qrisSales = 0;
    let transferSales = 0;
    let transferSalesCount = 0;
    let otherNonCashSales = 0;
    let nonCashSales = 0;
    const paymentBreakdown: Record<string, number> = {};
    const orderSet = new Set<string>();

    orderRows.forEach((row) => {
      orderSet.add(row.id);
      const method = (row.paymentMethod || 'CASH').toUpperCase();
      const amt = Number(row.amount || 0);
      paymentBreakdown[method] = (paymentBreakdown[method] || 0) + amt;

      if (method === 'CASH') {
        cashSales += amt;
      } else {
        nonCashSales += amt;
        if (method === 'QRIS') {
          qrisSales += amt;
        } else if (method === 'BANK_TRANSFER' || method === 'TRANSFER') {
          transferSales += amt;
          transferSalesCount += 1;
        } else {
          otherNonCashSales += amt;
        }
      }
    });

    const cashMovements = await prisma.cashMovement.findMany({
      where: {
        shiftId: shift.id,
        tenantId: shift.tenantId,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, userCode: true } },
      },
    });

    let totalCashOut = 0;
    let totalCashIn = 0;
    cashMovements.forEach((cm) => {
      if (cm.type === 'CASH_OUT') totalCashOut += Number(cm.amount);
      else if (cm.type === 'CASH_IN') {
        if (cm.category !== 'DEBT_REPAYMENT') {
          totalCashIn += Number(cm.amount);
        }
      }
    });

    // Ambil transaksi pelunasan kasbon pelanggan tunai selama shift ini
    const debtCashRows = await prisma.customerDebtPayment.findMany({
      where: {
        OR: [
          { shiftId: shift.id },
          {
            outletId: shift.outletId,
            cashierId: shift.userId,
            createdAt: { gte: shift.startTime, lte: shift.endTime || new Date() },
          },
        ],
        paymentMethod: 'CASH',
      },
      include: {
        debt: {
          include: {
            customer: { select: { id: true, name: true, phone: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const totalDebtCashIn = debtCashRows.reduce((sum, d) => sum + Number(d.amount), 0);
    const formattedDebtPayments = debtCashRows.map((d) => ({
      id: d.id,
      amount: Number(d.amount),
      customerName: d.debt?.customer?.name || 'Pelanggan',
      notes: d.notes,
      createdAt: d.createdAt,
    }));

    // Ambil seluruh detail pesanan shift ini beserta item
    const shiftOrders = await prisma.order.findMany({
      where: {
        shiftId: shift.id,
        paymentStatus: { in: ['PAID', 'PARTIALLY_PAID'] },
        orderStatus: { notIn: ['CANCELLED', 'VOIDED'] },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        payments: {
          where: { status: 'CAPTURED' },
          select: { paymentMethod: true, amount: true },
        },
        items: {
          select: {
            id: true,
            productName: true,
            variantName: true,
            quantity: true,
            unitPrice: true,
            subtotal: true,
          },
        },
      },
    });

    // Agregasi rekapitulasi item yang terjual selama shift ini
    const soldItemsMap: Record<string, { productName: string; quantity: number; totalAmount: number }> = {};
    for (const o of shiftOrders) {
      for (const it of o.items) {
        const name = it.productName || 'Produk';
        if (!soldItemsMap[name]) {
          soldItemsMap[name] = { productName: name, quantity: 0, totalAmount: 0 };
        }
        soldItemsMap[name].quantity += Number(it.quantity || 0);
        soldItemsMap[name].totalAmount += Number(it.subtotal || 0);
      }
    }
    const soldItemsSummary = Object.values(soldItemsMap).sort((a, b) => b.quantity - a.quantity);

    const formattedOrders = shiftOrders.map((o) => {
      const primaryPayment = o.payments[0]?.paymentMethod || 'CASH';
      return {
        id: o.id,
        invoiceNumber: o.invoiceNumber,
        orderType: o.orderType,
        channel: o.channel || o.orderType || 'DINE_IN',
        orderStatus: o.orderStatus,
        paymentStatus: o.paymentStatus,
        grandTotal: Number(o.totalAmount),
        subtotal: Number(o.subtotal),
        discountAmount: Number(o.discountTotal),
        taxAmount: Number(o.taxTotal),
        createdAt: o.createdAt,
        customerName: o.customer?.name || null,
        tableNumber: o.tableNumber || null,
        paymentMethod: primaryPayment,
        payments: o.payments.map((pt) => ({
          method: pt.paymentMethod,
          amount: Number(pt.amount),
        })),
        items: o.items.map((it) => ({
          id: it.id,
          productName: it.productName,
          variantName: it.variantName,
          quantity: Number(it.quantity),
          unitPrice: Number(it.unitPrice),
          subtotal: Number(it.subtotal),
        })),
      };
    });

    const totalRevenue = cashSales + nonCashSales;
    const totalOrdersAllCountRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT count(*)::int as count FROM "orders"
       WHERE shift_id = $1 AND order_status NOT IN ('CANCELLED', 'VOIDED');`,
      id
    );
    const totalTransactionsCount = totalOrdersAllCountRows[0]?.count || formattedOrders.length;
    const avgOrderValue =
      totalTransactionsCount > 0 ? Math.round(totalRevenue / totalTransactionsCount) : 0;

    const channelMap = new Map<string, { channel: string; count: number; revenue: number }>();
    for (const o of shiftOrders) {
      const ch = o.channel || o.orderType || 'DINE_IN';
      const cur = channelMap.get(ch) || { channel: ch, count: 0, revenue: 0 };
      cur.count += 1;
      cur.revenue += Number(o.totalAmount || 0);
      channelMap.set(ch, cur);
    }
    const channelBreakdown = Array.from(channelMap.values()).sort((a, b) => b.revenue - a.revenue);

    const unpaidOrdersForShift = await prisma.order.findMany({
      where: {
        shiftId: shift.id,
        paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] },
        orderStatus: { notIn: ['CANCELLED', 'VOIDED'] },
      },
      select: { totalAmount: true, paidAmount: true },
    });
    const totalUnpaidReceivables = unpaidOrdersForShift.reduce((sum, o) => {
      return sum + Math.max(0, Number(o.totalAmount || 0) - Number(o.paidAmount || 0));
    }, 0);

    return res.status(200).json({
      status: 'success',
      data: {
        ...shift,
        cashier: { name: shift.user.name, email: shift.user.email },
        cashierName: shift.user.name,
        outletName: shift.outlet.name,
        startingCash: Number(shift.startingCash),
        expectedCash: shift.expectedEnding !== null ? Number(shift.expectedEnding) : null,
        actualCash: shift.actualEnding !== null ? Number(shift.actualEnding) : null,
        difference: shift.cashDifference !== null ? Number(shift.cashDifference) : null,
        totalCashOut,
        totalCashIn,
        totalDebtCashIn,
        debtPayments: formattedDebtPayments,
        orders: formattedOrders,
        soldItemsSummary,
        cashMovements,
        channelBreakdown,
        receivablesSummary: {
          unpaidCount: unpaidOrdersForShift.length,
          totalReceivables: totalUnpaidReceivables,
        },
        stats: {
          totalOrders: totalTransactionsCount,
          cashSales,
          qrisSales,
          transferSales,
          transferSalesTotal: transferSales,
          transferSalesCount,
          otherNonCashSales,
          nonCashSales,
          paymentBreakdown,
          totalRevenue,
          avgOrderValue,
          totalCashOut,
          totalCashIn,
          totalDebtCashIn,
        },
      },
    });
  } catch (error: any) {
    console.error('Error saat memuat detail shift:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal memuat detail shift' });
  }
};

/**
 * Controller: Catat Mutasi Kas / Pengeluaran Kasir (Petty Cash Out)
 * @route POST /api/shifts/cash-movement
 */
export const recordCashMovement = async (req: Request, res: Response) => {
  try {
    const parseResult = cashMovementSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        status: 'error',
        message: 'Validasi mutasi kas gagal',
        errors: parseResult.error.flatten().fieldErrors,
      });
    }

    const cashierId = req.user?.id;
    if (!cashierId) {
      return res.status(401).json({ status: 'error', message: 'Kasir belum terautentikasi' });
    }

    // Periksa hak akses pengeluaran kas kasir
    // User berhak jika: role OWNER / ADMIN / SUPERVISOR ATAU canCashOut === true
    const user = await prisma.user.findUnique({
      where: { id: cashierId },
      select: { role: true, canCashOut: true, name: true, tenantId: true },
    });

    if (!user) {
      return res.status(404).json({ status: 'error', message: 'Pengguna tidak ditemukan' });
    }

    const hasPermission =
      ['OWNER', 'ADMIN', 'SUPERVISOR'].includes(user.role) || user.canCashOut === true;

    if (!hasPermission) {
      return res.status(403).json({
        status: 'error',
        message: 'Anda tidak memiliki hak akses untuk mencatat pengeluaran kas. Hubungi Owner atau Supervisor untuk memberikan izin.',
      });
    }

    // Ambil shift aktif yang terikat ketat dengan tenant kasir
    const activeShift = await prisma.shift.findFirst({
      where: {
        userId: cashierId,
        ...(user.tenantId ? { tenantId: user.tenantId } : {}),
        status: ShiftStatus.OPEN,
      },
      include: { outlet: true },
    });

    if (!activeShift) {
      return res.status(400).json({
        status: 'error',
        message: 'Tidak ada sesi shift aktif. Buka shift terlebih dahulu sebelum mencatat pengeluaran kas.',
      });
    }

    const { type, category, amount, notes } = parseResult.data;

    const movement = await prisma.cashMovement.create({
      data: {
        tenantId: activeShift.tenantId,
        outletId: activeShift.outletId,
        shiftId: activeShift.id,
        userId: cashierId,
        type: type as CashMovementType,
        category,
        amount,
        notes,
      },
      include: {
        user: { select: { id: true, name: true, userCode: true } },
      },
    });

    return res.status(201).json({
      status: 'success',
      message: type === 'CASH_OUT' ? 'Pengeluaran kas berhasil dicatat' : 'Kas masuk berhasil dicatat',
      data: movement,
    });
  } catch (error: any) {
    console.error('Error saat mencatat mutasi kas:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal mencatat mutasi kas' });
  }
};

/**
 * Controller: Daftar Riwayat Mutasi Kas Shift (Strict Tenant & Staff Boundary)
 * @route GET /api/shifts/cash-movements
 */
export const getCashMovements = async (req: Request, res: Response) => {
  try {
    const cashierId = req.user?.id;
    const userTenantId = req.user?.tenantId;
    const userRole = req.user?.role;
    if (!cashierId || !userTenantId) {
      return res.status(401).json({ status: 'error', message: 'Kasir belum terautentikasi' });
    }

    const { shiftId } = req.query;

    let targetShiftId = shiftId as string | undefined;
    if (!targetShiftId) {
      const activeShift = await prisma.shift.findFirst({
        where: {
          userId: cashierId,
          tenantId: userTenantId,
          status: ShiftStatus.OPEN,
        },
        select: { id: true },
      });
      targetShiftId = activeShift?.id;
    } else {
      // Keamanan Ketat: Jika query param shiftId diberikan:
      // 1. Wajib cocok dengan tenantId pengguna aktif (mencegah kebocoran lintas tenant)
      // 2. Jika bukan Owner/Admin/Supervisor, kasir biasa hanya boleh melihat shift miliknya sendiri
      const isPrivileged = ['OWNER', 'ADMIN', 'SUPERVISOR'].includes(userRole || '');
      const validShift = await prisma.shift.findFirst({
        where: {
          id: targetShiftId,
          tenantId: userTenantId,
          ...(!isPrivileged ? { userId: cashierId } : {}),
        },
        select: { id: true },
      });

      if (!validShift) {
        return res.status(403).json({
          status: 'error',
          message: 'Akses ditolak: Shift tidak ditemukan atau Anda tidak memiliki akses ke data shift ini',
        });
      }
    }

    if (!targetShiftId) {
      return res.status(200).json({
        status: 'success',
        data: {
          movements: [],
          totalCashOut: 0,
          totalCashIn: 0,
        },
        message: 'Tidak ada sesi shift aktif',
      });
    }

    // Query mutasi kas terisolasi dengan filter tenantId & shiftId
    const movements = await prisma.cashMovement.findMany({
      where: {
        shiftId: targetShiftId,
        tenantId: userTenantId,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, userCode: true } },
      },
    });

    let totalCashOut = 0;
    let totalCashIn = 0;
    movements.forEach((m) => {
      if (m.type === 'CASH_OUT') totalCashOut += Number(m.amount);
      else if (m.type === 'CASH_IN') totalCashIn += Number(m.amount);
    });

    return res.status(200).json({
      status: 'success',
      data: {
        movements,
        totalCashOut,
        totalCashIn,
      },
    });
  } catch (error: any) {
    console.error('Error saat mengambil mutasi kas:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal mengambil riwayat mutasi kas' });
  }
};

/**
 * Controller: Ajukan Setoran Kas Shift ke Pusat / Bank (P2)
 * @route POST /api/shifts/deposits
 */
export const createShiftCashDeposit = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.tenantId;
    const userId = req.user?.id;
    if (!tenantId || !userId) {
      return res.status(401).json({ status: 'error', message: 'Konteks autentikasi tidak valid' });
    }

    const { shiftId, amount, targetAccount, referenceNumber, proofPhotoUrl, notes } = req.body;

    if (!shiftId || typeof shiftId !== 'string') {
      return res.status(400).json({ status: 'error', message: 'Shift ID wajib diisi' });
    }
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ status: 'error', message: 'Nominal setoran kas harus lebih besar dari Rp 0' });
    }
    if (!targetAccount || typeof targetAccount !== 'string' || !targetAccount.trim()) {
      return res.status(400).json({ status: 'error', message: 'Akun atau rekening tujuan setoran wajib diisi' });
    }

    const shift = await prisma.shift.findFirst({
      where: { id: shiftId, tenantId },
      include: { outlet: true },
    });

    if (!shift) {
      return res.status(404).json({ status: 'error', message: 'Shift kasir tidak ditemukan pada toko Anda' });
    }

    const deposit = await prisma.shiftCashDeposit.create({
      data: {
        tenantId,
        outletId: shift.outletId,
        shiftId: shift.id,
        cashierId: userId,
        amount: numAmount,
        targetAccount: targetAccount.trim(),
        referenceNumber: referenceNumber?.trim() || null,
        proofPhotoUrl: proofPhotoUrl?.trim() || null,
        notes: notes?.trim() || null,
        status: 'PENDING',
      },
      include: {
        cashier: { select: { id: true, name: true, userCode: true } },
        outlet: { select: { id: true, name: true } },
        shift: { select: { id: true, startTime: true, endTime: true, status: true } },
      },
    });

    return res.status(201).json({
      status: 'success',
      message: `Pengajuan setoran kas Rp ${numAmount.toLocaleString('id-ID')} ke ${targetAccount} berhasil dibuat`,
      data: deposit,
    });
  } catch (error: any) {
    console.error('Error in createShiftCashDeposit:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal mengajukan setoran kas shift' });
  }
};

/**
 * Controller: Ambil Riwayat Setoran Kas Shift & Rekapitulasi (P2)
 * @route GET /api/shifts/deposits
 */
export const getShiftCashDeposits = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.tenantId;
    if (!tenantId) {
      return res.status(401).json({ status: 'error', message: 'Konteks autentikasi tidak valid' });
    }

    const { outletId, shiftId, status, startDate, endDate, page = 1, limit = 20 } = req.query;

    const where: any = { tenantId };
    if (outletId && typeof outletId === 'string') where.outletId = outletId;
    if (shiftId && typeof shiftId === 'string') where.shiftId = shiftId;
    if (status && typeof status === 'string' && status !== 'ALL') where.status = status;

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate && typeof startDate === 'string') {
        const s = new Date(startDate);
        s.setHours(0, 0, 0, 0);
        where.createdAt.gte = s;
      }
      if (endDate && typeof endDate === 'string') {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        where.createdAt.lte = e;
      }
    }

    const skip = (Number(page) - 1) * Number(limit);
    const take = Number(limit);

    const [deposits, totalCount] = await Promise.all([
      prisma.shiftCashDeposit.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          cashier: { select: { id: true, name: true, userCode: true } },
          verifier: { select: { id: true, name: true } },
          outlet: { select: { id: true, name: true } },
          shift: { select: { id: true, startTime: true, endTime: true, status: true, actualEnding: true } },
        },
      }),
      prisma.shiftCashDeposit.count({ where }),
    ]);

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

    const [pendingAgg, verifiedMonthAgg] = await Promise.all([
      prisma.shiftCashDeposit.aggregate({
        where: {
          tenantId,
          ...(outletId ? { outletId: String(outletId) } : {}),
          status: 'PENDING',
        },
        _sum: { amount: true },
        _count: true,
      }),
      prisma.shiftCashDeposit.aggregate({
        where: {
          tenantId,
          ...(outletId ? { outletId: String(outletId) } : {}),
          status: 'VERIFIED',
          verifiedAt: { gte: startOfMonth },
        },
        _sum: { amount: true },
        _count: true,
      }),
    ]);

    const summary = {
      totalPendingAmount: Number(pendingAgg._sum.amount || 0),
      pendingCount: pendingAgg._count || 0,
      totalVerifiedMonthAmount: Number(verifiedMonthAgg._sum.amount || 0),
      verifiedCount: verifiedMonthAgg._count || 0,
    };

    return res.status(200).json({
      status: 'success',
      data: deposits,
      summary,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        totalCount,
        totalRecords: totalCount,
        totalPages: Math.ceil(totalCount / Number(limit)),
      },
    });
  } catch (error: any) {
    console.error('Error in getShiftCashDeposits:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal mengambil daftar setoran kas' });
  }
};

/**
 * Controller: Verifikasi / Tolak Setoran Kas Shift oleh Owner / Admin / SPV (P2)
 * @route PATCH /api/shifts/deposits/:id/verify
 */
export const verifyShiftCashDeposit = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.tenantId;
    const userId = req.user?.id;
    const userRole = (req.user?.role || '').toUpperCase();

    if (!tenantId || !userId) {
      return res.status(401).json({ status: 'error', message: 'Konteks autentikasi tidak valid' });
    }

    if (!['OWNER', 'ADMIN', 'SUPERVISOR', 'SUPERADMIN'].includes(userRole)) {
      return res.status(403).json({
        status: 'error',
        message: 'Akses ditolak: Hanya Pemilik (Owner), Admin, atau Supervisor yang berhak memverifikasi setoran kas',
      });
    }

    const { id } = req.params;
    const { status, rejectionReason } = req.body;

    if (!['VERIFIED', 'REJECTED'].includes(status)) {
      return res.status(400).json({
        status: 'error',
        message: 'Status verifikasi tidak valid. Pilihan yang tersedia: VERIFIED atau REJECTED',
      });
    }

    if (status === 'REJECTED' && (!rejectionReason || !rejectionReason.trim())) {
      return res.status(400).json({
        status: 'error',
        message: 'Alasan penolakan setoran kas wajib diisi jika status REJECTED',
      });
    }

    const deposit = await prisma.shiftCashDeposit.findFirst({
      where: { id, tenantId },
    });

    if (!deposit) {
      return res.status(404).json({ status: 'error', message: 'Data setoran kas tidak ditemukan' });
    }

    const updated = await prisma.shiftCashDeposit.update({
      where: { id },
      data: {
        status,
        verifiedById: userId,
        verifiedAt: new Date(),
        rejectionReason: status === 'REJECTED' ? rejectionReason.trim() : null,
      },
      include: {
        cashier: { select: { id: true, name: true, userCode: true } },
        verifier: { select: { id: true, name: true } },
        outlet: { select: { id: true, name: true } },
      },
    });

    return res.status(200).json({
      status: 'success',
      message: `Setoran kas sebesar Rp ${Number(updated.amount).toLocaleString('id-ID')} berhasil ${
        status === 'VERIFIED' ? 'diverifikasi' : 'ditolak'
      }`,
      data: updated,
    });
  } catch (error: any) {
    console.error('Error in verifyShiftCashDeposit:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal memverifikasi setoran kas' });
  }
};

