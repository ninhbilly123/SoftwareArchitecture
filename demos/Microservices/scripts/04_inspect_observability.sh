#!/usr/bin/env bash
set -euo pipefail
BASE="${BASE_URL:-http://localhost:8080}"

echo "=== [Cau 4] Gui 1 request dat hang va lay X-Trace-Id ==="
TOKEN=$(curl -s -X POST "$BASE/auth/login" -H "Content-Type: application/json" \
  -d '{"email":"student01@fit.hcmus.edu.vn","password":"123456"}' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.token);")

TRACE_ID=$(curl -sD - -o /dev/null -X POST "$BASE/api/orders" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"product_id":"P001","qty":1}' | grep -i "^x-trace-id:" | awk '{print $2}' | tr -d '\r')
echo "Trace ID: $TRACE_ID (cho 6s de OTel BatchSpanProcessor day len Jaeger...)"
sleep 6

echo -e "\n=== [Cau 4] Loc Structured JSON Logs xuyen nhieu service theo trace_id ==="
docker compose logs --no-log-prefix --tail=200 | grep "$TRACE_ID" || true

echo -e "\n=== [Cau 4] Truy van Prometheus /metrics tu order-service ==="
docker compose exec -T order-service wget -qO- http://localhost:3003/metrics | grep -E "^http_requests_total" | head -n 10 || true

echo -e "\n=== [Cau 4] Kiem tra Trace tren Jaeger API ==="
echo "Mo giao dien Jaeger Trace: http://localhost:16686/trace/$TRACE_ID"
echo "Mo giao dien Grafana Dashboard: http://localhost:3000/d/shopmini-overview"
curl -s "http://localhost:16686/api/traces/$TRACE_ID" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); const spans=d.data?.[0]?.spans||[]; console.log('Jaeger spans found:', spans.length, '| services:', Object.values(d.data?.[0]?.processes||{}).map(p=>p.serviceName));" || true
