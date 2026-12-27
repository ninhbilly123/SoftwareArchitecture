// Pure business calculation (unit-testable without DB or network — Clean Architecture)
function calculateOrderTotals(unitPrice, qty, discountAmount = 0) {
  if (qty <= 0 || unitPrice < 0) throw new Error('Invalid quantity or price');
  const subtotal = unitPrice * qty;
  const safeDiscount = Math.min(Math.max(0, Number(discountAmount || 0)), subtotal);
  return {
    subtotal,
    discount_amount: safeDiscount,
    total_amount: subtotal - safeDiscount,
  };
}

module.exports = { calculateOrderTotals };
