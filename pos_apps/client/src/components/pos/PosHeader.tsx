import React, { useState, useRef, useEffect } from 'react';
import {
  Store,
  Clock,
  Lock,
  FileText,
  Bookmark,
  Shield,
  UtensilsCrossed,
  ShoppingBag,
  Bike,
  QrCode,
  Globe,
  ChevronDown,
  ArrowDownCircle,
  Smartphone,
  Printer,
  UserCheck,
  Shirt,
  MoreHorizontal,
} from 'lucide-react';
import type { Outlet, SalesChannelConfig } from '../../types/outlet';
import { normalizeSalesChannels } from '../../types/outlet';
import type { Shift } from '../../types/shift';
import type { OrderChannel } from '../../types/order';
import { Button, Badge } from '../ui';
import { PwaInstallButton } from '../PwaInstallBanner';
import { ThermalPrinterModal } from './ThermalPrinterModal';
import { useThermalPrinterHub } from '../../hooks/useThermalPrinterHub';
import { resolveBusinessVertical } from '../../utils/businessType';

export interface PosHeaderProps {
  activeOutlet?: Outlet | null;
  currentShift: Shift | null;
  orderChannel: OrderChannel;
  onChangeOrderChannel: (channel: OrderChannel) => void;
  heldOrdersCount: number;
  onOpenHeldOrders: () => void;
  openTabsCount?: number;
  onOpenOpenTabs?: () => void;
  qrOrdersCount?: number;
  onOpenQrOrders?: () => void;
  onOpenStartShift: () => void;
  onOpenCloseShift: () => void;
  onOpenXReport: () => void;
  onOpenCashExpense?: () => void;
  onOpenSupervisorFees?: () => void;
  currentUserRole?: string;
  channelsConfig?: SalesChannelConfig[];
  onToggleHandheldMode?: () => void;
  onOpenAttendance?: () => void;
  currentUser?: { name?: string; role?: string; email?: string } | null;
  onLogout?: () => void;
  isRetailMode?: boolean;
}

export const PosHeader: React.FC<PosHeaderProps> = ({
  activeOutlet,
  currentShift,
  orderChannel,
  onChangeOrderChannel,
  heldOrdersCount,
  onOpenHeldOrders,
  openTabsCount = 0,
  onOpenOpenTabs,
  qrOrdersCount = 0,
  onOpenQrOrders,
  onOpenStartShift,
  onOpenCloseShift,
  onOpenXReport,
  onOpenCashExpense,
  onOpenSupervisorFees,
  currentUserRole,
  channelsConfig,
  onToggleHandheldMode,
  onOpenAttendance,
  currentUser,
  onLogout,
  isRetailMode: propIsRetailMode,
}) => {
  const [onlineDropdownOpen, setOnlineDropdownOpen] = useState(false);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const printerHub = useThermalPrinterHub();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const moreActionsRef = useRef<HTMLDivElement>(null);
  const resolvedVertical = resolveBusinessVertical(activeOutlet, currentUser);
  const isLaundryMode = resolvedVertical === 'LAUNDRY';
  const isRetailMode = propIsRetailMode ?? resolvedVertical === 'RETAIL';

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOnlineDropdownOpen(false);
      }
      if (moreActionsRef.current && !moreActionsRef.current.contains(e.target as Node)) {
        setMoreActionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const allChannels: SalesChannelConfig[] = normalizeSalesChannels(
    channelsConfig && channelsConfig.length > 0 ? channelsConfig : activeOutlet?.channelsConfig
  );

  const directChannels = allChannels.filter(
    (c) => c.group === 'OFFLINE_DIRECT' && c.isActive
  );

  const onlineChannels = allChannels.filter(
    (c) => c.group === 'ONLINE_DELIVERY' && c.isActive
  );

  const isOnlineSelected = onlineChannels.some((c) => c.code === orderChannel);
  const activeOnlineChannel = onlineChannels.find((c) => c.code === orderChannel);

  const channelIcons: Record<string, React.ReactNode> = {
    DINE_IN: isLaundryMode ? <Shirt className="w-3.5 h-3.5" /> : <UtensilsCrossed className="w-3.5 h-3.5" />,
    DIRECT_STORE: <Shirt className="w-3.5 h-3.5" />,
    TAKEAWAY: isLaundryMode ? <Shirt className="w-3.5 h-3.5" /> : <ShoppingBag className="w-3.5 h-3.5" />,
    DELIVERY: <Bike className="w-3.5 h-3.5" />,
    GOFOOD: <Bike className="w-3.5 h-3.5 text-rose-500" />,
    GRABFOOD: <Bike className="w-3.5 h-3.5 text-emerald-500" />,
    SHOPEEFOOD: <Bike className="w-3.5 h-3.5 text-orange-500" />,
    QR_MENU: <QrCode className="w-3.5 h-3.5" />,
  };

  const isSupervisorOrAbove = ['SUPERADMIN', 'OWNER', 'MANAGER', 'SUPERVISOR'].includes(
    currentUserRole?.toUpperCase() || ''
  );

  return (
    <div className="bg-white border-b border-slate-200/80 px-3 lg:px-4 py-2.5 lg:py-3 shrink-0 flex flex-wrap items-center justify-between gap-2 lg:gap-3 shadow-2xs">
      {/* Left: Outlet Identity & Shift Status */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-blue-900 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
          <Store className="w-4 h-4 shrink-0" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-black text-slate-900 tracking-tight truncate">
              {activeOutlet?.name || 'Outlet Utama'}
            </h2>
            {currentShift ? (
              <Badge variant="success" size="sm" dot>
                Shift Aktif
              </Badge>
            ) : (
              <Badge variant="warning" size="sm" dot>
                Shift Tutup
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
            <span>
              {currentShift
                ? `Modal: Rp ${(currentShift.startingCash || 0).toLocaleString('id-ID')}`
                : 'Belum buka shift'}
            </span>
            <span>•</span>
            <span className="font-extrabold text-blue-950 flex items-center gap-1 bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200/60">
              <UserCheck className="w-3 h-3 text-blue-900 shrink-0" />
              <span className="truncate max-w-[120px]">
                {currentShift?.cashier?.name || currentUser?.name || 'Kasir'}
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Middle: Order Channel Selector (Penjualan Langsung & Mitra Online Delivery / Mode Retail) */}
      {isRetailMode ? (
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/60">
          <button
            type="button"
            onClick={() => onChangeOrderChannel('RETAIL')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              orderChannel !== 'DELIVERY'
                ? 'bg-blue-900 text-white shadow-xs shadow-blue-900/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Penjualan Toko</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeOrderChannel('DELIVERY')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              orderChannel === 'DELIVERY'
                ? 'bg-blue-900 text-white shadow-xs shadow-blue-900/20'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <Bike className="w-3.5 h-3.5" />
            <span>Pengiriman</span>
          </button>
        </div>
      ) : (
      <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200/60">
        {/* Direct Channels */}
        {directChannels.map((ch) => {
          const isSelected = orderChannel === ch.code;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                setOnlineDropdownOpen(false);
                onChangeOrderChannel(ch.code as OrderChannel);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                isSelected
                  ? 'bg-blue-900 text-white shadow-xs shadow-blue-900/20'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              {channelIcons[ch.code] || (isLaundryMode ? <Shirt className="w-3.5 h-3.5" /> : <UtensilsCrossed className="w-3.5 h-3.5" />)}
              <span>{ch.name.split(' (')[0]}</span>
            </button>
          );
        })}

        {/* Separator */}
        {onlineChannels.length > 0 && <div className="h-4 w-px bg-slate-300 mx-0.5" />}

        {/* Mitra Online Delivery Dropdown */}
        {onlineChannels.length > 0 && (
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setOnlineDropdownOpen((prev) => !prev)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                isOnlineSelected
                  ? 'bg-blue-900 text-white shadow-xs shadow-blue-900/20'
                  : 'text-blue-900 hover:bg-blue-50/80 bg-white/70 border border-blue-200/60'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>
                {isOnlineSelected && activeOnlineChannel
                  ? `Mitra: ${activeOnlineChannel.name}`
                  : 'Mitra Online'}
              </span>
              <ChevronDown
                className={`w-3 h-3 transition-transform ${
                  onlineDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {onlineDropdownOpen && (
              <div className="absolute top-full right-0 sm:left-auto mt-1.5 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 z-50 animate-in fade-in zoom-in-95 duration-100 space-y-1">
                <div className="px-2.5 py-1 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                  Pilih Mitra Online Delivery
                </div>
                {onlineChannels.map((partner) => {
                  const isCurSelected = orderChannel === partner.code;
                  return (
                    <button
                      key={partner.id}
                      type="button"
                      onClick={() => {
                        onChangeOrderChannel(partner.code as OrderChannel);
                        setOnlineDropdownOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer text-left ${
                        isCurSelected
                          ? 'bg-blue-50 text-blue-950 font-black'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <div
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: partner.color || '#2563eb' }}
                        />
                        <span className="truncate">{partner.name}</span>
                      </div>
                      {partner.badge && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 shrink-0">
                          {partner.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* Right: Actions */}
      <div className="flex items-center flex-wrap gap-1.5 lg:gap-2">
        {/* Open Tabs / Tagihan Meja Terbuka (F&B Only) */}
        {onOpenOpenTabs && !isLaundryMode && !isRetailMode && (
          <Button
            variant={openTabsCount > 0 ? 'amber' : 'outline'}
            size="sm"
            icon={<UtensilsCrossed className="w-3.5 h-3.5" />}
            onClick={onOpenOpenTabs}
            className="relative text-xs whitespace-nowrap"
            title="Daftar Tagihan Meja Terbuka (Bayar Nanti)"
          >
            <span>Tagihan Meja</span>
            {openTabsCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center shrink-0 shadow-xs">
                {openTabsCount}
              </span>
            )}
          </Button>
        )}

        {/* QR Orders from Tables Toggle (F&B Only) */}
        {onOpenQrOrders && !isLaundryMode && !isRetailMode && (
          <Button
            variant={qrOrdersCount > 0 ? 'primary' : 'outline'}
            size="sm"
            icon={<QrCode className="w-3.5 h-3.5" />}
            onClick={onOpenQrOrders}
            className={`relative text-xs whitespace-nowrap ${qrOrdersCount > 0 ? 'animate-pulse' : ''}`}
            title="Tarik Pesanan Pelanggan dari Meja QR"
          >
            <span className="hidden lg:inline">Pesanan QR Meja</span>
            <span className="lg:hidden">QR Meja</span>
            {qrOrdersCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-white text-blue-900 text-[10px] font-black flex items-center justify-center shrink-0 shadow-xs">
                {qrOrdersCount}
              </span>
            )}
          </Button>
        )}

        {/* Held Orders Drawer Toggle */}
        <Button
          variant={heldOrdersCount > 0 ? 'amber' : 'outline'}
          size="sm"
          icon={<Bookmark className="w-3.5 h-3.5" />}
          onClick={onOpenHeldOrders}
          className="relative text-xs whitespace-nowrap"
        >
          <span className="hidden lg:inline">Tahan Pesanan</span>
          <span className="lg:hidden">Tahan</span>
          {heldOrdersCount > 0 && (
            <span className="w-4 h-4 rounded-full bg-slate-950 text-amber-400 text-[10px] font-black flex items-center justify-center shrink-0">
              {heldOrdersCount}
            </span>
          )}
        </Button>

        {/* Secondary Actions — Direct buttons on Wide Desktop (>= xl / 1280px) */}
        {isSupervisorOrAbove && onOpenSupervisorFees && (
          <Button
            variant="outline"
            size="sm"
            icon={<Shield className="w-3.5 h-3.5 text-blue-900" />}
            onClick={onOpenSupervisorFees}
            className="text-xs hidden xl:inline-flex"
            title="Kelola Pajak, Service Charge, & Biaya Antar"
          >
            <span>Biaya &amp; Pajak</span>
          </Button>
        )}

        <Button
          variant="outline"
          size="sm"
          icon={
            <div className="relative">
              <Printer className="w-3.5 h-3.5 text-blue-900" />
              {printerHub.isConnected && (
                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              )}
            </div>
          }
          onClick={() => setPrinterModalOpen(true)}
          className="text-xs hidden xl:inline-flex"
          title="Pengaturan &amp; Tes Koneksi Printer Kasir (Bluetooth, USB &amp; Laci)"
        >
          <span>
            {printerHub.isConnected ? (printerHub.connectionType === 'usb' ? 'Printer USB' : 'Printer BT') : 'Printer'}
          </span>
        </Button>

        <PwaInstallButton className="hidden xl:inline-flex" />

        {onToggleHandheldMode && (
          <Button
            variant="outline"
            size="sm"
            icon={<Smartphone className="w-3.5 h-3.5 text-blue-900" />}
            onClick={onToggleHandheldMode}
            className="text-xs hidden xl:inline-flex"
            title="Beralih ke Tampilan Handheld Smartphone (6.8 Inch)"
          >
            <span>Mode HP</span>
          </Button>
        )}

        {onOpenAttendance && (
          <Button
            variant="outline"
            size="sm"
            icon={<UserCheck className="w-3.5 h-3.5 text-indigo-700" />}
            onClick={onOpenAttendance}
            className="text-xs border-indigo-200 hover:bg-indigo-50 text-indigo-800 font-bold hidden xl:inline-flex"
            title="Absensi Kehadiran Staf (Kasir & Non-Kasir) Mandiri"
          >
            <span>Absensi Staf</span>
          </Button>
        )}

        {onLogout && (
          <Button
            variant="outline"
            size="sm"
            icon={<Lock className="w-3.5 h-3.5 text-amber-700" />}
            onClick={onLogout}
            className="text-xs border-amber-200 hover:bg-amber-50 text-amber-900 font-bold hidden xl:inline-flex"
            title="Kunci Layar / Ganti Kasir (PIN Lock)"
          >
            <span>Ganti Kasir</span>
          </Button>
        )}

        {currentShift && onOpenCashExpense && (
          <Button
            variant="outline"
            size="sm"
            icon={<ArrowDownCircle className="w-3.5 h-3.5 text-rose-600" />}
            onClick={onOpenCashExpense}
            className="text-xs border-rose-200 hover:bg-rose-50 text-rose-700 font-bold hidden xl:inline-flex"
            title="Catat Pengeluaran Uang Kasir (Petty Cash Out)"
          >
            <span>Kas Keluar</span>
          </Button>
        )}

        {currentShift && (
          <Button
            variant="outline"
            size="sm"
            icon={<FileText className="w-3.5 h-3.5 text-slate-600" />}
            onClick={onOpenXReport}
            className="text-xs hidden xl:inline-flex"
          >
            <span>X-Report</span>
          </Button>
        )}

        {/* Compact Secondary Actions Dropdown for Tablet / Medium Desktop (< xl) */}
        <div className="relative xl:hidden" ref={moreActionsRef}>
          <Button
            variant="outline"
            size="sm"
            icon={
              <div className="relative">
                <MoreHorizontal className="w-3.5 h-3.5 text-slate-700" />
                {printerHub.isConnected && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500" />
                )}
              </div>
            }
            onClick={() => setMoreActionsOpen((prev) => !prev)}
            className="text-xs whitespace-nowrap"
            title="Menu Aksi Kasir Lainnya (Printer, Kas Keluar, X-Report, Absensi, dll.)"
          >
            <span>Lainnya</span>
          </Button>

          {moreActionsOpen && (
            <div className="absolute top-full right-0 mt-1.5 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 z-50 animate-in fade-in zoom-in-95 duration-100 space-y-1">
              <div className="px-2.5 py-1 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                Alat &amp; Aksi Kasir
              </div>

              <button
                type="button"
                onClick={() => {
                  setMoreActionsOpen(false);
                  setPrinterModalOpen(true);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-left"
              >
                <span className="flex items-center gap-2">
                  <Printer className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                  <span>
                    {printerHub.isConnected
                      ? printerHub.connectionType === 'usb'
                        ? 'Printer USB'
                        : 'Printer BT'
                      : 'Printer'}
                  </span>
                </span>
                {printerHub.isConnected && (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                )}
              </button>

              {currentShift && onOpenCashExpense && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreActionsOpen(false);
                    onOpenCashExpense();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer text-left"
                >
                  <ArrowDownCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>Kas Keluar</span>
                </button>
              )}

              {currentShift && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreActionsOpen(false);
                    onOpenXReport();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-left"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>X-Report</span>
                </button>
              )}

              {isSupervisorOrAbove && onOpenSupervisorFees && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreActionsOpen(false);
                    onOpenSupervisorFees();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-left"
                >
                  <Shield className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                  <span>Biaya &amp; Pajak</span>
                </button>
              )}

              {onOpenAttendance && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreActionsOpen(false);
                    onOpenAttendance();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-indigo-800 hover:bg-indigo-50 transition-colors cursor-pointer text-left"
                >
                  <UserCheck className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                  <span>Absensi Staf</span>
                </button>
              )}

              {onToggleHandheldMode && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreActionsOpen(false);
                    onToggleHandheldMode();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-left"
                >
                  <Smartphone className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                  <span>Mode HP</span>
                </button>
              )}

              <div className="px-1 pt-0.5">
                <PwaInstallButton className="w-full justify-start" />
              </div>

              {onLogout && (
                <div className="pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreActionsOpen(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-amber-900 hover:bg-amber-50 transition-colors cursor-pointer text-left"
                  >
                    <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>Ganti Kasir</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Primary Shift Button (Always Visible) */}
        {currentShift ? (
          <Button
            variant="danger"
            size="sm"
            icon={<Lock className="w-3.5 h-3.5" />}
            onClick={onOpenCloseShift}
            className="text-xs whitespace-nowrap"
          >
            <span>Tutup Shift</span>
          </Button>
        ) : (
          <Button
            variant="success"
            size="sm"
            icon={<Clock className="w-3.5 h-3.5 text-emerald-100" />}
            onClick={onOpenStartShift}
            className="text-xs whitespace-nowrap"
          >
            <span>Buka Shift</span>
          </Button>
        )}
      </div>

      {/* Modal Pengaturan & Tes Printer Hardware Kasir */}
      <ThermalPrinterModal
        isOpen={printerModalOpen}
        onClose={() => setPrinterModalOpen(false)}
        defaultPaperSize={activeOutlet?.receiptConfig?.paperSize || '58mm'}
        isLaundryMode={isLaundryMode}
      />
    </div>
  );
};
