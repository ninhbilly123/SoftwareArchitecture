# Câu 5 — Microservices: Góc nhìn phát triển, Lưu trữ & Thêm/Sửa thành phần *(Bản bám sát 5 Slide)*

> **Đề bài:** Vẽ sơ đồ góc nhìn phát triển và ghi chú trên sơ đồ mục đích của từng thư mục của kiến trúc Microservices trong bài thực hành. Vẽ sơ đồ lưu trữ và ghi chú trên sơ đồ mục đích của từng thực thể của kiến trúc Microservices trong bài thực hành. Cho ví dụ cụ thể và giải thích từng bước cách thêm và kiểm thử một thành phần mới vào hệ thống, cách thay đổi một thành phần đã có của hệ thống. *(Sinh viên nộp kèm bản in cấu trúc thư mục mã nguồn của hệ thống, bản in một số câu lệnh cần thiết để cài đặt và kiểm thử một thành phần mới vào hệ thống, và bản in một số câu lệnh đã dùng để thay đổi một thành phần đã có của hệ thống.)*

**Định vị lý thuyết theo 5 Slide:**
- **Góc nhìn phát triển (Slide 01, 03, 05):** *Development View* (4+1) / *Development Viewpoint* (Rozanski & Woods — concerns: *Module Organization, Common Processing, Standardization of Design/Testing, Codeline Organization*) / *Module View — Decomposition & Layered Style* (Slide 03, 04) / *UML Package Diagram*. Tổ chức theo tinh thần **Clean / Screaming Architecture** (Slide 01: nhìn thư mục là thấy rõ miền nghiệp vụ `product`, `order`, `payment`; độc lập UI/DB/Framework).
- **Góc nhìn lưu trữ (Slide 03, 05):** *Information Viewpoint* (Rozanski & Woods — concerns: *Information Structure, Ownership, Consistency, Storage Models*) / *Data Model View* đi từ **Conceptual → Logical → Physical Data Model** (Slide 03).
- **Thêm/Sửa thành phần (Slide 02, 05):** Minh họa trực tiếp **Evolution Perspective** (Slide 05) và **Modifiability Tactics** (*Reduce Size, Increase Cohesion, Reduce Coupling, Defer Binding* — Slide 02).

---

## 1. Sơ đồ góc nhìn phát triển (Development Viewpoint / Module Decomposition & Layered Style)

Bên ngoài tách theo **Bounded Context** (*Screaming Architecture*), bên trong mỗi service áp dụng **Layered Style (3 tầng: Presentation/API → Business/Domain → Data/Repositories — Slide 04)** để dễ test độc lập luật nghiệp vụ:

```text
shopmini-microservices/
├── contracts/                     # Hợp đồng giao tiếp chung (OpenAPI .yaml, Protobuf .proto, Event JSON Schema)
├── gateway/                       # Cấu hình API Gateway (Kong declarative / Spring Cloud Gateway routes)
│   └── kong.yml
├── services/                      # Mỗi thư mục là 1 Microservice độc lập (1 đơn vị build & deploy riêng)
│   ├── auth-service/              # Xác thực JWT, quản lý user & RBAC
│   ├── product-service/           # Danh mục sản phẩm, cache Redis, giữ/hoàn kho
│   │   ├── app/
│   │   │   ├── api/               # [Presentation/Interface Layer] Controllers / REST routes
│   │   │   ├── domain/            # [Business Layer] Entities, business rules (độc lập DB/Framework)
│   │   │   ├── repositories/      # [Data Layer] Data access (ORM/SQL) + Redis gateway
│   │   │   └── main.py            # Entrypoint, Dependency Injection (Defer Binding), OTel/health/metrics
│   │   ├── migrations/            # Quản lý phiên bản schema DB (Alembic / Flyway)
│   │   ├── tests/                 # Chuẩn hóa kiểm thử: Unit tests (domain) & Integration tests
│   │   └── Dockerfile             # Đóng gói artifact triển khai độc lập
│   ├── order-service/             # Điều phối tạo đơn, Saga compensation, Outbox event
│   ├── payment-service/           # Xử lý thanh toán idempotent
│   └── notification-service/      # Consumer bất đồng bộ gửi email
├── infra/                         # Docker Compose, cấu hình Observability (Prometheus, Loki, Jaeger)
├── k8s/                           # Kubernetes manifests (Deployments, Services, HPA, NetworkPolicy)
└── .github/workflows/             # CI/CD theo path filter — chỉ build/deploy service bị thay đổi
```

```mermaid
flowchart TB
    ROOT["shopmini-microservices/ (Package / Module Decomposition View)"]
    ROOT --> CON["contracts/<br/>OpenAPI, Protobuf, Event Schemas<br/>(Common Processing & Interface Contract)"]
    ROOT --> GW["gateway/<br/>Routing, JWT, Rate Limit"]
    ROOT --> SVC["services/<br/>Screaming Architecture theo nghiệp vụ"]
    ROOT --> INF["infra/<br/>docker-compose, Observability"]
    ROOT --> K8S["k8s/<br/>Manifests & HPA"]
    ROOT --> CI[".github/workflows/<br/>CI/CD độc lập từng service"]

    SVC --> AUTH["auth-service/"]
    SVC --> PROD["product-service/<br/>Layered: api -> domain -> repositories<br/>+ migrations + tests + Dockerfile"]
    SVC --> ORD["order-service/"]
    SVC --> PAY["payment-service/"]
    SVC --> NOTI["notification-service/"]
```

---

## 2. Sơ đồ lưu trữ (Information Viewpoint — Data Model View)

> **Tiến trình Data Model theo Slide 03:**
> 1. **Conceptual:** 4 miền thông tin sở hữu độc lập (*User, Product, Order, Payment*).
> 2. **Logical:** Chuẩn hóa thực thể, khóa chính, khóa ngoại nội bộ (không FK chéo DB — *Information Ownership*, Slide 05).
> 3. **Physical (dưới đây):** Kiểu dữ liệu PostgreSQL cụ thể (`UUID`, `BIGINT`, `JSONB`, `TIMESTAMPTZ`), ràng buộc `UK` (`idempotency_key`), và lớp **Redis Cache** tối ưu đọc.

```mermaid
erDiagram
    %% auth_db (Owner: auth-service)
    AUTH_USERS {
        uuid user_id PK "Khóa chính người dùng"
        varchar email UK "Email đăng nhập duy nhất"
        varchar password_hash "Băm Argon2/bcrypt"
        varchar role "Vai trò: CUSTOMER | ADMIN"
    }

    %% product_db (Owner: product-service)
    PRODUCTS {
        varchar product_id PK "Mã sản phẩm (VD: P001)"
        varchar name "Tên hiển thị"
        bigint price "Đơn giá (VND)"
        int stock "Số lượng tồn kho hiện tại"
        timestamptz updated_at "Phục vụ invalidate cache"
    }

    %% order_db (Owner: order-service)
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
        bigint unit_price "Snapshot giá tại thời điểm mua"
    }
    OUTBOX_EVENTS {
        uuid event_id PK "Mã sự kiện (idempotent key)"
        varchar topic "VD: order.confirmed"
        jsonb payload "Nội dung JSON sự kiện"
        boolean published "Trạng thái đã đẩy lên broker"
    }

    %% payment_db (Owner: payment-service)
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

| Database (Physical Store) | Thực thể & Owner | Mục đích & Lý do thiết kế (Rationale) |
| :--- | :--- | :--- |
| **`auth_db` (PostgreSQL)** | `AUTH_USERS` (`auth-service`) | Định danh, mật khẩu băm, RBAC — tách riêng tăng bảo mật (*Separate Entities*). |
| **`product_db` + Redis** | `PRODUCTS` (`product-service`) | Nguồn chân lý giá & tồn kho; Redis cache key `product:{id}` (TTL 60s) giảm tải đọc. |
| **`order_db` (PostgreSQL)** | `ORDERS`, `ORDER_ITEMS`, `OUTBOX_EVENTS` (`order-service`) | Lưu đơn + **snapshot giá** tránh lệch hóa đơn khi đổi giá sau này + bảng **Outbox** chống lỗi *Dual-Write*. |
| **`payment_db` (PostgreSQL)** | `PAYMENTS` (`payment-service`) | Biên lai tài chính, cột `idempotency_key UK` đảm bảo không thu tiền 2 lần khi retry. |

---

## 3. Ví dụ cụ thể: Thêm & kiểm thử một thành phần mới (`coupon-service`)

*Thể hiện **Evolution Perspective** & **Modifiability Tactic: Reduce Coupling / Plug-in Architecture**: thêm dịch vụ mới không làm gián đoạn dịch vụ cũ.*

1. **Bước 1 — Thiết kế hợp đồng giao diện trước (*Abstract Interface* — Slide 04):** Khai báo `contracts/coupon-openapi.yaml` (`POST /api/coupons/validate` nhận `{code, order_total}` trả `{valid, discount_amount}`).
2. **Bước 2 — Khởi tạo cấu trúc chuẩn & DB riêng:** Tạo `services/coupon-service/` theo đúng 3 tầng (`api/`, `domain/`, `repositories/`, `migrations/`, `tests/`, `Dockerfile`) và DB `coupon_db`.
3. **Bước 3 — Cài đặt nghiệp vụ & Instrumentation:** Viết logic kiểm tra mã `GIAM10`, gắn `/health`, `/metrics`, OTel `traceparent`.
4. **Bước 4 — Kiểm thử độc lập (*Testability Tactics: Abstract data sources* — Slide 02):** Chạy Unit test trên `domain/` không cần DB thật, sau đó Integration test trên DB test.
5. **Bước 5 — Đăng ký vào Gateway & Hạ tầng:** Thêm route `/api/coupons` vào `gateway/kong.yml` và khai báo container vào `docker-compose.yml` / `k8s/`.
6. **Bước 6 — Triển khai & Smoke Test:** Chỉ build & khởi chạy `coupon-service`, gọi thử qua API Gateway và xác minh trace trên Jaeger.

```bash
# 1. Tạo khung thư mục chuẩn cho coupon-service
mkdir -p services/coupon-service/{app/{api,domain,repositories},migrations,tests}
touch services/coupon-service/{Dockerfile,requirements.txt,app/main.py,tests/test_coupon.py}

# 2. Chạy migration DB mới & Unit/Integration tests
alembic -c services/coupon-service/alembic.ini upgrade head
pytest services/coupon-service/tests -v --cov=app

# 3. Build & khởi chạy riêng coupon-service (không restart product/payment)
docker compose -f infra/docker-compose.yml up -d --build coupon-service
docker compose -f infra/docker-compose.yml restart api-gateway

# 4. Smoke test qua API Gateway
curl -s -X POST http://localhost:8080/api/coupons/validate \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"code":"GIAM10","order_total":2400000}' | jq .
```

---

## 4. Ví dụ cụ thể: Thay đổi một thành phần đã có (`order-service`)

*Bài toán:* Bổ sung trường tùy chọn `coupon_code` vào `POST /api/orders` sao cho **tương thích ngược** và **0 downtime** (sử dụng *Uses View* — Slide 03 để phân tích ảnh hưởng thay đổi *change-impact analysis*).

1. **Bước 1 — Phân tích ảnh hưởng & cập nhật hợp đồng tương thích ngược:** Tạo nhánh Git; thêm field optional `coupon_code?: string` trong `contracts/order-openapi.yaml` (không phá vỡ client cũ).
2. **Bước 2 — Migration DB an toàn (*Expand-and-Contract*):** Thêm 2 cột `coupon_code VARCHAR(32) NULL`, `discount_amount BIGINT DEFAULT 0` vào `order_db.orders` để pod cũ và pod mới chạy song song không lỗi.
3. **Bước 3 — Sửa logic kèm Tactic chịu lỗi:** Trong `OrderService.create_order()`, gọi `coupon-service` bọc trong **Timeout 1.5s + Circuit Breaker**.
4. **Bước 4 — Chạy Regression Test:** Đảm bảo cả luồng cũ (không mã giảm giá) lẫn luồng mới (có `GIAM10`) đều PASS.
5. **Bước 5 — Rolling Update & Giám sát (hoặc Rollback):** Đẩy image `order-service:1.1.0`, cập nhật riêng `order-service`, theo dõi Grafana; nếu bất thường thì `rollout undo` về `1.0.0`.

```bash
git checkout -b feat/order-apply-coupon
git diff services/order-service/

alembic -c services/order-service/alembic.ini revision -m "add coupon columns to orders"
alembic -c services/order-service/alembic.ini upgrade head
pytest services/order-service/tests -v

docker build -t ghcr.io/shopmini/order-service:1.1.0 ./services/order-service
docker push ghcr.io/shopmini/order-service:1.1.0
kubectl -n shopmini set image deployment/order-service order-service=ghcr.io/shopmini/order-service:1.1.0
kubectl -n shopmini rollout status deployment/order-service

# Rollback khẩn cấp nếu có sự cố
kubectl -n shopmini rollout undo deployment/order-service
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Development View (Development Viewpoint / Module Decomposition + Layered Style + Screaming Architecture):** `contracts/`, `gateway/`, `services/<name>/` (`api → domain → repositories`, `migrations/`, `tests/`, `Dockerfile`), `infra/`, `k8s/`, `.github/workflows/`.
2. **Storage View (Information Viewpoint — Conceptual → Logical → Physical Data Model):** Database-per-Service (`auth_db`, `product_db`+Redis, `order_db` có `OUTBOX_EVENTS`, `payment_db` có `idempotency_key UK`), không join chéo DB.
3. **Thêm mới (`coupon-service`):** Contract → Khung 3 tầng & DB riêng → Logic + OTel → `pytest` → Đăng ký compose/Gateway → Smoke test.
4. **Sửa cũ (`order-service` thêm `coupon_code`):** Change-impact analysis (*Uses view*) → field optional → Expand-and-Contract DB migration → gọi `coupon-service` qua Circuit Breaker → regression test → Rolling update `v1.1.0` / `rollout undo`.

## Checklist tài liệu in cần nộp kèm (Câu 5)
- [ ] Bản in cây thư mục mã nguồn (`tree -L 3`).
- [ ] Bản in câu lệnh tạo, migrate, test và smoke test thành phần mới (`coupon-service`).
- [ ] Bản in câu lệnh diff, migrate, test và rolling update/rollback thành phần cũ (`order-service`).
