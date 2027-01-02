import React, { useState, useEffect } from 'react';
import {
  Store,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  LogIn,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Smartphone,
  Tablet,
  QrCode,
  RefreshCw,
  ShieldCheck,
  CreditCard,
  Coins,
  Percent,
  Gift,
  UserCheck,
  Printer,
  Check,
  Menu,
  X,
  Copy,
  Tag,
  Calculator,
  Sparkles,
  Mail,
  KeyRound,
  ShieldAlert,
  Clock,
  RotateCcw,
  Loader2,
  Zap,
} from 'lucide-react';
import { api } from '../services/api';
import { formatIndonesianWhatsApp, validateIndonesianWhatsApp } from '../utils/phone';
import { Modal, Input, WhatsAppInput } from '../components/ui';
import { WellPosLogo } from '../components/ui/WellPosLogo';

interface SaasLandingPageProps {
  onOpenPos: () => void;
  onOpenSuperadmin?: () => void;
}

export const SaasLandingPage: React.FC<SaasLandingPageProps> = ({
  onOpenPos,
}) => {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Modal Registration State (5 Fields for Owner Account Only)
  const [registerModalOpen, setRegisterModalOpen] = useState(() => {
    return window.location.hash.toLowerCase() === '#register';
  });
  const [regFirstName, setRegFirstName] = useState('');
  const [regLastName, setRegLastName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  // State Verifikasi Email & OTP Pendaftaran (Anti-Dummy Email)
  const [emailOtp, setEmailOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [otpCountdown, setOtpCountdown] = useState(0);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpSuccessMsg, setOtpSuccessMsg] = useState<string | null>(null);
  const [disposableEmailWarning, setDisposableEmailWarning] = useState<string | null>(null);

  // Konfigurasi dinamis biaya pendaftaran, token, dan paket katalog dari platform
  const [platformConfig, setPlatformConfig] = useState<{
    registrationFee: number;
    registrationBonusTokens: number;
    tokenPrice: number;
    minTokenPurchase: number;
    packages: any[];
  }>({
    registrationFee: 99000,
    registrationBonusTokens: 100,
    tokenPrice: 100,
    minTokenPurchase: 250,
    packages: [
      { id: 'pkg-starter-250', name: 'Starter 250', tokens: 250, label: 'Starter 250', price: 25000, badge: 'Trial Ramah', isPopular: false, description: 'Cocok untuk bisnis baru mulai buka' },
      { id: 'pkg-basic-1000', name: 'Basic 500', tokens: 500, label: 'Basic 500', price: 37500, badge: 'Paling Fleksibel', isPopular: false, description: 'Ideal untuk operasional harian kafe kecil' },
      { id: 'pkg-pro-2500', name: 'Pro 1.500', tokens: 1500, label: 'Pro 1.500', price: 90000, badge: '⭐ Paling Diminati', isPopular: true, description: 'Pilihan favorit resto dengan perputaran order tinggi' },
      { id: 'pkg-enterprise-5000', name: 'Enterprise 5.000', tokens: 5000, label: 'Enterprise 5.000', price: 225000, badge: 'Kapasitas Besar', isPopular: false, description: 'Untuk multi-outlet dengan volume transaksi masif' },
    ],
  });

  // State Kalkulator Efisiensi Biaya Token Live
  const [dailyTransactions, setDailyTransactions] = useState<number>(40);

  // State Navigasi & Tampilan
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // State Katalog Promo Publik
  const [publicPromos, setPublicPromos] = useState<any[]>([]);
  const [loadingPromos, setLoadingPromos] = useState(false);
  const [promoFilter, setPromoFilter] = useState<'ALL' | 'REGISTRATION' | 'TOPUP'>('ALL');
  const [copiedPromoCode, setCopiedPromoCode] = useState<string | null>(null);

  // State Voucher Promo Pendaftaran
  const [showPromoField, setShowPromoField] = useState(false);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<any | null>(null);
  const [validatingPromo, setValidatingPromo] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);

  const [registerSuccessData, setRegisterSuccessData] = useState<{
    ownerName: string;
    email: string;
    phone: string;
    finalAmount?: number;
    bonusTokens?: number;
    promoCode?: string;
    payment?: {
      invoiceNumber: string;
      amount: number;
      discountAmount: number;
      bonusTokens: number;
      isFree: boolean;
      qrString?: string;
      paymentUrl?: string;
      expiredAt?: string;
      isSandbox?: boolean;
    };
  } | null>(null);

  const [paymentPaid, setPaymentPaid] = useState(false);
  const [checkingPayment, setCheckingPayment] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Scroll listener untuk tombol Back-to-Top
  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 300);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Fetch katalog promo publik
  useEffect(() => {
    const loadPromos = async () => {
      setLoadingPromos(true);
      try {
        const res = await api.getPublicPromos();
        if (res.status === 'success' && res.data) {
          setPublicPromos(res.data);
        }
      } catch (e) {
        console.error('Gagal mengambil promo publik:', e);
      } finally {
        setLoadingPromos(false);
      }
    };
    loadPromos();
  }, []);

  const copyPromoCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedPromoCode(code);
    setTimeout(() => {
      setCopiedPromoCode(null);
    }, 2500);
  };

  const handleUsePromoFromCatalog = async (code: string) => {
    setRegisterSuccessData(null);
    setShowPromoField(true);
    setPromoInput(code);
    setRegisterModalOpen(true);
    setPromoError(null);
    setValidatingPromo(true);
    try {
      const res = await api.validateRegistrationPromo(code.trim());
      if (res.status === 'success' && res.data) {
        setAppliedPromo(res.data);
      } else {
        setPromoError(res.message || 'Kupon promo tidak dapat digunakan');
        setAppliedPromo(null);
      }
    } catch (err: any) {
      setPromoError(err.message || 'Gagal memeriksa kupon promo');
      setAppliedPromo(null);
    } finally {
      setValidatingPromo(false);
    }
  };

  // Polling status pembayaran Pakasir jika transaksi UNPAID
  useEffect(() => {
    if (!registerSuccessData?.payment || registerSuccessData.payment.isFree || paymentPaid) {
      return;
    }

    const invoiceNum = registerSuccessData.payment.invoiceNumber;
    let isMounted = true;
    const pollStartedAt = Date.now();
    const MAX_POLL_DURATION_MS = 15 * 60 * 1000; // Hentikan auto-polling setelah 15 menit (hemat egress)

    const checkRegistrationStatus = async () => {
      try {
        const res = await api.checkPakasirInvoiceStatus(invoiceNum);
        if (res.status === 'success' && res.data?.status === 'PAID') {
          if (isMounted) {
            setPaymentPaid(true);
          }
        }
      } catch (e) {
        // Silently catch polling error
      }
    };

    const interval = setInterval(() => {
      if (Date.now() - pollStartedAt >= MAX_POLL_DURATION_MS) {
        clearInterval(interval);
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) return; // Hemat bandwidth saat tab tidak aktif
      checkRegistrationStatus();
    }, 5000);

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        if (Date.now() - pollStartedAt < MAX_POLL_DURATION_MS) {
          checkRegistrationStatus();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      isMounted = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [registerSuccessData, paymentPaid]);

  const handleCheckPaymentStatus = async () => {
    if (!registerSuccessData?.payment?.invoiceNumber) return;
    setCheckingPayment(true);
    try {
      const res = await api.checkPakasirInvoiceStatus(registerSuccessData.payment.invoiceNumber);
      if (res.status === 'success' && res.data?.status === 'PAID') {
        setPaymentPaid(true);
      }
    } catch (err: any) {
      console.error('Gagal mengecek status pembayaran:', err);
    } finally {
      setCheckingPayment(false);
    }
  };

  // Fetch konfigurasi publik platform saat halaman dimuat
  useEffect(() => {
    api.getPublicPlatformConfig().then((res) => {
      if (res.status === 'success' && res.data) {
        const data = res.data;
        setPlatformConfig((prev) => ({
          ...prev,
          registrationFee: typeof data.registrationFee === 'number' ? data.registrationFee : prev.registrationFee,
          registrationBonusTokens: typeof data.registrationBonusTokens === 'number' ? data.registrationBonusTokens : prev.registrationBonusTokens,
          tokenPrice: typeof data.tokenPrice === 'number' ? data.tokenPrice : prev.tokenPrice,
          minTokenPurchase: typeof data.minTokenPurchase === 'number' ? data.minTokenPurchase : prev.minTokenPurchase,
          packages: Array.isArray(data.packages) && data.packages.length > 0 ? data.packages : prev.packages,
        }));
      }
    }).catch((err) => console.error('Gagal mengambil info konfigurasi platform:', err));
  }, []);

  // Listen to hash change for #register deep-linking
  useEffect(() => {
    const handleHash = () => {
      if (window.location.hash.toLowerCase() === '#register') {
        setRegisterSuccessData(null);
        setRegisterModalOpen(true);
      }
    };
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  // Timer countdown untuk tombol kirim ulang OTP (5 menit = 300 detik)
  useEffect(() => {
    if (otpCountdown > 0) {
      const timer = setTimeout(() => setOtpCountdown((c) => c - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [otpCountdown]);

  const formatOtpCountdown = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Cek cepat domain disposable di client untuk UX proaktif
  const isClientDisposableEmail = (emailStr: string): boolean => {
    const domain = emailStr.split('@')[1]?.toLowerCase().trim();
    if (!domain) return false;
    const known = [
      'mailinator.com', 'tempmail.com', 'temp-mail.org', '10minutemail.com',
      '10minutemail.net', 'guerrillamail.com', 'yopmail.com', 'throwawaymail.com',
      'trashmail.com', 'sharklasers.com', 'fakemail.net', 'dropmail.me',
      'emailondeck.com', 'mohmal.com', 'nada.ltd', 'getnada.com', 'inboxes.com', 'burnermail.io'
    ];
    return known.some((d) => domain === d || domain.endsWith('.' + d));
  };

  const handleEmailChange = (val: string) => {
    setRegEmail(val);
    setEmailVerified(false);
    setOtpSent(false);
    setEmailOtp('');
    setOtpError(null);
    setOtpSuccessMsg(null);
    if (isClientDisposableEmail(val)) {
      setDisposableEmailWarning('Email sementara / dummy tidak diizinkan. Gunakan email bisnis/pribadi resmi Anda.');
    } else {
      setDisposableEmailWarning(null);
    }
  };

  const handleSendOtp = async () => {
    setOtpError(null);
    setOtpSuccessMsg(null);
    const email = regEmail.trim();

    if (!email) {
      setOtpError('Masukkan alamat email Anda terlebih dahulu.');
      return;
    }

    if (!email.includes('@') || !email.includes('.')) {
      setOtpError('Format email tidak valid.');
      return;
    }

    if (isClientDisposableEmail(email)) {
      setOtpError('Email sementara / dummy tidak diizinkan. Gunakan email bisnis/pribadi resmi Anda.');
      return;
    }

    setOtpSending(true);
    try {
      const ownerName = `${regFirstName.trim()} ${regLastName.trim()}`.trim();
      const res = await api.sendRegistrationOtp({
        email,
        name: ownerName || undefined,
      });

      if (res.status === 'success') {
        setOtpSent(true);
        const expires = res.data?.expiresInSeconds || 300;
        setOtpCountdown(expires);
        setOtpSuccessMsg(res.message || 'Kode OTP 6 digit telah dikirim ke email Anda. Berlaku 5 menit.');
      } else {
        setOtpError(res.message || 'Gagal mengirim kode OTP verifikasi.');
      }
    } catch (err: any) {
      setOtpError(err.message || 'Terjadi kesalahan sistem saat mengirim kode OTP.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    setOtpError(null);
    setOtpSuccessMsg(null);

    const cleanOtp = emailOtp.trim();
    if (cleanOtp.length !== 6) {
      setOtpError('Masukkan 6 digit kode OTP secara lengkap.');
      return;
    }

    setOtpVerifying(true);
    try {
      const res = await api.verifyRegistrationOtp({
        email: regEmail.trim(),
        otp: cleanOtp,
      });

      if (res.status === 'success') {
        setEmailVerified(true);
        setOtpSuccessMsg('Alamat email Anda berhasil diverifikasi! ✓');
        setOtpError(null);
      } else {
        setOtpError(res.message || 'Kode OTP tidak sesuai atau telah kedaluwarsa.');
      }
    } catch (err: any) {
      setOtpError(err.message || 'Gagal memverifikasi kode OTP.');
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleApplyRegistrationPromo = async () => {
    if (!promoInput.trim()) return;
    setPromoError(null);
    setValidatingPromo(true);
    try {
      const res = await api.validateRegistrationPromo(promoInput.trim());
      if (res.status === 'success' && res.data) {
        setAppliedPromo(res.data);
      } else {
        setPromoError(res.message || 'Kupon promo tidak dapat digunakan');
        setAppliedPromo(null);
      }
    } catch (err: any) {
      setPromoError(err.message || 'Gagal memeriksa kupon promo');
      setAppliedPromo(null);
    } finally {
      setValidatingPromo(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!regFirstName.trim()) {
      setError('Nama depan wajib diisi.');
      return;
    }

    if (regPassword.length < 6) {
      setError('Kata sandi minimal 6 karakter.');
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    const phoneValidation = validateIndonesianWhatsApp(regPhone);
    if (!phoneValidation.isValid) {
      setError(phoneValidation.message || 'Nomor WhatsApp tidak valid. Masukkan nomor HP aktif diawali 08 atau 62 (contoh: 08123456789).');
      return;
    }

    if (!emailVerified) {
      setError('Alamat email belum diverifikasi. Mohon klik "Kirim OTP" dan masukkan kode verifikasi 6 digit yang dikirim ke email Anda terlebih dahulu.');
      return;
    }

    const formattedPhone = formatIndonesianWhatsApp(regPhone);

    setLoading(true);

    try {
      const res = await api.saasRegister({
        firstName: regFirstName.trim(),
        lastName: regLastName.trim(),
        phone: formattedPhone,
        email: regEmail.trim(),
        password: regPassword,
        confirmPassword: regConfirmPassword,
        promoCode: appliedPromo?.code,
      });

      if (res.status === 'success') {
        const paymentInfo = res.data?.payment;
        const isFree = paymentInfo ? paymentInfo.isFree : (appliedPromo ? appliedPromo.isFree : false);
        setRegisterSuccessData({
          ownerName: `${regFirstName.trim()} ${regLastName.trim()}`.trim(),
          email: regEmail.trim(),
          phone: formattedPhone,
          finalAmount: paymentInfo ? paymentInfo.amount : (appliedPromo ? appliedPromo.finalAmount : platformConfig.registrationFee),
          bonusTokens: paymentInfo ? paymentInfo.bonusTokens : (appliedPromo ? appliedPromo.totalBonusTokens : platformConfig.registrationBonusTokens),
          promoCode: appliedPromo?.code,
          payment: paymentInfo,
        });
        setPaymentPaid(Boolean(isFree));
        setRegisterModalOpen(true);
      } else {
        setError(res.message || 'Pendaftaran akun gagal. Mohon periksa kembali isian Anda.');
      }
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan sistem saat menghubungi server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden flex flex-col font-sans bg-gradient-to-b from-[#090d16] via-[#10244c] via-45% to-white text-slate-900 selection:bg-blue-600 selection:text-white">
      {/* =========================================================================
          TOP NAVIGATION BAR (ELEGAN, MODERN & ZERO-WRAPPING)
      ========================================================================= */}
      <nav className="sticky top-0 z-40 w-full bg-[#090d16]/90 backdrop-blur-md border-b border-white/10 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
          {/* Logo & Brand Identity */}
          <a href="#" className="flex items-center gap-3 group shrink-0">
            <WellPosLogo size="md" className="group-hover:scale-105 transition-transform" />
            <div className="flex flex-col">
              <span className="text-base sm:text-lg font-black tracking-tight text-white leading-tight">
                Well POS
              </span>
              <span className="text-[10px] text-slate-400 font-medium hidden sm:block leading-tight">
                Aplikasi Kasir &amp; Toko
              </span>
            </div>
          </a>

          {/* Desktop Navigation Links (Linear, Clean & Zero Wrapping) */}
          <div className="hidden lg:flex items-center gap-1 xl:gap-2 text-sm font-medium text-slate-300 whitespace-nowrap">
            <a
              href="#tampilan"
              className="px-3 py-1.5 rounded-full hover:text-white hover:bg-white/10 transition-all"
            >
              Tampilan
            </a>
            <a
              href="#fitur"
              className="px-3 py-1.5 rounded-full hover:text-white hover:bg-white/10 transition-all"
            >
              Fitur
            </a>
            <a
              href="#biaya"
              className="px-3 py-1.5 rounded-full hover:text-white hover:bg-white/10 transition-all"
            >
              Harga &amp; Token
            </a>
            <a
              href="#promo"
              className="px-3 py-1.5 rounded-full hover:text-white hover:bg-white/10 transition-all flex items-center gap-1.5 group"
            >
              <span>Promo</span>
              <span className="text-[10px] font-bold text-amber-300 bg-amber-400/15 border border-amber-400/30 px-1.5 py-0.5 rounded-full leading-none group-hover:bg-amber-400/25 transition-colors">
                Kupon
              </span>
            </a>
            <a
              href="#faq"
              className="px-3 py-1.5 rounded-full hover:text-white hover:bg-white/10 transition-all"
            >
              FAQ
            </a>
          </div>

          {/* Action CTAs & Mobile Burger Toggle */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0 whitespace-nowrap">
            <button
              onClick={onOpenPos}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl font-bold text-xs sm:text-sm text-slate-200 hover:text-white hover:bg-white/10 border border-white/15 transition-all active:scale-[0.98] cursor-pointer"
            >
              <LogIn className="w-4 h-4 text-slate-300" />
              <span>Masuk</span>
            </button>
            <button
              onClick={() => {
                setRegisterSuccessData(null);
                setRegisterModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-2 rounded-xl font-bold text-xs sm:text-sm bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/30 transition-all active:scale-[0.98] cursor-pointer"
            >
              <span>Daftar Sekarang</span>
            </button>

            {/* Mobile / Tablet Hamburger Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-xl bg-white/10 hover:bg-white/15 text-white transition-colors cursor-pointer"
              title={mobileMenuOpen ? 'Tutup Menu' : 'Buka Menu Navigasi'}
              aria-label="Toggle Navigation Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer / Dropdown */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-[#0c121e]/98 backdrop-blur-xl border-b border-white/10 px-4 py-3.5 space-y-1.5 animate-fade-in text-xs font-semibold">
            <a
              href="#tampilan"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-slate-200 hover:text-white hover:bg-white/5 transition-colors"
            >
              Tampilan Kasir Tablet &amp; Smartphone
            </a>
            <a
              href="#fitur"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-slate-200 hover:text-white hover:bg-white/5 transition-colors"
            >
              6 Manfaat &amp; Fitur Operasional Toko
            </a>
            <a
              href="#biaya"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-slate-200 hover:text-white hover:bg-white/5 transition-colors"
            >
              Skema Biaya &amp; Edukasi Token Transaksi
            </a>
            <a
              href="#promo"
              onClick={() => setMobileMenuOpen(false)}
              className="px-3.5 py-2.5 rounded-xl text-amber-300 hover:bg-white/5 transition-colors flex items-center justify-between"
            >
              <span>Katalog Promo &amp; Kode Voucher</span>
              <span className="text-[10px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30 px-2 py-0.5 rounded-full">
                Kupon Aktif
              </span>
            </a>
            <a
              href="#faq"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-slate-200 hover:text-white hover:bg-white/5 transition-colors"
            >
              Tanya Jawab (FAQ)
            </a>
          </div>
        )}
      </nav>

      {/* =========================================================================
          HERO SECTION (Gradasi Hitam -> Biru)
      ========================================================================= */}
      <main className="flex-1 w-full max-w-full overflow-x-hidden flex flex-col justify-center relative pt-10 pb-16 sm:pt-20 sm:pb-24">
        {/* =========================================================================
            HERO SECTION
        ========================================================================= */}
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 text-center w-full">
          {/* Badge Pengantar */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-blue-200 text-xs sm:text-sm font-semibold mb-5 sm:mb-6 max-w-full">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="truncate">Solusi Kasir Praktis &bull; Tanpa Beban Langganan Bulanan</span>
          </div>

          {/* Headline Utama */}
          <h1 className="text-2xl xs:text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-[1.2] max-w-4xl mx-auto">
            Kelola Penjualan, Stok, dan Laporan Usaha Jadi Jauh Lebih Rapi.
          </h1>

          {/* Subtitle Membumi */}
          <p className="mt-4 sm:mt-6 text-xs xs:text-sm sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed font-normal">
            Aplikasi kasir praktis untuk toko kelontong, kafe, warung, dan retail. Fleksibel di tablet kasir meja maupun smartphone genggam staf toko. Cukup bayar token per transaksi sukses—tanpa biaya bulanan yang memberatkan saat toko sepi!
          </p>

          {/* CTA Buttons */}
          <div className="mt-7 sm:mt-9 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 max-w-md sm:max-w-none mx-auto w-full">
            <button
              onClick={() => {
                setRegisterSuccessData(null);
                setRegisterModalOpen(true);
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 sm:px-8 py-3.5 rounded-xl font-bold text-sm bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/35 transition-all active:scale-[0.98] cursor-pointer"
            >
              <span>Daftar Akun Toko</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={onOpenPos}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 sm:px-8 py-3.5 rounded-xl font-bold text-sm bg-white/10 hover:bg-white/15 text-white border border-white/20 transition-all active:scale-[0.98] cursor-pointer"
            >
              <LogIn className="w-4 h-4 text-slate-200" />
              <span>Masuk ke Kasir</span>
            </button>
          </div>

          {/* Micro-Trust Badges */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[11px] sm:text-xs text-slate-300 font-medium">
            <div className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[3]" />
              <span>Bonus 100 Token Pertama</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[3]" />
              <span>Token Tidak Pernah Hangus</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[3]" />
              <span>Bebas Pakai HP &amp; Tablet yang Ada</span>
            </div>
          </div>

          {/* =========================================================================
              HERO 3D VISUAL SHOWCASE (Artwork Kasir 3D + Floating Pill Badges)
          ========================================================================= */}
          <div className="mt-8 sm:mt-12 relative max-w-5xl mx-auto w-full">
            {/* Ambient Backlight Glow */}
            <div className="absolute -inset-2 bg-gradient-to-r from-blue-600/30 via-indigo-500/25 to-cyan-400/30 rounded-[2.5rem] blur-2xl opacity-80 -z-10 pointer-events-none" />

            {/* Main Hero Card Container */}
            <div className="relative rounded-[2rem] sm:rounded-[2.5rem] bg-gradient-to-b from-white/12 to-white/5 border border-white/20 p-2 sm:p-3.5 shadow-2xl backdrop-blur-md overflow-hidden group">
              <div className="relative rounded-[1.5rem] sm:rounded-[2rem] overflow-hidden aspect-[16/9] w-full bg-slate-950">
                <img
                  src="/images/illustrations/hero-pos-system.jpg"
                  alt="Well POS Ekosistem Kasir Modern Tablet & Smartphone Handheld"
                  className="w-full h-full object-cover object-center group-hover:scale-[1.015] transition-transform duration-700 ease-out"
                  loading="eager"
                />

                {/* Floating Interactive Pill Badges over Hero Image */}
                <div className="absolute top-2.5 left-2.5 sm:top-5 sm:left-5 flex items-center gap-2 bg-[#090d16]/85 backdrop-blur-md border border-white/20 text-white px-3 sm:px-4 py-2 rounded-2xl shadow-xl text-left">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
                    <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
                  </div>
                  <div>
                    <span className="text-[9px] sm:text-[10px] text-slate-300 block font-semibold leading-tight">Order Terbayar</span>
                    <span className="text-xs sm:text-sm font-extrabold text-white leading-tight">QRIS Instan &amp; Tunai</span>
                  </div>
                </div>

                <div className="absolute bottom-2.5 left-2.5 sm:bottom-5 sm:left-5 flex items-center gap-2 bg-[#090d16]/85 backdrop-blur-md border border-white/20 text-white px-3 sm:px-4 py-2 rounded-2xl shadow-xl text-left hidden xs:flex">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center shrink-0">
                    <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-400" />
                  </div>
                  <div>
                    <span className="text-[9px] sm:text-[10px] text-slate-300 block font-semibold leading-tight">Struk Kasir Thermal</span>
                    <span className="text-xs sm:text-sm font-extrabold text-white leading-tight">Bluetooth 58 &amp; 80mm</span>
                  </div>
                </div>

                <div className="absolute bottom-2.5 right-2.5 sm:bottom-5 sm:right-5 flex items-center gap-2 bg-[#090d16]/85 backdrop-blur-md border border-white/20 text-white px-3 sm:px-4 py-2 rounded-2xl shadow-xl text-left">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                    <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
                  </div>
                  <div>
                    <span className="text-[9px] sm:text-[10px] text-slate-300 block font-semibold leading-tight">Pay-Per-Use Token</span>
                    <span className="text-xs sm:text-sm font-extrabold text-amber-300 leading-tight">Rp 0 Biaya Bulanan</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* =========================================================================
              KATEGORI MODEL BISNIS (Use Cases Retail & F&B)
          ========================================================================= */}
          <div className="mt-10 sm:mt-14 max-w-5xl mx-auto w-full">
            <p className="text-[11px] sm:text-xs font-black text-blue-300 uppercase tracking-widest text-center mb-4">
              Dirancang untuk Berbagai Jenis Usaha Retail &amp; F&amp;B
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 text-left">
              <div className="bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 rounded-2xl p-3.5 sm:p-4 transition-all hover:scale-[1.02]">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-xl">☕</span>
                  <h4 className="font-extrabold text-white text-xs sm:text-sm">Kafe &amp; Kopi</h4>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Kelola meja, pesanan dine-in, variasi topping/sugar, dan resep bahan baku otomatis.
                </p>
              </div>

              <div className="bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 rounded-2xl p-3.5 sm:p-4 transition-all hover:scale-[1.02]">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-xl">🛒</span>
                  <h4 className="font-extrabold text-white text-xs sm:text-sm">Toko &amp; Retail</h4>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Scan barcode cepat kamera HP, pencatatan kasbon pelanggan, dan stok opname praktis.
                </p>
              </div>

              <div className="bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 rounded-2xl p-3.5 sm:p-4 transition-all hover:scale-[1.02]">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-xl">🥐</span>
                  <h4 className="font-extrabold text-white text-xs sm:text-sm">Bakery &amp; Resto</h4>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Cetak struk dapur terpisah, split bill, dan pemantauan HPP margin laba akurat.
                </p>
              </div>

              <div className="bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 rounded-2xl p-3.5 sm:p-4 transition-all hover:scale-[1.02]">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-xl">💈</span>
                  <h4 className="font-extrabold text-white text-xs sm:text-sm">Butik &amp; Jasa</h4>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Presensi staf dengan PIN, rekap shift kasir transparan, dan multi-outlet terintegrasi.
                </p>
              </div>
            </div>
          </div>

          {/* =========================================================================
              SHOWCASE VISUAL: TABLET LANDSCAPE & SMARTPHONE HANDHELD
              (Terinspirasi dari layout kasir modern tablet + handheld overlay)
          ========================================================================= */}
          <div id="tampilan" className="mt-14 sm:mt-20 max-w-6xl mx-auto w-full scroll-mt-24">
            <div className="text-center mb-6 sm:mb-8">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-semibold">
                <Tablet className="w-3.5 h-3.5 text-blue-300" />
                <span>+</span>
                <Smartphone className="w-3.5 h-3.5 text-blue-300" />
                <span>Simulasi Nyata: Mode Kasir Tablet &amp; Smartphone Handheld</span>
              </div>
            </div>

            {/* Mockup Frame Container */}
            <div className="relative mx-auto max-w-5xl">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                {/* TABLET MOCKUP (Landscape - Meja Kasir Depan) */}
                <div className="lg:col-span-8 relative z-10 text-left">
                  <div className="bg-slate-200/90 p-2.5 sm:p-3.5 rounded-[2rem] sm:rounded-[2.5rem] shadow-2xl border border-white/20 backdrop-blur-xs">
                    {/* Tablet Screen Container */}
                    <div className="bg-slate-900 rounded-[1.5rem] sm:rounded-[2rem] overflow-hidden border border-slate-700/60 shadow-inner">
                      {/* Tablet Header Kasir */}
                      <div className="bg-slate-950 px-3.5 sm:px-5 py-2.5 sm:py-3 border-b border-slate-800 flex items-center justify-between text-white">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-xs shrink-0">
                            <Store className="w-4 h-4 text-white" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-xs sm:text-sm truncate">Ura Coffee - Flagship</span>
                              <span className="text-[9px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.2 rounded font-bold">Shift Pagi</span>
                            </div>
                            <span className="text-[10px] text-slate-400 block truncate">Kasir Budi &bull; Meja 04 (Dine In)</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">10:24 WIB</span>
                          <span className="px-2 py-0.5 rounded-md bg-blue-900/60 text-blue-200 border border-blue-700/50 text-[10px] font-bold">
                            Mode Kasir Tablet
                          </span>
                        </div>
                      </div>

                      {/* Tablet Split Screen: Menu Kiri & Keranjang Kanan */}
                      <div className="bg-slate-100 p-2.5 sm:p-3 grid grid-cols-12 gap-2.5 sm:gap-3 text-slate-800">
                        {/* Kiri: Katalog Produk (7 Kolom) */}
                        <div className="col-span-7 flex flex-col gap-2">
                          {/* Filter Kategori */}
                          <div className="flex items-center gap-1.5 overflow-x-auto text-[10px] pb-1 no-scrollbar">
                            <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold shrink-0 shadow-xs">Semua (16)</span>
                            <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold shrink-0">Kopi (8)</span>
                            <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold shrink-0">Pastry (4)</span>
                          </div>

                          {/* Grid Produk Tablet */}
                          <div className="grid grid-cols-2 gap-2 h-64 sm:h-72 overflow-y-auto pr-0.5">
                            <div className="bg-white rounded-xl p-2 border border-slate-200 shadow-2xs flex flex-col justify-between">
                              <img src="/images/products/kopi-susu.jpg" alt="Kopi Aren Ori" className="w-full h-16 sm:h-20 object-cover rounded-lg mb-1" />
                              <div>
                                <p className="font-bold text-[11px] text-slate-900 leading-tight">Kopi Aren Ori</p>
                                <p className="text-[9px] text-slate-500">Coffee Signature</p>
                              </div>
                              <div className="flex items-center justify-between mt-1 pt-1 border-t border-slate-100">
                                <span className="font-extrabold text-[11px] text-slate-900">Rp 18.000</span>
                                <span className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center font-bold text-xs">+</span>
                              </div>
                            </div>

                            <div className="bg-white rounded-xl p-2 border border-slate-200 shadow-2xs flex flex-col justify-between">
                              <img src="/images/products/latte.jpg" alt="Caffe Latte" className="w-full h-16 sm:h-20 object-cover rounded-lg mb-1" />
                              <div>
                                <p className="font-bold text-[11px] text-slate-900 leading-tight">Caffe Latte</p>
                                <p className="text-[9px] text-slate-500">Coffee Signature</p>
                              </div>
                              <div className="flex items-center justify-between mt-1 pt-1 border-t border-slate-100">
                                <span className="font-extrabold text-[11px] text-slate-900">Rp 22.000</span>
                                <span className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center font-bold text-xs">+</span>
                              </div>
                            </div>

                            <div className="bg-white rounded-xl p-2 border border-slate-200 shadow-2xs flex flex-col justify-between">
                              <img src="/images/products/croissant.jpg" alt="Butter Croissant" className="w-full h-16 sm:h-20 object-cover rounded-lg mb-1" />
                              <div>
                                <p className="font-bold text-[11px] text-slate-900 leading-tight">Croissant</p>
                                <p className="text-[9px] text-slate-500">Fresh Baked</p>
                              </div>
                              <div className="flex items-center justify-between mt-1 pt-1 border-t border-slate-100">
                                <span className="font-extrabold text-[11px] text-slate-900">Rp 18.000</span>
                                <span className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center font-bold text-xs">+</span>
                              </div>
                            </div>

                            <div className="bg-white rounded-xl p-2 border border-slate-200 shadow-2xs flex flex-col justify-between">
                              <img src="/images/products/matcha.jpg" alt="Matcha Ice" className="w-full h-16 sm:h-20 object-cover rounded-lg mb-1" />
                              <div>
                                <p className="font-bold text-[11px] text-slate-900 leading-tight">Matcha Ice</p>
                                <p className="text-[9px] text-slate-500">Non-Coffee</p>
                              </div>
                              <div className="flex items-center justify-between mt-1 pt-1 border-t border-slate-100">
                                <span className="font-extrabold text-[11px] text-slate-900">Rp 20.000</span>
                                <span className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center font-bold text-xs">+</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Kanan: Keranjang Pesanan Kasir (5 Kolom) */}
                        <div className="col-span-5 bg-white rounded-xl border border-slate-200 p-2.5 flex flex-col justify-between shadow-xs">
                          <div>
                            <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-100">
                              <span className="font-extrabold text-[11px] text-slate-900">Pesanan Aktif (3)</span>
                              <span className="text-[9px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">Meja 04</span>
                            </div>

                            <div className="space-y-1.5 text-[10px]">
                              <div className="flex justify-between items-start">
                                <div>
                                  <span className="font-bold text-slate-800">2x Kopi Aren Ori</span>
                                  <span className="text-[9px] text-slate-400 block">Less sugar, oat</span>
                                </div>
                                <span className="font-extrabold text-slate-900">36.000</span>
                              </div>
                              <div className="flex justify-between items-start">
                                <div>
                                  <span className="font-bold text-slate-800">1x Croissant</span>
                                </div>
                                <span className="font-extrabold text-slate-900">18.000</span>
                              </div>
                              <div className="flex justify-between items-start">
                                <div>
                                  <span className="font-bold text-slate-800">1x Matcha Ice</span>
                                </div>
                                <span className="font-extrabold text-slate-900">20.000</span>
                              </div>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-slate-100">
                            <div className="flex justify-between text-[10px] text-slate-500 mb-0.5">
                              <span>Subtotal</span>
                              <span>Rp 74.000</span>
                            </div>
                            <div className="flex justify-between text-[10px] text-emerald-600 font-bold mb-1">
                              <span>Diskon Member</span>
                              <span>-Rp 5.000</span>
                            </div>
                            <div className="flex justify-between text-xs font-black text-slate-950 mb-2">
                              <span>Total Bayar</span>
                              <span>Rp 69.000</span>
                            </div>

                            <div className="w-full py-2 rounded-lg bg-blue-600 text-white font-extrabold text-[11px] text-center shadow-xs flex items-center justify-center gap-1.5">
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Bayar &amp; Cetak Struk</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* SMARTPHONE HANDHELD MOCKUP (Portrait - Staf Kasir Keliling) */}
                <div className="lg:col-span-4 flex justify-center text-left relative z-20 mt-4 lg:mt-0">
                  <div className="w-full max-w-[290px] sm:max-w-[310px] bg-slate-950 rounded-[2.5rem] border-[7px] border-slate-800 shadow-2xl overflow-hidden relative">
                    {/* Status Bar HP */}
                    <div className="bg-slate-950 pt-2 pb-1 px-5 flex items-center justify-between text-white text-[11px] font-semibold">
                      <span>09:41</span>
                      <div className="w-16 h-3 bg-black rounded-full mx-auto" />
                      <div className="flex items-center gap-1.5 text-slate-300">
                        <span className="text-[9px] font-bold">5G</span>
                      </div>
                    </div>

                    {/* Header Kasir Handheld */}
                    <div className="bg-blue-950 text-white p-3 flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-black leading-tight">Ura Coffee - Flagship</h4>
                        <div className="flex items-center gap-1.5 text-[10px] text-blue-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          <span>Kasir Handheld &bull; Meja 04</span>
                        </div>
                      </div>
                      <span className="text-[10px] bg-blue-900 text-blue-100 px-2 py-0.5 rounded font-bold border border-blue-800">
                        Order Keliling
                      </span>
                    </div>

                    {/* Quick Catalog / Cart HP */}
                    <div className="bg-slate-100 p-2.5 flex flex-col gap-2 h-72 overflow-y-auto">
                      <div className="bg-white rounded-xl p-2 border border-slate-200 flex items-center gap-2 shadow-2xs">
                        <img src="/images/products/kopi-susu.jpg" alt="Kopi Aren" className="w-12 h-12 rounded-lg object-cover" />
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-[11px] text-slate-800 truncate">2x Kopi Aren Ori</p>
                          <p className="text-[9px] text-slate-400">Rp 18.000 / item</p>
                        </div>
                        <span className="font-extrabold text-[11px] text-slate-900">36.000</span>
                      </div>

                      <div className="bg-white rounded-xl p-2 border border-slate-200 flex items-center gap-2 shadow-2xs">
                        <img src="/images/products/croissant.jpg" alt="Croissant" className="w-12 h-12 rounded-lg object-cover" />
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-[11px] text-slate-800 truncate">1x Butter Croissant</p>
                          <p className="text-[9px] text-slate-400">Rp 18.000 / item</p>
                        </div>
                        <span className="font-extrabold text-[11px] text-slate-900">18.000</span>
                      </div>

                      <div className="bg-white rounded-xl p-2 border border-slate-200 flex items-center gap-2 shadow-2xs">
                        <img src="/images/products/matcha.jpg" alt="Matcha" className="w-12 h-12 rounded-lg object-cover" />
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-[11px] text-slate-800 truncate">1x Matcha Ice</p>
                          <p className="text-[9px] text-slate-400">Rp 20.000 / item</p>
                        </div>
                        <span className="font-extrabold text-[11px] text-slate-900">20.000</span>
                      </div>
                    </div>

                    {/* Bottom Action HP */}
                    <div className="bg-white border-t border-slate-200 p-2.5 flex items-center justify-between">
                      <div>
                        <span className="text-[9px] text-slate-400 block font-semibold">Total (3 Item)</span>
                        <span className="text-xs font-black text-slate-900">Rp 69.000</span>
                      </div>
                      <div className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm">
                        <span>Bayar Cepat &rarr;</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3 Keunggulan Perangkat di Bawah Visual Showcase */}
              <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
                <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 text-white">
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <Smartphone className="w-4 h-4 text-blue-300" />
                    <h4 className="font-bold text-xs sm:text-sm">Praktis di HP Handheld</h4>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Staf kasir bisa membawa HP ke meja pengunjung untuk input pesanan langsung tanpa bolak-balik.
                  </p>
                </div>

                <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 text-white">
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <Tablet className="w-4 h-4 text-blue-300" />
                    <h4 className="font-bold text-xs sm:text-sm">Lega di Layar Tablet</h4>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Layar lebar menampilkan katalog dan keranjang berdampingan untuk melayani antrean kasir depan.
                  </p>
                </div>

                <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 text-white">
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <Printer className="w-4 h-4 text-blue-300" />
                    <h4 className="font-bold text-xs sm:text-sm">Printer &amp; Barcode Ready</h4>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Terhubung ke printer struk thermal Bluetooth biasa dan scan barcode produk langsung via kamera HP.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* =========================================================================
            4 PILAR FITUR UTAMA DENGAN ILUSTRASI VISUAL 3D (+ TATA KELOLA TOKO)
        ========================================================================= */}
        <section id="fitur" className="mt-16 sm:mt-24 pt-12 sm:pt-16 pb-16 bg-white text-slate-900 scroll-mt-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-14">
              <span className="text-xs font-extrabold text-blue-600 uppercase tracking-wider block mb-1">
                Fokus Pada Kemudahan Operasional
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">
                Fitur Lengkap untuk Memajukan Usaha Anda
              </h2>
              <p className="mt-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
                Dirancang khusus menjawab kebutuhan operasional toko sehari-hari: kecepatan kasir di jam sibuk, akurasi stok bahan baku, fleksibilitas pembayaran QRIS, hingga laporan laba rugi instan.
              </p>
            </div>

            {/* 4 Pilar Utama Berilustrasi 3D Modern */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 text-left mb-8">
              {/* Pilar 1: Kasir Multi-Perangkat Tablet & Smartphone */}
              <div className="bg-slate-50 border border-slate-200/90 rounded-3xl overflow-hidden hover:border-blue-400 hover:shadow-xl transition-all flex flex-col group">
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900">
                  <img
                    src="/images/illustrations/cashier-service.jpg"
                    alt="Kasir Fleksibel Tablet dan Smartphone Handheld"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                  />
                  <div className="absolute top-3 left-3 bg-blue-600/90 backdrop-blur-md text-white text-[10px] font-extrabold px-3 py-1 rounded-full uppercase tracking-wider">
                    Fleksibel Multi-Perangkat
                  </div>
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-lg font-black text-slate-900 mb-2 leading-tight">
                      Kasir di Layar Tablet Meja Maupun Smartphone Handheld
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed mb-4">
                      Beri staf kasir kebebasan melayani pelanggan dari meja makan dengan smartphone genggam atau gunakan tablet di meja kasir depan untuk antrean padat.
                    </p>
                    <ul className="space-y-2 text-xs text-slate-700">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>Cetak nota thermal Bluetooth (58mm/80mm) &amp; kirim struk via WhatsApp</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>Mendukung mode Dine-in (Meja), Takeaway, dan Split Bill</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>Scan barcode produk instan via kamera smartphone staf</span>
                      </li>
                    </ul>
                  </div>
                  <div className="mt-5 pt-3 border-t border-slate-200/80 text-[11px] font-bold text-blue-700 flex items-center justify-between">
                    <span>Pelayanan Kasir Cepat &amp; Efisien</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </div>

              {/* Pilar 2: Kontrol Stok Cerdas & Resep Bahan Baku */}
              <div className="bg-slate-50 border border-slate-200/90 rounded-3xl overflow-hidden hover:border-blue-400 hover:shadow-xl transition-all flex flex-col group">
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900">
                  <img
                    src="/images/illustrations/stock-inventory.jpg"
                    alt="Manajemen Stok Cerdas dan Resep Bahan Baku"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                  />
                  <div className="absolute top-3 left-3 bg-emerald-600/90 backdrop-blur-md text-white text-[10px] font-extrabold px-3 py-1 rounded-full uppercase tracking-wider">
                    Zero Out-of-Stock
                  </div>
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-lg font-black text-slate-900 mb-2 leading-tight">
                      Manajemen Stok Real-Time &amp; Resep Bahan Baku Otomatis
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed mb-4">
                      Setiap pesanan kopi, makanan olahan, atau retail terjual otomatis memotong persediaan bahan baku secara akurat. Dapatkan alert saat stok menipis.
                    </p>
                    <ul className="space-y-2 text-xs text-slate-700">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>Komposisi resep menu memotong bahan dasar (susu, biji kopi, kemasan)</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>Stok opname berkala cepat dengan pencatatan selisih transparan</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>Mutasi persediaan barang antar outlet dan gudang pasokan</span>
                      </li>
                    </ul>
                  </div>
                  <div className="mt-5 pt-3 border-t border-slate-200/80 text-[11px] font-bold text-emerald-700 flex items-center justify-between">
                    <span>Akurasi Stok &amp; Kontrol HPP Presisi</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </div>

              {/* Pilar 3: Pembayaran QRIS Semua Bank, Tunai & Kasbon */}
              <div className="bg-slate-50 border border-slate-200/90 rounded-3xl overflow-hidden hover:border-blue-400 hover:shadow-xl transition-all flex flex-col group">
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900">
                  <img
                    src="/images/illustrations/qris-payment.jpg"
                    alt="Pembayaran QRIS Nontunai dan Manajemen Kasbon"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                  />
                  <div className="absolute top-3 left-3 bg-indigo-600/90 backdrop-blur-md text-white text-[10px] font-extrabold px-3 py-1 rounded-full uppercase tracking-wider">
                    Tanpa Biaya Sewa Mesin
                  </div>
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-lg font-black text-slate-900 mb-2 leading-tight">
                      Terima QRIS Instan, Pembayaran Tunai &amp; Buku Kasbon
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed mb-4">
                      Terima pembayaran digital QRIS dari seluruh bank dan e-wallet (GoPay, OVO, ShopeePay, BCA, Mandiri) langsung tanpa repot menyewa mesin EDC bulanan.
                    </p>
                    <ul className="space-y-2 text-xs text-slate-700">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>Tampilan QRIS dinamis langsung di layar kasir atau cetak struk</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>Pencatatan kasbon pelanggan teratur dengan reminder jatuh tempo</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>Kalkulasi uang kembalian instan dan mutasi kas kecil (petty cash)</span>
                      </li>
                    </ul>
                  </div>
                  <div className="mt-5 pt-3 border-t border-slate-200/80 text-[11px] font-bold text-indigo-700 flex items-center justify-between">
                    <span>Transaksi Nontunai &amp; Kas Teratur</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </div>

              {/* Pilar 4: Laporan Finansial, Laba Bersih & Z-Report Shift */}
              <div className="bg-slate-50 border border-slate-200/90 rounded-3xl overflow-hidden hover:border-blue-400 hover:shadow-xl transition-all flex flex-col group">
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900">
                  <img
                    src="/images/illustrations/analytics-reports.jpg"
                    alt="Laporan Keuangan Laba Rugi dan HPP"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                  />
                  <div className="absolute top-3 left-3 bg-amber-600/90 backdrop-blur-md text-white text-[10px] font-extrabold px-3 py-1 rounded-full uppercase tracking-wider">
                    Akuntansi Instan
                  </div>
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-lg font-black text-slate-900 mb-2 leading-tight">
                      Laporan Keuangan, Margin Laba Kotor &amp; Tutup Shift Kasir
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed mb-4">
                      Rekap omzet harian, laba kotor, dan produk paling laris terhitung otomatis. Slip X-Report dan Z-Report tutup shift menjamin tidak ada selisih uang laci kasir.
                    </p>
                    <ul className="space-y-2 text-xs text-slate-700">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>Kalkulasi margin laba kotor otomatis berdasarkan HPP produk</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>Rekap shift kasir (Z-Report) akurat tanpa kebocoran penerimaan kas</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>Pantau performa usaha dari mana saja via smartphone owner</span>
                      </li>
                    </ul>
                  </div>
                  <div className="mt-5 pt-3 border-t border-slate-200/80 text-[11px] font-bold text-amber-700 flex items-center justify-between">
                    <span>Keputusan Bisnis Berbasis Data Nyata</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </div>
            </div>

            {/* 2 Fitur Tata Kelola & Keamanan Toko */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-left">
              <div className="bg-blue-50/60 border border-blue-200/80 rounded-2xl p-5 flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-sm text-slate-900 mb-1">
                    Presensi PIN Staf &amp; Otorisasi Pembatalan (Void) Kasir
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Setiap staf masuk dengan PIN individual. Tindakan sensitif seperti pembatalan nota (void) wajib persetujuan PIN supervisor agar integritas laci kasir terjaga.
                  </p>
                </div>
              </div>

              <div className="bg-blue-50/60 border border-blue-200/80 rounded-2xl p-5 flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-sm text-slate-900 mb-1">
                    Ekspansi Toko Baru &amp; Manajemen Multi-Outlet Tanpa Ribet
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Buka toko ke-2 atau gudang pasokan dalam hitungan klik. Salin ratusan katalog produk tanpa perlu input ulang dari nol, serta pantau performa seluruh outlet sekaligus.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =========================================================================
            SKEMA PRICING & EDUKASI TOKEN MEMBUMI (+ PROMO BULANAN)
        ========================================================================= */}
        <section id="biaya" className="pt-12 sm:pt-16 pb-16 bg-slate-50 border-t border-slate-200 text-slate-900 scroll-mt-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
              <span className="text-xs font-extrabold text-blue-600 uppercase tracking-wider block mb-1">
                Transparan &amp; Sangat Hemat
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">
                Skema Biaya yang Adil: Tanpa Beban Langganan Bulanan
              </h2>
              <p className="mt-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
                Anda hanya membayar saat kasir Anda benar-benar menghasilkan penjualan. Toko sepi atau libur mudik? Anda tidak rugi, token tidak pernah hangus!
              </p>
            </div>

            {/* KOTAK EDUKASI TOKEN MEMBUMI */}
            <div className="mb-10 bg-gradient-to-br from-blue-900 to-indigo-950 rounded-2xl sm:rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
              <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="max-w-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/30 border border-blue-400/30 text-blue-200 text-xs font-bold mb-3">
                    <Coins className="w-3.5 h-3.5 text-amber-300" />
                    <span>Edukasi Sistem Token Well POS</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black mb-2 leading-tight">
                    Apa itu Token Kuota Transaksi?
                  </h3>
                  <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
                    Sama persis seperti <strong>pulsa telepon</strong> atau <strong>token listrik prabayar</strong>: Anda membeli kuota token, dan kuota tersebut <strong>HANYA berkurang 1 token</strong> ketika kasir Anda sukses menyelesaikan 1 transaksi penjualan dan mencetak struk.
                  </p>
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="bg-white/10 rounded-xl p-3 border border-white/10">
                      <span className="font-extrabold text-amber-300 block mb-0.5">Kenapa Bukan Langganan Bulanan?</span>
                      <span className="text-slate-200 text-[11px] leading-relaxed">
                        Aplikasi lain memotong Rp 150rb - Rp 300rb tiap bulan walau toko Anda sepi atau tutup libur. Di Well POS, <strong>token Anda TIDAK PERNAH HANGUS</strong>.
                      </span>
                    </div>
                    <div className="bg-white/10 rounded-xl p-3 border border-white/10">
                      <span className="font-extrabold text-emerald-300 block mb-0.5">Biaya Super Murah Per Struk</span>
                      <span className="text-slate-200 text-[11px] leading-relaxed">
                        Biaya rata-rata hanya <strong>Rp 60 s/d Rp 100 per transaksi</strong>. Jualan kopi Rp 20.000 hanya keluar biaya kasir Rp 75!
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-white/10 border border-white/15 rounded-2xl p-5 text-center shrink-0 w-full md:w-auto">
                  <span className="text-[11px] font-bold text-blue-200 block">Daftar Sekarang Dapat</span>
                  <span className="text-3xl font-black text-amber-300 block my-1">100 Token</span>
                  <span className="text-[10px] text-slate-300 block">Bonus Kuota Transaksi Awal</span>
                  <button
                    onClick={() => {
                      setRegisterSuccessData(null);
                      setRegisterModalOpen(true);
                    }}
                    className="mt-4 w-full px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer"
                  >
                    Klaim 100 Token &rarr;
                  </button>
                </div>
              </div>
            </div>

            {/* PERBANDINGAN BIAYA NYATA: WELL POS VS SOFTWARE POS LAIN */}
            <div className="mb-10 bg-white rounded-2xl sm:rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="bg-slate-900 text-white p-4 sm:p-5 text-center">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-blue-400 block mb-1">
                  Studi Kelayakan Biaya Operasional UMKM
                </span>
                <h3 className="text-base sm:text-lg font-black">
                  Perbandingan Nyata: Well POS Token vs Software POS Konvensional
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 text-left">
                {/* Kolom POS Konvensional */}
                <div className="p-5 sm:p-6 bg-rose-50/30">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-black uppercase text-rose-700 bg-rose-100 border border-rose-200 px-2.5 py-0.5 rounded-full">
                      ❌ POS Langganan Bulanan Biasa
                    </span>
                    <span className="text-xs font-bold text-slate-500">Fixed Cost Tinggi</span>
                  </div>
                  <ul className="space-y-3 text-xs text-slate-700">
                    <li className="flex items-start gap-2.5">
                      <X className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                      <span><strong>Tagihan Wajib:</strong> Rp 200.000 - Rp 500.000 tiap bulan meskipun toko sepi pelanggan</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <X className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                      <span><strong>Toko Libur / Renovasi:</strong> Uang langganan bulanan tetap hangus dan dipotong otomatis</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <X className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                      <span><strong>Tambah HP Staf:</strong> Dikenakan biaya lisensi tambahan per perangkat kasir</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <X className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                      <span><strong>Beban Finansial:</strong> Menjadi beban modal tetap yang menggerus profit margin UMKM</span>
                    </li>
                  </ul>
                </div>

                {/* Kolom Well POS */}
                <div className="p-5 sm:p-6 bg-emerald-50/40">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-black uppercase text-emerald-800 bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 rounded-full">
                      ✓ Well POS (Pay-Per-Use Token)
                    </span>
                    <span className="text-xs font-bold text-emerald-700">Hemat s/d 80%</span>
                  </div>
                  <ul className="space-y-3 text-xs text-slate-800">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 stroke-[3]" />
                      <span><strong>Biaya Fleksibel:</strong> Hanya Rp 60 - Rp 100 per struk penjualan yang sukses</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 stroke-[3]" />
                      <span><strong>Toko Libur / Sepi:</strong> Biaya <strong>Rp 0 (Nol Rupiah)</strong>, saldo token tidak pernah hangus!</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 stroke-[3]" />
                      <span><strong>Bebas Multi-Device:</strong> Tambah smartphone kasir staf sepuasnya tanpa biaya tambahan</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 stroke-[3]" />
                      <span><strong>Arus Kas Aman:</strong> Pengeluaran operasional 100% sebanding dengan omzet masuk</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            {/* DUA PILIHAN BIAYA TRANSPARAN */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8 items-stretch">
              {/* KARTU 1: PENDAFTARAN AKUN TOKO */}
              <div className="bg-white rounded-2xl sm:rounded-3xl border-2 border-blue-500/30 p-6 sm:p-8 flex flex-col justify-between shadow-lg relative">
                <div className="absolute -top-3.5 left-6 bg-blue-600 text-white text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full shadow-sm">
                  Aktivasi Sekali Seumur Hidup
                </div>

                <div>
                  <h3 className="text-xl font-black text-slate-900 mt-2">Pendaftaran Akun Toko</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Cukup bayar satu kali saat awal pendaftaran, toko aktif selamanya tanpa perpanjangan tahunan.
                  </p>

                  <div className="my-5 flex items-baseline gap-2">
                    <span className="text-3xl sm:text-4xl font-black text-slate-950">
                      Rp {platformConfig.registrationFee.toLocaleString('id-ID')}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">/ toko (sekali bayar)</span>
                  </div>

                  {/* Highlight Promo Diskon Pendaftaran */}
                  <div className="p-3 bg-amber-50 border border-amber-200/80 rounded-xl mb-5 flex items-start gap-2.5">
                    <Percent className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div className="text-[11px] text-amber-900 leading-relaxed">
                      <strong className="block font-bold">Banyak Promo Potongan Biaya Pendaftaran!</strong>
                      Gunakan kode voucher promo pendaftaran dari program promo bulanan kami untuk mendapatkan potongan harga spesial biaya aktivasi.
                    </div>
                  </div>

                  <ul className="space-y-2.5 text-xs text-slate-700">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Akun Pemilik Toko aktif selamanya</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Akses penuh seluruh fitur (Kasir, Stok Bahan, Absensi, Laporan)</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-bold text-slate-900">Bonus 100 Token Transaksi Perdana</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Termasuk seluruh pembaruan sistem berkala</span>
                    </li>
                  </ul>
                </div>

                <div className="mt-8 pt-5 border-t border-slate-100">
                  <button
                    onClick={() => {
                      setRegisterSuccessData(null);
                      setRegisterModalOpen(true);
                    }}
                    className="w-full py-3 px-4 rounded-xl font-bold text-sm bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/25 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    Daftar Akun Toko Sekarang
                  </button>
                </div>
              </div>

              {/* KARTU 2: PAKET TOP-UP TOKEN KUOTA TRANSAKSI */}
              <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 p-6 sm:p-8 flex flex-col justify-between shadow-xs">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-xl font-black text-slate-900">Pilihan Paket Token Transaksi</h3>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      Tidak Pernah Hangus
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Isi ulang kuota transaksi saat token Anda menipis. Bebas pilih paket yang sesuai perputaran toko Anda.
                  </p>

                  <div className="mt-5 space-y-3">
                    {platformConfig.packages.map((pkg: any, idx: number) => {
                      const isPop = Boolean(pkg.isPopular);
                      const badgeText = pkg.badge || (isPop ? 'Paling Dipilih' : null);
                      const priceNum = typeof pkg.price === 'number' && pkg.price > 0 ? pkg.price : (pkg.tokens * platformConfig.tokenPrice);
                      const pricePerTx = Math.round(priceNum / pkg.tokens);

                      return (
                        <div
                          key={pkg.id || `${pkg.tokens}-${idx}`}
                          className={`p-3.5 rounded-xl transition-all flex items-center justify-between relative ${
                            isPop
                              ? 'border-2 border-blue-600 bg-blue-50/50 shadow-xs'
                              : 'border border-slate-200 hover:border-blue-400 bg-slate-50/70'
                          }`}
                        >
                          {badgeText && (
                            <div
                              className={`absolute -top-2.5 right-4 text-white text-[9px] font-black uppercase px-2 py-0.5 rounded-full shadow-xs ${
                                isPop ? 'bg-blue-600' : 'bg-slate-700'
                              }`}
                            >
                              {badgeText}
                            </div>
                          )}
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-slate-900">{pkg.name || pkg.label}</span>
                              <span
                                className={`text-[10px] px-1.5 py-0.2 rounded font-bold ${
                                  isPop ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {Number(pkg.tokens).toLocaleString('id-ID')} Struk
                              </span>
                            </div>
                            <span
                              className={`text-[11px] font-medium block mt-0.5 ${
                                isPop ? 'text-blue-700' : 'text-slate-500'
                              }`}
                            >
                              Hanya ~Rp {pricePerTx} per transaksi
                              {pkg.description ? ` • ${pkg.description}` : ''}
                            </span>
                          </div>
                          <span
                            className={`font-black font-mono ${
                              isPop ? 'text-base text-blue-950' : 'text-sm text-slate-900'
                            }`}
                          >
                            Rp {priceNum.toLocaleString('id-ID')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
                  💡 <em>Top-up token dapat dilakukan kapan saja langsung di menu Profil Toko pemilik melalui pembayaran QRIS instan otomatis.</em>
                </div>
              </div>
            </div>

            {/* KALKULATOR PENGHEMATAN TOKEN LIVE (INTERAKTIF) */}
            {(() => {
              const monthlyTx = dailyTransactions * 30;
              const perTxRate = monthlyTx <= 250 ? 100 : monthlyTx <= 500 ? 75 : monthlyTx <= 1500 ? 60 : 45;
              const wellPosCost = monthlyTx * perTxRate;
              const competitorCost = 249000;
              const savings = Math.max(0, competitorCost - wellPosCost);
              const savingsPct = Math.round((savings / competitorCost) * 100);

              return (
                <div className="mt-8 bg-white rounded-2xl sm:rounded-3xl border border-blue-200/80 p-6 sm:p-8 shadow-lg shadow-blue-900/5 relative overflow-hidden">
                  <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 pb-6 border-b border-slate-100">
                    <div>
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 font-extrabold text-[11px] border border-blue-200 mb-2">
                        <Calculator className="w-3.5 h-3.5 text-blue-600" />
                        <span>Kalkulator Simulasi Penghematan</span>
                      </div>
                      <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                        Berapa Banyak Penghematan Toko Anda?
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-xl">
                        Geser slider transaksi harian toko Anda untuk melihat perbandingan riil biaya operasional Well POS dibandingkan langganan kasir konvensional.
                      </p>
                    </div>

                    {/* Presets Button Group */}
                    <div className="flex flex-wrap gap-2 w-full lg:w-auto">
                      {[
                        { label: 'Kedai / Kios', tx: 15 },
                        { label: 'Kafe / Butik', tx: 40 },
                        { label: 'Resto Ramai', tx: 100 },
                        { label: 'Grosir / Retail', tx: 250 },
                      ].map((preset) => (
                        <button
                          key={preset.tx}
                          type="button"
                          onClick={() => setDailyTransactions(preset.tx)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            dailyTransactions === preset.tx
                              ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                          }`}
                        >
                          {preset.label} ({preset.tx}/hari)
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Slider Control */}
                  <div className="py-6 space-y-3">
                    <div className="flex items-center justify-between text-xs sm:text-sm font-bold">
                      <span className="text-slate-700">Rata-rata Transaksi Toko per Hari:</span>
                      <span className="text-blue-600 bg-blue-50 px-3 py-1 rounded-xl border border-blue-200 font-black text-base sm:text-lg">
                        {dailyTransactions} Struk / Hari
                        <span className="text-xs font-semibold text-slate-500 ml-1.5">
                          (~{monthlyTx.toLocaleString('id-ID')} Struk / Bulan)
                        </span>
                      </span>
                    </div>

                    <input
                      type="range"
                      min={5}
                      max={400}
                      step={5}
                      value={dailyTransactions}
                      onChange={(e) => setDailyTransactions(Number(e.target.value))}
                      className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                    />

                    <div className="flex justify-between text-[11px] text-slate-400 font-medium">
                      <span>5 Struk/hari (Pemula)</span>
                      <span>100 Struk/hari (Menengah)</span>
                      <span>400+ Struk/hari (Ramai / Grosir)</span>
                    </div>
                  </div>

                  {/* Comparison Result Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    {/* Card 1: Well POS */}
                    <div className="bg-gradient-to-br from-blue-50 to-indigo-50/50 border-2 border-blue-600/60 rounded-2xl p-5 relative shadow-xs">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-extrabold text-blue-700 uppercase tracking-wider">
                          Well POS (Pay-Per-Struk)
                        </span>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full border border-emerald-300">
                          Token Tidak Hangus
                        </span>
                      </div>
                      <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                        Rp {wellPosCost.toLocaleString('id-ID')}
                        <span className="text-xs font-semibold text-slate-500"> / bulan</span>
                      </div>
                      <p className="text-xs text-blue-900/80 mt-1.5 font-medium">
                        Hanya ~Rp {perTxRate} per transaksi. Toko tutup libur mudik? Saldo token tetap utuh selamanya!
                      </p>
                    </div>

                    {/* Card 2: Aplikasi POS Konvensional */}
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 relative">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">
                          POS Lain (Langganan Flat)
                        </span>
                        <span className="text-[10px] font-bold text-rose-700 bg-rose-100/80 px-2 py-0.5 rounded-full border border-rose-300">
                          Hangus Tiap Bulan
                        </span>
                      </div>
                      <div className="text-2xl sm:text-3xl font-black text-slate-600 mt-1 line-through decoration-rose-500/60">
                        Rp {competitorCost.toLocaleString('id-ID')}
                        <span className="text-xs font-semibold text-slate-400"> / bulan</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1.5">
                        Biaya wajib dipotong flat tiap bulan, tidak peduli apakah toko sedang sepi, tutup, atau renovasi.
                      </p>
                    </div>
                  </div>

                  {/* Highlight Penghematan Bersih */}
                  <div className="mt-5 bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-md shadow-emerald-900/20">
                    <div className="flex items-center gap-3 text-center sm:text-left">
                      <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                        <Sparkles className="w-6 h-6 text-amber-300" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-emerald-100 uppercase tracking-wider">
                          Total Penghematan Bersih Toko Anda:
                        </div>
                        <div className="text-xl sm:text-2xl font-black text-white">
                          Hemat Rp {savings.toLocaleString('id-ID')} / bulan ({savingsPct}% Lebih Hemat)
                        </div>
                        <div className="text-xs text-emerald-100 mt-0.5">
                          Setara penghematan <strong>Rp {(savings * 12).toLocaleString('id-ID')} per tahun</strong> untuk kas modal usaha Anda!
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setRegisterSuccessData(null);
                        setRegisterModalOpen(true);
                      }}
                      className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 font-black text-xs shadow-md transition-all active:scale-95 shrink-0 cursor-pointer flex items-center justify-center gap-2"
                    >
                      <span>Mulai Hemat Sekarang</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* BANNER PROMO MENARIK SETIAP BULAN */}
            <div className="mt-8 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 rounded-2xl p-4 sm:p-6 text-white shadow-md flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 text-left">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <Gift className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h4 className="font-black text-sm sm:text-base leading-tight">
                    Banjir Promo Menarik Setiap Bulan!
                  </h4>
                  <p className="text-xs text-amber-100 mt-0.5 leading-relaxed">
                    Dapatkan diskon biaya pendaftaran toko dan diskon kuota token di awal bulan (Payday Promo). Pantau kode kupon promo berkala di dashboard pemilik toko Anda!
                  </p>
                </div>
              </div>
              <a
                href="#promo"
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white text-orange-700 hover:bg-amber-50 font-black text-xs shadow-sm transition-all active:scale-95 shrink-0 cursor-pointer inline-flex items-center justify-center"
              >
                Cek Katalog Promo &rarr;
              </a>
            </div>
          </div>
        </section>

        {/* =========================================================================
            HALAMAN / KATALOG PROMO TERSENDIRI PUBLIK (DIPUBLISH OLEH SUPERADMIN)
        ========================================================================= */}
        <section id="promo" className="pt-16 sm:pt-24 pb-16 bg-gradient-to-b from-slate-50 via-blue-50/30 to-white border-t border-slate-200 text-slate-900 scroll-mt-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-700 text-xs font-bold mb-3">
                <Tag className="w-3.5 h-3.5 text-amber-600" />
                <span>KODE VOUCHER &amp; DISKON RESMI</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">
                Katalog Promo Spesial Well POS
              </h2>
              <p className="mt-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
                Nikmati potongan biaya pendaftaran toko baru dan bonus kuota token transaksi ekstra. Gunakan kode promo resmi di bawah ini saat mendaftar atau bertransaksi!
              </p>

              {/* Filter Scope Promo */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setPromoFilter('ALL')}
                  className={`px-3.5 py-1.5 rounded-xl transition-all cursor-pointer border ${
                    promoFilter === 'ALL'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  Semua Promo ({publicPromos.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPromoFilter('REGISTRATION')}
                  className={`px-3.5 py-1.5 rounded-xl transition-all cursor-pointer border ${
                    promoFilter === 'REGISTRATION'
                      ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  🎯 Khusus Pendaftaran ({publicPromos.filter(p => p.scope === 'REGISTRATION' || p.scope === 'ALL').length})
                </button>
                <button
                  type="button"
                  onClick={() => setPromoFilter('TOPUP')}
                  className={`px-3.5 py-1.5 rounded-xl transition-all cursor-pointer border ${
                    promoFilter === 'TOPUP'
                      ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  ⚡ Khusus Top-Up Token ({publicPromos.filter(p => p.scope === 'TOPUP' || p.scope === 'ALL').length})
                </button>
              </div>
            </div>

            {/* List Promo Cards */}
            {loadingPromos ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
                <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
                <span className="text-xs font-medium">Memuat katalog promo...</span>
              </div>
            ) : (() => {
              const displayedPromos = publicPromos.filter((p) => {
                if (promoFilter === 'ALL') return true;
                return p.scope === promoFilter || p.scope === 'ALL';
              });

              if (displayedPromos.length === 0) {
                return (
                  <div className="bg-white border border-dashed border-slate-300 rounded-3xl p-8 sm:p-12 text-center max-w-md mx-auto shadow-xs">
                    <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-3">
                      <Gift className="w-6 h-6" />
                    </div>
                    <h4 className="font-black text-slate-900 text-sm sm:text-base">Belum Ada Promo di Kategori Ini</h4>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Nantikan promo dan diskon spesial berikutnya yang akan dipublikasikan oleh tim Well POS di awal bulan!
                    </p>
                  </div>
                );
              }

              return (
                <div
                  className={`grid gap-5 sm:gap-6 text-left ${
                    displayedPromos.length === 1
                      ? 'grid-cols-1 max-w-md mx-auto'
                      : displayedPromos.length === 2
                      ? 'grid-cols-1 md:grid-cols-2 max-w-3xl mx-auto'
                      : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 w-full'
                  }`}
                >
                  {displayedPromos.map((promo) => {
                    const isCopied = copiedPromoCode === promo.code;
                    return (
                      <div
                        key={promo.id}
                        className="bg-white border-2 border-slate-200 hover:border-blue-400 rounded-3xl p-5 sm:p-6 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between relative overflow-hidden group"
                      >
                        {/* Aksen Label Kupon */}
                        <div className="absolute -top-12 -right-12 w-24 h-24 bg-blue-500/5 rounded-full pointer-events-none group-hover:scale-150 transition-transform" />

                        <div>
                          {/* Top Badges */}
                          <div className="flex items-center justify-between gap-2 mb-3.5">
                            <span
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-black border uppercase tracking-wider ${
                                promo.scope === 'REGISTRATION'
                                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                                  : promo.scope === 'TOPUP'
                                  ? 'bg-sky-50 text-sky-700 border-sky-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              {promo.scope === 'REGISTRATION'
                                ? '🎯 Pendaftaran Toko'
                                : promo.scope === 'TOPUP'
                                ? '⚡ Top-Up Token'
                                : '🌐 Semua Transaksi'}
                            </span>

                            {promo.validUntil && (
                              <span className="text-[10px] font-semibold text-slate-400">
                                S/d {new Date(promo.validUntil).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                              </span>
                            )}
                          </div>

                          {/* Benefit Nominal Besar */}
                          <div className="mb-2">
                            <span className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight block">
                              {promo.type === 'DISCOUNT_PERCENT'
                                ? `Diskon ${promo.value}%`
                                : promo.type === 'DISCOUNT_FIXED'
                                ? `Potongan Rp ${Number(promo.value).toLocaleString('id-ID')}`
                                : `+${Number(promo.value).toLocaleString('id-ID')} Token`}
                            </span>
                            <h4 className="text-sm font-bold text-slate-800 mt-1">{promo.name}</h4>
                          </div>

                          {/* Deskripsi & Syarat */}
                          <p className="text-xs text-slate-600 leading-relaxed min-h-[32px]">
                            {promo.description || (
                              promo.scope === 'REGISTRATION'
                                ? 'Berlaku untuk pembuatan akun pemilik toko baru di Well POS.'
                                : promo.scope === 'TOPUP'
                                ? 'Berlaku saat melakukan isi ulang kuota token kasir di backoffice.'
                                : 'Dapat digunakan untuk pendaftaran maupun pembelian kuota token.'
                            )}
                          </p>

                          {/* Syarat Khusus (Min Belanja / Max Diskon) */}
                          {(promo.minSpend > 0 || (promo.type === 'DISCOUNT_PERCENT' && promo.maxDiscount > 0)) && (
                            <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500 font-medium">
                              {promo.minSpend > 0 && (
                                <span>Min. transaksi Rp {Number(promo.minSpend).toLocaleString('id-ID')}</span>
                              )}
                              {promo.type === 'DISCOUNT_PERCENT' && promo.maxDiscount > 0 && (
                                <span>Maks. diskon Rp {Number(promo.maxDiscount).toLocaleString('id-ID')}</span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Bagian Bawah: Box Kode Voucher & Tombol Gunakan */}
                        <div className="mt-5 pt-4 border-t-2 border-dashed border-slate-100 space-y-2.5">
                          {/* Kode Box dengan Salin */}
                          <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="font-mono font-black text-xs sm:text-sm text-indigo-700 tracking-wider truncate">
                                {promo.code}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => copyPromoCode(promo.code)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 shrink-0 ${
                                isCopied
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                              }`}
                            >
                              {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              <span>{isCopied ? 'Tersalin!' : 'Salin'}</span>
                            </button>
                          </div>

                          {/* Tombol Gunakan Voucher */}
                          <button
                            type="button"
                            onClick={() => {
                              if (promo.scope === 'TOPUP') {
                                onOpenPos();
                              } else {
                                handleUsePromoFromCatalog(promo.code);
                              }
                            }}
                            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md shadow-blue-600/20 transition-all active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <span>{promo.scope === 'TOPUP' ? 'Gunakan di Kasir' : 'Gunakan Voucher Ini'}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </section>

        {/* =========================================================================
            F&Q (FREQUENTLY ASKED QUESTIONS / TANYA JAWAB PEDAGANG)
        ========================================================================= */}
        <section id="faq" className="pt-14 sm:pt-20 pb-16 bg-white text-slate-900 border-t border-slate-200 scroll-mt-20">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
              <span className="text-xs font-extrabold text-blue-600 uppercase tracking-wider block mb-1">
                Tanya Jawab (F&amp;Q)
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">
                Pertanyaan yang Sering Ditanyakan
              </h2>
              <p className="mt-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
                Jawaban jelas untuk hal-hal yang sering menjadi keraguan pemilik usaha sebelum mulai menggunakan Well POS.
              </p>
            </div>

            <div className="space-y-3.5 text-left">
              {[
                {
                  q: 'Apakah saya harus membeli mesin kasir khusus atau komputer mahal?',
                  a: 'Sama sekali tidak perlu! Anda bisa langsung memakai HP Android, iPhone, tablet, ataupun laptop yang sudah ada. Well POS berjalan lancar di browser tanpa memerlukan spesifikasi perangkat khusus. Jika butuh cetak struk kertas, cukup hubungkan dengan printer thermal Bluetooth murah yang banyak dijual di marketplace mulai harga 100 ribuan.',
                },
                {
                  q: 'Bagaimana jika internet toko sedang mati atau sinyal jelek?',
                  a: 'Tenang saja. Kasir Well POS tetap bisa digunakan mencatat pesanan pelanggan dan menerima pembayaran tunai secara offline lokal tanpa macet. Begitu koneksi internet tersambung kembali, seluruh data transaksi akan otomatis tersinkronisasi ke server pusat.',
                },
                {
                  q: 'Bagaimana sistem Token bekerja jika toko saya tutup saat hari libur atau sepi?',
                  a: 'Token Anda tetap 100% utuh dan aman! Berbeda dari aplikasi kasir konvensional yang tetap memotong biaya langganan bulanan meski toko Anda sepi atau tutup libur panjang, Token Well POS TIDAK PERNAH HANGUS dan TIDAK ADA MASA KADALUWARSA. Kuota token hanya berkurang saat ada transaksi sukses.',
                },
                {
                  q: 'Bisa disambungkan ke printer struk thermal dan laci kasir (cash drawer)?',
                  a: 'Ya, sangat bisa. Well POS mendukung hampir seluruh printer struk Bluetooth thermal ukuran 58mm maupun 80mm, printer kabel USB/LAN, serta laci kasir otomatis (cash drawer) yang terhubung ke printer struk.',
                },
                {
                  q: 'Apakah saya bisa mengelola lebih dari satu outlet toko atau gudang pasokan?',
                  a: 'Tentu saja. Anda dapat menambah toko baru kapan saja dari dashboard pemilik. Pengaturan menu dan harga bisa disamakan atau dibedakan antar toko, serta mutasi stok bahan/barang dari gudang pusat ke toko tercatat rapi secara real-time.',
                },
                {
                  q: 'Bagaimana jika kasir salah input transaksi atau ada pelanggan yang membatalkan pesanan?',
                  a: 'Well POS dilengkapi fitur keamanan PIN Supervisor. Setiap pembatalan nota (void) atau hapus pesanan wajib memasukkan PIN otorisasi pemilik/supervisor, sehingga kasir tidak bisa sembarangan memanipulasi nota dan uang kas di laci selalu klop.',
                },
              ].map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={idx}
                    className="border border-slate-200 rounded-2xl overflow-hidden transition-all bg-slate-50/50"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="w-full p-4 sm:p-5 flex items-center justify-between gap-4 text-left font-bold text-xs sm:text-sm text-slate-900 hover:text-blue-600 transition-colors cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <div className="w-6 h-6 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 text-slate-600">
                        {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </div>
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-0 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-100">
                        <p className="mt-2.5">{item.a}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* =========================================================================
            BANNER PENUTUP (CTA FOOTER)
        ========================================================================= */}
        <section className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 py-14 sm:py-18 text-white">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-2xl sm:text-4xl font-black mb-3 tracking-tight">
              Siap Merapikan Pencatatan Usaha Anda?
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto leading-relaxed mb-8">
              Daftar akun toko hanya dalam 2 menit, nikmati bonus 100 token transaksi perdana, dan rasakan kemudahan mengelola kasir serta stok langsung dari HP maupun tablet Anda.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 max-w-md mx-auto">
              <button
                onClick={() => {
                  setRegisterSuccessData(null);
                  setRegisterModalOpen(true);
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 sm:px-8 py-3 rounded-xl font-bold text-sm bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/35 transition-all active:scale-[0.98] cursor-pointer"
              >
                <span>Daftar Akun Toko Sekarang</span>
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={onOpenPos}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 sm:px-8 py-3 rounded-xl font-bold text-sm bg-white/10 hover:bg-white/15 text-white border border-white/20 transition-all active:scale-[0.98] cursor-pointer"
              >
                <LogIn className="w-4 h-4 text-slate-200" />
                <span>Masuk ke Kasir</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* =========================================================================
          FOOTER
      ========================================================================= */}
      <footer className="border-t border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <WellPosLogo size="xs" />
            <span className="font-bold text-slate-800">Well POS</span>
            <span className="text-slate-400">&bull;</span>
            <span>Aplikasi Kasir &amp; Stok Toko</span>
          </div>
          <div>
            &copy; {new Date().getFullYear()} Well POS. Seluruh hak cipta dilindungi.
          </div>
        </div>
      </footer>

      {/* =========================================================================
          REGISTRATION MODAL
      ========================================================================= */}
      <Modal
        isOpen={registerModalOpen}
        onClose={() => {
          setRegisterModalOpen(false);
          if (paymentPaid) {
            setRegisterSuccessData(null);
            setPaymentPaid(false);
          }
        }}
        title={
          registerSuccessData
            ? paymentPaid || registerSuccessData.finalAmount === 0
              ? 'Aktivasi Akun Berhasil!'
              : 'Selesaikan Pembayaran QRIS'
            : 'Daftar Akun Pemilik (Owner)'
        }
        subtitle={
          registerSuccessData
            ? paymentPaid || registerSuccessData.finalAmount === 0
              ? 'Akun pemilik bisnis dan kuota token transaksi Anda telah aktif.'
              : 'Pindai kode QRIS di bawah ini untuk menyelesaikan aktivasi pendaftaran akun Anda.'
            : 'Buat akun pemilik bisnis. Toko/outlet Anda akan dikonfigurasi setelah akun disetujui.'
        }
        size={registerSuccessData && !paymentPaid && (registerSuccessData.finalAmount ?? 0) > 0 ? 'lg' : 'md'}
      >
        {registerSuccessData ? (
          paymentPaid || registerSuccessData.finalAmount === 0 ? (
            /* =========================================================
               TAMPILAN 1: SUKSES AKTIVASI (LUNAS / BEBAS BIAYA PROMO)
               ========================================================= */
            <div className="text-center py-4 space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-sm">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div>
                <h4 className="text-lg font-black text-slate-900">
                  Selamat Datang, {registerSuccessData.ownerName}!
                </h4>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  {registerSuccessData.finalAmount === 0
                    ? 'Pendaftaran akun toko Anda telah berhasil aktif dan siap digunakan.'
                    : 'Pembayaran berhasil dikonfirmasi via QRIS. Akun pemilik dan kuota token Anda telah aktif.'}
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left text-xs space-y-2.5">
                <div className="flex justify-between items-center text-slate-500">
                  <span>Email Akun:</span>
                  <strong className="text-slate-900 font-mono">{registerSuccessData.email}</strong>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span>Nomor WhatsApp:</span>
                  <strong className="text-slate-900">{registerSuccessData.phone}</strong>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span>Biaya Aktivasi:</span>
                  <strong className={registerSuccessData.finalAmount === 0 ? 'text-emerald-600 font-bold' : 'text-slate-900'}>
                    {registerSuccessData.finalAmount === 0 ? 'Rp 0 (Voucher 100%)' : `Rp ${registerSuccessData.finalAmount?.toLocaleString('id-ID')}`}
                  </strong>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span>Status Pembayaran:</span>
                  <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Lunas (PAID)
                  </span>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span>Bonus Token Transaksi:</span>
                  <strong className="text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded border border-blue-200 font-bold">
                    +{registerSuccessData.bonusTokens || 100} Token Aktif
                  </strong>
                </div>
                {registerSuccessData.promoCode && (
                  <div className="flex justify-between items-center text-slate-500">
                    <span>Kupon Promo:</span>
                    <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      {registerSuccessData.promoCode}
                    </span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-slate-500">
                  <span>Status Akun:</span>
                  <span className="text-emerald-700 font-bold bg-emerald-100 px-2 py-0.5 rounded-md flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Aktif &amp; Terverifikasi
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-slate-400">
                Anda sekarang dapat langsung masuk ke aplikasi untuk mulai mengatur toko, outlet, dan katalog menu Anda.
              </p>
              <button
                onClick={() => {
                  setRegisterModalOpen(false);
                  setRegisterSuccessData(null);
                  setPaymentPaid(false);
                  onOpenPos();
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/30 transition-all cursor-pointer"
              >
                <span>Masuk ke Backoffice / Kasir</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            /* =========================================================
               TAMPILAN 2: QRIS UNTUK PEMBAYARAN REGISTRASI
               ========================================================= */
            <div className="py-2 space-y-4 text-center">
              {/* Header Box Total Bayar */}
              <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white rounded-2xl p-4 text-center shadow-sm">
                <div className="inline-flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-full text-[11px] font-semibold text-blue-200 mb-2">
                  <QrCode className="w-3.5 h-3.5" />
                  <span>QRIS Standar Nasional</span>
                </div>
                <div className="text-xs text-blue-200 font-medium">Total Biaya Aktivasi Akun</div>
                <div className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-0.5">
                  Rp {registerSuccessData.finalAmount?.toLocaleString('id-ID')}
                </div>
                {registerSuccessData.payment?.invoiceNumber && (
                  <div className="text-[11px] text-blue-300 font-mono mt-1">
                    Invoice: {registerSuccessData.payment.invoiceNumber}
                  </div>
                )}
              </div>

              {/* Dynamic QR Code Card */}
              <div className="flex flex-col items-center justify-center p-4 bg-white border border-slate-200 rounded-2xl shadow-xs">
                {registerSuccessData.payment?.qrString ? (
                  <div className="p-3 bg-white border-2 border-slate-900 rounded-2xl shadow-sm inline-block">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(registerSuccessData.payment.qrString)}`}
                      alt="QRIS Pembayaran"
                      className="w-48 h-48 sm:w-52 sm:h-52 object-contain mx-auto"
                    />
                  </div>
                ) : (
                  <div className="w-48 h-48 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 text-xs">
                    Membuat kode QRIS...
                  </div>
                )}

                {/* Real-time Waiting Pulse */}
                <div className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-full border border-amber-200">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                  <span>Menunggu pembayaran via QRIS...</span>
                </div>

                <p className="text-[11px] text-slate-500 mt-2 max-w-xs leading-relaxed">
                  Pindai QR di atas menggunakan aplikasi <strong>BCA, Mandiri, BRI, BNI, GoPay, OVO, Dana, ShopeePay</strong>, atau mobile banking lainnya.
                </p>
              </div>

              {/* Rincian Singkat Akun */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-left text-xs space-y-1.5">
                <div className="flex justify-between items-center text-slate-500">
                  <span>Nama Pemilik:</span>
                  <strong className="text-slate-900">{registerSuccessData.ownerName}</strong>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span>Email Login:</span>
                  <strong className="text-slate-900 font-mono">{registerSuccessData.email}</strong>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span>Bonus Token Setelah Lunas:</span>
                  <strong className="text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 font-bold">
                    +{registerSuccessData.bonusTokens || 100} Token Transaksi
                  </strong>
                </div>
                {registerSuccessData.promoCode && (
                  <div className="flex justify-between items-center text-slate-500">
                    <span>Kupon Terpasang:</span>
                    <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      {registerSuccessData.promoCode}
                    </span>
                  </div>
                )}
              </div>

              {/* Tombol Aksi: Cek Status Pembayaran */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleCheckPaymentStatus}
                  disabled={checkingPayment}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl font-bold text-xs bg-slate-900 hover:bg-slate-800 text-white shadow transition-all cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingPayment ? 'animate-spin' : ''}`} />
                  <span>{checkingPayment ? 'Mengecek Status Pembayaran...' : 'Cek Status Pembayaran Manual'}</span>
                </button>
              </div>
            </div>
          )
        ) : (
          <form onSubmit={handleRegisterSubmit} className="space-y-4">
            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* 1. Nama Pemilik (Nama Depan & Nama Belakang) */}
            <div>
              <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                Nama Pemilik (Owner) <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  placeholder="Nama Depan"
                  value={regFirstName}
                  onChange={(e) => setRegFirstName(e.target.value)}
                  required
                />
                <Input
                  placeholder="Nama Belakang"
                  value={regLastName}
                  onChange={(e) => setRegLastName(e.target.value)}
                />
              </div>
            </div>

            {/* 2. Nomor HP / WhatsApp */}
            <WhatsAppInput
              label="Nomor HP / WhatsApp"
              value={regPhone}
              onChange={(val) => {
                setRegPhone(val);
                setError(null);
              }}
              required
            />

            {/* 3. Email & Verifikasi OTP (Anti-Dummy) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Alamat Email Bisnis <span className="text-rose-500">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="email"
                  placeholder="owner@bisnis.id"
                  value={regEmail}
                  disabled={emailVerified}
                  onChange={(e) => handleEmailChange(e.target.value)}
                  required
                  className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 disabled:bg-slate-100 disabled:text-slate-600 disabled:border-slate-200"
                />
                {!emailVerified ? (
                  <button
                    type="button"
                    disabled={otpSending || otpCountdown > 0 || !regEmail.trim() || Boolean(disposableEmailWarning)}
                    onClick={handleSendOtp}
                    className="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shrink-0 shadow-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5"
                  >
                    {otpSending ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Mengirim...</span>
                      </>
                    ) : (
                      <>
                        <Mail className="w-3.5 h-3.5" />
                        <span>
                          {otpCountdown > 0
                            ? `Ulang (${formatOtpCountdown(otpCountdown)})`
                            : otpSent
                              ? 'Kirim Ulang'
                              : 'Kirim OTP'}
                        </span>
                      </>
                    )}
                  </button>
                ) : (
                  <div className="flex items-center gap-1 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-xs font-bold shrink-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Terverifikasi</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEmailVerified(false);
                        setOtpSent(false);
                        setEmailOtp('');
                        setOtpSuccessMsg(null);
                      }}
                      className="ml-1 text-[11px] underline text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Ubah
                    </button>
                  </div>
                )}
              </div>

              {/* Error pengiriman OTP (sebelum OTP terkirim) */}
              {!otpSent && otpError && (
                <div className="flex items-center gap-1.5 p-2 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-[11px] font-semibold">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>{otpError}</span>
                </div>
              )}

              {/* Warning Email Dummy / Disposable */}
              {disposableEmailWarning && (
                <div className="flex items-center gap-1.5 p-2 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-[11px] font-semibold">
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>{disposableEmailWarning}</span>
                </div>
              )}

              {/* Kotak Input Kode OTP (Selalu tampak agar pengguna jelas letak pengisian OTP) */}
              {!emailVerified && (
                <div
                  className={`p-3.5 rounded-xl space-y-2.5 mt-2 transition-all ${
                    otpSent
                      ? 'bg-blue-50/70 border border-blue-200'
                      : 'bg-slate-50/70 border border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-slate-800 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                      Kode Verifikasi OTP (6-Digit)
                    </span>
                    {otpSent ? (
                      <span className="text-[10px] text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                        <Clock className="w-3 h-3 text-blue-600" />
                        Berlaku 5 Menit
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-500 font-medium">
                        Klik "Kirim OTP" di samping email
                      </span>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      disabled={!otpSent}
                      placeholder={otpSent ? 'Contoh: 123456' : 'Menunggu pengiriman OTP...'}
                      value={emailOtp}
                      onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, ''))}
                      className="flex-1 text-center font-mono tracking-widest font-extrabold text-base px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                    />
                    <button
                      type="button"
                      disabled={!otpSent || otpVerifying || emailOtp.length !== 6}
                      onClick={handleVerifyOtp}
                      className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1"
                    >
                      {otpVerifying ? 'Memverifikasi...' : 'Verifikasi OTP'}
                    </button>
                  </div>

                  {/* Resend Section inside OTP Box */}
                  {otpSent && (
                    <div className="flex items-center justify-between pt-1.5 border-t border-blue-200/60 text-[11px]">
                      <span className="text-slate-500">Tidak menerima email?</span>
                      {otpCountdown > 0 ? (
                        <span className="font-semibold text-slate-500 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          Kirim ulang dalam <strong className="text-blue-900 font-mono font-bold">{formatOtpCountdown(otpCountdown)}</strong>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={handleSendOtp}
                          disabled={otpSending}
                          className="font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Kirim Ulang Kode OTP
                        </button>
                      )}
                    </div>
                  )}

                  {otpError && (
                    <p className="text-[11px] font-semibold text-rose-600 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{otpError}</span>
                    </p>
                  )}
                  {otpSuccessMsg && (
                    <p className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{otpSuccessMsg}</span>
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* 4. Kata Sandi */}
            <Input
              label="Kata Sandi"
              type="password"
              placeholder="Minimal 6 karakter"
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              required
            />

            {/* 5. Konfirmasi Kata Sandi */}
            <Input
              label="Konfirmasi Kata Sandi"
              type="password"
              placeholder="Ulangi kata sandi"
              value={regConfirmPassword}
              onChange={(e) => setRegConfirmPassword(e.target.value)}
              required
            />

            {/* 6. Ringkasan Biaya Registrasi & Kupon Promo */}
            <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">Biaya Aktivasi Pendaftaran:</span>
                <span className="font-bold text-slate-900">
                  {appliedPromo ? (
                    <span className="flex items-center gap-1.5">
                      <span className="line-through text-slate-400">
                        {platformConfig.registrationFee === 0 ? 'Rp 0' : `Rp ${platformConfig.registrationFee.toLocaleString('id-ID')}`}
                      </span>
                      <span className="text-emerald-600 font-black">
                        {appliedPromo.finalAmount === 0 ? 'Rp 0 (Voucher 100%)' : `Rp ${appliedPromo.finalAmount.toLocaleString('id-ID')}`}
                      </span>
                    </span>
                  ) : platformConfig.registrationFee === 0 ? (
                    <span className="text-emerald-600 font-black">Rp 0 (Bebas Biaya)</span>
                  ) : (
                    `Rp ${platformConfig.registrationFee.toLocaleString('id-ID')}`
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">Bonus Kuota Transaksi Awal:</span>
                <span className="font-extrabold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200">
                  +{appliedPromo ? appliedPromo.totalBonusTokens : platformConfig.registrationBonusTokens} Token Siap Pakai
                </span>
              </div>

              {/* Input Kupon Promo */}
              <div className="pt-2 border-t border-slate-200/80">
                {!showPromoField && !appliedPromo ? (
                  <button
                    type="button"
                    onClick={() => setShowPromoField(true)}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>+ Punya Kode Voucher Promo?</span>
                  </button>
                ) : (
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-extrabold text-slate-700">
                      Kode Voucher Promo Pendaftaran
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Contoh: MERDEKA100"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                        disabled={Boolean(appliedPromo)}
                        className="flex-1 uppercase font-mono text-xs px-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 disabled:bg-slate-100 disabled:text-slate-500"
                      />
                      {appliedPromo ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAppliedPromo(null);
                            setPromoInput('');
                            setPromoError(null);
                          }}
                          className="px-3 py-2 rounded-xl text-xs font-bold bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                        >
                          Hapus
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={validatingPromo || !promoInput.trim()}
                          onClick={handleApplyRegistrationPromo}
                          className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                        >
                          {validatingPromo ? 'Cek...' : 'Terapkan'}
                        </button>
                      )}
                    </div>
                    {appliedPromo && (
                      <p className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Kupon &quot;{appliedPromo.code}&quot; aktif: {appliedPromo.name}</span>
                      </p>
                    )}
                    {promoError && (
                      <p className="text-[11px] font-semibold text-rose-600 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{promoError}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/30 transition-all cursor-pointer disabled:opacity-50"
              >
                {loading ? 'Memproses Pendaftaran...' : 'Daftar Akun Pemilik'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* =========================================================================
          FLOATING SCROLL TO TOP BUTTON (KEMBALI KE ATAS)
      ========================================================================= */}
      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-6 right-6 z-40 p-3 sm:p-3.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white shadow-xl shadow-blue-600/35 border border-blue-400/30 transition-all transform hover:-translate-y-1 active:scale-95 cursor-pointer flex items-center justify-center animate-fade-in group"
          title="Kembali ke atas"
          aria-label="Kembali ke atas"
        >
          <ChevronUp className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5] group-hover:-translate-y-0.5 transition-transform" />
        </button>
      )}
    </div>
  );
};

export default SaasLandingPage;
