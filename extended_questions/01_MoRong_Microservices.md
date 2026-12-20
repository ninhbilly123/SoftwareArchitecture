# Câu Hỏi Mở Rộng — Phần 1: Microservices (Mở rộng Câu 1–5)

> Tập hợp các câu hỏi xoáy, tình huống thực tế và phản biện mà giảng viên thường hỏi thêm trong **5–10 phút vấn đáp** sau khi xem bài trả lời Câu 1–5.

---

### 1. Khi tách DB riêng (`Database-per-Service`), làm sao giải quyết giao dịch xuyên nhiều service (`Order` + `Product` + `Payment`) mà không dùng 2PC?
- **Mục đích giảng viên hỏi:** Kiểm tra bạn có hiểu sự đánh đổi mất ACID transaction khi tách DB không.
- **Trả lời chuẩn:**
  - **Không dùng 2PC (Two-Phase Commit)** vì khóa tài nguyên lâu (blocking), làm giảm mạnh availability và throughput.
  - **Dùng Saga Pattern** — chia 1 giao dịch phân tán thành chuỗi local transactions, kèm **hành động bù trừ (Compensating Transaction)** khi có bước lỗi (VD: `Payment` lỗi → gọi `Product.releaseStock()` hoàn lại kho).
  - **Hai cách triển khai:**
    - *Orchestration* (như ShopMini): `Order Service` đóng vai trò nhạc trưởng điều phối rõ ràng, dễ debug nhưng dễ biến thành "service phình to".
    - *Choreography*: các service phản ứng qua sự kiện Broker — giảm coupling nhưng luồng phức tạp khó theo dõi khi nhiều bước.
- **Chốt 1 câu:** *"Microservices đánh đổi ACID tức thời lấy tính sẵn sàng và mở rộng, dùng Saga + bù trừ để đạt eventual consistency."*

---

### 2. Bài toán Dual-Write xảy ra thế nào khi `Order Service` vừa ghi `order_db` vừa gửi sự kiện lên RabbitMQ/Kafka? Khắc phục ra sao?
- **Tình huống lỗi:** DB `COMMIT` thành công nhưng mạng đứt trước khi publish MQ → **mất sự kiện** (khách không nhận email). Ngược lại publish MQ trước rồi DB rollback → **gửi email giả** cho đơn không tồn tại!
- **Giải pháp chuẩn — Transactional Outbox Pattern:**
  1. Trong **cùng 1 DB transaction**, ghi cả bảng `orders` và bảng `outbox_events (published = false)`.
  2. Tiến trình nền (Relay Worker hoặc **Debezium CDC** đọc WAL/binlog) quét `outbox_events`, đẩy lên Kafka/RabbitMQ rồi đánh dấu `published = true`.
  3. Phía consumer phải xử lý **idempotent** vì Outbox đảm bảo *at-least-once* (có thể đẩy trùng nếu worker crash sau khi publish nhưng chưa kịp update cờ).

---

### 3. Circuit Breaker có những trạng thái nào? Tại sao chỉ `Retry` thôi lại gây hại?
- **Tại sao chỉ Retry gây hại:** Khi `payment-service` đang quá tải, mọi client liên tục retry sẽ tạo **Retry Storm** làm dịch vụ sập nặng hơn và kéo sập dây chuyền (*cascading failure*) các thread pool của `order-service`.
- **3 trạng thái của Circuit Breaker:**

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN : Tỷ lệ lỗi >= ngưỡng (VD: 50% hoặc 2 lần liên tiếp)
    OPEN --> HALF_OPEN : Hết thời gian chờ (cool-down, VD: 30s)
    HALF_OPEN --> CLOSED : Request thử thành công
    HALF_OPEN --> OPEN : Request thử vẫn lỗi
```

---

### 4. Redis Cache-Aside trong `Product Service` đối mặt với những lỗi nào ở tải cao? Cách xử lý?
- **Cache Stampede (Thundering Herd):** Key nóng vừa hết hạn TTL đúng lúc 5,000 request ập vào → cả 5,000 đều MISS và đánh sập PostgreSQL.
  - *Cách xử lý:* Distributed lock (`SETNX`/mutex), hoặc refresh trước khi hết hạn (probabilistic early expiration), hoặc thêm jitter ngẫu nhiên cho TTL (`60s + rand(0, 15s)`).
- **Cache Penetration:** Hacker liên tục query `product_id = KHONG-TON-TAI` (không bao giờ có trong cache).
  - *Cách xử lý:* Cache giá trị `null` với TTL ngắn (30s) hoặc đặt **Bloom Filter** phía trước.
- **Cache Inconsistency (Dữ liệu cũ):** Khi sửa giá/tồn kho DB nhưng chưa xóa cache → luôn cập nhật DB trước rồi **Invalidate (DEL) key**, đặt TTL hợp lý.

---

### 5. Khác nhau giữa `API Gateway` và `Service Mesh (Istio/Linkerd)` là gì? Có cần dùng cả hai không?
| Tiêu chí | API Gateway (North–South) | Service Mesh (East–West) |
| :--- | :--- | :--- |
| **Hướng lưu lượng** | Từ **Client bên ngoài → Hệ thống nội bộ** | Giữa **các Microservice nội bộ** với nhau |
| **Chức năng chính** | Routing, xác thực người dùng (OAuth2/JWT), Rate Limit, CORS, gộp API (BFF) | **mTLS tự động**, traffic splitting (Canary), retry/timeout, observability sidecar |
| **Khi nào dùng** | Gần như **mọi** hệ thống Microservices | Khi số lượng service lớn (≥ 10–15) cần Zero-Trust mTLS & quan sát đồng nhất |

---

### 6. Rolling Update, Blue-Green và Canary Deployment khác nhau thế nào?
- **Rolling Update (mặc định K8s):** Thay dần từng pod cũ bằng pod mới → tiết kiệm tài nguyên nhưng trong lúc chuyển tiếp 2 phiên bản cùng chạy (phải bảo đảm API & DB tương thích ngược).
- **Blue-Green:** Dựng song song 2 môi trường giống hệt nhau (Blue=cũ, Green=mới), test xong chuyển 100% traffic sang Green → rollback cực nhanh (< 5s), tốn gấp đôi hạ tầng tạm thời.
- **Canary:** Đẩy 5% traffic thật vào bản mới → ổn định thì tăng 25% → 100% → giảm rủi ro tối đa cho người dùng.

---

### 7. Thay đổi schema DB đang chạy production (VD: đổi tên cột `total` → `total_amount`) mà không downtime làm thế nào?
- **Không** chạy `ALTER TABLE RENAME COLUMN` ngay vì pod code cũ đang chạy sẽ lỗi `500` tức thì!
- **Áp dụng mẫu Expand-and-Contract (3 giai đoạn):**
  1. **Expand:** Thêm cột mới `total_amount` (nullable), trigger/code ghi song song cả 2 cột, backfill dữ liệu cũ.
  2. **Migrate:** Deploy code mới đọc từ `total_amount` (fallback `total` nếu null).
  3. **Contract:** Khi 100% pod đã là bản mới → xóa cột cũ `total`.

---

### 8. Khi nào KHÔNG nên dùng Microservices? Có giải pháp trung gian nào tốt hơn cho nhóm nhỏ?
- **Không nên dùng khi:** Nhóm nhỏ (1–5 người), domain nghiệp vụ chưa rõ ranh giới, MVP cần ra mắt nhanh, chưa có nền tảng CI/CD/Monitoring tự động.
- **Giải pháp trung gian tối ưu:** **Modular Monolith** — 1 codebase, 1 deployment unit, 1 DB nhưng chia module/schema rõ ràng theo Bounded Context giao tiếp qua interface nội bộ. Khi 1 module thực sự nghẽn tải mới tách ra thành Microservice (**Strangler Fig Pattern**).

---

### 9. Tại sao "Distributed Monolith" là thảm họa? Dấu hiệu nhận biết?
- **WHAT:** Hệ thống chia nhiều service/repo/container nhưng **vẫn phụ thuộc chặt vào nhau** — sửa 1 service phải sửa và deploy lại 4 service khác, gọi nhau thành chuỗi dài 6–7 bước đồng bộ.
- **Hệ quả:** Hứng **toàn bộ chi phí** của Microservices (network latency, DevOps phức tạp, debug khó) mà **mất hết lợi ích** (deploy độc lập, fault isolation).
