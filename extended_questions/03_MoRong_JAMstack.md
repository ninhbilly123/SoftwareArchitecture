# Câu Hỏi Mở Rộng — Phần 3: JAMstack (Mở rộng Câu 8)

> Các câu hỏi xoáy thường gặp về biên giới tĩnh/động, ISR, Serverless cold start, preview nội dung và bảo mật API trong JAMstack.

---

### 1. Phân biệt `SSG`, `SSR`, `ISR`, và `CSR`. Khi nào chọn cái nào?
| Chế độ | HTML được tạo lúc nào? | Ưu điểm | Nhược điểm | Ví dụ dùng |
| :--- | :--- | :--- | :--- | :--- |
| **SSG (Static Site Generation)** | **Build time** | Siêu nhanh (CDN), rẻ, bảo mật, SEO tốt. | Nội dung cũ đến khi rebuild; chậm nếu quá nhiều trang. | Blog, Docs, Landing page. |
| **ISR (Incremental Static Regeneration)** | Build time + **tái tạo nền theo TTL/webhook** | Nhanh như SSG nhưng luôn tương đối mới. | Có thể trễ 1 chu kỳ revalidate (stale-while-revalidate). | Trang sản phẩm E-commerce (100k SKU). |
| **SSR (Server-Side Rendering)** | **Mỗi request** trên server | Dữ liệu luôn mới 100%, cá nhân hóa + SEO tốt. | Tốn chi phí server, TTFB chậm hơn CDN tĩnh. | Trang tìm kiếm giá vé máy bay real-time. |
| **CSR (Client-Side Rendering)** | Trong **trình duyệt** bằng JS | Tương tác mượt như app, dễ cache shell. | SEO yếu, màn hình trắng ban đầu nếu bundle nặng. | Admin Dashboard sau đăng nhập. |

---

### 2. Nếu website tin tức có 100,000 bài viết, mỗi lần sửa 1 dấu phẩy lại rebuild toàn bộ thì quá chậm. Giải quyết thế nào?
- **3 hướng xử lý chuẩn:**
  1. **On-Demand ISR (Revalidation theo tag/path):** Chỉ tái tạo đúng trang `/posts/bai-vua-sua` khi Headless CMS bắn webhook (không đụng 99,999 trang còn lại).
  2. **Hybrid Rendering (Astro / Next.js):** Top 500 bài hot pre-render sẵn lúc build (SSG), các bài cũ render lần đầu khi có người truy cập rồi cache lên CDN (**DPR — Distributed Persistent Rendering**).
  3. **Tách nội dung động thường xuyên (giá, lượt xem, bình luận)** sang fetch phía client / Serverless API thay vì nhúng cứng vào HTML tĩnh.

---

### 3. Serverless Function (`/api/comments`) bị "Cold Start" là gì? Khắc phục thế nào?
- **WHAT:** Khi hàm không có request một thời gian, nhà cung cấp thu hồi container (**scale-to-zero**). Request tiếp theo phải chờ khởi tạo runtime & kết nối DB (có thể mất `300ms–2s`).
- **HOW khắc phục:**
  - Dùng **Edge Runtime** (Cloudflare Workers / V8 Isolates — cold start `< 10ms` thay vì container Node/Python nặng).
  - Giữ gói dependency nhỏ gọn (tree-shaking), mở DB connection qua **connection pooler / HTTP serverless DB** (Supabase/Neon/PgBouncer) để không cạn kết nối DB.
  - Cấu hình `min instances = 1` (provisioned concurrency) chỉ cho các endpoint tối quan trọng.

---

### 4. Biên tập viên muốn xem trước (Preview) bài viết nháp trên CMS trước khi xuất bản thì làm thế nào trong JAMstack?
- **Cơ chế Draft / Preview Mode:** CMS cấp link preview có chữ ký token bí mật trỏ tới một endpoint Serverless/SSR tạm (`/api/preview?secret=...&slug=...`). Endpoint xác thực token, bật cookie preview và **render động** bản nháp trực tiếp từ API của CMS (bỏ qua CDN tĩnh). Khi biên tập viên bấm **Publish**, CMS mới bắn webhook trigger build/revalidate bản tĩnh công khai.

---

### 5. "Atomic Deploy" trên Vercel/Netlify hoạt động thế nào? Tại sao giảm rủi ro so với copy file FTP?
- **Cơ chế:** Mỗi lần build tạo ra một snapshot thư mục **bất biến riêng** (mã hóa bằng deployment ID). Hệ thống **chỉ chuyển con trỏ routing của CDN** sang bản mới **sau khi** toàn bộ file đã upload & kiểm tra thành công.
- **Lợi ích:** Không bao giờ xảy ra trạng thái "nửa HTML mới, nửa CSS cũ" giữa chừng; rollback về bất kỳ bản nào chỉ bằng việc **đổi lại con trỏ** (< 1 giây).

---

### 6. JAMstack được khen "bảo mật cao", vậy điểm yếu bảo mật còn sót lại ở đâu?
- **Lộ secret ở build-time:** Lỡ đặt prefix `NEXT_PUBLIC_` / `VITE_` cho API key nhạy cảm → bị nhúng thẳng vào JS bundle công khai.
- **Lỗ hổng ở Serverless API & Third-party:** SQLi/NoSQLi, thiếu rate limit/CAPTCHA trên form bình luận/newsletter (gây **Denial of Wallet** — bị bot spam khiến hóa đơn Serverless tăng vọt!).
- **Supply Chain (npm packages):** Gói JS độc hại chèn trong bước build hoặc chạy phía client (XSS).
- **Webhook giả mạo:** Phải verify chữ ký HMAC (`X-Webhook-Signature`) trước khi nhận webhook rebuild từ CMS để kẻ xấu không spam build liên tục.

---

### 7. Tại sao tìm kiếm (Search) trên JAMstack khó làm nếu không có backend?
- Không có SQL `LIKE` chạy phía server. Giải pháp theo quy mô:
  - *Nhỏ (< vài nghìn trang):* Sinh `search-index.json` lúc build (như demo `jamstack_build_demo.py`) rồi tìm client-side bằng **Fuse.js / Lunr.js / Pagefind** (miễn phí, cực nhanh).
  - *Lớn:* Đẩy index lên dịch vụ chuyên dụng **Algolia / Meilisearch / Typesense** lúc build/webhook.
