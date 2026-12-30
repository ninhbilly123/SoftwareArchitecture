# Câu 1 — Microservices: Đặc tính chất lượng, Kiểm thử & Góc nhìn triển khai

> **Đề bài:** Liệt kê các đặc tính chất lượng mong muốn đạt được với kiến trúc Microservices trong bài thực hành. Liệt kê các công cụ có thể sử dụng và các bước cần thực hiện, để kiểm tra các đặc tính chất lượng này. Vẽ sơ đồ góc nhìn triển khai và ghi chú trên sơ đồ các công cụ có thể sử dụng để triển khai từng thành phần của kiến trúc Microservices trong bài thực hành. Liệt kê các bước cần thực hiện để triển khai hệ thống theo góc nhìn triển khai này. *(Sinh viên nộp kèm bản in một số giao diện của hệ thống, bản in một số câu lệnh cần thiết để kiểm tra các đặc tính chất lượng, và bản in một số câu lệnh để triển khai hệ thống.)*

**Hệ thống minh họa xuyên suốt Câu 1–5:** **ShopMini** (hệ thống đặt hàng thương mại điện tử gồm `api-gateway`, `auth-service`, `product-service`, `order-service`, `payment-service`, `notification-service`, mỗi service có DB riêng).  
**Demo chạy được:** [microservices_demo.py](../demos/microservices_demo.py) (`python3 demos/microservices_demo.py`).

---

## 1. Các đặc tính chất lượng (Quality Attributes) mong muốn đạt được

Áp dụng khung **WHAT / HOW / WHY / WHEN**:

| Đặc tính chất lượng | WHAT (Định nghĩa & Mục tiêu đo lường) | WHY (Lý do chọn Microservices) | Cách đạt được trong ShopMini |
| :--- | :--- | :--- | :--- |
| **1. Khả năng mở rộng (Scalability)** | Hệ thống tăng năng lực phục vụ tuyến tính khi tải tăng (VD: chịu 500 RPS, p95 < 300ms). | Scale độc lập từng service nóng (`product-service` đọc nhiều hơn `payment-service`), tiết kiệm tài nguyên. | Stateless services + Kubernetes HPA + Redis Cache + Nginx/Kong load balancing. |
| **2. Tính sẵn sàng & Chịu lỗi (Availability & Fault Tolerance)** | Hệ thống duy trì uptime cao (≥ 99.9%) dù một vài service gặp sự cố (không lỗi dây chuyền). | Tách tiến trình giúp cô lập lỗi (fault isolation). | Circuit Breaker, Retry + Exponential Backoff, Timeout, Health Check (`/health/ready`), Replica ≥ 2, Saga compensation. |
| **3. Khả năng triển khai độc lập (Deployability / Modifiability)** | Cập nhật, test và deploy 1 service mà không rebuild toàn hệ thống; thời gian deploy < 5 phút. | Giảm rủi ro phát hành, cho phép nhiều nhóm làm song song theo bounded context. | Container hóa (Docker), CI/CD riêng từng service, Database-per-Service. |
| **4. Hiệu năng (Performance)** | Thời gian phản hồi thấp: API đọc sản phẩm p95 < 100ms, đặt hàng p95 < 400ms. | Tối ưu công nghệ riêng cho từng bài toán (cache đọc, async ghi). | Redis Cache-Aside cho `product-service`, bất đồng bộ qua RabbitMQ/Kafka cho gửi email. |
| **5. Bảo mật (Security)** | Xác thực, phân quyền chặt chẽ, mã hóa truyền dẫn, chống DoS cơ bản. | Bề mặt tấn công phân tán nên cần kiểm soát tập trung ở biên và mTLS bên trong. | TLS 1.3 tại Ingress/Gateway, JWT (Keycloak/OAuth2), Rate Limiting, NetworkPolicy. |
| **6. Khả năng quan sát (Observability)** | Thu thập Logs, Metrics, Traces hợp nhất để dò lỗi xuyên nhiều service. | Khó debug bằng tay khi 1 request đi qua 4–5 service. | OpenTelemetry + Prometheus + Grafana + Loki + Jaeger. |

**WHEN áp dụng Microservices:** Khi hệ thống có nhiều miền nghiệp vụ độc lập, yêu cầu tải không đồng đều giữa các chức năng, và đội ngũ đủ năng lực vận hành DevOps/Container. *(Tránh dùng cho MVP nhỏ ít người vì chi phí hạ tầng & debug cao).*

---

## 2. Công cụ & Các bước kiểm tra đặc tính chất lượng

| Đặc tính | Công cụ đề xuất | Chỉ số / Tiêu chí PASS |
| :--- | :--- | :--- |
| **Performance & Scalability** | **k6** / **Apache JMeter** / **Locust** + **Prometheus & Grafana** | p95 < 300ms ở 200 VU; error rate < 1%; CPU tự scale khi > 60% (`product-hpa.yaml`). |
| **Availability & Fault Tolerance** | **Chaos Mesh** / `docker stop` + `curl` + **k6** | Tắt `payment-service` → `order-service` kích hoạt Circuit Breaker, trả `503` nhanh, **hoàn kho** (Saga), các API khác (`/api/products`) vẫn `200`. |
| **Deployability** | **GitHub Actions** / **Docker BuildKit** + **Argo CD** | Sửa 1 dòng trong `product-service` → chỉ image `product-service` rebuild & rolling update (0 downtime). |
| **Security** | **OWASP ZAP**, **Trivy** (scan image), `curl` kiểm tra JWT/429 | Request thiếu/sai JWT trả `401`; vượt rate limit trả `429`; image không còn CVE Critical. |
| **Observability** | **OpenTelemetry**, **Jaeger**, **Loki**, **Prometheus** | 1 `trace_id` truy vết được xuyên suốt `gateway -> order -> product -> payment -> notification`. |

### Các bước thực hiện kiểm tra (ví dụ thực chiến)

1. **Bước 1 — Chuẩn bị môi trường & dữ liệu mẫu:** Khởi động stack (`docker compose up -d` hoặc Kubernetes namespace `shopmini`), kiểm tra toàn bộ pod/container ở trạng thái `healthy` / `Ready`.
2. **Bước 2 — Kiểm tra chức năng & bảo mật cơ bản:** Gọi endpoint không có token (kỳ vọng `401`), sai token (`401`), đúng token (`200`/`201`). Quét image bằng `trivy`.
3. **Bước 3 — Kiểm thử hiệu năng & mở rộng (Load Test):** Chạy kịch bản **k6** tăng dần tải từ 10 → 200 virtual users trong 2 phút; quan sát `http_request_duration_ms`, tỷ lệ lỗi trên Grafana và số replica HPA tăng tự động (`kubectl get hpa -w`).
4. **Bước 4 — Kiểm thử chịu lỗi (Fault Injection):** Chủ động dừng 1 instance của `payment-service` (hoặc bật lỗi 503) khi đang chạy tải, xác nhận: (a) Circuit Breaker chuyển sang `OPEN`, (b) tồn kho được hoàn lại (Saga compensation), (c) `GET /api/products` vẫn hoạt động bình thường.
5. **Bước 5 — Đối chiếu Observability:** Dựa vào `trace_id` trả về hoặc log lỗi, mở Jaeger và Loki xác minh toàn bộ span và structured JSON log được gom đầy đủ.
6. **Bước 6 — Tổng hợp báo cáo & quyết định tối ưu:** So sánh kết quả thực tế với SLA mục tiêu (p95, error rate, recovery time) và tinh chỉnh Cache TTL, timeout, giới hạn CPU/RAM hoặc ngưỡng HPA.

### Bản in câu lệnh kiểm tra đặc tính chất lượng

```bash
# 1. Kiem tra bao mat (thieu JWT -> 401; vuot rate limit -> 429)
curl -i -X POST http://localhost:8080/api/orders \
  -H "Content-Type: application/json" \
  -d '{"product_id":"P001","qty":1}'

# 2. Quet lo hong bao mat container image voi Trivy
trivy image --severity HIGH,CRITICAL registry.local/shopmini/order-service:1.0.0

# 3. Load test voi k6 (performance & scalability)
cat <<'EOF' > loadtest.js
import http from 'k6/http';
import { check } from 'k6';
export const options = {
  stages: [{ duration: '30s', target: 50 }, { duration: '60s', target: 200 }, { duration: '30s', target: 0 }],
  thresholds: { http_req_duration: ['p(95)<300'], http_req_failed: ['rate<0.01'] },
};
export default function () {
  const res = http.get('http://localhost:8080/api/products/P002', {
    headers: { Authorization: `Bearer ${__ENV.TOKEN}` },
  });
  check(res, { 'status 200': (r) => r.status === 200 });
}
EOF
TOKEN="<jwt_token>" k6 run loadtest.js

# 4. Kiem thu chiu loi (Fault Tolerance) - tat tam payment-service
docker stop shopmini-payment-service
curl -i -X POST http://localhost:8080/api/orders \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"product_id":"P002","qty":1}'   # Ky vong 503 + Saga hoan kho
curl -i http://localhost:8080/api/products/P002 -H "Authorization: Bearer $TOKEN" # Van tra 200
docker start shopmini-payment-service

# 5. Chay demo kiem chung logic (JWT 401, Cache HIT/MISS, Circuit Breaker OPEN, Saga, Metrics)
python3 demos/microservices_demo.py
```

---

## 3. Sơ đồ góc nhìn triển khai (Deployment View)

> Theo rubric vấn đáp: ghi rõ **node phần cứng/phần mềm**, **artifact/module được triển khai**, **công cụ triển khai**, và **giao thức giao tiếp**.

```mermaid
flowchart TB
    subgraph ClientNode["Client Devices (Browser / Mobile App)"]
        SPA["ShopMini Frontend SPA<br/>(Artifact: React static bundle)"]
    end

    subgraph EdgeNode["Edge / Ingress Node (Nginx Ingress Controller + Cert-Manager)"]
        ING["Reverse Proxy & TLS Termination<br/>(Docker Image: ingress-nginx)"]
        GW["API Gateway<br/>(Kong / Spring Cloud Gateway)<br/>Port 8080 - Rate Limit, JWT Check"]
    end

    subgraph K8sCluster["Kubernetes Cluster / Docker Host (Namespace: shopmini)"]
        subgraph AppNodes["Worker Nodes - Stateless Service Pods"]
            AUTH["Auth Service Pod (x2)<br/>(Keycloak / Node.js JWT)<br/>Container: auth-service:1.0"]
            PROD["Product Service Pod (x2..6, HPA)<br/>(FastAPI / Spring Boot)<br/>Container: product-service:1.0"]
            ORD["Order Service Pod (x2..5, HPA)<br/>(Spring Boot / FastAPI)<br/>Container: order-service:1.0"]
            PAY["Payment Service Pod (x2)<br/>(Go / Node.js)<br/>Container: payment-service:1.0"]
            NOTI["Notification Service Pod (x1..3)<br/>(Python/Node Worker)<br/>Container: notification-service:1.0"]
        end

        subgraph InfraNodes["Stateful / Middleware Nodes (StatefulSets / Managed)"]
            REDIS[("Redis Cache<br/>(redis:7-alpine, :6379)")]
            MQ[("Message Broker<br/>(RabbitMQ :5672 / Kafka :9092)")]
            DB_P[("PostgreSQL: product_db<br/>(:5432, PVC 20Gi)")]
            DB_O[("PostgreSQL: order_db<br/>(:5432, PVC 50Gi)")]
            DB_PAY[("PostgreSQL: payment_db<br/>(:5432, PVC 30Gi)")]
        end

        subgraph ObsNodes["Observability Node"]
            OTEL["OTel Collector (:4317 gRPC)"]
            PROM["Prometheus (:9090) & Alertmanager"]
            LOKI["Loki + Promtail (:3100)"]
            JAEGER["Jaeger / Tempo (:16686)"]
            GRAF["Grafana Dashboard (:3000)"]
        end
    end

    subgraph CICD["CI/CD & Registry"]
        GIT["GitHub / GitLab Repo"]
        ACT["GitHub Actions Runner"]
        REG["Container Registry (GHCR / Harbor)"]
    end

    SPA -- "HTTPS/443 (TLS 1.3, REST/JSON)" --> ING
    ING -- "HTTP/8080" --> GW
    GW -- "HTTP/REST + JWT" --> AUTH
    GW -- "HTTP/REST" --> PROD
    GW -- "HTTP/REST" --> ORD
    ORD -- "HTTP/REST or gRPC + W3C traceparent" --> PROD
    ORD -- "HTTP/REST or gRPC + CircuitBreaker" --> PAY
    ORD -- "AMQP/5672 or Kafka/9092 (Async Event)" --> MQ
    MQ -- "AMQP/Kafka Subscribe" --> NOTI
    PROD -- "RESP/6379" --> REDIS
    PROD -- "TCP/5432 (SQL)" --> DB_P
    ORD -- "TCP/5432 (SQL)" --> DB_O
    PAY -- "TCP/5432 (SQL)" --> DB_PAY
    AppNodes -- "OTLP/gRPC :4317" --> OTEL
    PROM -- "HTTP Scrape /metrics" --> AppNodes
    OTEL --> JAEGER
    OTEL --> LOKI
    PROM --> GRAF
    LOKI --> GRAF
    JAEGER --> GRAF
    GIT --> ACT -- "docker push" --> REG -. "pull image" .-> AppNodes
```

---

## 4. Các bước triển khai hệ thống theo góc nhìn triển khai

1. **Bước 1 — Chuẩn bị hạ tầng & mạng nội bộ:** Tạo Kubernetes cluster (hoặc Docker host + Docker Compose network `shopmini-net`), tạo namespace `shopmini`, cấu hình TLS/Ingress và StorageClass (PVC cho PostgreSQL).
2. **Bước 2 — Quản lý cấu hình & bí mật:** Tạo `ConfigMap` (URL service nội bộ, cổng, cache TTL) và `Secret` (DB password, JWT secret key, SMTP credentials — không hardcode trong image).
3. **Bước 3 — Triển khai tầng hạ tầng trạng thái (Stateful):** Cài PostgreSQL (tách riêng 3 DB `product_db`, `order_db`, `payment_db`), Redis Cache, RabbitMQ/Kafka; chạy migration schema ban đầu (Flyway/Alembic).
4. **Bước 4 — Build, quét bảo mật & đẩy Container Image:** Viết `Dockerfile` multi-stage cho từng service, build image gắn tag phiên bản (`:1.0.0`), quét CVE bằng Trivy rồi push lên Registry (GHCR/Docker Hub/Harbor).
5. **Bước 5 — Triển khai các Microservices & API Gateway:** Apply manifest Deployment/Service (cấu hình `readinessProbe`, `livenessProbe`, `resources.requests/limits`, `HPA`), sau đó cấu hình route, JWT plugin và rate-limit trên API Gateway/Ingress.
6. **Bước 6 — Triển khai Observability Stack:** Cài OTel Collector, Prometheus, Loki, Jaeger, Grafana để tự động thu metrics/logs/traces từ các service.
7. **Bước 7 — Kiểm tra khói (Smoke Test) & bật CI/CD tự động:** Chạy `curl` qua domain công khai, kiểm tra `/health`, log, dashboard Grafana; kích hoạt rolling update trên GitHub Actions / Argo CD.

### Bản in câu lệnh triển khai mẫu

```bash
# Cách A: Triển khai cục bộ nhanh bằng Docker Compose
docker compose -f infra/docker-compose.yml up -d --build
docker compose -f infra/docker-compose.yml ps

# Cách B: Triển khai production trên Kubernetes
# 1. Build & push image (ví dụ cho order-service)
docker build -t ghcr.io/shopmini/order-service:1.0.0 ./services/order-service
docker push ghcr.io/shopmini/order-service:1.0.0

# 2. Tạo namespace, secret, configmap
kubectl create namespace shopmini --dry-run=client -o yaml | kubectl apply -f -
kubectl -n shopmini create secret generic shopmini-secrets \
  --from-literal=JWT_SECRET='change-me-strong-secret' \
  --from-literal=DB_PASSWORD='strong-db-password' \
  --dry-run=client -o yaml | kubectl apply -f -

# 3. Triển khai Stateful (DB, Redis, MQ) -> Services -> Gateway -> HPA -> Ingress
kubectl -n shopmini apply -f k8s/infra/
kubectl -n shopmini wait --for=condition=ready pod -l tier=infra --timeout=120s
kubectl -n shopmini apply -f k8s/services/
kubectl -n shopmini apply -f k8s/gateway/
kubectl -n shopmini apply -f k8s/hpa/

# 4. Kiểm tra trạng thái triển khai
kubectl -n shopmini get pods,svc,ingress,hpa
kubectl -n shopmini rollout status deployment/order-service
```

---

## 5. Minh họa giao diện hệ thống (Bản in đính kèm)

```text
+------------------------------------------------------------------------+
| [ShopMini]     Tim kiem san pham...        [Gio hang (2)] [student01]  |
+------------------------------------------------------------------------+
| Trang chu > San pham                                                   |
|                                                                        |
|  +------------------------+   +------------------------+               |
|  | Ban phim co K2         |   | Chuot khong day        |               |
|  | Gia: 1.200.000 VND     |   | Gia: 550.000 VND       |               |
|  | Con lai: 8 san pham    |   | Con lai: 5 san pham    |               |
|  | [ + Them vao gio ]     |   | [ + Them vao gio ]     |               |
|  +------------------------+   +------------------------+               |
+------------------------------------------------------------------------+
| Trang thai API: GET /api/products (200 OK - 18ms - Cache HIT)          |
+------------------------------------------------------------------------+
```

---

## 6. Kết quả thực tế từ demo (`microservices_demo.py`)

Trích đoạn output đã chạy thật:
- Thiếu JWT → `401 Unauthorized` kèm JSON log có `trace_id`.
- Đặt hàng `ORD-0001` (2 x `P001`) → `201 Created`, `payment: PAID`, gửi event `order.confirmed` bất đồng bộ tới `notification-service`.
- Gọi `GET /api/products/P002` lần 1 → `Cache MISS -> DB query`, lần 2 → `Cache HIT`.
- Khi `payment-service` lỗi 2 lần liên tiếp → Circuit Breaker chuyển sang `OPEN` (attempt 3 fail-fast), **Saga compensation** tự động hoàn kho `P002` về nguyên vẹn `5`.

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **6 đặc tính chất lượng:** Scalability, Availability/Fault Tolerance, Deployability/Modifiability, Performance, Security, Observability.
2. **Công cụ & kiểm thử:** k6/JMeter (tải + p95), Chaos/docker stop (Circuit Breaker + Saga), GitHub Actions/Trivy (CI/CD + quét CVE), curl/OWASP ZAP (JWT 401/429), Prometheus/Grafana/Loki/Jaeger (traces/logs/metrics).
3. **Sơ đồ triển khai:** Client (`HTTPS/443`) → Ingress/API Gateway (Kong/Nginx `:8080`) → Pods (`auth`, `product`, `order`, `payment`, `notification` — REST/gRPC) → Redis (`:6379`), RabbitMQ/Kafka (`:5672/:9092`), 3 PostgreSQL riêng (`:5432`) + Observability Node (OTel `:4317`, Prometheus, Loki, Jaeger, Grafana).
4. **7 bước triển khai:** Hạ tầng/network → ConfigMap/Secret → Stateful + migrate DB → Build/scan/push Docker image → Deploy Pods/HPA/Gateway → Deploy Observability → Smoke test & CI/CD.

## Checklist tài liệu in cần nộp kèm (Câu 1)
- [ ] Bản in giao diện hệ thống (trang danh sách sản phẩm / đặt hàng / health dashboard).
- [ ] Bản in câu lệnh kiểm tra đặc tính chất lượng (`curl`, `trivy`, script `k6`, `docker stop` chaos test).
- [ ] Bản in câu lệnh triển khai (`docker compose up -d`, `kubectl apply`, `rollout status`).
