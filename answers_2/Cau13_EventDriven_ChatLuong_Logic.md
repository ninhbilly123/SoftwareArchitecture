# Câu 13 — Event-Driven Architecture (EDA): Đặc tính chất lượng, Kiểm thử & Góc nhìn logic *(Bản bám sát 5 Slide)*

> **Đề bài:** Liệt kê các đặc tính chất lượng mong muốn đạt được với kiến trúc Event-Driven trong bài thực hành. Giải thích phương pháp kiểm tra các đặc tính chất lượng này. Vẽ sơ đồ góc nhìn logic và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của kiến trúc Event-Driven trong bài thực hành. *(Sinh viên nộp kèm bản in giao diện nhập dữ liệu vào hệ thống, và bản in cây thư mục mã nguồn hệ thống.)*

**Định vị lý thuyết theo 5 Slide:**
- **Phong cách nền tảng (Slide 04):** **Event-Based Style / Implicit Invocation** (component phát sự kiện thay vì gọi thủ tục trực tiếp; hệ thống/broker tự gọi ngầm định các thành phần đã đăng ký).
- **Góc nhìn (Slide 01, 03, 05):** *Logical View* (4+1) / *Functional Viewpoint* (Rozanski & Woods) / *Component-and-Connector (C&C) View — Publish-Subscribe Style* (Producer *Publish Port → Announce Role*; Consumer *Listen Role → Subscribe Port* — Slide 03).
- **Hệ thống minh họa (Order Event Pipeline):** `Order Ingestion API` → Schema Validation → `Kafka/RabbitMQ` (`order.created` & `order.dlq`) → 3 Consumer Groups độc lập (`inventory`, `billing`, `notification`).
- **Demo chạy được:** [event_driven_demo.py](../demos/event_driven_demo.py).

---

## 1. Các đặc tính chất lượng mong muốn, Tactics (Slide 02) & Phương pháp kiểm tra

| Đặc tính chất lượng (ISO 25010) | Mục tiêu đo lường (Response Measure) | Architectural Tactics (Slide 02) | Phương pháp & Công cụ kiểm tra |
| :--- | :--- | :--- | :--- |
| **1. Modifiability / Loose Coupling** | Thêm consumer mới (`analytics-consumer`) mà **0 dòng code** trong `Order API` bị sửa. | *Reduce Coupling* (trung gian Event Broker — *Implicit Invocation*), *Defer Binding*. | Đăng ký thêm 1 consumer group subscribe `order.created` → gửi đơn mới → xác minh cả consumer cũ & mới nhận đủ. |
| **2. Scalability & Backpressure** | Hấp thụ tải đỉnh 1,000 req/s vẫn trả `202 Accepted` `< 50ms`; `consumer_lag` giảm về `0` khi scale consumer. | *Manage Resources: Concurrency* (partitions/groups), *Bound Queue Sizes*, *Increase Resources* (KEDA). | Chạy **Apache JMeter / Locust / k6** bắn tải vào `POST /api/orders`, quan sát `kafka_consumergroup_lag` trên Prometheus/Grafana. |
| **3. Availability / Resilience & Durability** | Không mất sự kiện khi 1 consumer crash; dữ liệu lỗi không làm kẹt hàng đợi (*poison pill*). | *Detect Faults (Monitor lag)*, *Recover (Retry + persistent offset)*, *Prevent (DLQ + Idempotency)*. | Tắt `notification-consumer`, gửi 5 đơn → bật lại xác nhận nhận đủ 5 đơn; gửi payload sai → kiểm tra rơi vào `order.dlq`. |
| **4. Performance (Responsiveness)** | API nhập đơn trả phản hồi ngay `< 50ms`, không chờ SMTP/hóa đơn. | *Control Resource Demand*, *Introduce Concurrency* (xử lý nền bất đồng bộ). | Đo latency p95 bằng **JMeter / k6 / Locust** so với luồng đồng bộ. |
| **5. Security (Integrity) & Observability** | 100% payload sai schema bị chặn/đẩy DLQ; gửi trùng `event_id` không trừ kho 2 lần; truy vết xuyên broker qua `trace_id`. | *Verify Message Integrity* (JSON Schema / Registry), *Observe State* (OTel `traceparent`). | Publish trùng `event_id` → kiểm tra log `Duplicate event ignored (idempotent)`; soi `trace_id` trên Jaeger/Loki. |

### Ví dụ Quality Attribute Scenario chuẩn 6 phần (Slide 02)
- **Loại kịch bản:** *Exploratory Scenario (Availability / Resilience & Durability)*
  1. **Stimulus Source:** Lỗi phần mềm hoặc sự cố vận hành.
  2. **Stimulus:** `notification-consumer` ngừng hoạt động 10 phút trong khi hệ thống tiếp tục nhận đơn hàng.
  3. **Environment:** Giờ cao điểm (100 đơn/phút).
  4. **Artifact:** `Order Ingestion API`, `Kafka Broker`, và 3 Consumer Groups.
  5. **Response:** `Order API`, `inventory-consumer` và `billing-consumer` vẫn chạy bình thường; Kafka giữ bền vững sự kiện trên đĩa theo offset; khi `notification-consumer` bật lại sẽ đọc bù từ committed offset.
  6. **Response Measure:** `0` sự kiện bị mất, `consumer_lag` trở về `0` trong `< 1 phút` sau khi bật lại.

**Design Rationale (`{Elements, Form, Rationale}` — Slide 01):** Chọn EDA cho quy trình sau đặt hàng (kho, hóa đơn, email) để giảm coupling và hấp thụ đỉnh tải; đánh đổi là phải chấp nhận *eventual consistency*, viết consumer **idempotent**, và đầu tư Observability xuyên broker.

---

## 2. Sơ đồ góc nhìn logic (Functional Viewpoint / C&C Publish-Subscribe View)

```mermaid
flowchart LR
    UI["Web / Mobile Client<br/>(React Form nhập đơn hàng)"]

    subgraph ProducerSide["Producer & Validation Layer"]
        API["Order Ingestion API<br/>(FastAPI / Spring Boot)<br/>Validate Pydantic / JSON Schema<br/>Gắn event_id & trace_id"]
        SR["Schema Registry<br/>(Confluent / JSON Schema)<br/>Tactic: Verify Integrity"]
    end

    subgraph BrokerLayer["Event Distributor Connector (Apache Kafka / RabbitMQ — Pub-Sub)"]
        T_OK[["Topic: order.created<br/>(3 partitions, persistent log)"]]
        T_DLQ[["Dead Letter Queue: order.dlq<br/>(Cách ly poison pill / input lỗi)"]]
    end

    subgraph Consumers["Independent Consumer Groups (Implicit Invocation — Listen Roles)"]
        C_INV["Inventory Consumer<br/>(Python/Go Worker)<br/>Idempotent check + trừ kho"]
        C_BILL["Billing Consumer<br/>(Java/Node Worker)<br/>Tính tổng & sinh hóa đơn"]
        C_NOTI["Notification Consumer<br/>(Node/Python Worker)<br/>Gửi email xác nhận"]
        C_DLQ["DLQ Monitor / Alert Worker<br/>(Cảnh báo & replay sau sửa lỗi)"]
    end

    subgraph Stores["Data Stores riêng của từng Consumer"]
        DB_INV[("inventory_db<br/>(PostgreSQL + processed_events)")]
        DB_BILL[("billing_db<br/>(PostgreSQL)")]
        SMTP["SMTP / Email Service<br/>(Mailpit / Resend)"]
    end

    UI -- "POST /api/orders (JSON)" --> API
    API -. "Validate contract" .-> SR
    API -- "Publish Port -> Announce (202 Accepted)" --> T_OK
    API -- "Invalid -> Publish DLQ" --> T_DLQ

    T_OK -- "Listen: inventory-group" --> C_INV --> DB_INV
    T_OK -- "Listen: billing-group" --> C_BILL --> DB_BILL
    T_OK -- "Listen: notify-group" --> C_NOTI --> SMTP
    T_DLQ --> C_DLQ
```

---

## 3. Cây thư mục mã nguồn — Development View (Bản in đính kèm)

```text
shopmini-event-driven/
├── schemas/
│   └── order_created.v1.json          # Hợp đồng sự kiện JSON Schema
├── services/
│   ├── order-ingestion-api/           # Producer API: validate -> publish order.created / order.dlq
│   │   ├── app/{validator.py, producer.py, main.py}
│   │   └── Dockerfile
│   ├── inventory-consumer/            # Group inventory-group (idempotent + inventory_db)
│   ├── billing-consumer/              # Group billing-group (hóa đơn + billing_db)
│   └── notification-consumer/         # Group notify-group (email SMTP)
├── infra/
│   ├── docker-compose.yml             # Kafka KRaft (hoặc RabbitMQ), PG, Prometheus, Grafana, Jaeger
│   └── observability/                 # OTel Collector, Promtail, Loki, Grafana dashboards
└── tests/
    ├── test_validation.py             # Test input hợp lệ & sai -> DLQ
    └── test_idempotency.py            # Test at-least-once duplicate & consumer recovery
```

---

## 4. Minh họa giao diện nhập dữ liệu (Bản in đính kèm)

```text
+=======================================================================+
|  ShopMini — Form Nhập Đơn Hàng (Event-Driven Ingestion UI)            |
+=======================================================================+
|  Mã đơn hàng     : [ ORD-1001            ]                            |
|  Email khách hàng: [ an@example.com      ]                            |
|  Sản phẩm (SKU)  : [ P001 - Bàn phím cơ  ▼ ]                          |
|  Số lượng        : [ 2 ]    Đơn giá (VND): [ 1200000 ]                |
|  [  GỬI ĐƠN HÀNG (POST /api/orders)  ]                                |
+-----------------------------------------------------------------------+
|  Phản hồi: 202 Accepted (Đưa vào hàng đợi xử lý trong 14 ms)          |
|  Event ID : EVT-89218316  |  Topic: order.created  |  Offset: 0       |
|  Trace ID : 5796b91f2f27468d                                          |
+=======================================================================+
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Phong cách gốc (Slide 03, 04):** **Event-Based / Implicit Invocation** — *C&C Publish-Subscribe* (`announce` / `listen` roles qua Kafka/RabbitMQ).
2. **5 Quality Attributes & Tactics (Slide 02):** Loose Coupling (*Reduce Coupling*), Scalability/Backpressure (*Concurrency, KEDA*), Resilience/Durability (*Persistent offset, Retry, DLQ*), Responsiveness (`202 Accepted < 50ms`), Integrity & Observability (*Schema Registry, Idempotency, OTel `trace_id`*).
3. **QA Scenario mẫu (6 phần):** `notification-consumer` tắt 10 phút → các consumer khác vẫn chạy, bật lại đọc bù từ offset, `0` sự kiện mất, lag về `0` `<1 phút`.
4. **Logical View:** Client → Order API (Pydantic/Schema Registry) → Kafka (`order.created` & `order.dlq`) → 3 Consumer Groups độc lập (`inventory`, `billing`, `notification`) + DLQ Monitor.

## Checklist tài liệu in cần nộp kèm (Câu 13)
- [ ] Bản in giao diện nhập dữ liệu (form đơn hàng + phản hồi `202 Accepted`).
- [ ] Bản in cây thư mục mã nguồn (`tree -L 3`).
- [ ] (Tùy chọn cộng điểm) Bản in output từ `python3 demos/event_driven_demo.py`.
