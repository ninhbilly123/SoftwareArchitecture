# Bộ Đáp Án Ôn Tập Vấn Đáp — Phiên Bản 2 (`answers_2/` — Bám Sát 100% 5 Slide Lý Thuyết)

Thư mục `answers_2/` là phiên bản nâng cấp của `answers/` (giữ nguyên `answers/` gốc không thay đổi), kết hợp đầy đủ **chiều sâu thực hành + demo** với **toàn bộ hệ thống lý thuyết & thuật ngữ trong 5 Slide bài giảng** (`Slide/01`–`05` / `Review/Bai01`–`05`):

- **Slide 01:** `{Elements, Form, Rationale}` (*Design Rationale*), *4+1 View Model (Kruchten)*, *Clean / Screaming Architecture*.
- **Slide 02:** **Quality Attribute Scenario 6 phần** (*Stimulus Source, Stimulus, Environment, Artifact, Response, Response Measure*), **Architectural Tactics** (*Detect/Recover/Prevent Faults, Control Resource Demand, Manage Resources, Detect/Resist/React Attacks, Reduce Size/Coupling, Increase Cohesion, Defer Binding...*), công thức **$\text{Availability} = \frac{\text{MTBF}}{\text{MTBF}+\text{MTTR}}$**, bộ **CIA + AuthN/AuthZ/Nonrepudiation**, chuẩn **ISO/IEC 25010**, và đủ công cụ đo kiểm (*UptimeRobot, Pingdom, JMeter, Locust, Acunetix, OWASP ZAP*).
- **Slide 03:** Phân loại rõ từng sơ đồ theo **Views & Beyond** (*Module View*, *Component-and-Connector View* với *Ports/Roles/Attachment*, *Allocation View*), **C4 Model**, **UML**, và 3 mức **Conceptual → Logical → Physical Data Model**.
- **Slide 04:** Liên hệ ngược về **10 Architectural Styles nền tảng** (*Layered, Tiered, Load-Balanced/Failover Cluster, Event-Based/Implicit Invocation, Pipes & Filters, Repository/Data Lake, Interpreter, Monolith vs. Microservices*).
- **Slide 05:** Ánh xạ chính xác **7 Viewpoints & 4 Core Perspectives (Rozanski & Woods)**, **ADD**, và kỹ thuật **Convert NFRs to functionality** / **Distribute requirements**.

---

## Mục lục 20 câu (`answers_2/`)

### Nhóm 1 — Microservices (ShopMini)
1. [Câu 1 — Đặc tính chất lượng, Tactics, Kiểm thử & Deployment Viewpoint](./Cau01_Microservices_ChatLuong_TrienKhai.md)
2. [Câu 2 — Functional Viewpoint (C&C), Giao tiếp liên dịch vụ & Concurrency/Process View](./Cau02_Microservices_Logic_GiaoTiep_Process.md)
3. [Câu 3 — Security Perspective (CIA + Tactics) & Performance/Scalability Perspective](./Cau03_Microservices_BaoMat_MoRong.md)
4. [Câu 4 — Operational Viewpoint: Observability (Logging, Tracing, Metrics)](./Cau04_Microservices_GiamSat_Observability.md)
5. [Câu 5 — Development Viewpoint (Layered/Screaming), Information Viewpoint & Evolution (Thêm/Sửa)](./Cau05_Microservices_PhatTrien_LuuTru_ThemSua.md)

### Nhóm 2 — Micro-Frontends (ShopMini Portal)
6. [Câu 6 — Đặc tính chất lượng, Tactics, Functional/C&C View, Kết hợp & Giao tiếp](./Cau06_MicroFrontends_ChatLuong_Logic_KetHop.md)
7. [Câu 7 — Deployment Viewpoint (Allocation View)](./Cau07_MicroFrontends_TrienKhai.md)

### Nhóm 3 — JAMstack (TechBlog)
8. [Câu 8 — Đặc tính chất lượng, Tactics, Kiểm thử & Functional Viewpoint](./Cau08_JAMstack_ChatLuong_Logic.md)

### Nhóm 4 — Event Sourcing & CQRS (LedgerBank)
9. [Câu 9 — Đặc tính chất lượng, Tactics, Kiểm thử & Functional/C&C View](./Cau09_EventSourcing_ChatLuong_Logic.md)
10. [Câu 10 — Deployment Viewpoint (Allocation View)](./Cau10_EventSourcing_TrienKhai.md)
11. [Câu 11 — Process / Concurrency Viewpoint cho chức năng xuất danh sách](./Cau11_EventSourcing_Process_XuatDanhSach.md)
12. [Câu 12 — Information Viewpoint (Conceptual/Logical/Physical), Luồng dữ liệu & Tái tạo trạng thái](./Cau12_EventSourcing_LuuTru_TaiTaoTrangThai.md)

### Nhóm 5 — Event-Driven Architecture (Order Event Pipeline)
13. [Câu 13 — Đặc tính chất lượng, Tactics, Kiểm thử & Functional/C&C Pub-Sub View](./Cau13_EventDriven_ChatLuong_Logic.md)
14. [Câu 14 — Deployment Viewpoint (Allocation View)](./Cau14_EventDriven_TrienKhai.md)
15. [Câu 15 — Process / Concurrency Viewpoint cho chức năng nhập & kiểm tra dữ liệu](./Cau15_EventDriven_Process_NhapDuLieu.md)
16. [Câu 16 — Operational Viewpoint: Observability (Logging, Tracing, Monitoring)](./Cau16_EventDriven_GiamSat_Observability.md)

### Nhóm 6 — Lambda / Kappa Architecture (E-Commerce Analytics)
17. [Câu 17 — Đặc tính chất lượng, Tactics, Kiểm thử & Functional Viewpoint (Lambda & Kappa)](./Cau17_LambdaKappa_ChatLuong_Logic.md)
18. [Câu 18 — Process / Concurrency Viewpoint xuất báo cáo thống kê](./Cau18_LambdaKappa_Process_BaoCaoThongKe.md)

### Nhóm 7 — LLM-based Agent Architecture (ArchBot)
19. [Câu 19 — Đặc tính chất lượng, Tactics, Kiểm thử & Functional/C&C View](./Cau19_LLM_Agent_ChatLuong_Logic.md)
20. [Câu 20 — Deployment Viewpoint (Multi-Tier CPU/GPU/Sandbox Allocation)](./Cau20_LLM_Agent_TrienKhai.md)
