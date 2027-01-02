import React, { useEffect, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  RotateCcw,
  ChevronDown,
  Layers,
  AlertTriangle,
  ShieldAlert,
  Check,
  X,
  Info,
  Loader2,
} from 'lucide-react';
import { api } from '../../services/api';
import type {
  LaundrySortingConfig,
  LaundrySortingDefectOption,
  LaundrySortingDefectTone,
  LaundrySortingGroup,
  LaundrySortingItem,
  LaundrySortingUnit,
} from '../../types/laundry';
import {
  DEFAULT_LAUNDRY_SORTING_CONFIG,
  LAUNDRY_SORTING_DEFECT_TONES,
  LAUNDRY_SORTING_UNITS,
  getDefectBadgeClasses,
  normalizeSortingConfig,
} from '../../utils/laundrySorting';
import { useDialog } from '../../context/DialogContext';
import { FloatingToast } from '../ui';

const GROUP_ICON_PRESETS = ['👕', '👖', '🩲', '🧕', '🧥', '🛏️', '📦', '👟', '🧺', '✨'];
const MATERIAL_SUGGESTIONS = ['Katun', 'Sutra / Delicate', 'Jeans / Tebal', 'Wol', 'Sifon / Voal', 'Dakron'];

interface LaundrySortingConfigTabProps {
  canManage?: boolean;
}

export const LaundrySortingConfigTab: React.FC<LaundrySortingConfigTabProps> = ({
  canManage = true,
}) => {
  const dialog = useDialog();
  const [config, setConfig] = useState<LaundrySortingConfig>(() =>
    normalizeSortingConfig(DEFAULT_LAUNDRY_SORTING_CONFIG)
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Inline Group Form (Tambah / Edit)
  const [showGroupForm, setShowGroupForm] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState('');
  const [groupIcon, setGroupIcon] = useState('👕');
  const [groupActive, setGroupActive] = useState(true);

  // Inline Item Form (per Group)
  const [itemFormGroupId, setItemFormGroupId] = useState<string | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemUnit, setItemUnit] = useState<LaundrySortingUnit>('Pcs');
  const [itemIcon, setItemIcon] = useState('👕');
  const [itemMaterialTag, setItemMaterialTag] = useState('');
  const [itemSensitive, setItemSensitive] = useState(false);
  const [itemActive, setItemActive] = useState(true);

  // Inline Defect Option Form
  const [showDefectForm, setShowDefectForm] = useState(false);
  const [editingDefectKey, setEditingDefectKey] = useState<string | null>(null);
  const [defectLabel, setDefectLabel] = useState('');
  const [defectTone, setDefectTone] = useState<LaundrySortingDefectTone>('amber');
  const [defectActive, setDefectActive] = useState(true);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    api
      .getLaundrySortingConfig()
      .then((res) => {
        if (!mounted) return;
        if (res.status === 'success' && res.data) {
          setConfig(normalizeSortingConfig(res.data));
          setHasUnsavedChanges(false);
        }
      })
      .catch(() => {
        if (!mounted) return;
        setToast({
          message: 'Gagal memuat master sortir dari server, menampilkan preset bawaan',
          type: 'error',
        });
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const updateConfigDraft = (updater: (prev: LaundrySortingConfig) => LaundrySortingConfig) => {
    setConfig((prev) => updater(prev));
    setHasUnsavedChanges(true);
  };

  const handleSaveAll = async () => {
    if (!canManage) return;
    if (config.groups.length === 0) {
      setToast({ message: 'Minimal harus ada 1 grup item sortir', type: 'error' });
      return;
    }
    try {
      setSaving(true);
      const res = await api.updateLaundrySortingConfig(config);
      if (res.status === 'success' && res.data) {
        setConfig(normalizeSortingConfig(res.data));
        setHasUnsavedChanges(false);
        setToast({
          message: 'Master item, grup, dan kendala QC sortir berhasil disimpan untuk seluruh Toko/Outlet',
          type: 'success',
        });
      } else {
        setToast({ message: res.message || 'Gagal menyimpan master sortir', type: 'error' });
      }
    } catch (err: any) {
      setToast({ message: err?.message || 'Terjadi kesalahan jaringan saat menyimpan', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleResetToDefault = async () => {
    if (!canManage) return;
    const confirmed = await dialog.confirm({
      title: 'Pulihkan Default Preset Sortir?',
      message:
        'Seluruh grup, item, satuan, dan daftar kendala QC akan dikembalikan ke preset bawaan Well POS. Anda tetap perlu klik Simpan untuk menerapkannya ke seluruh Toko/Outlet.',
      confirmText: 'Ya, Pulihkan Preset',
      cancelText: 'Batal',
      variant: 'warning',
    });
    if (!confirmed) return;

    setConfig(normalizeSortingConfig(DEFAULT_LAUNDRY_SORTING_CONFIG));
    setHasUnsavedChanges(true);
    setShowGroupForm(false);
    setItemFormGroupId(null);
    setShowDefectForm(false);
    setToast({ message: 'Preset bawaan dimuat ke draft. Klik Simpan Konfigurasi untuk menyimpan.', type: 'success' });
  };

  // --- Handlers Grup ---
  const openAddGroupForm = () => {
    setEditingGroupId(null);
    setGroupName('');
    setGroupIcon('👕');
    setGroupActive(true);
    setShowGroupForm(true);
  };

  const openEditGroupForm = (g: LaundrySortingGroup) => {
    setEditingGroupId(g.id);
    setGroupName(g.name);
    setGroupIcon(g.icon || '📦');
    setGroupActive(g.isActive);
    setShowGroupForm(true);
  };

  const handleSubmitGroupForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = groupName.trim();
    if (!trimmed) {
      setToast({ message: 'Nama grup sortir wajib diisi', type: 'error' });
      return;
    }

    updateConfigDraft((prev) => {
      if (editingGroupId) {
        return {
          ...prev,
          groups: prev.groups.map((g) =>
            g.id === editingGroupId
              ? { ...g, name: trimmed, icon: groupIcon.trim() || undefined, isActive: groupActive }
              : g
          ),
        };
      }
      const newGroup: LaundrySortingGroup = {
        id: `grp-${Date.now()}`,
        name: trimmed,
        icon: groupIcon.trim() || undefined,
        sortOrder: prev.groups.length + 1,
        isActive: groupActive,
        items: [],
      };
      return {
        ...prev,
        groups: [...prev.groups, newGroup],
      };
    });

    setShowGroupForm(false);
    setEditingGroupId(null);
  };

  const handleMoveGroup = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= config.groups.length) return;
    updateConfigDraft((prev) => {
      const next = [...prev.groups];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return {
        ...prev,
        groups: next.map((g, idx) => ({ ...g, sortOrder: idx + 1 })),
      };
    });
  };

  const handleDeleteGroup = async (group: LaundrySortingGroup) => {
    if (config.groups.length <= 1) {
      setToast({ message: 'Minimal 1 grup sortir harus dipertahankan', type: 'error' });
      return;
    }
    const ok = await dialog.confirm({
      title: `Hapus Grup "${group.name}"?`,
      message: `Grup ini berisi ${group.items.length} item. Riwayat nota sortir yang sudah tersimpan tidak terpengaruh.`,
      confirmText: 'Hapus Grup',
      cancelText: 'Batal',
      variant: 'danger',
    });
    if (!ok) return;

    updateConfigDraft((prev) => ({
      ...prev,
      groups: prev.groups
        .filter((g) => g.id !== group.id)
        .map((g, idx) => ({ ...g, sortOrder: idx + 1 })),
    }));
  };

  // --- Handlers Item ---
  const openAddItemForm = (groupId: string, defaultIcon?: string) => {
    setItemFormGroupId(groupId);
    setEditingItemId(null);
    setItemName('');
    setItemUnit('Pcs');
    setItemIcon(defaultIcon || '👕');
    setItemMaterialTag('');
    setItemSensitive(false);
    setItemActive(true);
  };

  const openEditItemForm = (groupId: string, item: LaundrySortingItem) => {
    setItemFormGroupId(groupId);
    setEditingItemId(item.id);
    setItemName(item.name);
    setItemUnit(item.unit);
    setItemIcon(item.icon || '');
    setItemMaterialTag(item.materialTag || '');
    setItemSensitive(Boolean(item.isSensitive));
    setItemActive(item.isActive);
  };

  const handleSubmitItemForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemFormGroupId) return;
    const trimmed = itemName.trim();
    if (!trimmed) {
      setToast({ message: 'Nama item sortir wajib diisi', type: 'error' });
      return;
    }

    updateConfigDraft((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => {
        if (g.id !== itemFormGroupId) return g;
        if (editingItemId) {
          return {
            ...g,
            items: g.items.map((it) =>
              it.id === editingItemId
                ? {
                    ...it,
                    name: trimmed,
                    unit: itemUnit,
                    icon: itemIcon.trim() || undefined,
                    materialTag: itemMaterialTag.trim() || undefined,
                    isSensitive: itemSensitive,
                    isActive: itemActive,
                  }
                : it
            ),
          };
        }
        const newItem: LaundrySortingItem = {
          id: `item-${Date.now()}`,
          name: trimmed,
          unit: itemUnit,
          icon: itemIcon.trim() || undefined,
          materialTag: itemMaterialTag.trim() || undefined,
          isSensitive: itemSensitive,
          sortOrder: g.items.length + 1,
          isActive: itemActive,
        };
        return {
          ...g,
          items: [...g.items, newItem],
        };
      }),
    }));

    setItemFormGroupId(null);
    setEditingItemId(null);
  };

  const handleMoveItem = (groupId: string, index: number, delta: -1 | 1) => {
    updateConfigDraft((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => {
        if (g.id !== groupId) return g;
        const target = index + delta;
        if (target < 0 || target >= g.items.length) return g;
        const nextItems = [...g.items];
        const [moved] = nextItems.splice(index, 1);
        nextItems.splice(target, 0, moved);
        return {
          ...g,
          items: nextItems.map((it, idx) => ({ ...it, sortOrder: idx + 1 })),
        };
      }),
    }));
  };

  const handleDeleteItem = (groupId: string, itemId: string) => {
    updateConfigDraft((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => {
        if (g.id !== groupId) return g;
        return {
          ...g,
          items: g.items
            .filter((it) => it.id !== itemId)
            .map((it, idx) => ({ ...it, sortOrder: idx + 1 })),
        };
      }),
    }));
  };

  // --- Handlers Defect Options ---
  const openAddDefectForm = () => {
    setEditingDefectKey(null);
    setDefectLabel('');
    setDefectTone('amber');
    setDefectActive(true);
    setShowDefectForm(true);
  };

  const openEditDefectForm = (opt: LaundrySortingDefectOption) => {
    setEditingDefectKey(opt.key);
    setDefectLabel(opt.label);
    setDefectTone(opt.tone);
    setDefectActive(opt.isActive);
    setShowDefectForm(true);
  };

  const handleSubmitDefectForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = defectLabel.trim();
    if (!trimmed) {
      setToast({ message: 'Label kendala fisik QC wajib diisi', type: 'error' });
      return;
    }

    updateConfigDraft((prev) => {
      if (editingDefectKey) {
        return {
          ...prev,
          defectOptions: prev.defectOptions.map((d) =>
            d.key === editingDefectKey
              ? { ...d, label: trimmed, tone: defectTone, isActive: defectActive }
              : d
          ),
        };
      }
      const keyBase = trimmed
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 28) || 'KENDALA';
      let key = keyBase;
      if (prev.defectOptions.some((d) => d.key === key)) {
        key = `${keyBase}_${Date.now().toString().slice(-4)}`;
      }
      return {
        ...prev,
        defectOptions: [
          ...prev.defectOptions,
          { key, label: trimmed, tone: defectTone, isActive: defectActive },
        ],
      };
    });

    setShowDefectForm(false);
    setEditingDefectKey(null);
  };

  if (loading) {
    return (
      <div className="p-10 bg-white rounded-3xl border border-slate-200 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-blue-900" />
        <span>Memuat Master Item &amp; Grup Sortir...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Info Banner Snapshot & Tenant-Wide Scope */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-blue-900 text-white flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-black text-slate-900 text-sm sm:text-base">
                  Master Item, Grup, &amp; Kendala QC Sortir
                </h3>
                {hasUnsavedChanges && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                    Belum Disimpan
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Berlaku seragam untuk seluruh Toko/Outlet. Perubahan master hanya memengaruhi transaksi sortir baru dan tidak mengubah riwayat nota sortir yang sudah tersimpan.
              </p>
            </div>
          </div>

          {canManage && (
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResetToDefault}
                className="h-9 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Pulihkan Default Preset</span>
              </button>

              <button
                type="button"
                onClick={openAddGroupForm}
                className="h-9 px-3.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Grup</span>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={handleSaveAll}
                className="h-9 px-4 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="p-3 rounded-2xl bg-sky-50/70 border border-sky-200 text-[11.5px] text-blue-950 flex items-start gap-2">
          <Info className="w-4 h-4 text-blue-900 shrink-0 mt-0.5" />
          <span>
            Satuan tiap item (<span className="font-bold">Pcs, Pasang, Set, Lembar, Meter, m2</span>) disimpan sebagai snapshot pada nota sortir agar rekap hitungan di workshop, slip thermal, dan halaman tracking pelanggan tidak pernah mencampur satuan yang berbeda.
          </span>
        </div>
      </div>

      {/* Form Tambah / Edit Grup Sortir (Inline, Zero Stacked Modals) */}
      {showGroupForm && canManage && (
        <form
          onSubmit={handleSubmitGroupForm}
          className="p-4 sm:p-5 rounded-3xl bg-blue-50/60 border border-blue-200 space-y-3 animate-fadeIn"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-black text-blue-950 text-xs sm:text-sm">
              {editingGroupId ? 'Edit Grup Sortir' : 'Tambah Grup Sortir Baru'}
            </h4>
            <button
              type="button"
              onClick={() => setShowGroupForm(false)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Nama Grup Sortir <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Contoh: Pakaian Anak, Linen Hotel, Perlengkapan Bayi"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Ikon (Opsional)</label>
              <div className="flex items-center gap-1.5 flex-wrap">
                <input
                  type="text"
                  value={groupIcon}
                  onChange={(e) => setGroupIcon(e.target.value)}
                  maxLength={4}
                  className="w-14 h-10 text-center rounded-xl border border-slate-300 bg-white text-sm font-bold"
                />
                <div className="flex flex-wrap gap-1">
                  {GROUP_ICON_PRESETS.slice(0, 5).map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setGroupIcon(ic)}
                      className={`w-8 h-8 rounded-lg border text-sm flex items-center justify-center cursor-pointer ${
                        groupIcon === ic ? 'bg-blue-900 border-blue-900 text-white' : 'bg-white border-slate-200'
                      }`}
                    >
                      {ic}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={groupActive}
                onChange={(e) => setGroupActive(e.target.checked)}
                className="w-4 h-4 text-blue-900 rounded"
              />
              <span>Grup Aktif (Tampil di Modal Sortir)</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowGroupForm(false)}
                className="h-9 px-4 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{editingGroupId ? 'Simpan Grup' : 'Tambahkan Grup'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Daftar Grup & Item Sortir */}
      <div className="space-y-4">
        {config.groups.map((group, gIdx) => (
          <div
            key={group.id}
            className={`rounded-3xl border bg-white shadow-xs overflow-hidden transition-all ${
              group.isActive ? 'border-slate-200' : 'border-slate-200 bg-slate-50/70 opacity-80'
            }`}
          >
            {/* Header Grup */}
            <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-xl shrink-0">{group.icon || '📦'}</span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-black text-slate-900 text-sm truncate">{group.name}</h4>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700">
                      {group.items.length} Item
                    </span>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                        group.isActive
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {group.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                </div>
              </div>

              {canManage && (
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={gIdx === 0}
                    onClick={() => handleMoveGroup(gIdx, -1)}
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center text-slate-600 cursor-pointer"
                    title="Naikkan urutan grup"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={gIdx === config.groups.length - 1}
                    onClick={() => handleMoveGroup(gIdx, 1)}
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center text-slate-600 cursor-pointer"
                    title="Turunkan urutan grup"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditGroupForm(group)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateConfigDraft((prev) => ({
                        ...prev,
                        groups: prev.groups.map((gr) =>
                          gr.id === group.id ? { ...gr, isActive: !gr.isActive } : gr
                        ),
                      }))
                    }
                    className={`h-8 px-2.5 rounded-lg border text-xs font-bold cursor-pointer ${
                      group.isActive
                        ? 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    {group.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteGroup(group)}
                    className="w-8 h-8 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 flex items-center justify-center cursor-pointer"
                    title="Hapus grup"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddItemForm(group.id, group.icon)}
                    className="h-8 px-3 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Item</span>
                  </button>
                </div>
              )}
            </div>

            {/* Inline Add/Edit Item Form di dalam Grup */}
            {itemFormGroupId === group.id && canManage && (
              <form
                onSubmit={handleSubmitItemForm}
                className="p-4 bg-sky-50/70 border-b border-sky-200 space-y-3 animate-fadeIn"
              >
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-black text-blue-950">
                    {editingItemId ? `Edit Item di Grup "${group.name}"` : `Tambah Item Baru ke "${group.name}"`}
                  </h5>
                  <button
                    type="button"
                    onClick={() => setItemFormGroupId(null)}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Nama Item <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      placeholder="Contoh: Kebaya Brokat, Sepatu Kanvas"
                      className="w-full h-9 px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-900"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Satuan <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={itemUnit}
                        onChange={(e) => setItemUnit(e.target.value as LaundrySortingUnit)}
                        className="w-full h-9 pl-3 pr-10 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 appearance-none focus:outline-none focus:border-blue-900 cursor-pointer"
                      >
                        {LAUNDRY_SORTING_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Tag Bahan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={itemMaterialTag}
                      onChange={(e) => setItemMaterialTag(e.target.value)}
                      placeholder="Mis. Sutra / Wol"
                      list="sorting-material-tags"
                      className="w-full h-9 px-3 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-900"
                    />
                    <datalist id="sorting-material-tags">
                      {MATERIAL_SUGGESTIONS.map((m) => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                  </div>

                  <div className="sm:col-span-1">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Ikon</label>
                    <input
                      type="text"
                      value={itemIcon}
                      onChange={(e) => setItemIcon(e.target.value)}
                      maxLength={4}
                      className="w-full h-9 text-center rounded-xl border border-slate-300 bg-white text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-xs font-bold text-purple-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={itemSensitive}
                        onChange={(e) => setItemSensitive(e.target.checked)}
                        className="w-4 h-4 text-purple-700 rounded"
                      />
                      <span>Sensitif / Risiko Luntur</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={itemActive}
                        onChange={(e) => setItemActive(e.target.checked)}
                        className="w-4 h-4 text-blue-900 rounded"
                      />
                      <span>Item Aktif</span>
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setItemFormGroupId(null)}
                      className="h-8 px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="h-8 px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{editingItemId ? 'Simpan Item' : 'Tambahkan Item'}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Daftar Item dalam Grup */}
            <div className="p-3 sm:p-4">
              {group.items.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  Belum ada item di grup ini. Klik <strong>Tambah Item</strong> untuk menambahkan.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {group.items.map((item, iIdx) => (
                    <div
                      key={item.id}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 ${
                        item.isActive
                          ? 'bg-white border-slate-200'
                          : 'bg-slate-50 border-slate-200 opacity-65'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span className="text-base shrink-0 mt-0.5">{item.icon || group.icon || '📦'}</span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-xs text-slate-900 break-words">
                              {item.name}
                            </span>
                            <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-blue-50 text-blue-900 border border-blue-200 shrink-0">
                              {item.unit}
                            </span>
                            {!item.isActive && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                                Nonaktif
                              </span>
                            )}
                          </div>
                          {(item.materialTag || item.isSensitive) && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {item.materialTag && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                  {item.materialTag}
                                </span>
                              )}
                              {item.isSensitive && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-200 inline-flex items-center gap-1">
                                  <ShieldAlert className="w-2.5 h-2.5" />
                                  <span>Sensitif / Risiko Luntur</span>
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={iIdx === 0}
                            onClick={() => handleMoveItem(group.id, iIdx, -1)}
                            className="w-7 h-7 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center text-slate-600 cursor-pointer"
                            title="Naik"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={iIdx === group.items.length - 1}
                            onClick={() => handleMoveItem(group.id, iIdx, 1)}
                            className="w-7 h-7 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center text-slate-600 cursor-pointer"
                            title="Turun"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditItemForm(group.id, item)}
                            className="w-7 h-7 rounded-lg border border-slate-200 hover:bg-blue-50 text-slate-600 hover:text-blue-900 flex items-center justify-center cursor-pointer"
                            title="Edit item"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateConfigDraft((prev) => ({
                                ...prev,
                                groups: prev.groups.map((gr) =>
                                  gr.id !== group.id
                                    ? gr
                                    : {
                                        ...gr,
                                        items: gr.items.map((it) =>
                                          it.id === item.id ? { ...it, isActive: !it.isActive } : it
                                        ),
                                      }
                                ),
                              }))
                            }
                            className={`px-2 h-7 rounded-lg border text-[10px] font-bold cursor-pointer ${
                              item.isActive
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-slate-200 bg-slate-100 text-slate-600'
                            }`}
                          >
                            {item.isActive ? 'Aktif' : 'Off'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(group.id, item.id)}
                            className="w-7 h-7 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 flex items-center justify-center cursor-pointer"
                            title="Hapus item"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Section B: Kelola Opsi Kendala Fisik (QC) */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="font-black text-slate-900 text-sm flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Opsi Kendala Fisik (Quality Control)</span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Chip pilihan kendala yang muncul pada formulir Sortir &amp; QC dan tercetak di slip sortir thermal.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={openAddDefectForm}
              className="h-9 px-3.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Opsi Kendala</span>
            </button>
          )}
        </div>

        {showDefectForm && canManage && (
          <form
            onSubmit={handleSubmitDefectForm}
            className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3 animate-fadeIn"
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-7">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Label Kendala QC <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={defectLabel}
                  onChange={(e) => setDefectLabel(e.target.value)}
                  placeholder="Contoh: Payet / Manik Longgar, Resleting Macet"
                  className="w-full h-9 px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-900"
                />
              </div>

              <div className="sm:col-span-5">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Warna Badge</label>
                <div className="relative">
                  <select
                    value={defectTone}
                    onChange={(e) => setDefectTone(e.target.value as LaundrySortingDefectTone)}
                    className="w-full h-9 pl-3 pr-10 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 appearance-none focus:outline-none focus:border-blue-900 cursor-pointer"
                  >
                    {LAUNDRY_SORTING_DEFECT_TONES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={defectActive}
                  onChange={(e) => setDefectActive(e.target.checked)}
                  className="w-4 h-4 text-blue-900 rounded"
                />
                <span>Opsi Aktif</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowDefectForm(false)}
                  className="h-8 px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-8 px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{editingDefectKey ? 'Simpan Opsi' : 'Tambahkan'}</span>
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {config.defectOptions.map((opt) => (
            <div
              key={opt.key}
              className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                opt.isActive ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50 opacity-65'
              }`}
            >
              <div className="min-w-0 flex-1 flex items-center gap-2 flex-wrap">
                <span
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border ${getDefectBadgeClasses(opt.tone)}`}
                >
                  {opt.label}
                </span>
                {!opt.isActive && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                    Nonaktif
                  </span>
                )}
              </div>

              {canManage && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditDefectForm(opt)}
                    className="w-7 h-7 rounded-lg border border-slate-200 hover:bg-blue-50 text-slate-600 hover:text-blue-900 flex items-center justify-center cursor-pointer"
                    title="Edit kendala"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateConfigDraft((prev) => ({
                        ...prev,
                        defectOptions: prev.defectOptions.map((d) =>
                          d.key === opt.key ? { ...d, isActive: !d.isActive } : d
                        ),
                      }))
                    }
                    className={`px-2 h-7 rounded-lg border text-[10px] font-bold cursor-pointer ${
                      opt.isActive
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-100 text-slate-600'
                    }`}
                  >
                    {opt.isActive ? 'Aktif' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateConfigDraft((prev) => ({
                        ...prev,
                        defectOptions: prev.defectOptions.filter((d) => d.key !== opt.key),
                      }))
                    }
                    className="w-7 h-7 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 flex items-center justify-center cursor-pointer"
                    title="Hapus kendala"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <FloatingToast toast={toast} onClose={() => setToast(null)} durationMs={4000} />
    </div>
  );
};
