(function () {
  'use strict';
  var API = '/api/upload';
  var $ = function (id) { return document.getElementById(id); };
  var queue = [];      // {file, alt}
  var photos = [];     // salinan kerja: {id, src, alt, w, h}
  var photosSig = '';  // tanda urutan+keterangan awal
  var teks = [];       // {id, page, tag, orig, text}
  var teksEdit = {};   // id -> teks baru yang belum disimpan

  function pw() { try { return sessionStorage.getItem('adm') || ''; } catch (e) { return ''; } }
  function setPw(v) { try { if (v) sessionStorage.setItem('adm', v); else sessionStorage.removeItem('adm'); } catch (e) {} }

  function say(el, text, kind) { el.textContent = text || ''; el.className = 'msg' + (kind ? ' ' + kind : ''); }

  function api(method, body) {
    return fetch(API, {
      method: method,
      headers: { 'X-Admin-Password': pw(), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var err = new Error(j.error || ('Gagal (' + r.status + ')')); err.status = r.status; throw err; }
        return j;
      });
    });
  }

  // Kompres: sisi terpanjang maks 1600 px, WebP kualitas 0.82 (fallback JPEG)
  function compress(file) {
    return createImageBitmap(file).then(function (bmp) {
      var max = 1600, sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
      var w = Math.max(1, Math.round(bmp.width * sc)), h = Math.max(1, Math.round(bmp.height * sc));
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(bmp, 0, 0, w, h);
      return new Promise(function (res) { c.toBlob(res, 'image/webp', 0.82); }).then(function (blob) {
        if (blob && blob.type === 'image/webp') return { blob: blob, w: w, h: h };
        return new Promise(function (res) { c.toBlob(res, 'image/jpeg', 0.85); }).then(function (b2) { return { blob: b2, w: w, h: h }; });
      });
    });
  }

  function toBase64(blob) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(String(fr.result).split(',')[1]); };
      fr.onerror = function () { rej(new Error('Gagal membaca foto')); };
      fr.readAsDataURL(blob);
    });
  }

  function showPanel(on) {
    $('loginBox').classList.toggle('hidden', on);
    $('panel').classList.toggle('hidden', !on);
  }

  function showTab(name) {
    $('viewFoto').classList.toggle('hidden', name !== 'foto');
    $('viewTeks').classList.toggle('hidden', name !== 'teks');
    $('tabFoto').classList.toggle('on', name === 'foto');
    $('tabTeks').classList.toggle('on', name === 'teks');
  }

  // ---------- status deploy ----------
  var POLL_MS = 5000, LIMIT_MS = 180000;
  var watchNo = 0, watchTimer = null;

  // Bandingkan isi JSON tanpa peduli urutan kunci
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
    return JSON.stringify(v);
  }

  function publicJson(path) {
    return fetch(path + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(); return r.json(); });
  }

  function stopWatch() { watchNo++; clearTimeout(watchTimer); say($('deployMsg'), ''); }

  // m = data repo terbaru dari API; "live" bila situs publik sudah sama
  function watchDeploy(m) {
    stopWatch();
    var no = watchNo, start = Date.now(), el = $('deployMsg');
    var wantFoto = canon(m.foto || []), wantTeks = canon((m.teks && m.teks.items) || []);
    say(el, '⏳ Sedang deploy…');
    function check() {
      Promise.all([publicJson('/data/galeri.json'), publicJson('/data/teks.json')]).then(function (res) {
        return canon(res[0].foto || []) === wantFoto && canon(res[1].items || []) === wantTeks;
      }).catch(function () { return false; }).then(function (live) {
        if (no !== watchNo) return;
        if (live) { say(el, 'Sudah live ✅', 'ok'); return; }
        var sec = Math.round((Date.now() - start) / 1000);
        if (sec * 1000 >= LIMIT_MS) { say(el, 'Belum terlihat, coba muat ulang.', 'err'); return; }
        say(el, '⏳ Sedang deploy… (' + sec + ' dtk)');
        watchTimer = setTimeout(check, POLL_MS);
      });
    }
    watchTimer = setTimeout(check, POLL_MS);
  }

  // Muat ulang data repo, lalu pantau sampai tampil di situs
  function refreshAndWatch() {
    return api('GET').then(function (m) { renderAll(m); watchDeploy(m); });
  }

  // ---------- batalkan perubahan terakhir ----------
  function undoLast() {
    var btn = $('btnUndo'), msg = $('undoMsg');
    btn.disabled = true; say(msg, 'Memeriksa…');
    api('POST', { action: 'undo_info' }).then(function (info) {
      if (!info.can) { say(msg, info.reason + ' (Terakhir: "' + info.message + '")', 'err'); return; }
      var d = new Date(info.date);
      var when = isNaN(d.getTime()) ? '' : '\nWaktu: ' + d.toLocaleString('id-ID');
      var warn = (photosDirty() || teksPending()) ? '\n\nPerubahan yang belum disimpan akan hilang.' : '';
      if (!confirm('Batalkan perubahan ini?\n\n' + info.message + when + warn)) { say(msg, ''); return; }
      say(msg, 'Membatalkan…');
      return api('POST', { action: 'undo', sha: info.sha }).then(function (j) {
        say(msg, 'Dibatalkan: ' + j.undone + '. Tekan lagi kalau mau mengembalikannya.', 'ok');
        return refreshAndWatch();
      });
    }).catch(function (e) { say(msg, e.message, 'err'); }).then(function () { btn.disabled = false; });
  }

  // ---------- upload (antrean) ----------
  function renderQueue() {
    var box = $('queue'); box.textContent = '';
    queue.forEach(function (q, i) {
      var row = document.createElement('div'); row.className = 'item';
      var img = document.createElement('img'); img.alt = ''; img.src = URL.createObjectURL(q.file);
      var mid = document.createElement('div');
      var name = document.createElement('div'); name.className = 'meta'; name.textContent = q.file.name + ' (' + Math.round(q.file.size / 1024) + ' KB)';
      var alt = document.createElement('input'); alt.type = 'text'; alt.maxLength = 80; alt.placeholder = 'Keterangan foto (opsional)'; alt.setAttribute('aria-label', 'Keterangan foto ' + (i + 1));
      alt.value = q.alt; alt.oninput = function () { q.alt = alt.value; };
      mid.appendChild(name); mid.appendChild(alt);
      var rm = document.createElement('button'); rm.type = 'button'; rm.className = 'ghost'; rm.textContent = 'Batal';
      rm.onclick = function () { queue.splice(i, 1); renderQueue(); };
      row.appendChild(img); row.appendChild(mid); row.appendChild(rm);
      box.appendChild(row);
    });
    $('btnUpload').disabled = queue.length === 0;
  }

  // ---------- foto: edit keterangan, urutan, hapus ----------
  function sig(arr) { return JSON.stringify(arr.map(function (x) { return [x.id, x.alt]; })); }
  function photosDirty() { return sig(photos) !== photosSig; }
  function updateFotoBtn() { $('btnSaveFoto').disabled = !photosDirty(); }

  function move(i, d) {
    var j = i + d;
    if (j < 0 || j >= photos.length) return;
    var t = photos[i]; photos[i] = photos[j]; photos[j] = t;
    renderPhotos();
  }

  function renderPhotos() {
    var box = $('list'); box.textContent = '';
    $('count').textContent = photos.length;
    photos.forEach(function (f, i) {
      var row = document.createElement('div'); row.className = 'item edit';
      var img = document.createElement('img'); img.alt = f.alt || 'foto'; img.src = '/' + f.src; img.loading = 'lazy';
      var mid = document.createElement('div');
      var alt = document.createElement('input'); alt.type = 'text'; alt.maxLength = 80; alt.value = f.alt || '';
      alt.placeholder = 'Keterangan foto'; alt.setAttribute('aria-label', 'Keterangan foto ' + (i + 1));
      alt.oninput = function () { f.alt = alt.value; updateFotoBtn(); };
      var id = document.createElement('div'); id.className = 'id'; id.textContent = f.id;
      mid.appendChild(alt); mid.appendChild(id);
      var acts = document.createElement('div'); acts.className = 'acts';
      var up = document.createElement('button'); up.type = 'button'; up.className = 'ghost'; up.textContent = '↑'; up.setAttribute('aria-label', 'Naikkan'); up.disabled = i === 0;
      up.onclick = function () { move(i, -1); };
      var dn = document.createElement('button'); dn.type = 'button'; dn.className = 'ghost'; dn.textContent = '↓'; dn.setAttribute('aria-label', 'Turunkan'); dn.disabled = i === photos.length - 1;
      dn.onclick = function () { move(i, 1); };
      var del = document.createElement('button'); del.type = 'button'; del.className = 'danger'; del.textContent = 'Hapus';
      del.onclick = function () {
        var warn = photosDirty() ? '\nPerubahan keterangan/urutan yang belum disimpan akan hilang.' : '';
        if (!confirm('Hapus foto ini dari galeri?' + warn)) return;
        del.disabled = true; say($('listMsg'), 'Menghapus…');
        api('POST', { action: 'delete', id: f.id }).then(function () {
          say($('listMsg'), 'Terhapus.', 'ok'); return refreshAndWatch();
        }).catch(function (e) { del.disabled = false; say($('listMsg'), e.message, 'err'); });
      };
      acts.appendChild(up); acts.appendChild(dn); acts.appendChild(del);
      row.appendChild(img); row.appendChild(mid); row.appendChild(acts);
      box.appendChild(row);
    });
    updateFotoBtn();
  }

  function saveFoto() {
    var btn = $('btnSaveFoto'); btn.disabled = true; say($('listMsg'), 'Menyimpan…');
    api('POST', { action: 'photos_save', foto: photos.map(function (x) { return { id: x.id, alt: x.alt }; }) })
      .then(function (j) {
        say($('listMsg'), j.changed === false ? 'Tidak ada perubahan.' : 'Tersimpan.', 'ok');
        return j.changed === false ? refresh() : refreshAndWatch();
      }).catch(function (e) { updateFotoBtn(); say($('listMsg'), e.message, 'err'); });
  }

  // ---------- teks situs ----------
  function teksPending() { return Object.keys(teksEdit).length; }
  function updateTeksBtn() {
    var n = teksPending();
    $('btnSaveTeks').disabled = n === 0;
    $('btnSaveTeks').textContent = n ? 'Simpan teks (' + n + ')' : 'Simpan teks';
  }

  function applyFilter() {
    var q = $('teksFilter').value.toLowerCase().trim();
    var pages = {};
    Array.prototype.forEach.call($('teksList').querySelectorAll('.tk'), function (el) {
      var show = !q || el.getAttribute('data-q').indexOf(q) !== -1;
      el.classList.toggle('hidden', !show);
      if (show) pages[el.getAttribute('data-page')] = true;
    });
    Array.prototype.forEach.call($('teksList').querySelectorAll('h3.pg'), function (h) {
      h.classList.toggle('hidden', !pages[h.getAttribute('data-page')]);
    });
  }

  function renderTeks() {
    var box = $('teksList'); box.textContent = '';
    if (!teks.length) {
      say($('teksMsg'), 'Belum ada teks yang ditandai. Jalankan pasang-fitur.sh di Termux (lihat panduan).', '');
      updateTeksBtn(); return;
    }
    say($('teksMsg'), '');
    var lastPage = null;
    teks.forEach(function (it) {
      if (it.page !== lastPage) {
        var h = document.createElement('h3'); h.className = 'pg'; h.setAttribute('data-page', it.page); h.textContent = it.page + '.html';
        box.appendChild(h); lastPage = it.page;
      }
      var wrap = document.createElement('div'); wrap.className = 'tk';
      wrap.setAttribute('data-page', it.page);
      wrap.setAttribute('data-q', (it.page + ' ' + it.id + ' ' + it.orig + ' ' + it.text).toLowerCase());
      var meta = document.createElement('div'); meta.className = 'meta';
      var lab = document.createElement('span'); lab.textContent = '<' + it.tag + '> · ' + it.id;
      var reset = document.createElement('button'); reset.type = 'button'; reset.className = 'ghost'; reset.textContent = 'Asli';
      meta.appendChild(lab); meta.appendChild(reset);
      var ta = document.createElement('textarea');
      ta.rows = Math.min(6, Math.max(2, Math.ceil(it.text.length / 40)));
      ta.maxLength = 2000; ta.value = it.text; ta.setAttribute('aria-label', 'Teks ' + it.id);
      function mark() { ta.classList.toggle('changed', ta.value !== it.text || it.text !== it.orig); }
      ta.oninput = function () {
        if (ta.value === it.text) delete teksEdit[it.id]; else teksEdit[it.id] = ta.value;
        mark(); updateTeksBtn();
      };
      reset.onclick = function () {
        ta.value = it.orig;
        if (it.orig === it.text) delete teksEdit[it.id]; else teksEdit[it.id] = it.orig;
        mark(); updateTeksBtn();
      };
      mark();
      wrap.appendChild(meta); wrap.appendChild(ta);
      box.appendChild(wrap);
    });
    updateTeksBtn(); applyFilter();
  }

  function saveTeks() {
    var changes = Object.keys(teksEdit).map(function (id) { return { id: id, text: teksEdit[id] }; });
    if (!changes.length) return;
    $('btnSaveTeks').disabled = true; say($('teksMsg'), 'Menyimpan…');
    api('POST', { action: 'teks_save', changes: changes }).then(function (j) {
      // renderTeks() mengosongkan pesan, jadi tulis pesan setelah data dimuat
      return (j.changed === false ? refresh() : refreshAndWatch()).then(function () {
        say($('teksMsg'), j.changed === false ? 'Tidak ada perubahan.' : 'Tersimpan.', 'ok');
      });
    }).catch(function (e) { updateTeksBtn(); say($('teksMsg'), e.message, 'err'); });
  }

  // ---------- muat data ----------
  function renderAll(m) {
    photos = ((m && m.foto) || []).map(function (x) { return { id: x.id, src: x.src, alt: x.alt || '', w: x.w, h: x.h }; });
    photosSig = sig(photos);
    teks = (m && m.teks && m.teks.items) || [];
    teksEdit = {};
    renderPhotos(); renderTeks();
  }

  function refresh() { return api('GET').then(renderAll); }

  function login() {
    var v = $('pw').value;
    if (!v) { say($('loginMsg'), 'Isi password dulu.', 'err'); return; }
    setPw(v); say($('loginMsg'), 'Memeriksa…');
    refresh().then(function () { $('pw').value = ''; say($('loginMsg'), ''); showPanel(true); })
      .catch(function (e) { setPw(''); say($('loginMsg'), e.message, 'err'); });
  }

  function uploadAll() {
    var btn = $('btnUpload'); btn.disabled = true;
    var total = queue.length, done = 0, failed = 0;
    var chain = Promise.resolve();
    queue.slice().forEach(function (q) {
      chain = chain.then(function () {
        say($('upMsg'), 'Mengunggah ' + (done + failed + 1) + ' dari ' + total + '…');
        return compress(q.file).then(function (c) {
          return toBase64(c.blob).then(function (b64) {
            return api('POST', { action: 'upload', data: b64, alt: q.alt || q.file.name.replace(/\.[^.]+$/, ''), w: c.w, h: c.h });
          });
        }).then(function () { done++; queue.splice(queue.indexOf(q), 1); })
          .catch(function (e) { failed++; say($('upMsg'), 'Gagal: ' + q.file.name + ' — ' + e.message, 'err'); if (e.status === 401) throw e; });
      });
    });
    chain.then(function () {
      renderQueue();
      if (done) say($('upMsg'), done + ' foto berhasil diunggah' + (failed ? ', ' + failed + ' gagal' : '') + '.', failed ? 'err' : 'ok');
      return done ? refreshAndWatch() : refresh();
    }).catch(function (e) { if (e.status === 401) { setPw(''); showPanel(false); } renderQueue(); });
  }

  $('btnLogin').onclick = login;
  $('pw').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
  $('btnLogout').onclick = function () { setPw(''); queue = []; teksEdit = {}; stopWatch(); say($('undoMsg'), ''); renderQueue(); showPanel(false); };
  $('btnUpload').onclick = uploadAll;
  $('btnSaveFoto').onclick = saveFoto;
  $('btnSaveTeks').onclick = saveTeks;
  $('btnUndo').onclick = undoLast;
  $('teksFilter').addEventListener('input', applyFilter);
  $('tabFoto').onclick = function () { showTab('foto'); };
  $('tabTeks').onclick = function () { showTab('teks'); };
  $('files').onchange = function (e) {
    Array.prototype.forEach.call(e.target.files, function (f) {
      if (/^image\//.test(f.type)) queue.push({ file: f, alt: '' });
    });
    e.target.value = ''; renderQueue();
  };

  if (pw()) { refresh().then(function () { showPanel(true); }).catch(function () { setPw(''); }); }
})();
