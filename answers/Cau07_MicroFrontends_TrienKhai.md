# Câu 7 — Micro-Frontends: Góc nhìn triển khai

> **Đề bài:** Vẽ sơ đồ góc nhìn triển khai và ghi chú trên sơ đồ các công cụ có thể sử dụng để triển khai từng thành phần của kiến trúc Micro-Frontends trong bài thực hành. Liệt kê các bước cần thực hiện để triển khai hệ thống theo góc nhìn triển khai này. *(Sinh viên nộp kèm bản in một số câu lệnh cần thiết để triển khai hệ thống.)*

---

## 1. Sơ đồ góc nhìn triển khai (Deployment View)

Mục tiêu cốt lõi của triển khai Micro-Frontends là **mỗi MFE được build thành static bundle độc lập, có pipeline CI/CD riêng, upload lên Object Storage + CDN riêng**, để cập nhật 1 MFE mà không cần deploy lại App Shell (tránh cache cũ cho `remoteEntry.js`).

```mermaid
flowchart TB
    subgraph Browser["Client Device (Web Browser)"]
        APP["Trình duyệt người dùng<br/>(Nạp index.html từ Shell + lazy import remoteEntry.js)"]
    end

    subgraph DevCICD["CI/CD Pipelines độc lập (GitHub Actions / GitLab CI)"]
        REPO_S["Repo/Folder: app-shell"] --> CI_S["Build & Test Shell<br/>(Vite/Webpack)"]
        REPO_C["Repo/Folder: mfe-catalog"] --> CI_C["Build & Test Catalog<br/>(Vite Module Federation)"]
        REPO_K["Repo/Folder: mfe-cart"] --> CI_K["Build & Test Cart<br/>(Vite/Vue Build)"]
        REPO_H["Repo/Folder: mfe-header"] --> CI_H["Build & Test Header<br/>(Web Component Build)"]
    end

    subgraph Origin["Object Storage / Static Hosting (AWS S3 / Cloudflare R2 / Nginx Container)"]
        S_HOST["/shell/<br/>index.html, main.[hash].js"]
        C_HOST["/mfe-catalog/<br/>remoteEntry.js, chunk.[hash].js"]
        K_HOST["/mfe-cart/<br/>remoteEntry.js, chunk.[hash].js"]
        H_HOST["/mfe-header/<br/>remoteEntry.js, chunk.[hash].js"]
    end

    subgraph Edge["CDN & Routing Layer (Cloudflare CDN / CloudFront / Nginx Ingress)"]
        CDN["Edge Cache (HTTPS / HTTP/2, TLS 1.3)<br/>- Cache-Control: no-cache cho index.html & remoteEntry.js<br/>- Cache-Control: max-age=31536000, immutable cho *[hash].js"]
    end

    subgraph Backend["Backend / BFF Cluster (Docker / Kubernetes)"]
        GW["API Gateway (Kong / Nginx :443)<br/>/api/* -> Microservices"]
    end

    subgraph Obs["Monitoring"]
        SENTRY["Sentry (FE Error Tracking) + Lighthouse CI"]
    end

    CI_S -- "Deploy artifact" --> S_HOST
    CI_C -- "Deploy artifact" --> C_HOST
    CI_K -- "Deploy artifact" --> K_HOST
    CI_H -- "Deploy artifact" --> H_HOST

    S_HOST & C_HOST & K_HOST & H_HOST --> CDN
    APP -- "HTTPS GET /index.html" --> CDN
    APP -- "HTTPS GET /*/remoteEntry.js" --> CDN
    APP -- "HTTPS REST /api/*" --> GW
    APP -. "Gửi JS runtime error / Web Vitals" .-> SENTRY
```

### Bảng node, artifact & giao thức (theo rubric vấn đáp)

| Node / Thành phần | Công cụ triển khai | Artifact / Module | Giao thức & Chính sách Cache |
| :--- | :--- | :--- | :--- |
| **CI/CD Runner** | GitHub Actions / GitLab CI | Build job riêng cho từng MFE (`dist/`) | HTTPS đẩy lên S3/Vercel/Netlify/Registry |
| **Static Origin** | AWS S3 / Cloudflare Pages / Vercel / Nginx | `index.html`, `remoteEntry.js`, `*.[hash].js`, `*.css` | HTTPS / S3 API |
| **CDN / Edge** | Cloudflare / CloudFront / Nginx Reverse Proxy | Cache asset tĩnh phân tán toàn cầu | `HTTPS/443 (HTTP/2, TLS 1.3)`; `remoteEntry.js` **không cache dài** (`max-age=0, must-revalidate`), chunk có hash cache **1 năm** (`immutable`). |
| **Runtime Config** | `env.json` hoặc CDN KV / ConfigMap | Chứa URL các `remoteEntry.js` hiện tại | Cho phép đổi phiên bản / **rollback MFE trong vài giây** mà không rebuild Shell. |
| **Backend API Gateway** | Kong / Nginx Ingress trên Docker/K8s | Reverse proxy `/api/*` | `HTTPS/443` + CORS allowlist. |

---

## 2. Các bước triển khai hệ thống theo góc nhìn triển khai

1. **Bước 1 — Chuẩn bị kho chứa & biến môi trường:** Thiết lập bucket S3 / project Vercel / Nginx hosting riêng (hoặc prefix thư mục `/mfe-catalog`, `/mfe-cart`, `/mfe-header`, `/shell`). Cấu hình URL remote qua biến môi trường (`VITE_MFE_CATALOG_URL`, `VITE_MFE_CART_URL`).
2. **Bước 2 — Cấu hình Module Federation & Hash file:** Đảm bảo mỗi MFE xuất file entry cố định (`remoteEntry.js`) và các chunk JS/CSS đều gắn content hash để cache-busting an toàn.
3. **Bước 3 — Chạy kiểm thử tự động trước khi xuất bản:** Lint, Unit test, build production (`npm run build`), và chạy Lighthouse CI / Playwright E2E smoke test.
4. **Bước 4 — Đẩy artifact lên Static Hosting / CDN (hoặc Docker Nginx):** Upload thư mục `dist/` của từng MFE lên đúng path; áp dụng header `Cache-Control` đúng cho `remoteEntry.js` (`no-cache`) và asset hash (`immutable`).
5. **Bước 5 — Cập nhật cấu hình Reverse Proxy / CORS & Invalidate CDN:** Cấu hình CORS cho phép domain App Shell nạp `remoteEntry.js` từ subdomain/origin khác; xóa cache CDN cho `remoteEntry.js` và `index.html`.
6. **Bước 6 — Triển khai theo thứ tự an toàn & Rollback:** Triển khai **MFE con (remotes) trước**, sau đó mới cập nhật `import-map` / App Shell. Lưu các thư mục phiên bản (`v1.0`, `v1.1`) để rollback tức thì bằng cách trỏ lại URL trong `import-map`.
7. **Bước 7 — Giám sát sau triển khai:** Kiểm tra trên trình duyệt thực tế (Network tab xem status `200`, không lỗi CORS/404), theo dõi lỗi runtime qua Sentry.

---

## 3. Bản in câu lệnh triển khai mẫu

### Cách A: Triển khai cục bộ bằng Docker Compose + Nginx Reverse Proxy (Lab)

```bash
# 1. Build tung Micro-Frontend doc lap thanh bundle tinh
(cd apps/mfe-header  && npm ci && npm run build)
(cd apps/mfe-catalog && npm ci && npm run build)
(cd apps/mfe-cart    && npm ci && npm run build)
(cd apps/app-shell   && npm ci && npm run build)

# 2. Hoac dung Dockerfile + Docker Compose (moi MFE la 1 container Nginx rieng + 1 Gateway Nginx)
docker compose -f docker-compose.mfe.yml build mfe-catalog mfe-cart app-shell
docker compose -f docker-compose.mfe.yml up -d

# 3. Cap nhat RIENG 1 MFE (khong rebuild App Shell)
docker compose -f docker-compose.mfe.yml up -d --no-deps --build mfe-cart

# 4. Kiem tra cac container va endpoint remoteEntry.js
docker compose -f docker-compose.mfe.yml ps
curl -I http://localhost:8080/mfe-cart/remoteEntry.js
```

### Cách B: Triển khai Production lên AWS S3 + CloudFront CDN (hoặc Vercel CLI)

```bash
# Upload cac chunk co hash (cache 1 nam, immutable)
aws s3 sync apps/mfe-cart/dist/ s3://shopmini-mfe-prod/mfe-cart/v1.2.0/ \
  --exclude "remoteEntry.js" --cache-control "public,max-age=31536000,immutable"

# Upload remoteEntry.js (khong cache lau de nhan ban moi ngay)
aws s3 cp apps/mfe-cart/dist/remoteEntry.js s3://shopmini-mfe-prod/mfe-cart/remoteEntry.js \
  --cache-control "no-cache,no-store,must-revalidate"

# Xoa cache CDN cho remoteEntry.js
aws cloudfront create-invalidation --distribution-id E1234567890 \
  --paths "/mfe-cart/remoteEntry.js"

# Neu dung Vercel CLI cho 1 MFE doc lap
vercel --cwd apps/mfe-cart --prod

# Chay nhanh demo HTML khong can server
python3 -m http.server 8000 --directory demos/
# Sau do mo http://localhost:8000/micro_frontends_demo.html
```

---

## Tóm tắt nhanh để chép giấy A4 trong 10 phút

1. **Deployment View:** CI/CD riêng từng MFE (`app-shell`, `mfe-header`, `mfe-catalog`, `mfe-cart`) → Build static (`dist/`) → **S3 / Nginx Container** → **CDN (Cloudflare/CloudFront, HTTPS/443)** → Browser nạp `index.html` rồi lazy-load `remoteEntry.js`. API `/api/*` đi qua API Gateway.
2. **Mẹo Cache quan trọng:** `index.html` & `remoteEntry.js` đặt `no-cache`; chunk có hash `*.[hash].js` đặt `max-age=31536000, immutable`.
3. **7 bước triển khai:** Chuẩn bị storage/env → Module Federation + hash → Test/build → Upload kèm Cache-Control → Cấu hình CORS & invalidate CDN → Deploy remote trước, Shell sau (giữ bản cũ để rollback) → Monitor (Sentry/DevTools).

## Checklist tài liệu in cần nộp kèm (Câu 7)
- [ ] Bản in câu lệnh build từng MFE và `docker compose up -d --no-deps --build mfe-cart`.
- [ ] Bản in câu lệnh upload S3 / CloudFront invalidation (hoặc Vercel CLI / Nginx config).
- [ ] Bản in output `curl -I .../remoteEntry.js` thể hiện HTTP 200 và header `Cache-Control`.
