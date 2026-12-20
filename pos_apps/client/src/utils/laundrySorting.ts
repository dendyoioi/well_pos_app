import type {
  LaundryGarmentCountItem,
  LaundrySortingConfig,
  LaundrySortingDefectTone,
  LaundrySortingUnit,
} from '../types/laundry';

export const LAUNDRY_SORTING_UNITS: readonly LaundrySortingUnit[] = [
  'Pcs',
  'Pasang',
  'Set',
  'Lembar',
  'Meter',
  'm2',
] as const;

export const LAUNDRY_SORTING_DEFECT_TONES: Array<{
  value: LaundrySortingDefectTone;
  label: string;
}> = [
  { value: 'rose', label: 'Merah (Robek / Rusak)' },
  { value: 'amber', label: 'Kuning (Kancing / Resleting)' },
  { value: 'purple', label: 'Ungu (Risiko Luntur / Sensitif)' },
  { value: 'orange', label: 'Oranye (Noda Berat)' },
  { value: 'blue', label: 'Biru (Pindah Satuan / Dry Clean)' },
  { value: 'slate', label: 'Netral (Catatan Umum)' },
];

export function getDefectBadgeClasses(tone?: string | null): string {
  switch (tone) {
    case 'rose':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'amber':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'purple':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'orange':
      return 'bg-orange-50 text-orange-800 border-orange-200';
    case 'blue':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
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

export function normalizeSortingConfig(raw?: Partial<LaundrySortingConfig> | null): LaundrySortingConfig {
  if (!raw || !Array.isArray(raw.groups) || raw.groups.length === 0) {
    return {
      groups: DEFAULT_LAUNDRY_SORTING_CONFIG.groups.map((g) => ({
        ...g,
        items: g.items.map((it) => ({ ...it })),
      })),
      defectOptions: DEFAULT_LAUNDRY_SORTING_CONFIG.defectOptions.map((d) => ({ ...d })),
    };
  }

  return {
    groups: [...raw.groups]
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .map((g, gIdx) => ({
        ...g,
        sortOrder: gIdx + 1,
        isActive: g.isActive !== false,
        items: [...(g.items || [])]
          .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
          .map((it, iIdx) => ({
            ...it,
            unit: (LAUNDRY_SORTING_UNITS.includes(it.unit as LaundrySortingUnit) ? it.unit : 'Pcs') as LaundrySortingUnit,
            sortOrder: iIdx + 1,
            isActive: it.isActive !== false,
          })),
      })),
    defectOptions:
      Array.isArray(raw.defectOptions) && raw.defectOptions.length > 0
        ? raw.defectOptions.map((d) => ({
            ...d,
            isActive: d.isActive !== false,
          }))
        : DEFAULT_LAUNDRY_SORTING_CONFIG.defectOptions.map((d) => ({ ...d })),
  };
}

export interface GarmentUnitSummary {
  totalsByUnit: Array<{ unit: string; total: number }>;
  totalPcsForLegacy: number;
  formatted: string;
  isEmpty: boolean;
}

/**
 * Mengagregasi jumlah fisik hasil sortir secara terpisah per satuan
 * tanpa mencampurkan satuan berbeda (Pcs vs Pasang vs Set vs Lembar vs Meter vs m2).
 */
export function summarizeGarmentUnits(
  garmentCounts?: LaundryGarmentCountItem[] | null,
  fallbackTotalPieces?: number | null
): GarmentUnitSummary {
  const unitMap = new Map<string, number>();

  if (Array.isArray(garmentCounts)) {
    for (const item of garmentCounts) {
      if (!item) continue;
      const qty = Math.max(0, Math.round(Number(item.qty) || 0));
      if (qty <= 0) continue;
      const rawUnit = typeof item.unit === 'string' && item.unit.trim() ? item.unit.trim() : 'Pcs';
      const canonical =
        LAUNDRY_SORTING_UNITS.find((u) => u.toLowerCase() === rawUnit.toLowerCase()) || rawUnit;
      unitMap.set(canonical, (unitMap.get(canonical) || 0) + qty);
    }
  }

  if (unitMap.size === 0) {
    const fb = Math.max(0, Math.round(Number(fallbackTotalPieces) || 0));
    if (fb > 0) {
      return {
        totalsByUnit: [{ unit: 'Pcs', total: fb }],
        totalPcsForLegacy: fb,
        formatted: `${fb} Pcs`,
        isEmpty: false,
      };
    }
    return {
      totalsByUnit: [],
      totalPcsForLegacy: 0,
      formatted: '0 Pcs',
      isEmpty: true,
    };
  }

  const orderedUnits = [...LAUNDRY_SORTING_UNITS] as string[];
  const totalsByUnit = Array.from(unitMap.entries())
    .sort(([a], [b]) => {
      const idxA = orderedUnits.indexOf(a);
      const idxB = orderedUnits.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    })
    .map(([unit, total]) => ({ unit, total }));

  const pcsEntry = totalsByUnit.find((t) => t.unit.toLowerCase() === 'pcs');
  const allTotal = totalsByUnit.reduce((acc, t) => acc + t.total, 0);

  return {
    totalsByUnit,
    totalPcsForLegacy: pcsEntry ? pcsEntry.total : allTotal,
    formatted: totalsByUnit.map((t) => `${t.total} ${t.unit}`).join(' • '),
    isEmpty: false,
  };
}
