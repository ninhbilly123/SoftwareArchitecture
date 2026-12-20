#!/usr/bin/env python3
"""
Demo kien truc JAMstack (Cau 8) - Static Site Generator mini + Serverless API mock.
Minh hoa quy trinh Build-time: Markdown -> HTML tinh + search-index.json (phuc vu qua CDN)
va Run-time: Serverless Function xu ly gui binh luan / tim kiem.
"""
import json
import html
import re
from pathlib import Path

OUT_DIR = Path(__file__).parent / "_jamstack_dist"

MOCK_POSTS = [
    {
        "slug": "gioi-thieu-jamstack",
        "title": "Gioi thieu kien truc JAMstack",
        "date": "2026-12-01",
        "tags": ["jamstack", "cdn", "ssg"],
        "body": "# JAMstack\nPre-rendering HTML tinh luc **build time** giup CDN tra ve < 50ms.",
    },
    {
        "slug": "microservices-vs-monolith",
        "title": "Microservices vs Monolith",
        "date": "2026-12-10",
        "tags": ["microservices", "architecture"],
        "body": "# So sanh\nChon kien truc dua tren **quality attributes** va quy mo doi ngu.",
    },
]


def md_to_html(md_text):
    out = []
    for line in md_text.splitlines():
        if line.startswith("# "):
            out.append(f"<h1>{html.escape(line[2:])}</h1>")
        else:
            escaped = html.escape(line)
            escaped = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", escaped)
            out.append(f"<p>{escaped}</p>")
    return "\n".join(out)


def build():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    posts_dir = OUT_DIR / "posts"
    posts_dir.mkdir(exist_ok=True)
    search_index = []

    for p in MOCK_POSTS:
        page_html = f"""<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><title>{html.escape(p['title'])}</title></head>
<body><article>{md_to_html(p['body'])}<small>Published: {p['date']}</small></article></body></html>"""
        (posts_dir / f"{p['slug']}.html").write_text(page_html, encoding="utf-8")
        search_index.append({"slug": p["slug"], "title": p["title"], "tags": p["tags"], "url": f"/posts/{p['slug']}.html"})

    (OUT_DIR / "search-index.json").write_text(json.dumps(search_index, ensure_ascii=False, indent=2), encoding="utf-8")
    index_links = "\n".join(f'<li><a href="/posts/{p["slug"]}.html">{html.escape(p["title"])}</a></li>' for p in MOCK_POSTS)
    (OUT_DIR / "index.html").write_text(
        f"<!doctype html><html><body><h1>TechBlog (JAMstack)</h1><ul>{index_links}</ul></body></html>",
        encoding="utf-8",
    )
    print(f"[BUILD OK] Da sinh {len(MOCK_POSTS)} trang tinh tai: {OUT_DIR}")
    for f in sorted(OUT_DIR.rglob("*")):
        if f.is_file():
            print(" -", f.relative_to(OUT_DIR), f"({f.stat().st_size} bytes)")


def serverless_post_comment(slug, author, content):
    """Mo phong Serverless Function (/api/comments) chay on-demand."""
    if not author.strip() or not content.strip():
        return {"statusCode": 400, "body": {"error": "author va content la bat buoc"}}
    return {
        "statusCode": 201,
        "body": {"id": "CMT-101", "slug": slug, "author": author, "content": content, "stored_in": "Supabase/PostgreSQL"},
    }


if __name__ == "__main__":
    build()
    print("\n[RUNTIME] Serverless Function POST /api/comments:")
    print(json.dumps(serverless_post_comment("gioi-thieu-jamstack", "An", "Bai viet rat de hieu!"), ensure_ascii=False))
