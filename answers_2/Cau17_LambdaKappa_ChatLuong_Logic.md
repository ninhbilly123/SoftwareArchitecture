# Câu 17 — Lambda / Kappa Architecture: Đặc tính chất lượng, Kiểm thử & Góc nhìn logic *(Bản bám sát 5 Slide)*

> **Đề bài:** Liệt kê các đặc tính chất lượng mong muốn đạt được với kiến trúc Lambda, hoặc Kappa trong bài thực hành. Liệt kê các công cụ có thể sử dụng và các bước cần thực hiện, để kiểm tra các đặc tính chất lượng này. Vẽ sơ đồ góc nhìn logic và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của kiến trúc Lambda, hoặc Kappa trong bài thực hành. *(Sinh viên nộp kèm bản in giao diện nhập dữ liệu vào hệ thống, và bản in cây thư mục mã nguồn hệ thống.)*

**Định vị lý thuyết theo 5 Slide:**
- **Phong cách nền tảng (Slide 04):** Kết hợp **Repository Style (Data Lake — immutable raw dataset)** + **Pipes and Filters** (các bước biến đổi dữ liệu độc lập, song song hóa trong Spark/Flink) + **Event-Based / Publish-Subscribe** (Kafka phân phối song song cho 2 nhánh).
- **Góc nhìn (Slide 01, 03, 05):** *Logical View* (4+1) / *Functional Viewpoint* (Rozanski & Woods) / *C&C View (Pipe-and-Filter + Shared-Data + Pub-Sub)*.
- **Lựa chọn chính:** **Lambda Architecture** (hệ thống Phân tích Doanh thu Thời gian thực), **kèm bảng đối chiếu Kappa Architecture**.
- **Demo chạy được:** [lambda_architecture_demo.py](../demos/lambda_architecture_demo.py).

---

## 1. Đặc tính chất lượng mong muốn, Tactics (Slide 02) & Cách kiểm tra

| Đặc tính chất lượng (ISO 25010) | Mục tiêu đo lường (Response Measure) | Architectural Tactics (Slide 02) | Công cụ & Các bước kiểm tra |
| :--- | :--- | :--- | :--- |
| **1. Performance — Low Latency (Speed Layer)** | Sự kiện đơn hàng mới xuất hiện trên báo cáo trong `< 5s`. | *Introduce Concurrency* (stream processing song song), *Multiple copies of data* (Redis/Druid). | **Kafka Producer script**, **Flink UI**, **Locust/k6**: gửi `E05` ghi mốc $t_1$ → poll API báo cáo thấy `E05` tại $t_2$ → kiểm tra $t_2 - t_1 < 5s$. |
| **2. Accuracy & Integrity (Batch Layer)** | Tổng hợp lịch sử chính xác 100%, tự sửa sai các sự kiện đến trễ (*late-arriving data*). | *Verify Integrity*, *Immutable Repository (Data Lake)*, *Batch Recompute*. | **Apache Spark**, SQL đối chiếu trên raw Data Lake, **pytest**: tính trực tiếp trên `RAW_DATA_LAKE` so với `Batch View` khớp 100% (`4 đơn = 65M`). |
| **3. Consistency / Deduplication (Serving Layer)** | Sự kiện ở biên `cutoff_ts` (`E04`) **không bị đếm 2 lần** khi gộp Batch + Speed. | *Prevent Faults* (watermark `ts > cutoff_ts` / offset boundary). | **pytest / Great Expectations**: cố tình đưa `E04` vào cả Batch và Stream tại `09:00:00Z` → xác nhận báo cáo chỉ tính `DN = 1 đơn (18M)`. |
| **4. Fault Tolerance & Recomputability** | Mất `Real-time View` hoặc sửa bug công thức → chạy lại Batch từ raw data bất biến để khôi phục 100%. | *Recover: Replay / Recompute*, *Immutable Storage*. | **MinIO/S3**, **Airflow**: xóa thử view hoặc sửa công thức → re-run Batch job → đối chiếu báo cáo khôi phục đúng. |
| **5. Scalability & Throughput** | Chịu tải ingest hàng chục nghìn event/s và hàng TB dữ liệu lịch sử; query báo cáo `< 500ms`. | *Increase Resources* (Spark executors, Flink slots, Kafka partitions), *Columnar storage (Parquet)*. | **JMeter / Locust / k6**, **Prometheus + Grafana**, **Spark History Server**: tăng tốc ingest & kiểm tra lag ổn định. |

### Ví dụ Quality Attribute Scenario chuẩn 6 phần (Slide 02)
- **Loại kịch bản:** *Use Case / Growth Scenario (Performance + Accuracy)*
  1. **Stimulus Source:** Hệ thống bán hàng POS / Web E-Commerce.
  2. **Stimulus:** Đơn hàng mới `E05 (HCM, 25,000,000 VND)` và đơn trùng biên `E04` chảy vào Kafka topic `sales.events`.
  3. **Environment:** Batch Layer vừa hoàn tất mốc `cutoff = 09:00:00Z`, tải streaming 500 event/s.
  4. **Artifact:** Speed Layer (Flink + Redis) và Serving Layer (Merge API).
  5. **Response:** Speed Layer lọc `ts > 09:00:00Z` (loại `E04`), cộng `E05` vào `Real-time View`; Serving Layer hợp nhất với `Batch View`.
  6. **Response Measure:** Báo cáo phản ánh `E05` trong `< 5s`, tổng doanh thu đạt chính xác `93,000,000 VND` (0 sai lệch do trùng lặp).

**Design Rationale (`{Elements, Form, Rationale}` — Slide 01):** Chọn **Lambda** khi cần cân bằng cả *độ trễ thấp* (Speed) lẫn *tái xử lý dữ liệu lịch sử cực lớn, chính xác 100%* (Batch/Parquet); đánh đổi là phải bảo trì **2 bộ code** (giảm thiểu bằng **Apache Beam** hoặc chuyển sang **Kappa** nếu dữ liệu lịch sử gọn trong Kafka retention).

---

## 2. Sơ đồ góc nhìn logic — Lambda Architecture (Functional Viewpoint / C&C View)

```mermaid
flowchart LR
    UI["Data Entry / E-Commerce App<br/>(Web Form / POS Simulator)"]
    ING["Ingestion API<br/>(FastAPI / Kafka REST Proxy)"]
    KAFKA[["Apache Kafka (Pub-Sub Backbone)<br/>Topic: sales.events<br/>Phân phối song song 2 nhánh"]]

    subgraph BatchLayer["BATCH LAYER (Repository Data Lake + Batch Pipe-and-Filter)"]
        LAKE[("Data Lake (Immutable Raw)<br/>(HDFS / MinIO / S3 — Parquet/JSONL)")]
        SPARK["Batch Engine<br/>(Apache Spark Batch + Airflow lịch định kỳ)"]
        BVIEW[("Batch View<br/>(PostgreSQL / ClickHouse)<br/>cutoff <= 09:00:00Z")]
    end

    subgraph SpeedLayer["SPEED LAYER (Stream Pipe-and-Filter — Độ trễ thấp)"]
        FLINK["Stream Engine<br/>(Apache Flink / Spark Structured Streaming)<br/>Lọc watermark ts > cutoff"]
        RVIEW[("Real-time View<br/>(Redis / Apache Druid)")]
    end

    subgraph ServingLayer["SERVING LAYER (Hợp nhất & Truy vấn)"]
        MERGE["Serving / Merge API<br/>(FastAPI / Trino / ClickHouse)<br/>Gộp Batch + RT, tránh double-counting"]
        DASH["Analytics Dashboard<br/>(Grafana / Apache Superset / React)"]
    end

    UI -- "POST /api/sales" --> ING --> KAFKA
    KAFKA -- "Dump raw immutable (Kafka Connect)" --> LAKE
    LAKE --> SPARK --> BVIEW
    KAFKA -- "Stream consume" --> FLINK --> RVIEW
    BVIEW & RVIEW --> MERGE
    MERGE -- "GET /api/reports/revenue" --> DASH
```

### Đối chiếu nhanh với Kappa Architecture (khi giảng viên hỏi nhánh Kappa)

```mermaid
flowchart LR
    SRC["Input Events"] --> KAFKA[["Apache Kafka<br/>(Long-Retention Immutable Log)"]]
    KAFKA --> FLINK["Single Stream Engine<br/>(Apache Flink / Kafka Streams)<br/>Vừa chạy Real-time vừa Replay lịch sử"]
    FLINK --> SERV[("Serving DB<br/>(ClickHouse / Redis / PG)")]
    SERV --> UI["Dashboard / API Báo cáo"]
```

- **Kappa bỏ Batch Layer**, giữ duy nhất **1 bộ code streaming** (giảm trùng lặp logic *Modifiability*), tái xử lý bằng cách reset Kafka offset về đầu; nhưng đắt/chậm nếu cần lưu & replay hàng trăm TB lịch sử nhiều năm.

---

## 3. Cây thư mục mã nguồn — Development View (Bản in đính kèm)

```text
ecommerce-lambda-analytics/
├── ingestion/
│   └── api_producer.py              # FastAPI nhận POST /api/sales -> Kafka sales.events
├── batch_layer/
│   ├── raw_data/                    # Data Lake (Parquet / JSONL bất biến)
│   ├── spark_batch_job.py           # Tính Batch View theo cutoff_ts -> ClickHouse/PG
│   └── airflow_dag.py               # Lập lịch chạy Batch định kỳ
├── speed_layer/
│   └── flink_stream_job.py          # Đọc Kafka real-time -> ghi Real-time View (Redis)
├── serving_layer/
│   └── merge_api.py                 # Gộp Batch View + Real-time View (loại trùng cutoff)
├── frontend/                        # Form nhập sự kiện & Dashboard báo cáo + dữ liệu thô
├── tests/
│   └── test_lambda_consistency.py   # Test không trùng sự kiện biên (E04) & khớp tổng
└── docker-compose.yml               # Kafka, MinIO, Spark, Flink, Redis, ClickHouse, Grafana
```

---

## 4. Minh họa giao diện nhập dữ liệu (Bản in đính kèm)

```text
+=======================================================================+
|  E-Commerce Analytics — Nhập Sự Kiện Bán Hàng (Ingestion UI)          |
+=======================================================================+
|  Mã sự kiện (Event ID): [ E05                 ]                       |
|  Khu vực (Region)     : [ HCM ▼ ] (HCM | HN | DN)                     |
|  Danh mục (Category)  : [ Laptop ▼ ]                                  |
|  Giá trị (VND)        : [ 25000000            ]                       |
|  Thời điểm (UTC)      : [ 2026-12-20T09:12:00Z ]                      |
|  [  GỬI SỰ KIỆN VÀO PIPELINE (POST /api/sales)  ]                     |
+-----------------------------------------------------------------------+
|  OK -> Đã đẩy vào Kafka topic `sales.events` (202 Accepted)           |
|  Nhánh 1: Data Lake -> Batch Layer  |  Nhánh 2: Flink -> Speed Layer  |
+=======================================================================+
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Phong cách gốc (Slide 04):** *Repository Style (Data Lake)* + *Pipes and Filters* (Spark/Flink) + *Pub-Sub (Kafka)*.
2. **5 Quality Attributes & Tactics (Slide 02):** Low Latency (`<5s`, *Concurrency + Redis*), Accuracy/Integrity (Batch 100% sửa late data), No Double-Counting (*Watermark `cutoff_ts`*), Recomputability (*Immutable Raw*), Scalability (*Parquet, Executors, Partitions*).
3. **Công cụ kiểm tra:** Kafka Producer script, Flink/Spark UI, JMeter/Locust/k6, pytest/Great Expectations, Prometheus/Grafana.
4. **Logical View (Lambda):** Ingestion (FastAPI → Kafka) → **Batch Layer** (MinIO/S3 + Spark → `Batch View`) + **Speed Layer** (Flink → `Real-time View` Redis) → **Serving Layer** (Merge API/ClickHouse loại trùng → Dashboard). *(Kappa: bỏ Batch Layer, dùng 1 luồng Flink + Kafka replay).*

## Checklist tài liệu in cần nộp kèm (Câu 17)
- [ ] Bản in giao diện nhập dữ liệu (form sự kiện bán hàng `E05`).
- [ ] Bản in cây thư mục mã nguồn (`tree -L 3`).
- [ ] (Tùy chọn cộng điểm) Bản in kết quả chạy `python3 demos/lambda_architecture_demo.py`.
