import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AuthUserPayload } from '../types/auth';
import { roleService } from '../services/role.service';

interface JwtPayloadDecoded {
  userId: string;
  role: Role;
  outletId: string | null;
  tenantId?: string;
  tokenVersion?: number;
}

interface CachedUserAuth {
  user: {
    id: string;
    email: string | null;
    name: string;
    role: Role;
    customRoleId: string | null;
    outletId: string | null;
    tenantId: string;
    isActive: boolean;
    tokenVersion: number;
  };
  expiresAt: number;
}

const USER_AUTH_CACHE_TTL_MS = 30 * 1000; // 30 detik
const USER_AUTH_CACHE_MAX_ENTRIES = 1000;
const userAuthCache = new Map<string, CachedUserAuth>();

/**
 * Invalidate in-memory auth cache for a specific user, or all users if userId is omitted.
 */
export const invalidateUserAuthCache = (userId?: string): void => {
  if (userId) {
    userAuthCache.delete(userId);
  } else {
    userAuthCache.clear();
  }
};

/**
 * Middleware untuk memverifikasi JWT token di header Authorization (Bearer <token>)
 */
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        status: 'error',
        message: 'Akses ditolak: Token otentikasi tidak ditemukan',
      });
    }

    const token = authHeader.split(' ')[1];
    // Fix K2: Tidak ada fallback hardcoded. JWT_SECRET harus ada di environment.
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      console.error('[FATAL] JWT_SECRET tidak ditemukan di environment saat memverifikasi token');
      return res.status(500).json({ status: 'error', message: 'Konfigurasi keamanan server tidak valid' });
    }

    let decoded: JwtPayloadDecoded;
    try {
      decoded = jwt.verify(token, secret) as JwtPayloadDecoded;
    } catch {
      return res.status(401).json({
        status: 'error',
        message: 'Akses ditolak: Token tidak valid atau telah kadaluarsa',
      });
    }

    // Pastikan user masih aktif di database dan periksa versi token (dengan in-memory TTL cache 30 detik)
    const now = Date.now();
    const cached = userAuthCache.get(decoded.userId);
    let user: CachedUserAuth['user'] | null = null;

    if (cached && cached.expiresAt > now) {
      user = cached.user;
    } else {
      user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          customRoleId: true,
          outletId: true,
          tenantId: true,
          isActive: true,
          tokenVersion: true,
        },
      });

      if (user) {
        if (userAuthCache.size >= USER_AUTH_CACHE_MAX_ENTRIES) {
          const oldestKey = userAuthCache.keys().next().value;
          if (oldestKey) userAuthCache.delete(oldestKey);
        }
        userAuthCache.set(decoded.userId, {
          user,
          expiresAt: now + USER_AUTH_CACHE_TTL_MS,
        });
      }
    }

    if (!user || !user.isActive) {
      userAuthCache.delete(decoded.userId);
      return res.status(401).json({
        status: 'error',
        message: 'Akun pengguna tidak aktif atau tidak ditemukan',
      });
    }

    // Periksa apakah sesi perangkat telah dicabut (force logout / session revoked)
    if (decoded.tokenVersion !== undefined && decoded.tokenVersion < user.tokenVersion) {
      userAuthCache.delete(decoded.userId);
      return res.status(401).json({
        status: 'error',
        code: 'SESSION_REVOKED',
        message: 'Sesi login perangkat Anda telah dicabut oleh pemilik toko. Silakan login kembali.',
      });
    }

    // Lampirkan payload user ke objek request
    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      customRoleId: user.customRoleId,
      outletId: user.outletId,
      tenantId: user.tenantId,
    };

    next();
  } catch (error) {
    console.error('Authentication error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat memverifikasi otentikasi',
    });
  }
};

/**
 * Middleware khusus untuk endpoint GET /api/auth/paired-cashiers:
 * Menerima Bearer JWT sesi login (untuk Backoffice seperti OrdersView) ATAU
 * header X-Pairing-Token yang diterbitkan oleh POST /api/auth/pair-device (untuk layar PIN LoginPage).
 */
export const authenticatePairedCashiers = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authenticate(req, res, next);
  }

  const pairingToken = req.headers['x-pairing-token'];
  if (!pairingToken || typeof pairingToken !== 'string') {
    return res.status(401).json({
      status: 'error',
      message: 'Akses ditolak: Token otentikasi tidak ditemukan',
    });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return res.status(500).json({ status: 'error', message: 'Konfigurasi keamanan server tidak valid' });
  }

  try {
    const decoded = jwt.verify(pairingToken, secret) as {
      purpose?: string;
      tenantId?: string;
    };
    if (decoded.purpose !== 'PAIRED_DEVICE_CASHIERS' || !decoded.tenantId) {
      return res.status(401).json({
        status: 'error',
        message: 'Token pairing perangkat tidak valid',
      });
    }
    (req as any).tenantId = decoded.tenantId;
    return next();
  } catch {
    return res.status(401).json({
      status: 'error',
      message: 'Token pairing perangkat telah kadaluarsa. Silakan hubungkan ulang perangkat.',
    });
  }
};

/**
 * Middleware RBAC (Role-Based Access Control)
 * Membatasi akses endpoint hanya untuk role tertentu (misal: ADMIN, SUPERVISOR)
 */
export const authorize = (...allowedRoles: Role[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        status: 'error',
        message: 'Pengguna belum terautentikasi',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        status: 'error',
        message: `Akses dilarang: Role '${req.user.role}' tidak memiliki izin untuk tindakan ini`,
      });
    }

    next();
  };
};

/**
 * Middleware RBAC granular berdasarkan permission ID di Manajemen Staf (roleService).
 * OWNER & ADMIN selalu lolos. Role lain dicek dari customRoleId / role default tenant.
 */
export const requirePermission = (permissionId: string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        status: 'error',
        message: 'Pengguna belum terautentikasi',
      });
    }

    const tenantId = req.user.tenantId || req.tenantId;
    if (!tenantId) {
      return res.status(401).json({
        status: 'error',
        message: 'Konteks tenant tidak ditemukan',
      });
    }

    const allowed = roleService.userHasPermission(
      tenantId,
      req.user.role,
      req.user.customRoleId,
      permissionId
    );

    if (!allowed) {
      return res.status(403).json({
        status: 'error',
        message: `Akses ditolak: Anda tidak memiliki izin '${permissionId}'. Hubungi Owner untuk mengatur hak akses di Manajemen Staf.`,
      });
    }

    next();
  };
};
