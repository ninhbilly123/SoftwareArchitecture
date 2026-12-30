#!/usr/bin/env bash
set -euo pipefail
# Kich ban bo sung cho Cau 1:
#  1. Performance (k6): 200 VU -> kiem chung p95 < 300ms, error rate < 1%
#  2. Availability / Chaos (docker stop): tat han container payment-service -> Circuit Breaker OPEN + Saga hoan kho
#  3. Security (Trivy): quet lo hong CVE (HIGH, CRITICAL) tren Docker image cua microservice

BASE="${BASE_URL:-http://localhost:8080}"
TARGET_VUS="${TARGET_VUS:-200}"
PAYMENT_CONTAINER="shopmini-payment-service-1"
TRIVY_IMAGE="${TRIVY_IMAGE:-shopmini-order-service:latest}"

cleanup() {
  # Luon khoi phuc payment-service & api-gateway mac dinh ke ca khi script bi ngat
  docker start "$PAYMENT_CONTAINER" >/dev/null 2>&1 || true
  RATE_LIMIT_MAX=300 docker compose up -d --no-deps --scale api-gateway=1 api-gateway >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "=== [1/3] PERFORMANCE TEST VOI k6 (${TARGET_VUS} VU, p95 < 300ms, error < 1%) ==="
echo "  (Scale api-gateway=2, product-service=3 & tam nang RATE_LIMIT_MAX=100000 de do tai 200 VU tu localhost)"
RATE_LIMIT_MAX=100000 docker compose up -d --no-deps --scale api-gateway=2 --scale product-service=3 api-gateway product-service >/dev/null
sleep 2
# Warm-up Redis cache truoc khi do tai
curl -s "$BASE/api/products/P001" >/dev/null

docker run --rm --network host -i \
  -e BASE_URL="$BASE" -e TARGET_VUS="$TARGET_VUS" \
  grafana/k6:0.54.0 run - < scripts/loadtest.k6.js

echo "  (Khoi phuc RATE_LIMIT_MAX=300, api-gateway=1 & reset bo dem rl:* sau load test)"
RATE_LIMIT_MAX=300 docker compose up -d --no-deps --scale api-gateway=1 api-gateway >/dev/null
docker compose exec -T redis sh -c "redis-cli KEYS 'rl:*' | xargs -r redis-cli DEL" >/dev/null
sleep 2

echo -e "\n=== [2/3] CHAOS / AVAILABILITY TEST THAT VOI docker stop ==="
TOKEN=$(curl -s -X POST "$BASE/auth/login" -H "Content-Type: application/json" \
  -d '{"email":"student01@fit.hcmus.edu.vn","password":"123456"}' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.token||'');")

STOCK_BEFORE=$(curl -s "$BASE/api/products/P002" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.product.stock);")
echo "  Stock P002 truoc su co: $STOCK_BEFORE"

echo "  -> Chay: docker stop $PAYMENT_CONTAINER"
docker stop "$PAYMENT_CONTAINER" >/dev/null

for i in 1 2 3; do
  RESP=$(curl -s -w "\n%{http_code} %{time_total}s" -X POST "$BASE/api/orders" \
    -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d '{"product_id":"P002","qty":1}')
  BODY=$(echo "$RESP" | head -n1)
  META=$(echo "$RESP" | tail -n1)
  echo "  Attempt #$i -> HTTP $META | $BODY"
done

PROD_CHECK=$(curl -s -w " (HTTP %{http_code})" "$BASE/api/products/P002")
STOCK_AFTER=$(echo "$PROD_CHECK" | sed 's/ (HTTP [0-9]*)$//' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.product.stock);")
echo "  GET /api/products/P002 luc payment-service dang tat -> Stock sau Saga = $STOCK_AFTER (ky vong = $STOCK_BEFORE)"

echo "  -> Chay: docker start $PAYMENT_CONTAINER"
docker start "$PAYMENT_CONTAINER" >/dev/null
sleep 2

echo -e "\n=== [3/3] SECURITY IMAGE SCAN VOI TRIVY ($TRIVY_IMAGE) ==="
docker run --rm \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v shopmini_trivy_cache:/root/.cache/trivy \
  aquasec/trivy:0.57.1 image --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed "$TRIVY_IMAGE"
