# Câu 3 — Microservices: Góc nhìn bảo mật & Góc nhìn mở rộng

> **Đề bài:** Vẽ sơ đồ góc nhìn bảo mật và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt bảo mật cho từng thành phần của kiến trúc Microservices trong bài thực hành. Vẽ sơ đồ góc nhìn mở rộng và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt việc mở rộng từng thành phần của kiến trúc Microservices trong bài thực hành. *(Sinh viên nộp kèm bản in một số giao diện liên quan đến bảo mật, và bản in một số câu lệnh cần thiết để thiết lập việc mở rộng và thực hiện việc mở rộng hệ thống.)*

---

## 1. Sơ đồ góc nhìn bảo mật (Security View — Defense in Depth)

Nguyên tắc thiết kế bảo mật trong Microservices là **phòng thủ theo chiều sâu (Defense in Depth)** và **Zero Trust** (không tin tưởng mặc định bất kỳ request nội bộ nào):

```mermaid
flowchart TB
    USER["Client / Attacker"]

    subgraph L1["Lớp 1: Biên mạng (Edge Security)"]
        WAF["WAF & DDoS Protection<br/>(Cloudflare / ModSecurity)"]
        TLS["TLS 1.3 Termination<br/>(Nginx Ingress + Cert-Manager / Let's Encrypt)"]
    end

    subgraph L2["Lớp 2: Xác thực & Kiểm soát truy cập API"]
        GW["API Gateway (Kong / Spring Cloud Gateway)<br/>- Rate Limiting (Redis)<br/>- JWT Signature & Exp Check<br/>- CORS & Input Size Limit"]
        IDP["Identity Provider (Auth Service)<br/>(Keycloak - OAuth2 / OIDC / RS256 JWT)<br/>MFA, RBAC (USER/ADMIN)"]
    end

    subgraph L3["Lớp 3: Mạng nội bộ & Dịch vụ (Zero Trust Mesh)"]
        MESH["Service Mesh mTLS (Istio / Linkerd)<br/>+ Kubernetes NetworkPolicy (Deny-All Default)"]
        PROD["Product Service<br/>(Prepared Statements, RBAC Scope)"]
        ORD["Order Service<br/>(Input Validation Pydantic/Bean, Audit Log)"]
        PAY["Payment Service<br/>(Idempotency Key, PCI Tokenization)"]
        MQ["Message Broker (RabbitMQ/Kafka)<br/>(TLS + SASL SCRAM + Topic ACL)"]
    end

    subgraph L4["Lớp 4: Dữ liệu, Bí mật & Chuỗi cung ứng"]
        VAULT["Secret Management<br/>(HashiCorp Vault / K8s Sealed Secrets)"]
        DB[("PostgreSQL (Encryption at Rest AES-256)<br/>Least-Privilege DB User riêng từng DB")]
        SCAN["CI/CD Security Scan<br/>(Trivy Container Scan, SAST SonarQube, Dependabot)"]
    end

    USER -- "HTTPS/443" --> WAF --> TLS --> GW
    GW -- "OIDC / JWKS Public Key" --> IDP
    GW -- "mTLS + JWT Claims" --> MESH
    MESH --> PROD
    MESH --> ORD
    MESH --> PAY
    ORD -- "TLS + SASL" --> MQ
    PROD & ORD & PAY -- "Fetch secrets dynamically" --> VAULT
    PROD & ORD & PAY -- "TLS + Least-privilege creds" --> DB
    SCAN -. "Chặn image có CVE Critical" .-> MESH
```

### Chi tiết biện pháp bảo mật theo từng thành phần

| Thành phần | Mối đe dọa chính | Công cụ & Cơ chế phòng vệ |
| :--- | :--- | :--- |
| **WAF / Ingress** | DDoS, SQLi, XSS, nghe lén MITM | Cloudflare WAF / ModSecurity, **TLS 1.3** + **Cert-Manager** tự gia hạn SSL, HSTS header. |
| **API Gateway** | Brute-force, API abuse, token giả | **Rate Limiting** (VD: 100 req/phút/IP hoặc user), verify **JWT** (`RS256`, `exp`, `iss`, `aud`), tắt lộ stack trace. |
| **Auth Service** | Chiếm đoạt phiên, leo thang quyền | **Keycloak** (OAuth2 + OIDC), mật khẩu băm `Argon2`/`bcrypt`, Access Token ngắn (15 phút) + Refresh Token xoay vòng (rotation), RBAC (`customer`, `admin`). |
| **Giao tiếp nội bộ** | Di chuyển ngang (lateral movement) khi 1 pod bị chiếm | **Istio/Linkerd mTLS** mã hóa 2 chiều + **K8s NetworkPolicy** (chỉ cho `order-service` gọi `payment-service`, cấm `notification-service` đọc `payment_db`). |
| **Service & Broker** | Injection, replay payment, đọc trộm queue | Validate schema đầu vào (Pydantic/Zod/Bean Validation), parameterized queries, `Idempotency-Key`, Kafka/RabbitMQ ACL + SASL/TLS. |
| **DB & Secrets** | Rò rỉ mật khẩu trong Git, dump DB | **HashiCorp Vault** / `.env` không commit Git, **K8s Secrets** mã hóa etcd, user DB quyền tối thiểu, mã hóa ổ đĩa **AES-256**. |
| **Image & Code** | Lỗ hổng thư viện (supply chain) | **Trivy** quét container image trong CI/CD, **OWASP ZAP** quét DAST, chạy container bằng user non-root. |

### Minh họa giao diện liên quan đến bảo mật (Bản in đính kèm)

```text
[1] Keycloak Login & MFA UI                 [2] Kong / Gateway Auth & Rate-Limit Log
+-----------------------------------+       +----------------------------------------+
|  ShopMini SSO (OAuth2 / OIDC)     |       | Request: POST /api/orders              |
|  Username: [ student01          ] |       |  - No JWT      -> 401 Unauthorized     |
|  Password: [ •••••••••••        ] |       |  - Bad Role    -> 403 Forbidden        |
|  OTP Code: [ 482 910            ] |       |  - >10 req/min -> 429 Too Many Req     |
|  [  Dang nhap bao mat (TLS 1.3) ] |       |  - Valid JWT   -> 201 Created (PASS)   |
+-----------------------------------+       +----------------------------------------+
```

---

## 2. Sơ đồ góc nhìn mở rộng (Scalability View)

Hệ thống mở rộng theo **trục ngang (Scale-out / Horizontal)** cho tầng stateless và **phân mảnh / sao chép (Replication / Sharding / Partitioning)** cho tầng dữ liệu & messaging:

```mermaid
flowchart TB
    TRAFFIC["Lưu lượng người dùng tăng đột biến (VD: Flash Sale 5000 RPS)"]

    CDN["CDN (Cloudflare / CloudFront)<br/>Offload ảnh, JS/CSS tĩnh"]
    LB["Load Balancer (Nginx / AWS ALB / MetalLB)<br/>Thuật toán Round-Robin / Least-Connections"]

    subgraph Stateless["Tầng Stateless — Mở rộng ngang tự động (Kubernetes HPA)"]
        GWS["API Gateway Replicas (x2 → x6)<br/>(HPA theo CPU / RPS)"]
        PROD_S["Product Service Pods (x2 → x10)<br/>(HPA theo CPU > 60%)"]
        ORD_S["Order Service Pods (x2 → x8)<br/>(HPA theo CPU > 65%)"]
        NOTI_S["Notification Workers (x1 → x5)<br/>(KEDA scale theo Queue/Lag)"]
    end

    subgraph CacheLayer["Tầng Cache & Messaging"]
        REDIS_C[("Redis Cluster / Sentinel<br/>(Cache-Aside + Read-Through)")]
        KAFKA_C[("Kafka Topic: 6 Partitions<br/>(Consumer Group song song)")]
    end

    subgraph DataLayer["Tầng Cơ sở dữ liệu — Tách Đọc/Ghi & Sharding"]
        PG_M[("PostgreSQL Primary<br/>(Xử lý Write)")]
        PG_R1[("Read Replica 1<br/>(Xử lý Read)")]
        PG_R2[("Read Replica 2<br/>(Xử lý Read)")]
    end

    subgraph ClusterAuto["Mở rộng hạ tầng (Infrastructure Scaling)"]
        CA["Kubernetes Cluster Autoscaler<br/>(Tự thêm Worker Node khi Pod Pending)"]
        MS["Metrics Server + Prometheus Adapter"]
    end

    TRAFFIC --> CDN --> LB --> GWS
    GWS --> PROD_S
    GWS --> ORD_S
    PROD_S --> REDIS_C
    PROD_S -- "Reads" --> PG_R1 & PG_R2
    ORD_S -- "Writes" --> PG_M
    PG_M -. "Streaming Replication" .-> PG_R1 & PG_R2
    ORD_S --> KAFKA_C --> NOTI_S
    MS -. "Cung cấp CPU/Lag metrics" .-> Stateless
    CA -. "Thêm VM/Node" .-> Stateless
```

### Công cụ & Chiến lược mở rộng từng thành phần

| Thành phần | Chiến lược mở rộng | Công cụ |
| :--- | :--- | :--- |
| **Tài nguyên tĩnh (FE/ảnh)** | Offload ra biên, giảm tải origin server. | **Cloudflare CDN / S3 + CloudFront**. |
| **API Gateway & Services** | **Horizontal Pod Autoscaler (HPA)** tăng/giảm số pod tự động dựa trên CPU/RAM/RPS. | **Kubernetes HPA**, **Metrics Server**, **Load Balancer**. |
| **Workers (`notification`)** | Scale theo độ dài hàng đợi (**event-driven autoscaling**), không chờ CPU tăng. | **KEDA** đọc RabbitMQ queue depth / Kafka consumer lag. |
| **Message Broker** | Tăng số **partition** (Kafka) để tăng mức song song của consumer group (tối đa `so_consumer = so_partition`). | **Apache Kafka / RabbitMQ Quorum Queues**. |
| **Cache** | **Redis Cluster** (sharding slot) + **Sentinel** (HA failover) giảm >80% query đọc vào DB. | **Redis Cluster**. |
| **Database** | **Read/Write Splitting** (Primary + Read Replicas); nếu ghi quá lớn → **Sharding / Partitioning** theo `order_date` hoặc `user_id`; dùng **PgBouncer** để connection pooling. | **PostgreSQL Replication**, **Citus / PgBouncer**. |
| **Worker Nodes** | Thêm node/VM khi cluster hết CPU/RAM. | **Cluster Autoscaler / Karpenter** (AWS/GCP/Azure). |

---

## 3. Bản in câu lệnh thiết lập và thực hiện mở rộng hệ thống

```bash
# 1. Cài đặt Metrics Server (để HPA đọc CPU/RAM)
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml

# 2. Thiết lập mở rộng tự động (HPA) cho product-service (2 -> 10 pods khi CPU > 60%)
kubectl -n shopmini autoscale deployment product-service --cpu-percent=60 --min=2 --max=10

# Hoặc dùng file manifest YAML (k8s/hpa/product-hpa.yaml)
cat <<'EOF' > product-hpa.yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: product-service-hpa
  namespace: shopmini
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: product-service
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 60
EOF
kubectl apply -f product-hpa.yaml

# 3. Thực hiện mở rộng thủ công khẩn cấp (Manual Scale trước giờ Flash Sale)
kubectl -n shopmini scale deployment order-service --replicas=6

# 4. Mở rộng với Docker Compose (môi trường lab cục bộ)
docker compose -f infra/docker-compose.yml up -d --scale product-service=3 --scale notification-service=2

# 5. Mở rộng số Partition của Kafka topic để tăng song song Consumer
kafka-topics.sh --bootstrap-server kafka:9092 --alter --topic order.confirmed --partitions 6

# 6. Theo dõi quá trình scale trực tiếp khi chạy load test (k6)
kubectl -n shopmini get hpa -w
kubectl -n shopmini get pods -l app=product-service -w
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Security View (4 lớp):** Biên (WAF, TLS 1.3) → API (Gateway JWT, Rate Limit, Keycloak OAuth2/OIDC/RBAC) → Nội bộ (Istio mTLS, K8s NetworkPolicy, Input Validation, SASL/ACL MQ) → Dữ liệu & CI/CD (Vault/Secrets, AES-256 DB least-privilege, Trivy scan).
2. **Scalability View:** CDN → Load Balancer → Stateless HPA (`product`, `order`, `gateway`) + KEDA theo queue lag (`notification`) → Redis Cluster → Kafka nhiều partition → PostgreSQL Primary + Read Replicas (+ Cluster Autoscaler thêm node).
3. **Lệnh trọng tâm:** `kubectl autoscale deployment product-service --cpu-percent=60 --min=2 --max=10`, `kubectl scale`, `docker compose up -d --scale ...`, `kubectl get hpa -w`.

## Checklist tài liệu in cần nộp kèm (Câu 3)
- [ ] Bản in giao diện bảo mật (màn hình đăng nhập Keycloak / OAuth2, phân quyền RBAC, hoặc kết quả test `401`/`403`/`429` / báo cáo Trivy).
- [ ] Bản in câu lệnh thiết lập mở rộng (`product-hpa.yaml`, `kubectl autoscale`).
- [ ] Bản in câu lệnh thực hiện & theo dõi mở rộng (`kubectl scale`, `docker compose --scale`, `kubectl get hpa -w`).
