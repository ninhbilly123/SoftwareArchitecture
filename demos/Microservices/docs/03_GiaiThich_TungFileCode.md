# 03 — Giải Thích Chi Tiết Từng File Code Trong `demos/Microservices/`

Tài liệu này đi qua **100% các file** trong `demos/Microservices/` theo đúng cấu trúc thư mục, giúp bạn hiểu rõ từng file làm gì để tự tin mở code giải thích trực tiếp trước giảng viên.

---

## 1. Thư mục gốc (`demos/Microservices/`)

| File | Vai trò & Cơ chế hoạt động | Câu thi liên quan |
| :--- | :--- | :---: |
| **`docker-compose.yml`** | Khai báo toàn bộ **17 containers** trên mạng nội bộ `shopmini-net`: PostgreSQL, Redis, RabbitMQ, Mailpit, Nginx, 6 Express services chính, `coupon-service` (gắn `profiles: ["coupon"]` để minh họa thêm service mới), và cụm Observability (Jaeger, Prometheus, Loki, Promtail, Grafana). Có sẵn `healthcheck` và `depends_on: condition: service_healthy`. | Câu 1, 3, 4, 5 |
| **`.env.example`** | File mẫu chứa các biến môi trường (*Defer Binding* — Slide 02): `JWT_SECRET`, `RATE_LIMIT_MAX=300`, và cấu hình `SMTP_*` cho Gmail App Password. *(File `.env` thật ở local bị `.gitignore` chặn để không lộ mật khẩu lên Git).* | Câu 1, 3 |
| **`README.md`** | Hướng dẫn khởi chạy nhanh, danh sách URL giao diện, tài khoản mẫu, hướng dẫn điền Gmail App Password và lệnh chạy 5 script kiểm chứng. | Câu 1–5 |

---

## 2. Hợp đồng giao tiếp (`contracts/`) & Kubernetes (`k8s/`)

| File | Vai trò & Cơ chế hoạt động | Câu thi liên quan |
| :--- | :--- | :---: |
| **`contracts/order-openapi.yaml`** | Đặc tả **OpenAPI 3.0** cho `POST /api/orders` phiên bản `1.1.0`, ghi rõ trường `coupon_code` là `nullable: true` (tương thích ngược) và các mã phản hồi `201 / 401 / 409 / 503`. | Câu 2, 5 |
| **`contracts/coupon-openapi.yaml`** | Đặc tả **OpenAPI 3.0** cho thành phần mới `POST /api/coupons/validate` theo quy trình *API-First* trước khi viết code. | Câu 5 |
| **`k8s/product-hpa.yaml`** | Manifest chuẩn **Kubernetes `HorizontalPodAutoscaler` (`autoscaling/v2`)** thiết lập tự động mở rộng `product-service` từ `2 → 10` pods khi CPU trung bình vượt `60%`. | Câu 1, 3 |

---

## 3. Tầng biên & Giao diện (`gateway/` & `frontend/`)

| File | Vai trò & Cơ chế hoạt động | Câu thi liên quan |
| :--- | :--- | :---: |
| **`gateway/nginx.conf`** | Cấu hình **Nginx** lắng nghe cổng `8080`: phục vụ `frontend/index.html` tại `/`, chuyển tiếp `/api/*` và `/auth/*` sang `api-gateway:3000`. Dùng `resolver 127.0.0.11 valid=2s` (Docker embedded DNS) và `proxy_pass_header` giữ nguyên các header quan trọng (`X-Trace-Id`, `X-Handled-By`, `X-Cache`, `X-RateLimit-Remaining`). | Câu 1, 3, 4 |
| **`frontend/index.html`** | Ứng dụng Web UI đơn trang (HTML5 + Tailwind CDN + Vanilla JS) chia **4 tab**: (1) Danh mục sản phẩm & Đặt hàng kèm test Cache + mã `GIAM10`; (2) Lịch sử đơn hàng & Hộp thư Email bất đồng bộ; (3) Đăng nhập/Đăng ký JWT + các nút test nhanh `401 / 403 / 429 / Chaos / Load Balancing 6 lần`; (4) Link trực tiếp tới Grafana, Jaeger, Prometheus, RabbitMQ + danh sách `trace_id` click mở thẳng Jaeger. | Câu 1, 2, 3, 4, 5 |

---

## 4. Thư mục dùng chung cho mọi Microservice (`services/shared/`)

| File | Vai trò & Cơ chế hoạt động | Câu thi liên quan |
| :--- | :--- | :---: |
| **`services/shared/tracing.js`** | Được nạp **đầu tiên** trước mọi module khác bằng cờ `node --require ./shared/tracing.js src/index.js`. Khởi tạo **`NodeSDK`** của OpenTelemetry, gắn `service.name`, đăng ký `HttpInstrumentation` & `ExpressInstrumentation` (bỏ qua `/metrics` và `/health` để đỡ nhiễu), và cấu hình `OTLPTraceExporter` đẩy spans về `http://jaeger:4318/v1/traces`. | Câu 4 |
| **`services/shared/observability.js`** | Cung cấp 3 khối dùng chung cho tất cả 7 Express services:<br/>1. **`prom-client` RED Metrics:** `http_requests_total` (Counter) & `http_request_duration_seconds` (Histogram), mở endpoint `GET /metrics` và `GET /health`.<br/>2. **Structured JSON Logger (`logger.info/warn/error`):** Tự đọc `trace.getActiveSpan()` để nhúng `trace_id`, `span_id`, `service`, `host` vào mọi dòng log JSON.<br/>3. **`tracedFetch(url, options)`:** Bọc `fetch()` chuẩn kèm `AbortController` timeout và `propagation.inject()` để tự động truyền header W3C `traceparent` sang service kế tiếp.<br/>4. Gắn header **`X-Trace-Id`** và **`X-Handled-By: <service>@<container_hostname>`** lên mọi response (chứng minh Tracing ở Câu 4 và Load Balancing ở Câu 3). | Câu 1, 2, 3, 4 |

---

## 5. Chi tiết 7 Express Microservices (`services/*/`)

> **Lưu ý chung về `package.json` và `Dockerfile` của từng service:** Mỗi service có `package.json` và `Dockerfile` riêng (dựa trên `node:20-alpine`), chỉ cài đúng các thư viện nó cần (`npm install --omit=dev`) và chạy `node --require ./shared/tracing.js src/index.js`. Điều này đảm bảo **triển khai độc lập (Independent Deployability)**.

### 5.1. `services/api-gateway/` (Cổng `:3000` nội bộ)
- **`src/index.js`:**
  - `createRateLimiter(limitMax, windowSec, bucket)`: Dùng **`ioredis`** (`INCR` + `EXPIRE`) chặn quá tải trả **`429 Too Many Requests`** (endpoint chung `300 req/60s`, endpoint demo `/api/security/ping` đặt `5 req/30s`).
  - `authenticateJWT`: Verify chữ ký JWT bằng **`jsonwebtoken`**, trả **`401 Unauthorized`** nếu thiếu hoặc sai token.
  - `requireRole(...roles)`: Kiểm tra RBAC, trả **`403 Forbidden`** nếu `CUSTOMER` gọi API của `ADMIN` (`POST /api/products`, `POST /api/payments/admin/toggle-failure`).
  - `proxyTo(targetUrl, req, res)`: Chuyển tiếp request bằng `tracedFetch` kèm header `x-user-id`, `x-user-email`, `x-user-role`, đặc biệt đặt **`Connection: close`** để Docker DNS phân phối Round-Robin thật sự qua tất cả các replica khi chạy `--scale product-service=3`.

### 5.2. `services/auth-service/` (Cổng `:3001`, DB `auth_db`)
- **`src/repositories/userRepo.js`:** Kết nối `auth_db` qua `pg.Pool`; cung cấp `findByEmail()` và `createUser()` dùng parameterized query (`$1, $2...`) chống SQL Injection.
- **`src/domain/authDomain.js`:**
  - `seedDefaultUsers()`: Tự tạo sẵn 2 tài khoản mẫu (`admin@shopmini.local` / `admin123` và `student01@fit.hcmus.edu.vn` / `123456`) khi khởi động.
  - `register()` & `login()`: Validate input, băm/so khớp mật khẩu bằng **`bcryptjs`**, ký và trả về JWT bằng **`jsonwebtoken`** (hạn 2 giờ).
- **`src/index.js`:** Khai báo routes `POST /auth/register`, `POST /auth/login`; có vòng retry kết nối DB khi mới boot để tránh crash nếu Postgres đang khởi động.

### 5.3. `services/product-service/` (Cổng `:3002`, DB `product_db` + Redis)
- **`src/repositories/productRepo.js`:**
  - `getProductWithCache(productId)`: Hiện thực chuẩn mẫu **Redis Cache-Aside** — đọc key `product:<id>`, nếu có trả ngay `cache: 'HIT'`; nếu không thì query `product_db`, lưu Redis với `TTL = 60s` và trả `cache: 'MISS'`.
  - `reserveStock(id, qty)`: Chạy câu lệnh SQL nguyên tử **`UPDATE products SET stock = stock - $1 WHERE product_id = $2 AND stock >= $1`** (tránh race condition âm kho) rồi `redis.del()` để **invalidate cache**.
  - `releaseStock(id, qty)`: Cộng trả lại tồn kho cho **Saga Compensation** và xóa cache.
- **`src/index.js`:** Mở public routes (`GET /products`, `GET /products/:id`, `POST /products`) và internal routes (`POST /internal/products/:id/reserve`, `/release`), trả header `X-Cache: HIT|MISS`.

### 5.4. `services/order-service/` (Cổng `:3003`, DB `order_db` + RabbitMQ)
- **`src/repositories/orderRepo.js`:**
  - `saveOrderWithOutbox(order, item, outboxEvent)`: Mở transaction PostgreSQL (`BEGIN ... COMMIT`, lỗi thì `ROLLBACK`) để ghi đồng thời bảng `orders`, `order_items` và **`outbox_events`** (**Transactional Outbox Pattern** chống mất sự kiện *Dual-Write*).
  - `markOutboxPublished(eventId)` & `listOrdersByUser(userId, role)`.
- **`src/domain/orderDomain.js`:** Hàm thuần `calculateOrderTotals(unitPrice, qty, discountAmount)` — độc lập hoàn toàn DB/mạng, đảm bảo giảm giá không vượt quá tổng tiền.
- **`tests/order.test.js`:** 3 Unit/Regression tests chạy bằng **`node --test`** kiểm chứng cả trường hợp không mã giảm giá (tương thích ngược) lẫn có mã `GIAM10`.
- **`src/index.js`:** Trái tim điều phối đặt hàng:
  - Bọc hàm gọi `payment-service` trong **`opossum` Circuit Breaker** (`timeout: 3000ms`, `errorThresholdPercentage: 50`, `volumeThreshold: 2`, `resetTimeout: 12000ms`).
  - Luồng `POST /orders`: (1) Gọi đồng bộ `product-service /reserve` → (2) Nếu có `coupon_code` thì gọi `coupon-service /validate` (timeout `1.5s`, lỗi thì *graceful degradation*) → (3) Gọi `paymentBreaker.fire()` kèm `Idempotency-Key` → (4) Lưu `order + outbox` trong 1 DB transaction → (5) Publish `order.confirmed` lên **RabbitMQ** kèm W3C `traceparent` header → (6) Nếu bước thanh toán lỗi hoặc Circuit Breaker `OPEN`, chạy ngay **Saga Compensation** gọi `product-service /release` hoàn kho, lưu đơn `CANCELLED` và trả `503`.

### 5.5. `services/payment-service/` (Cổng `:3004`, DB `payment_db`)
- **`src/index.js`:**
  - `POST /internal/payments`: Kiểm tra `idempotency_key` trong `payment_db.payments` trước khi ghi giao dịch mới (nếu gọi retry trùng key sẽ trả lại giao dịch cũ, **không trừ tiền 2 lần**).
  - `GET /admin/status` & `POST /admin/toggle-failure`: Cho phép bật/tắt chế độ giả lập lỗi `503` của cổng thanh toán để demo **Opossum Circuit Breaker & Saga** tức thì ngay trên Web UI hoặc script!

### 5.6. `services/notification-service/` (Cổng `:3005`, RabbitMQ + Nodemailer)
- **`src/index.js`:**
  - Tự động chọn transporter **`nodemailer`**: nếu `.env` có `SMTP_USER` & `SMTP_PASS` thì dùng **Gmail SMTP thật (`smtp.gmail.com:587`)**; nếu để trống thì tự chuyển sang **Mailpit local (`mailpit:1025`)**.
  - Khai báo exchange `shopmini.events`, queue bền vững `order.confirmed.queue` gắn **Dead Letter Exchange (`shopmini.dlx`) → `order.confirmed.dlq`** để cách ly message hỏng.
  - Khi nhận message: gọi `propagation.extract(context.active(), headers)` lấy W3C `traceparent` từ RabbitMQ header và mở span `rabbitmq.consume order.confirmed` → **nối liền vết trace trên Jaeger xuyên qua Message Broker!**
  - Kiểm tra trùng lặp theo `processedEventIds` (**Idempotent Consumer**), gửi email và cung cấp `GET /notifications` hiển thị hộp thư trên Web UI.

### 5.7. `services/coupon-service/` (Cổng `:3006`, DB `coupon_db` — Profile `coupon`, Câu 5)
- **`src/domain/couponDomain.js`:** Hàm thuần `evaluateCoupon(coupon, orderTotal)` xử lý giảm theo `%` (`GIAM10`) hoặc số tiền cố định (`GIAM50K`), kiểm tra điều kiện đơn tối thiểu và trạng thái `active`.
- **`tests/coupon.test.js`:** 3 Unit Tests chạy bằng `node --test` kiểm thử thành phần mới trước khi triển khai.
- **`src/index.js`:** Mở `GET /coupons` và `POST /coupons/validate` đọc từ `coupon_db`.

---

## 6. Hạ tầng dữ liệu & Observability (`infra/`)

| File | Vai trò & Cơ chế hoạt động | Câu thi liên quan |
| :--- | :--- | :---: |
| **`infra/postgres/init-dbs.sql`** | Chạy tự động lần đầu khi container PostgreSQL khởi tạo: tạo **5 user** (`auth_user`, `product_user`, `order_user`, `payment_user`, `coupon_user`), **5 database độc lập**, toàn bộ bảng schema (`users`, `products`, `orders`, `order_items`, `outbox_events`, `payments`, `coupons`) và dữ liệu hạt giống (3 sản phẩm `P001–P003`, 2 mã `GIAM10`, `GIAM50K`). | Câu 1, 3, 5 |
| **`infra/prometheus/prometheus.yml`** | Cấu hình Prometheus cứ **5 giây** kéo `/metrics` từ tất cả 7 Express services. | Câu 4 |
| **`infra/loki/loki-config.yml`** | Cấu hình Loki lưu trữ log tập trung (TSDB + filesystem) nhẹ cho môi trường local. | Câu 4 |
| **`infra/promtail/promtail-config.yml`** | Cấu hình Promtail gắn `/var/run/docker.sock` tự động phát hiện mọi container Docker Compose, gắn nhãn `service` và đẩy JSON logs lên Loki. | Câu 4 |
| **`infra/grafana/provisioning/datasources/datasources.yml`** | Tự động kết nối 3 Datasource (**Prometheus**, **Loki**, **Jaeger**) khi Grafana khởi động; cấu hình `derivedFields` regex `"trace_id":"([a-f0-9]+)"` để bấm vào `trace_id` trong log nhảy thẳng sang biểu đồ Waterfall của Jaeger. | Câu 4 |
| **`infra/grafana/provisioning/dashboards/dashboards.yml` & `shopmini-dashboard.json`** | Tự động nạp sẵn Dashboard **ShopMini Microservices** gồm 5 panel: *Request Rate (RPS)*, *Latency p95*, *HTTP Status Breakdown*, *Error Rate 4xx/5xx*, và *Live Structured JSON Logs*. | Câu 4 |

---

## 7. Năm script tự động kiểm chứng & lấy bản in (`scripts/`)

| File | Làm gì & Dùng cho câu nào? |
| :--- | :--- |
| **`scripts/01_test_quality.mjs`** | *(Node.js thuần — Câu 1)* Tự động kiểm tra: (1) Bảo mật `401 / 403 / 429`; (2) Load test 60 request đồng thời đo RPS, `p50/p95/max` và số lượng Redis Cache HIT; (3) Bật lỗi `payment-service`, gửi 3 đơn hàng chứng minh **Opossum Circuit Breaker OPEN** + **Saga hoàn kho `P002`** + `/api/products` vẫn `200`, rồi tự khôi phục lại. |
| **`scripts/02_test_usecase_order.sh`** | *(Bash — Câu 2)* Đăng nhập lấy JWT, gọi `POST /api/orders` in đầy đủ HTTP headers (có `X-Trace-Id`, `X-Handled-By`) & body `201 Created`, sau đó gọi `/api/notifications` chứng minh RabbitMQ + Nodemailer đã xử lý xong email bất đồng bộ. |
| **`scripts/03_test_scale_and_security.sh`** | *(Bash — Câu 3)* Thực thi `docker compose up -d --scale product-service=3`, gửi 9 request liên tiếp in ra `X-Handled-By` (3 container hostname luân phiên) & `X-Cache`, kèm test `401` và `429`. |
| **`scripts/04_inspect_observability.sh`** | *(Bash — Câu 4)* Đặt 1 đơn hàng lấy `X-Trace-Id`, đợi 6s để OTel flush, rồi tự động: (1) lọc toàn bộ Structured JSON Logs xuyên 5 services theo `trace_id`, (2) in Prometheus `/metrics` của `order-service`, (3) truy vấn Jaeger API in số spans và danh sách services trong trace. |
| **`scripts/05_test_add_and_modify.sh`** | *(Bash — Câu 5)* Chạy `node --test` cho `coupon-service` & `order-service`, khởi chạy riêng `coupon-service` bằng `--profile coupon`, smoke test `/api/coupons/validate`, và đặt đơn hàng có `coupon_code: "GIAM10"` chứng minh giảm 10% thành công. |
