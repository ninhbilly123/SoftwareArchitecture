# Câu 4 — Microservices: Góc nhìn giám sát (Observability — Logging, Tracing, Metrics)

> **Đề bài:** Vẽ sơ đồ góc nhìn giám sát (observability) (logging và tracing) và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của kiến trúc Microservices trong bài thực hành. *(Sinh viên nộp kèm bản in một số câu lệnh cần thiết để xem kết quả giám sát, bản in kết quả thu được từ câu lệnh, và bản in giao diện xem báo cáo trực quan dạng biểu đồ.)*

**Demo chạy được:** [microservices_demo.py](../demos/microservices_demo.py) (sinh structured JSON logs có `trace_id`/`span_id` và xuất `/metrics` chuẩn Prometheus).

---

## 1. Ba trụ cột của Observability (WHAT / WHY)

- **Logs (Nhật ký có cấu trúc JSON):** Ghi lại sự kiện rời rạc xảy ra ở từng service (`ts`, `level`, `service`, `trace_id`, `span_id`, `msg`). Trả lời câu hỏi *"Chuyện gì đã xảy ra ở dòng code này?"*.
- **Distributed Tracing (Truy vết phân tán):** Liên kết toàn bộ các lời gọi của 1 request xuyên qua nhiều service bằng chung một **`trace_id`** và cây **`span_id`**. Trả lời câu hỏi *"Request bị chậm hoặc lỗi ở service nào?"*.
- **Metrics (Số liệu chuỗi thời gian):** Theo dõi theo mô hình **RED** (*Rate, Errors, Duration*) và **USE** (*Utilization, Saturation, Errors*). Trả lời câu hỏi *"Hệ thống có đang khỏe không?"*.

**WHY cần đủ cả 3:** Metrics báo động *"p95 tăng vọt"*, Tracing khoanh vùng *"chậm ở `payment-service` span"*, và Logs chỉ rõ nguyên nhân gốc *"Gateway timeout do kết nối cổng thanh toán"*.

---

## 2. Sơ đồ góc nhìn giám sát (Observability View)

```mermaid
flowchart TB
    subgraph Microservices["Các Microservices (Instrumented với OpenTelemetry SDK)"]
        GW["API Gateway<br/>(Tạo trace_id, W3C traceparent)"]
        PROD["Product Service<br/>(OTel Python/Java + JSON Logger + /metrics)"]
        ORD["Order Service<br/>(OTel SDK + JSON Logger + /metrics)"]
        PAY["Payment Service<br/>(OTel Go/Node + JSON Logger + /metrics)"]
        NOTI["Notification Worker<br/>(Lấy trace_id từ MQ header)"]
    end

    subgraph Collectors["Tầng thu thập & vận chuyển (Telemetry Pipeline)"]
        OTEL["OpenTelemetry Collector<br/>(Nhận OTLP gRPC :4317 / HTTP :4318<br/>Batch, Filter, Sampling)"]
        PROMTAIL["Promtail / Fluent Bit<br/>(DaemonSet đọc container stdout/JSON logs)"]
    end

    subgraph Storage["Tầng lưu trữ chuyên biệt"]
        TEMPO[("Jaeger / Grafana Tempo<br/>(Lưu Trace & Span)")]
        LOKI[("Grafana Loki / Elasticsearch<br/>(Đánh index Log theo label & trace_id)")]
        PROM[("Prometheus TSDB<br/>(Scrape /metrics mỗi 15s)")]
    end

    subgraph Visual["Tầng trực quan & cảnh báo"]
        GRAF["Grafana Dashboard<br/>(Biểu đồ RED, Log-to-Trace correlation)"]
        ALERT["Alertmanager<br/>(Gửi cảnh báo Slack / Email / Telegram)"]
    end

    GW -- "HTTP + traceparent" --> ORD
    ORD -- "HTTP + traceparent" --> PROD
    ORD -- "HTTP + traceparent" --> PAY
    ORD -- "MQ msg + trace_id" --> NOTI

    GW & PROD & ORD & PAY & NOTI -- "OTLP Traces (:4317)" --> OTEL
    OTEL --> TEMPO

    GW & PROD & ORD & PAY & NOTI -. "stdout JSON logs" .-> PROMTAIL
    PROMTAIL -- "Push (:3100)" --> LOKI

    PROM -- "HTTP Scrape /metrics (:9090)" --> GW & PROD & ORD & PAY

    TEMPO --> GRAF
    LOKI --> GRAF
    PROM --> GRAF
    PROM -- "Alert Rules (error > 5%)" --> ALERT
```

### Bảng vai trò & công cụ từng thành phần

| Thành phần | Công cụ đề xuất | Nhiệm vụ |
| :--- | :--- | :--- |
| **Instrumentation** | **OpenTelemetry SDK** (chuẩn mở, không vendor lock-in) | Tự động sinh `trace_id`, `span_id`, inject header `traceparent` vào HTTP/MQ và ghi `trace_id` vào JSON log. |
| **Collector** | **OTel Collector** + **Promtail / Fluent Bit** | Nhận telemetry, gom batch, lọc PII/noise, giảm tải mạng cho service. |
| **Log Store** | **Grafana Loki** (nhẹ, hợp K8s) hoặc **ELK Stack** | Lưu log nén rẻ, lọc nhanh theo `{service="order-service"} \| json \| trace_id="..."`. |
| **Trace Store** | **Jaeger** hoặc **Grafana Tempo** | Lưu cây span, dựng biểu đồ Waterfall để tìm nút thắt cổ chai (bottleneck). |
| **Metrics & Alert** | **Prometheus** + **Alertmanager** | Lưu counter/histogram, tính `p95`, tỉ lệ lỗi 5xx, bắn cảnh báo Slack/Email. |
| **Dashboard** | **Grafana** | Hợp nhất 3 nguồn (Metrics + Logs + Traces) trên cùng 1 màn hình, click từ biểu đồ lỗi → log → trace. |

---

## 3. Bản in câu lệnh xem kết quả giám sát

```bash
# 1. Xem structured JSON logs cua mot service theo thoi gian thuc (Docker)
docker logs -f shopmini-order-service | jq .

# 2. Loc toan bo log lien quan den 1 request bang trace_id (xuyen nhieu service)
docker compose -f infra/docker-compose.yml logs --no-log-prefix | grep "cf25a0c8ac474a58"

# 3. Xem logs tren Kubernetes theo nhan (label) va loc muc ERROR
kubectl -n shopmini logs -l app=payment-service --tail=100 | grep '"level": "ERROR"'

# 4. Truy van Loki bang LogCLI (hoac Grafana Explore)
logcli query '{namespace="shopmini", service="order-service"} | json | level="WARN"' --limit=20

# 5. Lay snapshot Prometheus /metrics tu service
curl -s http://localhost:8080/metrics | grep -E "http_requests_total|http_request_duration"

# 6. Truy van PromQL (ty le loi 5xx va latency p95)
curl -sG http://localhost:9090/api/v1/query \
  --data-urlencode 'query=sum by (service) (rate(http_requests_total{status=~"5.."}[5m]))'

# 7. Truy van danh sach trace tu Jaeger API
curl -s "http://localhost:16686/api/traces?service=order-service&limit=5" | jq '.data[0].traceID'

# 8. Chay demo thuc te de sinh logs + trace_id + Prometheus metrics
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

Kết quả `/metrics` chuẩn Prometheus từ cùng lần chạy:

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

**Phân tích nhanh từ output:** Cùng một `trace_id = cf25a0c8ac474a58`, ta theo dõi được trọn vẹn request đi qua **6 thành phần** trong đúng **9ms** (từ `.043` đến `.052`), trong đó DB query `product-service` tốn `5ms` và `payment-service` tốn `4ms`.

---

## 5. Minh họa giao diện báo cáo trực quan dạng biểu đồ (Bản in đính kèm)

```text
+===========================================================================+
| GRAFANA — ShopMini Microservices Dashboard (Last 15m)                     |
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

1. **3 trụ cột:** **Logs** (JSON có `trace_id`), **Tracing** (`trace_id`/`span_id` qua W3C `traceparent`), **Metrics** (RED: Rate, Errors, Duration).
2. **Kiến trúc Observability:** Services (OTel SDK) → OTel Collector (`:4317`) & Promtail → **Tempo/Jaeger** (Traces), **Loki** (Logs), **Prometheus** (Metrics `/metrics`) → **Grafana** Dashboard + **Alertmanager**.
3. **Cách điều tra lỗi:** Prometheus/Grafana báo `503` tăng → Mở Jaeger tìm span đỏ/chậm theo `trace_id` → Nhảy sang Loki lọc `trace_id` đó để đọc stack trace / log chi tiết.

## Checklist tài liệu in cần nộp kèm (Câu 4)
- [ ] Bản in câu lệnh xem giám sát (`docker logs`, `kubectl logs`, `logcli`, `curl /metrics`, PromQL, Jaeger API).
- [ ] Bản in kết quả thu được (JSON log cùng `trace_id` + output `/metrics`).
- [ ] Bản in ảnh giao diện biểu đồ trực quan (Grafana dashboard & Jaeger waterfall trace).
