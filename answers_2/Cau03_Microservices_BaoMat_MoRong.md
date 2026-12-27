# Câu 3 — Microservices: Góc nhìn bảo mật & Góc nhìn mở rộng *(Bản bám sát 5 Slide)*

> **Đề bài:** Vẽ sơ đồ góc nhìn bảo mật và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt bảo mật cho từng thành phần của kiến trúc Microservices trong bài thực hành. Vẽ sơ đồ góc nhìn mở rộng và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt việc mở rộng từng thành phần của kiến trúc Microservices trong bài thực hành. *(Sinh viên nộp kèm bản in một số giao diện liên quan đến bảo mật, và bản in một số câu lệnh cần thiết để thiết lập việc mở rộng và thực hiện việc mở rộng hệ thống.)*

**Định vị lý thuyết theo 5 Slide:**
- Theo **Rozanski & Woods (Slide 05)**, Bảo mật và Mở rộng không chỉ là một View riêng lẻ mà là **2 trong 4 Core Perspectives** cắt ngang (*crosscutting*) qua các View khác (*Functional, Information, Concurrency, Deployment, Operational*):
  1. **Security Perspective** — áp dụng mô hình **CIA + AuthN/AuthZ/Nonrepudiation** và 3 nhóm **Security Tactics** (*Detect / Resist / React to Attacks* — Slide 02).
  2. **Performance and Scalability Perspective** — áp dụng **Performance Tactics** (*Control Resource Demand & Manage Resources* — Slide 02) kết hợp *Multi-Tier, Load-Balanced Cluster (stateless), Failover Cluster* (Slide 04).

---

## 1. Góc nhìn Bảo mật (Security Perspective — Defense in Depth)

### 1.1. Sáu thuộc tính bảo mật cốt lõi theo Slide 02
- **3 trụ cột CIA:** **Confidentiality** (TLS 1.3, mTLS, AES-256, Vault), **Integrity** (chữ ký JWT RS256, Prepared Statements, Pydantic validation), **Availability** (WAF, Rate Limiting chống DoS).
- **3 đặc tính hỗ trợ CIA:** **Authentication** (Keycloak OAuth2/OIDC + MFA), **Authorization** (RBAC `customer`/`admin`, K8s NetworkPolicy), **Nonrepudiation** (Audit log bất biến kèm `user_id`, `trace_id`, `timestamp` ở `order-service` & `payment-service`).

### 1.2. Sơ đồ góc nhìn bảo mật (chú thích công cụ & Tactics Slide 02)

```mermaid
flowchart TB
    USER["Client / Attacker"]

    subgraph L1["Lớp 1: Biên mạng — Detect & Resist (Limit Exposure/Access)"]
        WAF["WAF & DDoS Protection<br/>(Cloudflare / ModSecurity)<br/>Tactic: Detect Service Denial"]
        TLS["TLS 1.3 Termination<br/>(Nginx Ingress + Cert-Manager)<br/>Tactic: Encrypt Data in Transit"]
    end

    subgraph L2["Lớp 2: Xác thực & Phân quyền — Authenticate / Authorize / React"]
        GW["API Gateway (Kong / Spring Cloud Gateway)<br/>- Rate Limiting via Redis (React/Limit)<br/>- Verify JWT Signature (Verify Integrity)<br/>- CORS & Input Size Limit"]
        IDP["Identity Provider (Auth Service)<br/>(Keycloak - OAuth2 / OIDC / RS256)<br/>Tactics: Authenticate, Authorize (RBAC),<br/>Revoke Access, Lock Account (MFA)"]
    end

    subgraph L3["Lớp 3: Nội bộ Zero-Trust — Separate Entities & Least Privilege"]
        MESH["Service Mesh mTLS (Istio / Linkerd)<br/>+ K8s NetworkPolicy (Deny-All Default)<br/>Tactics: Encrypt, Limit Access, Separate Entities"]
        PROD["Product Service<br/>(Prepared Statements, RBAC Scope)"]
        ORD["Order Service<br/>(Input Validation, Audit Log -> Nonrepudiation)"]
        PAY["Payment Service<br/>(Idempotency Key, PCI Tokenization)"]
        MQ["Message Broker (RabbitMQ/Kafka)<br/>(TLS + SASL SCRAM + Topic ACL)"]
    end

    subgraph L4["Lớp 4: Dữ liệu, Secrets & Quét lỗ hổng"]
        VAULT["Secret Management<br/>(HashiCorp Vault / K8s Sealed Secrets)"]
        DB[("PostgreSQL (Encryption at Rest AES-256)<br/>Least-Privilege DB User riêng từng DB")]
        SCAN["Security Testing & CI Scan<br/>(Acunetix, OWASP ZAP, Trivy, SonarQube)"]
    end

    USER -- "HTTPS/443" --> WAF --> TLS --> GW
    GW -- "OIDC / JWKS Public Key" --> IDP
    GW -- "mTLS + JWT Claims" --> MESH
    MESH --> PROD & ORD & PAY
    ORD -- "TLS + SASL" --> MQ
    PROD & ORD & PAY -- "Fetch secrets dynamically" --> VAULT
    PROD & ORD & PAY -- "TLS + Least-privilege creds" --> DB
    SCAN -. "Chặn lỗ hổng & CVE Critical" .-> MESH
```

### 1.3. Ánh xạ thành phần → Security Tactics (Slide 02) → Công cụ & Rủi ro cần tránh (Slide 05 Pitfalls)

| Thành phần | Security Tactics (Slide 02) | Công cụ cài đặt | Pitfall & Risk Reduction (Slide 05) |
| :--- | :--- | :--- | :--- |
| **WAF / Ingress** | *Detect service denial*, *Encrypt data*, *Limit exposure* | Cloudflare WAF, Nginx Ingress + Cert-Manager (TLS 1.3) | Quên gia hạn SSL → tự động hóa bằng Cert-Manager. |
| **API Gateway** | *Verify message integrity*, *Limit access*, *React (429)* | Kong / Spring Cloud Gateway + Redis Rate Limit | Để lộ stack trace nội bộ → chuẩn hóa error message. |
| **Auth Service** | *Authenticate*, *Authorize*, *Revoke access*, *Lock account* | Keycloak (OAuth2/OIDC, RS256, MFA, Argon2/bcrypt) | Access token sống quá lâu → đặt TTL ngắn (15 phút) + Refresh rotation. |
| **Service Mesh & Network** | *Encrypt data*, *Separate entities*, *Limit access* | Istio/Linkerd **mTLS**, K8s `NetworkPolicy` | Tin tưởng mạng nội bộ → áp dụng Zero-Trust Deny-All mặc định. |
| **Services & Broker** | *Verify integrity*, *Nonrepudiation (Audit)*, *Authorize* | Pydantic/Bean Validation, Audit Log, Kafka SASL/ACL | Tin dữ liệu đầu vào → validate ở cả Gateway và từng service. |
| **DB, Secrets & CI** | *Encrypt at rest*, *Limit exposure*, *Inform actors* | Vault, AES-256, **Acunetix**, **OWASP ZAP**, **Trivy** | Commit `.env` lên Git → dùng Secret Manager + quét pre-commit. |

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

## 2. Góc nhìn Mở rộng (Performance & Scalability Perspective)

### 2.1. Liên hệ lý thuyết Slide 02 & Slide 04
- **Performance Tactics (Slide 02 — Manage Resources):** *Increase resources* (HPA / Cluster Autoscaler), *Introduce concurrency* (Kafka partitions & async consumers), *Maintain multiple copies of computations* (**Load-Balanced Cluster** stateless), *Maintain multiple copies of data* (Redis Cache + PostgreSQL Read Replicas), *Bound queue sizes* (Rate limit / Backpressure).
- **Slide 04 (Load-Balanced Cluster):** Cụm chia tải đạt hiệu quả mở rộng cao nhất khi các service là **stateless** (không lưu session trong RAM server; đẩy trạng thái phiên ra JWT/Redis). Kết hợp **Failover Cluster** cho tầng DB/Cache để không mất khả năng sẵn sàng khi scale.

### 2.2. Sơ đồ góc nhìn mở rộng (chú thích công cụ & Tactics)

```mermaid
flowchart TB
    TRAFFIC["Tải tăng đột biến (Growth Scenario: 200,000 req / 5 phút)"]

    CDN["CDN (Cloudflare / CloudFront)<br/>Tactic: Multiple copies of static data"]
    LB["Load Balancer (Nginx / HAProxy / AWS ALB)<br/>Round-Robin / Least-Connections"]

    subgraph Stateless["Tầng Stateless — Load-Balanced Cluster + K8s HPA"]
        GWS["API Gateway Replicas (x2 → x6)<br/>(HPA theo CPU / RPS)"]
        PROD_S["Product Service Pods (x2 → x10)<br/>(HPA theo CPU > 60%)"]
        ORD_S["Order Service Pods (x2 → x8)<br/>(HPA theo CPU > 65%)"]
        NOTI_S["Notification Workers (x1 → x5)<br/>(KEDA scale theo Queue/Lag)"]
    end

    subgraph CacheLayer["Tầng Cache & Messaging — Concurrency & Copies of Data"]
        REDIS_C[("Redis Cluster / Sentinel<br/>(Cache-Aside + Failover)")]
        KAFKA_C[("Kafka Topic: 6 Partitions<br/>(Tăng song song Consumer Group)")]
    end

    subgraph DataLayer["Tầng Cơ sở dữ liệu — Tách Đọc/Ghi & Sharding"]
        PG_M[("PostgreSQL Primary<br/>(Write + Failover Standby)")]
        PG_R1[("Read Replica 1 (Read)")]
        PG_R2[("Read Replica 2 (Read)")]
    end

    subgraph ClusterAuto["Mở rộng hạ tầng (Increase Resources)"]
        CA["Kubernetes Cluster Autoscaler<br/>(Tự thêm Worker Node khi Pod Pending)"]
        MS["Metrics Server + Prometheus Adapter"]
    end

    TRAFFIC --> CDN --> LB --> GWS
    GWS --> PROD_S & ORD_S
    PROD_S --> REDIS_C
    PROD_S -- "Reads" --> PG_R1 & PG_R2
    ORD_S -- "Writes" --> PG_M
    PG_M -. "Streaming Replication" .-> PG_R1 & PG_R2
    ORD_S --> KAFKA_C --> NOTI_S
    MS -. "CPU / Lag metrics" .-> Stateless
    CA -. "Thêm VM/Node" .-> Stateless
```

### 2.3. Công cụ & Chiến lược mở rộng từng thành phần

| Thành phần | Chiến lược & Tactic | Công cụ |
| :--- | :--- | :--- |
| **Tài nguyên tĩnh (FE/ảnh)** | Offload biên giảm tải origin (*Multiple copies of data*). | Cloudflare CDN / CloudFront. |
| **Gateway & Stateless Services** | **Scale-out** ngang tự động (*Multiple copies of computations*). | **Nginx/HAProxy**, **Kubernetes HPA**, Metrics Server. |
| **Async Workers** | Scale theo độ dài hàng đợi/lag (*Concurrency*). | **KEDA** đọc RabbitMQ queue depth / Kafka lag. |
| **Message Broker** | Tăng số **partition** để consumer xử lý song song. | Apache Kafka / RabbitMQ Quorum Queues. |
| **Cache** | Sharding + HA failover giảm >80% query DB. | **Redis Cluster / Sentinel** (hoặc Memcached). |
| **Database** | Read/Write splitting, Connection Pooling (**PgBouncer**), Sharding. | PostgreSQL Primary + Read Replicas, Citus. |
| **Worker Nodes** | Thêm VM/Node tự động (*Increase resources*). | Cluster Autoscaler / Karpenter. |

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

# 3. Thực hiện mở rộng thủ công khẩn cấp trước Flash Sale
kubectl -n shopmini scale deployment order-service --replicas=6

# 4. Mở rộng với Docker Compose (môi trường lab cục bộ)
docker compose -f infra/docker-compose.yml up -d --scale product-service=3 --scale notification-service=2

# 5. Mở rộng số Partition của Kafka topic để tăng song song Consumer
kafka-topics.sh --bootstrap-server kafka:9092 --alter --topic order.confirmed --partitions 6

# 6. Theo dõi quá trình scale trực tiếp khi chạy JMeter / Locust / k6
kubectl -n shopmini get hpa -w
kubectl -n shopmini get pods -l app=product-service -w
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Security Perspective (Slide 02, 05 — CIA + AuthN/AuthZ/Nonrepudiation):**
   - *Detect:* WAF/Rate limit, Verify JWT signature.
   - *Resist:* TLS 1.3, Keycloak OAuth2/RBAC, Istio mTLS, K8s NetworkPolicy, Vault, AES-256.
   - *React:* Revoke token, Lock account, Alert, chặn `401/403/429`. Kiểm tra bằng Acunetix, OWASP ZAP, Trivy.
2. **Performance & Scalability Perspective (Slide 02, 04, 05):**
   - CDN → Load Balancer (Nginx/HAProxy) → **Stateless Load-Balanced Cluster** + **K8s HPA** (`product`, `order`) + **KEDA** (`notification`) → Redis Cluster → Kafka nhiều partition → PostgreSQL Primary + Read Replicas + Cluster Autoscaler.
   - *Tactics:* Increase resources, Concurrency, Multiple copies of computations/data.
3. **Lệnh trọng tâm:** `kubectl autoscale`, `kubectl scale`, `docker compose up -d --scale`, `kafka-topics.sh --alter --partitions`, `kubectl get hpa -w`.

## Checklist tài liệu in cần nộp kèm (Câu 3)
- [ ] Bản in giao diện bảo mật (Keycloak login/MFA, phân quyền RBAC, kết quả test `401`/`403`/`429` hoặc báo cáo OWASP ZAP/Trivy).
- [ ] Bản in câu lệnh thiết lập mở rộng (`product-hpa.yaml`, `kubectl autoscale`).
- [ ] Bản in câu lệnh thực hiện & theo dõi mở rộng (`kubectl scale`, `docker compose --scale`, `kubectl get hpa -w`).
