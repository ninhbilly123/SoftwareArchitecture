# Câu 8 — JAMstack: Đặc tính chất lượng, Kiểm thử & Góc nhìn logic *(Bản bám sát 5 Slide)*

> **Đề bài:** Liệt kê các đặc tính chất lượng mong muốn đạt được với kiến trúc JAMstack trong bài thực hành. Giải thích phương pháp kiểm tra các đặc tính chất lượng này. Vẽ sơ đồ góc nhìn logic và ghi chú trên sơ đồ các công cụ có thể sử dụng để cài đặt từng thành phần của kiến trúc JAMstack trong bài thực hành. *(Sinh viên nộp kèm bản in giao diện hệ thống, và bản in cây thư mục mã nguồn hệ thống.)*

**Định vị lý thuyết theo 5 Slide:**
- **Khái niệm:** **JAMstack = JavaScript + APIs + Markup** — tiền kết xuất (*pre-render*) toàn bộ HTML/CSS/JS tĩnh lúc **build time**, phát tán qua **Edge CDN**, và chỉ gọi **Serverless Functions / APIs** ở **runtime** cho phần động.
- **Phong cách nền tảng (Slide 04):** *Client-Server* + *Edge Tier (CDN)* + *Decoupled Serverless APIs*.
- **Góc nhìn (Slide 01, 03, 05):** *Logical View* (4+1) / *Functional Viewpoint* (Rozanski & Woods) + *Development View (Module Decomposition)* — tách rõ 2 pha *Build Time* và *Run Time*.
- **Demo chạy được:** [jamstack_build_demo.py](../demos/jamstack_build_demo.py).

---

## 1. Các đặc tính chất lượng mong muốn, Tactics (Slide 02) & Phương pháp kiểm tra

| Đặc tính chất lượng (ISO 25010) | Mục tiêu đo lường (Response Measure) | Architectural Tactics (Slide 02) | Phương pháp & Công cụ kiểm tra |
| :--- | :--- | :--- | :--- |
| **1. Performance (Hiệu năng)** | TTFB `< 100ms`, LCP `< 1.5s`, Lighthouse Performance `>= 95`. | *Reduce Overhead* (pre-render lúc build, không query DB lúc đọc), *Multiple copies of data* (Edge CDN). | **Google Lighthouse**, **WebPageTest**, **Pingdom**, `curl -w "%{time_starttransfer}"`. |
| **2. Security (CIA)** | Giảm tối đa bề mặt tấn công (không lộ DB/server PHP trực tiếp); không lộ secret ra JS bundle. | *Limit Exposure* (tĩnh hoàn toàn ở biên), *Separate Entities* (Serverless tách biệt), *Encrypt data* (HTTPS), *Authorize* (server-side API key). | **Acunetix**, **OWASP ZAP**, Mozilla Observatory (check CSP/HSTS), kiểm tra DevTools không chứa secret. |
| **3. Scalability & Chi phí** | Chịu hàng nghìn RPS tĩnh không cần tăng server; Serverless scale-to-zero khi rảnh. | *Increase Resources* (CDN toàn cầu + auto-scale Serverless), *Bound Resource Demand*. | **Apache JMeter / Locust / k6** bắn tải vào trang tĩnh trên CDN → error rate `0%`. |
| **4. Availability / Reliability** | Uptime `>= 99.99%`; **CMS bị sập trang web vẫn xem bình thường**. | *Reduce Coupling* (tách runtime khỏi CMS), *Active Redundancy* (multi-POP CDN). | **UptimeRobot / Pingdom**; tắt thử Headless CMS → truy cập trang bài viết vẫn trả `200 OK`. |
| **5. Deployability & Modifiability** | Rollback 1 click (`< 5s`, *Atomic Deploy*); mỗi PR có preview URL. | *Defer Binding* (Git-based CI/CD + Webhook), *Modularity* (Markdown + components). | Kiểm tra preview link trên PR, thử rollback về deployment ID trước trên Vercel/Netlify. |
| **6. SEO & Usability** | HTML đầy đủ nội dung & thẻ meta ngay trong source; Lighthouse SEO = `100`. | *Pre-rendered Markup*, *Task Model* (tìm kiếm gợi ý nhanh từ `search-index.json`/Algolia). | Xem Page Source (`Ctrl+U`), kiểm tra **Lighthouse SEO** và `sitemap.xml`. |

### Ví dụ Quality Attribute Scenario chuẩn 6 phần (Slide 02)
- **Loại kịch bản:** *Exploratory Scenario (Availability / Decoupling)*
  1. **Stimulus Source:** Sự cố hạ tầng ngoài (Headless CMS Strapi/Sanity mất kết nối).
  2. **Stimulus:** CMS ngừng phản hồi API trong 2 giờ.
  3. **Environment:** Website đang có 5,000 độc giả truy cập đọc bài viết.
  4. **Artifact:** Toàn bộ các trang HTML tĩnh của TechBlog trên CDN.
  5. **Response:** CDN tiếp tục phục vụ bản HTML pre-rendered bình thường, không phụ thuộc CMS tại runtime.
  6. **Response Measure:** Uptime trang đọc đạt `100%`, TTFB vẫn `< 100ms`.

**Design Rationale (`{Elements, Form, Rationale}` — Slide 01):** Chọn JAMstack cho blog/docs/marketing có >90% lưu lượng đọc vì rẻ, siêu nhanh và cực kỳ an toàn; đánh đổi là nếu site có hàng trăm nghìn trang cập nhật liên tục thì cần dùng **On-Demand ISR** thay vì full SSG rebuild.

---

## 2. Sơ đồ góc nhìn logic (Functional Viewpoint — Build Time & Run Time)

```mermaid
flowchart TB
    subgraph BuildPhase["PHA 1: BUILD TIME (CI/CD — GitHub Actions / Vercel Build)"]
        GIT["Git Repository<br/>(Code Next.js/Astro + Markdown .md)"]
        CMS["Headless CMS<br/>(Strapi / Sanity / Contentful)"]
        SSG["Static Site Generator (SSG)<br/>(Next.js SSG / Astro / Hugo / Demo Python)"]
        OUT["Static Artifacts (dist/)<br/>index.html, posts/*.html, search-index.json"]
    end

    subgraph RuntimePhase["PHA 2: RUN TIME (Client-Server + Edge CDN + Serverless)"]
        USER["Browser (JavaScript Client / Hydration)"]
        CDN["Global Edge CDN<br/>(Vercel / Netlify / Cloudflare Pages)"]
        SRCH["Search Service API<br/>(Algolia / Meilisearch / search-index.json)"]
        FN["Serverless Functions (/api/*)<br/>(Vercel Functions / Cloudflare Workers)<br/>Xử lý bình luận, newsletter, form"]
        DB[("Managed DB / Third-party APIs<br/>(Supabase PostgreSQL / Auth0 / Stripe)")]
    end

    GIT -- "Git Push" --> SSG
    CMS -- "Webhook + REST/GraphQL fetch" --> SSG
    SSG -- "Pre-render HTML + assets" --> OUT
    OUT -- "Atomic Deploy" --> CDN

    USER -- "1. HTTPS GET /posts/... (HTML tĩnh <50ms)" --> CDN
    USER -- "2. JS Tìm kiếm" --> SRCH
    USER -- "3. POST /api/comments (Fetch API)" --> FN
    FN -- "Validate & Insert (Server-side secret)" --> DB
```

---

## 3. Cây thư mục mã nguồn — Development View (Bản in đính kèm)

```text
techblog-jamstack/
├── content/posts/                  # Nguồn bài viết Markdown + frontmatter
│   ├── gioi-thieu-jamstack.md
│   └── microservices-vs-monolith.md
├── public/                         # Tài nguyên tĩnh copy thẳng ra dist/ (ảnh, robots.txt)
├── src/
│   ├── components/                 # UI components (Header, PostCard, CommentForm)
│   ├── layouts/                    # Layout chung (SEO meta tags, CSS)
│   ├── pages/                      # File-based routing (SSG pre-render)
│   │   ├── index.astro
│   │   └── posts/[slug].astro
│   └── lib/cms.ts                  # Gọi Headless CMS API lúc build time
├── api/                            # Serverless Functions (chạy runtime)
│   ├── comments.ts                 # POST /api/comments -> Supabase DB
│   └── newsletter.ts
├── dist/                           # Static artifacts (index.html, posts/*.html, search-index.json)
└── astro.config.mjs / package.json
```

---

## 4. Minh họa giao diện hệ thống & Output demo thật (Bản in đính kèm)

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

*Output chạy thật từ `python3 demos/jamstack_build_demo.py`:* sinh `index.html`, `posts/gioi-thieu-jamstack.html`, `posts/microservices-vs-monolith.html`, `search-index.json` và chạy Serverless mock `POST /api/comments` trả `201`.

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **JAMstack = JavaScript + APIs + Markup** (tách **Build Time** pre-render và **Run Time** CDN + Serverless).
2. **6 Quality Attributes & Tactics (Slide 02):** Performance (*Reduce Overhead, Multiple copies via CDN*, TTFB `<100ms`), Security (*Limit Exposure, Separate Entities*, CIA), Scalability (CDN + scale-to-zero), Availability (*Reduce Coupling* — CMS sập web vẫn sống), Deployability (*Atomic Deploy*), SEO.
3. **Công cụ kiểm tra:** Lighthouse, WebPageTest, Pingdom, UptimeRobot, JMeter/Locust/k6, OWASP ZAP, Acunetix.
4. **Logical View (Functional Viewpoint):** *Build:* Git/Markdown + Headless CMS → SSG (Next.js/Astro) → `dist/`. *Run:* Browser ↔ Edge CDN + Search API (Algolia) + Serverless Functions (`/api/comments`) ↔ Supabase DB.

## Checklist tài liệu in cần nộp kèm (Câu 8)
- [ ] Bản in giao diện hệ thống (trang chủ/bài viết + tìm kiếm/bình luận).
- [ ] Bản in cây thư mục mã nguồn (`tree -L 3`: `content/`, `src/pages/`, `api/`, `dist/`).
- [ ] (Tùy chọn cộng điểm) Bản in kết quả `demos/jamstack_build_demo.py` hoặc báo cáo Lighthouse.
