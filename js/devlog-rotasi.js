(function () {
  var box = document.getElementById('devlogRotasi');
  var tagEl = document.getElementById('devlogTag');
  if (!box || !tagEl) return;

  var BULAN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  var JEDA = 6000, MAKS = 4;
  var cadangan = {
    tanggal: '2026-11-28', tag: 'WEB UPDATE',
    judul: 'Pembaruan Portofolio DMSdev v2.6 (Forum Diskusi & Kolaborasi lewat bot Telegram, halaman detail proyek).'
  };

  function fmt(t) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t || '');
    return m ? (+m[3]) + ' ' + BULAN[+m[2] - 1] + ' ' + m[1] : (t || '');
  }

  function tampil(e) {
    tagEl.textContent = e.tag || 'UPDATE';
    box.textContent = '';
    var s = document.createElement('strong');
    s.textContent = fmt(e.tanggal) + ': ';
    box.appendChild(s);
    box.appendChild(document.createTextNode(e.judul));
  }

  function mulai(items) {
    var i = 0, timer = null;
    tampil(items[0]);
    if (items.length < 2) return;
    box.style.transition = tagEl.style.transition = 'opacity .35s';
    function ganti() {
      box.style.opacity = tagEl.style.opacity = '0';
      setTimeout(function () {
        i = (i + 1) % items.length;
        tampil(items[i]);
        box.style.opacity = tagEl.style.opacity = '1';
      }, 350);
    }
    function jalan() { if (!timer) timer = setInterval(ganti, JEDA); }
    function henti() { clearInterval(timer); timer = null; }
    box.addEventListener('mouseenter', henti);
    box.addEventListener('mouseleave', jalan);
    jalan();
  }

  fetch('/data/devlog.json', { cache: 'no-cache' })
    .then(function (r) { return r.ok ? r.json() : []; })
    .catch(function () { return []; })
    .then(function (d) {
      var list = Array.isArray(d) ? d.filter(function (e) { return e && e.judul; }) : [];
      list.sort(function (a, b) { return String(b.tanggal).localeCompare(String(a.tanggal)); });
      mulai(list.slice(0, MAKS).concat([cadangan]));
    });
})();
