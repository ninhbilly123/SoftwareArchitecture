# 02 — Đáp Án Chuẩn Vấn Đáp Câu 1 Đến Câu 5 (Bám Sát `BoCauHoiOnTap.txt`, 5 Slide `Review/` & Code Thực Tế `demos/Microservices/`)

> **Cách dùng tài liệu này:** Mỗi câu dưới đây được trình bày **đúng nguyên văn đề bài**, bám sát **6 lưu ý chấm vấn đáp** trong `08. Final Exam Questions - Software Architecture.pdf` (*WHAT/HOW/WHY/WHEN*; *Logical View* nêu trách nhiệm–quan hệ–công nghệ; *Deployment View* nêu node–artifact–giao thức; *Process View* nêu đầu vào–biến đổi–đầu ra cụ thể; **không suy diễn vượt quá bài thực hành**), tích hợp đầy đủ **khung lý thuyết 5 Slide (`Review/Bai01`–`Bai05`)**, và **khớp 100% với mã nguồn thật** trong `demos/Microservices/`.

---

# CÂU 1 — Microservices: Đặc tính chất lượng, Kiểm thử & Góc nhìn triển khai

> **Đề bài (`BoCauHoiOnTap.txt`):** *Liệt kê các đặc tính chất lượng mong muốn đạt được với kiến trúc Microservices trong bài thực hành. Liệt kê các công cụ có thể sử dụng và các bước cần thực hiện, để kiểm tra các đặc tính chất lượng này. Vẽ sơ đồ góc nhìn triển khai và ghi chú trên sơ đồ các công cụ có thể sử dụng để triển khai từng thành phần của kiến trúc Microservices trong bài thực hành. Liệt kê các bước cần thực hiện để triển khai hệ thống theo góc nhìn triển khai này. (Sinh viên nộp kèm bản in một số giao diện của hệ thống, bản in một số câu lệnh cần thiết để kiểm tra các đặc tính chất lượng, và bản in một số câu lệnh để triển khai hệ thống.)*

## 1.1. Các đặc tính chất lượng mong muốn đạt được (Slide 01, 02, 05 — ISO/IEC 25010)

Theo **Slide 02 (`Quality Attributes`)**, yêu cầu chất lượng không được phát biểu mơ hồ mà phải gắn với **mục tiêu đo được (Response Measure)** và **Architectural Tactics** cụ thể (*Convert NFRs to functionality* — Slide 05). Áp dụng khung **WHAT / WHY / HOW / WHEN**:

| Đặc tính chất lượng (ISO 25010) | WHAT (Mục tiêu đo lường trong ShopMini) | WHY (Lý do chọn Microservices) | HOW — Architectural Tactics (Slide 02) & Hiện thực thật trong `demos/Microservices/` |
| :--- | :--- | :--- | :--- |
| **1. Tính sẵn sàng & Chịu lỗi (Availability & Fault Tolerance)** | $\text{Availability} = \frac{\text{MTBF}}{\text{MTBF}+\text{MTTR}} \ge 99.9\%$; khi `payment-service` tắt hẳn, hệ thống fail-fast `< 2s`, hoàn kho `100%`, API sản phẩm lỗi `0%`. | Cô lập lỗi theo tiến trình (*fault isolation*), tránh 1 lỗi nhỏ làm sập toàn bộ như Monolith (Slide 04). | **Detect Faults:** `healthcheck` Docker (`/health`), `AbortController` Timeout (`2.5s–3s`).<br/>**Recover:** Circuit Breaker **`opossum`** (`CLOSED → OPEN → HALF_OPEN`), **Saga Rollback** (`POST /internal/products/:id/release`).<br/>**Prevent:** Local ACID DB transaction, `Idempotency-Key`. |
| **2. Hiệu năng & Khả năng mở rộng (Performance & Scalability)** | Chịu tải `200 VU` với `p(95) < 300ms`, tỷ lệ lỗi `< 1%`; tăng tải đọc thì chỉ cần scale riêng `product-service`. | Tải đọc sản phẩm lớn hơn nhiều lần tải thanh toán → scale độc lập từng service nóng, tiết kiệm tài nguyên. | **Control Resource Demand:** Redis Rate Limit, Timeout.<br/>**Manage Resources:** *Multiple copies of data* (**Redis Cache-Aside** TTL 60s), *Multiple copies of computations* (Nginx + Docker DNS Round-Robin `--scale product-service=3` / K8s HPA), *Concurrency* (**RabbitMQ** gửi email bất đồng bộ). |
| **3. Bảo mật (Security — CIA + AuthN/AuthZ/Nonrepudiation)** | Chặn `100%` request thiếu/sai JWT (`401`), chặn leo thang quyền (`403`), chống spam (`429`), `0` lỗ hổng `CRITICAL` chưa vá trên Docker image. | Hệ thống phân tán mở rộng bề mặt tấn công nên cần kiểm soát tập trung ở biên và cô lập từng tầng dữ liệu. | **Detect:** Redis Rate Limit, Verify JWT signature, quét **Trivy**.<br/>**Resist:** *Authenticate* (`jsonwebtoken`, `bcryptjs`), *Authorize* (RBAC `requireRole('ADMIN')`), *Separate Entities & Limit Access* (**5 container PostgreSQL + 5 user riêng**), `.env` gitignored.<br/>**React:** Chặn `401/403/429`, log cảnh báo audit (*Nonrepudiation*). |
| **4. Khả năng triển khai & Sửa đổi độc lập (Deployability & Modifiability)** | Sửa 1 service chỉ test/build/deploy đúng 1 container image đó (`< 3 phút`), không ảnh hưởng các service còn lại. | Cho phép phát hành nhanh, nhiều nhóm phát triển song song theo Bounded Context (*Evolution Perspective* — Slide 05). | *Reduce Size & Coupling*, *Increase Cohesion* (Layered `api → domain → repositories`), *Defer Binding* (cấu hình qua `.env`), *Independent CI* (`.github/workflows/microservices-ci.yml` dùng `dorny/paths-filter`). |
| **5. Khả năng kiểm thử & Quan sát (Testability & Observability)** | Unit test tầng `domain/` chạy `< 1s` không cần DB; 1 `trace_id` truy vết đủ 5 services từ HTTP tới RabbitMQ. | Hệ thống phân tán nhiều tiến trình nên bắt buộc có cơ chế quan sát tập trung để giảm **MTTR**. | *Control & Observe State* (`/health`, `/metrics`, **OpenTelemetry SDK** → **Jaeger**, Structured JSON logs → **Loki**, **Prometheus** → **Grafana**), *Limit Complexity* (`node --test` trên pure domain functions). |

- **WHEN áp dụng Microservices (Design Rationale — `{Elements, Form, Rationale}`, Slide 01):** Áp dụng khi hệ thống có nhiều miền nghiệp vụ rõ ranh giới, tải giữa các chức năng chênh lệch lớn và cần triển khai độc lập; đánh đổi là tăng độ phức tạp vận hành Docker/Observability và mất ACID xuyên service (phải dùng Saga).

### Ví dụ Quality Attribute Scenario chuẩn 6 thành phần (Slide 02 — *Exploratory Scenario*)
1. **Stimulus Source (Nguồn kích thích):** Sự cố hạ tầng / lỗi dịch vụ nội bộ.
2. **Stimulus (Kích thích):** Container `shopmini-payment-service-1` bị dừng đột ngột (`docker stop`) khi khách hàng đang đặt mua `P002`.
3. **Environment (Môi trường):** Hệ thống đang vận hành bình thường.
4. **Artifact (Thành phần bị tác động):** `order-service`, `product-service`, `payment-service`.
5. **Response (Phản hồi):** Sau 2 lần lỗi liên tiếp, **`opossum` Circuit Breaker** chuyển sang `OPEN` (lần 3 fail-fast `"Breaker is open"`), `order-service` tự chạy **Saga Compensation** gọi `/release` hoàn lại tồn kho `P002` và ghi đơn `CANCELLED`; `GET /api/products/P002` vẫn phục vụ bình thường.
6. **Response Measure (Độ đo):** Thời gian phát hiện/fail-fast `< 2s`, tồn kho `P002` sau sự cố bằng chính xác tồn kho ban đầu (`0` sai lệch), API sản phẩm tỷ lệ lỗi `0%`.

---

## 1.2. Công cụ và các bước kiểm tra đặc tính chất lượng

| Đặc tính chất lượng | Công cụ lý thuyết (Slide 02) | Công cụ chạy thật trong bài thực hành | Tiêu chí PASS |
| :--- | :--- | :--- | :--- |
| **Performance & Scalability** | **Apache JMeter**, **Locust**, **Pingdom** | **Grafana `k6`** (`scripts/loadtest.k6.js`), `scripts/01_test_quality.mjs`, **Prometheus + Grafana** | 200 VU: `p(95) < 300ms`, `http_req_failed < 1%`, `checks > 99%`, Redis Cache HIT > 90%. |
| **Availability / Fault Tolerance** | **UptimeRobot**, **Pingdom**, **JMeter** | **`docker stop shopmini-payment-service-1`** (`scripts/01b_run_k6_trivy_chaos.sh`), `/admin/toggle-failure` | Attempt #2/#3 `cb_state=OPEN`, `saga_compensated=true`, stock `P002` bảo toàn, `/api/products` trả `200`. |
| **Security** | **OWASP ZAP**, **Acunetix** | **`Trivy`** (`aquasec/trivy:0.57.1`), `scripts/01_test_quality.mjs` (`401/403/429`) | `0` CVE `CRITICAL` đã có bản vá; thiếu JWT → `401`, sai role → `403`, vượt ngưỡng → `429`. |
| **Deployability & Modifiability** | CI/CD độc lập, đo phạm vi ảnh hưởng | **GitHub Actions** (`.github/workflows/microservices-ci.yml` + `paths-filter`), `docker compose up -d --build --no-deps <service>` | Sửa 1 service chỉ kích hoạt build/scan đúng service đó; rebuild không làm gián đoạn service khác. |
| **Testability & Observability** | Unit test + Monitoring/Tracing | **`node --test`**, **Jaeger**, **Prometheus**, **Loki**, **Grafana** | Unit tests PASS `100%`; `1 trace_id` hiện đủ spans xuyên 5 services trên Jaeger & JSON logs. |

### Các bước thực hiện kiểm tra (HOW)
1. **Bước 1 — Dựng sạch môi trường & kiểm tra sức khỏe:** Chạy `docker compose up -d --build`, kiểm tra toàn bộ containers `Up / healthy` qua `docker compose ps` và `curl http://localhost:8080/health`.
2. **Bước 2 — Kiểm tra Bảo mật cơ bản & Quét CVE Image:** Chạy `node scripts/01_test_quality.mjs` xác minh `401` (không JWT), `403` (Customer gọi `POST /api/products`), `429` (spam `/api/security/ping` quá 5 req/30s); chạy **Trivy** quét container image `shopmini-order-service:latest`.
3. **Bước 3 — Kiểm thử Hiệu năng & Mở rộng (Growth Scenario):** Chạy `scripts/01b_run_k6_trivy_chaos.sh` (scale tạm `api-gateway=2`, `product-service=3`, chạy **k6** tăng tải đến `200 VU`), đối chiếu `p(95) < 300ms` và quan sát biểu đồ RPS/Latency trên Grafana (`:3000`).
4. **Bước 4 — Kiểm thử Chịu lỗi (Exploratory Scenario):** Chạy `docker stop shopmini-payment-service-1`, gửi 3 đơn hàng liên tiếp xác minh `opossum` chuyển `OPEN` và **Saga** hoàn kho `P002`, trong khi `GET /api/products/P002` vẫn trả `200 OK`; sau đó `docker start` khôi phục lại.
5. **Bước 5 — Kiểm tra Deployability & Observability:** Chạy `node --test`, thử rebuild riêng 1 service (`--no-deps`), kiểm tra GitHub Actions CI `paths-filter` và đối chiếu `trace_id` trên Jaeger/Grafana.

---

## 1.3. Sơ đồ góc nhìn triển khai (Deployment View — Allocation View / UML Deployment Diagram)

> **Định vị Slide 01, 03, 05:** Thuộc *Deployment Viewpoint* (Rozanski & Woods) / *Physical View* (4+1) / *Allocation View — Deployment Style* (Clements et al.), theo mô hình *Multi-Tier Deployment* (Slide 04). Ghi rõ **Node/Container**, **Artifact**, **Công cụ triển khai**, và **Giao thức truyền thông**.

```mermaid
flowchart TB
    subgraph ClientNode["Client Tier (Web Browser)"]
        FE["ShopMini SPA<br/>(Artifact: frontend/index.html — Tailwind + JS)"]
    end

    subgraph HostNode["Docker Host — Network: shopmini-net (Docker Compose v5)"]
        subgraph EdgeTier["Edge / Reverse Proxy Tier"]
            NGINX["Container: nginx:1.27-alpine (:8080)<br/>Artifact: gateway/nginx.conf + frontend/<br/>Dynamic DNS Resolver 127.0.0.11"]
            GW["Container: api-gateway (:3000)<br/>Node.js 20 + Express + JWT + ioredis"]
        end

        subgraph AppTier["Application Tier — Stateless Microservice Containers (Node.js 20 Alpine + Express)"]
            AUTH["auth-service (:3001)<br/>bcryptjs + jsonwebtoken"]
            PROD["product-service (:3002, x1..3 scale)<br/>pg + ioredis Cache-Aside"]
            ORD["order-service (:3003)<br/>opossum CB + Saga + amqplib"]
            PAY["payment-service (:3004)<br/>pg Idempotency + Chaos toggle"]
            NOTI["notification-service (:3005)<br/>amqplib Consumer + nodemailer"]
            COUP["coupon-service (:3006, profile: coupon)<br/>pg + couponDomain (Câu 5)"]
        end

        subgraph DataTier["Stateful Data & Messaging Tier (True Database-per-Service — 5 Isolated PG Containers)"]
            DB_A[("auth-db (postgres:16-alpine :5432)<br/>Vol: auth_db_data")]
            DB_P[("product-db (postgres:16-alpine :5432)<br/>Vol: product_db_data")]
            DB_O[("order-db (postgres:16-alpine :5432)<br/>Vol: order_db_data")]
            DB_PAY[("payment-db (postgres:16-alpine :5432)<br/>Vol: payment_db_data")]
            DB_C[("coupon-db (postgres:16-alpine :5432)<br/>Vol: coupon_db_data (profile: coupon)")]
            REDIS[("redis (redis:7-alpine :6379)")]
            RMQ[["rabbitmq (rabbitmq:3.13-mgmt)<br/>AMQP :5672 | UI :15672"]]
            MAILPIT["mailpit (axllent/mailpit :1025 / UI :8025)"]
        end

        subgraph ObsTier["Operational / Observability Tier"]
            JAEGER["jaeger:1.60 (OTLP :4318 | UI :16686)"]
            PROM["prometheus:v2.54.1 (:9090)"]
            LOKI["loki:3.1.1 (:3100) + promtail:3.1.1"]
            GRAF["grafana:11.2.0 (:3000)"]
        end
    end

    subgraph External["External Services & CI/CD"]
        GMAIL["Gmail SMTP Server (smtp.gmail.com :587 STARTTLS)"]
        CI["GitHub Actions CI (paths-filter + BuildKit + Trivy)"]
    end

    FE -- "HTTP/8080 (REST/JSON)" --> NGINX -- "HTTP/3000" --> GW
    GW -- "HTTP/3001..3006 (REST + W3C traceparent)" --> AUTH & PROD & ORD & PAY & NOTI & COUP
    ORD -- "HTTP/3002,3004,3006 (Sync REST)" --> PROD & PAY & COUP
    ORD -- "AMQP/5672 (Async Event + traceparent)" --> RMQ -- "AMQP/5672" --> NOTI
    NOTI -- "SMTP/587 (Gmail) or SMTP/1025 (Mailpit)" --> GMAIL & MAILPIT
    GW & PROD -- "RESP/6379" --> REDIS
    AUTH -- "TCP/5432" --> DB_A
    PROD -- "TCP/5432" --> DB_P
    ORD -- "TCP/5432" --> DB_O
    PAY -- "TCP/5432" --> DB_PAY
    COUP -- "TCP/5432" --> DB_C
    AppTier & GW -- "OTLP HTTP/4318" --> JAEGER
    PROM -- "HTTP Scrape /metrics (5s)" --> AppTier & GW
    AppTier & GW -. "Docker stdout JSON" .-> LOKI
    JAEGER & PROM & LOKI --> GRAF
    CI -. "Test, Build & Trivy Scan" .-> AppTier
```

---

## 1.4. Các bước triển khai hệ thống theo góc nhìn triển khai

1. **Bước 1 — Chuẩn bị biến môi trường & bí mật (*Defer Binding*):** Tạo file `.env` từ `.env.example` (chứa `JWT_SECRET`, `RATE_LIMIT_MAX=300`, và tùy chọn `SMTP_USER`/`SMTP_PASS` Gmail App Password; `.env` nằm trong `.gitignore`).
2. **Bước 2 — Khởi tạo mạng nội bộ & 5 volume dữ liệu:** Docker Compose tạo bridge network `shopmini-net` và các named volumes (`auth_db_data`, `product_db_data`, `order_db_data`, `payment_db_data`, `coupon_db_data`).
3. **Bước 3 — Triển khai tầng Stateful (DB, Cache, Broker):** Khởi chạy 4 container PostgreSQL độc lập (`auth-db`, `product-db`, `order-db`, `payment-db` tự chạy `infra/postgres/init-*-db.sql`), `redis`, `rabbitmq`, `mailpit`; chờ `healthcheck` báo `healthy`.
4. **Bước 4 — Build & khởi chạy các Express Microservices:** Build từng `Dockerfile` độc lập (`node:20-alpine`, `npm install --omit=dev`, nạp `shared/tracing.js`) cho `auth`, `product`, `order`, `payment`, `notification`, `api-gateway` và `nginx`.
5. **Bước 5 — Triển khai cụm Observability:** Khởi chạy `jaeger`, `prometheus`, `loki`, `promtail`, và `grafana` (tự động nạp datasources & dashboard từ `infra/grafana/provisioning/`).
6. **Bước 6 — Kiểm tra trạng thái & Smoke Test:** Kiểm tra `docker compose ps`, gọi `/health` và `/api/products`, xác nhận Web UI (`:8080`), Grafana (`:3000`), Jaeger (`:16686`) hoạt động.
7. **Bước 7 — Kích hoạt CI/CD độc lập (Production workflow):** Khi đẩy code lên GitHub, `.github/workflows/microservices-ci.yml` tự phát hiện service nào thay đổi (`paths-filter`), chạy `node --test`, build riêng image đó bằng BuildKit và quét lỗ hổng `CRITICAL` bằng Trivy.

### Bản in câu lệnh cho Câu 1
```bash
# Triển khai toàn hệ thống
cd demos/Microservices
cp .env.example .env
docker compose up -d --build
docker compose ps

# Kiểm tra đặc tính chất lượng (Security 401/403/429, Load test, Circuit Breaker + Saga)
node scripts/01_test_quality.mjs

# Kiểm tra chuẩn công nghiệp: k6 (200 VU) + Chaos (docker stop payment-service) + Trivy CVE scan
bash scripts/01b_run_k6_trivy_chaos.sh
```
- **Checklist bản in Câu 1:** (1) Giao diện Web UI `http://localhost:8080` Tab 1 (danh mục + `X-Cache: HIT`); (2) Câu lệnh & output `01_test_quality.mjs` + `01b_run_k6_trivy_chaos.sh` (`k6`, `docker stop`, `Trivy`); (3) Câu lệnh & output `docker compose up -d --build`, `docker compose ps`.

---

# CÂU 2 — Microservices: Góc nhìn logic, Giao tiếp liên dịch vụ & Góc nhìn tiến trình

> **Đề bài (`BoCauHoiOnTap.txt`):** *Vẽ sơ đồ góc nhìn logic và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của kiến trúc Microservices trong bài thực hành. Giải thích cách thực hiện giao tiếp giữa các dịch vụ (inter-service communication) trong sơ đồ. Vẽ sơ đồ góc nhìn tiến trình (process view) cho một use case của kiến trúc Microservices trong bài thực hành. (Sinh viên nộp kèm bản in một số giao diện của hệ thống trong use case vừa vẽ.)*

## 2.1. Sơ đồ góc nhìn logic (Logical View — Functional Viewpoint / C&C View — Slide 01, 03, 05)

> **Định vị Slide 03 (`Views & Beyond` — C&C View):** Các hộp là **Component instances** lúc chạy (có **Ports** API), các đường nối là **Connectors** (*Client-Server Request/Reply* và *Publish-Subscribe Event Bus* với **Roles** `announce`/`listen`), nối qua quan hệ **Attachment**.

```mermaid
flowchart LR
    UI["ShopMini Web UI<br/>(HTML5 + Tailwind + Fetch API)"]

    subgraph Edge["Tầng Biên & Kiểm soát truy cập"]
        NGINX["Nginx Reverse Proxy<br/>(nginx:1.27)"]
        GW["API Gateway<br/>(Node.js 20 + Express + jsonwebtoken + ioredis)<br/>JWT Auth, RBAC, Rate Limit, Trace Propagation"]
    end

    subgraph Services["Các Microservices Nghiệp Vụ (Node.js 20 + Express)"]
        AUTH["Auth Service<br/>(bcryptjs + jsonwebtoken)<br/>Đăng ký, Đăng nhập, Cấp JWT"]
        PROD["Product Service<br/>(pg + ioredis)<br/>Danh mục, Cache-Aside, Trừ/Hoàn kho"]
        ORD["Order Service<br/>(pg + opossum + amqplib)<br/>Điều phối đơn, Saga, Transactional Outbox"]
        PAY["Payment Service<br/>(pg)<br/>Thanh toán Idempotent, Chaos Toggle"]
        NOTI["Notification Service<br/>(amqplib + nodemailer)<br/>Consumer bất đồng bộ, Gửi Gmail/Mailpit"]
        COUP["Coupon Service (Profile)<br/>(pg)<br/>Kiểm tra mã GIAM10 / GIAM50K"]
    end

    subgraph Stores["Database-per-Service & Cache"]
        REDIS[("Redis 7<br/>Cache sản phẩm & Rate Limit")]
        DB_A[("PostgreSQL: auth_db")]
        DB_P[("PostgreSQL: product_db")]
        DB_O[("PostgreSQL: order_db")]
        DB_PAY[("PostgreSQL: payment_db")]
        DB_C[("PostgreSQL: coupon_db")]
    end

    RMQ[["RabbitMQ 3 (Event Distributor)<br/>Exchange: shopmini.events (topic)<br/>Queue: order.confirmed.queue + DLQ"]]
    SMTP["Gmail SMTP / Mailpit"]

    UI -- "Request/Reply: HTTP JSON" --> NGINX --> GW
    GW -- "POST /auth/*" --> AUTH
    GW -- "GET/POST /api/products*" --> PROD
    GW -- "GET/POST /api/orders" --> ORD
    GW -- "POST /api/payments/admin/*" --> PAY
    GW -- "GET /api/notifications" --> NOTI
    GW -- "POST /api/coupons/validate" --> COUP

    GW --> REDIS
    AUTH --> DB_A
    PROD --> REDIS & DB_P
    ORD --> DB_O
    PAY --> DB_PAY
    COUP --> DB_C

    ORD -- "Sync REST: /reserve & /release" --> PROD
    ORD -- "Sync REST + opossum CB: /internal/payments" --> PAY
    ORD -. "Sync REST (Optional, 1.5s): /validate" .-> COUP
    ORD -- "Publish Port -> Announce: order.confirmed" --> RMQ
    RMQ -- "Listen -> Subscribe Port" --> NOTI --> SMTP
```

### Bảng trách nhiệm, quan hệ & công nghệ cài đặt từng thành phần (Lưu ý số 2 trong PDF đề thi)

| Thành phần | Trách nhiệm chức năng | Quan hệ với thành phần khác | Công nghệ / Thư viện trong bài thực hành |
| :--- | :--- | :--- | :--- |
| **Nginx + API Gateway** | Điểm vào duy nhất, xác thực JWT (`401`), phân quyền RBAC (`403`), Rate Limit (`429`), gắn `trace_id`, định tuyến. | Nhận request từ Web UI; gọi Redis kiểm tra rate limit; forward sang 6 microservices. | Nginx `1.27`, Node.js 20, `express`, `jsonwebtoken`, `ioredis` |
| **Auth Service** | Đăng ký (`CUSTOMER`), đăng nhập, băm mật khẩu, ký phát hành JWT (hạn 2 giờ). | Phục vụ Gateway; đọc/ghi `auth_db`. | Node.js 20, `express`, `bcryptjs`, `jsonwebtoken`, `pg` |
| **Product Service** | Liệt kê & xem chi tiết sản phẩm (Cache-Aside), tạo sản phẩm (Admin), trừ/hoàn tồn kho nguyên tử. | Phục vụ Gateway & `order-service`; đọc/ghi Redis & `product_db`. | Node.js 20, `express`, `pg`, `ioredis` |
| **Order Service** | Điều phối đặt hàng, gọi xác thực mã giảm giá, gọi thanh toán qua Circuit Breaker, chạy Saga hoàn kho khi lỗi, ghi Outbox & phát sự kiện. | Gọi sync `product-service`, `payment-service`, `coupon-service`; publish async lên RabbitMQ; ghi `order_db`. | Node.js 20, `express`, `opossum`, `amqplib`, `pg` |
| **Payment Service** | Xử lý thanh toán có chống trừ tiền trùng (`idempotency_key UNIQUE`), cung cấp API bật/tắt lỗi mô phỏng. | Nhận gọi sync từ `order-service` (và Admin toggle qua Gateway); đọc/ghi `payment_db`. | Node.js 20, `express`, `pg` |
| **Notification Service** | Lắng nghe sự kiện đơn hàng xác nhận, kiểm tra chống trùng (`processedEventIds`), gửi email xác nhận thật và cung cấp API xem hộp thư. | Subscribe từ RabbitMQ (`order.confirmed.queue`); gửi SMTP qua Gmail/Mailpit. | Node.js 20, `express`, `amqplib`, `nodemailer` |
| **Coupon Service** | Kiểm tra hiệu lực và tính số tiền giảm giá (`GIAM10`, `GIAM50K`). | Phục vụ Gateway & `order-service`; đọc `coupon_db`. | Node.js 20, `express`, `pg` |

---

## 2.2. Giải thích cách thực hiện giao tiếp giữa các dịch vụ (Inter-Service Communication)

Hệ thống kết hợp **2 kiểu giao tiếp** theo nguyên tắc *Design Rationale* (Slide 01, 03, 04): **Đồng bộ khi cần kết quả tức thì để ra quyết định nghiệp vụ, Bất đồng bộ khi tác vụ có thể xử lý sau để tăng hiệu năng & chịu lỗi.**

### A. Giao tiếp đồng bộ (Synchronous — Client-Server Request/Reply qua REST/JSON)
- **Áp dụng ở đâu:** `api-gateway → các services`, `order-service → product-service` (`/reserve`, `/release`), `order-service → payment-service` (`/internal/payments`), `order-service → coupon-service` (`/validate`).
- **Cách cài đặt trong code (`services/shared/observability.js` & `order-service/src/index.js`):**
  1. Dùng hàm `tracedFetch(url, options)` bọc `fetch` của Node 20 với **`AbortController` timeout** (`2.5s` cho Product/Payment, `1.5s` cho Coupon) và **`propagation.inject()`** tự động đính header **W3C `traceparent`** để nối mạch tracing.
  2. Gửi kèm header **`Idempotency-Key: idem-<order_id>`** khi gọi `payment-service` để chống trừ tiền 2 lần nếu retry.
  3. Bọc lời gọi `payment-service` trong thư viện **`opossum` Circuit Breaker** (`timeout: 3000ms`, `errorThresholdPercentage: 50`, `volumeThreshold: 2`, `resetTimeout: 12000ms`) → khi `payment-service` lỗi liên tiếp, mạch mở `OPEN` để fail-fast.
  4. Thực hiện **Saga Compensation (Orchestration):** Nếu thanh toán lỗi hoặc Circuit Breaker `OPEN`, `order-service` tự gọi `POST /internal/products/:id/release` để hoàn trả tồn kho ngay lập tức.
  5. Với `coupon-service` (tùy chọn): cài **Graceful Degradation** — nếu `coupon-service` chưa bật hoặc timeout, đơn vẫn đặt bình thường không giảm giá.

### B. Giao tiếp bất đồng bộ (Asynchronous — Event-Based / Implicit Invocation qua RabbitMQ)
- **Áp dụng ở đâu:** `order-service` (*Publish port → Announce role*) → **RabbitMQ** (`shopmini.events` topic exchange, routing key `order.confirmed`) → `notification-service` (*Listen role → Subscribe port*).
- **WHY (Lợi ích — Slide 02 & 04):**
  - **Giảm độ trễ (Performance):** Gửi Gmail SMTP thực tế mất `2–4 giây`; đẩy qua RabbitMQ giúp `POST /api/orders` trả `201 Created` trong `< 100ms`.
  - **Loose Coupling:** `order-service` không cần biết danh tính hay số lượng consumer (dễ gắn thêm `loyalty-service` hay `analytics-service` mà không sửa `order-service`).
  - **Độ tin cậy (Resilience):** Queue `order.confirmed.queue` cấu hình `durable: true` kèm **Dead Letter Exchange (`shopmini.dlx`) → `order.confirmed.dlq`** để cách ly message hỏng; `order-service` lưu bảng **`outbox_events`** trong cùng transaction DB với `orders` (**Transactional Outbox**); `notification-service` kiểm tra `processedEventIds` để đảm bảo **idempotent** và extract `traceparent` từ RabbitMQ headers để nối tiếp trace trên Jaeger!
  - *(Ghi chú trung thực giới hạn lab — Lưu ý số 6: hiện `outbox_events` được publish trực tiếp ngay sau `COMMIT` chưa có background relay worker quét lại khi RabbitMQ sập lâu, và `processedEventIds` lưu trong RAM — trên production sẽ bổ sung Outbox poller/Debezium CDC và lưu `processed_events` vào Redis/DB).*

---

## 2.3. Sơ đồ góc nhìn tiến trình (Process View / Concurrency Viewpoint) — Use Case: Đặt hàng (`POST /api/orders`)

> **Định vị Slide 01, 05 & Lưu ý số 4 trong PDF đề thi:** Thể hiện rõ **giá trị đầu vào cụ thể** (tương ứng khái niệm nào), **biến đổi ở từng thành phần**, **giá trị đầu ra cụ thể**, **xử lý đồng thời/bất đồng bộ**, và **xử lý lỗi (Circuit Breaker + Saga)**.

```mermaid
sequenceDiagram
    autonumber
    actor User as Khách hàng (Browser — Web UI)
    participant GW as Nginx + API Gateway (Express + JWT + Redis)
    participant PS as Product Service (Express + product_db + Redis)
    participant OS as Order Service (Express + order_db + Opossum)
    participant PAY as Payment Service (Express + payment_db)
    participant RMQ as RabbitMQ (shopmini.events)
    participant NOTI as Notification Service (amqplib + Nodemailer)

    User->>GW: POST /api/orders<br/>Header: Authorization: Bearer <JWT><br/>Body: {"product_id":"P001","qty":2}
    GW->>GW: Verify JWT (sub="USR-001", email="student01@...")<br/>Redis Rate Limit (INCR <= 300/60s)<br/>OTel tạo trace_id="71164c64..."
    GW->>OS: Forward POST /orders + x-user-id, x-user-email, traceparent

    OS->>PS: POST /internal/products/P001/reserve {"qty":2} (timeout 2.5s)
    PS->>PS: Atomic SQL: UPDATE products SET stock=stock-2<br/>WHERE product_id='P001' AND stock>=2 (20 -> 18)<br/>Redis DEL "product:P001" (Cache Invalidation)
    PS-->>OS: 200 OK {"reserved":true,"product":{"price":1200000,"stock":18}}

    OS->>OS: orderDomain.calculateOrderTotals(1200000, 2, 0)<br/>-> subtotal=2,400,000, total_amount=2,400,000<br/>Sinh order_id="ORD-B0499E"

    alt Thanh toán thành công (Happy Path — Circuit Breaker CLOSED)
        OS->>PAY: Opossum fire() -> POST /internal/payments<br/>Header: Idempotency-Key: idem-ORD-B0499E<br/>Body: {"order_id":"ORD-B0499E","amount":2400000}
        PAY->>PAY: Check idempotency_key -> INSERT payments<br/>payment_id="PAY-C61523", status="PAID"
        PAY-->>OS: 200 OK {"payment":{"payment_id":"PAY-C61523","status":"PAID"}}

        OS->>OS: PostgreSQL TX (BEGIN..COMMIT):<br/>INSERT orders (CONFIRMED) + order_items + outbox_events (EVT-...)
        OS->>RMQ: Publish routingKey="order.confirmed"<br/>Headers: W3C traceparent | Payload: OrderConfirmed JSON
        OS->>OS: UPDATE outbox_events SET published=TRUE
        OS-->>GW: 201 Created {"order":{"order_id":"ORD-B0499E","status":"CONFIRMED",...}}
        GW-->>User: 201 Created + X-Trace-Id + JSON đơn hàng

        RMQ-->>NOTI: Deliver msg (Async Concurrent Worker)
        NOTI->>NOTI: Extract traceparent -> OTel span<br/>Check processedEventIds (Idempotent)<br/>Nodemailer gửi Gmail SMTP / Mailpit -> ACK msg
    else Thanh toán lỗi 503 / Timeout / Circuit Breaker OPEN (Fault-Tolerance Path)
        PAY-->>OS: 503 Service Unavailable (hoặc Opossum fail-fast "Breaker is open")
        OS->>PS: Saga Compensation -> POST /internal/products/P001/release {"qty":2}
        PS->>PS: UPDATE products SET stock=stock+2 (18 -> 20); DEL cache
        PS-->>OS: 200 OK {"released":true}
        OS->>OS: INSERT orders (status="CANCELLED")
        OS-->>GW: 503 {"error":"...","status":"CANCELLED","saga_compensated":true,"cb_state":"OPEN"}
        GW-->>User: 503 Service Unavailable (tồn kho đã hoàn toàn vẹn)
    end
```

### Bảng ánh xạ Đầu vào → Biến đổi → Đầu ra (đúng Lưu ý số 4 trong PDF đề thi)

| Thành phần (Công nghệ) | Đầu vào cụ thể (Khái niệm) | Biến đổi thực hiện | Đầu ra cụ thể (Khái niệm) |
| :--- | :--- | :--- | :--- |
| **API Gateway** (`Express`, `jsonwebtoken`, `ioredis`) | `POST /api/orders`, `Bearer <JWT>`, `{"product_id":"P001","qty":2}` (*HTTP Request & Credentials*) | Verify chữ ký JWT, tăng bộ đếm Rate Limit trên Redis, khởi tạo OTel `trace_id`. | Request nội bộ gắn danh tính (`x-user-id=USR-001`, `x-user-email`) & `traceparent`. |
| **Product Service** (`Express`, `pg`, `ioredis`) | `product_id="P001"`, `qty=2` (*Stock Reservation Command*) | Trừ kho nguyên tử SQL (`20 → 18`), xóa key `product:P001` trên Redis. | `{reserved: true, price: 1200000, stock: 18}` (*Reserved Inventory*). |
| **Order Service** (`Express`, `opossum`, `pg`, `amqplib`) | Product info + `qty=2` (*Order Command*) | Tính tổng `2,400,000`, gọi Payment qua `opossum`, ghi ACID (`orders + order_items + outbox_events`), publish RabbitMQ (hoặc Saga `/release` nếu lỗi). | `201 Created` (`ORD-B0499E`, `CONFIRMED`) + Event `OrderConfirmed` (hoặc `503` + `CANCELLED` + hoàn kho). |
| **Payment Service** (`Express`, `pg`) | `{order_id:"ORD-B0499E", amount:2400000}`, `Idempotency-Key` (*Payment Charge*) | Kiểm tra khóa idempotency chống trừ trùng, ghi giao dịch `PAID` vào `payment_db`. | `{payment_id:"PAY-C61523", status:"PAID"}` (*Payment Receipt*). |
| **Notification Service** (`amqplib`, `nodemailer`) | Event `OrderConfirmed` + header `traceparent` (*Domain Event*) | Extract trace context, lọc trùng `event_id`, dựng nội dung email & gửi qua Gmail SMTP / Mailpit. | Email xác nhận gửi thành công (`status: SENT`) tới hộp thư khách hàng. |

- **Lệnh & Checklist bản in Câu 2:** Chạy `bash scripts/02_test_usecase_order.sh`. Nộp kèm ảnh chụp **Tab 1** (đặt hàng thành công `HTTP 201`), **Tab 2** (danh sách đơn hàng + hộp thư Async), và **ảnh chụp email thật trong hộp thư Gmail** (hoặc Mailpit `:8025` / RabbitMQ UI `:15672`).

---

# CÂU 3 — Microservices: Góc nhìn bảo mật & Góc nhìn mở rộng

> **Đề bài (`BoCauHoiOnTap.txt`):** *Vẽ sơ đồ góc nhìn bảo mật và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt bảo mật cho từng thành phần của kiến trúc Microservices trong bài thực hành. Vẽ sơ đồ góc nhìn mở rộng và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt việc mở rộng từng thành phần của kiến trúc Microservices trong bài thực hành. (Sinh viên nộp kèm bản in một số giao diện liên quan đến bảo mật, và bản in một số câu lệnh cần thiết để thiết lập việc mở rộng và thực hiện việc mở rộng hệ thống.)*

> **Định vị Slide 02 & 05 (Rozanski & Woods):** Bảo mật và Mở rộng là **2 trong 4 Core Perspectives** cắt ngang qua nhiều View (*Functional, Information, Concurrency, Deployment, Operational*).

## 3.1. Góc nhìn bảo mật (Security View — Security Perspective, Slide 02 & 05)

### Ánh xạ 6 thuộc tính bảo mật (Slide 02) vào ShopMini
- **Confidentiality:** Băm mật khẩu bằng **`bcryptjs`** (salt 8 vòng), tách bí mật (`JWT_SECRET`, Gmail App Password) vào `.env` (gitignored), cách ly dữ liệu thông báo theo `x-user-email` trong `notification-service`. *(Production bổ sung TLS 1.3 & AES-256 at rest).*
- **Integrity:** Ký & xác thực chữ ký **JWT (`jsonwebtoken`)**, chống SQL Injection bằng parameterized queries (`$1, $2` trong `pg`), ép public `POST /auth/register` luôn gán `role = 'CUSTOMER'` chống leo thang quyền.
- **Availability:** Chống spam/DoS cơ bản bằng **Redis Rate Limiting (`429`)** tại `api-gateway`.
- **Authentication:** Xác thực bằng Bearer JWT (`401 Unauthorized` nếu thiếu/sai/hết hạn).
- **Authorization:** Kiểm soát phân quyền **RBAC** (`requireRole('ADMIN')` → trả `403 Forbidden` cho `CUSTOMER`).
- **Nonrepudiation:** Ghi Structured JSON Audit Logs kèm `ts`, `user`, `trace_id`, lưu `payment_id`/`idempotency_key` trong `payment_db` và `orders` trong `order_db`.

### Sơ đồ góc nhìn bảo mật (ghi rõ phần ĐÃ CÀI trong lab vs. MỞ RỘNG production)

```mermaid
flowchart TB
    USER["Client / Attacker"]

    subgraph L1["Lớp 1: Biên mạng — Detect & Limit Exposure"]
        NGINX["Nginx Edge (:8080)<br/>[Lab: HTTP Reverse Proxy, ẩn port nội bộ]<br/>[Prod bổ sung: Cloudflare WAF + TLS 1.3 Cert-Manager]"]
    end

    subgraph L2["Lớp 2: Xác thực, Phân quyền & Chống DoS — Authenticate / Authorize / React"]
        GW["API Gateway (Express)<br/>- Redis Rate Limiter (ioredis -> 429 Too Many Requests)<br/>- JWT Verify (jsonwebtoken -> 401 Unauthorized)<br/>- RBAC requireRole('ADMIN') (-> 403 Forbidden)"]
        AUTH["Auth Service (Express + auth-db)<br/>- bcryptjs Password Hashing<br/>- Public register ép role='CUSTOMER'<br/>- Ký phát hành JWT (exp=2h)"]
    end

    subgraph L3["Lớp 3: Cô lập Dịch vụ & Dữ liệu — Separate Entities & Limit Access"]
        SVCS["Product / Order / Payment / Notification / Coupon<br/>- Parameterized SQL ($1,$2 chống SQLi)<br/>- Notification lọc theo x-user-email (Data Isolation)<br/>- Idempotency-Key (chống replay payment)<br/>[Prod bổ sung: K8s NetworkPolicy + Istio mTLS]"]
        DBS[("5 Container PostgreSQL Độc Lập<br/>auth-db | product-db | order-db | payment-db | coupon-db<br/>5 User + 5 Password + 5 Volume tách biệt")]
        RMQ["RabbitMQ (User/Pass Auth: shopmini)"]
    end

    subgraph L4["Lớp 4: Quản lý Bí mật & Chuỗi cung ứng (Supply Chain)"]
        ENV[".env cục bộ (.gitignore chặn commit)<br/>[Prod bổ sung: HashiCorp Vault / K8s Secrets]"]
        SCAN["Security Scan trong CI & Lab<br/>- Trivy (aquasec/trivy:0.57.1) quét CVE CRITICAL<br/>- [Bổ sung Slide 02: OWASP ZAP / Acunetix]"]
    end

    USER --> NGINX --> GW
    GW -- "Verify / Login" --> AUTH --> DBS
    GW -- "x-user-id / role / email" --> SVCS
    SVCS --> DBS & RMQ
    ENV -. "Defer Binding Secrets" .-> GW & AUTH & SVCS
    SCAN -. "Chặn image có CVE CRITICAL" .-> SVCS
```

---

## 3.2. Góc nhìn mở rộng (Scalability View — Performance & Scalability Perspective, Slide 02, 04, 05)

- **Nguyên lý cốt lõi (Slide 02 & 04):**
  - *Performance Tactics:* **Manage Resources** → *Multiple copies of computations* (nhân bản container **stateless** thành **Load-Balanced Cluster**), *Multiple copies of data* (**Redis Cache-Aside**), *Introduce concurrency* (**RabbitMQ** tách xử lý nền), *Increase resources* (**Kubernetes HPA**).
  - Vì `product-service` và `api-gateway` hoàn toàn **stateless** (không giữ session/cache trong RAM cục bộ mà đẩy ra **Redis** dùng chung và JWT), có thể mở rộng ngang tức thì mà không gặp vấn đề *sticky session*.

### Sơ đồ góc nhìn mở rộng (ghi chú công cụ cài đặt thực tế & Production)

```mermaid
flowchart TB
    TRAFFIC["Lưu lượng truy cập tăng cao (VD: k6 200 VU / Flash Sale)"]

    NGINX["Nginx Edge (:8080)<br/>Docker DNS Resolver 127.0.0.11 (valid=2s)<br/>Phân phối Round-Robin"]

    subgraph ScaleGW["Mở rộng ngang Gateway (Stateless — JWT + Redis Rate Limit)"]
        GW1["api-gateway #1 (:3000)"]
        GW2["api-gateway #2 (:3000)<br/>(--scale api-gateway=2)"]
    end

    subgraph ScaleApp["Mở rộng ngang Dịch vụ Nóng (Load-Balanced Cluster)"]
        P1["product-service #1<br/>(X-Handled-By: host A)"]
        P2["product-service #2<br/>(X-Handled-By: host B)"]
        P3["product-service #3<br/>(X-Handled-By: host C)<br/>(Lab: --scale product-service=3)<br/>(Prod: k8s/product-hpa.yaml 2..10 pods, CPU > 60%)"]
        ORD["order-service (x1..N)"]
        NOTI["notification-service Workers<br/>(RabbitMQ Competing Consumers, prefetch=10)"]
    end

    subgraph SharedTier["Tầng Cache, Broker & Dữ Liệu Tách Rời"]
        REDIS[("Redis 7 (Shared Cache-Aside & Rate Limit)<br/>Giảm >90% tải đọc DB")]
        RMQ[["RabbitMQ Queue (Backpressure Buffer)<br/>Hấp thụ tải đỉnh đặt hàng"]]
        DBS[("5 Container PostgreSQL Độc Lập<br/>(Scale tài nguyên độc lập từng DB;<br/>Prod: Primary + Read Replicas + PgBouncer)")]
    end

    TRAFFIC --> NGINX --> GW1 & GW2
    GW1 & GW2 -- "Connection: close -> DNS Round-Robin" --> P1 & P2 & P3
    GW1 & GW2 --> ORD
    P1 & P2 & P3 --> REDIS & DBS
    ORD --> RMQ --> NOTI
    ORD --> DBS
```

### Bản in câu lệnh thiết lập và thực hiện mở rộng hệ thống (Câu 3)
```bash
# 1. Thực hiện mở rộng ngang trên Docker Compose (Lab thực tế)
cd demos/Microservices
docker compose up -d --scale product-service=3 --no-recreate
docker compose ps product-service

# 2. Chứng minh Round-Robin qua 3 container hostname khác nhau (X-Handled-By) + test 401/429
bash scripts/03_test_scale_and_security.sh

# 3. Thiết lập mở rộng tự động trên Kubernetes (File mẫu k8s/product-hpa.yaml)
kubectl -n shopmini apply -f k8s/product-hpa.yaml
# Hoặc bằng lệnh trực tiếp:
kubectl -n shopmini autoscale deployment product-service --cpu-percent=60 --min=2 --max=10
kubectl -n shopmini get hpa -w
```
- **Checklist bản in Câu 3:** (1) Ảnh chụp giao diện **Tab 3 (`http://localhost:8080`)** — đăng nhập JWT, kết quả test `401`, `403`, `429`, và 6 request hiện 3 container hostname khác nhau; (2) Bản in file `k8s/product-hpa.yaml` + câu lệnh & output từ `scripts/03_test_scale_and_security.sh`.

---

# CÂU 4 — Microservices: Góc nhìn giám sát (Observability — Logging, Tracing, Metrics)

> **Đề bài (`BoCauHoiOnTap.txt`):** *Vẽ sơ đồ góc nhìn giám sát (observability) (logging và tracing) và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của kiến trúc Microservices trong bài thực hành. (Sinh viên nộp kèm bản in một số câu lệnh cần thiết để xem kết quả giám sát, bản in kết quả thu được từ câu lệnh, và bản in giao diện xem báo cáo trực quan dạng biểu đồ.)*

> **Định vị Slide 02, 03, 05:** Thuộc **Operational Viewpoint** (*Operational Monitoring and Control, Performance Monitoring, Alerting*) + **Development Viewpoint** (*Instrumentation*) + **Aspects Style** (crosscutting concern); hiện thực Availability Tactic **Detect Faults: Monitor** để giảm tối đa **MTTR**.

## 4.1. Sơ đồ góc nhìn giám sát (Observability View — Logging, Tracing & Metrics)

```mermaid
flowchart TB
    subgraph Instrumented["7 Express Services (Nạp services/shared/tracing.js & observability.js)"]
        GW["api-gateway<br/>(Khởi tạo trace_id, trả X-Trace-Id)"]
        AUTH["auth-service"]
        PROD["product-service"]
        ORD["order-service<br/>(Inject W3C traceparent vào HTTP & RabbitMQ)"]
        PAY["payment-service"]
        NOTI["notification-service<br/>(Extract traceparent từ RabbitMQ header)"]
        COUP["coupon-service"]
    end

    subgraph Pipeline["Tầng Thu Thập (Telemetry Collectors)"]
        PROMTAIL["Promtail 3.1.1<br/>(Đọc Docker socket /var/run/docker.sock<br/>Gắn nhãn service từ Docker Compose)"]
        PROM["Prometheus v2.54.1 (:9090)<br/>(HTTP Scrape /metrics mỗi 5s<br/>RED: http_requests_total, duration_seconds)"]
    end

    subgraph Storage["Tầng Lưu Trữ Chuyên Biệt"]
        JAEGER[("Jaeger All-in-One 1.60<br/>OTLP HTTP :4318 | UI :16686<br/>(Distributed Traces & Span Waterfall)")]
        LOKI[("Grafana Loki 3.1.1 (:3100)<br/>(Structured JSON Logs có trace_id, span_id)")]
        TSDB[("Prometheus TSDB<br/>(Time-Series Metrics)")]
    end

    subgraph Visual["Tầng Trực Quan Hóa Hợp Nhất (Auto-Provisioned)"]
        GRAF["Grafana 11.2.0 (:3000/d/shopmini-overview)<br/>5 Panels: RPS, Latency p95, Status Breakdown,<br/>Error Rate 4xx/5xx, Loki Logs (derivedFields -> click TraceID mở Jaeger)"]
    end

    GW & AUTH & PROD & ORD & PAY & NOTI & COUP -- "OTLP HTTP/4318 (BatchSpanProcessor 5s)" --> JAEGER
    GW & AUTH & PROD & ORD & PAY & NOTI & COUP -. "stdout JSON logs (trace_id, span_id)" .-> PROMTAIL -- "Push :3100" --> LOKI
    PROM -- "Scrape /metrics" --> GW & AUTH & PROD & ORD & PAY & NOTI & COUP
    PROM --> TSDB

    JAEGER & LOKI & TSDB --> GRAF
```

### Giải thích cơ chế phối hợp 3 trụ cột trong bài thực hành (HOW & WHY)
1. **Tracing (`services/shared/tracing.js` + `tracedFetch` + RabbitMQ headers):** Mọi service khởi động bằng `node --require ./shared/tracing.js src/index.js` (OpenTelemetry `NodeSDK`). Khi gọi HTTP liên dịch vụ hoặc publish RabbitMQ, `propagation.inject()` nhúng header `traceparent`, và phía `notification-service` dùng `propagation.extract()` nối tiếp cùng **`trace_id`** → 1 đơn hàng hiện trọn **26 spans xuyên 5 services** trên Jaeger!
2. **Logging (`services/shared/observability.js` + Promtail + Loki):** `logger.info/warn/error` tự đọc `trace.getActiveSpan()` để in JSON 1 dòng chứa sẵn `ts, level, service, host, trace_id, span_id, msg`. Promtail gom tự động vào Loki.
3. **Metrics (`prom-client` + Prometheus + Grafana):** Middleware đo counter `http_requests_total` và histogram `http_request_duration_seconds` xuất tại `/metrics`. Grafana cấu hình `derivedFields` giúp click trực tiếp vào `trace_id` trong log để mở biểu đồ Waterfall của Jaeger (*Metrics báo lỗi tăng → Jaeger chỉ service lỗi → Loki giải thích dòng log lỗi*).

### Bản in câu lệnh & kết quả mẫu cho Câu 4
```bash
# Chạy trọn kịch bản tự động: đặt 1 đơn -> đợi 6s OTel flush -> lọc JSON logs -> xem /metrics -> hỏi Jaeger API
cd demos/Microservices
bash scripts/04_inspect_observability.sh

# Các câu lệnh rời (để trình bày khi vấn đáp):
# 1. Lọc Structured JSON logs xuyên 5 service theo trace_id
docker compose logs --no-log-prefix --tail=200 | grep "<TRACE_ID>"

# 2. Xem Prometheus /metrics của order-service
docker compose exec -T order-service wget -qO- http://localhost:3003/metrics | grep -E "^http_requests_total"

# 3. Truy vấn Jaeger API kiểm tra số spans và các service tham gia trace
curl -s "http://localhost:16686/api/traces/<TRACE_ID>"
```
- **Ví dụ output thật đã thu được từ bài thực hành:**
  - Jaeger API: `Spans: 26 | Services: ['api-gateway', 'product-service', 'order-service', 'payment-service', 'notification-service']`
  - JSON Logs cùng `trace_id`: `api-gateway` (*Routing POST /api/orders*) → `product-service` (*Stock reserved*) → `payment-service` (*Payment charged*) → `order-service` (*Published order.confirmed*) → `notification-service` (*Notification processed, status: SENT*).
- **Checklist bản in Câu 4:** (1) Câu lệnh giám sát; (2) Kết quả thu được từ câu lệnh (`04_inspect_observability.sh`); (3) Ảnh chụp biểu đồ trực quan **Grafana Dashboard** (`http://localhost:3000/d/shopmini-overview`) và **Jaeger Waterfall Trace** (`http://localhost:16686/trace/<trace_id>`).

---

# CÂU 5 — Microservices: Góc nhìn phát triển, Lưu trữ & Thêm/Sửa thành phần

> **Đề bài (`BoCauHoiOnTap.txt`):** *Vẽ sơ đồ góc nhìn phát triển và ghi chú trên sơ đồ mục đích của từng thư mục của kiến trúc Microservices trong bài thực hành. Vẽ sơ đồ lưu trữ và ghi chú trên sơ đồ mục đích của từng thực thể của kiến trúc Microservices trong bài thực hành. Cho ví dụ cụ thể và giải thích từng bước cách thêm và kiểm thử một thành phần mới vào hệ thống, cách thay đổi một thành phần đã có của hệ thống. (Sinh viên nộp kèm bản in cấu trúc thư mục mã nguồn của hệ thống, bản in một số câu lệnh cần thiết để cài đặt và kiểm thử một thành phần mới vào hệ thống, và bản in một số câu lệnh đã dùng để thay đổi một thành phần đã có của hệ thống.)*

## 5.1. Sơ đồ góc nhìn phát triển (Development View — Module Decomposition & Layered Style, Slide 01, 03, 04, 05)

> **Định vị Slide 01 & 04:** Tổ chức theo **Screaming Architecture** (nhìn thư mục thấy rõ miền nghiệp vụ `auth`, `product`, `order`, `payment`, `notification`, `coupon`) và **Layered Style** bên trong từng service (`src/index.js` API → `src/domain/` Business thuần độc lập DB → `src/repositories/` Data Access + `tests/`).

```mermaid
flowchart TB
    ROOT["demos/Microservices/ (Root Project)"]
    ROOT --> CON["contracts/<br/>Hợp đồng OpenAPI (order-openapi.yaml, coupon-openapi.yaml)"]
    ROOT --> GW_DIR["gateway/<br/>Cấu hình Nginx Reverse Proxy & DNS LB (nginx.conf)"]
    ROOT --> FE_DIR["frontend/<br/>Web UI 4 tab phục vụ demo Câu 1-5 (index.html)"]
    ROOT --> SVC["services/<br/>Mã nguồn 7 Microservices độc lập + thư viện shared"]
    ROOT --> INF["infra/<br/>5 file init-*-db.sql, Prometheus, Loki, Promtail, Grafana provisioning"]
    ROOT --> K8S["k8s/<br/>Manifest Kubernetes HPA mẫu (product-hpa.yaml)"]
    ROOT --> SCR["scripts/<br/>6 script tự động test & lấy bản in cho Câu 1-5 (k6, Trivy, chaos, scale...)"]
    ROOT --> CI[".github/workflows/<br/>microservices-ci.yml (CI path-filter độc lập từng service)"]

    SVC --> SH["shared/<br/>tracing.js (OTel) & observability.js (JSON log, prom-client, tracedFetch)"]
    SVC --> AG["api-gateway/<br/>src/index.js (JWT, RBAC, Redis Rate Limit), Dockerfile"]
    SVC --> AU["auth-service/<br/>src/{domain, repositories, index.js}, Dockerfile"]
    SVC --> PR["product-service/<br/>src/{repositories, index.js}, Dockerfile"]
    SVC --> OR["order-service/<br/>src/{domain, repositories, index.js}, tests/order.test.js, Dockerfile"]
    SVC --> PA["payment-service/<br/>src/index.js, Dockerfile"]
    SVC --> NO["notification-service/<br/>src/index.js (RabbitMQ + Nodemailer), Dockerfile"]
    SVC --> CO["coupon-service/ (Mới - Câu 5)<br/>src/{domain, index.js}, tests/coupon.test.js, Dockerfile"]
```

---

## 5.2. Sơ đồ lưu trữ (Storage View — Information Viewpoint / Data Model View, Slide 03 & 05)

> **Tiến trình Data Model (Slide 03):** (1) **Conceptual:** 5 miền dữ liệu sở hữu riêng biệt (*Information Ownership*); (2) **Logical:** Chuẩn hóa thực thể, khóa chính, khóa ngoại chỉ tồn tại trong cùng 1 DB (tham chiếu chéo DB bằng mã định danh logic, không JOIN chéo DB); (3) **Physical (ER dưới đây):** 5 container PostgreSQL 16 (`init-*-db.sql`) + kiểu dữ liệu thật (`VARCHAR`, `BIGINT`, `JSONB`, `TIMESTAMPTZ`, `UNIQUE`) + Redis Cache.

```mermaid
erDiagram
    %% Container 1: auth-db (auth_db)
    USERS {
        varchar user_id PK "Mã người dùng (VD: USR-001)"
        varchar email UK "Email đăng nhập duy nhất"
        varchar password_hash "Mật khẩu băm bcryptjs"
        varchar role "Vai trò RBAC: CUSTOMER | ADMIN"
        timestamptz created_at "Thời điểm tạo"
    }

    %% Container 2: product-db (product_db) + Redis key product:{id}
    PRODUCTS {
        varchar product_id PK "Mã sản phẩm (VD: P001)"
        varchar name "Tên sản phẩm"
        bigint price "Đơn giá (VND, >= 0)"
        int stock "Số lượng tồn kho hiện tại (>= 0)"
        timestamptz updated_at "Thời điểm cập nhật gần nhất"
    }

    %% Container 3: order-db (order_db)
    ORDERS {
        varchar order_id PK "Mã đơn hàng (VD: ORD-61B8CC)"
        varchar user_id "Tham chiếu logic tới auth_db.users"
        varchar user_email "Email nhận thông báo"
        varchar status "CONFIRMED | CANCELLED"
        bigint subtotal "Tạm tính trước giảm giá"
        varchar coupon_code "Mã giảm giá (nullable - Câu 5)"
        bigint discount_amount "Số tiền được giảm (default 0)"
        bigint total_amount "Tổng tiền thanh toán cuối"
        varchar payment_id "Tham chiếu logic tới payment_db"
        timestamptz created_at "Thời điểm đặt"
    }
    ORDER_ITEMS {
        serial item_id PK "Khóa chính dòng chi tiết"
        varchar order_id FK "Thuộc đơn hàng nào"
        varchar product_id "Tham chiếu logic tới product_db"
        varchar product_name "Snapshot tên sản phẩm lúc mua"
        int qty "Số lượng đặt (> 0)"
        bigint unit_price "Snapshot đơn giá lúc mua"
    }
    OUTBOX_EVENTS {
        varchar event_id PK "Mã sự kiện duy nhất (EVT-...)"
        varchar topic "Routing key (order.confirmed)"
        jsonb payload "Nội dung JSON sự kiện"
        boolean published "Trạng thái đã đẩy lên RabbitMQ"
        timestamptz created_at "Thời điểm ghi outbox"
    }

    %% Container 4: payment-db (payment_db)
    PAYMENTS {
        varchar payment_id PK "Mã giao dịch (VD: PAY-FD4FEB)"
        varchar order_id "Tham chiếu logic tới order_db"
        varchar idempotency_key UK "Khóa chống trừ tiền 2 lần"
        bigint amount "Số tiền đã thu (VND)"
        varchar status "PAID"
        timestamptz created_at "Thời điểm thanh toán"
    }

    %% Container 5: coupon-db (coupon_db - profile: coupon, Câu 5)
    COUPONS {
        varchar code PK "Mã giảm giá (GIAM10, GIAM50K)"
        varchar discount_type "PERCENT | FIXED"
        bigint discount_value "Giá trị giảm (> 0)"
        bigint min_order_total "Đơn tối thiểu áp dụng"
        boolean active "Trạng thái kích hoạt"
    }

    ORDERS ||--o{ ORDER_ITEMS : "chứa"
    ORDERS ||--o{ OUTBOX_EVENTS : "sinh sự kiện"
```

### Mục đích từng thực thể
- **`USERS` (`auth-db`):** Lưu định danh, mật khẩu băm và quyền RBAC phục vụ xác thực/phân quyền.
- **`PRODUCTS` (`product-db`) + Redis `product:{id}`:** Lưu nguồn chân lý giá & tồn kho; Redis cache TTL 60s tối ưu đọc.
- **`ORDERS`, `ORDER_ITEMS`, `OUTBOX_EVENTS` (`order-db`):** Lưu trạng thái đơn, **snapshot tên/giá lúc mua** (tránh thay đổi giá sau này làm sai hóa đơn cũ), cột `coupon_code`/`discount_amount` và bảng Outbox chống mất sự kiện khi gửi RabbitMQ.
- **`PAYMENTS` (`payment-db`):** Lưu vết thanh toán tài chính kèm `idempotency_key UNIQUE` chống thu tiền trùng khi retry.
- **`COUPONS` (`coupon-db`):** Lưu quy tắc mã giảm giá độc lập cho `coupon-service`.

---

## 5.3. Ví dụ cụ thể & từng bước thêm thành phần mới (`coupon-service` + `coupon-db`)

*Minh họa **Evolution Perspective** (Slide 05) & **Modifiability Tactics** (*Reduce Coupling, Plug-in Architecture*, Slide 02):*

1. **Bước 1 — Thiết kế hợp đồng API trước (*API-First*):** Tạo `contracts/coupon-openapi.yaml` quy định `POST /api/coupons/validate` nhận `{code, order_total}` trả `{valid, code, discount_amount, final_total}`.
2. **Bước 2 — Tạo DB độc lập & mã nguồn Layered:** Tạo `infra/postgres/init-coupon-db.sql` (seed `GIAM10` giảm 10% đơn `>= 500k`, `GIAM50K`), tạo `services/coupon-service/` gồm `src/domain/couponDomain.js` (hàm thuần), `src/index.js`, `tests/coupon.test.js`, `package.json`, `Dockerfile`.
3. **Bước 3 — Kiểm thử đơn vị độc lập (*Testability*):** Chạy `node --test tests/*.test.js` (3 test cases: áp `GIAM10` đúng `2,400,000 → 2,160,000`, từ chối đơn `< 500,000`, từ chối mã không tồn tại — chạy không cần bật DB).
4. **Bước 4 — Khai báo hạ tầng & định tuyến:** Khai báo `coupon-db` và `coupon-service` trong `docker-compose.yml` dưới `profiles: ["coupon"]`, đăng ký route `/api/coupons/validate` trên `api-gateway` và scrape target trong `prometheus.yml`.
5. **Bước 5 — Triển khai độc lập & Smoke Test:** Chỉ chạy `docker compose --profile coupon up -d --build coupon-db coupon-service` (không khởi động lại `auth`, `product`, `payment`), sau đó gọi `POST /api/coupons/validate` qua API Gateway kiểm chứng.

---

## 5.4. Ví dụ cụ thể & từng bước thay đổi thành phần đã có (`order-service` v1.1.0)

*Bài toán:* Mở rộng `order-service` nhận thêm trường tùy chọn `coupon_code` trong `POST /api/orders` sao cho **tương thích ngược** (*Uses View change-impact analysis* — Slide 03).

1. **Bước 1 — Cập nhật hợp đồng tương thích ngược:** Trong `contracts/order-openapi.yaml`, bổ sung trường optional `coupon_code: { nullable: true }` (không xóa hay đổi tên trường cũ).
2. **Bước 2 — Migration schema an toàn (*Expand-and-Contract*):** Bổ sung 2 cột `coupon_code VARCHAR(32)` (nullable) và `discount_amount BIGINT NOT NULL DEFAULT 0` vào `order_db.orders` (kiểm chứng bằng `psql -c "\d orders"`).
3. **Bước 3 — Cập nhật logic kèm Resilience:** Cập nhật hàm thuần `orderDomain.calculateOrderTotals(unitPrice, qty, discountAmount)` và cập nhật `order-service/src/index.js` gọi `coupon-service` với timeout `1.5s` + **graceful degradation** (nếu `coupon-service` chưa bật thì đơn vẫn thành công không giảm giá).
4. **Bước 4 — Chạy Kiểm thử hồi quy (Regression Test):** Chạy `node --test tests/*.test.js` kiểm tra cả 3 case (không mã giảm giá, có mã giảm 10%, và chặn giảm vượt tổng tiền).
5. **Bước 5 — Triển khai cập nhật riêng `order-service` & Smoke Test:** Chạy `docker compose up -d --build --no-deps order-service` (chỉ rebuild đúng `order-service`), sau đó đặt đơn với `coupon_code: "GIAM10"` xác minh `subtotal = 2,400,000`, `discount_amount = 240,000`, `total_amount = 2,160,000`.

### Bản in câu lệnh cho Câu 5
```bash
# 1. In cây thư mục mã nguồn của hệ thống
cd demos/Microservices
find . -maxdepth 3 -not -path '*/node_modules*' -not -name '.env' | sort

# 2. Chạy toàn bộ quy trình kiểm thử, thêm mới coupon-service & cập nhật order-service
bash scripts/05_test_add_and_modify.sh
```
- **Checklist bản in Câu 5:** (1) Cây thư mục mã nguồn (`find` / `tree`); (2) Câu lệnh cài đặt & kiểm thử `coupon-service` (`node --test`, `docker compose --profile coupon up -d --build coupon-db coupon-service`, `curl /api/coupons/validate`); (3) Câu lệnh sửa & kiểm thử `order-service` (`node --test`, `docker compose up -d --build --no-deps order-service`, `psql -c "\d orders"`, `curl POST /api/orders` kèm `GIAM10`).

---

# Tóm tắt nhanh mẹo viết giấy A4 trong 10 phút cho cả 5 câu

| Câu | Từ khóa lý thuyết Slide bắt buộc nhắc | Sơ đồ cần vẽ trên A4 | Bản in cần rút trong 2 phút |
| :--- | :--- | :--- | :--- |
| **Câu 1** | ISO 25010, **6 phần QA Scenario**, Tactics (*Detect/Recover/Prevent, Cache, HPA*), `MTBF/(MTBF+MTTR)`, *Deployment Viewpoint / Allocation View* | Deployment View (Nginx + 6 Express + 5 PG + Redis + RMQ + Obs) | UI Tab 1 + lệnh/output `01_test_quality.mjs`, `01b_run_k6_trivy_chaos.sh`, `docker compose up/ps` |
| **Câu 2** | *Functional Viewpoint / C&C* (Ports, Roles), Sync REST (`opossum` + Saga) vs Async Pub-Sub (*Implicit Invocation* + Outbox), *Process/Concurrency View* | Logical View + Sequence Diagram `POST /api/orders` (2 nhánh Happy & Saga) | UI Tab 1 (201) + Tab 2 (Đơn & Hộp thư) + Email Gmail thật |
| **Câu 3** | **Security Perspective** (CIA + AuthN/AuthZ/Nonrepudiation), **Scalability Perspective** (Stateless *Load-Balanced Cluster*, DNS Round-Robin, HPA) | Security View (4 lớp) + Scalability View (`--scale product-service=3` + HPA) | UI Tab 3 (`401/403/429` + 3 hostnames) + `03_test_scale_and_security.sh` + `k8s/product-hpa.yaml` |
| **Câu 4** | **Operational Viewpoint**, *Detect Faults: Monitor* (giảm MTTR), 3 trụ cột (JSON Logs + OTel `traceparent` + RED Metrics) | Observability Pipeline (7 Services → Jaeger / Promtail→Loki / Prometheus → Grafana) | Lệnh + output `04_inspect_observability.sh` + ảnh **Grafana** & **Jaeger Waterfall** |
| **Câu 5** | **Development Viewpoint** (*Screaming + Layered*), **Information Viewpoint** (*Conceptual→Logical→Physical*, 5 DB độc lập), **Evolution Perspective** (*Expand-Contract*, tương thích ngược) | Development Tree Diagram + Storage ER Diagram (5 DB) | Cây thư mục + output `05_test_add_and_modify.sh` (`node --test`, `--profile coupon`, `--no-deps`, `\d orders`) |
