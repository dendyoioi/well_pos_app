import bcrypt from 'bcryptjs';
import {
  PrismaClient,
  BusinessVertical,
  BusinessVerticalMode,
  TenantStatus,
  Role,
  StorageLocationType,
  ProductType,
  OrderStatus,
  PaymentStatus,
  PaymentMethod,
  PaymentTxStatus,
  ShiftStatus,
  StockMovementType,
  CustomerTier,
  CustomerDebtStatus,
} from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🚀 Menyiapkan Akun & Data Demo: Toko Retail Perlengkapan Laundry...');

  const slug = 'laundry-mart-nusantara';
  const passwordHash = await bcrypt.hash('Password123!', 10);
  const ownerPinHash = await bcrypt.hash('123456', 10);
  const ownerVoidPinHash = await bcrypt.hash('999999', 10);
  const cashierPinHash = await bcrypt.hash('112233', 10);
  const warehousePinHash = await bcrypt.hash('223344', 10);
  const spvPinHash = await bcrypt.hash('334455', 10);
  const spvVoidPinHash = await bcrypt.hash('654321', 10);

  // 1. Tenant
  let tenant = await prisma.tenant.findUnique({ where: { slug } });
  if (tenant) {
    console.log('ℹ️  Tenant demo sudah ada. Memperbarui / melengkapi data...');
  } else {
    tenant = await prisma.tenant.create({
      data: {
        name: 'Laundry Mart Nusantara',
        slug,
        businessVertical: BusinessVertical.RETAIL,
        businessType: 'Retail',
        phone: '+6281299008811',
        status: TenantStatus.ACTIVE,
        allowNegativeStock: false,
        enableBatchTracking: true,
        enableRecipeTracking: false,
      },
    });
  }

  // 2. Active PRO Subscription + Token Balance (1.000 token)
  const plan =
    (await prisma.subscriptionPlan.findFirst({ where: { code: { in: ['PRO', 'ENTERPRISE'] } } })) ||
    (await prisma.subscriptionPlan.findFirst());
  if (plan) {
    const existingSub = await prisma.tenantSubscription.findFirst({
      where: { tenantId: tenant.id, isActive: true },
    });
    if (!existingSub) {
      await prisma.tenantSubscription.create({
        data: {
          tenantId: tenant.id,
          planId: plan.id,
          isActive: true,
          expiresAt: new Date(Date.now() + 180 * 86400000),
        },
      });
    }
    const paidInvCount = await prisma.saaSInvoice.count({
      where: { tenantId: tenant.id, status: 'PAID' },
    });
    if (paidInvCount === 0) {
      await prisma.saaSInvoice.create({
        data: {
          invoiceNumber: `INV-DEMO-RTL-${Date.now()}`,
          tenantId: tenant.id,
          planId: plan.id,
          amount: 199000,
          tokenAmount: 1000,
          status: 'PAID',
          dueDate: new Date(),
          paidAt: new Date(),
        },
      });
    }
  }

  // 3. Business Entity (RETAIL)
  let business = await prisma.business.findUnique({
    where: { tenantId_slug: { tenantId: tenant.id, slug: 'laundry-mart-nusantara' } },
  });
  if (!business) {
    business = await prisma.business.create({
      data: {
        tenantId: tenant.id,
        name: 'Laundry Mart Nusantara',
        slug: 'laundry-mart-nusantara',
        vertical: BusinessVerticalMode.RETAIL,
        subCategory: 'Toko Perlengkapan & Kimia Laundry',
        isActive: true,
      },
    });
  }

  // 4. Outlets (1 Toko Utama + 1 Gudang Pusat)
  const retailDefaultFees = [
    {
      id: 'fee_tax',
      name: 'PPN (Pajak Pertambahan Nilai)',
      type: 'PERCENTAGE',
      rate: 11,
      channelScope: 'ALL',
      isActive: false,
    },
  ];

  let mainOutlet = await prisma.outlet.findFirst({
    where: { tenantId: tenant.id, code: 'RTL-PUSAT' },
  });
  if (!mainOutlet) {
    mainOutlet = await prisma.outlet.create({
      data: {
        tenantId: tenant.id,
        businessId: business.id,
        code: 'RTL-PUSAT',
        name: 'Toko Perlengkapan Laundry Pusat',
        merchantName: 'Laundry Mart Nusantara',
        address: 'Jl. Fatmawati Raya No. 88, Jakarta Selatan',
        phone: '+6281299008811',
        industries: ['RETAIL'],
        isWarehouse: false,
        isWorkshop: false,
        feesConfig: retailDefaultFees,
        receiptConfig: {
          paperSize: '58mm',
          footerText: 'Barang yang sudah dibeli dapat diretur maks. 3 hari dengan nota & segel utuh.',
          showWatermark: false,
        },
        isActive: true,
      },
    });
  }

  let warehouseOutlet = await prisma.outlet.findFirst({
    where: { tenantId: tenant.id, code: 'GDG-PUSAT' },
  });
  if (!warehouseOutlet) {
    warehouseOutlet = await prisma.outlet.create({
      data: {
        tenantId: tenant.id,
        businessId: business.id,
        code: 'GDG-PUSAT',
        name: 'Gudang Pusat Perlengkapan Laundry',
        merchantName: 'Laundry Mart Nusantara',
        address: 'Pergudangan Bizhub Blok C-12, Tangerang Selatan',
        phone: '+6281299008822',
        industries: ['RETAIL'],
        isWarehouse: true,
        isWorkshop: false,
        feesConfig: retailDefaultFees,
        isActive: true,
      },
    });
    await prisma.outlet.update({
      where: { id: mainOutlet.id },
      data: { warehouseId: warehouseOutlet.id },
    });
  }

  // Storage Locations
  let mainLoc = await prisma.storageLocation.findFirst({
    where: { tenantId: tenant.id, outletId: mainOutlet.id, isDefault: true },
  });
  if (!mainLoc) {
    mainLoc = await prisma.storageLocation.create({
      data: {
        tenantId: tenant.id,
        outletId: mainOutlet.id,
        name: 'Rak Pajangan Utama',
        type: StorageLocationType.STOREFRONT,
        isDefault: true,
        isActive: true,
      },
    });
  }

  let whLoc = await prisma.storageLocation.findFirst({
    where: { tenantId: tenant.id, outletId: warehouseOutlet.id, isDefault: true },
  });
  if (!whLoc) {
    whLoc = await prisma.storageLocation.create({
      data: {
        tenantId: tenant.id,
        outletId: warehouseOutlet.id,
        name: 'Gudang Utama',
        type: StorageLocationType.WAREHOUSE,
        isDefault: true,
        isActive: true,
      },
    });
  }

  // 5. Users (Owner, Supervisor, Cashier, Warehouse — zero KITCHEN/WAITER)
  const upsertUser = async (data: {
    email: string;
    userCode: string;
    name: string;
    firstName: string;
    lastName: string;
    phone: string;
    role: Role;
    outletId: string | null;
    pinHash: string;
    voidPinHash?: string;
    canCashOut?: boolean;
  }) => {
    const existing = await prisma.user.findFirst({
      where: { tenantId: tenant.id, email: data.email },
    });
    if (existing) return existing;
    return prisma.user.create({
      data: {
        tenantId: tenant.id,
        outletId: data.outletId,
        userCode: data.userCode,
        name: data.name,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone,
        passwordHash,
        pinHash: data.pinHash,
        voidPinHash: data.voidPinHash || null,
        role: data.role,
        canCashOut: data.canCashOut ?? false,
        isActive: true,
      },
    });
  };

  const ownerUser = await upsertUser({
    email: 'demo.retail@wellpos.id',
    userCode: 'OWN001',
    name: 'Budi Santoso (Owner)',
    firstName: 'Budi',
    lastName: 'Santoso',
    phone: '+6281299008811',
    role: Role.OWNER,
    outletId: null,
    pinHash: ownerPinHash,
    voidPinHash: ownerVoidPinHash,
    canCashOut: true,
  });

  const spvUser = await upsertUser({
    email: 'spv.retail@wellpos.id',
    userCode: 'SPV001',
    name: 'Dewi Lestari (Supervisor)',
    firstName: 'Dewi',
    lastName: 'Lestari',
    phone: '+6281299008833',
    role: Role.SUPERVISOR,
    outletId: mainOutlet.id,
    pinHash: spvPinHash,
    voidPinHash: spvVoidPinHash,
    canCashOut: true,
  });

  const cashierUser = await upsertUser({
    email: 'kasir.retail@wellpos.id',
    userCode: 'KSR001',
    name: 'Rina Kasir Toko',
    firstName: 'Rina',
    lastName: 'Wijaya',
    phone: '+6281299008844',
    role: Role.CASHIER,
    outletId: mainOutlet.id,
    pinHash: cashierPinHash,
    canCashOut: true,
  });

  await upsertUser({
    email: 'gudang.retail@wellpos.id',
    userCode: 'GDG001',
    name: 'Agus Staf Gudang',
    firstName: 'Agus',
    lastName: 'Pratama',
    phone: '+6281299008855',
    role: Role.WAREHOUSE,
    outletId: warehouseOutlet.id,
    pinHash: warehousePinHash,
  });

  // 6. Categories
  const categoryNames = [
    { name: 'Deterjen & Kimia Cuci', slug: 'deterjen-kimia-cuci' },
    { name: 'Parfum & Pelembut', slug: 'parfum-pelembut' },
    { name: 'Kemasan & Hanger', slug: 'kemasan-hanger' },
    { name: 'Peralatan & Mesin', slug: 'peralatan-mesin' },
    { name: 'Paket Bundling Usaha', slug: 'paket-bundling-usaha' },
  ];
  const catMap = new Map<string, string>();
  for (const c of categoryNames) {
    let cat = await prisma.category.findFirst({ where: { tenantId: tenant.id, name: c.name } });
    if (!cat) {
      cat = await prisma.category.create({
        data: { tenantId: tenant.id, name: c.name, slug: c.slug, isActive: true },
      });
    }
    catMap.set(c.name, cat.id);
  }

  // 7. Suppliers
  const suppliersSeed = [
    {
      code: 'SUP-KIM01',
      name: 'PT Kimia Bersih Nusantara',
      contactName: 'Hendra Gunawan',
      phone: '+6281188776655',
      email: 'sales@kimiabersih.co.id',
      address: 'Kawasan Industri Jababeka II, Cikarang',
      paymentTermsDays: 14,
    },
    {
      code: 'SUP-KMS02',
      name: 'CV Plastik & Kemasan Jaya',
      contactName: 'Siti Rahma',
      phone: '+6281188776699',
      email: 'order@plastikkemasan.id',
      address: 'Jl. Daan Mogot KM 14, Jakarta Barat',
      paymentTermsDays: 7,
    },
  ];
  for (const s of suppliersSeed) {
    const exists = await prisma.supplier.findUnique({
      where: { tenantId_code: { tenantId: tenant.id, code: s.code } },
    });
    if (!exists) {
      await prisma.supplier.create({ data: { tenantId: tenant.id, ...s } });
    }
  }

  // 8. Customers (B2B Pemilik Usaha Laundry)
  const customersSeed = [
    { code: 'CUST-001', name: 'Laundry Kilat Kemang', phone: '+6281311002201', address: 'Jl. Kemang Raya No. 12', tier: CustomerTier.GOLD, loyaltyPoints: 320 },
    { code: 'CUST-002', name: 'Clean & Fresh Bintaro', phone: '+6281311002202', address: 'Bintaro Sektor 9 Blok B', tier: CustomerTier.SILVER, loyaltyPoints: 145 },
    { code: 'CUST-003', name: 'Ibu Ratna (Ceria Laundry)', phone: '+6281311002203', address: 'Jl. Cipete Raya No. 45', tier: CustomerTier.BRONZE, loyaltyPoints: 50 },
    { code: 'CUST-004', name: 'Bapak Hendra (Express Wash)', phone: '+6281311002204', address: 'Jl. Radio Dalam No. 7', tier: CustomerTier.PLATINUM, loyaltyPoints: 780 },
  ];
  const customerList: any[] = [];
  for (const c of customersSeed) {
    let cust = await prisma.customer.findUnique({
      where: { tenantId_phone: { tenantId: tenant.id, phone: c.phone } },
    });
    if (!cust) {
      cust = await prisma.customer.create({
        data: { tenantId: tenant.id, ...c },
      });
    }
    customerList.push(cust);
  }

  // 9. Products, Multi-Unit Variants, Price Tiers, Stock & Expiry Batches
  const productsSeed: Array<{
    name: string;
    category: string;
    sku: string;
    barcode: string;
    unit: string;
    cost: number;
    price: number;
    stockStore: number;
    stockWh: number;
    reorderPoint: number;
    isBatched?: boolean;
    expiringInDays?: number;
    extraVariants?: Array<{ name: string; sku: string; barcode: string; price: number; multiplier: number }>;
    priceTiers?: Array<{ minQuantity: number; tierPrice: number }>;
  }> = [
    {
      name: 'Deterjen Cair Konsentrat 1L',
      category: 'Deterjen & Kimia Cuci',
      sku: 'DTJ-1L',
      barcode: '8998001000011',
      unit: 'Botol',
      cost: 14500,
      price: 22000,
      stockStore: 85,
      stockWh: 240,
      reorderPoint: 20,
      extraVariants: [
        { name: 'Jerigen 5L', sku: 'DTJ-5L', barcode: '8998001000059', price: 98000, multiplier: 5 },
        { name: 'Karton 12 Botol', sku: 'DTJ-KRT12', barcode: '8998001000127', price: 235000, multiplier: 12 },
      ],
      priceTiers: [
        { minQuantity: 6, tierPrice: 20000 },
        { minQuantity: 12, tierPrice: 18500 },
      ],
    },
    {
      name: 'Parfum Laundry Grade A Sakura 1L',
      category: 'Parfum & Pelembut',
      sku: 'PRF-SKR-1L',
      barcode: '8998002000018',
      unit: 'Botol',
      cost: 21000,
      price: 34000,
      stockStore: 60,
      stockWh: 150,
      reorderPoint: 15,
      isBatched: true,
      expiringInDays: 18,
      extraVariants: [
        { name: 'Jerigen 5L', sku: 'PRF-SKR-5L', barcode: '8998002000056', price: 155000, multiplier: 5 },
      ],
      priceTiers: [
        { minQuantity: 5, tierPrice: 31000 },
        { minQuantity: 10, tierPrice: 28500 },
      ],
    },
    {
      name: 'Parfum Laundry Downy Mystique 1L',
      category: 'Parfum & Pelembut',
      sku: 'PRF-DWN-1L',
      barcode: '8998002000025',
      unit: 'Botol',
      cost: 22000,
      price: 35000,
      stockStore: 48,
      stockWh: 100,
      reorderPoint: 15,
      priceTiers: [
        { minQuantity: 5, tierPrice: 32000 },
      ],
    },
    {
      name: 'Softener Pelembut Pakaian Ultra 1L',
      category: 'Parfum & Pelembut',
      sku: 'SFT-ULT-1L',
      barcode: '8998002000032',
      unit: 'Botol',
      cost: 11500,
      price: 18500,
      stockStore: 54,
      stockWh: 120,
      reorderPoint: 12,
      isBatched: true,
      expiringInDays: 12,
      priceTiers: [
        { minQuantity: 6, tierPrice: 16500 },
      ],
    },
    {
      name: 'Oxy Bleach Penghilang Noda 1Kg',
      category: 'Deterjen & Kimia Cuci',
      sku: 'OXY-1KG',
      barcode: '8998001000080',
      unit: 'Pcs',
      cost: 26000,
      price: 39000,
      stockStore: 4, // Low stock!
      stockWh: 40,
      reorderPoint: 10,
    },
    {
      name: 'Alkali Booster Laundry 1L',
      category: 'Deterjen & Kimia Cuci',
      sku: 'ALK-1L',
      barcode: '8998001000097',
      unit: 'Botol',
      cost: 16000,
      price: 25000,
      stockStore: 32,
      stockWh: 80,
      reorderPoint: 10,
    },
    {
      name: 'Plastik Packing PP 40x60 (1 Kg)',
      category: 'Kemasan & Hanger',
      sku: 'PLS-4060',
      barcode: '8998003000015',
      unit: 'Pack',
      cost: 21000,
      price: 29000,
      stockStore: 90,
      stockWh: 300,
      reorderPoint: 20,
      extraVariants: [
        { name: 'Bal 25 Pack', sku: 'PLS-4060-BAL', barcode: '8998003000251', price: 660000, multiplier: 25 },
      ],
      priceTiers: [
        { minQuantity: 10, tierPrice: 26500 },
      ],
    },
    {
      name: 'Hanger Kawat Anti Karat (Isi 10)',
      category: 'Kemasan & Hanger',
      sku: 'HNG-KWT10',
      barcode: '8998004000012',
      unit: 'Pack',
      cost: 12000,
      price: 18000,
      stockStore: 70,
      stockWh: 200,
      reorderPoint: 15,
      extraVariants: [
        { name: 'Dus 20 Pack', sku: 'HNG-KWT-DUS', barcode: '8998004000203', price: 330000, multiplier: 20 },
      ],
    },
    {
      name: 'Pita Tagging Pakaian Anti Luntur',
      category: 'Kemasan & Hanger',
      sku: 'TAG-ROLL',
      barcode: '8998003000091',
      unit: 'Roll',
      cost: 15000,
      price: 24000,
      stockStore: 3, // Low stock!
      stockWh: 50,
      reorderPoint: 8,
    },
    {
      name: 'Lakban Bening Packing 48mm',
      category: 'Kemasan & Hanger',
      sku: 'LKB-48MM',
      barcode: '8998003000114',
      unit: 'Roll',
      cost: 8500,
      price: 13500,
      stockStore: 110,
      stockWh: 360,
      reorderPoint: 24,
      extraVariants: [
        { name: 'Slop 6 Roll', sku: 'LKB-48MM-SLP6', barcode: '8998003000602', price: 75000, multiplier: 6 },
      ],
    },
    {
      name: 'Timbangan Digital Gantung 50Kg',
      category: 'Peralatan & Mesin',
      sku: 'TMB-DIG50',
      barcode: '8998005000019',
      unit: 'Unit',
      cost: 65000,
      price: 115000,
      stockStore: 12,
      stockWh: 25,
      reorderPoint: 5,
    },
    {
      name: 'Setrika Uap Boiler 10L + Kepala Setrika',
      category: 'Peralatan & Mesin',
      sku: 'STR-BLR10L',
      barcode: '8998005000057',
      unit: 'Unit',
      cost: 1650000,
      price: 2350000,
      stockStore: 0, // Out of stock di Toko, tersedia di Gudang Pusat untuk demo Transfer!
      stockWh: 4,
      reorderPoint: 2,
    },
  ];

  const createdProducts = new Map<string, { product: any; baseVariant: any; extraVariants: any[] }>();

  for (const p of productsSeed) {
    let existingProd = await prisma.product.findFirst({
      where: { tenantId: tenant.id, sku: p.sku },
      include: { variants: { orderBy: [{ inventoryQuantityMultiplier: 'asc' }, { createdAt: 'asc' }] } },
    });

    if (!existingProd) {
      const invItem = await prisma.inventoryItem.create({
        data: {
          tenantId: tenant.id,
          itemCode: p.sku,
          name: p.name,
          canonicalUom: p.unit.toUpperCase(),
          reorderPoint: p.reorderPoint,
          averageCost: p.cost,
          isBatched: Boolean(p.isBatched),
          isActive: true,
        },
      });

      const created = await prisma.product.create({
        data: {
          tenantId: tenant.id,
          categoryId: catMap.get(p.category)!,
          name: p.name,
          sku: p.sku,
          unit: p.unit,
          type: ProductType.STANDARD,
          isActive: true,
        },
      });

      const baseVar = await prisma.productVariant.create({
        data: {
          tenantId: tenant.id,
          productId: created.id,
          inventoryItemId: invItem.id,
          sku: p.sku,
          barcode: p.barcode,
          name: p.unit,
          price: p.price,
          inventoryQuantityMultiplier: 1,
          isActive: true,
        },
      });

      const extras: any[] = [];
      if (p.extraVariants) {
        for (const ev of p.extraVariants) {
          const createdEv = await prisma.productVariant.create({
            data: {
              tenantId: tenant.id,
              productId: created.id,
              inventoryItemId: invItem.id,
              sku: ev.sku,
              barcode: ev.barcode,
              name: ev.name,
              price: ev.price,
              inventoryQuantityMultiplier: ev.multiplier,
              isActive: true,
            },
          });
          extras.push(createdEv);
        }
      }

      if (p.priceTiers) {
        for (const pt of p.priceTiers) {
          await prisma.productPriceTier.create({
            data: {
              tenantId: tenant.id,
              productId: created.id,
              variantId: baseVar.id,
              minQuantity: pt.minQuantity,
              tierPrice: pt.tierPrice,
            },
          });
        }
      }

      // Outlet availability
      await prisma.outletProduct.createMany({
        data: [
          { tenantId: tenant.id, outletId: mainOutlet.id, productId: created.id, isAvailable: true },
          { tenantId: tenant.id, outletId: warehouseOutlet.id, productId: created.id, isAvailable: true },
        ],
        skipDuplicates: true,
      });

      // Balances (Storefront + Warehouse)
      await prisma.inventoryBalance.create({
        data: {
          tenantId: tenant.id,
          inventoryItemId: invItem.id,
          storageLocationId: mainLoc.id,
          quantityOnHand: p.stockStore,
          quantityReserved: 0,
        },
      });
      await prisma.inventoryBalance.create({
        data: {
          tenantId: tenant.id,
          inventoryItemId: invItem.id,
          storageLocationId: whLoc.id,
          quantityOnHand: p.stockWh,
          quantityReserved: 0,
        },
      });

      // Expiry Batch Alert for demo
      if (p.isBatched && p.expiringInDays) {
        const expBatch = await prisma.inventoryBatch.create({
          data: {
            tenantId: tenant.id,
            inventoryItemId: invItem.id,
            batchNumber: `BCH-${p.sku}-2612`,
            expirationDate: new Date(Date.now() + p.expiringInDays * 86400000),
            costPrice: p.cost,
            isActive: true,
          },
        });
        await prisma.inventoryBalance.create({
          data: {
            tenantId: tenant.id,
            inventoryItemId: invItem.id,
            storageLocationId: mainLoc.id,
            inventoryBatchId: expBatch.id,
            quantityOnHand: 12,
            quantityReserved: 0,
          },
        });
      }

      createdProducts.set(p.sku, { product: created, baseVariant: baseVar, extraVariants: extras });
    } else {
      createdProducts.set(p.sku, {
        product: existingProd,
        baseVariant: existingProd.variants[0],
        extraVariants: existingProd.variants.slice(1),
      });
    }
  }

  // 10. Paket Bundling Retail (COMPOSITE)
  const existingBundle = await prisma.product.findFirst({
    where: { tenantId: tenant.id, sku: 'PKT-STARTER-LND' },
  });
  if (!existingBundle) {
    const dtj = createdProducts.get('DTJ-1L')!;
    const prf = createdProducts.get('PRF-SKR-1L')!;
    const pls = createdProducts.get('PLS-4060')!;
    const hng = createdProducts.get('HNG-KWT10')!;

    const bundleProd = await prisma.product.create({
      data: {
        tenantId: tenant.id,
        categoryId: catMap.get('Paket Bundling Usaha')!,
        name: 'Paket Hemat Buka Usaha Laundry',
        description: 'Paket komplit isi 2 Deterjen 1L + 2 Parfum Sakura 1L + 2 Plastik PP + 2 Hanger Kawat',
        sku: 'PKT-STARTER-LND',
        unit: 'Paket',
        type: ProductType.COMPOSITE,
        isActive: true,
      },
    });
    const bundleVar = await prisma.productVariant.create({
      data: {
        tenantId: tenant.id,
        productId: bundleProd.id,
        sku: 'PKT-STARTER-LND',
        barcode: '8998009000017',
        name: 'Paket',
        price: 185000,
        inventoryQuantityMultiplier: 1,
        isActive: true,
      },
    });
    await prisma.productBundleItem.createMany({
      data: [
        { tenantId: tenant.id, bundleProductId: bundleProd.id, bundleVariantId: bundleVar.id, childProductId: dtj.product.id, childVariantId: dtj.baseVariant.id, quantity: 2 },
        { tenantId: tenant.id, bundleProductId: bundleProd.id, bundleVariantId: bundleVar.id, childProductId: prf.product.id, childVariantId: prf.baseVariant.id, quantity: 2 },
        { tenantId: tenant.id, bundleProductId: bundleProd.id, bundleVariantId: bundleVar.id, childProductId: pls.product.id, childVariantId: pls.baseVariant.id, quantity: 2 },
        { tenantId: tenant.id, bundleProductId: bundleProd.id, bundleVariantId: bundleVar.id, childProductId: hng.product.id, childVariantId: hng.baseVariant.id, quantity: 2 },
      ],
    });
    await prisma.outletProduct.create({
      data: { tenantId: tenant.id, outletId: mainOutlet.id, productId: bundleProd.id, isAvailable: true },
    });
  }

  // 11. Active Open Shift for Demo (Owner & Cashier ready to scan immediately)
  let openShift = await prisma.shift.findFirst({
    where: { tenantId: tenant.id, outletId: mainOutlet.id, status: ShiftStatus.OPEN },
  });
  if (!openShift) {
    openShift = await prisma.shift.create({
      data: {
        tenantId: tenant.id,
        outletId: mainOutlet.id,
        userId: ownerUser.id,
        startingCash: 500000,
        expectedEnding: 500000,
        status: ShiftStatus.OPEN,
        notes: 'Shift Harian Toko Perlengkapan Laundry',
      },
    });
  }

  // 12. Sample Retail Orders (Today & Past 5 Days) + 1 Customer Debt (Kasbon)
  const existingOrdersCount = await prisma.order.count({ where: { tenantId: tenant.id } });
  if (existingOrdersCount === 0) {
    const dtj = createdProducts.get('DTJ-1L')!;
    const prf = createdProducts.get('PRF-SKR-1L')!;
    const pls = createdProducts.get('PLS-4060')!;
    const hng = createdProducts.get('HNG-KWT10')!;
    const lkb = createdProducts.get('LKB-48MM')!;

    const sampleOrders = [
      {
        inv: 'INV/RTL/261213/0001',
        daysAgo: 0,
        customer: customerList[0],
        method: PaymentMethod.CASH,
        items: [
          { prod: dtj.product, variant: dtj.extraVariants[1], qty: 1, unitPrice: 235000, cost: 174000 }, // 1 Karton 12 Botol
          { prod: prf.product, variant: prf.extraVariants[0], qty: 2, unitPrice: 155000, cost: 105000 }, // 2 Jerigen 5L
          { prod: pls.product, variant: pls.baseVariant, qty: 5, unitPrice: 29000, cost: 21000 },
        ],
      },
      {
        inv: 'INV/RTL/261213/0002',
        daysAgo: 0,
        customer: customerList[1],
        method: PaymentMethod.QRIS,
        items: [
          { prod: hng.product, variant: hng.baseVariant, qty: 4, unitPrice: 18000, cost: 12000 },
          { prod: lkb.product, variant: lkb.extraVariants[0], qty: 2, unitPrice: 75000, cost: 51000 }, // 2 Slop
        ],
      },
      {
        inv: 'INV/RTL/261213/0003',
        daysAgo: 0,
        customer: customerList[2],
        method: PaymentMethod.CUSTOMER_DEBT,
        isKasbon: true,
        items: [
          { prod: dtj.product, variant: dtj.baseVariant, qty: 6, unitPrice: 20000, cost: 14500 }, // Tier grosir >= 6
          { prod: prf.product, variant: prf.baseVariant, qty: 5, unitPrice: 31000, cost: 21000 }, // Tier grosir >= 5
        ],
      },
      {
        inv: 'INV/RTL/261212/0001',
        daysAgo: 1,
        customer: customerList[3],
        method: PaymentMethod.BANK_TRANSFER,
        items: [
          { prod: pls.product, variant: pls.extraVariants[0], qty: 1, unitPrice: 660000, cost: 525000 }, // 1 Bal 25 Pack
          { prod: hng.product, variant: hng.extraVariants[0], qty: 1, unitPrice: 330000, cost: 240000 }, // 1 Dus 20 Pack
        ],
      },
      {
        inv: 'INV/RTL/261211/0001',
        daysAgo: 2,
        customer: customerList[0],
        method: PaymentMethod.CASH,
        items: [
          { prod: dtj.product, variant: dtj.extraVariants[0], qty: 3, unitPrice: 98000, cost: 72500 }, // 3 Jerigen 5L
          { prod: lkb.product, variant: lkb.baseVariant, qty: 10, unitPrice: 13500, cost: 8500 },
        ],
      },
    ];

    for (const so of sampleOrders) {
      const createdAt = new Date(Date.now() - so.daysAgo * 86400000);
      const subtotal = so.items.reduce((s, it) => s + it.unitPrice * it.qty, 0);
      const order = await prisma.order.create({
        data: {
          tenantId: tenant.id,
          outletId: mainOutlet.id,
          shiftId: so.daysAgo === 0 ? openShift.id : null,
          userId: so.daysAgo === 0 ? ownerUser.id : cashierUser.id,
          customerId: so.customer.id,
          invoiceNumber: so.inv,
          orderStatus: OrderStatus.COMPLETED,
          paymentStatus: PaymentStatus.PAID,
          orderType: 'RETAIL',
          channel: 'RETAIL',
          subtotal,
          discountTotal: 0,
          taxTotal: 0,
          serviceTotal: 0,
          totalAmount: subtotal,
          paidAmount: so.isKasbon ? 0 : subtotal,
          changeAmount: 0,
          createdAt,
          updatedAt: createdAt,
          items: {
            create: so.items.map((it) => ({
              tenantId: tenant.id,
              productVariantId: it.variant.id,
              productName: it.prod.name,
              variantName: it.variant.name,
              sku: it.variant.sku,
              quantity: it.qty,
              unitPrice: it.unitPrice,
              costPrice: it.cost,
              discountAmount: 0,
              subtotal: it.unitPrice * it.qty,
              unit: it.prod.unit,
            })),
          },
          payments: {
            create: [
              {
                tenantId: tenant.id,
                outletId: mainOutlet.id,
                shiftId: so.daysAgo === 0 ? openShift.id : null,
                cashierId: so.daysAgo === 0 ? ownerUser.id : cashierUser.id,
                paymentMethod: so.method,
                amount: subtotal,
                status: PaymentTxStatus.CAPTURED,
                paidAt: createdAt,
                createdAt,
              },
            ],
          },
        },
      });

      if (so.isKasbon) {
        await prisma.customerDebt.create({
          data: {
            tenantId: tenant.id,
            outletId: mainOutlet.id,
            customerId: so.customer.id,
            orderId: order.id,
            totalAmount: subtotal,
            paidAmount: 0,
            remainingAmount: subtotal,
            dueDate: new Date(Date.now() + 7 * 86400000),
            status: CustomerDebtStatus.UNPAID,
            notes: 'Kasbon tempo 7 hari untuk restock deterjen & parfum',
          },
        });
      }
    }
  }

  console.log('\n✅ SELESAI! Data Demo Retail Perlengkapan Laundry Siap Digunakan.');
  console.log('-------------------------------------------------------------');
  console.log('Owner      : demo.retail@wellpos.id   | Password123! | PIN: 123456 | Void PIN: 999999');
  console.log('Supervisor : spv.retail@wellpos.id    | Password123! | PIN: 334455 | Void PIN: 654321');
  console.log('Kasir      : kasir.retail@wellpos.id  | Password123! | PIN: 112233');
  console.log('Gudang     : gudang.retail@wellpos.id | Password123! | PIN: 223344');
  console.log('-------------------------------------------------------------');
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Gagal menjalankan seeder demo:', err);
  process.exit(1);
});
