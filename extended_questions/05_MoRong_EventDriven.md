# Câu Hỏi Mở Rộng — Phần 5: Event-Driven Architecture (Mở rộng Câu 13–16)

> Các câu hỏi chuyên sâu về đảm bảo giao nhận, thứ tự sự kiện, poison pill, Kafka vs RabbitMQ, rebalancing, và tracing bất đồng bộ.

---

### 1. Phân biệt `At-most-once`, `At-least-once`, và `Exactly-once` delivery. Thực tế nên chọn cái nào?
| Ngữ nghĩa | Hành vi | Rủi ro | Khi nào dùng |
| :--- | :--- | :--- | :--- |
| **At-most-once** | Commit offset trước khi xử lý; lỗi không retry. | Có thể **mất** sự kiện. | Log truy cập, sensor nhiệt độ chấp nhận rớt nhẹ. |
| **At-least-once** *(Phổ biến nhất)* | Xử lý xong mới commit offset; lỗi sẽ retry. | Có thể **trùng** sự kiện. | Đơn hàng, kho, hóa đơn — **kết hợp Idempotent Consumer** để đạt hiệu quả tương đương *exactly-once*! |
| **Exactly-once** | Đảm bảo xử lý đúng 1 lần (Kafka EOS transaction). | Chi phí cao, chỉ trọn vẹn trong nội bộ Kafka-to-Kafka, khó giữ xuyên tới DB/SMTP bên ngoài. | Pipeline streaming nội bộ tài chính (Kafka → Flink/Kafka). |

---

### 2. Nếu sự kiện `OrderCancelled` lại đến `Inventory Consumer` TRƯỚC `OrderCreated` thì sao? Cách bảo đảm thứ tự (Ordering)?
- **Nguyên nhân:** Có nhiều partitions/consumers chạy song song nên 2 sự kiện của cùng 1 đơn rơi vào 2 partition khác nhau hoặc mạng trễ.
- **Cách xử lý chuẩn:**
  1. **Chọn Partition Key đúng (`key = order_id`):** Kafka băm `order_id` để đưa **mọi sự kiện của cùng 1 đơn** vào **cùng 1 partition** → bảo đảm FIFO tuyệt đối trong phạm vi đơn hàng đó.
  2. **Kiểm tra trạng thái / sequence version ở Consumer:** Nếu `OrderCancelled (v2)` đến khi chưa thấy `v1` → retry có trì hoãn hoặc lưu tạm vào buffer chờ `v1`.

---

### 3. "Poison Pill Message" là gì? Làm sao không để 1 sự kiện lỗi làm kẹt cả Consumer Group?
- **WHAT:** Một message có dữ liệu lỗi (corrupt JSON, null field gây crash code) khiến consumer cứ đọc → crash → restart → đọc lại đúng message đó → **kẹt mãi (infinite crash loop), lag tăng vô hạn**.
- **HOW xử lý:**
  1. Phân biệt lỗi **tạm thời** (DB timeout → Retry với **Exponential Backoff + Jitter**) và lỗi **vĩnh viễn** (sai schema/logic → **không retry**, chuyển thẳng vào **Dead Letter Queue `order.dlq`**).
  2. Giới hạn `max_retries` (VD: 3 lần); quá ngưỡng thì đẩy `order.dlq` kèm stack trace/reason, sau đó commit offset để consumer đi tiếp!
  3. Có quy trình/dashboard **DLQ Replay** để sau khi dev sửa bug thì đẩy lại các message từ DLQ về topic chính.

---

### 4. Khi nào chọn `Apache Kafka`, khi nào chọn `RabbitMQ`?
| Tiêu chí | Apache Kafka | RabbitMQ |
| :--- | :--- | :--- |
| **Mô hình lưu trữ** | Append-only **distributed log** (lưu giữ dài hạn, **replay** được). | Smart broker / queue (xóa message sau khi ACK). |
| **Throughput** | Cực cao (hàng trăm nghìn – triệu msg/s). | Cao vừa (vài chục nghìn msg/s). |
| **Routing phức tạp** | Đơn giản theo topic/partition. | Rất mạnh (Direct, Topic, Fanout, Header Exchanges). |
| **Khi nào chọn (WHEN)** | Event streaming, analytics, audit, nhiều consumer cần **replay** dữ liệu cũ. | Task queue truyền thống, workflow cần priority/TTL/delay queue linh hoạt. |

---

### 5. Điều gì xảy ra nếu 1 `inventory-consumer` xử lý 1 message mất quá lâu (VD: > 5 phút) trong Kafka?
- **Consumer Group Rebalance Storm:** Broker tưởng consumer đã chết (vượt `max.poll.interval.ms`) → thu hồi partition và giao cho consumer khác → consumer kia lại đọc và xử lý lại chính message đó (duplicate + lag tăng mạnh!).
- **Khắc phục:** Giảm `max.poll.records`, tối ưu query DB/index, tách tác vụ nặng (như gọi API bên thứ 3 chậm) ra worker pool riêng, và giám sát chỉ số `rebalance_rate`.

---

### 6. Event-Driven khác Event Sourcing ở điểm nào? (Rất hay bị nhầm!)
- **Event-Driven Architecture (EDA):** Cách **giao tiếp** giữa các dịch vụ thông qua sự kiện (pub/sub qua Kafka/RabbitMQ). Service vẫn có thể lưu **trạng thái hiện tại** (ghi đè `UPDATE`) trong DB bình thường.
- **Event Sourcing:** Cách **lưu trữ** dữ liệu bên trong 1 service (chỉ append chuỗi sự kiện bất biến, không ghi đè trạng thái).
- *Có thể dùng riêng từng cái, hoặc kết hợp cả hai (Event Sourcing làm nguồn sự thật bên trong + EDA phát sự kiện ra ngoài).*

---

### 7. Tại sao trong Distributed Tracing cho EDA thường dùng **Span Link** thay vì Parent–Child Span cứng?
- Trong giao tiếp đồng bộ (`A → B`), `B` là con trực tiếp của `A` vì `A` phải đợi `B` xong mới kết thúc.
- Trong EDA, Producer đẩy message vào Kafka rồi trả `202` ngay, hoặc 1 Consumer gom **batch 50 messages từ 50 trace khác nhau** để xử lý cùng lúc — khi đó 1 Consumer span có thể **link** tới nhiều Producer span context mà vẫn giữ được cây truy vết hợp lệ trên Jaeger/Tempo.

---

### 8. Quản lý phiên bản sự kiện (Schema Evolution) trong Schema Registry thế nào để không làm sập consumer cũ?
- Bật chế độ **`BACKWARD`** (mặc định tốt nhất): chỉ được **thêm trường mới có default value** hoặc xóa trường optional; **cấm** đổi tên/đổi kiểu/xóa trường bắt buộc khi consumer cũ chưa nâng cấp.
- Nếu buộc phải phá vỡ hợp đồng (*breaking change*): tạo topic/version mới (`order.created.v2`), chạy song song 2 luồng chuyển tiếp cho đến khi toàn bộ consumer chuyển sang `v2`.
