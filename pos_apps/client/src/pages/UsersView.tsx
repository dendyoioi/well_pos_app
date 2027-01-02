import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Shield,
  Eye,
  EyeOff,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  KeyRound,
  Mail,
  UserCheck,
  Search,
  ChevronDown,
  Store,
  ArrowLeft,
  Sparkles,
  Plus,
  AlertCircle,
  Hash,
  LogOut,
  Clock,
  Crown,
  Calendar as CalendarIcon,
  Award,
} from 'lucide-react';
import { api, authStorage } from '../services/api';
import { useDialog } from '../context/DialogContext';
import { resolveBusinessVertical } from '../utils/businessType';
import type { BusinessItem } from '../types/business';
import { TablePagination } from '../components/TablePagination';
import { AttendanceReportView } from '../components/attendance/AttendanceReportView';
import { StaffShiftScheduleView } from '../components/attendance/StaffShiftScheduleView';
import { LaundryProductionKpiModal } from '../components/laundry/LaundryProductionKpiModal';
import type { RolePermissions } from '../types/auth';
import type { Outlet } from '../types/outlet';

interface StaffUser {
  id: string;
  userCode?: string | null;
  name: string;
  email: string;
  role: string;
  customRoleId?: string | null;
  customRoleName?: string | null;
  hasPin: boolean;
  hasVoidPin?: boolean;
  hasPassword: boolean;
  isActive: boolean;
  createdAt: string;
  outletId?: string | null;
  canCashOut?: boolean;
  isInitialOwner?: boolean;
  outlet?: {
    id: string;
    name: string;
  } | null;
}

interface UsersViewProps {
  activeOutlet?: Outlet | null;
  activeBusiness?: BusinessItem | null;
  onNavigateToRoles?: () => void;
}

// Mapping dari role.id (dari RoleService) ke system enum Role di database
// Ini kritis agar dropdown <option value> cocok dengan formData.role yang berasal dari DB
const ROLE_ID_TO_SYSTEM_ENUM: Record<string, string> = {
  'role-owner': 'OWNER',
  'role-supervisor': 'SUPERVISOR',
  'role-cashier': 'CASHIER',
  'role-warehouse': 'WAREHOUSE',
  'role-production': 'KITCHEN',
  'role-barista': 'KITCHEN',
  'role-courier': 'WAITER',
  'role-waiter': 'WAITER',
};

export const UsersView: React.FC<UsersViewProps> = ({ activeOutlet, activeBusiness, onNavigateToRoles }) => {
  const dialog = useDialog();

  const businessVertical = React.useMemo(
    () => resolveBusinessVertical(activeOutlet, authStorage.getUser(), activeBusiness),
    [activeOutlet, activeBusiness]
  );
  const isLaundryMode = businessVertical === 'LAUNDRY';
  const isRetailMode = businessVertical === 'RETAIL';

  const currentUserRole = authStorage.getUser()?.role || '';
  const canViewProductionKpi =
    isLaundryMode && ['OWNER', 'ADMIN', 'SUPERVISOR'].includes(currentUserRole);
  const [kpiModalOpen, setKpiModalOpen] = useState(false);

  const [staffList, setStaffList] = useState<StaffUser[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [roles, setRoles] = useState<RolePermissions[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [outletFilter, setOutletFilter] = useState<string>('ALL');

  // Pagination State
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Full-Page View Mode: 'LIST' or 'FORM' (Zero Stacked Modals)
  const [mainTab, setMainTab] = useState<'USERS' | 'ATTENDANCE' | 'SCHEDULES'>('USERS');
  const [viewMode, setViewMode] = useState<'LIST' | 'FORM'>('LIST');
  const [formMode, setFormMode] = useState<'CREATE' | 'EDIT'>('CREATE');
  const [selectedUser, setSelectedUser] = useState<StaffUser | null>(null);
  const [originalUserCode, setOriginalUserCode] = useState<string>('');

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    userCode: '',
    email: '',
    password: '',
    pin: '',
    voidPin: '',
    role: 'CASHIER',
    customRoleId: null as string | null,
    outletId: '',
    canCashOut: false,
    isActive: true,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Toggle "Ubah Password", "Ubah PIN" dan "PIN Khusus Void" di mode EDIT
  const [showPasswordField, setShowPasswordField] = useState(false);
  const [showPinField, setShowPinField] = useState(false);
  const [showVoidPinField, setShowVoidPinField] = useState(false);
  const [showVoidPinValue, setShowVoidPinValue] = useState(false);
  const [clearVoidPin, setClearVoidPin] = useState(false);

  // Auto-generate 5-digit Staff ID sesuai standar hierarki:
  // 00001–09999: Owner/Admin | 10001–49999: Kasir | 50001–99999: Staf Lain
  const generateRandomStaffId = async (targetRole?: string) => {
    const roleToUse = targetRole || formData.role;
    try {
      const nextRes = await api.getNextUserCode(roleToUse);
      if (nextRes.status === 'success' && nextRes.data?.userCode) {
        setFormData((prev) => ({ ...prev, userCode: nextRes.data!.userCode }));
        return;
      }
    } catch {
      // fallback generator deterministik lokal jika offline
    }

    let minSeq = 50001;
    let maxSeq = 99999;
    if (roleToUse === 'ADMIN' || roleToUse === 'OWNER') {
      minSeq = 1;
      maxSeq = 9999;
    } else if (roleToUse === 'CASHIER') {
      minSeq = 10001;
      maxSeq = 49999;
    }

    const existingCodes = new Set(staffList.map((s) => s.userCode));
    let nextNum = minSeq;
    while (nextNum <= maxSeq) {
      const codeStr = nextNum.toString().padStart(5, '0');
      if (!existingCodes.has(codeStr)) {
        setFormData((prev) => ({ ...prev, userCode: codeStr }));
        return;
      }
      nextNum++;
    }

    const fallbackCode = Math.floor(minSeq + Math.random() * (maxSeq - minSeq)).toString().padStart(5, '0');
    setFormData((prev) => ({ ...prev, userCode: fallbackCode }));
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [resUsers, resOutlets, resRoles] = await Promise.all([
        api.getUsers(),
        api.getOutlets().catch(() => ({ status: 'error', data: [] })),
        api.getRoles().catch(() => ({ status: 'error', data: [] })),
      ]);

      if (resUsers.status === 'success' && resUsers.data) {
        setStaffList(resUsers.data);
      }
      if (resOutlets.status === 'success' && resOutlets.data) {
        setOutlets(resOutlets.data);
      }
      if (resRoles.status === 'success' && resRoles.data) {
        setRoles(resRoles.data);
      }
    } catch (err) {
      console.error('Gagal memuat data staf, outlet, atau peran:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleOpenCreateForm = () => {
    setSelectedUser(null);
    const defaultCreateRole = (() => {
      const cashier = roles.find((r) => (ROLE_ID_TO_SYSTEM_ENUM[r.id] || r.name.toUpperCase()) === 'CASHIER');
      if (cashier) return 'CASHIER';
      const nonOwner = roles.find((r) => !['OWNER', 'ADMIN'].includes(ROLE_ID_TO_SYSTEM_ENUM[r.id] || r.name.toUpperCase()));
      if (nonOwner) return ROLE_ID_TO_SYSTEM_ENUM[nonOwner.id] || nonOwner.name.toUpperCase();
      return roles.length > 0 ? (ROLE_ID_TO_SYSTEM_ENUM[roles[0].id] || roles[0].name.toUpperCase()) : 'CASHIER';
    })();

    setFormData({
      name: '',
      userCode: '',
      email: '',
      password: '',
      pin: '',
      voidPin: '',
      role: defaultCreateRole,
      customRoleId: null,
      outletId: activeOutlet?.id || (outlets.length > 0 ? outlets[0].id : ''),
      canCashOut: false,
      isActive: true,
    });
    setShowVoidPinField(false);
    setShowVoidPinValue(false);
    setClearVoidPin(false);
    setFormError(null);
    setFormMode('CREATE');
    setViewMode('FORM');

    // Auto-fetch ID Staf 5 digit berikutnya dari server
    generateRandomStaffId(defaultCreateRole);
  };

  const handleOpenEditForm = (u: StaffUser) => {
    setSelectedUser(u);
    const existingCode = u.userCode || '';
    setOriginalUserCode(existingCode);
    setFormData({
      name: u.name,
      userCode: existingCode,
      email: u.email,
      password: '',
      pin: '',
      voidPin: '',
      role: u.role,
      customRoleId: u.customRoleId || null,
      outletId: u.outletId || u.outlet?.id || '',
      canCashOut: u.canCashOut ?? false,
      isActive: u.isActive,
    });
    setFormError(null);
    setFormMode('EDIT');
    setViewMode('FORM');
    // Reset toggle ubah credential
    setShowPasswordField(false);
    setShowPinField(false);
    setShowVoidPinField(false);
    setShowVoidPinValue(false);
    setClearVoidPin(false);
    setShowPassword(false);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formData.name.trim()) return setFormError('Nama staf wajib diisi');

    // Validasi userCode: format 5 digit hanya wajib saat CREATE atau saat EDIT dengan kode baru
    const isUserCodeChanged = formData.userCode.trim() !== originalUserCode;
    if (formMode === 'CREATE') {
      if (!formData.userCode.trim()) return setFormError('ID Staf (5 digit) wajib diisi. Masukkan 5 digit atau klik Buat');
      if (!/^\d{5}$/.test(formData.userCode)) {
        return setFormError('ID Staf harus berupa 5 digit angka murni (contoh: 24589)');
      }
    } else if (isUserCodeChanged && formData.userCode.trim()) {
      // Saat EDIT, jika user mengubah userCode, validasi format baru
      if (!/^\d{5}$/.test(formData.userCode)) {
        return setFormError('ID Staf baru harus berupa 5 digit angka murni (contoh: 24589)');
      }
    }

    if (!formData.email.trim()) {
      return setFormError('Email login wajib diisi');
    }

    if (formMode === 'CREATE' && (!formData.password || formData.password.length < 6)) {
      return setFormError('Kata sandi login minimal 6 karakter');
    }

    if (formData.password && formData.password.length < 6) {
      return setFormError('Kata sandi baru minimal 6 karakter');
    }

    if (formData.pin && !/^\d{4,6}$/.test(formData.pin)) {
      return setFormError('Kode PIN harus berupa 4 sampai 6 digit angka');
    }

    const isVoidPinRole = ['OWNER', 'ADMIN', 'SUPERVISOR'].includes(formData.role);
    const trimmedVoidPin = isVoidPinRole ? formData.voidPin.trim() : '';
    if (trimmedVoidPin && !/^\d{6}$/.test(trimmedVoidPin)) {
      return setFormError('PIN Khusus Otorisasi Void harus tepat 6 digit angka');
    }
    if (trimmedVoidPin && formData.pin.trim() && trimmedVoidPin === formData.pin.trim()) {
      const msg = 'PIN Khusus Void harus berbeda dari PIN Akses / Login Terminal.';
      dialog.toast(msg, 'error');
      return setFormError(msg);
    }

    setSubmitting(true);
    try {
      if (formMode === 'CREATE') {
        const res = await api.createUser({
          name: formData.name.trim(),
          email: formData.email.trim(),
          password: formData.password,
          userCode: formData.userCode.trim(),
          pin: formData.pin || '123456',
          ...(trimmedVoidPin ? { voidPin: trimmedVoidPin } : {}),
          role: formData.role,
          customRoleId: formData.customRoleId || null,
          outletId: formData.outletId || null,
          canCashOut: formData.canCashOut,
        });

        if (res.status === 'success') {
          await fetchData();
          setViewMode('LIST');
        } else {
          setFormError(res.message || 'Gagal menambahkan staf');
        }
      } else {
        if (!selectedUser) return;
        const payload: any = {
          name: formData.name.trim(),
          email: formData.email.trim(),
          role: formData.role,
          customRoleId: formData.customRoleId || null,
          outletId: formData.outletId || null,
          canCashOut: formData.canCashOut,
          isActive: formData.isActive,
        };
        // Hanya kirim PIN jika user membuka form Ubah PIN dan menginput PIN baru
        if (showPinField && formData.pin && formData.pin.trim()) {
          payload.pin = formData.pin.trim();
        }
        if (isVoidPinRole) {
          if (clearVoidPin) {
            payload.clearVoidPin = true;
          } else if (showVoidPinField && trimmedVoidPin) {
            payload.voidPin = trimmedVoidPin;
          }
        }
        // Hanya kirim userCode jika benar-benar diubah oleh user
        if (isUserCodeChanged && formData.userCode.trim()) {
          payload.userCode = formData.userCode.trim();
        }
        if (formData.password && formData.password.trim().length >= 6) {
          payload.password = formData.password.trim();
        }

        const res = await api.updateUser(selectedUser.id, payload);
        if (res.status === 'success') {
          await fetchData();
          setViewMode('LIST');
        } else {
          setFormError(res.message || 'Gagal memperbarui data staf');
        }
      }
    } catch (err: any) {
      setFormError(err.message || 'Terjadi kesalahan sistem saat menghubungi server');
    } finally {
      setSubmitting(false);
    }
  };

  const [revokingUserId, setRevokingUserId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);

  const handleRevokeUserSession = async (u: StaffUser) => {
    const ok = await dialog.confirm({
      title: 'Cabut Sesi Perangkat (Force Logout)',
      message: `Yakin ingin mencabut sesi login perangkat staf "${u.name}" (${u.role})? Perangkat atau tablet kasir yang sedang aktif akan langsung dikeluarkan (force logout) pada aksi berikutnya dan wajib memasukkan PIN ulang.`,
      variant: 'warning',
      confirmText: 'Ya, Cabut Sesi',
      cancelText: 'Batal',
    });
    if (!ok) return;

    setRevokingUserId(u.id);
    try {
      const res = await api.revokeUserSession(u.id);
      if (res.status === 'success') {
        dialog.toast(`Sesi login untuk staf ${u.name} berhasil dicabut`, 'success');
      } else {
        dialog.alert({
          title: 'Gagal Mencabut Sesi',
          message: res.message || 'Gagal mencabut sesi perangkat staf.',
          variant: 'danger',
        });
      }
    } catch (err: any) {
      dialog.alert({
        title: 'Kesalahan Sistem',
        message: err.message || 'Gagal menghubungi server.',
        variant: 'danger',
      });
    } finally {
      setRevokingUserId(null);
    }
  };

  const handleRevokeAllSessions = async () => {
    const ok = await dialog.confirm({
      title: 'Cabut Semua Sesi Kasir & Staf',
      message: 'Yakin ingin mencabut sesi login SEMUA perangkat kasir dan staf toko ini? Seluruh perangkat yang sedang aktif di outlet akan langsung dikeluarkan (force logout) dan wajib memasukkan PIN ulang. Sesi login Anda saat ini akan tetap aktif.',
      variant: 'danger',
      confirmText: 'Ya, Cabut Semua Sesi',
      cancelText: 'Batal',
    });
    if (!ok) return;

    setRevokingAll(true);
    try {
      const res = await api.revokeAllSessions(true);
      if (res.status === 'success') {
        dialog.toast(res.message || 'Seluruh sesi perangkat kasir berhasil dicabut', 'success');
      } else {
        dialog.alert({
          title: 'Gagal Mencabut Sesi',
          message: res.message || 'Gagal mencabut sesi perangkat.',
          variant: 'danger',
        });
      }
    } catch (err: any) {
      dialog.alert({
        title: 'Kesalahan Sistem',
        message: err.message || 'Gagal menghubungi server.',
        variant: 'danger',
      });
    } finally {
      setRevokingAll(false);
    }
  };

  const checkIsInitialOwner = (u: StaffUser) => {
    if (u.isInitialOwner !== undefined) return u.isInitialOwner;
    if (u.role === 'OWNER') return true;
    if (staffList.length > 0 && staffList[0].id === u.id && ['OWNER', 'ADMIN'].includes(u.role)) return true;
    return false;
  };

  const handleDeleteUser = async (u: StaffUser) => {
    if (checkIsInitialOwner(u)) {
      dialog.alert({
        title: 'Akun Pendaftar Awal',
        message: 'Akun Pemilik Usaha / Pendaftar Awal utama tidak dapat dinonaktifkan atau dihapus. Penghapusan akun hanya dapat dilakukan melalui portal SuperAdmin.',
        variant: 'warning',
      });
      return;
    }

    const ok = await dialog.confirm({
      title: 'Nonaktifkan Akun Staf',
      message: `Yakin ingin menonaktifkan akun staf ${u.name} (${u.role})? Staf ini tidak akan dapat login ke mesin kasir maupun backoffice.`,
      variant: 'danger',
      confirmText: 'Ya, Nonaktifkan',
      cancelText: 'Batal',
    });
    if (!ok) return;

    try {
      const res = await api.deleteUser(u.id);
      if (res.status === 'success') {
        fetchData();
        dialog.toast(`Akun staf ${u.name} berhasil dinonaktifkan`, 'success');
      } else {
        dialog.alert({
          title: 'Gagal Menonaktifkan Staf',
          message: res.message || 'Gagal menghapus staf.',
          variant: 'danger',
        });
      }
    } catch (err: any) {
      dialog.alert({
        title: 'Kesalahan Sistem',
        message: 'Gagal menghubungi server.',
        variant: 'danger',
      });
    }
  };

  const getRoleBadge = (roleName: string, customRoleName?: string | null) => {
    if (customRoleName) {
      return { label: `⭐ ${customRoleName}`, color: 'bg-indigo-50 text-indigo-900 border-indigo-200 font-bold' };
    }
    const upper = roleName.toUpperCase();
    if (upper.includes('ADMIN') || upper.includes('OWNER')) {
      return { label: roleName, color: 'bg-purple-100 text-purple-800 border-purple-200' };
    }
    if (upper.includes('SUPERVISOR') || upper.includes('MANAGER')) {
      return { label: roleName, color: 'bg-amber-100 text-amber-800 border-amber-200' };
    }
    if (upper.includes('PRODUCTION') || upper.includes('PRODUKSI') || upper.includes('OPERATOR')) {
      return { label: isLaundryMode ? 'Operator Produksi' : 'Kru Produksi', color: 'bg-indigo-100 text-indigo-800 border-indigo-200' };
    }
    if (upper.includes('BARISTA') || upper.includes('KITCHEN') || upper.includes('DAPUR')) {
      return { label: isLaundryMode ? 'Operator Produksi' : roleName, color: isLaundryMode ? 'bg-indigo-100 text-indigo-800 border-indigo-200' : 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    }
    if (upper.includes('COURIER') || upper.includes('KURIR') || upper.includes('DRIVER')) {
      return { label: isLaundryMode ? 'Kurir Antar-Jemput' : 'Kurir', color: 'bg-teal-100 text-teal-800 border-teal-200' };
    }
    if (upper.includes('WAITER') || upper.includes('PELAYAN')) {
      return { label: isLaundryMode ? 'Kurir Antar-Jemput' : roleName, color: 'bg-teal-100 text-teal-800 border-teal-200' };
    }
    if (upper.includes('GUDANG') || upper.includes('WAREHOUSE')) {
      return { label: roleName, color: 'bg-sky-100 text-sky-800 border-sky-200' };
    }
    return { label: roleName, color: 'bg-blue-100 text-blue-900 border-blue-200' };
  };

  const filteredStaff = staffList.filter((s) => {
    const q = searchQuery.toLowerCase();
    const matchQuery =
      s.name.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      (s.userCode && s.userCode.toLowerCase().includes(q));

    const matchRole = roleFilter === 'ALL' || s.role.toUpperCase() === roleFilter.toUpperCase();
    const staffOutletId = s.outletId || s.outlet?.id;
    const matchOutlet = outletFilter === 'ALL' || staffOutletId === outletFilter;
    return matchQuery && matchRole && matchOutlet;
  });

  // Reset pagination ke halaman 1 saat filter atau pencarian berubah
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, roleFilter, outletFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredStaff.length / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedStaff = filteredStaff.slice(
    (safeCurrentPage - 1) * pageSize,
    safeCurrentPage * pageSize
  );

  const totalStaff = staffList.length;
  const activeCashiers = staffList.filter((s) => s.role.toUpperCase().includes('CASHIER') && s.isActive).length;
  const activeWarehouse = staffList.filter((s) => s.role.toUpperCase().includes('WAREHOUSE') && s.isActive).length;
  const activeProduction = staffList.filter(
    (s) =>
      (s.role.toUpperCase().includes('KITCHEN') ||
        s.role.toUpperCase().includes('PRODUKSI') ||
        s.role.toUpperCase().includes('OPERATOR')) &&
      s.isActive
  ).length;
  const activeAdmins = staffList.filter(
    (s) => (s.role.toUpperCase().includes('ADMIN') || s.role.toUpperCase().includes('SUPERVISOR')) && s.isActive
  ).length;

  // ==========================================
  // RENDER: FULL-PAGE FORM (MATCHING SCREENSHOT 3)
  // ==========================================
  if (viewMode === 'FORM') {
    return (
      <div className="space-y-6 max-w-4xl mx-auto pb-36 sm:pb-16 font-sans">
        {/* Breadcrumb & Top Navigation */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setViewMode('LIST')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs transition-colors shadow-xs cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali</span>
            </button>
            <div className="text-xs font-semibold text-slate-400">
              Staf / <span className="text-blue-950 font-bold">{formMode === 'CREATE' ? 'Tambah Staf' : 'Ubah Staf'}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => handleFormSubmit(e as any)}
            disabled={submitting}
            className="h-9 px-4 bg-blue-900 hover:bg-blue-950 active:scale-95 text-white font-extrabold text-xs rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {submitting ? (
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <UserPlus className="w-3.5 h-3.5 stroke-[2.5]" />
            )}
            <span>{formMode === 'CREATE' ? 'Tambah Staf' : 'Simpan'}</span>
          </button>
        </div>

        {/* Title Header */}
        <div>
          <h1 className="text-2xl font-black text-blue-950 tracking-tight">
            {formMode === 'CREATE' ? 'Tambah Staf' : 'Ubah Data Staf'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Lengkapi data staf {isLaundryMode ? 'laundry' : 'resto/toko'}, nomor ID petugas, kredensial login, dan wewenang peran POS.
          </p>
        </div>

        {formError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{formError}</span>
          </div>
        )}

        {formMode === 'EDIT' && selectedUser && checkIsInitialOwner(selectedUser) && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center gap-3">
            <span className="text-xl">👑</span>
            <div>
              <span className="font-black text-amber-950">Akun Pendaftar Awal (Pemilik Utama):</span> Akun ini berstatus pendaftar awal usaha dan tidak dapat dihapus atau dinonaktifkan dari Backoffice toko. Penghapusan akun hanya dapat dilakukan melalui portal SuperAdmin.
            </div>
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="space-y-6">
          {/* CARD 1: INFORMASI DASAR */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-black text-blue-950">Informasi Dasar</h2>
              <p className="text-xs text-slate-500 mt-0.5">Identitas utama dan akun login {isLaundryMode ? 'petugas toko/laundry' : 'petugas resto'} Anda.</p>
            </div>

            {/* Nama Staf */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Nama Staf <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  maxLength={50}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Masukkan nama staf"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 pr-16"
                  required
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">
                  {formData.name.length}/50
                </span>
              </div>
            </div>

            {/* Peran Staf + Tombol Tambah Peran (Ditempatkan sebelum ID Staf agar ID langsung sinkron) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Peran <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <select
                    value={formData.customRoleId || roles.find((r) => r.isDefault && (ROLE_ID_TO_SYSTEM_ENUM[r.id] || r.name.toUpperCase()) === formData.role)?.id || formData.role}
                    disabled={formMode === 'EDIT' && !!selectedUser && checkIsInitialOwner(selectedUser)}
                    onChange={(e) => {
                      const selectedVal = e.target.value;
                      const matched = roles.find((r) => r.id === selectedVal);
                      let newSystemRole = 'CASHIER';
                      let newCustomRoleId: string | null = null;
                      if (matched) {
                        if (!matched.isDefault || matched.id.startsWith('role-custom')) {
                          newCustomRoleId = matched.id;
                          newSystemRole = ROLE_ID_TO_SYSTEM_ENUM[matched.id] || 'CASHIER';
                        } else {
                          newCustomRoleId = null;
                          newSystemRole = ROLE_ID_TO_SYSTEM_ENUM[matched.id] || matched.name.toUpperCase();
                        }
                      } else {
                        newSystemRole = selectedVal;
                      }
                      setFormData((prev) => ({ ...prev, role: newSystemRole, customRoleId: newCustomRoleId }));
                      if (formMode === 'CREATE') {
                        generateRandomStaffId(newSystemRole);
                      }
                    }}
                    className="w-full pl-4 pr-10 py-3 appearance-none bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {roles.length > 0 ? (
                      roles
                        .filter((r) => {
                          if (!isRetailMode) return true;
                          const mapped = ROLE_ID_TO_SYSTEM_ENUM[r.id];
                          return mapped !== 'KITCHEN' && mapped !== 'WAITER';
                        })
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} {!r.isDefault ? '⭐ (Kustom)' : ''} {!r.status ? '(Nonaktif)' : ''}
                          </option>
                        ))
                    ) : isLaundryMode ? (
                      <>
                        <option value="CASHIER">Kasir / Front Desk Laundry</option>
                        <option value="KITCHEN">Operator Produksi (Cuci, Kering, Setrika, Packing)</option>
                        <option value="SUPERVISOR">Supervisor / Kepala Produksi</option>
                        <option value="WAITER">Kurir Antar-Jemput (Pickup &amp; Delivery)</option>
                        <option value="WAREHOUSE">Staf Gudang &amp; Perlengkapan</option>
                        <option value="OWNER">Pemilik Usaha (Owner / Admin)</option>
                      </>
                    ) : isRetailMode ? (
                      <>
                        <option value="CASHIER">Kasir Toko</option>
                        <option value="WAREHOUSE">Staf Gudang</option>
                        <option value="SUPERVISOR">Supervisor / Manajer</option>
                        <option value="OWNER">Pemilik Usaha (Owner)</option>
                      </>
                    ) : (
                      <>
                        <option value="CASHIER">Kasir Toko</option>
                        <option value="WAREHOUSE">Staf Gudang</option>
                        <option value="SUPERVISOR">Supervisor / Manajer</option>
                        <option value="KITCHEN">Barista &amp; Kru Dapur</option>
                        <option value="OWNER">Pemilik Usaha (Owner)</option>
                      </>
                    )}
                  </select>
                  <ChevronDown className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>

                {!(formMode === 'EDIT' && !!selectedUser && checkIsInitialOwner(selectedUser)) && (
                  <button
                    type="button"
                    onClick={onNavigateToRoles}
                    className="px-4 py-3 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-bold text-xs rounded-2xl transition-colors shrink-0 shadow-xs flex items-center gap-1.5 cursor-pointer"
                    title="Buka Akses & Peran untuk Menambah Peran Baru"
                  >
                    <Plus className="w-3.5 h-3.5 text-blue-700" />
                    <span>Tambah</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {formMode === 'EDIT' && selectedUser && checkIsInitialOwner(selectedUser)
                  ? '🔒 Peran akun pendaftar awal terkunci permanen sebagai Pemilik Usaha (Owner).'
                  : 'Wewenang fitur seperti batasan diskon kasir dan menu yang bisa dibuka diatur di modul Peran.'}
              </p>
            </div>

            {/* ID Staf + Tombol Buat */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  ID Staf {formMode === 'CREATE' && <span className="text-rose-500">*</span>}
                </label>
                <div className="flex items-center gap-2">
                  {formMode === 'EDIT' && formData.userCode && !/^\d{5}$/.test(formData.userCode) && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                      Format Lama (Disarankan 5-Digit)
                    </span>
                  )}
                  <span className={`text-[11px] font-mono font-bold ${/^\d{5}$/.test(formData.userCode) ? 'text-emerald-700' : 'text-slate-400'}`}>
                    {formData.userCode.length}/5 digit
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Hash className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={formMode === 'EDIT' && formData.userCode === originalUserCode && !/^\d{5}$/.test(originalUserCode) ? 32 : 5}
                    pattern={formMode === 'CREATE' || formData.userCode !== originalUserCode ? '\\d{5}' : undefined}
                    value={formData.userCode}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 5);
                      setFormData({ ...formData, userCode: val });
                    }}
                    placeholder={formMode === 'CREATE' ? 'Contoh: 10001 (Kasir), 50001 (SPV)' : 'ID Staf (5-digit)'}
                    className="w-full pl-9 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-mono font-bold text-blue-950 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 tracking-wider"
                    required={formMode === 'CREATE'}
                  />
                </div>
                {(formMode === 'CREATE' || !/^\d{5}$/.test(formData.userCode)) && (
                  <button
                    type="button"
                    onClick={() => generateRandomStaffId()}
                    className="px-4 sm:px-5 py-3 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-bold text-xs rounded-2xl transition-colors shrink-0 shadow-xs flex items-center gap-1.5 cursor-pointer"
                    title="Generate ID 5-Digit Sesuai Peran Otomatis"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                    <span>{formMode === 'EDIT' ? 'Buat 5-Digit' : 'Acak'}</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Standar 5-digit: 00001–09999 (Owner), 10001–49999 (Kasir), 50001–99999 (Staf lain) untuk kemudahan login kasir POS.
              </p>
            </div>

            {/* Input Email */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Email Login <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder={`Masukkan email staf (contoh: ${isLaundryMode ? 'kasir@laundry.com' : 'kasir@resto.com'})`}
                  className="w-full pl-9 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  required
                />
              </div>
            </div>

            {/* Kata Sandi */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Kata Sandi {formMode === 'CREATE' && <span className="text-rose-500">*</span>}
              </label>
              {formMode === 'EDIT' && !showPasswordField ? (
                // Mode EDIT: tampilkan status + tombol ubah
                <div className="flex items-center gap-3 px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl">
                  {selectedUser?.hasPassword ? (
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <span className="text-base">🔒</span> Password sudah diset
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-600">
                      <span className="text-base">⚠️</span> Belum ada password
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => { setShowPasswordField(true); setFormData(f => ({ ...f, password: '' })); }}
                    className="ml-auto text-xs font-bold text-blue-900 hover:text-blue-700 underline underline-offset-2"
                  >
                    {selectedUser?.hasPassword ? 'Ubah Password' : 'Set Password'}
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <KeyRound className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder={formMode === 'CREATE' ? 'Minimal 6 karakter' : 'Masukkan password baru (min. 6 karakter)'}
                    className="w-full pl-9 pr-12 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              )}
              <p className="text-[11px] text-slate-400 mt-1">
                Digunakan untuk autentikasi Backoffice dan portal manajemen.
              </p>
            </div>

            {/* Kode PIN */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Kode PIN (4-6 Digit)
              </label>
              {formMode === 'EDIT' && !showPinField ? (
                // Mode EDIT: tampilkan status + tombol ubah
                <div className="flex items-center gap-3 px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl">
                  {selectedUser?.hasPin ? (
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <span className="text-base">🔢</span> PIN sudah diset <span className="font-mono tracking-widest text-slate-400">••••••</span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-600">
                      <span className="text-base">⚠️</span> Belum ada PIN
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => { setShowPinField(true); setFormData(f => ({ ...f, pin: '' })); }}
                    className="ml-auto text-xs font-bold text-blue-900 hover:text-blue-700 underline underline-offset-2"
                  >
                    {selectedUser?.hasPin ? 'Ubah PIN' : 'Set PIN'}
                  </button>
                </div>
              ) : (
                <input
                  type="password"
                  maxLength={6}
                  value={formData.pin}
                  onChange={(e) => setFormData({ ...formData, pin: e.target.value.replace(/\D/g, '') })}
                  placeholder="Masukkan PIN baru (4-6 digit angka)"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-mono font-bold text-blue-950 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 tracking-widest"
                />
              )}
              <p className="text-[11px] text-slate-500 mt-1">
                Digunakan untuk login cepat dan otorisasi buka kasir pada aplikasi POS tablet/handheld.
              </p>
            </div>

            {/* PIN Khusus Otorisasi Void (6-Digit) - Khusus OWNER / ADMIN / SUPERVISOR */}
            {['OWNER', 'ADMIN', 'SUPERVISOR'].includes(formData.role) && (
              <div className="p-4 rounded-2xl bg-rose-50/50 border border-rose-200/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-extrabold text-rose-950 uppercase tracking-wider flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-rose-600" />
                    <span>PIN Khusus Otorisasi Void (6-Digit)</span>
                  </label>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                    Terpisah dari PIN Akses
                  </span>
                </div>

                {formMode === 'EDIT' && !showVoidPinField ? (
                  <div className="flex flex-wrap items-center gap-2.5 px-3.5 py-3 bg-white border border-rose-200/80 rounded-2xl">
                    {clearVoidPin ? (
                      <span className="text-xs font-semibold text-rose-700">
                        PIN Void akan dihapus saat data disimpan
                      </span>
                    ) : selectedUser?.hasVoidPin ? (
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-rose-800">
                        <CheckCircle2 className="w-4 h-4 text-rose-600" />
                        <span>PIN Void Aktif</span>
                        <span className="font-mono tracking-widest text-slate-400">••••••</span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                        <AlertCircle className="w-4 h-4 text-amber-600" />
                        <span>PIN Void Belum Diatur</span>
                      </span>
                    )}

                    <div className="ml-auto flex items-center gap-3">
                      {selectedUser?.hasVoidPin && (
                        <button
                          type="button"
                          onClick={() => setClearVoidPin((prev) => !prev)}
                          className="text-xs font-bold text-rose-700 hover:text-rose-900 underline underline-offset-2 cursor-pointer"
                        >
                          {clearVoidPin ? 'Batalkan Hapus' : 'Hapus PIN Void'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setClearVoidPin(false);
                          setShowVoidPinField(true);
                          setFormData((f) => ({ ...f, voidPin: '' }));
                        }}
                        className="text-xs font-bold text-blue-900 hover:text-blue-700 underline underline-offset-2 cursor-pointer"
                      >
                        {selectedUser?.hasVoidPin ? 'Ubah PIN Void' : 'Set PIN Void'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="relative">
                    <input
                      type={showVoidPinValue ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={6}
                      value={formData.voidPin}
                      onChange={(e) =>
                        setFormData({ ...formData, voidPin: e.target.value.replace(/\D/g, '').slice(0, 6) })
                      }
                      placeholder="Masukkan 6 digit angka PIN Khusus Void"
                      className="w-full px-4 py-3 pr-11 bg-white border border-rose-200 rounded-2xl text-xs sm:text-sm font-mono font-bold text-rose-950 focus:outline-none focus:ring-2 focus:ring-rose-600/20 focus:border-rose-600 tracking-[0.3em]"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      onClick={() => setShowVoidPinValue((prev) => !prev)}
                      aria-label={showVoidPinValue ? 'Sembunyikan PIN Void' : 'Lihat PIN Void'}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showVoidPinValue ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                )}

                <p className="text-[11px] text-rose-900/80 leading-relaxed">
                  Wajib berbeda dari PIN Akses login. Digunakan khusus untuk menyetujui pembatalan (Void) nota.
                </p>
              </div>
            )}
          </div>

          {/* CARD 2: PENGATURAN LANJUTAN */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-black text-blue-950">Pengaturan Lanjutan</h2>
              <p className="text-xs text-slate-500 mt-0.5">Penugasan {isLaundryMode ? 'toko/outlet' : 'toko resto'} dan status operasional staf.</p>
            </div>

            {/* Penugasan Outlet Toko */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Penugasan Outlet Toko
              </label>
              <div className="relative">
                <Store className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <select
                  value={formData.outletId}
                  onChange={(e) => setFormData({ ...formData, outletId: e.target.value })}
                  className="w-full pl-9 pr-10 py-3 appearance-none bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 cursor-pointer"
                >
                  <option value="">Semua Toko (Akses Pusat / Bebas Buka Kasir di Semua Outlet)</option>
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      📍 {o.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Kunci petugas ke toko tertentu agar hanya dapat melakukan shift dan penjualan di outlet tersebut.
              </p>
            </div>

            {/* Status Akun */}
            <div className="pt-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.isActive}
                  disabled={formMode === 'EDIT' && !!selectedUser && checkIsInitialOwner(selectedUser)}
                  onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  className="w-4 h-4 text-blue-900 rounded-md border-slate-300 focus:ring-blue-900 cursor-pointer disabled:opacity-50"
                />
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                    <span>Akun Staf Aktif</span>
                    {formMode === 'EDIT' && selectedUser && checkIsInitialOwner(selectedUser) && (
                      <span className="text-[10px] font-bold text-amber-800 bg-amber-100/70 px-2 py-0.5 rounded-full border border-amber-200">
                        🔒 Wajib Aktif (Pendaftar Awal)
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {formMode === 'EDIT' && selectedUser && checkIsInitialOwner(selectedUser)
                      ? 'Akun pendaftar awal wajib selalu aktif untuk kelangsungan operasional dan wewenang bisnis.'
                      : 'Staf dapat melakukan login ke POS dan mengakses backoffice sesuai perannya.'}
                  </div>
                </div>
              </label>
            </div>

            {/* Izin Pengeluaran Kas (Petty Cash Out) */}
            <div className="pt-4 border-t border-slate-100">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.canCashOut}
                  onChange={(e) => setFormData({ ...formData, canCashOut: e.target.checked })}
                  className="w-4 h-4 mt-0.5 text-blue-900 rounded-md border-slate-300 focus:ring-blue-900 cursor-pointer"
                />
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                    <span>Izinkan Pengeluaran Kasir (Kas Keluar / Petty Cash)</span>
                    <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-700 rounded-full border border-emerald-200">
                      Hak Akses Kasir
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                    Jika diaktifkan, staf ini dapat mencatat pengeluaran uang tunai dari kasir (seperti iuran lingkungan, belanja bahan toko mendesak, dsb.). Nominal pengeluaran akan otomatis memotong uang kas yang diharapkan saat tutup shift (Z-Report).
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* Action Buttons in Page Flow (Khusus Desktop & Tablet - Tersembunyi di Mobile agar Tidak Dobel dengan Sticky Bar) */}
          <div className="hidden sm:flex bg-white rounded-3xl border border-slate-200 shadow-sm p-4 sm:p-6 items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setViewMode('LIST')}
              className="h-11 px-5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs sm:text-sm rounded-xl transition-colors shadow-xs cursor-pointer flex items-center justify-center"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-11 px-6 bg-blue-900 hover:bg-blue-950 active:scale-95 text-white font-extrabold text-xs sm:text-sm rounded-xl transition-all shadow-md hover:shadow-lg disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4 stroke-[2.5]" />
                  <span>{formMode === 'CREATE' ? 'Tambah Staf Baru' : 'Simpan Perubahan'}</span>
                </>
              )}
            </button>
          </div>

          {/* Mobile Sticky Action Bar: z-40 agar duduk di atas Bottom Nav Bar saat form aktif */}
          <div className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 p-3 px-4 flex items-center justify-between gap-3 shadow-2xl pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => setViewMode('LIST')}
              className="h-11 px-4 bg-slate-100 active:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 h-11 px-5 bg-blue-900 active:bg-blue-950 text-white font-black text-xs rounded-xl shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-98"
            >
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4 stroke-[2.5]" />
                  <span>{formMode === 'CREATE' ? 'Tambah Staf Baru' : 'Simpan Perubahan'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // ==========================================
  // RENDER: LIST VIEW
  // ==========================================
  return (
    <div className="space-y-6 pb-28 sm:pb-16 font-sans">
      {/* Header & Action */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
        <div className="min-w-0 flex-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-900 text-xs font-bold mb-2">
            <Shield className="w-3.5 h-3.5" />
            <span>Hak Akses Khusus Administrator</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-blue-950 tracking-tight flex items-center gap-2">
            <Users className="w-6 h-6 text-blue-900" />
            <span>Manajemen Staf & Pengguna</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {isLaundryMode
              ? 'Kelola akun petugas kasir, operator produksi, supervisor, nomor ID 5-digit, PIN cepat, dan wewenang sistem.'
              : 'Kelola akun petugas kasir, barista, supervisor, nomor ID 5-digit, PIN cepat, dan wewenang sistem.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto shrink-0">
          {/* Tombol Utama: Tambah Staf (Paling menonjol & urutan pertama) */}
          <button
            type="button"
            onClick={handleOpenCreateForm}
            className="w-full sm:w-auto h-11 sm:h-10 px-5 bg-blue-900 hover:bg-blue-950 text-white font-extrabold rounded-xl text-xs sm:text-sm shadow-md shadow-blue-900/20 transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0 active:scale-[0.98]"
          >
            <UserPlus className="w-4 h-4 stroke-[2.5]" />
            <span>Tambah Staf Baru</span>
          </button>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {canViewProductionKpi && (
              <button
                type="button"
                onClick={() => setKpiModalOpen(true)}
                className="flex-1 sm:flex-initial h-10 px-3.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold rounded-xl text-xs shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="Lihat Rekapitulasi Output & Penilaian Kinerja Staf"
              >
                <Award className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Penilaian Staf (KPI)</span>
              </button>
            )}

            {onNavigateToRoles && (
              <button
                type="button"
                onClick={onNavigateToRoles}
                className="flex-1 sm:flex-initial h-10 px-3.5 bg-slate-50 hover:bg-slate-100 text-blue-950 border border-slate-200 font-bold rounded-xl text-xs shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Shield className="w-4 h-4 text-blue-900 shrink-0" />
                <span>Akses &amp; Peran</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRevokeAllSessions}
              disabled={revokingAll || staffList.length === 0}
              className="w-full sm:w-auto h-10 px-3.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold rounded-xl text-xs shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              title="Keluarkan paksa seluruh kasir & staf di semua tablet toko"
            >
              <LogOut className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{revokingAll ? 'Mencabut...' : 'Cabut Semua Sesi Kasir'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sub-tab Navigation Kanonikal */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200/60 w-fit max-w-full overflow-x-auto scrollbar-none flex-nowrap">
        <button
          type="button"
          onClick={() => setMainTab('USERS')}
          className={`h-9 px-4 rounded-xl font-bold text-xs flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${mainTab === 'USERS'
              ? 'bg-white text-blue-950 shadow-xs border border-slate-200/80'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 border border-transparent'
            }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Daftar Akun &amp; Wewenang Staf</span>
        </button>

        <button
          type="button"
          onClick={() => setMainTab('ATTENDANCE')}
          className={`h-9 px-4 rounded-xl font-bold text-xs flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${mainTab === 'ATTENDANCE'
              ? 'bg-white text-blue-950 shadow-xs border border-slate-200/80'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 border border-transparent'
            }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Rekapitulasi Absensi &amp; Jam Kerja</span>
        </button>

        <button
          type="button"
          onClick={() => setMainTab('SCHEDULES')}
          className={`h-9 px-4 rounded-xl font-bold text-xs flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${mainTab === 'SCHEDULES'
              ? 'bg-white text-blue-950 shadow-xs border border-slate-200/80'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 border border-transparent'
            }`}
        >
          <CalendarIcon className="w-3.5 h-3.5" />
          <span>Jadwal Shift Kerja</span>
        </button>
      </div>

      {mainTab === 'ATTENDANCE' ? (
        <AttendanceReportView />
      ) : mainTab === 'SCHEDULES' ? (
        <StaffShiftScheduleView
          activeOutletId={activeOutlet?.id || ''}
          currentUser={authStorage.getUser() as any}
        />
      ) : (
        <>
          {/* Metric Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate block">Total Petugas</span>
                <div className="text-2xl font-black font-mono text-blue-950 mt-1">{totalStaff}</div>
                <p className="text-[11px] text-slate-400 mt-0.5 truncate">Semua peran terdata</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center font-bold shrink-0">
                <Users className="w-5 h-5 shrink-0" />
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate block">Kasir Aktif</span>
                <div className="text-2xl font-black font-mono text-blue-900 mt-1">{activeCashiers}</div>
                <p className="text-[11px] text-blue-600 mt-0.5 truncate">Akses mesin POS</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-900 flex items-center justify-center font-bold shrink-0">
                <KeyRound className="w-5 h-5 shrink-0" />
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate block">
                  {isLaundryMode ? 'Operator Produksi' : 'Staf Gudang'}
                </span>
                <div className="text-2xl font-black font-mono text-sky-900 mt-1">
                  {isLaundryMode ? activeProduction : activeWarehouse}
                </div>
                <p className="text-[11px] text-sky-600 mt-0.5 truncate">
                  {isLaundryMode ? 'Cuci, kering & setrika' : 'Akses mutasi stok'}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-900 flex items-center justify-center font-bold shrink-0">
                <UserCheck className="w-5 h-5 shrink-0" />
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate block">Admin &amp; Spv</span>
                <div className="text-2xl font-black font-mono text-purple-950 mt-1">{activeAdmins}</div>
                <p className="text-[11px] text-purple-600 mt-0.5 truncate">Audit &amp; finansial</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-900 flex items-center justify-center font-bold shrink-0">
                <Shield className="w-5 h-5 shrink-0" />
              </div>
            </div>
          </div>

          {/* Filter & Search Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari ID staf, nama, email, atau PIN..."
                  className="w-full h-10 pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
              </div>

              {/* Filter Berdasarkan Outlet Toko */}
              {outlets.length > 1 && (
                <div className="relative w-full sm:w-auto">
                  <select
                    value={outletFilter}
                    onChange={(e) => setOutletFilter(e.target.value)}
                    className="w-full sm:w-auto h-10 pl-3 pr-10 appearance-none bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 cursor-pointer"
                  >
                    <option value="ALL">Semua Toko (Semua)</option>
                    {outlets.map((o) => (
                      <option key={o.id} value={o.id}>
                        📍 {o.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto">
              {(isLaundryMode
                ? ['ALL', 'CASHIER', 'KITCHEN', 'SUPERVISOR', 'ADMIN']
                : ['ALL', 'CASHIER', 'WAREHOUSE', 'SUPERVISOR', 'ADMIN']
              ).map((r) => (
                <button
                  key={r}
                  onClick={() => setRoleFilter(r)}
                  className={`h-10 px-3.5 rounded-xl text-xs font-bold border transition-all shrink-0 cursor-pointer ${roleFilter === r
                      ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                >
                  {r === 'ALL'
                    ? 'Semua Peran'
                    : r === 'CASHIER'
                      ? 'Kasir'
                      : r === 'KITCHEN'
                        ? 'Operator Produksi'
                        : r === 'WAREHOUSE'
                          ? 'Gudang'
                          : r === 'SUPERVISOR'
                            ? 'Supervisor'
                            : 'Admin'}
                </button>
              ))}

              <button
                type="button"
                onClick={handleOpenCreateForm}
                className="hidden sm:inline-flex h-10 px-3.5 bg-blue-900 hover:bg-blue-950 text-white font-extrabold rounded-xl text-xs shadow-xs items-center gap-1.5 cursor-pointer shrink-0 ml-auto"
                title="Tambah Staf Baru"
              >
                <UserPlus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Tambah</span>
              </button>
            </div>
          </div>

          {/* Staff Table */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                    <th className="py-3.5 px-6">ID Staf</th>
                    <th className="py-3.5 px-6">Nama Petugas</th>
                    <th className="py-3.5 px-6">Email Login</th>
                    <th className="py-3.5 px-6">Peran (Role)</th>
                    <th className="py-3.5 px-6">Penugasan Toko</th>
                    <th className="py-3.5 px-6">Status Akun</th>
                    <th className="py-3.5 px-6 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-500">
                        <div className="inline-block w-6 h-6 border-2 border-blue-900 border-t-transparent rounded-full animate-spin mb-2" />
                        <p className="font-semibold text-xs">Memuat daftar staf...</p>
                      </td>
                    </tr>
                  ) : filteredStaff.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-500 font-medium">
                        <p className="text-sm text-slate-500 mb-3">Tidak ditemukan staf dengan kriteria tersebut.</p>
                        <button
                          type="button"
                          onClick={handleOpenCreateForm}
                          className="inline-flex items-center gap-2 h-9 px-4 bg-blue-900 hover:bg-blue-950 text-white font-bold rounded-xl text-xs shadow-xs cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5 stroke-[2.5]" />
                          <span>Tambah Staf Baru</span>
                        </button>
                      </td>
                    </tr>
                  ) : (
                    paginatedStaff.map((u) => {
                      const badge = getRoleBadge(u.role, u.customRoleName);
                      const outletName = u.outlet?.name || outlets.find((o) => o.id === u.outletId)?.name;
                      const isInitial = checkIsInitialOwner(u);

                      return (
                        <tr
                          key={u.id}
                          className={`transition-colors ${isInitial
                              ? 'bg-amber-50/50 hover:bg-amber-100/50'
                              : 'hover:bg-slate-50/80'
                            }`}
                        >
                          {/* ID Staf */}
                          <td className="py-3.5 px-6">
                            <span className={`inline-flex items-center px-2.5 py-1 rounded-xl font-mono font-black text-xs border ${isInitial
                                ? 'bg-amber-100/80 text-amber-950 border-amber-300/80'
                                : 'bg-slate-100 text-blue-950 border-slate-200'
                              }`}>
                              #{u.userCode || '—'}
                            </span>
                          </td>

                          {/* Nama Petugas */}
                          <td className="py-3.5 px-6">
                            <div>
                              <div className="font-bold text-blue-950 flex items-center gap-1.5">
                                <span>{u.name}</span>
                                {isInitial && (
                                  <div className="relative group/owner inline-flex items-center">
                                    <span
                                      tabIndex={0}
                                      title="Pendaftar Awal (Pemilik Utama)"
                                      aria-label="Pendaftar Awal (Pemilik Utama)"
                                      className="w-5 h-5 rounded-md bg-amber-100 text-amber-800 inline-flex items-center justify-center border border-amber-300/80 cursor-help transition-transform hover:scale-110 shadow-2xs"
                                    >
                                      <Crown className="w-3.5 h-3.5 fill-amber-500 text-amber-700" />
                                    </span>
                                    {/* Tooltip on hover */}
                                    <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 hidden group-hover/owner:flex flex-col items-center z-30 pointer-events-none whitespace-nowrap">
                                      <div className="bg-slate-900 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg shadow-lg border border-slate-700/50 flex items-center gap-1.5">
                                        <Crown className="w-3 h-3 text-amber-400 fill-amber-400" />
                                        <span>Pendaftar Awal (Pemilik Utama)</span>
                                      </div>
                                      <div className="w-2 h-2 bg-slate-900 rotate-45 -mt-1" />
                                    </div>
                                  </div>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 font-normal">
                                Dibuat: {new Date(u.createdAt).toLocaleDateString('id-ID')}
                              </div>
                            </div>
                          </td>

                          {/* Email Login */}
                          <td className="py-3.5 px-6 font-medium text-slate-600">
                            <div className="flex items-center gap-1.5">
                              <Mail className="w-3.5 h-3.5 text-slate-400" />
                              <span>{u.email}</span>
                            </div>
                          </td>

                          {/* Peran */}
                          <td className="py-3.5 px-6">
                            <div className="flex flex-col items-start gap-1">
                              <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${badge.color}`}>
                                {badge.label}
                              </span>
                              {(u.canCashOut || ['OWNER', 'ADMIN', 'SUPERVISOR'].includes(u.role)) && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200" title="Kasir berhak mencatat pengeluaran uang kas">
                                  💸 Bisa Kas Keluar
                                </span>
                              )}
                              {['OWNER', 'ADMIN', 'SUPERVISOR'].includes(u.role) && (
                                u.hasVoidPin ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                                    <Shield className="w-2.5 h-2.5" />
                                    <span>PIN Void Aktif</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                                    <AlertCircle className="w-2.5 h-2.5" />
                                    <span>PIN Void Belum Diatur</span>
                                  </span>
                                )
                              )}
                            </div>
                          </td>

                          {/* Penugasan Outlet Toko */}
                          <td className="py-3.5 px-6">
                            {outletName ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-blue-50/80 text-blue-900 border border-blue-200 text-xs font-extrabold">
                                <Store className="w-3.5 h-3.5 text-blue-700" />
                                <span>{outletName}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 text-xs font-medium">
                                <Store className="w-3.5 h-3.5 text-slate-400" />
                                <span>Semua Toko (Pusat)</span>
                              </span>
                            )}
                          </td>

                          {/* Status Akun */}
                          <td className="py-3.5 px-6">
                            {u.isActive ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Aktif</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                                <XCircle className="w-3 h-3" />
                                <span>Nonaktif</span>
                              </span>
                            )}
                          </td>

                          {/* Aksi */}
                          <td className="py-3.5 px-6 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleRevokeUserSession(u)}
                                disabled={revokingUserId === u.id}
                                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-amber-50 hover:text-amber-700 text-slate-600 transition-colors flex items-center justify-center cursor-pointer disabled:opacity-50"
                                title="Cabut Sesi Perangkat (Force Logout)"
                              >
                                <LogOut className="w-4 h-4 text-amber-600" />
                              </button>
                              <button
                                onClick={() => handleOpenEditForm(u)}
                                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-blue-50 hover:text-blue-900 text-slate-600 transition-colors flex items-center justify-center cursor-pointer"
                                title="Edit Data Staf & Peran"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              {!checkIsInitialOwner(u) && (
                                <button
                                  onClick={() => handleDeleteUser(u)}
                                  className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 transition-colors flex items-center justify-center cursor-pointer"
                                  title="Hapus / Nonaktifkan Staf"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Staff Card List View (Ergonomis Layar 6,8" Portrait) */}
            <div className="block md:hidden divide-y divide-slate-100">
              {loading ? (
                <div className="py-12 text-center text-slate-500">
                  <div className="inline-block w-6 h-6 border-2 border-blue-900 border-t-transparent rounded-full animate-spin mb-2" />
                  <p className="font-semibold text-xs">Memuat daftar staf...</p>
                </div>
              ) : filteredStaff.length === 0 ? (
                <div className="py-12 px-4 text-center text-slate-500">
                  <p className="font-medium text-xs text-slate-500 mb-3">Tidak ditemukan staf dengan kriteria tersebut.</p>
                  <button
                    type="button"
                    onClick={handleOpenCreateForm}
                    className="inline-flex items-center gap-2 h-9 px-4 bg-blue-900 hover:bg-blue-950 text-white font-bold rounded-xl text-xs shadow-xs cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Tambah Staf Baru</span>
                  </button>
                </div>
              ) : (
                paginatedStaff.map((u) => {
                  const badge = getRoleBadge(u.role, u.customRoleName);
                  const outletName = u.outlet?.name || outlets.find((o) => o.id === u.outletId)?.name;
                  const isInitial = checkIsInitialOwner(u);

                  return (
                    <div
                      key={u.id}
                      className={`p-4 space-y-3 transition-colors ${isInitial ? 'bg-amber-50/40 border-l-4 border-l-amber-400' : ''
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-bold text-blue-950 text-sm flex items-center gap-1.5 flex-wrap">
                            <span>{u.name}</span>
                            {isInitial && (
                              <span
                                title="Pendaftar Awal (Pemilik Utama)"
                                className="w-5 h-5 rounded-md bg-amber-100 text-amber-800 inline-flex items-center justify-center border border-amber-300/80 shadow-2xs"
                              >
                                <Crown className="w-3.5 h-3.5 fill-amber-500 text-amber-700" />
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            #{u.userCode || '—'}
                          </div>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${badge.color}`}>
                          {badge.label}
                        </span>
                      </div>

                      <div className="flex flex-col gap-1.5 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-slate-400 uppercase">Toko</span>
                          <span className="font-bold text-slate-700 truncate">
                            {outletName || 'Semua Toko'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
                          <div className="flex items-center gap-1.5 truncate text-slate-500 text-[11px]">
                            <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{u.email}</span>
                          </div>
                          {u.isActive ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 shrink-0">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              <span>Aktif</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 shrink-0">
                              <XCircle className="w-2.5 h-2.5" />
                              <span>Nonaktif</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Petty Cash Out & Void PIN Badges if any */}
                      {(u.canCashOut || ['OWNER', 'ADMIN', 'SUPERVISOR'].includes(u.role)) && (
                        <div className="flex flex-wrap gap-1.5">
                          <div className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200 flex items-center gap-1">
                            <span>💸</span>
                            <span>Izin Kas Keluar Aktif</span>
                          </div>
                          {['OWNER', 'ADMIN', 'SUPERVISOR'].includes(u.role) && (
                            u.hasVoidPin ? (
                              <div className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-1 rounded-lg border border-rose-200 flex items-center gap-1">
                                <Shield className="w-3 h-3" />
                                <span>PIN Void Aktif</span>
                              </div>
                            ) : (
                              <div className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200 flex items-center gap-1">
                                <AlertCircle className="w-3 h-3" />
                                <span>PIN Void Belum Diatur</span>
                              </div>
                            )
                          )}
                        </div>
                      )}

                      {/* Action Buttons */}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleRevokeUserSession(u)}
                          disabled={revokingUserId === u.id}
                          className="h-9 px-3 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                          title="Cabut Sesi Perangkat"
                        >
                          <LogOut className="w-3.5 h-3.5 text-amber-600" />
                          <span className="hidden xs:inline">Cabut Sesi</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEditForm(u)}
                          className="flex-1 h-9 px-3 bg-slate-100 hover:bg-blue-50 hover:text-blue-900 text-slate-700 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Ubah Data Staf</span>
                        </button>
                        {!checkIsInitialOwner(u) && (
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u)}
                            className="h-9 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            title="Hapus Staf"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Pagination Staf */}
            {!loading && filteredStaff.length > 0 && (
              <TablePagination
                currentPage={safeCurrentPage}
                pageSize={pageSize}
                totalItems={filteredStaff.length}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
                pageSizeOptions={[10, 25, 50, 100]}
                itemLabel="staf"
              />
            )}
          </div>

          {/* Floating Action Button (FAB) untuk Mobile & PWA: Selalu Melayang di Atas Bottom Nav */}
          <div className="md:hidden fixed bottom-20 right-4 z-40 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <button
              type="button"
              onClick={handleOpenCreateForm}
              className="h-12 px-4 bg-blue-900 active:bg-blue-950 text-white font-black text-xs rounded-full shadow-2xl shadow-blue-950/40 border-2 border-blue-500/30 flex items-center gap-2 cursor-pointer active:scale-95 transition-transform"
              title="Tambah Staf Baru"
            >
              <UserPlus className="w-4 h-4 stroke-[2.5]" />
              <span>Tambah Staf</span>
            </button>
          </div>

      {canViewProductionKpi && (
        <LaundryProductionKpiModal
          isOpen={kpiModalOpen}
          onClose={() => setKpiModalOpen(false)}
          outletName={activeOutlet?.name}
        />
      )}
        </>
      )}
    </div>
  );
};
