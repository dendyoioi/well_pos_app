import type { Prisma, PrismaClient } from '@prisma/client';

export interface ProductionStageDefinition {
  key: string;
  code?: string;
  name: string;
  sequence: number;
  isActive: boolean;
  isDefault?: boolean;
  macroStatus: string;
  description?: string;
  icon?: string;
}

export const DEFAULT_PRODUCTION_STAGES: ProductionStageDefinition[] = [
  { key: 'LABEL', code: '2000', name: 'Label & Tagging', sequence: 1, isActive: true, isDefault: true, macroStatus: 'RECEIVED', icon: 'Tag', description: 'Cetak & tempel label keranjang/nota wajib saat Drop-off (atau pita item)' },
  { key: 'SORTIR', code: '3000', name: 'Sortir & QC Helai', sequence: 2, isActive: true, isDefault: true, macroStatus: 'RECEIVED', icon: 'Filter', description: 'Penghitungan jumlah helai, pemisahan warna/bahan, dan cek kendala fisik' },
  { key: 'CLEANING', code: '3100', name: 'Cleaning (Pembersihan Awal)', sequence: 3, isActive: true, isDefault: true, macroStatus: 'RECEIVED', icon: 'Sparkles', description: 'Pembersihan awal untuk kotoran berat, sepatu, tas, atau stroller' },
  { key: 'SPOTTING', code: '4000', name: 'Spotting (Treatment Noda)', sequence: 4, isActive: true, isDefault: true, macroStatus: 'RECEIVED', icon: 'ShieldAlert', description: 'Penanganan noda membandel (darah, tinta, karat, minyak) dengan bahan kimia khusus' },
  { key: 'DETAILING', code: '4100', name: 'Detailing & Proteksi', sequence: 5, isActive: true, isDefault: true, macroStatus: 'RECEIVED', icon: 'Wrench', description: 'Perawatan detail kancing, resleting, unyellowing sepatu, dan proteksi kain' },
  { key: 'CUCI', code: '5000', name: 'Cuci (Washing)', sequence: 6, isActive: true, isDefault: true, macroStatus: 'WASHING_DRYING', icon: 'Waves', description: 'Pencucian pakaian pada mesin washer / extractor sesuai takaran deterjen' },
  { key: 'KERING', code: '6000', name: 'Kering (Drying)', sequence: 7, isActive: true, isDefault: true, macroStatus: 'WASHING_DRYING', icon: 'Wind', description: 'Pengeringan pada mesin dryer tumbler dengan temperatur aman serat kain' },
  { key: 'SETRIKA', code: '7000', name: 'Setrika Uap (Ironing)', sequence: 8, isActive: true, isDefault: true, macroStatus: 'IRONING_PACKING', icon: 'Flame', description: 'Penyetrikaan uap boiler bertekanan tinggi hingga rapi dan licin' },
  { key: 'EXTRA_SETRIKA', code: '7100', name: 'Extra Setrika / Finishing', sequence: 9, isActive: true, isDefault: true, macroStatus: 'IRONING_PACKING', icon: 'Sparkles', description: 'Finishing khusus jas, gaun, kebaya, lipatan gorden, atau pewangi ekstra' },
  { key: 'LIPAT', code: '7200', name: 'Lipat (Folding)', sequence: 10, isActive: true, isDefault: true, macroStatus: 'IRONING_PACKING', icon: 'Layers', description: 'Pelipatan rapi sesuai standar dimensi kemasan' },
  { key: 'PENGEMASAN', code: '8000', name: 'Pengemasan & Rak (Packing)', sequence: 11, isActive: true, isDefault: true, macroStatus: 'IRONING_PACKING', icon: 'Package', description: 'Penyemprotan parfum wangi, segel plastik higienis, dan persiapan masuk rak' },
];

const STAGE_ALIAS_TO_CANONICAL: Record<string, string> = {
  TAGGING: 'LABEL',
  SORTING: 'SORTIR',
  WASHING: 'CUCI',
  DRYING: 'KERING',
  IRONING: 'SETRIKA',
  FOLDING: 'LIPAT',
  PACKING: 'PENGEMASAN',
};

const NON_PRODUCTION_WORKFLOW_STAGES = new Set([
  'DROP_OFF',
  'RACK_STORAGE',
  'HANDOVER',
  'REWASH',
]);

/**
 * Menormalisasi key tahapan (alias EN/legacy -> key kanonik SOP ID).
 */
export function normalizeLaundryStageKey(rawKey?: string | null): string {
  const upper = String(rawKey || '').trim().toUpperCase();
  if (!upper) return '';
  return STAGE_ALIAS_TO_CANONICAL[upper] || upper;
}

function parseStagesJsonArray(raw: unknown): string[] {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (typeof entry === 'string') return normalizeLaundryStageKey(entry);
      if (entry && typeof entry === 'object' && 'key' in entry) {
        return normalizeLaundryStageKey(String((entry as { key?: unknown }).key || ''));
      }
      return '';
    })
    .filter(Boolean);
}

function parseAddonsSnapshot(raw: unknown): Array<{ id?: string; name?: string }> {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  return value.filter((x): x is { id?: string; name?: string } => Boolean(x && typeof x === 'object'));
}

export interface ResolveOrderProductionStagesParams {
  prismaClient: PrismaClient | Prisma.TransactionClient;
  tenantId: string;
  tenantStages?: unknown;
  orderItems: Array<{
    laundryServiceId?: string | null;
    productName?: string | null;
    addonsSnapshot?: unknown;
  }>;
  stageLogs?: Array<{ stage?: string | null }>;
  currentStage?: string | null;
}

export interface LaundryServiceStageLookupRecord {
  id: string;
  name: string;
  stages: unknown;
}

export interface ResolveOrderProductionStagesFromLookupParams {
  activeMaster: ProductionStageDefinition[];
  serviceById: Map<string, LaundryServiceStageLookupRecord>;
  serviceByLowerName: Map<string, LaundryServiceStageLookupRecord>;
  orderItems: Array<{
    laundryServiceId?: string | null;
    productName?: string | null;
    addonsSnapshot?: unknown;
  }>;
  stageLogs?: Array<{ stage?: string | null }>;
  currentStage?: string | null;
}

export function buildActiveMasterStages(tenantStages?: unknown): ProductionStageDefinition[] {
  const rawMaster =
    Array.isArray(tenantStages) && tenantStages.length > 0
      ? (tenantStages as ProductionStageDefinition[])
      : DEFAULT_PRODUCTION_STAGES;

  return rawMaster
    .filter((s) => s && s.isActive !== false)
    .map((s) => ({ ...s }))
    .sort((a, b) => Number(a.sequence ?? 0) - Number(b.sequence ?? 0));
}

export function resolveOrderProductionStagesFromLookup(
  params: ResolveOrderProductionStagesFromLookupParams
): ProductionStageDefinition[] {
  const { activeMaster, serviceById, serviceByLowerName, orderItems, stageLogs = [], currentStage } = params;

  const unionStageKeys = new Set<string>();

  for (const item of orderItems || []) {
    const svc =
      (item.laundryServiceId ? serviceById.get(item.laundryServiceId) : undefined) ||
      (item.productName ? serviceByLowerName.get(item.productName.trim().toLowerCase()) : undefined);

    if (svc) {
      for (const key of parseStagesJsonArray(svc.stages)) {
        unionStageKeys.add(key);
      }
    }

    for (const addon of parseAddonsSnapshot(item.addonsSnapshot)) {
      const addonSvc =
        (addon.id ? serviceById.get(String(addon.id)) : undefined) ||
        (addon.name ? serviceByLowerName.get(String(addon.name).trim().toLowerCase()) : undefined);
      if (addonSvc) {
        for (const key of parseStagesJsonArray(addonSvc.stages)) {
          unionStageKeys.add(key);
        }
      }
    }
  }

  if (unionStageKeys.size === 0) {
    return activeMaster.map((s, idx) => ({
      ...s,
      sequence: idx + 1,
    }));
  }

  for (const log of stageLogs) {
    const canonical = normalizeLaundryStageKey(log.stage);
    if (canonical && !NON_PRODUCTION_WORKFLOW_STAGES.has(canonical)) {
      unionStageKeys.add(canonical);
    }
  }

  const canonicalCurrent = normalizeLaundryStageKey(currentStage);
  if (canonicalCurrent && !NON_PRODUCTION_WORKFLOW_STAGES.has(canonicalCurrent)) {
    unionStageKeys.add(canonicalCurrent);
  }

  const filtered = activeMaster.filter((s) => unionStageKeys.has(normalizeLaundryStageKey(s.key)));
  if (filtered.length === 0) {
    return activeMaster.map((s, idx) => ({
      ...s,
      sequence: idx + 1,
    }));
  }

  return filtered.map((s, idx) => ({
    ...s,
    sequence: idx + 1,
  }));
}

/**
 * Meresolusi daftar tahapan produksi aktif untuk sebuah nota berdasarkan:
 * - Checklist `LaundryService.stages` layanan & add-on pada nota (union),
 * - Tahapan aktual yang sudah tercatat di `stageLogs` atau `currentStage`,
 * - Fallback ke seluruh master tahapan aktif tenant bila layanan belum mengatur `stages`.
 */
export async function resolveOrderProductionStages(
  params: ResolveOrderProductionStagesParams
): Promise<ProductionStageDefinition[]> {
  const { prismaClient, tenantId, tenantStages, orderItems, stageLogs = [], currentStage } = params;

  const activeMaster = buildActiveMasterStages(tenantStages);

  const serviceIds = new Set<string>();
  const serviceNames = new Set<string>();
  const addonIds = new Set<string>();
  const addonNames = new Set<string>();

  for (const item of orderItems || []) {
    if (item.laundryServiceId) {
      serviceIds.add(item.laundryServiceId);
    }
    if (item.productName && item.productName.trim()) {
      serviceNames.add(item.productName.trim());
    }

    const addons = parseAddonsSnapshot(item.addonsSnapshot);
    for (const addon of addons) {
      if (addon.id && !String(addon.id).startsWith('perfume-')) {
        addonIds.add(String(addon.id));
      }
      if (addon.name && String(addon.name).trim()) {
        addonNames.add(String(addon.name).trim());
      }
    }
  }

  const allLookupIds = Array.from(new Set([...serviceIds, ...addonIds]));
  const allLookupNames = Array.from(new Set([...serviceNames, ...addonNames]));

  const matchedServices =
    allLookupIds.length > 0 || allLookupNames.length > 0
      ? await prismaClient.laundryService.findMany({
          where: {
            tenantId,
            OR: [
              ...(allLookupIds.length > 0 ? [{ id: { in: allLookupIds } }] : []),
              ...allLookupNames.map((name) => ({
                name: { equals: name, mode: 'insensitive' as const },
              })),
            ],
          },
          select: { id: true, name: true, stages: true },
        })
      : [];

  const serviceById = new Map(matchedServices.map((s) => [s.id, s]));
  const serviceByLowerName = new Map(matchedServices.map((s) => [s.name.trim().toLowerCase(), s]));

  return resolveOrderProductionStagesFromLookup({
    activeMaster,
    serviceById,
    serviceByLowerName,
    orderItems,
    stageLogs,
    currentStage,
  });
}
