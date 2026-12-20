# Câu 15 — Event-Driven Architecture (EDA): Góc nhìn tiến trình cho chức năng nhập dữ liệu

> **Đề bài:** Vẽ sơ đồ góc nhìn tiến trình (process view) cho chức năng nhập dữ liệu vào hệ thống xây dựng theo kiến trúc Event-Driven trong bài thực hành. Giải thích các công cụ sử dụng và từng bước để kiểm tra tính hợp lệ của dữ liệu đầu vào và quá trình ghi dữ liệu vào hệ thống nếu đầu vào hợp lệ.

**Demo chạy được:** [event_driven_demo.py](../demos/event_driven_demo.py) (`python3 demos/event_driven_demo.py` — minh họa cả nhánh **hợp lệ → `order.created` → ghi kho idempotent** lẫn nhánh **không hợp lệ → `order.dlq`**).

---

## 1. Sơ đồ góc nhìn tiến trình (Process View) — Nhập đơn hàng & kiểm tra hợp lệ

> Theo rubric vấn đáp: thể hiện rõ **giá trị đầu vào cụ thể**, **biến đổi ở từng bước**, **giá trị đầu ra cụ thể**, và **công cụ cài đặt**.

```mermaid
sequenceDiagram
    autonumber
    actor User as Khách hàng / Nhân viên
    participant UI as Web UI (React Form + Zod)
    participant API as Order Ingestion API (FastAPI + Pydantic)
    participant SR as Schema Registry / JSON Schema
    participant KAFKA as Kafka Broker (order.created / order.dlq)
    participant INV as Inventory Consumer (Python + PG)
    participant BILL as Billing Consumer (Worker + PG)
    participant NOTI as Notification Consumer (Worker + SMTP)

    User->>UI: Nhập đơn hàng & bấm Gửi:<br/>ORD-1001, an@example.com, P001 x2 (1,200,000d)
    UI->>UI: Client-side validation (UX nhanh: bắt trống, format email)
    UI->>API: POST /api/orders (JSON payload + Content-Type)

    API->>API: Sinh trace_id="5796b91f2f27468d"<br/>Sinh event_id="EVT-89218316"
    API->>SR: Validate payload theo order_created.v1.json<br/>(kiểm tra kiểu, regex ORD-*, email, qty>0, price>=0)

    alt Đầu vào KHÔNG hợp lệ (VD: BAD-ID, sai-email, qty=-1)
        SR-->>API: Errors: [order_id sai prefix, email sai, qty <= 0]
        API->>KAFKA: Publish topic="order.dlq"<br/>{event_id, trace_id, errors, raw_payload}
        API-->>UI: 400 Bad Request {"errors":[...],"trace_id":"..."}
        UI-->>User: Hiển thị lỗi từng trường để sửa lại
    else Đầu vào HỢP LỆ (Happy Path)
        SR-->>API: Valid OK
        API->>API: Đóng gói Event Envelope (CloudEvents):<br/>{event_id, event_type:"OrderCreated", trace_id, data}
        API->>KAFKA: Publish topic="order.created" (key="ORD-1001", acks=all)
        KAFKA-->>API: Ack offset=0
        API-->>UI: 202 Accepted {"event_id":"EVT-89218316","offset":0}
        UI-->>User: Thông báo "Đã tiếp nhận đơn, đang xử lý..."

        par Xử lý bất đồng bộ song song (Eventual Consistency)
            KAFKA-->>INV: Deliver offset=0 (event_id="EVT-89218316")
            INV->>INV: BEGIN TX -> check processed_events (idempotent)<br/>Chưa xử lý -> UPDATE stock P001: 10->8<br/>INSERT processed_events -> COMMIT
        and
            KAFKA-->>BILL: Deliver offset=0
            BILL->>BILL: Tính total = 2 * 1,200,000 = 2,400,000 VND<br/>INSERT invoice (billing_db)
        and
            KAFKA-->>NOTI: Deliver offset=0
            NOTI->>NOTI: Xếp hàng gửi email tới an@example.com
        end
        INV-->>KAFKA: Commit consumer offset = 1
        BILL-->>KAFKA: Commit consumer offset = 1
        NOTI-->>KAFKA: Commit consumer offset = 1
    end
```

---

## 2. Công cụ sử dụng cho từng bước kiểm tra hợp lệ & ghi dữ liệu

| Giai đoạn | Công cụ / Thư viện đề xuất | Mục đích |
| :--- | :--- | :--- |
| **1. Client-side validation** | **Zod** / **Yup** / React Hook Form | Phản hồi lỗi ngay lập tức ở trình duyệt (giảm request rác). *(Không thay thế server validation).* |
| **2. Server-side & Schema validation** | **Pydantic** (FastAPI), **Bean Validation** (Spring), **JSON Schema / Avro** + **Schema Registry** | Kiểm tra nghiêm ngặt kiểu dữ liệu, miền giá trị, cấu trúc hợp đồng sự kiện (*single source of truth*). |
| **3. Publish an toàn** | **Kafka Producer (`acks=all`, `enable.idempotence=true`)** hoặc **Transactional Outbox** | Đảm bảo dữ liệu hợp lệ không bị mất trên đường truyền tới Broker. |
| **4. Xử lý dữ liệu sai** | **Dead Letter Queue (`order.dlq`)** | Cách ly payload lỗi để kiểm toán/cảnh báo, không làm nghẽn pipeline. |
| **5. Ghi dữ liệu bền vững & chống trùng** | **PostgreSQL** (`BEGIN/COMMIT` transaction + bảng `processed_events(event_id PK)`) | Ghi nghiệp vụ + ghi dấu đã xử lý **trong cùng 1 transaction** (chống trừ kho 2 lần khi broker gửi trùng *at-least-once*). |
| **6. Commit Offset thủ công** | **Kafka Consumer (`enable.auto.commit=False`)** | Chỉ commit offset **sau khi** ghi DB thành công; nếu crash giữa chừng sẽ retry lại an toàn. |

---

## 3. Giải thích chi tiết từng bước (Input hợp lệ vs không hợp lệ)

### A. Các bước kiểm tra tính hợp lệ dữ liệu đầu vào (3 lớp kiểm tra)
1. **Bước 1 — Kiểm tra cú pháp & xác thực tại biên (UI & API Gateway):** Xác nhận JSON parse được, kích thước payload trong giới hạn, JWT hợp lệ.
2. **Bước 2 — Kiểm tra cấu trúc & miền giá trị (Structural Validation):**
   - `order_id`: chuỗi bắt đầu bằng `"ORD-"` (VD: `"ORD-1001"` hợp lệ; `"BAD-ID"` lỗi).
   - `customer_email`: chuỗi chứa định dạng email hợp lệ (`"an@example.com"`).
   - `items`: mảng không rỗng; mỗi phần tử có `qty > 0` và `unit_price >= 0`.
3. **Bước 3 — Phân nhánh khi không hợp lệ:** Ghi structured log mức `ERROR` kèm `trace_id`, đẩy thông điệp lỗi vào **`order.dlq`** để team vận hành theo dõi, và trả về **`400 Bad Request`** với danh sách lỗi cụ thể cho client. *(Trong sản xuất, chỉ gửi DLQ khi dữ liệu đã vào topic hoặc cần audit tấn công/lỗi tích hợp).*

### B. Quá trình ghi dữ liệu vào hệ thống nếu đầu vào hợp lệ
1. **Bước 1 — Đóng gói Event Envelope:** Gắn `event_id` (UUID chống trùng), `event_type` (`"OrderCreated"`), `trace_id` (W3C trace propagation), `timestamp` (UTC), và `data` (payload gốc).
2. **Bước 2 — Ghi bền vững vào Event Broker:** Producer publish vào topic `order.created` với **partition key = `order_id`** (bảo đảm mọi sự kiện của cùng 1 đơn hàng giữ đúng thứ tự), chờ broker xác nhận `acks=all`, sau đó trả ngay **`202 Accepted`** cho người dùng.
3. **Bước 3 — Consumer kéo sự kiện & kiểm tra Idempotency:** Từng consumer group (`inventory`, `billing`, `notify`) đọc event, kiểm tra `event_id` đã tồn tại trong bảng `processed_events` chưa:
   - Nếu **đã tồn tại** → log `WARN Duplicate event ignored` và bỏ qua ngay.
   - Nếu **chưa tồn tại** → mở DB transaction (`BEGIN`).
4. **Bước 4 — Ghi nghiệp vụ & đánh dấu đã xử lý nguyên tử (Atomic Commit):**
   - `inventory-consumer`: cập nhật tồn kho (`P001: 10 → 8`) + `INSERT INTO processed_events(event_id)` + `COMMIT`.
   - `billing-consumer`: tính `total = 2 * 1,200,000 = 2,400,000 VND` + lưu hóa đơn.
   - `notification-consumer`: đẩy email vào hàng đợi SMTP.
5. **Bước 5 — Commit Offset sau khi ghi thành công:** Consumer commit offset để đánh dấu hoàn tất (đưa `consumer_lag` về `0`).

> **Bài học thực tế từ demo [event_driven_demo.py](../demos/event_driven_demo.py):** Khi sự kiện `EVT-89218316` bị gửi trùng lần 2 (mô phỏng *at-least-once delivery*):
> - `inventory-consumer` **có** kiểm tra `processed_events` → in `WARN: Duplicate event ignored (idempotent)` và giữ đúng tồn kho `P001 = 8`.
> - `billing-consumer` **không** kiểm tra idempotency → sinh 2 hóa đơn! **Do đó mọi consumer có ghi DB tài chính/kho đều bắt buộc phải cài đặt idempotency.**

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Process View (Input `ORD-1001, an@example.com, P001 x2`):** Client (Zod) → Order API (Pydantic/JSON Schema + sinh `event_id`, `trace_id`).
2. **Nhánh lỗi (`BAD-ID, qty=-1`):** Log `ERROR` → đẩy `order.dlq` → trả `400 Bad Request`.
3. **Nhánh hợp lệ:** Đóng gói Event → Kafka `order.created` (`key=order_id`, `acks=all`) → trả **`202 Accepted`** → 3 consumers xử lý song song: check `processed_events` (idempotent) → `BEGIN TX` ghi DB + `COMMIT` → **manual commit offset**.
4. **Công cụ:** Zod, Pydantic/JSON Schema/Schema Registry, Kafka (`acks=all`, `enable.auto.commit=False`), DLQ, PostgreSQL transaction.

## Checklist tài liệu in tham khảo (Câu 15)
- [ ] (Đề không bắt buộc bản in nhưng nên ôn kỹ) Output validation + DLQ + duplicate idempotency từ `python3 demos/event_driven_demo.py`.
