# 02 — Hướng Dẫn Dùng App Demo Để Trả Lời Hoàn Chỉnh Câu 1 Đến Câu 5

Tài liệu này là **kịch bản thực chiến cho phòng thi vấn đáp**: với mỗi câu hỏi (Câu 1–5), bạn biết chính xác **cần nói ý gì (bám sát 5 Slide)**, **chạy lệnh nào để lấy bản in**, và **chụp giao diện nào để nộp kèm** (đạt điểm tối đa >8–10 theo quy chế trong `08. Final Exam Questions.pdf`).

---

## CÂU 1 — Đặc tính chất lượng, Kiểm thử & Góc nhìn triển khai

### 1. Ý chính cần viết lên giấy A4 & trình bày
- **5 Đặc tính chất lượng (ISO/IEC 25010) & Tactics (Slide 02):**
  1. *Availability* ($\frac{\text{MTBF}}{\text{MTBF}+\text{MTTR}}$): Detect (*Timeout, Healthcheck `/health`*) + Recover (*Opossum Circuit Breaker, Saga Rollback hoàn kho*).
  2. *Performance & Scalability*: *Multiple copies of data* (**Redis Cache-Aside**), *Multiple copies of computations* (Nginx + scale pods), *Concurrency* (RabbitMQ).
  3. *Security (CIA + AuthN/AuthZ/Nonrepudiation)*: JWT (`401`), RBAC (`403`), Redis Rate Limit (`429`), Database-per-Service 5 user riêng.
  4. *Modifiability & Deployability*: Tách 7 container độc lập, cấu hình qua `.env` (*Defer Binding*), `Dockerfile` riêng.
  5. *Testability & Observability*: `node --test` trên tầng `domain/`, OpenTelemetry + Prometheus + Jaeger + Loki + Grafana.
- **Ví dụ QA Scenario 6 phần (Slide 02):** `payment-service` lỗi `503` lúc đang tải → `order-service` kích hoạt *Opossum Circuit Breaker OPEN* + *Saga Rollback* hoàn nguyên tồn kho `P002 = 15`, trong khi `GET /api/products/P002` vẫn trả `200 OK`.
- **Góc nhìn triển khai (*Deployment Viewpoint / Allocation View*):** Browser (`HTTP/8080`) → Nginx Edge → `api-gateway` (`:3000`) → 6 Express containers (`:3001`–`:3006`) → **5 container PostgreSQL cô lập** (`auth-db`, `product-db`, `order-db`, `payment-db`, và `coupon-db` theo profile `coupon`), Redis (`:6379`), RabbitMQ (`:5672`), Gmail/Mailpit SMTP (`:587/:1025`) + Observability Node (Jaeger, Prometheus, Loki, Promtail, Grafana).
- **7 bước triển khai:** Chuẩn bị `.env` → khởi tạo 4 DB container độc lập (`init-*-db.sql`) → khởi chạy Redis/RabbitMQ → build & start 6 Express containers + Nginx → khởi chạy Observability stack → kiểm tra `docker compose ps` & `/health` → chạy smoke test.

### 2. Lệnh chạy & Bản in cần nộp kèm (Câu 1)
```bash
# Bản in lệnh triển khai
cd demos/Microservices
cp .env.example .env
docker compose up -d --build
docker compose ps

# Bản in lệnh kiểm tra đặc tính chất lượng (Security + Load Test RPS/p95 + Circuit Breaker + Saga)
node scripts/01_test_quality.mjs

# Bản in bổ sung chuẩn công nghiệp: k6 (200 VU) + docker stop payment-service + Trivy quét CVE image
bash scripts/01b_run_k6_trivy_chaos.sh

# (Tùy chọn) Bản in pipeline CI độc lập theo từng service (Deployability)
cat ../../.github/workflows/microservices-ci.yml
```
- **Giao diện cần chụp in:** `http://localhost:8080` (Tab 1 danh mục sản phẩm có `X-Cache: HIT` và Tab 4 trạng thái hệ thống).

---

## CÂU 2 — Góc nhìn logic, Giao tiếp liên dịch vụ & Góc nhìn tiến trình

### 1. Ý chính cần viết lên giấy A4 & trình bày
- **Góc nhìn logic (*Functional Viewpoint / C&C View*):** Vẽ Client → API Gateway → `auth`, `product` (+Redis), `order`, `payment`, `notification` (qua RabbitMQ), mỗi service gắn DB riêng (`auth_db`, `product_db`, `order_db`, `payment_db`).
- **Giải thích 2 kiểu giao tiếp liên dịch vụ (Slide 03, 04):**
  - **Đồng bộ (*Client-Server Request/Reply* — REST/JSON):** `order-service → product-service` (`/internal/products/:id/reserve`) và `order-service → payment-service` (`/internal/payments`). Dùng khi **cần kết quả ngay** để xác nhận đơn; bọc bằng `tracedFetch` (timeout + truyền `traceparent`), `Idempotency-Key`, và **`opossum` Circuit Breaker**.
  - **Bất đồng bộ (*Event-Based / Implicit Invocation — Publish-Subscribe*):** `order-service` ghi **Transactional Outbox** trong `order_db` rồi publish sự kiện `order.confirmed` lên **RabbitMQ** (exchange `shopmini.events`, có DLQ `order.confirmed.dlq`) → `notification-service` consume và gửi email thật qua **`nodemailer` (Gmail SMTP)**. Giúp giảm độ trễ đặt hàng (không chờ SMTP 3–4s), giảm coupling và chịu lỗi.
- **Góc nhìn tiến trình (*Process View / Concurrency Viewpoint* — Use Case Đặt hàng `POST /api/orders`):**
  - *Đầu vào cụ thể:* `POST /api/orders`, `Authorization: Bearer <JWT>`, `{"product_id":"P001","qty":2}`.
  - *Biến đổi từng bước:* Gateway verify JWT & tạo `trace_id` → `order-service` gọi `product-service` trừ kho nguyên tử (`20 → 18`) & xóa cache Redis → `order-service` gọi `payment-service` qua **Opossum** tạo `PAY-...` (`PAID`) → lưu `orders + order_items + outbox_events` trong 1 transaction → publish RabbitMQ → trả `201 Created` → `notification-service` gửi email Gmail. *(Nhánh lỗi: Payment `503`/CB `OPEN` → Saga gọi `/release` hoàn kho + lưu đơn `CANCELLED` + trả `503`).*

### 2. Lệnh chạy & Bản in cần nộp kèm (Câu 2)
```bash
bash scripts/02_test_usecase_order.sh
```
- **Giao diện cần chụp in:**
  1. `http://localhost:8080` — Tab 1 đặt hàng thành công (`HTTP 201`, hiển thị JSON `ORD-...`).
  2. Tab 2 **Đơn hàng & Hộp thư Async** + ảnh chụp **hộp thư Gmail thật** (hoặc Mailpit `:8025` / RabbitMQ `:15672`) nhận được email `[ShopMini] Xac nhan don hang ORD-...`.

---

## CÂU 3 — Góc nhìn bảo mật & Góc nhìn mở rộng

### 1. Ý chính cần viết lên giấy A4 & trình bày
- **Góc nhìn bảo mật (*Security Perspective* — Slide 02 & 05 — CIA + AuthN/AuthZ/Nonrepudiation):**
  - *Authenticate (`401`):* `auth-service` băm mật khẩu bằng **`bcryptjs`**, cấp **JWT** (`jsonwebtoken`), `api-gateway` verify chữ ký & `exp`.
  - *Authorize (`403`):* Middleware `requireRole('ADMIN')` trên `api-gateway` — chỉ `ADMIN` được `POST /api/products` và `POST /api/payments/admin/toggle-failure`; `CUSTOMER` bị chặn `403`.
  - *Detect/React DoS (`429`):* **Redis Rate Limiting** (`INCR`/`EXPIRE`) trên `api-gateway` (demo trực quan qua `/api/security/ping`: 5 req/30s → request thứ 6 trả `429 Too Many Requests`).
  - *Separate Entities & Limit Access:* **5 container PostgreSQL độc lập** (`auth-db`, `product-db`, `order-db`, `payment-db`, `coupon-db`) với 5 user và 5 volume riêng trong `infra/postgres/init-*-db.sql`; mật khẩu SMTP lưu trong `.env` (gitignored, không lộ trên Git).
- **Góc nhìn mở rộng (*Performance & Scalability Perspective* — Slide 02, 04, 05):**
  - *Stateless Load-Balanced Cluster:* `product-service` hoàn toàn stateless (cache đẩy ra **Redis** dùng chung, DB ở PostgreSQL), nên có thể nhân bản ngay lên 3 containers; Nginx + Docker DNS (`127.0.0.11`) phân phối tải Round-Robin qua các replica (nhìn thấy ngay qua header **`X-Handled-By: product-service@<container_id>`**).
  - *Auto-scaling trên Production:* Minh họa thêm bằng file **`k8s/product-hpa.yaml`** (Kubernetes HPA tự mở rộng 2 → 10 pods khi CPU > 60%).

### 2. Lệnh chạy & Bản in cần nộp kèm (Câu 3)
```bash
# Scale product-service lên 3 replicas, chứng minh 3 container hostname luân phiên + test 401/429
bash scripts/03_test_scale_and_security.sh

# Kèm bản in manifest thiết lập mở rộng tự động trên Kubernetes
cat k8s/product-hpa.yaml
```
- **Giao diện cần chụp in:** `http://localhost:8080` — Tab 3 (**Bảo mật & Mở rộng**): ảnh đăng nhập JWT + kết quả bấm nút `Test 401`, `Test 403`, `Test 429`, và kết quả `Gọi 6 lần GET /api/products/P001` hiện 3 container hostname khác nhau.

---

## CÂU 4 — Góc nhìn giám sát (Observability — Logging, Tracing, Metrics)

### 1. Ý chính cần viết lên giấy A4 & trình bày
- **Vị trí lý thuyết (*Operational Viewpoint* — Slide 05):** Thực hiện Tactic *Detect Faults: Monitor* để giảm **MTTR**.
- **3 trụ cột cài đặt thật trong `services/shared/`:**
  1. **Distributed Tracing (`tracing.js` + `observability.js`):** OpenTelemetry SDK tạo `trace_id`/`span_id`, truyền W3C `traceparent` qua cả HTTP (`tracedFetch`) và RabbitMQ headers (`propagation.inject`/`extract`), xuất OTLP về **Jaeger (`:16686`)** → 1 đơn hàng hiện trọn **26 spans xuyên 5 services**.
  2. **Structured JSON Logging (`observability.js` + Promtail + Loki):** Mọi dòng log JSON đều tự gắn `trace_id`, `span_id`, `service`, `host`, gom về **Loki** (và lọc trực tiếp bằng `docker compose logs | grep <trace_id>`).
  3. **RED Metrics (`prom-client` + Prometheus):** Tự động đếm `http_requests_total` và histogram `http_request_duration_seconds` tại `/metrics` của từng service, Prometheus scrape mỗi 5 giây.
  4. **Trực quan hóa (Grafana `:3000`):** Auto-provision sẵn Dashboard `ShopMini Microservices` gộp biểu đồ RPS, Latency p95, HTTP Status Breakdown, Error Rate 4xx/5xx, và Loki Logs (có link `TraceID` bấm nhảy thẳng sang Jaeger).

### 2. Lệnh chạy & Bản in cần nộp kèm (Câu 4)
```bash
bash scripts/04_inspect_observability.sh
```
- **Bản in cần nộp kèm:**
  1. Câu lệnh & output thật từ `04_inspect_observability.sh` (JSON logs cùng 1 `trace_id` xuyên 5 services + output `/metrics` + số spans từ Jaeger API).
  2. Ảnh chụp giao diện **Grafana Dashboard** (`http://localhost:3000/d/shopmini-overview`) và **Jaeger Waterfall Trace** (`http://localhost:16686/trace/<trace_id>`).

---

## CÂU 5 — Góc nhìn phát triển, Góc nhìn lưu trữ & Thêm/Sửa thành phần

### 1. Ý chính cần viết lên giấy A4 & trình bày
- **Góc nhìn phát triển (*Development Viewpoint / Module Decomposition + Layered Style + Screaming Architecture*):**
  - Tầng ngoài chia theo miền nghiệp vụ (`auth-service`, `product-service`, `order-service`, `payment-service`, `notification-service`, `coupon-service`), kèm `contracts/`, `gateway/`, `infra/`, `k8s/`, `scripts/`.
  - Tầng trong mỗi service chia **3 lớp**: `src/index.js` (API/Routes) → `src/domain/` (Business Logic thuần, test độc lập không cần DB) → `src/repositories/` (Data Access PostgreSQL/Redis) + `tests/` + `Dockerfile`.
- **Góc nhìn lưu trữ (*Information Viewpoint / Data Model View*):**
  - **5 container PostgreSQL + 5 volume cô lập** (`infra/postgres/init-*-db.sql`): `auth-db/auth_db` (`users`), `product-db/product_db` (`products`), `order-db/order_db` (`orders`, `order_items`, `outbox_events`), `payment-db/payment_db` (`payments` có `idempotency_key UK`), `coupon-db/coupon_db` (`coupons`). Không có khóa ngoại hay join chéo giữa các DB.
- **Ví dụ 1 — Thêm & kiểm thử thành phần mới (`coupon-service` + `coupon-db`):**
  1. Định nghĩa hợp đồng `contracts/coupon-openapi.yaml`.
  2. Tạo `services/coupon-service/` (`domain/couponDomain.js`, `src/index.js`, `tests/coupon.test.js`, `Dockerfile`) và container DB riêng `coupon-db` (`init-coupon-db.sql`, mã `GIAM10`, `GIAM50K`).
  3. Chạy Unit Test độc lập (`node --test tests/*.test.js` → `3/3 pass`).
  4. Khởi chạy **chỉ riêng** `coupon-db` + `coupon-service` bằng `docker compose --profile coupon up -d --build coupon-db coupon-service` (không ảnh hưởng các service khác).
  5. Smoke test `POST /api/coupons/validate`.
- **Ví dụ 2 — Thay đổi thành phần đã có (`order-service` v1.1.0):**
  1. Cập nhật hợp đồng `contracts/order-openapi.yaml` thêm trường tùy chọn `coupon_code` (*tương thích ngược* — đơn không gửi `coupon_code` vẫn chạy bình thường).
  2. Thêm cột `coupon_code`, `discount_amount` vào bảng `orders` (*Expand-and-Contract*).
  3. Sửa `orderDomain.js` & `order-service/src/index.js` gọi `coupon-service` với timeout `1.5s` và **graceful degradation** (nếu `coupon-service` tắt thì đơn vẫn đặt bình thường không giảm giá).
  4. Chạy Regression Test (`node --test tests/*.test.js` → `3/3 pass`).
  5. Test thực tế đặt hàng kèm `coupon_code: "GIAM10"` → giảm 10% từ `2,400,000` xuống `2,160,000 VND`.

### 2. Lệnh chạy & Bản in cần nộp kèm (Câu 5)
```bash
# In cây thư mục mã nguồn
find . -maxdepth 3 -not -path '*/node_modules*' -not -name '.env' | sort

# Chạy toàn bộ quy trình kiểm thử & bật thành phần mới + test thành phần đã sửa
bash scripts/05_test_add_and_modify.sh
```
