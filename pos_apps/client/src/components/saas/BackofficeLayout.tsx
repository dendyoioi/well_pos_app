import React, { useState, useEffect, useRef } from 'react';
import {
  Store,
  ChevronDown,
  ChevronRight,
  Bell,
  LogOut,
  CreditCard,
  LayoutDashboard,
  Zap,
  UtensilsCrossed,
  QrCode,
  Boxes,
  Receipt,
  BarChart3,
  Tag,
  Users,
  Settings,
  Plus,
  Warehouse,
  Package,
  Menu,
  X,
  CheckCheck,
  Info,
  AlertTriangle,
  Wrench,
  Sparkles,
  ShieldAlert,
  BookOpen,
  ChefHat,
  Shirt,
  Archive,
  Waves,
  Clock,
  Truck,
  ArrowLeftRight,
  Layers,
  PanelLeftOpen,
  PanelLeftClose,
  ClipboardList,
  UserCog,
  TicketPercent,
  Percent,
  FileText,
  Printer,
  Award,
  Building2,
} from 'lucide-react';
import type { User } from '../../types/auth';
import type { Outlet } from '../../types/outlet';
import type { LaundryQueueOrder } from '../../types/laundry';
import type { BusinessItem } from '../../types/business';
import { api, type PlatformNotification, enterpriseCore4Api } from '../../services/api';
import { FloatingGuideWidget } from '../ui/FloatingGuideWidget';
import { PwaInstallButton } from '../PwaInstallBanner';
import { WellPosLogo } from '../ui/WellPosLogo';
import { resolveBusinessVertical } from '../../utils/businessType';
import { LaundryQuickDropoffModal } from '../laundry/LaundryQuickDropoffModal';
import { LaundryReceiptModal } from '../laundry/LaundryReceiptModal';
import { StaffAttendanceModal } from '../pos/StaffAttendanceModal';
import { QuotaAlertBanner } from './QuotaAlertBanner';

export const TAB_TO_GROUP_MAP: Record<string, string> = {
  // Operasional Laundry & Dry Clean
  laundry_services: 'laundry_ops',
  laundry_queue: 'laundry_ops',
  laundry_production: 'laundry_ops',
  laundry_racks: 'laundry_ops',
  laundry_transfers: 'laundry_ops',

  // Menu & Produk
  products: 'menu_produk',
  categories: 'menu_produk',
  modifiers: 'menu_produk',
  recipes: 'menu_produk',

  // Buku Menu QR
  qr_tables: 'buku_menu',
  qr_settings: 'buku_menu',
  qr_orders: 'buku_menu',
  qr_guest_menu: 'buku_menu',

  // Persediaan (Inventory)
  inventory: 'stok',
  warehouses: 'stok',
  stock_movements: 'stok',
  purchase_orders: 'stok',
  transfers: 'stok',
  suppliers: 'stok',

  // Laporan & Keuangan
  reports: 'laporan',
  shifts: 'laporan',
  product_analytics: 'laporan',

  // Promosi & Diskon
  promotions: 'promosi',

  // Pelanggan & Kasbon
  customers: 'pelanggan',

  // Manajemen Staf
  staff_users: 'staf',
  staff_roles: 'staf',
  users: 'staf',
  laundry_commissions: 'staf',

  // Pengaturan Resto & Outlet
  settings_receipt: 'pengaturan',
  settings_taxes: 'pengaturan',
  settings_payment: 'pengaturan',
  settings_channels: 'pengaturan',
  settings_loyalty: 'pengaturan',
  outlets: 'pengaturan',
};

interface BackofficeLayoutProps {
  user: User;
  outlets: Outlet[];
  activeOutlet: Outlet | null;
  onSelectOutlet: (outletId: string) => void;
  activeTab: any;
  onTabChange: (tab: any) => void;
  onOpenGuide?: (sectionId?: string) => void;
  onLogout: () => void;
  children: React.ReactNode;
  activeBusiness?: BusinessItem | null;
  onOpenOwnerPortal?: (tab?: 'businesses' | 'tokens' | 'invoices') => void;
}

export const BackofficeLayout: React.FC<BackofficeLayoutProps> = ({
  user,
  outlets,
  activeOutlet,
  onSelectOutlet,
  activeTab,
  onTabChange,
  onOpenGuide,
  onLogout,
  children,
  activeBusiness,
  onOpenOwnerPortal,
}) => {
  // Deteksi 3-Vertikal Bisnis Kanonikal ('FNB' | 'RETAIL' | 'LAUNDRY')
  const businessVertical = React.useMemo(
    () => resolveBusinessVertical(activeOutlet, user, activeBusiness),
    [activeBusiness, activeOutlet, user]
  );
  const isLaundryMode = businessVertical === 'LAUNDRY';
  const isRetailMode = businessVertical === 'RETAIL';
  const isFnbMode = businessVertical === 'FNB';

  // Hak Akses Panduan: Hanya Owner dan Supervisor yang dapat mengakses SOP / Panduan
  const canViewGuide = user && (user.role === 'OWNER' || user.role === 'ADMIN' || user.role === 'SUPERVISOR');

  // Induk grup accordion dari halaman aktif saat ini
  const activeParentGroup = TAB_TO_GROUP_MAP[activeTab];

  // Accordion state for sidebar groups
  // Menjamin menu grup dari halaman aktif selalu terbuka secara default
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initialGroup = TAB_TO_GROUP_MAP[activeTab];
    return {
      laundry_ops: initialGroup === 'laundry_ops' || isLaundryMode,
      menu_produk: initialGroup === 'menu_produk' || (!initialGroup && !isLaundryMode),
      buku_menu: initialGroup === 'buku_menu',
      stok: initialGroup === 'stok',
      laporan: initialGroup === 'laporan',
      promosi: initialGroup === 'promosi',
      pelanggan: initialGroup === 'pelanggan',
      staf: initialGroup === 'staf',
      pengaturan: initialGroup === 'pengaturan',
      ...(initialGroup ? { [initialGroup]: true } : {}),
    };
  });

  // Sinkronisasi otomatis: Saat user berpindah halaman/tab, buka grup accordion terkait
  useEffect(() => {
    const currentGroup = TAB_TO_GROUP_MAP[activeTab];
    if (currentGroup) {
      setOpenGroups((prev) => {
        if (prev[currentGroup]) return prev;
        return { ...prev, [currentGroup]: true };
      });
    }
  }, [activeTab]);

  const [storeDropdownOpen, setStoreDropdownOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [tabletDrawerOpen, setTabletDrawerOpen] = useState(false);

  // Action Queue Badge untuk Persediaan (Inventory) — hormati Page Visibility API
  const [inventoryBadges, setInventoryBadges] = useState<{
    pendingPrCount: number;
    inTransitTransferCount: number;
    dueApCount: number;
    totalBadge: number;
  }>({ pendingPrCount: 0, inTransitTransferCount: 0, dueApCount: 0, totalBadge: 0 });

  useEffect(() => {
    if (!user || !['OWNER', 'ADMIN', 'SUPERVISOR', 'WAREHOUSE'].includes(user.role)) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    let cancelled = false;
    enterpriseCore4Api
      .getProcurementActionBadges(activeOutlet?.isWarehouse ? undefined : activeOutlet?.id)
      .then((res) => {
        if (!cancelled && res.status === 'success' && res.data) {
          setInventoryBadges(res.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.role, activeOutlet?.id, activeOutlet?.isWarehouse, activeTab]);

  // Quick Drop-off Modal & Receipt Modal Khusus Laundry
  const [quickDropoffOpen, setQuickDropoffOpen] = useState(false);
  const [receiptModalOrder, setReceiptModalOrder] = useState<LaundryQueueOrder | null>(null);
  const [staffAttendanceModalOpen, setStaffAttendanceModalOpen] = useState(false);

  // Global listener untuk memicu Quick Drop-off dari Beranda Bento / Tile lainnya
  useEffect(() => {
    const handleOpenQuickDropoff = () => {
      if (isLaundryMode) {
        setQuickDropoffOpen(true);
      }
    };
    window.addEventListener('wellpos:open_quick_dropoff', handleOpenQuickDropoff);
    return () => {
      window.removeEventListener('wellpos:open_quick_dropoff', handleOpenQuickDropoff);
    };
  }, [isLaundryMode]);

  // Notifikasi Terpusat dari Superadmin
  const [notifications, setNotifications] = useState<PlatformNotification[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('wellpos_read_notifs') || '[]');
    } catch {
      return [];
    }
  });
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const notifDropdownRef = useRef<HTMLDivElement>(null);

  const fetchTenantNotifications = async () => {
    try {
      setLoadingNotifs(true);
      const res = await api.getTenantNotifications();
      if (res.status === 'success' && Array.isArray(res.data)) {
        setNotifications(res.data);
      }
    } catch (err) {
      console.error('Error fetching tenant notifications:', err);
    } finally {
      setLoadingNotifs(false);
    }
  };

  useEffect(() => {
    fetchTenantNotifications();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchTenantNotifications();
    }, 60000);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        fetchTenantNotifications();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifDropdownRef.current && !notifDropdownRef.current.contains(e.target as Node)) {
        setNotifDropdownOpen(false);
      }
    };
    if (notifDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [notifDropdownOpen]);

  const markAllAsRead = () => {
    const allIds = notifications.map((n) => n.id);
    setReadNotifIds(allIds);
    localStorage.setItem('wellpos_read_notifs', JSON.stringify(allIds));
  };

  const unreadCount = notifications.filter((n) => !readNotifIds.includes(n.id)).length;

  // Anti-Collapse Policy: Jika menu grup tersebut menampung halaman yang sedang aktif,
  // Dilarang meng-collapse agar user tidak kehilangan konteks navigasi halaman
  const toggleGroup = (group: string) => {
    const currentGroup = TAB_TO_GROUP_MAP[activeTab];
    if (group === currentGroup && openGroups[group]) {
      return; // Tetap aktif dan terbuka jika sedang berada di halaman tersebut
    }
    setOpenGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  const [currentSubTab, setCurrentSubTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('subtab') || '';
    }
    return '';
  });

  useEffect(() => {
    const handleSubTabSync = (e: any) => {
      if (e?.detail) {
        setCurrentSubTab(e.detail === 'directory' ? '' : e.detail);
      } else if (typeof window !== 'undefined') {
        setCurrentSubTab(new URLSearchParams(window.location.search).get('subtab') || '');
      }
    };
    window.addEventListener('wellpos:subtab_change', handleSubTabSync);
    window.addEventListener('popstate', handleSubTabSync);
    return () => {
      window.removeEventListener('wellpos:subtab_change', handleSubTabSync);
      window.removeEventListener('popstate', handleSubTabSync);
    };
  }, []);

  const renderNavContent = (onItemClick?: () => void) => {
    const handleSelectTab = (tab: any, subtab?: string) => {
      onTabChange(tab);
      setCurrentSubTab(subtab || '');
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.set('tab', tab);
        if (subtab) {
          url.searchParams.set('subtab', subtab);
        } else {
          url.searchParams.delete('subtab');
        }
        window.history.replaceState({}, '', url.toString());
        window.dispatchEvent(new CustomEvent('wellpos:subtab_change', { detail: subtab || 'directory' }));
      }
      onItemClick?.();
    };

    const isMobileDrawer = Boolean(onItemClick);
    const isRail = !isMobileDrawer && isLaundryMode;

    // 1. ISOLASI TOTAL ROLE KITCHEN (DAPUR F&B ATAU WORKSHOP LAUNDRY)
    if (user.role === 'KITCHEN') {
      if (isLaundryMode) {
        return (
          <div className="space-y-3">
            {/* Banner Status Mode Workshop Laundry */}
            <div className="p-3.5 rounded-2xl bg-blue-50/90 border border-blue-200/80 shadow-xs space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-900 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Shirt className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-black uppercase tracking-wider text-blue-700">
                    Workshop Produksi
                  </div>
                  <div className="text-xs font-black text-slate-900 truncate">
                    {activeOutlet?.name || 'Workshop Laundry'}
                  </div>
                </div>
              </div>
              <p className="text-[10.5px] text-blue-900/80 leading-snug">
                Antarmuka terisolasi operator workshop: stasiun cuci, dryer, setrika uap, dan alokasi rak.
              </p>
            </div>

            {/* Navigasi Khusus Workshop Laundry */}
            <div className="space-y-1">
              <div className="px-2 py-1 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                Operasional Workshop
              </div>
              <button
                onClick={() => handleSelectTab('laundry_production')}
                className={`w-full text-left px-3 py-2.5 rounded-xl font-bold flex items-center gap-2.5 transition-all cursor-pointer ${
                  activeTab === 'laundry_production'
                    ? 'bg-blue-900 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-blue-50/60'
                }`}
              >
                <Shirt className="w-4 h-4 shrink-0" />
                <span>Stasiun Cuci &amp; Setrika</span>
              </button>
              <button
                onClick={() => handleSelectTab('laundry_queue')}
                className={`w-full text-left px-3 py-2.5 rounded-xl font-bold flex items-center gap-2.5 transition-all cursor-pointer ${
                  activeTab === 'laundry_queue'
                    ? 'bg-blue-900 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-blue-50/60'
                }`}
              >
                <Layers className="w-4 h-4 shrink-0" />
                <span>Antrean Cucian Masuk</span>
              </button>
              <button
                onClick={() => handleSelectTab('laundry_racks')}
                className={`w-full text-left px-3 py-2.5 rounded-xl font-bold flex items-center gap-2.5 transition-all cursor-pointer ${
                  activeTab === 'laundry_racks'
                    ? 'bg-blue-900 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-blue-50/60'
                }`}
              >
                <Archive className="w-4 h-4 shrink-0" />
                <span>Rak Simpan &amp; Serah Ambil</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setStaffAttendanceModalOpen(true);
                  onItemClick?.();
                }}
                className="w-full text-left px-3 py-2.5 rounded-xl font-bold flex items-center gap-2.5 transition-all cursor-pointer text-slate-700 hover:bg-blue-50/60"
              >
                <Clock className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>Absensi Staf (Clock In/Out)</span>
              </button>
            </div>

            {/* Akses Cepat PWA di Workshop */}
            <div className="pt-3 mt-3 border-t border-slate-200">
              <PwaInstallButton className={isRail ? 'hidden lg:flex w-full justify-center' : 'w-full justify-center'} />
            </div>
          </div>
        );
      }

      return (
        <div className="space-y-3">
          {/* Banner Status Mode Dapur */}
          <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200/80 shadow-xs space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <ChefHat className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-700">
                  Mode Dapur (KDS)
                </div>
                <div className="text-xs font-black text-slate-900 truncate">
                  {activeOutlet?.name || 'Dapur Resto'}
                </div>
              </div>
            </div>
            <p className="text-[10.5px] text-amber-900/80 leading-snug">
              Antarmuka terisolasi staf dapur: pantau antrean pesanan masak dan takaran formula resep.
            </p>
          </div>

          {/* Navigasi Khusus Dapur */}
          <div className="space-y-1">
            <div className="px-2 py-1 text-[10px] font-black text-slate-400 uppercase tracking-wider">
              Operasional Dapur
            </div>
            <button
              onClick={() => handleSelectTab('qr_orders')}
              className={`w-full text-left px-3 py-2.5 rounded-xl font-bold flex items-center gap-2.5 transition-all cursor-pointer ${
                activeTab === 'qr_orders'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-amber-50/60'
              }`}
            >
              <ChefHat className="w-4 h-4 shrink-0" />
              <span>Pesanan Masak (KDS)</span>
            </button>
            <button
              onClick={() => handleSelectTab('recipes')}
              className={`w-full text-left px-3 py-2.5 rounded-xl font-bold flex items-center gap-2.5 transition-all cursor-pointer ${
                activeTab === 'recipes'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-amber-50/60'
              }`}
            >
              <UtensilsCrossed className="w-4 h-4 shrink-0" />
              <span>Formula Resep &amp; BOM</span>
            </button>
          </div>

          {/* Akses Cepat PWA di Dapur */}
          <div className="pt-3 mt-3 border-t border-amber-200/80">
            <PwaInstallButton className={isRail ? 'hidden lg:flex w-full justify-center' : 'w-full justify-center'} />
          </div>
        </div>
      );
    }

    // 2. ISOLASI MODE GUDANG (LOGISTIK & PASOKAN PUSAT)
    if (activeOutlet?.isWarehouse || user.role === 'WAREHOUSE') {
      return (
        <div className="space-y-3">
          {/* Banner Status Mode Gudang */}
          <div className="p-3 rounded-2xl bg-indigo-50/90 border border-indigo-200/80 shadow-xs space-y-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-indigo-700 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Warehouse className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
                  Mode Gudang Aktif
                </div>
                <div className="text-xs font-black text-slate-900 truncate">
                  {activeOutlet?.name || 'Gudang Pusat'}
                </div>
              </div>
            </div>
            {/* Tombol Beralih hanya untuk Owner/Admin/Spv */}
            {(user.role === 'ADMIN' || user.role === 'OWNER' || user.role === 'SUPERVISOR') && (
              <button
                onClick={() => {
                  const storeOutlets = outlets.filter((o) => !o.isWarehouse);
                  if (storeOutlets.length > 0) {
                    onSelectOutlet(storeOutlets[0].id);
                    handleSelectTab('overview');
                  }
                }}
                className="w-full py-1.5 px-2.5 rounded-xl bg-white hover:bg-slate-50 border border-indigo-200 text-indigo-950 font-bold text-[11px] flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer"
              >
                <Store className="w-3.5 h-3.5 text-indigo-700" />
                <span>Beralih ke Toko Penjualan</span>
              </button>
            )}
          </div>

          {/* 1. Persediaan (Inventory) */}
          <div className="space-y-1">
            <div className="px-2 py-1 text-[10px] font-black text-slate-400 uppercase tracking-wider">
              Persediaan (Inventory)
            </div>
            <button
              onClick={() => handleSelectTab('inventory')}
              className={`w-full text-left px-3 py-2 rounded-xl font-bold flex items-center gap-2.5 transition-all ${
                activeTab === 'inventory'
                  ? 'bg-indigo-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-indigo-50/60'
              }`}
            >
              <Boxes className="w-4 h-4 shrink-0" />
              <span>Stok &amp; Opname</span>
            </button>
            <button
              onClick={() => handleSelectTab('transfers')}
              className={`w-full text-left px-3 py-2 rounded-xl font-bold flex items-center gap-2.5 transition-all ${
                activeTab === 'transfers'
                  ? 'bg-indigo-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-indigo-50/60'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4 shrink-0" />
              <span className="flex-1">Transfer Antar Toko</span>
              {inventoryBadges.inTransitTransferCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-white leading-none">
                  {inventoryBadges.inTransitTransferCount}
                </span>
              )}
            </button>
            <button
              onClick={() => handleSelectTab('stock_movements')}
              className={`w-full text-left px-3 py-2 rounded-xl font-bold flex items-center gap-2.5 transition-all ${
                activeTab === 'stock_movements'
                  ? 'bg-indigo-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-indigo-50/60'
              }`}
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>Riwayat Mutasi Stok</span>
            </button>
          </div>

          {/* 2. Pengadaan & Pemasok */}
          <div className="space-y-1 pt-1">
            <div className="px-2 py-1 text-[10px] font-black text-slate-400 uppercase tracking-wider">
              Pengadaan &amp; Vendor
            </div>
            <button
              onClick={() => handleSelectTab('purchase_orders')}
              className={`w-full text-left px-3 py-2 rounded-xl font-bold flex items-center gap-2.5 transition-all ${
                activeTab === 'purchase_orders'
                  ? 'bg-indigo-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-indigo-50/60'
              }`}
            >
              <Package className="w-4 h-4 shrink-0" />
              <span className="flex-1">Pengadaan (PO)</span>
              {(inventoryBadges.pendingPrCount + inventoryBadges.dueApCount) > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white leading-none">
                  {inventoryBadges.pendingPrCount + inventoryBadges.dueApCount}
                </span>
              )}
            </button>
            <button
              onClick={() => handleSelectTab('suppliers')}
              className={`w-full text-left px-3 py-2 rounded-xl font-bold flex items-center gap-2.5 transition-all ${
                activeTab === 'suppliers'
                  ? 'bg-indigo-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-indigo-50/60'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Pemasok (Suppliers)</span>
            </button>
          </div>

          {/* 3. Logistik Laundry / Integrasi Katalog (Opsional) */}
          {isLaundryMode ? (
            <div className="space-y-1 pt-1">
              <div className="px-2 py-1 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                Logistik Laundry
              </div>
              <button
                onClick={() => handleSelectTab('laundry_transfers')}
                className={`w-full text-left px-3 py-2 rounded-xl font-bold flex items-center gap-2.5 transition-all ${
                  activeTab === 'laundry_transfers'
                    ? 'bg-indigo-900 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-indigo-50/60'
                }`}
              >
                <Truck className="w-4 h-4 shrink-0" />
                <span>Delivery &amp; Antar-Jemput</span>
              </button>
            </div>
          ) : (
            <div className="space-y-1 pt-2 mt-1 border-t border-slate-200/80">
              <div className="px-2 py-1 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                Integrasi Katalog (Opsional)
              </div>
              {!isRetailMode && (
                <button
                  onClick={() => handleSelectTab('recipes')}
                  className={`w-full text-left px-3 py-2 rounded-xl font-bold flex items-center gap-2.5 transition-all ${
                    activeTab === 'recipes'
                      ? 'bg-indigo-900 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-indigo-50/60'
                  }`}
                >
                  <UtensilsCrossed className="w-4 h-4 shrink-0" />
                  <span>Formula Resep &amp; BOM</span>
                </button>
              )}
              <button
                onClick={() => handleSelectTab('products')}
                className={`w-full text-left px-3 py-2 rounded-xl font-bold flex items-center gap-2.5 transition-all ${
                  activeTab === 'products'
                    ? 'bg-indigo-900 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-indigo-50/60'
                }`}
              >
                <Package className="w-4 h-4 shrink-0" />
                <span>Daftar Produk &amp; Barcode</span>
              </button>
            </div>
          )}

          {/* 4. Tim Staf & Kelola Toko */}
          <div className="space-y-1 pt-1">
            <div className="px-2 py-1 text-[10px] font-black text-slate-400 uppercase tracking-wider">
              Manajemen Gudang
            </div>
            <button
              onClick={() => handleSelectTab('staff_users')}
              className={`w-full text-left px-3 py-2 rounded-xl font-bold flex items-center gap-2.5 transition-all ${
                activeTab === 'staff_users' || activeTab === 'users'
                  ? 'bg-indigo-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-indigo-50/60'
              }`}
            >
              <UserCog className="w-4 h-4 shrink-0" />
              <span>Tim Staf Gudang</span>
            </button>
            <button
              onClick={() => handleSelectTab('warehouses')}
              className={`w-full text-left px-3 py-2 rounded-xl font-bold flex items-center gap-2.5 transition-all ${
                activeTab === 'warehouses'
                  ? 'bg-indigo-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-indigo-50/60'
              }`}
            >
              <Warehouse className="w-4 h-4 shrink-0" />
              <span>Daftar Gudang Logistik</span>
            </button>
          </div>

          {/* Akses Cepat Pasang PWA di Sidebar Gudang */}
          <div className="pt-3 mt-3 border-t border-indigo-200/80">
            <PwaInstallButton className={isRail ? 'hidden lg:flex w-full justify-center' : 'w-full justify-center'} />
          </div>
        </div>
      );
    }

    // 3. ISOLASI ROLE CASHIER (OPERASIONAL KASIR & NOTA)
    if (user.role === 'CASHIER') {
      return (
        <div className="space-y-3">
          {/* Banner Status Mode Kasir */}
          <div className="p-3 rounded-2xl bg-blue-50/90 border border-blue-200/80 shadow-xs space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-blue-900 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Store className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-black uppercase tracking-wider text-blue-700">
                  Operasional Kasir
                </div>
                <div className="text-xs font-black text-slate-900 truncate">
                  {activeOutlet?.name || 'Toko Kasir'}
                </div>
              </div>
            </div>
            <p className="text-[10.5px] text-blue-900/80 leading-snug">
              Akses khusus staf kasir: transaksi penjualan, riwayat nota, rekap shift, dan buku kasbon.
            </p>
          </div>

          <div className="space-y-1">
            <button
              onClick={() => handleSelectTab('pos')}
              className={`w-full text-left px-3 py-2.5 rounded-xl font-bold flex items-center gap-2.5 transition-all cursor-pointer ${
                activeTab === 'pos'
                  ? 'bg-blue-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Store className="w-4 h-4 shrink-0" />
              <span>Terminal Kasir POS (F4)</span>
            </button>
            <button
              onClick={() => handleSelectTab('orders')}
              className={`w-full text-left px-3 py-2.5 rounded-xl font-bold flex items-center gap-2.5 transition-all cursor-pointer ${
                activeTab === 'orders' || activeTab === 'payment_items'
                  ? 'bg-blue-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>Riwayat Transaksi Nota</span>
            </button>
            <button
              onClick={() => handleSelectTab('shifts')}
              className={`w-full text-left px-3 py-2.5 rounded-xl font-bold flex items-center gap-2.5 transition-all cursor-pointer ${
                activeTab === 'shifts'
                  ? 'bg-blue-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <BarChart3 className="w-4 h-4 shrink-0" />
              <span>Shift Kasir (X/Z Report)</span>
            </button>
            <button
              onClick={() => handleSelectTab('customers', 'directory')}
              className={`w-full text-left px-3 py-2.5 rounded-xl font-bold flex items-center gap-2.5 transition-all cursor-pointer ${
                activeTab === 'customers'
                  ? 'bg-blue-900 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Pelanggan &amp; Kasbon</span>
            </button>
            {isLaundryMode ? (
              <>
                <button
                  onClick={() => handleSelectTab('laundry_queue')}
                  className={`w-full text-left px-3 py-2.5 rounded-xl font-bold flex items-center gap-2.5 transition-all cursor-pointer ${
                    activeTab === 'laundry_queue'
                      ? 'bg-blue-900 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>Antrean Cucian Masuk</span>
                </button>
                <button
                  onClick={() => handleSelectTab('laundry_racks')}
                  className={`w-full text-left px-3 py-2.5 rounded-xl font-bold flex items-center gap-2.5 transition-all cursor-pointer ${
                    activeTab === 'laundry_racks'
                      ? 'bg-blue-900 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Archive className="w-4 h-4 shrink-0" />
                  <span>Rak Simpan &amp; Ambil</span>
                </button>
              </>
            ) : isFnbMode ? (
              <button
                onClick={() => handleSelectTab('qr_orders')}
                className={`w-full text-left px-3 py-2.5 rounded-xl font-bold flex items-center gap-2.5 transition-all cursor-pointer ${
                  activeTab === 'qr_orders'
                    ? 'bg-blue-900 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <QrCode className="w-4 h-4 shrink-0" />
                <span>Pesanan Mandiri QR</span>
              </button>
            ) : null}
          </div>

          <div className="pt-3 mt-3 border-t border-slate-200">
            <PwaInstallButton className={isRail ? 'hidden lg:flex w-full justify-center' : 'w-full justify-center'} />
          </div>
        </div>
      );
    }

    return (
      /* MODE TOKO PENJUALAN (OPERASIONAL KASIR & KAFE LENGKAP) */
      <div className="space-y-1">
        {/* Quick Launch Ringkasan Bisnis */}
        <button
          onClick={() => handleSelectTab('overview')}
          className={`w-full px-2.5 lg:px-3 py-2.5 rounded-xl font-bold flex items-center ${
            isRail ? 'justify-center lg:justify-start' : 'justify-start'
          } gap-2.5 transition-all cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-blue-900 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
          title={isLaundryMode ? 'Ringkasan Bisnis Laundry' : 'Ringkasan Bisnis'}
        >
          <LayoutDashboard className="w-5 h-5 lg:w-4 lg:h-4 shrink-0" />
          <span className={isRail ? 'hidden lg:inline' : 'inline'}>
            {isLaundryMode ? 'Ringkasan Bisnis Laundry' : 'Ringkasan Bisnis'}
          </span>
        </button>


        {/* KHUSUS MODE LAUNDRY: Group Operasional Laundry */}
        {isLaundryMode && (
          <div className="pt-1">
            <button
              onClick={() => toggleGroup('laundry_ops')}
              className={`w-full text-left px-2.5 lg:px-3 py-2 rounded-xl font-bold flex items-center ${
                isRail ? 'justify-center lg:justify-between' : 'justify-between'
              } transition-colors ${
                activeParentGroup === 'laundry_ops'
                  ? 'bg-blue-50/80 text-blue-950 font-black ring-1 ring-blue-200/60'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
              title="Operasional Laundry"
            >
              <span className="flex items-center gap-2">
                <Shirt className={`w-5 h-5 lg:w-4 lg:h-4 shrink-0 transition-colors ${
                  activeParentGroup === 'laundry_ops' ? 'text-blue-900' : 'text-slate-500'
                }`} />
                <span className={isRail ? 'hidden lg:inline' : 'inline'}>Operasional Laundry</span>
              </span>
              <span className={isRail ? 'hidden lg:inline' : 'inline'}>
                {openGroups.laundry_ops ? (
                  <ChevronDown className={`w-3.5 h-3.5 shrink-0 ${activeParentGroup === 'laundry_ops' ? 'text-blue-900' : 'text-slate-400'}`} />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                )}
              </span>
            </button>
            {openGroups.laundry_ops && (
              <div className={`${isRail ? 'pl-0 lg:pl-8 pr-0 lg:pr-2' : 'pl-8 pr-2'} py-1 space-y-1`}>
                <button
                  onClick={() => handleSelectTab('laundry_queue')}
                  className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                    isRail ? 'justify-center lg:justify-between' : 'justify-between'
                  } ${
                    activeTab === 'laundry_queue'
                      ? 'bg-blue-900 text-white font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                  title="Antrean & Status Cucian"
                >
                  <span className="flex items-center gap-2">
                    <Clock className="w-4 h-4 shrink-0 lg:hidden" />
                    <span className={isRail ? 'hidden lg:inline' : 'inline'}>Antrean &amp; Status Cucian</span>
                  </span>
                  <span className={`${isRail ? 'hidden lg:inline' : 'inline'} text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                    activeTab === 'laundry_queue' ? 'bg-blue-800 text-white' : 'bg-blue-100 text-blue-800'
                  }`}>
                    Live
                  </span>
                </button>
                <button
                  onClick={() => handleSelectTab('laundry_production')}
                  className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                    isRail ? 'justify-center lg:justify-between' : 'justify-between'
                  } ${
                    activeTab === 'laundry_production'
                      ? 'bg-blue-900 text-white font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                  title="Stasiun Produksi (Workshop)"
                >
                  <span className="flex items-center gap-2">
                    <Waves className="w-4 h-4 shrink-0 lg:hidden" />
                    <span className={isRail ? 'hidden lg:inline' : 'inline'}>Stasiun Produksi (Workshop)</span>
                  </span>
                  <span className={`${isRail ? 'hidden lg:inline' : 'inline'} text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                    activeTab === 'laundry_production' ? 'bg-indigo-800 text-white' : 'bg-indigo-100 text-indigo-800'
                  }`}>
                    SOP
                  </span>
                </button>
                <button
                  onClick={() => handleSelectTab('laundry_services')}
                  className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                    isRail ? 'justify-center lg:justify-between' : 'justify-between'
                  } ${
                    activeTab === 'laundry_services'
                      ? 'bg-blue-900 text-white font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                  title="Layanan & Tarif Laundry"
                >
                  <span className="flex items-center gap-2">
                    <Tag className="w-4 h-4 shrink-0 lg:hidden" />
                    <span className={isRail ? 'hidden lg:inline' : 'inline'}>Layanan &amp; Tarif Laundry</span>
                  </span>
                </button>
                <button
                  onClick={() => handleSelectTab('laundry_racks')}
                  className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                    isRail ? 'justify-center lg:justify-between' : 'justify-between'
                  } ${
                    activeTab === 'laundry_racks'
                      ? 'bg-blue-900 text-white font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                  title="Manajemen Rak & Simpan"
                >
                  <span className="flex items-center gap-2">
                    <Archive className="w-4 h-4 shrink-0 lg:hidden" />
                    <span className={isRail ? 'hidden lg:inline' : 'inline'}>Manajemen Rak &amp; Simpan</span>
                  </span>
                </button>
                <button
                  onClick={() => handleSelectTab('laundry_transfers')}
                  className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                    isRail ? 'justify-center lg:justify-between' : 'justify-between'
                  } ${
                    activeTab === 'laundry_transfers'
                      ? 'bg-blue-900 text-white font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                  title="Delivery"
                >
                  <span className="flex items-center gap-2">
                    <Truck className="w-4 h-4 shrink-0 lg:hidden" />
                    <span className={isRail ? 'hidden lg:inline' : 'inline'}>Delivery</span>
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* 1. Group: Menu & Produk F&B / Katalog Produk Retail (Disembunyikan jika Mode Laundry) */}
        {!isLaundryMode && (
          <div className="pt-1">
            <button
              onClick={() => toggleGroup('menu_produk')}
              className={`w-full text-left px-3 py-2 rounded-xl font-bold flex items-center justify-between transition-colors ${
                activeParentGroup === 'menu_produk'
                  ? 'bg-blue-50/80 text-blue-950 font-black ring-1 ring-blue-200/60'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2">
                {isRetailMode ? (
                  <Package className={`w-4 h-4 shrink-0 transition-colors ${
                    activeParentGroup === 'menu_produk' ? 'text-blue-900' : 'text-slate-500'
                  }`} />
                ) : (
                  <UtensilsCrossed className={`w-4 h-4 shrink-0 transition-colors ${
                    activeParentGroup === 'menu_produk' ? 'text-blue-900' : 'text-slate-500'
                  }`} />
                )}
                <span>{isRetailMode ? 'Katalog Produk & Barcode' : 'Menu & Produk'}</span>
              </span>
              {openGroups.menu_produk ? (
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 ${activeParentGroup === 'menu_produk' ? 'text-blue-900' : 'text-slate-400'}`} />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              )}
            </button>
            {openGroups.menu_produk && (
              <div className="pl-8 pr-2 py-1 space-y-1">
                <button
                  onClick={() => handleSelectTab('products')}
                  className={`w-full text-left py-1.5 px-2.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                    activeTab === 'products'
                      ? 'bg-blue-900 text-white font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                >
                  <span>{isRetailMode ? 'Daftar Produk & Barcode' : 'Daftar Menu'}</span>
                </button>
                <button
                  onClick={() => handleSelectTab('categories')}
                  className={`w-full text-left py-1.5 px-2.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                    activeTab === 'categories'
                      ? 'bg-blue-900 text-white font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                >
                  <span>{isRetailMode ? 'Kategori Produk' : 'Kategori Menu'}</span>
                </button>
                {!isRetailMode && (
                  <>
                    <button
                      onClick={() => handleSelectTab('modifiers')}
                      className={`w-full text-left py-1.5 px-2.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                        activeTab === 'modifiers'
                          ? 'bg-blue-900 text-white font-bold shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                      }`}
                    >
                      <span>Modifier &amp; Topping</span>
                    </button>
                    <button
                      onClick={() => handleSelectTab('recipes')}
                      className={`w-full text-left py-1.5 px-2.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                        activeTab === 'recipes'
                          ? 'bg-blue-900 text-white font-bold shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                      }`}
                    >
                      <span>Resep &amp; Bahan (BOM)</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* 2. Group: Buku Menu QR (Eksklusif Mode F&B — Disembunyikan pada Retail & Laundry) */}
        {isFnbMode && (
          <div className="pt-1">
            <button
              onClick={() => toggleGroup('buku_menu')}
              className={`w-full text-left px-3 py-2 rounded-xl font-bold flex items-center justify-between transition-colors ${
                activeParentGroup === 'buku_menu'
                  ? 'bg-blue-50/80 text-blue-950 font-black ring-1 ring-blue-200/60'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2">
                <QrCode className={`w-4 h-4 shrink-0 transition-colors ${
                  activeParentGroup === 'buku_menu' ? 'text-blue-900' : 'text-slate-500'
                }`} />
                <span>Buku Menu QR</span>
              </span>
              {openGroups.buku_menu ? (
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 ${activeParentGroup === 'buku_menu' ? 'text-blue-900' : 'text-slate-400'}`} />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              )}
            </button>
            {openGroups.buku_menu && (
              <div className="pl-8 pr-2 py-1 space-y-1">
                <button
                  onClick={() => handleSelectTab('qr_tables')}
                  className={`w-full text-left py-1.5 px-2.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                    activeTab === 'qr_tables'
                      ? 'bg-blue-900 text-white font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                >
                  <span>Daftar Meja &amp; QR</span>
                </button>
                <button
                  onClick={() => handleSelectTab('qr_settings')}
                  className={`w-full text-left py-1.5 px-2.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                    activeTab === 'qr_settings'
                      ? 'bg-blue-900 text-white font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                >
                  <span>Pengaturan Buku Menu</span>
                </button>
                <button
                  onClick={() => handleSelectTab('qr_orders')}
                  className={`w-full text-left py-1.5 px-2.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                    activeTab === 'qr_orders'
                      ? 'bg-blue-900 text-white font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                >
                  <span>Pesanan Mandiri Masuk</span>
                </button>
                <button
                  onClick={() => handleSelectTab('qr_guest_menu')}
                  className={`w-full text-left py-1.5 px-2.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                    activeTab === 'qr_guest_menu'
                      ? 'bg-blue-900 text-white font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                >
                  <span>Tampilan Menu Tamu</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${
                    activeTab === 'qr_guest_menu' ? 'bg-blue-800 text-white' : 'bg-blue-100 text-blue-900'
                  }`}>
                    Pratinjau
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* 3. Group: Persediaan (Inventory) — Terpisah tegas dari Menu & Produk */}
        <div className="pt-1">
          <button
            onClick={() => toggleGroup('stok')}
            className={`w-full text-left px-2.5 lg:px-3 py-2 rounded-xl font-bold flex items-center ${
              isRail ? 'justify-center lg:justify-between' : 'justify-between'
            } transition-colors ${
              activeParentGroup === 'stok'
                ? 'bg-blue-50/80 text-blue-950 font-black ring-1 ring-blue-200/60'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
            title="Persediaan (Inventory)"
          >
            <span className="flex items-center gap-2">
              <Boxes className={`w-5 h-5 lg:w-4 lg:h-4 shrink-0 transition-colors ${
                activeParentGroup === 'stok' ? 'text-blue-900' : 'text-slate-500'
              }`} />
              <span className={isRail ? 'hidden lg:inline' : 'inline'}>
                Persediaan (Inventory)
              </span>
              {inventoryBadges.totalBadge > 0 && (
                <span className={`${isRail ? 'hidden lg:inline-flex' : 'inline-flex'} items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none`}>
                  {inventoryBadges.totalBadge > 99 ? '99+' : inventoryBadges.totalBadge}
                </span>
              )}
            </span>
            <span className={isRail ? 'hidden lg:inline' : 'inline'}>
              {openGroups.stok ? (
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 ${activeParentGroup === 'stok' ? 'text-blue-900' : 'text-slate-400'}`} />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              )}
            </span>
          </button>
          {openGroups.stok && (
            <div className={`${isRail ? 'pl-0 lg:pl-8 pr-0 lg:pr-2' : 'pl-8 pr-2'} py-1 space-y-1`}>
              <button
                onClick={() => handleSelectTab('inventory')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'inventory'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title="Stok & Opname Persediaan"
              >
                <span className="flex items-center gap-2">
                  <Package className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>
                    Stok &amp; Opname
                  </span>
                </span>
              </button>
              <button
                onClick={() => handleSelectTab('warehouses')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'warehouses'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title={isLaundryMode ? 'Kelola Gudang & Workshop' : 'Kelola Gudang'}
              >
                <span className="flex items-center gap-2">
                  <Warehouse className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Kelola Gudang & Workshop' : 'Kelola Gudang'}</span>
                </span>
              </button>
              <button
                onClick={() => handleSelectTab('purchase_orders')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'purchase_orders'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title={isLaundryMode ? 'Pengadaan Bahan (PO)' : 'Pengadaan (PO)'}
              >
                <span className="flex items-center gap-2">
                  {isLaundryMode ? (
                    <FileText className="w-4 h-4 shrink-0 lg:hidden" />
                  ) : (
                    <Receipt className="w-4 h-4 shrink-0 lg:hidden" />
                  )}
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Pengadaan Bahan (PO)' : 'Pengadaan (PO)'}</span>
                </span>
                {(inventoryBadges.pendingPrCount + inventoryBadges.dueApCount) > 0 && (
                  <span className={`${isRail ? 'hidden lg:inline-flex' : 'inline-flex'} items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none`}>
                    {inventoryBadges.pendingPrCount + inventoryBadges.dueApCount}
                  </span>
                )}
              </button>
              <button
                onClick={() => handleSelectTab('transfers')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'transfers'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title="Transfer Antar Toko"
              >
                <span className="flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>Transfer Antar Toko</span>
                </span>
                {inventoryBadges.inTransitTransferCount > 0 && (
                  <span className={`${isRail ? 'hidden lg:inline-flex' : 'inline-flex'} items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-black leading-none`}>
                    {inventoryBadges.inTransitTransferCount}
                  </span>
                )}
              </button>
              <button
                onClick={() => handleSelectTab('stock_movements')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'stock_movements'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title={isLaundryMode ? 'Riwayat Pemakaian & Mutasi' : 'Riwayat Mutasi Stok'}
              >
                <span className="flex items-center gap-2">
                  <Clock className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Riwayat Pemakaian & Mutasi' : 'Riwayat Mutasi Stok'}</span>
                </span>
              </button>
              <button
                onClick={() => handleSelectTab('suppliers')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'suppliers'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title={isLaundryMode ? 'Distributor / Vendor Bahan' : 'Pemasok / Supplier'}
              >
                <span className="flex items-center gap-2">
                  <Users className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Distributor / Vendor Bahan' : 'Pemasok / Supplier'}</span>
                </span>
              </button>
            </div>
          )}
        </div>

        {/* 4. Single: Riwayat Transaksi */}
        <div className="pt-1">
          <button
            onClick={() => handleSelectTab('orders')}
            className={`w-full text-left px-2.5 lg:px-3 py-2 rounded-xl font-bold flex items-center ${
              isRail ? 'justify-center lg:justify-start' : 'justify-start'
            } gap-2.5 transition-colors ${
              activeTab === 'orders' || activeTab === 'payment_items'
                ? 'bg-blue-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
            title="Riwayat Transaksi"
          >
            <ClipboardList className={`w-5 h-5 lg:w-4 lg:h-4 shrink-0 ${activeTab === 'orders' || activeTab === 'payment_items' ? 'text-white' : 'text-slate-500'}`} />
            <span className={isRail ? 'hidden lg:inline' : 'inline'}>Riwayat Transaksi</span>
          </button>
        </div>

        {/* 5. Group: Laporan & Keuangan */}
        <div className="pt-1">
          <button
            onClick={() => toggleGroup('laporan')}
            className={`w-full text-left px-2.5 lg:px-3 py-2 rounded-xl font-bold flex items-center ${
              isRail ? 'justify-center lg:justify-between' : 'justify-between'
            } transition-colors ${
              activeParentGroup === 'laporan'
                ? 'bg-blue-50/80 text-blue-950 font-black ring-1 ring-blue-200/60'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
            title="Laporan & Keuangan"
          >
            <span className="flex items-center gap-2">
              <BarChart3 className={`w-5 h-5 lg:w-4 lg:h-4 shrink-0 transition-colors ${
                activeParentGroup === 'laporan' ? 'text-blue-900' : 'text-slate-500'
              }`} />
              <span className={isRail ? 'hidden lg:inline' : 'inline'}>Laporan &amp; Keuangan</span>
            </span>
            <span className={isRail ? 'hidden lg:inline' : 'inline'}>
              {openGroups.laporan ? (
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 ${activeParentGroup === 'laporan' ? 'text-blue-900' : 'text-slate-400'}`} />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              )}
            </span>
          </button>
          {openGroups.laporan && (
            <div className={`${isRail ? 'pl-0 lg:pl-8 pr-0 lg:pr-2' : 'pl-8 pr-2'} py-1 space-y-1`}>
              <button
                onClick={() => handleSelectTab('reports')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'reports'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title="Laporan Penjualan & Finansial"
              >
                <span className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>Laporan Penjualan &amp; Finansial</span>
                </span>
              </button>
              <button
                onClick={() => handleSelectTab('shifts')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'shifts'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title="Rekap Shift Kasir (X/Z)"
              >
                <span className="flex items-center gap-2">
                  <Clock className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>Rekap Shift Kasir (X/Z)</span>
                </span>
              </button>
              <button
                onClick={() => handleSelectTab('product_analytics')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'product_analytics'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title={isLaundryMode ? 'Analisis Layanan & Tonase' : isRetailMode ? 'Analisis SKU & Margin' : 'Analisis Menu & HPP'}
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>
                    {isLaundryMode ? 'Analisis Layanan & Tonase' : isRetailMode ? 'Analisis SKU & Margin' : 'Analisis Menu & HPP'}
                  </span>
                </span>
              </button>
            </div>
          )}
        </div>

        {/* 6. Group: Promosi & Diskon */}
        <div className="pt-1">
          <button
            onClick={() => toggleGroup('promosi')}
            className={`w-full text-left px-2.5 lg:px-3 py-2 rounded-xl font-bold flex items-center ${
              isRail ? 'justify-center lg:justify-between' : 'justify-between'
            } transition-colors ${
              activeParentGroup === 'promosi'
                ? 'bg-blue-50/80 text-blue-950 font-black ring-1 ring-blue-200/60'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
            title={isLaundryMode ? 'Promosi & Kupon' : 'Promosi & Diskon'}
          >
            <span className="flex items-center gap-2">
              <TicketPercent className={`w-5 h-5 lg:w-4 lg:h-4 shrink-0 transition-colors ${
                activeParentGroup === 'promosi' ? 'text-blue-900' : 'text-slate-500'
              }`} />
              <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Promosi & Kupon' : 'Promosi & Diskon'}</span>
            </span>
            <span className={isRail ? 'hidden lg:inline' : 'inline'}>
              {openGroups.promosi ? (
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 ${activeParentGroup === 'promosi' ? 'text-blue-900' : 'text-slate-400'}`} />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              )}
            </span>
          </button>
          {openGroups.promosi && (
            <div className={`${isRail ? 'pl-0 lg:pl-8 pr-0 lg:pr-2' : 'pl-8 pr-2'} py-1 space-y-1`}>
              <button
                onClick={() => handleSelectTab('promotions')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'promotions'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title={isLaundryMode ? 'Diskon & Kupon Promosi' : 'Diskon & Voucher'}
              >
                <span className="flex items-center gap-2">
                  <TicketPercent className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Diskon & Kupon Promosi' : 'Diskon & Voucher'}</span>
                </span>
              </button>
            </div>
          )}
        </div>

        {/* 7. Group: Pelanggan & Kasbon (CRM & Piutang) */}
        <div className="pt-1">
          <button
            onClick={() => toggleGroup('pelanggan')}
            className={`w-full text-left px-2.5 lg:px-3 py-2 rounded-xl font-bold flex items-center ${
              isRail ? 'justify-center lg:justify-between' : 'justify-between'
            } transition-colors ${
              activeParentGroup === 'pelanggan'
                ? 'bg-blue-50/80 text-blue-950 font-black ring-1 ring-blue-200/60'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
            title={isLaundryMode ? 'Pelanggan & Piutang' : 'Pelanggan & Kasbon'}
          >
            <span className="flex items-center gap-2">
              <Users className={`w-5 h-5 lg:w-4 lg:h-4 shrink-0 transition-colors ${
                activeParentGroup === 'pelanggan' ? 'text-blue-900' : 'text-slate-500'
              }`} />
              <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Pelanggan & Piutang' : 'Pelanggan & Kasbon'}</span>
            </span>
            <span className={isRail ? 'hidden lg:inline' : 'inline'}>
              {openGroups.pelanggan ? (
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 ${activeParentGroup === 'pelanggan' ? 'text-blue-900' : 'text-slate-400'}`} />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              )}
            </span>
          </button>
          {openGroups.pelanggan && (
            <div className={`${isRail ? 'pl-0 lg:pl-8 pr-0 lg:pr-2' : 'pl-8 pr-2'} py-1 space-y-1`}>
              <button
                onClick={() => handleSelectTab('customers', 'directory')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'customers' && currentSubTab !== 'debts'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title={isLaundryMode ? 'Direktori Pelanggan & Alamat' : 'Direktori Pelanggan'}
              >
                <span className="flex items-center gap-2">
                  <Users className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Direktori Pelanggan & Alamat' : 'Direktori Pelanggan'}</span>
                </span>
              </button>
              <button
                onClick={() => handleSelectTab('customers', 'debts')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'customers' && currentSubTab === 'debts'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title={isLaundryMode ? 'Buku Piutang & Bayar Nanti' : 'Buku Kasbon & Piutang'}
              >
                <span className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Buku Piutang & Bayar Nanti' : 'Buku Kasbon & Piutang'}</span>
                </span>
              </button>
            </div>
          )}
        </div>

        {/* 8. Group: Manajemen Staf */}
        <div className="pt-1">
          <button
            onClick={() => toggleGroup('staf')}
            className={`w-full text-left px-2.5 lg:px-3 py-2 rounded-xl font-bold flex items-center ${
              isRail ? 'justify-center lg:justify-between' : 'justify-between'
            } transition-colors ${
              activeParentGroup === 'staf'
                ? 'bg-blue-50/80 text-blue-950 font-black ring-1 ring-blue-200/60'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
            title={isLaundryMode ? 'Manajemen Staf & Operator' : 'Manajemen Staf'}
          >
            <span className="flex items-center gap-2">
              <UserCog className={`w-5 h-5 lg:w-4 lg:h-4 shrink-0 transition-colors ${
                activeParentGroup === 'staf' ? 'text-blue-900' : 'text-slate-500'
              }`} />
              <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Manajemen Staf & Operator' : 'Manajemen Staf'}</span>
            </span>
            <span className={isRail ? 'hidden lg:inline' : 'inline'}>
              {openGroups.staf ? (
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 ${activeParentGroup === 'staf' ? 'text-blue-900' : 'text-slate-400'}`} />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              )}
            </span>
          </button>
          {openGroups.staf && (
            <div className={`${isRail ? 'pl-0 lg:pl-8 pr-0 lg:pr-2' : 'pl-8 pr-2'} py-1 space-y-1`}>
              <button
                onClick={() => handleSelectTab('staff_users')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'staff_users' || activeTab === 'users'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title={isLaundryMode ? 'Kelola Staf & Operator' : 'Kelola Staf'}
              >
                <span className="flex items-center gap-2">
                  <UserCog className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Kelola Staf & Operator' : 'Kelola Staf'}</span>
                </span>
              </button>
              <button
                onClick={() => handleSelectTab('staff_roles')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'staff_roles'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title={isLaundryMode ? 'Akses & Peran Operator' : 'Akses & Peran'}
              >
                <span className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Akses & Peran Operator' : 'Akses & Peran'}</span>
                </span>
              </button>

              {isLaundryMode && (
                <button
                  onClick={() => handleSelectTab('laundry_commissions')}
                  className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                    isRail ? 'justify-center lg:justify-between' : 'justify-between'
                  } ${
                    activeTab === 'laundry_commissions'
                      ? 'bg-blue-900 text-white font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                  title="Komisi Staf &amp; Kurir"
                >
                  <span className="flex items-center gap-2">
                    <Award className="w-4 h-4 shrink-0 lg:hidden text-amber-500" />
                    <span className={isRail ? 'hidden lg:inline' : 'inline'}>Komisi Staf &amp; Kurir</span>
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* 9. Group: Pengaturan Toko */}
        <div className="pt-1">
          <button
            onClick={() => toggleGroup('pengaturan')}
            className={`w-full text-left px-2.5 lg:px-3 py-2 rounded-xl font-bold flex items-center ${
              isRail ? 'justify-center lg:justify-between' : 'justify-between'
            } transition-colors ${
              activeParentGroup === 'pengaturan'
                ? 'bg-blue-50/80 text-blue-950 font-black ring-1 ring-blue-200/60'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
            title="Pengaturan Toko"
          >
            <span className="flex items-center gap-2">
              <Settings className={`w-5 h-5 lg:w-4 lg:h-4 shrink-0 transition-colors ${
                activeParentGroup === 'pengaturan' ? 'text-blue-900' : 'text-slate-500'
              }`} />
              <span className={isRail ? 'hidden lg:inline' : 'inline'}>Pengaturan Toko</span>
            </span>
            <span className={isRail ? 'hidden lg:inline' : 'inline'}>
              {openGroups.pengaturan ? (
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 ${activeParentGroup === 'pengaturan' ? 'text-blue-900' : 'text-slate-400'}`} />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              )}
            </span>
          </button>
          {openGroups.pengaturan && (
            <div className={`${isRail ? 'pl-0 lg:pl-8 pr-0 lg:pr-2' : 'pl-8 pr-2'} py-1 space-y-1`}>
              <button
                onClick={() => handleSelectTab('settings_receipt')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'settings_receipt'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title="Format Struk & Tag Pakaian"
              >
                <span className="flex items-center gap-2">
                  {isLaundryMode ? (
                    <Printer className="w-4 h-4 shrink-0 lg:hidden" />
                  ) : (
                    <Receipt className="w-4 h-4 shrink-0 lg:hidden" />
                  )}
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Format Struk & Tag Pakaian' : 'Format Struk Kasir'}</span>
                </span>
              </button>
              <button
                onClick={() => handleSelectTab('settings_payment')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'settings_payment'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title="Metode Pembayaran & QRIS"
              >
                <span className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>Metode Pembayaran &amp; QRIS</span>
                </span>
              </button>
              <button
                onClick={() => handleSelectTab('settings_taxes')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'settings_taxes'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title={isLaundryMode ? 'Pajak (PPN) & Biaya Layanan' : isRetailMode ? 'Pajak (PPN) & Biaya' : 'Pajak (PB1) & Biaya Layanan'}
              >
                <span className="flex items-center gap-2">
                  <Percent className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>
                    {isLaundryMode ? 'Pajak (PPN) & Biaya Layanan' : isRetailMode ? 'Pajak (PPN) & Biaya' : 'Pajak (PB1) & Biaya Layanan'}
                  </span>
                </span>
              </button>
              {isFnbMode && (
                <button
                  onClick={() => handleSelectTab('settings_channels')}
                  className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                    activeTab === 'settings_channels'
                      ? 'bg-blue-900 text-white font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                  }`}
                >
                  <span>Kanal Penjualan &amp; Mitra</span>
                </button>
              )}
              <button
                onClick={() => handleSelectTab('settings_loyalty')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'settings_loyalty'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title="Program Member & Poin"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Program Member & Poin' : 'Program Loyalitas & Poin'}</span>
                </span>
              </button>
              <button
                onClick={() => handleSelectTab('outlets')}
                className={`w-full text-left py-1.5 px-2 lg:px-2.5 rounded-lg text-xs transition-colors flex items-center ${
                  isRail ? 'justify-center lg:justify-between' : 'justify-between'
                } ${
                  activeTab === 'outlets'
                    ? 'bg-blue-900 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
                }`}
                title="Daftar Toko & Workshop"
              >
                <span className="flex items-center gap-2">
                  <Store className="w-4 h-4 shrink-0 lg:hidden" />
                  <span className={isRail ? 'hidden lg:inline' : 'inline'}>{isLaundryMode ? 'Daftar Toko & Workshop' : 'Profil & Outlet Toko'}</span>
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Akses Cepat Pasang PWA di Sidebar */}
        <div className="pt-3 mt-3 border-t border-slate-200">
          <PwaInstallButton className={isRail ? 'hidden lg:flex w-full justify-center' : 'w-full justify-center'} />
        </div>
      </div>
    );
  };

  return (
    <div className="h-screen bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-blue-600 selection:text-white overflow-hidden">
      {/* =========================================================================
          TOP HEADER BAR (WELL POS ENTERPRISE MULTI-STORE NAV)
          ========================================================================= */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-xs h-14 sm:h-16 shrink-0 px-3 sm:px-6 flex items-center justify-between">
        {/* Left: Mobile Hamburger & Brand & Store Selector */}
        <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1 mr-2">
          {/* Hamburger Menu Trigger for 6.8" Smartphone Portrait */}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="md:hidden p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
            title="Buka Menu Navigasi"
            aria-label="Buka Menu Navigasi"
          >
            <Menu className="w-5 h-5 text-slate-700" />
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <WellPosLogo size="sm" />
            <span className="text-sm sm:text-base font-black tracking-tight text-blue-950 hidden sm:inline">
              WELL POS
            </span>
          </div>

          <div className="h-5 w-px bg-slate-200 hidden sm:block" />

          {/* Tombol Akses Owner Portal & Multi-Bisnis (Khusus OWNER / ADMIN) */}
          {(user.role === 'OWNER' || user.role === 'ADMIN') && onOpenOwnerPortal && (
            <button
              type="button"
              onClick={() => onOpenOwnerPortal('businesses')}
              className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl border border-blue-200 bg-blue-50/80 hover:bg-blue-100 text-blue-900 text-xs font-bold transition-all shadow-xs shrink-0 cursor-pointer"
              title="Buka Owner Portal & Kelola Bisnis"
            >
              <Building2 className="w-3.5 h-3.5 text-blue-800 shrink-0" />
              <span className="hidden sm:inline">Owner Portal</span>
              {activeBusiness && (
                <span className="hidden xl:inline text-[10px] bg-blue-200 text-blue-950 px-1.5 py-0.5 rounded font-black max-w-[100px] truncate">
                  {activeBusiness.name}
                </span>
              )}
            </button>
          )}

          {/* Store & Warehouse Dropdown Selector */}
          {(() => {
            const storeOutlets = outlets.filter((o) => !o.isWarehouse);
            const warehouses = outlets.filter((o) => o.isWarehouse);
            const isWarehouseActive = !!activeOutlet?.isWarehouse;

            return (
              <div className="relative min-w-0">
                <button
                  onClick={() => setStoreDropdownOpen(!storeDropdownOpen)}
                  className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-bold transition-all shadow-xs max-w-full ${
                    isWarehouseActive
                      ? 'border-indigo-200 bg-indigo-50/80 hover:bg-indigo-100 text-indigo-950'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                  }`}
                >
                  {isWarehouseActive ? (
                    <Warehouse className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-emerald-200 shrink-0" />
                  )}
                  <span className="max-w-[95px] xs:max-w-[130px] sm:max-w-[200px] truncate">
                    {activeOutlet?.name || (storeOutlets[0]?.name ?? 'Pilih Toko')}
                  </span>
                  {isWarehouseActive ? (
                    <span className="text-[10px] bg-indigo-200/80 text-indigo-900 px-1.5 py-0.5 rounded font-black shrink-0">
                      Gudang
                    </span>
                  ) : isLaundryMode ? (
                    <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded font-bold shrink-0 flex items-center gap-1">
                      <span>🧺</span>
                      <span className="hidden xs:inline">Laundry</span>
                    </span>
                  ) : null}
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                </button>

                {storeDropdownOpen && (
                  <>
                    {/* Backdrop to close when tapping outside */}
                    <div
                      className="fixed inset-0 z-40 bg-black/20 sm:bg-transparent"
                      onClick={() => setStoreDropdownOpen(false)}
                    />
                    <div className="fixed sm:absolute left-3 right-3 sm:left-0 sm:right-auto top-[58px] sm:top-full mt-0 sm:mt-2 w-auto sm:w-80 max-w-[calc(100vw-1.5rem)] sm:max-w-sm max-h-[85vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 p-2 text-xs space-y-1">
                      {isWarehouseActive && storeOutlets.length > 0 && (
                        <div className="pb-1.5 mb-1 border-b border-slate-100">
                          <button
                            onClick={() => {
                              onSelectOutlet(storeOutlets[0].id);
                              onTabChange('overview');
                              setStoreDropdownOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-950 font-bold flex items-center justify-between transition-colors"
                          >
                            <span className="flex items-center gap-2 truncate">
                              <Store className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                              <span className="truncate">Kembali ke Toko Penjualan</span>
                            </span>
                            <span className="text-[10px] text-indigo-700 font-black">↗</span>
                          </button>
                        </div>
                      )}

                      <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                        <span>Daftar Toko Penjualan</span>
                        <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-full font-bold">{storeOutlets.length} Toko</span>
                      </div>

                      {storeOutlets.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-slate-400 italic">Belum ada toko terdaftar</div>
                      ) : (
                        storeOutlets.map((outlet) => (
                          <button
                            key={outlet.id}
                            onClick={() => {
                              onSelectOutlet(outlet.id);
                              if (isWarehouseActive) {
                                onTabChange('overview');
                              }
                              setStoreDropdownOpen(false);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2 font-semibold transition-colors ${
                              activeOutlet?.id === outlet.id
                                ? 'bg-blue-50 text-blue-900 font-bold'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="truncate">{outlet.name}</span>
                            {activeOutlet?.id === outlet.id && (
                              <span className="text-[10px] bg-blue-900 text-white px-2 py-0.5 rounded-md font-bold shrink-0">
                                Aktif
                              </span>
                            )}
                          </button>
                        ))
                      )}

                      {/* Mode Pusat Logistik & Gudang */}
                      {warehouses.length > 0 && (
                        <div className="pt-1.5 border-t border-slate-100 space-y-1">
                          <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                            Pusat Pasokan &amp; Logistik
                          </div>
                          {warehouses.map((wh) => (
                            <button
                              key={wh.id}
                              onClick={() => {
                                onSelectOutlet(wh.id);
                                onTabChange('inventory');
                                setStoreDropdownOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 rounded-xl font-semibold flex items-center justify-between gap-2 transition-colors group ${
                                activeOutlet?.id === wh.id
                                  ? 'bg-indigo-100 text-indigo-950 font-bold'
                                  : 'text-slate-700 hover:bg-indigo-50/70'
                              }`}
                              title={`Buka Persediaan ${wh.name}`}
                            >
                              <span className="flex items-center gap-2 truncate min-w-0">
                                <Warehouse className="w-3.5 h-3.5 text-indigo-700 shrink-0 group-hover:scale-110 transition-transform" />
                                <span className="truncate text-slate-800 font-medium">{wh.name}</span>
                              </span>
                              <span className="text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded font-bold shrink-0">
                                {activeOutlet?.id === wh.id ? 'Aktif' : 'Buka Gudang'}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Kelola Toko & Pengaturan */}
                      <div className="pt-1.5 border-t border-slate-100 space-y-1">
                        {(user.role === 'OWNER' || user.role === 'ADMIN') && onOpenOwnerPortal && (
                          <button
                            onClick={() => {
                              setStoreDropdownOpen(false);
                              onOpenOwnerPortal('businesses');
                            }}
                            className="w-full text-left px-3 py-2 rounded-xl text-indigo-950 bg-indigo-50/70 hover:bg-indigo-100 font-bold flex items-center justify-between transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2">
                              <Building2 className="w-3.5 h-3.5 text-indigo-700" />
                              <span>Ganti Bisnis (Owner Portal)</span>
                            </span>
                            <span className="text-[10px] text-indigo-700 font-black">↗</span>
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setStoreDropdownOpen(false);
                            onTabChange('outlets');
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl text-blue-900 hover:bg-blue-50 font-bold flex items-center gap-2"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Kelola &amp; Tambah Toko</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })()}
        </div>

        {/* Right: Help, Lang, Notifications, Plan Badge, Profile & Logout */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {/* Action Button: Return to Store (if in Warehouse Mode) or Launch POS (if Store Mode) */}
          {activeOutlet?.isWarehouse ? (
            <button
              onClick={() => {
                const storeOutlets = outlets.filter((o) => !o.isWarehouse);
                if (storeOutlets.length > 0) {
                  onSelectOutlet(storeOutlets[0].id);
                  onTabChange('overview');
                }
              }}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-900 hover:bg-indigo-950 text-white text-xs font-black shadow-md shadow-indigo-900/20 transition-all active:scale-95"
              title="Beralih ke Toko Penjualan"
            >
              <Store className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kembali ke Toko</span>
            </button>
          ) : activeTab !== 'pos' ? (
            <button
              onClick={() => onTabChange('pos')}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black shadow-md shadow-emerald-600/20 transition-all active:scale-95"
              title={isLaundryMode ? 'Buka Kasir Laundry (POS)' : 'Buka Mesin Kasir'}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isLaundryMode ? 'Kasir Laundry' : 'Buka Kasir POS'}</span>
            </button>
          ) : null}

          {/* Quick Guide / SOP Icon */}
          {canViewGuide && activeTab !== 'guide' && (
            <button
              type="button"
              onClick={() => {
                if (onOpenGuide) onOpenGuide();
                else onTabChange('guide');
              }}
              title="Panduan & SOP Toko"
              className="hidden sm:flex p-2 rounded-xl text-slate-500 hover:text-blue-900 hover:bg-slate-100 transition-all items-center justify-center cursor-pointer shrink-0"
            >
              <BookOpen className="w-4 h-4 text-blue-900" />
            </button>
          )}

          {/* Notifications Dropdown (Khusus Pengumuman Resmi Superadmin Platform) */}
          <div className="relative" ref={notifDropdownRef}>
            <button
              type="button"
              onClick={() => {
                setNotifDropdownOpen((prev) => !prev);
                if (!notifDropdownOpen) {
                  fetchTenantNotifications();
                }
              }}
              title="Notifikasi & Pengumuman Superadmin"
              className={`p-2 rounded-xl transition-all relative cursor-pointer ${
                notifDropdownOpen
                  ? 'bg-blue-50 text-blue-600 ring-2 ring-blue-500/20'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-1.5 right-1.5 ring-2 ring-white animate-pulse" />
              )}
            </button>

            {notifDropdownOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden animate-fade-in text-slate-800">
                {/* Popover Header */}
                <div className="p-3.5 bg-slate-900 text-white flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-blue-600/30 flex items-center justify-center text-blue-400">
                      <Bell className="w-4 h-4 text-blue-300" />
                    </div>
                    <div>
                      <div className="text-xs font-black flex items-center gap-1.5">
                        <span>Notifikasi Sistem</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-blue-500/30 text-blue-300 border border-blue-400/30 font-bold">
                          Superadmin
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        {unreadCount > 0 ? `${unreadCount} pesan belum dibaca` : 'Semua pesan telah dibaca'}
                      </p>
                    </div>
                  </div>

                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllAsRead}
                      className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-300 hover:text-blue-200 text-[10px] font-bold transition-colors cursor-pointer"
                      title="Tandai semua notifikasi sudah dibaca"
                    >
                      <CheckCheck className="w-3 h-3" />
                      <span>Tandai Dibaca</span>
                    </button>
                  )}
                </div>

                {/* Banner Penjelasan Notifikasi */}
                <div className="px-3.5 py-2 bg-blue-50/70 border-b border-blue-100 flex items-start gap-2 text-[11px] text-blue-900">
                  <ShieldAlert className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                  <span>
                    Saluran resmi pengumuman pemeliharaan server, pembaruan aplikasi, dan informasi penting langsung dari Superadmin Well POS.
                  </span>
                </div>

                {/* List Notifikasi */}
                <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100">
                  {loadingNotifs && notifications.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      Memuat notifikasi sistem...
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="py-10 px-4 text-center">
                      <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-2">
                        <Bell className="w-5 h-5 text-slate-400" />
                      </div>
                      <p className="text-xs font-bold text-slate-700">Belum Ada Pengumuman</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Tidak ada jadwal pemeliharaan atau info terbaru dari Superadmin saat ini.
                      </p>
                    </div>
                  ) : (
                    notifications.map((item) => {
                      const isUnread = !readNotifIds.includes(item.id);
                      const isMaintenance = item.type === 'MAINTENANCE';
                      const isWarning = item.type === 'WARNING';
                      const isUpdate = item.type === 'UPDATE';

                      return (
                        <div
                          key={item.id}
                          className={`p-3.5 transition-colors relative hover:bg-slate-50/80 ${
                            isUnread ? 'bg-blue-50/20' : ''
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            {/* Type Icon Badge */}
                            <div
                              className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 text-xs ${
                                isMaintenance
                                  ? 'bg-amber-100 text-amber-800'
                                  : isWarning
                                  ? 'bg-rose-100 text-rose-800'
                                  : isUpdate
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              {isMaintenance && <Wrench className="w-3.5 h-3.5" />}
                              {isWarning && <AlertTriangle className="w-3.5 h-3.5" />}
                              {isUpdate && <Sparkles className="w-3.5 h-3.5" />}
                              {!isMaintenance && !isWarning && !isUpdate && <Info className="w-3.5 h-3.5" />}
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md ${
                                      isMaintenance
                                        ? 'bg-amber-100 text-amber-800'
                                        : isWarning
                                        ? 'bg-rose-100 text-rose-800'
                                        : isUpdate
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-blue-100 text-blue-800'
                                    }`}
                                  >
                                    {isMaintenance
                                      ? 'Maintenance'
                                      : isWarning
                                      ? 'Peringatan'
                                      : isUpdate
                                      ? 'Update Fitur'
                                      : 'Info Resmi'}
                                  </span>

                                  {item.target === 'SPECIFIC' && (
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-purple-100 text-purple-800">
                                      🎯 Khusus Toko Anda
                                    </span>
                                  )}
                                </div>

                                <span className="text-[10px] text-slate-400 shrink-0 font-medium">
                                  {new Date(item.createdAt).toLocaleDateString('id-ID', {
                                    day: 'numeric',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>

                              <h4 className="text-xs font-bold text-slate-900 leading-snug">
                                {item.title}
                              </h4>
                              <p className="text-[11px] text-slate-600 mt-1 leading-relaxed whitespace-pre-line">
                                {item.message}
                              </p>
                              <div className="mt-2 text-[9px] text-slate-400 font-semibold">
                                Diterbitkan oleh: {item.createdBy || 'Superadmin Platform'}
                              </div>
                            </div>

                            {isUnread && (
                              <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1" title="Belum dibaca" />
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Popover Footer */}
                <div className="p-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 text-[10px]">
                    Ada kendala? Hubungi <strong>support@wellpos.id</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotifDropdownOpen(false)}
                    className="text-xs font-bold text-slate-600 hover:text-slate-900 px-2 py-0.5 rounded hover:bg-slate-200 transition-colors"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Profile & Avatar */}
          <div className="flex items-center gap-2 pl-1.5 sm:pl-2 border-l border-slate-200">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-blue-900 text-white flex items-center justify-center text-xs font-black shrink-0">
              {user.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="hidden lg:block text-left text-xs">
              <p className="font-bold text-slate-800 leading-tight">{user.name}</p>
              <p className="text-[10px] text-slate-400 font-semibold">{user.role}</p>
            </div>
          </div>

          {/* Logout */}
          <button
            onClick={onLogout}
            title="Keluar Akun"
            className="hidden sm:flex p-1.5 sm:p-2 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 border border-slate-200 transition-all text-slate-600 cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* =========================================================================
          BODY LAYOUT: ACCORDION SIDEBAR + MAIN CONTENT + MOBILE DRAWER & BOTTOM BAR
      ========================================================================= */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Desktop Collapsible Accordion Sidebar (Icon-Rail on Tablet for Laundry Mode) */}
        <aside className={`border-r shrink-0 hidden md:flex flex-col justify-between overflow-y-auto text-xs sticky top-16 h-[calc(100vh-4rem)] scrollbar-thin scrollbar-thumb-slate-200 transition-all ${
          isLaundryMode ? 'w-20 lg:w-64 p-2 lg:p-3' : 'w-64 p-3'
        } ${
          activeOutlet?.isWarehouse ? 'bg-slate-50/70 border-indigo-100' : 'bg-white border-slate-200'
        }`}>
          <div>
            {/* Tablet Drawer Toggle Button (md: to lg:) */}
            {isLaundryMode && (
              <button
                type="button"
                onClick={() => setTabletDrawerOpen(true)}
                className="hidden md:flex lg:hidden w-full py-2 mb-2 rounded-xl bg-slate-100 hover:bg-blue-50 hover:text-blue-900 text-slate-600 flex-col items-center justify-center gap-0.5 text-[9px] font-bold transition-all cursor-pointer border border-slate-200/80 active:scale-95"
                title="Buka Menu Lengkap"
              >
                <PanelLeftOpen className="w-4 h-4 text-blue-900" />
                <span>Menu</span>
              </button>
            )}
            {renderNavContent()}
          </div>

          {/* Bottom Card / Support Hotline — Khusus Owner & Supervisor */}
          {canViewGuide && (
            <div className={`p-3 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] text-slate-500 space-y-1 mt-4 ${
              isLaundryMode ? 'hidden lg:block' : 'block'
            }`}>
              <p className="font-bold text-slate-800">
                {activeOutlet?.isWarehouse ? 'Mode Gudang Logistik' : 'Butuh Bantuan?'}
              </p>
              <p>
                {activeOutlet?.isWarehouse
                  ? 'Terhubung langsung dengan alokasi pasokan seluruh toko / outlet.'
                  : 'Customer Support 24/7 aktif mendampingi operasional toko Anda.'}
              </p>
              <button
                onClick={() => onTabChange('guide')}
                className="w-full mt-1.5 py-1 px-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold text-[10px] flex items-center justify-center gap-1 transition-colors cursor-pointer"
              >
                <BookOpen className="w-3 h-3 text-blue-800" />
                <span>Buka Panduan Lengkap</span>
              </button>
            </div>
          )}
        </aside>

        {/* Tablet Overlay Drawer (md: to lg:) */}
        {tabletDrawerOpen && (
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 hidden md:block lg:hidden transition-opacity"
            onClick={() => setTabletDrawerOpen(false)}
          />
        )}
        <div
          className={`fixed inset-y-0 left-0 w-64 bg-white z-50 hidden md:flex lg:hidden flex-col shadow-2xl border-r border-slate-200 transition-transform duration-300 ease-in-out ${
            tabletDrawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Header Drawer Tablet */}
          <div className="p-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/90 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-blue-900 text-white flex items-center justify-center font-bold text-xs">
                <Store className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-blue-950 truncate">
                  {activeOutlet?.name || 'WELL POS'}
                </div>
                <div className="text-[10px] text-slate-500 font-bold">
                  {isLaundryMode ? 'Outlet Laundry' : 'Toko Penjualan'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTabletDrawerOpen(false)}
              className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
              title="Tutup Menu"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 text-xs">
            {renderNavContent(() => setTabletDrawerOpen(false))}
          </div>
        </div>

        {/* Mobile Off-Canvas Drawer Backdrop */}
        {mobileDrawerOpen && (
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 md:hidden transition-opacity"
            onClick={() => setMobileDrawerOpen(false)}
          />
        )}

        {/* Mobile Off-Canvas Drawer Panel (Optimized for 6.8" Smartphone Portrait) */}
        <div
          className={`fixed inset-y-0 left-0 w-[84vw] max-w-[320px] bg-white z-50 md:hidden flex flex-col shadow-2xl border-r border-slate-200 transition-transform duration-300 ease-in-out ${
            mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Drawer Top Header */}
          <div
            className="p-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/90 shrink-0"
            style={{ paddingTop: 'max(14px, env(safe-area-inset-top, 0px))' }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-blue-950 text-white flex items-center justify-center font-black shadow-xs shrink-0">
                <Store className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-blue-950 truncate">
                  {activeOutlet?.name || 'WELL POS'}
                </div>
                <div className="text-[10px] text-slate-500 font-bold flex items-center gap-1">
                  <span className={`w-1.5 h-1.5 rounded-full ${activeOutlet?.isWarehouse ? 'bg-indigo-500' : 'bg-emerald-500'}`} />
                  <span>{activeOutlet?.isWarehouse ? 'Pusat Logistik Gudang' : isLaundryMode ? 'Outlet Laundry' : 'Toko Penjualan'}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
              title="Tutup Menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Shortcut Ganti Bisnis di Mobile Drawer (Khusus OWNER / ADMIN) */}
          {(user.role === 'OWNER' || user.role === 'ADMIN') && onOpenOwnerPortal && (
            <div className="p-3 bg-indigo-50/60 border-b border-indigo-100 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  onOpenOwnerPortal('businesses');
                }}
                className="w-full py-2 px-3 rounded-xl bg-white border border-indigo-200 text-indigo-950 font-bold text-xs flex items-center justify-between shadow-xs hover:bg-indigo-50 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Building2 className="w-3.5 h-3.5 text-indigo-700" />
                  <span>Ganti Bisnis (Owner Portal)</span>
                </span>
                <span className="text-[10px] text-indigo-700 font-black">↗</span>
              </button>
            </div>
          )}

          {/* Quick Primary Action: ⚡ Buka Terminal Kasir / Terima Cucian */}
          {activeOutlet && !activeOutlet.isWarehouse && (
            <div className="p-3 bg-blue-50/60 border-b border-blue-100 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onTabChange('pos');
                  setMobileDrawerOpen(false);
                }}
                className={`w-full py-2.5 px-3 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-98 cursor-pointer ${
                  activeTab === 'pos'
                    ? 'bg-blue-950 text-white ring-2 ring-blue-500'
                    : 'bg-gradient-to-r from-blue-900 via-indigo-900 to-blue-950 text-white'
                }`}
              >
                {isLaundryMode ? (
                  <>
                    <CreditCard className="w-4 h-4" />
                    <span>Kasir Laundry (POS)</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
                    <span>Buka Terminal Kasir (POS)</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Drawer Scrollable Content */}
          <div className="flex-1 overflow-y-auto p-3 text-xs space-y-1 scrollbar-thin">
            {renderNavContent(() => setMobileDrawerOpen(false))}
          </div>

          {/* Drawer Footer User Profile & Actions */}
          <div
            className="p-3 border-t border-slate-200 bg-slate-50/90 shrink-0 space-y-2"
            style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))' }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-full bg-blue-900 text-white flex items-center justify-center text-[10px] font-black shrink-0">
                  {user.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 truncate">{user.name}</p>
                  <p className="text-[10px] text-slate-400 font-semibold">{user.role}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={onLogout}
                  title="Keluar Akun"
                  className="p-1.5 rounded-lg bg-white hover:bg-rose-50 hover:text-rose-600 text-slate-600 border border-slate-200 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Main Content Pane */}
        <div className={`flex-1 overflow-y-auto ${activeTab === 'pos' ? 'p-0 sm:p-4' : 'p-3 sm:p-8 pb-28 sm:pb-8'}`}>
          <div className={['pos', 'laundry_queue', 'laundry_production'].includes(activeTab) ? 'max-w-[1600px] mx-auto' : 'max-w-6xl mx-auto'}>
            <QuotaAlertBanner
              user={user}
              onOpenOwnerPortal={onOpenOwnerPortal}
            />
            {children}
          </div>
        </div>

        {/* Ergonomic Mobile Bottom Navigation Bar (Prime Thumb Zone) - Hidden when in POS */}
        {activeTab !== 'pos' && (
          <nav
            className="fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t border-slate-200 z-30 px-3 py-1.5 flex items-center justify-around shadow-lg md:hidden"
            style={{ paddingBottom: 'max(6px, env(safe-area-inset-bottom, 0px))' }}
          >
            {activeOutlet?.isWarehouse ? (
              /* Bottom Nav: Mode Gudang */
              <>
                <button
                  type="button"
                  onClick={() => onTabChange('inventory')}
                  className={`flex flex-col items-center justify-center gap-0.5 min-w-[54px] py-1 transition-colors active:scale-95 cursor-pointer ${
                    activeTab === 'inventory' ? 'text-indigo-900 font-black' : 'text-slate-500 hover:text-slate-800 font-medium'
                  }`}
                >
                  <Boxes className="w-5 h-5" />
                  <span className="text-[10px]">Stok</span>
                </button>

                <button
                  type="button"
                  onClick={() => onTabChange('stock_movements')}
                  className={`flex flex-col items-center justify-center gap-0.5 min-w-[54px] py-1 transition-colors active:scale-95 cursor-pointer ${
                    activeTab === 'stock_movements' ? 'text-indigo-900 font-black' : 'text-slate-500 hover:text-slate-800 font-medium'
                  }`}
                >
                  <ClipboardList className="w-5 h-5" />
                  <span className="text-[10px]">Mutasi</span>
                </button>

                <button
                  type="button"
                  onClick={() => onTabChange('purchase_orders')}
                  className={`flex flex-col items-center justify-center gap-0.5 min-w-[54px] py-1 transition-colors active:scale-95 cursor-pointer ${
                    activeTab === 'purchase_orders' ? 'text-indigo-900 font-black' : 'text-slate-500 hover:text-slate-800 font-medium'
                  }`}
                >
                  <Package className="w-5 h-5" />
                  <span className="text-[10px]">PO</span>
                </button>

                <button
                  type="button"
                  onClick={() => onTabChange('suppliers')}
                  className={`flex flex-col items-center justify-center gap-0.5 min-w-[54px] py-1 transition-colors active:scale-95 cursor-pointer ${
                    activeTab === 'suppliers' ? 'text-indigo-900 font-black' : 'text-slate-500 hover:text-slate-800 font-medium'
                  }`}
                >
                  <Users className="w-5 h-5" />
                  <span className="text-[10px]">Pemasok</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const storeOutlets = outlets.filter((o) => !o.isWarehouse);
                    if (storeOutlets.length > 0) {
                      onSelectOutlet(storeOutlets[0].id);
                      onTabChange('overview');
                    }
                  }}
                  className="flex flex-col items-center justify-center gap-0.5 min-w-[54px] py-1 text-indigo-700 hover:text-indigo-950 transition-colors active:scale-95 cursor-pointer"
                >
                  <Store className="w-5 h-5" />
                  <span className="text-[10px] font-bold">Ke Toko</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  className="flex flex-col items-center justify-center gap-0.5 min-w-[54px] py-1 text-slate-600 hover:text-slate-900 transition-colors active:scale-95 cursor-pointer"
                >
                  <Menu className="w-5 h-5" />
                  <span className="text-[10px]">Menu</span>
                </button>
              </>
            ) : isLaundryMode ? (
              /* Bottom Nav: Mode Laundry Mobile-First (Bento + SuperApp Navbar) */
              <div className="flex items-center justify-between w-full max-w-sm mx-auto relative px-2">
                {/* Tab 1: Beranda Bento Hub */}
                <button
                  type="button"
                  onClick={() => onTabChange('overview')}
                  className={`flex flex-col items-center justify-center gap-0.5 min-w-[50px] py-1 transition-colors active:scale-95 cursor-pointer ${
                    activeTab === 'overview' ? 'text-blue-900 font-black' : 'text-slate-500 hover:text-slate-800 font-medium'
                  }`}
                >
                  <LayoutDashboard className="w-5 h-5" />
                  <span className="text-[10px]">Beranda</span>
                </button>

                {/* Tab 2: Workshop Stasiun Mesin */}
                <button
                  type="button"
                  onClick={() => onTabChange('laundry_production')}
                  className={`flex flex-col items-center justify-center gap-0.5 min-w-[50px] py-1 transition-colors active:scale-95 cursor-pointer ${
                    activeTab === 'laundry_production' ? 'text-blue-900 font-black' : 'text-slate-500 hover:text-slate-800 font-medium'
                  }`}
                >
                  <Shirt className="w-5 h-5" />
                  <span className="text-[10px]">Workshop</span>
                </button>

                {/* Central Elevated Action: Buka Menu Kasir Resmi */}
                <div className="relative -top-4 flex flex-col items-center px-1">
                  <button
                    type="button"
                    onClick={() => onTabChange('pos')}
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg active:scale-95 transition-transform cursor-pointer border-2 border-white ${
                      activeTab === 'pos'
                        ? 'bg-blue-950 text-amber-300 shadow-blue-950/40'
                        : 'bg-blue-900 hover:bg-blue-800 text-white shadow-blue-900/40'
                    }`}
                    title="Buka Menu Kasir Laundry"
                  >
                    <Zap className="w-6 h-6 fill-amber-300 text-amber-300" />
                  </button>
                  <span className="text-[9px] font-black text-blue-900 mt-0.5">Kasir</span>
                </div>

                {/* Tab 3: Rak Simpan */}
                <button
                  type="button"
                  onClick={() => onTabChange('laundry_racks')}
                  className={`flex flex-col items-center justify-center gap-0.5 min-w-[50px] py-1 transition-colors active:scale-95 cursor-pointer ${
                    activeTab === 'laundry_racks' ? 'text-blue-900 font-black' : 'text-slate-500 hover:text-slate-800 font-medium'
                  }`}
                >
                  <Archive className="w-5 h-5" />
                  <span className="text-[10px]">Rak</span>
                </button>

                {/* Tab 4: Menu Lainnya (Drawer) */}
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  className="flex flex-col items-center justify-center gap-0.5 min-w-[50px] py-1 text-slate-500 hover:text-slate-800 transition-colors active:scale-95 cursor-pointer"
                >
                  <Menu className="w-5 h-5" />
                  <span className="text-[10px]">Menu</span>
                </button>
              </div>
            ) : (
              /* Bottom Nav: Mode Toko Penjualan */
              <>
                <button
                  type="button"
                  onClick={() => onTabChange('pos')}
                  className="flex flex-col items-center justify-center gap-0.5 min-w-[54px] py-1 text-slate-600 hover:text-blue-900 transition-colors active:scale-95 cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-xl bg-blue-900 text-white flex items-center justify-center shadow-xs">
                    <Zap className="w-4 h-4 fill-amber-300 text-amber-300" />
                  </div>
                  <span className="text-[10px] font-extrabold text-blue-950">Kasir</span>
                </button>

                <button
                  type="button"
                  onClick={() => onTabChange('overview')}
                  className={`flex flex-col items-center justify-center gap-0.5 min-w-[54px] py-1 transition-colors active:scale-95 cursor-pointer ${
                    activeTab === 'overview' ? 'text-blue-900 font-black' : 'text-slate-500 hover:text-slate-800 font-medium'
                  }`}
                >
                  <LayoutDashboard className="w-5 h-5" />
                  <span className="text-[10px]">Ringkasan</span>
                </button>

                <button
                  type="button"
                  onClick={() => onTabChange('orders')}
                  className={`flex flex-col items-center justify-center gap-0.5 min-w-[54px] py-1 transition-colors active:scale-95 cursor-pointer ${
                    activeTab === 'orders' ? 'text-blue-900 font-black' : 'text-slate-500 hover:text-slate-800 font-medium'
                  }`}
                >
                  <ClipboardList className="w-5 h-5" />
                  <span className="text-[10px]">Pesanan</span>
                </button>

                <button
                  type="button"
                  onClick={() => onTabChange('inventory')}
                  className={`flex flex-col items-center justify-center gap-0.5 min-w-[54px] py-1 transition-colors active:scale-95 cursor-pointer ${
                    activeTab === 'inventory' ? 'text-blue-900 font-black' : 'text-slate-500 hover:text-slate-800 font-medium'
                  }`}
                >
                  <Boxes className="w-5 h-5" />
                  <span className="text-[10px]">Stok</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  className="flex flex-col items-center justify-center gap-0.5 min-w-[54px] py-1 text-slate-600 hover:text-blue-900 transition-colors active:scale-95 cursor-pointer"
                >
                  <Menu className="w-5 h-5" />
                  <span className="text-[10px]">Menu</span>
                </button>
              </>
            )}
          </nav>
        )}
        {/* Floating Contextual Guide Widget (SOP Bantuan Cepat) — Khusus Owner & Supervisor (Sembunyikan di tab POS agar tidak menutupi cart, dan sembunyikan di mobile agar tidak bertabrakan dengan mobile nav) */}
        {canViewGuide && activeTab !== 'pos' && (
          <div className="hidden md:block">
            <FloatingGuideWidget
              activeTab={activeTab}
              isLaundryMode={isLaundryMode}
              onOpenGuide={(sec) => {
                if (onOpenGuide) onOpenGuide(sec);
                else onTabChange('guide');
              }}
            />
          </div>
        )}

        {/* Khusus Mode Laundry: Modal Drop-off Cepat & Struk Tag Thermal */}
        {isLaundryMode && (
          <>
            <LaundryQuickDropoffModal
              isOpen={quickDropoffOpen}
              onClose={() => setQuickDropoffOpen(false)}
              activeOutlet={activeOutlet}
              currentUser={user}
              onOrderCreated={(newOrder) => {
                setQuickDropoffOpen(false);
                setReceiptModalOrder(newOrder);
              }}
              onOpenFullPos={() => {
                setQuickDropoffOpen(false);
                onTabChange('pos');
              }}
            />

            <LaundryReceiptModal
              isOpen={Boolean(receiptModalOrder)}
              onClose={() => setReceiptModalOrder(null)}
              order={receiptModalOrder}
              outlet={activeOutlet}
              initialTab="RECEIPT"
              requireDropoffLabel={Boolean(
                receiptModalOrder &&
                  !receiptModalOrder.isLabelPrinted &&
                  ['DROP_OFF', 'LABEL', 'TAGGING'].includes(String(receiptModalOrder.currentStage || '').toUpperCase())
              )}
              onLabelConfirmed={() => {
                setReceiptModalOrder((prev) =>
                  prev
                    ? {
                        ...prev,
                        isLabelPrinted: true,
                        currentStage: 'LABEL' as any,
                        completedStageKeys: Array.from(
                          new Set([...(prev.completedStageKeys || ['DROP_OFF']), 'LABEL'])
                        ),
                      }
                    : prev
                );
              }}
            />
          </>
        )}

        {/* Modal Absensi Staf Khusus Workshop Laundry */}
        <StaffAttendanceModal
          isOpen={staffAttendanceModalOpen}
          onClose={() => setStaffAttendanceModalOpen(false)}
          activeOutlet={activeOutlet}
        />
      </div>
    </div>
  );
};
