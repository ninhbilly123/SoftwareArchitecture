# Câu 1 — Microservices: Đặc tính chất lượng, Kiểm thử & Góc nhìn triển khai *(Bản bám sát 5 Slide)*

> **Đề bài:** Liệt kê các đặc tính chất lượng mong muốn đạt được với kiến trúc Microservices trong bài thực hành. Liệt kê các công cụ có thể sử dụng và các bước cần thực hiện, để kiểm tra các đặc tính chất lượng này. Vẽ sơ đồ góc nhìn triển khai và ghi chú trên sơ đồ các công cụ có thể sử dụng để triển khai từng thành phần của kiến trúc Microservices trong bài thực hành. Liệt kê các bước cần thực hiện để triển khai hệ thống theo góc nhìn triển khai này. *(Sinh viên nộp kèm bản in một số giao diện của hệ thống, bản in một số câu lệnh cần thiết để kiểm tra các đặc tính chất lượng, và bản in một số câu lệnh để triển khai hệ thống.)*

**Định vị lý thuyết theo 5 Slide:**
- **Phong cách nền tảng (Slide 04):** *Microservices Architecture* (tách từ *Monolithic*) kết hợp *Multi-Tier Deployment*, *Load-Balanced Cluster* (stateless) và *Failover Cluster*.
- **Góc nhìn & Góc chiếu (Slide 01, 03, 05):** *Deployment Viewpoint* (Rozanski & Woods) / *Physical View* (4+1 Kruchten) / *Allocation View — Deployment Style* (Views & Beyond) / *UML Deployment Diagram*.
- **Hệ thống minh họa (ShopMini):** `api-gateway`, `auth-service`, `product-service`, `order-service`, `payment-service`, `notification-service` (Database-per-Service).
- **Demo chạy được:** [microservices_demo.py](../demos/microservices_demo.py) (`python3 demos/microservices_demo.py`).

---

## 1. Đặc tính chất lượng mong muốn & Architectural Tactics (Slide 02, ISO/IEC 25010)

Theo **Slide 02**, yêu cầu chất lượng không nên nói chung chung mà phải gắn với **mục tiêu đo được** và **Architectural Tactics** cụ thể (đồng thời áp dụng kỹ thuật *Convert NFRs to functionality* — Slide 05: thêm Circuit Breaker, Health Check, Auth, OTel để đạt NFR):

| Đặc tính chất lượng (ISO 25010) | Mục tiêu đo lường (Response Measure) | Architectural Tactics áp dụng (Slide 02) | Hiện thực trong ShopMini |
| :--- | :--- | :--- | :--- |
| **1. Availability (Tính sẵn sàng & Chịu lỗi)** | $\text{Availability} = \frac{\text{MTBF}}{\text{MTBF}+\text{MTTR}} \ge 99.9\%$; 1 service sập không kéo sập toàn hệ thống. | **Detect Faults:** *Ping/echo, Heartbeat, Monitor, Timeout*.<br/>**Recover:** *Active Redundancy (x2 pods), Retry, Rollback (Saga)*.<br/>**Prevent:** *ACID local DB, Exception prevention*. | Readiness/Liveness probes, Circuit Breaker (`order -> payment`), Replica ≥ 2, Saga hoàn kho. |
| **2. Performance & Scalability** | `GET /products` p95 `< 100ms`, `POST /orders` p95 `< 300ms`; chịu 500 RPS (~150k req/5 phút). | **Control Resource Demand:** *Bound execution times (timeout), Reduce overhead*.<br/>**Manage Resources:** *Increase resources (HPA), Concurrency (async MQ), Multiple copies of computations (LB cluster), Multiple copies of data (Redis cache)*. | Load-Balanced Cluster stateless (Nginx/Kong + K8s HPA), Redis Cache-Aside, RabbitMQ/Kafka. |
| **3. Modifiability & Deployability** | Cập nhật & deploy độc lập 1 service `< 5 phút`, 0 downtime, ảnh hưởng `<= 1` service. | **Modifiability:** *Reduce Size, Increase Cohesion, Reduce Coupling, Defer Binding (ConfigMap/ENV)*.<br/>**Deployability:** Đóng gói artifact độc lập, CI/CD tự động. | Database-per-Service, Docker image riêng, Rolling Update / Rollback. |
| **4. Security (CIA + AuthN/AuthZ/Nonrepudiation)** | Chặn 100% request thiếu/sai JWT (`401`), chống brute-force (`429`), không lộ mật khẩu/CVE Critical. | **Detect:** *Detect service denial, Verify integrity (JWT sig)*.<br/>**Resist:** *Authenticate, Authorize, Limit access/exposure, Encrypt data (TLS/AES), Separate entities*.<br/>**React:** *Revoke access, Inform actors*. | TLS 1.3 tại Ingress, Keycloak/JWT, Rate Limit, NetworkPolicy, Vault/Secrets. |
| **5. Testability & Observability** | Truy vết xuyên 5 service bằng 1 `trace_id`; phát hiện lỗi nhanh lúc test & vận hành. | **Testability:** *Control & Observe State (Specialized interfaces `/health`, `/metrics`, Abstract data sources), Limit Complexity*. | OpenTelemetry, Prometheus, Loki, Jaeger, Grafana, pytest/mock. |

### Ví dụ Quality Attribute Scenario chuẩn 6 phần (Slide 02)
- **Loại kịch bản:** *Exploratory Scenario (Availability / Fault Tolerance)*
  1. **Stimulus Source (Nguồn kích thích):** Lỗi mạng/sự cố nội bộ.
  2. **Stimulus (Kích thích):** `payment-service` đột ngột sập (`503` / timeout) trong lúc khách đang đặt hàng.
  3. **Environment (Môi trường):** Hệ thống đang vận hành bình thường ở tải 200 VU.
  4. **Artifact (Thành phần bị tác động):** `order-service`, `product-service`, `payment-service`.
  5. **Response (Phản hồi):** `order-service` phát hiện lỗi qua *Timeout* → kích hoạt *Circuit Breaker (OPEN)* → chạy *Saga Rollback* hoàn tồn kho `P002`; các API khác (`GET /api/products`) vẫn phục vụ bình thường.
  6. **Response Measure (Độ đo):** Fail-fast `< 2s`, tồn kho không sai lệch (`stock = 5`), tỷ lệ lỗi API sản phẩm `0%`.

### Design Rationale — `{Elements, Form, Rationale}` (Slide 01)
- **Quyết định (Epitome):** Chọn Microservices thay vì Monolithic cho ShopMini.
- **Lý do (Rationale):** Tải đọc sản phẩm cao gấp ~10–20 lần tải thanh toán → cần scale độc lập và cô lập lỗi (`payment` lỗi không ảnh hưởng duyệt catalog).
- **Đánh đổi & Khi nào áp dụng (WHEN):** Chấp nhận tăng chi phí DevOps, độ trễ mạng và giao dịch phân tán (Saga). Không nên dùng cho MVP nhỏ 1–3 người (khi đó chọn *Modular Monolith*).

---

## 2. Công cụ & Các bước kiểm tra đặc tính chất lượng (kết hợp Slide 02 & thực hành)

| Đặc tính | Công cụ theo Slide 02 | Công cụ thực hành bổ sung | Tiêu chí PASS |
| :--- | :--- | :--- | :--- |
| **Availability** | **UptimeRobot**, **Pingdom**, **Apache JMeter** | `docker stop` / **Chaos Mesh**, `curl` | Uptime ≥ 99.9%; tắt `payment-service` → `503` fail-fast + hoàn kho, `/api/products` vẫn `200`. |
| **Performance & Scalability** | **Apache JMeter**, **Locust**, **Android/iOS Profiler** | **k6**, **Prometheus + Grafana** | p95 `< 300ms` ở 200 VU; error rate `< 1%`; HPA tự tăng replica khi CPU `> 60%`. |
| **Security** | **Acunetix**, **OWASP Vulnerability Scanning Tools (OWASP ZAP)** | **Trivy** (quét image), `curl` test `401`/`429` | Không có CVE Critical; request không JWT trả `401`, vượt ngưỡng trả `429`. |
| **Deployability & Modifiability** | CI/CD Pipeline, đo thời gian & số module ảnh hưởng | **GitHub Actions**, **Docker**, **Argo CD** | Sửa 1 service chỉ rebuild/deploy đúng 1 image, `< 5 phút`, `0` downtime. |
| **Observability** | Logs/Traces/Metrics verification | **OpenTelemetry**, **Jaeger**, **Loki** | 1 `trace_id` nối đủ `gateway -> order -> product -> payment -> notification`. |

### Các bước thực hiện kiểm tra
1. **Bước 1 — Dựng môi trường & kiểm tra sức khỏe:** Chạy `docker compose up -d` (hoặc K8s `shopmini`), xác nhận tất cả container/pod `Ready` và gắn giám sát bằng Pingdom/UptimeRobot hoặc Prometheus.
2. **Bước 2 — Kiểm tra Security (CIA & Auth):** Gửi request thiếu/sai JWT (`401`), vượt rate limit (`429`), quét lỗ hổng web bằng **OWASP ZAP / Acunetix** và quét container bằng **Trivy**.
3. **Bước 3 — Kiểm thử Performance & Scalability (Growth Scenario):** Chạy **JMeter / Locust / k6** tăng tải từ 10 → 200 VU trong 2 phút; đo p95 latency, throughput (RPS) và quan sát Load-Balanced Cluster + HPA tự scale.
4. **Bước 4 — Kiểm thử Availability / Fault Tolerance (Exploratory Scenario):** Chủ động dừng `payment-service` khi đang có tải; xác minh *Detect Fault (Timeout)* → *Circuit Breaker OPEN* → *Recover (Saga Rollback hoàn kho)* và API đọc sản phẩm không bị ảnh hưởng.
5. **Bước 5 — Đối chiếu Observability:** Lấy `trace_id`, kiểm tra đủ span trên Jaeger và JSON logs trên Loki.
6. **Bước 6 — Đánh giá & tinh chỉnh:** Đối chiếu kết quả với `Response Measure` của từng QA Scenario để chỉnh Cache TTL, Timeout, resource limits và ngưỡng HPA.

### Bản in câu lệnh kiểm tra đặc tính chất lượng

```bash
# 1. Kiem tra bao mat (thieu JWT -> 401; vuot rate limit -> 429)
curl -i -X POST http://localhost:8080/api/orders \
  -H "Content-Type: application/json" \
  -d '{"product_id":"P001","qty":1}'

# 2. Quet lo hong bao mat container image (Trivy) & web app (OWASP ZAP Docker)
trivy image --severity HIGH,CRITICAL ghcr.io/shopmini/order-service:1.0.0
docker run --rm ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t http://host.docker.internal:8080

# 3. Load test voi k6 (hoac JMeter: jmeter -n -t shopmini.jmx -l result.jtl)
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

# 4. Kiem thu chiu loi (Availability Exploratory Scenario)
docker stop shopmini-payment-service
curl -i -X POST http://localhost:8080/api/orders \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"product_id":"P002","qty":1}'   # Ky vong 503 + Saga hoan kho
curl -i http://localhost:8080/api/products/P002 -H "Authorization: Bearer $TOKEN" # Van tra 200
docker start shopmini-payment-service

# 5. Chay demo kiem chung (JWT 401, Cache HIT/MISS, Circuit Breaker, Saga, Metrics)
python3 demos/microservices_demo.py
```

---

## 3. Sơ đồ góc nhìn triển khai (Deployment Viewpoint — Allocation View / UML Deployment)

> **Phân loại theo Slide 03 & 05:** Thuộc họ **Allocation View (Deployment Style)** — **Deployment Viewpoint** (Rozanski & Woods), thể hiện rõ *Runtime Platform Model*, *Network Model*, *Hardware/Container Nodes*, *Software Artifacts*, công cụ triển khai và giao thức truyền thông.

```mermaid
flowchart TB
    subgraph ClientNode["Client Tier (Browser / Mobile Device)"]
        SPA["ShopMini Frontend SPA<br/>(Artifact: React static bundle)"]
    end

    subgraph EdgeNode["Edge / DMZ Tier (Nginx Ingress + Cert-Manager)"]
        ING["Reverse Proxy & TLS 1.3 Termination<br/>(Container: ingress-nginx)"]
        GW["API Gateway — Load-Balanced Cluster<br/>(Kong / Spring Cloud Gateway :8080)<br/>Rate Limit, JWT Check"]
    end

    subgraph K8sCluster["Kubernetes Cluster / Docker Host (Namespace: shopmini)"]
        subgraph AppNodes["Application Tier — Stateless Load-Balanced Pods (HPA)"]
            AUTH["Auth Service Pod (x2)<br/>(Keycloak / Node.js)<br/>Artifact: auth-service:1.0"]
            PROD["Product Service Pod (x2..6, HPA)<br/>(FastAPI / Spring Boot)<br/>Artifact: product-service:1.0"]
            ORD["Order Service Pod (x2..5, HPA)<br/>(Spring Boot / FastAPI)<br/>Artifact: order-service:1.0"]
            PAY["Payment Service Pod (x2)<br/>(Go / Node.js)<br/>Artifact: payment-service:1.0"]
            NOTI["Notification Worker Pod (x1..3)<br/>(Python/Node)<br/>Artifact: notification-service:1.0"]
        end

        subgraph InfraNodes["Data & Middleware Tier — StatefulSets / Failover Cluster"]
            REDIS[("Redis Cache<br/>(redis:7-alpine, :6379)")]
            MQ[("Message Broker<br/>(RabbitMQ :5672 / Kafka :9092)")]
            DB_P[("PostgreSQL: product_db<br/>(:5432, PVC 20Gi)")]
            DB_O[("PostgreSQL: order_db<br/>(:5432, PVC 50Gi)")]
            DB_PAY[("PostgreSQL: payment_db<br/>(:5432, PVC 30Gi)")]
        end

        subgraph ObsNodes["Operational / Observability Node"]
            OTEL["OTel Collector (:4317 gRPC)"]
            PROM["Prometheus (:9090) & Alertmanager"]
            LOKI["Loki + Promtail (:3100)"]
            JAEGER["Jaeger / Tempo (:16686)"]
            GRAF["Grafana Dashboard (:3000)"]
        end
    end

    subgraph CICD["CI/CD & Artifact Registry"]
        GIT["GitHub / GitLab Repo"]
        ACT["GitHub Actions Runner"]
        REG["Container Registry (GHCR / Harbor)"]
    end

    SPA -- "HTTPS/443 (TLS 1.3, REST/JSON)" --> ING
    ING -- "HTTP/8080" --> GW
    GW -- "HTTP/REST + JWT" --> AUTH
    GW -- "HTTP/REST" --> PROD
    GW -- "HTTP/REST" --> ORD
    ORD -- "HTTP/REST or gRPC + traceparent" --> PROD
    ORD -- "HTTP/REST or gRPC + CircuitBreaker" --> PAY
    ORD -- "AMQP/5672 or Kafka/9092 (Async)" --> MQ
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

1. **Bước 1 — Chuẩn bị hạ tầng, mạng & phân vùng bảo mật:** Tạo Kubernetes cluster (hoặc Docker host + network `shopmini-net`), namespace `shopmini`, cấu hình Ingress/TLS 1.3, Firewall/NetworkPolicy và Persistent Volumes (PVC).
2. **Bước 2 — Quản lý cấu hình & bí mật (*Defer Binding*):** Tạo `ConfigMap` (URL nội bộ, cổng, Cache TTL) và `Secret` (DB password, JWT secret, SMTP creds — tuyệt đối không hardcode trong image).
3. **Bước 3 — Triển khai tầng Stateful (Data & Broker):** Khởi động 3 DB PostgreSQL riêng (`product_db`, `order_db`, `payment_db`), Redis Cache, RabbitMQ/Kafka; chạy migration schema (Alembic/Flyway).
4. **Bước 4 — Build, quét CVE & đẩy Artifact Image:** Build `Dockerfile` multi-stage gắn tag version (`:1.0.0`), quét lỗ hổng bằng Trivy rồi push lên Registry (GHCR/Harbor).
5. **Bước 5 — Triển khai Stateless Pods & API Gateway:** Apply manifest Deployment/Service kèm `readinessProbe`, `livenessProbe`, `resources`, `HPA`; cấu hình route, JWT và Rate Limit trên API Gateway.
6. **Bước 6 — Triển khai Operational/Observability Stack:** Cài OTel Collector, Prometheus, Loki, Jaeger, Grafana để giám sát thời gian thực.
7. **Bước 7 — Smoke Test & CI/CD tự động:** Kiểm thử khói qua domain công khai, xác nhận `/health`, metrics, logs, traces và bật Rolling Update tự động trên GitHub Actions / Argo CD.

### Bản in câu lệnh triển khai mẫu

```bash
# Cách A: Triển khai cục bộ bằng Docker Compose
docker compose -f infra/docker-compose.yml up -d --build
docker compose -f infra/docker-compose.yml ps

# Cách B: Triển khai Production trên Kubernetes
docker build -t ghcr.io/shopmini/order-service:1.0.0 ./services/order-service
docker push ghcr.io/shopmini/order-service:1.0.0

kubectl create namespace shopmini --dry-run=client -o yaml | kubectl apply -f -
kubectl -n shopmini create secret generic shopmini-secrets \
  --from-literal=JWT_SECRET='change-me-strong-secret' \
  --from-literal=DB_PASSWORD='strong-db-password' \
  --dry-run=client -o yaml | kubectl apply -f -

kubectl -n shopmini apply -f k8s/infra/
kubectl -n shopmini wait --for=condition=ready pod -l tier=infra --timeout=120s
kubectl -n shopmini apply -f k8s/services/
kubectl -n shopmini apply -f k8s/gateway/
kubectl -n shopmini apply -f k8s/hpa/

kubectl -n shopmini get pods,svc,ingress,hpa
kubectl -n shopmini rollout status deployment/order-service
```

---

## 5. Minh họa giao diện hệ thống & Kết quả demo thật

```text
+------------------------------------------------------------------------+
| [ShopMini]     Tim kiem san pham...        [Gio hang (2)] [student01]  |
+------------------------------------------------------------------------+
| Trang chu > San pham                                                   |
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

*Output kiểm chứng từ `python3 demos/microservices_demo.py`:* thiếu JWT → `401`; đặt `ORD-0001` → `201` + async email; `GET /P002` chuyển từ `Cache MISS` → `Cache HIT`; khi `payment` lỗi 2 lần → `CircuitBreaker OPEN` và **Saga Rollback** giữ nguyên tồn kho `P002 = 5`.

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **5 nhóm Quality Attributes (ISO 25010) & Tactics (Slide 02):**
   - *Availability* ($\frac{\text{MTBF}}{\text{MTBF}+\text{MTTR}} \ge 99.9\%$): Detect (*Heartbeat, Timeout*) + Recover (*Active Redundancy, Retry, Saga Rollback*) + Prevent (*ACID*).
   - *Performance & Scalability*: *Bound execution*, *Concurrency (MQ)*, *Multiple copies of computations (LB/HPA) & data (Redis)*.
   - *Modifiability & Deployability*: *Reduce Size/Coupling, Increase Cohesion, Defer Binding (ConfigMap)*.
   - *Security (CIA + AuthN/AuthZ/Nonrepudiation)*: *Detect/Resist/React* (TLS, JWT, Rate Limit, NetworkPolicy).
   - *Testability & Observability*: `/health`, `/metrics`, OTel/Loki/Jaeger/Prometheus.
2. **QA Scenario mẫu (6 phần):** Source → Stimulus (`payment` sập) → Environment (200 VU) → Artifact (`order/product/payment`) → Response (Timeout + CB OPEN + Saga hoàn kho) → Measure (`<2s`, `/products` 0% lỗi).
3. **Công cụ kiểm tra:** UptimeRobot, Pingdom, JMeter, Locust, k6, Acunetix, OWASP ZAP, Trivy, `docker stop`.
4. **Deployment View (Allocation / Deployment Viewpoint):** Client (`HTTPS/443`) → DMZ Ingress/API Gateway (`:8080`) → Stateless Pods HPA (`auth, product, order, payment, notification`) → Stateful Tier (Redis `:6379`, MQ `:5672/:9092`, 3 PostgreSQL riêng `:5432`) + Observability Node.
5. **7 bước triển khai:** Hạ tầng/Network → ConfigMap/Secret → Stateful + migrate DB → Build/scan/push image → Deploy Pods/HPA/Gateway → Observability → Smoke test & CI/CD.

## Checklist tài liệu in cần nộp kèm (Câu 1)
- [ ] Bản in giao diện hệ thống (trang sản phẩm / đặt hàng).
- [ ] Bản in câu lệnh kiểm tra chất lượng (`curl`, `trivy`, `zap`, `k6`/`jmeter`, `docker stop`).
- [ ] Bản in câu lệnh triển khai (`docker compose up -d`, `kubectl apply`, `rollout status`).
