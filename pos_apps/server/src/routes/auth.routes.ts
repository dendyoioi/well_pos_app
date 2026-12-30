import { Router } from 'express';
import {
  loginWithPassword,
  loginWithPin,
  getProfile,
  pairDevice,
  getPairedOutletCashiers,
  requestPasswordReset,
  confirmPasswordReset,
} from '../controllers/auth.controller';
import { authenticate, authenticatePairedCashiers } from '../middlewares/auth.middleware';

export const authRouter = Router();

/**
 * @route POST /api/auth/login
 * @desc Login user menggunakan Email dan Password (Portal Pemilik/Backoffice)
 */
authRouter.post('/login', loginWithPassword);

/**
 * @route POST /api/auth/password/reset/request
 * @desc Mengirimkan kode verifikasi OTP 6 digit ke email untuk permohonan reset kata sandi
 */
authRouter.post('/password/reset/request', requestPasswordReset);

/**
 * @route POST /api/auth/password/reset/confirm
 * @desc Memverifikasi OTP dan mengupdate kata sandi baru akun
 */
authRouter.post('/password/reset/confirm', confirmPasswordReset);

/**
 * @route POST /api/auth/pin-login
 * @desc Login cepat kasir / supervisor menggunakan PIN 6 digit
 */
authRouter.post('/pin-login', loginWithPin);

/**
 * @route POST /api/auth/pair-device
 * @desc Menghubungkan (Pairing) perangkat tablet/PC kasir ke Toko menggunakan ID Unik + PIN Owner/SPV
 */
authRouter.post('/pair-device', pairDevice);

/**
 * @route GET /api/auth/paired-cashiers
 * @desc Mengambil daftar staf kasir aktif pada outlet yang terpasang di perangkat ini
 * @security BUG-K1 Fix: Endpoint ini memerlukan token yang valid untuk mencegah enumerasi staf
 */
authRouter.get('/paired-cashiers', authenticatePairedCashiers, getPairedOutletCashiers);

/**
 * @route GET /api/auth/me
 * @desc Mendapatkan data profil akun yang sedang login (membutuhkan Bearer Token)
 */
authRouter.get('/me', authenticate, getProfile);


