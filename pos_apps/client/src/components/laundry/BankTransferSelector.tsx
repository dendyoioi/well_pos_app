import React, { useEffect, useMemo, useState } from 'react';
import { Landmark, Copy, Check, ChevronDown, AlertTriangle, FileText } from 'lucide-react';
import type { BankAccountItem, BankTransferConfig } from '../../types/outlet';
import {
  getActiveBankAccounts,
  toBankAccountSnapshot,
  type BankAccountSnapshot,
} from '../../utils/paymentMethod';

interface BankTransferSelectorProps {
  bankTransferConfig?: BankTransferConfig | null;
  selectedAccountId: string;
  onSelectAccount: (accountId: string, snapshot: BankAccountSnapshot | null) => void;
  referenceNumber: string;
  onChangeReferenceNumber: (val: string) => void;
  compact?: boolean;
}

export const BankTransferSelector: React.FC<BankTransferSelectorProps> = ({
  bankTransferConfig,
  selectedAccountId,
  onSelectAccount,
  referenceNumber,
  onChangeReferenceNumber,
  compact = false,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const isEnabled = bankTransferConfig?.isActive === true;
  const requireRef = bankTransferConfig?.requireReferenceNumber === true;
  const activeAccounts: BankAccountItem[] = useMemo(
    () => getActiveBankAccounts(bankTransferConfig),
    [bankTransferConfig]
  );

  // Pilih rekening default/pertama otomatis bila pilihan belum terisi atau sudah tidak aktif
  useEffect(() => {
    if (activeAccounts.length === 0) {
      if (selectedAccountId) {
        onSelectAccount('', null);
      }
      return;
    }
    const stillValid = activeAccounts.find((a) => a.id === selectedAccountId);
    if (!stillValid) {
      const def = activeAccounts.find((a) => a.isDefault) || activeAccounts[0];
      onSelectAccount(def.id, toBankAccountSnapshot(def));
    }
  }, [activeAccounts, selectedAccountId]);

  const currentAccount = useMemo(
    () => activeAccounts.find((a) => a.id === selectedAccountId) || activeAccounts[0] || null,
    [activeAccounts, selectedAccountId]
  );

  const handleCopyAccountNumber = async (acc: BankAccountItem) => {
    try {
      await navigator.clipboard.writeText(acc.accountNumber);
      setCopiedId(acc.id);
      setTimeout(() => setCopiedId((prev) => (prev === acc.id ? null : prev)), 2000);
    } catch {
      // Fallback tidak memblokir kasir
    }
  };

  if (!isEnabled || activeAccounts.length === 0) {
    return (
      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
        <div className="flex items-start gap-2 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="min-w-0 leading-snug">
            <p className="font-bold">
              {!bankTransferConfig?.isActive
                ? 'Metode Transfer Bank belum diaktifkan'
                : 'Belum ada rekening bank aktif pada Toko/Outlet ini'}
            </p>
            <p className="text-[11px] text-amber-800 mt-0.5">
              Atur daftar rekening tujuan di menu <strong>Pengaturan › Pembayaran › Transfer Bank</strong> agar kasir dapat memilih rekening tujuan. Anda tetap dapat mencatat nomor referensi transfer secara manual di bawah.
            </p>
          </div>
        </div>
        <div>
          <label className="text-[11px] font-bold text-slate-700 block mb-1">
            Nomor Referensi / Catatan Transfer {requireRef ? <span className="text-rose-600">*</span> : '(Opsional)'}
          </label>
          <input
            type="text"
            value={referenceNumber}
            onChange={(e) => onChangeReferenceNumber(e.target.value)}
            placeholder="Contoh: TRF-BCA-1912 / Berita Transfer"
            className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-900"
          />
        </div>
      </div>
    );
  }

  return (
    <div className={`${compact ? 'p-3 space-y-2.5' : 'p-3.5 space-y-3'} rounded-xl bg-sky-50/70 border border-sky-200`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-black uppercase tracking-wider text-blue-950 flex items-center gap-1.5">
          <Landmark className="w-3.5 h-3.5 text-blue-900 shrink-0" />
          <span>Rekening Tujuan Transfer Bank</span>
        </span>
        {activeAccounts.length > 1 && (
          <span className="text-[10px] font-bold text-blue-900 bg-blue-100 px-2 py-0.5 rounded-full">
            {activeAccounts.length} Rekening Aktif
          </span>
        )}
      </div>

      {/* Pilihan Rekening (custom select wrapper dengan ChevronDown per Rule 17) */}
      {activeAccounts.length > 1 && (
        <div className="relative">
          <select
            value={currentAccount?.id || ''}
            onChange={(e) => {
              const found = activeAccounts.find((a) => a.id === e.target.value) || null;
              onSelectAccount(found?.id || '', toBankAccountSnapshot(found));
            }}
            className="w-full h-10 pl-3 pr-10 rounded-xl border border-sky-200 bg-white text-xs font-bold text-slate-900 appearance-none focus:outline-none focus:border-blue-900 cursor-pointer"
          >
            {activeAccounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.bankName} — {acc.accountNumber} ({acc.accountHolder})
                {acc.isDefault ? ' ★ Utama' : ''}
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
        </div>
      )}

      {/* Kartu Info Rekening Terpilih + Tombol Salin */}
      {currentAccount && (
        <div className="p-2.5 sm:p-3 bg-white rounded-xl border border-sky-200/80 shadow-2xs space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-black text-blue-950">{currentAccount.bankName}</span>
                {currentAccount.isDefault && (
                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-blue-50 text-blue-900 border border-blue-200">
                    Utama
                  </span>
                )}
              </div>
              <div className="text-sm font-black font-mono text-slate-900 tracking-wide mt-0.5 break-all">
                {currentAccount.accountNumber}
              </div>
              <div className="text-[11px] font-semibold text-slate-600 truncate">
                a.n. {currentAccount.accountHolder}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleCopyAccountNumber(currentAccount)}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border transition-colors cursor-pointer shrink-0 ${
                copiedId === currentAccount.id
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-900 hover:border-blue-200'
              }`}
            >
              {copiedId === currentAccount.id ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin</span>
                </>
              )}
            </button>
          </div>
          {currentAccount.notes && (
            <p className="text-[10px] text-slate-500 bg-slate-50 px-2 py-1 rounded-lg border border-slate-100">
              Catatan: {currentAccount.notes}
            </p>
          )}
        </div>
      )}

      {/* Input Nomor Referensi Transfer */}
      <div>
        <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1 mb-1">
          <FileText className="w-3 h-3 text-blue-900" />
          <span>Nomor Referensi / Bukti Transfer</span>
          {requireRef ? (
            <span className="text-rose-600 font-black">* Wajib</span>
          ) : (
            <span className="text-slate-400 font-medium">(Opsional)</span>
          )}
        </label>
        <input
          type="text"
          value={referenceNumber}
          onChange={(e) => onChangeReferenceNumber(e.target.value)}
          placeholder="Contoh: TRF-00123 / Nama Pengirim / 4 digit ref"
          className={`w-full h-9 px-3 rounded-xl border bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-900 ${
            requireRef && !referenceNumber.trim() ? 'border-amber-300' : 'border-sky-200'
          }`}
        />
      </div>
    </div>
  );
};
