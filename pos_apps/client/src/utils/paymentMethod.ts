import type { BankAccountItem, BankTransferConfig, Outlet } from '../types/outlet';

export interface BankAccountSnapshot {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  notes?: string;
}

/**
 * Mengambil daftar rekening Transfer Bank yang aktif untuk suatu Toko/Outlet.
 */
export function getActiveBankAccounts(
  bankTransfer?: BankTransferConfig | null
): BankAccountItem[] {
  if (!bankTransfer || bankTransfer.isActive === false || !Array.isArray(bankTransfer.accounts)) {
    return [];
  }
  return bankTransfer.accounts.filter(
    (a) => a && a.isActive !== false && a.bankName && a.accountNumber && a.accountHolder
  );
}

/**
 * Mengambil rekening default aktif (atau rekening aktif pertama) untuk Toko/Outlet.
 */
export function getDefaultBankAccount(
  bankTransfer?: BankTransferConfig | null
): BankAccountItem | null {
  const active = getActiveBankAccounts(bankTransfer);
  if (active.length === 0) return null;
  return active.find((a) => a.isDefault) || active[0];
}

/**
 * Mengambil konfigurasi BankTransfer dari objek Outlet.
 */
export function getOutletBankTransferConfig(outlet?: Outlet | null): BankTransferConfig | null {
  return outlet?.paymentConfig?.bankTransfer || null;
}

/**
 * Membangun snapshot rekening transfer yang immutable untuk disimpan pada transaksi.
 */
export function toBankAccountSnapshot(acc?: BankAccountItem | null): BankAccountSnapshot | null {
  if (!acc) return null;
  return {
    bankName: acc.bankName,
    accountNumber: acc.accountNumber,
    accountHolder: acc.accountHolder,
    ...(acc.notes ? { notes: acc.notes } : {}),
  };
}

/**
 * Memformat kode metode pembayaran secara akurat & eksplisit (Rule 14: Anti-Falsifikasi QRIS).
 */
export function formatPaymentMethodLabel(
  method?: string | null,
  paymentStatus?: string | null
): string {
  if (paymentStatus === 'UNPAID' && !method) {
    return 'Belum Bayar';
  }
  const m = String(method || '').trim().toUpperCase();
  switch (m) {
    case 'CASH':
    case 'TUNAI':
      return 'Tunai';
    case 'QRIS':
      return 'QRIS';
    case 'BANK_TRANSFER':
    case 'TRANSFER':
      return 'Transfer Bank';
    case 'CUSTOMER_DEPOSIT':
      return 'Saldo Deposit';
    case 'LAUNDRY_QUOTA':
      return 'Kuota Kg';
    case 'CUSTOMER_DEBT':
    case 'DEBT':
      return 'Kasbon / Piutang';
    case 'DEBIT_CARD':
    case 'DEBIT':
      return 'Kartu Debit';
    case 'CREDIT_CARD':
    case 'CREDIT':
      return 'Kartu Kredit';
    case 'EWALLET':
      return 'E-Wallet';
    case 'SPLIT':
      return 'Split Payment';
    case 'UNPAID':
      return 'Belum Bayar';
    default:
      return m || 'Lainnya';
  }
}
