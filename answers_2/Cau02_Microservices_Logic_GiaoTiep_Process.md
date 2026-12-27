# Câu 2 — Microservices: Góc nhìn logic, Giao tiếp liên dịch vụ & Góc nhìn tiến trình *(Bản bám sát 5 Slide)*

> **Đề bài:** Vẽ sơ đồ góc nhìn logic và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của kiến trúc Microservices trong bài thực hành. Giải thích cách thực hiện giao tiếp giữa các dịch vụ (inter-service communication) trong sơ đồ. Vẽ sơ đồ góc nhìn tiến trình (process view) cho một use case của kiến trúc Microservices trong bài thực hành. *(Sinh viên nộp kèm bản in một số giao diện của hệ thống trong use case vừa vẽ.)*

**Định vị lý thuyết theo 5 Slide:**
- **Góc nhìn Logic (Slide 01, 03, 05):** *Logical View* (4+1 Kruchten) / *Functional Viewpoint* (Rozanski & Woods) / *C4 Level 2 Container Diagram* & *Component-and-Connector (C&C) View* (Clements et al. — thể hiện runtime instances, **Ports**, **Roles**, **Attachments**).
- **Góc nhìn Tiến trình (Slide 01, 05):** *Process View* (4+1 Kruchten) / *Concurrency Viewpoint* (Rozanski & Woods) / *UML Sequence Diagram* — giải quyết đồng thời (*concurrency*), phân tán (*distribution*), toàn vẹn (*integrity*), chịu lỗi (*fault-tolerance*) và phân bổ yêu cầu hiệu năng (*Distribute requirements* — Slide 05).
- **Phong cách nền tảng (Slide 04):** Kết hợp *Client-Server* (REST/gRPC đồng bộ) và *Event-Based / Implicit Invocation — Publish-Subscribe* (Message Broker bất đồng bộ).
- **Demo chạy được:** [microservices_demo.py](../demos/microservices_demo.py).

---

## 1. Sơ đồ góc nhìn logic (Functional Viewpoint / C&C View — C4 Container)

> Theo **Slide 03 (Views & Beyond — C&C View):** Các hộp là **Component instances** lúc chạy (có **Ports** cung cấp/yêu cầu API), các mũi tên là **Connectors** (HTTP/gRPC Request-Reply hoặc Publish-Subscribe Bus với **Roles** `announce`/`listen`), nối với nhau qua quan hệ **Attachment**.

```mermaid
flowchart LR
    UI["Web / Mobile Client<br/>(React + TypeScript + Axios)<br/>[C&C: Client Component]"]

    subgraph Edge["Tầng biên & Định tuyến (API Gateway)"]
        GW["API Gateway<br/>(Kong / Spring Cloud Gateway)<br/>Ports: /auth, /api/products, /api/orders<br/>JWT Check, Rate Limit, trace_id"]
    end

    subgraph Services["Tầng dịch vụ nghiệp vụ (Bounded Contexts / Microservices)"]
        AUTH["Auth Service<br/>(Keycloak / Node.js Express)<br/>Đăng nhập, cấp/xác thực JWT"]
        PROD["Product Service<br/>(Python FastAPI / Spring Boot)<br/>Danh mục, giá, trừ/hoàn tồn kho"]
        ORD["Order Service<br/>(Java Spring Boot / FastAPI)<br/>Điều phối đơn hàng, Saga"]
        PAY["Payment Service<br/>(Go Gin / Node.js)<br/>Thanh toán idempotent"]
        NOTI["Notification Service<br/>(Python/Node Worker)<br/>Gửi email/SMS bất đồng bộ"]
    end

    subgraph Data["Tầng dữ liệu (Database-per-Service) & Cache"]
        CACHE[("Redis 7<br/>Cache-Aside sản phẩm")]
        DB_A[("PostgreSQL<br/>auth_db")]
        DB_P[("PostgreSQL<br/>product_db")]
        DB_O[("PostgreSQL<br/>order_db")]
        DB_PAY[("PostgreSQL<br/>payment_db")]
    end

    MQ[["Event Distributor / Message Broker<br/>(RabbitMQ / Apache Kafka)<br/>Connector: Publish-Subscribe<br/>Topic: order.confirmed"]]

    UI -- "Request/Reply: HTTPS REST/JSON" --> GW
    GW -- "POST /auth/*" --> AUTH
    GW -- "GET /api/products/*" --> PROD
    GW -- "POST /api/orders" --> ORD

    AUTH --> DB_A
    PROD --> CACHE
    PROD --> DB_P
    ORD --> DB_O
    PAY --> DB_PAY

    ORD -- "Sync Connector: REST/gRPC (check & reserve)" --> PROD
    ORD -- "Sync Connector: REST/gRPC + CircuitBreaker" --> PAY
    ORD -- "Publish Port -> Announce Role (order.confirmed)" --> MQ
    MQ -- "Listen Role -> Subscribe Port" --> NOTI
```

### Bảng trách nhiệm, quan hệ & công nghệ (đúng rubric vấn đáp + Slide 03)

| Component (Instance) | Trách nhiệm chức năng | Quan hệ / Connector | Công nghệ cài đặt |
| :--- | :--- | :--- | :--- |
| **API Gateway** | Điểm vào duy nhất, routing, verify JWT, rate limiting, sinh `trace_id`. | Nhận Client HTTPS; gọi đồng bộ tới Auth/Product/Order. | Kong / Spring Cloud Gateway |
| **Auth Service** | Quản lý user, RBAC, phát hành Access/Refresh JWT. | Phục vụ Gateway; đọc/ghi `auth_db`. | Keycloak / Node.js Express |
| **Product Service** | Tra cứu catalog nhanh (Cache-Aside), trừ/hoàn tồn kho nguyên tử. | Phục vụ Gateway & Order; đọc/ghi Redis + `product_db`. | Python FastAPI / Spring Boot |
| **Order Service** | Điều phối vòng đời đơn hàng (`PENDING → CONFIRMED/CANCELLED`), Saga. | Gọi Sync tới Product & Payment; Publish Async vào Broker; ghi `order_db`. | Spring Boot / FastAPI |
| **Payment Service** | Trừ tiền idempotent, lưu biên lai thanh toán. | Nhận yêu cầu Sync từ Order; ghi `payment_db`. | Go Gin / Node.js |
| **Notification Service** | Lắng nghe sự kiện đơn hàng, gửi email/push không chặn luồng chính. | Subscribe `order.confirmed` từ Broker; gọi SMTP. | Python/Node Worker |
| **Message Broker** | Trung gian phân phối sự kiện tách rời thời gian (temporal decoupling). | Connector Publish-Subscribe (`announce` / `listen` roles). | RabbitMQ / Apache Kafka |

---

## 2. Giải thích giao tiếp liên dịch vụ (Inter-Service Communication)

Theo **Slide 03 & 04**, tương tác giữa các component được hiện thực bằng **2 loại Connector khác nhau** dựa trên **Design Rationale** (*đồng bộ khi cần kết quả ngay để ra quyết định, bất đồng bộ khi có thể tách rời để tăng hiệu năng & chịu lỗi*):

### A. Giao tiếp đồng bộ — Client-Server Style (Request/Reply Connector)
- **Áp dụng:** `Order Service → Product Service` (kiểm tra & giữ tồn kho) và `Order Service → Payment Service` (thu tiền để trả ngay `201`/`503`).
- **Giao thức:**
  - **REST/HTTP JSON:** Dễ debug, phổ biến ở biên (Client → Gateway) và CRUD chuẩn.
  - **gRPC (HTTP/2 + Protobuf):** Nhị phân gọn nhẹ, hợp đồng chặt (`.proto`), độ trễ thấp cho giao tiếp nội bộ cường độ cao.
- **Tactics bảo vệ độ tin cậy (Slide 02 — Availability Tactics):**
  - *Timeout* (2s cho Product, 3s cho Payment) — thuộc *Detect Faults*.
  - *Retry + Exponential Backoff* + `Idempotency-Key` — thuộc *Recover from Faults*.
  - *Circuit Breaker* (Resilience4j / pybreaker): lỗi liên tiếp ≥ ngưỡng → chuyển `OPEN` fail-fast tránh sập dây chuyền (*Convert NFRs to functionality* — Slide 05).
  - Truyền W3C header `traceparent` (`trace_id`, `span_id`) ở mọi lời gọi.

### B. Giao tiếp bất đồng bộ — Event-Based / Implicit Invocation Style (Publish-Subscribe Connector)
- **Áp dụng:** `Order Service` (*Publish port → Announce role*) → **RabbitMQ / Kafka** → `Notification Service` (*Listen role → Subscribe port*).
- **Rationale (WHY — Slide 01, 04):**
  - **Loose Coupling (giảm phụ thuộc danh tính):** `Order Service` không cần biết danh tính hay số lượng subscriber (dễ gắn thêm `Loyalty`, `Analytics` mà không sửa `Order` — Tactic *Reduce Coupling*).
  - **Giảm độ trễ & Chịu lỗi:** Không phải chờ SMTP chậm 2–3s; nếu `notification-service` tắt tạm thời, sự kiện vẫn bền vững trên broker.
  - **Đảm bảo giao nhận:** Dùng **Transactional Outbox** (tránh lỗi *Dual-Write*), consumer xử lý **idempotent** theo `event_id`, và **Dead Letter Queue (DLQ)** cho message lỗi.

### C. So sánh lựa chọn Connector (Trade-off Analysis)

| Tiêu chí | REST/JSON (Client-Server) | gRPC (Client-Server) | RabbitMQ / Kafka (Pub-Sub) |
| :--- | :--- | :--- | :--- |
| Kiểu tương tác | Đồng bộ 1-1 | Đồng bộ / Streaming 1-1 | Bất đồng bộ 1-N (*Implicit Invocation*) |
| Coupling | Tight theo thời gian | Tight theo thời gian | Loose (tách rời danh tính & thời gian) |
| Hiệu năng | Trung bình | Rất cao (nhị phân HTTP/2) | Thông lượng lớn, có bộ đệm |
| Khi nào chọn | Public API, tích hợp đơn giản | Gọi nội bộ cần độ trễ thấp | Thông báo, audit, analytics, Saga |

---

## 3. Sơ đồ góc nhìn tiến trình (Process View / Concurrency Viewpoint) — Use Case: Đặt hàng (`POST /api/orders`)

> **Phân loại theo Slide 01 & 05:** Biểu diễn bằng **UML Sequence Diagram** cho Use Case trọng yếu (*+1 Scenario*), làm rõ **đầu vào cụ thể**, **biến đổi ở từng tiến trình**, **đồng bộ/bất đồng bộ (concurrency)**, **xử lý lỗi (fault tolerance)**, **phân bổ ngân sách thời gian (*Distribute requirements* — Slide 05: tổng `< 300ms` = GW `20ms` + Product `50ms` + Order `80ms` + Payment `150ms`)**, và **đầu ra cụ thể**.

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
    GW->>GW: Verify JWT signature & exp<br/>Check Rate Limit (<=10 req/min)<br/>Generate trace_id="cf25a0c8ac474a58"
    GW->>OS: Forward POST /api/orders + user="student01@fit.hcmus.edu.vn" + trace_id

    OS->>PS: GET /internal/products/P001 (trace_id, timeout=2s)
    PS->>PS: Check Redis cache -> MISS -> SELECT product_db (price=1,200,000, stock=10)
    PS-->>OS: 200 OK {"id":"P001","price":1200000,"stock":10}

    OS->>PS: POST /internal/products/P001/reserve {"qty":2}
    PS->>PS: Atomic UPDATE stock=10-2=8; DEL cache key P001
    PS-->>OS: 200 OK {"reserved":true,"remaining":8}

    OS->>OS: Compute total = 1200000 * 2 = 2400000 VND<br/>Insert order ORD-0001 (status=PENDING)

    alt Thanh toán thành công (Happy Path)
        OS->>PAY: POST /internal/payments {"order_id":"ORD-0001","amount":2400000}<br/>(Timeout=3s + CircuitBreaker + Idempotency-Key)
        PAY->>PAY: Insert PAY-38BBD6 (status=PAID)
        PAY-->>OS: 200 OK {"payment_id":"PAY-38BBD6","status":"PAID"}
        OS->>OS: Update ORD-0001 status=CONFIRMED
        OS->>MQ: Async Publish topic="order.confirmed"<br/>{"order_id":"ORD-0001","user":"student01@...","total":2400000}
        OS-->>GW: 201 Created {"order_id":"ORD-0001","status":"CONFIRMED","payment":"PAID"}
        GW-->>User: 201 Created + JSON đơn hàng
        MQ-->>NOTI: Deliver event order.confirmed (concurrent worker, trace_id)
        NOTI->>NOTI: Render template & gửi email xác nhận
    else Thanh toán lỗi / CircuitBreaker OPEN (Fault-Tolerance Path)
        PAY-->>OS: 503 Service Unavailable / Timeout
        OS->>PS: POST /internal/products/P001/release {"qty":2} (Saga Rollback)
        PS-->>OS: 200 OK {"remaining":10}
        OS->>OS: Update ORD-0001 status=CANCELLED
        OS-->>GW: 503 {"error":"Payment provider unavailable","cb_state":"OPEN"}
        GW-->>User: 503 Service Unavailable (đã hoàn kho toàn vẹn)
    end
```

### Bảng ánh xạ Đầu vào → Biến đổi → Đầu ra (đúng rubric vấn đáp)

| Thành phần | Giá trị đầu vào cụ thể | Biến đổi thực hiện | Giá trị đầu ra cụ thể |
| :--- | :--- | :--- | :--- |
| **API Gateway** | `POST /api/orders`, `Bearer eyJ...`, `{"product_id":"P001","qty":2}` | Verify JWT, check rate limit, gắn `trace_id`. | Context `{sub: "student01@fit.hcmus.edu.vn", trace_id}`. |
| **Product Service** | `product_id="P001"`, `qty=2` | Đọc giá `1,200,000`, trừ kho nguyên tử `10 → 8`, invalidate Redis key `P001`. | `{price: 1200000, remaining: 8}`. |
| **Order Service** | Giá `1,200,000` + `qty=2` | Tính `total = 2,400,000`, gọi Payment qua Circuit Breaker, chuyển trạng thái đơn / bù trừ Saga. | `ORD-0001` (`CONFIRMED` + publish event, hoặc `CANCELLED` + hoàn kho). |
| **Payment Service** | `{order_id: "ORD-0001", amount: 2400000}` | Xử lý thanh toán idempotent, lưu `payment_db`. | `{payment_id: "PAY-38BBD6", status: "PAID"}`. |
| **Notification Service** | Event `order.confirmed` từ Broker | Chạy tiến trình độc lập, dựng nội dung & gửi email SMTP. | Email: *"Đơn ORD-0001 thanh toán 2,400,000 VND thành công"*. |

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

1. **Logical View (Functional Viewpoint / C&C View — C4 Container):** UI → API Gateway → `auth`, `product` (+Redis), `order`, `payment`, `notification` (qua Broker); mỗi service 1 PostgreSQL riêng.
2. **Giao tiếp liên dịch vụ (2 kiểu Connector — Slide 03, 04):**
   - *Client-Server đồng bộ (REST/gRPC):* `Order → Product`, `Order → Payment` (cần kết quả ngay; áp dụng Tactics: Timeout, Retry + Idempotency, Circuit Breaker).
   - *Publish-Subscribe / Implicit Invocation bất đồng bộ (RabbitMQ/Kafka):* `Order (announce) → order.confirmed → Notification (listen)` (giảm coupling danh tính & thời gian, dùng Outbox + DLQ).
3. **Process View (Concurrency Viewpoint — Sequence Diagram `POST /api/orders`):** `P001, qty=2` + JWT → GW verify & sinh `trace_id` → Product trừ kho `10→8` → Order tính `2,400,000` → Payment `PAID` → Order `CONFIRMED` + publish event → Notification gửi email song song; nếu Payment lỗi thì **Saga Rollback** hoàn kho.

## Checklist tài liệu in cần nộp kèm (Câu 2)
- [ ] Bản in giao diện giỏ hàng / nút xác nhận đặt hàng.
- [ ] Bản in giao diện xác nhận đặt hàng thành công (`ORD-0001`) và/hoặc email thông báo.
- [ ] (Tùy chọn cộng điểm) Bản in log cùng `trace_id` từ `demos/microservices_demo.py`.
