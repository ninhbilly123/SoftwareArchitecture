# Câu 16 — Event-Driven Architecture (EDA): Góc nhìn giám sát (Observability) *(Bản bám sát 5 Slide)*

> **Đề bài:** Vẽ sơ đồ góc nhìn giám sát (observability) (logging và tracing) và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần hỗ trợ giám sát của hệ thống thiết kế theo kiến trúc Event-Driven trong bài thực hành. Giải thích các bước cần thực hiện để log, trace, và monitor các sự kiện từ lúc phát sinh đến lúc được xử lý. *(Sinh viên nộp kèm bản in một số câu lệnh cần thiết để xem kết quả giám sát, và một số giao diện hiển thị kết quả.)*

**Định vị lý thuyết theo 5 Slide:**
- **Góc nhìn (Slide 05 — Rozanski & Woods):** *Operational Viewpoint* (*Operational Monitoring and Control, Performance Monitoring, Alerting*) + *Development Viewpoint* (*Instrumentation*) + *Aspects Style* (Slide 03 — crosscutting concern).
- **Tactics & NFRs (Slide 02, 05):** *Availability — Detect Faults: Monitor* (phát hiện nghẽn consumer lag, message vào DLQ để giảm **MTTR**), *Testability — Observe System State*, và kỹ thuật *Convert NFRs to functionality* (Slide 05: truyền header W3C `traceparent` xuyên Message Broker bất đồng bộ).
- **Demo chạy được:** [event_driven_demo.py](../demos/event_driven_demo.py).

---

## 1. Thách thức đặc thù & Design Rationale (Slide 01)

Trong hệ thống **Event-Based / Implicit Invocation (Slide 04)**, Producer kết thúc HTTP ngay khi trả `202 Accepted` trong khi 3 consumers vẫn chạy bất đồng bộ về sau:
- Phải truyền **`traceparent` (`trace_id`, `span_id`) + `event_id`** trong **header của Kafka/RabbitMQ message** (context propagation xuyên broker).
- Phải dùng **Span Link** (hoặc child span) để nối producer span và consumer span.
- Phải giám sát 3 chỉ số đặc trưng của EDA: **`kafka_consumergroup_lag`**, **`DLQ message count`**, và **`duplicate/retry rate`**.

---

## 2. Sơ đồ góc nhìn giám sát (Operational Viewpoint — EDA Observability)

```mermaid
flowchart TB
    subgraph Pipeline["Order Event Pipeline (Instrumented với OpenTelemetry SDK)"]
        API["Order Ingestion API<br/>(Tạo trace_id, event_id;<br/>Inject vào Kafka Header)"]
        KAFKA["Apache Kafka / RabbitMQ<br/>(order.created, order.dlq)<br/>Giữ nguyên header traceparent"]
        C_INV["Inventory Consumer<br/>(Extract traceparent -> span<br/>+ JSON log + idempotency metric)"]
        C_BILL["Billing Consumer<br/>(Extract traceparent -> span + JSON log)"]
        C_NOTI["Notification Consumer<br/>(Extract traceparent -> span + JSON log)"]
    end

    subgraph Collectors["Tầng thu thập telemetry (Pipes / Collectors)"]
        OTEL["OpenTelemetry Collector<br/>(OTLP gRPC :4317)"]
        PROMTAIL["Promtail / Fluent Bit<br/>(Thu thập stdout JSON logs)"]
        KEXP["kafka-exporter (:9308)<br/>(Xuất kafka_consumergroup_lag, DLQ size)"]
    end

    subgraph Storage["Telemetry Repositories"]
        JAEGER[("Jaeger / Grafana Tempo<br/>(Traces Producer->Broker->Consumers)")]
        LOKI[("Grafana Loki / ELK<br/>(JSON Logs theo trace_id, event_id)")]
        PROM[("Prometheus TSDB<br/>(Scrape kafka-exporter + /metrics)")]
    end

    subgraph UI["Operational Monitoring, Control & Alerting"]
        GRAF["Grafana Dashboards (:3000)<br/>(Lag chart, Throughput, DLQ alert, Log-Trace link)"]
        ALERT["Alertmanager<br/>(Cảnh báo: Lag > 1000 hoặc DLQ > 0)"]
        KUI["Kafka UI / RabbitMQ UI<br/>(Soi trực tiếp offset & DLQ payload)"]
    end

    API -- "Publish + Header traceparent" --> KAFKA
    KAFKA -- "Deliver + Header traceparent" --> C_INV & C_BILL & C_NOTI

    API & C_INV & C_BILL & C_NOTI -- "OTLP Spans (:4317)" --> OTEL --> JAEGER
    API & C_INV & C_BILL & C_NOTI -. "stdout JSON logs" .-> PROMTAIL --> LOKI
    KAFKA -. "Poll offsets/metadata" .-> KEXP --> PROM
    API & C_INV & C_BILL -. "Expose /metrics" .-> PROM

    JAEGER & LOKI & PROM --> GRAF
    PROM --> ALERT
    KAFKA -. "Inspect UI" .-> KUI
```

---

## 3. Các bước log, trace và monitor sự kiện từ lúc phát sinh đến lúc được xử lý

### A. Logging (Structured JSON Logs)
1. **Bước 1 — Chuẩn hóa schema log:** Mọi service ghi JSON 1 dòng ra `stdout` gồm: `ts`, `level`, `service`, `trace_id`, `span_id`, `event_id`, `topic`, `offset`, `msg`.
2. **Bước 2 — Ghi log tại các điểm chuyển giao:** Producer log lúc validate lỗi (`ERROR -> DLQ`) và lúc publish (`INFO -> offset`); Consumer log lúc nhận, lúc chặn trùng lặp (`WARN Duplicate event ignored`), lúc ghi DB xong, hoặc khi retry lỗi.
3. **Bước 3 — Gom log tập trung:** Promtail/Fluent Bit đẩy về **Loki / Elasticsearch** → lọc xuyên toàn pipeline bằng 1 `trace_id` hoặc `event_id`.

### B. Tracing (Truy vết phân tán xuyên Broker)
1. **Bước 1 — Tạo Root Span ở Producer:** `order-ingestion-api` tạo root span `POST /api/orders` và span `kafka.publish order.created`.
2. **Bước 2 — Context Injection vào Message Header:** OTel SDK nhét header W3C `traceparent: 00-<trace_id>-<span_id>-01` vào Kafka/RabbitMQ headers (không làm bẩn business payload).
3. **Bước 3 — Context Extraction ở Consumers:** Consumer trích xuất `traceparent`, tạo span con / **Span Link** `kafka.process order.created` nối chung `trace_id`.
4. **Bước 4 — Phân tích trên Jaeger/Tempo:** Nhìn rõ thời gian validate, **thời gian chờ trong hàng đợi Broker (queue wait)**, và thời gian xử lý của từng consumer.

### C. Monitoring & Alerting (*Detect Faults: Monitor*)
1. **Bước 1 — Export Broker Metrics:** `kafka-exporter` (hoặc RabbitMQ Prometheus plugin) xuất `kafka_consumergroup_lag = latest_offset - committed_offset`.
2. **Bước 2 — Export App Metrics:** Tốc độ publish/consume (events/s), số lỗi validate, số message vào `order.dlq`, số duplicate bị chặn, thời gian xử lý p95.
3. **Bước 3 — Thiết lập Alert Rules (Alertmanager):**
   - `ConsumerLagHigh`: lag > 1,000 trong 5 phút → trigger KEDA / báo trực vận hành.
   - `DLQNotEmpty`: `order.dlq` tăng > 0 → kiểm tra dữ liệu lỗi/bug ngay.
   - `ConsumerDown`: không có member hoạt động trong consumer group.

---

## 4. Bản in câu lệnh xem kết quả giám sát & Output thật

```bash
# 1. Kiem tra Consumer Group Lag tren Kafka
docker compose exec kafka kafka-consumer-groups.sh \
  --bootstrap-server kafka:9092 --describe --all-groups

# 2. Soi noi dung message loi nam trong Dead Letter Queue (order.dlq)
docker compose exec kafka kafka-console-consumer.sh \
  --bootstrap-server kafka:9092 --topic order.dlq --from-beginning --max-messages 5

# 3. Loc toan bo JSON log theo trace_id xuyen tu API -> Broker -> Consumers
docker compose logs --no-log-prefix | grep "5796b91f2f27468d" | jq .

# 4. Truy van Loki & Prometheus kafka-exporter
logcli query '{service=~".*consumer|order-ingestion-api"} | json | event_id="EVT-89218316"'
curl -s http://localhost:9308/metrics | grep kafka_consumergroup_lag

# 5. Chay demo sinh logs + trace_id + lag + DLQ
python3 demos/event_driven_demo.py
```

*Trích output thật từ `python3 demos/event_driven_demo.py`:*
```text
Lag truoc xu ly: {'inventory-group:order.created': 2, 'billing-group:order.created': 2, 'notify-group:order.created': 2}
{"level": "INFO", "service": "inventory-consumer", "trace_id": "5796b91f2f27468d", "event_id": "EVT-89218316", "msg": "Inventory updated", "offset": 0, "stock": {"P001": 8, "P002": 3}}
{"level": "WARN", "service": "inventory-consumer", "trace_id": "5796b91f2f27468d", "event_id": "EVT-89218316", "msg": "Duplicate event ignored (idempotent)"}
Lag sau xu ly:  {'inventory-group:order.created': 0, 'billing-group:order.created': 0, 'notify-group:order.created': 0}
DLQ messages: 1
```

---

## 5. Minh họa giao diện hiển thị kết quả giám sát (Bản in đính kèm)

```text
+===========================================================================+
| GRAFANA — Event-Driven Pipeline Dashboard (Operational Viewpoint)         |
+===========================================================================+
| [Events Published/s]  | [Consumer Lag (Total)]  | [DLQ Messages]          |
|   ▁▃▅▇▆▅  (125/s)     |   2 -> 0 (Healthy)      |   [ 1 ]  <-- ALERT!     |
+-----------------------+-------------------------+-------------------------+
| Consumer Group Lag:                                                       |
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

1. **Vị trí lý thuyết (Slide 02, 03, 05):** *Operational Viewpoint* (Monitoring, Control, Alerting) + *Development Instrumentation*; hiện thực Tactic *Detect Faults: Monitor* để giảm **MTTR**.
2. **Sơ đồ công cụ:** API + Consumers (OTel SDK) → **OTel Collector** → **Jaeger/Tempo**; stdout JSON → **Promtail** → **Loki**; Kafka + **`kafka-exporter`** → **Prometheus** → **Grafana + Alertmanager** (+ **Kafka UI**).
3. **Trace xuyên Broker:** Producer inject W3C `traceparent` vào Kafka header → Consumer extract tạo child span / **Span Link** chung `trace_id`.
4. **3 nhóm chỉ số sống còn:** `kafka_consumergroup_lag`, `DLQ count` (>0 cảnh báo ngay), và `duplicate/retry count`.

## Checklist tài liệu in cần nộp kèm (Câu 16)
- [ ] Bản in câu lệnh xem giám sát (`kafka-consumer-groups.sh`, `kafka-console-consumer` DLQ, `grep trace_id`, `curl :9308/metrics`).
- [ ] Bản in giao diện hiển thị kết quả (Grafana Consumer Lag/DLQ, Jaeger waterfall trace, hoặc Kafka UI).
