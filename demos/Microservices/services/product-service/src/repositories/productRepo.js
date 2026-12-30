const { Pool } = require('pg');
const Redis = require('ioredis');
const { logger } = require('../../shared/observability');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://product_user:product_pass@product-db:5432/product_db',
});

const redis = new Redis(process.env.REDIS_URL || 'redis://redis:6379', { lazyConnect: true });
redis.connect().catch((e) => logger.warn('Product Redis connect retry', { error: e.message }));

const CACHE_TTL = 60;

async function listProducts() {
  const { rows } = await pool.query('SELECT product_id, name, price::bigint AS price, stock, updated_at FROM products ORDER BY product_id ASC');
  return rows.map((r) => ({ ...r, price: Number(r.price) }));
}

async function getProductWithCache(productId) {
  const cacheKey = `product:${productId}`;
  try {
    const cached = await redis.get(cacheKey);
    if (cached) {
      logger.info('Cache HIT', { product_id: productId });
      return { product: JSON.parse(cached), cache: 'HIT' };
    }
  } catch (err) {
    logger.warn('Redis get error (fallback to DB)', { error: err.message });
  }

  const { rows } = await pool.query('SELECT product_id, name, price::bigint AS price, stock, updated_at FROM products WHERE product_id = $1', [productId]);
  if (!rows[0]) return { product: null, cache: 'MISS' };
  const product = { ...rows[0], price: Number(rows[0].price) };
  try {
    await redis.set(cacheKey, JSON.stringify(product), 'EX', CACHE_TTL);
  } catch {}
  logger.info('Cache MISS -> DB query', { product_id: productId });
  return { product, cache: 'MISS' };
}

async function createProduct({ product_id, name, price, stock }) {
  const { rows } = await pool.query(
    'INSERT INTO products (product_id, name, price, stock) VALUES ($1, $2, $3, $4) RETURNING product_id, name, price::bigint AS price, stock',
    [product_id, name, price, stock]
  );
  await redis.del(`product:${product_id}`).catch(() => {});
  return { ...rows[0], price: Number(rows[0].price) };
}

async function reserveStock(productId, qty) {
  const { rows } = await pool.query(
    'UPDATE products SET stock = stock - $1, updated_at = now() WHERE product_id = $2 AND stock >= $1 RETURNING product_id, name, price::bigint AS price, stock',
    [qty, productId]
  );
  if (!rows[0]) return null;
  await redis.del(`product:${productId}`).catch(() => {});
  return { ...rows[0], price: Number(rows[0].price) };
}

async function releaseStock(productId, qty) {
  const { rows } = await pool.query(
    'UPDATE products SET stock = stock + $1, updated_at = now() WHERE product_id = $2 RETURNING product_id, stock',
    [qty, productId]
  );
  await redis.del(`product:${productId}`).catch(() => {});
  return rows[0] || null;
}

module.exports = { listProducts, getProductWithCache, createProduct, reserveStock, releaseStock };
