# Bài 02 — Đặc Tính Chất Lượng & Chiến Thuật Kiến Trúc (Quality Attributes & Tactics)

> **Nguồn:** `Slide/02. Quality Attributes.pdf` — GV. TS. Ngô Huy Biên (Khoa CNTT, ĐH Khoa học Tự nhiên — ĐHQG-HCM).  
> **Mục tiêu bài học:** Khai thác và tài liệu hóa chính xác yêu cầu phi chức năng bằng *Quality Attribute Scenarios*, đồng thời biết vận dụng *Architectural Tactics* (chiến thuật kiến trúc) và công cụ đo kiểm để đạt được các đặc tính chất lượng mong muốn.

---

## 1. Chức năng (Functionality) vs. Yêu cầu chất lượng (Quality Requirements)

- **Functionality:** Khả năng hệ thống làm đúng công việc được giao (VD Facebook: *Registration, Login, Profile, Posts, Timeline, Friends, Likes, Comments, Images, Videos*).
- **Sự thật thú vị về Kiến trúc:** Nếu *chỉ có chức năng* là quan trọng, ta thậm chí không cần chia nhỏ cấu trúc — một khối monolith duy nhất không cấu trúc bên trong vẫn chạy đúng chức năng!
- **Lý do tồn tại của Kiến trúc phần mềm:** Chức năng độc lập với cấu trúc, nhưng **chất lượng (Scalability, Availability, Performance, Security, Modifiability, Extensibility...)** phụ thuộc trực tiếp vào cấu trúc kiến trúc.
  > *"Nếu một hệ thống phức tạp không đáp ứng được yêu cầu chất lượng, nó trở nên vô dụng."*

### Bài tập điển hình trên lớp — Scalability
- **Đề bài:** Hệ thống chịu **200,000 requests trong 5 phút** ($\approx 667\ \text{req/s}$).
- **Cách kiểm thử:** Dùng **Apache JMeter** (tạo tải), **Pingdom** (theo dõi thời gian phản hồi/uptime).
- **Cách đạt được:** **Load Balancing** (Nginx, HAProxy) + **Caching** (Redis, Memcached) + nhiều Web Servers stateless + Database Server.

---

## 2. Từ "Mục tiêu chất lượng mơ hồ" đến "Kịch bản đo lường được"

### 2.1. Vấn đề của các mục tiêu chung chung (Quality Goals)
Những câu như *"Hệ thống phải bền vững"*, *"Hệ thống dễ sửa đổi"*, *"Hiệu năng chấp nhận được"* là **quá mơ hồ** (giống bức tranh ảo giác *Con Thỏ hay Con Vịt — Rabbit or Duck*, mỗi người hiểu một kiểu) nên **không đủ cơ sở để thiết kế hay đánh giá kiến trúc**.

### 2.2. Đặc trưng hóa thuộc tính chất lượng (Quality Attribute Characterizations)
Để đo lường được, mỗi thuộc tính cần trả lời 3 câu hỏi:
1. **External Stimuli (Kích thích bên ngoài):** Sự kiện nào tác động buộc kiến trúc phải phản hồi? *(VD Performance: request/ngắt/phím bấm; Modifiability: yêu cầu thay đổi phần mềm).*
2. **Measurable Response (Phản hồi đo được):** Tiêu chí định lượng nào xác nhận đạt hay trượt? *(VD Performance: latency, throughput; Modifiability: số component bị ảnh hưởng & số giờ/người công sức).*
3. **Key Architectural Decisions (Quyết định kiến trúc then chốt):** Các thành phần, connector, cơ chế nào tác động trực tiếp? *(VD Performance: concurrency, scheduling, caching; Modifiability: đóng gói, tầng gián tiếp).*

**Lợi ích:** Làm cơ sở để đặt câu hỏi khai thác yêu cầu (**Requirements Elicitation** — vị trí phần cứng, băng thông mạng, đồng bộ hay bất đồng bộ, firewall đặt đâu, dữ liệu nào được cache, tải đồng thời bao nhiêu...).

---

## 3. Kịch bản thuộc tính chất lượng (Quality Attribute Scenarios)

### 3.1. Ba loại kịch bản (ATAM — Kazman, Klein & Clements)
| Loại kịch bản | Ý nghĩa | Ví dụ |
| :--- | :--- | :--- |
| **1. Use Case Scenarios** | Tương tác thông thường của người dùng với hệ thống đang chạy. | Người dùng đổi đồ thị ngang sang dọc và biểu đồ vẽ lại trong `<= 1s` (Performance). |
| **2. Growth Scenarios** | Thay đổi / tăng trưởng dự kiến trong tương lai gần. | Số lượng đối tượng theo dõi tăng gấp đôi nhưng độ trễ vẫn `<= 200ms`; nâng cấp OS mới tốn `< 1 person-year`. |
| **3. Exploratory Scenarios** | Kịch bản cực đoan / đẩy giới hạn (stress test kiến trúc). | Nâng availability từ `98%` lên `99.999%`; **một nửa số server bị sập** lúc chạy bình thường nhưng hệ thống vẫn hoạt động! |

### 3.2. Cấu trúc 6 thành phần chuẩn của một Quality Attribute Scenario (Bass et al.)

```mermaid
flowchart LR
    SRC["1. Stimulus Source<br/>(Nguồn kích thích:<br/>User, Hệ thống ngoài, Lỗi nội bộ)"]
    STIM["2. Stimulus<br/>(Kích thích:<br/>Request, Crash, Thay đổi code)"]
    ENV["3. Environment<br/>(Môi trường:<br/>Normal, Peak load, Degraded)"]
    ART["4. Artifact<br/>(Thành phần bị tác động:<br/>Toàn hệ thống, Service, DB)"]
    RESP["5. Response<br/>(Phản hồi của hệ thống:<br/>Ghi log, Chuyển dự phòng, Trả kết quả)"]
    MEAS["6. Response Measure<br/>(Độ đo định lượng:<br/>p95 < 200ms, Downtime < 5s, <= 2 ngày công)"]

    SRC --> STIM --> ART
    ENV -. "Ngữ cảnh xảy ra" .-> ART
    ART --> RESP --> MEAS
```

**Ví dụ áp dụng 6 phần cho Availability:**
- *Source:* Internal/External fault — *Stimulus:* `payment-service` đột ngột crash — *Environment:* Đang vận hành giờ cao điểm — *Artifact:* `Order` & `Payment` subsystem — *Response:* Phát hiện lỗi qua Timeout/Circuit Breaker, hoàn tồn kho (Saga), báo lỗi thân thiện, không sập `product-service` — *Measure:* Phát hiện & fail-fast `< 2s`, hệ thống còn lại uptime `>= 99.9%`.

---

## 4. Chiến thuật Kiến trúc (Architectural Tactics) cho 7 Đặc tính Chất lượng

> **Định nghĩa:** **Tactic (Chiến thuật)** là một quyết định thiết kế nguyên thủy tác động trực tiếp lên phản hồi của một thuộc tính chất lượng. Nếu chưa có sẵn *Pattern*, kiến trúc sư kết hợp các *Tactics* để dựng giải pháp từ nguyên lý gốc (*first principles*).

### 4.1. Availability (Tính sẵn sàng)
- **Khái niệm:** Hệ thống luôn sẵn sàng thực hiện nhiệm vụ khi cần. Công thức kinh điển:
  $$\text{Availability} = \frac{\text{MTBF}}{\text{MTBF} + \text{MTTR}}$$
  *(MTBF: Mean Time Between Failure — thời gian trung bình giữa 2 lần hỏng; MTTR: Mean Time To Recovery — thời gian trung bình để khôi phục).*
- **3 nhóm Tactics:**
  1. **Detect Faults (Phát hiện lỗi):** *Ping/echo*, *Monitor*, *Heartbeat*, *Timeout*.
  2. **Recover from Faults (Khôi phục lỗi):** *Active redundancy (hot spare — chạy song song)*, *Passive redundancy (warm spare — chờ thay thế)*, *Rollback*, *Retry*.
  3. **Prevent Faults (Ngăn ngừa lỗi):** *Transactions (ACID)*, *Exception prevention*.
- **Công cụ kiểm tra:** UptimeRobot, Pingdom, Apache JMeter.

### 4.2. Performance (Hiệu năng)
- **Khái niệm:** Khả năng đáp ứng yêu cầu về **thời gian** (latency, throughput, jitter).
- **2 nhóm Tactics:**
  1. **Control Resource Demand (Kiểm soát nhu cầu tài nguyên):** *Manage sampling rate*, *Limit event response*, *Prioritize events*, *Reduce overhead*, *Bound execution times*, *Increase resource efficiency*.
  2. **Manage Resources (Quản lý tài nguyên):** *Increase resources* (scale-up/out), *Introduce concurrency* (đa luồng/bất đồng bộ), *Maintain multiple copies of computations* (load balancing/replicas), *Maintain multiple copies of data* (caching/read replicas), *Bound queue sizes*, *Schedule resources*.
- **Công cụ kiểm tra:** Android Studio Profiler, Apple Instruments, **Locust** (Python load testing), JMeter, k6.

### 4.3. Security (Bảo mật)
- **3 trụ cột CIA:**
  - **Confidentiality (Bảo mật):** Chống truy cập trái phép (VD: hacker không đọc được hồ sơ thuế).
  - **Integrity (Toàn vẹn):** Chống sửa đổi trái phép (VD: điểm số không bị sửa sau khi giảng viên chấm).
  - **Availability (Sẵn sàng):** Người dùng hợp pháp vẫn dùng được (VD: chống DDoS).
- **3 đặc tính hỗ trợ CIA:**
  - **Authentication (Xác thực):** Xác minh danh tính đúng như khai báo.
  - **Authorization (Phân quyền):** Cấp quyền thực hiện thao tác cụ thể.
  - **Nonrepudiation (Chống chối bỏ):** Bên gửi không thể chối đã gửi, bên nhận không thể chối đã nhận (chữ ký số, audit log).
- **3 nhóm Tactics:**
  1. **Detect Attacks:** *Detect service denial*, *Verify message integrity* (hash/HMAC/chữ ký số).
  2. **Resist Attacks:** *Authenticate actors*, *Authorize actors*, *Limit access* (firewall/network policy), *Limit exposure* (DMZ/giảm bề mặt), *Encrypt data* (TLS/AES), *Separate entities* (cô lập container/VM).
  3. **React to Attacks:** *Revoke access*, *Lock computer/account*, *Inform actors* (alerting).
- **Công cụ kiểm tra:** Acunetix, các công cụ trong danh mục OWASP Vulnerability Scanning Tools (OWASP ZAP, Trivy...).

### 4.4. Modifiability (Khả năng sửa đổi)
- **Khái niệm:** Tập trung vào **chi phí và rủi ro** khi thực hiện thay đổi.
- **4 nhóm Tactics cốt lõi:**
  1. **Reduce Size of a Module:** Chia nhỏ module lớn (Split module).
  2. **Increase Cohesion (Tăng độ gắn kết):** Gom trách nhiệm liên quan về cùng chỗ, tách trách nhiệm không liên quan.
  3. **Reduce Coupling (Giảm sự phụ thuộc):** Đóng gói (encapsulate), dùng tầng trung gian (*intermediary* / interface / broker), hạn chế phụ thuộc trực tiếp.
  4. **Defer Binding (Trì hoãn thời điểm gắn kết):** Cấu hình ngoài file `.env`/ConfigMap, Dependency Injection, Plug-in/Dynamic loading để đổi hành vi mà không cần biên dịch lại.

### 4.5. Testability (Khả năng kiểm thử)
- **Khái niệm:** Mức độ dễ dàng khiến phần mềm **bộc lộ lỗi nhanh nhất** trong quá trình kiểm thử.
- **2 nhóm Tactics:**
  1. **Control and Observe System State:** *Specialized interfaces* (mở API test/inspect state), *Abstract data sources* (dễ mock DB/service ngoài).
  2. **Limit Complexity:** *Limit structural complexity* (tránh phụ thuộc vòng tròn), *Limit nondeterminism* (giảm tính ngẫu nhiên/phụ thuộc đồng hồ hệ thống).

### 4.6. Deployability (Khả năng triển khai)
- **Khái niệm:** Phần mềm có thể được đưa vào môi trường chạy trong thời gian và công sức **dự đoán được và chấp nhận được**.
- **Tactics chính:** Quản lý chuỗi triển khai (CI/CD pipeline, container hóa Docker/K8s), quản lý phụ thuộc rõ ràng, rollback nhanh (Blue-Green / Canary / Rolling Update), tách cấu hình khỏi mã nguồn.

### 4.7. Usability (Tính khả dụng)
- **Khái niệm:** Mức độ dễ dàng để người dùng hoàn thành tác vụ và mức độ hệ thống hỗ trợ người dùng.
- **Tactics chính:** Hỗ trợ sáng kiến người dùng (*Cancel, Undo, Pause/Resume, Aggregate*) và hỗ trợ sáng kiến hệ thống thông qua **3 mô hình nội tại**:
  1. **Maintain Task Model:** Hệ thống đoán ngữ cảnh người dùng đang làm (VD: gợi ý tìm kiếm type-ahead, tự sửa chính tả).
  2. **Maintain User Model:** Ghi nhớ thói quen/năng lực người dùng (VD: app học ngoại ngữ tạo bài tập cho phần hay sai, tùy biến giao diện cá nhân).
  3. **Maintain System Model:** Tự ước lượng hành vi bản thân để phản hồi (VD: thanh tiến độ progress bar dự đoán thời gian hoàn thành).

---

## 5. Mô hình chất lượng chuẩn quốc tế — ISO/IEC 25010 (SQuaRE)

Ngoài 7 thuộc tính trọng tâm trên, chuẩn **ISO/IEC 25010** phân loại đầy đủ 8 nhóm đặc tính chất lượng sản phẩm phần mềm:
1. *Functional Suitability* (Tính phù hợp chức năng)
2. *Performance Efficiency* (Hiệu năng)
3. *Compatibility* (Tính tương thích & liên tác — Interoperability)
4. *Usability* (Tính khả dụng)
5. *Reliability* (Độ tin cậy — Availability, Fault Tolerance, Recoverability)
6. *Security* (Bảo mật)
7. *Maintainability* (Khả năng bảo trì — Modularity, Reusability, Modifiability, Testability)
8. *Portability* (Tính khả chuyển — Adaptability, Installability, Replaceability)

---

## 6. Liên hệ với bài thi vấn đáp & Câu hỏi tự kiểm tra
- **Liên hệ trực tiếp:** Mọi câu hỏi yêu cầu *"Liệt kê các đặc tính chất lượng và phương pháp kiểm tra"* (**Câu 1, 6, 8, 9, 13, 17, 19**) sẽ ghi điểm tối đa nếu bạn diễn đạt mục tiêu dưới dạng **Quality Attribute Scenario (có số đo cụ thể)** và gọi đúng tên **Architectural Tactics** (VD: *Timeout + Active Redundancy + Rollback* cho Availability; *Maintain multiple copies of data = Caching* cho Performance; *Defer Binding* cho Modifiability).
- **Câu hỏi tự kiểm tra:**
  1. Nêu đủ 6 thành phần của một Quality Attribute Scenario và viết thử 1 kịch bản cho hệ thống thực hành của bạn.
  2. Phân biệt *Use Case Scenario*, *Growth Scenario* và *Exploratory Scenario*.
  3. Nêu sự khác nhau giữa **Authentication**, **Authorization** và **Nonrepudiation**.
  4. Giải thích công thức tính Availability theo MTBF và MTTR; làm thế nào giảm MTTR trong Microservices?
