import { BusinessVerticalMode } from '@prisma/client';

const LAUNDRY_KEYWORDS = ['laundry', 'cuci', 'dry clean', 'dryclean', 'binatu', 'kiloan'];

const FNB_KEYWORDS = [
  'food_and_beverage',
  'f&b',
  'fnb',
  'food',
  'beverage',
  'cafe',
  'kafe',
  'kopi',
  'coffee',
  'resto',
  'restaurant',
  'restoran',
  'kuliner',
  'bakery',
  'toko kue',
  'bar',
  'kedai',
  'eatery',
  'kantin',
  'warung makan',
  'katering',
  'hot pot',
  'prasmanan',
  'food truck',
  'barbekyu',
  'makanan ringan',
  'cepat saji',
];

const RETAIL_KEYWORDS = [
  'retail',
  'ritel',
  'minimarket',
  'kelontong',
  'supermarket',
  'swalayan',
  'grosir',
  'eceran',
  'apotek',
  'pasar tradisional',
  'mart',
  'toko',
];

function parseIndustryList(rawIndustries: unknown): string[] {
  if (Array.isArray(rawIndustries)) {
    return rawIndustries
      .map((i) => (typeof i === 'string' ? i.toLowerCase().trim() : ''))
      .filter(Boolean);
  }
  if (typeof rawIndustries === 'string' && rawIndustries.trim().length > 0) {
    try {
      const parsed = JSON.parse(rawIndustries);
      if (Array.isArray(parsed)) {
        return parsed.map((i) => String(i).toLowerCase().trim()).filter(Boolean);
      }
      return [rawIndustries.toLowerCase().trim()];
    } catch {
      return rawIndustries
        .toLowerCase()
        .split(/[,;]/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function normalizeVerticalMode(value?: string | null): BusinessVerticalMode | null {
  if (!value) return null;
  const upper = String(value).toUpperCase().trim();
  if (upper === 'LAUNDRY' || upper === 'SERVICES') return BusinessVerticalMode.LAUNDRY;
  if (upper === 'RETAIL') return BusinessVerticalMode.RETAIL;
  if (upper === 'FNB' || upper === 'F&B') return BusinessVerticalMode.FNB;
  return null;
}

function detectFromStrings(values: string[]): BusinessVerticalMode | null {
  if (values.length === 0) return null;

  if (values.some((v) => LAUNDRY_KEYWORDS.some((kw) => v.includes(kw)))) {
    return BusinessVerticalMode.LAUNDRY;
  }
  if (values.some((v) => FNB_KEYWORDS.some((kw) => v.includes(kw)))) {
    return BusinessVerticalMode.FNB;
  }
  if (values.some((v) => RETAIL_KEYWORDS.some((kw) => v.includes(kw)))) {
    return BusinessVerticalMode.RETAIL;
  }
  return null;
}

/**
 * Helper Kanonikal Backend: Menentukan vertikal bisnis ('FNB' | 'RETAIL' | 'LAUNDRY')
 * Prioritas:
 * 1. Relasi `outlet.business.vertical` (sumber kebenaran tertinggi Multi-Business)
 * 2. `outlet.industries` dan `outlet.name`
 * 3. Fallback `tenant.businessVertical` / `tenant.businessType` / `tenant.name`
 * 4. Default `'FNB'` untuk backward-compatibility
 */
export function resolveOutletVertical(
  outlet?: {
    industries?: unknown;
    name?: string | null;
    business?: { vertical?: BusinessVerticalMode | string | null } | null;
  } | null,
  tenant?: {
    businessVertical?: string | null;
    businessType?: string | null;
    name?: string | null;
  } | null
): BusinessVerticalMode {
  // 1. Sumber kebenaran utama: Business entity vertical
  const businessVertical = normalizeVerticalMode(outlet?.business?.vertical);
  if (businessVertical) return businessVertical;

  // 2. Evaluasi outlet.industries & outlet.name
  if (outlet) {
    const industryList = parseIndustryList(outlet.industries);
    const fromIndustries = detectFromStrings(industryList);
    if (fromIndustries) return fromIndustries;

    const outletName = (outlet.name || '').toLowerCase().trim();
    if (outletName) {
      const fromName = detectFromStrings([outletName]);
      if (fromName) return fromName;
    }
  }

  // 3. Fallback tenant
  if (tenant) {
    const fromTenantType = detectFromStrings(
      [tenant.businessType, tenant.name].filter(Boolean).map((s) => String(s).toLowerCase().trim())
    );
    if (fromTenantType) return fromTenantType;

    const fromTenantVertical = normalizeVerticalMode(tenant.businessVertical);
    if (fromTenantVertical) return fromTenantVertical;
  }

  return BusinessVerticalMode.FNB;
}

export interface DefaultFeeItem {
  id: string;
  name: string;
  type: 'PERCENTAGE' | 'FIXED';
  rate: number;
  channelScope: string;
  isActive: boolean;
}

/**
 * Menghasilkan daftar pajak & biaya bawaan (non-aktif default) yang sesuai vertikal bisnis.
 * Khusus RETAIL & LAUNDRY tidak mewarisi biaya DINE_IN / TAKEAWAY F&B.
 */
export function getDefaultFeesByVertical(vertical: BusinessVerticalMode | 'FNB' | 'RETAIL' | 'LAUNDRY'): DefaultFeeItem[] {
  if (vertical === 'RETAIL' || vertical === 'LAUNDRY') {
    return [
      {
        id: 'fee_tax',
        name: 'PPN (Pajak Pertambahan Nilai)',
        type: 'PERCENTAGE',
        rate: 11,
        channelScope: 'ALL',
        isActive: false,
      },
    ];
  }

  return [
    {
      id: 'fee_tax',
      name: 'PPN / PB1 Pajak',
      type: 'PERCENTAGE',
      rate: 10,
      channelScope: 'ALL',
      isActive: false,
    },
    {
      id: 'fee_service',
      name: 'Biaya Layanan (Service Charge)',
      type: 'PERCENTAGE',
      rate: 5,
      channelScope: 'DINE_IN',
      isActive: false,
    },
    {
      id: 'fee_box',
      name: 'Biaya Kemasan Box / Takeaway',
      type: 'FIXED',
      rate: 2000,
      channelScope: 'TAKEAWAY',
      isActive: false,
    },
  ];
}
