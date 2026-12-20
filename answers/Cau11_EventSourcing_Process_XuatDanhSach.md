# Câu 11 — Event Sourcing: Góc nhìn tiến trình cho chức năng xuất một danh sách

> **Đề bài:** Vẽ sơ đồ góc nhìn tiến trình (process view) cho chức năng xuất một danh sách từ hệ thống được thiết kế theo mẫu Event Sourcing trong bài thực hành. *(Sinh viên nộp kèm bản in giao diện xem một danh sách của hệ thống.)*

**Demo chạy được:** [event_sourcing_demo.py](../demos/event_sourcing_demo.py) (`python3 demos/event_sourcing_demo.py`).

---

## 1. Ý tưởng kiến trúc khi xuất danh sách trong Event Sourcing (CQRS Query Path)

- **KHÔNG nên** quét và replay toàn bộ hàng triệu sự kiện trong Event Store mỗi lần người dùng bấm *"Xem danh sách tài khoản"* (rất chậm, tốn CPU/I/O).
- **NÊN dùng** mô hình **CQRS**:
  1. **Giai đoạn nền (Asynchronous Projection — đã chạy sẵn mỗi khi có event mới):** `Projection Worker` đọc sự kiện mới từ `Event Store` (`AccountOpened`, `MoneyDeposited`, `MoneyWithdrawn`, `AccountFrozen`) rồi **cập nhật sẵn bảng `account_summary`** (Read Model đã phi chuẩn hóa và đánh index).
  2. **Giai đoạn truy vấn (Synchronous Query Path):** Khi người dùng yêu cầu `GET /api/accounts?status=ACTIVE&page=1&limit=20`, `Query Service` **chỉ đọc thẳng từ `account_summary`** (hoặc cache Redis nếu nóng) với độ trễ < 20ms.

*(Lưu ý về **Eventual Consistency**: có thể có độ trễ vài chục mili-giây giữa lúc vừa ghi event xong và lúc Read Model cập nhật; trên UI có thể hiển thị `version` hoặc `last_updated` để người dùng biết độ mới của dữ liệu).*

---

## 2. Sơ đồ góc nhìn tiến trình (Process View) — Xuất danh sách tài khoản

> Theo rubric vấn đáp: thể hiện rõ **giá trị đầu vào cụ thể**, **biến đổi ở từng thành phần**, **giá trị đầu ra cụ thể**, và **công nghệ/ngôn ngữ cài đặt**.

```mermaid
sequenceDiagram
    autonumber
    actor User as Người dùng (Admin / Nhân viên)
    participant UI as Web UI (React + Table Component)
    participant GW as API Gateway (Nginx / Kong)
    participant QH as Query Service (FastAPI / Spring Boot)
    participant CACHE as Redis Cache (Optional)
    participant RDB as Read Model DB (PostgreSQL: account_summary)
    participant ES as Event Store (Chỉ đồng bộ nền qua Projection)
    participant PROJ as Projection Worker (Background)

    rect rgb(240, 248, 255)
        Note over ES,RDB: Luồng nền (đã chạy trước đó để Read Model luôn mới)
        ES-->>PROJ: Stream event mới: ACC-001 v4 (MoneyDeposited +200,000)<br/>ACC-002 v2 (AccountFrozen)
        PROJ->>PROJ: Tính toán projection state:<br/>ACC-001: balance 1,200,000 -> 1,400,000, tx_count=4<br/>ACC-002: status ACTIVE -> FROZEN
        PROJ->>RDB: UPSERT account_summary & UPDATE checkpoint_offset
    end

    rect rgb(245, 255, 245)
        Note over User,RDB: Luồng chính: Xuất danh sách tài khoản (CQRS Query)
        User->>UI: Chọn lọc Trạng thái = "ALL" (hoặc "ACTIVE"),<br/>Sắp xếp = "id ASC", Trang 1 (limit=20)
        UI->>GW: GET /api/accounts?status=ALL&page=1&limit=20<br/>Header: Authorization: Bearer <JWT>
        GW->>GW: Verify JWT & quyền đọc (role=STAFF/ADMIN)
        GW->>QH: Forward query params {status:"ALL", page:1, limit:20}

        QH->>QH: Validate DTO query params (Pydantic):<br/>status in {ALL, ACTIVE, FROZEN}, 1 <= limit <= 100
        QH->>CACHE: GET "accounts:list:ALL:p1:l20"
        alt Cache MISS
            CACHE-->>QH: null
            QH->>RDB: SELECT id, owner, balance, status, tx_count, version<br/>FROM account_summary ORDER BY id ASC LIMIT 20 OFFSET 0
            RDB-->>QH: 2 rows:<br/>[ACC-001 (1,400,000 ACTIVE v4), ACC-002 (2,000,000 FROZEN v2)]
            QH->>CACHE: SETEX key (TTL=15s) = JSON kết quả
        else Cache HIT
            CACHE-->>QH: JSON danh sách đã cache
        end

        QH->>QH: Format DTO response (tổng số dòng, metadata phân trang,<br/>tính định dạng tiền tệ/CSV nếu export=csv)
        QH-->>GW: 200 OK {"items":[...], "total":2, "page":1}
        GW-->>UI: 200 OK JSON
        UI->>UI: Render bảng danh sách & badge trạng thái (ACTIVE/FROZEN)
        UI-->>User: Hiển thị bảng tài khoản + nút [Xuất CSV/Excel]
    end
```

### Bảng ánh xạ Đầu vào → Biến đổi → Đầu ra (đúng rubric vấn đáp)

| Thành phần | Giá trị đầu vào cụ thể | Biến đổi thực hiện | Giá trị đầu ra cụ thể |
| :--- | :--- | :--- | :--- |
| **Web UI (React)** | Người dùng chọn filter `status=ALL`, `page=1`, `limit=20` | Ghép query string và đính kèm JWT token. | HTTP `GET /api/accounts?status=ALL&page=1&limit=20`. |
| **API Gateway** | Request HTTP + `Bearer <JWT>` | Xác thực chữ ký JWT & phân quyền đọc. | Chuyển tiếp tới Query Service. |
| **Query Service (FastAPI)** | `{status: "ALL", page: 1, limit: 20}` | Validate tham số (chống SQLi/limit quá lớn), kiểm tra Redis cache, ánh xạ DTO. | SQL parameterized query hoặc JSON/CSV response. |
| **Read Model DB (`account_summary`)** | `SELECT ... ORDER BY id LIMIT 20 OFFSET 0` | Quét index sẵn có trên bảng đã phi chuẩn hóa (KHÔNG đụng Event Store). | 2 bản ghi: `ACC-001` (`1,400,000`, `ACTIVE`, `v4`) và `ACC-002` (`2,000,000`, `FROZEN`, `v2`). |
| **Web UI Render** | JSON `{"items":[...],"total":2,"page":1}` | Định dạng số tiền có dấu phẩy, tô màu trạng thái, hỗ trợ xuất CSV. | Bảng HTML trực quan trên màn hình. |

### Mở rộng khi xuất file CSV/Excel lớn (nếu có)
Nếu người dùng chọn **Xuất báo cáo CSV** với `> 50,000` dòng: Query Service trả `202 Accepted` kèm `job_id`, đẩy yêu cầu sang **Export Worker** đọc theo cursor/chunk từ Read Model DB (streaming), lưu file lên **MinIO/S3** rồi trả link tải có chữ ký tạm (presigned URL).

---

## 3. Minh họa dữ liệu thật & Giao diện xem danh sách (Bản in đính kèm)

Output thật từ `python3 demos/event_sourcing_demo.py`:

```json
[
  {
    "id": "ACC-001",
    "owner": "Nguyen Van An",
    "balance": 1400000,
    "status": "ACTIVE",
    "tx_count": 4,
    "version": 4
  },
  {
    "id": "ACC-002",
    "owner": "Tran Thi Binh",
    "balance": 2000000,
    "status": "FROZEN",
    "tx_count": 1,
    "version": 2
  }
]
```

**Giao diện xem danh sách tài khoản (Read Model UI):**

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

1. **Nguyên tắc cốt lõi:** Không replay Event Store trực tiếp khi xem danh sách → dùng **CQRS Read Model** (`account_summary`) được `Projection Worker` cập nhật sẵn bất đồng bộ ở nền.
2. **Luồng tiến trình:** User lọc (`status=ALL, page=1, limit=20`) → API Gateway (JWT/RBAC) → Query Service (validate DTO) → Redis Cache (nếu MISS) → `SELECT` từ `account_summary` (PostgreSQL) → trả JSON (`ACC-001`, `ACC-002`) → UI render bảng (+ nút CSV).
3. **Điểm cộng:** Nêu rõ **Eventual Consistency** (độ trễ nhỏ giữa Write & Read) và cách xử lý export lớn (`202 Accepted` + Streaming Worker → S3/MinIO).

## Checklist tài liệu in cần nộp kèm (Câu 11)
- [ ] Bản in giao diện xem danh sách của hệ thống (bảng tài khoản có cột trạng thái, số dư, phiên bản / bộ lọc).
- [ ] (Tùy chọn cộng điểm) Bản in JSON output phần `Read Model - Xuat danh sach tai khoan` từ `demos/event_sourcing_demo.py`.
