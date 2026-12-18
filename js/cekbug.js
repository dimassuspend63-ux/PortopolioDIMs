(function () {
  'use strict';
  var API = '/api/cekbug-notify';
  var LAST_RUN = 'dms_cekbug_last_run';
  var LAST_REPORT = 'dms_cekbug_last_report';
  var LAST_NOTIFY = 'dms_cekbug_last_notify';
  var INTERVAL = 5 * 60 * 60 * 1000;
  var PAGES = [
    'index.html',
    'tentang.html',
    'proyek.html',
    'galeri.html',
    'game.html',
    'kontak.html',
    'devlog.html',
    'detail.html?p=rimba',
    '404.html'
  ];
  var running = false;
  var started = false;
  var report = null;
  var timer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function readJson(key, fallback) {
    try {
      var raw = JSON.parse(localStorage.getItem(key) || 'null');
      return raw == null ? fallback : raw;
    } catch (e) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  }

  function readNumber(key) {
    var value = parseInt(localStorage.getItem(key) || '0', 10);
    return isFinite(value) ? value : 0;
  }

  function iso(value) {
    if (!value) return '-';
    try {
      return new Date(value).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return '-';
    }
  }

  function localUrl(raw, base) {
    try {
      var url = new URL(raw, base);
      if (url.origin !== location.origin) return null;
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
      if (url.pathname.indexOf('/api/') === 0) return null;
      return url;
    } catch (e) {
      return null;
    }
  }

  function bugKey(bug) {
    return [bug.type, bug.page, bug.message, bug.source].join('|');
  }

  function pushBug(bugs, seen, bug) {
    var key = bugKey(bug);
    if (seen[key]) return;
    seen[key] = true;
    bugs.push(bug);
  }

  function headStatus(url) {
    return fetch(url, { method: 'HEAD', cache: 'no-store' }).then(function (response) {
      if (response.status === 405 || response.status === 501) return 200;
      return response.status;
    }).catch(function () {
      return 0;
    });
  }

  function checkDocument(doc, page, bugs, seen) {
    var ids = {};
    var nodes = doc.querySelectorAll('[id]');
    for (var i = 0; i < nodes.length; i++) {
      var id = nodes[i].id;
      if (ids[id]) {
        pushBug(bugs, seen, {
          type: 'ID KEMBAR',
          page: page,
          message: 'id="' + id + '" dipakai lebih dari sekali',
          source: '#' + id
        });
      } else {
        ids[id] = true;
      }
    }
    var images = doc.querySelectorAll('img:not([alt])');
    for (var j = 0; j < images.length; j++) {
      pushBug(bugs, seen, {
        type: 'AKSESIBILITAS',
        page: page,
        message: 'Tag img tanpa atribut alt',
        source: images[j].getAttribute('src') || '-'
      });
    }
  }

  async function checkPage(path, bugs, seen, assets) {
    var pageUrl = new URL(path, location.origin).href;
    var response;
    try {
      response = await fetch(pageUrl, { cache: 'no-store' });
    } catch (e) {
      pushBug(bugs, seen, {
        type: 'HALAMAN',
        page: path,
        message: 'Halaman tidak bisa dimuat',
        source: pageUrl
      });
      return;
    }
    if (!response.ok) {
      pushBug(bugs, seen, {
        type: 'HALAMAN',
        page: path,
        message: 'HTTP ' + response.status,
        source: pageUrl
      });
      return;
    }
    var html = await response.text();
    var doc = new DOMParser().parseFromString(html, 'text/html');
    checkDocument(doc, path, bugs, seen);
    var nodes = doc.querySelectorAll('a[href], link[href], script[src], img[src], source[src], video[src], audio[src]');
    for (var i = 0; i < nodes.length; i++) {
      var raw = nodes[i].getAttribute('href') || nodes[i].getAttribute('src') || '';
      if (!raw || raw.charAt(0) === '#') continue;
      var url = localUrl(raw, pageUrl);
      if (!url) continue;
      var key = url.pathname + url.search;
      if (assets[key]) continue;
      assets[key] = true;
      var status = await headStatus(url.href);
      if (!status || status >= 400) {
        pushBug(bugs, seen, {
          type: 'LINK',
          page: path,
          message: 'HTTP ' + (status || 'gagal') + ' saat dimuat',
          source: raw
        });
      }
    }
  }

  function collectRuntime(bugs, seen) {
    var logs = readJson('dms_bug_radar', []);
    if (Array.isArray(logs)) {
      logs = logs.filter(function (item) {
        var src = String((item && item.source) || '');
        var msg = String((item && item.message) || '');
        var isStaleImg = item && item.type === 'ASET 404' && msg.indexOf('<img>') !== -1 && (src === '' || /\/downloader(\.html)?$/i.test(src));
        return !isStaleImg;
      });
      try { localStorage.setItem('dms_bug_radar', JSON.stringify(logs)); } catch (e) {}
    }
    if (!Array.isArray(logs)) return;
    logs.forEach(function (item) {
      if (!item) return;
      pushBug(bugs, seen, {
        type: item.type || 'RUNTIME',
        page: item.page || 'inline',
        message: item.message || 'Error runtime',
        source: item.source || '-'
      });
    });
  }

  function setMessage(text, kind) {
    var message = $('runMsg');
    if (!message) return;
    message.textContent = text || '';
    message.className = 'cekbug-msg' + (kind ? ' ' + kind : '');
    if (window.playSfx) {
      if (kind === 'ok') window.playSfx('success');
      if (kind === 'err') window.playSfx('error');
    }
  }

  function setProgress(percent, label) {
    var bar = $('progressBar');
    if (bar) bar.style.width = Math.max(0, Math.min(100, percent)) + '%';
    var state = $('runState');
    if (state && label) state.textContent = label;
  }

  function renderList(bugs) {
    var list = $('bugList');
    if (!list) return;
    list.innerHTML = '';
    if (!bugs.length) {
      var safe = document.createElement('div');
      safe.className = 'cekbug-safe';
      safe.textContent = 'Tidak ada bug terdeteksi pada pemeriksaan terakhir.';
      list.appendChild(safe);
      return;
    }
    bugs.forEach(function (bug) {
      var card = document.createElement('article');
      card.className = 'cekbug-bug';
      var top = document.createElement('div');
      top.className = 'cekbug-bug-top';
      var type = document.createElement('span');
      type.className = 'cekbug-type';
      type.textContent = bug.type || 'BUG';
      var page = document.createElement('span');
      page.className = 'cekbug-page';
      page.textContent = bug.page || '-';
      top.append(type, page);
      var message = document.createElement('p');
      message.className = 'cekbug-bug-msg';
      message.textContent = bug.message || '-';
      var source = document.createElement('code');
      source.className = 'cekbug-bug-src';
      source.textContent = bug.source || '-';
      card.append(top, message, source);
      list.appendChild(card);
    });
  }

  function renderSummary() {
    var bugs = report && Array.isArray(report.bugs) ? report.bugs : [];
    var statBugs = $('statBugs');
    if (statBugs) statBugs.textContent = String(bugs.length);
    var statPages = $('statPages');
    if (statPages) statPages.textContent = String(report ? report.pages : 0);
    var statAssets = $('statAssets');
    if (statAssets) statAssets.textContent = String(report ? report.assets : 0);
    var statTime = $('statTime');
    if (statTime) statTime.textContent = report ? iso(report.at) : '-';
    var bugCount = $('bugCount');
    if (bugCount) bugCount.textContent = String(bugs.length);
    var lastRun = $('lastRun');
    if (lastRun) lastRun.textContent = report ? iso(report.at) : 'Belum pernah';
    var nextRun = $('nextRun');
    if (nextRun) {
      var lastTime = report && report.at ? new Date(report.at).getTime() : 0;
      nextRun.textContent = lastTime ? iso(lastTime + INTERVAL) : 'Menunggu cek pertama';
    }
    renderList(bugs);
  }

  function formatReport() {
    var bugs = report && Array.isArray(report.bugs) ? report.bugs : [];
    var lines = [];
    lines.push('CEKBUG DMSDEV');
    lines.push('Waktu: ' + (report ? iso(report.at) : '-'));
    lines.push('Halaman diperiksa: ' + (report ? report.pages : 0));
    lines.push('Aset diperiksa: ' + (report ? report.assets : 0));
    lines.push('Total bug: ' + bugs.length);
    bugs.forEach(function (bug, index) {
      lines.push('');
      lines.push((index + 1) + '. [' + (bug.type || 'BUG') + '] ' + (bug.page || '-'));
      lines.push('   ' + (bug.message || '-'));
      lines.push('   ' + (bug.source || '-'));
    });
    return lines.join('\n');
  }

  async function notify(source) {
    if (!report || !report.bugs.length) {
      setMessage('Tidak ada bug untuk dikirim.', 'ok');
      return false;
    }
    var password = '';
    try {
      password = sessionStorage.getItem('own') || '';
    } catch (e) {}
    if (!password) {
      setMessage('Notifikasi butuh sesi owner. Masuk lewat /pemilik di tab ini.', 'err');
      return false;
    }
    setMessage('Mengirim laporan ke Telegram...');
    try {
      var response = await fetch(API, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Password': password
        },
        body: JSON.stringify({ source: source || 'manual', report: report })
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) throw new Error(data.error || ('Gagal ' + response.status));
      localStorage.setItem(LAST_NOTIFY, String(Date.now()));
      setMessage('Laporan terkirim ke Telegram.', 'ok');
      return true;
    } catch (e) {
      setMessage('Gagal mengirim: ' + (e.message || 'tidak diketahui'), 'err');
      return false;
    }
  }

  async function runCheck(auto) {
    if (running) return;
    running = true;
    var button = $('btnRun');
    if (button) button.disabled = true;
    setMessage(auto ? 'Auto-cek 5 jam berjalan...' : 'Memeriksa halaman dan aset...');
    setProgress(2, 'Berjalan');
    try {
      localStorage.setItem(LAST_RUN, String(Date.now()));
    } catch (e) {}
    var bugs = [];
    var seen = {};
    var assets = {};
    for (var i = 0; i < PAGES.length; i++) {
      setProgress(5 + Math.round((i / PAGES.length) * 85), 'Memeriksa ' + PAGES[i]);
      await checkPage(PAGES[i], bugs, seen, assets);
    }
    setProgress(95, 'Merapikan laporan');
    collectRuntime(bugs, seen);
    report = {
      at: new Date().toISOString(),
      pages: PAGES.length,
      assets: Object.keys(assets).length,
      bugs: bugs
    };
    writeJson(LAST_REPORT, report);
    setProgress(100, 'Selesai');
    renderSummary();
    running = false;
    if (button) button.disabled = false;
    if (!bugs.length) {
      setMessage('Selesai. Tidak ada bug ditemukan.', 'ok');
    } else {
      setMessage('Selesai. ' + bugs.length + ' bug ditemukan.', 'err');
    }
    if (auto && bugs.length) {
      var lastNotify = readNumber(LAST_NOTIFY);
      if (!lastNotify || Date.now() - lastNotify >= INTERVAL) {
        await notify('auto-5jam');
      }
    }
  }

  function isDue() {
    var lastRun = readNumber(LAST_RUN);
    return !lastRun || Date.now() - lastRun >= INTERVAL;
  }

  function schedule() {
    if (timer) return;
    if (isDue()) runCheck(true);
    timer = setInterval(function () {
      if (document.visibilityState === 'visible' && isDue()) runCheck(true);
    }, 60 * 1000);
  }

  function start() {
    if (started) return;
    started = true;
    document.body.classList.add('in-panel');
    document.body.classList.remove('cekbug-locked');
    var app = $('cekbugApp');
    if (app) app.hidden = false;
    var gate = $('gate');
    if (gate) gate.remove();
    var nav = document.querySelector('.tabs');
    if (nav) {
      nav.addEventListener('click', function (e) {
        var link = e.target.closest('button[data-href]');
        if (link) location.href = link.getAttribute('data-href');
      });
    }

    var clearBtn = $('btnClearLogs');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        try {
          localStorage.removeItem('dms_bug_radar');
          localStorage.removeItem(LAST_REPORT);
        } catch (e) {}
        if ($('bugCount')) $('bugCount').textContent = '0';
        if ($('statBugs')) $('statBugs').textContent = '0';
        var list = $('bugList');
        if (list) {
          list.innerHTML = '<div class="cekbug-safe">Log bug berhasil dihapus. Tekan Jalankan Cek untuk memindai ulang.</div>';
        }
        var msg = $('runMsg');
        if (msg) {
          msg.className = 'cekbug-msg ok';
          msg.textContent = 'Log bug & laporan lama berhasil dihapus.';
        }
      });
    }

    var logout = $('btnLogout');
    if (logout) {
      logout.addEventListener('click', function () {
        try {
          sessionStorage.removeItem('own');
        } catch (e) {}
        location.href = '/pemilik';
      });
    }
    var saved = readJson(LAST_REPORT, null);
    if (saved && Array.isArray(saved.bugs)) report = saved;
    renderSummary();
    var runButton = $('btnRun');
    if (runButton) runButton.addEventListener('click', function () { runCheck(false); });
    var notifyButton = $('btnNotify');
    if (notifyButton) notifyButton.addEventListener('click', function () { notify('manual'); });
    var copyButton = $('btnCopy');
    if (copyButton) {
      copyButton.addEventListener('click', function () {
        var text = report ? formatReport() : 'Belum ada laporan.';
        if (navigator.clipboard) {
          navigator.clipboard.writeText(text).then(function () {
            setMessage('Laporan disalin.', 'ok');
          }).catch(function () {
            setMessage('Gagal menyalin laporan.', 'err');
          });
        } else {
          setMessage('Clipboard tidak tersedia.', 'err');
        }
      });
    }
    schedule();
  }

  if (document.documentElement.getAttribute('data-owner') === '1') {
    start();
  } else {
    document.addEventListener('dms:owner-ok', start, { once: true });
  }
})();
