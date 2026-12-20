# Câu Hỏi Mở Rộng — Phần 2: Micro-Frontends (Mở rộng Câu 6–7)

> Các câu hỏi chuyên sâu giảng viên hay hỏi thêm về xung đột thư viện, bảo mật phiên, hiệu năng bundle và SEO trong Micro-Frontends.

---

### 1. Trong Module Federation, nếu `MFE Catalog` dùng React 18 còn `MFE Cart` dùng React 19 thì xảy ra chuyện gì? Xử lý thế nào?
- **Vấn đề:** Nếu cấu hình `singleton: true` ép dùng chung 1 bản React, MFE dùng API mới/khác có thể crash runtime. Nếu tắt singleton, trình duyệt phải tải **cả 2 bản React** làm phình bundle và dễ lỗi *duplicate React context / Hooks invalid call*.
- **Giải pháp:**
  - Thiết lập quy tắc version range (`requiredVersion: '^18.0.0'`, `singleton: true`) và **nâng cấp đồng bộ** trong phạm vi tương thích.
  - Nếu buộc phải chạy 2 major version khác nhau (đang di trú dần): cô lập từng MFE thành **Web Component** riêng (mount root độc lập), chấp nhận tăng kích thước tải trong giai đoạn chuyển tiếp.

---

### 2. Nếu 1 MFE bị sập (throw unhandled error hoặc mạng tải `remoteEntry.js` bị timeout/404), làm sao tránh trắng cả trang web?
- **3 lớp bảo vệ:**
  1. **Error Boundary** bọc quanh từng MFE (hiển thị giao diện fallback thân thiện: *"Phần Giỏ hàng tạm thời gián đoạn, [Thử lại]"* trong khi Catalog vẫn mua sắm được).
  2. **Timeout + Retry** khi dynamic import `remoteEntry.js`.
  3. **Feature Flag / Import Map fallback** để tạm tắt MFE lỗi mà không cần rebuild App Shell.

---

### 3. So sánh cô lập CSS bằng `Shadow DOM`, `CSS Modules` và `Prefix/BEM`. Cái nào tốt nhất?
| Kỹ thuật | Mức độ cô lập | Nhược điểm chính | Khi nào chọn |
| :--- | :--- | :--- | :--- |
| **Shadow DOM** | Tuyệt đối (browser-level) | Khó truyền global CSS/font/modal ra ngoài, một số UI lib cũ lỗi focus/portal. | Web Components, nhúng đa framework (như `micro_frontends_demo.html`). |
| **CSS Modules / Scoped CSS** | Cao (build-time hash class) | Không chặn được selector toàn cục (`body { ... }`, `button { ... }`) nếu dev viết ẩu. | Các MFE cùng stack (React/Vite/Vue). |
| **BEM / Prefix (`cart-btn`)** | Dựa vào kỷ luật team | Dễ va chạm nếu 1 dev quên prefix. | Kết hợp với lint rule (Stylelint). |

---

### 4. Tại sao KHÔNG nên dùng 1 `Redux / Zustand store` toàn cục chia sẻ cho tất cả các Micro-Frontend?
- **Lý do:** Tạo **tight coupling** ẩn giữa các team — Team B đổi cấu trúc state `cart.items` có thể làm sập Team A đang đọc trực tiếp. Khi đó mất quyền triển khai độc lập (*distributed frontend monolith*).
- **Chuẩn thiết kế:** Mỗi MFE tự giữ state nội bộ riêng; chỉ giao tiếp qua **contract sự kiện mỏng** (`CustomEvent` / callback props), **URL params**, hoặc lấy nguồn chân lý từ **Backend/BFF API**.

---

### 5. Chia sẻ trạng thái đăng nhập (Auth/JWT) giữa các MFE thế nào cho an toàn trước XSS?
- **Tránh:** Lưu Access Token hoặc Refresh Token trong `localStorage` (nếu **1** MFE bị dính XSS qua thư viện npm bên thứ 3, hacker đọc được token của **toàn hệ thống**!).
- **Nên làm:** Dùng **HttpOnly + Secure + SameSite=Lax Cookie** (quản lý phiên qua **BFF — Backend for Frontend**). Tất cả MFE chỉ gọi API `/api/*` qua cùng domain (cookie tự gửi kèm, JS không đọc được token), kết hợp **Content Security Policy (CSP)** chặt chẽ.

---

### 6. Micro-Frontends ảnh hưởng thế nào đến hiệu năng (LCP, CLS) và SEO? Cách khắc phục?
- **Vấn đề:**
  - **Waterfall request:** Tải `shell.html` → `shell.js` → mới phát hiện cần tải `remoteEntry.js` → mới tải `chunk.js` → gọi API (chậm LCP).
  - **Layout Shift (CLS):** MFE tải xong muộn làm khung nội dung nhảy đột ngột.
  - **SEO:** Bot tìm kiếm khó chờ JS client-side fetch nhiều remote.
- **Cách khắc phục:**
  - Dùng `<link rel="modulepreload">` / preload hint cho `remoteEntry.js` quan trọng.
  - Đặt **skeleton/min-height** giữ chỗ sẵn để CLS < 0.1.
  - Nếu trang cần SEO (trang chủ, chi tiết sản phẩm), dùng **Server-Side Composition / SSR** hoặc đặt trang SEO chạy trên Next.js/Astro, còn vùng quản trị sau đăng nhập mới dùng client-side MFE.

---

### 7. Khi deploy `mfe-cart` bản mới gặp lỗi nghiêm trọng trên production, làm sao rollback nhanh nhất?
- Không ghi đè trực tiếp file cũ trên S3/CDN! Lưu theo thư mục phiên bản bất biến (`/mfe-cart/v1.1.0/`, `/mfe-cart/v1.2.0/`).
- Giữ một **Import Map / Manifest JSON** nhỏ (cấu hình `Cache-Control: no-cache`) trỏ `mfe-cart -> .../v1.2.0/remoteEntry.js`.
- Khi lỗi: chỉ cần đổi manifest trỏ lại **`v1.1.0`** và invalidate CDN → rollback **trong vài giây**, không cần build lại!

---

### 8. Dùng Monorepo hay Polyrepo cho Micro-Frontends?
- **Monorepo (Turborepo/Nx):** Dễ chia sẻ Design System, lint/typecheck xuyên MFE, dễ tái cấu trúc; cần cấu hình CI chạy theo *affected packages* để không build thừa.
- **Polyrepo:** Tự chủ tuyệt đối cho tổ chức lớn nhiều phòng ban, phân quyền Git chặt chẽ; nhược điểm là quản lý version của Design System và đồng bộ E2E test khó hơn.
