# Câu 11 — Event Sourcing: Góc nhìn tiến trình cho chức năng xuất một danh sách *(Bản bám sát 5 Slide)*

> **Đề bài:** Vẽ sơ đồ góc nhìn tiến trình (process view) cho chức năng xuất một danh sách từ hệ thống được thiết kế theo mẫu Event Sourcing trong bài thực hành. *(Sinh viên nộp kèm bản in giao diện xem một danh sách của hệ thống.)*

**Định vị lý thuyết theo 5 Slide:**
- **Góc nhìn (Slide 01, 03, 05):** *Process View* (4+1 Kruchten) / *Concurrency Viewpoint* (Rozanski & Woods — mô tả các tiến trình chạy đồng thời: *Projection Worker nền* và *Query Service đồng bộ*) / *UML Sequence Diagram*.
- **Tactics & Rationale (Slide 01, 02):** Áp dụng Performance Tactic **Manage Resources — Maintain multiple copies of data** (Read Model `account_summary` phi chuẩn hóa + Redis Cache) và **Introduce concurrency** (chiếu nền bất đồng bộ) để tránh replay hàng triệu sự kiện lúc truy vấn. Đánh đổi: chấp nhận **Eventual Consistency** ngắn giữa Write Side và Read Side.
- **Demo chạy được:** [event_sourcing_demo.py](../demos/event_sourcing_demo.py).

---

## 1. Sơ đồ góc nhìn tiến trình (Process View / Concurrency Viewpoint) — Xuất danh sách tài khoản

> **Phân loại theo Slide 01 & 05:** Chỉ rõ 2 tiến trình song song (luồng nền Projection & luồng chính Query), giá trị đầu vào cụ thể, biến đổi ở từng bước, giá trị đầu ra cụ thể, và công nghệ hiện thực.

```mermaid
sequenceDiagram
    autonumber
    actor User as Người dùng (Admin / Nhân viên)
    participant UI as Web UI (React + Table Component)
    participant GW as API Gateway (Nginx / Kong)
    participant QH as Query Service (FastAPI / Spring Boot)
    participant CACHE as Redis Cache (Optional)
    participant RDB as Read Model DB (PostgreSQL: account_summary)
    participant ES as Event Store (Append-Only)
    participant PROJ as Projection Worker (Concurrent Background Process)

    rect rgb(240, 248, 255)
        Note over ES,RDB: Tiến trình nền (Asynchronous Projection — giữ Read Model luôn mới)
        ES-->>PROJ: Stream event mới: ACC-001 v4 (MoneyDeposited +200,000)<br/>ACC-002 v2 (AccountFrozen)
        PROJ->>PROJ: Tính toán trạng thái chiếu:<br/>ACC-001: balance 1,200,000 -> 1,400,000, tx_count=4<br/>ACC-002: status ACTIVE -> FROZEN
        PROJ->>RDB: UPSERT account_summary & UPDATE projection_checkpoints
    end

    rect rgb(245, 255, 245)
        Note over User,RDB: Tiến trình chính: Xuất danh sách tài khoản (CQRS Query Path)
        User->>UI: Chọn lọc status="ALL" (hoặc "ACTIVE"),<br/>sắp xếp id ASC, page=1, limit=20
        UI->>GW: GET /api/accounts?status=ALL&page=1&limit=20<br/>Header: Authorization: Bearer <JWT>
        GW->>GW: Security Tactics: Authenticate & Authorize (role=STAFF/ADMIN)
        GW->>QH: Forward params {status:"ALL", page:1, limit:20}

        QH->>QH: Validate DTO params (Pydantic):<br/>status in {ALL, ACTIVE, FROZEN}, 1 <= limit <= 100
        QH->>CACHE: GET "accounts:list:ALL:p1:l20"
        alt Cache MISS
            CACHE-->>QH: null
            QH->>RDB: SELECT account_id, owner, balance, status, tx_count, version<br/>FROM account_summary ORDER BY account_id ASC LIMIT 20 OFFSET 0
            RDB-->>QH: 2 rows:<br/>[ACC-001 (1,400,000 ACTIVE v4), ACC-002 (2,000,000 FROZEN v2)]
            QH->>CACHE: SETEX key (TTL=15s) = JSON kết quả
        else Cache HIT
            CACHE-->>QH: JSON danh sách đã cache
        end

        QH->>QH: Format DTO response (items, total=2, page=1,<br/>hoặc stream CSV nếu export=csv)
        QH-->>GW: 200 OK {"items":[...], "total":2, "page":1}
        GW-->>UI: 200 OK JSON
        UI->>UI: Render bảng danh sách & badge trạng thái (ACTIVE/FROZEN)
        UI-->>User: Hiển thị bảng tài khoản + nút [Xuất CSV]
    end
```

### Bảng ánh xạ Đầu vào → Biến đổi → Đầu ra (đúng rubric vấn đáp)

| Thành phần | Giá trị đầu vào cụ thể | Biến đổi thực hiện | Giá trị đầu ra cụ thể |
| :--- | :--- | :--- | :--- |
| **Projection Worker (nền)** | Sự kiện `ACC-001 v4`, `ACC-002 v2` | Cộng dồn số dư, cập nhật trạng thái & checkpoint. | Dòng mới nhất trong `account_summary`. |
| **API Gateway** | `GET /api/accounts?status=ALL&page=1&limit=20` + JWT | Xác thực & phân quyền đọc (*Authenticate/Authorize*). | Request hợp lệ chuyển tới Query Service. |
| **Query Service (FastAPI)** | `{status:"ALL", page:1, limit:20}` | Validate DTO, kiểm tra Redis cache, chạy SQL parameterized, đóng gói JSON/CSV. | `200 OK {"items":[...], "total":2, "page":1}`. |
| **Read Model DB** | `SELECT ... ORDER BY account_id LIMIT 20 OFFSET 0` | Đọc trực tiếp bảng đã index (không đụng Event Store). | `ACC-001 (1,400,000 ACTIVE v4)`, `ACC-002 (2,000,000 FROZEN v2)`. |
| **Web UI (React)** | JSON response | Định dạng tiền tệ, tô màu trạng thái, hỗ trợ xuất CSV. | Bảng danh sách hiển thị cho người dùng. |

*Mở rộng khi xuất CSV cực lớn (`> 50,000` dòng):* Trả `202 Accepted` + đẩy sang **Async Export Worker** đọc theo cursor/chunk rồi lưu MinIO/S3 (áp dụng Tactic *Bound execution times* & *Concurrency*).

---

## 2. Minh họa output thật & giao diện xem danh sách (Bản in đính kèm)

*Output thật từ `python3 demos/event_sourcing_demo.py`:*
```json
[
  {"id": "ACC-001", "owner": "Nguyen Van An", "balance": 1400000, "status": "ACTIVE", "tx_count": 4, "version": 4},
  {"id": "ACC-002", "owner": "Tran Thi Binh", "balance": 2000000, "status": "FROZEN", "tx_count": 1, "version": 2}
]
```

```text
+================================================================================+
| LedgerBank — Danh sách Tài khoản (CQRS Read Model)          [+ Tạo TK] [CSV]   |
+================================================================================+
| Bộ lọc: Trạng thái [ Tất cả ▼ ]  Tìm theo tên/mã: [ __________ ]   [Tìm kiếm]  |
+---------+------------------+---------------+----------+--------+---------------+
| Mã TK   | Chủ tài khoản    | Số dư (VND)   | Trạng thái | Số GD | Phiên bản     |
+---------+------------------+---------------+----------+--------+---------------+
| ACC-001 | Nguyen Van An    |     1,400,000 | [ACTIVE] |   4    | v4 (Mới nhất) |
| ACC-002 | Tran Thi Binh    |     2,000,000 | [FROZEN] |   1    | v2 (Đã khóa)  |
+---------+------------------+---------------+----------+--------+---------------+
| Tổng: 2 tài khoản | Trang 1/1 | Nguồn: account_summary (Cache MISS -> 12 ms)   |
+================================================================================+
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Định vị lý thuyết (Slide 01, 02, 05):** *Process View / Concurrency Viewpoint* (UML Sequence) gồm 2 tiến trình song song: **Projection Worker** (nền, bất đồng bộ) và **Query Service** (đồng bộ) — áp dụng Performance Tactics *Multiple copies of data (CQRS + Redis)* và *Concurrency*.
2. **Luồng cụ thể:** User lọc (`status=ALL, page=1, limit=20`) → Gateway (JWT/RBAC) → Query Service (validate DTO) → Redis Cache (nếu MISS) → `SELECT` từ `account_summary` (không replay Event Store) → trả `ACC-001 (1,400,000 ACTIVE v4)` & `ACC-002 (2,000,000 FROZEN v2)` → UI render bảng + nút CSV.
3. **Điểm cộng Rationale:** Giải thích *Eventual Consistency* (hiện cột `version` để minh bạch độ tươi) và hướng xuất CSV lớn (`202 Accepted` + Streaming Worker → S3).

## Checklist tài liệu in cần nộp kèm (Câu 11)
- [ ] Bản in giao diện xem danh sách tài khoản của hệ thống.
- [ ] (Tùy chọn cộng điểm) Bản in JSON Read Model từ `demos/event_sourcing_demo.py`.
