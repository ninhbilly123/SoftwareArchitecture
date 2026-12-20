# Câu 8 — JAMstack: Đặc tính chất lượng, Kiểm thử & Góc nhìn logic

> **Đề bài:** Liệt kê các đặc tính chất lượng mong muốn đạt được với kiến trúc JAMstack trong bài thực hành. Giải thích phương pháp kiểm tra các đặc tính chất lượng này. Vẽ sơ đồ góc nhìn logic và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của kiến trúc JAMstack trong bài thực hành. *(Sinh viên nộp kèm bản in giao diện hệ thống, và bản in cây thư mục mã nguồn hệ thống.)*

**JAMstack = JavaScript + APIs + Markup.** Ý tưởng cốt lõi: **tiền kết xuất (pre-render)** toàn bộ trang thành HTML/CSS/JS tĩnh ngay lúc **build time**, phát tán qua **CDN**, và chỉ gọi **API / Serverless Functions** ở runtime khi cần dữ liệu động.  
**Demo chạy được:** [jamstack_build_demo.py](../demos/jamstack_build_demo.py) (`python3 demos/jamstack_build_demo.py` — sinh HTML tĩnh + `search-index.json` và mô phỏng Serverless API `/api/comments`).

---

## 1. Các đặc tính chất lượng mong muốn & Phương pháp kiểm tra

| Đặc tính chất lượng | WHAT (Định nghĩa & Mục tiêu) | WHY (Lý do JAMstack vượt trội) | Phương pháp & Công cụ kiểm tra |
| :--- | :--- | :--- | :--- |
| **1. Hiệu năng cao (Performance)** | TTFB < 100ms, LCP < 1.5s, Lighthouse Performance ≥ 95. | Không cần query DB/render HTML mỗi request; CDN phục vụ file tĩnh từ edge gần user nhất. | **Google Lighthouse / PageSpeed Insights**, **WebPageTest**, `curl -w "%{time_starttransfer}\n"` đo TTFB. |
| **2. Bảo mật cao (Security)** | Bề mặt tấn công tối thiểu (không có web server PHP/SQL trực tiếp phục vụ user). | Không lộ DB credentials ra client; chỉ các Serverless Function nhỏ mới gọi API có kiểm soát. | **OWASP ZAP / Mozilla Observatory** (check HTTP security headers: CSP, HSTS), kiểm tra DevTools không có API secret trong bundle JS. |
| **3. Khả năng mở rộng rẻ (Scalability & Cost)** | Chịu hàng nghìn RPS đồng thời mà không cần tăng server backend. | CDN tự động gánh traffic đọc tĩnh; Serverless tự scale-to-zero khi rảnh. | **k6 / ApacheBench (`ab`)** bắn tải vào trang HTML tĩnh trên CDN, xác nhận error rate 0% và chi phí origin ~ 0. |
| **4. Độ tin cậy & Sẵn sàng (Reliability)** | Uptime ≥ 99.99%; nếu CMS bị sập thì website vẫn xem bình thường. | Bản HTML tĩnh đã build sẵn trên CDN không phụ thuộc CMS sống tại runtime. | Thử tắt CMS / ngắt mạng tới nguồn dữ liệu → kiểm tra trang chủ và bài viết tĩnh vẫn load `200 OK`. |
| **5. Trải nghiệm lập trình & Bảo trì (DX / Maintainability)** | Mọi thay đổi nội dung/code đi qua Git, tự build & deploy preview cho mỗi Pull Request; rollback 1 click (Atomic Deploy). | Chuẩn hóa quy trình Git-based workflow, dễ audit lịch sử. | Kiểm tra preview deploy trên GitHub PR, thử rollback về commit trước trên Vercel/Netlify. |
| **6. Tối ưu SEO** | HTML đầy đủ thẻ `<title>`, `<meta>`, nội dung có sẵn ngay trong source trang. | Bot tìm kiếm đọc trực tiếp HTML pre-rendered không cần chờ JS render. | Xem Page Source (`Ctrl+U`), kiểm tra **Lighthouse SEO = 100** và `sitemap.xml` / `robots.txt`. |

**WHEN áp dụng JAMstack:** Website tin tức, blog kỹ thuật, trang tài liệu (docs), landing page, catalog ít biến động giá theo từng giây. *(Hạn chế: trang cực lớn hàng trăm nghìn trang nếu full rebuild sẽ lâu → cần dùng ISR/Incremental Build).*

---

## 2. Sơ đồ góc nhìn logic (Logical View)

Tách bạch rõ 2 giai đoạn: **Build Time (Tạo tài nguyên tĩnh)** và **Run Time (Phục vụ nhanh + tương tác động)**.

```mermaid
flowchart TB
    subgraph BuildPhase["GIAI ĐOẠN BUILD TIME (CI/CD — GitHub Actions / Vercel Build)"]
        GIT["Git Repository<br/>(Code Next.js/Astro + Markdown .md)"]
        CMS["Headless CMS<br/>(Strapi / Sanity / Contentful)"]
        SSG["Static Site Generator (SSG)<br/>(Next.js SSG / Astro / Hugo / Demo Python)"]
        OUT["Static Artifacts (dist/)<br/>index.html, posts/*.html, search-index.json"]
    end

    subgraph RuntimePhase["GIAI ĐOẠN RUN TIME (Người dùng truy cập)"]
        USER["Browser (JavaScript Client / Hydration)"]
        CDN["Global Edge CDN<br/>(Vercel / Netlify / Cloudflare Pages)"]
        SRCH["Search Service API<br/>(Algolia / Meilisearch / search-index.json)"]
        FN["Serverless Functions (/api/*)<br/>(Vercel Functions / Cloudflare Workers)<br/>Xử lý bình luận, newsletter, form"]
        DB[("Managed DB / Third-party APIs<br/>(Supabase PostgreSQL / Auth0 / Stripe)")]
    end

    GIT -- "Push code / content" --> SSG
    CMS -- "Webhook trigger + REST/GraphQL fetch" --> SSG
    SSG -- "Pre-render HTML + assets" --> OUT
    OUT -- "Atomic Deploy" --> CDN

    USER -- "1. HTTPS GET /posts/... (HTML tĩnh <50ms)" --> CDN
    USER -- "2. JS Tìm kiếm" --> SRCH
    USER -- "3. POST /api/comments (AJAX/Fetch)" --> FN
    FN -- "Validate & Insert (Server-side secret)" --> DB
```

### Bảng trách nhiệm & công nghệ từng thành phần

| Thành phần | Trách nhiệm chính | Công cụ đề xuất |
| :--- | :--- | :--- |
| **J — JavaScript (Client)** | Tương tác động phía trình duyệt (tìm kiếm, lọc tag, gửi form bình luận). | React / Astro Islands / Vanilla JS + Fetch API |
| **A — APIs (Serverless + 3rd party)** | Xử lý tác vụ động (bình luận, đăng nhập, thanh toán, gửi email) mà không cần server luôn bật. | Vercel/Netlify Functions, Supabase, Auth0, Algolia |
| **M — Markup (Pre-rendered HTML)** | HTML/CSS tĩnh sinh sẵn lúc build từ Markdown và Headless CMS. | **Next.js (SSG/ISR)**, **Astro**, **Hugo** (demo: `jamstack_build_demo.py`) |
| **Headless CMS & Git** | Quản lý nội dung có cấu trúc, phát webhook để trigger rebuild tự động. | Git + Markdown, Strapi / Sanity / Contentful |
| **CDN (Edge Hosting)** | Phân phối file tĩnh gần người dùng nhất, quản lý HTTPS & Atomic Deploy. | Vercel / Netlify / Cloudflare Pages |

---

## 3. Cấu trúc cây thư mục mã nguồn (Bản in đính kèm)

```text
techblog-jamstack/
├── content/
│   └── posts/                          # Nguồn bài viết Markdown + YAML frontmatter
│       ├── gioi-thieu-jamstack.md
│       └── microservices-vs-monolith.md
├── public/                             # Asset tĩnh copy thẳng ra dist/ (ảnh, favicon, robots.txt)
├── src/
│   ├── components/                     # UI components (Header, PostCard, CommentForm)
│   ├── layouts/                        # Layout chung (SEO meta tags, CSS)
│   ├── pages/                          # File-based routing (SSG pre-render)
│   │   ├── index.astro                 # Trang chủ danh sách bài viết
│   │   └── posts/[slug].astro          # Dynamic route pre-render lúc build
│   └── lib/cms.ts                      # Hàm gọi Headless CMS API lúc build time
├── api/                                # Serverless Functions (chạy runtime)
│   ├── comments.ts                     # POST /api/comments -> Supabase DB
│   └── newsletter.ts                   # POST /api/newsletter -> Resend/Mailchimp
├── dist/                               # Output HTML/CSS/JS tĩnh + search-index.json (đẩy lên CDN)
├── next.config.mjs / astro.config.mjs  # Cấu hình SSG (`output: 'static'`)
└── package.json
```

---

## 4. Minh họa giao diện hệ thống & Kết quả demo thật (Bản in đính kèm)

```text
+=======================================================================+
|  TechBlog (JAMstack)            [Tim kiem: jamstack____]   [About]    |
+=======================================================================+
|  [1] Gioi thieu kien truc JAMstack                    2026-12-01      |
|      Pre-rendering HTML tinh luc build time giup CDN tra ve < 50ms.   |
|      Tags: #jamstack  #cdn  #ssg                                      |
|  -------------------------------------------------------------------  |
|  Binh luan (load dong qua Serverless API GET/POST /api/comments):     |
|   - An: "Bai viet rat de hieu!"                                       |
|   [ Ten: ________ ] [ Noi dung: ___________________ ] [ Gui (POST) ]  |
+=======================================================================+
```

Output đã chạy thật từ `python3 demos/jamstack_build_demo.py`:

```text
[BUILD OK] Da sinh 2 trang tinh tai: .../demos/_jamstack_dist
 - index.html (249 bytes)
 - posts/gioi-thieu-jamstack.html (294 bytes)
 - posts/microservices-vs-monolith.html (285 bytes)
 - search-index.json (409 bytes)

[RUNTIME] Serverless Function POST /api/comments:
{"statusCode": 201, "body": {"id": "CMT-101", "slug": "gioi-thieu-jamstack", "author": "An", "content": "Bai viet rat de hieu!", "stored_in": "Supabase/PostgreSQL"}}
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **JAMstack = JavaScript + APIs + Markup:** Pre-render HTML tĩnh lúc build → phục vụ từ CDN → gọi API/Serverless khi cần động.
2. **6 đặc tính chất lượng:** Hiệu năng (TTFB < 100ms, Lighthouse), Bảo mật (ít bề mặt tấn công), Scalability/chi phí rẻ (CDN), Độ tin cậy (CMS sập web vẫn chạy), DX/Atomic Deploy, SEO tốt.
3. **Logical View (2 giai đoạn):**
   - *Build time:* Git/Markdown + Headless CMS (Strapi/Sanity) → SSG (Next.js/Astro) → `dist/` (`*.html`, `search-index.json`).
   - *Run time:* Browser ↔ CDN (Vercel/Netlify/Cloudflare) + Search API (Algolia) + Serverless Functions (`/api/comments`) ↔ DB (Supabase).

## Checklist tài liệu in cần nộp kèm (Câu 8)
- [ ] Bản in giao diện hệ thống (trang chủ/bài viết + khu vực tìm kiếm hoặc bình luận).
- [ ] Bản in cây thư mục mã nguồn (`tree -L 3`) gồm `content/`, `src/pages/`, `api/`, `dist/`.
- [ ] (Tùy chọn cộng điểm) Bản in kết quả chạy `demos/jamstack_build_demo.py` hoặc báo cáo Lighthouse.
