import type {
  LaundryMachine,
  LaundryQueueOrder,
  LaundryRack,
  ProductionStageDefinition,
} from '../types/laundry';
import { DEFAULT_PRODUCTION_STAGES, LAUNDRY_11_STAGES } from '../types/laundry';

export const LAUNDRY_STAGE_ALIAS_MAP: Record<string, string> = {
  TAGGING: 'LABEL',
  SORTING: 'SORTIR',
  WASHING: 'CUCI',
  DRYING: 'KERING',
  IRONING: 'SETRIKA',
  FOLDING: 'LIPAT',
  PACKING: 'PENGEMASAN',
};

export function normalizeLaundryStageKey(raw?: string | null): string {
  const upper = String(raw || '').trim().toUpperCase();
  if (!upper) return '';
  return LAUNDRY_STAGE_ALIAS_MAP[upper] || upper;
}

export type LaundryStationBucket =
  | 'SORTING'
  | 'WASHING_DRYING'
  | 'IRONING_FOLDING'
  | 'PACKING_RACK';

const WORKSHOP_PRE_WASH_STAGES = new Set(['DROP_OFF', 'LABEL', 'SORTIR']);
const WORKSHOP_WASH_DRY_STAGES = new Set(['CLEANING', 'SPOTTING', 'CUCI', 'KERING']);
const WORKSHOP_IRON_FOLD_STAGES = new Set(['DETAILING', 'SETRIKA', 'EXTRA_SETRIKA', 'LIPAT']);
const WORKSHOP_PACK_RACK_STAGES = new Set(['PENGEMASAN', 'RACK_STORAGE', 'HANDOVER']);

/**
 * Memetakan key tahap produksi ke 4 stasiun Workshop secara dinamis:
 * tahap bawaan tetap presisi, sedangkan custom stage milik Owner mengikuti `macroStatus` dari DB/Settings.
 */
export function mapStageToStationBucket(
  rawKey?: string | null,
  masterStages: ProductionStageDefinition[] = []
): LaundryStationBucket {
  const canon = normalizeLaundryStageKey(rawKey || 'SORTIR');

  if (WORKSHOP_PRE_WASH_STAGES.has(canon)) return 'SORTING';
  if (WORKSHOP_WASH_DRY_STAGES.has(canon)) return 'WASHING_DRYING';
  if (WORKSHOP_IRON_FOLD_STAGES.has(canon)) return 'IRONING_FOLDING';
  if (WORKSHOP_PACK_RACK_STAGES.has(canon)) return 'PACKING_RACK';

  const matched =
    masterStages.find((s) => normalizeLaundryStageKey(s.key) === canon) ||
    DEFAULT_PRODUCTION_STAGES.find((s) => normalizeLaundryStageKey(s.key) === canon);

  const macro = String(matched?.macroStatus || '').toUpperCase();
  if (macro === 'WASHING_DRYING') return 'WASHING_DRYING';
  if (macro === 'IRONING_PACKING') return 'IRONING_FOLDING';
  if (macro === 'READY_FOR_PICKUP' || macro === 'COMPLETED') return 'PACKING_RACK';
  return 'SORTING';
}

export interface ResolvedOrderOperationalContext {
  mode: 'IN_PROGRESS' | 'READY_NEXT';
  targetStage: { key: string; name: string } | null;
  activeMachine: string | null;
  activeOperator: string | null;
  isLabelDone: boolean;
  canonCurrent: string;
  stationStageKey: string;
  completedSet: Set<string>;
  inProgressCanon: string;
  queueBadgeLabel: string;
  productionBadgeLabel: string;
  isInProgress: boolean;
  isNeedsLabel: boolean;
  isWaitingSortir: boolean;
  isReadyRack: boolean;
  isDone: boolean;
}

/**
 * Menghitung konteks tahapan operasional 4-warna (Single Source of Truth)
 * agar Antrean (Queue), Stasiun Produksi (Workshop), dan Tracker Modal 100% sinkron.
 */
export function resolveOrderOperationalContext(
  order: LaundryQueueOrder,
  masterStages: ProductionStageDefinition[] = DEFAULT_PRODUCTION_STAGES
): ResolvedOrderOperationalContext {
  const completedSet = new Set<string>(['DROP_OFF', ...(order.completedStageKeys || [])].map((k) => normalizeLaundryStageKey(k)));
  for (const lg of order.stageLogs || []) {
    const cKey = normalizeLaundryStageKey(lg.canonicalStage || lg.stage);
    if (cKey && lg.completedAt) completedSet.add(cKey);
  }
  if (order.isSorted) completedSet.add('SORTIR');
  if (order.status === 'READY_FOR_PICKUP' || order.status === 'COMPLETED') {
    completedSet.add('RACK_STORAGE');
  }
  if (order.status === 'COMPLETED') completedSet.add('HANDOVER');

  const isLabelDone = Boolean(order.isLabelPrinted || completedSet.has('LABEL'));
  const canonCurrent = normalizeLaundryStageKey(order.currentStage || 'LABEL') || 'LABEL';
  const inProgressCanon = order.inProgressStageKey
    ? normalizeLaundryStageKey(order.inProgressStageKey)
    : (() => {
        const openLog = (order.stageLogs || []).find((l) => !l.completedAt);
        return openLog ? normalizeLaundryStageKey(openLog.canonicalStage || openLog.stage) : '';
      })();

  const sourceStages =
    Array.isArray(order.resolvedStages) && order.resolvedStages.length > 0
      ? order.resolvedStages.map((s) => ({ key: normalizeLaundryStageKey(s.key), name: s.name }))
      : (masterStages.length > 0 ? masterStages : DEFAULT_PRODUCTION_STAGES)
          .filter((s) => s && s.isActive !== false)
          .sort((a, b) => Number(a.sequence ?? 0) - Number(b.sequence ?? 0))
          .map((s) => ({ key: normalizeLaundryStageKey(s.key), name: s.name }));

  const sequence = [...sourceStages, { key: 'RACK_STORAGE', name: 'Masuk Rak (Siap Ambil)' }];

  const findStageName = (targetCanon: string) =>
    sourceStages.find((s) => normalizeLaundryStageKey(s.key) === targetCanon)?.name ||
    masterStages.find((s) => normalizeLaundryStageKey(s.key) === targetCanon)?.name ||
    LAUNDRY_11_STAGES.find((s) => normalizeLaundryStageKey(s.key) === targetCanon)?.label ||
    targetCanon;

  const isReadyRack = order.status === 'READY_FOR_PICKUP';
  const isDone = order.status === 'COMPLETED';

  // State 1: Tahap sedang dikerjakan (Biru)
  if (inProgressCanon && !isDone && !isReadyRack) {
    const found = sequence.find((s) => normalizeLaundryStageKey(s.key) === inProgressCanon);
    const openLog = (order.stageLogs || []).find(
      (l) => normalizeLaundryStageKey(l.canonicalStage || l.stage) === inProgressCanon && !l.completedAt
    );
    const stageName = found?.name || findStageName(inProgressCanon);
    const activeMachine = openLog?.machineName || null;

    return {
      mode: 'IN_PROGRESS',
      targetStage: found || { key: inProgressCanon, name: stageName },
      activeMachine,
      activeOperator: openLog?.operatorName || null,
      isLabelDone,
      canonCurrent,
      stationStageKey: inProgressCanon,
      completedSet,
      inProgressCanon,
      queueBadgeLabel: isReadyRack
        ? `Di Rak ${order.rackCode || 'Simpan'}`
        : `Sedang Diproses: ${stageName}`,
      productionBadgeLabel: `Sedang Diproses: ${stageName}${activeMachine ? ` • ${activeMachine}` : ''}`,
      isInProgress: true,
      isNeedsLabel: false,
      isWaitingSortir: false,
      isReadyRack,
      isDone,
    };
  }

  // State 2: Target tahap berikutnya (Kuning / Hijau Rak / Selesai)
  let nextTarget: { key: string; name: string } | null = null;
  if (canonCurrent !== 'RACK_STORAGE' && canonCurrent !== 'HANDOVER' && !isReadyRack && !isDone) {
    const curIdx = sequence.findIndex((s) => normalizeLaundryStageKey(s.key) === canonCurrent);
    if (curIdx >= 0 && !completedSet.has(canonCurrent)) {
      nextTarget = sequence[curIdx];
    } else {
      const startScan = curIdx >= 0 ? curIdx + 1 : 0;
      nextTarget =
        sequence.find((s, i) => i >= startScan && !completedSet.has(normalizeLaundryStageKey(s.key))) ||
        sequence.find((s) => !completedSet.has(normalizeLaundryStageKey(s.key))) || {
          key: 'RACK_STORAGE',
          name: 'Masuk Rak (Siap Ambil)',
        };
    }
  }

  const isNeedsLabel = !isLabelDone && !order.isSorted && canonCurrent === 'LABEL' && !isReadyRack && !isDone;
  const isWaitingSortir = !order.isSorted && !isNeedsLabel && !isReadyRack && !isDone;

  const stationStageKey = !order.isSorted
    ? isNeedsLabel
      ? 'LABEL'
      : 'SORTIR'
    : nextTarget
    ? normalizeLaundryStageKey(nextTarget.key)
    : canonCurrent;

  const queueBadgeLabel = isReadyRack
    ? `Di Rak ${order.rackCode || 'Simpan'}`
    : isDone
    ? 'Selesai Diserahkan'
    : isNeedsLabel
    ? 'Diterima • Wajib Cetak Label'
    : isWaitingSortir
    ? 'Diterima • Menunggu Sortir'
    : nextTarget
    ? `Siap: ${nextTarget.name}`
    : findStageName(canonCurrent);

  const productionBadgeLabel = isNeedsLabel
    ? 'Wajib Cetak Label'
    : isWaitingSortir
    ? 'Menunggu Sortir'
    : nextTarget
    ? `Siap: ${nextTarget.name}`
    : 'Siap Proses';

  return {
    mode: 'READY_NEXT',
    targetStage: nextTarget,
    activeMachine: null,
    activeOperator: null,
    isLabelDone,
    canonCurrent,
    stationStageKey,
    completedSet,
    inProgressCanon: '',
    queueBadgeLabel,
    productionBadgeLabel,
    isInProgress: false,
    isNeedsLabel,
    isWaitingSortir,
    isReadyRack,
    isDone,
  };
}

/**
 * Memilih kode rak secara dinamis dari master rak outlet (tanpa hardcode 'RAK-A1'):
 * prioritas order.rackCode -> rak aktif yang belum penuh -> rak pertama -> string kosong.
 */
export function pickPreferredRackCode(
  currentRackCode?: string | null,
  racks: LaundryRack[] = []
): string {
  if (currentRackCode && currentRackCode.trim()) {
    return currentRackCode.trim();
  }
  const activeRacks = racks.filter((r) => r && r.isActive !== false);
  const available = activeRacks.find((r) => (r.currentCount || 0) < (r.capacity || 1));
  return available?.code || activeRacks[0]?.code || '';
}

/**
 * Memilih kode mesin secara dinamis dari master mesin outlet (tanpa hardcode 'W-01'/'D-01').
 */
export function pickPreferredMachineCode(
  machines: LaundryMachine[],
  targetType: 'WASHER' | 'DRYER',
  preferredCode?: string | null
): string {
  if (preferredCode && preferredCode.trim()) {
    return preferredCode.trim();
  }
  const matching = machines.filter((m) => m.machineType === targetType);
  const active = matching.find((m) => m.status === 'ACTIVE');
  return active?.code || '';
}

export type LaundrySlaStatusType = 'OVERDUE' | 'DUE_TODAY' | 'NORMAL';

/**
 * Evaluasi status tenggat waktu SLA satu pesanan laundry.
 */
export function evaluateLaundrySlaStatus(
  order: LaundryQueueOrder,
  options?: { ignoreReadyForPickup?: boolean }
): LaundrySlaStatusType {
  if (!order.estimatedReadyAt || order.status === 'COMPLETED') return 'NORMAL';
  if (options?.ignoreReadyForPickup && order.status === 'READY_FOR_PICKUP') return 'NORMAL';

  const now = new Date();
  const est = new Date(order.estimatedReadyAt);
  if (est.getTime() < now.getTime()) return 'OVERDUE';
  if (
    est.getDate() === now.getDate() &&
    est.getMonth() === now.getMonth() &&
    est.getFullYear() === now.getFullYear()
  ) {
    return 'DUE_TODAY';
  }
  return 'NORMAL';
}

/**
 * Pembanding urutan kartu berbasis Prioritas SLA:
 * Overdue -> Jatuh Tempo Hari Ini -> Estimasi Selesai Terdekat -> Terbaru.
 */
export function compareOrdersBySlaPriority(a: LaundryQueueOrder, b: LaundryQueueOrder): number {
  const rankMap: Record<LaundrySlaStatusType, number> = {
    OVERDUE: 0,
    DUE_TODAY: 1,
    NORMAL: 2,
  };
  const rankA = rankMap[evaluateLaundrySlaStatus(a)];
  const rankB = rankMap[evaluateLaundrySlaStatus(b)];
  if (rankA !== rankB) return rankA - rankB;

  const estA = a.estimatedReadyAt ? new Date(a.estimatedReadyAt).getTime() : Number.MAX_SAFE_INTEGER;
  const estB = b.estimatedReadyAt ? new Date(b.estimatedReadyAt).getTime() : Number.MAX_SAFE_INTEGER;
  if (estA !== estB) return estA - estB;

  const createdA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
  const createdB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
  return createdB - createdA;
}
