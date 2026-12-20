import React, { useState, useEffect } from 'react';
import {
  QrCode,
  Upload,
  Trash2,
  Save,
  Building2,
  Store,
  ShieldCheck,
  CreditCard,
  Smartphone,
  Eye,
  Loader2,
  Users,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ImagePlus,
  Landmark,
  Plus,
  Star,
  Pencil,
  Copy,
  Check,
  ChevronDown,
  X,
} from 'lucide-react';
import type {
  Outlet,
  PaymentConfig,
  QrisConfig,
  CustomerDebtConfig,
  BankAccountItem,
  BankTransferConfig,
} from '../types/outlet';
import { api } from '../services/api';
import { useDialog } from '../context/DialogContext';
import { compressImage } from '../utils/imageCompressor';

interface PaymentSettingsViewProps {
  activeOutlet: Outlet | null;
  onOutletUpdated?: (updatedOutlet: Outlet) => void;
  currentUserRole?: string;
}

export const PaymentSettingsView: React.FC<PaymentSettingsViewProps> = ({
  activeOutlet,
  onOutletUpdated,
}) => {
  const dialog = useDialog();
  const [isSaving, setIsSaving] = useState(false);

  const currentQris: QrisConfig = activeOutlet?.paymentConfig?.qris || {
    isActive: true,
    imageUrl: null,
  };

  const currentDebt: CustomerDebtConfig = activeOutlet?.paymentConfig?.customerDebt || {
    allowCredit: false,
    defaultDueDays: 7,
  };

  const currentBankTransfer: BankTransferConfig = activeOutlet?.paymentConfig?.bankTransfer || {
    isActive: false,
    requireReferenceNumber: false,
    accounts: [],
  };

  const [isActive, setIsActive] = useState<boolean>(currentQris.isActive ?? true);
  const [imageUrl, setImageUrl] = useState<string | null>(currentQris.imageUrl || null);
  const [isCompressing, setIsCompressing] = useState(false);

  // State Kasbon / Piutang Pelanggan
  const [allowCredit, setAllowCredit] = useState<boolean>(currentDebt.allowCredit ?? false);
  const [defaultDueDays, setDefaultDueDays] = useState<number>(currentDebt.defaultDueDays ?? 7);

  // State Transfer Bank & Daftar Rekening per Toko/Outlet
  const [bankTransferActive, setBankTransferActive] = useState<boolean>(
    currentBankTransfer.isActive ?? false
  );
  const [requireReferenceNumber, setRequireReferenceNumber] = useState<boolean>(
    currentBankTransfer.requireReferenceNumber ?? false
  );
  const [bankAccounts, setBankAccounts] = useState<BankAccountItem[]>(
    Array.isArray(currentBankTransfer.accounts) ? currentBankTransfer.accounts : []
  );

  // Form Inline Tambah / Edit Rekening (Zero Stacked Modals Policy)
  const POPULAR_BANKS = ['BCA', 'Mandiri', 'BRI', 'BNI', 'BSI', 'CIMB Niaga', 'Permata', 'SeaBank', 'Bank Jago', 'Lainnya'];
  const [showAccountForm, setShowAccountForm] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [formBankSelect, setFormBankSelect] = useState<string>('BCA');
  const [formCustomBankName, setFormCustomBankName] = useState<string>('');
  const [formAccountNumber, setFormAccountNumber] = useState<string>('');
  const [formAccountHolder, setFormAccountHolder] = useState<string>('');
  const [formAccountNotes, setFormAccountNotes] = useState<string>('');
  const [formAccountActive, setFormAccountActive] = useState<boolean>(true);
  const [formAccountDefault, setFormAccountDefault] = useState<boolean>(false);
  const [copiedAccId, setCopiedAccId] = useState<string | null>(null);

  // Sinkronisasi saat activeOutlet berubah
  useEffect(() => {
    if (activeOutlet) {
      const q = activeOutlet.paymentConfig?.qris;
      setIsActive(q?.isActive ?? true);
      setImageUrl(q?.imageUrl || null);

      const cd = activeOutlet.paymentConfig?.customerDebt;
      setAllowCredit(cd?.allowCredit ?? false);
      setDefaultDueDays(cd?.defaultDueDays ?? 7);

      const bt = activeOutlet.paymentConfig?.bankTransfer;
      setBankTransferActive(bt?.isActive ?? false);
      setRequireReferenceNumber(bt?.requireReferenceNumber ?? false);
      setBankAccounts(Array.isArray(bt?.accounts) ? bt.accounts : []);
      setShowAccountForm(false);
      setEditingAccountId(null);
    }
  }, [activeOutlet?.id, activeOutlet?.paymentConfig]);

  // Handler Upload Gambar dengan Kompresi Otomatis di Browser
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      dialog.alert({
        title: 'Format Berkas Salah',
        message: 'Mohon unggah berkas gambar dengan format PNG, JPG, JPEG, atau WebP.',
        variant: 'warning',
      });
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      dialog.alert({
        title: 'Ukuran Terlalu Besar',
        message: 'Ukuran berkas gambar maksimal adalah 15 MB.',
        variant: 'warning',
      });
      return;
    }

    setIsCompressing(true);
    try {
      // Untuk barcode QRIS, 600px dengan kualitas 0.8 memastikan barcode terbaca tajam oleh kamera & hemat bandwidth
      const result = await compressImage(file, {
        maxWidth: 600,
        maxHeight: 600,
        quality: 0.8,
        mimeType: 'image/webp',
      });
      setImageUrl(result.dataUrl);
      dialog.toast('Foto barcode QRIS berhasil diunggah', 'success');
    } catch (err: any) {
      dialog.alert({
        title: 'Gagal Memproses Berkas',
        message: err?.message || 'Terjadi kendala saat membaca berkas gambar. Silakan coba lagi.',
        variant: 'danger',
      });
    } finally {
      setIsCompressing(false);
      e.target.value = '';
    }
  };

  // Hapus Gambar
  const handleRemoveImage = () => {
    setImageUrl(null);
    dialog.toast('Gambar QRIS telah dikosongkan.', 'info');
  };

  // Simpan Pengaturan ke Backend
  const persistPaymentConfig = async (
    overrides?: {
      bankTransferActive?: boolean;
      requireReferenceNumber?: boolean;
      bankAccounts?: BankAccountItem[];
    },
    successToastMsg = 'Pengaturan metode pembayaran berhasil disimpan!'
  ) => {
    if (!activeOutlet) return false;
    setIsSaving(true);

    try {
      const updatedQris: QrisConfig = {
        isActive,
        imageUrl: imageUrl || null,
      };

      const updatedDebt: CustomerDebtConfig = {
        allowCredit,
        defaultDueDays: Number(defaultDueDays) || 7,
      };

      const updatedBankTransfer: BankTransferConfig = {
        isActive: overrides?.bankTransferActive ?? bankTransferActive,
        requireReferenceNumber: overrides?.requireReferenceNumber ?? requireReferenceNumber,
        accounts: overrides?.bankAccounts ?? bankAccounts,
      };

      const updatedPaymentConfig: PaymentConfig = {
        ...(activeOutlet.paymentConfig || {}),
        qris: updatedQris,
        customerDebt: updatedDebt,
        bankTransfer: updatedBankTransfer,
      };

      const res = await api.updateOutletPaymentConfig(activeOutlet.id, updatedPaymentConfig);

      if (res.status === 'success') {
        const savedConfig: PaymentConfig = res.data || updatedPaymentConfig;
        if (savedConfig.bankTransfer) {
          setBankTransferActive(savedConfig.bankTransfer.isActive ?? false);
          setRequireReferenceNumber(savedConfig.bankTransfer.requireReferenceNumber ?? false);
          setBankAccounts(Array.isArray(savedConfig.bankTransfer.accounts) ? savedConfig.bankTransfer.accounts : []);
        }
        if (onOutletUpdated) {
          onOutletUpdated({
            ...activeOutlet,
            paymentConfig: savedConfig,
          });
        }
        dialog.toast(successToastMsg, 'success');
        return true;
      } else {
        dialog.alert({
          title: 'Gagal Menyimpan',
          message: res.message || 'Terjadi kesalahan saat menyimpan pengaturan.',
          variant: 'danger',
        });
        return false;
      }
    } catch (err: any) {
      dialog.alert({
        title: 'Kesalahan Sistem',
        message: err.message || 'Gagal menghubungi server.',
        variant: 'danger',
      });
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveConfig = async () => {
    await persistPaymentConfig();
  };

  const openAddAccountForm = () => {
    setEditingAccountId(null);
    setFormBankSelect('BCA');
    setFormCustomBankName('');
    setFormAccountNumber('');
    setFormAccountHolder('');
    setFormAccountNotes('');
    setFormAccountActive(true);
    setFormAccountDefault(bankAccounts.filter((a) => a.isActive).length === 0);
    setShowAccountForm(true);
  };

  const openEditAccountForm = (acc: BankAccountItem) => {
    setEditingAccountId(acc.id);
    const isPopular = POPULAR_BANKS.slice(0, -1).includes(acc.bankName);
    setFormBankSelect(isPopular ? acc.bankName : 'Lainnya');
    setFormCustomBankName(isPopular ? '' : acc.bankName);
    setFormAccountNumber(acc.accountNumber);
    setFormAccountHolder(acc.accountHolder);
    setFormAccountNotes(acc.notes || '');
    setFormAccountActive(acc.isActive);
    setFormAccountDefault(acc.isDefault);
    setShowAccountForm(true);
  };

  const handleSaveBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedBankName = (formBankSelect === 'Lainnya' ? formCustomBankName : formBankSelect).trim();
    const cleanAccNum = formAccountNumber.trim();
    const cleanHolder = formAccountHolder.trim();
    const cleanNotes = formAccountNotes.trim();

    if (!resolvedBankName || !cleanAccNum || !cleanHolder) {
      dialog.alert({
        title: 'Data Rekening Belum Lengkap',
        message: 'Nama Bank, Nomor Rekening, dan Nama Pemilik Rekening wajib diisi.',
        variant: 'warning',
      });
      return;
    }

    const nextId =
      editingAccountId ||
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `bank_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);

    const newItem: BankAccountItem = {
      id: nextId,
      bankName: resolvedBankName,
      accountNumber: cleanAccNum,
      accountHolder: cleanHolder,
      isActive: formAccountActive,
      isDefault: formAccountActive && formAccountDefault,
      ...(cleanNotes ? { notes: cleanNotes } : {}),
    };

    let nextAccounts = editingAccountId
      ? bankAccounts.map((a) => (a.id === editingAccountId ? newItem : a))
      : [...bankAccounts, newItem];

    if (newItem.isDefault) {
      nextAccounts = nextAccounts.map((a) => ({
        ...a,
        isDefault: a.id === newItem.id,
      }));
    } else if (!nextAccounts.some((a) => a.isDefault && a.isActive)) {
      const firstActive = nextAccounts.find((a) => a.isActive);
      if (firstActive) {
        nextAccounts = nextAccounts.map((a) => ({
          ...a,
          isDefault: a.id === firstActive.id,
        }));
      }
    }

    // Jika rekening aktif ditambahkan, otomatis aktifkan metode Transfer Bank jika sebelumnya masih nonaktif & baru pertama kali isi
    const nextBtActive = bankAccounts.length === 0 && newItem.isActive ? true : bankTransferActive;
    const ok = await persistPaymentConfig(
      { bankAccounts: nextAccounts, bankTransferActive: nextBtActive },
      editingAccountId ? 'Rekening transfer berhasil diperbarui!' : 'Rekening transfer baru berhasil ditambahkan!'
    );
    if (ok) {
      setBankAccounts(nextAccounts);
      setBankTransferActive(nextBtActive);
      setShowAccountForm(false);
      setEditingAccountId(null);
    }
  };

  const handleSetDefaultAccount = async (accountId: string) => {
    const nextAccounts = bankAccounts.map((a) => ({
      ...a,
      isDefault: a.id === accountId,
      isActive: a.id === accountId ? true : a.isActive,
    }));
    const ok = await persistPaymentConfig(
      { bankAccounts: nextAccounts },
      'Rekening utama berhasil diperbarui!'
    );
    if (ok) {
      setBankAccounts(nextAccounts);
    }
  };

  const handleToggleAccountActive = async (accountId: string) => {
    let nextAccounts = bankAccounts.map((a) =>
      a.id === accountId
        ? { ...a, isActive: !a.isActive, isDefault: !a.isActive ? a.isDefault : false }
        : a
    );
    if (!nextAccounts.some((a) => a.isDefault && a.isActive)) {
      const firstActive = nextAccounts.find((a) => a.isActive);
      if (firstActive) {
        nextAccounts = nextAccounts.map((a) => ({ ...a, isDefault: a.id === firstActive.id }));
      }
    }
    const ok = await persistPaymentConfig(
      { bankAccounts: nextAccounts },
      'Status rekening berhasil diperbarui!'
    );
    if (ok) {
      setBankAccounts(nextAccounts);
    }
  };

  const handleDeleteBankAccount = async (acc: BankAccountItem) => {
    const confirmed = await dialog.confirm({
      title: 'Hapus Rekening Transfer',
      message: `Hapus rekening ${acc.bankName} (${acc.accountNumber} a.n. ${acc.accountHolder})? Riwayat transaksi lama tetap aman karena menyimpan snapshot rekening.`,
      variant: 'danger',
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
    });
    if (!confirmed) return;

    let nextAccounts = bankAccounts.filter((a) => a.id !== acc.id);
    if (!nextAccounts.some((a) => a.isDefault && a.isActive)) {
      const firstActive = nextAccounts.find((a) => a.isActive);
      if (firstActive) {
        nextAccounts = nextAccounts.map((a) => ({ ...a, isDefault: a.id === firstActive.id }));
      }
    }
    const ok = await persistPaymentConfig(
      { bankAccounts: nextAccounts },
      'Rekening transfer berhasil dihapus.'
    );
    if (ok) {
      setBankAccounts(nextAccounts);
    }
  };

  const handleCopyAccount = async (acc: BankAccountItem) => {
    try {
      await navigator.clipboard.writeText(acc.accountNumber);
      setCopiedAccId(acc.id);
      setTimeout(() => setCopiedAccId((prev) => (prev === acc.id ? null : prev)), 2000);
    } catch {
      // Abaikan jika clipboard diblokir browser
    }
  };

  if (!activeOutlet) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Store className="w-12 h-12 text-slate-300 mb-3" />
        <h3 className="text-base font-bold text-slate-700">Pilih Toko Terlebih Dahulu</h3>
        <p className="text-xs text-slate-400 mt-1 max-w-sm">
          Silakan pilih Toko / Outlet di bilah atas untuk mengelola konfigurasi pembayaran.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl pb-32 sm:pb-16 font-sans">
      {/* HEADER UTAMA */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <div className="p-2.5 bg-blue-50 text-blue-900 rounded-2xl border border-blue-100 shadow-2xs shrink-0">
              <QrCode className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                  Metode Pembayaran &amp; QRIS Statis Toko
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-900 border border-blue-200 font-sans whitespace-nowrap shrink-0">
                  <Building2 className="w-3 h-3 text-blue-800 shrink-0" />
                  Toko: {activeOutlet.name}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">
                Unggah gambar barcode QRIS resmi toko Anda agar kasir dapat menampilkannya langsung kepada konsumen saat checkout di terminal POS.
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={handleSaveConfig}
          disabled={isSaving}
          className="hidden sm:inline-flex items-center justify-center gap-2 h-10 px-5 bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-sm transition-all active:scale-95 cursor-pointer shrink-0"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Menyimpan...</span>
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              <span>Simpan Pengaturan</span>
            </>
          )}
        </button>
      </div>

      {/* BANNER EDUKASI QRIS STATIS */}
      <div className="bg-blue-50/70 border border-blue-200/80 rounded-2xl p-4 flex items-start gap-3">
        <div className="p-2 bg-blue-900 text-white rounded-xl shadow-xs shrink-0 mt-0.5">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="space-y-1 text-xs">
          <p className="font-bold text-blue-950">Panduan QRIS Statis Standar Bank Indonesia (ASPI MPM):</p>
          <p className="text-blue-900/90 leading-relaxed font-medium">
            QRIS Statis (<em>Merchant-Presented Mode</em>) memungkinkan konsumen memindai satu kode QR toko menggunakan seluruh aplikasi pembayaran (BCA, Mandiri, BRI, BNI, GoPay, OVO, ShopeePay, DANA, dll). Konsumen memasukkan nominal sesuai total tagihan di layar kasir, lalu kasir memverifikasi notifikasi berhasil sebelum menyelesaikan pesanan.
          </p>
        </div>
      </div>

      {/* GRID DUA KOLOM: FORM SETTINGS & LIVE PREVIEW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* KOLOM KIRI: FORM PENGATURAN */}
        <div className="lg:col-span-7 space-y-6">
          {/* TOGGLE STATUS */}
          <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-blue-900" />
                  Status Metode QRIS di Kasir
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 font-medium">
                  Tampilkan tombol pilihan pembayaran "QRIS" di jendela checkout kasir POS.
                </p>
              </div>

              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-900"></div>
              </label>
            </div>
          </div>

          {/* UPLOAD FOTO QRIS */}
          <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Upload className="w-4 h-4 text-blue-900" />
                Unggah Berkas Gambar QRIS Statis
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">
                Unggah foto atau scan barcode QRIS yang Anda terima dari Bank atau mitra e-wallet Anda.
              </p>
            </div>

            {/* DROPZONE / FILE PREVIEW */}
            <div className="border-2 border-dashed border-slate-300 hover:border-blue-400 bg-slate-50/70 hover:bg-blue-50/20 rounded-2xl p-8 text-center transition-all">
              {imageUrl ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-center">
                    <div className="p-2 bg-white rounded-2xl border border-slate-200 shadow-sm max-w-[200px] overflow-hidden">
                      <img
                        src={imageUrl}
                        alt="QRIS Preview"
                        className="w-full h-auto object-contain max-h-48 rounded-xl"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-2">
                    <label className="h-9 inline-flex items-center gap-1.5 px-3.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl cursor-pointer shadow-2xs transition-all">
                      {isCompressing ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-900" />
                          <span>Memproses...</span>
                        </>
                      ) : (
                        <>
                          <ImagePlus className="w-3.5 h-3.5 text-blue-900" />
                          <span>Ganti Gambar</span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/jpg,image/webp"
                        onChange={handleFileChange}
                        disabled={isCompressing}
                        className="hidden"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      disabled={isCompressing}
                      className="h-9 inline-flex items-center gap-1.5 px-3.5 bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="w-14 h-14 bg-blue-50 text-blue-900 rounded-2xl flex items-center justify-center mx-auto border border-blue-100">
                    {isCompressing ? (
                      <Loader2 className="w-7 h-7 animate-spin text-blue-900" />
                    ) : (
                      <Upload className="w-7 h-7" />
                    )}
                  </div>
                  <div>
                    {isCompressing ? (
                      <p className="text-xs font-bold text-blue-900 animate-pulse">
                        Sedang memproses gambar barcode...
                      </p>
                    ) : (
                      <>
                        <label className="text-xs font-bold text-blue-900 hover:text-blue-800 cursor-pointer underline underline-offset-2">
                          Pilih berkas dari komputer
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/jpg,image/webp"
                            onChange={handleFileChange}
                            className="hidden"
                          />
                        </label>
                        <span className="text-xs text-slate-500 font-medium"> atau seret ke area ini</span>
                        <p className="text-[11px] text-slate-400 mt-1.5 font-medium">
                          Mendukung PNG, JPG, JPEG, WebP (Maksimal 15 MB)
                        </p>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* INFO PANDUAN */}
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed font-medium">
              <strong>Tips:</strong> Gunakan foto/scan barcode QRIS yang Anda terima langsung dari bank atau dompet digital penyedia QRIS Anda (BCA, Mandiri, GoPay, dll). Gambar akan otomatis dioptimasi agar tetap tajam saat discan namun sangat ringan dimuat di terminal kasir.
            </div>
          </div>
        </div>

        {/* KOLOM KANAN: PRATINJAU KARTU QRIS DI KASIR */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs sticky top-20">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 min-w-0">
                <Eye className="w-4 h-4 text-blue-900 shrink-0" />
                <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider truncate">
                  Pratinjau Layar Kasir POS
                </h3>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap shrink-0">
                Live Preview
              </span>
            </div>

            {/* MOCK CASHIER CARD */}
            <div className="mt-4 p-4 bg-slate-100 border border-slate-200 rounded-2xl flex flex-col items-center">
              <div className="w-full max-w-[260px] bg-white p-4 border border-slate-300 rounded-2xl shadow-md flex flex-col items-center space-y-3">
                {/* Label QRIS */}
                <div className="w-full flex items-center gap-1.5 border-b border-slate-100 pb-2">
                  <span className="text-xs font-black tracking-wider text-rose-700 font-mono">QRIS</span>
                  <span className="text-[9px] font-bold text-slate-400">PEMBAYARAN</span>
                </div>

                {/* Barcode Image */}
                <div className="w-48 h-48 bg-slate-50 p-2 border border-slate-200 rounded-xl flex items-center justify-center overflow-hidden">
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt="Barcode QRIS Toko"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="text-center p-3">
                      <QrCode className="w-12 h-12 text-slate-300 mx-auto mb-1 stroke-[1.5]" />
                      <p className="text-[10px] font-bold text-slate-500">QRIS Belum Diunggah</p>
                      <p className="text-[9px] text-slate-400 mt-0.5">
                        Upload gambar QRIS di panel kiri.
                      </p>
                    </div>
                  )}
                </div>

                {/* Total Tagihan */}
                <div className="w-full bg-blue-50 py-1.5 px-3 rounded-xl border border-blue-100 flex items-center justify-between">
                  <span className="text-[10px] text-blue-950 font-bold">Total Tagihan:</span>
                  <span className="text-xs font-black text-blue-950 font-mono">Rp 57.500</span>
                </div>

                <div className="w-full text-center">
                  <p className="text-[9px] text-slate-400 font-medium">
                    Dapat dipindai via GoPay, BCA, OVO, ShopeePay, DANA, dll.
                  </p>
                </div>
              </div>

              {/* Alur Kasir */}
              <div className="mt-3 w-full bg-white/80 p-2.5 rounded-xl border border-slate-200/80 text-[11px] text-slate-600 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <Smartphone className="w-3.5 h-3.5 text-blue-900" />
                  <span>Alur Kasir:</span>
                </div>
                <p className="text-[10px] text-slate-500 leading-snug">
                  Tunjukkan barcode ke konsumen → Konsumen scan &amp; masukkan nominal → Kasir cek notifikasi masuk → Tekan Selesaikan Transaksi di POS.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* KARTU PENGATURAN TRANSFER BANK (REKENING TUJUAN PER TOKO / OUTLET) */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="p-3 bg-sky-50 text-blue-900 rounded-2xl border border-sky-200/70 shrink-0">
              <Landmark className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-base font-black text-slate-900 tracking-tight">
                  Rekening Transfer Bank Toko / Outlet
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap shrink-0 ${
                    bankTransferActive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {bankTransferActive ? (
                    <>
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      Aktif di Kasir
                    </>
                  ) : (
                    'Nonaktif'
                  )}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed font-medium">
                Kelola daftar rekening bank tujuan untuk transaksi Transfer Bank di kasir, pelunasan serah terima, kurir COD, dan top-up wallet pelanggan pada Toko / Outlet ini.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
            <span className="text-xs font-bold text-slate-700">
              {bankTransferActive ? 'Aktifkan Transfer' : 'Nonaktifkan'}
            </span>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={bankTransferActive}
                onChange={(e) => setBankTransferActive(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-900"></div>
            </label>
          </div>
        </div>

        {/* Toggle Wajib Nomor Referensi + Tombol Tambah Rekening */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80">
          <label className="flex items-start sm:items-center gap-3 cursor-pointer min-w-0">
            <input
              type="checkbox"
              checked={requireReferenceNumber}
              onChange={(e) => setRequireReferenceNumber(e.target.checked)}
              className="mt-0.5 sm:mt-0 w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-900 shrink-0"
            />
            <div className="min-w-0">
              <span className="text-xs font-bold text-slate-800 block">
                Wajibkan Nomor Referensi / Bukti Transfer saat Checkout
              </span>
              <span className="text-[11px] text-slate-500 block">
                Jika aktif, kasir wajib mengisi kode referensi transfer (atau nama pengirim) sebelum menyelesaikan pembayaran Transfer Bank.
              </span>
            </div>
          </label>

          {!showAccountForm && (
            <button
              type="button"
              onClick={openAddAccountForm}
              className="h-10 px-4 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Tambah Rekening</span>
            </button>
          )}
        </div>

        {/* Form Inline Tambah / Edit Rekening (Zero Stacked Modals Policy) */}
        {showAccountForm && (
          <form
            onSubmit={handleSaveBankAccount}
            className="p-4 sm:p-5 rounded-2xl bg-blue-50/40 border border-blue-200 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-blue-100">
              <h3 className="text-sm font-black text-blue-950">
                {editingAccountId ? 'Edit Rekening Transfer' : 'Tambah Rekening Transfer Baru'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAccountForm(false);
                  setEditingAccountId(null);
                }}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-white hover:text-slate-800 cursor-pointer"
                aria-label="Tutup form rekening"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Nama Bank <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <select
                    value={formBankSelect}
                    onChange={(e) => setFormBankSelect(e.target.value)}
                    className="w-full h-10 pl-3 pr-10 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 appearance-none focus:outline-none focus:border-blue-900 cursor-pointer"
                  >
                    {POPULAR_BANKS.map((bank) => (
                      <option key={bank} value={bank}>
                        {bank}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              {formBankSelect === 'Lainnya' && (
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Nama Bank Kustom <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={formCustomBankName}
                    onChange={(e) => setFormCustomBankName(e.target.value)}
                    placeholder="Contoh: Bank Jateng / Danamon"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-900"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Nomor Rekening <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formAccountNumber}
                  onChange={(e) => setFormAccountNumber(e.target.value)}
                  placeholder="Contoh: 1234567890"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold font-mono text-slate-900 focus:outline-none focus:border-blue-900"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Atas Nama (Pemilik Rekening) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={formAccountHolder}
                  onChange={(e) => setFormAccountHolder(e.target.value)}
                  placeholder="Contoh: PT Well Laundry Sejahtera"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-900"
                />
              </div>

              <div className={formBankSelect === 'Lainnya' ? 'sm:col-span-2' : ''}>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Catatan / Kode Bank (Opsional)
                </label>
                <input
                  type="text"
                  value={formAccountNotes}
                  onChange={(e) => setFormAccountNotes(e.target.value)}
                  placeholder="Contoh: Konfirmasi bukti transfer ke WA admin"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-900"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formAccountActive}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setFormAccountActive(checked);
                    if (!checked) setFormAccountDefault(false);
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-blue-900"
                />
                <span>Rekening Aktif</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formAccountDefault}
                  disabled={!formAccountActive}
                  onChange={(e) => setFormAccountDefault(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-900 disabled:opacity-50"
                />
                <span>Jadikan Rekening Utama (Default)</span>
              </label>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-blue-100">
              <button
                type="button"
                onClick={() => {
                  setShowAccountForm(false);
                  setEditingAccountId(null);
                }}
                className="h-10 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="h-10 px-5 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{editingAccountId ? 'Simpan Perubahan Rekening' : 'Simpan Rekening'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Daftar Rekening Bank Terdaftar */}
        {bankAccounts.length === 0 ? (
          <div className="p-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 text-center space-y-2">
            <Landmark className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-bold text-slate-600">
              Belum ada rekening transfer bank pada Toko / Outlet ini
            </p>
            <p className="text-[11px] text-slate-500 max-w-md mx-auto">
              Tambahkan minimal 1 rekening bank (BCA, Mandiri, BRI, BNI, BSI, dll) agar kasir dan halaman tracking pelanggan dapat menampilkan rekening tujuan Transfer Bank.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {bankAccounts.map((acc) => (
              <div
                key={acc.id}
                className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                  acc.isActive
                    ? acc.isDefault
                      ? 'bg-blue-50/40 border-blue-300 shadow-2xs'
                      : 'bg-white border-slate-200'
                    : 'bg-slate-50/70 border-slate-200 opacity-75'
                }`}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      <span className="text-sm font-black text-blue-950">{acc.bankName}</span>
                      {acc.isDefault && acc.isActive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-900 text-white">
                          <Star className="w-2.5 h-2.5 fill-current" />
                          Utama
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          acc.isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {acc.isActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopyAccount(acc)}
                      className="h-7 px-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[10px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedAccId === acc.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span className="text-emerald-700">Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="text-base font-black font-mono text-slate-900 tracking-wide break-all">
                    {acc.accountNumber}
                  </div>
                  <div className="text-xs font-semibold text-slate-600 truncate">
                    a.n. {acc.accountHolder}
                  </div>
                  {acc.notes && (
                    <p className="text-[11px] text-slate-500 bg-white/80 border border-slate-200/70 rounded-lg px-2.5 py-1">
                      {acc.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-200/70 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {!acc.isDefault && acc.isActive && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleSetDefaultAccount(acc.id)}
                        className="h-8 px-2.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Star className="w-3 h-3" />
                        <span>Jadikan Utama</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleToggleAccountActive(acc.id)}
                      className="h-8 px-2.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {acc.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => openEditAccountForm(acc)}
                      className="h-8 px-2.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleDeleteBankAccount(acc)}
                      className="h-8 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* KARTU PENGATURAN KASBON & PIUTANG PELANGGAN */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div className="flex items-start gap-3.5">
            <div className="p-3 bg-amber-50 text-amber-700 rounded-2xl border border-amber-200/60 shrink-0">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-base font-black text-slate-900 tracking-tight">
                  Kasbon &amp; Piutang Pelanggan (Pay Later)
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap shrink-0 ${
                    allowCredit
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {allowCredit ? (
                    <>
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      Aktif di Kasir
                    </>
                  ) : (
                    'Nonaktif (Default)'
                  )}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed font-medium">
                Aktifkan opsi kasbon / piutang agar kasir dapat memproses transaksi pelanggan terdaftar yang ingin membayar belakangan. Seluruh kasbon tercatat otomatis di buku piutang dan uang laci bertambah saat kasbon dilunasi tunai.
              </p>
            </div>
          </div>

          {/* Toggle Switch */}
          <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
            <span className="text-xs font-bold text-slate-700">
              {allowCredit ? 'Izinkan Kasbon' : 'Nonaktifkan Kasbon'}
            </span>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={allowCredit}
                onChange={() => setAllowCredit(!allowCredit)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
            </label>
          </div>
        </div>

        {allowCredit && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            {/* Konfigurasi Jatuh Tempo */}
            <div className="space-y-4 bg-slate-50/70 p-5 rounded-2xl border border-slate-200/80">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600" />
                <label className="text-xs font-black text-slate-800 uppercase tracking-wider">
                  Jangka Waktu Jatuh Tempo Standar
                </label>
              </div>
              <p className="text-[11px] text-slate-500 font-medium">
                Pilih batas waktu pelunasan default saat kasir mencatat kasbon baru di kasir (dapat diubah manual per transaksi).
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[7, 14, 30].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setDefaultDueDays(days)}
                    className={`h-10 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer font-mono ${
                      defaultDueDays === days
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {days} Hari
                  </button>
                ))}
              </div>
              <div className="pt-2">
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Atau masukkan jumlah hari kustom:
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    max="180"
                    value={defaultDueDays}
                    onChange={(e) => setDefaultDueDays(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl text-xs font-bold font-mono text-slate-800 focus:outline-hidden focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    Hari
                  </span>
                </div>
              </div>
            </div>

            {/* Aturan & Panduan Keamanan Kasbon */}
            <div className="bg-amber-50/40 border border-amber-200/60 rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Aturan Operasional Kasir</span>
              </div>
              <ul className="text-[11px] text-slate-600 space-y-2 list-disc pl-4 leading-relaxed font-medium">
                <li>
                  <strong className="text-slate-800">Wajib Pilih Pelanggan:</strong> Kasir dilarang mencatat kasbon untuk konsumen umum/anonim demi mencegah kerugian piutang fiktif.
                </li>
                <li>
                  <strong className="text-slate-800">Status Pesanan:</strong> Pesanan tetap selesai diproses (stok bahan/barang terpotong), namun status pembayaran berstatus <em>Belum Lunas</em>.
                </li>
                <li>
                  <strong className="text-slate-800">Integrasi Kas Fisik Laci:</strong> Saat pelanggan melunasi kasbon secara tunai, sistem otomatis mencatat kas masuk di shift kasir aktif sehingga laci tetap seimbang.
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Tombol Simpan Mobile (Dalam alur form agar aman di atas bottom navigation bar) */}
      <div className="sm:hidden pt-1 flex justify-end">
        <button
          type="button"
          onClick={handleSaveConfig}
          disabled={isSaving}
          className="w-full h-11 px-5 bg-blue-900 hover:bg-blue-800 active:scale-95 text-white font-bold text-xs rounded-xl shadow-md shadow-blue-900/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Menyimpan...</span>
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              <span>Simpan Pengaturan</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
