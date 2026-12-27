const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateCoupon } = require('../src/domain/couponDomain');

test('GIAM10 applies 10% discount when order >= 500,000', () => {
  const coupon = { code: 'GIAM10', discount_type: 'PERCENT', discount_value: 10, min_order_total: 500000, active: true };
  const res = evaluateCoupon(coupon, 2400000);
  assert.equal(res.valid, true);
  assert.equal(res.discount_amount, 240000);
  assert.equal(res.final_total, 2160000);
});

test('Rejects coupon when order total is below minimum', () => {
  const coupon = { code: 'GIAM10', discount_type: 'PERCENT', discount_value: 10, min_order_total: 500000, active: true };
  const res = evaluateCoupon(coupon, 200000);
  assert.equal(res.valid, false);
  assert.equal(res.discount_amount, 0);
});

test('Rejects inactive or missing coupon', () => {
  const res = evaluateCoupon(null, 1000000);
  assert.equal(res.valid, false);
});
