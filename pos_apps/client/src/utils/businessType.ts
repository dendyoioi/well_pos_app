import type { BusinessVerticalMode } from '../types/business';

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

function parseIndustryList(rawIndustries: any): string[] {
  if (Array.isArray(rawIndustries)) {
    return rawIndustries
      .map((i: any) => (typeof i === 'string' ? i.toLowerCase().trim() : ''))
      .filter(Boolean);
  }
  if (typeof rawIndustries === 'string' && rawIndustries.trim().length > 0) {
    try {
      const parsed = JSON.parse(rawIndustries);
      if (Array.isArray(parsed)) {
        return parsed.map((i: any) => String(i).toLowerCase().trim()).filter(Boolean);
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
  if (upper === 'LAUNDRY' || upper === 'SERVICES') return 'LAUNDRY';
  if (upper === 'RETAIL') return 'RETAIL';
  if (upper === 'FNB' || upper === 'F&B') return 'FNB';
  return null;
}

function detectVerticalFromStrings(values: string[]): BusinessVerticalMode | null {
  if (values.length === 0) return null;

  if (values.some((v) => LAUNDRY_KEYWORDS.some((kw) => v.includes(kw)))) {
    return 'LAUNDRY';
  }
  if (values.some((v) => FNB_KEYWORDS.some((kw) => v.includes(kw)))) {
    return 'FNB';
  }
  if (values.some((v) => RETAIL_KEYWORDS.some((kw) => v.includes(kw)))) {
    return 'RETAIL';
  }
  return null;
}

/**
 * Utilitas Kanonikal Deteksi 3-Vertikal Bisnis Well POS: 'FNB' | 'RETAIL' | 'LAUNDRY'
 *
 * URUTAN PRIORITAS (SUMBER KEBENARAN):
 * 1. `activeBusiness.vertical` atau `outlet.business.vertical` (Entitas Multi-Business)
 * 2. `activeOutlet` (`outlet.industries` lalu `outlet.name`)
 * 3. Fallback `user.tenant` (`businessType`, `businessVertical`, `name`, `user.outlet`)
 * 4. Fallback `permissions` (khusus deteksi legacy Laundry)
 * 5. Default `'FNB'` untuk backward-compatibility
 */
export function resolveBusinessVertical(
  outlet?: any,
  user?: any,
  activeBusiness?: { vertical?: BusinessVerticalMode | string | null } | null,
  permissions?: any[]
): BusinessVerticalMode {
  // 1. PRIORITAS TERTINGGI: Entitas Business aktif (Multi-Business Hub)
  const explicitBusinessVertical = normalizeVerticalMode(
    activeBusiness?.vertical ?? outlet?.business?.vertical
  );
  if (explicitBusinessVertical) {
    return explicitBusinessVertical;
  }

  // 2. PRIORITAS KEDUA: Active Outlet (Industries & Nama Outlet Fisik)
  if (outlet) {
    const industryList = parseIndustryList(outlet.industries);
    const fromIndustries = detectVerticalFromStrings(industryList);
    if (fromIndustries) {
      return fromIndustries;
    }

    const outletName = (outlet.name || '').toLowerCase().trim();
    if (outletName) {
      const fromOutletName = detectVerticalFromStrings([outletName]);
      if (fromOutletName) {
        return fromOutletName;
      }
    }
  }

  // 3. PRIORITAS KETIGA: Data Tenant & Outlet Bawaan User
  if (user) {
    const tenant = user.tenant;
    const bType = ((tenant as any)?.businessType || (user as any)?.businessType || '').toLowerCase().trim();
    const tenantName = ((tenant as any)?.name || (tenant as any)?.businessName || '').toLowerCase().trim();
    const bVertical = normalizeVerticalMode(
      (tenant as any)?.businessVertical || (user as any)?.businessVertical
    );

    if (LAUNDRY_KEYWORDS.some((kw) => bType.includes(kw) || tenantName.includes(kw)) || bVertical === 'LAUNDRY') {
      return 'LAUNDRY';
    }

    const fromTenantText = detectVerticalFromStrings([bType, tenantName].filter(Boolean));
    if (fromTenantText) {
      return fromTenantText;
    }

    if (bVertical) {
      return bVertical;
    }

    const userOutlet = (user as any).outlet;
    if (userOutlet && !outlet) {
      const fromUserOutletIndustries = detectVerticalFromStrings(parseIndustryList(userOutlet.industries));
      if (fromUserOutletIndustries) return fromUserOutletIndustries;

      const uOutletName = (userOutlet.name || '').toLowerCase().trim();
      if (uOutletName) {
        const fromUserOutletName = detectVerticalFromStrings([uOutletName]);
        if (fromUserOutletName) return fromUserOutletName;
      }
    }
  }

  // 4. PRIORITAS KEEMPAT: Wewenang Sistem (Hanya fallback jika outlet/tenant tidak eksplisit)
  if (Array.isArray(permissions) && permissions.length > 0) {
    const hasLaundryPerm = permissions.some(
      (p: any) =>
        p?.category === 'LAUNDRY_OPERATIONS' ||
        (typeof p?.id === 'string' && p.id.startsWith('laundry_'))
    );
    if (hasLaundryPerm) return 'LAUNDRY';
  }

  return 'FNB';
}

/**
 * Helper kompatibilitas mundur untuk deteksi mode Laundry & Dry Clean
 */
export function checkIsLaundry(
  outlet?: any,
  user?: any,
  permissions?: any[],
  activeBusiness?: { vertical?: BusinessVerticalMode | string | null } | null
): boolean {
  return resolveBusinessVertical(outlet, user, activeBusiness, permissions) === 'LAUNDRY';
}

/**
 * Helper kanonikal deteksi mode Retail (Toko / Minimarket / Grosir Barang Fisik)
 */
export function checkIsRetail(
  outlet?: any,
  user?: any,
  activeBusiness?: { vertical?: BusinessVerticalMode | string | null } | null,
  permissions?: any[]
): boolean {
  return resolveBusinessVertical(outlet, user, activeBusiness, permissions) === 'RETAIL';
}

/**
 * Helper kanonikal deteksi mode F&B (Kafe / Restoran / Kuliner)
 */
export function checkIsFnb(
  outlet?: any,
  user?: any,
  activeBusiness?: { vertical?: BusinessVerticalMode | string | null } | null,
  permissions?: any[]
): boolean {
  return resolveBusinessVertical(outlet, user, activeBusiness, permissions) === 'FNB';
}
