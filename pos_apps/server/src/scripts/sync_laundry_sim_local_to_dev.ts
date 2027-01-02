import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';
import {
  BusinessVertical,
  BusinessVerticalMode,
  CustomerTier,
  InvoiceStatus,
  Prisma,
  PrismaClient,
  StorageLocationType,
  TenantStatus,
} from '@prisma/client';

const SIM_TENANT_SLUG = 'well-laundry-sim-manual';
const PROTECTED_OWNER_EMAIL = 'owner.laundry@wellpos.id';
const SIM_OWNER_EMAIL = 'owner.simulasi.laundry@wellpos.id';
const SIM_OUTLET_EMAIL = 'outlet.simulasi.laundry@wellpos.id';
const DEFAULT_LOGIN_PASSWORD = process.env.SIM_LOGIN_PASSWORD || 'pastiwell789';
const DEV_API_BASE = (
  process.env.DEV_API_BASE_URL || 'https://wellpos-api-dev.onrender.com/api'
).replace(/\/+$/, '');

interface DbConnectionInfo {
  url: string;
  protocol: string;
  hostname: string;
  port: string;
  database: string;
}

interface TenantIntegritySnapshot {
  tenantId: string;
  slug: string;
  name: string;
  users: number;
  outlets: number;
  laundryServices: number;
  laundryRacks: number;
  laundryMachines: number;
  customers: number;
  orders: number;
}

function parseEnvFileSafe(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  return dotenv.parse(fs.readFileSync(filePath));
}

function parseUrlSafe(rawUrl: string, label: string): DbConnectionInfo {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`FATAL: URL koneksi ${label} tidak valid.`);
  }
  return {
    url: rawUrl,
    protocol: parsed.protocol.replace(':', ''),
    hostname: parsed.hostname,
    port: parsed.port || '(default)',
    database: parsed.pathname.replace(/^\//, '') || '(unknown)',
  };
}

function isLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1';
}

function resolveDatabaseTargets(): { localInfo: DbConnectionInfo; devInfo: DbConnectionInfo } {
  const serverRoot = path.resolve(__dirname, '../..');
  const localEnv = parseEnvFileSafe(path.join(serverRoot, '.env'));
  const prodEnv = parseEnvFileSafe(path.join(serverRoot, '.env.production'));
  const remoteEnv = parseEnvFileSafe(path.join(serverRoot, '.env.remote'));

  const localUrl =
    process.env.LOCAL_DATABASE_URL ||
    localEnv.LOCAL_DATABASE_URL ||
    process.env.DATABASE_URL ||
    localEnv.DATABASE_URL;

  if (!localUrl) {
    throw new Error(
      'FATAL: URL database lokal (LOCAL_DATABASE_URL / DATABASE_URL) tidak ditemukan di environment atau .env.'
    );
  }

  const localInfo = parseUrlSafe(localUrl, 'SUMBER (LOKAL)');
  if (!isLocalHostname(localInfo.hostname)) {
    throw new Error(
      `FATAL GUARDRAIL ABORT: Sumber lokal harus mengarah ke localhost/127.0.0.1, bukan "${localInfo.hostname}".`
    );
  }

  const candidateDevUrls = [
    process.env.DEV_DATABASE_URL,
    process.env.REMOTE_DATABASE_URL,
    process.env.SUPABASE_DIRECT_URL,
    prodEnv.DEV_DATABASE_URL,
    prodEnv.REMOTE_DATABASE_URL,
    prodEnv.SUPABASE_DIRECT_URL,
    remoteEnv.DEV_DATABASE_URL,
    remoteEnv.REMOTE_DATABASE_URL,
    localEnv.DEV_DATABASE_URL,
    localEnv.REMOTE_DATABASE_URL,
    prodEnv.DIRECT_URL && !isLocalHostname(parseUrlSafe(prodEnv.DIRECT_URL, 'PROD DIRECT_URL').hostname)
      ? prodEnv.DIRECT_URL
      : undefined,
    localEnv.DIRECT_URL && !isLocalHostname(parseUrlSafe(localEnv.DIRECT_URL, 'LOCAL DIRECT_URL').hostname)
      ? localEnv.DIRECT_URL
      : undefined,
  ];

  const devUrl = candidateDevUrls.find((u): u is string => Boolean(u && u.trim().length > 0));
  if (!devUrl) {
    throw new Error(
      'FATAL: URL database dev (DEV_DATABASE_URL / REMOTE_DATABASE_URL / DIRECT_URL non-lokal) tidak ditemukan di .env, .env.production, atau .env.remote.'
    );
  }

  const devInfo = parseUrlSafe(devUrl, 'TARGET (DEV)');
  if (isLocalHostname(devInfo.hostname)) {
    throw new Error(
      `FATAL GUARDRAIL ABORT: Target dev mengarah ke host lokal ("${devInfo.hostname}"). Harus mengarah ke database dev Supabase.`
    );
  }

  console.log('================================================================');
  console.log('VALIDASI KONEKSI DATABASE (SECRET-SAFE)');
  console.log('  SUMBER (LOKAL)');
  console.log(`    Protocol : ${localInfo.protocol}`);
  console.log(`    Host     : ${localInfo.hostname}`);
  console.log(`    Port     : ${localInfo.port}`);
  console.log(`    Database : ${localInfo.database}`);
  console.log('  TARGET (DEV / SUPABASE)');
  console.log(`    Protocol : ${devInfo.protocol}`);
  console.log(`    Host     : ${devInfo.hostname}`);
  console.log(`    Port     : ${devInfo.port}`);
  console.log(`    Database : ${devInfo.database}`);
  console.log('================================================================\n');

  return { localInfo, devInfo };
}

function toJsonInput(val: Prisma.JsonValue | null | undefined): Prisma.InputJsonValue | undefined {
  if (val === null || val === undefined) return undefined;
  return val as Prisma.InputJsonValue;
}

async function getTenantIntegritySnapshot(
  prismaClient: PrismaClient,
  tenantId: string
): Promise<TenantIntegritySnapshot> {
  const tenant = await prismaClient.tenant.findUnique({
    where: { id: tenantId },
    select: { id: true, slug: true, name: true },
  });
  if (!tenant) {
    throw new Error(`Tenant ${tenantId} tidak ditemukan saat mengambil snapshot integritas.`);
  }

  const [users, outlets, laundryServices, laundryRacks, laundryMachines, customers, orders] =
    await Promise.all([
      prismaClient.user.count({ where: { tenantId } }),
      prismaClient.outlet.count({ where: { tenantId } }),
      prismaClient.laundryService.count({ where: { tenantId } }),
      prismaClient.laundryRack.count({ where: { tenantId } }),
      prismaClient.laundryMachine.count({ where: { tenantId } }),
      prismaClient.customer.count({ where: { tenantId } }),
      prismaClient.order.count({ where: { tenantId } }),
    ]);

  return {
    tenantId: tenant.id,
    slug: tenant.slug,
    name: tenant.name,
    users,
    outlets,
    laundryServices,
    laundryRacks,
    laundryMachines,
    customers,
    orders,
  };
}

async function deleteDevSimulationTenant(
  tx: Prisma.TransactionClient,
  simTenantId: string,
  protectedTenantId: string | null
) {
  if (protectedTenantId && simTenantId === protectedTenantId) {
    throw new Error(
      `FATAL GUARDRAIL ABORT: ID tenant simulasi (${simTenantId}) identik dengan tenant terproteksi (${PROTECTED_OWNER_EMAIL})!`
    );
  }

  const tenantRecord = await tx.tenant.findUnique({
    where: { id: simTenantId },
    select: { id: true, slug: true },
  });
  if (!tenantRecord || tenantRecord.slug !== SIM_TENANT_SLUG) {
    throw new Error(
      `FATAL GUARDRAIL ABORT: Penghapusan hanya diizinkan untuk slug="${SIM_TENANT_SLUG}", ditemukan "${tenantRecord?.slug}".`
    );
  }

  console.log(`🧹 Membersihkan tenant simulasi lama di DEV (${SIM_TENANT_SLUG} | id=${simTenantId})...`);

  const holdOrdersCheck = await tx.$queryRaw<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'hold_orders'
    ) AS exists
  `;
  if (holdOrdersCheck[0]?.exists) {
    await tx.$executeRaw`DELETE FROM "hold_orders" WHERE tenant_id = ${simTenantId}`;
  }

  // 1. Transaksi & Operasional Laundry / POS (anak terdalam ke induk)
  await tx.laundryStageLog.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryBatchItem.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryBatch.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryOrderItemTrack.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryIncident.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryCustomerFeedback.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryLostAndFound.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryPickupRequest.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryOrderDetail.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryTransferItem.deleteMany({ where: { manifest: { tenantId: simTenantId } } });
  await tx.laundryTransferManifest.deleteMany({ where: { tenantId: simTenantId } });

  await tx.customerLaundryWalletLedger.deleteMany({ where: { tenantId: simTenantId } });
  await tx.customerLaundryWallet.deleteMany({ where: { tenantId: simTenantId } });
  await tx.customerDebtPayment.deleteMany({ where: { tenantId: simTenantId } });
  await tx.customerDebt.deleteMany({ where: { tenantId: simTenantId } });
  await tx.customerPointLedger.deleteMany({ where: { tenantId: simTenantId } });
  await tx.promotionUsage.deleteMany({ where: { tenantId: simTenantId } });

  await tx.refundItem.deleteMany({ where: { tenantId: simTenantId } });
  await tx.refund.deleteMany({ where: { tenantId: simTenantId } });
  await tx.paymentTransaction.deleteMany({ where: { tenantId: simTenantId } });
  await tx.orderItem.deleteMany({ where: { tenantId: simTenantId } });
  await tx.order.deleteMany({ where: { tenantId: simTenantId } });

  await tx.cashMovement.deleteMany({ where: { tenantId: simTenantId } });
  await tx.shiftCashDeposit.deleteMany({ where: { tenantId: simTenantId } });
  await tx.staffCashAdvance.deleteMany({ where: { tenantId: simTenantId } });
  await tx.shift.deleteMany({ where: { tenantId: simTenantId } });

  await tx.operationalExpense.deleteMany({ where: { tenantId: simTenantId } });
  await tx.outletBusinessTarget.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryMachineMaintenanceLog.deleteMany({ where: { tenantId: simTenantId } });

  await tx.notificationDispatchLog.deleteMany({ where: { tenantId: simTenantId } });
  await tx.notificationAutomationRule.deleteMany({ where: { tenantId: simTenantId } });
  await tx.persistentAlert.deleteMany({ where: { tenantId: simTenantId } });
  await tx.alertRuleConfig.deleteMany({ where: { tenantId: simTenantId } });
  await tx.globalAuditLog.deleteMany({ where: { tenantId: simTenantId } });

  await tx.attendance.deleteMany({ where: { tenantId: simTenantId } });
  await tx.staffWorkSchedule.deleteMany({ where: { tenantId: simTenantId } });
  await tx.workShiftTemplate.deleteMany({ where: { tenantId: simTenantId } });
  await tx.staffPerformanceReview.deleteMany({ where: { tenantId: simTenantId } });
  await tx.staffOvertimeRequest.deleteMany({ where: { tenantId: simTenantId } });
  await tx.staffLeaveRequest.deleteMany({ where: { tenantId: simTenantId } });
  await tx.staffPayrollSlip.deleteMany({ where: { tenantId: simTenantId } });

  // 2. Katalog, Inventori & Master Laundry
  await tx.inventoryLedger.deleteMany({ where: { tenantId: simTenantId } });
  await tx.inventoryBalance.deleteMany({ where: { tenantId: simTenantId } });
  await tx.stockTransferItem.deleteMany({ where: { tenantId: simTenantId } });
  await tx.stockTransfer.deleteMany({ where: { tenantId: simTenantId } });
  await tx.purchaseOrderItem.deleteMany({ where: { tenantId: simTenantId } });
  await tx.purchaseOrder.deleteMany({ where: { tenantId: simTenantId } });
  await tx.purchaseRequestItem.deleteMany({ where: { tenantId: simTenantId } });
  await tx.purchaseRequest.deleteMany({ where: { tenantId: simTenantId } });
  await tx.supplierInvoicePayment.deleteMany({ where: { tenantId: simTenantId } });
  await tx.supplierInvoice.deleteMany({ where: { tenantId: simTenantId } });
  await tx.supplier.deleteMany({ where: { tenantId: simTenantId } });
  await tx.inventoryBatch.deleteMany({ where: { tenantId: simTenantId } });

  await tx.laundryServiceBomItem.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryServiceOutletPrice.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryServicePriceHistory.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryService.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryRack.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryMachine.deleteMany({ where: { tenantId: simTenantId } });
  await tx.laundryPerfume.deleteMany({ where: { tenantId: simTenantId } });

  await tx.modifierRecipeEffect.deleteMany({ where: { tenantId: simTenantId } });
  await tx.productModifierGroup.deleteMany({ where: { tenantId: simTenantId } });
  await tx.modifierItem.deleteMany({ where: { tenantId: simTenantId } });
  await tx.modifierGroup.deleteMany({ where: { tenantId: simTenantId } });
  await tx.recipeItem.deleteMany({ where: { tenantId: simTenantId } });
  await tx.recipe.deleteMany({ where: { tenantId: simTenantId } });
  await tx.promotionItem.deleteMany({ where: { tenantId: simTenantId } });
  await tx.productBundleItem.deleteMany({ where: { tenantId: simTenantId } });
  await tx.productPriceTier.deleteMany({ where: { tenantId: simTenantId } });
  await tx.outletProduct.deleteMany({ where: { tenantId: simTenantId } });
  await tx.productVariant.deleteMany({ where: { tenantId: simTenantId } });
  await tx.product.deleteMany({ where: { tenantId: simTenantId } });
  await tx.category.updateMany({ where: { tenantId: simTenantId }, data: { parentId: null } });
  await tx.category.deleteMany({ where: { tenantId: simTenantId } });
  await tx.inventoryItem.deleteMany({ where: { tenantId: simTenantId } });
  await tx.storageLocation.deleteMany({ where: { tenantId: simTenantId } });
  await tx.promotion.deleteMany({ where: { tenantId: simTenantId } });
  await tx.customer.deleteMany({ where: { tenantId: simTenantId } });

  // 3. SaaS, User, Outlet, Business, Tenant
  await tx.idempotencyRecord.deleteMany({ where: { tenantId: simTenantId } });
  await tx.saaSPayment.deleteMany({ where: { invoice: { tenantId: simTenantId } } });
  await tx.saaSInvoice.deleteMany({ where: { tenantId: simTenantId } });
  await tx.tenantSubscription.deleteMany({ where: { tenantId: simTenantId } });

  await tx.user.deleteMany({ where: { tenantId: simTenantId } });
  await tx.outlet.deleteMany({ where: { tenantId: simTenantId } });
  await tx.business.deleteMany({ where: { tenantId: simTenantId } });
  await tx.tenant.delete({ where: { id: simTenantId } });

  console.log(`   ✅ Tenant simulasi lama di DEV (${simTenantId}) selesai dibersihkan.\n`);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function testDevApiLogin(email: string, password: string, maxAttempts = 4) {
  const url = `${DEV_API_BASE}/auth/login`;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
          signal: controller.signal,
        });

        if ([502, 503, 504].includes(res.status) && attempt < maxAttempts) {
          console.log(`   ⏳ Login API ${email} menerima HTTP ${res.status} (cold start Render), retry ${attempt}/${maxAttempts}...`);
          await sleep(3000 * attempt);
          continue;
        }

        const bodyText = await res.text();
        let json: any = null;
        try {
          json = bodyText ? JSON.parse(bodyText) : null;
        } catch {
          json = null;
        }

        if (!res.ok || json?.status !== 'success' || !json?.data?.token) {
          throw new Error(
            `Login API gagal untuk ${email} (HTTP ${res.status}): ${json?.message || bodyText.slice(0, 180) || res.statusText}`
          );
        }

        return {
          httpStatus: res.status,
          email: json.data.user?.email || email,
          role: json.data.user?.role,
          outletId: json.data.user?.outletId ?? null,
          tenantSlug: json.data.tenant?.slug ?? json.data.user?.tenant?.slug ?? SIM_TENANT_SLUG,
        };
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt < maxAttempts && !msg.includes('(HTTP 4')) {
        console.log(`   ⏳ Login API ${email} gagal sementara (${msg}), retry ${attempt}/${maxAttempts}...`);
        await sleep(3000 * attempt);
        continue;
      }
      throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`Login API ${email} gagal.`);
}

async function main() {
  const { localInfo, devInfo } = resolveDatabaseTargets();

  const localPrisma = new PrismaClient({
    datasources: { db: { url: localInfo.url } },
  });
  const devPrisma = new PrismaClient({
    datasources: { db: { url: devInfo.url } },
  });

  try {
    // 1. Baseline integritas tenant owner.laundry@wellpos.id di DEV
    console.log(`🔒 Mengambil baseline integritas "${PROTECTED_OWNER_EMAIL}" di database DEV...`);
    const devProtectedUser = await devPrisma.user.findFirst({
      where: { email: { equals: PROTECTED_OWNER_EMAIL, mode: 'insensitive' } },
      select: {
        id: true,
        email: true,
        tenantId: true,
        tenant: { select: { id: true, slug: true, name: true } },
      },
    });

    if (devProtectedUser?.tenant?.slug === SIM_TENANT_SLUG) {
      throw new Error(
        `FATAL GUARDRAIL ABORT: Akun terproteksi ${PROTECTED_OWNER_EMAIL} berada di slug ${SIM_TENANT_SLUG}!`
      );
    }

    const ownerLaundryDevTenantId = devProtectedUser?.tenantId ?? null;
    const baselineBefore = ownerLaundryDevTenantId
      ? await getTenantIntegritySnapshot(devPrisma, ownerLaundryDevTenantId)
      : null;

    if (baselineBefore) {
      console.log(
        `   ✅ Baseline DEV (${baselineBefore.slug} | ${baselineBefore.tenantId}): ` +
          `${baselineBefore.users} user, ${baselineBefore.outlets} outlet, ${baselineBefore.laundryServices} layanan, ` +
          `${baselineBefore.laundryRacks} rak, ${baselineBefore.laundryMachines} mesin, ` +
          `${baselineBefore.customers} customer, ${baselineBefore.orders} order.\n`
      );
    } else {
      console.log(`   ⚠️ Akun "${PROTECTED_OWNER_EMAIL}" belum ada di database DEV; lanjutkan tanpa baseline id.\n`);
    }

    // 2. Baca Data Bersih (READ-ONLY) dari tenant well-laundry-sim-manual di LOKAL
    console.log(`📖 Membaca data bersih tenant "${SIM_TENANT_SLUG}" dari database LOKAL (READ-ONLY)...`);
    const localSimTenant = await localPrisma.tenant.findUnique({
      where: { slug: SIM_TENANT_SLUG },
    });
    if (!localSimTenant) {
      throw new Error(`Tenant "${SIM_TENANT_SLUG}" tidak ditemukan di database lokal.`);
    }

    const [
      localBusinesses,
      localOutlets,
      localUsers,
      localServices,
      localRacks,
      localMachines,
      localPerfumes,
      localCustomers,
    ] = await Promise.all([
      localPrisma.business.findMany({
        where: { tenantId: localSimTenant.id },
        orderBy: { createdAt: 'asc' },
      }),
      localPrisma.outlet.findMany({
        where: { tenantId: localSimTenant.id },
        orderBy: { createdAt: 'asc' },
      }),
      localPrisma.user.findMany({
        where: {
          tenantId: localSimTenant.id,
          email: { in: [SIM_OWNER_EMAIL, SIM_OUTLET_EMAIL], mode: 'insensitive' },
        },
        orderBy: { role: 'asc' },
      }),
      localPrisma.laundryService.findMany({
        where: { tenantId: localSimTenant.id },
        include: { outletPrices: true },
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
      }),
      localPrisma.laundryRack.findMany({
        where: { tenantId: localSimTenant.id },
        orderBy: { code: 'asc' },
      }),
      localPrisma.laundryMachine.findMany({
        where: { tenantId: localSimTenant.id },
        orderBy: { code: 'asc' },
      }),
      localPrisma.laundryPerfume.findMany({
        where: { tenantId: localSimTenant.id },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      localPrisma.customer.findMany({
        where: { tenantId: localSimTenant.id },
        include: { laundryWallet: true },
        orderBy: { code: 'asc' },
      }),
    ]);

    const localBusiness = localBusinesses[0];
    const localOutlet = localOutlets.find((o) => o.code === 'SIM-OUT-01') || localOutlets[0];
    if (!localBusiness || !localOutlet) {
      throw new Error('Data Business atau Outlet dari tenant lokal tidak lengkap.');
    }

    const localStorageLoc = await localPrisma.storageLocation.findFirst({
      where: { tenantId: localSimTenant.id, outletId: localOutlet.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });

    const localOwnerUser = localUsers.find((u) => (u.email || '').toLowerCase() === SIM_OWNER_EMAIL);
    const localOutletUser = localUsers.find((u) => (u.email || '').toLowerCase() === SIM_OUTLET_EMAIL);
    if (!localOwnerUser || !localOutletUser) {
      throw new Error(`Akun ${SIM_OWNER_EMAIL} atau ${SIM_OUTLET_EMAIL} tidak ditemukan di DB lokal.`);
    }

    const localDepositCustomers = localCustomers.filter((c) => c.laundryWallet !== null);
    const localRegularCustomers = localCustomers.filter((c) => c.laundryWallet === null);
    if (localDepositCustomers.length !== 10 || localRegularCustomers.length !== 10) {
      throw new Error(
        `Jumlah customer lokal tidak sesuai ekspektasi: deposit=${localDepositCustomers.length}, reguler=${localRegularCustomers.length}.`
      );
    }

    console.log(
      `   ✅ Data lokal terbaca: ${localUsers.length} user, ${localServices.length} layanan, ` +
        `${localRacks.length} rak, ${localMachines.length} mesin, ${localPerfumes.length} parfum, ` +
        `${localDepositCustomers.length} customer deposit + ${localRegularCustomers.length} customer reguler.\n`
    );

    // 3. Tulis Idempotent & Aman ke Database DEV
    let proPlan = await devPrisma.subscriptionPlan.findUnique({ where: { code: 'PRO' } });
    if (!proPlan) {
      proPlan = await devPrisma.subscriptionPlan.create({
        data: {
          code: 'PRO',
          name: 'Pro Enterprise',
          price: new Prisma.Decimal(150000),
          maxOutlets: 10,
          maxCashiers: 20,
          features: [
            'ALL_FEATURES',
            'SPLIT_PAYMENT',
            'HOLD_ORDER',
            'HPP_REPORT',
            'CLEAN_RECEIPT',
            'RECIPES_BOM',
            'MULTI_OUTLET',
          ],
        },
      });
    }

    // Validasi tidak ada tabrakan email simulasi pada tenant lain di DEV
    const existingSimEmailsInDev = await devPrisma.user.findMany({
      where: {
        OR: [
          { email: { equals: SIM_OWNER_EMAIL, mode: 'insensitive' } },
          { email: { equals: SIM_OUTLET_EMAIL, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
        email: true,
        tenantId: true,
        tenant: { select: { slug: true } },
      },
    });

    for (const u of existingSimEmailsInDev) {
      if (ownerLaundryDevTenantId && u.tenantId === ownerLaundryDevTenantId) {
        throw new Error(
          `FATAL GUARDRAIL ABORT: Email ${u.email} di DEV terdaftar di tenant terproteksi ${PROTECTED_OWNER_EMAIL}!`
        );
      }
      if (u.tenant.slug !== SIM_TENANT_SLUG) {
        throw new Error(
          `FATAL GUARDRAIL ABORT: Email ${u.email} di DEV terdaftar di tenant lain (${u.tenant.slug}). ` +
            'Penghapusan hanya diizinkan pada tenant well-laundry-sim-manual.'
        );
      }
    }

    const existingDevSimTenant = await devPrisma.tenant.findUnique({
      where: { slug: SIM_TENANT_SLUG },
      select: { id: true, slug: true },
    });

    const now = new Date();
    const oneYearLater = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
    const defaultWalletExpiry = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000);

    const synced = await devPrisma.$transaction(
      async (tx) => {
        if (existingDevSimTenant) {
          await deleteDevSimulationTenant(tx, existingDevSimTenant.id, ownerLaundryDevTenantId);
        }

        // A. Tenant
        const newTenant = await tx.tenant.create({
          data: {
            name: localSimTenant.name,
            slug: SIM_TENANT_SLUG,
            businessVertical: localSimTenant.businessVertical || BusinessVertical.SERVICES,
            businessType: localSimTenant.businessType || 'Laundry & Dry Clean',
            status: TenantStatus.ACTIVE,
            phone: localSimTenant.phone,
            allowNegativeStock: localSimTenant.allowNegativeStock,
            enableBatchTracking: localSimTenant.enableBatchTracking,
            enableRecipeTracking: localSimTenant.enableRecipeTracking,
            laundryStages: toJsonInput(localSimTenant.laundryStages),
            laundryCategories: toJsonInput(localSimTenant.laundryCategories),
          },
        });

        // B. Business
        const newBusiness = await tx.business.create({
          data: {
            tenantId: newTenant.id,
            name: localBusiness.name,
            slug: localBusiness.slug,
            vertical: localBusiness.vertical || BusinessVerticalMode.LAUNDRY,
            subCategory: localBusiness.subCategory || 'Laundry & Dry Clean',
            isActive: true,
          },
        });

        // C. Outlet (salin seluruh konfigurasi JSON)
        const newOutlet = await tx.outlet.create({
          data: {
            tenantId: newTenant.id,
            businessId: newBusiness.id,
            name: localOutlet.name,
            code: localOutlet.code,
            address: localOutlet.address,
            phone: localOutlet.phone,
            isWarehouse: localOutlet.isWarehouse,
            isWorkshop: localOutlet.isWorkshop,
            timezone: localOutlet.timezone || 'Asia/Jakarta',
            industries: toJsonInput(localOutlet.industries),
            receiptConfig: toJsonInput(localOutlet.receiptConfig),
            feesConfig: toJsonInput(localOutlet.feesConfig),
            channelsConfig: toJsonInput(localOutlet.channelsConfig),
            paymentConfig: toJsonInput(localOutlet.paymentConfig),
            loyaltyConfig: toJsonInput(localOutlet.loyaltyConfig),
            attendanceConfig: toJsonInput(localOutlet.attendanceConfig),
            laundryStages: toJsonInput(localOutlet.laundryStages),
            laundryDeliveryConfig: toJsonInput(localOutlet.laundryDeliveryConfig),
            laundryCommissionConfig: toJsonInput(localOutlet.laundryCommissionConfig),
            laundryDepositConfig: toJsonInput(localOutlet.laundryDepositConfig),
            operatingHoursConfig: toJsonInput(localOutlet.operatingHoursConfig),
            isActive: true,
          },
        });

        // D. StorageLocation Default
        await tx.storageLocation.create({
          data: {
            tenantId: newTenant.id,
            outletId: newOutlet.id,
            name: localStorageLoc?.name || 'Area Operasional & Gudang Outlet',
            type: localStorageLoc?.type || StorageLocationType.STOREFRONT,
            isDefault: true,
            isActive: true,
          },
        });

        // E. TenantSubscription PRO & SaaSInvoice PAID (500 Token)
        await tx.tenantSubscription.create({
          data: {
            tenantId: newTenant.id,
            planId: proPlan!.id,
            startedAt: now,
            expiresAt: oneYearLater,
            isActive: true,
          },
        });

        const invStamp = now.toISOString().slice(0, 10).replace(/-/g, '');
        const randomSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
        await tx.saaSInvoice.create({
          data: {
            invoiceNumber: `INV-SIM-DEV-${invStamp}-${randomSuffix}`,
            tenantId: newTenant.id,
            planId: proPlan!.id,
            amount: new Prisma.Decimal(150000),
            tokenAmount: 500,
            discountAmount: new Prisma.Decimal(0),
            notes: 'Aktivasi Akun Simulasi Manual Laundry Server Dev + 500 Token Transaksi',
            status: InvoiceStatus.PAID,
            dueDate: now,
            paidAt: now,
            paymentGateway: 'SIMULATION_SYNC',
          },
        });

        // F. 2 User (Owner & Kasir Outlet)
        await tx.user.create({
          data: {
            tenantId: newTenant.id,
            outletId: null,
            userCode: localOwnerUser.userCode,
            name: localOwnerUser.name,
            email: localOwnerUser.email,
            phone: localOwnerUser.phone,
            passwordHash: localOwnerUser.passwordHash,
            pinHash: localOwnerUser.pinHash,
            voidPinHash: localOwnerUser.voidPinHash,
            role: localOwnerUser.role,
            canCashOut: localOwnerUser.canCashOut,
            isActive: localOwnerUser.isActive,
            tokenVersion: 1,
          },
        });

        const newOutletUser = await tx.user.create({
          data: {
            tenantId: newTenant.id,
            outletId: newOutlet.id,
            userCode: localOutletUser.userCode,
            name: localOutletUser.name,
            email: localOutletUser.email,
            phone: localOutletUser.phone,
            passwordHash: localOutletUser.passwordHash,
            pinHash: localOutletUser.pinHash,
            voidPinHash: localOutletUser.voidPinHash,
            role: localOutletUser.role,
            canCashOut: localOutletUser.canCashOut,
            isActive: localOutletUser.isActive,
            tokenVersion: 1,
          },
        });

        // G. Batch Insert LaundryService + LaundryServiceOutletPrice
        const serviceRows: Prisma.LaundryServiceCreateManyInput[] = [];
        const outletPriceRows: Prisma.LaundryServiceOutletPriceCreateManyInput[] = [];

        for (const svc of localServices) {
          const newServiceId = crypto.randomUUID();
          serviceRows.push({
            id: newServiceId,
            tenantId: newTenant.id,
            name: svc.name,
            category: svc.category,
            unit: svc.unit,
            price: svc.price,
            minOrderQty: svc.minOrderQty,
            durationHours: svc.durationHours,
            expressMultiplier: svc.expressMultiplier,
            description: svc.description,
            stages: toJsonInput(svc.stages),
            isActive: svc.isActive,
          });

          const localOverride = svc.outletPrices.find((op) => op.outletId === localOutlet.id) || svc.outletPrices[0];
          if (localOverride) {
            outletPriceRows.push({
              id: crypto.randomUUID(),
              tenantId: newTenant.id,
              outletId: newOutlet.id,
              laundryServiceId: newServiceId,
              priceOverride: localOverride.priceOverride,
              expressMultiplierOverride: localOverride.expressMultiplierOverride,
              isAvailable: localOverride.isAvailable,
            });
          }
        }

        if (serviceRows.length > 0) {
          await tx.laundryService.createMany({ data: serviceRows });
        }
        if (outletPriceRows.length > 0) {
          await tx.laundryServiceOutletPrice.createMany({ data: outletPriceRows });
        }

        // H. Batch Insert LaundryRack
        if (localRacks.length > 0) {
          await tx.laundryRack.createMany({
            data: localRacks.map((r) => ({
              id: crypto.randomUUID(),
              tenantId: newTenant.id,
              outletId: newOutlet.id,
              code: r.code,
              name: r.name,
              category: r.category,
              capacity: r.capacity,
              locationNote: r.locationNote,
              isActive: r.isActive,
            })),
          });
        }

        // I. Batch Insert LaundryMachine
        if (localMachines.length > 0) {
          await tx.laundryMachine.createMany({
            data: localMachines.map((m) => ({
              id: crypto.randomUUID(),
              tenantId: newTenant.id,
              outletId: newOutlet.id,
              code: m.code,
              name: m.name,
              machineType: m.machineType,
              capacityKg: m.capacityKg,
              status: m.status,
            })),
          });
        }

        // J. Batch Insert LaundryPerfume (inventoryItemId: null)
        if (localPerfumes.length > 0) {
          await tx.laundryPerfume.createMany({
            data: localPerfumes.map((p) => ({
              id: crypto.randomUUID(),
              tenantId: newTenant.id,
              outletId: p.outletId ? newOutlet.id : null,
              name: p.name,
              extraPrice: p.extraPrice,
              inventoryItemId: null,
              usageQtyPerUnit: p.usageQtyPerUnit,
              usageBasis: p.usageBasis,
              isActive: p.isActive,
              isDefault: p.isDefault,
              sortOrder: p.sortOrder,
            })),
          });
        }

        // K. Batch Insert Customers, Wallets & ADJUSTMENT Non-Kas Ledgers
        const customerRows: Prisma.CustomerCreateManyInput[] = [];
        const walletRows: Prisma.CustomerLaundryWalletCreateManyInput[] = [];
        const ledgerRows: Prisma.CustomerLaundryWalletLedgerCreateManyInput[] = [];

        for (const c of localCustomers) {
          const newCustId = crypto.randomUUID();
          customerRows.push({
            id: newCustId,
            tenantId: newTenant.id,
            code: c.code,
            name: c.name,
            phone: c.phone,
            email: c.email,
            address: c.address,
            tier: c.tier || CustomerTier.BRONZE,
            loyaltyPoints: 0,
            totalSpent: new Prisma.Decimal(0),
            visitCount: 0,
            lastWinbackSentAt: null,
            laundryPreferences: toJsonInput(c.laundryPreferences),
            secondaryPhones: toJsonInput(c.secondaryPhones),
            notes: c.notes,
          });

          if (c.laundryWallet) {
            const newWalletId = crypto.randomUUID();
            const bal = Number(c.laundryWallet.balanceAmount);
            const kg = Number(c.laundryWallet.quotaKg);

            walletRows.push({
              id: newWalletId,
              tenantId: newTenant.id,
              customerId: newCustId,
              balanceAmount: new Prisma.Decimal(bal),
              quotaKg: new Prisma.Decimal(kg),
              balanceExpiresAt: c.laundryWallet.balanceExpiresAt || defaultWalletExpiry,
              quotaExpiresAt: c.laundryWallet.quotaExpiresAt || defaultWalletExpiry,
            });

            ledgerRows.push(
              {
                id: crypto.randomUUID(),
                walletId: newWalletId,
                tenantId: newTenant.id,
                outletId: newOutlet.id,
                cashierId: newOutletUser.id,
                ledgerType: 'ADJUSTMENT',
                deltaAmount: new Prisma.Decimal(bal),
                balanceBefore: new Prisma.Decimal(0),
                balanceAfter: new Prisma.Decimal(bal),
                deltaKg: new Prisma.Decimal(0),
                kgBefore: new Prisma.Decimal(0),
                kgAfter: new Prisma.Decimal(0),
                paymentMethod: null,
                notes: 'Saldo awal deposit simulasi manual (non-kas)',
              },
              {
                id: crypto.randomUUID(),
                walletId: newWalletId,
                tenantId: newTenant.id,
                outletId: newOutlet.id,
                cashierId: newOutletUser.id,
                ledgerType: 'ADJUSTMENT',
                deltaAmount: new Prisma.Decimal(0),
                balanceBefore: new Prisma.Decimal(bal),
                balanceAfter: new Prisma.Decimal(bal),
                deltaKg: new Prisma.Decimal(kg),
                kgBefore: new Prisma.Decimal(0),
                kgAfter: new Prisma.Decimal(kg),
                paymentMethod: null,
                notes: 'Kuota kiloan awal simulasi manual (non-kas)',
              }
            );
          }
        }

        if (customerRows.length > 0) {
          await tx.customer.createMany({ data: customerRows });
        }
        if (walletRows.length > 0) {
          await tx.customerLaundryWallet.createMany({ data: walletRows });
        }
        if (ledgerRows.length > 0) {
          await tx.customerLaundryWalletLedger.createMany({ data: ledgerRows });
        }

        return {
          newTenantId: newTenant.id,
          newOutletId: newOutlet.id,
          newOutletCode: newOutlet.code,
          serviceCount: serviceRows.length,
          outletPriceCount: outletPriceRows.length,
        };
      },
      { maxWait: 20000, timeout: 120000 }
    );

    // 4. Verifikasi Read-Back di DEV (Integritas owner.laundry@wellpos.id + Simulasi Bersih)
    console.log('🔍 Menjalankan verifikasi read-back pada database DEV...');
    const [
      baselineAfter,
      devSimUsers,
      devBusinessCount,
      devOutletCount,
      devServiceCount,
      devOutletPriceCount,
      devRackCount,
      devMachineCount,
      devPerfumeCount,
      devCustomers,
      devOrderCount,
      devPaymentCount,
      devTopupLedgerCount,
      devAdjustmentNullCount,
    ] = await Promise.all([
      ownerLaundryDevTenantId
        ? getTenantIntegritySnapshot(devPrisma, ownerLaundryDevTenantId)
        : Promise.resolve(null),
      devPrisma.user.findMany({
        where: { tenantId: synced.newTenantId },
        select: { email: true, userCode: true, role: true, outletId: true },
        orderBy: { role: 'asc' },
      }),
      devPrisma.business.count({ where: { tenantId: synced.newTenantId } }),
      devPrisma.outlet.count({ where: { tenantId: synced.newTenantId } }),
      devPrisma.laundryService.count({ where: { tenantId: synced.newTenantId } }),
      devPrisma.laundryServiceOutletPrice.count({ where: { tenantId: synced.newTenantId } }),
      devPrisma.laundryRack.count({ where: { tenantId: synced.newTenantId } }),
      devPrisma.laundryMachine.count({ where: { tenantId: synced.newTenantId } }),
      devPrisma.laundryPerfume.count({ where: { tenantId: synced.newTenantId } }),
      devPrisma.customer.findMany({
        where: { tenantId: synced.newTenantId },
        include: { laundryWallet: true },
        orderBy: { code: 'asc' },
      }),
      devPrisma.order.count({ where: { tenantId: synced.newTenantId } }),
      devPrisma.paymentTransaction.count({ where: { tenantId: synced.newTenantId } }),
      devPrisma.customerLaundryWalletLedger.count({
        where: {
          tenantId: synced.newTenantId,
          ledgerType: { in: ['TOPUP_BALANCE', 'TOPUP_QUOTA_KG'] },
        },
      }),
      devPrisma.customerLaundryWalletLedger.count({
        where: {
          tenantId: synced.newTenantId,
          ledgerType: 'ADJUSTMENT',
          paymentMethod: null,
        },
      }),
    ]);

    if (baselineBefore && JSON.stringify(baselineBefore) !== JSON.stringify(baselineAfter)) {
      throw new Error(
        `VERIFIKASI INTEGRITAS GAGAL: Baseline ${PROTECTED_OWNER_EMAIL} berubah! ` +
          `Before=${JSON.stringify(baselineBefore)} After=${JSON.stringify(baselineAfter)}`
      );
    }

    const devDepositCustomers = devCustomers.filter((c) => c.laundryWallet !== null);
    const devRegularCustomers = devCustomers.filter((c) => c.laundryWallet === null);
    const devTotalBalance = devDepositCustomers.reduce(
      (sum, c) => sum + Number(c.laundryWallet?.balanceAmount || 0),
      0
    );
    const devTotalQuotaKg = devDepositCustomers.reduce(
      (sum, c) => sum + Number(c.laundryWallet?.quotaKg || 0),
      0
    );

    if (
      devServiceCount !== localServices.length ||
      devRackCount !== localRacks.length ||
      devMachineCount !== localMachines.length ||
      devPerfumeCount !== localPerfumes.length ||
      devDepositCustomers.length !== 10 ||
      devRegularCustomers.length !== 10 ||
      devTotalBalance !== 3250000 ||
      devOrderCount !== 0 ||
      devTopupLedgerCount !== 0
    ) {
      throw new Error(
        `VERIFIKASI READ-BACK DEV GAGAL: services=${devServiceCount}/${localServices.length}, ` +
          `racks=${devRackCount}/${localRacks.length}, machines=${devMachineCount}/${localMachines.length}, ` +
          `perfumes=${devPerfumeCount}/${localPerfumes.length}, deposit=${devDepositCustomers.length}, ` +
          `reguler=${devRegularCustomers.length}, balance=${devTotalBalance}, orders=${devOrderCount}, topup=${devTopupLedgerCount}`
      );
    }

    // 5. Uji Login API Langsung ke Server Dev (Render)
    console.log(`\n🔐 Menguji login API langsung ke ${DEV_API_BASE}/auth/login...`);
    const [ownerLoginCheck, outletLoginCheck] = await Promise.all([
      testDevApiLogin(SIM_OWNER_EMAIL, DEFAULT_LOGIN_PASSWORD),
      testDevApiLogin(SIM_OUTLET_EMAIL, DEFAULT_LOGIN_PASSWORD),
    ]);

    console.log('\n================================================================');
    console.log('✅ SINKRONISASI LOKAL -> SERVER DEV (BETA) SELESAI & TERVERIFIKASI');
    console.log('================================================================');
    if (baselineAfter) {
      console.log(
        `Integritas ${PROTECTED_OWNER_EMAIL} : UTUH 100% (users=${baselineAfter.users}, outlets=${baselineAfter.outlets}, ` +
          `services=${baselineAfter.laundryServices}, racks=${baselineAfter.laundryRacks}, machines=${baselineAfter.laundryMachines}, ` +
          `customers=${baselineAfter.customers}, orders=${baselineAfter.orders})`
      );
    }
    console.log(`Tenant Simulasi DEV     : ${SIM_TENANT_SLUG} (${synced.newTenantId})`);
    console.log(`Business / Outlet       : ${devBusinessCount} business, ${devOutletCount} outlet (${synced.newOutletCode})`);
    console.log(`Layanan / Override      : ${devServiceCount} layanan, ${devOutletPriceCount} outlet price`);
    console.log(`Rak / Mesin / Parfum    : ${devRackCount} rak, ${devMachineCount} mesin, ${devPerfumeCount} parfum`);
    console.log(`Pelanggan               : ${devDepositCustomers.length} Deposit + ${devRegularCustomers.length} Reguler`);
    console.log(`Saldo & Kuota Deposit   : Rp ${devTotalBalance.toLocaleString('id-ID')} & ${devTotalQuotaKg} Kg`);
    console.log(`Order / Payment / Topup : ${devOrderCount} order, ${devPaymentCount} payment, ${devTopupLedgerCount} TOPUP_* (ADJUSTMENT non-kas: ${devAdjustmentNullCount})`);
    console.log(`Omzet & Kas Masuk Riil  : Rp 0 (bersih)`);
    console.log('----------------------------------------------------------------');
    console.log('HASIL UJI LOGIN API SERVER DEV:');
    console.log(
      `  • [${ownerLoginCheck.role}] ${ownerLoginCheck.email} -> HTTP ${ownerLoginCheck.httpStatus} OK (tenant=${ownerLoginCheck.tenantSlug})`
    );
    console.log(
      `  • [${outletLoginCheck.role}] ${outletLoginCheck.email} -> HTTP ${outletLoginCheck.httpStatus} OK (tenant=${outletLoginCheck.tenantSlug})`
    );
    console.log('----------------------------------------------------------------');
    console.log('USER TERDAFTAR DI TENANT SIMULASI DEV:');
    for (const u of devSimUsers) {
      console.log(`  • [${u.role}] ${u.email} | code=${u.userCode} | outletId=${u.outletId ?? 'ALL (Owner)'}`);
    }
    console.log('================================================================\n');
  } finally {
    await Promise.allSettled([localPrisma.$disconnect(), devPrisma.$disconnect()]);
  }
}

main().catch((err) => {
  console.error('\n❌ ERROR SINKRONISASI SIMULASI LOKAL KE DEV:', err);
  process.exitCode = 1;
});
