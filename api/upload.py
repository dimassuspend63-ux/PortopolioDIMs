"""
Admin upload foto galeri (hanya untuk pemilik situs).

Env di Vercel (Production):
  ADMIN_PASSWORD  password admin (panjang, acak)
  GITHUB_TOKEN    fine-grained token, hanya repo ini, izin Contents: Read and write
  GITHUB_REPO     contoh: dimassuspend63-ux/PortopolioDIMs
  GITHUB_BRANCH   (opsional) default: main
  ADMIN_TOTP_SECRET (opsional) kunci 2FA base32; bila diisi, login wajib password + kode 6 digit

Alur: browser kirim 1 foto (sudah dikompres WebP) -> fungsi ini membuat 1 commit
yang berisi foto + data/galeri.json -> Vercel deploy otomatis (+-1 menit).
"""
from http.server import BaseHTTPRequestHandler
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import struct
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from urllib.parse import urlparse

MANIFEST_PATH = "data/galeri.json"
IMG_DIR = "galeri-media/foto"
MAX_BYTES = 3 * 1024 * 1024        # batas foto setelah dikompres
MAX_BODY = 4_400_000               # batas body request Vercel ~4,5 MB
MAX_ITEMS = 500
TOKEN_TTL = 2 * 3600               # sesi login berlaku 2 jam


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


def totp_secret():
    return re.sub(r"\s+", "", os.environ.get("ADMIN_TOTP_SECRET", "")).upper()


def totp_at(secret, counter):
    pad = "=" * (-len(secret) % 8)
    key = base64.b32decode(secret + pad)
    h = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    o = h[-1] & 15
    n = (struct.unpack(">I", h[o:o + 4])[0] & 0x7FFFFFFF) % 1000000
    return "%06d" % n


def totp_ok(secret, code):
    code = re.sub(r"\s+", "", str(code or ""))
    if not re.fullmatch(r"\d{6}", code):
        return False
    now = int(time.time() // 30)
    ok = False
    for d in (-1, 0, 1):  # toleransi selisih jam +-30 detik
        if hmac.compare_digest(totp_at(secret, now + d).encode(), code.encode()):
            ok = True
    return ok


def _tkey():
    pw = cfg()[0]
    return hashlib.sha256(("dmsdev|" + pw + "|" + totp_secret()).encode("utf-8")).digest()


def make_token():
    exp = str(int(time.time()) + TOKEN_TTL)
    return exp + "." + hmac.new(_tkey(), exp.encode(), hashlib.sha256).hexdigest()


def token_ok(t):
    try:
        exp, sig = str(t or "").split(".", 1)
        if int(exp) < time.time():
            return False
        good = hmac.new(_tkey(), exp.encode(), hashlib.sha256).hexdigest()
        return hmac.compare_digest(sig.encode(), good.encode())
    except Exception:
        return False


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

    mjson = json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"
    st, b = gh("POST", "/git/blobs", {"content": mjson, "encoding": "utf-8"})
    need(st, (201,), "unggah manifest")
    manifest_entry = {"path": MANIFEST_PATH, "mode": "100644", "type": "blob", "sha": b["sha"]}

    deletions = [{"path": p, "mode": "100644", "type": "blob", "sha": None} for p in delete_paths]
    st, t = gh("POST", "/git/trees", {"base_tree": base_tree, "tree": entries + deletions + [manifest_entry]})
    if st == 422 and deletions:
        # file sudah tidak ada di repo: cukup perbarui manifest
        st, t = gh("POST", "/git/trees", {"base_tree": base_tree, "tree": entries + [manifest_entry]})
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

    def _base(self):
        pw, token, repo, _ = cfg()
        if not pw or not token or not repo:
            raise ApiError(503, "Fitur belum dikonfigurasi di Vercel")
        origin = self.headers.get("Origin")
        if origin and urlparse(origin).netloc != self.headers.get("Host", ""):
            raise ApiError(403, "Origin tidak diizinkan")

    def _pw_ok(self):
        pw = cfg()[0]
        given = self.headers.get("X-Admin-Password", "")
        return hmac.compare_digest(given.encode("utf-8"), pw.encode("utf-8"))

    def _auth(self):
        """Sesi (token) selalu diterima. Password saja hanya bila 2FA belum diaktifkan."""
        self._base()
        if token_ok(self.headers.get("X-Admin-Token", "")):
            return
        if not totp_secret() and self._pw_ok():
            return
        raise ApiError(401, "Sesi habis, masuk lagi")

    def _login(self, payload):
        sec = totp_secret()
        ok = self._pw_ok()
        if sec:
            ok = totp_ok(sec, payload.get("code")) and ok
        if not ok:
            time.sleep(1.0)
            raise ApiError(401, "Password atau kode salah" if sec else "Password salah")
        return {"ok": True, "token": make_token(), "ttl": TOKEN_TTL}

    def do_GET(self):
        try:
            self._auth()
            self._send(200, read_manifest())
        except ApiError as e:
            self._send(e.code, {"ok": False, "error": e.msg})
        except Exception:
            self._send(500, {"ok": False, "error": "Kesalahan server"})

    def do_POST(self):
        try:
            self._base()
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_BODY:
                raise ApiError(413, "Ukuran request terlalu besar")
            try:
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
            except Exception:
                raise ApiError(400, "JSON tidak valid")
            action = payload.get("action")
            if action == "login":
                self._send(200, self._login(payload))
                return
            self._auth()
            if action == "upload":
                self._send(200, do_upload(payload))
            elif action == "delete":
                self._send(200, do_delete(payload))
            else:
                raise ApiError(400, "Aksi tidak dikenal")
        except ApiError as e:
            self._send(e.code, {"ok": False, "error": e.msg})
        except Exception:
            self._send(500, {"ok": False, "error": "Kesalahan server"})
