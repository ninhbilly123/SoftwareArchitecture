# Câu 12 — Event Sourcing: Sơ đồ lưu trữ, Luồng dữ liệu & Tái tạo trạng thái *(Bản bám sát 5 Slide)*

> **Đề bài:** Vẽ sơ đồ lưu trữ của hệ thống được thiết kế theo mẫu Event Sourcing trong bài thực hành. Liệt kê các công cụ có thể sử dụng và các bước cần thực hiện để cài đặt sơ đồ lưu trữ đề xuất. Vẽ sơ đồ luồng dữ liệu từ trạng thái ban đầu đến trạng thái cuối cùng của hệ thống được thiết kế theo mẫu Event Sourcing trong bài thực hành. Giải thích cơ chế tái tạo lại trạng thái hiện tại của hệ thống từ các sự kiện đã lưu. Liệt kê các công cụ có thể sử dụng và các bước cần thực hiện để tái tạo trạng thái hiện tại của hệ thống.

**Định vị lý thuyết theo 5 Slide:**
- **Góc nhìn lưu trữ (Slide 03, 05):** *Information Viewpoint* (Rozanski & Woods — concerns: *Information Structure, Ownership, Storage Models, Information Flow, Consistency, Archiving & Retention*) / *Data Model View* đi đủ 3 cấp độ (**Conceptual → Logical → Physical Data Model** — Slide 03).
- **Luồng dữ liệu & Trạng thái (Slide 03, 05):** *Data Flow Diagram / State Transition Model* (mỗi Event là tác nhân chuyển trạng thái xác định của Aggregate — *Limit nondeterminism*, Slide 02).
- **Phong cách nền tảng (Slide 04):** *Repository Style* (Event Store append-only làm nguồn sự thật duy nhất) + *Pipes/Projection* tái tạo Read Model.
- **Demo chạy được:** [event_sourcing_demo.py](../demos/event_sourcing_demo.py).

---

## 1. Sơ đồ lưu trữ (Information Viewpoint — Conceptual → Logical → Physical Data Model)

- **Conceptual Level:** 3 miền lưu trữ tách biệt theo vai trò: (1) **Event Store** (nguồn chân lý bất biến), (2) **Snapshot & Checkpoint** (tối ưu tái tạo & theo dõi vị trí đọc), (3) **Read Model** (bảng tra cứu có thể xóa & dựng lại).
- **Logical Level:** Xác định khóa chính, khóa duy nhất `UNIQUE(aggregate_id, version)` chống ghi đè đồng thời (OCC), và `global_position` bảo đảm thứ tự toàn cục cho Projection.
- **Physical Level (sơ đồ ER dưới đây):** Chi tiết kiểu dữ liệu PostgreSQL (`BIGSERIAL`, `UUID`, `JSONB`, `TIMESTAMPTZ`), chỉ mục `idx_events_agg_ver`, và phân quyền DB *append-only*.

```mermaid
erDiagram
    EVENTS {
        bigserial global_position PK "Thứ tự toàn cục tăng dần (cho Projection)"
        uuid event_id UK "Mã sự kiện duy nhất (idempotent key)"
        varchar aggregate_id "Mã đối tượng (VD: ACC-001)"
        int version "Phiên bản trong aggregate (1,2,3...)"
        varchar event_type "AccountOpened|MoneyDeposited|..."
        jsonb payload "Dữ liệu sự kiện bất biến"
        jsonb metadata "actor, trace_id, schema_version"
        timestamptz created_at "Thời điểm phát sinh (UTC)"
    }

    SNAPSHOTS {
        varchar aggregate_id PK "Mã đối tượng"
        int version PK "Snapshot tại phiên bản nào (VD: v3)"
        jsonb state "Trạng thái đầy đủ (owner, balance, status)"
        timestamptz created_at "Thời điểm chụp snapshot"
    }

    PROJECTION_CHECKPOINTS {
        varchar projection_name PK "Tên projection (VD: account_summary_v1)"
        bigint last_global_position "Vị trí sự kiện đã xử lý xong"
        timestamptz updated_at "Lần cập nhật cuối"
    }

    ACCOUNT_SUMMARY {
        varchar account_id PK "Mã tài khoản (Read Model)"
        varchar owner "Tên chủ tài khoản"
        bigint balance "Số dư hiện tại (VND)"
        varchar status "ACTIVE | FROZEN"
        int tx_count "Số lượng giao dịch nạp/rút"
        int version "Phiên bản mới nhất đã chiếu"
        timestamptz updated_at "Thời điểm chiếu"
    }

    EVENTS ||--o{ SNAPSHOTS : "chụp định kỳ mỗi N event"
    EVENTS }o--|| PROJECTION_CHECKPOINTS : "đọc tuần tự theo global_position"
    PROJECTION_CHECKPOINTS ||--o{ ACCOUNT_SUMMARY : "chiếu thành Read Model"
```

---

## 2. Công cụ & Các bước cài đặt sơ đồ lưu trữ

### Công cụ đề xuất
- **Event Store:** **EventStoreDB** (chuyên dụng) hoặc **PostgreSQL 16** (`JSONB` + `BIGSERIAL`, dễ vận hành). *(Demo dùng JSON Lines `_event_store.jsonl`).*
- **Snapshot & Checkpoint:** **PostgreSQL** hoặc **Redis**.
- **Read Model DB:** **PostgreSQL** (bảng quan hệ), **MongoDB** (document), hoặc **Elasticsearch** (full-text).
- **Migration tool:** **Alembic** (Python) / **Flyway** (Java) / **Prisma** (Node.js).

### Các bước cài đặt
1. **Bước 1 — Tạo schema tách biệt:** `event_store` (`events`, `snapshots`) và `read_model` (`account_summary`, `projection_checkpoints`).
2. **Bước 2 — Chạy DDL tạo bảng, ràng buộc OCC & Index:**
   ```sql
   CREATE TABLE events (
     global_position BIGSERIAL PRIMARY KEY,
     event_id        UUID NOT NULL UNIQUE,
     aggregate_id    VARCHAR(64) NOT NULL,
     version         INT NOT NULL,
     event_type      VARCHAR(64) NOT NULL,
     payload         JSONB NOT NULL,
     metadata        JSONB DEFAULT '{}'::jsonb,
     created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
     CONSTRAINT uq_agg_version UNIQUE (aggregate_id, version)
   );
   CREATE INDEX idx_events_agg_ver ON events (aggregate_id, version);

   CREATE TABLE snapshots (
     aggregate_id VARCHAR(64) NOT NULL,
     version      INT NOT NULL,
     state        JSONB NOT NULL,
     created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
     PRIMARY KEY (aggregate_id, version)
   );

   CREATE TABLE projection_checkpoints (
     projection_name      VARCHAR(64) PRIMARY KEY,
     last_global_position BIGINT NOT NULL DEFAULT 0,
     updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
   );

   CREATE TABLE account_summary (
     account_id VARCHAR(64) PRIMARY KEY,
     owner      VARCHAR(128) NOT NULL,
     balance    BIGINT NOT NULL,
     status     VARCHAR(16) NOT NULL,
     tx_count   INT NOT NULL DEFAULT 0,
     version    INT NOT NULL,
     updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
   );
   ```
3. **Bước 3 — Phân quyền Append-Only (*Security Tactic: Limit Access*):** `REVOKE UPDATE, DELETE, TRUNCATE ON events FROM cmd_writer`.
4. **Bước 4 — Cấu hình Backup WAL định kỳ cho Event Store** (vì đây là nguồn chân lý duy nhất; Read DB có thể rebuild).
5. **Bước 5 — Kiểm thử ràng buộc OCC:** Ghi thử 2 event cùng `(ACC-001, v4)` → DB ném lỗi unique constraint (`409 Conflict`).

---

## 3. Sơ đồ luồng dữ liệu từ trạng thái ban đầu đến trạng thái cuối cùng (`ACC-001`)

*Dữ liệu thực tế từ `python3 demos/event_sourcing_demo.py`:*

```mermaid
flowchart LR
    S0(["v0: Trạng thái ban đầu<br/>(Chưa tồn tại, balance = 0)"])
    E1["Event v1: AccountOpened<br/>owner='Nguyen Van An'<br/>initial_balance = 1,000,000"]
    S1(["v1: ACTIVE<br/>balance = 1,000,000"])
    E2["Event v2: MoneyDeposited<br/>amount = +500,000"]
    S2(["v2: ACTIVE<br/>balance = 1,500,000"])
    E3["Event v3: MoneyWithdrawn<br/>amount = -300,000"]
    S3(["v3: ACTIVE<br/>balance = 1,200,000<br/>SNAPSHOT v3"])
    E4["Event v4: MoneyDeposited<br/>amount = +200,000"]
    S4(["v4: Trạng thái cuối cùng<br/>ACTIVE | balance = 1,400,000<br/>tx_count = 4"])

    S0 --> E1 --> S1 --> E2 --> S2 --> E3 --> S3 --> E4 --> S4
```

Mọi chuyển đổi trạng thái là phép gập hàm thuần xác định (*pure fold*):
$$\text{State}_n = \text{apply}\big(\dots \text{apply}(\text{State}_0, E_1) \dots, E_n\big)$$

---

## 4. Cơ chế tái tạo lại trạng thái hiện tại từ các sự kiện đã lưu (Rehydration / Replay)

1. **Full Replay (Tái tạo toàn bộ):** Khởi tạo `AccountAggregate()` rỗng (`v0`), đọc tất cả sự kiện của `ACC-001` theo `version ASC` (`v1 → v4`), áp dụng tuần tự `apply(event)` → thu được `balance = 1,400,000`, `ACTIVE`, `v4`.
2. **Snapshot + Delta Replay (Tối ưu Performance — Slide 02):** Nạp snapshot gần nhất (`v3: balance = 1,200,000`) rồi chỉ đọc và áp dụng các sự kiện có `version > 3` (chỉ cần đọc **1 event `v4`** thay vì cả lịch sử dài hàng nghìn giao dịch!).
3. **Time-Travel Replay (Audit / Debug):** Đọc sự kiện với điều kiện `version <= 2` (hoặc `created_at <= T`) → tái tạo chính xác trạng thái quá khứ (`ACC-001 @ v2 = 1,500,000 VND`).
4. **Blue/Green Read Model Rebuild (Zero-Downtime):** Dựng bảng mới `account_summary_v2`, đặt checkpoint = `0`, replay toàn bộ `events` theo `global_position ASC` (nhớ tắt side-effect gửi email khi replay và áp dụng **Upcasting** cho event schema cũ!), kiểm tra khớp `SUM(balance)` rồi swap tên bảng.

---

## 5. Công cụ & Các bước tái tạo trạng thái hiện tại

### Công cụ có thể sử dụng
- **EventStoreDB** (Catch-up Subscription), **PostgreSQL Cursor** (`psycopg`/SQLAlchemy), **Apache Kafka** (reset consumer group offset về `earliest`), **Axon / Eventuous / Marten**, hoặc **CLI / Kubernetes Job** tự viết.

### Các bước thực hiện
1. **Bước 1 — Cô lập tiến trình tái tạo:** Tạm dừng projection cũ hoặc chạy vào bảng mới `account_summary_v2` (Blue/Green) và bật cờ `is_replaying = true` (ngăn gửi trùng email).
2. **Bước 2 — Xác định điểm khởi đầu:** Với Aggregate → nạp snapshot gần nhất (`version = s`); với Read Model → đặt `last_global_position = 0`.
3. **Bước 3 — Đọc sự kiện theo lô (batching/streaming):** `SELECT * FROM events WHERE global_position > $offset ORDER BY global_position ASC LIMIT 1000` (tránh tràn RAM).
4. **Bước 4 — Chạy `upcast()` → `apply()`/`project()` idempotent & cập nhật checkpoint:** Ghi kết quả và lưu `last_global_position` sau mỗi lô.
5. **Bước 5 — Đối chiếu & Chuyển đổi (Verify & Cutover):** Kiểm tra tổng số bản ghi và `SUM(balance)`; khớp 100% thì chuyển Query Service sang bảng mới.

*Output chạy thật kiểm chứng từ `python3 demos/event_sourcing_demo.py`:*
```text
ACC-001 @ v2 -> owner=Nguyen Van An, balance=1,500,000 VND, status=ACTIVE
Snapshot ACC-001: v3, Current: v4, balance=1,400,000 VND
So ban ghi sau rebuild: 2 | ACTIVE: ['ACC-001']
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Storage View (Information Viewpoint — Conceptual → Logical → Physical Data Model):** 4 bảng `EVENTS` (`global_position`, `event_id UK`, `UNIQUE(agg_id, version)`, `payload JSONB`, append-only), `SNAPSHOTS`, `PROJECTION_CHECKPOINTS`, `ACCOUNT_SUMMARY`.
2. **Cài đặt:** EventStoreDB/PostgreSQL + Alembic/Flyway + DDL + `REVOKE UPDATE, DELETE` + Backup WAL + test OCC `409`.
3. **Luồng dữ liệu `ACC-001`:** `v0 (0)` → `AccountOpened (1M)` → `MoneyDeposited (+500k=1.5M)` → `MoneyWithdrawn (-300k=1.2M, Snapshot v3)` → `MoneyDeposited (+200k=1.4M)`.
4. **4 cơ chế tái tạo:** Full Replay ($\text{fold}(E_1 \dots E_n)$), Snapshot + Delta (`v3 + E4`), Time-Travel (`v <= 2`), Blue/Green Rebuild (tắt side-effect, batching, upcasting, verify & swap).
