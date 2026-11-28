from http.server import BaseHTTPRequestHandler
import json
import os
import urllib.request

BOT_TOKEN = os.environ.get("BOT_TOKEN", "").strip()
ADMIN_CHAT_ID = int(os.environ.get("ADMIN_CHAT_ID", "0") or "0")

DIRECT_TELEGRAM = "https://t.me/DMsDev"
SOCIABUZZ_URL = "https://sociabuzz.com/dxalvador1"
SCRATCH_URL = "https://scratch.mit.edu/projects/1385955710"
PORTFOLIO_URL = "https://portofoliodms.vercel.app"

API_BASE = f"https://api.telegram.org/bot{BOT_TOKEN}"

PACKAGES = {
    "lp": ("Landing Page / Bio Link", 50000),
    "pf": ("Web Portofolio / CV", 75000),
    "sq": ("Web Squad / Komunitas", 100000),
    "ct": ("Web Multi-Halaman Custom", 150000),
}

ADDONS = {
    "a1": ("Animasi Interaktif & Audio", 25000),
    "a2": ("Galeri Foto/Video Lightbox", 20000),
    "a3": ("Deploy Vercel & SEO Dasar", 15000),
}

TOPICS = {
    "web": "Pembuatan Website",
    "game": "Kolaborasi Proyek / Game",
    "chat": "Tanya Jawab / Rekrutmen",
}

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
        [{"text": "💻 Pesan Jasa Pembuatan Website", "callback_data": "menu_jasa"}],
        [{"text": "🧮 Daftar Paket & Harga", "callback_data": "menu_harga"}],
        [{"text": "📅 Booking Konsultasi 15 Menit", "callback_data": "menu_booking"}],
        [{"text": "💬 Chat / Titip Pesan ke Dimas", "callback_data": "menu_chat"}],
        [{"text": "🎮 Info Game & Dukung Karya", "callback_data": "menu_game"}],
    ]

def format_rp(amount):
    return f"Rp {amount:,}".replace(",", ".")

def parse_order_payload(raw):
    parts = raw.split("_")
    pkg_code = parts[1] if len(parts) > 1 else "pf"
    pkg_name, base_price = PACKAGES.get(pkg_code, PACKAGES["pf"])

    extra_pages = 0
    if len(parts) > 2 and parts[2].startswith("p"):
        try:
            extra_pages = int(parts[2][1:])
        except ValueError:
            extra_pages = 0

    addon_str = parts[3] if len(parts) > 3 else "none"
    picked = []
    addon_total = 0
    for code, (label, price) in ADDONS.items():
        if code in addon_str:
            picked.append(f"{label} ({format_rp(price)})")
            addon_total += price

    total = base_price + (extra_pages * 20000) + addon_total
    return (
        f"• <b>Paket:</b> {pkg_name} ({format_rp(base_price)})\n"
        f"• <b>Tambahan Halaman:</b> {extra_pages} hal ({format_rp(extra_pages * 20000)})\n"
        f"• <b>Fitur Tambahan:</b> {', '.join(picked) if picked else 'Standar'}\n"
        f"• <b>Total Estimasi:</b> <b>{format_rp(total)}</b>"
    )

def parse_booking_payload(raw):
    parts = raw.split("_")
    date_str = parts[1] if len(parts) > 1 else "Fleksibel"
    time_raw = parts[2] if len(parts) > 2 else "1930"
    time_str = f"{time_raw[:2]}:{time_raw[2:]} WIB" if len(time_raw) == 4 else time_raw
    topic_code = parts[3] if len(parts) > 3 else "web"
    topic_str = TOPICS.get(topic_code, "Pembuatan Website")
    return (
        f"• <b>Tanggal:</b> {date_str}\n"
        f"• <b>Jam:</b> {time_str}\n"
        f"• <b>Topik:</b> {topic_str}"
    )

def notify_admin(user, title, detail_text):
    if not ADMIN_CHAT_ID:
        return
    uid = user.get("id")
    fname = user.get("first_name", "Pelanggan")
    uname = f"@{user['username']}" if user.get("username") else "(tanpa username)"
    msg = (
        f"🔔 <b>{title}</b>\n\n"
        f"👤 <b>Dari:</b> {fname} {uname}\n"
        f"🆔 <b>User ID:</b> <code>{uid}</code>\n\n"
        f"{detail_text}"
    )
    buttons = [[{"text": "💬 Balas Pelanggan Ini", "url": f"tg://user?id={uid}"}]]
    if user.get("username"):
        buttons[0].append({"text": "Buka Chat @Username", "url": f"https://t.me/{user['username']}"})
    send_msg(ADMIN_CHAT_ID, msg, buttons)

def handle_start(chat_id, user, arg):
    fname = user.get("first_name", "Kak")

    if arg.startswith("ord_"):
        summary = parse_order_payload(arg)
        notify_admin(user, "ESTIMASI ORDER DARI WEB", summary)
        send_msg(
            chat_id,
            f"Halo <b>{fname}</b>! Data estimasi dari website <b>DMSdev</b> sudah masuk & diteruskan ke <b>Dimas</b>:\n\n"
            f"{summary}\n\n"
            f"Balas pesan ini (<i>Reply</i>) dengan <b>konsep singkat website</b> kamu, atau klik tombol di bawah untuk chat langsung:",
            [
                [{"text": "💬 Chat Langsung @DMsDev", "url": DIRECT_TELEGRAM}],
                [{"text": "🔄 Ganti Paket", "callback_data": "menu_jasa"}, {"text": "🏠 Menu Utama", "callback_data": "home"}],
            ]
        )
        return

    if arg.startswith("book_"):
        summary = parse_booking_payload(arg)
        notify_admin(user, "BOOKING DISKUSI 15 MENIT", summary)
        send_msg(
            chat_id,
            f"Halo <b>{fname}</b>! Permintaan <b>Booking Konsultasi 15 Menit</b> sudah dikirim ke <b>Dimas</b>:\n\n"
            f"{summary}\n\n"
            f"Silakan tunggu konfirmasi jadwal dari Dimas atau sapa langsung lewat tombol di bawah:",
            [
                [{"text": "💬 Chat Langsung @DMsDev", "url": DIRECT_TELEGRAM}],
                [{"text": "🏠 Menu Utama", "callback_data": "home"}],
            ]
        )
        return

    if arg == "jasa":
        handle_callback(chat_id, user, "menu_jasa")
        return

    send_msg(
        chat_id,
        f"Halo <b>{fname}</b>! Selamat datang di asisten resmi <b>DMSdev</b>.\n\n"
        f"Saya siap memandu kamu untuk pemesanan jasa pembuatan website, booking diskusi, maupun info game indie karya <b>Dimas</b>. Pilih menu di bawah:",
        main_menu_buttons()
    )

def handle_callback(chat_id, user, data):
    if data == "home":
        send_msg(chat_id, "Silakan pilih layanan yang kamu butuhkan:", main_menu_buttons())

    elif data == "menu_harga":
        text = (
            "💻 <b>Paket Jasa Pembuatan Website DMSdev</b>\n\n"
            "1️⃣ <b>Landing Page / Bio Link — Mulai Rp 50.000</b>\n"
            "2️⃣ <b>Web Portofolio / CV — Mulai Rp 75.000</b>\n"
            "3️⃣ <b>Web Squad / Komunitas — Mulai Rp 100.000</b>\n"
            "4️⃣ <b>Web Multi-Halaman Custom — Mulai Rp 150.000</b>\n\n"
            "Semua paket sudah responsif HP & desktop serta gratis deploy HTTPS."
        )
        send_msg(chat_id, text, [
            [{"text": "✅ Pilih Paket Sekarang", "callback_data": "menu_jasa"}],
            [{"text": "🧮 Hitung Estimasi di Web", "url": f"{PORTFOLIO_URL}/kontak.html#kalkulatorJasa"}],
            [{"text": "⬅️ Kembali", "callback_data": "home"}],
        ])

    elif data == "menu_jasa":
        send_msg(
            chat_id,
            "Pilih jenis website yang ingin kamu buat:",
            [
                [{"text": "Landing Page (Mulai Rp 50rb)", "callback_data": "pick_lp"}],
                [{"text": "Web Portofolio / CV (Mulai Rp 75rb)", "callback_data": "pick_pf"}],
                [{"text": "Web Squad / Komunitas (Mulai Rp 100rb)", "callback_data": "pick_sq"}],
                [{"text": "Web Multi-Halaman Custom (Mulai Rp 150rb)", "callback_data": "pick_ct"}],
                [{"text": "⬅️ Kembali", "callback_data": "home"}],
            ]
        )

    elif data.startswith("pick_"):
        code = data.replace("pick_", "")
        pkg_name, price = PACKAGES.get(code, PACKAGES["pf"])
        summary = f"• <b>Paket Dipilih:</b> {pkg_name} (Mulai {format_rp(price)})"
        notify_admin(user, "MINAT PAKET JASA WEB", summary)
        send_msg(
            chat_id,
            f"✅ Kamu memilih <b>{pkg_name}</b> (Mulai {format_rp(price)}).\n\n"
            f"Notifikasi minat sudah diteruskan ke <b>Dimas</b>. Ketik detail konsep websitemu sekarang (nama web, isi menu, warna) agar langsung masuk ke inbox Dimas:",
            force_reply=True
        )

    elif data == "menu_booking":
        send_msg(
            chat_id,
            "📅 <b>Booking Sesi Diskusi 15 Menit</b>\n\n"
            "Ketik <b>hari, jam (WIB), dan topik</b> yang kamu inginkan (contoh: <i>Besok jam 19:30 WIB, bahas web portofolio</i>):",
            force_reply=True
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
                [{"text": "☕ Dukung via SociaBuzz", "url": SOCIABUZZ_URL}],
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
            notify_admin(user, "PESAN / DETAIL DARI PELANGGAN", f"💬 <b>Isi Pesan:</b>\n{txt}")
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
        self.wfile.write(json.dumps({"ok": True, "bot": "DMSdevOrder_bot webhook active", "has_token": bool(BOT_TOKEN), "token_len": len(BOT_TOKEN), "admin_set": bool(ADMIN_CHAT_ID)}).encode("utf-8"))

    def do_POST(self):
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
