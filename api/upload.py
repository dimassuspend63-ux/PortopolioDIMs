"""
Admin upload foto galeri (hanya untuk pemilik situs).

Env di Vercel (Production):
  ADMIN_PASSWORD  password admin (panjang, acak)
  GITHUB_TOKEN    fine-grained token, hanya repo ini, izin Contents: Read and write
  GITHUB_REPO     contoh: dimassuspend63-ux/PortopolioDIMs
  GITHUB_BRANCH   (opsional) default: main

Alur: browser kirim 1 foto (sudah dikompres WebP) -> fungsi ini membuat 1 commit
yang berisi foto + data/galeri.json -> Vercel deploy otomatis (+-1 menit).
"""
from http.server import BaseHTTPRequestHandler
import base64
import hmac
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
ADMIN_MSG = re.compile(r"^(Undo: )*(Galeri: (tambah foto \S+|hapus foto \S+|ubah urutan/keterangan)|Teks: ubah \d+ bagian)$")
UNDO_PATHS = (MANIFEST_PATH, TEKS_PATH)
UNDO_DIRS = (IMG_DIR + "/", "galery/")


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
    elif not paths or any(p not in UNDO_PATHS and not p.startswith(UNDO_DIRS) for p in paths):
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
        if not hmac.compare_digest(given.encode("utf-8"), pw.encode("utf-8")):
            time.sleep(1.0)
            raise ApiError(401, "Password salah")

    def do_GET(self):
        try:
            self._guard()
            m = read_manifest()
            m["teks"] = read_teks()
            self._send(200, m)
        except ApiError as e:
            self._send(e.code, {"ok": False, "error": e.msg})
        except Exception:
            self._send(500, {"ok": False, "error": "Kesalahan server"})

    def do_POST(self):
        try:
            self._guard()
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_BODY:
                raise ApiError(413, "Ukuran request terlalu besar")
            try:
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
            except Exception:
                raise ApiError(400, "JSON tidak valid")
            action = payload.get("action")
            if action == "upload":
                self._send(200, do_upload(payload))
            elif action == "delete":
                self._send(200, do_delete(payload))
            elif action == "photos_save":
                self._send(200, do_photos_save(payload))
            elif action == "teks_save":
                self._send(200, do_teks_save(payload))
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
