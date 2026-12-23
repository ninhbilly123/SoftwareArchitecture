# Bài 05 — Phương Pháp Thiết Kế Kiến Trúc Phần Mềm (Software Architecture Design Methods)

> **Nguồn:** `Slide/05. Software Architecture Design Methods.pdf` — GV. TS. Ngô Huy Biên (Khoa CNTT, ĐH Khoa học Tự nhiên — ĐHQG-HCM).  
> **Mục tiêu bài học:** Áp dụng được các phương pháp có hệ thống để thiết kế kiến trúc phần mềm: **ADD (Attribute-Driven Design)**, **Viewpoints & Perspectives (Rozanski & Woods)**, **RUP**, **Model-Driven Approach**, và các kỹ thuật xây dựng kiến trúc từ yêu cầu phi chức năng.

---

## 1. Kiến trúc phần mềm đến từ đâu? (Architecture Sources — Kruchten)

Kiến trúc không "từ trên trời rơi xuống" mà được đúc kết từ 4 nguồn chính:
1. **Theft (Tái sử dụng/Học hỏi):** Reference architectures, frameworks, sản phẩm sẵn có.
2. **Method (Phương pháp có hệ thống):** Áp dụng quy trình như ADD, Viewpoints & Perspectives, RUP.
3. **Intuition (Trực giác & Kinh nghiệm):** Kinh nghiệm của kiến trúc sư trong miền nghiệp vụ.
4. **Classical System & Analysis:** Phân tích từ yêu cầu, kịch bản chất lượng và ràng buộc cụ thể.

---

## 2. Phương pháp ADD — Attribute-Driven Design (Thiết kế hướng thuộc tính)

### 2.1. Ba bối cảnh áp dụng ADD (Cervantes & Kazman, 2016)
| Bối cảnh | Đặc điểm | Chiến lược / Mục tiêu các vòng lặp thiết kế |
| :--- | :--- | :--- |
| **1. Greenfield — Mature Domain** *(Xây mới trong miền quen thuộc, VD: E-commerce, FCAPS)* | Đã có nhiều Reference Architectures, frameworks và thành phần có sẵn. | Bắt đầu từ Reference Architecture + chọn công nghệ → xây cấu trúc tổng thể → chi tiết hóa luồng chính & tinh chỉnh cho chất lượng. |
| **2. Greenfield — Novel Domain** *(Xây mới trong miền hoàn toàn mới)* | Chưa có Reference Architecture hay thành phần có sẵn. | Dựa vào khái niệm tổng quát (**Tactics & Patterns**), tập trung xây **Prototypes** để thử nghiệm và kiểm chứng giải pháp. |
| **3. Brownfield (Existing System)** *(Thay đổi/Tái cấu trúc hệ thống cũ)* | Hệ thống đang chạy nhưng có nợ kỹ thuật hoặc yếu thuộc tính chất lượng. | Thực hiện **Refactoring kiến trúc** (đổi cấu trúc mà **không đổi chức năng**) để giảm technical debt, nâng cấp công nghệ, hoặc sửa lỗi chất lượng. |

### 2.2. Ví dụ minh họa ADD qua 3 vòng lặp (Hệ thống FCAPS — *Fault, Configuration, Accounting, Performance, Security*)

```mermaid
flowchart TB
    R1["ROUND 1: Cấu trúc tổng thể ban đầu<br/>Input: Business Cases, Use Cases, QA Scenarios, Constraints, Concerns<br/>Output: Context Diagram + Overall System Structure + Deployment Diagram + Initial Domain Model<br/>(Chọn công nghệ, ngôn ngữ, chia việc cho team)"]
    R2["ROUND 2: Chi tiết hóa luồng nghiệp vụ chính (Primary Workflow)<br/>Input: Overall Structure, Deployment Diagram, Primary Workflow<br/>Output: Package Diagram cho Primary Workflow (áp dụng Clean Architecture, DDD, Styles)"]
    R3["ROUND 3: Tinh chỉnh đáp ứng kịch bản chất lượng<br/>Input: Structure, Deployment, Package, Sequence Diagrams + QA Scenario của Primary Workflow<br/>Output: Sequence Diagram chi tiết + Refined Deployment Diagram (cân bằng tải, cache, chịu lỗi)"]

    R1 --> R2 --> R3
```

### 2.3. Sáu bước chính thức của mỗi vòng lặp ADD (Hofmeister et al., 2007)
1. **Bước 1 — Chọn module cần phân rã:** Bắt đầu thường là **toàn bộ hệ thống**; đảm bảo đã có đủ đầu vào (ràng buộc, yêu cầu chức năng, yêu cầu chất lượng).
2. **Bước 2 — Chọn các động lực kiến trúc (Architectural Drivers):** Rút ra tập nhỏ các *Quality Attribute Scenarios* và yêu cầu chức năng quan trọng nhất quyết định lần phân rã này.
3. **Bước 3 — Chọn Architectural Pattern thỏa mãn Drivers:** Chọn hoặc xây dựng mẫu kiến trúc dựa trên các **Architectural Tactics** đáp ứng được drivers.
4. **Bước 4 — Khởi tạo module con & phân bổ chức năng:** Phân bổ trách nhiệm từ các use case vào các module con và biểu diễn bằng **nhiều góc nhìn (multiple views)**.
5. **Bước 5 — Định nghĩa giao diện (Interfaces) của các module con.**
6. **Bước 6 — Kiểm chứng & tinh chỉnh:** Đối chiếu ngược với use case & quality scenarios rồi chuyển chúng thành **ràng buộc cho các module con**. Lặp lại 6 bước cho từng module con cần phân rã sâu hơn!

---

## 3. Phương pháp Viewpoints and Perspectives (Rozanski & Woods, 2012)

### 3.1. Bảy hoạt động chính của phương pháp
1. Thống nhất phạm vi, ngữ cảnh, ràng buộc và các nguyên tắc kiến trúc nền tảng.
2. Nhận diện và làm việc với các bên liên quan (**Stakeholders**).
3. Xác định và sử dụng các kịch bản kiến trúc (**Architectural Scenarios**).
4. Vận dụng các phong cách và mẫu kiến trúc (**Styles & Patterns**).
5. Xây dựng các mô hình kiến trúc (**Architectural Models**).
6. Tài liệu hóa kiến trúc (**Documenting**).
7. Thẩm định / Kiểm chứng kiến trúc (**Validating**).

### 3.2. Bảy Góc nhìn (7 Architectural Viewpoints)

> **Cực kỳ quan trọng:** Bộ 20 câu hỏi thi vấn đáp của môn học được xây dựng **trực tiếp** theo các Viewpoints và Perspectives của Rozanski & Woods!

| # | Viewpoint | Trả lời vấn đề gì? | Mối quan tâm chính (Concerns) | Mô hình biểu diễn (Models) |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Context** | Quan hệ, phụ thuộc và tương tác giữa hệ thống với **môi trường bên ngoài** (người dùng, hệ thống ngoài). | Phạm vi hệ thống (*System scope*) và trách nhiệm biên. | Context Diagram (VD: Online Retail Dependencies). |
| **2** | **Functional** *(Logical)* | Cấu trúc chức năng: phần tử chính, trách nhiệm, giao diện và tương tác giữa chúng. | Functional capabilities, External interfaces, Internal structure, Design philosophy. | UML Component Diagram, Boxes-and-lines (VD: Web Shop). |
| **3** | **Information** *(Storage)* | Hệ thống **lưu trữ, xử lý, quản lý và phân phối thông tin** ra sao ở mức kiến trúc. | Cấu trúc & nội dung, sở hữu dữ liệu, định danh/ánh xạ, mô hình lưu trữ, luồng thông tin, tính nhất quán, chất lượng, độ trễ/tươi mới, lưu trữ dài hạn (archiving). | ER Diagram, UML Class Diagram, Data Flow Diagram (DFD), State Diagram. |
| **4** | **Concurrency** *(Process)* | Những phần nào **chạy đồng thời** (process/thread) và kiểm soát trạng thái/đồng bộ ra sao (rất quan trọng với hệ thống event-driven/reactive). | Cấu trúc Task (Process/Thread), IPC, quản lý trạng thái, đồng bộ & toàn vẹn, hỗ trợ mở rộng, xử lý lỗi task. | System-Level Concurrency Model, State Model *(VD: trạng thái `Calculating` chia đôi nét đứt gồm 2 substate song song `Calculating Values` & `Calculating Risk`)*. |
| **5** | **Development** | Phục vụ trực tiếp **lập trình viên & kiểm thử viên** khi tổ chức mã nguồn. | Tổ chức module, xử lý dùng chung, chuẩn hóa thiết kế & kiểm thử, instrumentation, tổ chức nhánh mã nguồn (*codeline*). | Module Structure Models (UML Package Diagrams). |
| **6** | **Deployment** | Môi trường vật lý/hosting để chạy hệ thống và ánh xạ phần mềm lên phần cứng/mạng. | Runtime platform, cấu hình & số lượng phần cứng, phần mềm bên thứ 3, tương thích công nghệ, yêu cầu & băng thông mạng, ràng buộc vật lý. | Runtime Platform Models, Network Models. |
| **7** | **Operational** | Chiến lược toàn hệ thống để **vận hành, bảo trì và di trú** khi chạy thật. | Cài đặt & nâng cấp, di trú chức năng & **di trú dữ liệu** *(VD: hệ thống thuế không thể dừng 2 tuần nên phải viết code bắt cập nhật song song trong lúc chuyển dữ liệu)*, giám sát & cảnh báo, quản lý cấu hình, backup & restore. | Boxes-and-lines diagrams, quy trình vận hành. |

*(Lưu ý: Các View có **sự phụ thuộc chéo (Dependencies Between Views)** — thay đổi ở Functional View sẽ kéo theo cập nhật ở Information, Concurrency, Development, Deployment và Operational View!)*

### 3.3. Bốn Góc chiếu Chất lượng cốt lõi (4 Core Perspectives)
Nếu **Viewpoint** mô tả *cấu trúc* theo từng khía cạnh chức năng/hạ tầng, thì **Perspective** là tập các hoạt động, chiến thuật và hướng dẫn nhằm đảm bảo **một đặc tính chất lượng cắt ngang qua nhiều View**:
1. **Security** (Bảo mật — *Câu 3*)
2. **Performance and Scalability** (Hiệu năng & Mở rộng — *Câu 1, 3*)
3. **Availability and Resilience** (Sẵn sàng & Phục hồi — *Câu 1, 13*)
4. **Evolution** (Tiến hóa / Khả năng thay đổi — *Câu 5*)

**Sáu nội dung bắt buộc khi mô tả một Perspective:**
1. *Applicability to views:* Perspective này tác động mạnh nhất lên những View nào?
2. *Important concerns:* Những mối quan tâm chất lượng cốt lõi nào cần giải quyết?
3. *Activities:* Quy trình các bước áp dụng Perspective vào kiến trúc.
4. *Architectural tactics:* Các chiến thuật giải pháp khi kiến trúc chưa đạt chất lượng.
5. *Problems, pitfalls & risk reduction:* Những bẫy phổ biến và kỹ thuật giảm thiểu rủi ro.
6. *Checklists:* Danh sách kiểm tra khi áp dụng và khi review kiến trúc.

---

## 4. Các phương pháp & Tri thức chuẩn bổ sung trong bài giảng

### 4.1. Hoạt động thiết kế kiến trúc trong RUP (Rational Unified Process)
- **Đầu vào (có thể tiếp tục tiến hóa):** Vision Document, Use Case Model (chức năng), và Supplementary Specification (phi chức năng / chất lượng).
- **3 nhóm hoạt động chính:**
  1. **Define a candidate architecture:** Phân tích các use case trọng yếu về mặt kiến trúc (*architecturally significant use cases*) và tái sử dụng Reference Architecture.
  2. **Perform Architectural Synthesis:** Xây dựng **Architectural Proof-of-Concept (PoC)** và đánh giá tính khả thi đối với cả chức năng lẫn phi chức năng.
  3. **Refine the Architecture:** Xác định các phần tử thiết kế chi tiết (classes, processes...).

### 4.2. Tri thức phổ quát (Application-Generic Knowledge)
- **Patterns:** Gang of Four (GoF — 23 Design Patterns), Buschmann & Gang of Five (*POSA*).
- **Standards:** **TOGAF** (*The Open Group Architecture Framework*), **Zachman Framework**, **ISO 19439**.
- **Frameworks:** **IEEE Std 1471** và bản kế nhiệm **ISO/IEC 42010** (chuẩn mô tả kiến trúc bằng Stakeholders – Concerns – Viewpoints – Views).

### 4.3. Tiếp cận hướng mô hình (Model-Driven Approach — Perovich et al., 2009)
- Là một chuyên biệt hóa của phương pháp **ADD** kết hợp *Model-Driven Engineering (MDE)* để hệ thống hóa việc ra quyết định.
- Sử dụng 6 viewpoints (*Functional, Information, Concurrency, Development, Deployment, Operational*), ký pháp UML, phân thành 3 mức trừu tượng, và xem thiết kế kiến trúc là chuỗi các phép **biến đổi mô hình liên tiếp (model transformations)** từ biểu diễn rỗng đến kiến trúc hoàn chỉnh.

### 4.4. Năm kỹ thuật tạo dựng kiến trúc (How to Create an Architecture? — Bosch & Molin, 1999)
Khi cần biến yêu cầu thành kiến trúc cụ thể, kiến trúc sư dùng 5 đòn bẩy:
1. **Impose architectural style:** Áp đặt một phong cách kiến trúc (VD: Microservices, Event-Driven, Layered).
2. **Impose architectural pattern:** Áp đặt một mẫu kiến trúc (VD: Event Sourcing + CQRS, Saga, Outbox).
3. **Apply design pattern:** Áp dụng mẫu thiết kế cấp chi tiết (VD: Facade, Observer, Strategy, Proxy).
4. **Convert NFRs to functionality (Biến yêu cầu phi chức năng thành chức năng):** VD: thêm chức năng *Exception Handling / Circuit Breaker / Health Check* để tăng Fault-Tolerance; thêm *Audit Log / RBAC* để tăng Security.
5. **Distribute requirements (Phân bổ yêu cầu — Chia để trị):** Chia ngân sách NFR ở mức toàn hệ thống xuống từng subsystem/component con (VD: tổng latency cho phép `<= 300ms` → phân bổ Gateway `<= 20ms`, Order `<= 80ms`, Product `<= 50ms`, Payment `<= 150ms`).

---

## 5. Liên hệ với bài thi vấn đáp & Câu hỏi tự kiểm tra
1. Trình bày **6 bước của phương pháp ADD**; phân biệt cách tiếp cận ADD giữa dự án *Greenfield (Mature vs Novel)* và *Brownfield*.
2. Phân biệt **Viewpoint** và **Perspective** trong phương pháp của Rozanski & Woods; kể tên đủ **7 Viewpoints** và **4 Core Perspectives**.
3. Cho ví dụ minh họa kỹ thuật **"Convert NFRs to functionality"** và **"Distribute requirements"** trong hệ thống thực hành của bạn.
4. Trong ví dụ *Operational View* ở slide, làm sao di trú dữ liệu một hệ thống quốc gia (như thu thuế) mà không được tắt hệ thống 2 tuần? *(Trả lời: Di trú nền lượng lớn dữ liệu gốc đồng thời viết cơ chế bắt/ghi lại các thay đổi phát sinh liên tục — CDC/Delta Capture — rồi áp dụng tiếp lên hệ thống mới cho đến khi đồng bộ hoàn toàn trước khi cắt chuyển!)*
