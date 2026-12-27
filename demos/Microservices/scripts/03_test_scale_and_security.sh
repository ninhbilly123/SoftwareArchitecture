#!/usr/bin/env bash
set -euo pipefail
BASE="${BASE_URL:-http://localhost:8080}"

echo "=== [Cau 3] Mo rong product-service len 3 replicas (Load-Balanced Cluster) ==="
docker compose up -d --scale product-service=3 --no-recreate
sleep 2
docker compose ps product-service

echo -e "\n=== [Cau 3] Goi 9 lan GET /api/products/P001 de chung minh Round-Robin qua 3 container ==="
for i in $(seq 1 9); do
  HDR=$(curl -sI "$BASE/api/products/P001" | grep -iE "^(x-handled-by|x-cache):" | tr '\r\n' ' ')
  echo "  Request #$i -> $HDR"
done

echo -e "\n=== [Cau 3] Kiem tra 401 (khong JWT) & 429 (Rate Limit) ==="
curl -s -o /dev/null -w "  No JWT -> HTTP %{http_code}\n" -X POST "$BASE/api/orders" -H "Content-Type: application/json" -d '{"product_id":"P001","qty":1}'
for i in $(seq 1 6); do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/api/security/ping")
  echo "  RateLimit ping #$i -> HTTP $CODE"
done
