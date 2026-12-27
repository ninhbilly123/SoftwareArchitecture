# Câu 9 — Event Sourcing: Đặc tính chất lượng, Kiểm thử & Góc nhìn logic *(Bản bám sát 5 Slide)*

> **Đề bài:** Liệt kê các đặc tính chất lượng mong muốn đạt được với thiết kế Event Sourcing trong bài thực hành. Giải thích phương pháp kiểm tra các đặc tính chất lượng này. Vẽ sơ đồ góc nhìn logic và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của thiết kế Event Sourcing trong bài thực hành. *(Sinh viên nộp kèm bản in giao diện nhập dữ liệu vào hệ thống, và bản in cây thư mục mã nguồn hệ thống.)*

**Định vị lý thuyết theo 5 Slide:**
- **Phong cách nền tảng (Slide 04):** *Repository Style* (Append-Only Event Store làm kho chân lý bất biến) + *Event-Based / Implicit Invocation (Publish-Subscribe)* chiếu sự kiện sang Read Model (mẫu **CQRS**).
- **Góc nhìn (Slide 01, 03, 05):** *Logical View* (4+1) / *Functional Viewpoint* (Rozanski & Woods) / *C&C View (Shared-Data + Publish-Subscribe)*.
- **Hệ thống minh họa (LedgerBank):** Tài khoản ngân hàng với các sự kiện bất biến `AccountOpened`, `MoneyDeposited`, `MoneyWithdrawn`, `AccountFrozen`.
- **Demo chạy được:** [event_sourcing_demo.py](../demos/event_sourcing_demo.py).

---

## 1. Khái niệm & Design Rationale (WHAT / WHY / WHEN — Slide 01)

- **WHAT:** Thay vì ghi đè trạng thái hiện tại (`UPDATE balance = 1400000`), Event Sourcing lưu **toàn bộ chuỗi sự kiện bất biến (append-only)** đã xảy ra (`AccountOpened → MoneyDeposited → MoneyWithdrawn → MoneyDeposited`).
- **Rationale (WHY):** Bảo đảm **Integrity & Nonrepudiation** tuyệt đối (Slide 02), cho phép **time-travel debugging** và **dựng lại (rebuild)** Read Model mới bất cứ lúc nào mà không mất dữ liệu lịch sử.
- **Đánh đổi & WHEN:** Phù hợp domain tài chính, kế toán, kho vận cần kiểm toán chặt. Đánh đổi là độ phức tạp cao hơn CRUD, phải quản lý phiên bản sự kiện (*Upcasting*) và chấp nhận *eventual consistency* ở Read Side.

---

## 2. Đặc tính chất lượng mong muốn, Tactics (Slide 02) & Phương pháp kiểm tra

| Đặc tính chất lượng (ISO 25010) | Mục tiêu đo lường (Response Measure) | Architectural Tactics (Slide 02) | Phương pháp & Công cụ kiểm tra |
| :--- | :--- | :--- | :--- |
| **1. Security — Integrity & Nonrepudiation (Auditability)** | 100% thay đổi lưu bất biến kèm `event_id, version, timestamp, actor`; cấm sửa/xóa quá khứ. | *Verify Integrity*, *Nonrepudiation (Audit log)*, *Limit Access* (DB chỉ cấp `INSERT/SELECT`). | Chạy chuỗi nạp/rút → kiểm tra Event Store đủ event đúng thứ tự; thử `UPDATE`/`DELETE` bảng `events` → bị DB từ chối quyền. |
| **2. Recoverability & Testability (Reproducibility / Time-Travel)** | Tái tạo chính xác 100% trạng thái tại bất kỳ version `k` hoặc sau khi xóa sạch Read DB. | *Recover: Rollback/Replay*, *Testability: Control & Observe State* (hàm `apply()` thuần, xác định). | Xóa Read Model (`account_summary`), chạy `rebuild_from_scratch()` → đối chiếu khớp 100%; replay đến `v2` kiểm tra đúng `1,500,000 VND`. |
| **3. Consistency / Concurrency Integrity** | Không xảy ra *lost update* khi 2 giao dịch cùng tác động 1 tài khoản. | *Prevent Faults: Transactions + Optimistic Concurrency Control* (`UNIQUE(aggregate_id, version)`). | Gửi 2 command đồng thời cùng `expected_version=3` → chỉ 1 lệnh thành công (`v4`), lệnh kia trả `409 Conflict`. |
| **4. Performance & Scalability (qua CQRS)** | Ghi tuần tự append-only nhanh; đọc danh sách từ Read DB `< 30ms`. | *Manage Resources: Multiple copies of data* (tách Write Store & Read Model DB), *Concurrency* (async projection), *Snapshot* giảm thời gian rehydrate. | Chạy **JMeter / Locust / k6** đo tách biệt `POST /commands` và `GET /accounts`; kiểm tra *projection lag*. |
| **5. Modifiability / Evolution** | Thêm báo cáo/view mới mà không sửa luồng ghi và vẫn có đủ dữ liệu quá khứ. | *Reduce Coupling* (Projection độc lập), *Increase Cohesion*. | Tạo thêm Projection mới rồi chạy replay lại toàn bộ sự kiện cũ → sinh báo cáo chính xác ngay. |

### Ví dụ Quality Attribute Scenario chuẩn 6 phần (Slide 02)
- **Loại kịch bản:** *Exploratory Scenario (Recoverability / Reproducibility)*
  1. **Stimulus Source:** Lỗi phần mềm hoặc thao tác quản trị xóa nhầm Read Model.
  2. **Stimulus:** Toàn bộ bảng `account_summary` bị mất dữ liệu (`TRUNCATE`).
  3. **Environment:** Hệ thống đang vận hành với Event Store vẫn nguyên vẹn.
  4. **Artifact:** Read Side (`Projection Worker` & `Read Model DB`).
  5. **Response:** Hệ thống reset `projection_checkpoint = 0` và chạy replay toàn bộ sự kiện theo `global_position` để dựng lại bảng `account_summary`.
  6. **Response Measure:** Khôi phục chính xác `100%` số lượng tài khoản và tổng số dư (`ACC-001 = 1,400,000`, `ACC-002 = 2,000,000`) trong `< 5 phút`.

---

## 3. Sơ đồ góc nhìn logic (Functional Viewpoint / C&C View — Event Sourcing + CQRS)

```mermaid
flowchart LR
    UI["Client UI<br/>(React / Next.js)<br/>Form nhập giao dịch & xem danh sách"]
    API["API Gateway / Backend API<br/>(FastAPI / Spring Boot / NestJS)"]

    subgraph WriteSide["WRITE SIDE (Command Side)"]
        CH["Command Handler<br/>(Validate input, tải Aggregate)"]
        AGG["Account Aggregate Root<br/>(Kiểm tra bất biến nghiệp vụ:<br/>số dư >= rút, status=ACTIVE)"]
        ES[("Event Store (Append-Only Repository)<br/>(EventStoreDB / PostgreSQL events)<br/>UNIQUE(aggregate_id, version)")]
        SNAP[("Snapshot Store<br/>(PostgreSQL snapshots / Redis)<br/>Lưu ảnh chụp mỗi N event")]
    end

    subgraph AsyncBus["Phân phối sự kiện (Publish-Subscribe Connector)"]
        BUS[["Event Publisher / Subscription<br/>(Catch-up Subscription / Kafka / Outbox)"]]
    end

    subgraph ReadSide["READ SIDE (Query Side — CQRS)"]
        PROJ["Projection Worker<br/>(Lắng nghe event -> cập nhật view)"]
        RDB[("Read Model DB<br/>(PostgreSQL account_summary / MongoDB)<br/>Tối ưu truy vấn danh sách")]
        QH["Query Handler<br/>(GET /accounts, lọc/phân trang)"]
    end

    UI -- "POST /commands (Open/Deposit/Withdraw)" --> API --> CH
    CH -- "1. Load Snapshot" --> SNAP
    CH -- "1. Load Events > snap.version" --> ES
    CH -- "2. Execute business rules" --> AGG
    AGG -- "3. Append Event (OCC)" --> ES
    AGG -. "Save snapshot định kỳ" .-> SNAP

    ES -- "4. Announce / Stream Event" --> BUS
    BUS -- "5. Listen & Upsert Read Model" --> PROJ --> RDB

    UI -- "GET /accounts" --> API --> QH --> RDB
```

---

## 4. Cây thư mục mã nguồn — Development View (Bản in đính kèm)

```text
ledgerbank-event-sourcing/
├── src/
│   ├── api/
│   │   ├── command_routes.py      # POST /api/accounts/{id}/commands (Write Side)
│   │   └── query_routes.py        # GET /api/accounts, GET /api/accounts/{id}/history (Read Side)
│   ├── domain/                    # Business Layer thuần (Screaming Architecture)
│   │   ├── commands.py            # OpenAccount, DepositMoney, WithdrawMoney, FreezeAccount
│   │   ├── events.py              # AccountOpened, MoneyDeposited, MoneyWithdrawn, AccountFrozen
│   │   └── account_aggregate.py   # Business rules + pure apply(event) + rehydrate()
│   ├── infrastructure/            # Data & Messaging Layer
│   │   ├── event_store.py         # Append-only Event Store + OCC expected_version
│   │   ├── snapshot_store.py      # Lưu & nạp Snapshot
│   │   └── projection_worker.py   # Chiếu Read Model & rebuild_from_scratch()
│   └── main.py
├── migrations/                    # DDL: events, snapshots, checkpoints, account_summary
├── tests/
│   ├── test_aggregate.py
│   └── test_replay_occ.py         # Test replay v2, rebuild projection, 409 OCC conflict
└── docker-compose.yml
```

---

## 5. Minh họa giao diện nhập dữ liệu (Bản in đính kèm)

```text
+=======================================================================+
|  LedgerBank — Thực hiện giao dịch (Command Input UI)                  |
+=======================================================================+
|  Mã tài khoản  : [ ACC-001          ]                                 |
|  Loại giao dịch: (o) Nạp tiền (Deposit)  ( ) Rút tiền  ( ) Khóa TK   |
|  Số tiền (VND) : [ 200000           ]                                 |
|  Ghi chú       : [ Nap luong T12    ]                                 |
|  Expected Ver  : [ 3 ] (Optimistic Concurrency Control)               |
|  [  GỬI LỆNH (POST /api/accounts/ACC-001/commands)  ]                 |
+-----------------------------------------------------------------------+
|  Phản hồi: 201 Created — Đã ghi sự kiện MoneyDeposited (version: 4)   |
|  Event ID: 8d8f49445e0a | Timestamp: 2026-12-20T03:15:35+00:00        |
+=======================================================================+
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Event Sourcing + CQRS:** Lưu chuỗi sự kiện bất biến (Repository append-only) + chiếu sang Read Model qua Publish-Subscribe.
2. **5 Quality Attributes & Tactics (Slide 02):** Integrity/Nonrepudiation (*Audit append-only, Limit Access*), Recoverability/Testability (*Replay/Time-travel, pure `apply()`*), Consistency (*OCC `UNIQUE(agg_id, version)`*), Performance (*Multiple copies of data = CQRS + Snapshot*), Evolution (*Reduce Coupling* — thêm projection mới từ lịch sử cũ).
3. **QA Scenario mẫu (6 phần):** Mất `account_summary` → reset checkpoint = 0, replay từ Event Store → khôi phục 100% `<5 phút`.
4. **Logical View (Functional Viewpoint):** Command Handler → Aggregate Root → Event Store (+ Snapshot) → Bus/Subscription → Projection Worker → Read Model DB → Query Handler.

## Checklist tài liệu in cần nộp kèm (Câu 9)
- [ ] Bản in giao diện nhập dữ liệu (form Mở tài khoản / Nạp / Rút / Khóa).
- [ ] Bản in cây thư mục mã nguồn (`tree -L 3`).
- [ ] (Tùy chọn cộng điểm) Bản in kết quả `python3 demos/event_sourcing_demo.py`.
