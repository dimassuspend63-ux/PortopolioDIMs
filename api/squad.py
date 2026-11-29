"""
API Gaming Squad Hub (jadwal mabar, RSVP, anggota).

Env di Vercel (Production):
  SQUAD_CODE                 kode grup bersama (ganti kapan saja untuk mengeluarkan pelanggar)
  ADMIN_PASSWORD             sama dengan admin situs (untuk hapus/blokir)
  UPSTASH_REDIS_REST_URL     dari Upstash (atau KV_REST_API_URL)
  UPSTASH_REDIS_REST_TOKEN   dari Upstash (atau KV_REST_API_TOKEN)

Header: X-Squad-Code (semua), X-Admin-Password (aksi admin).
Data di Redis: hash squad:jadwal, squad:anggota, squad:ban, squad:games, squad:rsvp:<id>.
"""
from http.server import BaseHTTPRequestHandler
import hmac
import json
import os
import re
import secrets
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

MAX_BODY = 20000
MAX_JADWAL, MAX_ANGGOTA, MAX_GAME = 100, 100, 30
NAMA_RE = re.compile(r"^[\w .\-]{2,20}$")
STATUS = ("ikut", "ragu", "tidak")
DEFAULT_GAMES = ["PUBG Mobile", "Mobile Legends", "Free Fire", "Magic Chess GoGo", "Minecraft"]


class ApiError(Exception):
    def __init__(self, code, msg):
        self.code, self.msg = code, msg


def env(*names):
    for n in names:
        v = os.environ.get(n, "")
        if v:
            return v
    return ""


def redis(cmds):
    url = env("UPSTASH_REDIS_REST_URL", "KV_REST_API_URL").rstrip("/")
    tok = env("UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_TOKEN")
    if not url or not tok:
        raise ApiError(503, "Database belum dikonfigurasi di Vercel")
    req = urllib.request.Request(url + "/pipeline", data=json.dumps(cmds).encode(), method="POST",
                                 headers={"Authorization": "Bearer " + tok, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=8) as r:
            out = json.loads(r.read().decode())
    except Exception:
        raise ApiError(502, "Tidak bisa menghubungi database")
    return [x.get("result") for x in out]


def pairs(flat):
    flat = flat or []
    return {flat[i]: flat[i + 1] for i in range(0, len(flat) - 1, 2)}


def clean(v, n, wajib=False, what="Isian"):
    v = re.sub(r"\s+", " ", str(v or "")).strip()
    if wajib and not v:
        raise ApiError(400, what + " wajib diisi")
    if len(v) > n:
        raise ApiError(400, "%s maksimal %d karakter" % (what, n))
    return v


def nama_of(payload):
    n = clean(payload.get("nama"), 20, True, "Nama")
    if not NAMA_RE.match(n):
        raise ApiError(400, "Nama 2-20 karakter (huruf, angka, spasi, . -)")
    return n


def check_ban(nama):
    if redis([["HEXISTS", "squad:ban", nama.lower()]])[0]:
        raise ApiError(403, "Akun ini diblokir admin")


def do_list():
    j, a, g = redis([["HGETALL", "squad:jadwal"], ["HGETALL", "squad:anggota"], ["HGETALL", "squad:games"]])
    batas = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    jadwal = []
    for jid, raw in pairs(j).items():
        item = json.loads(raw)
        if item["waktu"] < batas:
            continue
        jadwal.append(item)
    jadwal.sort(key=lambda x: x["waktu"])
    rs = redis([["HGETALL", "squad:rsvp:" + x["id"]] for x in jadwal]) if jadwal else []
    for x, r in zip(jadwal, rs):
        x["rsvp"] = pairs(r)
    games = sorted(pairs(g).values()) or DEFAULT_GAMES
    anggota = sorted((json.loads(v) for v in pairs(a).values()), key=lambda x: x["nama"].lower())
    return {"ok": True, "jadwal": jadwal, "anggota": anggota, "games": games}


def do_jadwal_save(p, is_admin):
    nama = nama_of(p)
    check_ban(nama)
    game = clean(p.get("game"), 40, True, "Game")
    catatan = clean(p.get("catatan"), 200)
    try:
        w = datetime.fromisoformat(str(p.get("waktu")).replace("Z", "+00:00"))
        if w.tzinfo is None:
            w = w.replace(tzinfo=timezone.utc)
        w = w.astimezone(timezone.utc)
    except Exception:
        raise ApiError(400, "Waktu tidak valid")
    if w < datetime.now(timezone.utc) - timedelta(hours=1):
        raise ApiError(400, "Waktu sudah lewat")
    try:
        slot = int(p.get("slot"))
    except Exception:
        raise ApiError(400, "Slot harus angka")
    if not 2 <= slot <= 100:
        raise ApiError(400, "Slot 2-100")
    jid = clean(p.get("id"), 20)
    if jid:
        raw = redis([["HGET", "squad:jadwal", jid]])[0]
        if not raw:
            raise ApiError(404, "Jadwal tidak ditemukan, muat ulang")
        if json.loads(raw)["pembuat"].lower() != nama.lower() and not is_admin:
            raise ApiError(403, "Hanya pembuat atau admin yang boleh mengubah")
        pembuat = json.loads(raw)["pembuat"]
    else:
        if redis([["HLEN", "squad:jadwal"]])[0] >= MAX_JADWAL:
            raise ApiError(400, "Jadwal penuh, tunggu yang lama dibersihkan")
        jid, pembuat = secrets.token_hex(5), nama
    item = {"id": jid, "game": game, "waktu": w.isoformat(), "slot": slot, "catatan": catatan, "pembuat": pembuat}
    cmds = [["HSET", "squad:jadwal", jid, json.dumps(item, ensure_ascii=False)]]
    if pembuat == nama and not p.get("id"):
        cmds.append(["HSET", "squad:rsvp:" + jid, nama, "ikut"])
    redis(cmds)
    return {"ok": True, "id": jid}


def do_rsvp(p):
    nama = nama_of(p)
    check_ban(nama)
    st = p.get("status")
    if st not in STATUS:
        raise ApiError(400, "Status tidak dikenal")
    jid = clean(p.get("id"), 20, True, "Id")
    raw = redis([["HGET", "squad:jadwal", jid]])[0]
    if not raw:
        raise ApiError(404, "Jadwal tidak ditemukan, muat ulang")
    slot = json.loads(raw)["slot"]
    cur = pairs(redis([["HGETALL", "squad:rsvp:" + jid]])[0])
    if st == "ikut" and cur.get(nama) != "ikut" and sum(1 for v in cur.values() if v == "ikut") >= slot:
        raise ApiError(400, "Slot sudah penuh")
    redis([["HSET", "squad:rsvp:" + jid, nama, st]])
    return {"ok": True}


def do_anggota_save(p):
    nama = nama_of(p)
    check_ban(nama)
    ign = p.get("ign")
    if not isinstance(ign, dict) or len(ign) > 10:
        raise ApiError(400, "Data ID game tidak valid")
    ign = {clean(k, 40, True, "Nama game"): clean(v, 40, True, "ID game") for k, v in ign.items()}
    if redis([["HLEN", "squad:anggota"]])[0] >= MAX_ANGGOTA and not redis([["HEXISTS", "squad:anggota", nama.lower()]])[0]:
        raise ApiError(400, "Anggota penuh")
    redis([["HSET", "squad:anggota", nama.lower(), json.dumps({"nama": nama, "ign": ign}, ensure_ascii=False)]])
    return {"ok": True}


def do_admin(a, p):
    if a == "jadwal_delete":
        jid = clean(p.get("id"), 20, True, "Id")
        redis([["HDEL", "squad:jadwal", jid], ["DEL", "squad:rsvp:" + jid]])
    elif a == "anggota_delete":
        redis([["HDEL", "squad:anggota", nama_of(p).lower()]])
    elif a == "ban":
        n = nama_of(p).lower()
        redis([["HSET", "squad:ban", n, "1"], ["HDEL", "squad:anggota", n]])
    elif a == "unban":
        redis([["HDEL", "squad:ban", nama_of(p).lower()]])
    elif a == "game_add":
        n = redis([["HLEN", "squad:games"]])[0]
        if n >= MAX_GAME:
            raise ApiError(400, "Daftar game penuh")
        if n == 0:
            redis([["HSET", "squad:games", d.lower(), d] for d in DEFAULT_GAMES])
        g = clean(p.get("game"), 40, True, "Game")
        redis([["HSET", "squad:games", g.lower(), g]])
    elif a == "game_delete":
        redis([["HDEL", "squad:games", clean(p.get("game"), 40, True, "Game").lower()]])
    return {"ok": True}


def eq(a, b):
    return hmac.compare_digest(a.encode("utf-8"), b.encode("utf-8"))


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
        kode = env("SQUAD_CODE")
        if not kode:
            raise ApiError(503, "Squad belum dikonfigurasi di Vercel")
        origin = self.headers.get("Origin")
        if origin and urlparse(origin).netloc != self.headers.get("Host", ""):
            raise ApiError(403, "Origin tidak diizinkan")
        if not eq(self.headers.get("X-Squad-Code", ""), kode):
            time.sleep(1.0)
            raise ApiError(401, "Kode grup salah")

    def _admin(self):
        pw = env("ADMIN_PASSWORD")
        return bool(pw) and eq(self.headers.get("X-Admin-Password", ""), pw)

    def _run(self, fn):
        try:
            self._guard()
            self._send(200, fn())
        except ApiError as e:
            self._send(e.code, {"ok": False, "error": e.msg})
        except Exception:
            self._send(500, {"ok": False, "error": "Kesalahan server"})

    def do_GET(self):
        self._run(do_list)

    def do_POST(self):
        def go():
            n = int(self.headers.get("Content-Length", "0"))
            if n <= 0 or n > MAX_BODY:
                raise ApiError(413, "Ukuran request terlalu besar")
            try:
                p = json.loads(self.rfile.read(n).decode("utf-8"))
                a = p.get("action")
            except Exception:
                raise ApiError(400, "JSON tidak valid")
            adm = self._admin()
            if a == "jadwal_save":
                return do_jadwal_save(p, adm)
            if a == "rsvp":
                return do_rsvp(p)
            if a == "anggota_save":
                return do_anggota_save(p)
            if a in ("jadwal_delete", "anggota_delete", "ban", "unban", "game_add", "game_delete"):
                if not adm:
                    time.sleep(1.0)
                    raise ApiError(401, "Hanya admin")
                return do_admin(a, p)
            raise ApiError(400, "Aksi tidak dikenal")
        self._run(go)
