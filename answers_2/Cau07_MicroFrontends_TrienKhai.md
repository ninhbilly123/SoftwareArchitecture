# Câu 7 — Micro-Frontends: Góc nhìn triển khai *(Bản bám sát 5 Slide)*

> **Đề bài:** Vẽ sơ đồ góc nhìn triển khai và ghi chú trên sơ đồ các công cụ có thể sử dụng để triển khai từng thành phần của kiến trúc Micro-Frontends trong bài thực hành. Liệt kê các bước cần thực hiện để triển khai hệ thống theo góc nhìn triển khai này. *(Sinh viên nộp kèm bản in một số câu lệnh cần thiết để triển khai hệ thống.)*

**Định vị lý thuyết theo 5 Slide:**
- **Góc nhìn (Slide 01, 03, 05):** *Deployment Viewpoint* (Rozanski & Woods — concerns: *Runtime Platform, Hosting, Network Requirements, Third-party Compatibility*) / *Allocation View — Deployment & Install Styles* (Views & Beyond) / *UML Deployment Diagram*.
- **Tactics & Principles (Slide 01, 02):** *Deployability* (triển khai độc lập bằng 1 thao tác CI/CD — Slide 01), *Performance — Multiple copies of data* (Edge CDN), *Modifiability — Defer Binding* (Runtime Import Map trỏ phiên bản MFE giúp **rollback tức thì**).

---

## 1. Sơ đồ góc nhìn triển khai (Deployment Viewpoint — Allocation View)

```mermaid
flowchart TB
    subgraph Browser["Client Device (Web Browser Runtime)"]
        APP["Trình duyệt người dùng<br/>(Nạp index.html từ Shell + lazy-load remoteEntry.js theo Import Map)"]
    end

    subgraph DevCICD["CI/CD Pipelines độc lập (Work Assignment -> Independent Deploy)"]
        REPO_S["app-shell"] --> CI_S["GitHub Actions: Build Shell (Vite)"]
        REPO_C["mfe-catalog"] --> CI_C["GitHub Actions: Build Catalog (Module Fed)"]
        REPO_K["mfe-cart"] --> CI_K["GitHub Actions: Build Cart (Vue/Vite)"]
        REPO_H["mfe-header"] --> CI_H["GitHub Actions: Build Header (Web Comp)"]
    end

    subgraph Origin["Static Origin / Object Storage (AWS S3 / Cloudflare R2 / Nginx Containers)"]
        S_HOST["/shell/ : index.html, main.[hash].js, import-map.json"]
        C_HOST["/mfe-catalog/v1.x/ : remoteEntry.js, chunk.[hash].js"]
        K_HOST["/mfe-cart/v1.x/ : remoteEntry.js, chunk.[hash].js"]
        H_HOST["/mfe-header/v1.x/ : remoteEntry.js, chunk.[hash].js"]
    end

    subgraph Edge["CDN & Edge Network (Cloudflare / CloudFront / Nginx Ingress)"]
        CDN["Edge Cache (HTTPS/443, HTTP/2, TLS 1.3)<br/>- no-cache: index.html, import-map.json, remoteEntry.js<br/>- max-age=31536000, immutable: *.[hash].js"]
    end

    subgraph Backend["Backend / BFF Tier (Docker / Kubernetes)"]
        GW["API Gateway (Kong / Nginx :443)<br/>CORS Allowlist + /api/* -> Microservices"]
    end

    subgraph Ops["Operational Monitoring (Operational Viewpoint)"]
        SENTRY["Sentry (FE Error Tracking) + Lighthouse CI + Pingdom"]
    end

    CI_S -- "HTTPS Upload" --> S_HOST
    CI_C -- "HTTPS Upload" --> C_HOST
    CI_K -- "HTTPS Upload" --> K_HOST
    CI_H -- "HTTPS Upload" --> H_HOST

    S_HOST & C_HOST & K_HOST & H_HOST --> CDN
    APP -- "HTTPS/443 GET /index.html & import-map.json" --> CDN
    APP -- "HTTPS/443 GET /*/remoteEntry.js" --> CDN
    APP -- "HTTPS/443 REST /api/*" --> GW
    APP -. "Gửi JS runtime error & Web Vitals" .-> SENTRY
```

### Bảng Node, Artifact, Công cụ & Giao thức (đúng rubric vấn đáp + Slide 03)

| Node / Môi trường | Công cụ triển khai | Artifact / Module | Giao thức & Chính sách Cache |
| :--- | :--- | :--- | :--- |
| **CI/CD Runner** | GitHub Actions / GitLab CI | Build job riêng cho từng MFE (`dist/`) | HTTPS đẩy artifact lên S3/Vercel/Docker Registry |
| **Static Origin** | AWS S3 / Cloudflare Pages / Vercel / Nginx | `index.html`, `import-map.json`, `remoteEntry.js`, `*.[hash].js` | HTTPS / S3 API (lưu tách theo phiên bản `v1.1`, `v1.2`) |
| **Edge CDN** | Cloudflare / CloudFront / Nginx Proxy | Bản sao tĩnh toàn cầu (*Multiple copies of data*) | `HTTPS/443 (HTTP/2, TLS 1.3)`; `remoteEntry.js` đặt `no-cache`, chunk có hash đặt `immutable` 1 năm |
| **Backend API Gateway** | Kong / Nginx Ingress trên Docker/K8s | Định tuyến `/api/*` | `HTTPS/443` + cấu hình CORS & `HttpOnly` Cookie |
| **Operational Monitor** | Sentry, Lighthouse CI, Pingdom | Theo dõi lỗi runtime, uptime & LCP/CLS | HTTPS telemetry |

**Design Rationale (`{Elements, Form, Rationale}` — Slide 01):** Đặt từng MFE lên thư mục phiên bản bất biến kết hợp `import-map.json` (*Defer Binding* — Slide 02) giúp cập nhật hoặc **rollback 1 MFE trong vài giây** mà không cần build lại App Shell hay rủi ro người dùng dính cache cũ.

---

## 2. Các bước triển khai hệ thống theo góc nhìn triển khai

1. **Bước 1 — Chuẩn bị kho hosting & biến môi trường:** Khởi tạo bucket S3 / project Vercel / Nginx containers cho từng MFE (`/shell`, `/mfe-header`, `/mfe-catalog`, `/mfe-cart`); cấu hình URL remote bằng biến môi trường hoặc `import-map.json`.
2. **Bước 2 — Cấu hình đóng gói & Content Hash:** Thiết lập Module Federation xuất `remoteEntry.js` cố định và gắn content hash cho mọi chunk JS/CSS để cache-busting an toàn.
3. **Bước 3 — Kiểm thử & Build độc lập:** Chạy lint, unit test, `npm run build` và Playwright E2E / Lighthouse CI trước khi đẩy artifact.
4. **Bước 4 — Upload Artifact kèm chính sách `Cache-Control`:** Đẩy `*.[hash].js` với `max-age=31536000, immutable`; đẩy `index.html`, `import-map.json`, `remoteEntry.js` với `no-cache, must-revalidate`.
5. **Bước 5 — Cấu hình Reverse Proxy, CORS & Xóa cache CDN:** Cho phép domain App Shell nạp script từ origin các MFE và thực hiện CDN invalidation cho file entry.
6. **Bước 6 — Triển khai theo thứ tự an toàn & Rollback:** Triển khai **remotes trước**, cập nhật `import-map` / Shell sau; giữ thư mục version cũ (`v1.1.0`) để rollback ngay nếu lỗi.
7. **Bước 7 — Kiểm tra khói & Giám sát vận hành:** Kiểm tra DevTools Network (`200 OK`, không lỗi CORS/404), theo dõi lỗi runtime trên Sentry và uptime trên Pingdom.

---

## 3. Bản in câu lệnh triển khai mẫu

```bash
# Cách A: Triển khai cục bộ bằng Docker Compose + Nginx Reverse Proxy (Lab)
(cd apps/mfe-header  && npm ci && npm run build)
(cd apps/mfe-catalog && npm ci && npm run build)
(cd apps/mfe-cart    && npm ci && npm run build)
(cd apps/app-shell   && npm ci && npm run build)

docker compose -f docker-compose.mfe.yml build mfe-catalog mfe-cart app-shell
docker compose -f docker-compose.mfe.yml up -d

# Cập nhật RIÊNG 1 MFE mà không rebuild App Shell
docker compose -f docker-compose.mfe.yml up -d --no-deps --build mfe-cart
docker compose -f docker-compose.mfe.yml ps
curl -I http://localhost:8080/mfe-cart/remoteEntry.js

# Cách B: Triển khai Production lên AWS S3 + CloudFront CDN (hoặc Vercel CLI)
aws s3 sync apps/mfe-cart/dist/ s3://shopmini-mfe-prod/mfe-cart/v1.2.0/ \
  --exclude "remoteEntry.js" --cache-control "public,max-age=31536000,immutable"

aws s3 cp apps/mfe-cart/dist/remoteEntry.js s3://shopmini-mfe-prod/mfe-cart/remoteEntry.js \
  --cache-control "no-cache,no-store,must-revalidate"

aws cloudfront create-invalidation --distribution-id E1234567890 \
  --paths "/mfe-cart/remoteEntry.js"

# Chạy thử demo cục bộ
python3 -m http.server 8000 --directory demos/
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Deployment View (Allocation / Deployment Viewpoint):** CI/CD riêng từng MFE → Static Origin (S3 / Vercel / Nginx container theo version `v1.x`) → **Edge CDN (`HTTPS/443, TLS 1.3`)** → Browser nạp `index.html` + `import-map.json` (*Defer Binding*) rồi lazy-load `remoteEntry.js`. API `/api/*` qua API Gateway + CORS.
2. **Quy tắc Cache sống còn:** `index.html`, `import-map.json`, `remoteEntry.js` = `no-cache`; chunk có hash `*.[hash].js` = `immutable` (1 năm).
3. **7 bước triển khai:** Chuẩn bị hosting/env → Cấu hình hash/Module Fed → Test & build → Upload kèm Cache-Control → CORS & invalidate CDN → Deploy remote trước, Shell sau (giữ version cũ rollback) → Smoke test & Monitor (Sentry/Pingdom).

## Checklist tài liệu in cần nộp kèm (Câu 7)
- [ ] Bản in câu lệnh build từng MFE và `docker compose up -d --no-deps --build mfe-cart`.
- [ ] Bản in câu lệnh upload S3 / CloudFront invalidation (hoặc Vercel CLI / Nginx config).
- [ ] Bản in kết quả `curl -I .../remoteEntry.js` cho thấy `200 OK` và `Cache-Control`.
