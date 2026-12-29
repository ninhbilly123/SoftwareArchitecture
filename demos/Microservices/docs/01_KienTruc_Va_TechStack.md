# 01 — Kiến Trúc Tổng Thể, Tech Stack & Ý Nghĩa Của Từng Công Nghệ

---

## 1. Tổng quan Kiến trúc ShopMini Microservices

**ShopMini** là một hệ thống thương mại điện tử mini được thiết kế theo **Microservices Architecture** kết hợp:
- **API Gateway & Load Balancing ở biên** (`Nginx` + `api-gateway`),
- **Database-per-Service** (5 cơ sở dữ liệu tách biệt hoàn toàn quyền truy cập),
- **Giao tiếp lai (Hybrid Inter-Service Communication):** Đồng bộ REST có **Circuit Breaker + Saga Compensation** cho luồng cần kết quả tức thì (`Order → Product`, `Order → Payment`) và Bất đồng bộ **Publish–Subscribe (RabbitMQ)** cho luồng phụ (`Order → Notification Email`),
- **Full Observability Stack** (Structured JSON Logs + Distributed Tracing + RED Metrics).

```mermaid
flowchart TB
    USER["Browser / Client<br/>(frontend/index.html — Tailwind + JS)"]
    NGINX["Nginx Edge (:8080)<br/>Reverse Proxy + Static Hosting<br/>Dynamic Docker DNS Resolver"]
    GW["API Gateway (:3000 — Express)<br/>JWT Auth (401) · RBAC (403)<br/>Redis Rate Limit (429) · Trace Propagation"]

    subgraph Services["6 Microservices Độc Lập (Node.js 20 + Express)"]
        AUTH["auth-service (:3001)<br/>bcryptjs + jsonwebtoken"]
        PROD["product-service (:3002)<br/>Scale x3 + Redis Cache-Aside"]
        ORD["order-service (:3003)<br/>Opossum Circuit Breaker<br/>Saga + Transactional Outbox"]
        PAY["payment-service (:3004)<br/>Idempotency Key + Chaos Toggle"]
        NOTI["notification-service (:3005)<br/>RabbitMQ Consumer + Nodemailer"]
        COUP["coupon-service (:3006)<br/>Profile: coupon (Câu 5)"]
    end

    subgraph Data["Data & Messaging Tier (Database-per-Service)"]
        PG[("PostgreSQL 16<br/>5 DB & 5 User tách biệt:<br/>auth_db, product_db, order_db,<br/>payment_db, coupon_db")]
        REDIS[("Redis 7<br/>Cache-Aside & Rate Limit")]
        RMQ[["RabbitMQ 3 (:5672 / UI :15672)<br/>Exchange: shopmini.events<br/>Queue + DLQ"]]
        SMTP["Gmail SMTP (:587)<br/>hoặc Mailpit (:1025 / UI :8025)"]
    end

    subgraph Obs["Observability Stack (Câu 4)"]
        JAEGER["Jaeger (:16686)<br/>OTLP HTTP :4318"]
        PROM["Prometheus (:9090)<br/>Scrape /metrics (5s)"]
        LOKI["Loki + Promtail<br/>Docker JSON Logs"]
        GRAF["Grafana (:3000)<br/>Auto-Provisioned Dashboard"]
    end

    USER -- "HTTP :8080" --> NGINX --> GW
    GW --> AUTH & PROD & ORD & PAY & NOTI & COUP
    ORD -- "Sync REST" --> PROD
    ORD -- "Sync REST + Opossum CB" --> PAY
    ORD -. "Optional Sync REST (Câu 5)" .-> COUP
    ORD -- "Async Publish + traceparent" --> RMQ --> NOTI --> SMTP
    AUTH & PROD & ORD & PAY & COUP --> PG
    GW & PROD --> REDIS
    Services -. "OTLP Traces" .-> JAEGER
    PROM -. "Scrape /metrics" .-> Services
    Services -. "stdout JSON" .-> LOKI
    JAEGER & PROM & LOKI --> GRAF
```

---

## 2. Toàn bộ Tech Stack & Ý Nghĩa Kiến Trúc (Design Rationale — WHY)

Đây là phần giảng viên rất hay hỏi khi vấn đáp: *"Tại sao em dùng thư viện/công cụ X ở đây? Bỏ nó đi có sao không?"*

### 2.1. Tầng Ứng dụng & Giao tiếp
| Công nghệ / Thư viện | Dùng ở đâu | Ý nghĩa & Lý do chọn (WHY) | Nếu KHÔNG có thì sao? |
| :--- | :--- | :--- | :--- |
| **Node.js 20 Alpine + Express** | Toàn bộ 7 services | Nhẹ (image nhỏ, build nhanh), Event Loop non-blocking xử lý I/O mạng rất tốt; Express tối giản, dễ tổ chức theo **Layered Style** (`api → domain → repositories`) và có sẵn `fetch` + `node --test`. | Dùng framework quá nặng sẽ khó giải thích nhanh từng dòng code khi vấn đáp. |
| **Nginx (`nginx:1.27-alpine`)** | Edge (`:8080`) | Phục vụ Frontend tĩnh + Reverse Proxy + cấu hình `resolver 127.0.0.11` phân giải DNS động khi chạy `docker compose --scale`. | Client phải biết cổng từng microservice bên trong, không ẩn được cấu trúc nội bộ. |
| **API Gateway (`api-gateway`)** | Cổng trung tâm (`:3000`) | Gom các **crosscutting concerns** (*Authentication, Authorization RBAC, Rate Limiting, Routing, Trace header*) về 1 điểm duy nhất (*Security Perspective*, Slide 05). | Mỗi microservice phải tự lặp lại code kiểm tra JWT và rate limit → vi phạm DRY, dễ sót bảo mật. |
| **RabbitMQ 3 + `amqplib`** | `order-service` → `notification-service` | Hiện thực phong cách **Event-Based / Implicit Invocation (Publish–Subscribe)** (Slide 04). Tách rời thời gian gửi email (Gmail SMTP chậm 2–4s) khỏi API đặt hàng, có sẵn **Dead Letter Exchange/Queue (DLQ)** giữ message lỗi. | Khách đặt hàng phải chờ 3–5 giây đợi gửi mail; nếu Gmail/SMTP lỗi sẽ làm hỏng luôn đơn hàng! |
| **`nodemailer`** | `notification-service` | Thư viện gửi email SMTP chuẩn của Node.js; hỗ trợ linh hoạt **Gmail SMTP (App Password)** cho email thật và tự fallback sang **Mailpit** (`:8025`) khi chưa cấu hình `.env`. | Không chứng minh được luồng bất đồng bộ hoàn chỉnh đến tận hộp thư người dùng. |

### 2.2. Tầng Dữ liệu & Hiệu năng
| Công nghệ / Thư viện | Dùng ở đâu | Ý nghĩa & Lý do chọn (WHY) | Nếu KHÔNG có thì sao? |
| :--- | :--- | :--- | :--- |
| **PostgreSQL 16 + `pg`** | `auth_db`, `product_db`, `order_db`, `payment_db`, `coupon_db` | Hiện thực **Database-per-Service** đúng chuẩn: 5 database độc lập + **5 user DB phân quyền tối thiểu** (user của `order_db` không đọc được `payment_db` — Tactic *Separate Entities & Limit Access*). Hỗ trợ transaction ACID cho **Transactional Outbox** và ràng buộc `UNIQUE(idempotency_key)`. | Dùng chung 1 DB và join chéo bảng sẽ biến hệ thống thành *Distributed Monolith*, không thể deploy/scale độc lập. |
| **Redis 7 + `ioredis`** | `product-service` & `api-gateway` | Thực hiện 2 vai trò: (1) **Cache-Aside** (`TTL 60s`, invalidate khi trừ/hoàn kho) → Tactic *Multiple copies of data* tăng tốc đọc & giảm tải DB; (2) **Distributed Rate Limiting** (`INCR`/`EXPIRE`) → Tactic *Detect Service Denial / Limit Access* (`429`). | Mọi request đọc sản phẩm đều đánh thẳng xuống PostgreSQL; Rate limit lưu trong RAM sẽ sai khi scale nhiều instance gateway. |

### 2.3. Tầng Bảo mật & Chịu lỗi (Resilience)
| Công nghệ / Thư viện | Dùng ở đâu | Ý nghĩa & Lý do chọn (WHY) | Nếu KHÔNG có thì sao? |
| :--- | :--- | :--- | :--- |
| **`jsonwebtoken` (JWT)** | `auth-service` & `api-gateway` | Xác thực **stateless** (chứa `sub`, `email`, `role`, chữ ký HMAC SHA-256, `exp`). Cho phép scale ngang nhiều bản sao Gateway mà không cần shared session store. | Phải lưu session trên server → khó scale *Load-Balanced Cluster* (Slide 04). |
| **`bcryptjs`** | `auth-service` | Băm mật khẩu có salt trước khi lưu `auth_db` → bảo vệ **Confidentiality** (CIA — Slide 02) ngay cả khi DB bị lộ. | Lưu mật khẩu plain-text là lỗi bảo mật nghiêm trọng. |
| **`opossum` (Circuit Breaker)** | `order-service` → `payment-service` | Thư viện Circuit Breaker chuẩn công nghiệp (Red Hat). Tự chuyển `CLOSED → OPEN → HALF_OPEN` khi `payment-service` lỗi liên tiếp → **fail-fast**, kết hợp **Saga Compensation** hoàn tồn kho tự động (*Availability Tactics: Detect + Recover* — Slide 02). | Khi `payment-service` treo/sập, mọi request đặt hàng bị treo chờ timeout gây lỗi dây chuyền (*cascading failure*). |

### 2.4. Tầng Giám sát (Observability — Câu 4)
| Công nghệ / Thư viện | Dùng ở đâu | Ý nghĩa & Lý do chọn (WHY) | Nếu KHÔNG có thì sao? |
| :--- | :--- | :--- | :--- |
| **OpenTelemetry SDK** (`@opentelemetry/*`) | `services/shared/tracing.js` & `observability.js` | Chuẩn mở trung lập (không vendor lock-in). Tự động tạo `trace_id`/`span_id`, truyền header **W3C `traceparent`** xuyên qua cả HTTP lẫn RabbitMQ headers, xuất OTLP về Jaeger. | Không thể nối được hành trình của 1 request đi qua 5–6 services độc lập. |
| **Jaeger (`:16686`)** | Distributed Tracing UI | Hiển thị cây **Waterfall Trace** cho biết chính xác từng bước tốn bao nhiêu ms và service nào gây lỗi. | Rất khó tìm nút thắt cổ chai (*bottleneck*) trong hệ thống phân tán. |
| **`prom-client` + Prometheus (`:9090`)** | `/metrics` ở mọi service | Thu thập số liệu chuỗi thời gian chuẩn **RED** (*Rate, Errors, Duration*) — `http_requests_total`, `http_request_duration_seconds`. | Không đo được RPS, tỷ lệ lỗi 4xx/5xx, hay latency p95 theo thời gian. |
| **Loki + Promtail** | Thu gom Docker container stdout | Gom **Structured JSON Logs** (đều gắn sẵn `trace_id`, `span_id`, `service`, `host`) tập trung tại 1 nơi, lọc cực nhanh theo `trace_id`. | Phải chạy `docker logs` từng container riêng lẻ để ghép lỗi bằng tay. |
| **Grafana (`:3000`)** | Dashboard hợp nhất | Tự động nạp sẵn (**provisioning**) cả 3 nguồn Prometheus + Loki + Jaeger vào 1 dashboard duy nhất; click `TraceID` trong log nhảy thẳng sang Jaeger! | Phải mở 3–4 công cụ rời rạc, khó quan sát toàn cảnh sức khỏe hệ thống. |

### 2.5. Tầng Hạ tầng & Kiểm thử
| Công nghệ / Thư viện | Dùng ở đâu | Ý nghĩa & Lý do chọn (WHY) |
| :--- | :--- | :--- |
| **Docker & Docker Compose** | `docker-compose.yml` + `Dockerfile` từng service | Cô lập môi trường chạy, dựng trọn 16–17 containers chỉ bằng 1 lệnh (`docker compose up -d --build`), hỗ trợ `--scale` (Câu 3) và `--profile coupon` (Câu 5). |
| **`node --test`** | `coupon-service/tests/`, `order-service/tests/` | Test runner có sẵn trong Node.js 20, chạy Unit Test trên tầng `domain/` thuần mà **không cần DB/mạng** (đúng tinh thần *Clean Architecture* — Slide 01 & *Testability* — Slide 02). |
| **Kubernetes HPA manifest** | `k8s/product-hpa.yaml` | Minh họa chuẩn production cho cơ chế **Auto-scaling theo CPU** (Câu 1 & Câu 3) song hành với lệnh scale thực tế trên Docker Compose. |
