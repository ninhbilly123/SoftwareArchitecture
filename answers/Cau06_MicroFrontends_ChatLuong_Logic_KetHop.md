# Câu 6 — Micro-Frontends: Đặc tính chất lượng, Kiểm thử, Góc nhìn logic & Kết hợp/Giao tiếp

> **Đề bài:** Liệt kê các đặc tính chất lượng mong muốn đạt được với kiến trúc Micro-Frontends trong bài thực hành. Giải thích phương pháp kiểm tra các đặc tính chất lượng này. Vẽ sơ đồ góc nhìn logic và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của kiến trúc Micro-Frontends trong bài thực hành. Giải thích cách kết hợp các giao diện trong sơ đồ. Giải thích cách giao tiếp giữa các giao diện trong sơ đồ. *(Sinh viên nộp kèm bản in giao diện của một số Micro-Frontend, và một số giao diện tổng hợp của toàn hệ thống.)*

**Demo chạy được trực tiếp trên trình duyệt:** [micro_frontends_demo.html](../demos/micro_frontends_demo.html) (mở file bằng Chrome/Firefox — minh họa App Shell + 3 Micro-Frontend cô lập CSS bằng Web Components / Shadow DOM, giao tiếp qua `CustomEvent` kèm Event Bus log trực tiếp).

---

## 1. Các đặc tính chất lượng mong muốn & Phương pháp kiểm tra

| Đặc tính chất lượng | WHAT (Định nghĩa & Mục tiêu) | WHY (Lợi ích trong Micro-Frontends) | Phương pháp & Công cụ kiểm tra |
| :--- | :--- | :--- | :--- |
| **1. Phát triển & Triển khai độc lập (Independent Deployability)** | Mỗi team build/deploy 1 MFE (VD: `mfe-cart`) mà không rebuild App Shell hay MFE khác. | Tránh "nút thắt" repo monolith FE lớn; phát hành tính năng nhanh hơn. | **CI/CD test:** Sửa UI trong `mfe-cart`, chạy pipeline → xác minh chỉ artifact `remoteEntry.js` của `mfe-cart` thay đổi; Shell vẫn load bản mới. |
| **2. Cô lập lỗi & CSS (Fault & Style Isolation)** | Lỗi JS hoặc CSS ở 1 MFE không làm sập trang hay vỡ giao diện MFE khác. | Tăng độ ổn định UX; ngăn xung đột selector `.btn`, `.card`. | **Error Boundary + Shadow DOM test:** Cố tình throw exception trong `mfe-cart` → kiểm tra `mfe-catalog` vẫn hoạt động bình thường; inspect DOM bằng DevTools kiểm tra CSS không rò rỉ. |
| **3. Tự chủ công nghệ (Technology Agnosticism)** | Các team có thể chọn framework phù hợp (React, Vue, Web Component). | Dễ nâng cấp dần (incremental migration) hệ thống cũ. | Chạy tích hợp nhiều framework trong cùng App Shell và kiểm thử E2E bằng **Playwright / Cypress**. |
| **4. Hiệu năng tải trang (Performance)** | LCP < 2.5s, CLS < 0.1, tải lazy theo route để giảm bundle ban đầu. | Tránh tải thừa code của các trang người dùng chưa mở. | **Google Lighthouse**, **WebPageTest**, **Webpack/Vite Bundle Analyzer** (kiểm tra share dependency `react` không bị tải trùng 2 lần). |
| **5. Tính nhất quán trải nghiệm (UX Consistency)** | Toàn bộ MFE dùng chung màu sắc, font, spacing, button. | Người dùng cảm giác là **1 ứng dụng duy nhất**. | **Storybook** + **Chromatic / Playwright visual regression** đối chiếu screenshot các MFE. |

**WHEN áp dụng:** Khi nhiều team frontend độc lập cùng phát triển 1 portal lớn (thương mại điện tử, dashboard doanh nghiệp) hoặc đang di trú dần từ framework cũ sang mới. *(Không nên dùng cho web nhỏ 1 team vì tăng độ phức tạp build/bundle).*

---

## 2. Sơ đồ góc nhìn logic (Logical View)

```mermaid
flowchart TB
    USER["Người dùng (Web Browser)"]

    subgraph Shell["App Shell / Host Container (React + Vite + Module Federation)"]
        ROUTER["Router & Layout Shell<br/>(React Router / Single-SPA)"]
        BUS["Client Event Bus / Contract<br/>(window.CustomEvent / BroadcastChannel)"]
        EB["Error Boundary & Loading Fallback<br/>(Cô lập sự cố từng MFE)"]
    end

    subgraph MFEs["Các Micro-Frontends độc lập (Isolated Bundles)"]
        MFE_H["MFE Header / Auth<br/>(Web Component / React)<br/>Đăng nhập, badge giỏ hàng"]
        MFE_C["MFE Catalog<br/>(React + TypeScript)<br/>Danh sách & lọc sản phẩm"]
        MFE_CART["MFE Cart<br/>(Vue 3 / Web Component)<br/>Giỏ hàng, tính tổng tiền"]
        MFE_ORD["MFE Order / Checkout<br/>(React + TypeScript)<br/>Thanh toán & lịch sử đơn"]
    end

    subgraph Shared["Tài nguyên dùng chung (Shared Packages)"]
        DS["Design System / UI Kit<br/>(CSS Tokens / Tailwind / Storybook)"]
    end

    subgraph Backend["Backend APIs (qua BFF / API Gateway)"]
        GW["API Gateway (Kong / Nginx)"]
        API_P["Product API"]
        API_O["Order API"]
    end

    USER --> ROUTER
    ROUTER --> EB
    EB --> MFE_H
    EB --> MFE_C
    EB --> MFE_CART
    EB --> MFE_ORD

    MFE_C -. "emit mfe:cart:add" .-> BUS
    BUS -. "listen mfe:cart:add" .-> MFE_CART
    MFE_CART -. "emit mfe:cart:updated" .-> BUS
    BUS -. "listen mfe:cart:updated" .-> MFE_H

    DS -. "Shared theme/tokens" .-> MFEs
    MFE_C --> GW --> API_P
    MFE_CART & MFE_ORD --> GW --> API_O
```

---

## 3. Giải thích cách kết hợp các giao diện (UI Composition)

Có 3 thời điểm/kỹ thuật kết hợp chính; trong bài thực hành sử dụng **Client-Side Composition (Run-time)** kết hợp **Module Federation** (hoặc **Web Components** trong bản demo):

| Kỹ thuật kết hợp | HOW (Cơ chế) | Ưu điểm / Nhược điểm |
| :--- | :--- | :--- |
| **1. Client-side qua Module Federation (Chính — Vite/Webpack 5)** | Mỗi MFE build file `remoteEntry.js` riêng và host trên CDN. App Shell nạp động (lazy import) khi người dùng truy cập route và chia sẻ chung thư viện singleton (`react`, `react-dom`). | Deploy hoàn toàn độc lập, chia sẻ dependency tốt; cần chú ý quản lý phiên bản singleton. |
| **2. Client-side qua Web Components + Shadow DOM (Demo HTML)** | Mỗi MFE đóng gói thành custom element (`<mfe-header>`, `<mfe-catalog>`, `<mfe-cart>`). Shadow DOM tự động **cô lập CSS**. | Không phụ thuộc framework (React/Vue/Angular đều nhúng được), an toàn style tuyệt đối. |
| **3. Server-side / Edge Composition (SSR / ESI / Nginx SSI)** | Server ghép mảnh HTML của từng MFE trước khi trả về trình duyệt. | SEO và FCP rất tốt nhưng kém tương tác động hơn client-side. |
| **4. Build-time Composition (npm packages)** | Đóng gói MFE như package npm rồi build chung vào Shell. | Đơn giản nhưng **mất tính deploy độc lập** (không khuyến khích). |

**Ví dụ trong demo [micro_frontends_demo.html](../demos/micro_frontends_demo.html):** App Shell chỉ khai báo 3 thẻ HTML ngữ nghĩa `<mfe-header>`, `<mfe-catalog>`, `<mfe-cart>` đặt trong CSS Grid; mỗi thẻ tự render bên trong `attachShadow({ mode: 'open' })`.

---

## 4. Giải thích cách giao tiếp giữa các giao diện (Inter-MFE Communication)

Nguyên tắc: **Loose coupling** — các MFE **KHÔNG import trực tiếp mã nguồn hay store nội bộ** của nhau.

1. **`window.CustomEvent` (Pub/Sub Event Bus — dùng chính trong demo):**
   - `MFE Catalog` khi người dùng bấm *"Thêm vào giỏ"* sẽ phát sự kiện:
     ```js
     window.dispatchEvent(new CustomEvent('mfe:cart:add', {
       detail: { id: 'P001', name: 'Ban phim co K2', price: 1200000 }
     }));
     ```
   - `MFE Cart` lắng nghe `mfe:cart:add`, cập nhật danh sách rồi phát tiếp `mfe:cart:updated` mang `{ totalItems, totalPrice }`.
   - `MFE Header` lắng nghe `mfe:cart:updated` để cập nhật số đỏ trên biểu tượng giỏ hàng.
2. **URL / Query Params / Route:** Truyền ngữ cảnh có thể bookmark/share được (VD: `/catalog?category=keyboard` hoặc `/orders/ORD-0001`).
3. **Web Storage / Cookie (`localStorage` / `BroadcastChannel`):** Đồng bộ trạng thái nhẹ (token đăng nhập, ngôn ngữ `vi/en`, theme) giữa các tab trình duyệt.
4. **Shared Backend / BFF State:** Dữ liệu nghiệp vụ quan trọng (giỏ hàng thật, tồn kho, quyền user) luôn lấy nguồn chân lý từ Backend API, tránh lệch trạng thái ở client.

---

## 5. Minh họa giao diện từng Micro-Frontend & giao diện tổng hợp (Bản in đính kèm)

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
| ShopMini App Shell  [Host Container]    User: student01 | Gio hang [ 1 ]  |  <-- MFE Header
+===========================================================================+
| MFE CATALOG (Shadow DOM - Team A)      | MFE CART (Shadow DOM - Team B)   |
| +------------------------------------+ | +------------------------------+ |
| | Ban phim co K2     [+ Them vao gio]| | | Ban phim co K2 x1 1.200.000  | |
| | Chuot khong day    [+ Them vao gio]| | | Tong: 1.200.000 VND          | |
| | Man hinh 27 inch   [+ Them vao gio]| | | [Xoa gio hang]               | |
| +------------------------------------+ | +------------------------------+ |
+---------------------------------------------------------------------------+
| Event Bus Log:                                                            |
| [10:20:01] mfe:cart:add     -> {"id":"P001","name":"Ban phim co K2",...}  |
| [10:20:01] mfe:cart:updated -> {"totalItems":1,"totalPrice":1200000}      |
+===========================================================================+
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **5 đặc tính chất lượng:** Deploy độc lập, Cô lập lỗi/CSS (Error Boundary + Shadow DOM), Tự chủ công nghệ, Hiệu năng tải lazy (Lighthouse/Bundle Analyzer), UX nhất quán (Design System/Storybook).
2. **Logical View:** App Shell (Router + Event Bus + Error Boundary) nạp `MFE Header`, `MFE Catalog`, `MFE Cart`, `MFE Order` + Shared Design System; gọi API qua API Gateway.
3. **Kết hợp giao diện:** Client-side runtime bằng **Module Federation (`remoteEntry.js`)** hoặc **Web Components + Shadow DOM** (cô lập CSS); ngoài ra có SSR/Edge composition và Build-time.
4. **Giao tiếp:** `window.CustomEvent` (Pub/Sub: `mfe:cart:add` → `mfe:cart:updated`), URL params, `localStorage`/`BroadcastChannel`, và đồng bộ dữ liệu thật qua Backend/BFF.

## Checklist tài liệu in cần nộp kèm (Câu 6)
- [ ] Bản in giao diện riêng của từng Micro-Frontend (chụp từ `demos/micro_frontends_demo.html` hoặc bài lab).
- [ ] Bản in giao diện tổng hợp toàn hệ thống (hiển thị App Shell + các MFE + Event Bus log).
