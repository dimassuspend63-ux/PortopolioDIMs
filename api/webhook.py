from http.server import BaseHTTPRequestHandler
import json
import hmac
from html import escape as esc
import os
import urllib.request

BOT_TOKEN = os.environ.get("BOT_TOKEN", "").strip().strip('"').strip("'")
WEBHOOK_SECRET = os.environ.get("WEBHOOK_SECRET", "").strip()
ADMIN_CHAT_ID = int(os.environ.get("ADMIN_CHAT_ID", "0").strip().strip('"') or "0")

DIRECT_TELEGRAM = "https://t.me/DMsDev"
SOCIABUZZ_URL = "https://sociabuzz.com/dxalvador1"
SCRATCH_URL = "https://scratch.mit.edu/projects/1385955710"
PORTFOLIO_URL = "https://portofoliodms.vercel.app"

PROJECTS = [
    ("rimba", "Rimba Angker"),
    ("dmsdev", "DMSdev Interactive Web"),
    ("darkknight", "Dark Knight"),
    ("database", "Web & Database System"),
    ("cyberx", "Dimas CyberX Portal (rencana)"),
    ("squad", "Gaming Squad Hub (rencana)"),
]

API_BASE = f"https://api.telegram.org/bot{BOT_TOKEN}"

def api_call(method, payload):
    if not BOT_TOKEN:
        return None
    url = f"{API_BASE}/{method}"
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None

def send_msg(chat_id, text, buttons=None, force_reply=False):
    payload = {
        "chat_id": chat_id,
        "text": text,
        "parse_mode": "HTML",
        "disable_web_page_preview": True,
    }
    if buttons:
        payload["reply_markup"] = {"inline_keyboard": buttons}
    elif force_reply:
        payload["reply_markup"] = {"force_reply": True, "selective": True}
    return api_call("sendMessage", payload)

def main_menu_buttons():
    return [
        [{"text": "📂 Lihat Proyek", "callback_data": "menu_proyek"}],
        [{"text": "🎮 Game Buatan Dimas", "callback_data": "menu_game"}],
        [{"text": "💬 Chat / Kritik & Saran", "callback_data": "menu_chat"}],
        [{"text": "☕ Donasi sukarela (SociaBuzz)", "url": SOCIABUZZ_URL}],
        [{"text": "🌐 Buka Portofolio", "url": PORTFOLIO_URL}],
    ]

def notify_admin(user, title, detail_text):
    if not ADMIN_CHAT_ID:
        return
    uid = user.get("id")
    fname = esc(user.get("first_name", "Pengunjung"))
    uname = esc(f"@{user['username']}") if user.get("username") else "(tanpa username)"
    msg = (
        f"🔔 <b>{title}</b>\n\n"
        f"👤 <b>Dari:</b> {fname} {uname}\n"
        f"🆔 <b>User ID:</b> <code>{uid}</code>\n\n"
        f"{detail_text}"
    )
    buttons = [[{"text": "💬 Balas Pesan Ini", "url": f"tg://user?id={uid}"}]]
    if user.get("username"):
        buttons[0].append({"text": "Buka Chat @Username", "url": f"https://t.me/{user['username']}"})
    send_msg(ADMIN_CHAT_ID, msg, buttons)

def handle_start(chat_id, user, arg):
    fname = esc(user.get("first_name", "Kak"))

    send_msg(
        chat_id,
        f"Halo <b>{fname}</b>! Selamat datang di asisten resmi <b>DMSdev</b>.\n\n"
        f"Di sini kamu bisa melihat proyek dan game karya <b>Dimas</b>, atau mengirim pesan kepadanya. Pilih menu di bawah:",
        main_menu_buttons()
    )

def handle_callback(chat_id, user, data):
    if data == "home":
        send_msg(chat_id, "Silakan pilih menu:", main_menu_buttons())

    elif data == "menu_proyek":
        send_msg(
            chat_id,
            "📂 <b>Proyek DMSdev</b>\nPilih untuk melihat detailnya:",
            [[{"text": label, "url": f"{PORTFOLIO_URL}/detail.html?p={key}"}] for key, label in PROJECTS]
            + [[{"text": "⬅️ Kembali", "callback_data": "home"}]],
        )

    elif data == "menu_chat":
        send_msg(
            chat_id,
            f"💬 Klik tombol di bawah untuk chat langsung ke {DIRECT_TELEGRAM}, atau ketik pesanmu di sini agar diteruskan bot ke Dimas:",
            force_reply=True
        )

    elif data == "menu_game":
        send_msg(
            chat_id,
            "🎮 <b>Karya Game Indie DMSdev</b>\n\n"
            "• <b>Rimba Angker (Android APK):</b> Game horor petualangan hutan misterius.\n"
            "• <b>Dark Knight (Web Scratch):</b> Game aksi berbasis web, main langsung di browser tanpa download APK.",
            [
                [{"text": "▶ Main Dark Knight (Scratch)", "url": SCRATCH_URL}],
                [{"text": "📥 Download Rimba Angker", "url": f"{PORTFOLIO_URL}/game.html"}],
                [{"text": "⬅️ Kembali", "callback_data": "home"}],
            ]
        )

def process_update(upd):
    if "message" in upd:
        msg = upd["message"]
        cid = msg["chat"]["id"]
        user = msg.get("from", {})
        txt = msg.get("text", "").strip()
        if not txt:
            return
        if txt.startswith("/start"):
            parts = txt.split(" ", 1)
            arg = parts[1].strip() if len(parts) > 1 else ""
            handle_start(cid, user, arg)
        else:
            notify_admin(user, "PESAN DARI PENGUNJUNG", f"💬 <b>Isi Pesan:</b>\n{esc(txt[:1500])}")
            send_msg(
                cid,
                "✅ <b>Pesanmu sudah diteruskan langsung ke Dimas!</b>\n\nSilakan pilih menu lain atau lanjut chat langsung ke @DMsDev:",
                [
                    [{"text": "💬 Chat Langsung @DMsDev", "url": DIRECT_TELEGRAM}],
                    [{"text": "🏠 Menu Utama", "callback_data": "home"}],
                ]
            )
    elif "callback_query" in upd:
        cb = upd["callback_query"]
        cid = cb["message"]["chat"]["id"]
        user = cb.get("from", {})
        api_call("answerCallbackQuery", {"callback_query_id": cb["id"]})
        handle_callback(cid, user, cb.get("data", ""))

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"ok": True, "bot": "DMSdevOrder_bot webhook active"}).encode("utf-8"))

    def do_POST(self):
        if WEBHOOK_SECRET and not hmac.compare_digest(
            self.headers.get("X-Telegram-Bot-Api-Secret-Token", ""), WEBHOOK_SECRET
        ):
            self.send_response(403)
            self.end_headers()
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw_body = self.rfile.read(length).decode("utf-8")
            update = json.loads(raw_body)
            process_update(update)
        except Exception:
            pass
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(b'{"ok":true}')
