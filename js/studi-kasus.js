(function () {
  var m = /[?&]p=([^&#]+)/.exec(location.search);
  if (!m) return;
  var key = decodeURIComponent(m[1]);

  function el(tag, text, css) {
    var e = document.createElement(tag);
    if (text) e.textContent = text;
    if (css) e.style.cssText = css;
    return e;
  }

  function blok(box, judul, isi) {
    box.appendChild(el('h3', judul, 'font-size:1rem;margin:16px 0 6px;color:#a5b4fc;'));
    String(isi).split('\n').forEach(function (t) {
      if (t.trim()) box.appendChild(el('p', t.trim(), 'margin:0 0 8px;font-size:0.93rem;line-height:1.7;color:#d4d4d8;'));
    });
  }

  function render(p, d) {
    var box = el('div', '', 'max-width:760px;margin:20px auto 0;padding:24px 22px;text-align:left;');
    box.className = 'glass-card';
    box.appendChild(el('h2', 'Studi Kasus', 'font-size:1.2rem;margin:0;'));
    if (p.masalah) blok(box, 'Masalah', p.masalah);
    if (p.proses) blok(box, 'Proses', p.proses);
    if (p.alat) {
      box.appendChild(el('h3', 'Alat', 'font-size:1rem;margin:16px 0 8px;color:#a5b4fc;'));
      var w = el('div', '', 'display:flex;flex-wrap:wrap;gap:8px;');
      p.alat.split(',').forEach(function (a) {
        if (a.trim()) { var b = el('span', a.trim()); b.className = 'glass-badge'; w.appendChild(b); }
      });
      box.appendChild(w);
    }
    if (p.hasil) blok(box, 'Hasil', p.hasil);
    d.appendChild(box);
  }

  fetch('/data/proyek.json', { cache: 'no-cache' })
    .then(function (r) { return r.ok ? r.json() : { items: [] }; })
    .then(function (j) {
      var p = (j.items || []).filter(function (x) {
        var k = /[?&]p=([^&#]+)/.exec(x.link || '');
        return k && decodeURIComponent(k[1]) === key;
      })[0];
      if (!p || !(p.masalah || p.proses || p.alat || p.hasil)) return;
      var n = 0, t = setInterval(function () {
        var d = document.getElementById('detail');
        if (d && d.children.length) { clearInterval(t); render(p, d); }
        else if (++n > 40) clearInterval(t);
      }, 100);
    })
    .catch(function () {});
})();
