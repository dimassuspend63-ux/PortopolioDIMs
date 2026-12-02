# DMSdev — Portofolio Dimas Abdurahman

Portofolio web developer dan indie game creator. Situs statis (HTML/CSS/JS) di Vercel, plus bot forum Telegram (Python webhook).

Live: https://portofoliodms.vercel.app

## Struktur
- `*.html` halaman situs; `css/` dan `js/` gaya dan skrip; `assets/` media
- `api/webhook.py` bot forum Telegram (env: BOT_TOKEN, ADMIN_CHAT_ID, WEBHOOK_SECRET)
- `api/cekbug-notify.py` notifikasi Cek Bug ke Telegram (env: BOT_TOKEN, ADMIN_CHAT_ID, OWNER_PASSWORD atau ADMIN_PASSWORD, CEKBUG_SECRET)
- `.github/workflows/auto-cekbug.yml` audit otomatis setiap 5 jam dengan secret BOT_TOKEN, ADMIN_CHAT_ID, CEKBUG_SECRET

## Rimba Angker
Game Android horor indie. APK ada di [Releases](https://github.com/dimassuspend63-ux/PortopolioDIMs/releases).
