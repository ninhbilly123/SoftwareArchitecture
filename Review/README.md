# Bài Giảng Ôn Tập Lý Thuyết — Kiến Trúc Phần Mềm (5 Slide Gốc)

Thư mục `Review/` tổng hợp và diễn giải chi tiết toàn bộ nội dung **5 bộ slide lý thuyết** của GV. TS. Ngô Huy Biên (`Slide/01` đến `Slide/05`), kèm sơ đồ Mermaid trực quan, bảng so sánh, ví dụ thực tế và liên kết thẳng tới bộ **20 câu hỏi vấn đáp** trong [`../answers/`](../answers/).

---

## Danh sách 5 bài giảng

| Bài | Slide nguồn | Nội dung cốt lõi | Liên kết trực tiếp tới bộ 20 câu thi |
| :--- | :--- | :--- | :--- |
| **[Bài 01 — Giới thiệu Kiến trúc phần mềm](./Bai01_GioiThieuKienTrucPhanMem.md)** | `01. Introduction To Software Architecture.pdf` | 4 định nghĩa kinh điển (Buschmann, Garlan & Shaw, Pohl, Bass), Structure vs Texture, Reference Architecture, ADL/UML, **4+1 View Model**, `{Elements, Form, Rationale}`, Architectural Knowledge, Clean/Screaming Architecture, 6 câu hỏi đánh giá kiến trúc. | Nền tảng thuật ngữ cho toàn bộ **Câu 1–20** |
| **[Bài 02 — Đặc tính chất lượng & Tactics](./Bai02_DacTinhChatLuong_QualityAttributes.md)** | `02. Quality Attributes.pdf` | Functionality vs Quality Requirements, Characterization, 3 loại Scenarios (*Use Case, Growth, Exploratory*), **6 thành phần Quality Attribute Scenario**, **Architectural Tactics** & công cụ cho 7 thuộc tính (*Availability, Performance, Security, Modifiability, Testability, Deployability, Usability*), ISO/IEC 25010. | Trực tiếp cho phần *"Đặc tính chất lượng & cách kiểm tra"* ở **Câu 1, 6, 8, 9, 13, 17, 19** |
| **[Bài 03 — Tài liệu hóa Kiến trúc](./Bai03_TaiLieuHoaKienTruc_DocumentingArchitectures.md)** | `03. Documenting Architectures.pdf` | 4 sơ đồ UML kiến trúc, **C4 Model** (Context → Container → Component → Code), và hệ thống **Views & Beyond**: **Module Views** (6 styles), **Component-and-Connector Views** (Ports, Roles, Attachment, Delegation + 6 styles), **Allocation Views** (Deployment, Install, Work Assignment). | Hướng dẫn vẽ chuẩn các sơ đồ Logic, Development, Storage, Process, Deployment ở **Câu 1–20** |
| **[Bài 04 — Các Phong cách Kiến trúc](./Bai04_CacPhongCachKienTruc_ArchitecturalStyles.md)** | `04. Architectural Styles.pdf` | Định nghĩa Style (Vocabulary + Constraints + Pros/Cons) và **10 phong cách**: OO/ADT, Main-Subroutines, Repository/Data Lake, Layered (Strict/Relaxed, Facade), Tiered (1–4 Tier, Load-Balanced & Failover Cluster), Event-Based/Implicit Invocation, Pipes & Filters, Interpreter (JVM/Rules), Monolith vs Microservices. | Cơ sở lý thuyết cho **Microservices (Câu 1–5)**, **Event-Driven (Câu 13–16)**, **Data Lake / Lambda (Câu 17–18)** |
| **[Bài 05 — Phương pháp Thiết kế Kiến trúc](./Bai05_PhuongPhapThietKeKienTruc_DesignMethods.md)** | `05. Software Architecture Design Methods.pdf` | **ADD (Attribute-Driven Design)** (Greenfield Mature/Novel, Brownfield, FCAPS 3 rounds, 6 bước ADD), **Viewpoints & Perspectives (Rozanski & Woods)** (7 Viewpoints + 4 Core Perspectives), RUP, Standards (TOGAF, Zachman, ISO 42010), Model-Driven Approach, và 5 kỹ thuật tạo dựng kiến trúc. | Khung phương pháp tổng thể giải thích **tại sao** đề thi hỏi đúng các góc nhìn Logic/Process/Security/Scalability/Observability/Development/Storage/Deployment |

---

## Lộ trình ôn thi gợi ý (kết hợp Lý thuyết + Thực hành)
1. **Đọc lướt 5 bài trong `Review/`** để nắm chắc từ khóa lý thuyết chuẩn trong slide giảng viên (đặc biệt: *6 phần QA Scenario, Tactics, C4, Module/C&C/Allocation, Layer vs Tier, 6 bước ADD, 7 Viewpoints & 4 Perspectives*).
2. **Học sâu 20 file trong `answers/`** và tự luyện viết tóm tắt A4 trong **10 phút/câu**.
3. **Luyện phản biện với 8 file trong `extended_questions/`** và chạy thử **7 demo trong `demos/`** để có số liệu/output thực tế tự tin khi trả lời vấn đáp.
