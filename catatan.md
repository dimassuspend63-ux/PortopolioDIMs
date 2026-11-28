# Catatan DMSdev

Catatan pribadi untuk mengelola web portofolio. **Jangan tulis token, password, atau nomor pribadi di file ini** (file ini ikut terbit di web).

## Alamat
- Web: https://portofoliodms.vercel.app
- Repo: https://github.com/dimassuspend63-ux/PortopolioDIMs
- Telegram: https://t.me/dsstudioid

## Struktur folder
- `index.html`, `tentang.html`, `proyek.html`, `galeri.html`, `game.html`, `kontak.html`: halaman web
- `detail.html`: halaman detail proyek (isinya dari `data-proyek.js`)
- `site-config.js`: email, Telegram, riwayat versi game
- `data-proyek.js`: data detail tiap proyek
- `assets/`: semua yang dipakai web (foto, video, audio, GDD)
- `galery/`: khusus isi galeri, jangan diubah-ubah
- `404.html`, `sitemap.xml`, `robots.txt`, `favicon.svg`: pelengkap

## Cara update (Termux)
```
cd /sdcard/portofolio-dimas
git add -A
git commit -m "pesan singkat"
git push
```
Vercel otomatis deploy 1–2 menit setelah push. Login GitHub: username `dimassuspend63-ux`, password = token (tersimpan oleh git, tidak perlu diulang).

## Tambah proyek baru
1. Taruh gambar di `assets/foto/` (ukuran kecil, lebih baik `.webp`, lebar ±640 px).
2. Di `proyek.html`, salin satu blok `<article class="glass-card project-card ...">`, ganti gambar, judul, deskripsi, dan `data-category` (`web` atau `game`). Ubah link `detail.html?p=KODE`.
3. Di `data-proyek.js`, tambah entri baru dengan KODE yang sama (judul, kat, img, desk, tech, fitur, tantangan, links).

## Tambah versi game
Di `site-config.js`, tambah baris baru di paling atas `changelog`, ganti juga angka versi dan ukuran di `game.html`. Ganti file `rimbaangker.apk` dengan yang baru.

## Tambah lagu
Taruh mp3 di `assets/audio/`, lalu tambah satu baris di array `tracks` pada `script.js`. Tombol ganti lagu muncul otomatis kalau lagu lebih dari satu.

## Video: wajib format faststart
Video yang dikompres atau hasil rekam layar sering gagal diputar di HP (muter terus). Perbaiki tanpa kompres ulang:
```
ffmpeg -i asli.mp4 -c copy -movflags +faststart baru.mp4
```
Untuk mengecilkan: `ffmpeg -i asli.mp4 -vf scale=-2:720 -c:v libx264 -crf 28 -c:a aac -b:a 96k -movflags +faststart baru.mp4`

## Aturan keamanan
- Jangan sertakan folder `.git` kalau mengirim zip ke siapa pun.
- Jangan tempel token di URL remote. Cek dengan `git remote -v` (tidak boleh ada `ghp_`).
- Aktifkan 2FA di GitHub.
- File di atas 100 MB ditolak GitHub. Rekaman layar jangan masuk folder project.

## To-do
- [ ] Isi `tech`, `fitur`, `tantangan`, link di `data-proyek.js`
- [ ] Tulis cerita singkat di halaman Tentang
- [ ] Tambah proyek baru
- [ ] Daftar Google Search Console, kirim `sitemap.xml`
- [ ] Tes di PageSpeed Insights
- [ ] Buat `README.md` di repo
