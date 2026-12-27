# Câu 4 — Microservices: Góc nhìn giám sát (Observability — Logging, Tracing, Metrics) *(Bản bám sát 5 Slide)*

> **Đề bài:** Vẽ sơ đồ góc nhìn giám sát (observability) (logging và tracing) và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của kiến trúc Microservices trong bài thực hành. *(Sinh viên nộp kèm bản in một số câu lệnh cần thiết để xem kết quả giám sát, bản in kết quả thu được từ câu lệnh, và bản in giao diện xem báo cáo trực quan dạng biểu đồ.)*

**Định vị lý thuyết theo 5 Slide:**
- **Góc nhìn (Slide 05 — Rozanski & Woods):** Thuộc **Operational Viewpoint** (trực tiếp giải quyết các concerns: *Operational Monitoring and Control, Performance Monitoring, Alerting, Support*) và **Development Viewpoint** (*Instrumentation*).
- **Liên hệ Slide 02 & 05:** Giám sát là kỹ thuật *Convert NFRs to functionality* (thêm `/metrics`, OTel SDK, structured logging để đạt *Availability — Detect Faults: Monitor*, *Performance*, và *Testability — Observe System State*), đồng thời tương ứng *Aspects Style* (Slide 03 — crosscutting concern).
- **Demo chạy được:** [microservices_demo.py](../demos/microservices_demo.py).

---

## 1. Ba trụ cột của Observability (WHAT / WHY / HOW)

- **Logs (Nhật ký JSON có cấu trúc):** Ghi sự kiện rời rạc (`ts`, `level`, `service`, `trace_id`, `span_id`, `msg`). Trả lời *"Chuyện gì đã xảy ra ở dòng code này?"*.
- **Distributed Tracing (Truy vết phân tán):** Liên kết toàn bộ lời gọi của 1 request xuyên qua nhiều service bằng chung **`trace_id`** và cây **`span_id`** (qua header W3C `traceparent`). Trả lời *"Request chậm hoặc lỗi ở service nào?"*.
- **Metrics (Số liệu chuỗi thời gian):** Theo dõi theo mô hình **RED** (*Rate, Errors, Duration*) và **USE** (*Utilization, Saturation, Errors*), giúp tính **MTBF/MTTR** (Slide 02). Trả lời *"Hệ thống đang khỏe hay xuống cấp?"*.

**Design Rationale (WHY — Slide 01):** Trong Microservices phân tán, 1 request đi qua 5–6 tiến trình độc lập; chỉ nhìn log rời rạc không ghép được nguyên nhân gốc. Kết hợp đủ 3 trụ cột giúp **giảm mạnh MTTR**: *Metrics* cảnh báo lỗi `503` tăng → *Tracing* khoanh vùng span đỏ ở `payment-service` → *Logs* chỉ rõ nguyên nhân `"Gateway timeout"`.

---

## 2. Sơ đồ góc nhìn giám sát (Operational Viewpoint — Observability Pipeline)

> **Phân loại theo Slide 03 (Views & Beyond):** Sơ đồ C&C/Operational cho thấy các **telemetry producers** (services gắn OTel SDK), **pipes/collectors** (OTel Collector, Promtail), **repositories** (Jaeger/Tempo, Loki, Prometheus) và **UI/Alerting**.

```mermaid
flowchart TB
    subgraph Microservices["Microservices (Development Instrumentation: OpenTelemetry SDK)"]
        GW["API Gateway<br/>(Tạo trace_id, inject W3C traceparent)"]
        PROD["Product Service<br/>(OTel SDK + JSON Logger + /metrics)"]
        ORD["Order Service<br/>(OTel SDK + JSON Logger + /metrics)"]
        PAY["Payment Service<br/>(OTel SDK + JSON Logger + /metrics)"]
        NOTI["Notification Worker<br/>(Extract trace_id từ MQ header)"]
    end

    subgraph Collectors["Tầng thu thập & lọc (Pipes / Telemetry Collectors)"]
        OTEL["OpenTelemetry Collector<br/>(OTLP gRPC :4317 / HTTP :4318<br/>Batch, Filter, Sampling)"]
        PROMTAIL["Promtail / Fluent Bit<br/>(DaemonSet đọc container stdout JSON)"]
    end

    subgraph Storage["Tầng lưu trữ chuyên biệt (Telemetry Repositories)"]
        TEMPO[("Jaeger / Grafana Tempo<br/>(Lưu Distributed Traces & Spans)")]
        LOKI[("Grafana Loki / Elasticsearch<br/>(Index Logs theo label & trace_id)")]
        PROM[("Prometheus TSDB<br/>(Pull/Scrape /metrics mỗi 15s)")]
    end

    subgraph Visual["Operational Monitoring, Control & Alerting"]
        GRAF["Grafana Dashboard (:3000)<br/>(Biểu đồ RED, liên kết Metrics -> Logs -> Traces)"]
        ALERT["Alertmanager<br/>(Bắn cảnh báo Slack / Email / Telegram)"]
    end

    GW -- "HTTP + traceparent" --> ORD
    ORD -- "HTTP + traceparent" --> PROD & PAY
    ORD -- "MQ Header + trace_id" --> NOTI

    GW & PROD & ORD & PAY & NOTI -- "OTLP Traces (:4317)" --> OTEL --> TEMPO
    GW & PROD & ORD & PAY & NOTI -. "stdout JSON logs" .-> PROMTAIL --> LOKI
    PROM -- "HTTP Scrape /metrics (:9090)" --> GW & PROD & ORD & PAY

    TEMPO & LOKI & PROM --> GRAF
    PROM -- "Alert Rules (5xx > 5% / p95 > 300ms)" --> ALERT
```

### Bảng vai trò, công cụ & lý do lựa chọn (Rationale)

| Thành phần | Công cụ đề xuất | Nhiệm vụ & Lý do chọn |
| :--- | :--- | :--- |
| **Instrumentation** | **OpenTelemetry SDK** | Chuẩn mở trung lập (tránh vendor lock-in), tự động gắn `trace_id`/`span_id` vào HTTP/MQ và JSON logs. |
| **Collectors** | **OTel Collector** + **Promtail / Fluent Bit** | Tách việc vận chuyển/lọc telemetry khỏi ứng dụng chính (*Reduce Coupling*), hỗ trợ batching giảm tải mạng. |
| **Trace Store** | **Jaeger** / **Grafana Tempo** | Lưu cây span, vẽ biểu đồ Waterfall phát hiện nút thắt cổ chai. |
| **Log Store** | **Grafana Loki** (hoặc ELK Stack) | Nhẹ, nén rẻ, tra cứu nhanh theo `{service="order-service"} \| json \| trace_id="..."`. |
| **Metrics & Alert** | **Prometheus** + **Alertmanager** | Đo RED/USE, tính SLA (`p95`, error rate, uptime), gửi cảnh báo chủ động (*Detect Faults: Monitor*). |
| **Visualization** | **Grafana** | Hợp nhất 3 trụ cột trên 1 giao diện, click từ đỉnh lỗi nhảy thẳng sang log & trace tương ứng. |

---

## 3. Bản in câu lệnh xem kết quả giám sát

```bash
# 1. Xem structured JSON logs cua mot service theo thoi gian thuc (Docker)
docker logs -f shopmini-order-service | jq .

# 2. Loc toan bo log cua 1 request xuyen nhieu service theo trace_id
docker compose -f infra/docker-compose.yml logs --no-log-prefix | grep "cf25a0c8ac474a58"

# 3. Xem logs tren Kubernetes theo nhan (label) va loc muc ERROR
kubectl -n shopmini logs -l app=payment-service --tail=100 | grep '"level": "ERROR"'

# 4. Truy van Loki bang LogCLI
logcli query '{namespace="shopmini", service="order-service"} | json | level="WARN"' --limit=20

# 5. Lay snapshot Prometheus /metrics
curl -s http://localhost:8080/metrics | grep -E "http_requests_total|http_request_duration"

# 6. Truy van PromQL (ty le loi 5xx trong 5 phut)
curl -sG http://localhost:9090/api/v1/query \
  --data-urlencode 'query=sum by (service) (rate(http_requests_total{status=~"5.."}[5m]))'

# 7. Truy van danh sach trace tu Jaeger API
curl -s "http://localhost:16686/api/traces?service=order-service&limit=5" | jq '.data[0].traceID'

# 8. Chay demo sinh JSON logs + trace_id + Prometheus metrics
python3 demos/microservices_demo.py
```

---

## 4. Bản in kết quả thu được từ câu lệnh (Output thật từ `microservices_demo.py`)

```json
{"ts": "2026-12-20T03:15:33.043+00:00", "level": "INFO", "service": "api-gateway", "trace_id": "cf25a0c8ac474a58", "span_id": "ec825c21", "msg": "Routing POST /api/orders", "user": "student01@fit.hcmus.edu.vn"}
{"ts": "2026-12-20T03:15:33.048+00:00", "level": "INFO", "service": "product-service", "trace_id": "cf25a0c8ac474a58", "span_id": "ee351122", "msg": "Cache MISS -> DB query", "product_id": "P001"}
{"ts": "2026-12-20T03:15:33.048+00:00", "level": "INFO", "service": "product-service", "trace_id": "cf25a0c8ac474a58", "span_id": "1ff22616", "msg": "Stock reserved", "product_id": "P001", "qty": 2, "remaining": 8}
{"ts": "2026-12-20T03:15:33.052+00:00", "level": "INFO", "service": "payment-service", "trace_id": "cf25a0c8ac474a58", "span_id": "5c5bdea6", "msg": "Payment succeeded", "payment_id": "PAY-38BBD6", "amount": 2400000}
{"ts": "2026-12-20T03:15:33.052+00:00", "level": "INFO", "service": "order-service", "trace_id": "cf25a0c8ac474a58", "span_id": "f98f106f", "msg": "Order confirmed", "order_id": "ORD-0001", "total": 2400000}
{"ts": "2026-12-20T03:15:33.052+00:00", "level": "INFO", "service": "message-broker", "trace_id": "cf25a0c8ac474a58", "span_id": "20ee4c0e", "msg": "Published event to order.confirmed", "topic": "order.confirmed"}
{"ts": "2026-12-20T03:15:33.052+00:00", "level": "INFO", "service": "notification-service", "trace_id": "cf25a0c8ac474a58", "span_id": "0dfe8e92", "msg": "Email sent", "order_id": "ORD-0001", "user": "student01@fit.hcmus.edu.vn"}
```

```text
# HELP http_requests_total Total HTTP requests
# TYPE http_requests_total counter
http_requests_total{service="api-gateway",status="200"} 2
http_requests_total{service="api-gateway",status="201"} 1
http_requests_total{service="api-gateway",status="401"} 1
http_requests_total{service="api-gateway",status="503"} 3
http_requests_total{service="order-service",status="201"} 1
http_requests_total{service="order-service",status="503"} 3
http_requests_total{service="payment-service",status="200"} 1
http_requests_total{service="payment-service",status="503"} 2
http_requests_total{service="product-service",status="200"} 6
# HELP http_request_duration_ms_avg Average request latency in ms
http_request_duration_ms_avg{service="api-gateway"} 5.13
http_request_duration_ms_avg{service="order-service"} 7.38
http_request_duration_ms_avg{service="payment-service"} 4.27
http_request_duration_ms_avg{service="product-service"} 3.52
```

---

## 5. Minh họa giao diện báo cáo trực quan dạng biểu đồ (Bản in đính kèm)

```text
+===========================================================================+
| GRAFANA — ShopMini Microservices Dashboard (Operational Monitoring)       |
+===========================================================================+
| [Request Rate (RPS)]          | [Error Rate %]            | [Avg Latency] |
|  ▁▂▃▅▆▇▆▅▃▂ (42 RPS)          |  ▁▁▁▁▁▅▇▅▁ (CB OPEN!)     |   7.38 ms     |
+-------------------------------+---------------------------+---------------+
| Request Status Breakdown (Bar Chart)                                      |
|  200 OK   | ████████████ 9                                                |
|  201 OK   | ██ 2                                                          |
|  401 WARN | █ 1                                                           |
|  503 ERR  | ████████ 8  <-- Đột biến ở payment-service & order-service    |
+---------------------------------------------------------------------------+
| JAEGER — Trace Waterfall: trace_id = cf25a0c8ac474a58 (Total: 9.0 ms)     |
|  0ms                 3ms                 6ms                 9ms          |
|  |== api-gateway (9.0ms) =====================================|           |
|    |== product-service: get_product (5.0ms) ==|                           |
|    |== order-service: create_order (4.0ms) ==|                            |
|      |== payment-service: charge (4.0ms) ==|                              |
|        |= message-broker: publish (0.2ms)                                 |
|          |= notification-service: email (0.2ms)                           |
+===========================================================================+
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Vị trí lý thuyết (Slide 02, 03, 05):** Thuộc **Operational Viewpoint** (Monitoring/Alerting) + **Development Instrumentation** + *Aspects* (crosscutting); hiện thực Tactic *Detect Faults: Monitor* để giảm **MTTR**.
2. **3 trụ cột:** **Logs** (JSON có `trace_id`), **Tracing** (W3C `traceparent`: `trace_id`/`span_id`), **Metrics** (RED/USE).
3. **Pipeline công cụ:** Services (OTel SDK) → OTel Collector (`:4317`) & Promtail → **Jaeger/Tempo** (Traces), **Loki** (Logs), **Prometheus** (Metrics `/metrics`) → **Grafana** + **Alertmanager**.
4. **Quy trình dò lỗi:** Prometheus/Grafana báo `503` → Jaeger định vị span lỗi theo `trace_id` → Loki đọc log chi tiết nguyên nhân gốc.

## Checklist tài liệu in cần nộp kèm (Câu 4)
- [ ] Bản in câu lệnh xem giám sát (`docker logs`, `kubectl logs`, `logcli`, `curl /metrics`, PromQL, Jaeger API).
- [ ] Bản in kết quả thu được (JSON log cùng `trace_id` + output `/metrics`).
- [ ] Bản in giao diện biểu đồ trực quan (Grafana dashboard & Jaeger waterfall trace).
