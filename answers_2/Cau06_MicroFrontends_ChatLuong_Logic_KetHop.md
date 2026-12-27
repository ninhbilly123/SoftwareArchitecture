# Câu 6 — Micro-Frontends: Đặc tính chất lượng, Kiểm thử, Góc nhìn logic & Kết hợp/Giao tiếp *(Bản bám sát 5 Slide)*

> **Đề bài:** Liệt kê các đặc tính chất lượng mong muốn đạt được với kiến trúc Micro-Frontends trong bài thực hành. Giải thích phương pháp kiểm tra các đặc tính chất lượng này. Vẽ sơ đồ góc nhìn logic và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của kiến trúc Micro-Frontends trong bài thực hành. Giải thích cách kết hợp các giao diện trong sơ đồ. Giải thích cách giao tiếp giữa các giao diện trong sơ đồ. *(Sinh viên nộp kèm bản in giao diện của một số Micro-Frontend, và một số giao diện tổng hợp của toàn hệ thống.)*

**Định vị lý thuyết theo 5 Slide:**
- **Phong cách nền tảng (Slide 04):** Mở rộng tư tưởng *Microservices* lên tầng *Presentation Layer*, kết hợp **Event-Based Style / Implicit Invocation** (giao tiếp qua `CustomEvent` Event Bus) và *Client-Server* tới BFF/API Gateway.
- **Góc nhìn (Slide 01, 03, 05):** *Logical View* (4+1) / *Functional Viewpoint* (Rozanski & Woods) / *Component-and-Connector (C&C) View — Publish-Subscribe Style* (`announce` / `listen` roles) + *Allocation — Work Assignment* (mỗi team sở hữu 1 MFE).
- **Demo chạy được:** [micro_frontends_demo.html](../demos/micro_frontends_demo.html).

---

## 1. Các đặc tính chất lượng mong muốn, Tactics (Slide 02) & Phương pháp kiểm tra

| Đặc tính chất lượng (ISO 25010) | Mục tiêu đo lường (Response Measure) | Architectural Tactics (Slide 02) | Phương pháp & Công cụ kiểm tra |
| :--- | :--- | :--- | :--- |
| **1. Deployability & Modifiability** | Build & deploy độc lập 1 MFE (`mfe-cart`) `< 3 phút` không rebuild App Shell hay MFE khác. | *Reduce Size*, *Increase Cohesion*, *Reduce Coupling*, *Defer Binding* (runtime Module Federation / Import Map). | Sửa 1 nút trong `mfe-cart`, chạy CI/CD → xác minh chỉ `remoteEntry.js` của `mfe-cart` đổi, App Shell vẫn nạp bản mới. |
| **2. Availability / Fault & Style Isolation** | Lỗi JS hoặc CSS ở 1 MFE không làm sập trang hay vỡ layout MFE khác. | *Detect Faults (Error Boundary)*, *Prevent Faults (Exception containment)*, *Separate Entities* (Shadow DOM). | Throw exception giả lập trong `mfe-cart` → kiểm tra `mfe-catalog` vẫn hoạt động; dùng DevTools inspect Shadow DOM xác nhận CSS không rò rỉ. |
| **3. Technology Agnosticism (Portability / Evolution)** | Các team dùng framework khác nhau (React, Vue, Web Component) trong cùng portal. | *Abstract Interface* (Web Components / Custom Elements contract), *Plug-in Architecture* (Slide 01). | Tích hợp đa framework trong App Shell và chạy E2E test bằng **Playwright / Cypress**. |
| **4. Performance** | LCP `< 2.5s`, CLS `< 0.1`, không tải trùng thư viện dùng chung (`react` singleton). | *Reduce Overhead* (lazy-load theo route, shared singleton), *Multiple copies of data* (CDN). | **Google Lighthouse**, **WebPageTest**, **Vite/Webpack Bundle Analyzer**, **Pingdom**. |
| **5. Usability (UX Consistency)** | Toàn bộ MFE đồng nhất màu sắc, font, spacing như 1 ứng dụng duy nhất; hỗ trợ phản hồi mượt (*System Model*: loading skeleton). | *Maintain System Model* (skeleton/progress), Design System dùng chung. | **Storybook** + **Playwright visual regression** so khớp giao diện giữa các MFE. |

### Ví dụ Quality Attribute Scenario chuẩn 6 phần (Slide 02)
- **Loại kịch bản:** *Exploratory Scenario (Fault Isolation / Availability)*
  1. **Stimulus Source:** Lỗi runtime JS do bản phát hành mới hoặc lỗi mạng CDN.
  2. **Stimulus:** `mfe-cart` ném lỗi không bắt được (*unhandled exception*) hoặc không tải được `remoteEntry.js`.
  3. **Environment:** Người dùng đang duyệt trang mua sắm ShopMini bình thường.
  4. **Artifact:** App Shell và các Micro-Frontend đang hiển thị.
  5. **Response:** *Error Boundary* cô lập lỗi, hiển thị thông báo fallback thân thiện tại vùng giỏ hàng; `mfe-header` và `mfe-catalog` không bị ảnh hưởng.
  6. **Response Measure:** Thời gian hiển thị fallback `< 1s`, `100%` chức năng `mfe-catalog` vẫn hoạt động bình thường.

**Design Rationale (`{Elements, Form, Rationale}` — Slide 01):** Chỉ chọn Micro-Frontends khi có nhiều nhóm FE độc lập phát triển 1 portal lớn hoặc di trú dần (*incremental migration*) từ framework cũ. Nếu chỉ có 1 nhóm nhỏ thì Frontend Monolith đơn giản, nhẹ bundle và dễ nhất quán UX hơn.

---

## 2. Sơ đồ góc nhìn logic (Functional Viewpoint / C&C View — Publish-Subscribe)

```mermaid
flowchart TB
    USER["Người dùng (Web Browser)"]

    subgraph Shell["App Shell / Host Container (React + Vite + Module Federation)"]
        ROUTER["Router & Layout Shell<br/>(React Router / Single-SPA)"]
        BUS[["Client Event Bus Connector<br/>(window.CustomEvent / BroadcastChannel)<br/>Style: Implicit Invocation (Pub-Sub)"]]
        EB["Error Boundary & Loading Skeleton<br/>(Tactic: Fault Isolation + System Model)"]
    end

    subgraph MFEs["Các Micro-Frontends độc lập (Work Assignment: Team A, B, C)"]
        MFE_H["MFE Header / Auth<br/>(Web Component / React)<br/>Đăng nhập, badge giỏ hàng"]
        MFE_C["MFE Catalog<br/>(React + TypeScript)<br/>Danh sách & lọc sản phẩm"]
        MFE_CART["MFE Cart<br/>(Vue 3 / Web Component)<br/>Giỏ hàng, tính tổng tiền"]
        MFE_ORD["MFE Order / Checkout<br/>(React + TypeScript)<br/>Thanh toán & lịch sử đơn"]
    end

    subgraph Shared["Common Processing / Shared UI Kit"]
        DS["Design System / UI Tokens<br/>(CSS Variables / Tailwind / Storybook)"]
    end

    subgraph Backend["Backend APIs (Client-Server qua API Gateway / BFF)"]
        GW["API Gateway (Kong / Nginx)"]
        API_P["Product API"]
        API_O["Order API"]
    end

    USER --> ROUTER --> EB
    EB --> MFE_H & MFE_C & MFE_CART & MFE_ORD

    MFE_C -. "Publish Port -> Announce: mfe:cart:add" .-> BUS
    BUS -. "Listen -> Subscribe Port: mfe:cart:add" .-> MFE_CART
    MFE_CART -. "Publish Port -> Announce: mfe:cart:updated" .-> BUS
    BUS -. "Listen -> Subscribe Port: mfe:cart:updated" .-> MFE_H

    DS -. "Shared theme/tokens" .-> MFEs
    MFE_C --> GW --> API_P
    MFE_CART & MFE_ORD --> GW --> API_O
```

---

## 3. Giải thích cách kết hợp các giao diện (UI Composition)

Có 3 thời điểm kết hợp; bài thực hành ưu tiên **Client-Side Run-time Composition** (*Defer Binding* — Slide 02) để giữ trọn khả năng triển khai độc lập:

| Kỹ thuật kết hợp | HOW (Cơ chế) | Đánh đổi (Rationale) |
| :--- | :--- | :--- |
| **1. Client-side — Module Federation (Vite / Webpack 5)** | Mỗi MFE build `remoteEntry.js` riêng đặt trên CDN; App Shell lazy-import lúc chạy và chia sẻ dependency singleton (`react`). | Deploy hoàn toàn độc lập, tối ưu bundle nhờ share lib; cần quản lý version range singleton cẩn thận. |
| **2. Client-side — Web Components + Shadow DOM** *(trong demo HTML)* | Mỗi MFE đóng gói thành custom element (`<mfe-header>`, `<mfe-catalog>`, `<mfe-cart>`). Shadow DOM **cô lập CSS tuyệt đối** ở mức trình duyệt. | Độc lập framework hoàn toàn (React/Vue/Angular đều nhúng được), an toàn style. |
| **3. Server-side / Edge Composition (SSR / ESI / Nginx SSI)** | Server ghép mảnh HTML của từng MFE trước khi trả trình duyệt. | Tốt cho SEO và FCP nhưng độ phức tạp server cao hơn. |
| **4. Build-time Composition (npm package)** | Cài MFE như thư viện npm rồi build chung vào Shell. | Đơn giản nhưng **mất deploy độc lập** (không khuyến khích). |

---

## 4. Giải thích cách giao tiếp giữa các giao diện (Inter-MFE Communication)

Áp dụng **Event-Based Style / Implicit Invocation (Slide 04)** và Tactic **Reduce Coupling (Slide 02)** — các MFE **không import trực tiếp mã nguồn hay global Redux store** của nhau:
1. **`window.CustomEvent` (Pub-Sub Event Bus — dùng chính trong demo):**
   - `MFE Catalog` (*announce*): phát `mfe:cart:add` với payload `{ id, name, price }`.
   - `MFE Cart` (*listen*): nhận `mfe:cart:add`, cập nhật danh sách rồi phát `mfe:cart:updated` mang `{ totalItems, totalPrice }`.
   - `MFE Header` (*listen*): nhận `mfe:cart:updated`, cập nhật badge số lượng.
2. **URL / Route / Query Params:** Truyền ngữ cảnh chia sẻ/bookmark được (`/catalog?category=keyboard`).
3. **`BroadcastChannel` / `HttpOnly Cookie` qua BFF:** Đồng bộ trạng thái nhẹ (theme, ngôn ngữ) giữa các tab và chia sẻ phiên đăng nhập an toàn chống XSS.
4. **Shared Backend / BFF API:** Dữ liệu nghiệp vụ thật (giỏ hàng, tồn kho) luôn đối chiếu từ Backend.

---

## 5. Minh họa giao diện từng MFE & giao diện tổng hợp (Bản in đính kèm)

```text
[Giao diện riêng] MFE Catalog                 [Giao diện riêng] MFE Cart
+------------------------------+              +-----------------------------+
| Ban phim co K2  1.200.000 d  |              | Ban phim co K2 x1 1.200.000 |
| [+ Them vao gio]             |              | Tong: 1.200.000 VND         |
| Chuot khong day   550.000 d  |              | [Xoa gio hang]              |
| [+ Them vao gio]             |              +-----------------------------+
+------------------------------+

[Giao diện tổng hợp toàn hệ thống — ShopMini App Shell]
+===========================================================================+
| ShopMini App Shell  [Host Container]    User: student01 | Gio hang [ 1 ]  | <-- MFE Header
+===========================================================================+
| MFE CATALOG (Shadow DOM - Team A)      | MFE CART (Shadow DOM - Team B)   |
| +------------------------------------+ | +------------------------------+ |
| | Ban phim co K2     [+ Them vao gio]| | | Ban phim co K2 x1 1.200.000  | |
| | Chuot khong day    [+ Them vao gio]| | | Tong: 1.200.000 VND          | |
| | Man hinh 27 inch   [+ Them vao gio]| | | [Xoa gio hang]               | |
| +------------------------------------+ | +------------------------------+ |
+---------------------------------------------------------------------------+
| Event Bus Log (Implicit Invocation):                                      |
| [10:20:01] mfe:cart:add     -> {"id":"P001","name":"Ban phim co K2",...}  |
| [10:20:01] mfe:cart:updated -> {"totalItems":1,"totalPrice":1200000}      |
+===========================================================================+
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **5 Quality Attributes & Tactics (Slide 02):** Deployability/Modifiability (*Reduce Coupling, Defer Binding*), Fault & Style Isolation (*Error Boundary, Shadow DOM*), Technology Agnosticism (*Plug-in/Abstract Interface*), Performance (*Lazy load, Singleton, CDN*), Usability (*Design System, System Model skeleton*).
2. **QA Scenario mẫu (6 phần):** `mfe-cart` crash → Error Boundary hiện fallback `<1s`, `mfe-catalog` 100% bình thường.
3. **Logical View (Functional Viewpoint / C&C Pub-Sub):** App Shell (Router + Error Boundary + Event Bus) nạp `MFE Header`, `MFE Catalog`, `MFE Cart`, `MFE Order` + Shared Design System → API Gateway.
4. **Kết hợp (Composition):** Runtime Client-side bằng **Module Federation (`remoteEntry.js`)** hoặc **Web Components + Shadow DOM** (ưu tiên hơn build-time vì giữ deploy độc lập).
5. **Giao tiếp (Implicit Invocation — Slide 04):** `window.CustomEvent` (`mfe:cart:add` → `mfe:cart:updated`), URL params, `BroadcastChannel`/BFF `HttpOnly Cookie`.

## Checklist tài liệu in cần nộp kèm (Câu 6)
- [ ] Bản in giao diện riêng của một số Micro-Frontend (`MFE Catalog`, `MFE Cart`...).
- [ ] Bản in giao diện tổng hợp toàn hệ thống (App Shell + các MFE + Event Bus log từ `demos/micro_frontends_demo.html`).
