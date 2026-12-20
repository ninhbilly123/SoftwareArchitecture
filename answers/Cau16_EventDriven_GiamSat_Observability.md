# Câu 16 — Event-Driven Architecture (EDA): Góc nhìn giám sát (Observability)

> **Đề bài:** Vẽ sơ đồ góc nhìn giám sát (observability) (logging và tracing) và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần hỗ trợ giám sát của hệ thống thiết kế theo kiến trúc Event-Driven trong bài thực hành. Giải thích các bước cần thực hiện để log, trace, và monitor các sự kiện từ lúc phát sinh đến lúc được xử lý. *(Sinh viên nộp kèm bản in một số câu lệnh cần thiết để xem kết quả giám sát, và một số giao diện hiển thị kết quả.)*

**Demo chạy được:** [event_driven_demo.py](../demos/event_driven_demo.py) (`python3 demos/event_driven_demo.py`).

---

## 1. Thách thức đặc thù khi giám sát hệ thống Event-Driven

Khác với REST đồng bộ, trong EDA một sự kiện đi qua **Message Broker bất đồng bộ**:
- HTTP request kết thúc ngay khi trả `202 Accepted`, nhưng **3 consumers vẫn tiếp tục xử lý sau đó**.
- Phải truyền **`traceparent` (`trace_id`, `span_id`) + `event_id` trong header của Kafka/RabbitMQ message** (context propagation xuyên broker).
- Phải theo dõi **metrics riêng của EDA**: `Consumer Lag`, `DLQ Message Count`, `Duplicate Event Count`, và thời gian xử lý end-to-end (*emit → consume*).

---

## 2. Sơ đồ góc nhìn giám sát (Observability View — EDA)

```mermaid
flowchart TB
    subgraph Pipeline["Order Event Pipeline (Instrumented với OpenTelemetry SDK)"]
        API["Order Ingestion API<br/>(Tạo trace_id, event_id;<br/>Inject vào Kafka Header)"]
        KAFKA["Apache Kafka / RabbitMQ<br/>(order.created, order.dlq)<br/>Giữ nguyên header traceparent"]
        C_INV["Inventory Consumer<br/>(Extract traceparent -> child span<br/>+ JSON log + idempotency metric)"]
        C_BILL["Billing Consumer<br/>(Extract traceparent -> child span<br/>+ JSON log)"]
        C_NOTI["Notification Consumer<br/>(Extract traceparent -> child span<br/>+ JSON log)"]
    end

    subgraph Collectors["Tầng thu thập telemetry"]
        OTEL["OpenTelemetry Collector<br/>(OTLP gRPC :4317)"]
        PROMTAIL["Promtail / Fluent Bit<br/>(Thu thập stdout JSON logs)"]
        KEXP["kafka-exporter (:9308)<br/>(Xuất kafka_consumergroup_lag,<br/>topic offset, DLQ size)"]
    end

    subgraph Storage["Tầng lưu trữ & truy vấn"]
        JAEGER[("Jaeger / Grafana Tempo<br/>(Lưu Trace/Span Producers->Broker->Consumers)")]
        LOKI[("Grafana Loki / ELK<br/>(Lưu JSON log theo trace_id, event_id)")]
        PROM[("Prometheus TSDB<br/>(Scrape kafka-exporter + /metrics)")]
    end

    subgraph UI["Tầng hiển thị & cảnh báo"]
        GRAF["Grafana Dashboards<br/>(Lag chart, Throughput, DLQ alert, Log-Trace link)"]
        ALERT["Alertmanager<br/>(Cảnh báo: Lag > 1000 hoặc DLQ > 0)"]
        KUI["Kafka UI / RabbitMQ UI<br/>(Soi trực tiếp offset & DLQ payload)"]
    end

    API -- "Publish + Header traceparent" --> KAFKA
    KAFKA -- "Deliver + Header traceparent" --> C_INV & C_BILL & C_NOTI

    API & C_INV & C_BILL & C_NOTI -- "OTLP Spans (:4317)" --> OTEL --> JAEGER
    API & C_INV & C_BILL & C_NOTI -. "stdout JSON logs" .-> PROMTAIL --> LOKI
    KAFKA -. "Poll metadata/offsets" .-> KEXP --> PROM
    API & C_INV & C_BILL -. "Expose /metrics" .-> PROM

    JAEGER & LOKI & PROM --> GRAF
    PROM --> ALERT
    KAFKA -. "Inspect UI" .-> KUI
```

---

## 3. Các bước log, trace và monitor sự kiện từ lúc phát sinh đến lúc được xử lý

### A. Logging (Ghi nhật ký có cấu trúc JSON)
1. **Bước 1 — Chuẩn hóa schema log:** Mọi thành phần (API, Broker log, Consumers) in JSON 1 dòng ra `stdout` gồm các trường bắt buộc: `ts`, `level`, `service`, `trace_id`, `span_id`, `event_id`, `topic`, `offset`, `msg`.
2. **Bước 2 — Log tại các điểm chuyển giao quan trọng:**
   - Producer API: log khi validate lỗi (`ERROR -> DLQ`) hoặc khi publish thành công (`INFO -> topic, offset`).
   - Consumers: log khi bắt đầu xử lý, khi **bỏ qua trùng lặp** (`WARN Duplicate event ignored`), khi xử lý xong, hoặc khi retry thất bại.
3. **Bước 3 — Gom log tập trung:** Promtail/Fluent Bit đọc container stdout và đẩy về **Loki** / **Elasticsearch**, cho phép tra cứu toàn bộ hành trình 1 đơn chỉ bằng `trace_id` hoặc `event_id`.

### B. Tracing (Truy vết phân tán xuyên Broker)
1. **Bước 1 — Khởi tạo Root Span ở Producer:** `order-ingestion-api` mở span `POST /api/orders` (sinh `trace_id` 16/32 hex) và span con `kafka.publish order.created`.
2. **Bước 2 — Context Injection vào Message Header:** Trước khi gửi vào Kafka/RabbitMQ, OTel SDK nhét header W3C `traceparent: 00-<trace_id>-<span_id>-01` vào metadata của message (không làm bẩn business payload).
3. **Bước 3 — Context Extraction ở Consumers:** Khi từng consumer kéo message ra, OTel SDK trích xuất `traceparent`, tạo span con (`kafka.process order.created`) nối vào cùng `trace_id` (thường dùng **Span Link** cho xử lý batch bất đồng bộ).
4. **Bước 4 — Xuất về Collector & xem Waterfall:** OTel Collector gửi về **Jaeger/Tempo**, hiển thị rõ: API tốn bao nhiêu ms, sự kiện **chờ trong Kafka queue** bao lâu, và consumer nào xử lý chậm nhất.

### C. Monitoring (Giám sát Metrics & Cảnh báo)
1. **Bước 1 — Thu thập broker metrics bằng `kafka-exporter` (hoặc RabbitMQ Prometheus plugin):** Quan trọng nhất là **`kafka_consumergroup_lag`** (`latest_offset - committed_offset`).
2. **Bước 2 — Thu thập application metrics:** Tốc độ publish/consume (events/sec), tỷ lệ lỗi validate, số message vào **`order.dlq`**, số lần duplicate bị chặn (idempotency hits), và thời gian xử lý (*processing duration p95*).
3. **Bước 3 — Thiết lập cảnh báo (Alertmanager):**
   - `ConsumerLagHigh`: lag > 1,000 trong 5 phút → cần **scale consumer**.
   - `DLQNotEmpty`: `order.dlq` có message mới (> 0) → kiểm tra lỗi schema/code ngay.
   - `ConsumerDown`: không có active member trong `inventory-group`.

---

## 4. Bản in câu lệnh xem kết quả giám sát & Output thật

```bash
# 1. Kiem tra Consumer Group Lag truc tiep tren Kafka
docker compose exec kafka kafka-consumer-groups.sh \
  --bootstrap-server kafka:9092 --describe --all-groups

# 2. Soi noi dung message loi nam trong Dead Letter Queue (order.dlq)
docker compose exec kafka kafka-console-consumer.sh \
  --bootstrap-server kafka:9092 --topic order.dlq --from-beginning --max-messages 5

# 3. Loc toan bo JSON log theo trace_id xuyen tu API -> Broker -> Consumers
docker compose logs --no-log-prefix | grep "5796b91f2f27468d" | jq .

# 4. Truy van Loki bang LogCLI
logcli query '{service=~".*consumer|order-ingestion-api"} | json | event_id="EVT-89218316"'

# 5. Lay metrics Kafka Exporter / Prometheus
curl -s http://localhost:9308/metrics | grep kafka_consumergroup_lag

# 6. Chay demo thuc te
python3 demos/event_driven_demo.py
```

### Kết quả thật từ `python3 demos/event_driven_demo.py`

```text
=== 3. Lag truoc khi consumers xu ly ===
{'inventory-group:order.created': 2, 'billing-group:order.created': 2, 'notify-group:order.created': 2}

=== 4. Consumers poll & xu ly song song ===
{"level": "INFO", "service": "inventory-consumer", "trace_id": "5796b91f2f27468d", "event_id": "EVT-89218316", "msg": "Inventory updated", "offset": 0, "stock": {"P001": 8, "P002": 3}}
{"level": "WARN", "service": "inventory-consumer", "trace_id": "5796b91f2f27468d", "event_id": "EVT-89218316", "msg": "Duplicate event ignored (idempotent)"}
{"level": "INFO", "service": "billing-consumer",   "trace_id": "5796b91f2f27468d", "event_id": "EVT-89218316", "msg": "Invoice generated", "offset": 0, "total": 2400000}
{"level": "INFO", "service": "notification-consumer", "trace_id": "5796b91f2f27468d", "event_id": "EVT-89218316", "msg": "Email queued", "to": "an@example.com"}

=== 5. Lag sau khi xu ly & DLQ count ===
Consumer lag: {'inventory-group:order.created': 0, 'billing-group:order.created': 0, 'notify-group:order.created': 0}
DLQ messages: 1
```

---

## 5. Minh họa giao diện hiển thị kết quả giám sát (Bản in đính kèm)

```text
+===========================================================================+
| GRAFANA — Event-Driven Pipeline Dashboard                                 |
+===========================================================================+
| [Events Published/s]  | [Consumer Lag (Total)]  | [DLQ Messages]          |
|   ▁▃▅▇▆▅  (125/s)     |   2 -> 0 (Healthy)      |   [ 1 ]  <-- ALERT!     |
+-----------------------+-------------------------+-------------------------+
| Consumer Group Lag by Group:                                              |
|  inventory-group : ░░░░░░░░░░░░ 0  (offset 2/2)                           |
|  billing-group   : ░░░░░░░░░░░░ 0  (offset 2/2)                           |
|  notify-group    : ░░░░░░░░░░░░ 0  (offset 2/2)                           |
+---------------------------------------------------------------------------+
| JAEGER TRACE: 5796b91f2f27468d (event_id: EVT-89218316)                   |
|  |== order-ingestion-api: validate & publish (6ms) ==|                    |
|     |== [Kafka queue wait: 18ms] ==|                                      |
|        |== inventory-consumer: update stock (4ms) ==|                     |
|        |== billing-consumer: generate invoice (5ms) ==|                   |
|        |== notification-consumer: queue email (3ms) ==|                   |
+===========================================================================+
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Observability EDA:** API + Consumers gắn **OTel SDK** → **OTel Collector** → **Jaeger/Tempo** (Tracing); stdout JSON logs → **Promtail** → **Loki**; Broker + **`kafka-exporter`** → **Prometheus** → **Grafana + Alertmanager** (+ **Kafka UI**).
2. **Trace xuyên Broker:** API tạo `trace_id`/`event_id` → **inject `traceparent` vào Kafka header** → Consumer **extract `traceparent`** tạo child span / span link.
3. **3 nhóm chỉ số bắt buộc monitor:** `kafka_consumergroup_lag` (độ trễ), `DLQ count` (dữ liệu lỗi > 0 là cảnh báo), và `duplicate/retry count` (idempotency).

## Checklist tài liệu in cần nộp kèm (Câu 16)
- [ ] Bản in câu lệnh xem giám sát (`kafka-consumer-groups.sh`, `kafka-console-consumer` DLQ, `grep trace_id`, `curl :9308/metrics`).
- [ ] Bản in giao diện hiển thị kết quả (Grafana dashboard Consumer Lag/DLQ, Jaeger trace waterfall, hoặc Kafka UI).
