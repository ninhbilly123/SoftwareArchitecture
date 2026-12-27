#!/usr/bin/env bash
set -euo pipefail
BASE="${BASE_URL:-http://localhost:8080}"

echo "=== [Cau 5] 1. Chay Unit Tests cho thanh phan moi (coupon-service) & thanh phan sua (order-service) ==="
(cd services/coupon-service && node --test tests/*.test.js)
(cd services/order-service && node --test tests/*.test.js)

echo -e "\n=== [Cau 5] 2. Build & khoi chay RIENG thanh phan moi coupon-service (profile=coupon) ==="
docker compose --profile coupon up -d --build coupon-service
sleep 2

TOKEN=$(curl -s -X POST "$BASE/auth/login" -H "Content-Type: application/json" \
  -d '{"email":"student01@fit.hcmus.edu.vn","password":"123456"}' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.token);")

echo -e "\n=== [Cau 5] 3. Smoke test API cua coupon-service qua API Gateway ==="
curl -s -X POST "$BASE/api/coupons/validate" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"code":"GIAM10","order_total":2400000}'
echo ""

echo -e "\n=== [Cau 5] 4. Test order-service da sua: dat hang KEM coupon_code=GIAM10 (giam 10%) ==="
curl -s -X POST "$BASE/api/orders" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"product_id":"P001","qty":2,"coupon_code":"GIAM10"}'
echo ""
