# Panduan Admin DMSdev

Untuk orang yang membantu mengurus dan mengembangkan web. **Jangan tulis password, token, atau nomor pribadi di file ini.**

## Alamat
- Web: https://portofoliodms.vercel.app
- Panel admin: https://portofoliodms.vercel.app/admin

## Tugas admin
| Tab | Tugas |
|---|---|
| Foto | Upload foto, ubah keterangan dan urutan |
| Teks | Perbaiki teks situs |
| Proyek | Tambah/edit proyek dan urutannya (link diisi pemilik) |
| Devlog | Tulis dan edit catatan perkembangan |

## Hanya pemilik
Hapus foto/proyek/devlog, ubah link, SEO, maintenance, batalkan perubahan, serta pengaturan Vercel, GitHub, dan bot Telegram.
Kalau butuh salah satu, minta ke pemilik.

## Aturan kerja
- Satu kali simpan = satu deploy. Gabungkan perubahan sebelum menyimpan.
- Tunggu "Sudah live ✅", lalu cek hasilnya di HP.
- Jangan menambah klaim yang tidak benar.
- Foto harus milik sendiri atau berizin; jangan memuat data pribadi orang.
- Password jangan dibagikan. Salah 5 kali: tunggu 1 menit.
- Ada yang rusak atau salah hapus teks: lapor pemilik, jangan ditimpa berulang.

## Pengembangan (hanya kalau diminta pemilik)
- `*.html`, `css/`, `js/`: tampilan dan interaksi
- `api/`: server admin dan bot
- `data/`: isi yang diatur dari panel (jangan diedit manual)
- `assets/`: aset situs; `galeri-media/`: isi galeri dan unggahan panel
- Kartu proyek di `proyek.html` dibuat otomatis dari panel; jangan diedit manual.
- Setiap mengubah `css/` atau `js/`, naikkan angka `?v=` di semua HTML.
- Entri `rimba` di `js/data-proyek.js` jangan diubah.
- Tes di layar HP sebelum diserahkan ke pemilik untuk diterbitkan.
