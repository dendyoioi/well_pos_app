import path from 'path';
import dotenv from 'dotenv';
import { PrismaClient, Role, BusinessVerticalMode } from '@prisma/client';

// Pastikan HANYA membaca .env lokal (bukan .env.production)
dotenv.config({ path: path.resolve(__dirname, '../../.env'), override: true });

function assertLocalDatabase(): { host: string; port: string; dbName: string } {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error('❌ FATAL: DATABASE_URL tidak ditemukan di pos_apps/server/.env');
    process.exit(1);
  }

  let parsed: URL;
  try {
    parsed = new URL(dbUrl);
  } catch {
    console.error('❌ FATAL: Format DATABASE_URL tidak valid.');
    process.exit(1);
  }

  const host = parsed.hostname;
  const port = parsed.port || '5432';
  const dbName = parsed.pathname.replace(/^\//, '');

  console.log('===============================================================');
  console.log(`🔌 Target Database Host : ${host}:${port}`);
  console.log(`🗄️  Target Database Name : ${dbName}`);
  console.log('===============================================================');

  if (host !== 'localhost' && host !== '127.0.0.1') {
    console.error(
      `🛑 ABORTED: Host database (${host}) BUKAN localhost/127.0.0.1! Script ini hanya boleh dijalankan di database lokal.`
    );
    process.exit(1);
  }

  return { host, port, dbName };
}

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'bisnis-utama';
}

function detectVerticalFromText(texts: Array<string | null | undefined>): BusinessVerticalMode | null {
  const combined = texts.filter(Boolean).join(' ').toUpperCase();
  if (!combined) return null;
  if (/(LAUNDRY|BINATU|KILOAN|DRY\s*CLEAN|CUCI\s*SETRIKA)/.test(combined)) {
    return BusinessVerticalMode.LAUNDRY;
  }
  if (/(RETAIL|MINIMARKET|SUPERMARKET|GROSIR|APOTEK|FASHION|ELEKTRONIK|MART|MINIMART|SWALAYAN)/.test(combined)) {
    return BusinessVerticalMode.RETAIL;
  }
  if (/(FNB|F&B|CAFE|COFFEE|KOPI|RESTO|RESTORAN|BAKERY|KULINER|MINUMAN|TEH|MAKANAN|WARUNG|KEDAI|ROASTERY)/.test(combined)) {
    return BusinessVerticalMode.FNB;
  }
  return null;
}

function resolveTenantVertical(tenant: {
  businessVertical?: string | null;
  businessType?: string | null;
  name?: string | null;
  outlets: Array<{ industries?: string[]; name?: string | null }>;
}): BusinessVerticalMode {
  if (tenant.businessVertical === 'LAUNDRY') return BusinessVerticalMode.LAUNDRY;
  if (tenant.businessVertical === 'RETAIL') return BusinessVerticalMode.RETAIL;

  const outletTexts = tenant.outlets.flatMap((o) => [...(o.industries || []), o.name || '']);
  const detected = detectVerticalFromText([
    tenant.businessVertical,
    tenant.businessType,
    tenant.name,
    ...outletTexts,
  ]);
  return detected || BusinessVerticalMode.FNB;
}

function resolveOutletVertical(
  outlet: { industries?: string[]; name?: string | null },
  fallback: BusinessVerticalMode
): BusinessVerticalMode {
  const detected = detectVerticalFromText([...(outlet.industries || []), outlet.name || '']);
  return detected || fallback;
}

function pickPrimaryOwnerCandidate<
  T extends {
    id: string;
    email: string;
    userCode: string | null;
    role: Role;
    outletId: string | null;
    isActive: boolean;
    createdAt: Date;
  }
>(users: T[]): T | null {
  if (users.length === 0) return null;
  const byCreatedAsc = [...users].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  // 1. userCode === '00001'
  const byCode = byCreatedAsc.find((u) => u.userCode === '00001');
  if (byCode) return byCode;

  // 2. email mengandung 'owner'
  const byOwnerEmail = byCreatedAsc.find((u) => u.email.toLowerCase().includes('owner'));
  if (byOwnerEmail) return byOwnerEmail;

  // 3. role 'ADMIN' dengan outletId === null
  const byGlobalAdmin = byCreatedAsc.find((u) => u.role === Role.ADMIN && u.outletId === null);
  if (byGlobalAdmin) return byGlobalAdmin;

  // 4. role 'ADMIN' paling awal (createdAt ASC)
  const byEarliestAdmin = byCreatedAsc.find((u) => u.role === Role.ADMIN);
  if (byEarliestAdmin) return byEarliestAdmin;

  // 5. user paling awal (createdAt ASC)
  return byCreatedAsc[0];
}

async function main() {
  assertLocalDatabase();
  const prisma = new PrismaClient();

  try {
    const tenantsBefore = await prisma.tenant.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        users: { orderBy: { createdAt: 'asc' } },
        businesses: { orderBy: { createdAt: 'asc' } },
        outlets: { orderBy: { createdAt: 'asc' } },
      },
    });

    const statsBefore = {
      totalTenants: tenantsBefore.length,
      tenantsWithoutActiveOwner: tenantsBefore.filter(
        (t) => !t.users.some((u) => u.role === Role.OWNER && u.isActive)
      ).length,
      tenantsWithoutUsers: tenantsBefore.filter((t) => t.users.length === 0).length,
      tenantsWithoutBusiness: tenantsBefore.filter((t) => t.businesses.length === 0).length,
      outletsWithoutBusiness: tenantsBefore.reduce(
        (sum, t) => sum + t.outlets.filter((o) => !o.businessId).length,
        0
      ),
    };

    console.log('\n📊 KONDISI SEBELUM PERBAIKAN:');
    console.log(`   • Total Tenant                    : ${statsBefore.totalTenants}`);
    console.log(`   • Tenant tanpa OWNER aktif        : ${statsBefore.tenantsWithoutActiveOwner} (tanpa user sama sekali: ${statsBefore.tenantsWithoutUsers})`);
    console.log(`   • Tenant tanpa Business           : ${statsBefore.tenantsWithoutBusiness}`);
    console.log(`   • Outlet dengan businessId = NULL : ${statsBefore.outletsWithoutBusiness}`);

    const reportRows: Array<{
      tenantName: string;
      tenantSlug: string;
      upgradedOwner: string;
      createdBusiness: string;
      linkedOutlets: string[];
    }> = [];

    for (const tenant of tenantsBefore) {
      let upgradedOwner = '-';
      let createdBusiness = '-';
      const linkedOutlets: string[] = [];

      // A. Perbaikan Akun Owner
      const hasActiveOwner = tenant.users.some((u) => u.role === Role.OWNER && u.isActive);
      if (!hasActiveOwner) {
        const candidate = pickPrimaryOwnerCandidate(tenant.users);
        if (candidate) {
          const prevRole = candidate.role;
          await prisma.user.update({
            where: { id: candidate.id },
            data: {
              role: Role.OWNER,
              outletId: null,
              isActive: true,
              canCashOut: true,
              tokenVersion: { increment: 1 },
            },
          });
          upgradedOwner = `${candidate.email} (code:${candidate.userCode || '-'}, ${prevRole} -> OWNER)`;
        } else {
          upgradedOwner = '[SKIP: Tenant tidak memiliki user]';
        }
      }

      // B. Backfill Entitas Business
      let tenantBusinesses = [...tenant.businesses];
      const tenantVertical = resolveTenantVertical(tenant);

      if (tenantBusinesses.length === 0) {
        const baseSlug = slugify(tenant.name || tenant.slug);
        const created = await prisma.business.create({
          data: {
            tenantId: tenant.id,
            name: tenant.name,
            slug: baseSlug,
            vertical: tenantVertical,
            subCategory: tenant.businessType || null,
            isActive: true,
          },
        });
        tenantBusinesses.push(created);
        createdBusiness = `${created.name} (${created.slug} | ${created.vertical})`;
      }

      // C. Backfill Outlet.businessId
      const unlinkedOutlets = tenant.outlets.filter((o) => !o.businessId);
      for (const outlet of unlinkedOutlets) {
        let targetBusiness = tenantBusinesses[0];
        if (tenantBusinesses.length > 1) {
          const outletVert = resolveOutletVertical(outlet, tenantVertical);
          const matched = tenantBusinesses.find((b) => b.vertical === outletVert);
          if (matched) targetBusiness = matched;
        }
        await prisma.outlet.update({
          where: { id: outlet.id },
          data: { businessId: targetBusiness.id },
        });
        linkedOutlets.push(`${outlet.name} -> ${targetBusiness.name} (${targetBusiness.vertical})`);
      }

      if (upgradedOwner !== '-' || createdBusiness !== '-' || linkedOutlets.length > 0) {
        reportRows.push({
          tenantName: tenant.name,
          tenantSlug: tenant.slug,
          upgradedOwner,
          createdBusiness,
          linkedOutlets,
        });
      }
    }

    // Re-audit setelah perbaikan
    const tenantsAfter = await prisma.tenant.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        users: { orderBy: { createdAt: 'asc' } },
        businesses: { orderBy: { createdAt: 'asc' } },
        outlets: { orderBy: { createdAt: 'asc' } },
      },
    });

    const statsAfter = {
      totalTenants: tenantsAfter.length,
      tenantsWithoutActiveOwner: tenantsAfter.filter(
        (t) => !t.users.some((u) => u.role === Role.OWNER && u.isActive)
      ).length,
      tenantsWithoutUsers: tenantsAfter.filter((t) => t.users.length === 0).length,
      tenantsWithoutBusiness: tenantsAfter.filter((t) => t.businesses.length === 0).length,
      outletsWithoutBusiness: tenantsAfter.reduce(
        (sum, t) => sum + t.outlets.filter((o) => !o.businessId).length,
        0
      ),
    };

    console.log(`\n📝 DETAIL PERBAIKAN PER TENANT (${reportRows.length} tenant diproses):`);
    if (reportRows.length === 0) {
      console.log('   (Tidak ada perubahan — seluruh tenant sudah bersih & konsisten)');
    } else {
      for (const row of reportRows) {
        console.log(`   • [${row.tenantSlug}] ${row.tenantName}`);
        if (row.upgradedOwner !== '-') console.log(`       - Owner   : ${row.upgradedOwner}`);
        if (row.createdBusiness !== '-') console.log(`       - Business: ${row.createdBusiness}`);
        if (row.linkedOutlets.length > 0) {
          console.log(`       - Outlets : ${row.linkedOutlets.length} linked (${row.linkedOutlets.join('; ')})`);
        }
      }
    }

    console.log('\n✅ KONDISI SESUDAH PERBAIKAN:');
    console.log(`   • Total Tenant                    : ${statsAfter.totalTenants}`);
    console.log(`   • Tenant tanpa OWNER aktif        : ${statsAfter.tenantsWithoutActiveOwner} (tanpa user sama sekali: ${statsAfter.tenantsWithoutUsers})`);
    console.log(`   • Tenant tanpa Business           : ${statsAfter.tenantsWithoutBusiness}`);
    console.log(`   • Outlet dengan businessId = NULL : ${statsAfter.outletsWithoutBusiness}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('❌ Error menjalankan script backfill:', err);
  process.exit(1);
});
