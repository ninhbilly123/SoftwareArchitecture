const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://order_user:order_pass@order-db:5432/order_db',
});

async function saveOrderWithOutbox(order, item, outboxEvent) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO orders (order_id, user_id, user_email, status, subtotal, coupon_code, discount_amount, total_amount, payment_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        order.order_id,
        order.user_id,
        order.user_email,
        order.status,
        order.subtotal,
        order.coupon_code || null,
        order.discount_amount || 0,
        order.total_amount,
        order.payment_id || null,
      ]
    );
    await client.query(
      `INSERT INTO order_items (order_id, product_id, product_name, qty, unit_price)
       VALUES ($1,$2,$3,$4,$5)`,
      [order.order_id, item.product_id, item.product_name, item.qty, item.unit_price]
    );
    if (outboxEvent) {
      await client.query(
        'INSERT INTO outbox_events (event_id, topic, payload, published) VALUES ($1, $2, $3, FALSE)',
        [outboxEvent.event_id, outboxEvent.topic, JSON.stringify(outboxEvent.payload)]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function markOutboxPublished(eventId) {
  await pool.query('UPDATE outbox_events SET published = TRUE WHERE event_id = $1', [eventId]);
}

async function listOrdersByUser(userId, role) {
  const q =
    role === 'ADMIN'
      ? 'SELECT * FROM orders ORDER BY created_at DESC LIMIT 50'
      : 'SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50';
  const { rows } = await pool.query(q, role === 'ADMIN' ? [] : [userId]);
  return rows.map((r) => ({
    ...r,
    subtotal: Number(r.subtotal),
    discount_amount: Number(r.discount_amount),
    total_amount: Number(r.total_amount),
  }));
}

module.exports = { saveOrderWithOutbox, markOutboxPublished, listOrdersByUser };
