# Bài 01 — Giới Thiệu Về Kiến Trúc Phần Mềm (Introduction to Software Architecture)

> **Nguồn:** `Slide/01. Introduction To Software Architecture.pdf` — GV. TS. Ngô Huy Biên (Khoa CNTT, ĐH Khoa học Tự nhiên — ĐHQG-HCM).  
> **Mục tiêu bài học:** Giải thích được kiến trúc phần mềm là gì, vì sao kiến trúc phần mềm quan trọng, và nắm vững hệ thống thuật ngữ chuẩn để giao tiếp hiệu quả trong lĩnh vực kiến trúc phần mềm.

---

## 1. Kiến trúc phần mềm là gì? (What is Software Architecture?)

Không có duy nhất một định nghĩa tuyệt đối; các học giả kinh điển tiếp cận kiến trúc phần mềm dưới 4 góc nhìn bổ trợ nhau:

| Nguồn kinh điển | Định nghĩa cốt lõi | Điểm nhấn cần nhớ |
| :--- | :--- | :--- |
| **Buschmann et al. (1996)** | Mô tả các **subsystems**, **components** và **relationships** giữa chúng. | Kiến trúc là một **tạo tác (artifact)** — kết quả của hoạt động thiết kế nhằm **giải quyết một bài toán** (*phải có vấn đề trước: Functionality + Quality Attributes*). |
| **Garlan & Shaw (1994)** | Tập hợp các **components** (thành phần tính toán) cùng mô tả tương tác giữa chúng — **connectors**. | Có thể nhìn kiến trúc như một **đồ thị**: đỉnh = *components*, cạnh = *connectors* (procedure call, event broadcast, DB query, pipes). |
| **Pohl et al. (2005)** | Gồm **Architectural Structure** (phân rã thành phần & quan hệ) + **Architectural Texture** (tập quy tắc phát triển chung). | Ngoài cấu trúc khối, còn có *texture* (quy chuẩn dùng Layered, Facade cho subsystem, Observer tách UI–Data, quy ước khởi tạo, mức ưu tiên tiến trình). |
| **Bass, Clements & Kazman (2021)** | **Cấu trúc hoặc tập các cấu trúc (structures)** của hệ thống gồm: *software elements*, *externally visible properties* (thuộc tính nhìn thấy từ bên ngoài), và *relationships* giữa chúng. | Nhấn mạnh **tính trừu tượng** (ẩn chi tiết cài đặt bên trong), **mọi hệ thống đều có kiến trúc** (dù có viết tài liệu hay không), **hành vi (behavior)** là một phần của kiến trúc, và định nghĩa không mặc định kiến trúc đó tốt hay xấu. |

### Khái niệm nền tảng: Component & Relationship
- **Component (Thành phần):** Một phần được đóng gói (encapsulated) của hệ thống, có **giao diện (interface)** rõ ràng, đóng vai trò viên gạch xây dựng cấu trúc. Ở mức ngôn ngữ lập trình có thể là module, class, object hoặc tập hàm liên quan.
- **Relationship (Quan hệ):** Kết nối giữa các component, chia làm 2 loại:
  - **Static relationship (Quan hệ tĩnh):** Nhìn thấy trực tiếp trong mã nguồn (vị trí, import, kế thừa, phân lớp).
  - **Dynamic relationship (Quan hệ động):** Kết nối theo thời gian và tương tác lúc chạy (runtime — gửi message, gọi RPC, đồng bộ luồng), thường khó thấy hết nếu chỉ đọc mã nguồn tĩnh.

### Quan hệ giữa Reference Model, Architectural Pattern, Reference Architecture và Software Architecture

```mermaid
flowchart LR
    RM["Reference Model<br/>(Phân chia chức năng trừu tượng<br/>VD: Mô hình OSI 7 tầng)"]
    AP["Architectural Pattern<br/>(Mẫu giải quyết bài toán tái diễn<br/>VD: Layered, Event-Driven)"]
    RA["Reference Architecture<br/>(Ánh xạ Reference Model lên<br/>các thành phần phần mềm cụ thể)"]
    SA["Software Architecture<br/>(Kiến trúc cụ thể cho hệ thống<br/>VD: ShopMini Microservices)"]

    RM --> RA
    AP --> RA
    RA --> SA
```

> **Lưu ý:** *Reference Model*, *Architectural Pattern* và *Reference Architecture* **chưa phải là một kiến trúc cụ thể**, mà là các **quyết định thiết kế sớm (early design decisions)** tái sử dụng được. Càng đi sang phải (theo chiều mũi tên), số lượng chi tiết thiết kế càng tăng dần cho đến khi ra kiến trúc hệ thống hoàn chỉnh.

---

## 2. Biểu diễn & Tài liệu hóa Kiến trúc (Architectural Representation)

### 2.1. Ba cách biểu diễn phổ biến
1. **Boxes and Arrows (Hộp và Mũi tên):** Ngữ nghĩa không chặt chẽ, dễ gây hiểu nhầm nếu thiếu chú giải (legend), nhưng **rất giá trị để giao tiếp nhanh** giữa các bên liên quan (stakeholders).
2. **ADL (Architecture Description Languages):** Ngôn ngữ mô tả kiến trúc chính quy (hỗ trợ cả dạng văn bản và đồ họa, cho cả người và máy đọc), biểu diễn chặt chẽ *components, connectors, interfaces, behavior* để có thể **phân tích, kiểm chứng tự động** về tính đầy đủ, nhất quán, hiệu năng.
3. **UML (Unified Modeling Language):** Chuẩn công nghiệp phổ biến (Package, Component, Sequence, Deployment diagrams) cân bằng giữa tính trực quan và độ chặt chẽ.

### 2.2. Model, View và Viewpoint
- **Model (Mô hình):** Sự đơn giản hóa thực tế, là bản trừu tượng hóa của hệ thống nhằm giúp hiểu hệ thống tốt hơn.
- **View (Góc nhìn):** Một **phép chiếu (projection)** của model nhìn từ một góc độ cụ thể, **lược bỏ các thực thể không liên quan** để phục vụ mối quan tâm của một nhóm stakeholder cụ thể.
- **Viewpoint (Khung định nghĩa góc nhìn — Rozanski & Woods):** Tập hợp các **mẫu (templates), quy ước (conventions), nguyên tắc và danh sách stakeholder** hướng dẫn cách xây dựng một loại View mà không phải nghĩ lại từ đầu. *(Nói gọn: **Viewpoint** là khuôn mẫu, **View** là sản phẩm áp dụng khuôn mẫu đó cho hệ thống cụ thể).*

### 2.3. Mô hình 4+1 View của Philippe Kruchten (1995)

```mermaid
flowchart TB
    LOG["Logical View (Góc nhìn Logic)<br/>End-user: Chức năng, gói, lớp, hệ thống con"]
    DEV["Development View (Góc nhìn Phát triển)<br/>Developer: Thư mục, module, đơn vị biên dịch"]
    SCEN(("Scenarios / Use Cases (+1)<br/>Gắn kết & kiểm chứng cả 4 góc nhìn"))
    PROC["Process View (Góc nhìn Tiến trình)<br/>Integrator: Đồng thời, phân tán, luồng chạy, hiệu năng"]
    PHY["Physical / Deployment View (Góc nhìn Triển khai)<br/>System Engineer: Ánh xạ phần mềm lên phần cứng & mạng"]

    LOG --- SCEN
    DEV --- SCEN
    PROC --- SCEN
    PHY --- SCEN
```

| Góc nhìn | Tập trung trả lời câu hỏi gì? | Stakeholders chính | Liên hệ bộ 20 câu thi |
| :--- | :--- | :--- | :--- |
| **Logical (Functional) View** | Hệ thống gồm những thành phần chức năng nào, quan hệ ra sao? | End-user, BA, Architect | Câu 2, 6, 8, 9, 13, 17, 19 |
| **Process View** | Các tiến trình/luồng chạy đồng thời, đồng bộ, chịu lỗi, hiệu năng xử lý 1 use case ra sao? | Integrator, Performance Engineer | Câu 2, 11, 15, 18 |
| **Development View** | Mã nguồn tổ chức thành thư mục, module, package, build unit thế nào? | Developer, Tester | Câu 5, 8, 9, 13, 17, 19 |
| **Physical / Deployment View** | Artifact biên dịch chạy trên node phần cứng/container nào, nối qua giao thức mạng nào? | DevOps, System Engineer | Câu 1, 7, 10, 14, 20 |
| **+1 Scenarios** | Minh họa bằng các kịch bản/use case cụ thể để kết nối và kiểm chứng 4 view trên. | Tất cả stakeholders | Các ví dụ use case xuyên suốt |

### 2.4. Công thức tài liệu hóa kiến trúc & Tri thức kiến trúc (Kruchten, 2009)
- **Công thức kinh điển:**
  $$\text{Architecture} = \{\text{Elements},\ \text{Form},\ \text{Rationale}\}$$
  - *Elements:* Các components & connectors cấu thành kiến trúc.
  - *Form:* Hình dáng/cấu trúc cuối cùng chịu chi phối bởi các thuộc tính phi chức năng (NFRs).
  - *Rationale:* **Lý do tại sao chọn phương án này** và những phương án thay thế nào đã được cân nhắc loại bỏ (cực kỳ quan trọng để tránh người sau phá vỡ thiết kế).
- **Architectural Knowledge (Tri thức kiến trúc):**
  $$\text{Architectural Knowledge} = \text{Architectural Design} + \text{Architectural Design Decisions (ADD)}$$
  - *Architectural Design* gồm: Viewpoints & Views, ADLs, và Application-Generic Knowledge (Patterns, Standards, Frameworks).
  - *Architectural Design Decision* (ADR) gồm 3 thành phần:
    1. **Epitome (Tóm lược quyết định):** Một câu ngắn gọi tên quyết định (để gắn nhãn lên sơ đồ).
    2. **Rationale (Lý giải):** Giải thích "tại sao", dẫn chiếu phân tích đánh đổi (*trade-off analysis*).
    3. **Scope (Phạm vi hiệu lực):** Giới hạn về thời gian, tổ chức, hoặc phân hệ áp dụng.

---

## 3. Khái quát Phương pháp thiết kế (Architecture Design Method)

Thiết kế kiến trúc diễn ra theo vòng lặp **Generate-and-Test** (Tạo giả thuyết → Kiểm chứng):
1. Xác định ngữ cảnh & phân rã hệ thống (*System Context Diagram*, *System Decomposition*).
2. Thiết kế hướng vào **ASRs (Architecturally Significant Requirements)** — những yêu cầu thực sự định hình kiến trúc (chất lượng, ràng buộc, use case trọng yếu).
3. Khởi tạo giả thuyết thiết kế ban đầu lấy từ: **Styles, Patterns, Standards, và Frameworks**, sau đó kiểm chứng đối chiếu với ASRs rồi tinh chỉnh dần. *(Chi tiết học sâu ở [Bài 05](./Bai05_PhuongPhapThietKeKienTruc_DesignMethods.md)).*

---

## 4. Tại sao Kiến trúc phần mềm quan trọng? (Why Software Architecture?)

> *"The code is the truth, but it is often too complicated."* — Mã nguồn là sự thật cuối cùng, nhưng quá phức tạp để nhìn toàn cảnh.

1. **Đơn giản hóa bài toán phức tạp** nhờ mô-đun hóa (*modularization*) và che giấu thông tin (*information hiding*).
2. **Phương tiện giao tiếp chung** giữa các nhóm stakeholder (khách hàng, quản lý, dev, vận hành).
3. **Phân tích tính phù hợp của quyết định thiết kế sớm:** *Mô hình rẻ hơn rất nhiều so với sản phẩm thật* — theo thống kê **NIST**, chi phí sửa lỗi tăng **theo hàm mũ (exponential)** càng về cuối vòng đời dự án (sửa ở giai đoạn thiết kế rẻ hơn hàng chục đến hàng trăm lần so với sửa khi đã lên production!).
4. **Hỗ trợ ước lượng chi phí & ra quyết định Mua hay Tự xây (Buy vs. Build).**
5. **Tạo tài sản tái sử dụng (Reusable assets)** cho các sản phẩm cùng dòng (Product Line).
6. **Rủi ro sống còn:** Kiến trúc sai không chỉ tốn tiền mà với hệ thống nhúng/y tế/hàng không còn ảnh hưởng trực tiếp đến **tính mạng con người**.

---

## 5. Thế nào là một kiến trúc "Tốt" & Cách đánh giá?

### 5.1. Tiêu chí của một kiến trúc "Tốt" (Robert C. Martin — Clean Architecture)
Một kiến trúc tốt nhằm **tối thiểu hóa nhân lực và thời gian** trong toàn bộ vòng đời:
- **Giảm thời gian phát triển (Development time):**
  - Cài đặt được nghiệp vụ; dễ hiểu — mang tính **Screaming Architecture** (nhìn cấu trúc thư mục là "gào lên" mục đích nghiệp vụ như `orders`, `payments`, chứ không chỉ thấy `controllers`, `models`).
  - **Mô-đun hóa & Độc lập:** Độc lập UI, độc lập Database, độc lập Framework, độc lập tác nhân bên ngoài → **luật nghiệp vụ có thể test độc lập** mà không cần bật UI, DB hay web server.
- **Giảm thời gian triển khai (Deployment time):** Số đơn vị triển khai gọn gàng, triển khai chỉ bằng một thao tác duy nhất (single action / CI-CD).
- **Giảm thời gian bảo trì & mở rộng (Maintenance time):** Độc lập framework/DB, kiến trúc dạng **Plug-in**, dễ hiểu.
- **Khả thi vận hành (Operational feasibility):** Đáp ứng khả năng mở rộng (Scalability).

### 5.2. Sáu câu hỏi vàng để đánh giá một kiến trúc (Evaluate an Architecture)
Khi phản biện kiến trúc (và khi trả lời vấn đáp!), hãy tự kiểm tra 6 câu hỏi sau:
1. Ánh xạ yêu cầu (requirements) vào các components như thế nào?
2. Xây dựng từng component ra sao? Dùng công nghệ/ngôn ngữ nào?
3. Tổ chức mã nguồn, biên dịch (build) và tích hợp (integrate) các components thế nào?
4. Hiện thực hóa các kịch bản (scenarios/use cases) dựa trên các components đề xuất ra sao?
5. Triển khai (deploy), vận hành (operate) và thay thế (replace) 1 component thế nào?
6. Mở rộng (scale) một component ra sao?

---

## 6. Câu hỏi tự kiểm tra nhanh (Ôn vấn đáp Slide 01)
1. Phân biệt **View** và **Viewpoint**; phân biệt **Architectural Structure** và **Architectural Texture**?
2. Tại sao công thức $\text{Architecture} = \{\text{Elements, Form, Rationale}\}$ lại coi trọng **Rationale**?
3. Trong mô hình **4+1 View**, "+1" là gì và vai trò của nó để làm gì?
4. Thế nào là **Screaming Architecture** và 6 tiêu chí để tự đánh giá bản thiết kế kiến trúc của mình?
