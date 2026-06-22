/**
 * Tiered promotional pricing — thresholds live here so marketing
 * can tweak campaigns without touching route or controller code.
 */

const TIERS = [
  { name: 'Gold', minSubtotal: 10000, discountRate: 0.2 },
  { name: 'Silver', minSubtotal: 5000, discountRate: 0.1 },
  { name: 'Bronze', minSubtotal: 0, discountRate: 0 },
];

const EMPTY_CHECKOUT = {
  subtotal: 0,
  discount: 0,
  finalAmount: 0,
  campaignTier: 'Bronze',
};

const calculateSubtotal = (items) =>
  items.reduce((sum, item) => sum + item.price * item.quantity, 0);

const resolveTier = (subtotal) =>
  TIERS.find((tier) => subtotal >= tier.minSubtotal) ?? TIERS[TIERS.length - 1];

const applyPromotion = (items) => {
  const subtotal = calculateSubtotal(items);
  const { name: campaignTier, discountRate } = resolveTier(subtotal);
  const discount = Math.round(subtotal * discountRate);

  return {
    subtotal,
    discount,
    finalAmount: subtotal - discount,
    campaignTier,
  };
};

module.exports = {
  TIERS,
  EMPTY_CHECKOUT,
  calculateSubtotal,
  applyPromotion,
};
