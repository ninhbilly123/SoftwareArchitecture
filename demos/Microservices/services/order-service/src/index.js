const crypto = require('crypto');
const express = require('express');
const amqp = require('amqplib');
const CircuitBreaker = require('opossum');
const { context, propagation } = require('@opentelemetry/api');
const { logger, attachObservability, tracedFetch } = require('../shared/observability');
const orderRepo = require('./repositories/orderRepo');
const { calculateOrderTotals } = require('./domain/orderDomain');

const app = express();
app.use(express.json());
attachObservability(app);

const PORT = process.env.PORT || 3003;
const PRODUCT_URL = process.env.PRODUCT_URL || 'http://product-service:3002';
const PAYMENT_URL = process.env.PAYMENT_URL || 'http://payment-service:3004';
const COUPON_URL = process.env.COUPON_URL || 'http://coupon-service:3006';
const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://shopmini:shopmini@rabbitmq:5672';
const EXCHANGE = 'shopmini.events';

let mqChannel = null;

async function connectRabbitMQ() {
  for (let i = 0; i < 20; i++) {
    try {
      const conn = await amqp.connect(RABBITMQ_URL);
      const ch = await conn.createChannel();
      await ch.assertExchange(EXCHANGE, 'topic', { durable: true });
      mqChannel = ch;
      logger.info('Connected to RabbitMQ exchange', { exchange: EXCHANGE });
      return;
    } catch (err) {
      logger.warn('Waiting for RabbitMQ...', { attempt: i + 1, error: err.message });
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

// --- Real Opossum Circuit Breaker wrapping Payment Service ---
async function callPaymentRaw({ order_id, amount, idempotencyKey }) {
  const res = await tracedFetch(`${PAYMENT_URL}/internal/payments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ order_id, amount }),
    timeoutMs: 2500,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Payment HTTP ${res.status}`);
  }
  return data.payment;
}

const paymentBreaker = new CircuitBreaker(callPaymentRaw, {
  timeout: 3000,
  errorThresholdPercentage: 50,
  volumeThreshold: 2,
  resetTimeout: 12000,
});
paymentBreaker.on('open', () => logger.warn('CircuitBreaker OPEN for payment-service'));
paymentBreaker.on('halfOpen', () => logger.info('CircuitBreaker HALF-OPEN for payment-service'));
paymentBreaker.on('close', () => logger.info('CircuitBreaker CLOSED for payment-service'));

function getBreakerState() {
  if (paymentBreaker.opened) return 'OPEN';
  if (paymentBreaker.halfOpen) return 'HALF_OPEN';
  return 'CLOSED';
}

app.get('/orders', async (req, res) => {
  try {
    const userId = req.headers['x-user-id'] || 'USR-001';
    const role = req.headers['x-user-role'] || 'CUSTOMER';
    const items = await orderRepo.listOrdersByUser(userId, role);
    res.json({ items, payment_cb_state: getBreakerState() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/orders', async (req, res) => {
  const userId = req.headers['x-user-id'] || 'USR-001';
  const userEmail = req.headers['x-user-email'] || 'student01@fit.hcmus.edu.vn';
  const { product_id, qty, coupon_code } = req.body || {};
  const quantity = Number(qty || 0);

  if (!product_id || quantity <= 0) {
    return res.status(400).json({ error: 'product_id and qty (>0) are required' });
  }

  // 1. Reserve stock synchronously in product-service
  let product;
  try {
    const prodRes = await tracedFetch(`${PRODUCT_URL}/internal/products/${product_id}/reserve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qty: quantity }),
      timeoutMs: 2500,
    });
    const prodData = await prodRes.json().catch(() => ({}));
    if (!prodRes.ok) {
      return res.status(prodRes.status).json({ error: prodData.error || 'Cannot reserve stock' });
    }
    product = prodData.product;
  } catch (err) {
    logger.error('Product service error', { product_id, error: err.message });
    return res.status(503).json({ error: 'Product service unavailable' });
  }

  const orderId = `ORD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const rawSubtotal = product.price * quantity;
  let discountAmount = 0;
  let appliedCoupon = null;

  // 2. Optional Coupon Validation (Question 5 — backward compatible)
  if (coupon_code && String(coupon_code).trim() !== '') {
    try {
      const cRes = await tracedFetch(`${COUPON_URL}/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: String(coupon_code).trim().toUpperCase(), order_total: rawSubtotal }),
        timeoutMs: 1500,
      });
      const cData = await cRes.json().catch(() => ({}));
      if (cRes.ok && cData.valid) {
        discountAmount = Number(cData.discount_amount || 0);
        appliedCoupon = cData.code;
        logger.info('Coupon applied', { order_id: orderId, coupon_code: appliedCoupon, discount_amount: discountAmount });
      } else {
        logger.warn('Coupon rejected or invalid', { coupon_code, reason: cData.reason || cData.error });
      }
    } catch (err) {
      logger.warn('Coupon service unavailable (degraded gracefully without discount)', { coupon_code, error: err.message });
    }
  }

  const totals = calculateOrderTotals(product.price, quantity, discountAmount);

  // 3. Charge Payment via Opossum Circuit Breaker
  try {
    const payment = await paymentBreaker.fire({
      order_id: orderId,
      amount: totals.total_amount,
      idempotencyKey: `idem-${orderId}`,
    });

    const orderRecord = {
      order_id: orderId,
      user_id: userId,
      user_email: userEmail,
      status: 'CONFIRMED',
      subtotal: totals.subtotal,
      coupon_code: appliedCoupon,
      discount_amount: totals.discount_amount,
      total_amount: totals.total_amount,
      payment_id: payment.payment_id,
    };
    const eventId = `EVT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const eventPayload = {
      event_id: eventId,
      event_type: 'OrderConfirmed',
      order_id: orderId,
      user_email: userEmail,
      product_name: product.name,
      qty: quantity,
      subtotal: totals.subtotal,
      coupon_code: appliedCoupon,
      discount_amount: totals.discount_amount,
      total_amount: totals.total_amount,
      payment_id: payment.payment_id,
      created_at: new Date().toISOString(),
    };

    // 4. Transactional Outbox save in order_db
    await orderRepo.saveOrderWithOutbox(
      orderRecord,
      { product_id, product_name: product.name, qty: quantity, unit_price: product.price },
      { event_id: eventId, topic: 'order.confirmed', payload: eventPayload }
    );

    // 5. Async Publish to RabbitMQ with W3C traceparent header
    if (mqChannel) {
      const headers = {};
      propagation.inject(context.active(), headers);
      mqChannel.publish(EXCHANGE, 'order.confirmed', Buffer.from(JSON.stringify(eventPayload)), {
        persistent: true,
        contentType: 'application/json',
        headers,
      });
      await orderRepo.markOutboxPublished(eventId);
      logger.info('Published order.confirmed event to RabbitMQ', { order_id: orderId, event_id: eventId });
    }

    return res.status(201).json({ order: orderRecord, cb_state: getBreakerState() });
  } catch (err) {
    // 6. Saga Compensation: restore stock in product-service!
    logger.warn('Payment failed -> executing Saga compensation (release stock)', {
      order_id: orderId,
      product_id,
      qty: quantity,
      reason: err.message,
      cb_state: getBreakerState(),
    });
    await tracedFetch(`${PRODUCT_URL}/internal/products/${product_id}/release`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qty: quantity }),
      timeoutMs: 2500,
    }).catch((e) => logger.error('Saga release stock failed', { error: e.message }));

    await orderRepo
      .saveOrderWithOutbox(
        {
          order_id: orderId,
          user_id: userId,
          user_email: userEmail,
          status: 'CANCELLED',
          subtotal: totals.subtotal,
          coupon_code: appliedCoupon,
          discount_amount: totals.discount_amount,
          total_amount: totals.total_amount,
          payment_id: null,
        },
        { product_id, product_name: product.name, qty: quantity, unit_price: product.price },
        null
      )
      .catch(() => {});

    return res.status(503).json({
      error: err.message,
      order_id: orderId,
      status: 'CANCELLED',
      saga_compensated: true,
      cb_state: getBreakerState(),
    });
  }
});

connectRabbitMQ();
app.listen(PORT, () => logger.info(`Order Service listening on port ${PORT}`));
