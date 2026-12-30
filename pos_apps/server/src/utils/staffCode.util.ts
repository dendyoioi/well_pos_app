import { Prisma, PrismaClient } from '@prisma/client';

/**
 * Standar Kanonikal ID Staff Well POS: tepat 5 digit angka ("00001" - "99999").
 * Digunakan bersama pada terminal kasir (PIN Numpad 5-digit), Manajemen Staf,
 * Onboarding Toko, dan Dual-Write User.
 */
export const STAFF_CODE_REGEX = /^\d{5}$/;

export interface StaffCodeRange {
  start: number;
  end: number;
}

/**
 * Menentukan rentang nomor 5-digit berdasarkan peran sistem:
 * - OWNER / ADMIN : 00001 - 09999
 * - CASHIER       : 10001 - 49999
 * - Peran lainnya : 50001 - 99999
 */
export function getStaffCodeRangeForRole(role?: string | null): StaffCodeRange {
  const upper = (role || 'CASHIER').toUpperCase();
  if (upper === 'OWNER' || upper === 'ADMIN') {
    return { start: 1, end: 9999 };
  }
  if (upper === 'CASHIER') {
    return { start: 10001, end: 49999 };
  }
  return { start: 50001, end: 99999 };
}

/**
 * Menghasilkan ID Staff 5-digit unik berikutnya untuk tenant & peran tertentu.
 */
export async function generateNextStaffCode(
  db: PrismaClient | Prisma.TransactionClient,
  tenantId: string,
  role?: string | null
): Promise<string> {
  const existingUsers = await db.user.findMany({
    where: { tenantId },
    select: { userCode: true },
  });
  return pickNextStaffCodeFromSet(
    new Set(existingUsers.map((u) => u.userCode).filter((c): c is string => Boolean(c))),
    role
  );
}

/**
 * Memilih ID Staff 5-digit unik berikutnya dari himpunan kode yang sudah terpakai.
 */
export function pickNextStaffCodeFromSet(
  existingCodes: Set<string>,
  role?: string | null
): string {
  const { start, end } = getStaffCodeRangeForRole(role);
  for (let i = start; i <= end; i++) {
    const candidate = String(i).padStart(5, '0');
    if (!existingCodes.has(candidate)) {
      return candidate;
    }
  }
  return String(Date.now()).slice(-5).padStart(5, '0');
}
