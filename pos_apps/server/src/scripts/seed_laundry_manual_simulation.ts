import 'dotenv/config';
import bcrypt from 'bcryptjs';
import {
  BusinessVertical,
  BusinessVerticalMode,
  CustomerTier,
  InvoiceStatus,
  Prisma,
  Role,
  StorageLocationType,
  TenantStatus,
} from '@prisma/client';
import { prisma } from '../config/prisma';

const REMOTE_API_BASE = (
  process.env.SIM_SOURCE_API_URL || 'https://wellpos-api-dev.onrender.com/api'
).replace(/\/+$/, '');
const SOURCE_OWNER_EMAIL = 'owner.laundry@wellpos.id';
const SOURCE_OWNER_PASSWORD = process.env.SIM_SOURCE_PASSWORD || 'pastiwell789';

const SIM_TENANT_SLUG = 'well-laundry-sim-manual';
const SIM_BUSINESS_SLUG = 'well-laundry-simulasi';
const SIM_OWNER_EMAIL = 'owner.simulasi.laundry@wellpos.id';
const SIM_OUTLET_EMAIL = 'outlet.simulasi.laundry@wellpos.id';
const DEFAULT_PASSWORD = 'pastiwell789';
const DEFAULT_PIN = '123456';

interface DepositCustomerSeed {
  code: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  tier: CustomerTier;
  balanceAmount: number;
  quotaKg: number;
}

interface RegularCustomerSeed {
  code: string;
  name: string;
  phone: string;
  email: string;
  address: string;
}

interface RemoteOutlet {
  id: string;
  name: string;
  code?: string | null;
  timezone?: string | null;
  industries?: unknown;
  receiptConfig?: unknown;
  feesConfig?: unknown;
  channelsConfig?: unknown;
  paymentConfig?: unknown;
  loyaltyConfig?: unknown;
  attendanceConfig?: unknown;
  laundryStages?: unknown;
  laundryDeliveryConfig?: unknown;
  laundryCommissionConfig?: unknown;
  laundryDepositConfig?: unknown;
  operatingHoursConfig?: unknown;
}

interface RemoteLaundryService {
  id: string;
  name: string;
  category: string;
  unit: string;
  price: number | string;
  basePrice?: number | string;
  priceOverride?: number | string | null;
  minOrderQty?: number | string | null;
  durationHours?: number | string | null;
  expressMultiplier?: number | string | null;
  baseExpressMultiplier?: number | string | null;
  expressMultiplierOverride?: number | string | null;
  description?: string | null;
  stages?: unknown;
  isActive?: boolean;
  isAvailableAtOutlet?: boolean;
}

interface RemoteLaundryRack {
  id: string;
  code: string;
  name: string;
  category?: string | null;
  capacity?: number | string | null;
  locationNote?: string | null;
  isActive?: boolean;
}

interface RemoteLaundryMachine {
  id: string;
  code: string;
  name: string;
  machineType?: string | null;
  capacityKg?: number | string | null;
  status?: string | null;
}

interface RemoteLaundryPerfume {
  id: string;
  outletId?: string | null;
  name: string;
  extraPrice?: number | string | null;
  usageQtyPerUnit?: number | string | null;
  usageBasis?: string | null;
  isActive?: boolean;
  isDefault?: boolean;
  sortOrder?: number | null;
}

interface RemoteLaundryCategory {
  key: string;
  label: string;
  isPinned?: boolean;
  sortOrder?: number;
}

interface RemoteMasterPayload {
  sourceOutlet: RemoteOutlet;
  rawServiceCount: number;
  services: RemoteLaundryService[];
  racks: RemoteLaundryRack[];
  machines: RemoteLaundryMachine[];
  perfumes: RemoteLaundryPerfume[];
  categories: RemoteLaundryCategory[];
  stageSettings: unknown[];
  depositConfig: unknown;
  deliveryConfig: unknown;
}

const DEPOSIT_CUSTOMERS: DepositCustomerSeed[] = [
  {
    code: 'CUST-DEP-01',
    name: 'Andi Pratama (Deposit)',
    phone: '+6281210000001',
    email: 'cust.deposit1@simulasi.local',
    address: 'Jl. Kemang Timur No. 12, Jakarta Selatan',
    tier: CustomerTier.GOLD,
    balanceAmount: 250000,
    quotaKg: 15,
  },
  {
    code: 'CUST-DEP-02',
    name: 'Siti Rahmawati (Deposit)',
    phone: '+6281210000002',
    email: 'cust.deposit2@simulasi.local',
    address: 'Jl. Bangka Raya No. 28, Mampang Prapatan, Jakarta Selatan',
    tier: CustomerTier.PLATINUM,
    balanceAmount: 500000,
    quotaKg: 30,
  },
  {
    code: 'CUST-DEP-03',
    name: 'Bambang Wijaya (Deposit)',
    phone: '+6281210000003',
    email: 'cust.deposit3@simulasi.local',
    address: 'Jl. Cipete Raya No. 45, Cilandak, Jakarta Selatan',
    tier: CustomerTier.SILVER,
    balanceAmount: 150000,
    quotaKg: 10,
  },
  {
    code: 'CUST-DEP-04',
    name: 'Dewi Anggraini (Deposit)',
    phone: '+6281210000004',
    email: 'cust.deposit4@simulasi.local',
    address: 'Jl. Darmawangsa VI No. 7, Kebayoran Baru, Jakarta Selatan',
    tier: CustomerTier.GOLD,
    balanceAmount: 300000,
    quotaKg: 20,
  },
  {
    code: 'CUST-DEP-05',
    name: 'Fajar Nugroho (Deposit)',
    phone: '+6281210000005',
    email: 'cust.deposit5@simulasi.local',
    address: 'Jl. Radio Dalam No. 19, Gandaria, Jakarta Selatan',
    tier: CustomerTier.SILVER,
    balanceAmount: 200000,
    quotaKg: 15,
  },
  {
    code: 'CUST-DEP-06',
    name: 'Maya Puspitasari (Deposit)',
    phone: '+6281210000006',
    email: 'cust.deposit6@simulasi.local',
    address: 'Jl. Senopati No. 88, Kebayoran Baru, Jakarta Selatan',
    tier: CustomerTier.PLATINUM,
    balanceAmount: 450000,
    quotaKg: 25,
  },
  {
    code: 'CUST-DEP-07',
    name: 'Reza Mahendra (Deposit)',
    phone: '+6281210000007',
    email: 'cust.deposit7@simulasi.local',
    address: 'Jl. Pejaten Barat No. 33, Pasar Minggu, Jakarta Selatan',
    tier: CustomerTier.GOLD,
    balanceAmount: 350000,
    quotaKg: 20,
  },
  {
    code: 'CUST-DEP-08',
    name: 'Nadia Kartika (Deposit)',
    phone: '+6281210000008',
    email: 'cust.deposit8@simulasi.local',
    address: 'Jl. Tebet Barat Dalam No. 14, Tebet, Jakarta Selatan',
    tier: CustomerTier.SILVER,
    balanceAmount: 150000,
    quotaKg: 10,
  },
  {
    code: 'CUST-DEP-09',
    name: 'Hendra Gunawan (Deposit)',
    phone: '+6281210000009',
    email: 'cust.deposit9@simulasi.local',
    address: 'Jl. Fatmawati Raya No. 61, Cilandak, Jakarta Selatan',
    tier: CustomerTier.GOLD,
    balanceAmount: 400000,
    quotaKg: 25,
  },
  {
    code: 'CUST-DEP-10',
    name: 'Lestari Wulandari (Deposit)',
    phone: '+6281210000010',
    email: 'cust.deposit10@simulasi.local',
    address: 'Jl. Gandaria I No. 5, Kebayoran Baru, Jakarta Selatan',
    tier: CustomerTier.PLATINUM,
    balanceAmount: 500000,
    quotaKg: 30,
  },
];

const REGULAR_CUSTOMERS: RegularCustomerSeed[] = [
  {
    code: 'CUST-REG-01',
    name: 'Rina Kusuma (Reguler)',
    phone: '+6281220000001',
    email: 'cust.reguler1@simulasi.local',
    address: 'Jl. Ampera Raya No. 18, Jakarta Selatan',
  },
  {
    code: 'CUST-REG-02',
    name: 'Dedi Kurniawan (Reguler)',
    phone: '+6281220000002',
    email: 'cust.reguler2@simulasi.local',
    address: 'Jl. Benda Raya No. 22, Kemang, Jakarta Selatan',
  },
  {
    code: 'CUST-REG-03',
    name: 'Putri Ayu (Reguler)',
    phone: '+6281220000003',
    email: 'cust.reguler3@simulasi.local',
    address: 'Jl. Panglima Polim No. 9, Kebayoran Baru, Jakarta Selatan',
  },
  {
    code: 'CUST-REG-04',
    name: 'Agus Setiawan (Reguler)',
    phone: '+6281220000004',
    email: 'cust.reguler4@simulasi.local',
    address: 'Jl. Warung Buncit No. 41, Pancoran, Jakarta Selatan',
  },
  {
    code: 'CUST-REG-05',
    name: 'Tia Permata (Reguler)',
    phone: '+6281220000005',
    email: 'cust.reguler5@simulasi.local',
    address: 'Jl. Kalibata Timur No. 17, Pancoran, Jakarta Selatan',
  },
  {
    code: 'CUST-REG-06',
    name: 'Yoga Saputra (Reguler)',
    phone: '+6281220000006',
    email: 'cust.reguler6@simulasi.local',
    address: 'Jl. Cilandak Tengah No. 30, Cilandak, Jakarta Selatan',
  },
  {
    code: 'CUST-REG-07',
    name: 'Fitri Handayani (Reguler)',
    phone: '+6281220000007',
    email: 'cust.reguler7@simulasi.local',
    address: 'Jl. Lenteng Agung No. 55, Jagakarsa, Jakarta Selatan',
  },
  {
    code: 'CUST-REG-08',
    name: 'Ilham Ramadhan (Reguler)',
    phone: '+6281220000008',
    email: 'cust.reguler8@simulasi.local',
    address: 'Jl. Pasar Minggu No. 8, Jakarta Selatan',
  },
  {
    code: 'CUST-REG-09',
    name: 'Sari Oktaviani (Reguler)',
    phone: '+6281220000009',
    email: 'cust.reguler9@simulasi.local',
    address: 'Jl. Pondok Indah No. 25, Kebayoran Lama, Jakarta Selatan',
  },
  {
    code: 'CUST-REG-10',
    name: 'Bagus Santoso (Reguler)',
    phone: '+6281220000010',
    email: 'cust.reguler10@simulasi.local',
    address: 'Jl. Kuningan Barat No. 11, Mampang Prapatan, Jakarta Selatan',
  },
];

function validateLocalDatabaseGuardrail(): { host: string; port: string; database: string } {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error('FATAL: DATABASE_URL tidak ditemukan pada environment variables.');
  }

  let parsed: URL;
  try {
    parsed = new URL(dbUrl);
  } catch {
    throw new Error('FATAL: DATABASE_URL tidak valid dan gagal diparsing.');
  }

  const host = (parsed.hostname || '').toLowerCase();
  const port = parsed.port || '(default)';
  const database = parsed.pathname.replace(/^\//, '') || '(unknown)';

  console.log('================================================================');
  console.log('LOCAL DATABASE GUARDRAIL CHECK (SECRET-SAFE)');
  console.log(`  Protocol : ${parsed.protocol.replace(':', '')}`);
  console.log(`  Host     : ${parsed.hostname}`);
  console.log(`  Port     : ${port}`);
  console.log(`  Database : ${database}`);
  console.log('================================================================');

  if (host !== 'localhost' && host !== '127.0.0.1') {
    throw new Error(
      `FATAL GUARDRAIL ABORT: DATABASE_URL mengarah ke host non-lokal ("${parsed.hostname}"). ` +
        'Skrip ini HANYA diizinkan menulis/menghapus data pada PostgreSQL lokal (localhost / 127.0.0.1).'
    );
  }

  console.log('  ✅ Guardrail lolos: target database dikonfirmasi PostgreSQL lokal.\n');
  return { host, port, database };
}

function toJsonInput(val: unknown): Prisma.InputJsonValue | undefined {
  if (val === null || val === undefined) return undefined;
  return val as Prisma.InputJsonValue;
}

function toDecimal(val: number | string | null | undefined, fallback = 0): Prisma.Decimal {
  if (val === null || val === undefined || val === '') {
    return new Prisma.Decimal(fallback);
  }
  const n = Number(val);
  return new Prisma.Decimal(Number.isFinite(n) ? n : fallback);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry<T>(
  url: string,
  options: { method: 'GET' | 'POST'; headers?: Record<string, string>; body?: string },
  label: string,
  maxAttempts = 4
): Promise<T> {
  if (options.method !== 'GET' && !(options.method === 'POST' && url.endsWith('/auth/login'))) {
    throw new Error(`SAFETY ABORT: Hanya login POST dan request GET read-only yang diizinkan ke server dev (${url}).`);
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      try {
        const res = await fetch(url, {
          method: options.method,
          headers: options.headers,
          body: options.body,
          signal: controller.signal,
        });

        if ([502, 503, 504].includes(res.status) && attempt < maxAttempts) {
          console.log(`   ⏳ ${label} menerima HTTP ${res.status} (kemungkinan cold start Render), retry ${attempt}/${maxAttempts}...`);
          await sleep(2500 * attempt);
          continue;
        }

        const text = await res.text();
        let json: any = null;
        try {
          json = text ? JSON.parse(text) : null;
        } catch {
          json = null;
        }

        if (!res.ok) {
          throw new Error(
            `${label} gagal HTTP ${res.status}: ${json?.message || text.slice(0, 200) || res.statusText}`
          );
        }

        return json as T;
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt < maxAttempts && !msg.includes('gagal HTTP 4')) {
        console.log(`   ⏳ ${label} gagal sementara (${msg}), retry ${attempt}/${maxAttempts}...`);
        await sleep(2500 * attempt);
        continue;
      }
      throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`${label} gagal setelah ${maxAttempts} percobaan.`);
}

async function fetchRemoteBetaMasterData(): Promise<RemoteMasterPayload> {
  console.log(`🌐 Mengambil data master READ-ONLY dari ${REMOTE_API_BASE} (${SOURCE_OWNER_EMAIL})...`);

  const loginRes = await fetchJsonWithRetry<{ status?: string; data?: { token?: string; user?: { email?: string } } }>(
    `${REMOTE_API_BASE}/auth/login`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: SOURCE_OWNER_EMAIL, password: SOURCE_OWNER_PASSWORD }),
    },
    'POST /auth/login'
  );

  const token = loginRes?.data?.token;
  if (!token) {
    throw new Error('Login read-only ke beta.wellpos.id tidak mengembalikan JWT token.');
  }
  console.log(`   ✅ Login read-only berhasil sebagai ${loginRes?.data?.user?.email || SOURCE_OWNER_EMAIL}`);

  const authHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };

  const outletsRes = await fetchJsonWithRetry<{ data?: RemoteOutlet[] }>(
    `${REMOTE_API_BASE}/outlets`,
    { method: 'GET', headers: authHeaders },
    'GET /outlets'
  );
  const outlets = Array.isArray(outletsRes?.data) ? outletsRes.data : [];
  if (outlets.length === 0) {
    throw new Error('GET /outlets pada server sumber mengembalikan 0 outlet.');
  }

  const sourceOutlet =
    outlets.find((o) => Array.isArray(o.industries) && o.industries.includes('LAUNDRY')) ||
    outlets.find((o) => o.name.toLowerCase().includes('laundry')) ||
    outlets[0];

  console.log(`   ✅ Outlet sumber terpilih: "${sourceOutlet.name}" (${sourceOutlet.id})`);

  const outletQuery = `outletId=${encodeURIComponent(sourceOutlet.id)}`;

  const [
    servicesRes,
    racksRes,
    machinesRes,
    perfumesRes,
    categoriesRes,
    stageSettingsRes,
    depositConfigRes,
    deliveryConfigRes,
  ] = await Promise.all([
    fetchJsonWithRetry<{ data?: RemoteLaundryService[] }>(
      `${REMOTE_API_BASE}/laundry/services?${outletQuery}`,
      { method: 'GET', headers: authHeaders },
      'GET /laundry/services'
    ),
    fetchJsonWithRetry<{ data?: RemoteLaundryRack[] }>(
      `${REMOTE_API_BASE}/laundry/racks?${outletQuery}`,
      { method: 'GET', headers: authHeaders },
      'GET /laundry/racks'
    ),
    fetchJsonWithRetry<{ data?: RemoteLaundryMachine[] }>(
      `${REMOTE_API_BASE}/laundry/machines?${outletQuery}`,
      { method: 'GET', headers: authHeaders },
      'GET /laundry/machines'
    ),
    fetchJsonWithRetry<{ data?: RemoteLaundryPerfume[] }>(
      `${REMOTE_API_BASE}/laundry/perfumes?${outletQuery}`,
      { method: 'GET', headers: authHeaders },
      'GET /laundry/perfumes'
    ),
    fetchJsonWithRetry<{ data?: RemoteLaundryCategory[] }>(
      `${REMOTE_API_BASE}/laundry/categories`,
      { method: 'GET', headers: authHeaders },
      'GET /laundry/categories'
    ),
    fetchJsonWithRetry<{ data?: unknown[] }>(
      `${REMOTE_API_BASE}/laundry/stage-settings?${outletQuery}`,
      { method: 'GET', headers: authHeaders },
      'GET /laundry/stage-settings'
    ),
    fetchJsonWithRetry<{ data?: { config?: unknown } | unknown }>(
      `${REMOTE_API_BASE}/laundry/deposit-config?${outletQuery}`,
      { method: 'GET', headers: authHeaders },
      'GET /laundry/deposit-config'
    ),
    fetchJsonWithRetry<{ data?: unknown }>(
      `${REMOTE_API_BASE}/laundry/delivery-config?${outletQuery}`,
      { method: 'GET', headers: authHeaders },
      'GET /laundry/delivery-config'
    ),
  ]);

  const rawServices = Array.isArray(servicesRes?.data) ? servicesRes.data : [];
  const activeServices = rawServices.filter((s) => s.isActive !== false && s.isAvailableAtOutlet !== false);
  const activeRacks = (Array.isArray(racksRes?.data) ? racksRes.data : []).filter((r) => r.isActive !== false);
  const machines = Array.isArray(machinesRes?.data) ? machinesRes.data : [];
  const activePerfumes = (Array.isArray(perfumesRes?.data) ? perfumesRes.data : []).filter((p) => p.isActive !== false);
  const categories = (Array.isArray(categoriesRes?.data) ? categoriesRes.data : []).map((c, idx) => ({
    key: c.key,
    label: c.label,
    isPinned: Boolean(c.isPinned),
    sortOrder: typeof c.sortOrder === 'number' ? c.sortOrder : idx,
  }));
  const stageSettings = Array.isArray(stageSettingsRes?.data) ? stageSettingsRes.data : [];
  const depositRaw = depositConfigRes?.data as any;
  const depositConfig = depositRaw && typeof depositRaw === 'object' && 'config' in depositRaw
    ? depositRaw.config
    : (depositRaw ?? sourceOutlet.laundryDepositConfig);
  const deliveryConfig = deliveryConfigRes?.data ?? sourceOutlet.laundryDeliveryConfig;

  if (activeServices.length === 0) {
    throw new Error('Master layanan aktif dari beta.wellpos.id berjumlah 0; proses dibatalkan sebelum menyentuh DB lokal.');
  }

  console.log(
    `   ✅ Data beta.wellpos.id siap: ${activeServices.length} layanan aktif (dari ${rawServices.length} total), ` +
      `${activeRacks.length} rak, ${machines.length} mesin, ${activePerfumes.length} parfum, ` +
      `${categories.length} kategori, ${stageSettings.length} tahapan.`
  );

  return {
    sourceOutlet,
    rawServiceCount: rawServices.length,
    services: activeServices,
    racks: activeRacks,
    machines,
    perfumes: activePerfumes,
    categories,
    stageSettings,
    depositConfig,
    deliveryConfig,
  };
}

async function deleteTenantCompletely(tx: Prisma.TransactionClient, targetTenantId: string, label: string) {
  console.log(`   🧹 Menghapus seluruh data tenant lokal [${label}] (id=${targetTenantId})...`);

  // Cek apakah tabel legacy hold_orders ada di DB lokal sebelum melakukan delete raw
  const holdOrdersCheck = await tx.$queryRaw<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'hold_orders'
    ) AS exists
  `;
  if (holdOrdersCheck[0]?.exists) {
    await tx.$executeRaw`DELETE FROM "hold_orders" WHERE tenant_id = ${targetTenantId}`;
  }

  // 1. Transaksi & Operasional Laundry / POS (anak terdalam ke induk)
  await tx.laundryStageLog.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryBatchItem.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryBatch.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryOrderItemTrack.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryIncident.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryCustomerFeedback.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryLostAndFound.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryPickupRequest.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryOrderDetail.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryTransferItem.deleteMany({ where: { manifest: { tenantId: targetTenantId } } });
  await tx.laundryTransferManifest.deleteMany({ where: { tenantId: targetTenantId } });

  await tx.customerLaundryWalletLedger.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.customerLaundryWallet.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.customerDebtPayment.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.customerDebt.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.customerPointLedger.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.promotionUsage.deleteMany({ where: { tenantId: targetTenantId } });

  await tx.refundItem.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.refund.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.paymentTransaction.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.orderItem.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.order.deleteMany({ where: { tenantId: targetTenantId } });

  await tx.cashMovement.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.shiftCashDeposit.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.staffCashAdvance.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.shift.deleteMany({ where: { tenantId: targetTenantId } });

  await tx.operationalExpense.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.outletBusinessTarget.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryMachineMaintenanceLog.deleteMany({ where: { tenantId: targetTenantId } });

  await tx.notificationDispatchLog.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.notificationAutomationRule.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.persistentAlert.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.alertRuleConfig.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.globalAuditLog.deleteMany({ where: { tenantId: targetTenantId } });

  await tx.attendance.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.staffWorkSchedule.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.workShiftTemplate.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.staffPerformanceReview.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.staffOvertimeRequest.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.staffLeaveRequest.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.staffPayrollSlip.deleteMany({ where: { tenantId: targetTenantId } });

  // 2. Katalog, Inventori & Master Laundry
  await tx.inventoryLedger.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.inventoryBalance.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.stockTransferItem.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.stockTransfer.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.purchaseOrderItem.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.purchaseOrder.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.purchaseRequestItem.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.purchaseRequest.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.supplierInvoicePayment.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.supplierInvoice.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.supplier.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.inventoryBatch.deleteMany({ where: { tenantId: targetTenantId } });

  await tx.laundryServiceBomItem.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryServiceOutletPrice.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryServicePriceHistory.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryService.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryRack.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryMachine.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.laundryPerfume.deleteMany({ where: { tenantId: targetTenantId } });

  await tx.modifierRecipeEffect.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.productModifierGroup.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.modifierItem.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.modifierGroup.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.recipeItem.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.recipe.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.promotionItem.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.productBundleItem.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.productPriceTier.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.outletProduct.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.productVariant.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.product.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.category.updateMany({ where: { tenantId: targetTenantId }, data: { parentId: null } });
  await tx.category.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.inventoryItem.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.storageLocation.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.promotion.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.customer.deleteMany({ where: { tenantId: targetTenantId } });

  // 3. SaaS, User, Outlet, Business, Tenant
  await tx.idempotencyRecord.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.saaSPayment.deleteMany({ where: { invoice: { tenantId: targetTenantId } } });
  await tx.saaSInvoice.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.tenantSubscription.deleteMany({ where: { tenantId: targetTenantId } });

  await tx.user.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.outlet.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.business.deleteMany({ where: { tenantId: targetTenantId } });
  await tx.tenant.delete({ where: { id: targetTenantId } });

  console.log(`   ✅ Tenant [${label}] (${targetTenantId}) berhasil dihapus total.`);
}

async function main() {
  // 1. Validasi Target Database Lokal (Hard Guardrail sebelum apa pun)
  validateLocalDatabaseGuardrail();

  // 2. Ambil Data Master Read-Only dari beta.wellpos.id (gagal = abort sebelum mutasi lokal)
  const remote = await fetchRemoteBetaMasterData();
  const { sourceOutlet } = remote;

  // 3. Kumpulkan seluruh tenant lokal lama yang harus dibersihkan
  const [localOldOwnerUsers, localSimTenant, localOrphanSimUsers] = await Promise.all([
    prisma.user.findMany({
      where: { email: { equals: SOURCE_OWNER_EMAIL, mode: 'insensitive' } },
      select: { id: true, email: true, tenantId: true, tenant: { select: { slug: true, name: true } } },
    }),
    prisma.tenant.findUnique({
      where: { slug: SIM_TENANT_SLUG },
      select: { id: true, slug: true, name: true },
    }),
    prisma.user.findMany({
      where: {
        OR: [
          { email: { equals: SIM_OWNER_EMAIL, mode: 'insensitive' } },
          { email: { equals: SIM_OUTLET_EMAIL, mode: 'insensitive' } },
        ],
      },
      select: { id: true, email: true, tenantId: true, tenant: { select: { slug: true, name: true } } },
    }),
  ]);

  const tenantsToPurge = new Map<string, string>();
  for (const u of localOldOwnerUsers) {
    tenantsToPurge.set(u.tenantId, `old-source:${u.tenant.slug}`);
  }
  if (localSimTenant) {
    tenantsToPurge.set(localSimTenant.id, `old-sim:${localSimTenant.slug}`);
  }
  for (const u of localOrphanSimUsers) {
    if (!tenantsToPurge.has(u.tenantId)) {
      tenantsToPurge.set(u.tenantId, `orphan-sim:${u.tenant.slug}`);
    }
  }

  console.log(`\n🗑️  Target penghapusan lokal (${tenantsToPurge.size} tenant):`);
  if (tenantsToPurge.size === 0) {
    console.log('   (Tidak ada tenant owner.laundry@wellpos.id maupun well-laundry-sim-manual di DB lokal)');
  } else {
    for (const [tid, label] of tenantsToPurge.entries()) {
      console.log(`   - ${label} (${tid})`);
    }
  }

  const [passwordHash, pinHash, voidPinHash] = await Promise.all([
    bcrypt.hash(DEFAULT_PASSWORD, 10),
    bcrypt.hash(DEFAULT_PIN, 10),
    bcrypt.hash('654321', 10),
  ]);

  let proPlan = await prisma.subscriptionPlan.findUnique({ where: { code: 'PRO' } });
  if (!proPlan) {
    proPlan = await prisma.subscriptionPlan.create({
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

  const now = new Date();
  const oneYearLater = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
  const walletExpiry = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000);

  const rawIndustries = Array.isArray(sourceOutlet.industries) ? [...(sourceOutlet.industries as string[])] : [];
  if (!rawIndustries.includes('LAUNDRY')) {
    rawIndustries.push('LAUNDRY');
  }

  const effectiveStages =
    remote.stageSettings.length > 0 ? remote.stageSettings : sourceOutlet.laundryStages;

  // 4. Jalankan penghapusan lokal + seeding simulasi manual dalam 1 transaksi atomik
  const seeded = await prisma.$transaction(
    async (tx) => {
      // Hapus total tenant lama (owner.laundry@wellpos.id + simulasi lama)
      for (const [tid, label] of tenantsToPurge.entries()) {
        await deleteTenantCompletely(tx, tid, label);
      }

      await tx.emailVerification.deleteMany({
        where: {
          email: { in: [SOURCE_OWNER_EMAIL, SIM_OWNER_EMAIL, SIM_OUTLET_EMAIL] },
        },
      });

      // A. Tenant Simulasi Baru
      const newTenant = await tx.tenant.create({
        data: {
          name: 'Well Laundry Simulasi Manual',
          slug: SIM_TENANT_SLUG,
          businessVertical: BusinessVertical.SERVICES,
          businessType: 'Laundry & Dry Clean',
          status: TenantStatus.ACTIVE,
          phone: '+6281200009901',
          allowNegativeStock: true,
          enableBatchTracking: false,
          enableRecipeTracking: true,
          laundryStages: toJsonInput(effectiveStages),
          laundryCategories: toJsonInput(remote.categories),
        },
      });

      // B. Business (Kompatibel Owner Multi-Business Hub)
      const newBusiness = await tx.business.create({
        data: {
          tenantId: newTenant.id,
          name: 'Well Laundry Simulasi',
          slug: SIM_BUSINESS_SLUG,
          vertical: BusinessVerticalMode.LAUNDRY,
          subCategory: 'Laundry & Dry Clean',
          isActive: true,
        },
      });

      // C. Outlet Simulasi Baru (clone config JSON dari outlet beta.wellpos.id)
      const newOutlet = await tx.outlet.create({
        data: {
          tenantId: newTenant.id,
          businessId: newBusiness.id,
          name: 'Well Laundry Simulasi - Outlet Pusat',
          code: 'SIM-OUT-01',
          address: 'Jl. Simulasi Laundry No. 1, Jakarta Selatan',
          phone: '+6281200009901',
          isWarehouse: false,
          isWorkshop: false,
          timezone: sourceOutlet.timezone || 'Asia/Jakarta',
          industries: rawIndustries as Prisma.InputJsonValue,
          receiptConfig: toJsonInput(sourceOutlet.receiptConfig),
          feesConfig: toJsonInput(sourceOutlet.feesConfig),
          channelsConfig: toJsonInput(sourceOutlet.channelsConfig),
          paymentConfig: toJsonInput(sourceOutlet.paymentConfig),
          loyaltyConfig: toJsonInput(sourceOutlet.loyaltyConfig),
          attendanceConfig: toJsonInput(sourceOutlet.attendanceConfig),
          laundryStages: toJsonInput(effectiveStages),
          laundryDeliveryConfig: toJsonInput(remote.deliveryConfig),
          laundryCommissionConfig: toJsonInput(sourceOutlet.laundryCommissionConfig),
          laundryDepositConfig: toJsonInput(remote.depositConfig),
          operatingHoursConfig: toJsonInput(sourceOutlet.operatingHoursConfig),
          isActive: true,
        },
      });

      // D. StorageLocation Default
      await tx.storageLocation.create({
        data: {
          tenantId: newTenant.id,
          outletId: newOutlet.id,
          name: 'Area Operasional & Gudang Outlet',
          type: StorageLocationType.STOREFRONT,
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
      await tx.saaSInvoice.create({
        data: {
          invoiceNumber: `INV-SIM-${invStamp}-${Math.floor(1000 + Math.random() * 9000)}`,
          tenantId: newTenant.id,
          planId: proPlan!.id,
          amount: new Prisma.Decimal(150000),
          tokenAmount: 500,
          discountAmount: new Prisma.Decimal(0),
          notes: 'Aktivasi Akun Simulasi Manual Laundry + 500 Token Transaksi',
          status: InvoiceStatus.PAID,
          dueDate: now,
          paidAt: now,
          paymentGateway: 'SIMULATION_SEEDER',
        },
      });

      // F. Akun Owner & Akun Kasir Outlet
      const ownerUser = await tx.user.create({
        data: {
          tenantId: newTenant.id,
          outletId: null,
          userCode: '00001',
          name: 'Owner Simulasi Laundry',
          email: SIM_OWNER_EMAIL,
          phone: '+6281200009901',
          passwordHash,
          pinHash,
          voidPinHash,
          role: Role.OWNER,
          isActive: true,
          tokenVersion: 1,
        },
      });

      const outletUser = await tx.user.create({
        data: {
          tenantId: newTenant.id,
          outletId: newOutlet.id,
          userCode: '10001',
          name: 'Kasir Outlet Simulasi',
          email: SIM_OUTLET_EMAIL,
          phone: '+6281200009902',
          passwordHash,
          pinHash,
          voidPinHash: null,
          role: Role.CASHIER,
          canCashOut: true,
          isActive: true,
          tokenVersion: 1,
        },
      });

      // G. Kloning Layanan Aktif + OutletPrice Override
      let clonedServiceCount = 0;
      let clonedOutletPriceCount = 0;
      for (const svc of remote.services) {
        const createdSvc = await tx.laundryService.create({
          data: {
            tenantId: newTenant.id,
            name: svc.name,
            category: svc.category,
            unit: svc.unit,
            price: toDecimal(svc.basePrice ?? svc.price, 0),
            minOrderQty: toDecimal(svc.minOrderQty, 1),
            durationHours: Math.max(1, Math.round(Number(svc.durationHours ?? 24))),
            expressMultiplier: toDecimal(svc.baseExpressMultiplier ?? svc.expressMultiplier, 1.5),
            description: svc.description ?? null,
            stages: toJsonInput(svc.stages),
            isActive: true,
          },
        });
        clonedServiceCount++;

        if (svc.priceOverride !== null && svc.priceOverride !== undefined ||
            svc.expressMultiplierOverride !== null && svc.expressMultiplierOverride !== undefined) {
          await tx.laundryServiceOutletPrice.create({
            data: {
              tenantId: newTenant.id,
              laundryServiceId: createdSvc.id,
              outletId: newOutlet.id,
              priceOverride:
                svc.priceOverride !== null && svc.priceOverride !== undefined
                  ? toDecimal(svc.priceOverride)
                  : null,
              expressMultiplierOverride:
                svc.expressMultiplierOverride !== null && svc.expressMultiplierOverride !== undefined
                  ? toDecimal(svc.expressMultiplierOverride)
                  : null,
              isAvailable: true,
            },
          });
          clonedOutletPriceCount++;
        }
      }

      // H. Kloning Rak Aktif
      let clonedRackCount = 0;
      for (const rack of remote.racks) {
        await tx.laundryRack.create({
          data: {
            tenantId: newTenant.id,
            outletId: newOutlet.id,
            code: rack.code,
            name: rack.name,
            category: rack.category || undefined,
            capacity: Number(rack.capacity ?? 20),
            locationNote: rack.locationNote ?? null,
            isActive: true,
          },
        });
        clonedRackCount++;
      }

      // I. Kloning Mesin (atau fallback jika sumber belum punya mesin)
      let clonedMachineCount = 0;
      if (remote.machines.length === 0) {
        const fallbackMachines = [
          { code: 'WSH-01', name: 'Mesin Cuci LG Front Load 1', machineType: 'WASHER', capacityKg: 15 },
          { code: 'WSH-02', name: 'Mesin Cuci LG Front Load 2', machineType: 'WASHER', capacityKg: 15 },
          { code: 'DRY-01', name: 'Mesin Pengering SpeedQueen 1', machineType: 'DRYER', capacityKg: 15 },
          { code: 'DRY-02', name: 'Mesin Pengering SpeedQueen 2', machineType: 'DRYER', capacityKg: 15 },
        ];
        for (const m of fallbackMachines) {
          await tx.laundryMachine.create({
            data: {
              tenantId: newTenant.id,
              outletId: newOutlet.id,
              code: m.code,
              name: m.name,
              machineType: m.machineType,
              capacityKg: new Prisma.Decimal(m.capacityKg),
              status: 'ACTIVE',
            },
          });
          clonedMachineCount++;
        }
      } else {
        for (const m of remote.machines) {
          await tx.laundryMachine.create({
            data: {
              tenantId: newTenant.id,
              outletId: newOutlet.id,
              code: m.code,
              name: m.name,
              machineType: m.machineType || 'WASHER',
              capacityKg: toDecimal(m.capacityKg, 10),
              status: m.status || 'ACTIVE',
            },
          });
          clonedMachineCount++;
        }
      }

      // J. Kloning Parfum Aktif
      let clonedPerfumeCount = 0;
      for (const p of remote.perfumes) {
        await tx.laundryPerfume.create({
          data: {
            tenantId: newTenant.id,
            outletId: p.outletId ? newOutlet.id : null,
            name: p.name,
            extraPrice: toDecimal(p.extraPrice, 0),
            inventoryItemId: null,
            usageQtyPerUnit: p.usageQtyPerUnit !== null && p.usageQtyPerUnit !== undefined
              ? toDecimal(p.usageQtyPerUnit)
              : undefined,
            usageBasis: p.usageBasis ?? 'PER_ORDER',
            isActive: true,
            isDefault: Boolean(p.isDefault),
            sortOrder: Number(p.sortOrder ?? 0),
          },
        });
        clonedPerfumeCount++;
      }

      // K. 10 Customer Deposit (Wallet + Ledger ADJUSTMENT Non-Kas agar Kas Masuk Riil = Rp 0)
      for (const dc of DEPOSIT_CUSTOMERS) {
        const cust = await tx.customer.create({
          data: {
            tenantId: newTenant.id,
            code: dc.code,
            name: dc.name,
            phone: dc.phone,
            email: dc.email,
            address: dc.address,
            tier: dc.tier,
            notes: 'Pelanggan Deposit & Kuota Kiloan (Simulasi Manual)',
          },
        });

        const wallet = await tx.customerLaundryWallet.create({
          data: {
            tenantId: newTenant.id,
            customerId: cust.id,
            balanceAmount: new Prisma.Decimal(dc.balanceAmount),
            quotaKg: new Prisma.Decimal(dc.quotaKg),
            balanceExpiresAt: walletExpiry,
            quotaExpiresAt: walletExpiry,
          },
        });

        await tx.customerLaundryWalletLedger.createMany({
          data: [
            {
              walletId: wallet.id,
              tenantId: newTenant.id,
              outletId: newOutlet.id,
              cashierId: outletUser.id,
              ledgerType: 'ADJUSTMENT',
              deltaAmount: new Prisma.Decimal(dc.balanceAmount),
              balanceBefore: new Prisma.Decimal(0),
              balanceAfter: new Prisma.Decimal(dc.balanceAmount),
              deltaKg: new Prisma.Decimal(0),
              kgBefore: new Prisma.Decimal(0),
              kgAfter: new Prisma.Decimal(0),
              paymentMethod: null,
              notes: 'Saldo awal deposit simulasi manual (non-kas)',
            },
            {
              walletId: wallet.id,
              tenantId: newTenant.id,
              outletId: newOutlet.id,
              cashierId: outletUser.id,
              ledgerType: 'ADJUSTMENT',
              deltaAmount: new Prisma.Decimal(0),
              balanceBefore: new Prisma.Decimal(dc.balanceAmount),
              balanceAfter: new Prisma.Decimal(dc.balanceAmount),
              deltaKg: new Prisma.Decimal(dc.quotaKg),
              kgBefore: new Prisma.Decimal(0),
              kgAfter: new Prisma.Decimal(dc.quotaKg),
              paymentMethod: null,
              notes: 'Kuota kiloan awal simulasi manual (non-kas)',
            },
          ],
        });
      }

      // L. 10 Customer Reguler (Tanpa Wallet)
      for (const rc of REGULAR_CUSTOMERS) {
        await tx.customer.create({
          data: {
            tenantId: newTenant.id,
            code: rc.code,
            name: rc.name,
            phone: rc.phone,
            email: rc.email,
            address: rc.address,
            tier: CustomerTier.BRONZE,
            notes: 'Pelanggan Reguler Non-Deposit (Simulasi Manual)',
          },
        });
      }

      return {
        newTenant,
        newBusiness,
        newOutlet,
        ownerUser,
        outletUser,
        clonedServiceCount,
        clonedOutletPriceCount,
        clonedRackCount,
        clonedMachineCount,
        clonedPerfumeCount,
      };
    },
    { maxWait: 20000, timeout: 90000 }
  );

  // 5. Verifikasi Read-Back Langsung di PostgreSQL Lokal
  const [
    remainingOldOwnerUsers,
    simUsers,
    simBusinessCount,
    simOutletCount,
    simServiceCount,
    simOutletPriceCount,
    simRackCount,
    simMachineCount,
    simPerfumeCount,
    simCustomers,
    simTopupLedgerCount,
    simAdjustmentNullPaymentCount,
    simOrderCount,
  ] = await Promise.all([
    prisma.user.count({ where: { email: { equals: SOURCE_OWNER_EMAIL, mode: 'insensitive' } } }),
    prisma.user.findMany({
      where: { tenantId: seeded.newTenant.id },
      select: { email: true, userCode: true, role: true, outletId: true },
      orderBy: { role: 'asc' },
    }),
    prisma.business.count({ where: { tenantId: seeded.newTenant.id } }),
    prisma.outlet.count({ where: { tenantId: seeded.newTenant.id } }),
    prisma.laundryService.count({ where: { tenantId: seeded.newTenant.id } }),
    prisma.laundryServiceOutletPrice.count({ where: { tenantId: seeded.newTenant.id } }),
    prisma.laundryRack.count({ where: { tenantId: seeded.newTenant.id } }),
    prisma.laundryMachine.count({ where: { tenantId: seeded.newTenant.id } }),
    prisma.laundryPerfume.count({ where: { tenantId: seeded.newTenant.id } }),
    prisma.customer.findMany({
      where: { tenantId: seeded.newTenant.id },
      include: { laundryWallet: true },
      orderBy: { code: 'asc' },
    }),
    prisma.customerLaundryWalletLedger.count({
      where: {
        tenantId: seeded.newTenant.id,
        ledgerType: { in: ['TOPUP_BALANCE', 'TOPUP_QUOTA_KG'] },
      },
    }),
    prisma.customerLaundryWalletLedger.count({
      where: {
        tenantId: seeded.newTenant.id,
        ledgerType: 'ADJUSTMENT',
        paymentMethod: null,
      },
    }),
    prisma.order.count({ where: { tenantId: seeded.newTenant.id } }),
  ]);

  if (remainingOldOwnerUsers !== 0) {
    throw new Error(`VERIFIKASI GAGAL: Masih ada ${remainingOldOwnerUsers} user ${SOURCE_OWNER_EMAIL} di DB lokal.`);
  }
  if (simTopupLedgerCount !== 0) {
    throw new Error(`VERIFIKASI GAGAL: Ditemukan ${simTopupLedgerCount} entri TOPUP_BALANCE/TOPUP_QUOTA_KG di tenant simulasi.`);
  }

  const depositCustomers = simCustomers.filter((c) => c.laundryWallet !== null);
  const regularCustomers = simCustomers.filter((c) => c.laundryWallet === null);
  const totalWalletBalance = depositCustomers.reduce(
    (sum, c) => sum + Number(c.laundryWallet?.balanceAmount || 0),
    0
  );
  const totalWalletQuotaKg = depositCustomers.reduce(
    (sum, c) => sum + Number(c.laundryWallet?.quotaKg || 0),
    0
  );

  if (totalWalletBalance !== 3250000) {
    throw new Error(`VERIFIKASI GAGAL: Total saldo deposit = ${totalWalletBalance}, ekspektasi = 3250000.`);
  }

  console.log('\n================================================================');
  console.log('✅ SEED AKUN SIMULASI MANUAL LAUNDRY SELESAI & TERVERIFIKASI');
  console.log('================================================================');
  console.log(`Sumber Beta (Read-Only) : ${REMOTE_API_BASE}`);
  console.log(`Outlet Sumber           : ${sourceOutlet.name} (${sourceOutlet.id})`);
  console.log(`Sisa User Lama Lokal    : ${remainingOldOwnerUsers} (${SOURCE_OWNER_EMAIL} bersih total)`);
  console.log(`Tenant Simulasi         : ${seeded.newTenant.name} (slug: ${seeded.newTenant.slug})`);
  console.log(`Business / Outlet       : ${simBusinessCount} business, ${simOutletCount} outlet (${seeded.newOutlet.code})`);
  console.log(`Layanan Dikloning       : ${simServiceCount} aktif (outlet override: ${simOutletPriceCount}, raw beta: ${remote.rawServiceCount})`);
  console.log(`Rak / Mesin / Parfum    : ${simRackCount} rak, ${simMachineCount} mesin, ${simPerfumeCount} parfum`);
  console.log(`Kategori / Stages       : ${remote.categories.length} kategori, ${Array.isArray(effectiveStages) ? effectiveStages.length : 0} tahapan`);
  console.log(`Total Pelanggan         : ${simCustomers.length} (${depositCustomers.length} Deposit + ${regularCustomers.length} Reguler)`);
  console.log(`Total Saldo Deposit     : Rp ${totalWalletBalance.toLocaleString('id-ID')} & Kuota ${totalWalletQuotaKg} Kg`);
  console.log(`Wallet Ledger TOPUP_*   : ${simTopupLedgerCount} (ADJUSTMENT non-kas: ${simAdjustmentNullPaymentCount})`);
  console.log(`Order Awal / Omzet      : ${simOrderCount} order | Kas Masuk Riil = Rp 0 | Omzet Bersih Akrual = Rp 0`);
  console.log('----------------------------------------------------------------');
  console.log('KREDENSIAL LOGIN SIMULASI LOKAL:');
  for (const u of simUsers) {
    console.log(
      `  • [${u.role}] ${u.email} | code=${u.userCode} | password=${DEFAULT_PASSWORD} | PIN=${DEFAULT_PIN}`
    );
  }
  console.log('================================================================\n');
}

main()
  .catch((err) => {
    console.error('\n❌ ERROR SEED SIMULASI MANUAL LAUNDRY:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
