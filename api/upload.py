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
from urllib.parse import urlparse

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
ADMIN_ACTIONS = ("upload", "photos_save", "teks_save", "proyek_save", "proyek_order", "devlog_save")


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
    out = ['        <article class="glass-card project-card tilt-card" data-category="%s">' % e("kategori")]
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
ADMIN_MSG = re.compile(r"^(Undo: )*(Galeri: (tambah foto \S+|hapus foto \S+|ubah urutan/keterangan)|Teks: ubah \d+ bagian|Link: ubah \d+ bagian|SEO: ubah [a-z0-9]+\.html|Proyek: (tambah \S+|ubah \S+|hapus \S+)|Devlog: (tambah|ubah|hapus) [0-9a-f]{8}|Maintenance: (aktif|nonaktif|ubah pesan))$")
UNDO_PATHS = (MANIFEST_PATH, TEKS_PATH, LINK_PATH, META_PATH, DEVLOG_PATH, MAINT_PATH)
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
                m["catatan"] = (read_file("docs/catatan.md") or b"").decode("utf-8")
            except Exception:
                m["catatan"] = ""  # panduan gagal dibaca jangan mengunci admin
            m["devlog_ids"] = [devlog_id(x) for x in m["devlog"]]
            self._send(200, m)
        except ApiError as e:
            self._send(e.code, {"ok": False, "error": e.msg})
        except Exception:
            self._send(500, {"ok": False, "error": "Kesalahan server"})

    def do_POST(self):
        try:
            role = self._guard()
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_BODY:
                raise ApiError(413, "Ukuran request terlalu besar")
            try:
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
            except Exception:
                raise ApiError(400, "JSON tidak valid")
            action = payload.get("action")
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
