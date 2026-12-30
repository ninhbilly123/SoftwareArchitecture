# Tài Liệu Kỹ Thuật & Ôn Thi Vấn Đáp — ShopMini Microservices (`demos/Microservices/docs/`)

Bộ tài liệu này giải thích trọn vẹn kiến trúc, toàn bộ công nghệ/thư viện sử dụng, ý nghĩa kiến trúc đằng sau từng lựa chọn, hướng dẫn dùng chính app demo này để trả lời **Câu 1–5**, và giải thích chi tiết **từng file mã nguồn** trong dự án `demos/Microservices/`.

## Mục lục tài liệu

| Tài liệu | Nội dung chính |
| :--- | :--- |
| **[01 — Kiến trúc tổng thể, Tech Stack & Ý nghĩa](./01_KienTruc_Va_TechStack.md)** | Sơ đồ kiến trúc (Logical, Deployment, Observability), bảng giải thích 100% thư viện/công cụ chuẩn công nghiệp đã dùng và **Design Rationale (tại sao chọn, thay thế gì, đạt đặc tính chất lượng nào)**. |
| **[02 — Hướng dẫn trả lời Câu 1 đến Câu 5](./02_HuongDan_TraLoi_Cau1_Den_Cau5.md)** | Bản đồ ánh xạ từng ý hỏi trong đề thi → tính năng thật trong ShopMini → câu lệnh chạy thực tế → giao diện cần chụp ảnh in nộp kèm → gợi ý lời thoại trả lời vấn đáp bám sát 5 Slide lý thuyết. |
| **[03 — Giải thích chi tiết từng file code](./03_GiaiThich_TungFileCode.md)** | Đi từng thư mục và **từng file** (`docker-compose.yml`, `nginx.conf`, `init-*-db.sql`, `shared/`, 7 Express services, `frontend/`, `infra/`, `contracts/`, `k8s/`, `scripts/`): vai trò, cơ chế cốt lõi, hàm quan trọng và câu hỏi thi liên quan. |

## Chạy nhanh ứng dụng để vừa đọc docs vừa trải nghiệm
```bash
cd demos/Microservices
cp .env.example .env
docker compose up -d --build
# Mở Web UI: http://localhost:8080
# Mở Grafana: http://localhost:3000/d/shopmini-overview
# Mở Jaeger : http://localhost:16686
```
