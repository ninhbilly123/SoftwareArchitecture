#!/usr/bin/env bash
set -euo pipefail
BASE="${BASE_URL:-http://localhost:8080}"

echo "=== [Cau 2] Dang nhap lay JWT ==="
TOKEN=$(curl -s -X POST "$BASE/auth/login" -H "Content-Type: application/json" \
  -d '{"email":"student01@fit.hcmus.edu.vn","password":"123456"}' | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.token||'');")
echo "JWT OK (length=${#TOKEN})"

echo -e "\n=== [Cau 2] Dat hang (Sync Product + Payment, Async RabbitMQ -> Notification) ==="
curl -i -s -X POST "$BASE/api/orders" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"product_id":"P001","qty":2}'
echo ""

sleep 1
echo -e "\n=== [Cau 2] Kiem tra hop thu Notification (da nhan su kien tu RabbitMQ) ==="
curl -s "$BASE/api/notifications" -H "Authorization: Bearer $TOKEN"
echo ""
