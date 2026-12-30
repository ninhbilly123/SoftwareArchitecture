const express = require('express');
const { Pool } = require('pg');
const { logger, attachObservability } = require('../shared/observability');
const { evaluateCoupon } = require('./domain/couponDomain');

const app = express();
app.use(express.json());
attachObservability(app);

const PORT = process.env.PORT || 3006;
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://coupon_user:coupon_pass@coupon-db:5432/coupon_db',
});

app.get('/coupons', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM coupons WHERE active = TRUE ORDER BY code');
    res.json({ items: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/coupons/validate', async (req, res) => {
  try {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const orderTotal = Number(req.body?.order_total || 0);
    const { rows } = await pool.query('SELECT * FROM coupons WHERE code = $1', [code]);
    const result = evaluateCoupon(rows[0] || null, orderTotal);
    logger.info('Coupon validated', { code, order_total: orderTotal, valid: result.valid, discount_amount: result.discount_amount });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => logger.info(`Coupon Service listening on port ${PORT}`));
