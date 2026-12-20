# Câu Hỏi Mở Rộng — Phần 6: Lambda & Kappa Architecture (Mở rộng Câu 17–18)

> Các câu hỏi chuyên sâu về dữ liệu đến trễ (late-arriving data), windowing, watermarking, loại trùng biên, và khi nào chọn Lambda vs Kappa.

---

### 1. Phân biệt `Event Time` và `Processing Time`? Nếu đơn hàng xảy ra lúc `08:55` nhưng mạng lỗi đến `09:05` mới tới Kafka (dữ liệu đến trễ — late-arriving data) thì xử lý sao?
- **Event Time:** Thời điểm sự kiện thực sự xảy ra tại thiết bị khách (`08:55:00Z`).
- **Processing Time:** Thời điểm hệ thống streaming (Flink/Spark) nhận và xử lý sự kiện (`09:05:00Z`).
- **Hậu quả nếu dùng nhầm Processing Time:** Báo cáo khung giờ `08:00–09:00` bị **thiếu đơn** và khung `09:00–10:00` bị **cộng sai**!
- **Giải pháp:** Tính toán theo **Event Time** kết hợp **Watermark** (cho phép độ trễ chấp nhận được, VD: `allowed_lateness = 10 phút`). Nếu sự kiện đến *muộn hơn cả watermark* (VD: sau 2 giờ), trong **Lambda Architecture**, **Batch Layer** chạy định kỳ sau đó vẫn đọc toàn bộ Data Lake theo `event_time` nên sẽ **tự sửa đúng** báo cáo lịch sử!

---

### 2. Giải thích các loại cửa sổ thời gian (Windowing) trong Stream Processing (Speed Layer / Kappa):
- **Tumbling Window (Cửa sổ cố định không chồng lấp):** VD mỗi 5 phút (`09:00–09:05`, `09:05–09:10`). Phù hợp thống kê doanh thu từng khung giờ.
- **Sliding / Hopping Window (Cửa sổ trượt có chồng lấp):** VD cửa sổ 10 phút, trượt mỗi 1 phút. Phù hợp cảnh báo *"số lỗi trong 10 phút gần nhất"*.
- **Session Window (Cửa sổ theo phiên hoạt động):** Tự đóng khi người dùng ngừng tương tác quá `gap` (VD: 30 phút). Phù hợp phân tích hành vi clickstream.

---

### 3. Trong Lambda Architecture, tại sao việc loại trùng ở mốc `cutoff_ts` vẫn có thể bị sai? Cách làm chặt hơn?
- **Lỗi tiềm ẩn:** Nếu đồng hồ các máy lệch nhau (clock skew), hoặc sự kiện `E04` nằm đúng `09:00:00Z` nhưng Batch job chạy mất 20 phút mới xong → khó đồng bộ ranh giới bằng mỗi timestamp đơn thuần.
- **Cách khắc phục thực tế:**
  1. Cắt Batch theo **Kafka Offset / Partition High-Watermark** thay vì chỉ dựa vào wall-clock timestamp.
  2. Hoặc lưu `event_id` trong khoảng ranh giới chồng lấp để deduplicate chính xác khi merge ở Serving Layer.
  3. **Lưu trữ dạng Idempotent Upsert:** Batch Layer ghi đè theo khóa chính `(date, region)` vào bảng `batch_view`; Speed Layer ghi vào bảng/key riêng theo `batch_run_id` để dọn sạch phần streaming đã được Batch bao phủ (**Atomic swap**).

---

### 4. "Hai bộ code trùng logic" là điểm yếu lớn nhất của Lambda. Có cách nào giảm gánh nặng này không?
- **Hướng 1 — Unified Processing Framework:** Dùng **Apache Beam** (viết 1 pipeline logic chạy được trên cả Flink streaming và Spark batch).
- **Hướng 2 — Chuyển sang Kappa Architecture:** Nếu nguồn dữ liệu đều có thể chảy qua Kafka (hoặc Apache Pulsar) và retention đủ dài, chỉ duy trì **1 bộ code streaming (Flink/Kafka Streams)**.
- **Hướng 3 — Lakehouse Architecture (Modern evolution):** Dùng **Apache Iceberg / Delta Lake** hỗ trợ ACID + đọc/ghi cả batch lẫn streaming trên cùng 1 tầng lưu trữ (thường kết hợp kiến trúc **Medallion: Bronze → Silver → Gold**).

---

### 5. Khi nào Kappa Architecture KHÔNG phù hợp (vẫn nên chọn Lambda)?
- Khi cần **tái xử lý (recompute) dữ liệu lịch sử rất lớn nhiều năm** (hàng trăm TB) — chi phí lưu trên Kafka retention dài rất đắt, và replay tuần tự qua Flink chậm/tốn kém hơn Spark Batch đọc file **Parquet cột nén** từ S3/HDFS.
- Khi bài toán cần **mô hình ML/ETL batch phức tạp** (join chéo nhiều bảng lớn, thuật toán lặp nhiều vòng) vốn rất hợp Spark Batch nhưng khó viết ở streaming.

---

### 6. Data Skew (Hot Key) xảy ra trong Spark/Flink thế nào? Cách xử lý?
- **Hiện tượng:** Ngày sale, 80% đơn hàng tập trung ở `region = "HCM"` → khi `GROUP BY region`, 1 executor/task slot bị quá tải 100% (thậm chí OOM), trong khi các node HN/DN rảnh rỗi (hiện tượng *straggler*).
- **Cách xử lý — Salting / Two-phase Aggregation:**
  1. **Giai đoạn 1 (Local/Salted Group By):** Gắn hậu tố ngẫu nhiên `HCM_0 .. HCM_9` để chia đều tải cho 10 workers tính tổng cục bộ.
  2. **Giai đoạn 2 (Final Merge):** Gom 10 tổng con đó lại thành tổng cuối cùng của `HCM`.

---

### 7. Tại sao Data Lake trong Batch Layer phải lưu định dạng **Parquet / ORC** thay vì CSV/JSON thô?
- **Columnar storage (lưu theo cột):** Khi báo cáo chỉ cần `SUM(amount) GROUP BY region`, Spark chỉ đọc đúng 2 cột thay vì quét toàn bộ 50 cột → giảm **70–90% I/O và dung lượng lưu trữ** (nén rất tốt với dữ liệu cùng kiểu).
- **Schema embedded:** Lưu sẵn kiểu dữ liệu (tránh lỗi parse string/date như CSV).
- **Partitioning (`year=2026/month=12/day=20/`):** Partition pruning bỏ qua hoàn toàn dữ liệu các ngày không hỏi.
