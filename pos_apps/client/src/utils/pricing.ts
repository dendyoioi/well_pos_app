import type { CartItem } from '../types/order';

export interface EffectivePricingResult {
  price: number;
  basePrice: number;
  isTierApplied: boolean;
  minQuantity?: number;
  tierSavingsPerUnit: number;
}

/**
 * Menghitung harga efektif item keranjang kasir dengan mendeteksi
 * struktur Harga Grosir Bertingkat (Product Price Tiers).
 */
export function getEffectiveItemPricing(item: CartItem): EffectivePricingResult {
  const originalBasePrice =
    item.selectedVariant?.price ?? item.product?.price ?? item.product?.basePrice ?? 0;

  const modifierExtra = (item.selectedModifiers || []).reduce(
    (acc, m) =>
      acc +
      Number(
        m?.option?.priceDelta ??
          m?.option?.priceAdjustment ??
          (m as any)?.price_adjustment ??
          (m as any)?.priceDelta ??
          0
      ),
    0
  );

  const effectiveBasePrice = originalBasePrice + modifierExtra;

  if (item.customPrice !== undefined && item.customPrice !== null) {
    return {
      price: item.customPrice,
      basePrice: modifierExtra > 0 ? Math.max(item.customPrice, effectiveBasePrice) : originalBasePrice,
      isTierApplied: false,
      tierSavingsPerUnit: 0,
    };
  }

  // Cek apakah item (atau varian spesifiknya) memiliki struktur harga grosir aktif
  if (item.product?.priceTiers && item.product.priceTiers.length > 0) {
    const activeVariantId = item.selectedVariant?.id || item.product.variants?.[0]?.id;
    const applicableTiers = [...item.product.priceTiers]
      .filter(
        (t) =>
          item.quantity >= t.minQuantity &&
          (!t.variantId || t.variantId === activeVariantId)
      )
      .sort((a, b) => b.minQuantity - a.minQuantity);

    if (applicableTiers.length > 0) {
      const bestTier = applicableTiers[0];
      const tierPrice = Number(bestTier.tierPrice) + modifierExtra;
      return {
        price: tierPrice,
        basePrice: effectiveBasePrice,
        isTierApplied: true,
        minQuantity: bestTier.minQuantity,
        tierSavingsPerUnit: Math.max(0, effectiveBasePrice - tierPrice),
      };
    }
  }

  return {
    price: effectiveBasePrice,
    basePrice: effectiveBasePrice,
    isTierApplied: false,
    tierSavingsPerUnit: 0,
  };
}

/**
 * Menghitung subtotal bersih baris item keranjang setelah diskon item
 */
export function getCartItemSubtotal(item: CartItem): number {
  const pricing = getEffectiveItemPricing(item);
  const netPrice = Math.max(0, pricing.price - (item.discountAmount || 0));
  return netPrice * item.quantity;
}

