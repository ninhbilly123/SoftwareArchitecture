# Bài 04 — Các Phong Cách Kiến Trúc (Architectural Styles)

> **Nguồn:** `Slide/04. Architectural Styles.pdf` — GV. TS. Ngô Huy Biên (Khoa CNTT, ĐH Khoa học Tự nhiên — ĐHQG-HCM).  
> **Mục tiêu bài học:** Hiểu định nghĩa phong cách kiến trúc và nắm rõ cấu trúc, ràng buộc, ưu/nhược điểm cùng ngữ cảnh áp dụng của **10 phong cách kiến trúc kinh điển** từ cơ bản đến hiện đại.

---

## 1. Phong cách kiến trúc (Architectural Style) là gì?

Theo **Garlan & Shaw (1993)**, một *Architectural Style* định nghĩa một **họ các hệ thống** thông qua một mẫu tổ chức cấu trúc gồm **3 yếu tố**:
1. **Vocabulary (Từ vựng):** Tập hợp các loại *components* và *connectors* được phép sử dụng (VD: *Filter + Pipe*, *Layer + Protocol*, *Client + Server*).
2. **Constraints (Ràng buộc):** Luật kết hợp về **cấu trúc liên kết (topology)** (VD: không có chu trình, chỉ gọi tầng kề dưới) và **ngữ nghĩa thực thi (execution semantics)** (VD: các tiến trình chạy song song).
3. **Benefits & Drawbacks (Ưu & Nhược điểm):** Mô tả các thuộc tính chất lượng đạt được và sự đánh đổi khi chọn phong cách đó.

---

## 2. Chi tiết 10 Phong cách Kiến trúc trong bài giảng

### 2.1. Data Abstraction and Object-Oriented Organization (Trừu tượng hóa dữ liệu & Hướng đối tượng)
- **Cấu trúc:** Biểu diễn dữ liệu và các phép toán cơ bản gắn liền với nó được đóng gói trong *Abstract Data Type (ADT)* hoặc *Object*.
  - *Components:* Các đối tượng (thể hiện của ADT).
  - *Connectors:* Lời gọi hàm/thủ tục (*method/procedure invocation*).
- **Ưu điểm:** Phân rã bài toán thành các tác nhân tương tác tự nhiên; có thể thay đổi cài đặt nội bộ của 1 đối tượng mà **không ảnh hưởng client** (nhờ đóng gói).
- **Nhược điểm:** Để đối tượng A gọi đối tượng B, **A phải biết danh tính (identity) của B** (khác với Pipe-and-Filter). Nếu danh tính/giao diện của B thay đổi, phải sửa mọi đối tượng đang gọi tường minh tới B.

### 2.2. Main Program and Subroutines (Chương trình chính & Chương trình con)
- **Cấu trúc:** Phân rã chức năng theo cây phân cấp từ trên xuống (*top-down*): chương trình chính gọi các hàm/thủ tục con (hỗ trợ trực tiếp bởi các ngôn ngữ lập trình thủ tục như C, Pascal).
- **Ưu & Nhược điểm:** Đơn giản, dễ hiểu cho bài toán nhỏ tuần tự; khó bảo trì và dễ phụ thuộc biến toàn cục khi hệ thống phình to.

### 2.3. Repository Style (Kho dữ liệu trung tâm) & Data Lake
- **Cấu trúc:** Gồm 2 loại thành phần chính: (1) Một **kho dữ liệu trung tâm** lưu trạng thái hiện tại, và (2) Tập các thành phần độc lập thao tác trên kho dữ liệu đó.
- **Biến thể hiện đại:** **Data Lake** (kho lưu dữ liệu thô khổng lồ đa định dạng — nền tảng cho Batch Layer của Lambda Architecture ở Câu 17–18!).
- **Ưu điểm:** Chia sẻ dữ liệu lớn hiệu quả, tập trung hóa sao lưu/bảo mật/nhất quán.
- **Nhược điểm:** Kho trung tâm dễ thành điểm nghẽn (bottleneck) hoặc điểm lỗi đơn (SPOF); thay đổi schema ảnh hưởng nhiều thành phần.

---

### 2.4. Layered Style (Kiến trúc phân tầng)

**Bài toán & Động lực (Forces — Buschmann):** Hệ thống lớn cần phân rã để thay đổi mã nguồn không lan truyền, có thể hoán đổi từng phần, gom trách nhiệm tương tự để dễ hiểu/bảo trì, và dễ chia việc cho nhóm lập trình viên.

```mermaid
flowchart TB
    L3["Presentation Layer (Tầng Giao diện)<br/>UI Components (Forms, Dialogs) + Presentation Logic (Validation, Navigation)"]
    L2["Business Layer (Tầng Nghiệp vụ)<br/>Business Entities (DTO) + Business Components (Rules)<br/>+ Business Workflows + Service Interfaces"]
    L1["Data Layer (Tầng Dữ liệu)<br/>Data Access Components (ORM/ADO.NET) + Service Gateways (External APIs)"]

    L3 -- "Top-Down: Requests (Gọi dịch vụ tầng dưới)" --> L2
    L2 -- "Top-Down: Requests" --> L1
    L1 -. "Bottom-Up: Notifications (Sự kiện/Cảnh báo đi lên)" .-> L2
    L2 -. "Bottom-Up: Notifications" .-> L3
```

- **Quy tắc giao tiếp:**
  - **Top-Down (Requests):** Layer $N$ nhận yêu cầu, ủy thác tác vụ con xuống Layer $N-1 \dots \rightarrow$ Layer $1$.
  - **Bottom-Up (Notifications):** Bắt đầu từ Layer $1$ (VD: driver phát hiện tín hiệu) báo ngược lên tầng cao hơn.
- **Strict vs. Relaxed Layered:**
  - *Strict Layered:* Tầng $J$ **chỉ** được gọi trực tiếp tầng $J-1$ (phổ biến trong ngăn xếp giao thức mạng OSI/TCP-IP).
  - *Relaxed Layered:* Tầng cao hơn có thể gọi tắt xuống nhiều tầng dưới hơn (phổ biến trong hệ thống thông tin doanh nghiệp để giảm boilerplate/overhead).
- **3 kỹ thuật bổ trợ (Augmented Techniques):**
  1. **Layer Supertype:** Trích hành vi dùng chung vào 1 lớp cha cho mọi thành phần trong cùng tầng kế thừa.
  2. **Abstract Interface:** Định nghĩa interface trừu tượng cho từng thành phần mà tầng trên gọi.
  3. **Layer Facade:** Cung cấp **1 giao diện thống nhất duy nhất** cho cả tầng/subsystem thay vì lộ từng thành phần nhỏ.
- **Ưu điểm:** Hỗ trợ trừu tượng hóa tăng dần, dễ nâng cấp (sửa 1 tầng chỉ ảnh hưởng tối đa 2 tầng kề), dễ tái sử dụng/hoán đổi tầng, dễ test nhờ ranh giới rõ.
- **Nhược điểm:** Không phải hệ thống nào cũng chia tầng gọn; đánh đổi hiệu năng (nhiều bước chuyển tiếp); khó chọn mức trừu tượng hợp lý.

---

### 2.5. Tiered Style (Kiến trúc phân lớp vật lý / Triển khai đa tầng)

> **Phân biệt quan trọng hay bị hỏi thi:** **Layer** là phân chia **logic** trong mã nguồn; **Tier** là phân chia **vật lý** trên các máy chủ/node độc lập!

| Mô hình Tier | Mô tả triển khai | Khi nào dùng? |
| :--- | :--- | :--- |
| **Single-Tier (1-Tier)** | 1 máy tính làm tất cả (UI + Logic + DB). | Ứng dụng desktop cá nhân, prototype cục bộ. |
| **2-Tier** | Client ↔ Server (Web app ↔ Web server, hoặc Rich Client chứa hết logic ↔ Database server qua stored procedures). | Hệ thống nội bộ nhỏ, ít người dùng. |
| **3-Tier** | Client ↔ Web/App Server ↔ Database Server (có thể đặt **2 lớp Firewall**: Client–App và App–DB). | Chuẩn kinh điển của hầu hết hệ thống web doanh nghiệp. |
| **4-Tier** | Client ↔ Web Tier (vùng DMZ) ↔ Business/App Tier (API, email, reporting) ↔ Data Tier. | Khi yêu cầu bảo mật **cấm đặt logic nghiệp vụ ở vùng mạng biên (perimeter/DMZ)** hoặc muốn san tải tính toán nặng. |
| **Multi-Tier** | Phân tán ứng dụng qua nhiều máy chủ chuyên biệt. | Hệ thống doanh nghiệp lớn. |

- **Hai cụm máy chủ quan trọng kết hợp với Tiered:**
  - **Load-Balanced Cluster:** Cài cùng dịch vụ lên nhiều server chia tải. Hiệu quả và dễ mở rộng nhất khi dịch vụ **stateless**; nếu có trạng thái (*stateful*) phải dùng kỹ thuật *session affinity (sticky session)* hoặc đẩy session ra Redis.
  - **Failover Cluster:** Khi 1 server gặp sự cố, server dự phòng tự động tiếp quản (*active/passive failover*) đảm bảo tính sẵn sàng cao.
- **Lợi ích của Tier:** Tối ưu cấu hình phần cứng riêng cho từng tier, áp dụng chính sách bảo mật riêng, mở rộng/thay đổi độc lập, và đáp ứng yêu cầu pháp lý/địa lý (VD: đặt DB trong lãnh thổ quốc gia).

---

### 2.6. Event-Based Style / Implicit Invocation (Hướng sự kiện — Gọi ngầm định)
- **Cơ chế:** Thay vì gọi trực tiếp một hàm của module khác, component **phát (announce/broadcast)** một hoặc nhiều sự kiện (qua GUI event loop hoặc **Event Bus**). Các component khác **đăng ký quan tâm (register/subscribe)** một thủ tục gắn với sự kiện đó. Khi sự kiện phát sinh, hệ thống tự động gọi (*implicitly invoke*) toàn bộ thủ tục đã đăng ký.
- **Thành phần & Connectors:** Giao diện component gồm cả *procedures* và *events*; connectors bao gồm cả lời gọi thủ tục truyền thống lẫn liên kết giữa thông báo sự kiện và hàm xử lý.
- **Liên hệ:** Là nền tảng trực tiếp của **Event-Driven Architecture (Câu 13–16)** và **Event Bus trong Micro-Frontends (Câu 6)**.

---

### 2.7. Pipes and Filters Style (Đường ống và Bộ lọc)

```mermaid
flowchart LR
    IN["Input Stream<br/>/usr/share/dict/words"] --> F1["Filter 1<br/>grep purple"]
    F1 -- "Pipe (stdout->stdin)" --> F2["Filter 2<br/>awk length"]
    F2 -- "Pipe" --> F3["Filter 3<br/>sort -n"]
    F3 -- "Pipe" --> F4["Filter 4<br/>tail -n 1"]
    F4 -- "Pipe" --> F5["Filter 5<br/>cut + cowsay"]
```

- **Cấu trúc:** Mỗi *Filter* đọc luồng dữ liệu đầu vào, biến đổi tăng dần và xuất luồng đầu ra; *Pipe* truyền dữ liệu từ output port của filter này sang input port của filter kia.
- **3 ràng buộc chặt chẽ:**
  1. Các filter phải **độc lập tuyệt đối** — **không chia sẻ trạng thái (shared state)**.
  2. Filter **không biết danh tính** của filter đứng trước (*upstream*) hay đứng sau (*downstream*).
  3. Tính đúng đắn của kết quả không phụ thuộc thứ tự thực thi tăng dần giữa các filter.
- **Ưu điểm:** Tái sử dụng cao (ghép bất kỳ 2 filter miễn khớp định dạng dữ liệu), dễ bảo trì/thay thế/thêm filter mới, hỗ trợ **thực thi song song tự nhiên** (mỗi filter chạy như 1 task độc lập — VD: UNIX shell pipeline, Azure Cloud Pipes-and-Filters, data ETL).
- **Nhược điểm:** **Kém phù hợp với ứng dụng tương tác (interactive applications)** vì ép thiết kế mọi thứ theo dạng biến đổi luồng dữ liệu trọn gói.

---

### 2.8. Interpreter Organization (Kiến trúc Thông dịch)
- **Cấu trúc:** Gồm 2 khối chính:
  1. **Pseudo-program (Chương trình giả):** Mã chương trình cần thông dịch + trạng thái thực thi của nó (*activation record*).
  2. **Interpretation Engine (Bộ máy thông dịch):** Định nghĩa bộ thông dịch + trạng thái chạy hiện tại của bộ máy.
- **Ví dụ kinh điển:**
  - **Basic Rule-Based System** (hệ chuyên gia / rule engine tách luật nghiệp vụ khỏi code cứng).
  - **Java Virtual Machine (JVM):** Thu hẹp khoảng cách giữa máy tính trừu tượng mà ngữ nghĩa ngôn ngữ kỳ vọng và phần cứng thật bên dưới → đạt tính khả chuyển (*"Write once, run anywhere"*).

---

### 2.9. Monolithic Architecture Style vs. Microservices Architecture Style

| Tiêu chí | Monolithic Architecture | Microservices Architecture |
| :--- | :--- | :--- |
| **Cấu trúc triển khai** | Toàn bộ chức năng đóng gói & deploy thành **1 đơn vị duy nhất** (1 process/artifact, thường chung 1 DB). | Chia thành nhiều **dịch vụ nhỏ, tự trị**, deploy độc lập, **Database-per-Service**, giao tiếp qua mạng (REST/gRPC/Broker). |
| **Ưu điểm** | Đơn giản lúc khởi đầu, dễ debug/test nội bộ, ACID transaction dễ, độ trễ gọi hàm nội bộ cực thấp. | Scale độc lập từng dịch vụ, triển khai độc lập cho nhiều team, cô lập lỗi, tự do công nghệ. |
| **Nhược điểm** | Khó scale riêng phần nóng, codebase lớn khó bảo trì, 1 lỗi nhỏ dễ sập cả app, deploy lại toàn bộ. | Phức tạp DevOps/mạng, độ trễ IPC, giao dịch phân tán (Saga), cần Observability mạnh. |

---

## 3. Liên hệ với bài thi vấn đáp & Câu hỏi tự kiểm tra
1. Phân biệt rõ **Layer** (tầng logic) và **Tier** (lớp triển khai vật lý). Khi nào nên chọn **4-Tier** thay vì **3-Tier**?
2. So sánh **OO / Data Abstraction** với **Event-Based (Implicit Invocation)** và **Pipes-and-Filters** về mức độ phụ thuộc danh tính (*coupling*).
3. Nêu 3 ràng buộc bắt buộc của **Pipes and Filters** và giải thích vì sao phong cách này khó dùng cho ứng dụng tương tác GUI.
4. Tại sao **Load-Balanced Cluster** lại hoạt động tốt nhất với các dịch vụ **stateless**? Nếu bắt buộc stateful thì xử lý thế nào?
