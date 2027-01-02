import dotenv from 'dotenv';
dotenv.config();

import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { normalizeCompanyIdInput } from '../utils/companyId.util';
import { validateBusinessEmail } from '../utils/disposableEmailValidator';
import {
  sendPasswordResetOtpEmail,
  sendPasswordChangedNotificationEmail,
} from '../services/mail.service';
import { invalidateUserAuthCache } from '../middlewares/auth.middleware';
import { roleService, RolePermissions } from '../services/role.service';

// Fix K2: JWT_SECRET WAJIB ada di environment. Jika tidak ada, server gagal startup secara eksplisit.
// Generate dengan: openssl rand -hex 64
if (!process.env.JWT_SECRET) {
  throw new Error('[FATAL] JWT_SECRET tidak ditemukan di environment variables. Server tidak dapat dijalankan tanpa secret yang aman.');
}
const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = '7d';

// Skema validasi login email/password
const loginPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Format email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
});

// Skema validasi login PIN kasir
const loginPinSchema = z.object({
  pin: z.string().length(6, 'PIN harus terdiri dari 6 digit angka'),
  userCode: z.string().regex(/^\d{5}$/, 'ID Staff harus tepat 5 digit angka, contoh: 10001').optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  outletId: z.string().uuid().optional(),
  tenantId: z.string().uuid().optional(),
});

// Skema validasi pairing perangkat kasir ke toko menggunakan ID Toko + ID Staff Owner/SPV
const pairDeviceSchema = z.object({
  tenantSlug: z.string().min(1, 'ID Toko wajib diisi'),       // slug toko, misal: kopi-nusantara
  staffCode: z.string().regex(/^\d{5}$/, 'ID Staff harus tepat 5 digit angka, contoh: 00001'),
  authPin: z.string().length(6, 'PIN Otorisasi harus 6 digit'),
});

/**
 * Helper: Menyelesaikan metadata peran, nama peran kustom, dan izin aktif user
 */
const resolveUserRoleDetails = (user: {
  tenantId?: string | null;
  role: string;
  customRoleId?: string | null;
  tenant?: { businessVertical?: string | null; businessType?: string | null; name?: string | null } | null;
}) => {
  if (!user.tenantId) {
    return {
      customRoleId: null,
      customRoleName: null,
      permissions: [] as string[],
      businessPermissions: undefined as any,
    };
  }

  const isLaundry =
    user.tenant?.businessVertical === 'SERVICES' ||
    (typeof user.tenant?.businessType === 'string' && user.tenant.businessType.toLowerCase().includes('laundry')) ||
    (typeof user.tenant?.name === 'string' && user.tenant.name.toLowerCase().includes('laundry'));

  const allRoles = roleService.getTenantRoles(user.tenantId, Boolean(isLaundry));
  let matchedRole: RolePermissions | undefined;

  if (user.customRoleId) {
    matchedRole = allRoles.find((r) => r.id === user.customRoleId);
  }

  if (!matchedRole) {
    const sysRole = user.role.toUpperCase();
    if (sysRole === 'OWNER' || sysRole === 'ADMIN') {
      matchedRole = allRoles.find((r) => r.id === 'role-owner');
    } else if (sysRole === 'SUPERVISOR') {
      matchedRole = allRoles.find((r) => r.id === 'role-supervisor');
    } else if (sysRole === 'CASHIER') {
      matchedRole = allRoles.find((r) => r.id === 'role-cashier');
    } else if (sysRole === 'KITCHEN' || sysRole === 'BARISTA' || sysRole === 'PRODUCTION') {
      matchedRole = allRoles.find((r) => r.id === 'role-production' || r.id === 'role-barista');
    } else if (sysRole === 'WAREHOUSE') {
      matchedRole = allRoles.find((r) => r.id === 'role-warehouse');
    } else if (sysRole === 'WAITER' || sysRole === 'COURIER') {
      matchedRole = allRoles.find((r) => r.id === 'role-courier' || r.id === 'role-waiter');
    }
  }

  return {
    customRoleId: user.customRoleId || null,
    customRoleName: matchedRole ? matchedRole.name : null,
    permissions: matchedRole ? matchedRole.permissions : [],
    businessPermissions: matchedRole ? matchedRole.businessPermissions : undefined,
  };
};

/**
 * Helper: Ambil info langganan aktif tenant (FREE vs PRO)
 */
const getTenantSubscriptionInfo = async (tenantId: string) => {
  try {
    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT ts.id, ts.expires_at, ts.is_active, sp.code as plan_code, sp.name as plan_name, sp.features
       FROM "tenant_subscriptions" ts
       JOIN "subscription_plans" sp ON sp.id = ts.plan_id
       WHERE ts.tenant_id = $1 AND ts.is_active = true
       ORDER BY ts.created_at DESC LIMIT 1;`,
      tenantId
    );
    if (!rows || rows.length === 0) return null;
    const sub = rows[0];
    return {
      planCode: sub.plan_code,
      planName: sub.plan_name,
      features: (sub.features as string[]) || [],
      isPro: sub.plan_code === 'PRO',
      isFree: sub.plan_code === 'FREE',
      expiresAt: sub.expires_at,
    };
  } catch (err) {
    return null;
  }
};

/**
 * Controller: Login menggunakan Email & Password
 * @route POST /api/auth/login
 */
export const loginWithPassword = async (req: Request, res: Response) => {
  try {
    const parseResult = loginPasswordSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        status: 'error',
        message: 'Validasi input gagal',
        errors: parseResult.error.flatten().fieldErrors,
      });
    }

    const { email, password } = parseResult.data;

    // Cari user berdasarkan email (case-insensitive & trimmed)
    const user = await prisma.user.findFirst({
      where: {
        email: {
          equals: email,
          mode: 'insensitive',
        },
      },
      include: {
        outlet: {
          select: {
            id: true,
            name: true,
            address: true,
            phone: true,
            industries: true,
            timezone: true,
            operatingHoursConfig: true,
          },
        },
        tenant: {
          select: {
            id: true,
            name: true,
            phone: true,
            status: true,
            slug: true,
            businessType: true,
            businessVertical: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(401).json({
        status: 'error',
        message: 'Email atau kata sandi salah',
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        status: 'error',
        message: 'Akun Anda dinonaktifkan. Silakan hubungi administrator.',
      });
    }

    if (user.tenantId) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: user.tenantId },
        select: { status: true, name: true },
      });
      if (tenant?.status === 'PENDING') {
        return res.status(403).json({
          status: 'error',
          code: 'TENANT_PENDING_APPROVAL',
          tenantName: tenant.name,
          message: `Akun bisnis "${tenant.name}" sedang dalam tahap peninjauan (Pending Approval) oleh tim SaaS. Silakan tunggu notifikasi persetujuan sebelum masuk.`,
        });
      }
    }

    // Verifikasi password hash
    if (!user.passwordHash) {
      return res.status(401).json({
        status: 'error',
        message: 'Pengguna ini tidak memiliki kata sandi aktif. Silakan gunakan Login PIN kasir.',
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({
        status: 'error',
        message: 'Email atau kata sandi salah',
      });
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        userId: user.id,
        role: user.role,
        outletId: user.outletId,
        tenantId: user.tenantId,
        tokenVersion: user.tokenVersion || 1,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    // Ambil info paket langganan tenant (FREE vs PRO)
    const subscriptionInfo = user.tenantId ? await getTenantSubscriptionInfo(user.tenantId) : null;
    const roleDetails = resolveUserRoleDetails(user);

    return res.status(200).json({
      status: 'success',
      message: 'Login berhasil',
      data: {
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          userCode: user.userCode,
          customRoleId: roleDetails.customRoleId,
          customRoleName: roleDetails.customRoleName,
          permissions: roleDetails.permissions,
          businessPermissions: roleDetails.businessPermissions,
          canCashOut: user.canCashOut ?? false,
          hasPin: !!user.pinHash,
          hasVoidPin: !!user.voidPinHash,
          tenantId: user.tenantId,
          tenant: user.tenant
            ? {
                id: user.tenant.id,
                name: user.tenant.name,
                phone: user.tenant.phone,
                slug: user.tenant.slug,
                businessType: user.tenant.businessType,
                businessVertical: user.tenant.businessVertical,
              }
            : null,
          outlet: user.outlet,
          subscription: subscriptionInfo,
        },
      },
    });
  } catch (error) {
    console.error('Error saat login dengan password:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan pada server saat proses login',
    });
  }
};

/**
 * Controller: Login cepat kasir menggunakan ID Staff (userCode) + PIN 6-digit
 * @route POST /api/auth/pin-login
 */
export const loginWithPin = async (req: Request, res: Response) => {
  try {
    const parseResult = loginPinSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        status: 'error',
        message: 'Validasi input gagal',
        errors: parseResult.error.flatten().fieldErrors,
      });
    }

    const { pin, userCode, email, outletId, tenantId } = parseResult.data;

    // Bangun filter pencarian user aktif yang memiliki PIN
    const whereClause: any = {
      isActive: true,
      pinHash: { not: null },
    };

    if (tenantId) whereClause.tenantId = tenantId;

    if (userCode && userCode.trim()) {
      // Cara baru: cari by userCode + tenantId (presisi, tidak perlu scan semua PIN)
      whereClause.userCode = userCode.trim();
    } else if (email) {
      whereClause.email = email;
    } else if (outletId) {
      // Fallback lama: scan PIN di outlet
      whereClause.OR = [
        { outletId },
        { outletId: null },
      ];
    }

    const candidateUsers = await prisma.user.findMany({
      where: whereClause,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        userCode: true,
        customRoleId: true,
        canCashOut: true,
        pinHash: true,
        voidPinHash: true,
        tokenVersion: true,
        tenantId: true,
        outletId: true,
        outlet: {
          select: {
            id: true,
            name: true,
            address: true,
            phone: true,
            industries: true,
            timezone: true,
            operatingHoursConfig: true,
          },
        },
        tenant: {
          select: {
            id: true,
            name: true,
            phone: true,
            slug: true,
            businessType: true,
            businessVertical: true,
          },
        },
      },
    });

    // Validasi PIN via bcrypt
    const matchingUsers: typeof candidateUsers = [];
    for (const cand of candidateUsers) {
      if (cand.pinHash) {
        const isMatch = await bcrypt.compare(pin, cand.pinHash);
        if (isMatch) matchingUsers.push(cand);
      }
    }

    if (matchingUsers.length === 0) {
      return res.status(401).json({
        status: 'error',
        message: 'ID Staff atau PIN tidak sesuai. Pastikan ID Staff dan PIN 6-digit Anda benar.',
      });
    }

    let user = matchingUsers[0];

    // Jika ada lebih dari 1 match (kasus PIN sama, userCode tidak disertakan)
    if (matchingUsers.length > 1) {
      const cashiers = matchingUsers.filter((u) => u.role === 'CASHIER');
      if (cashiers.length === 1) {
        user = cashiers[0];
      } else {
        return res.status(400).json({
          status: 'error',
          message: 'Ditemukan beberapa akun. Mohon sertakan ID Staff Anda.',
        });
      }
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        userId: user.id,
        role: user.role,
        outletId: user.outletId,
        tenantId: user.tenantId,
        tokenVersion: (user as any).tokenVersion || 1,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    const subscriptionInfo = user.tenantId ? await getTenantSubscriptionInfo(user.tenantId) : null;
    const roleDetails = resolveUserRoleDetails(user);

    return res.status(200).json({
      status: 'success',
      message: 'Login PIN kasir berhasil',
      data: {
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          userCode: user.userCode,
          customRoleId: roleDetails.customRoleId,
          customRoleName: roleDetails.customRoleName,
          permissions: roleDetails.permissions,
          businessPermissions: roleDetails.businessPermissions,
          canCashOut: (user as any).canCashOut ?? false,
          hasPin: !!user.pinHash,
          hasVoidPin: !!user.voidPinHash,
          tenantId: user.tenantId,
          tenant: (user as any).tenant || null,
          outlet: user.outlet,
          subscription: subscriptionInfo,
        },
      },
    });
  } catch (error) {
    console.error('Error saat login PIN:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan pada server saat proses login PIN',
    });
  }
};

/**
 * Controller: Mendapatkan profil user yang sedang login
 * @route GET /api/auth/me
 */
export const getProfile = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        status: 'error',
        message: 'Pengguna belum terautentikasi',
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: {
        outlet: {
          select: {
            id: true,
            name: true,
            address: true,
            phone: true,
            isActive: true,
            industries: true,
            timezone: true,
            operatingHoursConfig: true,
          },
        },
        tenant: {
          select: {
            id: true,
            name: true,
            phone: true,
            status: true,
            slug: true,
            businessType: true,
            businessVertical: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({
        status: 'error',
        message: 'Pengguna tidak ditemukan',
      });
    }

    // Ambil info paket langganan tenant (FREE vs PRO)
    const subscriptionInfo = user.tenantId ? await getTenantSubscriptionInfo(user.tenantId) : null;
    const roleDetails = resolveUserRoleDetails(user);

    return res.status(200).json({
      status: 'success',
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        userCode: user.userCode,
        customRoleId: roleDetails.customRoleId,
        customRoleName: roleDetails.customRoleName,
        permissions: roleDetails.permissions,
        businessPermissions: roleDetails.businessPermissions,
        canCashOut: user.canCashOut ?? false,
        hasPin: !!user.pinHash,
        hasVoidPin: !!user.voidPinHash,
        tenantId: user.tenantId,
        tenant: user.tenant
          ? {
              id: user.tenant.id,
              name: user.tenant.name,
              phone: user.tenant.phone,
              slug: user.tenant.slug,
              businessType: user.tenant.businessType,
              businessVertical: user.tenant.businessVertical,
            }
          : null,
        isActive: user.isActive,
        createdAt: user.createdAt,
        outlet: user.outlet,
        subscription: subscriptionInfo,
      },
    });
  } catch (error) {
    console.error('Error saat mengambil data profil:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat mengambil profil pengguna',
    });
  }
};

/**
 * Controller: Menghubungkan (Pairing) Perangkat Mesin Kasir ke Toko
 * @route POST /api/auth/pair-device
 */
/**
 * Controller: Pairing perangkat kasir menggunakan ID Toko (slug) + ID Staff Owner/SPV + PIN
 * Alur:
 *  1. Identifikasi tenant via slug toko
 *  2. Cari user Owner/SPV dalam tenant tersebut berdasarkan userCode
 *  3. Verifikasi PIN — hanya Owner/SPV yang berwenang pairing
 * @route POST /api/auth/pair-device
 */
export const pairDevice = async (req: Request, res: Response) => {
  try {
    const parseResult = pairDeviceSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        status: 'error',
        message: 'Validasi input gagal',
        errors: parseResult.error.flatten().fieldErrors,
      });
    }

    const { tenantSlug, staffCode, authPin } = parseResult.data;

    // Langkah 1: Identifikasi tenant via variants ID Toko (dengan/tanpa strip, upper/lowercase)
    const normalized = normalizeCompanyIdInput(tenantSlug);
    const tenant = await prisma.tenant.findFirst({
      where: {
        slug: { in: normalized.variants },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        outlets: {
          where: { isActive: true },
          select: { id: true, name: true, address: true, phone: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!tenant) {
      return res.status(404).json({
        status: 'error',
        message: 'ID Toko tidak ditemukan. Pastikan ID Toko Anda benar (contoh: DND-4829001).',
      });
    }

    if (tenant.status === 'PENDING') {
      return res.status(403).json({
        status: 'error',
        message: `Akun bisnis "${tenant.name}" belum diaktivasi. Hubungi administrator.`,
      });
    }

    // Langkah 2: Cari user aktif dalam tenant ini berdasarkan userCode
    const candidateUsers = await prisma.user.findMany({
      where: {
        tenantId: tenant.id,
        userCode: staffCode.trim(),
        isActive: true,
        pinHash: { not: null },
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        userCode: true,
        pinHash: true,
        tokenVersion: true,
        outletId: true,
        outlet: {
          select: {
            id: true,
            name: true,
            address: true,
            phone: true,
            industries: true,
            timezone: true,
            operatingHoursConfig: true,
          },
        },
        tenant: {
          select: {
            id: true,
            name: true,
            phone: true,
            slug: true,
            businessType: true,
            businessVertical: true,
          },
        },
      },
    });

    if (candidateUsers.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'ID Staff tidak ditemukan di toko ini atau belum memiliki PIN aktif.',
      });
    }

    // Langkah 3: Verifikasi PIN
    let authorizedUser: typeof candidateUsers[0] | null = null;
    for (const cand of candidateUsers) {
      if (cand.pinHash && (await bcrypt.compare(authPin, cand.pinHash))) {
        authorizedUser = cand;
        break;
      }
    }

    if (!authorizedUser) {
      return res.status(401).json({
        status: 'error',
        message: 'PIN tidak sesuai dengan ID Staff ini.',
      });
    }

    // Generate JWT token login otomatis
    const token = jwt.sign(
      {
        userId: authorizedUser.id,
        role: authorizedUser.role,
        outletId: authorizedUser.outletId,
        tenantId: tenant.id,
        tokenVersion: (authorizedUser as any).tokenVersion || 1,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    // Token pairing khusus perangkat terpasang (untuk mengambil daftar kasir di layar PIN sebelum login)
    const pairingToken = jwt.sign(
      {
        purpose: 'PAIRED_DEVICE_CASHIERS',
        tenantId: tenant.id,
      },
      JWT_SECRET,
      { expiresIn: '90d' }
    );

    const subscriptionInfo = await getTenantSubscriptionInfo(tenant.id);

    return res.status(200).json({
      status: 'success',
      message: `Perangkat berhasil dihubungkan dengan ${tenant.name}`,
      data: {
        tenant: {
          id: tenant.id,
          businessName: tenant.name,
          slug: tenant.slug,
        },
        outlets: tenant.outlets,
        authorizedBy: authorizedUser.name,
        pairingToken,
        token,
        user: {
          id: authorizedUser.id,
          name: authorizedUser.name,
          email: authorizedUser.email,
          role: authorizedUser.role,
          userCode: authorizedUser.userCode,
          hasPin: true,
          tenantId: tenant.id,
          outletId: authorizedUser.outletId,
          outlet: authorizedUser.outlet,
          subscription: subscriptionInfo,
        },
      },
    });
  } catch (error: any) {
    console.error('Error saat pairing perangkat:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal menghubungkan perangkat mesin kasir',
    });
  }
};



/**
 * Controller: Mengambil daftar kasir aktif di cabang yang sudah terpasang (paired)
 * @route GET /api/auth/paired-cashiers
 */
export const getPairedOutletCashiers = async (req: Request, res: Response) => {
  try {
    const { outletId } = req.query;
    const queryTenantId = req.query.tenantId as string;
    const authTenantId = (req as any).user?.tenantId || (req as any).tenantId;
    if (authTenantId && queryTenantId && authTenantId !== queryTenantId) {
      return res.status(403).json({ status: 'error', message: 'Tenant ID tidak sesuai dengan sesi/pairing perangkat' });
    }
    const tenantId = authTenantId || queryTenantId;
    if (!tenantId || typeof tenantId !== 'string') {
      return res.status(400).json({ status: 'error', message: 'Tenant ID wajib disertakan' });
    }

    const where: any = {
      tenantId,
      isActive: true,
      // Fix S3: Hanya tampilkan staf dengan role yang relevan untuk terminal kasir.
      // Petugas gudang (WAREHOUSE) tidak perlu muncul sebagai pilihan kasir.
      role: { in: ['CASHIER', 'SUPERVISOR', 'ADMIN', 'OWNER'] },
    };

    if (outletId && typeof outletId === 'string') {
      where.OR = [
        { outletId },
        { outletId: null },
      ];
    }

    const cashiers = await prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        role: true,
        email: true,
        userCode: true,
      },
      orderBy: { name: 'asc' },
    });

    return res.status(200).json({
      status: 'success',
      data: cashiers,
    });
  } catch (error: any) {
    console.error('Error memuat staf kasir:', error);
    return res.status(500).json({ status: 'error', message: 'Gagal memuat staf kasir' });
  }
};

/**
 * Controller: Mengirimkan Kode OTP Reset Kata Sandi
 * POST /api/auth/password/reset/request
 */
export const requestPasswordReset = async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      email: z.string().trim().toLowerCase().email('Format email tidak valid'),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        status: 'error',
        message: parsed.error.issues[0]?.message || 'Email tidak valid',
      });
    }

    const { email } = parsed.data;

    // 1. Validasi domain disposable
    const disposableCheck = validateBusinessEmail(email);
    if (!disposableCheck.isValid) {
      return res.status(400).json({
        status: 'error',
        message: disposableCheck.message,
      });
    }

    // 2. Cari akun terkait (User atau PlatformUser)
    const existingUser = await prisma.user.findFirst({
      where: { email, isActive: true },
      select: { id: true, name: true, email: true },
    });
    const existingPlatformUser = !existingUser
      ? await prisma.platformUser.findUnique({
          where: { email },
          select: { id: true, name: true, email: true },
        })
      : null;

    const account = existingUser || existingPlatformUser;

    // OWASP: Jika akun tidak ditemukan, tetap kembalikan respons sukses netral demi keamanan privasi
    if (!account) {
      return res.json({
        status: 'success',
        message: 'Jika email terdaftar, instruksi reset kata sandi telah dikirimkan ke kotak masuk Anda.',
      });
    }

    // 3. Rate limiting cooldown (60 detik)
    const recentOtp = await prisma.emailVerification.findFirst({
      where: {
        email,
        purpose: 'PASSWORD_RESET',
        createdAt: { gt: new Date(Date.now() - 60 * 1000) },
      },
    });

    if (recentOtp) {
      const waitSeconds = Math.max(
        1,
        Math.ceil((recentOtp.createdAt.getTime() + 60 * 1000 - Date.now()) / 1000)
      );
      return res.status(429).json({
        status: 'error',
        message: `Mohon tunggu ${waitSeconds} detik sebelum meminta kode OTP reset baru.`,
        retryAfter: waitSeconds,
      });
    }

    // 4. Batalkan OTP reset sebelumnya yang belum terverifikasi
    await prisma.emailVerification.deleteMany({
      where: {
        email,
        purpose: 'PASSWORD_RESET',
        isVerified: false,
      },
    });

    // 5. Generate 6-digit numeric OTP
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = await bcrypt.hash(otpCode, 10);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 menit

    // 6. Simpan OTP ke database
    await prisma.emailVerification.create({
      data: {
        email,
        otpHash,
        purpose: 'PASSWORD_RESET',
        expiresAt,
        isVerified: false,
      },
    });

    // 7. Kirim email OTP via Resend
    await sendPasswordResetOtpEmail(email, otpCode, account.name);

    return res.json({
      status: 'success',
      message: 'Kode OTP reset kata sandi telah dikirim ke email Anda. Berlaku selama 5 menit.',
      email,
      expiresInSeconds: 300,
    });
  } catch (err: any) {
    console.error('[AuthController] Error saat meminta reset kata sandi:', err);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan sistem saat memproses permintaan reset kata sandi.',
    });
  }
};

/**
 * Controller: Mengonfirmasi Kode OTP dan Menyimpan Kata Sandi Baru
 * POST /api/auth/password/reset/confirm
 */
export const confirmPasswordReset = async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      email: z.string().trim().toLowerCase().email('Format email tidak valid'),
      otp: z.string().trim().length(6, 'Kode OTP harus berupa 6 digit angka'),
      newPassword: z.string().min(6, 'Kata sandi baru minimal 6 karakter'),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        status: 'error',
        message: parsed.error.issues[0]?.message || 'Input tidak valid',
      });
    }

    const { email, otp, newPassword } = parsed.data;

    // 1. Cari OTP aktif di database
    const pendingVerification = await prisma.emailVerification.findFirst({
      where: {
        email,
        purpose: 'PASSWORD_RESET',
        isVerified: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!pendingVerification) {
      return res.status(400).json({
        status: 'error',
        message: 'Kode OTP tidak valid atau telah kedaluwarsa. Silakan minta kode baru.',
      });
    }

    // 2. Proteksi brute-force (maksimal 5 percobaan)
    if (pendingVerification.attempts >= 5) {
      await prisma.emailVerification.delete({ where: { id: pendingVerification.id } });
      return res.status(429).json({
        status: 'error',
        message: 'Batas percobaan OTP terlampaui (5x). Silakan ajukan permohonan reset baru.',
      });
    }

    // 3. Verifikasi hash OTP
    const isMatch = await bcrypt.compare(otp, pendingVerification.otpHash);
    if (!isMatch) {
      const currentAttempts = pendingVerification.attempts + 1;
      await prisma.emailVerification.update({
        where: { id: pendingVerification.id },
        data: { attempts: currentAttempts },
      });
      const remaining = 5 - currentAttempts;
      return res.status(400).json({
        status: 'error',
        message: `Kode OTP salah. Sisa kesempatan: ${remaining} kali lagi.`,
        remainingAttempts: remaining,
      });
    }

    // 4. Tandai OTP sebagai terverifikasi
    await prisma.emailVerification.update({
      where: { id: pendingVerification.id },
      data: {
        isVerified: true,
        verifiedAt: new Date(),
      },
    });

    // 5. Hash kata sandi baru
    const newPasswordHash = await bcrypt.hash(newPassword, 10);

    // 6. Update user (User / PlatformUser) dan cabut sesi aktif via tokenVersion
    await prisma.user.updateMany({
      where: { email },
      data: {
        passwordHash: newPasswordHash,
        tokenVersion: { increment: 1 },
      },
    });

    await prisma.platformUser.updateMany({
      where: { email },
      data: {
        passwordHash: newPasswordHash,
      },
    });

    invalidateUserAuthCache();

    // 7. Ambil profil user untuk email konfirmasi
    const userAccount = await prisma.user.findFirst({
      where: { email },
      select: { name: true },
    });

    // 8. Kirim email konfirmasi sukses ganti password (background asynchronous)
    sendPasswordChangedNotificationEmail(email, userAccount?.name).catch((notifyErr) =>
      console.warn('[AuthController] Gagal mengirim email notifikasi perubahan password:', notifyErr)
    );

    return res.json({
      status: 'success',
      message: 'Kata sandi berhasil diperbarui! Seluruh sesi aktif di perangkat lain telah dicabut demi keamanan. Silakan login kembali.',
    });
  } catch (err: any) {
    console.error('[AuthController] Error saat konfirmasi reset kata sandi:', err);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan sistem saat memperbarui kata sandi.',
    });
  }
};
