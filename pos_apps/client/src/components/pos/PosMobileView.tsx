import React, { useState, useMemo } from 'react';
import {
  Search,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  X,
  CreditCard,
  UtensilsCrossed,
  Clock,
  Ticket,
  PauseCircle,
  Menu,
  Monitor,
  Banknote,
  FileText,
  User,
  Package,
  Utensils,
  ChevronDown,
  Receipt,
  Lock,
  LogOut,
  Users,
  Bike,
  Printer,
  Camera,
  WifiOff,
  CloudUpload,
  RefreshCw,
  Tag,
  PercentCircle,
  Split,
  ChefHat,
  UserCheck,
} from 'lucide-react';
import type { Product, Category } from '../../types/product';
import type { CartItem, OrderChannel } from '../../types/order';
import { ORDER_CHANNEL_LABELS } from '../../types/order';
import type { Customer } from '../../types/customer';
import type { Outlet, OutletFee, SalesChannelConfig } from '../../types/outlet';
import { normalizeSalesChannels } from '../../types/outlet';
import type { Promotion, ActiveItemDiscount } from '../../types/promotion';
import type { Shift } from '../../types/shift';
import type { QrTable } from '../../types/qr_menu';
import { PwaInstallButton } from '../PwaInstallBanner';
import { ThermalPrinterModal } from './ThermalPrinterModal';
import { useThermalPrinterHub } from '../../hooks/useThermalPrinterHub';
import { getEffectiveItemPricing, getCartItemSubtotal } from '../../utils/pricing';
import { resolveBusinessVertical } from '../../utils/businessType';
import { formatCacheTime } from '../../utils/offlineDataCache';

export interface PosMobileViewProps {
  activeOutlet: Outlet | null | undefined;
  currentShift: Shift | null;
  currentUserRole?: string;
  canCashOut?: boolean;
  orderChannel: OrderChannel;
  onChangeOrderChannel: (ch: OrderChannel) => void;
  onlineOrderId?: string;
  onChangeOnlineOrderId?: (id: string) => void;
  channelsConfig?: SalesChannelConfig[];
  tableNumber: string;
  onChangeTableNumber: (tbl: string) => void;
  tables: QrTable[];
  customerName: string;
  onChangeCustomerName: (name: string) => void;
  customerPhone: string;
  onChangeCustomerPhone: (phone: string) => void;
  selectedCustomer: Customer | null;
  onSelectCustomer: (c: Customer | null) => void;
  customers: Customer[];
  categories: Category[];
  selectedCategory: string;
  onSelectCategory: (catId: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  products: Product[];
  filteredProducts: Product[];
  loading: boolean;
  onSelectProduct: (p: Product) => void;
  cart: CartItem[];
  onUpdateQuantity: (index: number, delta: number) => void;
  onRemoveItem: (index: number) => void;
  onClearCart: () => void;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  serviceChargeAmount: number;
  cartGrandTotal: number;
  onOpenPayment: () => void;
  onSaveOpenTab?: () => void;
  onHoldOrder: () => void;
  holdOrdersCount: number;
  onOpenHeldOrders: () => void;
  openTabsCount: number;
  onOpenOpenTabs: () => void;
  qrOrdersCount: number;
  onOpenQrOrders: () => void;
  onOpenStartShift: () => void;
  onOpenCloseShift: () => void;
  onOpenXReport: () => void;
  onOpenCashExpense?: () => void;
  onToggleDesktopMode: () => void;
  appliedPromotion?: Promotion | null;
  onOpenVoucherPicker?: () => void;
  onRemovePromotion?: () => void;
  globalDiscount: number;
  onChangeGlobalDiscount: (discount: number) => void;
  activeFees: OutletFee[];
  onDemandQuantities?: Record<string, number>;
  onOpenOnDemandPicker?: () => void;
  onNavigateTab?: (tab: string) => void;
  onLogout?: () => void;
  allowedTabs?: string[];
  pointsToRedeem?: number;
  onChangePointsToRedeem?: (points: number) => void;
  currentUser?: { name?: string; role?: string; email?: string } | null;
  onOpenBarcodeScanner?: () => void;
  isOnline?: boolean;
  pendingOfflineCount?: number;
  isSyncingQueue?: boolean;
  onSyncOfflineQueue?: () => void;
  onOpenOfflineQueue?: () => void;
  lastCatalogSyncAt?: string | null;
  activeItemDiscounts?: ActiveItemDiscount[];
  /** Callback ubah / tambah catatan item pesanan kasir */
  onUpdateItemNote?: (index: number, note: string) => void;
  /** Callback ubah / tambah diskon item pesanan kasir */
  onUpdateItemDiscount?: (index: number, discountAmount: number) => void;
  /** Tagihan meja aktif (Open Tab) */
  activeOpenTab?: any;
  onClearOpenTab?: () => void;
  /** Pesanan meja / QR yang sedang ditarik kasir */
  activePulledOrder?: {
    id: string;
    invoiceNumber: string;
    tableNumber: string;
    customerName: string;
    customerPhone?: string;
    channel: string;
    source: 'OPEN_TAB' | 'QR_MENU';
  } | null;
  onCancelPulledOrder?: () => void;
  /** Callback Split Bill */
  onSplitBill?: () => void;
  /** Callback cetak tiket dapur tanpa harga (KDS Kitchen Check) */
  onPrintKitchenTicket?: () => void;
  /** Callback buka modal absensi staf */
  onOpenAttendance?: () => void;
}

export const PosMobileView: React.FC<PosMobileViewProps> = ({
  activeOutlet,
  pointsToRedeem = 0,
  onChangePointsToRedeem: _onChangePointsToRedeem,
  currentShift,
  currentUserRole,
  canCashOut,
  orderChannel,
  onChangeOrderChannel,
  isOnline = true,
  pendingOfflineCount = 0,
  isSyncingQueue = false,
  onSyncOfflineQueue,
  onOpenOfflineQueue,
  lastCatalogSyncAt = null,
  onlineOrderId,
  onChangeOnlineOrderId,
  channelsConfig,
  tableNumber,
  onChangeTableNumber,
  tables,
  customerName,
  onChangeCustomerName,
  customerPhone,
  onChangeCustomerPhone,
  categories,
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  products,
  filteredProducts,
  loading,
  onSelectProduct,
  cart,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  subtotal,
  discountAmount,
  taxAmount,
  serviceChargeAmount,
  cartGrandTotal,
  onOpenPayment,
  onSaveOpenTab,
  onHoldOrder,
  holdOrdersCount,
  onOpenHeldOrders,
  openTabsCount,
  onOpenOpenTabs,
  qrOrdersCount,
  onOpenQrOrders,
  onOpenStartShift,
  onOpenCloseShift,
  onOpenXReport,
  onOpenCashExpense,
  onToggleDesktopMode,
  appliedPromotion,
  onOpenVoucherPicker,
  onRemovePromotion,
  globalDiscount,
  onChangeGlobalDiscount,
  activeFees,
  onDemandQuantities,
  onOpenOnDemandPicker,
  onNavigateTab,
  onLogout,
  allowedTabs,
  currentUser,
  onOpenBarcodeScanner,
  activeItemDiscounts,
  onUpdateItemNote,
  onUpdateItemDiscount: _onUpdateItemDiscount,
  activeOpenTab,
  onClearOpenTab,
  activePulledOrder,
  onCancelPulledOrder,
  onSplitBill,
  onPrintKitchenTicket,
  onOpenAttendance,
}) => {
  // Mobile UI States
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [tablePickerOpen, setTablePickerOpen] = useState(false);
  const [showCustomerInputs, setShowCustomerInputs] = useState(false);
  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const [editingMobileNoteIdx, setEditingMobileNoteIdx] = useState<number | null>(null);
  const [tempMobileNoteText, setTempMobileNoteText] = useState('');


  const printerHub = useThermalPrinterHub();
  const resolvedVertical = resolveBusinessVertical(activeOutlet, currentUser);
  const isLaundryMode = resolvedVertical === 'LAUNDRY';
  const isRetailMode = resolvedVertical === 'RETAIL';

  // Deteksi khusus apakah sedang berjalan sebagai PWA Standalone di iPhone / Handheld
  const isPwaStandalone = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const isStandalone =
      (window.navigator as any).standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches;
    return isStandalone;
  }, []);

  // Daftar saluran aktif outlet
  const activeChannels = useMemo(() => {
    return normalizeSalesChannels(
      channelsConfig && channelsConfig.length > 0 ? channelsConfig : activeOutlet?.channelsConfig
    ).filter((c) => c.isActive);
  }, [channelsConfig, activeOutlet?.channelsConfig]);

  const currentChannelConfig = useMemo(() => {
    return activeChannels.find((c) => c.code === orderChannel);
  }, [activeChannels, orderChannel]);

  const isOnlineDelivery = useMemo(() => {
    return (
      currentChannelConfig?.group === 'ONLINE_DELIVERY' ||
      !!currentChannelConfig?.requiresOnlineOrderId ||
      ['GOFOOD', 'GRABFOOD', 'SHOPEEFOOD'].includes(orderChannel)
    );
  }, [currentChannelConfig, orderChannel]);

  // Kalkulasi total biaya kemasan on-demand untuk mobile
  const onDemandFeesTotal = useMemo(() => {
    if (!activeFees || !onDemandQuantities) return 0;
    return activeFees
      .filter((f) => f.category === 'ON_DEMAND_PACKAGING')
      .reduce((sum, f) => sum + (f.rate || 0) * (onDemandQuantities[f.id] || 0), 0);
  }, [activeFees, onDemandQuantities]);

  // Total quantity in cart
  const cartItemCount = useMemo(() => {
    return cart.reduce((acc, item) => acc + item.quantity, 0);
  }, [cart]);

  // Quantity map of product IDs in cart
  const cartProductQuantities = useMemo(() => {
    const map = new Map<string, number>();
    cart.forEach((item) => {
      const current = map.get(item.product.id) || 0;
      map.set(item.product.id, current + item.quantity);
    });
    return map;
  }, [cart]);

  return (
    <div className="flex flex-col flex-1 h-full bg-slate-100 select-none font-sans overflow-hidden relative">
      {/* 1. Mobile Sticky Top Header with Realistic Safe Area Inset Support */}
      <header
        style={{
          paddingTop: isPwaStandalone
            ? 'calc(max(env(safe-area-inset-top, 0px), 48px) + 8px)'
            : 'max(10px, env(safe-area-inset-top, 0px))',
        }}
        className="bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-950 text-white px-3.5 pb-2.5 shrink-0 shadow-md z-20 flex items-center justify-between gap-2"
      >
        {/* Left: Mobile Hamburger & Outlet & Shift Status */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {/* Unified Left Hamburger Menu Button */}
          <button
            type="button"
            onClick={() => setQuickMenuOpen(true)}
            className="p-1.5 rounded-xl bg-blue-900/90 hover:bg-blue-800 text-white border border-blue-700/70 relative transition-all shrink-0 cursor-pointer shadow-xs active:scale-95"
            title="Buka Menu Kasir & Navigasi"
            aria-label="Buka Menu Kasir & Navigasi"
          >
            <Menu className="w-4 h-4 stroke-[2.5]" />
            {(holdOrdersCount > 0 || openTabsCount > 0 || qrOrdersCount > 0) && (
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-rose-500 text-white text-[8px] font-black rounded-full flex items-center justify-center border-2 border-blue-950">
                {holdOrdersCount + openTabsCount + qrOrdersCount}
              </span>
            )}
          </button>

          <div className="w-8 h-8 rounded-xl bg-blue-800 flex items-center justify-center text-white font-black text-xs shrink-0 shadow-xs">
            {activeOutlet?.name?.charAt(0).toUpperCase() || 'W'}
          </div>
          <div className="min-w-0">
            <h1 className="font-extrabold text-xs text-white truncate leading-tight">
              {activeOutlet?.name || 'Kasir Handheld'}
            </h1>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  currentShift ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span className="text-[10px] text-blue-200 truncate">
                {currentShift
                  ? `Shift Aktif • ${currentShift.cashier?.name || 'Kasir'}`
                  : 'Shift Tutup'}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Quick Action Controls */}
        <div className="flex items-center gap-1.5 shrink-0 max-w-[44%]">
          {/* Channel selector badge */}
          <button
            type="button"
            onClick={() => {
              const channelCodes = activeChannels.map((c) => c.code as OrderChannel);
              const fallbackList: OrderChannel[] = ['DINE_IN', 'TAKEAWAY', 'DELIVERY'];
              const targetList = channelCodes.length > 0 ? channelCodes : fallbackList;
              const nextIndex = (targetList.indexOf(orderChannel) + 1) % targetList.length;
              onChangeOrderChannel(targetList[nextIndex]);
            }}
            className="max-w-full px-2.5 py-1.5 rounded-lg bg-blue-800/80 hover:bg-blue-700/80 border border-blue-700 text-[10px] font-bold text-white flex items-center gap-1 transition-all min-w-0"
            title="Klik untuk beralih saluran pesanan"
          >
            {isOnlineDelivery && <Bike className="w-3 h-3 text-amber-300 shrink-0" />}
            <span className="truncate">{currentChannelConfig?.name || ORDER_CHANNEL_LABELS[orderChannel]?.label || orderChannel}</span>
            {orderChannel === 'DINE_IN' && tableNumber && (
              <span className="text-amber-300 shrink-0">#{tableNumber}</span>
            )}
            {isOnlineDelivery && onlineOrderId && (
              <span className="text-amber-300 font-mono shrink-0">#{onlineOrderId}</span>
            )}
          </button>
        </div>
      </header>

      {/* Banner Status Offline / Antrean Offline PWA */}
      {(!isOnline || pendingOfflineCount > 0) && (
        <div
          className={`px-3 py-2 border-b flex items-center justify-between gap-2 text-xs shrink-0 transition-colors ${
            !isOnline
              ? 'bg-rose-50 border-rose-200 text-rose-950'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {!isOnline ? (
              <WifiOff className="w-4 h-4 text-rose-600 shrink-0 animate-pulse" />
            ) : (
              <CloudUpload className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <div className="truncate min-w-0">
              <span className="font-extrabold text-[11px]">
                {!isOnline ? 'Mode Offline' : 'Data Lokal'}
              </span>
              <span className="ml-1 text-[11px] opacity-90">
                {!isOnline
                  ? `Bisa transaksi Tunai/QRIS statis & cetak struk${lastCatalogSyncAt ? ` • Katalog: ${formatCacheTime(lastCatalogSyncAt)}` : ''}`
                  : `${pendingOfflineCount} antrean offline`}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {pendingOfflineCount > 0 && (
              <button
                type="button"
                onClick={onOpenOfflineQueue}
                className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-amber-200 hover:bg-amber-300 text-amber-950 transition-colors cursor-pointer whitespace-nowrap"
                title="Lihat daftar antrean offline"
              >
                {pendingOfflineCount} Antrean
              </button>
            )}
            {isOnline && pendingOfflineCount > 0 && onSyncOfflineQueue && (
              <button
                type="button"
                onClick={onSyncOfflineQueue}
                disabled={isSyncingQueue}
                className="px-2 py-1 bg-blue-900 hover:bg-blue-800 text-white rounded-lg font-bold text-[10px] flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${isSyncingQueue ? 'animate-spin' : ''}`} />
                {isSyncingQueue ? 'Sync...' : 'Sinkron'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 2. Search Bar & Horizontal Category Carousel */}
      <div className="bg-white border-b border-slate-200 p-2.5 space-y-2 shrink-0 shadow-2xs">
        {/* Search Input & Camera Scanner Button */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari menu atau kode..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 focus:border-blue-900 focus:bg-white rounded-xl pl-8 pr-7 py-1.5 text-xs font-semibold text-slate-900 placeholder:text-slate-400 outline-none transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {onOpenBarcodeScanner && (
            <button
              type="button"
              onClick={onOpenBarcodeScanner}
              className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200/80 flex items-center justify-center text-blue-900 shrink-0 shadow-2xs active:scale-95 cursor-pointer"
              title="Buka Pemindai Barcode Kamera HP"
              aria-label="Scan Barcode via Kamera"
            >
              <Camera className="w-4 h-4 text-blue-900" />
            </button>
          )}
        </div>

        {/* Horizontal Category Carousel */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none text-xs">
          <button
            type="button"
            onClick={() => onSelectCategory('all')}
            className={`h-8 px-3 rounded-xl font-bold whitespace-nowrap transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-blue-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200/60'
            }`}
          >
            <span>Semua</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                selectedCategory === 'all'
                  ? 'bg-blue-800 text-blue-100'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {products.length}
            </span>
          </button>
          {categories.map((cat) => {
            const count = products.filter((p) => p.category?.id === cat.id).length;
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`h-8 px-3 rounded-xl font-bold whitespace-nowrap transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? 'bg-blue-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200/60'
                }`}
              >
                <span>{cat.name}</span>
                {count > 0 && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                      isSelected
                        ? 'bg-blue-800 text-blue-100'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Product Catalog Grid (2 Columns, Thumb-Friendly) */}
      <div className="flex-1 overflow-y-auto p-2.5 pb-24">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-2">
            <div className="w-7 h-7 border-3 border-blue-900 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-bold">Memuat menu...</span>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center text-slate-400 px-4">
            <Package className="w-10 h-10 mb-2 text-slate-300 stroke-[1.5]" />
            <p className="text-xs font-bold text-slate-600">Tidak ada produk ditemukan</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Coba kata kunci atau kategori lain</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {filteredProducts.map((product) => {
              const price = product.price || product.basePrice || 0;
              const itemPromo = activeItemDiscounts?.find((d) => d.productId === product.id && !d.variantId);
              const promoDisc = itemPromo
                ? itemPromo.discountType === 'PERCENTAGE'
                  ? Math.round((price * itemPromo.discountValue) / 100)
                  : Math.min(price, itemPromo.discountValue)
                : 0;
              const discountedPrice = Math.max(0, price - promoDisc);
              const hasModifiers = (product.modifiers?.length || 0) > 0;
              const isBundle = Boolean(product.isBundle || (product.bundleItems && product.bundleItems.length > 0));
              const hasPriceTiers = Boolean(product.priceTiers && product.priceTiers.length > 0);
              const isCompositeRecipe = !isBundle && product.hasStock === false;
              const hasBundleStockLimit = isBundle && product.bundleLimitStock !== null && product.bundleLimitStock !== undefined;
              const stock = product.stock ?? 0;
              const isUnlimited = isCompositeRecipe || (isBundle && !hasBundleStockLimit) || stock >= 99999;
              const isOutOfStock = !isUnlimited && stock <= 0;
              const inCartQty = cartProductQuantities.get(product.id) || 0;

              return (
                <div
                  key={product.id}
                  onClick={() => !isOutOfStock && onSelectProduct(product)}
                  className={`bg-white rounded-2xl border p-2 flex flex-col justify-between transition-all duration-100 active:scale-[0.97] cursor-pointer relative overflow-hidden shadow-2xs ${
                    inCartQty > 0
                      ? 'border-blue-900 ring-2 ring-blue-900/10'
                      : 'border-slate-200/90 hover:border-blue-400'
                  } ${isOutOfStock ? 'opacity-40 cursor-not-allowed bg-slate-50' : ''}`}
                >
                  {/* Quantity In Cart Indicator Badge */}
                  {inCartQty > 0 && (
                    <div className="absolute top-1.5 left-1.5 z-10">
                      <span className="bg-blue-900 text-white text-[10px] font-black px-1.5 py-0.2 rounded-md shadow-xs">
                        {inCartQty}x
                      </span>
                    </div>
                  )}

                  {/* Thumbnail Image */}
                  <div className="w-full aspect-square rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden relative mb-2">
                    {product.imageUrl ? (
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="w-full h-full object-cover"
                        loading="lazy"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <div className="text-slate-300">
                        {hasModifiers ? (
                          <Utensils className="w-6 h-6 stroke-[1.5]" />
                        ) : (
                          <Package className="w-6 h-6 stroke-[1.5]" />
                        )}
                      </div>
                    )}

                    {/* Promo Tag */}
                    {itemPromo && (
                      <span className="absolute top-1 right-1 bg-emerald-600 text-white text-[8px] font-black px-1.5 py-0.5 rounded shadow-xs z-10">
                        {itemPromo.discountType === 'PERCENTAGE' ? `-${itemPromo.discountValue}%` : `-Rp ${itemPromo.discountValue.toLocaleString('id-ID')}`}
                      </span>
                    )}

                    {/* Modifier Tag */}
                    {hasModifiers && !itemPromo && (
                      <span className="absolute bottom-1 right-1 bg-slate-900/80 text-violet-300 text-[8px] font-black px-1 py-0.2 rounded">
                        Varian
                      </span>
                    )}

                    {isOutOfStock && (
                      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-2xs flex items-center justify-center">
                        <span className="bg-rose-600 text-white text-[9px] font-black px-1.5 py-0.5 rounded uppercase">
                          Habis
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Product Details */}
                  <div className="flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="font-extrabold text-xs text-slate-900 line-clamp-2 leading-tight">
                        {product.name}
                      </h3>
                      <div className="flex items-center gap-1 flex-wrap mt-0.5">
                        <span className="text-[10px] text-slate-400 font-medium truncate">
                          {product.category?.name || 'Menu'}
                        </span>
                        {isBundle && (
                          <span
                            className={`text-[8px] font-black px-1 rounded border ${
                              isOutOfStock
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-purple-50 text-purple-700 border-purple-200'
                            }`}
                          >
                            {product.bundleSlotsCount && product.bundleSlotsCount > 0
                              ? `✨ Kombo (${product.bundleSlotsCount})`
                              : `📦 Paket ${hasBundleStockLimit ? (isOutOfStock ? `(Habis)` : `(${stock})`) : ''}`}
                          </span>
                        )}
                        {hasPriceTiers && (
                          <span className="text-[8px] font-bold px-1 rounded bg-amber-50 text-amber-800 border border-amber-200">
                            🏷️ Grosir
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between">
                      {itemPromo ? (
                        <div className="flex flex-col min-w-0">
                          <span className="text-[9px] line-through text-slate-400 font-mono leading-none">
                            Rp {price.toLocaleString('id-ID')}
                          </span>
                          <span className="font-black text-xs text-emerald-800 leading-none mt-0.5">
                            Rp {discountedPrice.toLocaleString('id-ID')}
                          </span>
                        </div>
                      ) : (
                        <span className="font-black text-xs text-blue-950">
                          Rp {price.toLocaleString('id-ID')}
                        </span>
                      )}
                      <button
                        type="button"
                        className="w-6 h-6 rounded-lg bg-blue-900 text-white flex items-center justify-center active:bg-blue-950 shadow-2xs"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[3]" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Floating Action Cart Bar (Sticky Bottom with Safe Area) */}
      {cart.length > 0 && (
        <div
          style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
          className="absolute left-3 right-3 z-30 animate-in fade-in slide-in-from-bottom-3 duration-200"
        >
          <div
            onClick={() => setCartDrawerOpen(true)}
            className="bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-950 text-white rounded-2xl p-3 shadow-xl border border-blue-800/80 flex items-center justify-between cursor-pointer active:scale-[0.98] transition-all"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-800 flex items-center justify-center text-white shrink-0 shadow-xs relative">
                <ShoppingCart className="w-4 h-4" />
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-500 text-white text-[9px] font-black rounded-full flex items-center justify-center border-2 border-blue-950">
                  {cartItemCount}
                </span>
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-bold text-blue-200 block truncate">
                  {cartItemCount} Item Dipilih
                </span>
                <span className="text-sm font-black text-white block truncate leading-none">
                  Rp {cartGrandTotal.toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 bg-white text-blue-950 px-3 py-1.5 rounded-xl font-black text-xs shrink-0 shadow-xs">
              <span>Periksa Pesanan</span>
              <span className="text-blue-900 font-bold">➔</span>
            </div>
          </div>
        </div>
      )}

      {/* 5. Mobile Bottom Sheet Cart Drawer */}
      {cartDrawerOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-slate-900/60 backdrop-blur-2xs animate-in fade-in duration-150">
          {/* Backdrop click to close */}
          <div className="flex-1" onClick={() => setCartDrawerOpen(false)} />

          <div
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
            className="bg-white rounded-t-3xl shadow-2xl border-t border-slate-200 flex flex-col max-h-[92dvh] animate-in slide-in-from-bottom duration-200"
          >
            {/* Sheet Handle */}
            <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto mt-2.5 shrink-0" />

            {/* Sheet Header */}
            <div className="p-3.5 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-900 flex items-center justify-center font-black text-xs">
                  {cartItemCount}
                </div>
                <h2 className="font-extrabold text-sm text-slate-900">Pesanan Kasir</h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearCart();
                    setCartDrawerOpen(false);
                  }}
                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors"
                  title="Hapus keranjang"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Kosongkan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCartDrawerOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Middle Area: Banners, Channel/Customer/Table Controls & Cart Items (Anti-Squish) */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain flex flex-col">
              {/* Banner Mode Open Tab Meja Aktif */}
              {activeOpenTab && (
                <div className="px-3.5 py-2 bg-blue-50 border-b border-blue-200 flex items-center justify-between gap-2 text-xs shrink-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-blue-900 animate-pulse shrink-0" />
                    <span className="font-black text-blue-950 truncate">
                      {activeOpenTab.tableNumber ? `Meja ${activeOpenTab.tableNumber}` : 'Tagihan Meja'}
                    </span>
                    {activeOpenTab.invoiceNumber && (
                      <span className="text-[10px] text-blue-700 font-mono truncate">
                        (#{activeOpenTab.invoiceNumber})
                      </span>
                    )}
                  </div>
                  {onClearOpenTab && (
                    <button
                      type="button"
                      onClick={onClearOpenTab}
                      className="text-[10px] font-bold text-rose-600 hover:text-rose-800 bg-white px-2 py-0.5 rounded-lg border border-rose-200 transition-colors shrink-0"
                    >
                      Lepas Tagihan
                    </button>
                  )}
                </div>
              )}

              {/* Banner Pesanan Meja / QR yang Sedang Ditarik Kasir */}
              {activePulledOrder && (
                <div className="mx-3 mt-2 mb-1 p-2.5 bg-blue-50/90 border border-blue-200 rounded-xl flex items-center justify-between gap-2 text-xs shrink-0">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 font-black text-blue-950">
                      <span className="truncate">Meja {activePulledOrder.tableNumber}</span>
                      <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-blue-200 text-blue-900 shrink-0">
                        {activePulledOrder.source === 'QR_MENU' ? 'Pesanan QR' : 'Tagihan Terbuka'}
                      </span>
                    </div>
                    <p className="text-[10px] text-blue-700 truncate mt-0.5">
                      #{activePulledOrder.invoiceNumber} • {activePulledOrder.customerName || 'Tamu'}
                    </p>
                  </div>
                  {onCancelPulledOrder && (
                    <button
                      type="button"
                      onClick={onCancelPulledOrder}
                      className="px-2 py-1 bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 hover:border-rose-300 font-bold rounded-lg text-[10px] transition-colors shrink-0"
                    >
                      Batal Tarik
                    </button>
                  )}
                </div>
              )}

            {/* Sheet Subheader: Order Channel & Table / Driver Controls */}
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-col gap-2 shrink-0">
              <div className="flex items-center justify-between gap-2">
                {/* Horizontal scrollable channel switcher */}
                <div className="flex items-center gap-1.5 overflow-x-auto text-[11px] font-bold pb-0.5 scrollbar-none max-w-full">
                  {(activeChannels.length > 0
                    ? activeChannels
                    : ([
                        { id: '1', code: 'DINE_IN', name: 'Dine In', group: 'OFFLINE_DIRECT', isActive: true },
                        { id: '2', code: 'TAKEAWAY', name: 'Takeaway', group: 'OFFLINE_DIRECT', isActive: true },
                        { id: '3', code: 'DELIVERY', name: 'Kurir Toko', group: 'OFFLINE_DIRECT', isActive: true },
                      ] as SalesChannelConfig[])
                  ).map((ch) => {
                    const isSelected = orderChannel === ch.code;
                    return (
                      <button
                        key={ch.id || ch.code}
                        type="button"
                        onClick={() => onChangeOrderChannel(ch.code as OrderChannel)}
                        className={`px-2.5 py-1 rounded-lg shrink-0 transition-all flex items-center gap-1 ${
                          isSelected
                            ? 'bg-blue-900 text-white shadow-xs'
                            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {ch.group === 'ONLINE_DELIVERY' && <Bike className="w-3 h-3 text-amber-300" />}
                        <span>{ch.name || ORDER_CHANNEL_LABELS[ch.code as OrderChannel]?.label || ch.code}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Table number selector for Dine In */}
                {(orderChannel === 'DINE_IN' || currentChannelConfig?.requiresTable) && (
                  <button
                    type="button"
                    onClick={() => setTablePickerOpen(!tablePickerOpen)}
                    className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold flex items-center gap-1 shrink-0"
                  >
                    <span>{tableNumber ? `Meja ${tableNumber}` : 'Pilih Meja'}</span>
                    <ChevronDown className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Contextual Input: No. Pesanan Driver untuk Mitra Online Delivery */}
              {isOnlineDelivery && (
                <div className="flex items-center gap-2 bg-blue-50/80 border border-blue-200 rounded-xl px-2.5 py-1.5 animate-in fade-in duration-150">
                  <div className="flex items-center gap-1 text-[11px] font-bold text-blue-900 shrink-0">
                    <Bike className="w-3.5 h-3.5 text-blue-900" />
                    <span>ID Driver:</span>
                  </div>
                  <input
                    type="text"
                    placeholder="No. Pesanan Driver (e.g. #GF-402, #GRAB-108)..."
                    value={onlineOrderId || ''}
                    onChange={(e) => onChangeOnlineOrderId?.(e.target.value)}
                    className="flex-1 bg-white border border-blue-200 focus:border-blue-900 focus:ring-1 focus:ring-blue-900 rounded-lg px-2.5 py-1 text-xs font-mono font-bold text-blue-950 placeholder:text-slate-400 outline-none"
                  />
                  {onlineOrderId && (
                    <button
                      type="button"
                      onClick={() => onChangeOnlineOrderId?.('')}
                      className="text-[10px] text-slate-400 hover:text-rose-600 font-bold px-1 cursor-pointer shrink-0"
                    >
                      Reset
                    </button>
                  )}
                </div>
              )}

              {/* Contextual Input: Alamat Kurir Internal */}
              {orderChannel === 'DELIVERY' && (
                <div className="flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-xl px-2.5 py-1.5 animate-in fade-in duration-150">
                  <span className="text-[11px] font-bold text-slate-600 shrink-0">🛵 Pengantaran:</span>
                  <input
                    type="text"
                    placeholder="Alamat / Catatan Pengantaran..."
                    value={onlineOrderId || ''}
                    onChange={(e) => onChangeOnlineOrderId?.(e.target.value)}
                    className="flex-1 bg-white border border-slate-200 focus:border-blue-900 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-900 placeholder:text-slate-400 outline-none"
                  />
                </div>
              )}
            </div>

            {/* Customer Name Toggle Bar */}
            <div className="px-3.5 py-1.5 border-b border-slate-100 flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-1 text-slate-600">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span className="font-semibold">
                  {customerName ? `${customerName} (${customerPhone || '-'})` : 'Pelanggan Umum'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomerInputs(!showCustomerInputs)}
                className="text-blue-900 font-bold hover:underline"
              >
                {showCustomerInputs ? 'Tutup' : 'Ubah Nama'}
              </button>
            </div>

            {showCustomerInputs && (
              <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row gap-2 shrink-0">
                <input
                  type="text"
                  placeholder="Nama Pelanggan..."
                  value={customerName}
                  onChange={(e) => onChangeCustomerName(e.target.value)}
                  className="flex-1 min-w-0 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 outline-none"
                />
                <input
                  type="tel"
                  inputMode="tel"
                  placeholder="No. WhatsApp (08...)"
                  value={customerPhone}
                  onChange={(e) => onChangeCustomerPhone(e.target.value)}
                  className="flex-1 sm:flex-initial sm:w-40 min-w-0 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 outline-none"
                />
              </div>
            )}

            {/* Table Quick Grid (Conditional dropdown) */}
            {tablePickerOpen && orderChannel === 'DINE_IN' && (
              <div className="p-3 bg-amber-50/80 border-b border-amber-200 shrink-0">
                {tables.length === 0 ? (
                  <div className="text-center py-2.5 px-2">
                    <p className="text-xs font-bold text-amber-900">Belum Ada Meja yang Dikonfigurasi</p>
                    <p className="text-[11px] text-amber-700 mt-0.5 leading-snug">
                      Outlet ini belum memiliki master meja. Anda dapat mengaturnya melalui menu <strong>Meja & QR Menu</strong> di Backoffice.
                    </p>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold text-amber-900">Pilih Nomor Meja:</span>
                      {tableNumber && (
                        <button
                          type="button"
                          onClick={() => {
                            onChangeTableNumber('');
                            setTablePickerOpen(false);
                          }}
                          className="text-[11px] text-rose-600 font-bold hover:underline"
                        >
                          Hapus Pilihan Meja
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 max-h-32 overflow-y-auto">
                      {tables.map((tbl) => (
                        <button
                          key={tbl.id}
                          type="button"
                          onClick={() => {
                            onChangeTableNumber(tbl.tableNumber);
                            setTablePickerOpen(false);
                          }}
                          className={`p-1.5 rounded-lg border text-xs font-bold text-center transition-colors ${
                            tableNumber === tbl.tableNumber
                              ? 'bg-blue-900 text-white border-blue-900 shadow-2xs'
                              : 'bg-white text-slate-800 border-slate-200 hover:border-amber-400'
                          }`}
                        >
                          M-{tbl.tableNumber}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Scrollable Cart Items */}
            <div className="min-h-[140px] flex-1 p-3.5 space-y-2.5 divide-y divide-slate-100">
              {cart.map((item, index) => {
                const effectivePricing = getEffectiveItemPricing(item);
                const itemPrice = effectivePricing.price;
                const itemTotal = getCartItemSubtotal(item);
                const isBundle = Boolean(item.product.isBundle || (item.product.bundleItems && item.product.bundleItems.length > 0));
                const bundleItems = item.product.bundleItems || [];
                const hasModifiers = item.selectedModifiers && item.selectedModifiers.length > 0;

                return (
                  <div key={`${item.product.id}-${index}`} className="pt-2.5 first:pt-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-extrabold text-xs text-slate-900 leading-tight">
                            {item.product.name}
                          </h4>
                          {isBundle && (
                            <span className="text-[8px] font-black px-1 rounded bg-purple-50 text-purple-700 border border-purple-200">
                              📦 Paket
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-bold font-mono text-slate-500 mt-0.5">
                          Rp {itemPrice.toLocaleString('id-ID')}
                        </div>

                        {/* Rincian Komponen Paket Bundle */}
                        {isBundle && bundleItems.length > 0 && (
                          <div className="mt-1 space-y-0.5 pl-2 border-l-2 border-purple-200">
                            <div className="flex items-center justify-between">
                              <span className="text-[8px] font-bold text-purple-700 block">Isi Paket:</span>
                              {item.product.bundleLimitStock !== null && item.product.bundleLimitStock !== undefined && (
                                <span className="text-[8px] font-black text-purple-800 bg-purple-50 px-1 rounded border border-purple-200">
                                  Maks: {item.product.bundleLimitStock} paket
                                </span>
                              )}
                            </div>
                            {bundleItems.map((bi, biIdx) => (
                              <p
                                key={bi.id || biIdx}
                                className={`text-[9px] flex justify-between items-center rounded px-0.5 ${
                                  bi.isBottleneck ? 'text-amber-900 bg-amber-50 font-semibold' : 'text-slate-600'
                                }`}
                              >
                                <span>
                                  • {bi.childProductName || bi.childProduct?.name || 'Produk'}
                                  {bi.childStock !== undefined ? (
                                    <span className="text-[8px] font-normal text-slate-400 ml-1">
                                      (Stok: {bi.childStock} {bi.childUnit || ''})
                                    </span>
                                  ) : (
                                    <span className="text-[8px] font-normal text-emerald-600 ml-1">(Dapur)</span>
                                  )}
                                  {bi.isBottleneck && (
                                    <span className="text-[7px] font-black text-amber-700 ml-1 px-1 py-0.2 rounded bg-amber-100">
                                      Pembatas
                                    </span>
                                  )}
                                </span>
                                <span className="font-mono text-slate-500 font-bold ml-1">{bi.quantity}x</span>
                              </p>
                            ))}
                          </div>
                        )}

                        {/* Modifiers List */}
                        {hasModifiers && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {item.selectedModifiers?.map((mod, mi) => (
                              <span
                                key={mi}
                                className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-violet-50 text-violet-700 border border-violet-200"
                              >
                                +{mod.option?.name || mod.groupName}
                                {mod.option?.priceDelta ? (
                                  <span className="font-mono ml-0.5">
                                    (+Rp {mod.option.priceDelta.toLocaleString('id-ID')})
                                  </span>
                                ) : null}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Inline Item Note Edit Mode */}
                        {editingMobileNoteIdx === index ? (
                          <div className="mt-1 flex items-center gap-1.5 animate-fadeIn">
                            <input
                              type="text"
                              placeholder="Catatan..."
                              value={tempMobileNoteText}
                              onChange={(e) => setTempMobileNoteText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  onUpdateItemNote?.(index, tempMobileNoteText.trim());
                                  setEditingMobileNoteIdx(null);
                                } else if (e.key === 'Escape') {
                                  setEditingMobileNoteIdx(null);
                                }
                              }}
                              className="flex-1 bg-amber-50 border border-amber-300 rounded-lg px-2 py-0.5 text-[10px] font-medium text-slate-800 outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateItemNote?.(index, tempMobileNoteText.trim());
                                setEditingMobileNoteIdx(null);
                              }}
                              className="px-2 py-0.5 bg-blue-900 text-white rounded text-[10px] font-bold"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMobileNoteIdx(null)}
                              className="text-slate-400 p-0.5 text-[10px]"
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                            {item.itemNote ? (
                              <div className="flex items-center gap-1 bg-amber-50 border border-amber-200 text-amber-900 px-1.5 py-0.2 rounded text-[10px] font-medium">
                                <span>📝 {item.itemNote}</span>
                                {onUpdateItemNote && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMobileNoteIdx(index);
                                      setTempMobileNoteText(item.itemNote || '');
                                    }}
                                    className="text-amber-700 hover:text-amber-950 font-bold ml-0.5"
                                  >
                                    ✏️
                                  </button>
                                )}
                                {onUpdateItemNote && (
                                  <button
                                    type="button"
                                    onClick={() => onUpdateItemNote(index, '')}
                                    className="text-amber-700 hover:text-rose-600 font-bold ml-0.5"
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                            ) : (
                              onUpdateItemNote && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMobileNoteIdx(index);
                                    setTempMobileNoteText('');
                                  }}
                                  className="text-[9px] text-slate-400 hover:text-blue-900 font-medium hover:underline inline-flex items-center gap-0.5"
                                >
                                  <Plus className="w-2.5 h-2.5" />
                                  <span>Catatan</span>
                                </button>
                              )
                            )}

                            {/* Badge Promo Diskon Item Mobile (Menu Promo & Diskon) */}
                            {Number(item.discountAmount || 0) > 0 ? (
                              <div className="flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-900 px-1.5 py-0.2 rounded text-[10px] font-bold">
                                <Tag className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                                <span>Promo: -Rp {Number(item.discountAmount).toLocaleString('id-ID')}/pcs</span>
                              </div>
                            ) : null}

                            {/* Badge Harga Grosir Bertingkat */}
                            {effectivePricing.isTierApplied && (
                              <div className="flex items-center gap-1 bg-amber-50 border border-amber-200 text-amber-900 px-1.5 py-0.2 rounded text-[10px] font-bold">
                                <Tag className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                                <span>Grosir ({effectivePricing.minQuantity}+): Hemat Rp {effectivePricing.tierSavingsPerUnit.toLocaleString('id-ID')}/pcs</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Stepper Controls */}
                      <div className="flex items-center gap-1.5 shrink-0 bg-slate-100 rounded-xl p-0.5 border border-slate-200">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(index, -1)}
                          className="w-6 h-6 rounded-lg bg-white text-slate-700 flex items-center justify-center font-bold text-xs shadow-xs active:bg-slate-200"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-5 text-center text-xs font-black font-mono text-slate-900">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(index, 1)}
                          className="w-6 h-6 rounded-lg bg-blue-900 text-white flex items-center justify-center font-bold text-xs shadow-xs active:bg-blue-950"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="flex justify-between items-center mt-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => onRemoveItem(index)}
                        className="text-slate-400 hover:text-rose-600 text-[10px] font-semibold flex items-center gap-0.5"
                      >
                        <X className="w-3 h-3" /> Hapus
                      </button>
                      <div className="flex items-baseline gap-1">
                        {effectivePricing.isTierApplied ? (
                          <span className="text-[10px] line-through text-slate-400 font-medium font-mono">
                            Rp {(effectivePricing.basePrice * item.quantity).toLocaleString('id-ID')}
                          </span>
                        ) : Number(item.discountAmount || 0) > 0 ? (
                          <span className="text-[10px] line-through text-slate-400 font-medium font-mono">
                            Rp {(effectivePricing.basePrice * item.quantity).toLocaleString('id-ID')}
                          </span>
                        ) : null}
                        <span className="font-extrabold font-mono text-xs text-blue-950">
                          Rp {itemTotal.toLocaleString('id-ID')}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            </div>

            {/* Financial Summary & Promo */}
            <div className="p-3.5 bg-slate-50 border-t border-slate-200 space-y-2 shrink-0">
              {/* Voucher & Packaging Action Pills */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenVoucherPicker}
                  className="flex-1 px-2.5 py-1.5 rounded-xl border border-dashed border-blue-400 bg-blue-50/50 text-blue-900 text-xs font-bold flex items-center justify-center gap-1.5 active:bg-blue-100"
                >
                  <Ticket className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  <span className="truncate">{appliedPromotion ? appliedPromotion.code : 'Pakai Voucher'}</span>
                </button>
                {appliedPromotion && onRemovePromotion && (
                  <button
                    type="button"
                    onClick={onRemovePromotion}
                    className="text-rose-600 text-[11px] font-bold px-1"
                  >
                    Batal
                  </button>
                )}

                {onOpenOnDemandPicker && (
                  <button
                    type="button"
                    onClick={onOpenOnDemandPicker}
                    className={`flex-1 px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 active:bg-slate-100 transition-colors ${
                      onDemandFeesTotal > 0
                        ? 'border-blue-400 bg-blue-50 text-blue-900 font-extrabold shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <Package className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                    <span>Kemasan</span>
                    {onDemandFeesTotal > 0 && (
                      <span className="w-2 h-2 rounded-full bg-blue-900 shrink-0" />
                    )}
                  </button>
                )}
              </div>

              {/* Manual Discount (%) Input Bar */}
              <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
                <div className="flex items-center gap-1.5 text-slate-600 font-semibold">
                  <PercentCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="text-[11px]">Diskon Manual</span>
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max="100"
                    value={globalDiscount || ''}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                      onChangeGlobalDiscount(val);
                    }}
                    placeholder="0"
                    className="w-12 text-right font-black text-slate-900 outline-none text-xs bg-slate-50 border border-slate-200 rounded-md px-1.5 py-0.5"
                  />
                  <span className="text-xs font-bold text-slate-500">%</span>
                </div>
              </div>

              {/* Total Breakdown */}
              <div className="space-y-1 text-[11px] text-slate-600 border-t border-slate-200/80 pt-2">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-bold font-mono text-slate-900">
                    Rp {subtotal.toLocaleString('id-ID')}
                  </span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-rose-600 font-bold">
                    <span>Potongan Diskon</span>
                    <span className="font-mono">-Rp {discountAmount.toLocaleString('id-ID')}</span>
                  </div>
                )}
                {pointsToRedeem > 0 && (
                  <div className="flex justify-between text-amber-800 font-bold">
                    <span>Tukar Poin ({pointsToRedeem} Poin)</span>
                    <span className="font-mono">-Rp {(pointsToRedeem * (activeOutlet?.loyaltyConfig?.pointValueIdr || 100)).toLocaleString('id-ID')}</span>
                  </div>
                )}
                {onDemandFeesTotal > 0 && (
                  <div className="flex justify-between text-blue-900 font-semibold">
                    <span>Biaya Kemasan</span>
                    <span className="font-mono">Rp {onDemandFeesTotal.toLocaleString('id-ID')}</span>
                  </div>
                )}
                {taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span>Pajak (PB1)</span>
                    <span className="font-mono">Rp {taxAmount.toLocaleString('id-ID')}</span>
                  </div>
                )}
                {serviceChargeAmount > 0 && (
                  <div className="flex justify-between">
                    <span>Biaya Layanan</span>
                    <span className="font-mono">Rp {serviceChargeAmount.toLocaleString('id-ID')}</span>
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-1.5 border-t border-slate-200 font-black text-slate-900 text-sm">
                  <span>Total Tagihan:</span>
                  <span className="text-base font-mono font-black text-blue-900">
                    Rp {cartGrandTotal.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>

              {/* Shift Warning */}
              {!currentShift && (
                <div className="p-2 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between text-xs text-amber-900">
                  <span className="font-bold">Shift belum dibuka</span>
                  <button
                    type="button"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      onOpenStartShift();
                    }}
                    className="px-2 py-0.5 bg-amber-600 text-white rounded-md text-[10px] font-bold"
                  >
                    Buka Shift
                  </button>
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-1.5 pt-1">
                <button
                  type="button"
                  disabled={cart.length === 0 || !currentShift}
                  onClick={() => {
                    setCartDrawerOpen(false);
                    onOpenPayment();
                  }}
                  className="w-full py-3 bg-gradient-to-r from-blue-900 to-indigo-900 hover:from-blue-950 hover:to-indigo-950 text-white rounded-xl font-black text-sm shadow-md flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Bayar Sekarang (Rp {cartGrandTotal.toLocaleString('id-ID')})</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={cart.length === 0 || !currentShift}
                    onClick={() => {
                      setCartDrawerOpen(false);
                      onHoldOrder();
                    }}
                    className="flex-1 min-h-[40px] py-2 px-2 bg-amber-50 border border-amber-300 text-amber-900 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap"
                  >
                    <PauseCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>Tahan Antrean</span>
                  </button>

                  {!isLaundryMode && (orderChannel === 'DINE_IN' || orderChannel === 'QR_MENU') && onSaveOpenTab && (
                    <button
                      type="button"
                      disabled={cart.length === 0 || !currentShift}
                      onClick={() => {
                        if (!tableNumber && !customerName.trim()) {
                          if (orderChannel === 'DINE_IN') {
                            setTablePickerOpen(true);
                          }
                          setShowCustomerInputs(true);
                          onSaveOpenTab();
                          return;
                        }
                        setCartDrawerOpen(false);
                        onSaveOpenTab();
                      }}
                      className="flex-1 min-h-[40px] py-2 px-2 bg-white border border-blue-300 text-blue-950 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-blue-50/60 disabled:opacity-50 whitespace-nowrap"
                    >
                      <UtensilsCrossed className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                      <span>Kirim Dapur</span>
                    </button>
                  )}
                </div>

                {/* Secondary Action Row: Split Bill & Tiket Dapur (KDS) */}
                {(onSplitBill || (!isLaundryMode && (orderChannel === 'DINE_IN' || orderChannel === 'QR_MENU') && onPrintKitchenTicket)) && (
                  <div className="flex items-center gap-2">
                    {onSplitBill && (
                      <button
                        type="button"
                        disabled={cart.length === 0 || !currentShift}
                        onClick={() => {
                          setCartDrawerOpen(false);
                          onSplitBill();
                        }}
                        className="flex-1 min-h-[38px] py-1.5 px-2 bg-white border border-slate-200 text-slate-700 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Split className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span>Split Bill</span>
                      </button>
                    )}

                    {!isLaundryMode && (orderChannel === 'DINE_IN' || orderChannel === 'QR_MENU') && onPrintKitchenTicket && cart.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCartDrawerOpen(false);
                          onPrintKitchenTicket();
                        }}
                        className="flex-1 min-h-[38px] py-1.5 px-2 bg-amber-50/70 border border-amber-200 text-amber-900 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-amber-100/80 whitespace-nowrap"
                      >
                        <ChefHat className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span>Tiket Dapur (KDS)</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. Quick Menu Drawer (Hamburger Menu Kasir Lengkap - Unified Left Slide with Safe Area) */}
      {quickMenuOpen && (
        <div className="fixed inset-0 z-50 flex justify-start bg-slate-900/60 backdrop-blur-2xs animate-in fade-in duration-150">
          <div
            style={{
              paddingTop: 'max(14px, env(safe-area-inset-top, 0px))',
              paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))',
            }}
            className="bg-white w-[300px] h-full shadow-2xl flex flex-col justify-between px-4 animate-in slide-in-from-left duration-200"
          >
            <div className="flex-1 min-h-0 space-y-4 overflow-y-auto overscroll-contain pr-1">
              {/* Header Drawer */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-blue-900 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                    {activeOutlet?.name?.charAt(0).toUpperCase() || 'W'}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-extrabold text-xs text-slate-900 truncate">
                      {activeOutlet?.name || 'Well POS'}
                    </h3>
                    <p className="text-[10px] text-slate-500 truncate">
                      {currentShift
                        ? `Kasir: ${currentShift.cashier?.name || currentUser?.name || 'Kasir'}`
                        : currentUser?.name
                        ? `${currentUser.name} • ${currentUserRole || 'Kasir'}`
                        : 'Shift Belum Aktif'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickMenuOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 1. Navigasi Modul Kasir (Dipindahkan dari static top header) */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Navigasi Modul
                </span>

                {/* Mesin Kasir POS - Aktif */}
                <div className="w-full p-2.5 rounded-xl bg-blue-900 text-white font-bold text-xs flex items-center justify-between shadow-xs">
                  <div className="flex items-center gap-2.5">
                    <CreditCard className="w-4 h-4 text-blue-200" />
                    <span>Mesin Kasir (POS)</span>
                  </div>
                  <span className="text-[9px] font-black bg-blue-800 px-1.5 py-0.5 rounded text-blue-100">
                    Aktif
                  </span>
                </div>

                {/* Riwayat Transaksi */}
                {(!allowedTabs || allowedTabs.includes('orders')) && onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      onNavigateTab('orders');
                    }}
                    className="w-full p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 hover:text-blue-900 text-slate-800 font-bold text-xs flex items-center gap-2.5 transition-colors border border-slate-200 text-left cursor-pointer"
                  >
                    <Receipt className="w-4 h-4 text-blue-900" />
                    <span>Riwayat Transaksi</span>
                  </button>
                )}

                {/* Pesanan QR Meja (Self-Ordering F&B) */}
                {(!allowedTabs || allowedTabs.includes('qr_orders')) && onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      onNavigateTab('qr_orders');
                    }}
                    className="w-full p-2.5 rounded-xl bg-slate-50 hover:bg-emerald-50 hover:text-emerald-900 text-slate-800 font-bold text-xs flex items-center justify-between transition-colors border border-slate-200 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <Ticket className="w-4 h-4 text-emerald-700" />
                      <span>Pesanan QR Meja</span>
                    </div>
                    {!isLaundryMode && !isRetailMode && qrOrdersCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                        {qrOrdersCount}
                      </span>
                    )}
                  </button>
                )}

                {/* Data Pelanggan */}
                {(!allowedTabs || allowedTabs.includes('customers')) && onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      onNavigateTab('customers');
                    }}
                    className="w-full p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 hover:text-blue-900 text-slate-800 font-bold text-xs flex items-center gap-2.5 transition-colors border border-slate-200 text-left cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-blue-900" />
                    <span>Pelanggan &amp; Member</span>
                  </button>
                )}

                {/* Laporan Shift Kasir */}
                {(!allowedTabs || allowedTabs.includes('shifts')) && onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      onNavigateTab('shifts');
                    }}
                    className="w-full p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 hover:text-blue-900 text-slate-800 font-bold text-xs flex items-center gap-2.5 transition-colors border border-slate-200 text-left cursor-pointer"
                  >
                    <Clock className="w-4 h-4 text-blue-900" />
                    <span>Laporan Shift Kasir</span>
                  </button>
                )}
              </div>

              {/* 2. Shift & Laci Kasir */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Manajemen Shift &amp; Laci
                </span>

                {canCashOut && onOpenCashExpense && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      onOpenCashExpense();
                    }}
                    className="w-full p-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 font-bold text-xs flex items-center gap-2.5 transition-colors"
                  >
                    <Banknote className="w-4 h-4 text-amber-700" />
                    <span>Kas Keluar / Petty Cash</span>
                  </button>
                )}

                {onOpenAttendance && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      onOpenAttendance();
                    }}
                    className="w-full p-2.5 rounded-xl bg-indigo-50/70 hover:bg-indigo-100/80 border border-indigo-200 text-indigo-900 font-bold text-xs flex items-center gap-2.5 transition-colors"
                  >
                    <UserCheck className="w-4 h-4 text-indigo-700" />
                    <span>Absensi Staf</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setQuickMenuOpen(false);
                    onOpenXReport();
                  }}
                  className="w-full p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-xs flex items-center gap-2.5 transition-colors border border-slate-200"
                >
                  <FileText className="w-4 h-4 text-blue-900" />
                  <span>Cetak X-Report (Laporan Berjalan)</span>
                </button>

                {currentShift ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      onOpenCloseShift();
                    }}
                    className="w-full p-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-xs flex items-center gap-2.5 transition-colors border border-rose-200"
                  >
                    <Clock className="w-4 h-4 text-rose-600" />
                    <span>Tutup Shift (Z-Report)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      onOpenStartShift();
                    }}
                    className="w-full p-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center gap-2.5 transition-colors border border-emerald-200"
                  >
                    <Clock className="w-4 h-4 text-emerald-600" />
                    <span>Buka Shift Kasir</span>
                  </button>
                )}
              </div>

              {/* 3. Antrean & Tagihan Meja */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  {isLaundryMode || isRetailMode ? 'Antrean Kasir' : 'Antrean & Tagihan Meja'}
                </span>

                {!isLaundryMode && !isRetailMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      onOpenOpenTabs();
                    }}
                    className="w-full p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-xs flex items-center justify-between transition-colors border border-slate-200"
                  >
                    <div className="flex items-center gap-2">
                      <UtensilsCrossed className="w-4 h-4 text-blue-900" />
                      <span>Tagihan Meja (Open Tabs)</span>
                    </div>
                    {openTabsCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-blue-900 text-white text-[10px] font-black">
                        {openTabsCount}
                      </span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setQuickMenuOpen(false);
                    onOpenHeldOrders();
                  }}
                  className="w-full p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-xs flex items-center justify-between transition-colors border border-slate-200"
                >
                  <div className="flex items-center gap-2">
                    <PauseCircle className="w-4 h-4 text-amber-700" />
                    <span>Tahan Antrean (Hold)</span>
                  </div>
                  {holdOrdersCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px] font-black">
                      {holdOrdersCount}
                    </span>
                  )}
                </button>

                {!isLaundryMode && !isRetailMode && qrOrdersCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      onOpenQrOrders();
                    }}
                    className="w-full p-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-bold text-xs flex items-center justify-between transition-colors border border-emerald-200"
                  >
                    <div className="flex items-center gap-2">
                      <Ticket className="w-4 h-4 text-emerald-700" />
                      <span>Pesanan QR Meja (Baru)</span>
                    </div>
                    <span className="px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                      {qrOrdersCount}
                    </span>
                  </button>
                )}
              </div>

              {/* 4. Perangkat & Printer Kasir Bluetooth */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Perangkat &amp; Printer
                </span>

                <button
                  type="button"
                  onClick={() => {
                    setQuickMenuOpen(false);
                    setPrinterModalOpen(true);
                  }}
                  className="w-full p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 hover:text-blue-900 text-slate-800 font-bold text-xs flex items-center justify-between transition-colors border border-slate-200 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Printer className={`w-4 h-4 ${printerHub.isConnected ? 'text-emerald-600' : 'text-blue-900'}`} />
                    <span>Printer Thermal &amp; Kasir</span>
                  </div>
                  <span
                    className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                      printerHub.isConnected
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {printerHub.isConnected ? `● Terhubung (${printerHub.connectionType.toUpperCase()})` : 'Terputus'}
                  </span>
                </button>
              </div>
            </div>

            {/* 5. Bottom Controls: Pasang PWA, Desktop Switcher & Kunci / Logout */}
            <div className="pt-3 border-t border-slate-100 space-y-2 shrink-0">
              <PwaInstallButton className="w-full justify-center" />

              <button
                type="button"
                onClick={() => {
                  setQuickMenuOpen(false);
                  onToggleDesktopMode();
                }}
                className="w-full py-2 px-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Monitor className="w-3.5 h-3.5 text-slate-500" />
                <span>Beralih ke Mode Desktop</span>
              </button>

              {onLogout && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      onLogout();
                    }}
                    className="flex-1 py-2 px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                    title="Kunci Layar Terminal (PIN Lock)"
                  >
                    <Lock className="w-3.5 h-3.5 text-amber-700" />
                    <span>Kunci PIN</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      onLogout();
                    }}
                    className="flex-1 py-2 px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                    title="Keluar dari Akun Kasir"
                  >
                    <LogOut className="w-3.5 h-3.5 text-rose-600" />
                    <span>Keluar</span>
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="flex-1" onClick={() => setQuickMenuOpen(false)} />
        </div>
      )}

      {/* 7. Modal Pengaturan Printer Thermal & Hardware Kasir */}
      <ThermalPrinterModal
        isOpen={printerModalOpen}
        onClose={() => setPrinterModalOpen(false)}
        defaultPaperSize={activeOutlet?.receiptConfig?.paperSize || '58mm'}
        isLaundryMode={isLaundryMode}
      />
    </div>
  );
};
