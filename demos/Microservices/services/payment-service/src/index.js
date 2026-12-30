const crypto = require('crypto');
const express = require('express');
const { Pool } = require('pg');
const { logger, attachObservability } = require('../shared/observability');

const app = express();
app.use(express.json());
attachObservability(app);

const PORT = process.env.PORT || 3004;
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://payment_user:payment_pass@payment-db:5432/payment_db',
});

let simulateFailure = false;

app.get('/admin/status', (_req, res) => {
  res.json({ simulate_failure: simulateFailure });
});

app.post('/admin/toggle-failure', (req, res) => {
  if (typeof req.body?.enabled === 'boolean') simulateFailure = req.body.enabled;
  else simulateFailure = !simulateFailure;
  logger.warn('Payment failure simulation toggled', { simulate_failure: simulateFailure });
  res.json({ simulate_failure: simulateFailure });
});

app.post('/internal/payments', async (req, res) => {
  const { order_id, amount } = req.body || {};
  const idempotencyKey = req.headers['idempotency-key'] || `idem-${order_id}`;

  if (simulateFailure) {
    logger.error('Simulated payment gateway outage (503)', { order_id, amount });
    return res.status(503).json({ error: 'Payment gateway temporarily unavailable (simulated)' });
  }

  try {
    // Idempotency check (anti double-charge)
    const existing = await pool.query('SELECT * FROM payments WHERE idempotency_key = $1', [idempotencyKey]);
    if (existing.rows[0]) {
      logger.info('Idempotent payment hit', { payment_id: existing.rows[0].payment_id, order_id });
      return res.json({ payment: existing.rows[0], idempotent: true });
    }

    const paymentId = `PAY-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const { rows } = await pool.query(
      'INSERT INTO payments (payment_id, order_id, idempotency_key, amount, status) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [paymentId, order_id, idempotencyKey, Number(amount), 'PAID']
    );
    logger.info('Payment charged successfully', { payment_id: paymentId, order_id, amount });
    res.json({ payment: rows[0], idempotent: false });
  } catch (err) {
    logger.error('Payment DB error', { order_id, error: err.message });
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => logger.info(`Payment Service listening on port ${PORT}`));
