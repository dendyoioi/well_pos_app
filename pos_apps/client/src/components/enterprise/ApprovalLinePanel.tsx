import React, { useState, useEffect, useCallback } from 'react';
import {
  GitBranch,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  ChevronDown,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { api, enterpriseCore4Api } from '../../services/api';
import { CurrencyInput } from '../ui';
import { useDialog } from '../../context/DialogContext';
import { formatRupiah } from '../../utils/currency';
import type { ApprovalFlowRule } from '../../types/enterprise_core4';

interface StaffOption {
  id: string;
  name: string;
  role: string;
  userCode?: string;
}

const ROLE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'SUPERVISOR', label: 'Supervisor' },
  { value: 'ADMIN', label: 'Admin' },
  { value: 'OWNER', label: 'Owner (Pemilik Usaha)' },
  { value: 'WAREHOUSE', label: 'Staf / Kepala Gudang' },
];

export const ApprovalLinePanel: React.FC = () => {
  const dialog = useDialog();
  const [rules, setRules] = useState<ApprovalFlowRule[]>([]);
  const [staffList, setStaffList] = useState<StaffOption[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rulesRes, usersRes] = await Promise.all([
        enterpriseCore4Api.getApprovalFlowRules('PURCHASE_REQUEST'),
        api.getUsers(),
      ]);

      if (rulesRes.status === 'success' && Array.isArray(rulesRes.data)) {
        setRules(
          rulesRes.data.map((r: any, idx: number) => ({
            ...r,
            stepOrder: idx + 1,
            minAmount: Number(r.minAmount || 0),
            approverRole: r.approverRole || '',
            approverUserId: r.approverUserId || '',
            isActive: r.isActive !== false,
          }))
        );
      }

      if (usersRes.status === 'success' && Array.isArray(usersRes.data)) {
        setStaffList(
          usersRes.data.filter(
            (u: any) =>
              u.isActive !== false &&
              ['OWNER', 'ADMIN', 'SUPERVISOR', 'WAREHOUSE'].includes(u.role)
          )
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat konfigurasi Alur Persetujuan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleAddStep = () => {
    const nextOrder = rules.length + 1;
    setRules((prev) => [
      ...prev,
      {
        stepOrder: nextOrder,
        stepName:
          nextOrder === 1
            ? 'Review Supervisor'
            : nextOrder === 2
            ? 'Persetujuan Owner'
            : `Persetujuan Tahap ${nextOrder}`,
        approverRole: nextOrder === 1 ? 'SUPERVISOR' : 'OWNER',
        approverUserId: '',
        minAmount: nextOrder === 1 ? 0 : 2000000,
        isActive: true,
      },
    ]);
  };

  const handleRemoveStep = (idx: number) => {
    setRules((prev) =>
      prev.filter((_, i) => i !== idx).map((r, i) => ({ ...r, stepOrder: i + 1 }))
    );
  };

  const handleMoveStep = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= rules.length) return;
    setRules((prev) => {
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return next.map((r, i) => ({ ...r, stepOrder: i + 1 }));
    });
  };

  const handleUpdateRule = (idx: number, patch: Partial<ApprovalFlowRule>) => {
    setRules((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, ...patch } : r))
    );
  };

  const handleSave = async () => {
    setError(null);
    for (let i = 0; i < rules.length; i++) {
      const r = rules[i];
      if (!r.stepName.trim() || r.stepName.trim().length < 2) {
        setError(`Tahap ${i + 1}: Nama tahap minimal 2 karakter.`);
        return;
      }
      if (!r.approverRole && !r.approverUserId) {
        setError(`Tahap ${i + 1} (${r.stepName}): pilih minimal Peran Penyetuju atau User Spesifik.`);
        return;
      }
    }

    setSaving(true);
    try {
      const res = await enterpriseCore4Api.saveApprovalFlowRules({
        module: 'PURCHASE_REQUEST',
        rules: rules.map((r) => ({
          stepName: r.stepName.trim(),
          approverRole: r.approverRole ? String(r.approverRole) : null,
          approverUserId: r.approverUserId ? String(r.approverUserId) : null,
          minAmount: Number(r.minAmount || 0),
          isActive: r.isActive !== false,
        })),
      });

      if (res.status === 'success') {
        dialog.toast(res.message || 'Alur persetujuan berhasil disimpan!', 'success');
        await fetchData();
      } else {
        setError(res.message || 'Gagal menyimpan alur persetujuan.');
      }
    } catch (err: any) {
      setError(err?.message || 'Terjadi kesalahan saat menyimpan.');
    } finally {
      setSaving(false);
    }
  };

  const activeRules = rules.filter((r) => r.isActive);

  return (
    <div className="space-y-5">
      {/* Header & Save */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 text-blue-900 flex items-center justify-center shrink-0">
            <GitBranch className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              Pengaturan Alur Persetujuan (Approval Line)
            </h2>
            <p className="text-xs text-slate-500 font-medium mt-0.5 leading-relaxed">
              Atur tahapan persetujuan Purchase Request (PR) secara dinamis berdasarkan peran/user dan batas minimal nominal. Jika kosong, PR memakai persetujuan cepat 1 tahap.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 w-full md:w-auto">
          <button
            type="button"
            onClick={handleAddStep}
            className="flex-1 md:flex-none h-10 px-4 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Tambah Tahap</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading}
            className="flex-1 md:flex-none h-10 px-5 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white font-extrabold text-xs shadow-md shadow-blue-950/20 flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
          >
            {saving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4 shrink-0" />
                <span>Simpan Aturan</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Preview Alur */}
      <div className="bg-blue-50/60 border border-blue-200/70 rounded-2xl p-4 space-y-2">
        <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-blue-900">
          <ShieldCheck className="w-4 h-4" />
          <span>Pratinjau Alur Persetujuan PR Baru</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-800">
            Pengaju PR
          </span>
          {activeRules.length === 0 ? (
            <>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="px-3 py-1.5 rounded-xl bg-white border border-blue-200 font-bold text-blue-900">
                Persetujuan Cepat (1 Tahap: Owner / Supervisor)
              </span>
            </>
          ) : (
            activeRules.map((r, idx) => {
              const userMatch = staffList.find((u) => u.id === r.approverUserId);
              const roleLabel = ROLE_OPTIONS.find((o) => o.value === r.approverRole)?.label || r.approverRole || '-';
              return (
                <React.Fragment key={idx}>
                  <ArrowRight className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <div className="px-3 py-1.5 rounded-xl bg-white border border-blue-200 shadow-2xs">
                    <div className="font-extrabold text-blue-950">
                      Tahap {idx + 1}: {r.stepName || 'Tanpa Nama'}
                    </div>
                    <div className="text-[10px] text-slate-500 font-semibold">
                      {userMatch ? userMatch.name : roleLabel}
                      {Number(r.minAmount || 0) > 0 && ` • ≥ ${formatRupiah(Number(r.minAmount))}`}
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}
          <ArrowRight className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 font-bold text-emerald-800">
            Siap Konversi ke PO
          </span>
        </div>
        <p className="text-[11px] text-blue-900/80">
          Catatan: Perubahan aturan hanya berlaku untuk <strong>PR yang dibuat setelah disimpan</strong>. Riwayat PR lama tidak berubah. Pengaju non-Owner tetap tidak dapat menyetujui PR buatannya sendiri.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Rules Editor List */}
      {loading ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-xs text-slate-500">
          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-900" />
          Memuat aturan alur persetujuan...
        </div>
      ) : rules.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <GitBranch className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-sm font-black text-slate-900">Belum Ada Approval Line Bertingkat</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Saat ini seluruh Purchase Request memakai persetujuan cepat 1 tahap oleh peran yang memiliki izin <code className="font-mono text-blue-900">pr_approve</code>. Klik <strong>Tambah Tahap</strong> untuk membuat aturan berjenjang (mis. Supervisor lalu Owner).
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddStep}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Tahap Pertama</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {rules.map((rule, idx) => (
            <div
              key={idx}
              className={`bg-white rounded-2xl border p-4 sm:p-5 shadow-xs transition-all ${
                rule.isActive ? 'border-slate-200' : 'border-slate-200 bg-slate-50/70 opacity-75'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 mb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-xl bg-blue-900 text-white text-xs font-black flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-extrabold text-slate-900">
                    {rule.stepName || `Tahap ${idx + 1}`}
                  </span>
                  {rule.isActive ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      Aktif
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold">
                      Nonaktif
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 mr-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rule.isActive}
                      onChange={(e) => handleUpdateRule(idx, { isActive: e.target.checked })}
                      className="rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                    />
                    Aktif
                  </label>
                  <button
                    type="button"
                    onClick={() => handleMoveStep(idx, -1)}
                    disabled={idx === 0}
                    className="w-8 h-8 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                    title="Naikkan urutan"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveStep(idx, 1)}
                    disabled={idx === rules.length - 1}
                    className="w-8 h-8 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                    title="Turunkan urutan"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveStep(idx)}
                    className="w-8 h-8 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                    title="Hapus tahap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Nama Tahap <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={rule.stepName}
                    onChange={(e) => handleUpdateRule(idx, { stepName: e.target.value })}
                    placeholder="Misal: Review Supervisor"
                    className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/10 focus:border-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Peran Penyetuju
                  </label>
                  <div className="relative">
                    <select
                      value={rule.approverRole || ''}
                      onChange={(e) => handleUpdateRule(idx, { approverRole: e.target.value || null })}
                      className="w-full h-10 pl-3 pr-10 appearance-none bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/10 focus:border-blue-900 cursor-pointer"
                    >
                      <option value="">— Pilih Peran —</option>
                      {ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Atau User Spesifik (Opsional)
                  </label>
                  <div className="relative">
                    <select
                      value={rule.approverUserId || ''}
                      onChange={(e) => handleUpdateRule(idx, { approverUserId: e.target.value || null })}
                      className="w-full h-10 pl-3 pr-10 appearance-none bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/10 focus:border-blue-900 cursor-pointer"
                    >
                      <option value="">— Siapa saja sesuai peran —</option>
                      {staffList.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.role})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Berlaku Mulai Nominal (Rp)
                  </label>
                  <CurrencyInput
                    value={Number(rule.minAmount || 0)}
                    onChange={(val) => handleUpdateRule(idx, { minAmount: val })}
                    placeholder="0"
                    inputClassName="h-10 py-2 bg-slate-50 border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-blue-900 focus:ring-2 focus:ring-blue-900/10"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    0 = wajib untuk semua nilai PR
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
