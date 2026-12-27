const express = require('express');
const { logger, attachObservability } = require('../shared/observability');
const repo = require('./repositories/productRepo');

const app = express();
app.use(express.json());
attachObservability(app);

const PORT = process.env.PORT || 3002;

app.get('/products', async (_req, res) => {
  try {
    const items = await repo.listProducts();
    res.json({ items });
  } catch (err) {
    logger.error('Failed to list products', { error: err.message });
    res.status(500).json({ error: err.message });
  }
});

app.get('/products/:id', async (req, res) => {
  try {
    const { product, cache } = await repo.getProductWithCache(req.params.id);
    res.setHeader('X-Cache', cache);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json({ product, cache });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/products', async (req, res) => {
  try {
    const { product_id, name, price, stock } = req.body || {};
    if (!product_id || !name || price == null || stock == null) {
      return res.status(400).json({ error: 'product_id, name, price, stock are required' });
    }
    const created = await repo.createProduct({ product_id, name, price: Number(price), stock: Number(stock) });
    logger.info('Product created by admin', { product_id });
    res.status(201).json({ product: created });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/internal/products/:id/reserve', async (req, res) => {
  try {
    const qty = Number(req.body?.qty || 0);
    if (qty <= 0) return res.status(400).json({ error: 'qty must be > 0' });
    const updated = await repo.reserveStock(req.params.id, qty);
    if (!updated) return res.status(409).json({ error: 'Insufficient stock or product not found' });
    logger.info('Stock reserved', { product_id: req.params.id, qty, remaining: updated.stock });
    res.json({ reserved: true, product: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/internal/products/:id/release', async (req, res) => {
  try {
    const qty = Number(req.body?.qty || 0);
    const updated = await repo.releaseStock(req.params.id, qty);
    logger.warn('Stock released (Saga compensation)', { product_id: req.params.id, qty, remaining: updated?.stock });
    res.json({ released: true, product: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => logger.info(`Product Service listening on port ${PORT}`));
