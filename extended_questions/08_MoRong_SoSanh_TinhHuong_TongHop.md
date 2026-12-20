# Câu Hỏi Mở Rộng — Phần 8: So Sánh Tổng Hợp & Tình Huống Chọn Kiến Trúc

> Đây là dạng câu hỏi **tổng hợp điểm 9–10** giảng viên rất thích hỏi cuối buổi vấn đáp: *"Cho bài toán X, em chọn kiến trúc nào trong 7 kiến trúc đã học? Tại sao KHÔNG chọn kiến trúc kia?"*

---

## 1. Bảng so sánh tổng hợp 7 kiến trúc đã ôn

| Kiến trúc | Điểm mạnh cốt lõi | Đánh đổi / Nhược điểm lớn nhất | Bài toán tiêu biểu |
| :--- | :--- | :--- | :--- |
| **Microservices** | Scale độc lập từng domain, deploy độc lập, cô lập lỗi. | Phức tạp DevOps, độ trễ mạng, giao dịch phân tán (Saga). | E-commerce lớn, ngân hàng số, nền tảng SaaS nhiều team. |
| **Micro-Frontends** | Nhiều team FE tự chủ công nghệ & deploy độc lập UI. | Bundle dễ phình, khó đồng bộ UX/SEO, phức tạp điều phối. | Portal doanh nghiệp lớn, di trú legacy UI từng phần. |
| **JAMstack** | Siêu nhanh (CDN), rẻ, bảo mật cao, SEO xuất sắc. | Dữ liệu động phức tạp cần Serverless, rebuild lớn chậm (cần ISR). | Blog, docs, marketing site, catalog ít biến động. |
| **Event Sourcing** | Audit tuyệt đối, time-travel, dựng lại Read Model tùy ý. | Khó học, schema evolution (upcasting), eventual consistency, GDPR khó. | Ngân hàng/sổ cái, đặt chỗ, quản lý kho & kiểm toán. |
| **Event-Driven (EDA)** | Loose coupling, hấp thụ spike tải tốt, chịu lỗi & mở rộng dễ. | Khó debug luồng bất đồng bộ, trùng/lệch thứ tự message, eventual consistency. | Pipeline xử lý đơn, thông báo đa kênh, IoT ingestion. |
| **Lambda / Kappa** | Kết hợp xử lý lịch sử chính xác (Batch) & thời gian thực nhanh (Speed). | Lambda phải bảo trì 2 bộ code; Kappa đòi hỏi replay Kafka nặng. | Analytics doanh thu, phát hiện gian lận, clickstream/telemetry. |
| **LLM-based Agent** | Hiểu ngôn ngữ tự nhiên, linh hoạt kết hợp tri thức (RAG) + hành động (Tools). | Không xác định (ảo giác), rủi ro prompt injection, chi phí token & độ trễ. | Trợ lý hỗ trợ khách hàng, Copilot nội bộ, tự động hóa nghiên cứu. |

---

## 2. Bộ 8 câu hỏi tình huống thực tế ("Chọn kiến trúc nào & vì sao?")

### Tình huống 1: Sàn thương mại điện tử có 50 nhân sự IT, dịp Flash Sale lượng xem sản phẩm gấp 20 lần lượng thanh toán
- **Chọn:** **Microservices** + **Event-Driven** (bổ trợ **Micro-Frontends** nếu nhiều team FE).
- **Giải thích:** Tách `Product Service` (đọc cực lớn + Redis + HPA scale 20 pod) khỏi `Payment Service` (scale ít hơn, bảo mật cao); dùng **EDA** cho bước gửi email/cập nhật thống kê sau đặt hàng để không nghẽn luồng mua.
- **Tại sao không chọn Monolith thuần?** Khó scale riêng phần đọc sản phẩm, lỗi 1 module phụ có thể làm sập toàn trang checkout.

### Tình huống 2: Ví điện tử / Sổ cái kế toán yêu cầu *"kiểm toán từng đồng, giải trình được số dư tại 14:30 ngày 15/05/2025"*
- **Chọn:** **Event Sourcing + CQRS** (kết hợp `UNIQUE(agg_id, version)` OCC + snapshot).
- **Giải thích:** Đáp ứng trực tiếp yêu cầu audit bất biến & time-travel replay; sửa sai bằng *compensating event* chứ không xóa dữ liệu.
- **Tại sao không chọn CRUD ghi đè thuần?** Mất lịch sử biến động (hoặc phải tự chắp vá bảng audit log dễ lệch với bảng chính).

### Tình huống 3: Website tài liệu kỹ thuật & blog công ty, 99% lưu lượng là đọc, 50,000 lượt truy cập/ngày, ngân sách server thấp
- **Chọn:** **JAMstack** (Astro/Next.js SSG + Headless CMS + CDN + Serverless cho form liên hệ).
- **Giải thích:** Chi phí hosting gần như `0`, TTFB `< 100ms`, chịu tải tốt, SEO tối ưu, CMS sập web vẫn chạy.
- **Tại sao không chọn Microservices + K8s?** *Over-engineering* nghiêm trọng — tốn tiền vận hành cluster cho bài toán chỉ phục vụ HTML đọc tĩnh.

### Tình huống 4: Hệ thống phát hiện gian lận thẻ tín dụng vừa cần báo động trong `< 2s`, vừa cần báo cáo đối soát chính xác 100% cuối ngày
- **Chọn:** **Lambda Architecture** (hoặc **Kappa** nếu team thành thạo Flink + Kafka retention dài).
- **Giải thích:** Speed Layer (Flink + Redis) phát hiện mẫu bất thường `< 2s` để khóa giao dịch kịp; Batch Layer (Spark + Data Lake) đối soát chính xác cuối ngày và tự sửa các giao dịch đến trễ.

### Tình huống 5: Công ty có 4 team frontend khác nhau đang nâng cấp dần một trang quản trị Angular cũ sang React/Vue mà không được dừng dự án
- **Chọn:** **Micro-Frontends** (App Shell + Module Federation / Web Components).
- **Giải thích:** Cho phép **di trú từng màn hình (incremental migration)**, mỗi team giữ công nghệ và lịch release riêng mà người dùng vẫn thấy 1 portal thống nhất.

### Tình huống 6: Hệ thống nhập liệu đăng ký thi/đặt vé, giờ mở cổng có 10,000 người bấm cùng 1 giây, không cần gửi email xong mới báo thành công
- **Chọn:** **Event-Driven Architecture** (`Ingestion API` validate nhanh → Kafka/RabbitMQ buffer → trả `202 Accepted` → Worker xử lý tuần tự/song song).
- **Giải thích:** Broker làm bộ đệm chống sập DB (backpressure/load leveling), worker scale theo `consumer_lag` (KEDA).

### Tình huống 7: Doanh nghiệp muốn xây trợ lý nội bộ trả lời câu hỏi về 2,000 file PDF quy chế, đồng thời tra cứu được trạng thái ticket Jira/DB
- **Chọn:** **LLM-based Agent (RAG + Tool Calling / MCP + Guardrails + Langfuse)**.
- **Giải thích:** Hybrid search (BM25 + Vector) giúp bám sát PDF giảm ảo giác, Tool/MCP truy cập trạng thái ticket thời gian thực (dữ liệu động không nhét tĩnh vào prompt), Guardrails bảo vệ PII & chống indirect prompt injection.

### Tình huống 8: Có thể kết hợp nhiều kiến trúc trong 1 hệ thống thực tế không? Cho ví dụ!
- **CÓ — Thực tế sản xuất hầu hết là kiến trúc lai (Hybrid):**
  - *Frontend:* **JAMstack** cho trang chủ/marketing (SEO cực nhanh) + **Micro-Frontends** cho trang quản trị lớn.
  - *Backend:* **Microservices** giao tiếp bất đồng bộ theo **EDA (Kafka)**.
  - *Core Tài chính:* Bên trong `Wallet Service` dùng **Event Sourcing + CQRS**.
  - *Data Platform:* Đổ event từ Kafka sang **Lambda/Kappa Architecture** để phân tích doanh thu.
  - *CSKH:* Gắn thêm **LLM-based Agent** gọi MCP Tool vào các Microservices trên để hỗ trợ tự động!

---

## 3. Khung "Công thức 4 bước" trả lời bất kỳ câu hỏi mở rộng nào trong phòng thi

Khi giảng viên hỏi 1 câu lạ bạn chưa thuộc sẵn, hãy giữ bình tĩnh và trả lời theo đúng 4 gạch đầu dòng:
1. **Định nghĩa/Nhận diện vấn đề (WHAT):** *"Vấn đề giảng viên nêu chính là bài toán [Dual-Write / Poison Pill / Indirect Injection / ...]."*
2. **Trade-off / Nguyên nhân (WHY):** *"Nó xảy ra vì kiến trúc X đánh đổi Y để đạt Z."*
3. **Giải pháp chuẩn & ví dụ cụ thể (HOW):** *"Cách xử lý là mẫu/công cụ A (kể tên cụ thể: Outbox, DLQ, Upcasting, Watermark, Hybrid Search...)."*
4. **Liên hệ bài thực hành (EVIDENCE):** *"Trong demo/bài thực hành của em, điều này thể hiện ở..."*
