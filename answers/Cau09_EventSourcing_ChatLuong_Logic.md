# Câu 9 — Event Sourcing: Đặc tính chất lượng, Kiểm thử & Góc nhìn logic

> **Đề bài:** Liệt kê các đặc tính chất lượng mong muốn đạt được với thiết kế Event Sourcing trong bài thực hành. Giải thích phương pháp kiểm tra các đặc tính chất lượng này. Vẽ sơ đồ góc nhìn logic và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của thiết kế Event Sourcing trong bài thực hành. *(Sinh viên nộp kèm bản in giao diện nhập dữ liệu vào hệ thống, và bản in cây thư mục mã nguồn hệ thống.)*

**Hệ thống minh họa xuyên suốt Câu 9–12:** **LedgerBank** — Quản lý tài khoản & giao dịch ngân hàng (`AccountOpened`, `MoneyDeposited`, `MoneyWithdrawn`, `AccountFrozen`), kết hợp **CQRS** (tách luồng ghi và luồng đọc).  
**Demo chạy được:** [event_sourcing_demo.py](../demos/event_sourcing_demo.py) (`python3 demos/event_sourcing_demo.py`).

---

## 1. Khái niệm cốt lõi (WHAT / WHY / WHEN)

- **WHAT:** Thay vì chỉ ghi đè trạng thái hiện tại vào DB (`UPDATE accounts SET balance = 1400000`), Event Sourcing lưu **toàn bộ chuỗi sự kiện bất biến (append-only)** đã dẫn đến trạng thái đó (`AccountOpened(1M) → MoneyDeposited(+500k) → MoneyWithdrawn(-300k) → MoneyDeposited(+200k)`).
- **WHY:** Không mất lịch sử nghiệp vụ, kiểm toán tuyệt đối chính xác, cho phép **time-travel debugging** và **xây dựng lại Read Model mới** bất cứ lúc nào.
- **WHEN:** Phù hợp cho domain tài chính, kế toán, ngân hàng, kho vận, đặt chỗ, workflow cần audit trail chặt chẽ. *(Không nên dùng cho CRUD danh mục đơn giản vì tăng độ phức tạp và eventually consistent ở Read Side).*

---

## 2. Các đặc tính chất lượng mong muốn & Phương pháp kiểm tra

| Đặc tính chất lượng | WHAT (Mục tiêu) | Phương pháp kiểm tra |
| :--- | :--- | :--- |
| **1. Tính kiểm toán & Truy vết (Auditability / Traceability)** | Mọi thay đổi đều lưu bất biến kèm `event_id`, `version`, `timestamp`, `actor`, không bao giờ mất lịch sử. | Chạy chuỗi thao tác nạp/rút → kiểm tra Event Store có đủ sự kiện theo thứ tự `version` tăng dần; thử sửa/xóa dòng event → bị DB chặn (append-only role / trigger). |
| **2. Khả năng tái tạo & Du hành thời gian (Reproducibility / Time-Travel)** | Tái tạo chính xác trạng thái tại quá khứ (version `k` hoặc thời điểm `t`). | Xóa sạch bảng Read Model (`account_summary`), chạy rebuild từ Event Store → so sánh kết quả khớp 100%; replay đến `v2` kiểm tra đúng số dư `1,500,000 VND`. |
| **3. Nhất quán dữ liệu & Chống ghi đè đồng thời (Consistency / OCC)** | Không xảy ra lost update khi 2 request cùng sửa 1 tài khoản. | Gửi 2 command đồng thời cùng `expected_version = 3` → chỉ 1 thành công (`v4`), request còn lại nhận lỗi `ConcurrencyConflict` (`409`). |
| **4. Hiệu năng đọc/ghi tách biệt (Scalability via CQRS)** | Ghi nhanh (append-only tuần tự); đọc nhanh từ Read Model đã phi chuẩn hóa. | Dùng **k6** đo tốc độ `POST /commands` (append) và `GET /accounts` (read DB index sẵn), kiểm tra lag projection. |
| **5. Khả năng tiến hóa nghiệp vụ (Evolvability / Flexibility)** | Thêm báo cáo/view mới mà không mất dữ liệu lịch sử đã có. | Tạo thêm Projection mới (VD: thống kê tổng tiền nạp theo ngày) và chạy replay lại các sự kiện cũ → sinh báo cáo đúng ngay lập tức. |

---

## 3. Sơ đồ góc nhìn logic (Logical View — Event Sourcing + CQRS)

```mermaid
flowchart LR
    UI["Client UI<br/>(React / Next.js)<br/>Form nhập giao dịch & xem danh sách"]
    API["API Gateway / Backend API<br/>(FastAPI / Spring Boot / NestJS)"]

    subgraph WriteSide["WRITE SIDE (Command Side)"]
        CH["Command Handler<br/>(Validate input, tải Aggregate)"]
        AGG["Account Aggregate Root<br/>(Kiểm tra business rules:<br/>số dư >= rút, trạng thái ACTIVE)"]
        ES[("Event Store (Append-Only)<br/>(EventStoreDB / PostgreSQL events)<br/>Unique(aggregate_id, version)")]
        SNAP[("Snapshot Store<br/>(PostgreSQL snapshots / Redis)<br/>Lưu trạng thái mỗi N event")]
    end

    subgraph AsyncBus["Phân phối sự kiện"]
        BUS[["Event Publisher / Subscription<br/>(Catch-up Subscription / Kafka / Outbox)"]]
    end

    subgraph ReadSide["READ SIDE (Query Side)"]
        PROJ["Projection Worker<br/>(Lắng nghe event -> cập nhật view)"]
        RDB[("Read Model DB<br/>(PostgreSQL account_summary / MongoDB)<br/>Tối ưu truy vấn danh sách")]
        QH["Query Handler<br/>(GET /accounts, lọc/phân trang)"]
    end

    UI -- "POST /commands (Open/Deposit/Withdraw)" --> API --> CH
    CH -- "1. Rehydrate (Snapshot + Events)" --> SNAP
    CH -- "1. Load Events > snap.version" --> ES
    CH -- "2. Execute business logic" --> AGG
    AGG -- "3. Append new Event (OCC)" --> ES
    AGG -. "Save snapshot mỗi 3/100 event" .-> SNAP

    ES -- "4. Stream / Publish Event" --> BUS
    BUS -- "5. Update Read Model" --> PROJ --> RDB

    UI -- "GET /accounts" --> API --> QH --> RDB
```

### Bảng trách nhiệm & công nghệ từng thành phần

| Thành phần | Trách nhiệm chính | Công nghệ đề xuất |
| :--- | :--- | :--- |
| **Command Handler** | Nhận ý định (`DepositMoney`, `WithdrawMoney`), rehydrate Aggregate, ghi event mới. | FastAPI / Spring Boot (Axon) / NestJS CQRS |
| **Aggregate Root** | Bảo vệ bất biến nghiệp vụ (*số dư không âm, tài khoản đóng băng không rút tiền*) và sinh Event. | Domain class thuần Python / Java / TypeScript |
| **Event Store** | Lưu chuỗi sự kiện bất biến, hỗ trợ **Optimistic Concurrency Control** (`expected_version`). | **EventStoreDB** hoặc **PostgreSQL** (bảng `events` append-only) |
| **Snapshot Store** | Lưu ảnh chụp trạng thái định kỳ để không phải replay hàng nghìn event khi load Aggregate. | PostgreSQL `snapshots` / Redis |
| **Projection Worker** | Đọc sự kiện từ stream và cập nhật bảng tra cứu tối ưu (`account_summary`). | Background worker + Kafka / EventStoreDB subscription |
| **Read Model & Query Handler** | Phục vụ truy vấn danh sách nhanh (lọc, sắp xếp, phân trang). | PostgreSQL / MongoDB / Elasticsearch |

---

## 4. Cây thư mục mã nguồn (Bản in đính kèm)

```text
ledgerbank-event-sourcing/
├── src/
│   ├── api/
│   │   ├── command_routes.py      # POST /api/accounts/{id}/commands (open, deposit, withdraw, freeze)
│   │   └── query_routes.py        # GET /api/accounts (xuat danh sach), GET /api/accounts/{id}/history
│   ├── domain/
│   │   ├── commands.py            # DTO: OpenAccount, DepositMoney, WithdrawMoney, FreezeAccount
│   │   ├── events.py              # AccountOpened, MoneyDeposited, MoneyWithdrawn, AccountFrozen
│   │   └── account_aggregate.py   # Business rules + apply(event) + rehydrate()
│   ├── infrastructure/
│   │   ├── event_store.py         # Append-only Event Store + Optimistic Concurrency Check
│   │   ├── snapshot_store.py      # Lưu & nạp Snapshot theo version
│   │   └── projection_worker.py   # Cập nhật Read Model & rebuild_from_scratch()
│   └── main.py
├── migrations/                    # Schema bảng events, snapshots, account_summary
├── tests/
│   ├── test_aggregate.py          # Test nghiệp vụ nạp/rút/khóa tài khoản
│   └── test_replay_occ.py         # Test replay v2, rebuild projection, xung đột version
└── docker-compose.yml             # EventStoreDB/PostgreSQL + API + Worker + Web UI
```

---

## 5. Minh họa giao diện nhập dữ liệu vào hệ thống (Bản in đính kèm)

```text
+=======================================================================+
|  LedgerBank — Thực hiện giao dịch (Command Input UI)                  |
+=======================================================================+
|  Mã tài khoản  : [ ACC-001          ]                                 |
|  Loại giao dịch: (o) Nạp tiền (Deposit)  ( ) Rút tiền  ( ) Khóa TK   |
|  Số tiền (VND) : [ 200000           ]                                 |
|  Ghi chú       : [ Nap luong T12    ]                                 |
|  Expected Ver  : [ 3 ] (Optimistic Concurrency Control)               |
|                                                                       |
|  [  GỬI LỆNH (POST /api/accounts/ACC-001/commands)  ]                 |
+-----------------------------------------------------------------------+
|  Phản hồi: 201 Created — Đã ghi sự kiện MoneyDeposited (version: 4)   |
|  Event ID: 8d8f49445e0a | Timestamp: 2026-12-20T03:15:35+00:00        |
+=======================================================================+
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Event Sourcing:** Lưu **chuỗi sự kiện bất biến** (`AccountOpened → MoneyDeposited → MoneyWithdrawn`) thay vì ghi đè trạng thái; kết hợp **CQRS** tách Write Side & Read Side.
2. **5 đặc tính chất lượng:** Auditability (không mất lịch sử), Reproducibility/Time-travel (replay về version `k`), Consistency (OCC `expected_version`), Scalability (CQRS tách đọc/ghi), Evolvability (thêm projection mới từ lịch sử cũ).
3. **Kiểm tra:** Thử xóa/sửa event bị chặn, xóa Read Model rồi rebuild đối chiếu 100%, gửi 2 command cùng version kiểm tra 1 cái bị `409 Conflict`, đo load với `k6`.
4. **Logical View:** Command Handler → Aggregate Root → Event Store (+ Snapshot Store) → Bus/Subscription → Projection Worker → Read Model DB → Query Handler.

## Checklist tài liệu in cần nộp kèm (Câu 9)
- [ ] Bản in giao diện nhập dữ liệu (form Mở tài khoản / Nạp tiền / Rút tiền / Khóa tài khoản).
- [ ] Bản in cây thư mục mã nguồn hệ thống (`tree -L 3`).
- [ ] (Tùy chọn cộng điểm) Bản in kết quả chạy `python3 demos/event_sourcing_demo.py`.
