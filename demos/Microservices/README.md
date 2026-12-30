# ShopMini Microservices — App Demo Hoàn Chỉnh (Node.js 20 + Express + Docker Compose)

Ứng dụng demo thực tế bằng **100% thư viện chuẩn công nghiệp** để trình bày, chụp ảnh giao diện, in câu lệnh và chứng minh trực tiếp cho **Câu 1–5** của môn Kiến trúc phần mềm.

## 1. Khởi chạy nhanh (Deployment — Câu 1)

```bash
cd demos/Microservices
cp .env.example .env
# (Tùy chọn) Mở file .env và điền SMTP_USER + SMTP_PASS (Gmail App Password) để gửi email thật!
docker compose up -d --build
docker compose ps
```

### Các giao diện trực quan sau khi chạy
| Giao diện | URL | Dùng cho câu thi |
| :--- | :--- | :--- |
| **ShopMini Web UI** | `http://localhost:8080` | Câu 1, 2, 3, 5 |
| **Grafana Dashboard (tự dựng sẵn)** | `http://localhost:3000/d/shopmini-overview` | Câu 4 |
| **Jaeger Tracing UI (Waterfall)** | `http://localhost:16686` | Câu 4 |
| **Prometheus Metrics** | `http://localhost:9090` | Câu 1, 4 |
| **RabbitMQ Management** | `http://localhost:15672` (`shopmini` / `shopmini`) | Câu 2 |
| **Mailpit Webmail (nếu chưa cấu hình Gmail)** | `http://localhost:8025` | Câu 2 |

**Tài khoản có sẵn:**
- `student01@fit.hcmus.edu.vn` / `123456` (`CUSTOMER`)
- `admin@shopmini.local` / `admin123` (`ADMIN`)

---

## 2. Cấu hình gửi Gmail thật (Nodemailer + App Password)

1. Bật xác minh 2 bước (2-Step Verification) trên tài khoản Google của bạn và tạo **App Password** (16 ký tự).
2. Điền vào `demos/Microservices/.env`:
   ```env
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=your_email@gmail.com
   SMTP_PASS=xxxx xxxx xxxx xxxx
   SMTP_FROM=ShopMini <your_email@gmail.com>
   ```
3. Khởi động lại riêng `notification-service`:
   ```bash
   docker compose up -d --force-recreate notification-service
   ```
4. Đăng ký/đăng nhập bằng địa chỉ email thật của bạn ở **Tab 3 (Web UI)** rồi đặt hàng ở **Tab 1** → email xác nhận đơn hàng sẽ gửi thẳng tới hộp thư Gmail của bạn!

---

## 3. Chạy 5 kịch bản kiểm chứng ứng với 5 câu hỏi thi

```bash
# Câu 1: Kiểm tra Security (401/403/429), Performance (RPS/p95), Fault Tolerance (Opossum CB + Saga)
node scripts/01_test_quality.mjs

# Câu 1 (bổ sung chuẩn công nghiệp): k6 (200 VU) + docker stop payment-service + Trivy scan image
bash scripts/01b_run_k6_trivy_chaos.sh

# Câu 2: Use case Đặt hàng (Sync REST Product/Payment + Async RabbitMQ -> Notification Email)
bash scripts/02_test_usecase_order.sh

# Câu 3: Scale product-service lên 3 replicas (Round-Robin) + Test Bảo mật
bash scripts/03_test_scale_and_security.sh

# Câu 4: Xem Structured JSON Logs theo trace_id, Prometheus /metrics & Jaeger API
bash scripts/04_inspect_observability.sh

# Câu 5: Chạy node --test, thêm thành phần mới coupon-service (--profile coupon) & đặt hàng với GIAM10
bash scripts/05_test_add_and_modify.sh
```

## 4. Dọn dẹp sau khi demo
```bash
docker compose --profile coupon down -v
```
