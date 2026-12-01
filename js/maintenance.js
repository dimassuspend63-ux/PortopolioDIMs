(function () {
  var force = /[?&]cek-maintenance=1(&|$)/.test(location.search);
  // Admin/pemilik yang sedang login di panel (sesi sama, mis. pratinjau) tidak ditutup layar maintenance
  try { if (!force && (sessionStorage.getItem('adm') || sessionStorage.getItem('own'))) return; } catch (e) {}
  var KEY = 'dms_maint';
  var DEF = 'Maaf, situs sedang dalam pemeliharaan atau pembaruan besar. Silakan kembali lagi besok.';

  function hide() {
    var o = document.getElementById('maintOverlay');
    if (o && o.parentNode) o.parentNode.removeChild(o);
    document.documentElement.style.overflow = '';
  }
  function el(tag, css, text) {
    var e = document.createElement(tag); e.style.cssText = css;
    if (text) e.textContent = text;
    return e;
  }
  function show(m) {
    hide();
    var o = el('div', 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483647;background:#07070b;color:#f2f3f8;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow:auto');
    o.id = 'maintOverlay'; o.setAttribute('role', 'alertdialog'); o.setAttribute('aria-label', 'Situs sedang maintenance');
    var box = el('div', 'max-width:480px');
    box.appendChild(el('div', 'font-size:56px;line-height:1', '🛠️'));
    box.appendChild(el('h1', 'font-size:1.6rem;margin:14px 0 10px', 'Sedang Maintenance'));
    box.appendChild(el('p', 'color:#c8cbe0;line-height:1.7;margin:0', (m && m.pesan) || DEF));
    if (m && m.kembali) box.appendChild(el('p', 'margin:16px 0 0;font-weight:600;color:#8b9dff', 'Perkiraan kembali: ' + m.kembali));
    box.appendChild(el('p', 'margin:22px 0 0;font-size:.85rem;color:#9aa0b4', '— DMSdev'));
    o.appendChild(box); document.body.appendChild(o);
    document.documentElement.style.overflow = 'hidden';
  }

  // Tampilkan segera dari cache supaya tidak sempat terlihat isi situs, lalu cocokkan dengan data terbaru
  var cached = null;
  try { cached = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  if ((cached && cached.aktif) || force) show(cached);

  fetch('/data/maintenance.json', { cache: 'no-cache' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (m) {
      if (!m || typeof m !== 'object') return;
      try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {}
      if (m.aktif || force) show(m); else hide();
    })
    .catch(function () {});
})();
