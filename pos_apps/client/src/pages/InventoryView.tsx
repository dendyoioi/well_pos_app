import React, { useState, useEffect, useMemo } from 'react';
import {
  Boxes,
  ArrowDownRight,
  ArrowUpRight,
  ArrowLeftRight,
  SlidersHorizontal,
  AlertTriangle,
  FileSpreadsheet,
  Search,
  RotateCcw,
  Plus,
  X,
  Package,
  CheckCircle2,
  ClipboardCheck,
  ChevronDown,
  Barcode,
  Sparkles,
  Pencil,
} from 'lucide-react';
import type { Product, StockMovement, Category } from '../types/product';
import type { Outlet } from '../types/outlet';
import type { RecipeInventoryItem, InventoryUsageType } from '../types/recipe';
import { INVENTORY_USAGE_LABELS } from '../types/recipe';
import type { ExpiryAlertBatch } from '../types/purchasing';
import { StockMovementModal } from '../components/StockMovementModal';
import { StockTransferModal } from '../components/StockTransferModal';
import { CreateIngredientModal } from '../components/modals/CreateIngredientModal';
import { ProductModal } from '../components/ProductModal';
import { FullScreenBulkOpnameModal, type BulkOperationType } from '../components/FullScreenBulkOpnameModal';
import { SmartRestockModal, type RestockSuggestionItem } from '../components/enterprise/SmartRestockModal';
import { TablePagination } from '../components/TablePagination';
import { EmptyState, TableSkeleton } from '../components/ui';
import { formatRupiah } from '../utils/currency';
import { api, authStorage, enterpriseCore4Api } from '../services/api';
import { resolveBusinessVertical } from '../utils/businessType';
import type { BusinessItem } from '../types/business';
import { useDialog } from '../context/DialogContext';

interface InventoryViewProps {
  activeOutlet?: Outlet | null;
  activeBusiness?: BusinessItem | null;
  initialTab?: 'ALL' | 'INGREDIENTS' | 'PRODUCTS';
  initialSubView?: 'INVENTORY' | 'MOVEMENTS';
}

const USAGE_BADGE_STYLES: Record<InventoryUsageType, string> = {
  RAW_MATERIAL: 'bg-amber-50 text-amber-800 border-amber-200',
  FINISHED_GOOD: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  BOTH: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  SUPPLY: 'bg-slate-100 text-slate-700 border-slate-200',
};

export const InventoryView: React.FC<InventoryViewProps> = ({
  activeOutlet,
  activeBusiness,
  initialTab = 'ALL',
  initialSubView = 'INVENTORY',
}) => {
  const dialog = useDialog();
  const businessVertical = React.useMemo(() => {
    const currentUser = authStorage.getUser();
    return resolveBusinessVertical(activeOutlet, currentUser, activeBusiness);
  }, [activeOutlet, activeBusiness]);
  const isLaundryMode = businessVertical === 'LAUNDRY';
  const isRetailMode = businessVertical === 'RETAIL';

  // Tab State: 'ALL' (Semua Item Master Persediaan) | 'INGREDIENTS' (Bahan Baku Mentah & Hybrid) | 'PRODUCTS' (Produk Jadi Retail)
  const [activeTab, setActiveTab] = useState<'ALL' | 'INGREDIENTS' | 'PRODUCTS'>(
    isLaundryMode ? 'INGREDIENTS' : isRetailMode ? 'PRODUCTS' : initialTab
  );

  // Filter Klasifikasi Peran Item (Opsi B) pada tab Semua Item
  const [usageTypeFilter, setUsageTypeFilter] = useState<'ALL' | InventoryUsageType>('ALL');

  // Kunci activeTab: Laundry -> INGREDIENTS, Retail -> PRODUCTS (sembunyikan bahan baku dapur F&B)
  useEffect(() => {
    if (isLaundryMode && activeTab !== 'INGREDIENTS') {
      setActiveTab('INGREDIENTS');
    } else if (isRetailMode && activeTab !== 'PRODUCTS') {
      setActiveTab('PRODUCTS');
    }
  }, [isLaundryMode, isRetailMode, activeTab]);

  // Raw Materials State
  const [ingredients, setIngredients] = useState<RecipeInventoryItem[]>([]);
  const [loadingIngredients, setLoadingIngredients] = useState(false);
  const [ingredientSearch, setIngredientSearch] = useState('');
  const [ingredientStatusFilter, setIngredientStatusFilter] = useState<'ALL' | 'CRITICAL' | 'SAFE' | 'OUT'>('ALL');
  const [ingredientScope, setIngredientScope] = useState<'outlet' | 'all'>('outlet');
  const [createIngredientModalOpen, setCreateIngredientModalOpen] = useState(false);
  const [editingIngredient, setEditingIngredient] = useState<RecipeInventoryItem | null>(null);
  const [selectedIngredient, setSelectedIngredient] = useState<RecipeInventoryItem | null>(null);

  // Pagination State for Raw Materials (Bahan Baku Mentah F&B)
  const [ingredientPage, setIngredientPage] = useState(1);
  const [ingredientPageSize, setIngredientPageSize] = useState(10);

  // Expiry Alerts State
  const [expiryAlerts, setExpiryAlerts] = useState<ExpiryAlertBatch[]>([]);
  const [showExpiryModal, setShowExpiryModal] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);

  // Pagination State for Retail Products (Produk Jadi Retail)
  const [productPage, setProductPage] = useState(1);
  const [productPageSize, setProductPageSize] = useState(10);

  // Filter & Search State for Card Stok
  const [movementSearch, setMovementSearch] = useState('');
  const [movementTypeFilter, setMovementTypeFilter] = useState<string>('ALL');

  // Pagination State for Movements (Kartu Stok)
  const [movementPage, setMovementPage] = useState(1);
  const [movementPageSize, setMovementPageSize] = useState(10);

  // Filter & Sub-View State for Produk Jadi (Retail)
  const [productSubView, setProductSubView] = useState<'INVENTORY' | 'MOVEMENTS'>(initialSubView);
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('ALL');
  const [productStockFilter, setProductStockFilter] = useState<'ALL' | 'SAFE' | 'LOW' | 'OUT'>('ALL');
  const [createProductModalOpen, setCreateProductModalOpen] = useState(false);

  // Full-Screen Bulk Stock Workspace State
  const [bulkOpnameOpen, setBulkOpnameOpen] = useState(false);
  const [bulkOpnameMode, setBulkOpnameMode] = useState<'PRODUCTS' | 'INGREDIENTS'>('PRODUCTS');
  const [bulkOperation, setBulkOperation] = useState<BulkOperationType>('OPNAME');
  const [allOutlets, setAllOutlets] = useState<Outlet[]>([]);

  // Smart Restock (Auto-PR) & In-Transit Map (P2)
  const [restockModalOpen, setRestockModalOpen] = useState(false);
  const [loadingRestock, setLoadingRestock] = useState(false);
  const [restockSuggestions, setRestockSuggestions] = useState<RestockSuggestionItem[]>([]);
  const [inTransitMap, setInTransitMap] = useState<Record<string, number>>({});

  const fetchRestockInfo = async () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    setLoadingRestock(true);
    try {
      const res = await enterpriseCore4Api.getRestockSuggestions(activeOutlet?.id);
      if (res.status === 'success') {
        setRestockSuggestions(res.data || []);
        setInTransitMap(res.inTransitMap || {});
      }
    } catch {
      // silent fallback
    } finally {
      setLoadingRestock(false);
    }
  };

  useEffect(() => {
    fetchRestockInfo();
  }, [activeOutlet?.id]);

  // Stock Movement & Transfer Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [modalType, setModalType] = useState<'IN' | 'OUT' | 'ADJUST'>('IN');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [targetModalOutletId, setTargetModalOutletId] = useState<string | undefined>(undefined);
  const [transferSourceOutletId, setTransferSourceOutletId] = useState<string | undefined>(undefined);
  const [transferDefaultItemType, setTransferDefaultItemType] = useState<'RAW' | 'PRODUCT'>('RAW');
  const [transferDefaultItemId, setTransferDefaultItemId] = useState<string | undefined>(undefined);

  const fetchInventory = async () => {
    setLoading(true);
    try {
      const [prodRes, movRes, catRes] = await Promise.all([
        api.getProducts({ outletId: activeOutlet?.id }),
        api.getStockMovements({
          outletId: activeOutlet?.id,
          limit: 100,
          search: movementSearch.trim() || undefined,
          type: movementTypeFilter !== 'ALL' ? movementTypeFilter : undefined,
        }),
        api.getCategories(activeOutlet?.id),
      ]);

      if (prodRes.status === 'success') setProducts(prodRes.data);
      if (movRes.status === 'success') setMovements(movRes.data);
      if (catRes.status === 'success' && catRes.data) setCategories(catRes.data);
    } catch (err) {
      console.error('Gagal mengambil data inventori:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAllOutlets = async () => {
    try {
      const res = await api.getOutlets();
      if (res.status === 'success' && res.data) {
        setAllOutlets(res.data);
      }
    } catch (err) {
      console.error('Gagal mengambil data toko/outlet:', err);
    }
  };

  const fetchIngredients = async () => {
    setLoadingIngredients(true);
    try {
      const res = await api.getRecipeInventoryItems(activeOutlet?.id, ingredientScope, 'all');
      if (res.status === 'success' && res.data) {
        setIngredients(res.data);
      }
    } catch (err) {
      console.error('Gagal mengambil data bahan baku:', err);
    } finally {
      setLoadingIngredients(false);
    }
  };

  const fetchExpiryAlerts = async () => {
    try {
      const res = await api.getExpiryAlerts({ days: 30, outletId: activeOutlet?.id });
      if (res.status === 'success' && res.data) {
        setExpiryAlerts(res.data);
      }
    } catch (err) {
      console.error('Gagal mengambil alert kadaluarsa:', err);
    }
  };

  useEffect(() => {
    fetchInventory();
    fetchIngredients();
    fetchAllOutlets();
    fetchExpiryAlerts();
  }, [movementTypeFilter, activeOutlet?.id, ingredientScope]);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
    if (initialSubView) setProductSubView(initialSubView);
  }, [initialTab, initialSubView]);

  const isAllItemsTab = activeTab === 'ALL';
  const rawCapableItems = useMemo(
    () =>
      ingredients.filter((it) => {
        const ut = it.usageType || 'RAW_MATERIAL';
        return ut === 'RAW_MATERIAL' || ut === 'BOTH';
      }),
    [ingredients]
  );

  // Hitungan peran untuk filter chip di tab Semua Item
  const usageCounts = useMemo(() => {
    const counts = {
      ALL: ingredients.length,
      RAW_MATERIAL: 0,
      FINISHED_GOOD: 0,
      BOTH: 0,
      SUPPLY: 0,
    };
    ingredients.forEach((it) => {
      const ut = (it.usageType || 'RAW_MATERIAL') as InventoryUsageType;
      if (counts[ut] !== undefined) counts[ut] += 1;
    });
    return counts;
  }, [ingredients]);

  // Dataset aktif untuk tab Semua Item vs Bahan Baku (Resep)
  const baseInventoryList = isAllItemsTab ? ingredients : isLaundryMode ? ingredients : rawCapableItems;
  const roleScopedItems = isAllItemsTab && usageTypeFilter !== 'ALL'
    ? baseInventoryList.filter((it) => (it.usageType || 'RAW_MATERIAL') === usageTypeFilter)
    : baseInventoryList;

  const countAllIngredients = roleScopedItems.length;
  const countCriticalIngredients = roleScopedItems.filter((it) => {
    const s = Number(it.stock || 0);
    const r = Number(it.reorderPoint || 0);
    return s > 0 && s <= r;
  }).length;
  const countOutIngredients = roleScopedItems.filter((it) => Number(it.stock || 0) <= 0).length;
  const countSafeIngredients = roleScopedItems.filter((it) => {
    const s = Number(it.stock || 0);
    const r = Number(it.reorderPoint || 0);
    return s > r;
  }).length;

  const filteredIngredients = roleScopedItems.filter((ing) => {
    const stockVal = Number(ing.stock || 0);
    const reorderVal = Number(ing.reorderPoint || 0);

    if (ingredientStatusFilter === 'CRITICAL') {
      if (stockVal <= 0 || stockVal > reorderVal) return false;
    } else if (ingredientStatusFilter === 'OUT') {
      if (stockVal > 0) return false;
    } else if (ingredientStatusFilter === 'SAFE') {
      if (stockVal <= reorderVal) return false;
    }

    if (!ingredientSearch.trim()) return true;
    const q = ingredientSearch.toLowerCase();
    return (
      ing.name.toLowerCase().includes(q) ||
      (ing.itemCode && ing.itemCode.toLowerCase().includes(q)) ||
      ing.canonicalUom.toLowerCase().includes(q) ||
      (ing.linkedProductName && ing.linkedProductName.toLowerCase().includes(q))
    );
  });

  // Reset pagination ke halaman 1 saat filter atau pencarian berubah
  useEffect(() => {
    setIngredientPage(1);
  }, [ingredientSearch, ingredientStatusFilter, ingredientScope, usageTypeFilter, activeTab]);

  const totalIngredientPages = Math.max(1, Math.ceil(filteredIngredients.length / ingredientPageSize));
  const safeIngredientPage = Math.min(Math.max(1, ingredientPage), totalIngredientPages);
  const paginatedIngredients = filteredIngredients.slice(
    (safeIngredientPage - 1) * ingredientPageSize,
    safeIngredientPage * ingredientPageSize
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchInventory();
  };

  const openModal = (type: 'IN' | 'OUT' | 'ADJUST', product?: Product, customOutletId?: string) => {
    setModalType(type);
    setSelectedProduct(product || null);
    setSelectedIngredient(null);
    setTargetModalOutletId(customOutletId || activeOutlet?.id);
    setModalOpen(true);
  };

  const openIngredientModal = (type: 'IN' | 'OUT' | 'ADJUST', ing: RecipeInventoryItem) => {
    setModalType(type);
    setSelectedIngredient(ing);
    setSelectedProduct(null);
    setTargetModalOutletId(activeOutlet?.id);
    setModalOpen(true);
  };

  const openTransferModal = (
    customSourceOutletId?: string,
    defaultItemType: 'RAW' | 'PRODUCT' = 'RAW',
    defaultItemId?: string
  ) => {
    setTransferSourceOutletId(customSourceOutletId || activeOutlet?.id);
    setTransferDefaultItemType(defaultItemType);
    setTransferDefaultItemId(defaultItemId);
    setTransferModalOpen(true);
  };


  // Kalkulasi total statistik tab overview
  const isCompositeProd = (p: Product) => p.productType === 'COMPOSITE' || p.hasStock === false;
  const standardProducts = products.filter((p) => !isCompositeProd(p));

  const totalStockUnits = standardProducts.reduce((acc, p) => acc + (Number(p.stock) || 0), 0);
  const totalAssetValue = standardProducts.reduce(
    (acc, p) => acc + (Number(p.costPrice) || 0) * Math.max(0, Number(p.stock) || 0),
    0
  );

  const countAllProducts = products.length;
  const countOutProducts = standardProducts.filter((p) => Number(p.stock || 0) <= 0).length;
  const countLowProducts = standardProducts.filter((p) => {
    const s = Number(p.stock || 0);
    const minAlert = Number(p.minStockAlert || 5);
    return s > 0 && s <= minAlert;
  }).length;
  const countSafeProducts = standardProducts.filter((p) => {
    const s = Number(p.stock || 0);
    const minAlert = Number(p.minStockAlert || 5);
    return s > minAlert;
  }).length;

  // Kategori unik & hitungan produk jadi untuk filter (selaras 100% dengan master Menu & Produk)
  const categoriesWithCounts = useMemo(() => {
    const map = new Map<string, { id?: string; name: string; count: number }>();

    // 1. Masukkan semua master kategori (termasuk yang 0 produk) agar jumlah kategori sama persis dengan Menu & Produk
    categories.forEach((c) => {
      map.set(c.name, {
        id: c.id,
        name: c.name,
        count: 0,
      });
    });

    // 2. Hitung jumlah produk per kategori (dan tampung jika ada nama kategori dari produk yang belum ada di master)
    products.forEach((p) => {
      const catName = p.category?.name;
      if (catName) {
        if (!map.has(catName)) {
          map.set(catName, { id: p.category?.id, name: catName, count: 0 });
        }
        const item = map.get(catName)!;
        item.count += 1;
      }
    });

    return Array.from(map.values());
  }, [categories, products]);

  // Filter produk jadi
  const filteredProducts = products.filter((p) => {
    if (productSearch.trim()) {
      const q = productSearch.toLowerCase();
      const matchName = p.name.toLowerCase().includes(q);
      const matchSku = p.sku && p.sku.toLowerCase().includes(q);
      const matchBarcode = p.barcode && p.barcode.toLowerCase().includes(q);
      const matchCategory = p.category?.name && p.category.name.toLowerCase().includes(q);
      if (!matchName && !matchSku && !matchBarcode && !matchCategory) return false;
    }

    if (productCategoryFilter !== 'ALL' && p.category?.name !== productCategoryFilter) {
      return false;
    }

    if (productStockFilter === 'OUT') {
      return !isCompositeProd(p) && (Number(p.stock) || 0) <= 0;
    }
    if (productStockFilter === 'LOW') {
      return !isCompositeProd(p) && (Number(p.stock) || 0) > 0 && (Number(p.stock) || 0) <= (p.minStockAlert || 5);
    }
    if (productStockFilter === 'SAFE') {
      return !isCompositeProd(p) && (Number(p.stock) || 0) > (p.minStockAlert || 5);
    }

    return true;
  });

  // Reset pagination ke halaman 1 saat filter atau pencarian produk berubah
  useEffect(() => {
    setProductPage(1);
  }, [productSearch, productCategoryFilter, productStockFilter]);

  const totalProductPages = Math.max(1, Math.ceil(filteredProducts.length / productPageSize));
  const safeProductPage = Math.min(Math.max(1, productPage), totalProductPages);
  const startProductIndex = filteredProducts.length === 0 ? 0 : (safeProductPage - 1) * productPageSize + 1;
  const endProductIndex = Math.min(safeProductPage * productPageSize, filteredProducts.length);
  const paginatedProducts = filteredProducts.slice(
    (safeProductPage - 1) * productPageSize,
    safeProductPage * productPageSize
  );

  // Reset pagination ke halaman 1 saat filter kartu stok berubah
  useEffect(() => {
    setMovementPage(1);
  }, [movementSearch, movementTypeFilter]);

  const totalMovementPages = Math.max(1, Math.ceil(movements.length / movementPageSize));
  const safeMovementPage = Math.min(Math.max(1, movementPage), totalMovementPages);
  const paginatedMovements = movements.slice(
    (safeMovementPage - 1) * movementPageSize,
    safeMovementPage * movementPageSize
  );

  const getBadgeType = (type: string) => {
    switch (type) {
      case 'PURCHASE_IN':
        return { label: 'Stok Masuk (PO)', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
      case 'TRANSFER_IN':
        return { label: 'Mutasi Masuk Toko', color: 'bg-teal-50 text-teal-800 border-teal-200' };
      case 'TRANSFER_OUT':
        return { label: 'Mutasi Keluar Toko', color: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
      case 'SALE_OUT':
        return { label: 'Penjualan Kasir', color: 'bg-blue-50 text-blue-700 border-blue-200' };
      case 'DAMAGE_OUT':
        return { label: 'Barang Rusak', color: 'bg-rose-50 text-rose-700 border-rose-200' };
      case 'ADJUSTMENT':
        return { label: 'Stock Opname', color: 'bg-amber-50 text-amber-800 border-amber-200' };
      default:
        return { label: type, color: 'bg-slate-50 text-slate-700 border-slate-200' };
    }
  };

  const renderExpiryAlertsBanner = () => {
    if (expiryAlerts.length === 0) return null;
    return (
      <div className="p-4 rounded-3xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs animate-in fade-in">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-amber-100 text-amber-800 rounded-2xl shrink-0 mt-0.5">
            <AlertTriangle className="w-5 h-5 text-amber-700" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-extrabold text-amber-950 text-sm">
                {isLaundryMode
                  ? 'Peringatan Bahan Cuci Mendekati Kadaluarsa'
                  : isRetailMode
                  ? 'Peringatan Barang Mendekati Kedaluwarsa'
                  : 'Peringatan Bahan Baku Mendekati Kadaluarsa'}
              </h4>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-200 text-amber-900 whitespace-nowrap shrink-0">
                {expiryAlerts.length} Batch
              </span>
            </div>
            <p className="text-xs text-amber-800 mt-0.5">
              {isLaundryMode
                ? 'Terdapat batch bahan cuci & parfum dengan masa simpan kurang dari 30 hari atau telah kadaluarsa. Pastikan bahan segera digunakan (FIFO) atau diganti.'
                : isRetailMode
                ? 'Terdapat batch barang fisik dengan masa simpan kurang dari 30 hari atau telah kedaluwarsa. Pastikan stok segera diprioritaskan (FIFO) atau ditarik dari rak.'
                : 'Terdapat batch bahan baku fisik dengan masa simpan kurang dari 30 hari atau telah kadaluarsa. Pastikan bahan segera digunakan (FIFO) atau dimusnahkan.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowExpiryModal(true)}
          className="w-full sm:w-auto h-9 px-4 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors shrink-0 cursor-pointer whitespace-nowrap flex items-center justify-center"
        >
          Lihat Detail Batch
        </button>
      </div>
    );
  };

  const renderFnbTabBar = () => {
    if (isLaundryMode || isRetailMode) return null;
    const tabs: { key: 'ALL' | 'INGREDIENTS' | 'PRODUCTS'; label: string; count: number }[] = [
      { key: 'ALL', label: 'Semua Item', count: ingredients.length },
      { key: 'INGREDIENTS', label: 'Bahan Baku', count: rawCapableItems.length },
      { key: 'PRODUCTS', label: 'Produk Jadi', count: products.length },
    ];
    return (
      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto no-scrollbar -mx-1 px-1 sm:mx-0 sm:px-0">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setActiveTab(tab.key);
                if (tab.key === 'PRODUCTS') fetchInventory();
                else fetchIngredients();
              }}
              className={`relative px-4 py-2.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2 ${
                isActive ? 'text-blue-900' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full leading-none ${
                  isActive ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tab.count}
              </span>
              {isActive && (
                <span className="absolute left-2 right-2 bottom-0 h-0.5 rounded-full bg-blue-900" />
              )}
            </button>
          );
        })}
      </div>
    );
  };

  const hasAnyWarehouse = roleScopedItems.some((it) => Boolean(it.warehouseName));
  const hasActiveInventoryFilter =
    ingredientSearch.trim() !== '' ||
    ingredientStatusFilter !== 'ALL' ||
    (isAllItemsTab && usageTypeFilter !== 'ALL');
  const masterColCount =
    (isLaundryMode ? 5 : 6) + (hasAnyWarehouse ? 1 : 0);

  return (
    <div className="space-y-5">
      {/* ========================================================================= */}
      {/* TAB 1 & 2: SEMUA ITEM (DEFAULT) & BAHAN BAKU MENTAH / BAHAN CUCI */}
      {/* ========================================================================= */}
      {(activeTab === 'ALL' || activeTab === 'INGREDIENTS') && (
        <div className="space-y-4">
          {/* Header Ringkas */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                {isLaundryMode ? 'Stok Bahan Cuci' : 'Stok & Opname'}
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {activeOutlet?.name
                  ? `${activeOutlet.isWarehouse ? 'Gudang Pusat' : 'Outlet'}: ${activeOutlet.name}`
                  : 'Pantau saldo stok, HPP, dan penyesuaian fisik'}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
              <button
                type="button"
                onClick={() => {
                  fetchRestockInfo();
                  setRestockModalOpen(true);
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-amber-50 hover:border-amber-200 text-slate-700 hover:text-amber-900 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="Buat Purchase Request otomatis untuk item di bawah batas minimum"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Smart Restock</span>
                {restockSuggestions.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black leading-none">
                    {restockSuggestions.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setBulkOpnameMode('INGREDIENTS');
                  setBulkOperation('OPNAME');
                  setBulkOpnameOpen(true);
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="Lembar kerja massal: Opname, Stok Masuk, Stok Keluar, & Transfer"
              >
                <ClipboardCheck className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                <span>Opname Massal</span>
              </button>
              <button
                type="button"
                onClick={() => setCreateIngredientModalOpen(true)}
                className="h-9 px-3.5 rounded-xl bg-blue-900 hover:bg-blue-800 active:scale-95 text-white text-xs font-bold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{isLaundryMode ? 'Tambah Bahan' : 'Tambah Item'}</span>
              </button>
            </div>
          </div>

          {/* Tab Underline Bersih */}
          {renderFnbTabBar()}

          {/* Expiry Alerts Banner adaptif (Batch <= 30 Hari) */}
          {renderExpiryAlertsBanner()}

          {/* KPI Strip Kompak */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setIngredientStatusFilter('ALL')}
              className={`text-left px-4 py-3 bg-white border rounded-2xl transition-all cursor-pointer flex items-center justify-between gap-3 ${
                ingredientStatusFilter === 'ALL'
                  ? 'border-blue-900/40 ring-1 ring-blue-900/10'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-500">
                  {isLaundryMode ? 'Total Bahan' : isAllItemsTab ? 'Total Item' : 'Total Bahan Baku'}
                </p>
                <p className="text-xl font-black text-slate-900 leading-tight mt-0.5">{countAllIngredients}</p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
                <Package className="w-4 h-4" />
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setIngredientStatusFilter(
                  ingredientStatusFilter === 'CRITICAL' ? 'ALL' : 'CRITICAL'
                )
              }
              className={`text-left px-4 py-3 bg-white border rounded-2xl transition-all cursor-pointer flex items-center justify-between gap-3 ${
                ingredientStatusFilter === 'CRITICAL' || ingredientStatusFilter === 'OUT'
                  ? 'border-amber-400 ring-1 ring-amber-400/20'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-500">Menipis / Habis</p>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <p className="text-xl font-black text-amber-600 leading-tight">
                    {countCriticalIngredients + countOutIngredients}
                  </p>
                  {countOutIngredients > 0 && (
                    <span className="text-[11px] font-bold text-rose-600">
                      ({countOutIngredients} habis)
                    </span>
                  )}
                </div>
              </div>
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </button>

            <div className="px-4 py-3 bg-white border border-slate-200 rounded-2xl flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500">Nilai Persediaan (HPP)</p>
                <p className="text-xl font-black text-slate-900 font-mono tracking-tight leading-tight mt-0.5 truncate">
                  {formatRupiah(
                    roleScopedItems.reduce(
                      (sum, it) =>
                        sum + Math.max(0, Number(it.stock || 0)) * Number(it.averageCost || 0),
                      0
                    )
                  )}
                </p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <Boxes className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Kartu Tabel Utama (Toolbar Filter 1 Baris + Tabel Lega) */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            {/* Toolbar Filter 1 Baris */}
            <div className="p-3 sm:px-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ingredientSearch}
                  onChange={(e) => setIngredientSearch(e.target.value)}
                  placeholder="Cari nama item, kode, atau satuan..."
                  className="w-full h-9 pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-900/15 focus:border-blue-900 transition-all outline-none"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                {isAllItemsTab && !isLaundryMode && (
                  <div className="relative">
                    <select
                      value={usageTypeFilter}
                      onChange={(e) => setUsageTypeFilter(e.target.value as 'ALL' | InventoryUsageType)}
                      aria-label="Filter Peran Item"
                      className="h-9 appearance-none pl-3 pr-9 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:border-blue-900 outline-none cursor-pointer"
                    >
                      <option value="ALL">Semua Peran ({usageCounts.ALL})</option>
                      <option value="RAW_MATERIAL">Bahan Baku ({usageCounts.RAW_MATERIAL})</option>
                      <option value="FINISHED_GOOD">Produk Jadi ({usageCounts.FINISHED_GOOD})</option>
                      <option value="BOTH">Hybrid ({usageCounts.BOTH})</option>
                      <option value="SUPPLY">Operasional ({usageCounts.SUPPLY})</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                )}

                <div className="relative">
                  <select
                    value={ingredientStatusFilter}
                    onChange={(e) =>
                      setIngredientStatusFilter(e.target.value as 'ALL' | 'CRITICAL' | 'SAFE' | 'OUT')
                    }
                    aria-label="Filter Status Stok"
                    className="h-9 appearance-none pl-3 pr-9 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:border-blue-900 outline-none cursor-pointer"
                  >
                    <option value="ALL">Semua Status ({countAllIngredients})</option>
                    <option value="SAFE">Aman ({countSafeIngredients})</option>
                    <option value="CRITICAL">Menipis ({countCriticalIngredients})</option>
                    <option value="OUT">Habis ({countOutIngredients})</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>

                {activeOutlet && !activeOutlet.isWarehouse && (
                  <div className="relative">
                    <select
                      value={ingredientScope}
                      onChange={(e) => setIngredientScope(e.target.value as 'outlet' | 'all')}
                      aria-label="Cakupan Lokasi"
                      className="h-9 appearance-none pl-3 pr-9 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:border-blue-900 outline-none cursor-pointer"
                    >
                      <option value="outlet">Lokasi Ini</option>
                      <option value="all">Semua Master</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                )}

                {hasActiveInventoryFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setIngredientSearch('');
                      setIngredientStatusFilter('ALL');
                      setUsageTypeFilter('ALL');
                    }}
                    className="h-9 px-2.5 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Tabel Bersih & Lega */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600 min-w-[780px]">
                <thead className="bg-slate-50/70 text-[11px] font-bold uppercase text-slate-500 border-b border-slate-100 tracking-wide">
                  <tr>
                    <th className="px-4 py-3">Item</th>
                    {!isLaundryMode && <th className="px-4 py-3 w-[160px]">Peran</th>}
                    <th className="px-4 py-3 w-[170px]">Stok</th>
                    {hasAnyWarehouse && <th className="px-4 py-3 w-[150px]">Gudang Pasokan</th>}
                    <th className="px-4 py-3 w-[130px] text-right">HPP</th>
                    <th className="px-4 py-3 w-[140px] text-right">Nilai</th>
                    <th className="px-4 py-3 w-[155px] text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingIngredients ? (
                    <TableSkeleton rows={5} columns={masterColCount} actionCol />
                  ) : filteredIngredients.length === 0 ? (
                    <tr>
                      <td colSpan={masterColCount} className="px-5 py-14 text-center text-slate-400">
                        <Package className="w-9 h-9 mx-auto text-slate-300 mb-2" />
                        <p className="text-sm font-bold text-slate-700">
                          {isLaundryMode
                            ? 'Belum ada bahan cuci terdaftar'
                            : isAllItemsTab
                            ? 'Tidak ada item yang cocok'
                            : 'Belum ada item Bahan Baku / Hybrid'}
                        </p>
                        <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                          {hasActiveInventoryFilter
                            ? 'Coba ubah kata kunci pencarian atau reset filter.'
                            : isAllItemsTab
                            ? 'Tambahkan item persediaan baru (bahan baku, produk jadi, hybrid, atau operasional).'
                            : 'Ubah peran item yang sudah ada di tab "Semua Item" atau tambahkan bahan baku baru.'}
                        </p>
                        {hasActiveInventoryFilter ? (
                          <button
                            type="button"
                            onClick={() => {
                              setIngredientSearch('');
                              setIngredientStatusFilter('ALL');
                              setUsageTypeFilter('ALL');
                            }}
                            className="mt-3 px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                          >
                            Reset Filter
                          </button>
                        ) : !isAllItemsTab && !isLaundryMode && ingredients.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => setActiveTab('ALL')}
                            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            <span>Lihat Semua Item ({ingredients.length})</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCreateIngredientModalOpen(true)}
                            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 shrink-0" />
                            <span>Tambah Item Pertama</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    paginatedIngredients.map((ing) => {
                      const stockVal = Number(ing.stock || 0);
                      const reorderVal = Number(ing.reorderPoint || 0);
                      const isLow = stockVal <= reorderVal && stockVal > 0;
                      const isZero = stockVal <= 0;
                      const factor = Number(ing.purchaseConversionFactor || 1);
                      const roleKey = (ing.usageType || 'RAW_MATERIAL') as InventoryUsageType;

                      return (
                        <tr key={ing.id} className="hover:bg-slate-50/70 transition-colors">
                          {/* Item */}
                          <td className="px-4 py-3">
                            <span className="font-bold text-slate-900 text-xs sm:text-[13px] block">
                              {ing.name}
                            </span>
                            <span className="text-[11px] text-slate-400 font-medium block mt-0.5">
                              <span className="font-mono">{ing.itemCode || 'ITEM'}</span>
                              {' · '}
                              <span>{ing.canonicalUom}</span>
                              {factor > 1 && ing.purchaseUom && (
                                <>
                                  {' · '}
                                  <span>
                                    1 {ing.purchaseUom} = {factor.toLocaleString('id-ID')} {ing.canonicalUom}
                                  </span>
                                </>
                              )}
                            </span>
                          </td>

                          {/* Peran */}
                          {!isLaundryMode && (
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${USAGE_BADGE_STYLES[roleKey]}`}
                              >
                                {INVENTORY_USAGE_LABELS[roleKey]}
                              </span>
                              {ing.isLinkedToProduct && (
                                <span
                                  className="block text-[10px] text-slate-400 font-medium mt-1"
                                  title={`Tertaut ke produk kasir: ${ing.linkedProductName || ing.name}`}
                                >
                                  Tertaut kasir
                                </span>
                              )}
                            </td>
                          )}

                          {/* Stok */}
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  isZero ? 'bg-rose-500' : isLow ? 'bg-amber-500' : 'bg-emerald-500'
                                }`}
                                title={isZero ? 'Habis' : isLow ? 'Menipis' : 'Aman'}
                              />
                              <span
                                className={`font-mono font-bold text-xs sm:text-[13px] ${
                                  isZero
                                    ? 'text-rose-600'
                                    : isLow
                                    ? 'text-amber-600'
                                    : 'text-slate-900'
                                }`}
                              >
                                {stockVal.toLocaleString('id-ID')}
                              </span>
                              <span className="text-[11px] text-slate-400 font-medium">
                                {ing.canonicalUom}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-400 block mt-0.5 pl-3.5">
                              Min. {reorderVal.toLocaleString('id-ID')}
                              {factor > 1 && ing.purchaseUom && (
                                <> · ≈ {(stockVal / factor).toFixed(1)} {ing.purchaseUom}</>
                              )}
                            </span>
                            {(inTransitMap[ing.id] || 0) > 0 && (
                              <span className="text-[10px] text-blue-800 font-semibold block mt-0.5 pl-3.5">
                                +{Number(inTransitMap[ing.id]).toLocaleString('id-ID')} dlm perjalanan
                              </span>
                            )}
                          </td>

                          {/* Gudang Pasokan (muncul hanya jika ada) */}
                          {hasAnyWarehouse && (
                            <td className="px-4 py-3 whitespace-nowrap">
                              {ing.warehouseName ? (
                                <div>
                                  <span className="font-mono font-bold text-xs text-slate-800">
                                    {Number(ing.warehouseStock || 0).toLocaleString('id-ID')}
                                  </span>{' '}
                                  <span className="text-[10px] text-slate-400">{ing.canonicalUom}</span>
                                  <span
                                    className="block text-[10px] text-slate-400 truncate max-w-[140px] mt-0.5"
                                    title={ing.warehouseName}
                                  >
                                    {ing.warehouseName}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-300">—</span>
                              )}
                            </td>
                          )}

                          {/* HPP */}
                          <td className="px-4 py-3 text-right font-mono font-medium text-xs text-slate-700 whitespace-nowrap">
                            {formatRupiah(ing.averageCost || 0)}
                          </td>

                          {/* Nilai */}
                          <td className="px-4 py-3 text-right font-mono font-bold text-xs text-slate-900 whitespace-nowrap">
                            {formatRupiah(Math.max(0, stockVal) * Number(ing.averageCost || 0))}
                          </td>

                          {/* Aksi Cepat (ringkas tanpa bingkai ganda) */}
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-0.5 justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingIngredient(ing);
                                  setCreateIngredientModalOpen(true);
                                }}
                                title="Edit Master & Peran"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-900 hover:bg-blue-50 transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openIngredientModal('IN', ing)}
                                title="Stok Masuk"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                              >
                                <ArrowDownRight className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openIngredientModal('OUT', ing)}
                                title="Stok Keluar / Rusak"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openIngredientModal('ADJUST', ing)}
                                title="Stock Opname"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition-colors cursor-pointer"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                              </button>
                              {ing.warehouseName && (
                                <button
                                  type="button"
                                  onClick={() => openTransferModal(undefined, 'RAW', ing.id)}
                                  title={`Transfer dari ${ing.warehouseName}`}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 transition-colors cursor-pointer"
                                >
                                  <ArrowLeftRight className="w-3.5 h-3.5" />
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

            {/* Pagination */}
            {!loadingIngredients && filteredIngredients.length > 0 && (
              <TablePagination
                currentPage={safeIngredientPage}
                pageSize={ingredientPageSize}
                totalItems={filteredIngredients.length}
                onPageChange={setIngredientPage}
                onPageSizeChange={setIngredientPageSize}
                pageSizeOptions={[10, 25, 50, 100]}
                itemLabel={isAllItemsTab ? 'item' : 'bahan'}
              />
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: PRODUK JADI (RETAIL & SIAP JUAL) — HANYA MODE F&B / RETAIL */}
      {/* ========================================================================= */}
      {activeTab === 'PRODUCTS' && !isLaundryMode && (
        <div className="space-y-4">
          {/* Header Ringkas (selaras dengan tab Semua Item & Bahan Baku) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                {isRetailMode ? 'Stok Produk Retail' : 'Stok & Opname'}
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {activeOutlet?.name
                  ? `${activeOutlet.isWarehouse ? 'Gudang Pusat' : 'Outlet'}: ${activeOutlet.name}`
                  : 'Barang jadi siap jual & riwayat kartu stok'}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
              <button
                type="button"
                onClick={() => {
                  fetchRestockInfo();
                  setRestockModalOpen(true);
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-amber-50 hover:border-amber-200 text-slate-700 hover:text-amber-900 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="Buat Purchase Request otomatis untuk item di bawah batas minimum"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Smart Restock</span>
                {restockSuggestions.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black leading-none">
                    {restockSuggestions.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setBulkOpnameMode('PRODUCTS');
                  setBulkOperation('OPNAME');
                  setBulkOpnameOpen(true);
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="Lembar kerja massal: Opname, Stok Masuk, Stok Keluar, & Transfer Produk Jadi"
              >
                <ClipboardCheck className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                <span>Opname Massal</span>
              </button>
              <button
                type="button"
                onClick={() => setCreateProductModalOpen(true)}
                className="h-9 px-3.5 rounded-xl bg-blue-900 hover:bg-blue-800 active:scale-95 text-white text-xs font-bold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Tambah Produk</span>
              </button>
            </div>
          </div>

          {/* Tab Underline Bersih */}
          {renderFnbTabBar()}

          {/* Expiry Alerts Banner Khusus Barang Jadi Retail (Batch <= 30 Hari) */}
          {isRetailMode && renderExpiryAlertsBanner()}

          {/* KPI Strip Kompak */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => {
                setProductStockFilter('ALL');
                setProductCategoryFilter('ALL');
                setProductSubView('INVENTORY');
              }}
              className={`text-left px-4 py-3 bg-white border rounded-2xl transition-all cursor-pointer flex items-center justify-between gap-2 ${
                productStockFilter === 'ALL' && productSubView === 'INVENTORY'
                  ? 'border-blue-900/40 ring-1 ring-blue-900/10'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-500">Total SKU</p>
                <p className="text-xl font-black text-slate-900 leading-tight mt-0.5">{countAllProducts}</p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
                <Boxes className="w-4 h-4" />
              </div>
            </button>

            <div className="px-4 py-3 bg-white border border-slate-200 rounded-2xl flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold text-slate-500">Total Unit</p>
                <p className="text-xl font-black text-slate-900 leading-tight mt-0.5">
                  {totalStockUnits.toLocaleString('id-ID')}
                </p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setProductStockFilter('LOW');
                setProductSubView('INVENTORY');
              }}
              className={`text-left px-4 py-3 bg-white border rounded-2xl transition-all cursor-pointer flex items-center justify-between gap-2 ${
                productStockFilter === 'LOW' && productSubView === 'INVENTORY'
                  ? 'border-amber-400 ring-1 ring-amber-400/20'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-500">Menipis / Habis</p>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-xl font-black text-amber-600 leading-tight">
                    {countLowProducts + countOutProducts}
                  </span>
                  {countOutProducts > 0 && (
                    <span className="text-[11px] font-bold text-rose-600">({countOutProducts} habis)</span>
                  )}
                </div>
              </div>
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </button>

            <div className="px-4 py-3 bg-white border border-slate-200 rounded-2xl flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500">Nilai Aset (HPP)</p>
                <p className="text-lg sm:text-xl font-black font-mono tracking-tight text-slate-900 leading-tight mt-0.5 truncate">
                  {formatRupiah(totalAssetValue)}
                </p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <ArrowDownRight className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Sub-View Switcher (Segmented ringkas) */}
          <div className="inline-flex items-center p-1 bg-slate-100 border border-slate-200/80 rounded-xl gap-1">
            <button
              type="button"
              onClick={() => setProductSubView('INVENTORY')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                productSubView === 'INVENTORY'
                  ? 'bg-white text-blue-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Package className="w-3.5 h-3.5 shrink-0" />
              <span>Daftar Stok ({filteredProducts.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setProductSubView('MOVEMENTS')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                productSubView === 'MOVEMENTS'
                  ? 'bg-white text-blue-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
              <span>Riwayat Kartu Stok ({movements.length})</span>
            </button>
          </div>

          {/* TAB CONTENT A: TABEL INVENTORI PRODUK JADI */}
          {productSubView === 'INVENTORY' && (
            <div className="space-y-4">
              {/* Filter, Search & Quick Chips Toolbar */}
              <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-xs space-y-3.5">
                <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                  <div className="flex flex-col sm:flex-row items-center gap-3 flex-1">
                    <div className="relative w-full sm:w-72">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        placeholder="Cari produk jadi (nama, SKU, barcode)..."
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs sm:text-sm font-medium text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 transition-all outline-none"
                      />
                    </div>

                    {/* Dropdown Kategori Murni (Menampilkan Semua Kategori Termasuk yang 0 Produk) */}
                    {categoriesWithCounts.length > 0 && (
                      <div className="relative w-full sm:w-auto">
                        <select
                          value={productCategoryFilter}
                          onChange={(e) => setProductCategoryFilter(e.target.value)}
                          className="w-full sm:w-auto appearance-none pr-10 pl-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold text-slate-700 hover:bg-slate-100/60 focus:bg-white focus:border-blue-900 focus:ring-2 focus:ring-blue-900/10 outline-none cursor-pointer transition-all"
                        >
                          <option value="ALL">Semua Kategori ({products.length})</option>
                          {categoriesWithCounts.map((cat) => (
                            <option key={cat.name} value={cat.name}>
                              {cat.name} ({cat.count})
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    )}
                  </div>

                  <div className="text-xs text-slate-500 font-bold px-2 self-end md:self-auto">
                    Menampilkan{' '}
                    <span className="text-blue-900 font-black">
                      {filteredProducts.length === 0 ? '0' : `${startProductIndex}-${endProductIndex}`}
                    </span>{' '}
                    dari {products.length} produk
                  </div>
                </div>

                {/* Quick Status Chips */}
                <div className="flex items-center gap-2 overflow-x-auto scrollbar-none flex-nowrap sm:flex-wrap pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1 whitespace-nowrap shrink-0">Status Stok:</span>
                  <button
                    type="button"
                    onClick={() => setProductStockFilter('ALL')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      productStockFilter === 'ALL'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <span>Semua Produk</span>
                    <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[10px]">{countAllProducts}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setProductStockFilter('LOW')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      productStockFilter === 'LOW'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Menipis</span>
                    <span className="px-1.5 py-0.2 rounded-md bg-amber-900/20 text-[10px] font-extrabold">{countLowProducts}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setProductStockFilter('OUT')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      productStockFilter === 'OUT'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                    }`}
                  >
                    <span>Habis (0)</span>
                    <span className="px-1.5 py-0.2 rounded-md bg-rose-900/20 text-[10px] font-extrabold">{countOutProducts}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setProductStockFilter('SAFE')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      productStockFilter === 'SAFE'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Stok Aman</span>
                    <span className="px-1.5 py-0.2 rounded-md bg-emerald-900/20 text-[10px] font-extrabold">{countSafeProducts}</span>
                  </button>
                </div>
              </div>

              {/* Tabel Daftar Produk Jadi */}
              <div className="bg-white border border-slate-200 rounded-3xl shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-600 min-w-[1100px]">
                    <thead className="bg-slate-50/90 text-[11px] font-black uppercase text-slate-500 border-b border-slate-200 tracking-wider">
                      <tr>
                        <th className="px-5 py-3.5 pl-6 min-w-[240px] whitespace-nowrap">Produk &amp; SKU</th>
                        <th className="px-4 py-3.5 min-w-[120px] text-center whitespace-nowrap">Kategori</th>
                        <th className="px-5 py-3.5 min-w-[170px] text-center whitespace-nowrap">Stok Fisik Toko</th>
                        <th className="px-4 py-3.5 min-w-[140px] text-right whitespace-nowrap">Harga Modal (HPP)</th>
                        <th className="px-4 py-3.5 min-w-[150px] text-right whitespace-nowrap">Nilai Aset Stok</th>
                        <th className="px-4 py-3.5 min-w-[140px] text-right whitespace-nowrap">Harga Jual</th>
                        <th className="px-4 py-3.5 pr-6 min-w-[160px] text-center whitespace-nowrap">Aksi Mutasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {loading ? (
                        <TableSkeleton rows={5} columns={7} actionCol />
                      ) : filteredProducts.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-5 py-14 text-center text-slate-400">
                            <Boxes className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                            <p className="text-sm font-bold text-slate-700">
                              {products.length === 0
                                ? 'Belum Ada Katalog Produk Terdaftar'
                                : 'Tidak Ada Produk Sesuai Filter'}
                            </p>
                            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                              {products.length === 0
                                ? isLaundryMode
                                  ? 'Belum ada perlengkapan/produk retail terdaftar. Klik "+ Tambah Produk Baru" di atas untuk menambahkan barang siap jual (hanger, plastik, parfum eceran).'
                                  : 'Silakan tambahkan produk baru melalui menu "Katalog & Menu" atau lakukan penerimaan stok masuk pertama.'
                                : 'Coba ubah kata kunci pencarian atau atur ulang filter status stok.'}
                            </p>
                            {products.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setProductSearch('');
                                  setProductCategoryFilter('ALL');
                                  setProductStockFilter('ALL');
                                }}
                                className="mt-3 px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Reset Semua Filter</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        paginatedProducts.map((p) => {
                          const isComposite = p.productType === 'COMPOSITE' || p.hasStock === false;
                          const stockVal = isComposite ? 0 : Number(p.stock || 0);
                          const minAlert = Number(p.minStockAlert || 5);
                          const isZero = stockVal <= 0;
                          const isLow = stockVal > 0 && stockVal <= minAlert;
                          const totalVal = isComposite ? 0 : stockVal * Number(p.costPrice || 0);

                          return (
                            <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                              {/* Produk & SKU */}
                              <td className="px-5 py-3.5 pl-6">
                                <div className="flex items-center gap-3">
                                  {p.imageUrl ? (
                                    <img
                                      src={p.imageUrl}
                                      alt={p.name}
                                      className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                                    />
                                  ) : (
                                    <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0 font-black text-xs">
                                      {p.name.slice(0, 2).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="space-y-1 min-w-0">
                                    <span className="font-extrabold text-slate-900 text-xs block leading-tight">
                                      {p.name}
                                    </span>
                                    <div className="flex items-center flex-wrap gap-1.5">
                                      <span className="font-mono text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-200/80 px-1.5 py-0.5 rounded-md">
                                        SKU: {p.sku || '-'}
                                      </span>
                                      {p.barcode && (
                                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500 bg-slate-50 border border-slate-200/70 px-1.5 py-0.5 rounded-md" title={`Barcode: ${p.barcode}`}>
                                          <Barcode className="w-3 h-3 text-slate-400" />
                                          <span>{p.barcode}</span>
                                        </span>
                                      )}
                                      <span className="text-[10px] font-extrabold text-blue-800 bg-blue-50 border border-blue-200/70 px-1.5 py-0.5 rounded-md">
                                        {p.unit || 'Pcs'}
                                      </span>
                                      {isComposite && (
                                        <span className="text-[10px] font-extrabold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md">
                                          {isLaundryMode ? '✨ Olahan Servis' : '✨ Olahan BOM'}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>

                              {/* Kategori */}
                              <td className="px-4 py-3.5 text-center whitespace-nowrap">
                                <span className="px-2.5 py-1 rounded-xl bg-blue-50 text-blue-900 font-bold text-[10px] border border-blue-200 whitespace-nowrap inline-block">
                                  {p.category?.name || 'Umum'}
                                </span>
                              </td>

                              {/* Stok Fisik & Status */}
                              <td className="px-5 py-3.5 text-center whitespace-nowrap">
                                {isComposite ? (
                                  <div className="flex flex-col items-center justify-center gap-0.5 whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 text-amber-900 border border-amber-200/90 font-extrabold text-[11px] shadow-2xs whitespace-nowrap">
                                      <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                      <span>{isLaundryMode ? 'Bahan Operasional' : 'Olahan Dapur (BOM)'}</span>
                                    </span>
                                    <span className="text-[10px] text-amber-700/80 font-semibold whitespace-nowrap">
                                      {isLaundryMode ? 'Kalkulasi Bahan' : 'Kalkulasi Resep'}
                                    </span>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-center gap-2 whitespace-nowrap">
                                    <span
                                      className={`w-2 h-2 rounded-full shrink-0 ${
                                        isZero
                                          ? 'bg-rose-500 ring-2 ring-rose-200'
                                          : isLow
                                          ? 'bg-amber-500 ring-2 ring-amber-200'
                                          : 'bg-emerald-500 ring-2 ring-emerald-200'
                                      }`}
                                    />
                                    <span
                                      className={`text-xs font-mono font-bold whitespace-nowrap ${
                                        isZero
                                          ? 'text-rose-600'
                                          : isLow
                                          ? 'text-amber-600'
                                          : 'text-slate-900'
                                      }`}
                                    >
                                      {stockVal.toLocaleString('id-ID')}
                                    </span>
                                    <span className="text-[11px] text-slate-400 font-semibold whitespace-nowrap">
                                      {p.unit || 'Unit'}
                                    </span>
                                    {isZero ? (
                                      <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold whitespace-nowrap">
                                        Habis
                                      </span>
                                    ) : isLow ? (
                                      <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold whitespace-nowrap">
                                        Menipis
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold whitespace-nowrap">
                                        Aman
                                      </span>
                                    )}
                                  </div>
                                )}
                              </td>

                              {/* Harga Modal HPP */}
                              <td className="px-4 py-3.5 text-right font-mono text-xs font-bold text-slate-700 whitespace-nowrap">
                                {formatRupiah(p.costPrice || 0)}
                              </td>

                              {/* Nilai Aset Stok */}
                              <td className="px-4 py-3.5 text-right font-mono text-xs font-black text-slate-900 whitespace-nowrap">
                                {isComposite ? '-' : formatRupiah(totalVal)}
                              </td>

                              {/* Harga Jual */}
                              <td className="px-4 py-3.5 text-right font-mono text-xs font-black text-blue-900 whitespace-nowrap">
                                {formatRupiah(p.basePrice || p.price || 0)}
                              </td>

                              {/* Aksi Mutasi */}
                              <td className="px-4 py-3.5 pr-6 text-center whitespace-nowrap">
                                {isComposite ? (
                                  <div className="flex items-center justify-center whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveTab('INGREDIENTS');
                                        dialog.toast(
                                          isLaundryMode
                                            ? `"${p.name}" menggunakan bahan operasional. Mutasi persediaan dikelola melalui tab Bahan Cuci.`
                                            : `"${p.name}" adalah menu olahan dapur. Mutasi persediaan (kulakan/rusak/opname) dikelola melalui tab Bahan Baku.`,
                                          'info'
                                        );
                                      }}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50/80 hover:bg-amber-100 text-amber-900 border border-amber-200/90 font-bold text-xs transition-all cursor-pointer shadow-2xs hover:shadow-xs active:scale-95 whitespace-nowrap"
                                      title={isLaundryMode ? "Layanan dihitung dari bahan cuci. Klik untuk beralih ke tab Bahan Cuci." : "Menu olahan dapur dihitung dari bahan baku. Klik untuk beralih ke tab Bahan Baku."}
                                    >
                                      <Boxes className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                      <span>{isLaundryMode ? 'Via Bahan Cuci' : 'Via Bahan Baku'}</span>
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center p-1 bg-slate-100/80 border border-slate-200/80 rounded-xl gap-1 justify-center whitespace-nowrap">
                                    {/* Stok Masuk */}
                                    <div className="relative group flex items-center">
                                      <button
                                        type="button"
                                        onClick={() => openModal('IN', p)}
                                        className="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 transition-all cursor-pointer"
                                      >
                                        <ArrowDownRight className="w-4 h-4" />
                                      </button>
                                      <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:flex flex-col items-center pointer-events-none z-30">
                                        <span className="px-2 py-1 rounded bg-slate-900 text-[10px] font-bold text-white whitespace-nowrap shadow-xl border border-slate-700">
                                          Stok Masuk (PO)
                                        </span>
                                        <div className="w-1.5 h-1 border-solid border-t-slate-900 border-t-4 border-x-transparent border-x-4 border-b-0" />
                                      </div>
                                    </div>

                                    {/* Transfer */}
                                    <div className="relative group flex items-center">
                                      <button
                                        type="button"
                                        onClick={() => openTransferModal(undefined, 'PRODUCT', p.id)}
                                        className="w-8 h-8 rounded-lg flex items-center justify-center text-teal-700 hover:bg-teal-50 hover:text-teal-800 transition-all cursor-pointer"
                                      >
                                        <ArrowLeftRight className="w-4 h-4" />
                                      </button>
                                      <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:flex flex-col items-center pointer-events-none z-30">
                                        <span className="px-2 py-1 rounded bg-slate-900 text-[10px] font-bold text-white whitespace-nowrap shadow-xl border border-slate-700">
                                          Transfer Toko
                                        </span>
                                        <div className="w-1.5 h-1 border-solid border-t-slate-900 border-t-4 border-x-transparent border-x-4 border-b-0" />
                                      </div>
                                    </div>

                                    {/* Stok Rusak */}
                                    <div className="relative group flex items-center">
                                      <button
                                        type="button"
                                        onClick={() => openModal('OUT', p)}
                                        className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-700 hover:bg-rose-50 hover:text-rose-800 transition-all cursor-pointer"
                                      >
                                        <ArrowUpRight className="w-4 h-4" />
                                      </button>
                                      <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:flex flex-col items-center pointer-events-none z-30">
                                        <span className="px-2 py-1 rounded bg-slate-900 text-[10px] font-bold text-white whitespace-nowrap shadow-xl border border-slate-700">
                                          Stok Rusak
                                        </span>
                                        <div className="w-1.5 h-1 border-solid border-t-slate-900 border-t-4 border-x-transparent border-x-4 border-b-0" />
                                      </div>
                                    </div>

                                    {/* Stock Opname */}
                                    <div className="relative group flex items-center">
                                      <button
                                        type="button"
                                        onClick={() => openModal('ADJUST', p)}
                                        className="w-8 h-8 rounded-lg flex items-center justify-center text-blue-900 hover:bg-blue-50 hover:text-blue-950 transition-all cursor-pointer"
                                      >
                                        <SlidersHorizontal className="w-4 h-4" />
                                      </button>
                                      <div className="absolute bottom-full mb-2 right-0 hidden group-hover:flex flex-col items-end pointer-events-none z-30">
                                        <span className="px-2 py-1 rounded bg-slate-900 text-[10px] font-bold text-white whitespace-nowrap shadow-xl border border-slate-700">
                                          Stock Opname
                                        </span>
                                        <div className="w-1.5 h-1 mr-2 border-solid border-t-slate-900 border-t-4 border-x-transparent border-x-4 border-b-0" />
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Produk Jadi */}
                {!loading && filteredProducts.length > 0 && (
                  <TablePagination
                    currentPage={safeProductPage}
                    pageSize={productPageSize}
                    totalItems={filteredProducts.length}
                    onPageChange={setProductPage}
                    onPageSizeChange={setProductPageSize}
                    pageSizeOptions={[10, 25, 50, 100]}
                    itemLabel="produk"
                  />
                )}
              </div>
            </div>
          )}

          {/* TAB CONTENT B: RIWAYAT KARTU STOK (AUDIT MUTASI) */}
          {productSubView === 'MOVEMENTS' && (
            <div className="space-y-4">
              {/* Search & Filter Toolbar */}
              <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h4 className="font-extrabold text-slate-900 text-sm">
                    Audit Trail Mutasi Stok Produk
                  </h4>
                  <p className="text-xs text-slate-500 font-medium">
                    Setiap penambahan atau pengurangan stok tercatat otomatis untuk keperluan verifikasi dan audit
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
                  <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-56">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={movementSearch}
                      onChange={(e) => setMovementSearch(e.target.value)}
                      placeholder="Cari SKU, produk, PO..."
                      className="w-full h-10 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-900 font-medium text-slate-800"
                    />
                  </form>

                  <div className="relative w-full sm:w-auto">
                    <select
                      value={movementTypeFilter}
                      onChange={(e) => setMovementTypeFilter(e.target.value)}
                      className="w-full sm:w-auto h-10 appearance-none pr-10 pl-3.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-bold focus:outline-none focus:bg-white focus:border-blue-900 cursor-pointer"
                    >
                      <option value="ALL">Semua Mutasi</option>
                      <option value="PURCHASE_IN">Stok Masuk (PO)</option>
                      <option value="TRANSFER_IN">Mutasi Masuk Toko</option>
                      <option value="TRANSFER_OUT">Mutasi Keluar Toko</option>
                      <option value="SALE_OUT">Penjualan Kasir</option>
                      <option value="DAMAGE_OUT">Barang Rusak</option>
                      <option value="ADJUSTMENT">Stock Opname</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Tabel Riwayat Kartu Stok */}
              <div className="bg-white border border-slate-200 rounded-3xl shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs min-w-[1000px]">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/90 text-slate-500 font-bold text-[11px] uppercase tracking-wider">
                        <th className="py-3.5 px-4 pl-6 min-w-[150px] whitespace-nowrap">Waktu</th>
                        <th className="py-3.5 px-4 min-w-[200px]">Nama Produk</th>
                        <th className="py-3.5 px-4 min-w-[140px] whitespace-nowrap">Tipe Mutasi</th>
                        <th className="py-3.5 px-4 min-w-[140px] text-right whitespace-nowrap">Perubahan Qty</th>
                        <th className="py-3.5 px-4 min-w-[140px] whitespace-nowrap">Petugas (PIC)</th>
                        <th className="py-3.5 px-4 pr-6 min-w-[200px] whitespace-nowrap">Keterangan / Catatan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-800 font-medium">
                      {loading ? (
                        <TableSkeleton rows={5} columns={6} />
                      ) : movements.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400">
                            <EmptyState
                              icon={<FileSpreadsheet className="w-7 h-7 text-blue-900" />}
                              title="Belum Ada Riwayat Mutasi Stok"
                              description={
                                isLaundryMode
                                  ? 'Transaksi bahan cuci masuk, pemakaian di workshop, atau penyesuaian opname stok akan otomatis tercatat di sini.'
                                  : 'Transaksi bahan baku masuk, penjualan di kasir, atau penyesuaian opname stok akan otomatis tercatat di sini.'
                              }
                            />
                          </td>
                        </tr>
                      ) : (
                        paginatedMovements.map((m) => {
                          const badge = getBadgeType(m.type);
                          const isPositive = m.quantity > 0;
                          const formattedQty = Number(m.quantity || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });

                          return (
                            <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                              {/* Waktu */}
                              <td className="py-3.5 px-4 pl-6 text-xs text-slate-500 whitespace-nowrap font-medium">
                                {new Date(m.createdAt).toLocaleString('id-ID', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </td>

                              {/* Produk */}
                              <td className="py-3.5 px-4">
                                <div className="font-extrabold text-slate-900 text-xs">
                                  {m.product?.name || (isLaundryMode ? 'Item Terhapus / Bahan Cuci' : 'Item Terhapus / Bahan Mentah')}
                                </div>
                                <div className="font-mono text-[11px] text-slate-400 font-semibold">{m.product?.sku || '-'}</div>
                              </td>

                              {/* Tipe Mutasi */}
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${badge.color}`}>
                                  {badge.label}
                                </span>
                              </td>

                              {/* Qty Perubahan */}
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <span
                                  className={`font-mono font-bold text-xs ${
                                    isPositive ? 'text-emerald-700' : 'text-rose-600'
                                  }`}
                                >
                                  {isPositive ? `+${formattedQty}` : formattedQty} {m.product?.unit || 'PCS'}
                                </span>
                              </td>

                              {/* Petugas */}
                              <td className="py-3.5 px-4 text-xs font-bold text-slate-700 whitespace-nowrap">
                                {m.user?.name || 'Sistem / Otomatis'}
                              </td>

                              {/* Catatan */}
                              <td className="py-3.5 px-4 pr-6 text-xs text-slate-600 max-w-xs truncate">
                                {m.notes || '-'}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Kartu Stok */}
                {!loading && movements.length > 0 && (
                  <TablePagination
                    currentPage={safeMovementPage}
                    pageSize={movementPageSize}
                    totalItems={movements.length}
                    onPageChange={setMovementPage}
                    onPageSizeChange={setMovementPageSize}
                    pageSizeOptions={[10, 25, 50, 100]}
                    itemLabel="mutasi"
                  />
                )}
              </div>
            </div>
          )}
        </div>
      )}





      {/* ========================================================================= */}
      {/* MODAL: TRANSAKSI MUTASI STOK (PO MASUK, RUSAK, OPNAME) */}
      {/* ========================================================================= */}
      <StockMovementModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setSelectedIngredient(null);
        }}
        onSuccess={() => {
          fetchInventory();
          fetchIngredients();
          fetchAllOutlets();
        }}
        products={products}
        defaultProduct={selectedProduct}
        defaultIngredient={selectedIngredient}
        defaultType={modalType}
        outletId={targetModalOutletId || activeOutlet?.id}
      />

      {/* ========================================================================= */}
      {/* LEMBAR KERJA KHUSUS: INVENTORI MASSAL (FULL SCREEN WORKSPACE) */}
      {/* ========================================================================= */}
      <FullScreenBulkOpnameModal
        isOpen={bulkOpnameOpen}
        onClose={() => setBulkOpnameOpen(false)}
        onSuccess={(msg) => {
          fetchInventory();
          fetchIngredients();
          fetchAllOutlets();
          dialog.toast(msg || 'Aktivitas inventori massal berhasil dicatat ke sistem!', 'success');
        }}
        activeOutlet={activeOutlet}
        initialMode={bulkOpnameMode}
        initialOperation={bulkOperation}
        products={products}
        categories={categories}
        ingredients={ingredients}
        outlets={allOutlets}
        isLaundryMode={isLaundryMode}
        isRetailMode={isRetailMode}
      />

      {/* ========================================================================= */}
      {/* MODAL: TRANSFER STOK ANTAR TOKO / GUDANG */}
      {/* ========================================================================= */}
      <StockTransferModal
        isOpen={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        onSuccess={() => {
          fetchInventory();
          fetchAllOutlets();
          fetchIngredients();
        }}
        activeOutlet={activeOutlet}
        defaultSourceOutletId={transferSourceOutletId}
        defaultItemType={transferDefaultItemType}
        defaultInventoryItemId={transferDefaultItemId}
        products={products}
      />

      {/* ========================================================================= */}
      {/* MODAL: TAMBAH MASTER BAHAN BAKU BARU */}
      {/* ========================================================================= */}
      <CreateIngredientModal
        isOpen={createIngredientModalOpen}
        onClose={() => {
          setCreateIngredientModalOpen(false);
          setEditingIngredient(null);
        }}
        initialData={editingIngredient}
        outletId={activeOutlet?.id}
        isLaundryMode={isLaundryMode}
        onSuccess={() => {
          fetchIngredients();
          fetchInventory();
        }}
      />

      {/* ========================================================================= */}
      {/* MODAL: TAMBAH MASTER PRODUK JADI BARU (HANYA F&B / RETAIL) */}
      {/* ========================================================================= */}
      {!isLaundryMode && (
        <ProductModal
          isOpen={createProductModalOpen}
          onClose={() => setCreateProductModalOpen(false)}
          onSuccess={() => {
            fetchInventory();
          }}
          categories={categories}
          outletId={activeOutlet?.id}
          isLaundryMode={isLaundryMode}
          isRetailMode={isRetailMode}
        />
      )}


      {/* Modal: Detail Batch Kadaluarsa */}
      {showExpiryModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-3xl rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh]">
            <div className="p-4 sm:px-6 sm:py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-amber-50 text-amber-700 rounded-2xl border border-amber-200 shrink-0">
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-slate-900 text-sm sm:text-base truncate">
                    Batch Bahan Baku Mendekati Kadaluarsa
                  </h3>
                  <p className="text-xs text-slate-500 font-medium truncate">
                    Daftar persediaan fisik dengan tanggal kedaluwarsa &le; 30 hari
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowExpiryModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
              <div className="border border-slate-200 rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[540px]">
                  <thead>
                    <tr className="bg-slate-50 text-[11px] font-extrabold text-slate-500 uppercase border-b border-slate-200">
                      <th className="py-2.5 px-3">{isRetailMode ? 'Produk / Barang' : 'Bahan Baku'}</th>
                      <th className="py-2.5 px-3">No. Batch</th>
                      <th className="py-2.5 px-3">Tgl Kadaluarsa</th>
                      <th className="py-2.5 px-3 text-right">Sisa Stok</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expiryAlerts.map((batch) => {
                      const expDate = new Date(batch.expirationDate);
                      const isExpired = expDate.getTime() < Date.now();
                      const totalStock = (batch.balances || []).reduce(
                        (sum, b) => sum + (b.quantityOnHand || 0),
                        0
                      );

                      return (
                        <tr key={batch.id} className="hover:bg-slate-50/60">
                          <td className="py-3 px-3">
                            <span className="font-bold text-slate-900 block">
                              {batch.inventoryItem?.name || 'Bahan Baku'}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {batch.inventoryItem?.itemCode || '-'}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-slate-800">
                            {batch.batchNumber}
                          </td>
                          <td className="py-3 px-3 font-semibold text-slate-700">
                            {expDate.toLocaleDateString('id-ID', {
                              day: '2-digit',
                              month: 'long',
                              year: 'numeric',
                            })}
                          </td>
                          <td className="py-3 px-3 text-right font-extrabold text-slate-900">
                            {totalStock} {batch.inventoryItem?.canonicalUom || ''}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {isExpired ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                                Sudah Lewat
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                Segera Habis
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="p-4 sm:px-6 border-t border-slate-200 bg-slate-50 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))] flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowExpiryModal(false)}
                className="w-full sm:w-auto h-10 px-5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Smart Restock (Auto-PR) */}
      <SmartRestockModal
        isOpen={restockModalOpen}
        onClose={() => setRestockModalOpen(false)}
        activeOutlet={activeOutlet}
        suggestions={restockSuggestions}
        loading={loadingRestock}
        onSuccess={() => {
          fetchRestockInfo();
        }}
      />
    </div>
  );
};
