from http.server import BaseHTTPRequestHandler
from html import escape as esc
from urllib.parse import urlparse
import hmac
import json
import os
import re
import urllib.request

MAX_BODY = 20000
SITE_URL = "https://portofoliodms.vercel.app"


def env(name):
    return os.environ.get(name, "").strip().strip('"').strip("'")


BOT_TOKEN = env("BOT_TOKEN")
ADMIN_CHAT_ID = env("ADMIN_CHAT_ID")
OWNER_PASSWORD = env("OWNER_PASSWORD")
ADMIN_PASSWORD = env("ADMIN_PASSWORD")
CEKBUG_SECRET = env("CEKBUG_SECRET")


def clean(value, limit):
    text = str(value or "").strip()
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", text)
    return text[:limit]


def password_ok(given, expected):
    if not given or not expected:
        return False
    return hmac.compare_digest(given.encode("utf-8"), expected.encode("utf-8"))


def token_ok(given):
    if not given or not CEKBUG_SECRET:
        return False
    return hmac.compare_digest(given.encode("utf-8"), CEKBUG_SECRET.encode("utf-8"))


def telegram_send(text):
    chat_id = ADMIN_CHAT_ID
    if not BOT_TOKEN or not chat_id:
        return False, "Bot Telegram belum dikonfigurasi"
    if not re.fullmatch(r"-?\d+", chat_id):
        return False, "ADMIN_CHAT_ID tidak valid"
    payload = {
        "chat_id": chat_id,
        "text": text,
        "parse_mode": "HTML",
        "disable_web_page_preview": True,
    }
    request = urllib.request.Request(
        f"https://api.telegram.org/bot{BOT_TOKEN}/sendMessage",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            data = json.loads(response.read().decode("utf-8"))
        if data.get("ok"):
            return True, ""
        return False, str(data.get("description") or "Telegram menolak pesan")
    except Exception:
        return False, "Telegram tidak bisa dihubungi"


def format_report(source, report, bugs):
    at = clean(report.get("at"), 40) or "-"
    pages = clean(report.get("pages"), 20) or "0"
    assets = clean(report.get("assets"), 20) or "0"
    lines = [
        "🐞 <b>CEKBUG • Laporan Bug Otomatis</b>",
        "",
        f"🕒 <b>Waktu:</b> {esc(at)}",
        f"📡 <b>Sumber:</b> {esc(source)}",
        f"📄 <b>Halaman:</b> {esc(pages)}",
        f"🔗 <b>Aset:</b> {esc(assets)}",
        f"⚠️ <b>Total bug:</b> {len(bugs)}",
    ]
    for index, bug in enumerate(bugs[:10], 1):
        bug_type = clean(bug.get("type"), 40) or "BUG"
        page = clean(bug.get("page"), 80) or "-"
        message = clean(bug.get("message"), 700) or "-"
        origin = clean(bug.get("source"), 240) or "-"
        lines.extend([
            "",
            f"<b>{index}. [{esc(bug_type)}]</b> {esc(page)}",
            esc(message),
            f"<code>{esc(origin)}</code>",
        ])
    if len(bugs) > 10:
        lines.extend(["", f"... dan {len(bugs) - 10} bug lainnya."])
    lines.extend(["", f'🌐 <a href="{SITE_URL}">{SITE_URL}</a>'])
    text = "\n".join(lines)
    if len(text) > 3900:
        text = text[:3900].rsplit("\n", 1)[0] + "\n..."
    return text


class handler(BaseHTTPRequestHandler):
    def _send(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Robots-Tag", "noindex")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _authorized(self):
        origin = self.headers.get("Origin")
        host = self.headers.get("Host", "")
        if origin and urlparse(origin).netloc != host:
            return False
        given_password = self.headers.get("X-Admin-Password", "")
        given_token = self.headers.get("X-Cekbug-Token", "")
        if token_ok(given_token):
            return True
        return password_ok(given_password, OWNER_PASSWORD or ADMIN_PASSWORD)

    def do_GET(self):
        self._send(405, {"ok": False, "error": "Hanya menerima metode POST"})

    def do_POST(self):
        if not BOT_TOKEN or not ADMIN_CHAT_ID:
            self._send(503, {"ok": False, "error": "Bot Telegram belum dikonfigurasi"})
            return
        if not OWNER_PASSWORD and not ADMIN_PASSWORD and not CEKBUG_SECRET:
            self._send(503, {"ok": False, "error": "Kunci notifikasi belum dikonfigurasi"})
            return
        if not self._authorized():
            self._send(403, {"ok": False, "error": "Tidak diizinkan"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except Exception:
            length = 0
        if length <= 0 or length > MAX_BODY:
            self._send(413, {"ok": False, "error": "Ukuran request tidak valid"})
            return
        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            self._send(400, {"ok": False, "error": "JSON tidak valid"})
            return
        if not isinstance(payload, dict):
            self._send(400, {"ok": False, "error": "Payload tidak valid"})
            return
        report = payload.get("report")
        if not isinstance(report, dict):
            self._send(400, {"ok": False, "error": "Report tidak valid"})
            return
        bugs = report.get("bugs")
        if not isinstance(bugs, list) or not bugs:
            self._send(400, {"ok": False, "error": "Tidak ada bug untuk dikirim"})
            return
        bugs = [bug for bug in bugs if isinstance(bug, dict)][:20]
        if not bugs:
            self._send(400, {"ok": False, "error": "Tidak ada bug untuk dikirim"})
            return
        source = clean(payload.get("source"), 40) or "web"
        text = format_report(source, report, bugs)
        sent, error = telegram_send(text)
        if not sent:
            self._send(502, {"ok": False, "error": error})
            return
        self._send(200, {"ok": True, "sent": len(bugs)})
