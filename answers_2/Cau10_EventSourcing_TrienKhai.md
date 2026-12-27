# Câu 10 — Event Sourcing: Góc nhìn triển khai *(Bản bám sát 5 Slide)*

> **Đề bài:** Vẽ sơ đồ góc nhìn triển khai và ghi chú trên sơ đồ các công cụ có thể sử dụng để triển khai từng thành phần của hệ thống được thiết kế theo mẫu Event Sourcing trong bài thực hành. Liệt kê các bước cần thực hiện để triển khai hệ thống theo góc nhìn triển khai này. *(Sinh viên nộp kèm bản in một số câu lệnh cần thiết, hoặc giao diện công cụ trực tuyến, để triển khai.)*

**Định vị lý thuyết theo 5 Slide:**
- **Góc nhìn (Slide 01, 03, 05):** *Deployment Viewpoint* (Rozanski & Woods — Runtime Platform & Network Model) / *Allocation View — Deployment Style* (Views & Beyond) / *UML Deployment Diagram*, gắn kết với *Operational Viewpoint* (Backup/Restore Event Store & Monitoring Projection Lag).
- **Phong cách triển khai (Slide 04):** *Multi-Tier Deployment* với *Stateless Load-Balanced Pods* (`Command`, `Query`) tách biệt khỏi *Stateful Storage Tier* (Event Store bất biến có WAL backup và Read Model DB có thể rebuild).

---

## 1. Sơ đồ góc nhìn triển khai (Deployment Viewpoint — Allocation View)

```mermaid
flowchart TB
    subgraph Client["Client Tier (Browser)"]
        FE["LedgerBank Web UI<br/>(Artifact: React/Next.js bundle on Vercel/Nginx)"]
    end

    subgraph Edge["Edge / DMZ Tier"]
        ING["Nginx / Ingress Controller<br/>(TLS 1.3 Termination :443)"]
    end

    subgraph Compute["Application Tier — Docker Host / Kubernetes Cluster"]
        CMD_API["Command Service Pod (x2)<br/>(FastAPI / Spring Boot :8001)<br/>POST /api/commands"]
        QRY_API["Query Service Pod (x2..4, HPA)<br/>(FastAPI / Spring Boot :8002)<br/>GET /api/accounts"]
        PROJ["Projection Worker Pod (x1..2)<br/>(Catch-up consumer + checkpoint)"]
        REPLAY["Replay / Rebuild Job (On-demand K8s Job)<br/>(Tái tạo Read Model khi cần)"]
    end

    subgraph Storage["Stateful Storage Tier (Persistent Volumes + Backup)"]
        ES[("Event Store (Source of Truth)<br/>(EventStoreDB :2113 gRPC/HTTP<br/>hoặc PostgreSQL events :5432)<br/>PVC: es_data (Append-only, WAL Backup)")]
        RDB[("Read Model DB (Disposable/Rebuildable)<br/>(PostgreSQL account_summary :5432)<br/>PVC: read_data")]
        SNAP[("Snapshot & Checkpoint Store<br/>(PostgreSQL snapshots / Redis :6379)")]
    end

    subgraph Ops["Operational Monitoring & Backup (Operational Viewpoint)"]
        PROM["Prometheus + Grafana<br/>(Monitor Projection Lag & Append Latency)"]
        BAK["Automated Backup (S3 / MinIO)<br/>(WAL Archive & Daily Snapshot Event Store)"]
    end

    FE -- "HTTPS/443" --> ING
    ING -- "HTTP/8001 (/api/commands)" --> CMD_API
    ING -- "HTTP/8002 (/api/accounts)" --> QRY_API

    CMD_API -- "gRPC/TCP Append + OCC" --> ES
    CMD_API -- "Read/Write Snapshot" --> SNAP
    ES -- "Catch-up Subscription / Poll" --> PROJ
    PROJ -- "SQL Upsert Read View" --> RDB
    PROJ -. "Save Checkpoint" .-> SNAP
    QRY_API -- "SQL SELECT (Indexed)" --> RDB
    REPLAY -. "Read all events" .-> ES
    REPLAY -. "Rebuild view" .-> RDB

    PROM -. "Scrape /metrics" .-> CMD_API & QRY_API & PROJ
    ES -. "Continuous WAL backup" .-> BAK
```

### Bảng Node, Artifact, Công cụ & Giao thức (đúng rubric vấn đáp)

| Node / Container | Công cụ triển khai | Artifact / Module | Giao thức & Chính sách đặc thù |
| :--- | :--- | :--- | :--- |
| **Web UI** | Nginx / Vercel / Netlify | `dist/` (React bundle) | `HTTPS/443` |
| **Ingress / Proxy** | Nginx Ingress / Traefik | Routing `/api/commands` & `/api/accounts` | `HTTPS/443 → HTTP/8001,8002` |
| **Command Service** | Docker / K8s Deployment | `ledgerbank-cmd:1.0` | `HTTP/8001`; DB user chỉ có quyền `SELECT, INSERT` (*Security Tactic: Limit Access*) |
| **Query Service** | Docker / K8s Deployment + HPA | `ledgerbank-qry:1.0` | `HTTP/8002`, `TCP/5432` (scale độc lập theo tải đọc) |
| **Projection Worker** | Docker / K8s Deployment | `ledgerbank-projector:1.0` | Subscribe `:2113`/`:5432`, upsert Read DB + checkpoint |
| **Event Store** | **EventStoreDB** hoặc **PostgreSQL** | PVC `es_data` + **Backup bắt buộc** | `TCP/2113` hoặc `TCP/5432` |
| **Read Model DB** | PostgreSQL StatefulSet | PVC `read_data` (có thể xóa & rebuild) | `TCP/5432` |

**Design Rationale (Slide 01 & 05):** Tách rời `Command Service` và `Query Service` ở tầng triển khai cho phép scale riêng tải đọc (HPA) mà không làm tăng tranh chấp ghi lên Event Store; đồng thời phân quyền DB *append-only* bảo vệ *Integrity* ngay từ tầng hạ tầng.

---

## 2. Các bước triển khai hệ thống theo góc nhìn triển khai

1. **Bước 1 — Chuẩn bị lưu trữ bền vững & Backup:** Tạo PVC tách biệt cho **Event Store** (`es_data`) và **Read DB** (`read_data`); cấu hình WAL backup tự động cho Event Store lên S3/MinIO.
2. **Bước 2 — Triển khai Event Store, Snapshot Store & Read Model DB:** Khởi động EventStoreDB/PostgreSQL & Redis; chạy migration tạo `events` (`UNIQUE(aggregate_id, version)`), `snapshots`, `projection_checkpoints`, `account_summary`.
3. **Bước 3 — Siết phân quyền Append-Only (*Security Tactic: Limit Access*):** Thu hồi `UPDATE, DELETE` trên bảng `events` đối với user `cmd_writer`.
4. **Bước 4 — Build & Push Docker Images:** Build 3 image độc lập (`command-service`, `query-service`, `projection-worker`) và Frontend.
5. **Bước 5 — Triển khai Worker, Services & Ingress:** Khởi động `projection-worker`, `command-service`, `query-service`, và Nginx Ingress (TLS 1.3).
6. **Bước 6 — Gắn Operational Monitoring:** Cài Prometheus + Grafana cảnh báo nếu `projection_lag` tăng cao hoặc append bị lỗi.
7. **Bước 7 — Smoke Test & Kiểm thử Rebuild:** Gửi `OpenAccount` → kiểm tra `GET /api/accounts` trả về tài khoản mới → chạy thử `replay-job` xác nhận khả năng khôi phục.

---

## 3. Bản in câu lệnh triển khai mẫu

```bash
# 1. Khoi dong Event Store + Read DB + Services bang Docker Compose
docker compose -f docker-compose.es.yml up -d --build
docker compose -f docker-compose.es.yml ps

# 2. Chay migration tao bang events (append-only), snapshots, read model
docker compose -f docker-compose.es.yml exec command-service alembic upgrade head

# 3. Kiem tra Event Store & siet quyen append-only (Integrity)
curl -s http://localhost:2113/health/live   # neu dung EventStoreDB
docker compose -f docker-compose.es.yml exec eventstore-db \
  psql -U postgres -d ledgerbank -c \
  "REVOKE UPDATE, DELETE ON events FROM cmd_writer; GRANT SELECT, INSERT ON events TO cmd_writer;"

# 4. Smoke test: gui Command -> kiem tra Query Read Model
curl -s -X POST http://localhost:8080/api/accounts/ACC-001/commands \
  -H "Content-Type: application/json" \
  -d '{"type":"OpenAccount","owner":"Nguyen Van An","initial_balance":1000000}'
curl -s http://localhost:8080/api/accounts | jq .

# 5. Trien khai tren Kubernetes (neu dung K8s)
kubectl create namespace ledgerbank
kubectl -n ledgerbank apply -f k8s/storage-and-db.yaml
kubectl -n ledgerbank apply -f k8s/services-and-worker.yaml
kubectl -n ledgerbank get pods,pvc,svc

# 6. Chay demo kiem chung cuc bo
python3 demos/event_sourcing_demo.py
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Deployment View (Allocation / Deployment Viewpoint):** FE (Nginx/Vercel) → Ingress (`HTTPS/443`) → `command-service` (`:8001`), `query-service` (`:8002`, HPA), `projection-worker`, `replay-job` → **Event Store** (`EventStoreDB :2113`/PG `:5432` + PVC + WAL Backup), **Snapshot Store**, **Read DB** (`account_summary`) + Prometheus/Grafana.
2. **Bảo vệ Integrity:** `REVOKE UPDATE, DELETE ON events` cho `cmd_writer`; ưu tiên backup Event Store vì Read DB có thể rebuild.
3. **7 bước triển khai:** PVC & Backup → DB + migrate → Phân quyền append-only → Build/push image → Deploy worker & APIs → Monitor lag → Smoke test Write→Read & Rebuild test.

## Checklist tài liệu in cần nộp kèm (Câu 10)
- [ ] Bản in câu lệnh triển khai (`docker compose -f docker-compose.es.yml up -d --build`, migration, `REVOKE UPDATE, DELETE`).
- [ ] Bản in câu lệnh smoke test Write/Read (hoặc giao diện EventStoreDB UI / Docker Desktop / Render / Vercel).
