# Câu 13 — Event-Driven Architecture (EDA): Đặc tính chất lượng, Kiểm thử & Góc nhìn logic

> **Đề bài:** Liệt kê các đặc tính chất lượng mong muốn đạt được với kiến trúc Event-Driven trong bài thực hành. Giải thích phương pháp kiểm tra các đặc tính chất lượng này. Vẽ sơ đồ góc nhìn logic và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của kiến trúc Event-Driven trong bài thực hành. *(Sinh viên nộp kèm bản in giao diện nhập dữ liệu vào hệ thống, và bản in cây thư mục mã nguồn hệ thống.)*

**Hệ thống minh họa xuyên suốt Câu 13–16:** **Order Event Pipeline** — Tiếp nhận đơn hàng → kiểm tra hợp lệ (JSON Schema / Pydantic) → phát sự kiện `order.created` (hoặc đẩy `order.dlq` nếu lỗi) → các consumer độc lập (`inventory-consumer`, `billing-consumer`, `notification-consumer`) xử lý bất đồng bộ.  
**Demo chạy được:** [event_driven_demo.py](../demos/event_driven_demo.py) (`python3 demos/event_driven_demo.py`).

---

## 1. Các đặc tính chất lượng mong muốn & Phương pháp kiểm tra

| Đặc tính chất lượng | WHAT (Định nghĩa & Mục tiêu) | WHY (Lợi ích trong EDA) | Phương pháp & Công cụ kiểm tra |
| :--- | :--- | :--- | :--- |
| **1. Ghép nối lỏng (Loose Coupling)** | Producer không cần biết có bao nhiêu Consumer hay Consumer đang chạy ở đâu. | Thêm consumer mới (VD: `analytics-consumer`) mà **không sửa code `Order API`**. | Gắn thêm 1 consumer group mới subscribe topic `order.created` → gửi 1 đơn mới → xác minh consumer cũ & mới đều nhận đủ mà không deploy lại Producer. |
| **2. Mở rộng theo tải (Scalability & Backpressure)** | Hệ thống hấp thụ được đợt tăng tải đột ngột (spike) mà không sập API đầu vào. | Broker đóng vai trò **bộ đệm (buffer)**; tăng số consumer/partition để xử lý song song. | Dùng **k6** bắn 1000 req/s vào `POST /orders` → kiểm tra API vẫn trả `202 Accepted` nhanh; theo dõi `consumer_lag` giảm dần về `0` khi scale consumer. |
| **3. Khả năng chịu lỗi & Bền vững (Resilience & Durability)** | Không mất sự kiện khi 1 consumer tắt hoặc crash tạm thời. | Broker lưu message trên đĩa (offset/ack) và hỗ trợ **DLQ** cho dữ liệu hỏng. | Tắt `notification-consumer`, gửi 5 đơn hàng → bật lại consumer → xác nhận nhận đủ 5 sự kiện (lag về 0). Gửi payload sai → xác nhận rơi vào `order.dlq`. |
| **4. Độ phản hồi nhanh (Responsiveness / Low Latency)** | API nhập đơn trả phản hồi ngay sau khi validate + publish (`< 50ms`), không chờ gửi email/xuất hóa đơn. | Tách tác vụ nặng sang xử lý nền bất đồng bộ. | Đo latency p95 bằng **k6 / Postman** so với cách gọi đồng bộ toàn chuỗi. |
| **5. Khả năng quan sát & Chống trùng (Observability & Idempotency)** | Truy vết được vòng đời sự kiện xuyên broker; gửi lặp không gây trừ kho 2 lần (*at-least-once*). | Hệ thống phân tán bất đồng bộ dễ bị duplicate message hoặc kẹt lag. | Chủ động publish trùng `event_id` → kiểm tra `inventory-consumer` log `Duplicate event ignored`, kho chỉ trừ 1 lần. Kiểm tra `trace_id` xuyên suốt trên Jaeger/Loki. |

**WHEN áp dụng EDA:** Khi 1 sự kiện nghiệp vụ kích hoạt nhiều tác vụ phụ độc lập (cập nhật kho, hóa đơn, email, analytics), tải đầu vào dao động mạnh, và chấp nhận tính nhất quán sau cùng (**eventual consistency**).

---

## 2. Sơ đồ góc nhìn logic (Logical View — Pub/Sub Event-Driven)

```mermaid
flowchart LR
    UI["Web / Mobile Client<br/>(React / Form nhập đơn hàng)"]

    subgraph ProducerSide["Producer & Validation Layer"]
        API["Order Ingestion API<br/>(FastAPI / Spring Boot)<br/>Validate JSON Schema / Pydantic<br/>Gắn event_id & trace_id"]
        SR["Schema Registry<br/>(Confluent / Avro / JSON Schema)<br/>Quản lý phiên bản sự kiện"]
    end

    subgraph BrokerLayer["Event Broker / Backbone (Apache Kafka / RabbitMQ)"]
        T_OK[["Topic: order.created<br/>(Nhiều partitions, persistent log)"]]
        T_DLQ[["Dead Letter Queue: order.dlq<br/>(Chứa message lỗi schema/retry fail)"]]
    end

    subgraph Consumers["Consumer Groups độc lập (Subscribing)"]
        C_INV["Inventory Consumer<br/>(Python/Go Worker)<br/>Idempotent check + trừ tồn kho"]
        C_BILL["Billing Consumer<br/>(Java/Node Worker)<br/>Sinh hóa đơn & tính tổng"]
        C_NOTI["Notification Consumer<br/>(Node/Python Worker)<br/>Gửi email xác nhận"]
        C_DLQ["DLQ Monitor / Alert Worker<br/>(Cảnh báo & xử lý lại thủ công)"]
    end

    subgraph Stores["Stores riêng của từng Consumer"]
        DB_INV[("inventory_db<br/>(PostgreSQL + processed_events)")]
        DB_BILL[("billing_db<br/>(PostgreSQL)")]
        SMTP["SMTP / Email Service<br/>(Mailhog / Resend)"]
    end

    UI -- "POST /api/orders (JSON)" --> API
    API -. "Kiểm tra hợp đồng schema" .-> SR
    API -- "Hợp lệ -> Publish (202 Accepted)" --> T_OK
    API -- "Không hợp lệ -> Publish lỗi" --> T_DLQ

    T_OK -- "Group: inventory-group" --> C_INV --> DB_INV
    T_OK -- "Group: billing-group" --> C_BILL --> DB_BILL
    T_OK -- "Group: notify-group" --> C_NOTI --> SMTP
    T_DLQ --> C_DLQ
```

### Bảng trách nhiệm & công nghệ từng thành phần

| Thành phần | Trách nhiệm chính | Công nghệ đề xuất |
| :--- | :--- | :--- |
| **Order Ingestion API (Producer)** | Tiếp nhận input, validate schema, sinh `event_id`/`trace_id`, đẩy vào broker và trả `202 Accepted`. | Python **FastAPI** (+ Pydantic) / Spring Boot |
| **Schema Registry** | Kiểm soát định dạng sự kiện (`OrderCreated v1`), tránh breaking change giữa Producer & Consumer. | Confluent Schema Registry / JSON Schema file |
| **Event Broker** | Lưu đệm bền vững, phân phối sự kiện song song cho nhiều consumer group. | **Apache Kafka** (throughput cao, replay) hoặc **RabbitMQ** (routing linh hoạt) |
| **Dead Letter Queue (DLQ)** | Hứng các message không hợp lệ hoặc xử lý lỗi quá số lần retry để tránh chặn hàng đợi (*poison pill*). | Topic `order.dlq` / RabbitMQ DLX |
| **Consumers (Independent Groups)** | Mỗi nhóm xử lý một mối quan tâm riêng, quản lý **offset/ACK** và **idempotency** độc lập. | Python / Go / Node.js workers |

---

## 3. Cây thư mục mã nguồn (Bản in đính kèm)

```text
shopmini-event-driven/
├── schemas/
│   └── order_created.v1.json          # JSON Schema kiểm tra hợp lệ đầu vào
├── services/
│   ├── order-ingestion-api/           # Producer API: POST /api/orders -> Kafka/RabbitMQ
│   │   ├── app/
│   │   │   ├── validator.py           # Kiểm tra schema + business rules cơ bản
│   │   │   ├── producer.py            # Publish order.created / order.dlq (kèm trace_id)
│   │   │   └── main.py
│   │   └── Dockerfile
│   ├── inventory-consumer/            # Group inventory-group (idempotent + DB)
│   ├── billing-consumer/              # Group billing-group (tính tổng & lưu hóa đơn)
│   └── notification-consumer/         # Group notify-group (gửi email bất đồng bộ)
├── infra/
│   ├── docker-compose.yml             # Kafka/KRaft (hoặc RabbitMQ), PG, Prometheus, Grafana, Jaeger
│   └── observability/                 # Config OTel Collector, Promtail, Loki, Grafana dashboards
└── tests/
    ├── test_validation.py             # Test input hợp lệ & sai -> DLQ
    └── test_idempotency.py            # Test duplicate event & consumer recovery
```

---

## 4. Minh họa giao diện nhập dữ liệu vào hệ thống (Bản in đính kèm)

```text
+=======================================================================+
|  ShopMini — Form Nhập Đơn Hàng (Event-Driven Ingestion UI)            |
+=======================================================================+
|  Mã đơn hàng     : [ ORD-1001            ]                            |
|  Email khách hàng: [ an@example.com      ]                            |
|  Sản phẩm (SKU)  : [ P001 - Bàn phím cơ  ▼ ]                          |
|  Số lượng        : [ 2 ]    Đơn giá (VND): [ 1200000 ]                |
|                                                                       |
|  [  GỬI ĐƠN HÀNG (POST /api/orders)  ]                                |
+-----------------------------------------------------------------------+
|  Phản hồi: 202 Accepted (Đã đưa vào hàng đợi xử lý trong 14 ms)       |
|  Event ID : EVT-89218316  |  Topic: order.created  |  Offset: 0       |
|  Trace ID : 5796b91f2f27468d (Dùng để tra cứu tiến trình xử lý)       |
+=======================================================================+
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **5 đặc tính chất lượng:** Loose Coupling, Scalability/Backpressure (buffer + partition), Resilience/Durability (persistent log + DLQ), Responsiveness (`202 Accepted` nhanh), Observability & Idempotency (*at-least-once*).
2. **Cách kiểm tra:** Thêm consumer mới không sửa Producer; k6 bắn tải theo dõi `consumer_lag`; tắt/bật consumer kiểm tra không mất tin; gửi data lỗi kiểm tra vào DLQ; gửi trùng `event_id` kiểm tra không trừ kho 2 lần.
3. **Logical View:** Client → Order Ingestion API (Schema validation + `trace_id`) → Schema Registry + Broker (**Kafka/RabbitMQ**: `order.created` & `order.dlq`) → 3 Consumer Groups độc lập (`inventory`, `billing`, `notification`) + DLQ Monitor.

## Checklist tài liệu in cần nộp kèm (Câu 13)
- [ ] Bản in giao diện nhập dữ liệu vào hệ thống (form tạo đơn hàng + phản hồi `202 Accepted` có `event_id`/`trace_id`).
- [ ] Bản in cây thư mục mã nguồn (`tree -L 3`).
- [ ] (Tùy chọn cộng điểm) Bản in output từ `python3 demos/event_driven_demo.py`.
