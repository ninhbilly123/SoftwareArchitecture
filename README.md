# Bộ Đáp Án Ôn Tập Vấn Đáp — Kiến Trúc Phần Mềm (20 Câu)

Bộ tài liệu được biên soạn chi tiết dựa trên [BoCauHoiOnTap.txt](./BoCauHoiOnTap.txt) và tiêu chí chấm thi trong [08. Final Exam Questions - Software Architecture.pdf](./08.%20Final%20Exam%20Questions%20-%20Software%20Architecture.pdf).  
**Mỗi câu hỏi nằm trong 1 file Markdown riêng biệt** (đầy đủ phân tích **WHAT / HOW / WHY / WHEN**, sơ đồ Mermaid, ví dụ thực tế, cây thư mục, giao diện minh họa, câu lệnh CLI, bản tóm tắt nhanh chép giấy A4 trong 10 phút, và checklist tài liệu in cần nộp kèm).

---

## Bài giảng lý thuyết tổng hợp từ 5 Slide (`Review/`)

Xem mục lục đầy đủ tại [Review/README.md](./Review/README.md):
1. [Bài 01 — Giới thiệu về Kiến trúc phần mềm](./Review/Bai01_GioiThieuKienTrucPhanMem.md) *(Slide 01)*
2. [Bài 02 — Đặc tính chất lượng & Chiến thuật kiến trúc (Quality Attributes & Tactics)](./Review/Bai02_DacTinhChatLuong_QualityAttributes.md) *(Slide 02)*
3. [Bài 03 — Tài liệu hóa Kiến trúc (UML, 4+1, C4, Module/C&C/Allocation Views)](./Review/Bai03_TaiLieuHoaKienTruc_DocumentingArchitectures.md) *(Slide 03)*
4. [Bài 04 — Các Phong cách Kiến trúc (10 Architectural Styles)](./Review/Bai04_CacPhongCachKienTruc_ArchitecturalStyles.md) *(Slide 04)*
5. [Bài 05 — Phương pháp Thiết kế Kiến trúc (ADD, Viewpoints & Perspectives, RUP, MDA)](./Review/Bai05_PhuongPhapThietKeKienTruc_DesignMethods.md) *(Slide 05)*

---

## Mục lục 20 câu hỏi

### Nhóm 1 — Microservices (ShopMini)
1. [Câu 1 — Đặc tính chất lượng, kiểm thử & góc nhìn triển khai](./answers/Cau01_Microservices_ChatLuong_TrienKhai.md)
2. [Câu 2 — Góc nhìn logic, giao tiếp liên dịch vụ & góc nhìn tiến trình](./answers/Cau02_Microservices_Logic_GiaoTiep_Process.md)
3. [Câu 3 — Góc nhìn bảo mật & góc nhìn mở rộng](./answers/Cau03_Microservices_BaoMat_MoRong.md)
4. [Câu 4 — Góc nhìn giám sát (Observability: Logging, Tracing, Metrics)](./answers/Cau04_Microservices_GiamSat_Observability.md)
5. [Câu 5 — Góc nhìn phát triển, lưu trữ & ví dụ thêm/sửa thành phần](./answers/Cau05_Microservices_PhatTrien_LuuTru_ThemSua.md)

### Nhóm 2 — Micro-Frontends (ShopMini Portal)
6. [Câu 6 — Đặc tính chất lượng, góc nhìn logic, kết hợp & giao tiếp giao diện](./answers/Cau06_MicroFrontends_ChatLuong_Logic_KetHop.md)
7. [Câu 7 — Góc nhìn triển khai](./answers/Cau07_MicroFrontends_TrienKhai.md)

### Nhóm 3 — JAMstack (TechBlog)
8. [Câu 8 — Đặc tính chất lượng, kiểm thử & góc nhìn logic](./answers/Cau08_JAMstack_ChatLuong_Logic.md)

### Nhóm 4 — Event Sourcing & CQRS (LedgerBank)
9. [Câu 9 — Đặc tính chất lượng, kiểm thử & góc nhìn logic](./answers/Cau09_EventSourcing_ChatLuong_Logic.md)
10. [Câu 10 — Góc nhìn triển khai](./answers/Cau10_EventSourcing_TrienKhai.md)
11. [Câu 11 — Góc nhìn tiến trình cho chức năng xuất danh sách](./answers/Cau11_EventSourcing_Process_XuatDanhSach.md)
12. [Câu 12 — Sơ đồ lưu trữ, luồng dữ liệu & tái tạo trạng thái](./answers/Cau12_EventSourcing_LuuTru_TaiTaoTrangThai.md)

### Nhóm 5 — Event-Driven Architecture (Order Event Pipeline)
13. [Câu 13 — Đặc tính chất lượng, kiểm thử & góc nhìn logic](./answers/Cau13_EventDriven_ChatLuong_Logic.md)
14. [Câu 14 — Góc nhìn triển khai](./answers/Cau14_EventDriven_TrienKhai.md)
15. [Câu 15 — Góc nhìn tiến trình cho chức năng nhập dữ liệu & kiểm tra hợp lệ](./answers/Cau15_EventDriven_Process_NhapDuLieu.md)
16. [Câu 16 — Góc nhìn giám sát (Observability: Logging, Tracing, Monitoring)](./answers/Cau16_EventDriven_GiamSat_Observability.md)

### Nhóm 6 — Lambda / Kappa Architecture (E-Commerce Analytics)
17. [Câu 17 — Đặc tính chất lượng, kiểm thử & góc nhìn logic](./answers/Cau17_LambdaKappa_ChatLuong_Logic.md)
18. [Câu 18 — Góc nhìn tiến trình xuất báo cáo thống kê](./answers/Cau18_LambdaKappa_Process_BaoCaoThongKe.md)

### Nhóm 7 — LLM-based Agent Architecture (ArchBot)
19. [Câu 19 — Đặc tính chất lượng, kiểm thử & góc nhìn logic](./answers/Cau19_LLM_Agent_ChatLuong_Logic.md)
20. [Câu 20 — Góc nhìn triển khai](./answers/Cau20_LLM_Agent_TrienKhai.md)

---

## Bộ câu hỏi mở rộng vấn đáp (câu hỏi xoáy & tình huống điểm 9–10)

Nằm tách biệt trong thư mục `extended_questions/`, giúp ôn luyện 5–10 phút phản biện trực tiếp với giảng viên:
1. [Phần 1 — Microservices (Saga, Dual-Write/Outbox, Circuit Breaker, Cache, Mesh, Expand-Contract)](./extended_questions/01_MoRong_Microservices.md)
2. [Phần 2 — Micro-Frontends (Version mismatch, Error Boundary, CSS Isolation, Auth HttpOnly, LCP/SEO, Import Maps)](./extended_questions/02_MoRong_MicroFrontends.md)
3. [Phần 3 — JAMstack (SSG/ISR/SSR/CSR, 100k trang, Cold Start, Preview Mode, Atomic Deploy, Denial of Wallet)](./extended_questions/03_MoRong_JAMstack.md)
4. [Phần 4 — Event Sourcing & CQRS (Upcasting, Compensating Event, GDPR Crypto-Shredding, Replay side-effect, Read Your Own Writes)](./extended_questions/04_MoRong_EventSourcing.md)
5. [Phần 5 — Event-Driven (At-least-once/EOS, Partition ordering, Poison Pill, Kafka vs RabbitMQ, Rebalance, Span Link)](./extended_questions/05_MoRong_EventDriven.md)
6. [Phần 6 — Lambda & Kappa (Event Time vs Processing Time, Windowing, Watermark, Beam/Lakehouse, Data Skew, Parquet)](./extended_questions/06_MoRong_Lambda_Kappa.md)
7. [Phần 7 — LLM-based Agent (Indirect Prompt Injection, Hybrid Search/Rerank, ReAct vs Multi-Agent, LLM-as-a-Judge, MCP, Semantic Cache)](./extended_questions/07_MoRong_LLM_Agent.md)
8. [Phần 8 — Bảng so sánh tổng hợp & 8 tình huống thực tế chọn kiến trúc](./extended_questions/08_MoRong_SoSanh_TinhHuong_TongHop.md)

---

## Các demo chạy được ngay (không cần cài thư viện ngoài)

| Kiến trúc | File Demo | Lệnh chạy | Nội dung minh họa |
| :--- | :--- | :--- | :--- |
| **Microservices** | [microservices_demo.py](./demos/microservices_demo.py) | `python3 demos/microservices_demo.py` | API Gateway, JWT `401`, Cache HIT/MISS, Circuit Breaker, Saga hoàn kho, JSON log + `trace_id`, Prometheus `/metrics`. |
| **Micro-Frontends** | [micro_frontends_demo.html](./demos/micro_frontends_demo.html) | Mở trực tiếp trên trình duyệt | App Shell + 3 Web Components cô lập CSS (Shadow DOM) giao tiếp qua `CustomEvent` + Event Bus log. |
| **JAMstack** | [jamstack_build_demo.py](./demos/jamstack_build_demo.py) | `python3 demos/jamstack_build_demo.py` | Build HTML tĩnh + `search-index.json` + mô phỏng Serverless Function `POST /api/comments`. |
| **Event Sourcing** | [event_sourcing_demo.py](./demos/event_sourcing_demo.py) | `python3 demos/event_sourcing_demo.py` | Append-only Event Store JSONL, OCC, Snapshot `v3`, Time-Travel `v2`, CQRS Read Model & Rebuild. |
| **Event-Driven** | [event_driven_demo.py](./demos/event_driven_demo.py) | `python3 demos/event_driven_demo.py` | Validation đầu vào, `order.dlq`, Pub/Sub 3 consumer groups, Idempotency check, `trace_id` & lag. |
| **Lambda** | [lambda_architecture_demo.py](./demos/lambda_architecture_demo.py) | `python3 demos/lambda_architecture_demo.py` | Batch Layer + Speed Layer + loại trùng `cutoff_ts` (`E04`) + Serving Layer merge báo cáo. |
| **LLM Agent** | [llm_agent_demo.py](./demos/llm_agent_demo.py) | `python3 demos/llm_agent_demo.py` | Vòng lặp ReAct, Input Guardrail (chặn prompt injection + mask PII), RAG cosine search, Tool Calling, Trace. |

---

## Nhắc nhanh quy chế & mẹo đạt điểm cao khi thi vấn đáp
- **Thời gian:** 10 phút viết tay trên giấy A4 (**không** xem tài liệu/bản in) → 2 phút chọn bản in liên quan để nộp kèm → 5–10 phút trả lời vấn đáp.
- **Khung trả lời giảng viên mong đợi:**
  - *Khái niệm / phương pháp:* **WHAT / HOW / WHY / WHEN**.
  - *Góc nhìn logic:* Trách nhiệm, quan hệ, công nghệ/ngôn ngữ.
  - *Góc nhìn triển khai:* Node phần cứng/phần mềm, artifact/module, giao thức.
  - *Góc nhìn tiến trình:* Đầu vào cụ thể, biến đổi, đầu ra cụ thể, công nghệ.
- **Đừng quên bản in nộp kèm:** Đánh số câu (`Câu 1`, `Câu 2`, ...) lên góc từng tờ in từ trước để lấy nhanh trong 2 phút; thiếu bản in bắt buộc sẽ bị khống chế tối đa **8 điểm**.
- **Lưu ý thực hành:** Các ví dụ trong bộ đáp án này dùng stack phổ biến chuẩn công nghiệp — khi vào phòng thi hãy đối chiếu và ưu tiên kể đúng tên công cụ, thư mục, giao diện, kết quả bạn đã trực tiếp chạy trong bài thực hành nhóm của mình.
