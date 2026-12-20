# Câu 10 — Event Sourcing: Góc nhìn triển khai

> **Đề bài:** Vẽ sơ đồ góc nhìn triển khai và ghi chú trên sơ đồ các công cụ có thể sử dụng để triển khai từng thành phần của hệ thống được thiết kế theo mẫu Event Sourcing trong bài thực hành. Liệt kê các bước cần thực hiện để triển khai hệ thống theo góc nhìn triển khai này. *(Sinh viên nộp kèm bản in một số câu lệnh cần thiết, hoặc giao diện công cụ trực tuyến, để triển khai.)*

---

## 1. Sơ đồ góc nhìn triển khai (Deployment View)

```mermaid
flowchart TB
    subgraph Client["Client Device (Browser)"]
        FE["LedgerBank Web UI<br/>(React/Next.js Static Bundle on Vercel/Nginx)"]
    end

    subgraph Edge["Reverse Proxy / API Edge"]
        ING["Nginx / Ingress Controller<br/>(TLS 1.3 Termination :443)"]
    end

    subgraph Compute["Application Server / Docker Host / Kubernetes Cluster"]
        CMD_API["Command Service Container (x2)<br/>(FastAPI / Spring Boot :8001)<br/>Xử lý POST /commands"]
        QRY_API["Query Service Container (x2..4)<br/>(FastAPI / Spring Boot :8002)<br/>Xử lý GET /accounts"]
        PROJ["Projection Worker Container (x1..2)<br/>(Consumer đọc event stream,<br/>checkpoint offset an toàn)"]
        REPLAY["Replay / Admin Job (On-demand)<br/>(CLI / K8s Job rebuild Read Model)"]
    end

    subgraph Storage["Stateful Storage Layer (Persistent Volumes + Backup)"]
        ES[("Event Store<br/>(EventStoreDB :2113 gRPC/HTTP<br/>hoặc PostgreSQL events table :5432)<br/>Volume: es_data (append-only, backup WAL)")]
        RDB[("Read Model DB<br/>(PostgreSQL account_summary :5432)<br/>Volume: read_data (có thể xóa & rebuild)")]
        SNAP[("Snapshot / Checkpoint Store<br/>(PostgreSQL snapshots / Redis :6379)")]
    end

    subgraph Ops["Monitoring & Backup"]
        PROM["Prometheus + Grafana<br/>(Theo dõi Projection Lag & Append Latency)"]
        BAK["Automated Backup (S3 / MinIO)<br/>(Snapshot định kỳ Event Store)"]
    end

    FE -- "HTTPS/443" --> ING
    ING -- "HTTP /api/commands" --> CMD_API
    ING -- "HTTP /api/accounts" --> QRY_API

    CMD_API -- "gRPC/TCP Append + OCC" --> ES
    CMD_API -- "Read/Write Snapshot" --> SNAP
    ES -- "Catch-up Subscription / Poll" --> PROJ
    PROJ -- "Upsert Read View + Save Offset" --> RDB
    PROJ -. "Update checkpoint" .-> SNAP
    QRY_API -- "SQL SELECT (Indexed)" --> RDB
    REPLAY -. "Read all events -> rebuild" .-> ES
    REPLAY -. "Write fresh view" .-> RDB

    PROM -. "Scrape /metrics" .-> CMD_API & QRY_API & PROJ
    ES -. "Daily WAL backup" .-> BAK
```

### Bảng node, artifact, công cụ & giao thức

| Node / Container | Công cụ triển khai | Artifact / Module | Giao thức |
| :--- | :--- | :--- | :--- |
| **Web UI** | Nginx / Vercel / Netlify | `dist/` (React static bundle) | `HTTPS/443` |
| **Ingress / Proxy** | Nginx Ingress / Traefik | Routing `/api/commands` & `/api/accounts` | `HTTPS/443 → HTTP/8001,8002` |
| **Command Service** | Docker / K8s Deployment | `ledgerbank-cmd:1.0` | `HTTP/8001`, gRPC/TCP tới Event Store |
| **Query Service** | Docker / K8s Deployment | `ledgerbank-qry:1.0` | `HTTP/8002`, SQL `:5432` tới Read DB |
| **Projection Worker** | Docker / K8s Deployment | `ledgerbank-projector:1.0` | Subscribe `:2113` / `:5432`, SQL upsert Read DB |
| **Event Store** | **EventStoreDB** (StatefulSet) hoặc **PostgreSQL** | Bảng `events` (PVC bền vững + **backup bắt buộc**) | `TCP/2113` (EventStoreDB) hoặc `TCP/5432` (PG) |
| **Read Model DB** | PostgreSQL StatefulSet | Bảng `account_summary` (có thể **rebuild** nếu hỏng) | `TCP/5432` |

> **Điểm nhấn bảo mật & vận hành:** Tài khoản DB của `Command Service` trên bảng `events` chỉ được cấp quyền **`INSERT, SELECT`** (thu hồi `UPDATE, DELETE`) để bảo đảm tính bất biến ngay ở tầng hạ tầng!

---

## 2. Các bước triển khai hệ thống theo góc nhìn triển khai

1. **Bước 1 — Chuẩn bị hạ tầng lưu trữ bền vững (Persistent Volumes & Backup):** Tạo volume tách biệt cho **Event Store** (`es_data`) và **Read DB** (`read_data`); thiết lập backup tự động cho Event Store (vì đây là *source of truth* duy nhất).
2. **Bước 2 — Triển khai Event Store, Snapshot Store & Read Model DB:** Khởi động EventStoreDB/PostgreSQL và Redis (nếu dùng cache/snapshot). Chạy migration tạo bảng `events` (có ràng buộc `UNIQUE(aggregate_id, version)`), bảng `snapshots`, `projection_checkpoints`, và `account_summary`.
3. **Bước 3 — Thiết lập phân quyền Append-Only:** Cấp user `cmd_writer` chỉ quyền `INSERT` và `SELECT` trên bảng `events` (không `UPDATE`/`DELETE`).
4. **Bước 4 — Build & Push Docker Images:** Build 3 image độc lập (`command-service`, `query-service`, `projection-worker`) và Frontend bundle.
5. **Bước 5 — Triển khai Worker & API Services:** Khởi động `projection-worker` trước (hoặc song song) để sẵn sàng nhận sự kiện, sau đó khởi động `command-service`, `query-service` và Nginx/Ingress.
6. **Bước 6 — Cấu hình giám sát Projection Lag:** Gắn Prometheus/Grafana cảnh báo nếu độ trễ giữa `latest_event_version` và `projection_checkpoint` tăng cao.
7. **Bước 7 — Kiểm thử triển khai (Smoke Test + Rebuild Test):** Gửi 1 command `OpenAccount` qua API → đợi vài mili-giây → gọi `GET /api/accounts` thấy tài khoản mới xuất hiện → chạy thử job rebuild để xác nhận khả năng khôi phục.

---

## 3. Bản in câu lệnh triển khai mẫu

```bash
# 1. Khoi dong Event Store + Read DB + Services bang Docker Compose
docker compose -f docker-compose.es.yml up -d --build
docker compose -f docker-compose.es.yml ps

# 2. Chay migration tao bang events (append-only), snapshots, read model
docker compose -f docker-compose.es.yml exec command-service \
  alembic upgrade head

# 3. Kiem tra EventStoreDB / PostgreSQL san sang
curl -s http://localhost:2113/health/live   # neu dung EventStoreDB
docker compose -f docker-compose.es.yml exec eventstore-db \
  psql -U postgres -d ledgerbank -c "SELECT count(*) FROM events;"

# 4. Khoi tao/Cap nhat quyen append-only cho bang events
docker compose -f docker-compose.es.yml exec eventstore-db \
  psql -U postgres -d ledgerbank -c \
  "REVOKE UPDATE, DELETE ON events FROM cmd_writer; GRANT SELECT, INSERT ON events TO cmd_writer;"

# 5. Smoke test: gui Command -> kiem tra Query Read Model
curl -s -X POST http://localhost:8080/api/accounts/ACC-001/commands \
  -H "Content-Type: application/json" \
  -d '{"type":"OpenAccount","owner":"Nguyen Van An","initial_balance":1000000}'

curl -s http://localhost:8080/api/accounts | jq .

# 6. Chay demo kiem chung cuc bo (khong can Docker)
python3 demos/event_sourcing_demo.py
```

*(Hoặc nếu triển khai trên **Kubernetes**):*
```bash
kubectl create namespace ledgerbank
kubectl -n ledgerbank apply -f k8s/storage-and-db.yaml
kubectl -n ledgerbank apply -f k8s/services-and-worker.yaml
kubectl -n ledgerbank get pods,pvc,svc
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Deployment View:** FE (Nginx/Vercel) → Ingress (`HTTPS/443`) → `command-service` (`:8001`), `query-service` (`:8002`), `projection-worker`, `replay-job` → **Event Store** (`EventStoreDB :2113` / PG `:5432` + PVC + Backup), **Snapshot Store**, **Read Model DB** (`account_summary`).
2. **Bảo đảm bất biến:** Revoke quyền `UPDATE, DELETE` trên bảng `events`, chỉ giữ `SELECT, INSERT`; backup Event Store định kỳ vì Read DB có thể xóa & rebuild.
3. **7 bước triển khai:** PVC & Backup → Khởi động DB + migrate → Phân quyền append-only → Build/push image → Deploy worker & APIs → Monitor projection lag → Smoke test (Write → Read).

## Checklist tài liệu in cần nộp kèm (Câu 10)
- [ ] Bản in câu lệnh triển khai (`docker compose -f docker-compose.es.yml up -d --build`, migration, kiểm tra DB).
- [ ] Bản in câu lệnh phân quyền append-only & smoke test Write/Read.
- [ ] (Nếu dùng cloud/UI trực tuyến) Bản in ảnh giao diện Docker Desktop / EventStoreDB Admin UI / Render / Vercel dashboard.
