# Câu 18 — Lambda / Kappa Architecture: Góc nhìn tiến trình xuất báo cáo thống kê

> **Đề bài:** Vẽ sơ đồ góc nhìn tiến trình (process view) cho chức năng xuất báo cáo thống kê của hệ thống được thiết kế theo kiến trúc Lambda, hoặc Kappa trong bài thực hành. *(Sinh viên nộp kèm bản in giao diện báo cáo, và giao diện hiển thị dữ liệu thô của báo cáo.)*

**Demo chạy được:** [lambda_architecture_demo.py](../demos/lambda_architecture_demo.py) (`python3 demos/lambda_architecture_demo.py` — xuất cả **Dữ liệu thô Data Lake**, **Batch View**, **Real-time View**, và **Bảng báo cáo thống kê hợp nhất**).

---

## 1. Sơ đồ góc nhìn tiến trình (Process View) — Xuất báo cáo doanh thu hợp nhất (Lambda)

> Theo rubric vấn đáp: làm rõ **giá trị đầu vào cụ thể**, **biến đổi ở từng thành phần** (bao gồm **loại trùng mốc `cutoff_ts`**), **giá trị đầu ra cụ thể**, và **công nghệ**.

```mermaid
sequenceDiagram
    autonumber
    actor Manager as Quản lý / Analyst
    participant UI as Dashboard UI (React / Superset)
    participant SERV as Serving Layer API (FastAPI / Trino)
    participant BVIEW as Batch View DB (PostgreSQL / ClickHouse)
    participant RVIEW as Real-time View (Redis / Druid)
    participant LAKE as Data Lake Raw (S3/MinIO)

    Note over BVIEW,RVIEW: Giả định Batch Job đã chạy xong đến mốc cutoff = 2026-12-20T09:00:00Z<br/>(gồm E01, E02, E03, E04). Stream đang giữ E04 (trùng biên), E05, E06.

    Manager->>UI: Mở trang "Báo cáo doanh thu 2026-12-20"<br/>Bấm [Tạo báo cáo thống kê]
    UI->>SERV: GET /api/reports/revenue?date=2026-12-20

    par Truy vấn song song Batch View & Real-time View
        SERV->>BVIEW: SELECT region, orders, revenue, cutoff_ts<br/>FROM batch_revenue_view WHERE date='2026-12-20'
        BVIEW-->>SERV: Batch View (cutoff <= 09:00:00Z):<br/>HCM: 2 đơn (32M), HN: 1 đơn (15M), DN: 1 đơn (18M)
    and
        SERV->>RVIEW: HGETALL rt_events_after_cutoff (hoặc query ts > 09:00:00Z)<br/>Lọc watermark ts > "2026-12-20T09:00:00Z" (LOẠI TRÙNG E04!)
        RVIEW-->>SERV: Real-time View (stream > 09:00:00Z):<br/>HCM: 1 đơn E05 (25M), HN: 1 đơn E06 (3M)
    end

    SERV->>SERV: Hợp nhất (Merge by region):<br/>DN  = 1 + 0 = 1 đơn (18,000,000 VND)<br/>HCM = 2 + 1 = 3 đơn (57,000,000 VND)<br/>HN  = 1 + 1 = 2 đơn (18,000,000 VND)<br/>TỔNG = 6 đơn (93,000,000 VND)
    SERV-->>UI: 200 OK JSON {cutoff, by_region, grand_total: 93000000}
    UI-->>Manager: Render biểu đồ cột & bảng thống kê

    opt Người dùng bấm "Xem dữ liệu thô đối chiếu (Drill-down)"
        Manager->>UI: Click [Xem dữ liệu thô]
        UI->>SERV: GET /api/reports/revenue/raw?date=2026-12-20
        SERV->>LAKE: Đọc immutable raw events (E01..E06)
        LAKE-->>SERV: Danh sách chi tiết từng giao dịch thô
        SERV-->>UI: 200 OK JSON raw records
        UI-->>Manager: Hiển thị bảng dữ liệu thô để kiểm toán
    end
```

*(Ghi chú cho nhánh **Kappa Architecture**: Bỏ bước truy vấn tách đôi `Batch View` + `Real-time View`; Serving Layer chỉ query **1 bảng tổng hợp duy nhất** trong `ClickHouse/Druid` được Flink cập nhật liên tục theo event-time watermark.)*

---

## 2. Bảng ánh xạ Đầu vào → Biến đổi → Đầu ra (theo rubric vấn đáp)

| Thành phần | Giá trị đầu vào cụ thể | Biến đổi thực hiện | Giá trị đầu ra cụ thể |
| :--- | :--- | :--- | :--- |
| **Batch Layer (nền)** | `E01..E04` trong Data Lake (`ts <= 09:00:00Z`) | Spark `GROUP BY region` tính `COUNT`, `SUM(amount)`. | `HCM: 32M (2)`, `HN: 15M (1)`, `DN: 18M (1)`. |
| **Speed Layer (nền)** | Stream `E04 (09:00)`, `E05 (09:12)`, `E06 (09:18)` | Flink **lọc `ts > cutoff_ts`** (loại bỏ `E04` bị trùng biên!), cộng dồn vào Redis. | `HCM: 25M (1)`, `HN: 3M (1)`. |
| **Serving Layer (Merge)** | Batch View + Real-time View | Outer-join theo `region`, cộng `orders` và `revenue`, tính `grand_total`. | `DN: 18M`, `HCM: 57M`, `HN: 18M`; **Tổng: 6 đơn = `93,000,000 VND`**. |
| **Dashboard UI** | JSON hợp nhất (và JSON raw khi drill-down) | Render biểu đồ cột/bảng tổng hợp + phân trang dữ liệu thô. | Báo cáo trực quan cho Quản lý. |

---

## 3. Minh họa giao diện báo cáo thống kê & dữ liệu thô (Bản in đính kèm)

### A. Giao diện báo cáo thống kê (Output thật từ `demos/lambda_architecture_demo.py`)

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
```

### B. Giao diện hiển thị dữ liệu thô của báo cáo (Drill-down Raw Data)

```text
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
| (*) E04 cũng xuất hiện trong stream nhưng bị loại trùng theo cutoff_ts.   |
+===========================================================================+
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Process View (Lambda):** User mở báo cáo (`date=2026-12-20`) → Serving API truy vấn song song **`Batch View`** (`ts <= 09:00:00Z`, 4 đơn = 65M) và **`Real-time View`** (`ts > 09:00:00Z`, **loại trùng `E04`**, 2 đơn = 28M) → Merge theo `region` → trả tổng **6 đơn = 93,000,000 VND** → UI vẽ biểu đồ (+ nút Drill-down đọc raw từ Data Lake).
2. **Mấu chốt tránh mất điểm:** Luôn nhấn mạnh cơ chế **loại trùng biên (`watermark` / `cutoff_ts`)** giữa Batch Layer và Speed Layer.

## Checklist tài liệu in cần nộp kèm (Câu 18)
- [ ] Bản in giao diện báo cáo thống kê (bảng/biểu đồ tổng hợp doanh thu theo khu vực).
- [ ] Bản in giao diện hiển thị dữ liệu thô của báo cáo (`E01..E06` kèm timestamp, region, category, amount).
