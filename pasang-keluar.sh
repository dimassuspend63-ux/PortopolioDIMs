#!/bin/sh
# Pindahkan tombol Keluar ke atas tab supaya tampil di semua tab.
cd /sdcard/portofolio-dimas || exit 1
git pull origin main || exit 1
python3 - <<'PY'
p='admin.html'
s=open(p,encoding='utf-8').read()
a='          <button id="btnLogout" type="button" class="ghost">Keluar</button>\n'
assert a in s, 'tombol Keluar lama tidak ditemukan'
s=s.replace(a,'')
b='      <div class="tabs">\n'
assert b in s
s=s.replace(b,'      <div style="display:flex;justify-content:flex-end;margin:0 0 10px"><button id="btnLogout" type="button" class="ghost">Keluar</button></div>\n'+b,1)
open(p,'w',encoding='utf-8').write(s)
print('OK')
PY
git add admin.html && git commit -m "Admin: tombol Keluar di semua tab" && echo "Selesai. Jalankan: git push origin main"
