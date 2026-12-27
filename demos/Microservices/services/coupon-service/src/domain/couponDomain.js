// Pure domain logic (Clean Architecture — testable without DB)
function evaluateCoupon(coupon, orderTotal) {
  if (!coupon || !coupon.active) {
    return { valid: false, discount_amount: 0, final_total: orderTotal, reason: 'Coupon not found or inactive' };
  }
  const minTotal = Number(coupon.min_order_total || 0);
  if (orderTotal < minTotal) {
    return { valid: false, discount_amount: 0, final_total: orderTotal, reason: `Minimum order is ${minTotal} VND` };
  }
  let discount = 0;
  if (coupon.discount_type === 'PERCENT') {
    discount = Math.floor((orderTotal * Number(coupon.discount_value)) / 100);
  } else {
    discount = Number(coupon.discount_value);
  }
  discount = Math.min(discount, orderTotal);
  return {
    valid: true,
    code: coupon.code,
    discount_amount: discount,
    final_total: orderTotal - discount,
  };
}

module.exports = { evaluateCoupon };
