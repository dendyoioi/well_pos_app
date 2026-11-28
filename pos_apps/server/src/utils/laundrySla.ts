export interface OutletOperatingHoursConfig {
  enabled: boolean;
  openTime: string; // "HH:mm", default "08:00"
  closeTime: string; // "HH:mm", default "21:00"
  closedDays: number[]; // 0 = Minggu .. 6 = Sabtu
}

export const DEFAULT_OUTLET_OPERATING_HOURS: OutletOperatingHoursConfig = {
  enabled: true,
  openTime: '08:00',
  closeTime: '21:00',
  closedDays: [],
};

interface LocalDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dayOfWeek: number; // 0 = Sunday .. 6 = Saturday
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const dtfCache = new Map<string, Intl.DateTimeFormat>();

function getSafeTimezone(tz?: string | null): string {
  const candidate = (tz || '').trim() || 'Asia/Jakarta';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return 'Asia/Jakarta';
  }
}

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = dtfCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
      hour12: false,
    });
    dtfCache.set(timeZone, fmt);
  }
  return fmt;
}

function getLocalParts(date: Date, timeZone: string): LocalDateTimeParts {
  const parts = getFormatter(timeZone).formatToParts(date);
  let year = 1970;
  let month = 1;
  let day = 1;
  let hour = 0;
  let minute = 0;
  let second = 0;
  let dayOfWeek = 0;

  for (const p of parts) {
    if (p.type === 'year') year = Number(p.value);
    else if (p.type === 'month') month = Number(p.value);
    else if (p.type === 'day') day = Number(p.value);
    else if (p.type === 'hour') {
      const h = Number(p.value);
      hour = h === 24 ? 0 : h;
    } else if (p.type === 'minute') minute = Number(p.value);
    else if (p.type === 'second') second = Number(p.value);
    else if (p.type === 'weekday') {
      dayOfWeek = WEEKDAY_MAP[p.value] ?? 0;
    }
  }

  return { year, month, day, hour, minute, second, dayOfWeek };
}

function getTimezoneOffsetMs(utcTsMs: number, timeZone: string): number {
  const p = getLocalParts(new Date(utcTsMs), timeZone);
  const asUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtcMs - utcTsMs;
}

function localWallClockToUtcDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string
): Date {
  const guessUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const offset1 = getTimezoneOffsetMs(guessUtcMs, timeZone);
  const pass1 = guessUtcMs - offset1;
  const offset2 = getTimezoneOffsetMs(pass1, timeZone);
  return new Date(guessUtcMs - offset2);
}

function parseTimeToMinutes(raw?: string | null, fallbackMinutes = 480): number {
  if (!raw || typeof raw !== 'string') return fallbackMinutes;
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallbackMinutes;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallbackMinutes;
  }
  return h * 60 + m;
}

export function normalizeOperatingHoursConfig(
  raw?: Partial<OutletOperatingHoursConfig> | null
): OutletOperatingHoursConfig {
  const openTime =
    typeof raw?.openTime === 'string' && /^\d{2}:\d{2}$/.test(raw.openTime.trim())
      ? raw.openTime.trim()
      : DEFAULT_OUTLET_OPERATING_HOURS.openTime;
  const closeTime =
    typeof raw?.closeTime === 'string' && /^\d{2}:\d{2}$/.test(raw.closeTime.trim())
      ? raw.closeTime.trim()
      : DEFAULT_OUTLET_OPERATING_HOURS.closeTime;
  const closedDays = Array.isArray(raw?.closedDays)
    ? Array.from(
        new Set(
          raw.closedDays
            .map((d) => Number(d))
            .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        )
      )
    : [];

  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : true,
    openTime,
    closeTime,
    closedDays,
  };
}

/**
 * Menghitung estimasi waktu selesai cucian (estimatedReadyAt) berbasis jam buka,
 * jam tutup, dan hari libur operasional outlet secara akurat terhadap zona waktu outlet.
 *
 * Skema Hybrid:
 * - Layanan Express / Kilat (`durationHours < 24`): Dihitung menggunakan jam kerja efektif outlet.
 * - Layanan Reguler (`durationHours >= 24`): Dihitung per kalender lalu digeser ke jam buka berikutnya bila jatuh di luar jam buka / hari libur.
 */
export function calculateLaundryEstimatedReadyAt(
  startDate: Date,
  durationHours: number,
  config?: Partial<OutletOperatingHoursConfig> | null,
  timezone?: string | null
): Date {
  const safeDuration = Number.isFinite(durationHours) ? Math.max(0, durationHours) : 24;
  const normalized = normalizeOperatingHoursConfig(config);

  if (!normalized.enabled) {
    return new Date(startDate.getTime() + safeDuration * 3600 * 1000);
  }

  const safeTz = getSafeTimezone(timezone);

  let openMin = parseTimeToMinutes(normalized.openTime, 480); // 08:00
  let closeMin = parseTimeToMinutes(normalized.closeTime, 1260); // 21:00
  if (closeMin <= openMin) {
    openMin = 480;
    closeMin = 1260;
  }

  // Jika closedDays menutup semua 7 hari, abaikan closedDays untuk mencegah infinite loop
  const closedSet = new Set<number>(
    normalized.closedDays.length >= 7 ? [] : normalized.closedDays
  );

  let curYear: number;
  let curMonth: number;
  let curDay: number;
  let curDow: number;
  let curMin: number;

  const jumpToNextOpenDay = () => {
    for (let i = 0; i < 14; i++) {
      const nextDate = new Date(Date.UTC(curYear, curMonth - 1, curDay + 1));
      curYear = nextDate.getUTCFullYear();
      curMonth = nextDate.getUTCMonth() + 1;
      curDay = nextDate.getUTCDate();
      curDow = nextDate.getUTCDay();
      if (!closedSet.has(curDow)) {
        curMin = openMin;
        return;
      }
    }
    curMin = openMin;
  };

  if (safeDuration < 24) {
    // Aturan 1 — Express / Kilat: Jam Kerja Efektif
    const localStart = getLocalParts(startDate, safeTz);
    curYear = localStart.year;
    curMonth = localStart.month;
    curDay = localStart.day;
    curDow = localStart.dayOfWeek;
    curMin = localStart.hour * 60 + localStart.minute;

    let remainingMinutes = Math.max(1, Math.round(safeDuration * 60));

    if (closedSet.has(curDow) || curMin >= closeMin) {
      jumpToNextOpenDay();
    } else if (curMin < openMin) {
      curMin = openMin;
    }

    let safety = 0;
    while (remainingMinutes > 0 && safety < 500) {
      safety++;
      if (closedSet.has(curDow)) {
        jumpToNextOpenDay();
        continue;
      }
      const availableMinutesToday = closeMin - curMin;
      if (availableMinutesToday <= 0) {
        jumpToNextOpenDay();
        continue;
      }
      if (remainingMinutes <= availableMinutesToday) {
        curMin += remainingMinutes;
        remainingMinutes = 0;
        break;
      } else {
        remainingMinutes -= availableMinutesToday;
        jumpToNextOpenDay();
      }
    }

    const finalHour = Math.floor(curMin / 60);
    const finalMinute = curMin % 60;
    return localWallClockToUtcDate(
      curYear,
      curMonth,
      curDay,
      finalHour,
      finalMinute,
      localStart.second,
      safeTz
    );
  }

  // Aturan 2 — Reguler (>= 24 jam): Hitung hari kalender lalu geser bila di luar jam buka / hari libur
  const candidate = new Date(startDate.getTime() + safeDuration * 3600 * 1000);
  const candParts = getLocalParts(candidate, safeTz);
  curYear = candParts.year;
  curMonth = candParts.month;
  curDay = candParts.day;
  curDow = candParts.dayOfWeek;
  curMin = candParts.hour * 60 + candParts.minute;
  let finalSec = candParts.second;

  if (closedSet.has(curDow)) {
    jumpToNextOpenDay();
    finalSec = 0;
  } else if (curMin < openMin) {
    curMin = openMin;
    finalSec = 0;
  } else if (curMin > closeMin) {
    jumpToNextOpenDay();
    finalSec = 0;
  }

  const finalHour = Math.floor(curMin / 60);
  const finalMinute = curMin % 60;
  return localWallClockToUtcDate(
    curYear,
    curMonth,
    curDay,
    finalHour,
    finalMinute,
    finalSec,
    safeTz
  );
}
