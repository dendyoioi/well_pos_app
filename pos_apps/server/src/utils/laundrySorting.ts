export const LAUNDRY_SORTING_UNITS = [
  'Pcs',
  'Pasang',
  'Set',
  'Lembar',
  'Meter',
  'm2',
] as const;

export type LaundrySortingUnit = (typeof LAUNDRY_SORTING_UNITS)[number];

export const LAUNDRY_SORTING_DEFECT_TONES = [
  'rose',
  'amber',
  'purple',
  'orange',
  'blue',
  'slate',
] as const;

export type LaundrySortingDefectTone = (typeof LAUNDRY_SORTING_DEFECT_TONES)[number];

export interface LaundrySortingItemConfig {
  id: string;
  name: string;
  unit: LaundrySortingUnit;
  icon?: string;
  materialTag?: string;
  isSensitive?: boolean;
  sortOrder: number;
  isActive: boolean;
}

export interface LaundrySortingGroupConfig {
  id: string;
  name: string;
  icon?: string;
  sortOrder: number;
  isActive: boolean;
  items: LaundrySortingItemConfig[];
}

export interface LaundrySortingDefectOptionConfig {
  key: string;
  label: string;
  tone: LaundrySortingDefectTone;
  isActive: boolean;
}

export interface LaundrySortingConfig {
  groups: LaundrySortingGroupConfig[];
  defectOptions: LaundrySortingDefectOptionConfig[];
}

export const DEFAULT_LAUNDRY_SORTING_CONFIG: LaundrySortingConfig = {
  groups: [
    {
      id: 'grp-atasan',
      name: 'Pakaian Atasan',
      icon: '👕',
      sortOrder: 1,
      isActive: true,
      items: [
        { id: 'item-kaos', name: 'Kaos / T-Shirt', unit: 'Pcs', icon: '👕', sortOrder: 1, isActive: true },
        { id: 'item-kemeja', name: 'Kemeja', unit: 'Pcs', icon: '👔', sortOrder: 2, isActive: true },
        { id: 'item-polo', name: 'Polo / Kaos Kerah', unit: 'Pcs', icon: '👕', sortOrder: 3, isActive: true },
        { id: 'item-blouse', name: 'Blouse / Tunik', unit: 'Pcs', icon: '👚', sortOrder: 4, isActive: true },
      ],
    },
    {
      id: 'grp-bawahan',
      name: 'Pakaian Bawahan',
      icon: '👖',
      sortOrder: 2,
      isActive: true,
      items: [
        { id: 'item-celana-panjang', name: 'Celana Panjang', unit: 'Pcs', icon: '👖', sortOrder: 1, isActive: true },
        { id: 'item-jeans', name: 'Celana Jeans / Denim', unit: 'Pcs', icon: '👖', materialTag: 'Jeans / Tebal', sortOrder: 2, isActive: true },
        { id: 'item-celana-pendek', name: 'Celana Pendek', unit: 'Pcs', icon: '🩳', sortOrder: 3, isActive: true },
        { id: 'item-rok', name: 'Rok / Span', unit: 'Pcs', icon: '👗', sortOrder: 4, isActive: true },
      ],
    },
    {
      id: 'grp-dalam-aksesoris',
      name: 'Pakaian Dalam & Aksesoris',
      icon: '🩲',
      sortOrder: 3,
      isActive: true,
      items: [
        { id: 'item-pakaian-dalam', name: 'Pakaian Dalam', unit: 'Pcs', icon: '🩲', sortOrder: 1, isActive: true },
        { id: 'item-kaos-kaki', name: 'Kaos Kaki', unit: 'Pasang', icon: '🧦', sortOrder: 2, isActive: true },
        { id: 'item-sarung-tangan', name: 'Sarung Tangan / Manset', unit: 'Pasang', icon: '🧤', sortOrder: 3, isActive: true },
        { id: 'item-topi', name: 'Topi / Tas Kain', unit: 'Pcs', icon: '🧢', sortOrder: 4, isActive: true },
      ],
    },
    {
      id: 'grp-muslim-sensitif',
      name: 'Busana Muslim & Kain Sensitif',
      icon: '🧕',
      sortOrder: 4,
      isActive: true,
      items: [
        { id: 'item-kerudung', name: 'Kerudung / Jilbab', unit: 'Pcs', icon: '🧕', materialTag: 'Sifon / Voal', isSensitive: true, sortOrder: 1, isActive: true },
        { id: 'item-gamis-kebaya', name: 'Gamis / Dress / Kebaya', unit: 'Pcs', icon: '👗', materialTag: 'Sutra / Payet', isSensitive: true, sortOrder: 2, isActive: true },
        { id: 'item-mukena', name: 'Mukena (Atasan & Bawahan)', unit: 'Set', icon: '🕌', materialTag: 'Katun / Sutra', isSensitive: true, sortOrder: 3, isActive: true },
        { id: 'item-koko-sarung', name: 'Baju Koko / Sarung', unit: 'Pcs', icon: '🕌', sortOrder: 4, isActive: true },
      ],
    },
    {
      id: 'grp-outerwear',
      name: 'Outerwear & Bahan Tebal',
      icon: '🧥',
      sortOrder: 5,
      isActive: true,
      items: [
        { id: 'item-jaket', name: 'Jaket / Sweater / Hoodie', unit: 'Pcs', icon: '🧥', materialTag: 'Fleece / Tebal', sortOrder: 1, isActive: true },
        { id: 'item-jas-blazer', name: 'Jas / Blazer Setelan', unit: 'Set', icon: '🤵', materialTag: 'Wol / Delicate', isSensitive: true, sortOrder: 2, isActive: true },
        { id: 'item-sepatu', name: 'Sepatu / Sneakers', unit: 'Pasang', icon: '👟', sortOrder: 3, isActive: true },
      ],
    },
    {
      id: 'grp-linen',
      name: 'Linen & Rumah Tangga',
      icon: '🛏️',
      sortOrder: 6,
      isActive: true,
      items: [
        { id: 'item-handuk', name: 'Handuk', unit: 'Pcs', icon: '🧖', sortOrder: 1, isActive: true },
        { id: 'item-sprei', name: 'Sprei / Fitted Sheet', unit: 'Lembar', icon: '🛏️', sortOrder: 2, isActive: true },
        { id: 'item-sarban', name: 'Sarung Bantal / Guling', unit: 'Pcs', icon: '🛏️', sortOrder: 3, isActive: true },
        { id: 'item-bedcover', name: 'Bedcover / Selimut', unit: 'Pcs', icon: '🛌', materialTag: 'Dakron / Tebal', sortOrder: 4, isActive: true },
        { id: 'item-gorden', name: 'Gorden / Tirai', unit: 'Lembar', icon: '🪟', sortOrder: 5, isActive: true },
        { id: 'item-karpet', name: 'Karpet', unit: 'm2', icon: '🧶', materialTag: 'Tebal / Khusus', sortOrder: 6, isActive: true },
      ],
    },
    {
      id: 'grp-lainnya',
      name: 'Lainnya / Khusus',
      icon: '📦',
      sortOrder: 7,
      isActive: true,
      items: [
        { id: 'item-boneka', name: 'Boneka / Bantal Sofa', unit: 'Pcs', icon: '🧸', sortOrder: 1, isActive: true },
        { id: 'item-lainnya', name: 'Pakaian Lainnya', unit: 'Pcs', icon: '📦', sortOrder: 2, isActive: true },
      ],
    },
  ],
  defectOptions: [
    { key: 'ROBEK', label: 'Baju Robek / Bolong', tone: 'rose', isActive: true },
    { key: 'KANCING_LEPAS', label: 'Kancing Lepas / Resleting Rusak', tone: 'amber', isActive: true },
    { key: 'LUNTUR', label: 'Risiko Luntur / Kain Sensitif', tone: 'purple', isActive: true },
    { key: 'NODA_BERAT', label: 'Noda Berat (Darah, Karat, Tinta, Minyak)', tone: 'orange', isActive: true },
    { key: 'PINDAH_SATUAN', label: 'Rekomendasi Pindah ke Satuan / Dry Clean', tone: 'blue', isActive: true },
  ],
};

function slugifyId(prefix: string, raw: string, fallbackIndex: number): string {
  const slug = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return slug ? `${prefix}-${slug}` : `${prefix}-${fallbackIndex}`;
}

export function sanitizeLaundrySortingConfig(raw: any): {
  valid: boolean;
  error?: string;
  config?: LaundrySortingConfig;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Format konfigurasi sortir tidak valid' };
  }

  const rawGroups = Array.isArray(raw.groups) ? raw.groups : [];
  if (rawGroups.length === 0) {
    return { valid: false, error: 'Minimal harus terdapat 1 grup item sortir' };
  }

  const usedGroupIds = new Set<string>();
  const usedItemIds = new Set<string>();
  const sanitizedGroups: LaundrySortingGroupConfig[] = [];

  for (let gIdx = 0; gIdx < rawGroups.length; gIdx++) {
    const g = rawGroups[gIdx];
    if (!g || typeof g !== 'object') {
      return { valid: false, error: `Format grup sortir ke-${gIdx + 1} tidak valid` };
    }
    const gName = typeof g.name === 'string' ? g.name.trim() : '';
    if (!gName) {
      return { valid: false, error: `Nama grup sortir ke-${gIdx + 1} wajib diisi` };
    }

    let gId = typeof g.id === 'string' && g.id.trim() ? g.id.trim() : slugifyId('grp', gName, gIdx + 1);
    while (usedGroupIds.has(gId)) {
      gId = `${gId}-${gIdx + 1}`;
    }
    usedGroupIds.add(gId);

    const rawItems = Array.isArray(g.items) ? g.items : [];
    const sanitizedItems: LaundrySortingItemConfig[] = [];

    for (let iIdx = 0; iIdx < rawItems.length; iIdx++) {
      const it = rawItems[iIdx];
      if (!it || typeof it !== 'object') {
        return { valid: false, error: `Format item sortir ke-${iIdx + 1} pada grup "${gName}" tidak valid` };
      }
      const itName = typeof it.name === 'string' ? it.name.trim() : '';
      if (!itName) {
        return { valid: false, error: `Nama item ke-${iIdx + 1} pada grup "${gName}" wajib diisi` };
      }

      const rawUnit = typeof it.unit === 'string' ? it.unit.trim() : 'Pcs';
      if (!LAUNDRY_SORTING_UNITS.includes(rawUnit as LaundrySortingUnit)) {
        return {
          valid: false,
          error: `Satuan "${rawUnit}" pada item "${itName}" tidak valid (gunakan: ${LAUNDRY_SORTING_UNITS.join(', ')})`,
        };
      }

      let itId = typeof it.id === 'string' && it.id.trim() ? it.id.trim() : slugifyId('item', itName, iIdx + 1);
      while (usedItemIds.has(itId)) {
        itId = `${itId}-${gIdx + 1}-${iIdx + 1}`;
      }
      usedItemIds.add(itId);

      const icon = typeof it.icon === 'string' && it.icon.trim() ? it.icon.trim().slice(0, 8) : undefined;
      const materialTag =
        typeof it.materialTag === 'string' && it.materialTag.trim()
          ? it.materialTag.trim().slice(0, 60)
          : undefined;

      sanitizedItems.push({
        id: itId,
        name: itName,
        unit: rawUnit as LaundrySortingUnit,
        ...(icon ? { icon } : {}),
        ...(materialTag ? { materialTag } : {}),
        isSensitive: Boolean(it.isSensitive),
        sortOrder: Number.isFinite(Number(it.sortOrder)) ? Number(it.sortOrder) : iIdx + 1,
        isActive: it.isActive !== false,
      });
    }

    sanitizedItems.sort((a, b) => a.sortOrder - b.sortOrder);
    sanitizedItems.forEach((it, idx) => {
      it.sortOrder = idx + 1;
    });

    const gIcon = typeof g.icon === 'string' && g.icon.trim() ? g.icon.trim().slice(0, 8) : undefined;
    sanitizedGroups.push({
      id: gId,
      name: gName,
      ...(gIcon ? { icon: gIcon } : {}),
      sortOrder: Number.isFinite(Number(g.sortOrder)) ? Number(g.sortOrder) : gIdx + 1,
      isActive: g.isActive !== false,
      items: sanitizedItems,
    });
  }

  sanitizedGroups.sort((a, b) => a.sortOrder - b.sortOrder);
  sanitizedGroups.forEach((g, idx) => {
    g.sortOrder = idx + 1;
  });

  const rawDefects = Array.isArray(raw.defectOptions) ? raw.defectOptions : [];
  const usedDefectKeys = new Set<string>();
  const sanitizedDefects: LaundrySortingDefectOptionConfig[] = [];

  for (let dIdx = 0; dIdx < rawDefects.length; dIdx++) {
    const d = rawDefects[dIdx];
    if (!d || typeof d !== 'object') continue;
    const label = typeof d.label === 'string' ? d.label.trim() : '';
    if (!label) {
      return { valid: false, error: `Label opsi kendala fisik ke-${dIdx + 1} wajib diisi` };
    }
    let key = typeof d.key === 'string' && d.key.trim()
      ? d.key.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_').replace(/^_+|_+$/g, '')
      : label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    if (!key) key = `KENDALA_${dIdx + 1}`;
    while (usedDefectKeys.has(key)) {
      key = `${key}_${dIdx + 1}`;
    }
    usedDefectKeys.add(key);

    const tone = LAUNDRY_SORTING_DEFECT_TONES.includes(d.tone)
      ? (d.tone as LaundrySortingDefectTone)
      : 'slate';

    sanitizedDefects.push({
      key,
      label,
      tone,
      isActive: d.isActive !== false,
    });
  }

  return {
    valid: true,
    config: {
      groups: sanitizedGroups,
      defectOptions:
        sanitizedDefects.length > 0
          ? sanitizedDefects
          : DEFAULT_LAUNDRY_SORTING_CONFIG.defectOptions,
    },
  };
}
