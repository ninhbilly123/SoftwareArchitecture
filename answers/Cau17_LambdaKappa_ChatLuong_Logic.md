# Câu 17 — Lambda / Kappa Architecture: Đặc tính chất lượng, Kiểm thử & Góc nhìn logic

> **Đề bài:** Liệt kê các đặc tính chất lượng mong muốn đạt được với kiến trúc Lambda, hoặc Kappa trong bài thực hành. Liệt kê các công cụ có thể sử dụng và các bước cần thực hiện, để kiểm tra các đặc tính chất lượng này. Vẽ sơ đồ góc nhìn logic và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của kiến trúc Lambda, hoặc Kappa trong bài thực hành. *(Sinh viên nộp kèm bản in giao diện nhập dữ liệu vào hệ thống, và bản in cây thư mục mã nguồn hệ thống.)*

**Lựa chọn chính trong bài trả lời:** **Lambda Architecture** cho hệ thống **Phân tích Doanh thu Thời gian thực (E-Commerce Analytics)**, **kèm mục đối chiếu với Kappa Architecture** ở cuối để bạn trả lời trơn tru dù giảng viên hỏi nhánh nào.  
**Demo chạy được:** [lambda_architecture_demo.py](../demos/lambda_architecture_demo.py) (`python3 demos/lambda_architecture_demo.py`).

---

## 1. Các đặc tính chất lượng mong muốn & Công cụ / Bước kiểm tra

| Đặc tính chất lượng | WHAT (Định nghĩa & Mục tiêu) | Công cụ kiểm tra | Các bước kiểm tra |
| :--- | :--- | :--- | :--- |
| **1. Độ trễ thấp cho dữ liệu mới (Low Latency — Speed Layer)** | Sự kiện đơn hàng mới phản ánh lên báo cáo trong **vài giây** (`< 5s`). | **Kafka Producer script**, **Flink Metrics UI**, `curl` API báo cáo, **k6** | 1. Ghi mốc thời gian $t_1$ khi gửi đơn `E05`.<br/>2. Poll API báo cáo đến khi thấy `E05` xuất hiện ($t_2$).<br/>3. Xác nhận $t_2 - t_1 < 5s$. |
| **2. Độ chính xác & Toàn vẹn lịch sử (Accuracy & Completeness — Batch Layer)** | Kết quả lịch sử chính xác 100%, không sai lệch dù stream bị trễ/trùng/mất tạm thời. | **Apache Spark Batch**, SQL đối chiếu trên raw Data Lake (MinIO/HDFS), **pytest** | 1. Tính tay/SQL trực tiếp trên tập `RAW_DATA_LAKE`.<br/>2. Chạy Batch job.<br/>3. So sánh `total_orders` và `total_revenue` khớp 100% (VD: `4 đơn = 65,000,000 VND`). |
| **3. Không trùng lặp khi hợp nhất (Consistency / Deduplication)** | Một sự kiện nằm ở ranh giới `batch_cutoff` (VD: `E04`) **không bị cộng 2 lần**. | Unit test Serving Layer, **dbt / Great Expectations** | 1. Chèn cố tình `E04` vào cả Batch và Stream tại mốc `09:00:00Z`.<br/>2. Gọi Serving Layer.<br/>3. Xác nhận `DN` chỉ đếm **`1` đơn** (`18,000,000`), không phải `2`. |
| **4. Khả năng chịu lỗi & Tái xử lý (Fault Tolerance & Recomputability)** | Nếu logic tính toán bị bug, có thể chạy lại từ raw data bất biến để sửa đúng. | **MinIO/S3 (immutable raw)**, **Airflow**, **Kafka replay** | 1. Giả lập xóa `real-time view` hoặc sửa bug công thức.<br/>2. Re-run Batch job trên raw data gốc.<br/>3. Xác nhận báo cáo được khôi phục chính xác. |
| **5. Khả năng mở rộng (Scalability & Throughput)** | Xử lý hàng chục nghìn event/giây và hàng TB dữ liệu lịch sử. | **k6 / Locust**, **Prometheus + Grafana**, **Spark History Server** | 1. Tăng tốc độ ingest event vào Kafka.<br/>2. Scale số Flink task slots / Spark executors.<br/>3. Kiểm tra lag ổn định và query Serving Layer `< 500ms`. |

---

## 2. Sơ đồ góc nhìn logic — Lambda Architecture (Chính)

```mermaid
flowchart LR
    UI["Data Entry / E-Commerce App<br/>(Web Form / POS Simulator)"]
    ING["Ingestion Gateway / API<br/>(FastAPI / Kafka REST Proxy)"]
    KAFKA[["Apache Kafka<br/>(Topic: sales.events)<br/>Phân phối song song 2 nhánh"]]

    subgraph BatchLayer["BATCH LAYER (Độ chính xác cao, dữ liệu lớn)"]
        LAKE[("Data Lake (Immutable Raw)<br/>(HDFS / MinIO / AWS S3 - Parquet/JSONL)")]
        SPARK["Batch Processing<br/>(Apache Spark Batch / Airflow lịch định kỳ)"]
        BVIEW[("Batch View<br/>(PostgreSQL / ClickHouse / Hive)<br/>cutoff <= 09:00:00Z")]
    end

    subgraph SpeedLayer["SPEED LAYER (Độ trễ thấp, real-time)"]
        FLINK["Stream Processing<br/>(Apache Flink / Spark Structured Streaming)<br/>Xử lý sự kiện > cutoff"]
        RVIEW[("Real-time View<br/>(Redis / Apache Druid / Cassandra)")]
    end

    subgraph ServingLayer["SERVING LAYER (Hợp nhất & Truy vấn)"]
        MERGE["Query / Merge API<br/>(FastAPI / Trino / ClickHouse)<br/>Loại trùng theo watermark/cutoff_ts"]
        DASH["Analytics Dashboard<br/>(Grafana / Superset / React Charts)"]
    end

    UI -- "POST /api/sales" --> ING --> KAFKA
    KAFKA -- "Dump raw immutable (Kafka Connect)" --> LAKE
    LAKE --> SPARK --> BVIEW
    KAFKA -- "Consume real-time" --> FLINK --> RVIEW
    BVIEW --> MERGE
    RVIEW --> MERGE
    MERGE -- "GET /api/reports/revenue" --> DASH
```

### Bảng trách nhiệm & công nghệ từng tầng (Lambda)

| Tầng | Trách nhiệm chính | Công nghệ đề xuất |
| :--- | :--- | :--- |
| **Ingestion** | Nhận đơn hàng mới, validate sơ bộ, đẩy vào Kafka. | FastAPI + **Apache Kafka** |
| **Batch Layer** | Lưu trữ dữ liệu thô **bất biến (immutable append-only)**; chạy job tổng hợp định kỳ (giờ/ngày) tạo `Batch View` chính xác 100%. | **MinIO/S3/HDFS** + **Apache Spark** + **Apache Airflow** |
| **Speed Layer** | Xử lý liên tục luồng dữ liệu **mới đến sau mốc Batch cutoff** tạo `Real-time View` tạm thời với độ trễ vài giây. | **Apache Flink** / Spark Streaming + **Redis / Druid** |
| **Serving Layer** | Hợp nhất `Batch View + Real-time View` (lọc theo `cutoff_ts` để không đếm trùng) và trả báo cáo thống kê cho UI. | **FastAPI / ClickHouse / Trino** + **Superset / React** |

---

## 3. So sánh nhanh: Kappa Architecture (nếu giảng viên hỏi biến thể Kappa)

```mermaid
flowchart LR
    SRC["Input Events"] --> KAFKA[["Apache Kafka<br/>(Long Retention Log - Immutable)"]]
    KAFKA --> FLINK["Single Stream Engine<br/>(Apache Flink / Kafka Streams)<br/>Xử lý cả Real-time & Replay"]
    FLINK --> SERV[("Serving DB<br/>(ClickHouse / Redis / PG)")]
    SERV --> UI["Dashboard / API Báo cáo"]
```

| Tiêu chí | Lambda Architecture | Kappa Architecture |
| :--- | :--- | :--- |
| **Số luồng xử lý** | 2 luồng tách biệt (**Batch** + **Speed**) | **1 luồng duy nhất** (Stream Engine) |
| **Tái xử lý lịch sử** | Chạy lại Spark Batch trên Data Lake (HDFS/S3) | Reset Kafka offset về đầu → Flink replay |
| **Ưu điểm** | Batch rất ổn định, dễ đối chiếu dữ liệu cực lớn | Không phải viết/bảo trì **2 bộ code** trùng logic |
| **Nhược điểm** | Tốn công duy trì đồng bộ logic giữa Batch & Speed | Đòi hỏi retention Kafka lớn & vận hành streaming khó hơn |

---

## 4. Cây thư mục mã nguồn (Bản in đính kèm)

```text
ecommerce-lambda-analytics/
├── ingestion/
│   └── api_producer.py              # FastAPI nhận POST /api/sales -> Kafka sales.events
├── batch_layer/
│   ├── raw_data/                    # Mô phỏng Data Lake (Parquet / JSONL bất biến)
│   ├── spark_batch_job.py           # Tính Batch View theo cutoff_ts -> PostgreSQL/ClickHouse
│   └── airflow_dag.py               # Lập lịch chạy Batch định kỳ (hourly/daily)
├── speed_layer/
│   └── flink_stream_job.py          # Đọc Kafka real-time -> ghi Real-time View (Redis)
├── serving_layer/
│   └── merge_api.py                 # FastAPI gộp Batch View + Real-time View (loại trùng cutoff)
├── frontend/                        # Form nhập đơn hàng & Dashboard báo cáo + bảng dữ liệu thô
├── tests/
│   └── test_lambda_consistency.py   # Kiểm tra không trùng sự kiện biên (E04) & đối chiếu tổng
└── docker-compose.yml               # Kafka, MinIO, Spark, Flink, Redis, ClickHouse, Grafana
```

---

## 5. Minh họa giao diện nhập dữ liệu vào hệ thống (Bản in đính kèm)

```text
+=======================================================================+
|  E-Commerce Analytics — Nhập Sự Kiện Bán Hàng (Ingestion UI)          |
+=======================================================================+
|  Mã sự kiện (Event ID): [ E05                 ]                       |
|  Khu vực (Region)     : [ HCM ▼ ] (HCM | HN | DN)                     |
|  Danh mục (Category)  : [ Laptop ▼ ]                                  |
|  Giá trị (VND)        : [ 25000000            ]                       |
|  Thời điểm (UTC)      : [ 2026-12-20T09:12:00Z ]                      |
|                                                                       |
|  [  GỬI SỰ KIỆN VÀO PIPELINE (POST /api/sales)  ]                     |
+-----------------------------------------------------------------------+
|  OK -> Đã đẩy vào Kafka topic `sales.events` (202 Accepted)           |
|  Định tuyến song song: [Data Lake -> Batch]  &  [Flink -> Speed View] |
+=======================================================================+
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **5 đặc tính chất lượng:** Low Latency (Speed < 5s), Accuracy/Completeness (Batch 100%), No Double-Counting (watermark `cutoff_ts`), Fault Tolerance/Recomputability (raw immutable), Scalability.
2. **Lambda Logical View (3 tầng):** Ingestion (FastAPI → Kafka) → **Batch Layer** (S3/MinIO + Spark → `Batch View`) + **Speed Layer** (Flink → `Real-time View` Redis) → **Serving Layer** (Merge API/ClickHouse loại trùng → Dashboard).
3. **Điểm cộng (so sánh Kappa):** Kappa bỏ Batch Layer, giữ 1 bộ code streaming duy nhất, tái xử lý bằng cách replay Kafka retention dài.

## Checklist tài liệu in cần nộp kèm (Câu 17)
- [ ] Bản in giao diện nhập dữ liệu (form tạo sự kiện bán hàng `E05`).
- [ ] Bản in cây thư mục mã nguồn (`tree -L 3`).
- [ ] (Tùy chọn cộng điểm) Bản in kết quả chạy `python3 demos/lambda_architecture_demo.py`.
