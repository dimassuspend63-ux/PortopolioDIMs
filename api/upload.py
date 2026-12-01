"""
Admin upload foto galeri (hanya untuk pemilik situs).

Env di Vercel (Production):
  ADMIN_PASSWORD  password admin (panjang, acak)
  OWNER_PASSWORD  password pemilik (akses penuh), harus berbeda dari ADMIN_PASSWORD
  GITHUB_TOKEN    fine-grained token, hanya repo ini, izin Contents: Read and write
  GITHUB_REPO     contoh: dimassuspend63-ux/PortopolioDIMs
  GITHUB_BRANCH   (opsional) default: main

Alur: browser kirim 1 foto (sudah dikompres WebP) -> fungsi ini membuat 1 commit
yang berisi foto + data/galeri.json -> Vercel deploy otomatis (+-1 menit).
"""
from http.server import BaseHTTPRequestHandler
import base64
import hashlib
import hmac
import html
import json
import os
import re
import secrets
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

MANIFEST_PATH = "data/galeri.json"
TEKS_PATH = "data/teks.json"
MAX_TEKS = 2000                    # panjang maksimum satu teks
IMG_DIR = "galeri-media/foto"
LINK_PATH = "data/link.json"
META_PATH = "data/meta.json"
PAGES = ("index", "tentang", "proyek", "detail", "galeri", "game", "kontak", "devlog", "404")
META_LIMIT = {"title": 70, "description": 200, "og_title": 70, "og_description": 200}
META_ATTR = {"description": ("name", "description"), "og_title": ("property", "og:title"), "og_description": ("property", "og:description")}
MAX_URL = 500
PROYEK_PATH = "data/proyek.json"
PROYEK_HTML = "proyek.html"
PROYEK_DIR = "galeri-media/proyek"
MARK_A, MARK_B = "<!--proyek:mulai-->", "<!--proyek:selesai-->"
MAX_PROYEK = 50
DEVLOG_PATH = "data/devlog.json"
MAX_DEVLOG = 100
MAINT_PATH = "data/maintenance.json"
MAINT_LIMIT = {"pesan": 300, "kembali": 60}
DEVLOG_LIMIT = {"tag": 20, "judul": 100, "isi": 600}
PROYEK_TEXT = {"cat": 40, "judul": 80, "desk": 300, "alt": 80, "link_label": 40, "link2_label": 40}
PROYEK_URL = ("link", "link2", "kode")
STUDI_TEXT = {"masalah": 600, "proses": 900, "alat": 200, "hasil": 600}
MAX_BYTES = 3 * 1024 * 1024        # batas foto setelah dikompres
MAX_BODY = 4_400_000               # batas body request Vercel ~4,5 MB
MAX_ITEMS = 500
VIDEO_PATH = "data/video.json"
CLOUD_PATH = "data/cloudinary.json"
STATUS_PATH = "data/status.json"
STATS_PATH = "data/stats.json"
MAX_VIDEO = 100
VIDEO_TEXT = {"judul": 100, "deskripsi": 300, "kategori": 40}
VIDEO_TYPES = ("embed", "file")
VIDEO_CATS = ("youtube", "tiktok", "gdrive", "mp4", "webm", "lainnya")
TIKTOK_HOST = re.compile(r"(^|\.)(?:[a-z0-9-]+\.)*tiktok\.com$", re.I)
TIKTOK_ID = re.compile(r"/video/(\d{6,})")
TIKTOK_FETCH_LIMIT = 160000
TIKTOK_TIMEOUT = 5
TIKTOK_AGENT = "facebookexternalhit/1.1 (+https://www.facebook.com/)"
CLOUD_LIMIT = {"cloud_name": 80, "upload_preset": 80, "folder": 120}
STATS_PAGE_KEYS = ("index", "tentang", "proyek", "detail", "galeri", "game", "kontak", "devlog")
STATIC_PROJECT_KEYS = ("rimba", "dmsdev", "cyberx", "darkknight", "database", "p2862c88d")
PUBLIC_ACTIONS = ("status_public", "stats_hit")


class ApiError(Exception):
    def __init__(self, code, msg):
        super().__init__(msg)
        self.code = code
        self.msg = msg


def cfg():
    return (
        os.environ.get("ADMIN_PASSWORD", ""),
        os.environ.get("GITHUB_TOKEN", "").strip(),
        os.environ.get("GITHUB_REPO", "").strip(),
        (os.environ.get("GITHUB_BRANCH", "main").strip() or "main"),
    )


# Aksi yang boleh dipakai admin biasa; selain ini khusus pemilik.
ADMIN_ACTIONS = ("upload", "photos_save", "teks_save", "proyek_save", "proyek_order", "devlog_save", "video_save", "video_delete", "video_order", "resolve_video", "status_set", "status_heartbeat")


def gh(method, path, body=None):
    _, token, repo, _ = cfg()
    url = "https://api.github.com/repos/%s%s" % (repo, path)
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={
            "Authorization": "Bearer " + token,
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "dmsdev-admin",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {}
    except Exception:
        raise ApiError(502, "Tidak bisa menghubungi GitHub")


def need(status, ok, what):
    if status not in ok:
        raise ApiError(502, "GitHub menolak (%s, kode %s)" % (what, status))


def read_manifest():
    _, _, _, branch = cfg()
    st, js = gh("GET", "/contents/%s?ref=%s" % (MANIFEST_PATH, branch))
    if st == 404:
        return {"foto": []}
    need(st, (200,), "baca manifest")
    m = json.loads(base64.b64decode(js["content"]).decode("utf-8"))
    if not isinstance(m.get("foto"), list):
        m["foto"] = []
    return m


def read_teks():
    _, _, _, branch = cfg()
    st, js = gh("GET", "/contents/%s?ref=%s" % (TEKS_PATH, branch))
    if st == 404:
        return {"items": []}
    need(st, (200,), "baca teks")
    m = json.loads(base64.b64decode(js["content"]).decode("utf-8"))
    if not isinstance(m.get("items"), list):
        m["items"] = []
    return m


def read_file(path):
    _, _, _, branch = cfg()
    st, js = gh("GET", "/contents/%s?ref=%s" % (path, branch))
    if st == 404:
        return None
    need(st, (200,), "baca " + path)
    return base64.b64decode(js["content"]).decode("utf-8")


def read_json(path, default):
    raw = read_file(path)
    return default if raw is None else json.loads(raw)


def dump(obj):
    return (json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def safe_url(v):
    if not v or len(v) > MAX_URL or re.search(r"[\x00-\x20\x7f\\]", v):
        return False
    m = re.match(r"([A-Za-z][A-Za-z0-9+.-]*):", v)
    if m:
        s = m.group(1).lower()
        if s in ("http", "https"):
            return bool(re.match(r"https?://[^/]", v, re.I))
        return s in ("mailto", "tel")
    return not v.startswith("//") and ":" not in re.split(r"[/?#]", v)[0]


def safe_http_url(v):
    return bool(v) and safe_url(v) and re.match(r"https?://[^/]", str(v), re.I)


def clean_text(v, limit, allow_nl=False):
    v = str(v if v is not None else "")
    if allow_nl:
        v = re.sub(r"[ \t]+", " ", re.sub(r"[\x00-\x09\x0b-\x1f\x7f]", "", v)).strip()
        v = re.sub(r"\n{3,}", "\n\n", v)
    else:
        v = re.sub(r"[\s\x00-\x1f\x7f]+", " ", v).strip()
    if len(v) > limit:
        raise ApiError(400, "Teks terlalu panjang (maks %d karakter)" % limit)
    return v


class _TikTokRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not TIKTOK_HOST.search(urlparse(newurl).hostname or ""):
            raise ApiError(400, "Arah link TikTok tidak dikenal")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch_tiktok(url, agent=TIKTOK_AGENT):
    req = urllib.request.Request(url, headers={"User-Agent": agent, "Accept-Language": "id-ID,id;q=0.9,en;q=0.8"})
    opener = urllib.request.build_opener(_TikTokRedirect())
    try:
        with opener.open(req, timeout=TIKTOK_TIMEOUT) as r:
            return r.read(TIKTOK_FETCH_LIMIT).decode("utf-8", "replace"), r.geturl()
    except urllib.error.HTTPError as e:
        raw = e.read(min(TIKTOK_FETCH_LIMIT, 65536)).decode("utf-8", "replace")
        return raw, getattr(e, "geturl", lambda: url)()


def tiktok_meta(text):
    out = {}
    for tag in re.findall(r"<meta\b[^>]*>", text, re.I):
        k = re.search(r'(?:property|name)=["\']([^"\']+)["\']', tag, re.I)
        v = re.search(r'content=["\']([^"\']*)["\']', tag, re.I)
        if k and v:
            out[k.group(1).lower()] = html.unescape(v.group(1))
    return out


def tiktok_canonical(raw, fallback):
    parts = urlparse(raw or fallback)
    if parts.scheme not in ("http", "https") or not TIKTOK_HOST.search(parts.hostname or ""):
        parts = urlparse(fallback)
    return urlunparse((parts.scheme or "https", parts.netloc or "www.tiktok.com", parts.path, "", "", ""))


def tiktok_title(raw, url):
    s = re.sub(r"[\s\x00-\x1f\x7f]+", " ", html.unescape(str(raw or ""))).strip()
    s = re.sub(r"^(?:TikTok\s*[·|\-–]\s*)+", "", s, flags=re.I).strip()[:VIDEO_TEXT["judul"]]
    if not s:
        m = re.search(r"/@([^/?#]+)/", url)
        s = "Video TikTok" + (" @" + m.group(1) if m else "")
    return s


def resolve_tiktok(url):
    u = str(url or "").strip()
    if not safe_http_url(u):
        raise ApiError(400, "URL video harus http/https yang valid")
    if not TIKTOK_HOST.search(urlparse(u).hostname or ""):
        raise ApiError(400, "Link harus tiktok.com, vt.tiktok.com, atau vm.tiktok.com")
    page, final = fetch_tiktok(u)
    meta = tiktok_meta(page)
    vid = ""
    m = TIKTOK_ID.search(final)
    if m:
        vid = m.group(1)
    if not vid:
        m = re.search(r"/(?:embed|player)/v\d+/(\d+)", meta.get("lark:url:video_iframe_url", ""))
        if m:
            vid = m.group(1)
    oembed = {}
    if not vid:
        raw, _ = fetch_tiktok("https://www.tiktok.com/oembed?" + urlencode({"url": final or u}), "Mozilla/5.0 (compatible; DMSdevAdmin)")
        try:
            oembed = json.loads(raw)
        except Exception:
            oembed = {}
        m = re.search(r"/(?:embed|player)/v\d+/(\d+)", str(oembed.get("html", "")))
        if m:
            vid = m.group(1)
        elif str(oembed.get("embed_product_id", "")).isdigit():
            vid = str(oembed["embed_product_id"])
    if not vid:
        full = tiktok_canonical(meta.get("og:url") or final, u)
        return {
            "ok": True,
            "kategori": "tiktok",
            "videoId": "",
            "url": full,
            "embedUrl": "https://www.tiktok.com/embed/v2?url=" + urllib.request.quote(full, safe=""),
            "judul": tiktok_title(oembed.get("title") or meta.get("og:title") or "Video TikTok", full),
            "deskripsi": clean_text(oembed.get("description") or meta.get("og:description") or "", VIDEO_TEXT["deskripsi"]),
            "thumb": str(oembed.get("thumbnail_url") or meta.get("og:image") or "")[:500],
            "fallback": True,
        }
    full = tiktok_canonical(meta.get("og:url") or final, u)
    if not TIKTOK_ID.search(full):
        full = tiktok_canonical(final, u)
    thumb = str(oembed.get("thumbnail_url") or meta.get("og:image") or meta.get("twitter:image") or "")[:500]
    if not safe_http_url(thumb):
        thumb = ""
    return {
        "ok": True,
        "kategori": "tiktok",
        "videoId": vid,
        "url": full,
        "embedUrl": "https://www.tiktok.com/embed/v3/" + vid,
        "judul": tiktok_title(oembed.get("title") or meta.get("og:title") or meta.get("lark:url:video_title"), full),
        "deskripsi": clean_text(oembed.get("description") or meta.get("og:description") or "", VIDEO_TEXT["deskripsi"]),
        "thumb": thumb,
        "fallback": False,
    }


def do_resolve_video(payload):
    return resolve_tiktok(payload.get("url"))


def parse_video_url(url):
    u = str(url or "").strip()
    if not safe_http_url(u):
        raise ApiError(400, "URL video harus http/https yang valid")
    low = u.lower()
    # YouTube
    m = re.search(r"(?:youtube\.com/(?:watch\?v=|embed/|shorts/)|youtu\.be/)([A-Za-z0-9_-]{6,})", u)
    if m:
        vid = m.group(1)
        return {"kategori": "youtube", "embedUrl": "https://www.youtube.com/embed/%s" % vid, "thumb": "https://i.ytimg.com/vi/%s/hqdefault.jpg" % vid}
    # TikTok
    if "tiktok.com/" in low:
        m = TIKTOK_ID.search(u)
        if m:
            vid = m.group(1)
            return {"kategori": "tiktok", "embedUrl": "https://www.tiktok.com/embed/v3/" + vid, "thumb": "", "videoId": vid, "fallback": False}
        try:
            info = resolve_tiktok(u)
            return {"kategori": "tiktok", "embedUrl": info["embedUrl"], "thumb": info["thumb"], "videoId": info["videoId"], "judul": info["judul"], "deskripsi": info["deskripsi"], "url": info["url"], "fallback": False}
        except ApiError:
            return {"kategori": "tiktok", "embedUrl": "https://www.tiktok.com/embed/v2?url=" + urllib.request.quote(u, safe=""), "thumb": "", "fallback": True}
    # Google Drive
    m = re.search(r"drive\.google\.com/(?:file/d/|open\?id=|uc\?id=)([A-Za-z0-9_-]+)", u)
    if not m:
        m = re.search(r"[?&]id=([A-Za-z0-9_-]+)", u) if "drive.google.com" in low else None
    if m:
        fid = m.group(1)
        return {"kategori": "gdrive", "embedUrl": "https://drive.google.com/file/d/%s/preview" % fid, "thumb": ""}
    # Direct video/cloudinary
    if re.search(r"\.(mp4|webm)(?:$|[?#])", low) or "res.cloudinary.com/" in low:
        cat = "webm" if ".webm" in low else "mp4"
        return {"kategori": cat, "embedUrl": "", "thumb": ""}
    return {"kategori": "lainnya", "embedUrl": "", "thumb": ""}


def read_video():
    data = read_json(VIDEO_PATH, {"items": []})
    if not isinstance(data, dict) or not isinstance(data.get("items"), list):
        return {"items": []}
    return data


def read_cloud():
    data = read_json(CLOUD_PATH, {})
    if not isinstance(data, dict):
        data = {}
    return {
        "cloud_name": clean_text(data.get("cloud_name") or "klrug6s4", CLOUD_LIMIT["cloud_name"]),
        "upload_preset": clean_text(data.get("upload_preset") or "Dmsdev_video", CLOUD_LIMIT["upload_preset"]),
        "folder": clean_text(data.get("folder") or "dmsdev-video", CLOUD_LIMIT["folder"]),
    }


def read_status():
    data = read_json(STATUS_PATH, {})
    if not isinstance(data, dict):
        data = {}
    def node(k):
        v = data.get(k)
        if not isinstance(v, dict):
            v = {}
        ts = str(v.get("updatedAt") or "")
        return {"online": bool(v.get("online")), "updatedAt": ts[:40]}
    return {"admin": node("admin"), "owner": node("owner")}


def read_stats():
    data = read_json(STATS_PATH, {})
    if not isinstance(data, dict):
        data = {}
    pages = data.get("pages")
    projects = data.get("projects")
    if not isinstance(pages, dict):
        pages = {}
    if not isinstance(projects, dict):
        projects = {}
    clean_pages = {}
    for k, v in pages.items():
        k = str(k)
        if k in STATS_PAGE_KEYS and isinstance(v, (int, float)):
            clean_pages[k] = max(0, int(v))
    clean_projects = {}
    for k, v in projects.items():
        if not isinstance(v, dict):
            continue
        views = max(0, int(v.get("views", 0))) if isinstance(v.get("views", 0), (int, float)) else 0
        clicks = max(0, int(v.get("clicks", 0))) if isinstance(v.get("clicks", 0), (int, float)) else 0
        clean_projects[str(k)] = {"views": views, "clicks": clicks}
    return {"pages": clean_pages, "projects": clean_projects, "updatedAt": str(data.get("updatedAt") or "")[:40]}


def do_link_save(payload):
    changes = payload.get("changes")
    if not isinstance(changes, list) or not changes or len(changes) > 300:
        raise ApiError(400, "Data link tidak valid")
    data = read_json(LINK_PATH, {"items": []})
    by_id = {x.get("id"): x for x in data["items"]}
    changed = 0
    for c in changes:
        if not isinstance(c, dict) or str(c.get("id", "")) not in by_id:
            raise ApiError(404, "Link tidak ditemukan, muat ulang halaman")
        it = by_id[str(c["id"])]
        val = str(c.get("url") or "").strip() or it["orig"]
        if val != it["orig"] and not safe_url(val):
            raise ApiError(400, "Link tidak diizinkan: " + val[:60])
        if it.get("url") != val:
            it["url"] = val
            changed += 1
    if not changed:
        return {"ok": True, "changed": False}
    commit("Link: ubah %d bagian" % changed, {LINK_PATH: dump(data)}, [], None)
    return {"ok": True, "changed": True}


def meta_pattern(key):
    """Regex dengan grup (awal)(isi)(akhir) untuk satu tag."""
    if key == "title":
        return r"(<title>)(.*?)(</title>)"
    attr, name = META_ATTR[key]
    return r'(<meta\b(?=[^>]*\s%s="%s")[^>]*?\scontent=")([^"]*)(")' % (attr, re.escape(name))


def load_page(payload):
    page = str(payload.get("page", ""))
    if page not in PAGES:
        raise ApiError(400, "Halaman tidak dikenal")
    src = read_file(page + ".html")
    if src is None:
        raise ApiError(404, "Halaman tidak ditemukan")
    end = src.find("</head>")
    if end < 0:
        raise ApiError(400, "Halaman tidak punya </head>")
    return page, src[:end], src[end:]


def do_meta_get(payload):
    page, head, _ = load_page(payload)
    out = {}
    for k in META_LIMIT:
        m = re.search(meta_pattern(k), head, re.S)
        out[k] = html.unescape(m.group(2)).strip() if m else None
    return {"ok": True, "page": page, "meta": out}


def do_meta_save(payload):
    page, head, rest = load_page(payload)
    fields = payload.get("fields")
    if not isinstance(fields, dict) or not fields or any(k not in META_LIMIT for k in fields):
        raise ApiError(400, "Data SEO tidak valid")
    saved = {}
    for k, v in fields.items():
        v = re.sub(r"[\s\x00-\x1f]+", " ", str(v or "")).strip()
        if not v or len(v) > META_LIMIT[k]:
            raise ApiError(400, "%s wajib diisi, maksimal %d karakter" % (k, META_LIMIT[k]))
        m = re.search(meta_pattern(k), head, re.S)
        if not m:
            raise ApiError(400, "Tag %s belum ada di halaman ini" % k)
        if html.unescape(m.group(2)).strip() != v:
            head = head[:m.start(2)] + html.escape(v) + head[m.end(2):]
            saved[k] = v
    if not saved:
        return {"ok": True, "changed": False}
    meta = read_json(META_PATH, {})
    meta.setdefault(page, {}).update(saved)
    commit("SEO: ubah %s.html" % page, {page + ".html": (head + rest).encode("utf-8"), META_PATH: dump(meta)}, [], None)
    return {"ok": True, "changed": True}


def render_card(p):
    e = lambda k: html.escape(str(p.get(k) or ""))

    def a(url, label, attrs):
        ext = ' target="_blank" rel="noopener noreferrer"' if re.match(r"https?:", url, re.I) else ""
        return '<a href="%s"%s %s>%s</a>' % (html.escape(url), ext, attrs, html.escape(label))

    extra = 'class="btn-glass" style="margin-left: 8px; padding: 6px 12px; font-size: 0.82rem;"'
    out = ['        <article class="glass-card project-card tilt-card" data-category="%s" data-project-id="%s">' % (e("kategori"), e("id"))]
    if p.get("gambar"):
        size = ' width="%d" height="%d"' % (p["w"], p["h"]) if p.get("w") and p.get("h") else ""
        out.append('          <img src="%s" alt="%s"%s loading="lazy" decoding="async" class="lightbox-trigger">'
                   % (e("gambar"), html.escape(p.get("alt") or p.get("judul", "")), size))
    out += ['          <div class="card-body">',
            '            <span class="card-cat">%s</span>' % e("cat"),
            '            <h3>%s</h3>' % e("judul"),
            '            <p>%s</p>' % e("desk")]
    if p.get("tags"):
        out.append('            <p style="font-size: 0.8rem; opacity: 0.75;">%s</p>' % html.escape(" • ".join(p["tags"])))
    if p.get("link"):
        out.append("            " + a(p["link"], p.get("link_label") or "Lihat detail →", 'class="card-link"'))
    if p.get("link2"):
        out.append("            " + a(p["link2"], p.get("link2_label") or "Buka", extra))
    if p.get("kode"):
        out.append("            " + a(p["kode"], "Source Code", extra))
    out += ["          </div>", "        </article>"]
    return "\n".join(out)


def render_page(src, items):
    if src.count(MARK_A) != 1 or src.count(MARK_B) != 1 or src.index(MARK_A) > src.index(MARK_B):
        raise ApiError(400, "Penanda proyek di proyek.html tidak ditemukan")
    head, rest = src.split(MARK_A)
    cards = "\n\n".join(render_card(p) for p in items)
    return head + MARK_A + "\n" + cards + "\n        " + MARK_B + rest.split(MARK_B)[1]


def read_proyek():
    data = read_json(PROYEK_PATH, None)
    if data is None:
        raise ApiError(404, "data/proyek.json belum ada, pasang Fase 3 dulu")
    return data


def save_proyek(message, data, add=None, delete=()):
    src = read_file(PROYEK_HTML)
    if src is None:
        raise ApiError(404, "proyek.html tidak ditemukan")
    files = {PROYEK_PATH: dump(data), PROYEK_HTML: render_page(src, data["items"]).encode("utf-8")}
    files.update(add or {})
    commit(message, files, list(delete), None)


def unused_images(old, items):
    """Hanya hapus gambar buatan admin yang tidak dipakai proyek lain."""
    if old and old.startswith(PROYEK_DIR + "/") and ".." not in old and all(x.get("gambar") != old for x in items):
        return [old]
    return []


def do_proyek_save(payload, owner=True):
    req = payload.get("item")
    if not isinstance(req, dict):
        raise ApiError(400, "Data proyek tidak valid")
    data = read_proyek()
    pid = str(req.get("id") or "")
    old = next((x for x in data["items"] if x["id"] == pid), None)
    if pid and not old:
        raise ApiError(404, "Proyek tidak ditemukan, muat ulang halaman")
    if not old and len(data["items"]) >= MAX_PROYEK:
        raise ApiError(400, "Maksimal %d proyek" % MAX_PROYEK)
    item = dict(old or {"id": "p" + secrets.token_hex(4), "gambar": "", "w": 0, "h": 0})
    for k, n in PROYEK_TEXT.items():
        v = re.sub(r"[\s\x00-\x1f]+", " ", str(req.get(k) or "")).strip()
        if len(v) > n:
            raise ApiError(400, "%s maksimal %d karakter" % (k, n))
        item[k] = v
    if not item["judul"] or not item["desk"]:
        raise ApiError(400, "Judul dan deskripsi wajib diisi")
    if req.get("kategori") not in ("web", "game"):
        raise ApiError(400, "Kategori harus web atau game")
    item["kategori"] = req["kategori"]
    item["cat"] = item["cat"] or ("WEB DEV" if item["kategori"] == "web" else "GAME DEV")
    for k in PROYEK_URL:
        v = str(req.get(k) or "").strip()
        if not owner:
            if v and v != item.get(k, ""):
                raise ApiError(403, "Link hanya bisa diubah pemilik")
            v = item.get(k, "")
            item[k] = v
            continue
        if v and not safe_url(v):
            raise ApiError(400, "Link tidak diizinkan: " + v[:60])
        item[k] = v
    for k, n in STUDI_TEXT.items():
        v = re.sub(r"[ \t]+", " ", re.sub(r"[\x00-\x09\x0b-\x1f]", "", str(req.get(k) or ""))).strip()
        v = re.sub(r"\n{3,}", "\n\n", v)
        if len(v) > n:
            raise ApiError(400, "%s maksimal %d karakter" % (k, n))
        if v:
            item[k] = v
        else:
            item.pop(k, None)
    tags = req.get("tags") or []
    if not isinstance(tags, list):
        raise ApiError(400, "Tag tidak valid")
    tags = [t for t in (re.sub(r"\s+", " ", str(t)).strip() for t in tags) if t]
    if len(tags) > 8 or any(len(t) > 30 for t in tags):
        raise ApiError(400, "Maksimal 8 tag, tiap tag 30 karakter")
    item["tags"] = tags

    add = {}
    if payload.get("image"):
        try:
            raw = base64.b64decode(payload["image"], validate=True)
        except Exception:
            raise ApiError(400, "Gambar tidak valid")
        if not raw or len(raw) > MAX_BYTES:
            raise ApiError(413, "Gambar kosong atau lebih dari 3 MB")
        ext = sniff(raw)
        if not ext:
            raise ApiError(415, "Format harus WebP, PNG, atau JPG")
        path = "%s/%s-%s.%s" % (PROYEK_DIR, item["id"], secrets.token_hex(2), ext)
        add[path] = raw
        item.update(gambar=path, w=clamp_dim(payload.get("w")), h=clamp_dim(payload.get("h")))
    if item == old:
        return {"ok": True, "changed": False}
    if old:
        data["items"][data["items"].index(old)] = item
    else:
        data["items"].append(item)
    dels = unused_images(old.get("gambar"), data["items"]) if old else []
    save_proyek("Proyek: %s %s" % ("ubah" if old else "tambah", item["id"]), data, add, dels)
    return {"ok": True, "changed": True}


def do_proyek_delete(payload):
    data = read_proyek()
    target = next((x for x in data["items"] if x["id"] == str(payload.get("id", ""))), None)
    if not target:
        raise ApiError(404, "Proyek tidak ditemukan")
    data["items"].remove(target)
    save_proyek("Proyek: hapus %s" % target["id"], data, None, unused_images(target.get("gambar"), data["items"]))
    return {"ok": True}


def do_proyek_order(payload):
    data = read_proyek()
    by_id = {x["id"]: x for x in data["items"]}
    ids = payload.get("ids")
    if not isinstance(ids, list) or sorted(map(str, ids)) != sorted(by_id):
        raise ApiError(409, "Daftar proyek berubah, muat ulang halaman")
    new = [by_id[str(i)] for i in ids]
    if new == data["items"]:
        return {"ok": True, "changed": False}
    data["items"] = new
    save_proyek("Proyek: ubah urutan", data)
    return {"ok": True, "changed": True}


def read_devlog():
    data = read_json(DEVLOG_PATH, [])
    if not isinstance(data, list) or not all(isinstance(x, dict) for x in data):
        raise ApiError(400, "Format data/devlog.json harus berupa larik entri")
    return data


def devlog_id(item):
    """ID dari isi entri (tidak disimpan di file, supaya skema devlog.json tetap sama)."""
    raw = json.dumps(item, sort_keys=True, ensure_ascii=False).encode("utf-8")
    return hashlib.sha1(raw).hexdigest()[:8]


def do_devlog_save(payload):
    req = payload.get("item")
    if not isinstance(req, dict):
        raise ApiError(400, "Data devlog tidak valid")
    data = read_devlog()
    rid = str(req.get("id") or "")
    old = next((x for x in data if devlog_id(x) == rid), None) if rid else None
    if rid and not old:
        raise ApiError(404, "Entri tidak ditemukan, muat ulang halaman")
    if not old and len(data) >= MAX_DEVLOG:
        raise ApiError(400, "Maksimal %d entri" % MAX_DEVLOG)
    tanggal = str(req.get("tanggal") or "").strip()
    try:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", tanggal):
            raise ValueError
        datetime.strptime(tanggal, "%Y-%m-%d")
    except ValueError:
        raise ApiError(400, "Tanggal harus berformat YYYY-MM-DD")
    item = dict(old or {})
    item["tanggal"] = tanggal
    for k, n in DEVLOG_LIMIT.items():
        v = re.sub(r"[\s\x00-\x1f\x7f]+", " ", str(req.get(k) or "")).strip()
        if len(v) > n:
            raise ApiError(400, "%s maksimal %d karakter" % (k, n))
        item[k] = v
    item["tag"] = item["tag"].upper() or "UPDATE"
    if not item["judul"] or not item["isi"]:
        raise ApiError(400, "Judul dan isi wajib diisi")
    if item == old:
        return {"ok": True, "changed": False}
    if any(x is not old and x == item for x in data):
        raise ApiError(400, "Entri yang sama sudah ada")
    if old:
        data[data.index(old)] = item
    else:
        data.append(item)
    commit("Devlog: %s %s" % ("ubah" if old else "tambah", rid if old else devlog_id(item)),
           {DEVLOG_PATH: dump(data)}, [], None)
    return {"ok": True, "changed": True}


def do_devlog_delete(payload):
    data = read_devlog()
    rid = str(payload.get("id", ""))
    target = next((x for x in data if devlog_id(x) == rid), None)
    if not target:
        raise ApiError(404, "Entri tidak ditemukan, muat ulang halaman")
    data.remove(target)
    commit("Devlog: hapus %s" % rid, {DEVLOG_PATH: dump(data)}, [], None)
    return {"ok": True}


def do_maint_save(payload):
    aktif = payload.get("aktif")
    if not isinstance(aktif, bool):
        raise ApiError(400, "Status maintenance tidak valid")
    new = {"aktif": aktif}
    for k, n in MAINT_LIMIT.items():
        v = re.sub(r"[\s\x00-\x1f\x7f]+", " ", str(payload.get(k) or "")).strip()
        if len(v) > n:
            raise ApiError(400, "%s maksimal %d karakter" % (k, n))
        new[k] = v
    old = read_json(MAINT_PATH, {})
    if not isinstance(old, dict):
        old = {}
    if old == new:
        return {"ok": True, "changed": False}
    label = ("aktif" if aktif else "nonaktif") if bool(old.get("aktif")) != aktif else "ubah pesan"
    commit("Maintenance: " + label, {MAINT_PATH: dump(new)}, [], None)
    return {"ok": True, "changed": True}


def do_video_save(payload):
    req = payload.get("item")
    if not isinstance(req, dict):
        raise ApiError(400, "Data video tidak valid")
    data = read_video()
    vid = str(req.get("id") or "")
    old = next((x for x in data["items"] if x.get("id") == vid), None)
    if vid and not old:
        raise ApiError(404, "Video tidak ditemukan, muat ulang halaman")
    if not old and len(data["items"]) >= MAX_VIDEO:
        raise ApiError(400, "Maksimal %d video" % MAX_VIDEO)
    item = dict(old or {"id": "v" + secrets.token_hex(4), "createdAt": datetime.now(timezone.utc).strftime("%Y-%m-%d")})
    item["judul"] = clean_text(req.get("judul"), VIDEO_TEXT["judul"])
    item["deskripsi"] = clean_text(req.get("deskripsi"), VIDEO_TEXT["deskripsi"], allow_nl=True)
    item["kategori"] = clean_text(req.get("kategori"), VIDEO_TEXT["kategori"]).lower() or "lainnya"
    tipe = str(req.get("tipe") or "embed").lower()
    if tipe not in VIDEO_TYPES:
        raise ApiError(400, "Tipe video tidak valid")
    url = str(req.get("url") or "").strip()
    if not safe_http_url(url):
        raise ApiError(400, "URL video harus http/https yang valid")
    parsed = parse_video_url(url)
    if parsed.get("url"):
        url = parsed["url"]
    if tipe == "file":
        if not re.search(r"\.(mp4|webm)(?:$|[?#])", url.lower()) and "res.cloudinary.com/" not in url.lower():
            raise ApiError(400, "Upload file harus berupa URL .mp4/.webm/Cloudinary")
        item["kategori"] = parsed["kategori"] if parsed["kategori"] in ("mp4", "webm") else item["kategori"]
        if item["kategori"] not in ("mp4", "webm"):
            item["kategori"] = "mp4"
        item["embedUrl"] = ""
        item["fallback"] = False
    else:
        if parsed["embedUrl"] or parsed["kategori"] in ("youtube", "tiktok", "gdrive", "lainnya"):
            item["kategori"] = parsed["kategori"]
        item["embedUrl"] = parsed.get("embedUrl") or ""
    if item["kategori"] not in VIDEO_CATS:
        item["kategori"] = "lainnya"
    item["tipe"] = tipe
    item["url"] = url
    item["thumb"] = str(req.get("thumb") or parsed.get("thumb") or "")[:500]
    if item["thumb"] and not safe_http_url(item["thumb"]):
        item["thumb"] = ""
    if not item["judul"] and parsed.get("judul"):
        item["judul"] = clean_text(parsed["judul"], VIDEO_TEXT["judul"])
    if not item["deskripsi"] and parsed.get("deskripsi"):
        item["deskripsi"] = clean_text(parsed["deskripsi"], VIDEO_TEXT["deskripsi"], allow_nl=True)
    fb = req.get("fallback")
    item["fallback"] = bool(fb) if isinstance(fb, bool) else bool(old and old.get("fallback")) or bool(parsed.get("fallback"))
    item["w"] = clamp_dim(req.get("w"))
    item["h"] = clamp_dim(req.get("h"))
    if not item["judul"]:
        raise ApiError(400, "Judul video wajib diisi")
    if item == old:
        return {"ok": True, "changed": False}
    if old:
        data["items"][data["items"].index(old)] = item
    else:
        data["items"].insert(0, item)
    commit("Video: %s %s" % ("ubah" if old else "tambah", item["id"]), {VIDEO_PATH: dump(data)}, [], None)
    return {"ok": True, "changed": True}


def do_video_delete(payload):
    data = read_video()
    vid = str(payload.get("id") or "")
    target = next((x for x in data["items"] if x.get("id") == vid), None)
    if not target:
        raise ApiError(404, "Video tidak ditemukan")
    data["items"] = [x for x in data["items"] if x.get("id") != vid]
    commit("Video: hapus %s" % vid, {VIDEO_PATH: dump(data)}, [], None)
    return {"ok": True}


def do_video_order(payload):
    data = read_video()
    by_id = {x.get("id"): x for x in data["items"]}
    ids = payload.get("ids")
    if not isinstance(ids, list) or sorted(map(str, ids)) != sorted(by_id):
        raise ApiError(409, "Daftar video berubah, muat ulang halaman")
    new = [by_id[str(i)] for i in ids]
    if new == data["items"]:
        return {"ok": True, "changed": False}
    data["items"] = new
    commit("Video: ubah urutan", {VIDEO_PATH: dump(data)}, [], None)
    return {"ok": True, "changed": True}


def do_cloud_save(payload):
    cloud = {
        "cloud_name": clean_text(payload.get("cloud_name"), CLOUD_LIMIT["cloud_name"]),
        "upload_preset": clean_text(payload.get("upload_preset"), CLOUD_LIMIT["upload_preset"]),
        "folder": clean_text(payload.get("folder"), CLOUD_LIMIT["folder"]),
    }
    if not cloud["cloud_name"] or not cloud["upload_preset"]:
        raise ApiError(400, "Cloud Name dan Upload Preset wajib diisi")
    if not re.fullmatch(r"[A-Za-z0-9_-]+", cloud["cloud_name"]):
        raise ApiError(400, "Cloud Name tidak valid")
    if not re.fullmatch(r"[A-Za-z0-9_-]+", cloud["upload_preset"]):
        raise ApiError(400, "Upload Preset tidak valid")
    if cloud["folder"] and not re.fullmatch(r"[A-Za-z0-9/_-]+", cloud["folder"]):
        raise ApiError(400, "Folder Cloudinary tidak valid")
    old = read_cloud()
    if old == cloud:
        return {"ok": True, "changed": False}
    commit("Cloudinary: simpan konfigurasi", {CLOUD_PATH: dump(cloud)}, [], None)
    return {"ok": True, "changed": True}


OWNER_HEARTBEAT_TTL = 120


def read_status():
    data = read_json(STATUS_PATH, {})
    if not isinstance(data, dict):
        data = {}
    def node(k):
        v = data.get(k)
        if not isinstance(v, dict):
            v = {}
        ts = str(v.get("updatedAt") or "")
        online = bool(v.get("online"))
        if k in ("admin", "owner") and ts:
            try:
                dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
                if (datetime.now(timezone.utc) - dt).total_seconds() > OWNER_HEARTBEAT_TTL:
                    online = False
            except Exception:
                pass
        return {"online": online, "updatedAt": ts[:40]}
    return {"admin": node("admin"), "owner": node("owner")}


def do_status_heartbeat(payload, role):
    if role not in ("admin", "pemilik"):
        raise ApiError(403, "Tidak diizinkan")
    who = "owner" if role == "pemilik" else "admin"
    data = read_json(STATUS_PATH, {})
    if not isinstance(data, dict):
        data = {}
    if not isinstance(data.get(who), dict):
        data[who] = {}
    now = datetime.now(timezone.utc)
    prev_ts = str(data[who].get("updatedAt") or "")
    if data[who].get("online") and prev_ts:
        try:
            prev_dt = datetime.fromisoformat(prev_ts.replace("Z", "+00:00"))
            if (now - prev_dt).total_seconds() < 30:
                return {"ok": True, "throttled": True, "status": {who: data[who]}}
        except Exception:
            pass
    data[who]["online"] = True
    data[who]["updatedAt"] = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    commit("Status: %s heartbeat" % who, {STATUS_PATH: dump(data)}, [], None)
    return {"ok": True, "status": {who: data[who]}}


def do_status_set(payload, role):
    data = read_status()
    who = str(payload.get("who") or "admin").lower()
    if who not in ("admin", "owner"):
        raise ApiError(400, "Status tidak valid")
    if who == "owner" and role != "pemilik":
        raise ApiError(403, "Hanya pemilik yang boleh mengubah status pemilik")
    if who == "admin" and role not in ("admin", "pemilik"):
        raise ApiError(403, "Tidak diizinkan")
    online = payload.get("online")
    if not isinstance(online, bool):
        raise ApiError(400, "Status harus boolean")
    if data[who]["online"] == online:
        return {"ok": True, "changed": False}
    data[who]["online"] = online
    data[who]["updatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    label = "admin" if who == "admin" else "pemilik"
    commit("Status: %s %s" % (label, "online" if online else "offline"), {STATUS_PATH: dump(data)}, [], None)
    return {"ok": True, "changed": True, "status": data}


def do_status_public():
    st = read_status()
    return {"ok": True, "admin": {"online": bool(st["admin"].get("online")), "updatedAt": st["admin"].get("updatedAt", "")}}


def do_stats_hit(payload):
    return {"ok": True, "disabled": True}
    kind = str(payload.get("type") or "")
    key = str(payload.get("key") or "")
    if kind not in ("page", "project_click"):
        raise ApiError(400, "Tipe statistik tidak valid")
    stats = read_stats()
    if kind == "page":
        if key not in STATS_PAGE_KEYS:
            raise ApiError(400, "Halaman statistik tidak dikenal")
        stats["pages"][key] = int(stats["pages"].get(key, 0)) + 1
    else:
        proyek = read_json(PROYEK_PATH, {"items": []})
        ids = [str(x.get("id")) for x in proyek.get("items", []) if isinstance(x, dict)]
        if key not in ids and key not in STATIC_PROJECT_KEYS:
            raise ApiError(404, "Proyek tidak ditemukan")
        p = stats["projects"].setdefault(key, {"views": 0, "clicks": 0})
        p["clicks"] = int(p.get("clicks", 0)) + 1
    stats["updatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    commit("Stats: hit %s %s" % (kind, key[:40]), {STATS_PATH: dump(stats)}, [], None)
    return {"ok": True}


def commit(message, add_files, delete_paths, manifest):
    """Satu commit: tambah/hapus file + perbarui manifest."""
    _, _, _, branch = cfg()
    st, ref = gh("GET", "/git/ref/heads/" + branch)
    need(st, (200,), "baca branch")
    head = ref["object"]["sha"]
    st, c = gh("GET", "/git/commits/" + head)
    need(st, (200,), "baca commit")
    base_tree = c["tree"]["sha"]

    entries = []
    for path, data in add_files.items():
        st, b = gh("POST", "/git/blobs", {"content": base64.b64encode(data).decode(), "encoding": "base64"})
        need(st, (201,), "unggah foto")
        entries.append({"path": path, "mode": "100644", "type": "blob", "sha": b["sha"]})

    manifest_entries = []
    if manifest is not None:
        mjson = json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"
        st, b = gh("POST", "/git/blobs", {"content": mjson, "encoding": "utf-8"})
        need(st, (201,), "unggah manifest")
        manifest_entries = [{"path": MANIFEST_PATH, "mode": "100644", "type": "blob", "sha": b["sha"]}]

    deletions = [{"path": p, "mode": "100644", "type": "blob", "sha": None} for p in delete_paths]
    st, t = gh("POST", "/git/trees", {"base_tree": base_tree, "tree": entries + deletions + manifest_entries})
    if st == 422 and deletions:
        # file sudah tidak ada di repo: cukup perbarui manifest
        st, t = gh("POST", "/git/trees", {"base_tree": base_tree, "tree": entries + manifest_entries})
    need(st, (201,), "buat tree")

    st, nc = gh("POST", "/git/commits", {"message": message, "tree": t["sha"], "parents": [head]})
    need(st, (201,), "buat commit")
    st, _ = gh("PATCH", "/git/refs/heads/" + branch, {"sha": nc["sha"]})
    if st in (409, 422):
        raise ApiError(409, "Ada perubahan lain di repo, coba lagi")
    need(st, (200,), "perbarui branch")


def sniff(data):
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def clean_alt(v):
    v = re.sub(r"\s+", " ", str(v or "")).strip()[:80]
    return v or "foto"


def clamp_dim(v):
    try:
        v = int(v)
    except Exception:
        return 0
    return v if 1 <= v <= 10000 else 0


def do_upload(payload):
    try:
        data = base64.b64decode(payload.get("data", ""), validate=True)
    except Exception:
        raise ApiError(400, "Data foto tidak valid")
    if not data or len(data) > MAX_BYTES:
        raise ApiError(413, "Foto kosong atau lebih dari 3 MB")
    ext = sniff(data)
    if not ext:
        raise ApiError(415, "Format harus WebP, PNG, atau JPG")

    manifest = read_manifest()
    if len(manifest["foto"]) >= MAX_ITEMS:
        raise ApiError(400, "Galeri penuh (maksimal %d foto)" % MAX_ITEMS)

    fid = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S") + "-" + secrets.token_hex(2)
    path = "%s/%s.%s" % (IMG_DIR, fid, ext)
    item = {
        "id": fid,
        "src": path,
        "alt": clean_alt(payload.get("alt")),
        "w": clamp_dim(payload.get("w")),
        "h": clamp_dim(payload.get("h")),
    }
    manifest["foto"].insert(0, item)
    commit("Galeri: tambah foto %s" % fid, {path: data}, [], manifest)
    return {"ok": True, "item": item}


def do_delete(payload):
    fid = str(payload.get("id", ""))
    manifest = read_manifest()
    target = next((x for x in manifest["foto"] if x.get("id") == fid), None)
    if not target:
        raise ApiError(404, "Foto tidak ditemukan")
    manifest["foto"] = [x for x in manifest["foto"] if x.get("id") != fid]
    src = str(target.get("src", ""))
    still_used = any(x.get("src") == src for x in manifest["foto"])
    safe = (src.startswith("galeri-media/") or src.startswith("galery/")) and ".." not in src
    dels = [src] if (safe and not still_used) else []
    commit("Galeri: hapus foto %s" % fid, {}, dels, manifest)
    return {"ok": True}


def do_photos_save(payload):
    """Simpan urutan + keterangan semua foto dalam satu commit."""
    manifest = read_manifest()
    cur = {x.get("id"): x for x in manifest["foto"]}
    req = payload.get("foto")
    if not isinstance(req, list):
        raise ApiError(400, "Data foto tidak valid")
    ids = [str(x.get("id", "")) if isinstance(x, dict) else "" for x in req]
    if len(set(ids)) != len(ids) or set(ids) != set(cur.keys()):
        raise ApiError(409, "Daftar foto berubah, muat ulang halaman")
    new = []
    for x in req:
        item = dict(cur[str(x["id"])])
        item["alt"] = clean_alt(x.get("alt"))
        new.append(item)
    if new == manifest["foto"]:
        return {"ok": True, "changed": False}
    manifest["foto"] = new
    commit("Galeri: ubah urutan/keterangan", {}, [], manifest)
    return {"ok": True, "changed": True}


def clean_teks(v):
    v = str(v if v is not None else "")
    v = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", v).strip()
    if len(v) > MAX_TEKS:
        raise ApiError(400, "Teks terlalu panjang (maks %d karakter)" % MAX_TEKS)
    return v


def do_teks_save(payload):
    """Simpan perubahan teks situs (data/teks.json) dalam satu commit."""
    changes = payload.get("changes")
    if not isinstance(changes, list) or not changes or len(changes) > 300:
        raise ApiError(400, "Data teks tidak valid")
    teks = read_teks()
    by_id = {x.get("id"): x for x in teks["items"]}
    changed = 0
    for c in changes:
        if not isinstance(c, dict) or str(c.get("id", "")) not in by_id:
            raise ApiError(404, "Teks tidak ditemukan, jalankan ulang tag-teks")
        it = by_id[str(c["id"])]
        val = clean_teks(c.get("text")) or it.get("orig", "")
        if it.get("text") != val:
            it["text"] = val
            changed += 1
    if not changed:
        return {"ok": True, "changed": False}
    commit("Teks: ubah %d bagian" % changed, {TEKS_PATH: (json.dumps(teks, ensure_ascii=False, indent=2) + "\n").encode("utf-8")}, [], None)
    return {"ok": True, "changed": True}


# Hanya commit buatan admin (boleh sudah di-undo) yang bisa dibatalkan.
ADMIN_MSG = re.compile(r"^(Undo: )*(Galeri: (tambah foto \S+|hapus foto \S+|ubah urutan/keterangan)|Teks: ubah \d+ bagian|Link: ubah \d+ bagian|SEO: ubah [a-z0-9]+\.html|Proyek: (tambah \S+|ubah \S+|hapus \S+)|Devlog: (tambah|ubah|hapus) [0-9a-f]{8}|Maintenance: (aktif|nonaktif|ubah pesan)|Video: (tambah \S+|ubah \S+|hapus \S+|ubah urutan)|Cloudinary: simpan konfigurasi|Status: (admin|pemilik) (online|offline))$")
UNDO_PATHS = (MANIFEST_PATH, TEKS_PATH, LINK_PATH, META_PATH, DEVLOG_PATH, MAINT_PATH, VIDEO_PATH, CLOUD_PATH, STATUS_PATH)
UNDO_DIRS = (IMG_DIR + "/", "galery/")


def seo_page(msg, paths):
    """File HTML hanya boleh di-undo untuk commit SEO halaman itu sendiri."""
    m = re.search(r"SEO: ubah ([a-z0-9]+)\.html$", msg)
    if m and m.group(1) in PAGES and META_PATH in paths:
        return (m.group(1) + ".html",)
    if re.search(r"^(Undo: )*Proyek: ", msg) and PROYEK_PATH in paths:
        return (PROYEK_PATH, PROYEK_HTML) + tuple(p for p in paths if p.startswith(PROYEK_DIR + "/"))
    return ()


def last_commit():
    """Commit teratas di branch + apakah boleh dibatalkan."""
    _, _, _, branch = cfg()
    st, ref = gh("GET", "/git/ref/heads/" + branch)
    need(st, (200,), "baca branch")
    head = ref["object"]["sha"]
    st, c = gh("GET", "/commits/" + head)
    need(st, (200,), "baca commit")
    msg = str(c["commit"]["message"]).strip()
    paths = []
    for x in c.get("files") or []:
        paths.append(x.get("filename", ""))
        if x.get("previous_filename"):
            paths.append(x["previous_filename"])
    parents = [p["sha"] for p in c.get("parents", [])]
    reason = ""
    if not ADMIN_MSG.match(msg) or len(parents) != 1:
        reason = "Perubahan terakhir bukan dari halaman admin (misalnya dari Termux), jadi tidak dibatalkan."
    elif not paths or any(p not in UNDO_PATHS + seo_page(msg, paths) and not p.startswith(UNDO_DIRS) for p in paths):
        reason = "Perubahan terakhir menyentuh file lain, jadi tidak dibatalkan lewat admin."
    return {
        "ok": True,
        "sha": head,
        "parent": parents[0] if parents else "",
        "message": msg.split("\n")[0][:200],
        "date": c["commit"].get("committer", {}).get("date", ""),
        "can": not reason,
        "reason": reason,
    }


def do_undo(payload):
    """Commit baru yang isinya sama dengan kondisi sebelum commit teratas."""
    info = last_commit()
    if str(payload.get("sha", "")) != info["sha"]:
        raise ApiError(409, "Ada perubahan baru di repo, tekan tombol batalkan lagi")
    if not info["can"]:
        raise ApiError(409, info["reason"])
    _, _, _, branch = cfg()
    st, parent = gh("GET", "/git/commits/" + info["parent"])
    need(st, (200,), "baca commit sebelumnya")
    st, nc = gh("POST", "/git/commits", {
        "message": "Undo: " + info["message"],
        "tree": parent["tree"]["sha"],
        "parents": [info["sha"]],
    })
    need(st, (201,), "buat commit")
    st, _ = gh("PATCH", "/git/refs/heads/" + branch, {"sha": nc["sha"]})
    if st in (409, 422):
        raise ApiError(409, "Ada perubahan lain di repo, coba lagi")
    need(st, (200,), "perbarui branch")
    return {"ok": True, "undone": info["message"]}


class handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Robots-Tag", "noindex")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _guard(self):
        pw, token, repo, _ = cfg()
        if not pw or not token or not repo:
            raise ApiError(503, "Fitur belum dikonfigurasi di Vercel")
        origin = self.headers.get("Origin")
        if origin and urlparse(origin).netloc != self.headers.get("Host", ""):
            raise ApiError(403, "Origin tidak diizinkan")
        given = self.headers.get("X-Admin-Password", "")
        own = os.environ.get("OWNER_PASSWORD", "")
        if own and hmac.compare_digest(own.encode("utf-8"), pw.encode("utf-8")):
            raise ApiError(503, "OWNER_PASSWORD harus berbeda dari ADMIN_PASSWORD")
        is_admin = hmac.compare_digest(given.encode("utf-8"), pw.encode("utf-8"))
        is_owner = bool(own) and hmac.compare_digest(given.encode("utf-8"), own.encode("utf-8"))
        if not is_admin and not is_owner:
            time.sleep(1.0)
            raise ApiError(401, "Password salah")
        # Selama OWNER_PASSWORD belum dipasang, password admin tetap berakses penuh.
        return "pemilik" if is_owner or not own else "admin"

    def do_GET(self):
        try:
            role = self._guard()
            m = read_manifest()
            m["peran"] = role
            m["owner_siap"] = bool(os.environ.get("OWNER_PASSWORD", ""))
            m["teks"] = read_teks()
            m["link"] = read_json(LINK_PATH, {"items": []})
            m["meta"] = read_json(META_PATH, {})
            m["proyek"] = read_json(PROYEK_PATH, {"items": []})
            try:
                m["devlog"] = read_devlog()
            except Exception:
                m["devlog"] = []  # file rusak/belum ada jangan mengunci admin
            try:
                m["maintenance"] = read_json(MAINT_PATH, {})
                if not isinstance(m["maintenance"], dict):
                    m["maintenance"] = {}
            except Exception:
                m["maintenance"] = {}
            try:
                m["catatan"] = read_file("docs/catatan.md") or ""
            except Exception:
                m["catatan"] = ""  # panduan gagal dibaca jangan mengunci admin
            m["devlog_ids"] = [devlog_id(x) for x in m["devlog"]]
            m["video"] = read_video()
            m["cloud"] = read_cloud()
            st = read_status()
            # Admin boleh lihat status owner; owner lihat semua. Tidak ada endpoint publik owner di sini.
            m["status"] = {"admin": st["admin"], "owner": st["owner"]}
            m["stats"] = read_stats()
            self._send(200, m)
        except ApiError as e:
            self._send(e.code, {"ok": False, "error": e.msg})
        except Exception:
            self._send(500, {"ok": False, "error": "Kesalahan server"})

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_BODY:
                raise ApiError(413, "Ukuran request terlalu besar")
            try:
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
            except Exception:
                raise ApiError(400, "JSON tidak valid")
            action = payload.get("action")

            # Aksi publik terbatas (tanpa password): hanya status admin publik dan hit statistik dedupe-klien.
            if action in PUBLIC_ACTIONS:
                if action == "status_public":
                    self._send(200, do_status_public())
                elif action == "stats_hit":
                    self._send(200, do_stats_hit(payload))
                else:
                    raise ApiError(400, "Aksi tidak dikenal")
                return

            role = self._guard()
            if role != "pemilik" and action not in ADMIN_ACTIONS:
                raise ApiError(403, "Khusus pemilik")
            if action == "upload":
                self._send(200, do_upload(payload))
            elif action == "delete":
                self._send(200, do_delete(payload))
            elif action == "photos_save":
                self._send(200, do_photos_save(payload))
            elif action == "teks_save":
                self._send(200, do_teks_save(payload))
            elif action == "link_save":
                self._send(200, do_link_save(payload))
            elif action == "meta_get":
                self._send(200, do_meta_get(payload))
            elif action == "meta_save":
                self._send(200, do_meta_save(payload))
            elif action == "proyek_save":
                self._send(200, do_proyek_save(payload, role == "pemilik"))
            elif action == "proyek_delete":
                self._send(200, do_proyek_delete(payload))
            elif action == "proyek_order":
                self._send(200, do_proyek_order(payload))
            elif action == "devlog_save":
                self._send(200, do_devlog_save(payload))
            elif action == "devlog_delete":
                self._send(200, do_devlog_delete(payload))
            elif action == "maint_save":
                self._send(200, do_maint_save(payload))
            elif action == "resolve_video":
                self._send(200, do_resolve_video(payload))
            elif action == "video_save":
                self._send(200, do_video_save(payload))
            elif action == "video_delete":
                self._send(200, do_video_delete(payload))
            elif action == "video_order":
                self._send(200, do_video_order(payload))
            elif action == "cloud_save":
                self._send(200, do_cloud_save(payload))
            elif action == "status_set":
                self._send(200, do_status_set(payload, role))
            elif action == "status_heartbeat":
                self._send(200, do_status_heartbeat(payload, role))
            elif action == "undo_info":
                self._send(200, last_commit())
            elif action == "undo":
                self._send(200, do_undo(payload))
            else:
                raise ApiError(400, "Aksi tidak dikenal")
        except ApiError as e:
            self._send(e.code, {"ok": False, "error": e.msg})
        except Exception:
            self._send(500, {"ok": False, "error": "Kesalahan server"})
