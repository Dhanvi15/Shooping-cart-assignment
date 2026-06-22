const { calculateSubtotal } = require('../services/promotionService');

const buildCartSummary = (items) => {
  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);

  return {
    uniqueItems: items.length,
    totalQuantity,
    subtotal: calculateSubtotal(items),
  };
};

module.exports = { buildCartSummary };
