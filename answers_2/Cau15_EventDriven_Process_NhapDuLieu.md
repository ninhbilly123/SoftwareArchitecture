# Câu 15 — Event-Driven Architecture (EDA): Góc nhìn tiến trình cho chức năng nhập dữ liệu *(Bản bám sát 5 Slide)*

> **Đề bài:** Vẽ sơ đồ góc nhìn tiến trình (process view) cho chức năng nhập dữ liệu vào hệ thống xây dựng theo kiến trúc Event-Driven trong bài thực hành. Giải thích các công cụ sử dụng và từng bước để kiểm tra tính hợp lệ của dữ liệu đầu vào và quá trình ghi dữ liệu vào hệ thống nếu đầu vào hợp lệ.

**Định vị lý thuyết theo 5 Slide:**
- **Góc nhìn (Slide 01, 03, 05):** *Process View* (4+1 Kruchten) / *Concurrency Viewpoint* (Rozanski & Woods — mô tả các tiến trình thực thi song song, đồng bộ *offset/ACK*, toàn vẹn dữ liệu *idempotency* và xử lý lỗi *DLQ*) / *UML Sequence Diagram*.
- **Tactics áp dụng (Slide 02, 05):** *Security — Verify Message Integrity* (3 lớp kiểm tra hợp lệ), *Availability — Prevent Faults* (DB Transaction + Idempotency + Manual Offset Commit), *Convert NFRs to functionality* (thêm Schema Validator & DLQ).
- **Demo chạy được:** [event_driven_demo.py](../demos/event_driven_demo.py).

---

## 1. Sơ đồ góc nhìn tiến trình (Process View / Concurrency Viewpoint) — Nhập đơn hàng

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
    UI->>UI: Lớp 1: Client-side validation (UX nhanh: trống, format email)
    UI->>API: POST /api/orders (JSON payload)

    API->>API: Sinh trace_id="5796b91f2f27468d", event_id="EVT-89218316"
    API->>SR: Lớp 2: Validate theo order_created.v1.json<br/>(order_id prefix ORD-, email hợp lệ, qty>0, unit_price>=0)

    alt Đầu vào KHÔNG hợp lệ (VD: BAD-ID, sai-email, qty=-1)
        SR-->>API: Errors: [order_id sai prefix, email sai, qty <= 0]
        API->>KAFKA: Publish topic="order.dlq"<br/>{event_id, trace_id, errors, raw_payload}
        API-->>UI: 400 Bad Request {"errors":[...],"trace_id":"..."}
        UI-->>User: Hiển thị chi tiết lỗi từng trường
    else Đầu vào HỢP LỆ (Happy Path)
        SR-->>API: Valid OK
        API->>API: Đóng gói CloudEvents Envelope:<br/>{event_id, event_type:"OrderCreated", trace_id, data}
        API->>KAFKA: Publish topic="order.created" (key="ORD-1001", acks=all)
        KAFKA-->>API: Ack offset=0
        API-->>UI: 202 Accepted {"event_id":"EVT-89218316","offset":0}
        UI-->>User: Thông báo "Đã tiếp nhận đơn, đang xử lý..."

        par Thực thi song song đa tiến trình (Concurrency / Implicit Invocation)
            KAFKA-->>INV: Deliver offset=0 (event_id="EVT-89218316")
            INV->>INV: BEGIN TX -> check processed_events (idempotent)<br/>Chưa có -> UPDATE stock P001: 10->8<br/>INSERT processed_events -> COMMIT
        and
            KAFKA-->>BILL: Deliver offset=0
            BILL->>BILL: Tính total = 2 * 1,200,000 = 2,400,000 VND<br/>INSERT invoice (billing_db)
        and
            KAFKA-->>NOTI: Deliver offset=0
            NOTI->>NOTI: Xếp hàng gửi email tới an@example.com
        end
        INV-->>KAFKA: Manual Commit offset = 1
        BILL-->>KAFKA: Manual Commit offset = 1
        NOTI-->>KAFKA: Manual Commit offset = 1
    end
```

---

## 2. Công cụ sử dụng cho từng bước kiểm tra hợp lệ & ghi dữ liệu

| Giai đoạn | Công cụ / Thư viện | Vai trò & Lý do (Rationale) |
| :--- | :--- | :--- |
| **1. Client-side Validation** | **Zod / Yup** + React Hook Form | Phản hồi UX ngay ở trình duyệt, giảm request lỗi tới server *(không thay thế server validation)*. |
| **2. Server & Schema Validation** | **Pydantic** (FastAPI) / Bean Validation + **JSON Schema / Schema Registry** | Bảo vệ *Integrity* — kiểm tra nghiêm ngặt kiểu, định dạng, miền giá trị trước khi vào Broker. |
| **3. Publish bền vững** | **Kafka Producer (`acks=all`, `enable.idempotence=true`)** + Partition Key `order_id` | Bảo đảm không mất sự kiện và giữ đúng thứ tự FIFO trong phạm vi cùng 1 đơn hàng. |
| **4. Cách ly dữ liệu lỗi** | **Dead Letter Queue (`order.dlq`)** | Chống *poison pill* làm nghẽn pipeline, giữ bằng chứng audit/debug. |
| **5. Ghi DB nguyên tử & Idempotent** | **PostgreSQL Transaction** (`BEGIN/COMMIT`) + bảng `processed_events(event_id PK)` | Chống trừ kho 2 lần khi broker giao trùng (*at-least-once delivery*). |
| **6. Commit Offset thủ công** | **Kafka Consumer (`enable.auto.commit=False`)** | Chỉ commit offset **sau khi** ghi DB `COMMIT` thành công; nếu crash sẽ đọc lại an toàn. |

---

## 3. Chi tiết từng bước kiểm tra hợp lệ & quá trình ghi dữ liệu

### A. Kiểm tra tính hợp lệ đầu vào (Validation)
1. **Bước 1 — Kiểm tra biên (UI & Gateway):** Kiểm tra cú pháp JSON, giới hạn kích thước payload, JWT.
2. **Bước 2 — Kiểm tra Schema & Luật dữ liệu (Pydantic / JSON Schema):**
   - `order_id`: chuỗi bắt đầu bằng `"ORD-"` (`"ORD-1001"` hợp lệ; `"BAD-ID"` lỗi).
   - `customer_email`: đúng chuẩn email (`"an@example.com"`).
   - `items`: mảng khác rỗng; từng phần tử có `qty > 0` và `unit_price >= 0`.
3. **Bước 3 — Xử lý đầu vào sai:** Log JSON mức `ERROR` kèm `trace_id`, đẩy vào `order.dlq` để giám sát/audit, và trả **`400 Bad Request`** cho client.

### B. Quá trình ghi dữ liệu vào hệ thống khi đầu vào hợp lệ
1. **Bước 1 — Đóng gói Event Envelope:** Gắn `event_id` (UUID), `event_type` (`"OrderCreated"`), `trace_id`, `timestamp` (UTC) và `data`.
2. **Bước 2 — Publish vào Broker (`order.created`):** Dùng partition key = `order_id`, chờ `acks=all`, trả ngay **`202 Accepted`** cho client.
3. **Bước 3 — Consumers nhận sự kiện & Kiểm tra Idempotency:** Kiểm tra `event_id` trong `processed_events`: nếu đã có → log `WARN Duplicate event ignored` và bỏ qua; nếu chưa → mở transaction DB.
4. **Bước 4 — Ghi nghiệp vụ nguyên tử (`ACID` local transaction):**
   - `inventory-consumer`: trừ kho (`P001: 10 → 8`) + `INSERT processed_events` + `COMMIT`.
   - `billing-consumer`: tính `2,400,000 VND` + lưu hóa đơn.
   - `notification-consumer`: gửi email xác nhận.
5. **Bước 5 — Manual Commit Offset:** Xác nhận hoàn tất với Kafka (`consumer_lag` giảm về `0`).

> **Minh chứng thực tế từ `python3 demos/event_driven_demo.py`:** Khi gửi trùng `EVT-89218316` (mô phỏng *at-least-once*), `inventory-consumer` (có idempotency) chặn thành công và giữ đúng tồn kho `P001 = 8`, trong khi `billing-consumer` (chưa cài idempotency) phát sinh 2 hóa đơn → khẳng định **idempotency là bắt buộc** cho mọi consumer ghi DB tài chính/kho.

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Định vị (Slide 01, 02, 05):** *Process View / Concurrency Viewpoint* (UML Sequence) — kết hợp *Verify Integrity* (3 lớp validation), *ACID + Idempotency* và *Concurrency*.
2. **Luồng cụ thể (`ORD-1001, an@example.com, P001 x2`):** Client (Zod) → Order API (Pydantic/Schema Registry + `event_id`, `trace_id`).
   - *Sai (`BAD-ID, qty=-1`):* Log `ERROR` → `order.dlq` → trả `400 Bad Request`.
   - *Đúng:* Publish Kafka `order.created` (`key=order_id`, `acks=all`) → trả **`202 Accepted`** → 3 Consumers chạy song song: check `processed_events` → `BEGIN TX` ghi DB + `COMMIT` → **manual commit offset**.
3. **Công cụ:** Zod, Pydantic/JSON Schema/Schema Registry, Kafka (`acks=all`, `auto.commit=False`), DLQ, PostgreSQL.
