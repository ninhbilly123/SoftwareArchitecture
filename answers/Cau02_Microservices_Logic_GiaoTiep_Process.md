# Câu 2 — Microservices: Góc nhìn logic, Giao tiếp liên dịch vụ & Góc nhìn tiến trình

> **Đề bài:** Vẽ sơ đồ góc nhìn logic và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của kiến trúc Microservices trong bài thực hành. Giải thích cách thực hiện giao tiếp giữa các dịch vụ (inter-service communication) trong sơ đồ. Vẽ sơ đồ góc nhìn tiến trình (process view) cho một use case của kiến trúc Microservices trong bài thực hành. *(Sinh viên nộp kèm bản in một số giao diện của hệ thống trong use case vừa vẽ.)*

**Demo chạy được:** [microservices_demo.py](../demos/microservices_demo.py) (`python3 demos/microservices_demo.py`).

---

## 1. Sơ đồ góc nhìn logic (Logical View)

> Theo rubric vấn đáp: làm rõ **trách nhiệm từng thành phần**, **quan hệ với thành phần khác**, và **công nghệ/ngôn ngữ cài đặt**.

```mermaid
flowchart LR
    UI["Web / Mobile Client<br/>(React + TypeScript + Axios)"]

    subgraph Edge["Tầng biên & Bảo mật"]
        GW["API Gateway<br/>(Kong / Spring Cloud Gateway)<br/>Định tuyến, JWT, Rate Limit"]
    end

    subgraph Services["Tầng dịch vụ nghiệp vụ (Bounded Contexts)"]
        AUTH["Auth Service<br/>(Keycloak / Node.js Express)<br/>Đăng nhập, cấp/xác thực JWT"]
        PROD["Product Service<br/>(Python FastAPI / Spring Boot)<br/>Danh mục, giá, giữ tồn kho"]
        ORD["Order Service<br/>(Java Spring Boot / FastAPI)<br/>Điều phối tạo đơn, Saga"]
        PAY["Payment Service<br/>(Go Gin / Node.js)<br/>Thanh toán, idempotency"]
        NOTI["Notification Service<br/>(Python/Node Worker)<br/>Gửi email/SMS xác nhận"]
    end

    subgraph Data["Tầng dữ liệu (Database-per-Service) & Cache"]
        CACHE[("Redis 7<br/>Cache-Aside sản phẩm")]
        DB_A[("PostgreSQL<br/>auth_db")]
        DB_P[("PostgreSQL<br/>product_db")]
        DB_O[("PostgreSQL<br/>order_db")]
        DB_PAY[("PostgreSQL<br/>payment_db")]
    end

    MQ[["Message Broker<br/>(RabbitMQ / Apache Kafka)<br/>Topic: order.confirmed"]]

    UI -- "HTTPS REST/JSON" --> GW
    GW -- "POST /auth/*" --> AUTH
    GW -- "GET /api/products/*" --> PROD
    GW -- "POST /api/orders" --> ORD

    AUTH --> DB_A
    PROD --> CACHE
    PROD --> DB_P
    ORD --> DB_O
    PAY --> DB_PAY

    ORD -- "Sync: REST/gRPC (check & reserve stock)" --> PROD
    ORD -- "Sync: REST/gRPC + CircuitBreaker (charge)" --> PAY
    ORD -- "Async: Publish order.confirmed" --> MQ
    MQ -- "Async: Consume event" --> NOTI
```

### Bảng trách nhiệm các thành phần logic

| Thành phần | Trách nhiệm chính | Công nghệ đề xuất | Dữ liệu sở hữu |
| :--- | :--- | :--- | :--- |
| **API Gateway** | Điểm vào duy nhất, routing, xác thực JWT, rate limiting, CORS, gắn `trace_id`. | Kong / Spring Cloud Gateway | Không (stateless) |
| **Auth Service** | Quản lý tài khoản, vai trò (RBAC), cấp Access/Refresh Token. | Keycloak / Node.js | `auth_db` (users, roles) |
| **Product Service** | CRUD sản phẩm, tra cứu nhanh (cache), trừ/hoàn tồn kho nguyên tử. | Python FastAPI / Spring Boot | `product_db` + Redis |
| **Order Service** | Quản lý vòng đời đơn hàng (`PENDING → CONFIRMED / CANCELLED`), điều phối Saga. | Spring Boot / FastAPI | `order_db` (orders, items) |
| **Payment Service** | Giao tiếp cổng thanh toán, lưu biên lai, bảo đảm idempotent. | Go / Node.js | `payment_db` (payments) |
| **Notification Service** | Lắng nghe sự kiện đơn hàng, gửi email/push notification không chặn luồng chính. | Python/Node consumer + SMTP | Template email / log gửi |
| **Message Broker** | Trung gian pub/sub giúp tách rời thời gian (temporal decoupling) và retry. | RabbitMQ / Apache Kafka | Queue / Topic log |

---

## 2. Giải thích cách thực hiện giao tiếp giữa các dịch vụ (Inter-Service Communication)

Trong ShopMini kết hợp cả **2 kiểu giao tiếp** theo nguyên tắc *"Đồng bộ khi cần kết quả ngay, bất đồng bộ khi có thể xử lý sau"*:

### A. Giao tiếp đồng bộ (Synchronous — Request/Response)
- **Áp dụng ở đâu:** `Order Service → Product Service` (kiểm tra & giữ kho), `Order Service → Payment Service` (trừ tiền ngay để phản hồi `201`/`503` cho khách).
- **Giao thức:**
  - **REST/HTTP JSON:** Đơn giản, dễ debug (`curl`, Postman), dùng tốt qua API Gateway.
  - **gRPC (HTTP/2 + Protobuf):** Nhị phân gọn nhẹ, strongly-typed contract (`.proto`), độ trễ thấp hơn REST cho giao tiếp nội bộ cường độ cao.
- **Cơ chế bảo vệ độ tin cậy (Resilience):**
  - **Timeout** (VD: 2s cho Product, 3s cho Payment) tránh treo thread pool.
  - **Retry + Exponential Backoff** (tối đa 2 lần cho lỗi tạm thời `502`/`503`, kèm `Idempotency-Key` khi gọi Payment để không trừ tiền 2 lần).
  - **Circuit Breaker (Resilience4j / pybreaker):** Nếu `payment-service` lỗi ≥ ngưỡng (demo: 2 lần), mạch chuyển sang `OPEN` → fail-fast ngay lập tức để tránh lỗi dây chuyền.
  - **Trace Propagation:** Truyền header chuẩn W3C `traceparent` (`trace_id`, `span_id`) ở mọi lời gọi.

### B. Giao tiếp bất đồng bộ (Asynchronous — Event-Driven / Message Broker)
- **Áp dụng ở đâu:** `Order Service → RabbitMQ/Kafka (order.confirmed) → Notification Service` (có thể mở rộng thêm `Loyalty Service`, `Analytics Service` mà không sửa `Order Service`).
- **WHY (Lợi ích):**
  - Giảm độ trễ API đặt hàng (không phải chờ máy chủ SMTP chậm 2–3 giây).
  - Cô lập lỗi: dù `notification-service` đang bảo trì, thông điệp vẫn nằm bền vững trên broker và tự động được xử lý khi service bật lại.
  - Xử lý tải đỉnh (buffering/backpressure).
- **Bảo đảm giao nhận:** Dùng **Transactional Outbox Pattern** (ghi `order` + `outbox_event` trong cùng transaction DB rồi đẩy lên broker) để tránh mất event; consumer xử lý **idempotent** dựa vào `event_id`; cấu hình **Dead Letter Queue (DLQ)** cho message lỗi nhiều lần.

### C. So sánh nhanh REST vs gRPC vs Message Broker

| Tiêu chí | REST/JSON | gRPC (Protobuf) | RabbitMQ / Kafka |
| :--- | :--- | :--- | :--- |
| Kiểu giao tiếp | Đồng bộ (1-1) | Đồng bộ / Streaming (1-1) | Bất đồng bộ (1-N) |
| Coupling | Tight theo thời gian | Tight theo thời gian | Loose (tách rời hoàn toàn) |
| Độ trễ / Hiệu năng | Trung bình | Rất cao (HTTP/2 nhị phân) | Phụ thuộc consumer lag |
| Khi nào chọn (WHEN) | Public API, CRUD đơn giản | Service-to-service cần nhanh | Email, audit, analytics, Saga choreography |

---

## 3. Sơ đồ góc nhìn tiến trình (Process View) — Use Case: Đặt hàng (`POST /api/orders`)

> Theo rubric vấn đáp: chỉ rõ **giá trị đầu vào cụ thể**, **biến đổi ở từng thành phần**, **giá trị đầu ra cụ thể**, và **công nghệ thực hiện**.

```mermaid
sequenceDiagram
    autonumber
    actor User as Khách hàng (Browser/React)
    participant GW as API Gateway (Kong/Spring GW)
    participant PS as Product Service (FastAPI + Redis + PG)
    participant OS as Order Service (FastAPI/Spring + PG)
    participant PAY as Payment Service (Go + PG)
    participant MQ as Message Broker (RabbitMQ/Kafka)
    participant NOTI as Notification Service (Worker)

    User->>GW: POST /api/orders<br/>Header: Authorization: Bearer <JWT><br/>Body: {"product_id":"P001","qty":2}
    GW->>GW: Verify JWT signature & exp (HS256/RS256)<br/>Check Rate Limit (<=10 req/min)<br/>Generate trace_id="cf25a0c8ac474a58"
    GW->>OS: Forward POST /api/orders + user="student01@fit.hcmus.edu.vn" + trace_id

    OS->>PS: GET /internal/products/P001 (trace_id)
    PS->>PS: Check Redis cache -> MISS -> SELECT product_db (price=1,200,000, stock=10)
    PS-->>OS: 200 OK {"id":"P001","price":1200000,"stock":10}

    OS->>PS: POST /internal/products/P001/reserve {"qty":2}
    PS->>PS: Atomic UPDATE stock=10-2=8; DEL cache key P001
    PS-->>OS: 200 OK {"reserved":true,"remaining":8}

    OS->>OS: Compute total = 1200000 * 2 = 2400000 VND<br/>Insert order ORD-0001 (status=PENDING)

    alt Thanh toán thành công (Happy Path)
        OS->>PAY: POST /internal/payments {"order_id":"ORD-0001","amount":2400000}<br/>(wrapped in CircuitBreaker)
        PAY->>PAY: Insert PAY-38BBD6 (status=PAID)
        PAY-->>OS: 200 OK {"payment_id":"PAY-38BBD6","status":"PAID"}
        OS->>OS: Update ORD-0001 status=CONFIRMED
        OS->>MQ: Publish topic="order.confirmed"<br/>{"order_id":"ORD-0001","user":"student01@...","total":2400000}
        OS-->>GW: 201 Created {"order_id":"ORD-0001","status":"CONFIRMED","payment":"PAID"}
        GW-->>User: 201 Created + JSON đơn hàng
        MQ-->>NOTI: Deliver event order.confirmed (trace_id)
        NOTI->>NOTI: Render template & gửi email xác nhận
    else Thanh toán lỗi / CircuitBreaker OPEN (Compensation Path)
        PAY-->>OS: 503 Service Unavailable / Timeout
        OS->>PS: POST /internal/products/P001/release {"qty":2} (Saga Compensation)
        PS-->>OS: 200 OK {"remaining":10}
        OS->>OS: Update ORD-0001 status=CANCELLED
        OS-->>GW: 503 {"error":"Payment provider unavailable","cb_state":"OPEN"}
        GW-->>User: 503 Service Unavailable (đã hoàn kho an toàn)
    end
```

### Bảng ánh xạ Đầu vào → Biến đổi → Đầu ra (đúng format vấn đáp)

| Bước / Thành phần | Đầu vào cụ thể | Biến đổi nghiệp vụ / kỹ thuật | Đầu ra cụ thể |
| :--- | :--- | :--- | :--- |
| **API Gateway** | `POST /api/orders`, `Bearer eyJ...`, `{"product_id":"P001","qty":2}` | Verify JWT, đếm rate limit, sinh `trace_id`. | Context hợp lệ `{sub: "student01@fit.hcmus.edu.vn", trace_id}`. |
| **Product Service** | `product_id="P001"`, `qty=2` | Cache-Aside đọc giá `1,200,000`, trừ kho `10 → 8`, xóa cache `P001`. | `{price: 1200000, remaining: 8}`. |
| **Order Service** | Product info + `qty=2` | Tính `total = 2,400,000`, gọi Payment qua Circuit Breaker, chuyển trạng thái đơn. | `ORD-0001`, `status="CONFIRMED"` (hoặc `CANCELLED` + hoàn kho). |
| **Payment Service** | `{order_id: "ORD-0001", amount: 2400000}` | Xử lý trừ tiền idempotent, lưu DB `payment_db`. | `{payment_id: "PAY-38BBD6", status: "PAID"}`. |
| **Notification Service** | Event `order.confirmed` từ broker | Ghép chuỗi nội dung email và gửi SMTP bất đồng bộ. | Email xác nhận: *"Đơn ORD-0001 thanh toán 2,400,000 VND thành công"*. |

---

## 4. Minh họa giao diện use case Đặt hàng (Bản in đính kèm)

```text
[1] Màn hình Giỏ hàng & Thanh toán              [2] Màn hình Xác nhận Đơn hàng
+-------------------------------------+         +-------------------------------------+
| Gio hang cua ban                    |         | [OK] Dat hang thanh cong!           |
| - Ban phim co K2  x2  2.400.000 d   |  Click  | Ma don hang : ORD-0001              |
| ----------------------------------- | ------> | Tong tien   : 2.400.000 VND         |
| Tong thanh toan : 2.400.000 VND     |  POST   | Thanh toan  : PAID (PAY-38BBD6)     |
| Email nhan thong bao: student01@... | /orders | Trang thai  : CONFIRMED             |
| [   XAC NHAN DAT HANG   ]           |         | Email xac nhan da duoc gui qua MQ.  |
+-------------------------------------+         +-------------------------------------+
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Logical View:** UI → API Gateway (JWT/Rate Limit) → Auth / Product (+Redis) / Order / Payment / Notification (qua Message Broker); mỗi service 1 DB PostgreSQL riêng.
2. **Giao tiếp liên dịch vụ:**
   - **Đồng bộ (REST/gRPC):** `Order → Product`, `Order → Payment` (cần kết quả ngay; kèm timeout, retry, idempotency key, Circuit Breaker).
   - **Bất đồng bộ (RabbitMQ/Kafka):** `Order → order.confirmed → Notification` (tách rời, chịu lỗi, giảm latency; kèm Outbox & DLQ).
3. **Process View (`POST /api/orders`):** Input `P001, qty=2` + JWT → GW verify & gắn `trace_id` → Product kiểm tra & trừ kho (`10→8`) → Order tính `2,400,000` → Payment trả `PAID` → Order `CONFIRMED` + publish event → Notification gửi email; nếu Payment lỗi thì Saga hoàn kho.

## Checklist tài liệu in cần nộp kèm (Câu 2)
- [ ] Bản in giao diện giỏ hàng / nút xác nhận đặt hàng.
- [ ] Bản in giao diện xác nhận đặt hàng thành công (`ORD-0001`) và/hoặc email thông báo.
- [ ] (Tùy chọn cộng điểm) Bản in đoạn log `trace_id` xuyên suốt 5 service từ `demos/microservices_demo.py`.
