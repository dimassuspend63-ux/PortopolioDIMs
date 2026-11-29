#!/bin/sh
# Pesan batas login + hitung mundur (maks 5 percobaan).
cd /sdcard/portofolio-dimas || exit 1
git pull origin main || exit 1
python3 - <<'PY'
def sub(s,a,b):
    assert a in s, 'tidak ketemu: '+a[:40]
    return s.replace(a,b,1)
p='js/admin.js'
s=open(p,encoding='utf-8').read()
s=sub(s,"""  function api(method, body) {
    return fetch(API, {
      method: method,
      headers: { 'X-Admin-Password': pw(), 'Content-Type': 'application/json' },""","""  function api(method, body, extra) {
    var hd = { 'X-Admin-Password': pw(), 'Content-Type': 'application/json' };
    if (extra) for (var k in extra) hd[k] = extra[k];
    return fetch(API, {
      method: method,
      headers: hd,""")
s=sub(s,"""        if (!r.ok) { var err = new Error(j.error || ('Gagal (' + r.status + ')')); err.status = r.status; throw err; }""","""        if (!r.ok) {
          var m = typeof j.error === 'string' ? j.error : '';
          var err = new Error(m || ('Gagal (' + r.status + ')')); err.status = r.status;
          err.retry = parseInt(r.headers.get('retry-after'), 10) || 60;
          throw err;
        }""")
s=sub(s,"""  function login() {
    var v = $('pw').value;
    if (!v) { say($('loginMsg'), 'Isi password dulu.', 'err'); return; }
    setPw(v); say($('loginMsg'), 'Memeriksa…');
    refresh().then(function () { $('pw').value = ''; say($('loginMsg'), ''); showPanel(true); })
      .catch(function (e) { setPw(''); say($('loginMsg'), e.message, 'err'); });
  }""","""  var loginFail = 0, lockTimer = null;
  function startLock(sec) {
    var t = $('loginTimer'), b = $('btnLogin'), end = Date.now() + sec * 1000;
    clearInterval(lockTimer); b.disabled = true; loginFail = 0;
    say($('loginMsg'), 'Kamu salah 5 kali, coba lagi setelah 1 menit.', 'err');
    function tick() {
      var left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      t.textContent = Math.floor(left / 60) + ':' + ('0' + (left % 60)).slice(-2);
      if (!left) { clearInterval(lockTimer); t.textContent = ''; b.disabled = false; say($('loginMsg'), ''); }
    }
    tick(); lockTimer = setInterval(tick, 500);
  }

  function login() {
    var v = $('pw').value;
    if (!v) { say($('loginMsg'), 'Isi password dulu.', 'err'); return; }
    setPw(v); say($('loginMsg'), 'Memeriksa…');
    api('GET', null, { 'X-Aksi': 'login' }).then(renderAll)
      .then(function () { loginFail = 0; $('pw').value = ''; say($('loginMsg'), ''); showPanel(true); })
      .catch(function (e) {
        setPw('');
        if (e.status === 429) { startLock(e.retry); return; }
        if (e.status === 401 && ++loginFail >= 5) { startLock(60); return; }
        say($('loginMsg'), e.message, 'err');
      });
  }""")
open(p,'w',encoding='utf-8').write(s)
p='admin.html'
s=open(p,encoding='utf-8').read()
s=sub(s,'<div class="msg" id="loginMsg"','<div id="loginTimer" style="font-size:28px;font-weight:700;text-align:center;margin-top:12px"></div>\n      <div class="msg" id="loginMsg"')
s=sub(s,'admin.js?v=6','admin.js?v=7')
open(p,'w',encoding='utf-8').write(s)
print('OK')
PY
node --check js/admin.js && git add -A && git commit -m "Admin: pesan batas login dan hitung mundur" && echo "Selesai. Jalankan: git push origin main"
