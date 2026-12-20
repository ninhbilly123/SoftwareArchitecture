# Câu Hỏi Mở Rộng — Phần 4: Event Sourcing & CQRS (Mở rộng Câu 9–12)

> Các câu hỏi "tử huyệt" trong phỏng vấn & thi vấn đáp về Event Sourcing: đổi schema event cũ, xóa dữ liệu theo GDPR, sửa lỗi dữ liệu, replay gửi trùng email, và nhất quán đọc ngay sau khi ghi.

---

### 1. Event đã lưu là "bất biến", vậy nếu 1 năm sau cấu trúc event thay đổi (VD: `MoneyDeposited` thêm trường `currency` mặc định `"VND"`) thì replay event cũ thế nào?
- **Nguyên tắc:** **KHÔNG sửa trực tiếp dữ liệu sự kiện cũ** trong Event Store.
- **Giải pháp — Upcasting (Bộ chuyển đổi phiên bản sự kiện):**
  - Gắn `schema_version` cho mỗi event (`v1`, `v2`).
  - Khi đọc event `v1` từ Event Store lên để replay, chạy qua một hàm **Upcaster** chuyển đổi ngay trong RAM sang định dạng `v2`:
    ```python
    def upcast_v1_to_v2(event):
        if event["event_type"] == "MoneyDeposited" and event["schema_version"] == 1:
            event["payload"].setdefault("currency", "VND")
            event["schema_version"] = 2
        return event
    ```
- *Chốt:* Event Store giữ sự thật lịch sử nguyên gốc; code đọc chịu trách nhiệm nâng cấp (upcast) khi tiêu thụ.

---

### 2. Nếu lỡ ghi nhầm một sự kiện (VD: nạp nhầm `5,000,000` thay vì `500,000`), ta có được `DELETE` hay `UPDATE` dòng event đó không?
- **KHÔNG!** Sửa/xóa sẽ phá vỡ tính kiểm toán (auditability) và làm sai lệch mọi projection/snapshot đã chạy.
- **Cách xử lý đúng chuẩn kế toán:** Ghi thêm một **Compensating Event (Sự kiện bù trừ)** mới (VD: `DepositReversed` `-4,500,000` kèm `reason`, `ref_event_id`, `approved_by`). Số dư cuối cùng chính xác (`500,000`) và **lịch sử sai sót + sửa sai đều được minh bạch**.

---

### 3. Quy định bảo vệ dữ liệu cá nhân (GDPR — "Right to be Forgotten") yêu cầu xóa thông tin người dùng, nhưng Event Sourcing lại cấm xóa! Giải quyết ra sao?
- **Giải pháp kinh điển — Crypto-Shredding (Hủy khóa mã hóa):**
  1. Dữ liệu PII nhạy cảm (tên, email, SĐT, địa chỉ) trong payload event được mã hóa bằng **khóa riêng của từng user** (`key_user_123`) lưu trong Key Management Service / Vault (bảng riêng).
  2. Khi user yêu cầu xóa dữ liệu → chỉ cần **xóa `key_user_123`**.
  3. Sự kiện trong Event Store vẫn giữ nguyên chuỗi bất biến (không vỡ tổng tiền hay hash chain), nhưng **phần PII không ai giải mã được nữa** (coi như đã xóa vĩnh viễn!).

---

### 4. Khi xóa Read Model và `replay` lại 100,000 sự kiện từ đầu để sửa bug báo cáo, điều gì xảy ra nếu Projection lỡ gọi `send_email()`?
- **Thảm họa:** Gửi lại 100,000 email cũ cho khách hàng!
- **Nguyên tắc bắt buộc:** Hàm Projection / Replay phải **thuần khiết (pure / không có side-effect ra bên ngoài)** — chỉ được ghi vào Read Model DB đang xây dựng. Các tác vụ gửi email/SMS/charge tiền phải tách riêng thành **Process Manager / Live-only Subscriber** (chỉ xử lý sự kiện *mới phát sinh*, bỏ qua khi cờ `is_replaying = true`).

---

### 5. Event Sourcing có phải lúc nào cũng phải đi kèm CQRS không?
- **Về lý thuyết:** Không bắt buộc (với hệ thống nhỏ chỉ truy vấn theo ID từng Aggregate thì replay từ Snapshot là đủ).
- **Về thực tế:** Gần như **luôn đi kèm CQRS** vì Event Store tối ưu cho ghi/đọc theo `aggregate_id`, còn các câu hỏi kiểu *"Liệt kê tất cả tài khoản đang FROZEN có số dư > 1 triệu"* (như Câu 11) không thể query nhanh trực tiếp trên JSON payload append-only được nếu thiếu Read Model!

---

### 6. Xử lý trải nghiệm "Read Your Own Writes" khi người dùng vừa nạp tiền xong, chuyển ngay sang trang Danh sách nhưng Projection chưa kịp cập nhật?
- Vì Read Side là **eventually consistent**, có 3 cách giải quyết thực tế:
  1. **Trả kèm phiên bản mới (`version = 4`)** từ Command API; trang Danh sách (hoặc client) truyền `?min_version=4` hoặc poll ngắn (50–200ms) cho đến khi `read_model.version >= 4`.
  2. **Optimistic UI update:** Trình duyệt tự cộng tạm số dư hiển thị ngay khi Command trả `201`, sau đó đồng bộ ngầm với Read Model.
  3. **Synchronous Projection (khi traffic ghi thấp):** Cập nhật Read Model trong cùng transaction với bảng `events` (đánh đổi coupling nhẹ để lấy *strong consistency*).

---

### 7. Nên chọn tần suất tạo Snapshot (`N`) bao nhiêu là hợp lý?
- `N` quá nhỏ (VD: mỗi event đều chụp snapshot) → **tốn gấp đôi I/O ghi và dung lượng lưu trữ**, vô ích.
- `N` quá lớn (VD: `N = 50,000`) → khi load Aggregate bị chậm vì phải replay quá nhiều event.
- **Thực tế:** Chỉ chụp snapshot cho Aggregate có vòng đời dài nhiều event (thường mỗi `N = 50–200` event, hoặc khi thời gian rehydrate vượt ngưỡng `> 50ms`). Và nhớ **gắn `snapshot_schema_version`** để nếu đổi cấu trúc Aggregate thì tự bỏ qua snapshot cũ và replay lại từ events gốc!

---

### 8. Tại sao phải dùng Optimistic Concurrency Control (`expected_version`) thay vì `SELECT ... FOR UPDATE`?
- **Pessimistic Lock (`FOR UPDATE`):** Giữ khóa DB trong suốt lúc xử lý logic → dễ gây contention/deadlock và chậm ở tải cao.
- **OCC (`UNIQUE(aggregate_id, version)`):** Không giữ khóa chờ lâu; 2 người cùng đọc `v3` và ghi `v4` thì người đến sau bị chặn ngay bởi constraint DB (`409 Conflict`), sau đó có thể rehydrate `v4` mới và kiểm tra lại luật nghiệp vụ (VD: còn đủ số dư không?) rồi retry.
