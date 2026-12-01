---
name: antislop
description: Mencegah hasil desain, teks copywriting, dan kode generik khas AI (AI slop) agar website dan kode tetap otentik, tajam, bersih, dan berkarakter DMSdev.
---

# Anti-Slop AI Rules (Design, Copywriting & Code)

Terapkan aturan ini pada setiap pembuatan maupun revisi UI, teks konten, dan kode:

## 1. Anti-Slop UI & Desain Visual
- Pertahankan identitas asli Hitam Cyber & Modern RGB (`--accent` dinamis). Hindari gradasi ungu-biru generik di atas latar putih atau kartu 3 kolom identik yang kaku.
- Hindari dekorasi kosong tanpa fungsi. Setiap glow, border, atau animasi harus memperjelas fokus dan menghormati `lite-mode` serta `prefers-reduced-motion`.
- Jangan membuat testimoni fiktif, statistik palsu, atau badge kosong.

## 2. Anti-Slop Copywriting
- Hindari kata klise terjemahan AI seperti "tingkatkan pengalaman digital Anda", "solusi mutakhir", "revolusioner", "menyelami", "membuka potensi penuh", "seamless", "cutting-edge", "elevate", "delve", atau "unleash".
- Gunakan bahasa manusia yang lugas dan spesifik sesuai karya nyata Dimas Abdurahman / DMSdev (Hoppie Fly, Rimba Angker, Dark Knight, CyberX).
- Jangan menaruh emoji di setiap awal judul atau poin daftar kecuali bagian fungsional UI.
- Jangan sisakan teks placeholder seperti Lorem ipsum, John Doe, atau Asep.

## 3. Anti-Slop Kode
- Tulis kode ramping tanpa fungsi pembungkus yang tidak perlu atau duplikasi CSS.
- Beri komentar hanya pada logika penting, bukan komentar basa-basi yang mengulang isi kode.
- Jangan mengubah ID, kelas, endpoint `api/`, atau struktur `data/*.json` yang sudah berjalan jika tidak diminta.
