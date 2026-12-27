const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const Redis = require('ioredis');
const { logger, attachObservability, tracedFetch } = require('../shared/observability');

const app = express();
app.use(cors());
app.use(express.json());
attachObservability(app);

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'shopmini-super-secret-jwt-key-2026';
const RATE_LIMIT_WINDOW_SEC = Number(process.env.RATE_LIMIT_WINDOW_SEC || 60);
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || 60);

const AUTH_URL = process.env.AUTH_URL || 'http://auth-service:3001';
const PRODUCT_URL = process.env.PRODUCT_URL || 'http://product-service:3002';
const ORDER_URL = process.env.ORDER_URL || 'http://order-service:3003';
const PAYMENT_URL = process.env.PAYMENT_URL || 'http://payment-service:3004';
const NOTIF_URL = process.env.NOTIF_URL || 'http://notification-service:3005';
const COUPON_URL = process.env.COUPON_URL || 'http://coupon-service:3006';

const redis = new Redis(process.env.REDIS_URL || 'redis://redis:6379', { lazyConnect: true });
redis.connect().catch((e) => logger.warn('Redis initial connect retry', { error: e.message }));

// --- Security Middleware: Redis Rate Limiting (429 Too Many Requests) ---
function createRateLimiter(limitMax = RATE_LIMIT_MAX, windowSec = RATE_LIMIT_WINDOW_SEC, bucket = 'api') {
  return async (req, res, next) => {
    try {
      const actor = req.user?.sub || req.ip || 'anon';
      const key = `rl:${bucket}:${actor}`;
      const count = await redis.incr(key);
      if (count === 1) await redis.expire(key, windowSec);
      const remaining = Math.max(0, limitMax - count);
      res.setHeader('X-RateLimit-Limit', String(limitMax));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
      if (count > limitMax) {
        logger.warn('Rate limit exceeded', { actor, bucket, count, limitMax });
        return res.status(429).json({ error: 'Too Many Requests', limit: limitMax, window_sec: windowSec });
      }
      next();
    } catch (err) {
      logger.warn('Rate limiter degraded (Redis error)', { error: err.message });
      next();
    }
  };
}

// --- Security Middleware: JWT Authentication (401 Unauthorized) ---
function authenticateJWT(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    logger.warn('Missing Bearer token', { path: req.path });
    return res.status(401).json({ error: 'Unauthorized: Missing Bearer JWT token' });
  }
  const token = authHeader.slice(7);
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    logger.warn('Invalid JWT token', { path: req.path, reason: err.message });
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired JWT token' });
  }
}

// --- Security Middleware: RBAC Authorization (403 Forbidden) ---
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      logger.warn('Forbidden RBAC access', { user: req.user?.email, role: req.user?.role, required: roles, path: req.path });
      return res.status(403).json({ error: `Forbidden: Requires role [${roles.join(', ')}]` });
    }
    next();
  };
}

// Helper to proxy JSON requests cleanly while preserving observability & LB headers
async function proxyTo(targetUrl, req, res, extraHeaders = {}) {
  try {
    const headers = {
      'Content-Type': 'application/json',
      Connection: 'close', // Ensures Docker DNS round-robin when scaling replicas (Cau 3)
      ...extraHeaders,
    };
    if (req.user) {
      headers['x-user-id'] = req.user.sub;
      headers['x-user-email'] = req.user.email;
      headers['x-user-role'] = req.user.role;
    }
    const fetchOpts = { method: req.method, headers, timeoutMs: 8000 };
    if (!['GET', 'HEAD'].includes(req.method) && req.body && Object.keys(req.body).length > 0) {
      fetchOpts.body = JSON.stringify(req.body);
    }
    logger.info(`Routing ${req.method} ${req.originalUrl}`, { target: targetUrl, user: req.user?.email || 'guest' });
    const upstream = await tracedFetch(targetUrl, fetchOpts);

    for (const h of ['x-handled-by', 'x-cache']) {
      if (upstream.headers.get(h)) res.setHeader(h, upstream.headers.get(h));
    }
    const text = await upstream.text();
    res.status(upstream.status);
    try {
      res.json(JSON.parse(text));
    } catch {
      res.send(text);
    }
  } catch (err) {
    logger.error('Upstream service unreachable', { target: targetUrl, error: err.message });
    res.status(503).json({ error: 'Upstream service unavailable', detail: err.message });
  }
}

// --- Auth Routes (Public) ---
app.post('/auth/register', createRateLimiter(30, 60, 'auth'), (req, res) => proxyTo(`${AUTH_URL}/auth/register`, req, res));
app.post('/auth/login', createRateLimiter(30, 60, 'auth'), (req, res) => proxyTo(`${AUTH_URL}/auth/login`, req, res));
app.get('/auth/me', authenticateJWT, (req, res) => res.json({ user: req.user }));

// --- Security Demo Endpoint (Low limit = 5 req / 30s to easily demonstrate 429 in Cau 3) ---
app.get('/api/security/ping', createRateLimiter(5, 30, 'security-ping'), (_req, res) => {
  res.json({ ok: true, msg: 'Passed Redis Rate Limiter (max 5 req / 30s)' });
});

// --- Product Routes ---
app.get('/api/products', createRateLimiter(), (req, res) => proxyTo(`${PRODUCT_URL}/products`, req, res));
app.get('/api/products/:id', createRateLimiter(), (req, res) => proxyTo(`${PRODUCT_URL}/products/${req.params.id}`, req, res));
app.post('/api/products', authenticateJWT, requireRole('ADMIN'), (req, res) => proxyTo(`${PRODUCT_URL}/products`, req, res));

// --- Order Routes (Authenticated) ---
app.post('/api/orders', authenticateJWT, createRateLimiter(), (req, res) => proxyTo(`${ORDER_URL}/orders`, req, res));
app.get('/api/orders', authenticateJWT, createRateLimiter(), (req, res) => proxyTo(`${ORDER_URL}/orders`, req, res));

// --- Payment Admin Chaos Toggle (ADMIN only — for Cau 1/2/3 demos) ---
app.get('/api/payments/admin/status', authenticateJWT, (req, res) => proxyTo(`${PAYMENT_URL}/admin/status`, req, res));
app.post('/api/payments/admin/toggle-failure', authenticateJWT, requireRole('ADMIN'), (req, res) =>
  proxyTo(`${PAYMENT_URL}/admin/toggle-failure`, req, res)
);

// --- Notification Inbox (Authenticated) ---
app.get('/api/notifications', authenticateJWT, (req, res) => proxyTo(`${NOTIF_URL}/notifications`, req, res));

// --- Coupon Routes (New Component for Cau 5) ---
app.get('/api/coupons', authenticateJWT, (req, res) => proxyTo(`${COUPON_URL}/coupons`, req, res));
app.post('/api/coupons/validate', authenticateJWT, (req, res) => proxyTo(`${COUPON_URL}/coupons/validate`, req, res));

app.listen(PORT, () => {
  logger.info(`API Gateway listening on port ${PORT}`, { rateLimitMax: RATE_LIMIT_MAX });
});
