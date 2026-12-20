# Câu 5 — Microservices: Góc nhìn phát triển, Góc nhìn lưu trữ & Thêm/Sửa thành phần

> **Đề bài:** Vẽ sơ đồ góc nhìn phát triển và ghi chú trên sơ đồ mục đích của từng thư mục của kiến trúc Microservices trong bài thực hành. Vẽ sơ đồ lưu trữ và ghi chú trên sơ đồ mục đích của từng thực thể của kiến trúc Microservices trong bài thực hành. Cho ví dụ cụ thể và giải thích từng bước cách thêm và kiểm thử một thành phần mới vào hệ thống, cách thay đổi một thành phần đã có của hệ thống. *(Sinh viên nộp kèm bản in cấu trúc thư mục mã nguồn của hệ thống, bản in một số câu lệnh cần thiết để cài đặt và kiểm thử một thành phần mới vào hệ thống, và bản in một số câu lệnh đã dùng để thay đổi một thành phần đã có của hệ thống.)*

---

## 1. Sơ đồ góc nhìn phát triển (Development View) & Cấu trúc thư mục

Áp dụng mô hình **Monorepo** (hoặc polyrepo tương đương từng service) giúp dễ chia sẻ hợp đồng API (`contracts/`) và chuẩn hóa CI/CD:

```text
shopmini-microservices/
├── contracts/                     # Hợp đồng API dùng chung (OpenAPI .yaml, Protobuf .proto, Event JSON Schema)
├── gateway/                       # Cấu hình API Gateway (Kong declarative / Spring Cloud Gateway routes)
│   └── kong.yml
├── services/                      # Mỗi thư mục con là 1 Microservice độc lập (có Dockerfile & test riêng)
│   ├── auth-service/              # Xác thực JWT, quản lý user & role
│   ├── product-service/           # Danh mục sản phẩm, cache Redis, giữ/hoàn kho
│   │   ├── app/
│   │   │   ├── api/               # Controllers / Route handlers (REST endpoints)
│   │   │   ├── domain/            # Entities, business rules, value objects
│   │   │   ├── repositories/      # Data access (SQLAlchemy / JPA) + Redis client
│   │   │   └── main.py            # Entrypoint, OTel init, /health, /metrics
│   │   ├── migrations/            # Alembic / Flyway schema version control
│   │   ├── tests/                 # Unit tests & integration tests (pytest)
│   │   └── Dockerfile
│   ├── order-service/             # Điều phối tạo đơn, Saga compensation, publish event
│   ├── payment-service/           # Xử lý thanh toán idempotent
│   └── notification-service/      # Consumer lắng nghe RabbitMQ/Kafka gửi email
├── infra/                         # Docker Compose, Terraform, Prometheus/Grafana/Loki configs
│   ├── docker-compose.yml
│   └── observability/
├── k8s/                           # Kubernetes manifests (Deployments, Services, HPA, NetworkPolicy)
└── .github/workflows/             # Pipeline CI/CD tách theo path filter từng service
```

```mermaid
flowchart TB
    ROOT["shopmini-microservices/"]
    ROOT --> CON["contracts/<br/>OpenAPI, Protobuf, Event Schemas"]
    ROOT --> GW["gateway/<br/>Routing, JWT, Rate Limit config"]
    ROOT --> SVC["services/<br/>Các service độc lập"]
    ROOT --> INF["infra/<br/>docker-compose, Observability config"]
    ROOT --> K8S["k8s/<br/>Manifest triển khai & HPA"]
    ROOT --> CI[".github/workflows/<br/>CI/CD path-based per service"]

    SVC --> AUTH["auth-service/"]
    SVC --> PROD["product-service/<br/>(api / domain / repositories / migrations / tests)"]
    SVC --> ORD["order-service/"]
    SVC --> PAY["payment-service/"]
    SVC --> NOTI["notification-service/"]
```

---

## 2. Sơ đồ lưu trữ (Storage View — Database-per-Service)

Nguyên tắc vàng: **Không join bảng trực tiếp xuyên giữa các database của hai service khác nhau**; liên kết chỉ bằng mã định danh logic (`user_id`, `product_id`, `order_id`) qua API hoặc sự kiện.

```mermaid
erDiagram
    %% auth_db
    AUTH_USERS {
        uuid user_id PK "Khóa chính người dùng"
        varchar email UK "Email đăng nhập duy nhất"
        varchar password_hash "Băm Argon2/bcrypt"
        varchar role "Vai trò: CUSTOMER | ADMIN"
    }

    %% product_db
    PRODUCTS {
        varchar product_id PK "Mã sản phẩm (VD: P001)"
        varchar name "Tên hiển thị"
        bigint price "Đơn giá (VND)"
        int stock "Số lượng tồn kho hiện tại"
        timestamptz updated_at "Phục vụ đồng bộ cache"
    }

    %% order_db
    ORDERS {
        varchar order_id PK "Mã đơn (VD: ORD-0001)"
        uuid user_id "Tham chiếu logic tới auth_db"
        varchar status "PENDING|CONFIRMED|CANCELLED"
        bigint total_amount "Tổng tiền đơn hàng"
        timestamptz created_at "Thời điểm tạo"
    }
    ORDER_ITEMS {
        uuid item_id PK "Khóa chính dòng hàng"
        varchar order_id FK "Thuộc đơn hàng nào"
        varchar product_id "Tham chiếu logic tới product_db"
        int qty "Số lượng đặt"
        bigint unit_price "Snapshot giá lúc đặt"
    }
    OUTBOX_EVENTS {
        uuid event_id PK "Mã sự kiện (idempotent key)"
        varchar topic "VD: order.confirmed"
        jsonb payload "Nội dung JSON sự kiện"
        boolean published "Đã đẩy lên broker chưa"
    }

    %% payment_db
    PAYMENTS {
        varchar payment_id PK "Mã giao dịch (VD: PAY-38BBD6)"
        varchar order_id "Tham chiếu logic tới order_db"
        varchar idempotency_key UK "Chống trừ tiền trùng"
        bigint amount "Số tiền thanh toán"
        varchar status "PAID | FAILED | REFUNDED"
    }

    ORDERS ||--o{ ORDER_ITEMS : "chứa"
    ORDERS ||--o{ OUTBOX_EVENTS : "sinh sự kiện"
```

### Mục đích từng thực thể & nơi lưu trữ

| Database / Store | Thực thể | Mục đích |
| :--- | :--- | :--- |
| **`auth_db` (PostgreSQL)** | `AUTH_USERS` | Lưu thông tin định danh, mật khẩu băm và quyền truy cập (RBAC). |
| **`product_db` (PostgreSQL)** | `PRODUCTS` | Nguồn chân lý (source of truth) về giá và tồn kho. |
| **`order_db` (PostgreSQL)** | `ORDERS`, `ORDER_ITEMS`, `OUTBOX_EVENTS` | Lưu đơn hàng, **snapshot giá** tại thời điểm mua (tránh thay đổi giá sau này làm sai hóa đơn), và bảng **Outbox** đảm bảo không mất sự kiện khi gửi lên Kafka/RabbitMQ. |
| **`payment_db` (PostgreSQL)** | `PAYMENTS` | Lưu vết giao dịch tài chính và khóa `idempotency_key` chống thu tiền 2 lần. |
| **Redis (In-memory)** | Key `product:{id}` (TTL 60s) | Giảm tải đọc cho `product_db`. |
| **Notification Log** | `email_logs` (MongoDB/PG nhẹ) | Lưu lịch sử email đã gửi phục vụ audit & chống gửi lặp. |

---

## 3. Ví dụ cụ thể: Thêm & kiểm thử một thành phần mới (`coupon-service`)

**Bài toán:** Thêm dịch vụ **`coupon-service`** cho phép kiểm tra & áp dụng mã giảm giá (VD: `GIAM10` giảm 10%) trước khi tạo đơn hàng.

### Các bước thực hiện
1. **Bước 1 — Định nghĩa hợp đồng API trước (API-First):** Tạo `contracts/coupon-openapi.yaml` quy định endpoint `POST /api/coupons/validate` nhận `{code, order_total}` trả `{valid, discount_amount}`.
2. **Bước 2 — Khởi tạo thư mục & DB riêng:** Tạo `services/coupon-service/` theo cấu trúc chuẩn (`api/`, `domain/`, `repositories/`, `migrations/`, `tests/`, `Dockerfile`) và database `coupon_db` (bảng `coupons`).
3. **Bước 3 — Cài đặt nghiệp vụ & Observability:** Viết endpoint `/api/coupons/validate`, `/health`, `/metrics`, gắn OTel middleware nhận `traceparent` và JSON logging.
4. **Bước 4 — Kiểm thử độc lập (Unit + Integration + Contract Test):** Chạy `pytest` với mock DB/testcontainer để bảo đảm logic giảm giá đúng (hết hạn, vượt lượt dùng, đơn dưới tối thiểu).
5. **Bước 5 — Đăng ký vào Gateway & Hạ tầng:** Thêm `coupon-service` vào `infra/docker-compose.yml` (hoặc `k8s/services/coupon.yaml`) và thêm route `/api/coupons` vào `gateway/kong.yml`.
6. **Bước 6 — Triển khai & Smoke Test xuyên dịch vụ:** Khởi động container mới (không cần restart `product-service` hay `payment-service`), gọi thử qua API Gateway và xác nhận trace xuất hiện trên Jaeger.

### Bản in câu lệnh cài đặt & kiểm thử thành phần mới

```bash
# 1. Tạo khung thư mục chuẩn cho coupon-service
mkdir -p services/coupon-service/{app/{api,domain,repositories},migrations,tests}
touch services/coupon-service/{Dockerfile,requirements.txt,app/main.py,tests/test_coupon.py}

# 2. Chạy migration DB mới
alembic -c services/coupon-service/alembic.ini upgrade head

# 3. Chạy Unit & Integration test
pytest services/coupon-service/tests -v --cov=app

# 4. Build & khởi chạy riêng coupon-service (không ảnh hưởng các service khác)
docker compose -f infra/docker-compose.yml up -d --build coupon-service
docker compose -f infra/docker-compose.yml restart api-gateway

# 5. Smoke test qua API Gateway
curl -s -X POST http://localhost:8080/api/coupons/validate \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"code":"GIAM10","order_total":2400000}' | jq .
# Kỳ vọng: {"valid": true, "discount_amount": 240000, "final_total": 2160000}
```

---

## 4. Ví dụ cụ thể: Thay đổi một thành phần đã có (`order-service`)

**Bài toán:** Sửa `order-service` để nhận thêm trường tùy chọn `coupon_code` trong `POST /api/orders` (tương thích ngược — backward compatible với client cũ không gửi `coupon_code`).

### Các bước thực hiện
1. **Bước 1 — Tạo branch Git & cập nhật hợp đồng tương thích ngược:** Thêm trường optional `coupon_code?: string` trong `contracts/order-openapi.yaml` (không xóa/đổi tên trường cũ).
2. **Bước 2 — Migration schema DB an toàn (Expand-and-Contract):** Thêm 2 cột nullable/default vào `order_db.orders`: `coupon_code VARCHAR(32) NULL`, `discount_amount BIGINT NOT NULL DEFAULT 0`.
3. **Bước 3 — Sửa logic & bọc resilience:** Trong `OrderService.create_order()`, nếu có `coupon_code` thì gọi `coupon-service` qua **Circuit Breaker + Timeout 1.5s**; nếu lỗi tạm thời thì trả lỗi rõ ràng hoặc fallback theo chính sách nghiệp vụ.
4. **Bước 4 — Chạy Regression Test:** Đảm bảo cả kịch bản cũ (không `coupon_code`) lẫn kịch bản mới (có `coupon_code`) đều PASS.
5. **Bước 5 — Rolling Update & Giám sát:** Tag phiên bản mới (`order-service:1.1.0`), cập nhật **chỉ riêng `order-service`**, theo dõi Grafana (tỉ lệ lỗi 5xx, latency p95) trong 10 phút; nếu bất thường thì **rollback** về `1.0.0`.

### Bản in câu lệnh thay đổi & cập nhật `order-service`

```bash
# 1. Tạo nhánh tính năng & xem thay đổi
git checkout -b feat/order-apply-coupon
git diff services/order-service/

# 2. Chạy migration DB an toàn (thêm cột coupon_code, discount_amount)
alembic -c services/order-service/alembic.ini revision -m "add coupon columns to orders"
alembic -c services/order-service/alembic.ini upgrade head

# 3. Chạy kiểm thử hồi quy (regression test)
pytest services/order-service/tests -v

# 4. Build image mới & Rolling Update không gián đoạn (zero downtime)
docker build -t ghcr.io/shopmini/order-service:1.1.0 ./services/order-service
docker push ghcr.io/shopmini/order-service:1.1.0
kubectl -n shopmini set image deployment/order-service order-service=ghcr.io/shopmini/order-service:1.1.0
kubectl -n shopmini rollout status deployment/order-service

# 5. Nếu có lỗi production -> Rollback ngay lập tức
kubectl -n shopmini rollout undo deployment/order-service
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Development View:** `contracts/` (OpenAPI/Protobuf), `gateway/`, `services/<name>/` (`api/`, `domain/`, `repositories/`, `migrations/`, `tests/`, `Dockerfile`), `infra/`, `k8s/`, `.github/workflows/`.
2. **Storage View (Database-per-Service):** `auth_db` (`AUTH_USERS`), `product_db` (`PRODUCTS` + Redis cache), `order_db` (`ORDERS`, `ORDER_ITEMS`, `OUTBOX_EVENTS`), `payment_db` (`PAYMENTS` có `idempotency_key`). Không join chéo DB.
3. **Thêm mới (`coupon-service`):** Contract trước → tạo khung thư mục & DB riêng → cài logic + OTel → `pytest` → đăng ký Docker Compose/Gateway → smoke test `POST /api/coupons/validate`.
4. **Sửa cũ (`order-service` thêm `coupon_code`):** Nhánh Git + field optional → migration *Expand-and-Contract* → gọi `coupon-service` qua Circuit Breaker → regression test → build `v1.1.0` & `kubectl set image` (lỗi thì `rollout undo`).

## Checklist tài liệu in cần nộp kèm (Câu 5)
- [ ] Bản in cây thư mục mã nguồn dự án (`tree -L 3`).
- [ ] Bản in câu lệnh tạo, migrate, test và smoke test thành phần mới (`coupon-service`).
- [ ] Bản in câu lệnh diff, migrate, test và rolling update/rollback thành phần cũ (`order-service`).
