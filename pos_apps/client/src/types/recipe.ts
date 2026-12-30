export type InventoryUsageType = 'RAW_MATERIAL' | 'FINISHED_GOOD' | 'BOTH' | 'SUPPLY';

export const INVENTORY_USAGE_LABELS: Record<InventoryUsageType, string> = {
  RAW_MATERIAL: 'Bahan Baku',
  FINISHED_GOOD: 'Produk Jadi',
  BOTH: 'Hybrid (Jual & Resep)',
  SUPPLY: 'Operasional',
};

export interface RecipeInventoryItem {
  id: string;
  itemCode?: string;
  name: string;
  canonicalUom: string;
  purchaseUom?: string | null;
  purchaseConversionFactor?: number;
  averageCost?: number;
  stock?: number;
  warehouseStock?: number;
  warehouseId?: string | null;
  warehouseName?: string | null;
  supplySource?: 'WAREHOUSE' | 'OUTLET_LOCAL';
  reorderPoint?: number;
  usageType?: InventoryUsageType;
  isLinkedToProduct?: boolean;
  linkedProductId?: string | null;
  linkedProductName?: string | null;
  linkedProductType?: string | null;
}

export interface RecipeItem {
  id?: string;
  inventoryItemId: string;
  quantity: number;
  costRatio?: number;
  inventoryItem?: RecipeInventoryItem;
}

export interface RecipeProductVariant {
  id: string;
  name: string;
  sku?: string;
  price: number;
  product?: {
    id: string;
    name: string;
    category?: {
      id: string;
      name: string;
    };
  };
}

export interface Recipe {
  id: string;
  productVariantId: string;
  instructions?: string | null;
  yieldQuantity: number;
  productVariant?: RecipeProductVariant;
  items: RecipeItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface UpsertRecipeInput {
  productVariantId: string;
  instructions?: string | null;
  yieldQuantity?: number;
  items: {
    inventoryItemId: string;
    quantity: number;
    costRatio?: number;
  }[];
}
