import { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { storageService } from '../services/storage.service';
import { locationDualWriteService } from '../services/dual_write';
import { clearLaundryOutletScopeCache } from '../services/laundry_analytics/laundryOutletScope.helper';
import { getDefaultFeesByVertical, resolveOutletVertical } from '../utils/businessVertical';

// Skema Biaya Dinamis Outlet
const feeItemSchema = z
  .object({
    id: z.string(),
    name: z.string().min(1, 'Nama biaya tidak boleh kosong'),
    type: z.enum(['PERCENTAGE', 'FIXED']),
    rate: z.number().min(0, 'Nilai biaya tidak boleh negatif'),
    channelScope: z
      .enum([
        'ALL',
        'DINE_IN',
        'TAKEAWAY',
        'GOFOOD',
        'GRABFOOD',
        'SHOPEEFOOD',
        'DELIVERY',
        'ONLINE_DELIVERY',
      ])
      .default('ALL'),
    isActive: z.boolean().default(true),
    category: z.enum(['DEFAULT_TAX_SERVICE', 'ON_DEMAND_PACKAGING']).optional(),
    isQuickAccess: z.boolean().optional(),
  })
  .passthrough();

const updateFeesSchema = z.object({
  feesConfig: z.array(feeItemSchema),
  supervisorPin: z.string().optional(),
});

const operatingHoursConfigSchema = z.object({
  enabled: z.boolean().default(true),
  openTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Format jam buka harus HH:mm').default('08:00'),
  closeTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Format jam tutup harus HH:mm').default('21:00'),
  closedDays: z.array(z.number().int().min(0).max(6)).default([]),
});

const createOutletSchema = z.object({
  name: z.string().min(2, 'Nama toko / outlet minimal 2 karakter'),
  address: z.string().optional(),
  phone: z.string().optional(),
  isWarehouse: z.boolean().optional(),
  warehouseId: z.string().uuid().nullable().optional(),
  feesConfig: z.array(feeItemSchema).optional(),
  industries: z.array(z.string()).optional(),
  businessId: z.string().uuid().optional().nullable(),
  operatingHoursConfig: operatingHoursConfigSchema.optional().nullable(),
});

const updateOutletSchema = z.object({
  name: z.string().min(2, 'Nama toko / outlet minimal 2 karakter').optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  isWarehouse: z.boolean().optional(),
  warehouseId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional(),
  googleReviewUrl: z.string().optional().nullable(),
  industries: z.array(z.string()).optional(),
  businessId: z.string().uuid().optional().nullable(),
  operatingHoursConfig: operatingHoursConfigSchema.optional().nullable(),
  receiptConfig: z.object({
    paperSize: z.enum(['58mm', '80mm']).default('58mm'),
    footerText: z.string().optional(),
    showQueueNumber: z.boolean().optional(),
    showWatermark: z.boolean().optional(),
    whatsappConfig: z.object({
      enabled: z.boolean().optional(),
      autoSendOnCheckout: z.boolean().optional(),
      usePlatformGateway: z.boolean().optional(),
      apiKey: z.string().optional(),
      senderNumber: z.string().optional(),
      customFooter: z.string().optional(),
    }).passthrough().optional(),
  }).passthrough().optional(),
  loyaltyConfig: z.object({
    isActive: z.boolean().default(false),
    pointsPerSpend: z.number().int().min(1).default(10000),
    pointValueIdr: z.number().int().min(1).default(100),
    minPointsToRedeem: z.number().int().min(1).default(10),
  }).optional(),
});

interface CachedOutlets {
  data: any[];
  expiresAt: number;
}

const OUTLETS_CACHE_TTL_MS = 60 * 1000; // 60 detik
const OUTLETS_CACHE_MAX_ENTRIES = 500;
const outletsCache = new Map<string, CachedOutlets>();

/**
 * Invalidate in-memory outlets cache for a specific tenant, or all tenants if tenantId is omitted.
 */
export const invalidateOutletsCache = (tenantId?: string): void => {
  if (tenantId) {
    outletsCache.delete(tenantId);
  } else {
    outletsCache.clear();
  }
};

/**
 * Controller: Ambil Seluruh Cabang Toko (Tenant Outlets)
 * @route GET /api/outlets
 */
export const getOutlets = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.tenantId;
    if (!tenantId) {
      return res.status(400).json({ status: 'error', message: 'Tenant ID tidak ditemukan' });
    }

    const { businessId } = req.query;
    const now = Date.now();
    const cached = outletsCache.get(tenantId);
    let allOutlets: any[];

    if (cached && cached.expiresAt > now) {
      allOutlets = cached.data;
    } else {
      allOutlets = await prisma.outlet.findMany({
        where: { tenantId },
        include: {
          _count: {
            select: {
              users: true,
              orders: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      });

      if (outletsCache.size >= OUTLETS_CACHE_MAX_ENTRIES) {
        const oldestKey = outletsCache.keys().next().value;
        if (oldestKey) outletsCache.delete(oldestKey);
      }
      outletsCache.set(tenantId, {
        data: allOutlets,
        expiresAt: now + OUTLETS_CACHE_TTL_MS,
      });
    }

    const data = businessId
      ? allOutlets.filter((o: any) => o.businessId === businessId)
      : allOutlets;

    return res.status(200).json({
      status: 'success',
      data,
    });
  } catch (error) {
    console.error('Error saat mengambil daftar outlet:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal memuat daftar outlet' });
  }
};

/**
 * Controller: Detail Cabang Spesifik
 * @route GET /api/outlets/:id
 */
export const getOutletById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId || req.tenantId;
    if (!tenantId) {
      return res.status(401).json({ status: 'error', message: 'Tenant ID tidak ditemukan' });
    }

    const outlet = await prisma.outlet.findFirst({
      where: { id, tenantId },
      include: {
        users: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
          },
        },
      },
    });

    if (!outlet) {
      return res.status(404).json({ status: 'error', message: 'Outlet tidak ditemukan' });
    }

    return res.status(200).json({
      status: 'success',
      data: outlet,
    });
  } catch (error) {
    console.error('Error saat mengambil detail outlet:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal memuat detail outlet' });
  }
};

/**
 * Controller: Buat Cabang Baru (Owner Only - Berdasarkan Kuota Paket)
 * @route POST /api/outlets
 */
export const createOutlet = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.tenantId;
    const userRole = req.user?.role;

    if (!tenantId) {
      return res.status(400).json({ status: 'error', message: 'Tenant ID tidak ditemukan' });
    }

    if (userRole !== Role.ADMIN && userRole !== Role.OWNER) {
      return res.status(403).json({
        status: 'error',
        message: 'Hanya pemilik usaha (Owner / Admin) yang dapat menambah toko / outlet baru',
      });
    }

    const parseResult = createOutletSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        status: 'error',
        message: 'Data toko / outlet tidak valid',
        errors: parseResult.error.flatten().fieldErrors,
      });
    }

    const { name, address, phone, isWarehouse, warehouseId, feesConfig, industries, businessId, operatingHoursConfig } = parseResult.data;

    if (operatingHoursConfig && operatingHoursConfig.enabled && operatingHoursConfig.closeTime <= operatingHoursConfig.openTime) {
      return res.status(400).json({
        status: 'error',
        message: 'Jam tutup operasional harus lebih besar dari jam buka.',
      });
    }

    // Guardrail: Validasi businessId jika dikirimkan, atau auto-tautkan ke bisnis tunggal tenant
    let targetBusiness: any = null;
    let effectiveBusinessId: string | null = businessId || null;
    if (effectiveBusinessId) {
      targetBusiness = await prisma.business.findFirst({
        where: { id: effectiveBusinessId, tenantId },
      });
      if (!targetBusiness) {
        return res.status(400).json({
          status: 'error',
          message: 'Bisnis yang dipilih tidak valid atau tidak ditemukan.',
        });
      }
    } else {
      const tenantBusinesses = await prisma.business.findMany({
        where: { tenantId },
        take: 2,
      });
      if (tenantBusinesses.length === 1) {
        targetBusiness = tenantBusinesses[0];
        effectiveBusinessId = targetBusiness.id;
      }
    }

    let effectiveIndustries = industries;
    if ((!effectiveIndustries || effectiveIndustries.length === 0) && targetBusiness) {
      if (targetBusiness.vertical === 'LAUNDRY') {
        effectiveIndustries = ['LAUNDRY'];
      } else if (targetBusiness.vertical === 'FNB') {
        effectiveIndustries = ['FOOD_AND_BEVERAGE'];
      } else {
        effectiveIndustries = ['RETAIL'];
      }
    }

    // Guardrail: Jika outlet adalah gudang, tidak boleh memiliki warehouseId
    const effectiveWarehouseId = isWarehouse ? null : warehouseId;

    // Guardrail: Validasi bahwa warehouseId merujuk ke Gudang Aktif milik tenant yang sama
    if (effectiveWarehouseId) {
      const targetWarehouse = await prisma.outlet.findFirst({
        where: { id: effectiveWarehouseId, tenantId, isWarehouse: true, isActive: true },
      });
      if (!targetWarehouse) {
        return res.status(400).json({
          status: 'error',
          message: 'Gudang sumber pasokan yang dipilih tidak valid atau bukan merupakan gudang aktif.',
        });
      }
    }

    // Cek kuota outlet dari langganan aktif
    let maxOutlets = 100;
    let planName = 'Aktif';
    try {
      const activeSubs = await prisma.$queryRawUnsafe<any[]>(
        `SELECT sp.max_outlets, sp.name as plan_name 
         FROM tenant_subscriptions ts 
         JOIN subscription_plans sp ON ts.plan_id = sp.id 
         WHERE ts.tenant_id = $1 AND ts.is_active = true 
         ORDER BY ts.created_at DESC LIMIT 1`,
        tenantId
      );
      if (activeSubs.length > 0) {
        maxOutlets = activeSubs[0].max_outlets ?? 100;
        planName = activeSubs[0].plan_name ?? 'Aktif';
      }
    } catch {
      maxOutlets = 100;
    }

    const currentOutletCount = await prisma.outlet.count({ where: { tenantId } });

    if (currentOutletCount >= maxOutlets) {
      return res.status(403).json({
        status: 'error',
        message: `Batas toko / outlet untuk paket ${planName} telah tercapai (Maksimal ${maxOutlets} toko / outlet). Silakan upgrade paket untuk menambah toko / outlet.`,
      });
    }

    // Default Fees Config sesuai vertikal bisnis (Retail/Laundry tidak mewarisi biaya DINE_IN/TAKEAWAY F&B)
    const detectedVertical = resolveOutletVertical({
      name,
      industries: effectiveIndustries,
      business: targetBusiness ? { vertical: targetBusiness.vertical } : null,
    });
    const defaultFees = feesConfig || getDefaultFeesByVertical(detectedVertical);

    const newOutlet = await prisma.$transaction(async (tx) => {
      const dwResult = await locationDualWriteService.createOutlet(
        {
          name,
          address: address || undefined,
          phone: phone || undefined,
          isWarehouse: isWarehouse ?? false,
          feesConfig: defaultFees,
        },
        { tx, tenantId, actorUserId: req.user?.id }
      );

      const outlet = dwResult.legacyData;

      if (effectiveWarehouseId) {
        await tx.outlet.update({
          where: { id: outlet.id },
          data: { warehouseId: effectiveWarehouseId },
        });
        outlet.warehouseId = effectiveWarehouseId;
      }

      if (effectiveBusinessId || effectiveIndustries || operatingHoursConfig !== undefined) {
        await tx.outlet.update({
          where: { id: outlet.id },
          data: {
            ...(effectiveBusinessId && { businessId: effectiveBusinessId }),
            ...(effectiveIndustries && { industries: effectiveIndustries }),
            ...(operatingHoursConfig !== undefined && { operatingHoursConfig: operatingHoursConfig as any }),
          },
        });
        if (effectiveBusinessId) outlet.businessId = effectiveBusinessId;
        if (effectiveIndustries) outlet.industries = effectiveIndustries;
        if (operatingHoursConfig !== undefined) outlet.operatingHoursConfig = operatingHoursConfig;
      }

      // Duplikasi master produk ke OutletProduct cabang baru (stok awal 0)
      // serta sinkronisasi inventory_balances (0) di default storage location
      const tenantProducts = await tx.$queryRawUnsafe<any[]>(
        `SELECT p.id, ii.id as "inventoryItemId"
         FROM "products" p
         LEFT JOIN "product_variants" pv ON pv.product_id = p.id AND pv.tenant_id = $1
         LEFT JOIN "inventory_items" ii ON ii.id = pv.inventory_item_id AND ii.tenant_id = $1
         WHERE p.tenant_id = $1 AND p.is_active = true;`,
        tenantId
      );

      const slRows = await tx.$queryRawUnsafe<any[]>(
        `SELECT id FROM "storage_locations" WHERE outlet_id = $1 AND is_default = true LIMIT 1;`,
        outlet.id
      );
      const defaultStorageLocId = slRows[0]?.id;

      for (const p of tenantProducts) {

        if (defaultStorageLocId && p.inventoryItemId) {
          const balanceId = locationDualWriteService.generateDeterministicUuid(
            `${p.inventoryItemId}:${defaultStorageLocId}:unbatched_balance`
          );
          await tx.$queryRawUnsafe(
            `INSERT INTO "inventory_balances" (
               id, tenant_id, inventory_item_id, storage_location_id, inventory_batch_id,
               quantity_on_hand, quantity_reserved, updated_at
             ) VALUES ($1, $2, $3, $4, null, 0, 0, CURRENT_TIMESTAMP)
             ON CONFLICT (id) DO NOTHING;`,
            balanceId,
            tenantId,
            p.inventoryItemId,
            defaultStorageLocId
          );
        }
      }

      return outlet;
    });

    invalidateOutletsCache(tenantId);
    clearLaundryOutletScopeCache(tenantId);

    return res.status(201).json({
      status: 'success',
      message: `Toko / Outlet "${newOutlet.name}" berhasil dibuat`,
      data: newOutlet,
    });
  } catch (error) {
    console.error('Error saat membuat toko / outlet baru:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal membuat toko / outlet baru' });
  }
};

/**
 * Controller: Perbarui Informasi Cabang
 * @route PUT /api/outlets/:id
 */
export const updateOutlet = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId || req.tenantId;
    if (!tenantId) {
      return res.status(401).json({ status: 'error', message: 'Tenant ID tidak ditemukan' });
    }

    const parseResult = updateOutletSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        status: 'error',
        message: 'Data update toko / outlet tidak valid',
        errors: parseResult.error.flatten().fieldErrors,
      });
    }

    const updateData = { ...parseResult.data };

    if (
      updateData.operatingHoursConfig &&
      updateData.operatingHoursConfig.enabled &&
      updateData.operatingHoursConfig.closeTime <= updateData.operatingHoursConfig.openTime
    ) {
      return res.status(400).json({
        status: 'error',
        message: 'Jam tutup operasional harus lebih besar dari jam buka.',
      });
    }

    // Konversi logo struk jika berupa Base64 Data URL menjadi URL media tersimpan
    if (updateData.receiptConfig && typeof updateData.receiptConfig === 'object') {
      const rc = updateData.receiptConfig as any;
      if (rc.logoUrl) {
        rc.logoUrl = await storageService.resolveDataUrlToStorage({
          input: rc.logoUrl,
          tenantId,
          module: 'outlets',
        });
      }
      if (rc.logo) {
        rc.logo = await storageService.resolveDataUrlToStorage({
          input: rc.logo,
          tenantId,
          module: 'outlets',
        });
      }
    }

    // Validasi kepemilikan tenant
    const existingOutlet = await prisma.outlet.findFirst({
      where: { id, tenantId },
    });
    if (!existingOutlet) {
      return res.status(404).json({
        status: 'error',
        message: 'Toko / outlet tidak ditemukan atau Anda tidak memiliki akses.',
      });
    }

    // Guardrail: Mencegah self-referencing (toko menunjuk dirinya sendiri sebagai gudang)
    if (updateData.warehouseId && updateData.warehouseId === id) {
      return res.status(400).json({
        status: 'error',
        message: 'Toko / outlet tidak dapat menunjuk dirinya sendiri sebagai gudang sumber pasokan.',
      });
    }

    // Guardrail: Jika tipe diubah menjadi gudang, tidak boleh memiliki warehouseId
    if (updateData.isWarehouse) {
      updateData.warehouseId = null;
    } else if (updateData.warehouseId) {
      // Guardrail: Validasi target warehouseId
      const targetWarehouse = await prisma.outlet.findFirst({
        where: { id: updateData.warehouseId, tenantId, isWarehouse: true, isActive: true },
      });
      if (!targetWarehouse) {
        return res.status(400).json({
          status: 'error',
          message: 'Gudang sumber pasokan yang dipilih tidak valid atau bukan merupakan gudang aktif.',
        });
      }
    }

    // Guardrail: Cegah menonaktifkan gudang jika masih ada transfer IN_TRANSIT atau toko aktif yang terhubung
    if (existingOutlet.isWarehouse && updateData.isActive === false) {
      const [inTransitCount, linkedActiveStores] = await Promise.all([
        prisma.stockTransfer.count({
          where: {
            tenantId,
            status: 'IN_TRANSIT',
            OR: [{ sourceOutletId: id }, { targetOutletId: id }],
          },
        }),
        prisma.outlet.count({
          where: {
            tenantId,
            warehouseId: id,
            isActive: true,
          },
        }),
      ]);

      if (inTransitCount > 0) {
        return res.status(400).json({
          status: 'error',
          message: `Gudang tidak dapat dinonaktifkan karena masih ada ${inTransitCount} transfer stok berstatus Dalam Perjalanan (IN_TRANSIT). Selesaikan atau batalkan transfer tersebut terlebih dahulu.`,
        });
      }

      if (linkedActiveStores > 0) {
        return res.status(400).json({
          status: 'error',
          message: `Gudang tidak dapat dinonaktifkan karena masih menyuplai ${linkedActiveStores} toko/outlet aktif. Lepaskan atau pindahkan relasi gudang sumber pasokan pada toko terkait terlebih dahulu.`,
        });
      }
    }

    // Guardrail: Validasi businessId jika dikirimkan
    if (updateData.businessId) {
      const targetBusiness = await prisma.business.findFirst({
        where: { id: updateData.businessId, tenantId },
      });
      if (!targetBusiness) {
        return res.status(400).json({
          status: 'error',
          message: 'Bisnis yang dipilih tidak valid atau tidak ditemukan.',
        });
      }
    }

    const updated = await prisma.outlet.update({
      where: { id },
      data: updateData as any,
    });

    invalidateOutletsCache(tenantId);
    clearLaundryOutletScopeCache(tenantId);

    return res.status(200).json({
      status: 'success',
      message: 'Informasi toko / outlet berhasil diperbarui',
      data: updated,
    });
  } catch (error) {
    console.error('Error saat memperbarui outlet:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal memperbarui outlet' });
  }
};

/**
 * Controller: Perbarui Konfigurasi Biaya Dinamis & Pajak (Bisa di-toggle oleh SPV / Admin)
 * @route PUT /api/outlets/:id/fees
 */
export const updateOutletFees = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId || req.tenantId;
    const userRole = req.user?.role;

    // Hanya OWNER, ADMIN atau SUPERVISOR yang diizinkan mengubah biaya langsung,
    // Kasir wajib menyertakan PIN Supervisor
    if (userRole !== Role.OWNER && userRole !== Role.ADMIN && userRole !== Role.SUPERVISOR) {
      if (!req.body.supervisorPin) {
        return res.status(403).json({
          status: 'error',
          message: 'Hanya Supervisor atau Owner yang memiliki hak akses mengelola biaya toko, atau masukkan PIN Supervisor yang valid',
        });
      }
    }

    const parseResult = updateFeesSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        status: 'error',
        message: 'Format data biaya tidak valid',
        errors: parseResult.error.flatten().fieldErrors,
      });
    }

    const { feesConfig, supervisorPin } = parseResult.data;

    // Jika diakses oleh kasir yang meminta otorisasi PIN Supervisor atau jika PIN disertakan
    if (supervisorPin) {
      const spvCandidates = await prisma.user.findMany({
        where: {
          tenantId: tenantId || undefined,
          role: { in: [Role.SUPERVISOR, Role.ADMIN, Role.OWNER] },
          isActive: true,
        },
        select: { id: true, pinHash: true, passwordHash: true },
      });

      let spvValid = false;
      for (const spv of spvCandidates) {
        if (spv.pinHash && (await bcrypt.compare(supervisorPin, spv.pinHash))) {
          spvValid = true;
          break;
        }
        if (spv.passwordHash && (await bcrypt.compare(supervisorPin, spv.passwordHash))) {
          spvValid = true;
          break;
        }
      }

      if (!spvValid) {
        return res.status(403).json({
          status: 'error',
          code: 'INVALID_SUPERVISOR_PIN',
          message: 'PIN Supervisor atau Owner tidak valid atau akun dinonaktifkan',
        });
      }
    }

    if (tenantId) {
      await prisma.$executeRawUnsafe(
        `UPDATE "outlets" SET fees_config = $1::jsonb, updated_at = NOW() WHERE id = $2 AND tenant_id = $3;`,
        JSON.stringify(feesConfig),
        id,
        tenantId
      );
    } else {
      await prisma.$executeRawUnsafe(
        `UPDATE "outlets" SET fees_config = $1::jsonb, updated_at = NOW() WHERE id = $2;`,
        JSON.stringify(feesConfig),
        id
      );
    }

    invalidateOutletsCache(tenantId);

    return res.status(200).json({
      status: 'success',
      message: 'Konfigurasi biaya & pajak berhasil diperbarui',
      data: feesConfig,
    });
  } catch (error) {
    console.error('Error saat memperbarui biaya outlet:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal memperbarui biaya outlet' });
  }
};

/**
 * Update Sales Channels Configuration (Kanal Penjualan & Mitra Online)
 * PUT /api/outlets/:id/channels
 */
export const updateOutletChannels = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userRole = req.user?.role;

    // Hanya OWNER, ADMIN atau SUPERVISOR yang diizinkan mengubah kanal penjualan
    if (userRole !== Role.OWNER && userRole !== Role.ADMIN && userRole !== Role.SUPERVISOR) {
      return res.status(403).json({
        status: 'error',
        message: 'Hanya Owner, Admin, atau Supervisor yang memiliki hak akses mengelola kanal penjualan',
      });
    }

    const { channelsConfig } = req.body;
    if (!Array.isArray(channelsConfig)) {
      return res.status(400).json({
        status: 'error',
        message: 'Format channelsConfig harus berupa array',
      });
    }

    await prisma.$executeRawUnsafe(
      `UPDATE "outlets" SET channels_config = $1::jsonb, updated_at = NOW() WHERE id = $2;`,
      JSON.stringify(channelsConfig),
      id
    );

    const tenantId = req.user?.tenantId || req.tenantId;
    invalidateOutletsCache(tenantId);

    return res.status(200).json({
      status: 'success',
      message: 'Konfigurasi kanal penjualan berhasil diperbarui',
      data: channelsConfig,
    });
  } catch (error) {
    console.error('Error saat memperbarui kanal outlet:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal memperbarui kanal penjualan' });
  }
};

/**
 * Update Payment Configuration (QRIS Statis, dsb)
 * PUT /api/outlets/:id/payment-config
 */
export const updateOutletPaymentConfig = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userRole = req.user?.role;
    const tenantId = req.user?.tenantId || req.tenantId;

    if (!tenantId) {
      return res.status(401).json({
        status: 'error',
        message: 'Tenant ID tidak ditemukan pada sesi autentikasi',
      });
    }

    if (userRole !== Role.OWNER && userRole !== Role.ADMIN && userRole !== Role.SUPERVISOR) {
      return res.status(403).json({
        status: 'error',
        message: 'Hanya Owner, Admin, atau Supervisor yang memiliki hak akses mengelola pengaturan pembayaran',
      });
    }

    const { paymentConfig } = req.body;
    if (!paymentConfig || typeof paymentConfig !== 'object' || Array.isArray(paymentConfig)) {
      return res.status(400).json({
        status: 'error',
        message: 'Format paymentConfig tidak valid',
      });
    }

    const existingOutlet = await prisma.outlet.findFirst({
      where: { id, tenantId },
      select: { id: true, paymentConfig: true },
    });

    if (!existingOutlet) {
      return res.status(404).json({
        status: 'error',
        message: 'Toko / Outlet tidak ditemukan pada tenant ini',
      });
    }

    const prevConfig =
      existingOutlet.paymentConfig && typeof existingOutlet.paymentConfig === 'object'
        ? (existingOutlet.paymentConfig as Record<string, any>)
        : {};

    const nextPaymentConfig: Record<string, any> = {
      ...prevConfig,
      ...paymentConfig,
    };

    // Validasi dan sanitasi konfigurasi Transfer Bank (Rekening per Toko/Outlet)
    if (paymentConfig.bankTransfer !== undefined && paymentConfig.bankTransfer !== null) {
      if (typeof paymentConfig.bankTransfer !== 'object' || Array.isArray(paymentConfig.bankTransfer)) {
        return res.status(400).json({
          status: 'error',
          message: 'Format konfigurasi Transfer Bank tidak valid',
        });
      }

      const rawBt = paymentConfig.bankTransfer;
      const rawAccounts = Array.isArray(rawBt.accounts) ? rawBt.accounts : [];
      const seenIds = new Set<string>();
      const sanitizedAccounts: Array<{
        id: string;
        bankName: string;
        accountNumber: string;
        accountHolder: string;
        isActive: boolean;
        isDefault: boolean;
        notes?: string;
      }> = [];

      for (let i = 0; i < rawAccounts.length; i++) {
        const acc = rawAccounts[i];
        if (!acc || typeof acc !== 'object') {
          return res.status(400).json({
            status: 'error',
            message: `Format data rekening transfer ke-${i + 1} tidak valid`,
          });
        }

        const bankName = typeof acc.bankName === 'string' ? acc.bankName.trim() : '';
        const accountNumber = typeof acc.accountNumber === 'string' ? acc.accountNumber.trim() : '';
        const accountHolder = typeof acc.accountHolder === 'string' ? acc.accountHolder.trim() : '';
        const notes = typeof acc.notes === 'string' && acc.notes.trim() ? acc.notes.trim() : undefined;

        if (!bankName || !accountNumber || !accountHolder) {
          return res.status(400).json({
            status: 'error',
            message: `Rekening transfer ke-${i + 1}: Nama Bank, Nomor Rekening, dan Nama Pemilik wajib diisi`,
          });
        }

        let accId = typeof acc.id === 'string' && acc.id.trim() ? acc.id.trim() : randomUUID();
        while (seenIds.has(accId)) {
          accId = randomUUID();
        }
        seenIds.add(accId);

        const accIsActive = acc.isActive !== false;
        sanitizedAccounts.push({
          id: accId,
          bankName,
          accountNumber,
          accountHolder,
          isActive: accIsActive,
          isDefault: Boolean(acc.isDefault) && accIsActive,
          ...(notes ? { notes } : {}),
        });
      }

      // Pastikan maksimal 1 rekening default yang aktif; jika ada rekening aktif namun belum ada default, pilih yang pertama
      let hasDefault = false;
      for (const acc of sanitizedAccounts) {
        if (acc.isDefault && acc.isActive && !hasDefault) {
          hasDefault = true;
        } else {
          acc.isDefault = false;
        }
      }
      if (!hasDefault) {
        const firstActive = sanitizedAccounts.find((a) => a.isActive);
        if (firstActive) {
          firstActive.isDefault = true;
        }
      }

      nextPaymentConfig.bankTransfer = {
        isActive: Boolean(rawBt.isActive),
        requireReferenceNumber: Boolean(rawBt.requireReferenceNumber),
        accounts: sanitizedAccounts,
      };
    }

    // Konversi gambar QRIS jika berupa Base64 Data URL menjadi URL media tersimpan
    if (nextPaymentConfig.qrisImageUrl) {
      nextPaymentConfig.qrisImageUrl = await storageService.resolveDataUrlToStorage({
        input: nextPaymentConfig.qrisImageUrl,
        tenantId,
        module: 'outlets',
      });
    }
    if (nextPaymentConfig.qrisImage) {
      nextPaymentConfig.qrisImage = await storageService.resolveDataUrlToStorage({
        input: nextPaymentConfig.qrisImage,
        tenantId,
        module: 'outlets',
      });
    }
    if (nextPaymentConfig.qris && typeof nextPaymentConfig.qris === 'object') {
      if (nextPaymentConfig.qris.imageUrl) {
        nextPaymentConfig.qris.imageUrl = await storageService.resolveDataUrlToStorage({
          input: nextPaymentConfig.qris.imageUrl,
          tenantId,
          module: 'outlets',
        });
      }
      if (nextPaymentConfig.qris.qrisImage) {
        nextPaymentConfig.qris.qrisImage = await storageService.resolveDataUrlToStorage({
          input: nextPaymentConfig.qris.qrisImage,
          tenantId,
          module: 'outlets',
        });
      }
    }

    await prisma.$executeRawUnsafe(
      `UPDATE "outlets" SET payment_config = $1::jsonb, updated_at = NOW() WHERE id = $2 AND tenant_id = $3;`,
      JSON.stringify(nextPaymentConfig),
      id,
      tenantId
    );

    invalidateOutletsCache(tenantId);

    return res.status(200).json({
      status: 'success',
      message: 'Pengaturan pembayaran berhasil diperbarui',
      data: nextPaymentConfig,
    });
  } catch (error) {
    console.error('Error saat memperbarui pengaturan pembayaran outlet:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal memperbarui pengaturan pembayaran' });
  }
};

