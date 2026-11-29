"""Bot forum diskusi & tanya jawab DMSdev (Telegram webhook di Vercel).

Environment variable (atur di Vercel, JANGAN ditulis di file ini karena repo publik):
  BOT_TOKEN         token bot dari BotFather
  ADMIN_CHAT_ID     ID chat Telegram pemilik (tujuan pesan masuk)
  WEBHOOK_SECRET    (opsional) secret_token yang sama dengan setWebhook
  WHATSAPP_NUMBER   nomor WhatsApp pemilik, contoh 0812xxxxxxx atau 62812xxxxxxx
"""
from http.server import BaseHTTPRequestHandler
import json
import hmac
import os
import re
import urllib.request
from html import escape as esc

BOT_TOKEN = os.environ.get("BOT_TOKEN", "").strip().strip('"').strip("'")
WEBHOOK_SECRET = os.environ.get("WEBHOOK_SECRET", "").strip()
ADMIN_CHAT_ID = int(os.environ.get("ADMIN_CHAT_ID", "0").strip().strip('"') or "0")
API_BASE = f"https://api.telegram.org/bot{BOT_TOKEN}"

PORTFOLIO_URL = "https://portofoliodms.vercel.app"
EMAIL = "dimassuspend63@gmail.com"


def wa_link():
    """Ubah nomor di env WHATSAPP_NUMBER menjadi link wa.me. Kosong jika belum diatur."""
    digits = re.sub(r"\D", "", os.environ.get("WHATSAPP_NUMBER", ""))
    if not digits:
        return ""
    if digits.startswith("0"):
        digits = "62" + digits[1:]
    return f"https://wa.me/{digits}"


def api_call(method, payload):
    if not BOT_TOKEN:
        return None
    req = urllib.request.Request(
        f"{API_BASE}/{method}",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        print("telegram api error:", method, repr(e))
        return None


def send_msg(chat_id, text, buttons=None, force_reply=False):
    payload = {"chat_id": chat_id, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True}
    if buttons:
        payload["reply_markup"] = {"inline_keyboard": buttons}
    elif force_reply:
        payload["reply_markup"] = {"force_reply": True, "selective": True}
    return api_call("sendMessage", payload)


RULES_TEXT = (
    "📜 <b>Aturan Forum</b>\n\n"
    "1. Saling menghargai. Tidak merendahkan, menghina, atau menyinggung SARA.\n"
    "2. Tidak spam, promosi, atau menyebar link tanpa izin.\n"
    "3. Jangan membagikan data pribadi atau rahasia seperti password, token, dan kode OTP.\n"
    "4. Tidak membagikan konten ilegal, bajakan, atau dewasa.\n"
    "5. Berbagi dengan jujur dan sebutkan sumber kalau memakai karya orang lain.\n"
    "6. Tulis pertanyaan dengan jelas dan sabar menunggu balasan.\n\n"
    "Pesan yang melanggar aturan tidak akan ditanggapi."
)


def main_menu():
    rows = [
        [{"text": "💬 Forum Diskusi", "callback_data": "m_diskusi"}],
        [{"text": "❓ Tanya Jawab", "callback_data": "m_tanya"}],
        [{"text": "🤝 Kolaborasi", "callback_data": "m_kolab"}],
        [{"text": "📱 Hubungi via WhatsApp", "callback_data": "m_wa"}],
        [{"text": "📜 Aturan Forum", "callback_data": "m_aturan"}],
        [{"text": "🌐 Buka Website", "url": PORTFOLIO_URL}],
    ]
    return rows


def wa_buttons():
    link = wa_link()
    rows = []
    if link:
        rows.append([{"text": "📱 Chat WhatsApp Dimas", "url": link}])
    rows.append([{"text": "🏠 Menu Utama", "callback_data": "home"}])
    return rows


# Penanda di awal pesan bot, dipakai untuk mengenali topik saat pengguna membalas (tanpa database).
TOPICS = {"DISKUSI": "💬 DISKUSI", "TANYA JAWAB": "❓ TANYA JAWAB", "KOLABORASI": "🤝 KOLABORASI"}


def topic_from_reply(msg):
    replied = (msg.get("reply_to_message") or {}).get("text", "")
    for name, marker in TOPICS.items():
        if replied.startswith(marker):
            return name
    return ""


def notify_admin(user, topic, text):
    if not ADMIN_CHAT_ID:
        return
    uid = user.get("id")
    fname = esc(user.get("first_name", "Pengguna"))
    uname = esc(f"@{user['username']}") if user.get("username") else "(tanpa username)"
    msg = (
        f"🔔 <b>FORUM • {esc(topic or 'PESAN')}</b>\n\n"
        f"👤 <b>Dari:</b> {fname} {uname}\n"
        f"🆔 <b>User ID:</b> <code>{uid}</code>\n\n"
        f"💬 <b>Isi Pesan:</b>\n{esc(text[:1500])}"
    )
    buttons = [[{"text": "💬 Balas", "url": f"tg://user?id={uid}"}]]
    if user.get("username"):
        buttons[0].append({"text": "Buka @Username", "url": f"https://t.me/{user['username']}"})
    send_msg(ADMIN_CHAT_ID, msg, buttons)


def show_menu(chat_id, user):
    fname = esc(user.get("first_name", "Kak"))
    send_msg(
        chat_id,
        f"Halo <b>{fname}</b>! 👋\n\nSelamat datang di <b>Forum Diskusi &amp; Kolaborasi DMSdev</b>.\n"
        "Di sini kamu bisa berbagi pengetahuan, bertanya, atau mengajak kolaborasi seputar web dan game.\n\n"
        "Pilih menu di bawah:",
        main_menu(),
    )


def handle_callback(chat_id, user, data):
    if data == "home":
        show_menu(chat_id, user)
    elif data == "m_diskusi":
        send_msg(
            chat_id,
            f"{TOPICS['DISKUSI']}\n\nTulis topik atau pengalaman yang ingin kamu bagikan. "
            "<b>Balas pesan ini</b> dengan tulisanmu, nanti diteruskan ke Dimas.\n\n"
            "Baca dulu menu 📜 Aturan Forum ya. Pesan yang melanggar aturan tidak akan ditanggapi.",
            force_reply=True,
        )
    elif data == "m_aturan":
        send_msg(chat_id, RULES_TEXT, [[{"text": "🏠 Menu Utama", "callback_data": "home"}]])
    elif data == "m_tanya":
        send_msg(
            chat_id,
            f"{TOPICS['TANYA JAWAB']}\n\nTulis pertanyaanmu soal web, game Scratch, atau Rimba Angker. "
            "<b>Balas pesan ini</b> dengan pertanyaanmu.",
            force_reply=True,
        )
    elif data == "m_kolab":
        send_msg(
            chat_id,
            f"{TOPICS['KOLABORASI']}\n\nMau berkolaborasi? Ceritakan ide dan peranmu dengan "
            "<b>membalas pesan ini</b>, atau langsung lanjut mengobrol lewat WhatsApp.",
            wa_buttons() if wa_link() else None,
            force_reply=not wa_link(),
        )
    elif data == "m_wa":
        if wa_link():
            send_msg(chat_id, "📱 <b>Hubungi Dimas</b>\n\nUntuk obrolan lebih lanjut, silakan lanjut lewat WhatsApp:", wa_buttons())
        else:
            send_msg(
                chat_id,
                f"📱 Nomor WhatsApp belum tersedia. Kamu bisa kirim pesan lewat menu Diskusi, atau email ke <code>{EMAIL}</code>.",
                [[{"text": "🏠 Menu Utama", "callback_data": "home"}]],
            )


def process_update(upd):
    if "message" in upd:
        msg = upd["message"]
        cid = msg["chat"]["id"]
        user = msg.get("from", {})
        txt = (msg.get("text") or "").strip()
        if not txt:
            return
        if txt.startswith("/start") or txt.startswith("/menu"):
            show_menu(cid, user)
            return
        if txt.startswith("/aturan"):
            handle_callback(cid, user, "m_aturan")
            return
        notify_admin(user, topic_from_reply(msg), txt)
        send_msg(
            cid,
            "✅ <b>Pesanmu sudah diteruskan ke Dimas.</b>\n\nTerima kasih sudah berbagi! "
            "Untuk obrolan lebih cepat, kamu bisa lanjut lewat WhatsApp.",
            wa_buttons(),
        )
    elif "callback_query" in upd:
        cb = upd["callback_query"]
        api_call("answerCallbackQuery", {"callback_query_id": cb["id"]})
        handle_callback(cb["message"]["chat"]["id"], cb.get("from", {}), cb.get("data", ""))


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(b'{"ok":true,"service":"dmsdev forum bot"}')

    def do_POST(self):
        if not WEBHOOK_SECRET or not hmac.compare_digest(
            self.headers.get("X-Telegram-Bot-Api-Secret-Token", ""), WEBHOOK_SECRET
        ):
            self.send_response(403)
            self.end_headers()
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            process_update(json.loads(self.rfile.read(length).decode("utf-8")))
        except Exception as e:
            print("webhook error:", repr(e))
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(b'{"ok":true}')
