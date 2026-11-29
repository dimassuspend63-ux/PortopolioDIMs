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

GAME_PACKAGES = {
    "gm1": ("Game Mini / Edukasi (1 Level)", 50000),
    "gm4": ("Game Custom Terima Beres (+Musik BGM, Maks. 10 Hari)", 70000),
    "gm2": ("Game Arcade / Endless", 85000),
    "gm3": ("Game Petualangan / Aksi Multi-Stage", 130000),
}

GAME_ADDONS = {
    "g1": ("Custom BGM & Efek Suara", 15000),
    "g2": ("Sistem Nyawa, High Score & Menu Utama", 20000),
    "g3": ("Export ke File HTML / EXE Mandiri", 25000),
}

PROMO_CODES = {"DMS10": ("percent", 10, 0, "Diskon 10% (DMS10)"), "PELAJAR": ("percent", 15, 0, "Diskon Pelajar 15% (PELAJAR)"), "HEMAT15": ("flat", 15000, 70000, "Potongan Rp 15.000 (HEMAT15)")}
def apply_promo(subtotal, code):
    c = (code or "").strip().upper()
    if c in PROMO_CODES:
        ptype, val, min_amt, label = PROMO_CODES[c]
        if subtotal >= min_amt:
            disc = round(subtotal * val / 100) if ptype == "percent" else val
            return max(0, subtotal - disc), disc, label
    return subtotal, 0, ""

TOPICS = {
    "web": "Pembuatan Website",
    "game": "Pembuatan Game Scratch / Kolaborasi",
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
        [{"text": "🕹️ Pesan Jasa Game Scratch", "callback_data": "menu_jasa_game"}],
        [{"text": "🧮 Daftar Paket Web & Game", "callback_data": "menu_harga"}],
        [{"text": "📅 Booking Konsultasi 15 Menit", "callback_data": "menu_booking"}],
        [{"text": "💬 Chat / Titip Pesan ke Dimas", "callback_data": "menu_chat"}],
        [{"text": "🎟️ Kode Promo & Diskon", "callback_data": "menu_promo"}],
        [{"text": "🎮 Showcase Game & Dukung Karya", "callback_data": "menu_game"}],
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
            extra_pages = max(0, min(int(parts[2][1:]), 50))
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
        f"• <b>Paket Web:</b> {pkg_name} ({format_rp(base_price)})\n"
        f"• <b>Tambahan Halaman:</b> {extra_pages} hal ({format_rp(extra_pages * 20000)})\n"
        f"• <b>Fitur Tambahan:</b> {', '.join(picked) if picked else 'Standar'}\n"
        f"• <b>Total Estimasi:</b> <b>{format_rp(total)}</b>"
    )

def parse_game_payload(raw):
    parts = raw.split("_")
    pkg_code = parts[1] if len(parts) > 1 else "gm1"
    pkg_name, base_price = GAME_PACKAGES.get(pkg_code, GAME_PACKAGES["gm1"])
    extra_levels = min(int(parts[2][1:]), 50) if len(parts) > 2 and parts[2].startswith("l") and parts[2][1:].isdigit() else 0
    addon_str = parts[3] if len(parts) > 3 else "none"
    promo_code = parts[4] if len(parts) > 4 else "no"
    picked = [f"{label} ({format_rp(price)})" for code, (label, price) in GAME_ADDONS.items() if code in addon_str]
    addon_total = sum(price for code, (label, price) in GAME_ADDONS.items() if code in addon_str)
    total = base_price + (extra_levels * 15000) + addon_total
    final_total, disc, promo_label = apply_promo(total, promo_code)
    res = f"• <b>Paket Game Scratch:</b> {pkg_name} ({format_rp(base_price)})\n• <b>Tambahan Level:</b> {extra_levels} level ({format_rp(extra_levels * 15000)})\n• <b>Fitur Tambahan:</b> {', '.join(picked) if picked else 'Standar'}\n"
    if disc > 0:
        res += f"• <b>Subtotal:</b> <s>{format_rp(total)}</s>\n• <b>Diskon:</b> {promo_label} (-{format_rp(disc)})\n• <b>Total Akhir:</b> <b>{format_rp(final_total)}</b>"
    else:
        res += f"• <b>Total Estimasi:</b> <b>{format_rp(total)}</b>"
    return res

def parse_booking_payload(raw):
    parts = raw.split("_")
    date_str = esc(parts[1][:20]) if len(parts) > 1 else "Fleksibel"
    time_raw = parts[2] if len(parts) > 2 else "1930"
    time_str = f"{time_raw[:2]}:{time_raw[2:]} WIB" if len(time_raw) == 4 else esc(time_raw[:20])
    topic_code = parts[3] if len(parts) > 3 else "web"
    topic_str = TOPICS.get(topic_code, "Pembuatan Website / Game")
    return (
        f"• <b>Tanggal:</b> {date_str}\n"
        f"• <b>Jam:</b> {time_str}\n"
        f"• <b>Topik:</b> {topic_str}"
    )

def notify_admin(user, title, detail_text):
    if not ADMIN_CHAT_ID:
        return
    uid = user.get("id")
    fname = esc(user.get("first_name", "Pelanggan"))
    uname = esc(f"@{user['username']}") if user.get("username") else "(tanpa username)"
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
    fname = esc(user.get("first_name", "Kak"))

    if arg.startswith("ord_"):
        summary = parse_order_payload(arg)
        notify_admin(user, "ESTIMASI ORDER WEB DARI WEBSITE", summary)
        send_msg(
            chat_id,
            f"Halo <b>{fname}</b>! Data estimasi website dari <b>DMSdev</b> sudah masuk & diteruskan ke <b>Dimas</b>:\n\n"
            f"{summary}\n\n"
            f"Balas pesan ini dengan <b>konsep singkat website</b> kamu, atau klik tombol di bawah untuk chat langsung:",
            [
                [{"text": "💬 Chat Langsung @DMsDev", "url": DIRECT_TELEGRAM}],
                [{"text": "🔄 Ganti Paket Web", "callback_data": "menu_jasa"}, {"text": "🏠 Menu Utama", "callback_data": "home"}],
            ]
        )
        return

    if arg.startswith("gm_"):
        summary = parse_game_payload(arg)
        notify_admin(user, "ESTIMASI ORDER GAME SCRATCH", summary)
        send_msg(
            chat_id,
            f"Halo <b>{fname}</b>! Data estimasi <b>Pembuatan Game Scratch</b> sudah masuk & diteruskan ke <b>Dimas</b>:\n\n"
            f"{summary}\n\n"
            f"Ketik <b>konsep game Scratch</b> yang kamu mau (tema, karakter, aturan menang/kalah) agar langsung dibaca Dimas:",
            [
                [{"text": "💬 Chat Langsung @DMsDev", "url": DIRECT_TELEGRAM}],
                [{"text": "🔄 Ganti Paket Game", "callback_data": "menu_jasa_game"}, {"text": "🏠 Menu Utama", "callback_data": "home"}],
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

    if arg == "jasagame":
        handle_callback(chat_id, user, "menu_jasa_game")
        return

    send_msg(
        chat_id,
        f"Halo <b>{fname}</b>! Selamat datang di asisten resmi <b>DMSdev</b>.\n\n"
        f"Saya siap memandu kamu untuk pemesanan <b>jasa pembuatan website</b>, <b>jasa pembuatan game Scratch</b>, booking diskusi, maupun info game indie karya <b>Dimas</b>. Pilih menu di bawah:",
        main_menu_buttons()
    )

def handle_callback(chat_id, user, data):
    if data == "home":
        send_msg(chat_id, "Silakan pilih layanan yang kamu butuhkan:", main_menu_buttons())

    elif data == "menu_harga":
        text = (
            "💻 <b>Paket Pembuatan Website DMSdev</b>\n"
            "1️⃣ Landing Page / Bio Link — <b>Mulai Rp 50.000</b>\n"
            "2️⃣ Web Portofolio / CV — <b>Mulai Rp 75.000</b>\n"
            "3️⃣ Web Squad / Komunitas — <b>Mulai Rp 100.000</b>\n"
            "4️⃣ Web Multi-Halaman Custom — <b>Mulai Rp 150.000</b>\n\n"
            "🕹️ <b>Paket Pembuatan Game Scratch</b>\n"
            "1️⃣ Game Mini / Edukasi (1 Level) — <b>Mulai Rp 50.000</b>\n"
            "2️⃣ Game Custom Terima Beres (+Musik BGM, Maks. 10 Hari) — <b>Rp 70.000</b>\n"
            "2️⃣ Game Arcade / Endless — <b>Mulai Rp 85.000</b>\n"
            "3️⃣ Game Petualangan / Aksi Multi-Stage — <b>Mulai Rp 130.000</b>"
        )
        send_msg(chat_id, text, [
            [{"text": "💻 Pesan Jasa Web", "callback_data": "menu_jasa"}, {"text": "🕹️ Pesan Game Scratch", "callback_data": "menu_jasa_game"}],
            [{"text": "🧮 Kalkulator Web", "url": f"{PORTFOLIO_URL}/kontak.html#kalkulatorJasa"}, {"text": "🧮 Kalkulator Game", "url": f"{PORTFOLIO_URL}/jasa-game.html#kalkulatorGame"}],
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

    elif data == "menu_jasa_game":
        send_msg(
            chat_id,
            "Pilih jenis <b>Game Scratch</b> yang ingin kamu buat:",
            [
                [{"text": "Mini / Edukasi 1 Level (Mulai Rp 50rb)", "callback_data": "gpick_gm1"}],
                [{"text": "Custom Terima Beres +Musik (Rp 70rb)", "callback_data": "gpick_gm4"}],
                [{"text": "Arcade / Endless (Mulai Rp 85rb)", "callback_data": "gpick_gm2"}],
                [{"text": "Petualangan / Aksi Multi-Stage (Mulai Rp 130rb)", "callback_data": "gpick_gm3"}],
                [{"text": "🧮 Buka Kalkulator Lengkap di Web", "url": f"{PORTFOLIO_URL}/jasa-game.html"}],
                [{"text": "⬅️ Kembali", "callback_data": "home"}],
            ]
        )

    elif data.startswith("pick_"):
        code = data.replace("pick_", "")
        pkg_name, price = PACKAGES.get(code, PACKAGES["pf"])
        summary = f"• <b>Paket Web Dipilih:</b> {pkg_name} (Mulai {format_rp(price)})"
        notify_admin(user, "MINAT PAKET JASA WEB", summary)
        send_msg(
            chat_id,
            f"✅ Kamu memilih <b>{pkg_name}</b> (Mulai {format_rp(price)}).\n\n"
            f"Notifikasi minat sudah diteruskan ke <b>Dimas</b>. Ketik detail konsep websitemu sekarang (nama web, isi menu, warna):",
            force_reply=True
        )

    elif data.startswith("gpick_"):
        code = data.replace("gpick_", "")
        pkg_name, price = GAME_PACKAGES.get(code, GAME_PACKAGES["gm1"])
        summary = f"• <b>Paket Game Scratch Dipilih:</b> {pkg_name} (Mulai {format_rp(price)})"
        notify_admin(user, "MINAT JASA GAME SCRATCH", summary)
        send_msg(
            chat_id,
            f"✅ Kamu memilih <b>{pkg_name}</b> (Mulai {format_rp(price)}).\n\n"
            f"Notifikasi sudah diteruskan ke <b>Dimas</b>. Ketik konsep game Scratch yang kamu inginkan (tema, karakter, kontrol, jumlah level):",
            force_reply=True
        )

    elif data == "menu_booking":
        send_msg(
            chat_id,
            "📅 <b>Booking Sesi Diskusi 15 Menit</b>\n\n"
            "Ketik <b>hari, jam (WIB), dan topik</b> yang kamu inginkan (contoh: <i>Besok jam 19:30 WIB, bahas pembuatan game Scratch</i>):",
            force_reply=True
        )

    elif data == "menu_chat":
        send_msg(
            chat_id,
            f"💬 Klik tombol di bawah untuk chat langsung ke {DIRECT_TELEGRAM}, atau ketik pesanmu di sini agar diteruskan bot ke Dimas:",
            force_reply=True
        )

    elif data == "menu_promo":
        send_msg(chat_id, "🎟️ <b>Kode Promo Aktif DMSdev</b>\n\n• <code>DMS10</code> — Diskon <b>10%</b> semua paket\n• <code>PELAJAR</code> — Diskon <b>15%</b> tugas sekolah/kuliah\n• <code>HEMAT15</code> — Potongan <b>Rp 15.000</b> (min. order Rp 70.000)\n\nMasukkan kode di kalkulator web sebelum klik kirim ke Telegram!", [[{"text": "🧮 Buka Kalkulator Game", "url": f"{PORTFOLIO_URL}/jasa-game.html#kalkulatorGame"}], [{"text": "⬅️ Kembali", "callback_data": "home"}]])

    elif data == "menu_game":
        send_msg(
            chat_id,
            "🎮 <b>Karya Game Indie DMSdev</b>\n\n"
            "• <b>Rimba Angker (Android APK):</b> Game horor petualangan hutan misterius.\n"
            "• <b>Dark Knight (Web Scratch):</b> Game aksi berbasis web, main langsung di browser tanpa download APK.",
            [
                [{"text": "▶ Main Dark Knight (Scratch)", "url": SCRATCH_URL}],
                [{"text": "📥 Download Rimba Angker", "url": f"{PORTFOLIO_URL}/game.html"}],
                [{"text": "🕹️ Pesan Jasa Game Scratch", "callback_data": "menu_jasa_game"}],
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
            notify_admin(user, "PESAN / DETAIL DARI PELANGGAN", f"💬 <b>Isi Pesan:</b>\n{esc(txt[:1500])}")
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
