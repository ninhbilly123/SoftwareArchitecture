# Câu 18 — Lambda / Kappa Architecture: Góc nhìn tiến trình xuất báo cáo thống kê *(Bản bám sát 5 Slide)*

> **Đề bài:** Vẽ sơ đồ góc nhìn tiến trình (process view) cho chức năng xuất báo cáo thống kê của hệ thống được thiết kế theo kiến trúc Lambda, hoặc Kappa trong bài thực hành. *(Sinh viên nộp kèm bản in giao diện báo cáo, và giao diện hiển thị dữ liệu thô của báo cáo.)*

**Định vị lý thuyết theo 5 Slide:**
- **Góc nhìn (Slide 01, 03, 05):** *Process View* (4+1 Kruchten) / *Concurrency Viewpoint* (Rozanski & Woods — truy vấn **song song** 2 nguồn dữ liệu `Batch View` và `Real-time View` rồi hợp nhất) / *UML Sequence Diagram*.
- **Tactics & Phong cách (Slide 02, 04):** *Performance — Introduce Concurrency* (query song song Batch + Speed) & *Maintain multiple copies of data* (tính tổng hợp sẵn theo mô hình *Pipes and Filters*), kết hợp kiểm soát *Integrity* bằng **Event-Time Watermark (`cutoff_ts`)** chống đếm trùng biên.
- **Demo chạy được:** [lambda_architecture_demo.py](../demos/lambda_architecture_demo.py).

---

## 1. Sơ đồ góc nhìn tiến trình (Process View / Concurrency Viewpoint) — Xuất báo cáo doanh thu

```mermaid
sequenceDiagram
    autonumber
    actor Manager as Quản lý / Analyst
    participant UI as Dashboard UI (React / Superset)
    participant SERV as Serving Layer API (FastAPI / Trino)
    participant BVIEW as Batch View DB (PostgreSQL / ClickHouse)
    participant RVIEW as Real-time View (Redis / Druid)
    participant LAKE as Data Lake Raw (S3/MinIO — Repository)

    Note over BVIEW,RVIEW: Batch Layer đã tính xong đến cutoff = 2026-12-20T09:00:00Z (E01..E04).<br/>Speed Layer đang giữ stream gồm E04 (trùng biên), E05 (09:12), E06 (09:18).

    Manager->>UI: Chọn ngày "2026-12-20", bấm [Tạo báo cáo thống kê]
    UI->>SERV: GET /api/reports/revenue?date=2026-12-20

    par Truy vấn song song Batch View & Real-time View (Concurrency Tactic)
        SERV->>BVIEW: SELECT region, orders, revenue, cutoff_ts<br/>FROM batch_revenue_view WHERE date='2026-12-20'
        BVIEW-->>SERV: Batch View (ts <= 09:00:00Z):<br/>HCM: 2 đơn (32M), HN: 1 đơn (15M), DN: 1 đơn (18M)
    and
        SERV->>RVIEW: Query Real-time View với watermark ts > "2026-12-20T09:00:00Z"<br/>(LOẠI TRÙNG E04 tại 09:00:00Z!)
        RVIEW-->>SERV: Real-time View (ts > 09:00:00Z):<br/>HCM: 1 đơn E05 (25M), HN: 1 đơn E06 (3M)
    end

    SERV->>SERV: Hợp nhất theo region (Outer-Join Merge):<br/>DN  = 1 + 0 = 1 đơn (18,000,000 VND)<br/>HCM = 2 + 1 = 3 đơn (57,000,000 VND)<br/>HN  = 1 + 1 = 2 đơn (18,000,000 VND)<br/>TỔNG = 6 đơn (93,000,000 VND)
    SERV-->>UI: 200 OK JSON {cutoff, by_region, grand_total: 93000000}
    UI-->>Manager: Render biểu đồ cột & bảng thống kê

    opt Drill-down kiểm toán dữ liệu thô (Auditability)
        Manager->>UI: Click [Xem dữ liệu thô]
        UI->>SERV: GET /api/reports/revenue/raw?date=2026-12-20
        SERV->>LAKE: Đọc immutable raw records (E01..E06)
        LAKE-->>SERV: Danh sách chi tiết giao dịch gốc
        SERV-->>UI: 200 OK JSON raw records
        UI-->>Manager: Hiển thị bảng dữ liệu thô đối chiếu
    end
```

*(Ghi chú nhánh **Kappa Architecture**: Không có nhánh `par` truy vấn 2 nguồn; Serving API đọc thẳng 1 bảng tổng hợp duy nhất trong ClickHouse/Druid được Flink cập nhật liên tục theo event-time watermark).*

---

## 2. Bảng ánh xạ Đầu vào → Biến đổi → Đầu ra (đúng rubric vấn đáp)

| Thành phần | Giá trị đầu vào cụ thể | Biến đổi thực hiện | Giá trị đầu ra cụ thể |
| :--- | :--- | :--- | :--- |
| **Batch Layer (Spark — nền)** | Raw `E01..E04` (`ts <= 09:00:00Z`) | `GROUP BY region` tính `COUNT`, `SUM(amount)`. | `HCM: 32M (2)`, `HN: 15M (1)`, `DN: 18M (1)`. |
| **Speed Layer (Flink — nền)** | Stream `E04 (09:00)`, `E05 (09:12)`, `E06 (09:18)` | Lọc theo **watermark `ts > 09:00:00Z`** (loại `E04`), tổng hợp vào Redis. | `HCM: 25M (1)`, `HN: 3M (1)`. |
| **Serving Layer (FastAPI)** | `date="2026-12-20"` + Batch View + RT View | Truy vấn song song, outer-join theo `region`, tính `grand_total`. | `DN: 18M`, `HCM: 57M`, `HN: 18M`; **Tổng: 6 đơn = `93,000,000 VND`**. |
| **Dashboard UI (React)** | JSON tổng hợp (+ JSON raw khi drill-down) | Vẽ biểu đồ cột + bảng số liệu + bảng dữ liệu thô kiểm toán. | Giao diện báo cáo & bảng dữ liệu thô. |

---

## 3. Minh họa giao diện báo cáo thống kê & dữ liệu thô (Bản in đính kèm — Output thật từ demo)

```text
+===========================================================================+
| BÁO CÁO DOANH THU HỢP NHẤT (Lambda Serving Layer)                         |
| Ngày: 2026-12-20 | Batch Cutoff: 09:00:00Z | [Xuất CSV] [Xem dữ liệu thô] |
+===========================================================================+
|  TỔNG ĐƠN: 6 đơn          |  TỔNG DOANH THU: 93,000,000 VND               |
+----------+-------+----+----------+---------------------+------------------+
| Khu vực  | Batch | RT | Tổng đơn | Doanh thu (VND)     | Biểu đồ          |
+----------+-------+----+----------+---------------------+------------------+
| HCM      |   2   |  1 |    3     |          57,000,000 | █████████████    |
| DN       |   1   |  0 |    1     |          18,000,000 | ████             |
| HN       |   1   |  1 |    2     |          18,000,000 | ████             |
+----------+-------+----+----------+---------------------+------------------+
| TỔNG     |   4   |  2 |    6     |          93,000,000 |                  |
+----------+-------+----+----------+---------------------+------------------+
| Ghi chú: Đã tự động loại trùng sự kiện biên E04 (09:00:00Z) khỏi RT View. |
+===========================================================================+

+===========================================================================+
| DỮ LIỆU THÔ (Immutable Raw Events — Data Lake + Recent Stream)            |
+----------+----------------------+---------+----------+--------------------+
| Event ID | Timestamp (UTC)      | Khu vực | Danh mục | Giá trị (VND)      |
+----------+----------------------+---------+----------+--------------------+
| E01      | 2026-12-20T08:00:00Z | HCM     | Laptop   |         20,000,000 | [BATCH]
| E02      | 2026-12-20T08:15:00Z | HN      | Phone    |         15,000,000 | [BATCH]
| E03      | 2026-12-20T08:40:00Z | HCM     | Phone    |         12,000,000 | [BATCH]
| E04      | 2026-12-20T09:00:00Z | DN      | Laptop   |         18,000,000 | [BATCH*]
| E05      | 2026-12-20T09:12:00Z | HCM     | Laptop   |         25,000,000 | [STREAM]
| E06      | 2026-12-20T09:18:00Z | HN      | Audio    |          3,000,000 | [STREAM]
+----------+----------------------+---------+----------+--------------------+
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Định vị (Slide 01, 02, 05):** *Process View / Concurrency Viewpoint* (UML Sequence) — dùng *Concurrency* query song song 2 view và *Watermark (`cutoff_ts`)* bảo vệ tính chính xác (*Integrity*).
2. **Luồng cụ thể (`date=2026-12-20`):** Serving API đọc song song **`Batch View`** (`<= 09:00:00Z`: 4 đơn = 65M) và **`Real-time View`** (`> 09:00:00Z`, **loại trùng `E04`**: 2 đơn = 28M) → Merge theo `region` → **6 đơn = 93,000,000 VND** → UI vẽ biểu đồ (+ Drill-down đọc raw từ Data Lake).

## Checklist tài liệu in cần nộp kèm (Câu 18)
- [ ] Bản in giao diện báo cáo thống kê (bảng/biểu đồ tổng hợp doanh thu theo khu vực).
- [ ] Bản in giao diện hiển thị dữ liệu thô (`E01..E06`).
