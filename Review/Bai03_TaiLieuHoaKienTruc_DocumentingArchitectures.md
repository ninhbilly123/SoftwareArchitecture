# Bài 03 — Tài Liệu Hóa Kiến Trúc Phần Mềm (Documenting Architectures)

> **Nguồn:** `Slide/03. Documenting Architectures.pdf` — GV. TS. Ngô Huy Biên (Khoa CNTT, ĐH Khoa học Tự nhiên — ĐHQG-HCM).  
> **Tài liệu tham khảo gốc:** Simon Brown (*Software Architecture for Developers — C4 Model*) và Paul Clements et al. (*Documenting Software Architectures: Views and Beyond*).  
> **Mục tiêu bài học:** Biết cách lựa chọn ký pháp, mô hình (UML, 4+1, C4) và bộ 3 nhóm góc nhìn (**Module**, **Component-and-Connector**, **Allocation**) để tài liệu hóa kiến trúc rõ ràng, chính xác, không mập mờ.

---

## 1. Ký pháp (Notations) & Sơ đồ kiến trúc trong UML

### 1.1. Ba cấp độ ký pháp
1. **Boxes and Arrows** (không chính quy — dùng brainstorm & trình bày nhanh).
2. **ADL** (chính quy — phân tích/kiểm chứng tự động).
3. **UML** (bán chính quy, chuẩn công nghiệp phổ biến nhất).

### 1.2. Bốn loại sơ đồ UML dùng cho Kiến trúc
| Sơ đồ UML | Mô tả cái gì? | Góc nhìn tương ứng |
| :--- | :--- | :--- |
| **1. Package Diagram** | Cách gom nhóm lớp/module thành gói & phụ thuộc giữa các gói. | Development / Module View |
| **2. Component Diagram** | Các thành phần phần mềm, giao diện cung cấp/yêu cầu (*provided/required interfaces*) và kết nối. | Logical / C&C View |
| **3. Artifact Diagram** | Sản phẩm vật lý sau biên dịch (`.jar`, `.dll`, Docker image, file cấu hình). | Allocation / Deployment |
| **4. Deployment Diagram** | Ánh xạ các artifact lên nút tính toán vật lý/ảo hóa (server, container, DB node) & giao thức mạng. | Physical / Deployment View |

*(Slide cũng minh họa mô hình **4+1 View** qua ví dụ chuyển đổi thực tế **từ Monolith sang Microservices**.)*

---

## 2. Mô hình C4 (The C4 Model — Simon Brown)

**C4** giải quyết nhược điểm quá trừu tượng hoặc quá rối của sơ đồ truyền thống bằng cách tổ chức tài liệu như **Google Maps** — cho phép phóng to (*zoom in*) qua **4 mức độ trừu tượng**:

```mermaid
flowchart TB
    L1["Level 1: System Context (Ngữ cảnh hệ thống)<br/>Toàn cảnh hệ thống đứng giữa Người dùng & Hệ thống bên ngoài<br/>(Đối tượng xem: Mọi người, kể cả non-tech)"]
    L2["Level 2: Container (Phóng to 1 Hệ thống)<br/>Các ứng dụng/kho dữ liệu chạy độc lập: Web App, Mobile, API, DB, Broker<br/>(Lưu ý: 'Container' ở đây là tiến trình/kho chạy độc lập, KHÔNG chỉ là Docker!)"]
    L3["Level 3: Component (Phóng to 1 Container)<br/>Các khối chức năng lớn bên trong 1 Container: Controller, Service, Repository"]
    L4["Level 4: Code (Phóng to 1 Component — Tùy chọn)<br/>Class Diagram / ER Diagram chi tiết (thường sinh tự động từ IDE)"]

    L1 -- "Zoom in" --> L2 -- "Zoom in" --> L3 -- "Zoom in" --> L4
```

- **Công cụ hỗ trợ C4:** `https://c4model.com/tooling` và **Structurizr** (`https://structurizr.com/` — viết Architecture-as-Code bằng DSL rồi tự sinh đủ 4 cấp sơ đồ đồng nhất).

---

## 3. Ba họ Góc nhìn theo "Views and Beyond" (Clements et al.)

Bất kỳ hệ thống phần mềm nào cũng có thể tài liệu hóa đầy đủ thông qua **3 họ View lớn**:

| Họ View | Bản chất phần tử | Thời điểm tồn tại | Câu hỏi chính trả lời |
| :--- | :--- | :--- | :--- |
| **1. Module Views** | Đơn vị triển khai mã nguồn (package, class, layer, bảng dữ liệu) | **Design-time / Build-time (Tĩnh)** | Mã nguồn & dữ liệu chia cấu trúc ra sao? Ai phụ thuộc ai? |
| **2. Component-and-Connector (C&C) Views** | Thực thể chạy thực tế (**instances**, không phải types): process, server, client, data store, pipes, bus | **Run-time (Động)** | Khi chạy, các tiến trình giao tiếp & truyền dữ liệu qua cơ chế nào? |
| **3. Allocation Views** | Ánh xạ giữa phần mềm và **môi trường phi phần mềm** (phần cứng, hệ thống file, đội ngũ con người) | **Deployment / Development org** | Code chạy trên máy nào? Cài vào thư mục nào? Team nào phụ trách? |

---

## 4. Chi tiết Họ 1: Module Views & 6 Module Styles

### 4.1. Đặc điểm của Module View
Cung cấp bản thiết kế xanh (*blueprint*) cho **mã nguồn** và **mô hình dữ liệu**. Mỗi module mô tả: *Name*, *Responsibility*, *Visibility of interface(s)* (module cha có thể che giấu hoàn toàn interface của module con, hoặc chỉ lộ ra một phần), và *Implementation information*.  
**3 quan hệ cơ bản:** `is-part-of` (thuộc về), `depends-on` (phụ thuộc), `is-a` (kế thừa/chuyên biệt hóa).

### 4.2. Sáu phong cách Module (Module Styles)
1. **Decomposition Style (`is-part-of`):** Phân rã trách nhiệm thành các module/sub-module (trong UML vẽ lồng nhau bằng Package).
2. **Uses Style (`depends-on`):** Chỉ rõ module nào sử dụng module nào → cực kỳ hữu ích cho **phát triển tăng dần (incremental development)** và **phân tích ảnh hưởng thay đổi (change-impact analysis)**. *(Lưu ý tính nhất quán: nếu Module UI phân rã thành A, B, C và UI dùng Data Access thì ít nhất 1 trong A, B, C phải dùng Data Access).*
3. **Generalization Style (`is-a`):** Biểu diễn quan hệ kế thừa / tổng quát hóa – chuyên biệt hóa giữa các module.
4. **Layered Style (`allowed-to-use` một chiều):** Gom module vào các tầng có trách nhiệm gắn kết cao → nâng cao **Portability** và **Modifiability**.
   - Có thể vẽ dạng **chồng hộp (stack of boxes)**, **tầng phân đoạn (segmented layers)**, **vòng đồng tâm (concentric rings)**, hoặc **tầng kèm "sidecar"** *(phải chú thích rõ ai được gọi sidecar và sidecar được gọi ai!)*.
   - **Cẩn thận bẫy biểu diễn:** Vẽ *stack of boxes* và *concentric rings* **KHÔNG hoàn toàn tương đương** — trong sơ đồ hộp, `B1` và `B3` tách rời nhau, nhưng trong sơ đồ vòng tròn chúng lại nằm kề nhau (dễ gây hiểu nhầm quan hệ cho phép sử dụng!).
5. **Aspects Style:** Biểu diễn các module chuyên xử lý mối quan tâm cắt ngang (*crosscutting concerns*: logging, security, transaction).
6. **Data Model Style:** Mô tả thực thể dữ liệu và quan hệ ở 3 mức tăng dần chi tiết:
   - **Conceptual Data Model:** Khái niệm nghiệp vụ tổng quát (thực thể & quan hệ cấp cao).
   - **Logical Data Model:** Đủ thuộc tính, khóa chính, khóa ngoại, chuẩn hóa (chưa gắn hệ quản trị cụ thể).
   - **Physical Data Model:** Bổ sung chi tiết cài đặt & tối ưu hóa (kiểu dữ liệu SQL cụ thể, index, phân vùng, phi chuẩn hóa).

---

## 5. Chi tiết Họ 2: Component-and-Connector (C&C) Views & 6 Styles

### 5.1. Phần tử & Quan hệ trong C&C View
- **Components** là các **thực thể lúc chạy (runtime instances)**; giao diện của Component gọi là **Ports**.
- **Connectors** là cơ chế tương tác lúc chạy; giao diện của Connector gọi là **Roles**.
- **2 loại quan hệ:**
  1. **Attachment (Gắn kết):** Nối một **Port** của Component vào một **Role** của Connector → tạo thành đồ thị runtime.
  2. **Interface Delegation (Ủy quyền giao diện):** Khi 1 Component (VD: `Catalog`) có kiến trúc con bên trong, nối Port bên ngoài của `Catalog` với Port của các component con bên trong.

### 5.2. Sáu phong cách C&C phổ biến
| C&C Style | Cơ chế Component & Connector | Mục đích & Ưu điểm chính |
| :--- | :--- | :--- |
| **1. Pipe-and-Filter** | *Filters* (biến đổi dữ liệu độc lập) nối qua *Pipes* (output port → input port; phải khớp kiểu dữ liệu). | Hệ thống biến đổi dữ liệu liên tiếp (UNIX `stdin/stdout/stderr`, ETL); dễ tái sử dụng, song song hóa. |
| **2. Client-Server** | *Clients* nối *Servers* qua *request/reply connector* (1 server có thể là client của server khác). | Tách ứng dụng khách khỏi dịch vụ dùng chung; dễ thêm client, dễ nhân bản server để scale/HA. |
| **3. Peer-to-Peer (P2P)** | Các *Peer* ngang hàng, có thể có peer đặc biệt làm routing/indexing/search. | Phi tập trung, tự mở rộng khi nhiều nút tham gia. |
| **4. Service-Oriented Architecture (SOA)** | *Service Consumers* ↔ *Service Providers* qua trung gian (**ESB**, Registry, BPEL — thường tạo topology *hub-and-spoke*). | Động lực lớn nhất là **Interoperability (khả năng liên tác đa nền tảng)**. |
| **5. Publish-Subscribe** | *Publish ports* gắn vào *announce roles*, *Subscribe ports* gắn vào *listen roles* qua **Event Distributor (Bus)**. | Phát sự kiện cho tập người nhận **không cần biết trước** (*loose coupling* — nền tảng của EDA!). |
| **6. Shared-Data** | Nhiều component truy cập chung 1 kho dữ liệu trung tâm (*Repository / Database*). | Chia sẻ dữ liệu lớn nhất quán, tách rời giữa bên sản xuất và tiêu thụ dữ liệu. |

---

## 6. Chi tiết Họ 3: Allocation Views & 3 Allocation Styles

Ánh xạ giữa phần mềm (từ Module hoặc C&C view) và môi trường thực tế bên ngoài:
1. **Deployment Style:** Ánh xạ phần tử runtime (C&C) lên **phần cứng/mạng** (Server, VM, Container, Cloud node, đường truyền) → phân tích hiệu năng, tính sẵn sàng, bảo mật mạng.
2. **Install Style:** Ánh xạ module/artifact lên **cấu trúc thư mục / hệ thống tệp tin** trên máy đích (file cài đặt nằm ở đâu, cài đặt/nâng cấp thế nào).
3. **Work Assignment Style:** Ánh xạ các module trong hệ thống cho **các nhóm phát triển (teams / developers)** → phân công công việc, quản lý tiến độ và giảm xung đột giao tiếp (định luật Conway).

---

## 7. Liên hệ với bài thi vấn đáp & Câu hỏi tự kiểm tra
- **Liên hệ trực tiếp:** Khi vẽ sơ đồ **góc nhìn logic** (Câu 2, 6, 8, 9, 13, 17, 19), **góc nhìn phát triển** (Câu 5), **góc nhìn lưu trữ** (Câu 5, 12) hay **góc nhìn triển khai** (Câu 1, 7, 10, 14, 20), bạn cần biết rõ sơ đồ mình đang vẽ thuộc họ nào (**Module / C&C / Allocation**) để vẽ đúng phần tử — *không trộn lẫn thư mục mã nguồn (Module) vào sơ đồ mạng phần cứng (Deployment) nếu không ghi rõ ánh xạ*.
- **Câu hỏi tự kiểm tra:**
  1. Kể tên 4 cấp độ của **C4 Model**; từ *"Container"* trong C4 có nghĩa là gì?
  2. Phân biệt **Port**, **Role**, **Attachment** và **Interface Delegation** trong C&C View.
  3. Giải thích vì sao sơ đồ Layered dạng *hộp chồng* và dạng *vòng đồng tâm* có thể không tương đương nhau.
  4. Kể tên 3 phong cách thuộc **Allocation Views** và mục đích của từng loại.
