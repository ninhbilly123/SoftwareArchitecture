const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateOrderTotals } = require('../src/domain/orderDomain');

test('calculateOrderTotals without coupon (backward compatible)', () => {
  const res = calculateOrderTotals(1200000, 2);
  assert.deepEqual(res, { subtotal: 2400000, discount_amount: 0, total_amount: 2400000 });
});

test('calculateOrderTotals with 10% coupon discount', () => {
  const res = calculateOrderTotals(1200000, 2, 240000);
  assert.deepEqual(res, { subtotal: 2400000, discount_amount: 240000, total_amount: 2160000 });
});

test('calculateOrderTotals caps discount at subtotal', () => {
  const res = calculateOrderTotals(100000, 1, 500000);
  assert.equal(res.total_amount, 0);
});
