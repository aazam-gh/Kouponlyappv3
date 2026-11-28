import type { VendorOffer } from './data';

export function offerDiscountLabel(offer: VendorOffer): string | undefined {
  const { discountType, discountValue, currency = 'INR' } = offer;
  const money = currency === 'INR' ? `₹${discountValue}` : `${currency} ${discountValue}`;
  if (discountType === 'buy1get1') return 'Buy 1, get 1 free';
  if (discountType === 'free') return 'Free eligible item';
  if (discountValue != null && Number.isFinite(discountValue) && discountValue >= 0) {
    if (discountType === 'percentage' && discountValue <= 100) return `${discountValue}% off`;
    if (discountType === 'amount') return `${money} off`;
    if (discountType === 'combo') return `Combo for ${money}`;
    if (discountType === 'fixed_price') return `Exclusive price ${money}`;
  }
  return offer.saving?.trim() || undefined;
}
