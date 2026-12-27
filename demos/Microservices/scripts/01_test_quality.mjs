#!/usr/bin/env node
/**
 * Script kiem tra Dac tinh Chat luong (Cau 1):
 *  1. Security: thieu JWT -> 401; Customer goi Admin API -> 403; vuot Rate Limit -> 429
 *  2. Performance (Load Test): 100 concurrent requests GET /api/products/P001 -> do RPS & p95 latency
 *  3. Availability / Fault Tolerance: bat loi Payment -> kiem chung Opossum Circuit Breaker OPEN + Saga hoan kho + /api/products van 200
 */
const BASE = process.env.BASE_URL || 'http://localhost:8080';

async function req(method, path, { token, body } = {}) {
  const t0 = performance.now();
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const ms = performance.now() - t0;
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, ms, json, headers: res.headers };
}

function percentile(sorted, p) {
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

async function main() {
  console.log('=== [1] SECURITY CHECK (JWT 401, RBAC 403, Rate Limit 429) ===');
  const r401 = await req('POST', '/api/orders', { body: { product_id: 'P001', qty: 1 } });
  console.log(`  No JWT -> HTTP ${r401.status} (${r401.json?.error})`);

  const custLogin = await req('POST', '/auth/login', { body: { email: 'student01@fit.hcmus.edu.vn', password: '123456' } });
  const adminLogin = await req('POST', '/auth/login', { body: { email: 'admin@shopmini.local', password: 'admin123' } });
  const custToken = custLogin.json.token;
  const adminToken = adminLogin.json.token;

  const r403 = await req('POST', '/api/products', {
    token: custToken,
    body: { product_id: 'P998', name: 'Unauthorized Item', price: 1000, stock: 1 },
  });
  console.log(`  Customer -> Admin API -> HTTP ${r403.status} (${r403.json?.error})`);

  let saw429 = false;
  for (let i = 1; i <= 7; i++) {
    const r = await req('GET', '/api/security/ping');
    if (r.status === 429) saw429 = true;
  }
  console.log(`  Rate Limit (7 reqs on 5/30s endpoint) -> triggered 429: ${saw429}`);

  console.log('\n=== [2] PERFORMANCE / LOAD TEST (60 requests GET /api/products/P001) ===');
  const startAll = performance.now();
  const results = await Promise.all(Array.from({ length: 60 }, () => req('GET', '/api/products/P001')));
  const totalSec = (performance.now() - startAll) / 1000;
  const latencies = results.map((r) => r.ms).sort((a, b) => a - b);
  const okCount = results.filter((r) => r.status === 200).length;
  const cacheHits = results.filter((r) => r.headers.get('x-cache') === 'HIT').length;
  console.log(`  OK: ${okCount}/60 | Cache HITs: ${cacheHits}/60 | RPS: ${(60 / totalSec).toFixed(1)} req/s`);
  console.log(`  Latency: p50=${percentile(latencies, 50).toFixed(1)}ms | p95=${percentile(latencies, 95).toFixed(1)}ms | max=${latencies.at(-1).toFixed(1)}ms`);

  console.log('\n=== [3] AVAILABILITY & FAULT TOLERANCE (Opossum Circuit Breaker + Saga Rollback) ===');
  const beforeProd = await req('GET', '/api/products/P002');
  const stockBefore = beforeProd.json.product.stock;
  console.log(`  Stock P002 truoc khi test su co: ${stockBefore}`);

  await req('POST', '/api/payments/admin/toggle-failure', { token: adminToken, body: { enabled: true } });
  for (let i = 1; i <= 3; i++) {
    const failOrder = await req('POST', '/api/orders', { token: custToken, body: { product_id: 'P002', qty: 1 } });
    console.log(`  Attempt #${i}: HTTP ${failOrder.status} | saga_compensated=${failOrder.json?.saga_compensated} | cb_state=${failOrder.json?.cb_state} | err=${failOrder.json?.error}`);
  }
  const prodStillUp = await req('GET', '/api/products/P002');
  console.log(`  GET /api/products/P002 trong luc Payment loi: HTTP ${prodStillUp.status} | Stock P002 sau Saga: ${prodStillUp.json.product.stock} (phai bang ${stockBefore})`);

  // Restore payment service back to healthy
  await req('POST', '/api/payments/admin/toggle-failure', { token: adminToken, body: { enabled: false } });
  console.log('  Da khoi phuc payment-service ve trang thai binh thuong.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
