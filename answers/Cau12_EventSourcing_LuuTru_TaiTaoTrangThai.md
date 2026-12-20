# Câu 12 — Event Sourcing: Sơ đồ lưu trữ, Luồng dữ liệu & Tái tạo trạng thái

> **Đề bài:** Vẽ sơ đồ lưu trữ của hệ thống được thiết kế theo mẫu Event Sourcing trong bài thực hành. Liệt kê các công cụ có thể sử dụng và các bước cần thực hiện để cài đặt sơ đồ lưu trữ đề xuất. Vẽ sơ đồ luồng dữ liệu từ trạng thái ban đầu đến trạng thái cuối cùng của hệ thống được thiết kế theo mẫu Event Sourcing trong bài thực hành. Giải thích cơ chế tái tạo lại trạng thái hiện tại của hệ thống từ các sự kiện đã lưu. Liệt kê các công cụ có thể sử dụng và các bước cần thực hiện để tái tạo trạng thái hiện tại của hệ thống.

**Demo chạy được:** [event_sourcing_demo.py](../demos/event_sourcing_demo.py) (`python3 demos/event_sourcing_demo.py` — có sẵn Append-Only Event Store JSONL, Snapshot mỗi 3 event, Time-Travel Replay `v2`, và `rebuild_from_scratch()`).

---

## 1. Sơ đồ lưu trữ (Storage View)

Hệ thống tách làm **3 nhóm lưu trữ rõ rệt**: (1) **Event Store** (nguồn chân lý bất biến), (2) **Snapshot & Checkpoint Store** (tăng tốc tái tạo & theo dõi tiến độ projection), và (3) **Read Model DB** (dữ liệu đã chiếu để truy vấn nhanh, có thể xóa & dựng lại).

```mermaid
erDiagram
    EVENTS {
        bigserial global_position PK "Thứ tự toàn cục tăng dần (cho Projection)"
        uuid event_id UK "Mã sự kiện duy nhất (chống trùng/idempotent)"
        varchar aggregate_id "Mã đối tượng (VD: ACC-001)"
        int version "Phiên bản trong aggregate (1,2,3...)"
        varchar event_type "AccountOpened|MoneyDeposited|..."
        jsonb payload "Dữ liệu sự kiện bất biến"
        jsonb metadata "actor, trace_id, correlation_id"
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

> **Ràng buộc bắt buộc trên bảng `EVENTS`:**
> - `UNIQUE (aggregate_id, version)` — bảo vệ **Optimistic Concurrency Control (OCC)**: ngăn 2 giao dịch ghi đè cùng một phiên bản!
> - Chỉ cho phép **`INSERT` và `SELECT`** (cấm `UPDATE`/`DELETE` — bất biến tuyệt đối).

---

## 2. Công cụ & Các bước cài đặt sơ đồ lưu trữ

### Công cụ có thể sử dụng
- **Event Store:** **EventStoreDB** (chuyên dụng cho Event Sourcing) hoặc **PostgreSQL 16** (phổ biến, dễ triển khai, dùng cột `JSONB` + `BIGSERIAL`). *(Trong demo dùng file JSON Lines `_event_store.jsonl` để chạy không cần DB).*
- **Snapshot & Checkpoint:** Bảng cùng **PostgreSQL** hoặc **Redis** (truy cập nhanh).
- **Read Model DB:** **PostgreSQL** (bảng quan hệ), **MongoDB** (document phức tạp), hoặc **Elasticsearch** (tìm kiếm full-text).
- **Migration tool:** **Alembic** (Python) / **Flyway** (Java) / **Prisma** (Node.js).

### Các bước cài đặt
1. **Bước 1 — Khởi tạo database & schema tách biệt:** Tạo schema `event_store` (chứa `events`, `snapshots`) và `read_model` (chứa `account_summary`, `projection_checkpoints`).
2. **Bước 2 — Chạy DDL migration tạo bảng & ràng buộc:**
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
3. **Bước 3 — Phân quyền Append-Only (bảo đảm bất biến):** Thu hồi quyền `UPDATE, DELETE, TRUNCATE` trên bảng `events` của tài khoản ứng dụng `cmd_writer`.
4. **Bước 4 — Cấu hình backup định kỳ cho Event Store:** `pg_dump` / WAL archiving lên S3/MinIO vì `events` là dữ liệu gốc không thể tái tạo lại được nếu mất.
5. **Bước 5 — Cài đặt kiểm thử tích hợp:** Ghi thử 2 event cùng `(aggregate_id, version)` → xác nhận DB ném lỗi unique constraint (OCC hoạt động).

---

## 3. Sơ đồ luồng dữ liệu từ trạng thái ban đầu đến trạng thái cuối cùng (`ACC-001`)

Lấy đúng dữ liệu chạy thật từ `demos/event_sourcing_demo.py`:

```mermaid
flowchart LR
    S0(["v0: Trạng thái ban đầu<br/>(Chưa tồn tại, balance = 0)"])
    E1["Event v1: AccountOpened<br/>owner='Nguyen Van An'<br/>initial_balance = 1,000,000"]
    S1(["v1: ACTIVE<br/>balance = 1,000,000"])
    E2["Event v2: MoneyDeposited<br/>amount = +500,000"]
    S2(["v2: ACTIVE<br/>balance = 1,500,000"])
    E3["Event v3: MoneyWithdrawn<br/>amount = -300,000"]
    S3(["v3: ACTIVE<br/>balance = 1,200,000<br/>📸 SNAPSHOT v3"])
    E4["Event v4: MoneyDeposited<br/>amount = +200,000"]
    S4(["v4: Trạng thái cuối cùng<br/>ACTIVE | balance = 1,400,000<br/>tx_count = 4"])

    S0 --> E1 --> S1 --> E2 --> S2 --> E3 --> S3 --> E4 --> S4
```

*Giải thích:* Mọi chuyển đổi trạng thái tuân theo hàm thuần (pure reducer / fold):
$$\text{State}_n = \text{apply}(\text{apply}(\dots \text{apply}(\text{State}_0, E_1), \dots), E_n)$$
Trong đó `Event` là **sự kiện đã xảy ra** (quá khứ, không thể từ chối), còn **luật nghiệp vụ** luôn được kiểm tra trước khi append Event.

---

## 4. Giải thích cơ chế tái tạo lại trạng thái hiện tại (Rehydration / Replay)

Có **3 kỹ thuật / kịch bản tái tạo**:

1. **Replay toàn bộ (Full Replay — dùng cho Aggregate ít event hoặc khi sửa lỗi):**
   - Khởi tạo `state = AccountAggregate()` (trống, `version = 0`).
   - Đọc tất cả sự kiện của `ACC-001` sắp xếp tăng dần theo `version` (`v1 → v2 → v3 → v4`).
   - Lần lượt gọi `agg.apply(event)` → thu được `balance = 1,400,000`, `status = ACTIVE`, `version = 4`.
2. **Tái tạo có Snapshot (Snapshot + Delta Replay — tối ưu hiệu năng thực tế):**
   - Tải snapshot mới nhất (`ACC-001 @ v3`: `balance = 1,200,000`).
   - Chỉ đọc các sự kiện có `version > 3` (ở demo chỉ còn **1 event `v4`** thay vì cả 4 event — với tài khoản 10,000 giao dịch sẽ nhanh hơn hàng trăm lần!).
   - Áp dụng event `v4` → `balance = 1,400,000`.
3. **Time-Travel Replay (Du hành thời gian để debug / kiểm toán):**
   - Đọc sự kiện với điều kiện `version <= 2` (hoặc `created_at <= T`).
   - Áp dụng `v1, v2` → biết chính xác số dư quá khứ là **`1,500,000 VND`**.
4. **Rebuild Read Model (Dựng lại toàn bộ bảng tra cứu khi đổi schema hoặc thêm báo cáo mới):**
   - `TRUNCATE` (hoặc tạo bảng mới `account_summary_v2`), reset checkpoint về `0`.
   - Đọc tuần tự toàn bộ `events` theo `global_position` tăng dần và chiếu lại (phải bảo đảm **idempotent**!).
   - Khi đuổi kịp (catch-up), swap tên bảng/view sang bản mới (**zero downtime**).

---

## 5. Công cụ & Các bước tái tạo trạng thái hiện tại

### Công cụ có thể sử dụng
- **Event Store Query / Subscription:** EventStoreDB Client / gRPC Catch-up Subscription, PostgreSQL SQL Cursor (`psycopg` / SQLAlchemy), Apache Kafka (reset consumer offset về `earliest`).
- **Framework hỗ trợ sẵn:** Axon Framework (Java), Eventuous (.NET), Marten (.NET), hoặc script Python/Node CLI nội bộ.
- **Tự động hóa vận hành:** Kubernetes `Job`, Makefile/CLI admin command.

### Các bước thực hiện tái tạo trạng thái (Read Model Rebuild / Aggregate Replay)
1. **Bước 1 — Tạm dừng hoặc tách Projection Worker mới:** Tránh ghi đè đồng thời khi đang rebuild (ưu tiên rebuild vào bảng mới `account_summary_v2` — Blue/Green projection).
2. **Bước 2 — Đưa checkpoint về `0` (hoặc lấy Snapshot hợp lệ gần nhất):** Với Aggregate: load `snapshots` gần nhất `version = s`; với Read Model: đặt `last_global_position = 0`.
3. **Bước 3 — Đọc sự kiện theo lô (batching / streaming):** Ví dụ `SELECT * FROM events WHERE global_position > $offset ORDER BY global_position ASC LIMIT 1000` (tránh tràn RAM).
4. **Bước 4 — Chạy hàm `apply()` / `project()` tuần tự & Idempotent:** Cập nhật trạng thái trong memory (Aggregate) hoặc upsert vào DB (Read Model) và lưu `checkpoint`.
5. **Bước 5 — Đối chiếu & chuyển đổi (Verify & Cutover):** So sánh số lượng dòng, tổng số dư (`SUM(balance)`) giữa bản cũ và mới; nếu khớp 100% thì chuyển API Query sang bảng mới và xóa bảng cũ.

### Output chạy thật minh họa (từ `python3 demos/event_sourcing_demo.py`)

```text
=== 3. Time-Travel Replay: ACC-001 tai version 2 ===
ACC-001 @ v2 -> owner=Nguyen Van An, balance=1,500,000 VND, status=ACTIVE

=== 4. Rehydrate nhanh bang Snapshot (v3) + 1 event (v4) ===
Snapshot ACC-001: v3, Current: v4, balance=1,400,000 VND

=== 5. Xoa Read Model & Rebuild toan bo tu Event Store ===
So ban ghi sau rebuild: 2 | ACTIVE: ['ACC-001']
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Storage View (4 bảng):** `EVENTS` (`global_position`, `event_id UK`, `aggregate_id`, `version`, `event_type`, `payload JSONB`, `UNIQUE(aggregate_id, version)`, append-only), `SNAPSHOTS`, `PROJECTION_CHECKPOINTS`, `ACCOUNT_SUMMARY` (Read Model).
2. **Luồng `ACC-001`:** `v0 (0)` → `AccountOpened (1M)` → `MoneyDeposited (+500k = 1.5M)` → `MoneyWithdrawn (-300k = 1.2M, Snapshot v3)` → `MoneyDeposited (+200k = 1.4M)`.
3. **Tái tạo trạng thái:** Full Replay ($\text{fold}(E_1 \dots E_n)$), Snapshot + Delta Replay (`v3 + E4`), Time-Travel (`v <= 2`), và Blue/Green Read Model Rebuild (batch + checkpoint + verify).
4. **Công cụ:** EventStoreDB / PostgreSQL JSONB, Redis (snapshot), Alembic/Flyway (migration), Kafka reset offset / Python CLI worker.

## Checklist tài liệu in tham khảo (Câu 12)
- [ ] (Đề không bắt buộc nộp kèm bản in, nhưng có thể mang để hiểu sâu) DDL SQL schema bảng `events`, `snapshots`, `account_summary` và output demo `event_sourcing_demo.py`.
