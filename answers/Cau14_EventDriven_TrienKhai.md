# Câu 14 — Event-Driven Architecture (EDA): Góc nhìn triển khai

> **Đề bài:** Vẽ sơ đồ góc nhìn triển khai và ghi chú trên sơ đồ các công cụ có thể sử dụng để triển khai từng thành phần của kiến trúc Event-Driven trong bài thực hành. Liệt kê các bước cần thực hiện để triển khai hệ thống theo góc nhìn triển khai này. *(Sinh viên nộp kèm bản in một số câu lệnh cần thiết, hoặc giao diện công cụ trực tuyến, để triển khai.)*

---

## 1. Sơ đồ góc nhìn triển khai (Deployment View)

```mermaid
flowchart TB
    subgraph Client["Client Device"]
        FE["Web UI (React/Next.js)<br/>Hosting: Nginx / Vercel"]
    end

    subgraph Edge["Ingress / API Edge"]
        ING["Nginx Ingress Controller<br/>(TLS 1.3 :443, Rate Limit)"]
    end

    subgraph K8s["Docker Host / Kubernetes Cluster (Namespace: shopmini-eda)"]
        subgraph Producers["Producer Nodes"]
            API["Order Ingestion API Pod (x2..5, HPA)<br/>(FastAPI :8000, Pydantic Validator)"]
        end

        subgraph BrokerCluster["Message Broker Cluster (StatefulSet + PVC)"]
            KAFKA["Apache Kafka Cluster (KRaft mode)<br/>Broker 1/2/3 (:9092)<br/>Topics: order.created (3 partitions), order.dlq"]
            SR["Schema Registry Container (:8081)<br/>(Confluent / Apicurio)"]
            UI_K["Kafka UI / Kafdrop (:8082)<br/>(Quản trị topic & xem message)"]
        end

        subgraph ConsumerNodes["Consumer Group Pods (Scale theo KEDA Consumer Lag)"]
            C_INV["inventory-consumer (x1..3)<br/>(Python Worker)"]
            C_BILL["billing-consumer (x1..3)<br/>(Node/Java Worker)"]
            C_NOTI["notification-consumer (x1..3)<br/>(Python Worker)"]
        end

        subgraph DataNodes["Databases (StatefulSets)"]
            DB_INV[("PostgreSQL: inventory_db<br/>(:5432, PVC)")]
            DB_BILL[("PostgreSQL: billing_db<br/>(:5432, PVC)")]
            SMTP["Mailpit / SMTP Relay (:1025)"]
        end

        subgraph ObsNodes["Observability Stack"]
            EXP["kafka-exporter (:9308)"]
            OTEL["OTel Collector (:4317)"]
            PROM["Prometheus (:9090) + Grafana (:3000)"]
            LOKI["Loki + Promtail (:3100)"]
            JAEGER["Jaeger (:16686)"]
        end
    end

    FE -- "HTTPS/443" --> ING -- "HTTP/8000" --> API
    API -- "HTTP/8081 Check Schema" --> SR
    API -- "Kafka Protocol/9092 (acks=all)" --> KAFKA
    KAFKA -- "Pull messages (consumer groups)" --> C_INV & C_BILL & C_NOTI
    C_INV -- "TCP/5432" --> DB_INV
    C_BILL -- "TCP/5432" --> DB_BILL
    C_NOTI -- "SMTP/1025" --> SMTP
    UI_K -. "Admin inspect" .-> KAFKA
    EXP -. "Scrape lag" .-> KAFKA
    PROM --> EXP & API & ConsumerNodes
    OTEL --> JAEGER
    ConsumerNodes & API -- "OTLP/4317" --> OTEL
    JAEGER -. "Query traces" .-> PROM
    LOKI -. "Query logs" .-> PROM
```

*(Lưu ý: Nếu bài thực hành dùng **RabbitMQ** thay Kafka, chỉ cần thay cụm Kafka bằng `RabbitMQ (:5672 AMQP, :15672 Management UI)` với `exchange = orders`, `queue = order.inventory / order.billing / order.notify`, và `dead-letter-exchange = orders.dlx`.)*

### Bảng node, artifact, công cụ & giao thức

| Node / Thành phần | Công cụ triển khai | Artifact / Cấu hình | Giao thức |
| :--- | :--- | :--- | :--- |
| **Order Ingestion API** | Docker / K8s Deployment + HPA | `order-ingestion-api:1.0` | `HTTP/8000`, `Kafka/9092` |
| **Kafka Cluster (KRaft)** | Docker / Strimzi Operator / Confluent Cloud | Persistent Volume (`kafka_data`), `replication.factor=3`, `min.insync.replicas=2` | `TCP/9092` (+ SASL/TLS trên prod) |
| **Schema Registry** | Docker / Confluent | Đăng ký `order_created.v1.json` | `HTTP/8081` |
| **Consumers (3 groups)** | Docker / K8s Deployment + **KEDA** | `inventory-`, `billing-`, `notification-consumer:1.0` | `Kafka/9092`, `SQL/5432`, `SMTP` |
| **Kafka UI & Exporter** | `provectuslabs/kafka-ui`, `kafka-exporter` | Giao diện web quản trị + export lag | `HTTP/8082`, `HTTP/9308` |
| **Observability** | OTel Collector, Prometheus, Loki, Jaeger, Grafana | Dashboard `Consumer Lag` & `DLQ count` | `gRPC/4317`, `HTTP/9090,3000,16686` |

---

## 2. Các bước triển khai hệ thống theo góc nhìn triển khai

1. **Bước 1 — Chuẩn bị mạng & lưu trữ bền vững:** Tạo Docker network (`eda-net`) hoặc K8s namespace (`shopmini-eda`), cấp PVC cho Kafka/RabbitMQ và các DB (`inventory_db`, `billing_db`).
2. **Bước 2 — Triển khai Message Broker & Schema Registry:** Khởi động cụm Kafka (KRaft mode — không cần ZooKeeper) và Schema Registry; chờ healthcheck `OK`.
3. **Bước 3 — Khởi tạo Topics, Partitions & DLQ:** Tạo trước `order.created` (VD: `3 partitions` để chạy song song tối đa 3 consumer/group), `order.dlq`, cấu hình chính sách `retention.ms` (7 ngày cho topic chính, 30 ngày cho DLQ).
4. **Bước 4 — Triển khai Databases & chạy migration:** Tạo bảng `inventory`, `processed_events` (idempotency table), và `invoices`.
5. **Bước 5 — Triển khai Consumers & Producer API:** Build Docker images cho 3 consumer và `order-ingestion-api`, cấu hình biến môi trường (`KAFKA_BOOTSTRAP_SERVERS`, `SCHEMA_REGISTRY_URL`, `OTEL_EXPORTER_OTLP_ENDPOINT`). Khởi động consumers trước hoặc song song với API.
6. **Bước 6 — Triển khai Observability & Kafka UI:** Khởi động `kafka-exporter`, Prometheus, Loki, Jaeger, Grafana, và Kafka UI để giám sát lag và DLQ.
7. **Bước 7 — Kiểm thử khói (Smoke Test):** Gửi 1 đơn hợp lệ (`202 Accepted`) và 1 đơn lỗi → kiểm tra Kafka UI thấy message ở đúng `order.created` và `order.dlq`, cả 3 consumer group xử lý xong (`lag = 0`).

---

## 3. Bản in câu lệnh triển khai mẫu

```bash
# 1. Khoi dong toan bo ha tang EDA (Kafka, Schema Registry, Kafka UI, DBs, Services, Monitoring)
docker compose -f infra/docker-compose.yml up -d --build
docker compose -f infra/docker-compose.yml ps

# 2. Tao topic chinh (3 partitions) va topic Dead Letter Queue (DLQ)
docker compose -f infra/docker-compose.yml exec kafka \
  kafka-topics.sh --bootstrap-server kafka:9092 --create --if-not-exists \
  --topic order.created --partitions 3 --replication-factor 1 --config retention.ms=604800000

docker compose -f infra/docker-compose.yml exec kafka \
  kafka-topics.sh --bootstrap-server kafka:9092 --create --if-not-exists \
  --topic order.dlq --partitions 1 --replication-factor 1 --config retention.ms=2592000000

# 3. Liet ke va kiem tra cau hinh topics
docker compose -f infra/docker-compose.yml exec kafka \
  kafka-topics.sh --bootstrap-server kafka:9092 --describe

# 4. Mo rong so luong inventory-consumer len 3 de xu ly song song 3 partitions
docker compose -f infra/docker-compose.yml up -d --scale inventory-consumer=3

# 5. Smoke test gui 1 su kien hop le & kiem tra Consumer Group Lag
curl -i -X POST http://localhost:8000/api/orders \
  -H "Content-Type: application/json" \
  -d '{"order_id":"ORD-1001","customer_email":"an@example.com","items":[{"sku":"P001","qty":2,"unit_price":1200000}]}'

docker compose -f infra/docker-compose.yml exec kafka \
  kafka-consumer-groups.sh --bootstrap-server kafka:9092 --describe --all-groups

# 6. Neu dung RabbitMQ / Cloud (Upstash / Confluent Cloud) - vi du kiem tra tren Kubernetes
kubectl -n shopmini-eda apply -f k8s/
kubectl -n shopmini-eda get pods,svc
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Deployment View:** FE → Nginx Ingress (`HTTPS/443`) → `order-ingestion-api` (`:8000`) + Schema Registry (`:8081`) → **Kafka KRaft (`:9092`, `order.created` 3 partitions + `order.dlq`)** → 3 Consumer Pods (`inventory`, `billing`, `notification` scale theo KEDA) → `inventory_db`, `billing_db`, SMTP + Monitoring (`kafka-exporter`, Prometheus, Loki, Jaeger, Grafana, Kafka UI).
2. **7 bước triển khai:** Network/PVC → Kafka & Schema Registry → Tạo topic & DLQ (retention/partitions) → DB & migration → Deploy consumers & API → Deploy Observability → Smoke test & check lag = 0.

## Checklist tài liệu in cần nộp kèm (Câu 14)
- [ ] Bản in câu lệnh triển khai (`docker compose up -d`, `kafka-topics.sh --create`, `--scale`, `kafka-consumer-groups.sh`).
- [ ] (Nếu dùng dịch vụ online) Bản in giao diện Kafka UI / RabbitMQ Management / Confluent Cloud dashboard.
