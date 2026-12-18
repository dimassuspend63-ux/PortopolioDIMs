(function () {
  'use strict';
  var API = '/api/upload';
  var $ = function (id) { return document.getElementById(id); };
  var queue = [];      // {file, alt}
  var photos = [];     // salinan kerja: {id, src, alt, w, h}
  var photosSig = '';  // tanda urutan+keterangan awal
  var teks = [];       // {id, page, tag, orig, text}
  var teksEdit = {};   // id -> teks baru yang belum disimpan
  var links = [], linkEdit = {}, seo = null, seoNo = 0, seoSaving = false;
  var projects = [], projId = '', projDirty = false, projOrderDirty = false;
  var devlog = [], devId = '', devDirty = false;
  var maint = { aktif: false, pesan: '', kembali: '' };
  var videos = [], videoId = '', videoDirty = false, videoOrderDirty = false;
  var videoResolveNo = 0, videoResolveTimer = null;
  var cloud = { cloud_name: 'klrug6s4', upload_preset: 'Dmsdev_video', folder: 'dmsdev-video' };
  var statusData = { admin: { online: false }, owner: { online: false, updatedAt: '' } };
  var statsData = { pages: {}, projects: {}, updatedAt: '' };
  var heartbeatTimer = null;
  var HEARTBEAT_INTERVAL = 45000;
  var OWNER_TTL = 120000;

  var PW_KEY = /^\/pemilik/.test(location.pathname) ? 'own' : 'adm';
  function pw() { try { return sessionStorage.getItem(PW_KEY) || ''; } catch (e) { return ''; } }
  function setPw(v) { try { if (v) sessionStorage.setItem(PW_KEY, v); else sessionStorage.removeItem(PW_KEY); } catch (e) {} }

  var sfxKind = '', sfxAt = 0;
  function say(el, text, kind) {
    el.textContent = text || '';
    el.className = 'msg' + (kind ? ' ' + kind : '');
    if ((kind === 'ok' || kind === 'err') && typeof window.playSfx === 'function') {
      var now = Date.now();
      if (sfxKind !== kind || now - sfxAt > 250) {
        sfxKind = kind; sfxAt = now;
        window.playSfx(kind === 'ok' ? 'success' : 'error');
      }
    }
  }

  function api(method, body, extra) {
    var hd = { 'X-Admin-Password': pw(), 'Content-Type': 'application/json' };
    if (extra) for (var k in extra) hd[k] = extra[k];
    return fetch(API, {
      method: method,
      headers: hd,
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) {
          var m = typeof j.error === 'string' ? j.error : '';
          var err = new Error(m || ('Gagal (' + r.status + ')')); err.status = r.status;
          err.retry = parseInt(r.headers.get('retry-after'), 10) || 60;
          throw err;
        }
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
    document.body.classList.toggle('in-panel', on);
  }

  function showTab(name) {
    ['Foto', 'Teks', 'Link', 'Seo', 'Proyek', 'Video', 'Devlog', 'Maint', 'Panduan', 'Downloader'].forEach(function (n) {
      $('view' + n).classList.toggle('hidden', n.toLowerCase() !== name);
      $('tab' + n).classList.toggle('on', n.toLowerCase() === name);
    });
    if (name === 'seo' && !seo) loadSeo();
    if (name === 'seo') setPreview(seoPath()); else if (PREV[name]) setPreview(PREV[name]);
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

  function setDock(on) { $('prevFrame').classList.toggle('hidden', !on); document.body.classList.toggle('dock-open', on); $('btnPrev').textContent = on ? '▼ Tutup' : '▲ Buka'; if (on) reloadPreview(); }
  function reloadPreview() {
    var f = $('prevFrame'), u = $('prevPage').value;
    if (f.classList.contains('hidden')) return;
    u += (u.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now();
    f.src = u; $('prevTab').href = u;
  }
  // halaman yang sesuai dengan menu aktif; tetap bisa diganti manual
  function setPreview(path) { $('prevPage').value = path; $('prevTab').href = path; reloadPreview(); }
  var PREV = { foto: '/galeri', teks: '/', link: '/', proyek: '/proyek', video: '/galeri', devlog: '/devlog', maint: '/?cek-maintenance=1' };
  function seoPath() { var v = $('seoPage').value; return v === 'index' ? '/' : '/' + v; }

  function stopWatch() { watchNo++; clearTimeout(watchTimer); say($('deployMsg'), ''); }

  // m = data repo terbaru dari API; "live" bila situs publik sudah sama
  function watchDeploy(m) {
    stopWatch();
    var no = watchNo, start = Date.now(), el = $('deployMsg');
    var want = canon([m.foto || [], (m.teks && m.teks.items) || [], (m.link && m.link.items) || [], m.meta || {}, (m.proyek && m.proyek.items) || [], m.devlog || [], m.maintenance || {}, (m.video && m.video.items) || [], m.cloud || {}, m.status || {}, m.stats || {}]);
    say(el, '⏳ Sedang deploy…');
    function check() {
      var reads = ['galeri', 'teks', 'link', 'meta', 'proyek', 'video', 'cloudinary', 'status', 'stats'].map(function (n) { return publicJson('/data/' + n + '.json').catch(function(){ return {}; }); });
      reads.push(publicJson('/data/devlog.json').catch(function () { return []; }));
      reads.push(publicJson('/data/maintenance.json').catch(function () { return {}; }));
      Promise.all(reads).then(function (r) {
        var stPub = r[7] && r[7].admin ? { admin: r[7].admin, owner: { online: !!(m.status && m.status.owner && m.status.owner.online), updatedAt: (m.status && m.status.owner && m.status.owner.updatedAt) || '' } } : (r[7] || {});
        return canon([r[0].foto || [], r[1].items || [], r[2].items || [], r[3] || {}, r[4].items || [], Array.isArray(r[9]) ? r[9] : [], r[10] && typeof r[10] === 'object' ? r[10] : {}, r[5].items || [], r[6] || {}, stPub || {}, r[8] || {}]) === want;
      }).catch(function () { return false; }).then(function (live) {
        if (no !== watchNo) return;
        if (live) { say(el, 'Sudah live ✅', 'ok'); reloadPreview(); return; }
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
      var warn = (photosDirty() || teksPending() || linkPending() || Object.keys(seoChanges()).length || projDirty || projOrderDirty || devDirty || maintDirty()) ? '\n\nPerubahan yang belum disimpan akan hilang.' : '';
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

  // ---------- link ----------
  function linkPending() { return Object.keys(linkEdit).length; }
  function updateLinkBtn() {
    var n = linkPending();
    $('btnSaveLink').disabled = n === 0;
    $('btnSaveLink').textContent = n ? 'Simpan link (' + n + ')' : 'Simpan link';
  }
  function filterLinks() {
    var q = $('linkFilter').value.toLowerCase().trim();
    Array.prototype.forEach.call($('linkList').children, function (el) {
      el.classList.toggle('hidden', !!q && el.getAttribute('data-q').indexOf(q) === -1);
    });
  }
  function renderLinks() {
    var box = $('linkList'); box.textContent = '';
    links.forEach(function (it) {
      var wrap = document.createElement('div'); wrap.className = 'tk';
      wrap.setAttribute('data-q', (it.page + ' ' + it.label + ' ' + it.url).toLowerCase());
      var meta = document.createElement('div'); meta.className = 'meta';
      var lab = document.createElement('span'); lab.textContent = it.page + '.html · ' + (it.label || it.id);
      var reset = document.createElement('button'); reset.type = 'button'; reset.className = 'ghost'; reset.textContent = 'Asli';
      meta.appendChild(lab); meta.appendChild(reset);
      var inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 500; inp.value = it.url; inp.setAttribute('aria-label', 'Link ' + it.id);
      function mark() { if (inp.value === it.url) delete linkEdit[it.id]; else linkEdit[it.id] = inp.value; updateLinkBtn(); }
      inp.oninput = mark;
      reset.onclick = function () { inp.value = it.orig; mark(); };
      wrap.appendChild(meta); wrap.appendChild(inp); box.appendChild(wrap);
    });
    updateLinkBtn(); filterLinks();
  }
  function saveLinks() {
    var changes = Object.keys(linkEdit).map(function (id) { return { id: id, url: linkEdit[id] }; });
    if (!changes.length) return;
    $('btnSaveLink').disabled = true; say($('linkMsg'), 'Menyimpan…');
    api('POST', { action: 'link_save', changes: changes }).then(function (j) {
      return (j.changed === false ? refresh() : refreshAndWatch()).then(function () {
        say($('linkMsg'), j.changed === false ? 'Tidak ada perubahan.' : 'Tersimpan.', 'ok');
      });
    }).catch(function (e) { updateLinkBtn(); say($('linkMsg'), e.message, 'err'); });
  }

  // ---------- judul & SEO ----------
  var SEO = { title: 'seoTitle', description: 'seoDesc', og_title: 'seoOgTitle', og_description: 'seoOgDesc' };
  function seoChanges() {
    var out = {};
    if (seo) Object.keys(SEO).forEach(function (k) { var v = $(SEO[k]).value; if (seo[k] !== null && v !== seo[k]) out[k] = v; });
    return out;
  }
  function updateSeoBtn() {
    Object.keys(SEO).forEach(function (k) { var el = $(SEO[k]); $(SEO[k] + 'N').textContent = el.value.length + '/' + el.maxLength; });
    $('btnSaveSeo').disabled = !Object.keys(seoChanges()).length;
  }
  function loadSeo() {
    var page = $('seoPage').value, no = ++seoNo;
    seo = null;
    Object.keys(SEO).forEach(function (k) { var el = $(SEO[k]); el.value = ''; el.disabled = true; });
    updateSeoBtn(); say($('seoMsg'), 'Memuat…');
    return api('POST', { action: 'meta_get', page: page }).then(function (j) {
      if (no !== seoNo) return;
      seo = j.meta;
      Object.keys(SEO).forEach(function (k) { var el = $(SEO[k]); el.value = seo[k] || ''; el.disabled = seo[k] === null; el.placeholder = seo[k] === null ? 'Tag belum ada' : ''; });
      updateSeoBtn(); say($('seoMsg'), '');
    }).catch(function (e) { if (no === seoNo) say($('seoMsg'), e.message, 'err'); });
  }
  function saveSeo() {
    var fields = seoChanges();
    if (!Object.keys(fields).length) return;
    $('btnSaveSeo').disabled = true; seoSaving = true; say($('seoMsg'), 'Menyimpan…');
    api('POST', { action: 'meta_save', page: $('seoPage').value, fields: fields }).then(function (j) {
      return (j.changed === false ? refresh() : refreshAndWatch()).then(function () { seoSaving = false; return loadSeo(); }).then(function () {
        say($('seoMsg'), j.changed === false ? 'Tidak ada perubahan.' : 'Tersimpan.', 'ok');
      });
    }).catch(function (e) { seoSaving = false; updateSeoBtn(); say($('seoMsg'), e.message, 'err'); });
  }

  // ---------- proyek ----------
  var PF = ['judul', 'desk', 'kategori', 'cat', 'link', 'link_label', 'link2', 'link2_label', 'kode', 'alt', 'masalah', 'proses', 'alat', 'hasil'];
  function pEl(k) { return $('p_' + k); }
  function orderBtn() { $('btnSaveOrder').disabled = !projOrderDirty; }
  function closeForm() { $('projForm').classList.add('hidden'); projDirty = false; }
  function openForm(p) {
    if (projDirty && !confirm('Buang isian yang belum disimpan?')) return;
    projId = p ? p.id : '';
    $('projFormTitle').textContent = p ? 'Edit: ' + p.judul : 'Proyek baru';
    PF.forEach(function (k) { pEl(k).value = (p && p[k]) || (k === 'kategori' ? 'web' : ''); });
    pEl('tags').value = ((p && p.tags) || []).join(', ');
    pEl('img').value = '';
    $('projForm').classList.remove('hidden'); projDirty = false; say($('projMsg'), '');
    $('projForm').scrollIntoView();
  }
  function renderProjects() {
    var box = $('projList'); box.textContent = '';
    projects.forEach(function (p, i) {
      var row = document.createElement('div'); row.className = 'item edit';
      var img = document.createElement('img'); img.alt = ''; if (p.gambar) img.src = '/' + p.gambar;
      var mid = document.createElement('div'); mid.textContent = p.judul;
      var cat = document.createElement('div'); cat.className = 'id'; cat.textContent = p.cat; mid.appendChild(cat);
      var acts = document.createElement('div'); acts.className = 'acts';
      function btn(text, cls, label, fn) {
        var b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.setAttribute('aria-label', label); b.onclick = fn; acts.appendChild(b); return b;
      }
      function mv(d) { var t = projects[i]; projects[i] = projects[i + d]; projects[i + d] = t; projOrderDirty = true; renderProjects(); }
      btn('↑', 'ghost', 'Naikkan', function () { mv(-1); }).disabled = i === 0;
      btn('↓', 'ghost', 'Turunkan', function () { mv(1); }).disabled = i === projects.length - 1;
      btn('Edit', 'ghost', 'Edit', function () { openForm(p); });
      btn('Hapus', 'danger', 'Hapus', function () {
        if (!confirm('Hapus proyek "' + p.judul + '"?' + (projDirty || projOrderDirty ? '\nPerubahan yang belum disimpan akan hilang.' : ''))) return;
        projPost({ action: 'proyek_delete', id: p.id }, 'Terhapus.');
      });
      row.appendChild(img); row.appendChild(mid); row.appendChild(acts); box.appendChild(row);
    });
    orderBtn();
  }
  function projPost(body, done) {
    say($('projListMsg'), 'Menyimpan…'); say($('projMsg'), ''); $('btnSaveProj').disabled = true;
    return api('POST', body).then(function (j) {
      if (j.changed !== false) projDirty = false;
      return (j.changed === false ? refresh() : refreshAndWatch()).then(function () {
        say($('projListMsg'), j.changed === false ? 'Tidak ada perubahan.' : done, 'ok');
      });
    }).catch(function (e) { say($('projListMsg'), ''); say($('projMsg'), e.message, 'err'); if ($('projForm').classList.contains('hidden')) say($('projListMsg'), e.message, 'err'); })
      .then(function () { $('btnSaveProj').disabled = false; });
  }
  function saveProj() {
    var item = { id: projId };
    PF.forEach(function (k) { item[k] = pEl(k).value; });
    item.tags = pEl('tags').value.split(',');
    var file = pEl('img').files[0];
    $('btnSaveProj').disabled = true;
    var prep = !file ? Promise.resolve({}) : compress(file).then(function (c) {
      return toBase64(c.blob).then(function (b64) { return { image: b64, w: c.w, h: c.h }; });
    });
    prep.then(function (extra) {
      extra.action = 'proyek_save'; extra.item = item;
      return projPost(extra, 'Tersimpan.');
    }).catch(function () { $('btnSaveProj').disabled = false; say($('projMsg'), 'Gagal membaca gambar.', 'err'); });
  }

  // ---------- devlog ----------
  var DF = ['tanggal', 'tag', 'judul', 'isi'];
  function dEl(k) { return $('d_' + k); }
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function closeDevForm() { $('devForm').classList.add('hidden'); devDirty = false; }
  function openDevForm(e) {
    if (devDirty && !confirm('Buang isian yang belum disimpan?')) return;
    devId = e ? e._id : '';
    $('devFormTitle').textContent = e ? 'Edit: ' + (e.judul || '') : 'Entri baru';
    DF.forEach(function (k) { dEl(k).value = (e && e[k]) || (k === 'tanggal' ? todayStr() : k === 'tag' ? 'UPDATE' : ''); });
    $('devForm').classList.remove('hidden'); devDirty = false; say($('devMsg'), '');
    $('devForm').scrollIntoView();
  }
  function renderDevlog() {
    var box = $('devList'); box.textContent = '';
    var rows = devlog.slice().sort(function (a, b) { return String(b.tanggal || '').localeCompare(String(a.tanggal || '')); });
    say($('devListMsg'), rows.length ? '' : 'Belum ada entri manual.', '');
    rows.forEach(function (e) {
      var row = document.createElement('div'); row.className = 'item';
      var mid = document.createElement('div');
      var ttl = document.createElement('div'); ttl.className = 'ttl'; ttl.textContent = e.judul || '(tanpa judul)';
      var meta = document.createElement('div'); meta.className = 'id'; meta.textContent = (e.tanggal || '') + ' · ' + (e.tag || '');
      mid.appendChild(ttl); mid.appendChild(meta);
      var acts = document.createElement('div'); acts.className = 'acts';
      var ed = document.createElement('button'); ed.type = 'button'; ed.className = 'ghost'; ed.textContent = 'Edit'; ed.onclick = function () { openDevForm(e); };
      var del = document.createElement('button'); del.type = 'button'; del.className = 'danger'; del.textContent = 'Hapus';
      del.onclick = function () {
        if (!confirm('Hapus entri "' + (e.judul || '') + '"?' + (devDirty ? '\nPerubahan yang belum disimpan akan hilang.' : ''))) return;
        devPost({ action: 'devlog_delete', id: e._id }, 'Terhapus.');
      };
      acts.appendChild(ed); acts.appendChild(del);
      row.appendChild(mid); row.appendChild(acts); box.appendChild(row);
    });
  }
  function devPost(body, done) {
    say($('devListMsg'), 'Menyimpan…'); say($('devMsg'), ''); $('btnSaveDev').disabled = true;
    return api('POST', body).then(function (j) {
      if (j.changed !== false) devDirty = false;
      return (j.changed === false ? refresh() : refreshAndWatch()).then(function () {
        say($('devListMsg'), j.changed === false ? 'Tidak ada perubahan.' : done, 'ok');
      });
    }).catch(function (e) { say($('devListMsg'), ''); say($('devMsg'), e.message, 'err'); if ($('devForm').classList.contains('hidden')) say($('devListMsg'), e.message, 'err'); })
      .then(function () { $('btnSaveDev').disabled = false; });
  }
  function saveDev() {
    var item = { id: devId };
    DF.forEach(function (k) { item[k] = dEl(k).value; });
    devPost({ action: 'devlog_save', item: item }, 'Tersimpan.');
  }

  // ---------- maintenance ----------
  function maintNorm(m) { return JSON.stringify([!!(m && m.aktif), (m && m.pesan) || '', (m && m.kembali) || '']); }
  function maintVals() { return { aktif: $('m_aktif').checked, pesan: $('m_pesan').value, kembali: $('m_kembali').value }; }
  function maintDirty() { return maintNorm(maintVals()) !== maintNorm(maint); }
  function updateMaintBtn() { $('btnSaveMaint').disabled = !maintDirty(); }
  function renderMaint() {
    $('m_aktif').checked = !!maint.aktif; $('m_pesan').value = maint.pesan || ''; $('m_kembali').value = maint.kembali || '';
    $('tabMaint').textContent = maint.aktif ? '🔧 Maintenance: ON' : 'Maintenance';
    updateMaintBtn();
  }
  function saveMaint() {
    var v = maintVals();
    if (v.aktif && !maint.aktif && !confirm('Aktifkan maintenance? Pengunjung tidak akan bisa membuka situs sampai dimatikan.')) return;
    $('btnSaveMaint').disabled = true; say($('maintMsg'), 'Menyimpan…');
    api('POST', { action: 'maint_save', aktif: v.aktif, pesan: v.pesan, kembali: v.kembali }).then(function (j) {
      return (j.changed === false ? refresh() : refreshAndWatch()).then(function () {
        say($('maintMsg'), j.changed === false ? 'Tidak ada perubahan.' : 'Tersimpan. Maintenance ' + (v.aktif ? 'AKTIF.' : 'nonaktif.'), 'ok');
      });
    }).catch(function (e) { updateMaintBtn(); say($('maintMsg'), e.message, 'err'); });
  }

  // ---------- peran ----------
  var OWNER_PAGE = /^\/pemilik(\.html)?\/?$/.test(location.pathname);
  var full = false;
  function applyRole(m) {
    if (OWNER_PAGE && m.peran !== 'pemilik') { var e = new Error('Password ini bukan password pemilik.'); e.status = 403; throw e; }
    var was = full;
    full = OWNER_PAGE && m.peran === 'pemilik';
    document.body.classList.toggle('biasa', !full);
    ['p_link', 'p_link2', 'p_kode'].forEach(function (id) { $(id).readOnly = !full; $(id).placeholder = full ? '' : 'Hanya pemilik'; });
    $('roleNote').textContent = full && !m.owner_siap ? '⚠️ OWNER_PASSWORD belum dipasang di Vercel: password admin masih berakses penuh.' : '';
    if (was && !full) showTab('foto');
    startHeartbeat();
  }

  function startHeartbeat() {
    if (heartbeatTimer) return;
    sendHeartbeat();
    heartbeatTimer = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL);
  }

  function stopHeartbeat() {
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
  }

  function sendHeartbeat() {
    api('POST', { action: 'status_heartbeat' }).catch(function () {});
  }



  // ---------- live preview form ----------
  function renderProjectPreview() {
    var box = $('p_preview'); if (!box) return;
    var judul = $('p_judul').value || 'Judul proyek';
    var desk = $('p_desk').value || 'Deskripsi proyek akan tampil di sini.';
    var cat = $('p_cat').value || 'WEB DEV';
    var img = '';
    var file = $('p_img') && $('p_img').files[0];
    if (file) img = '<img src="' + escAttr(URL.createObjectURL(file)) + '" alt="' + escAttr($('p_alt').value || judul) + '" loading="lazy">';
    var tags = $('p_tags').value.split(',').map(function(x){ return x.trim(); }).filter(Boolean);
    box.innerHTML = '<div class="preview-card">' + img + '<div class="body"><span class="tag">' + esc(cat) + '</span><h4>' + esc(judul) + '</h4><p>' + esc(desk) + '</p>' + (tags.length ? '<p>' + esc(tags.join(' • ')) + '</p>' : '') + '</div></div>';
  }
  function renderTeksPreview(ta) {
    var box = $('teks_preview'); if (!box) return;
    var meta = ta.parentNode.querySelector('.meta');
    var id = meta ? meta.textContent.trim() : 'teks';
    box.innerHTML = '<div class="preview-card"><div class="body"><span class="tag">' + esc(id.slice(0,60)) + '</span><h4 style="margin-top:10px;font-weight:500">' + esc(ta.value || '(teks kosong)') + '</h4></div></div>';
  }

  // ---------- video ----------
  function closeVideoForm() { var f=$('videoForm'); if(f) f.classList.add('hidden'); videoDirty = false; }
  function videoOrderBtn() { var b=$('btnSaveVideoOrder'); if(b) b.disabled = !videoOrderDirty; }
  function syncVideoMode() {
    var t = $('v_tipe').value;
    $('v_urlWrap').classList.toggle('hidden', t !== 'embed');
    $('v_fileWrap').classList.toggle('hidden', t !== 'file');
  }
  function isTiktokUrl(url) { return /^https?:\/\/(?:[a-z0-9-]+\.)*tiktok\.com\//i.test(String(url || '')); }
  function hasTiktokId(url) { return /\/video\/\d{6,}/.test(String(url || '')); }
  function applyResolvedVideo(j, quiet) {
    if (!j || !j.url) return;
    $('v_url').value = j.url;
    if (!$('v_judul').value.trim() && j.judul) $('v_judul').value = j.judul;
    if (!$('v_deskripsi').value.trim() && j.deskripsi) $('v_deskripsi').value = j.deskripsi;
    if (!$('v_thumb').value.trim() && j.thumb) $('v_thumb').value = j.thumb;
    if (!$('v_kategori').value.trim()) $('v_kategori').value = 'TikTok';
    if (j.fallback) $('v_fallback').checked = true;
    videoDirty = true;
    syncVideoMode(); renderVideoPreview();
    say($('v_resolveMsg'), quiet ? 'Data TikTok sudah diambil otomatis.' : 'Link pendek diubah ke video penuh (ID ' + (j.videoId || '?') + ').', 'ok');
  }
  function resolveTiktok(showMsg) {
    var no = ++videoResolveNo;
    var url = $('v_url').value.trim();
    if (!isTiktokUrl(url)) return Promise.resolve(null);
    if (hasTiktokId(url)) { say($('v_resolveMsg'), 'Link TikTok sudah memakai ID video.', 'ok'); return Promise.resolve(null); }
    if (showMsg) say($('v_resolveMsg'), 'Mengambil data dari TikTok...');
    return api('POST', { action: 'resolve_video', url: url }).then(function (j) {
      if (no !== videoResolveNo || $('v_url').value.trim() !== url) return null;
      applyResolvedVideo(j, !showMsg);
      return j;
    }).catch(function (e) {
      if (no === videoResolveNo) say($('v_resolveMsg'), e.message || 'Gagal mengambil data TikTok.', 'err');
      return null;
    });
  }
  function detectEmbed(url) {
    url = String(url || '').trim();
    var m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    if (m) return { embedUrl: 'https://www.youtube.com/embed/' + m[1], thumb: 'https://i.ytimg.com/vi/' + m[1] + '/hqdefault.jpg', kategori: 'youtube' };
    if (/tiktok\.com\//i.test(url)) {
      var tm = url.match(/\/video\/(\d{6,})/);
      return { embedUrl: tm ? 'https://www.tiktok.com/embed/v3/' + tm[1] : '', thumb: '', kategori: 'tiktok' };
    }
    m = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([A-Za-z0-9_-]+)/);
    if (!m && /drive\.google\.com/i.test(url)) m = url.match(/[?&]id=([A-Za-z0-9_-]+)/);
    if (m) return { embedUrl: 'https://drive.google.com/file/d/' + m[1] + '/preview', thumb: '', kategori: 'gdrive' };
    if (/\.(mp4|webm)(?:$|[?#])/i.test(url) || /res\.cloudinary\.com\//i.test(url)) return { embedUrl: '', thumb: '', kategori: /\.webm/i.test(url) ? 'webm' : 'mp4' };
    return { embedUrl: '', thumb: '', kategori: 'lainnya' };
  }
  function renderVideoPreview() {
    var box = $('v_preview'); if (!box) return;
    var judul = $('v_judul').value || 'Judul video';
    var desk = $('v_deskripsi').value || 'Deskripsi video akan tampil di sini.';
    var tipe = $('v_tipe').value;
    var url = $('v_url').value.trim();
    var det = detectEmbed(url);
    var thumb = $('v_thumb') ? $('v_thumb').value.trim() : '';
    var fb = $('v_fallback') && $('v_fallback').checked;
    var media = '';
    if (tipe === 'file' && url) media = '<video controls playsinline preload="metadata" src="' + escAttr(url) + '"></video>';
    else if (det.kategori === 'tiktok' && fb && url) media = '<div class="body"><p style="color:var(--mut)">Kartu fallback aktif: embed TikTok tidak dipakai.</p><a href="' + escAttr(url) + '" target="_blank" rel="noopener noreferrer">Buka di TikTok ↗</a></div>';
    else if (det.kategori === 'tiktok' && thumb) media = '<div class="body"><img src="' + escAttr(thumb) + '" alt="Thumbnail video" loading="lazy" style="width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:12px;display:block"><p style="color:var(--mut);margin-top:8px">' + (det.embedUrl ? 'Pratinjau thumbnail TikTok.' : 'Tekan “Ambil data TikTok” untuk mengubah link pendek.') + '</p></div>';
    else if (det.embedUrl) media = '<iframe src="' + escAttr(det.embedUrl) + '" loading="lazy" allowfullscreen title="Preview video"></iframe>';
    else if (url) media = '<div class="body"><p style="color:var(--mut)">' + (det.kategori === 'tiktok' ? 'Link TikTok pendek terdeteksi. Tekan “Ambil data TikTok”.' : 'URL terdeteksi: ' + esc(url)) + '</p></div>';
    else media = '<div class="body"><p style="color:var(--mut)">Masukkan URL atau upload file untuk melihat preview.</p></div>';
    box.innerHTML = '<div class="preview-card">' + media + '<div class="body"><span class="tag">' + esc(($('v_kategori').value || det.kategori || 'VIDEO').toUpperCase()) + '</span><h4>' + esc(judul) + '</h4><p>' + esc(desk) + '</p></div></div>';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function escAttr(s) { return esc(s).replace(/'/g,'&#39;'); }
  function openVideoForm(v) {
    if (videoDirty && !confirm('Buang isian video yang belum disimpan?')) return;
    videoId = v ? v.id : '';
    $('videoFormTitle').textContent = v ? 'Edit: ' + (v.judul || 'Video') : 'Video baru';
    $('v_judul').value = (v && v.judul) || '';
    $('v_deskripsi').value = (v && v.deskripsi) || '';
    $('v_kategori').value = (v && v.kategori) || '';
    $('v_tipe').value = (v && v.tipe) || 'embed';
    $('v_url').value = (v && v.url) || '';
    $('v_thumb').value = (v && v.thumb) || '';
    $('v_fallback').checked = !!(v && v.fallback);
    $('v_file').value = '';
    $('v_progress').style.width = '0%';
    videoResolveNo++; clearTimeout(videoResolveTimer);
    say($('v_cloudMsg'), ''); say($('videoMsg'), ''); say($('v_resolveMsg'), '');
    syncVideoMode(); renderVideoPreview();
    $('videoForm').classList.remove('hidden'); videoDirty = false;
    $('videoForm').scrollIntoView();
  }
  function renderVideos() {
    var box = $('videoList'); if (!box) return; box.textContent = '';
    videos.forEach(function (v, i) {
      var row = document.createElement('div'); row.className = 'item edit';
      var thumb = document.createElement('img'); thumb.alt = ''; thumb.src = v.thumb || '/favicon.svg'; thumb.loading = 'lazy';
      var mid = document.createElement('div'); mid.innerHTML = '<div style="font-weight:600">' + esc(v.judul || '(tanpa judul)') + '</div><div class="id">' + esc(v.kategori || v.tipe || '') + ' · ' + esc(v.tipe || '') + '</div>';
      var acts = document.createElement('div'); acts.className = 'acts';
      function btn(text, cls, label, fn, dis) { var b=document.createElement('button'); b.type='button'; b.className=cls; b.textContent=text; b.setAttribute('aria-label',label); b.disabled=!!dis; b.onclick=fn; acts.appendChild(b); return b; }
      function mv(d) { var t=videos[i]; videos[i]=videos[i+d]; videos[i+d]=t; videoOrderDirty=true; renderVideos(); }
      btn('↑','ghost','Naikkan', function(){ mv(-1); }, i===0);
      btn('↓','ghost','Turunkan', function(){ mv(1); }, i===videos.length-1);
      btn('Edit','ghost','Edit', function(){ openVideoForm(v); });
      var del = btn('Hapus','danger','Hapus', function(){
        if (!confirm('Hapus video "' + (v.judul||'') + '"?')) return;
        say($('videoListMsg'),'Menghapus...');
        api('POST',{action:'video_delete', id:v.id}).then(function(){ say($('videoListMsg'),'Terhapus.','ok'); return refreshAndWatch(); })
          .catch(function(e){ say($('videoListMsg'), e.message, 'err'); });
      });
      row.appendChild(thumb); row.appendChild(mid); row.appendChild(acts); box.appendChild(row);
    });
    videoOrderBtn();
  }
  function saveVideo() {
    var item = {
      id: videoId,
      judul: $('v_judul').value,
      deskripsi: $('v_deskripsi').value,
      kategori: $('v_kategori').value,
      tipe: $('v_tipe').value,
      url: $('v_url').value,
      thumb: $('v_thumb').value.trim(),
      fallback: $('v_fallback').checked
    };
    if (!item.url.trim()) { say($('videoMsg'),'URL video wajib diisi. Upload file dulu jika mode file.','err'); return; }
    var perluResolve = item.tipe !== 'file' && isTiktokUrl(item.url) && !hasTiktokId(item.url);
    var siap = perluResolve ? resolveTiktok(false) : Promise.resolve(null);
    siap.then(function () {
      item.url = $('v_url').value.trim();
      item.judul = $('v_judul').value;
      item.deskripsi = $('v_deskripsi').value;
      item.thumb = $('v_thumb').value.trim();
      item.fallback = $('v_fallback').checked;
      if (!item.judul.trim()) { say($('videoMsg'),'Judul wajib diisi.','err'); return null; }
      $('btnSaveVideo').disabled = true; say($('videoMsg'),'Menyimpan...');
      return api('POST', { action: 'video_save', item: item }).then(function (j) {
        return (j.changed === false ? refresh() : refreshAndWatch()).then(function(){ say($('videoMsg'), j.changed===false?'Tidak ada perubahan.':'Tersimpan.','ok'); if (j.changed !== false) closeVideoForm(); });
      });
    }).catch(function(e){ say($('videoMsg'), e.message, 'err'); }).then(function(){ $('btnSaveVideo').disabled = false; });
  }
  function saveVideoOrder() {
    $('btnSaveVideoOrder').disabled = true; say($('videoListMsg'),'Menyimpan urutan...');
    api('POST', { action:'video_order', ids: videos.map(function(v){ return v.id; }) }).then(function(j){
      return (j.changed===false?refresh():refreshAndWatch()).then(function(){ say($('videoListMsg'), j.changed===false?'Tidak ada perubahan.':'Urutan tersimpan.','ok'); videoOrderDirty=false; videoOrderBtn(); });
    }).catch(function(e){ say($('videoListMsg'), e.message,'err'); videoOrderBtn(); });
  }
  function uploadCloudVideo() {
    var file = $('v_file').files[0];
    if (!file) { say($('v_cloudMsg'),'Pilih file .mp4/.webm dulu.','err'); return; }
    if (!/video\/mp4|video\/webm/.test(file.type) && !/\.(mp4|webm)$/i.test(file.name)) { say($('v_cloudMsg'),'Format harus .mp4 atau .webm.','err'); return; }
    var c = cloud || {};
    if (!c.cloud_name || !c.upload_preset) { say($('v_cloudMsg'),'Cloudinary belum dikonfigurasi pemilik.','err'); return; }
    var url = 'https://api.cloudinary.com/v1_1/' + encodeURIComponent(c.cloud_name) + '/video/upload';
    var fd = new FormData();
    fd.append('file', file);
    fd.append('upload_preset', c.upload_preset);
    if (c.folder) fd.append('folder', c.folder);
    var xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.upload.onprogress = function (e) { if (e.lengthComputable) $('v_progress').style.width = Math.round((e.loaded/e.total)*100) + '%'; };
    $('btnUploadCloud').disabled = true; say($('v_cloudMsg'),'Mengunggah ke Cloudinary...');
    xhr.onload = function () {
      $('btnUploadCloud').disabled = false;
      var j = {};
      try { j = JSON.parse(xhr.responseText || '{}'); } catch(e) {}
      if (xhr.status >= 200 && xhr.status < 300 && j.secure_url) {
        $('v_url').value = j.secure_url;
        $('v_tipe').value = 'file';
        if (!$('v_kategori').value) $('v_kategori').value = /\.webm/i.test(j.secure_url) ? 'webm' : 'mp4';
        syncVideoMode(); renderVideoPreview(); videoDirty = true;
        say($('v_cloudMsg'),'Upload selesai. URL file sudah diisi.','ok');
      } else {
        say($('v_cloudMsg'), (j.error && j.error.message) || 'Upload Cloudinary gagal.', 'err');
      }
    };
    xhr.onerror = function () { $('btnUploadCloud').disabled = false; say($('v_cloudMsg'),'Gagal terhubung ke Cloudinary.','err'); };
    xhr.send(fd);
  }

  // ---------- cloudinary ----------
  function renderCloud() {
    if ($('c_cloud')) $('c_cloud').value = cloud.cloud_name || 'klrug6s4';
    if ($('c_preset')) $('c_preset').value = cloud.upload_preset || 'Dmsdev_video';
    if ($('c_folder')) $('c_folder').value = cloud.folder || 'dmsdev-video';
  }
  function saveCloud() {
    var body = { action:'cloud_save', cloud_name:$('c_cloud').value, upload_preset:$('c_preset').value, folder:$('c_folder').value };
    $('btnSaveCloud').disabled = true; say($('cloudMsg'),'Menyimpan...');
    api('POST', body).then(function(j){ return (j.changed===false?refresh():refreshAndWatch()).then(function(){ say($('cloudMsg'), j.changed===false?'Tidak ada perubahan.':'Tersimpan.','ok'); }); })
      .catch(function(e){ say($('cloudMsg'), e.message, 'err'); }).then(function(){ $('btnSaveCloud').disabled = false; });
  }

  // ---------- status ----------
  function isRecentStatus(node) {
    if (!node || !node.online) return false;
    if (!node.updatedAt) return true;
    try {
      var dt = new Date(node.updatedAt.replace('Z', '+00:00'));
      return (Date.now() - dt.getTime()) <= OWNER_TTL;
    } catch (e) { return false; }
  }
  function renderStatus() {
    var sa = isRecentStatus(statusData.admin);
    var ownerOnline = isRecentStatus(statusData.owner);
    var ab = $('adminStatusBadge'); if (ab) { ab.textContent = sa ? 'Admin Online' : 'Admin Offline'; ab.className = 'status-badge ' + (sa ? 'on' : 'off'); }
    var ob = $('ownerStatusBadge'); if (ob) { ob.textContent = ownerOnline ? 'Pemilik Online' : 'Pemilik Offline'; ob.className = 'status-badge ' + (ownerOnline ? 'on' : 'off'); }
    var osb = $('ownerSeenBadge'); if (osb) { osb.textContent = ownerOnline ? 'Pemilik Online' : 'Pemilik Offline'; osb.className = 'status-badge ' + (ownerOnline ? 'on' : 'off'); }
  }
  function setStatus(who, online) {
    say($('statusMsg'),'Menyimpan status...');
    api('POST', { action:'status_set', who: who, online: !!online }).then(function(j){
      return (j.changed===false?refresh():refreshAndWatch()).then(function(){ say($('statusMsg'), j.changed===false?'Tidak ada perubahan.':'Status diperbarui.','ok'); });
    }).catch(function(e){ say($('statusMsg'), e.message, 'err'); renderStatus(); });
  }

  // ---------- stats ----------
  function renderStats() {
    var box = $('statsGrid'); if (!box) return;
    var pages = {}, projects = {};
    try {
      var basePages = statsData.pages || {}, baseProjects = statsData.projects || {};
      Object.keys(basePages).forEach(function(k){ pages[k] = Number(basePages[k]||0); });
      Object.keys(baseProjects).forEach(function(k){ projects[k] = { views: Number((baseProjects[k]||{}).views||0), clicks: Number((baseProjects[k]||{}).clicks||0) }; });
      var live = JSON.parse(sessionStorage.getItem('dms_stats_live') || '{}');
      Object.keys(live).forEach(function (k) {
        if (typeof live[k] === 'number') pages[k] = (pages[k] || 0) + live[k];
        else if (live[k] && typeof live[k].clicks === 'number') {
          var p = projects[k] || (projects[k] = { views: 0, clicks: 0 });
          p.clicks = (p.clicks || 0) + live[k].clicks;
        }
      });
    } catch (e) {}

    var totalViews = 0; Object.keys(pages).forEach(function(k){ totalViews += Number(pages[k]||0); });
    var totalClicks = 0, top = { id:'-', clicks:0 };
    Object.keys(projects).forEach(function(k){ var c = Number((projects[k]||{}).clicks||0); totalClicks += c; if (c > top.clicks) top = { id:k, clicks:c }; });
    var cards = [
      { n: totalViews, l: 'Total kunjungan halaman' },
      { n: Number(pages.index||0), l: 'Kunjungan beranda' },
      { n: totalClicks, l: 'Total klik proyek' },
      { n: top.clicks, l: 'Klik teratas: ' + projectsListName(top.id) }
    ];
    box.innerHTML = cards.map(function(c){ return '<div class="stat-card"><div class="n">' + esc(c.n) + '</div><div class="l">' + esc(c.l) + '</div></div>'; }).join('');
    say($('statsMsg'), statsData.updatedAt ? 'Pembaruan: ' + statsData.updatedAt : '');
  }
  function projectsListName(id) {
    if (!id || id === '-') return '-';
    for (var i=0;i<projects.length;i++) if (projects[i].id === id) return projects[i].judul || id;
    return id;
  }

  // ---------- panduan ----------
  var catatan = '';
  function renderPanduan() {
    var box = $('panduanIsi'), list = null, table = null;
    box.textContent = '';
    function add(parent, tag, text) { var el = document.createElement(tag); if (text) el.textContent = text.replace(/\*\*|`/g, ''); parent.appendChild(el); return el; }
    catatan.split('\n').forEach(function (line) {
      var h = line.match(/^(#{1,3})\s+(.*)/), li = line.match(/^\s*[-*]\s+(.*)/);
      if (!li) list = null;
      if (line.charAt(0) !== '|') table = null;
      if (h) add(box, h[1].length > 2 ? 'h4' : 'h3', h[2]);
      else if (li) { list = list || add(box, 'ul'); add(list, 'li', li[1]); }
      else if (line.charAt(0) === '|') {
        if (/^[|\s:-]+$/.test(line)) return;
        table = table || add(box, 'table'); var tr = add(table, 'tr');
        line.replace(/^\||\|\s*$/g, '').split('|').forEach(function (c) { add(tr, 'td', c.trim()); });
      } else if (line.trim()) add(box, 'p', line);
    });
    if (!catatan) add(box, 'p', 'Panduan belum tersedia.');
    $('btnUnduh').disabled = !catatan;
  }
  function unduhPanduan() {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([catatan], { type: 'text/markdown;charset=utf-8' }));
    a.download = 'panduan-admin.md'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
  }

  // ---------- muat data ----------
  function renderAll(m) {
    applyRole(m);
    photos = ((m && m.foto) || []).map(function (x) { return { id: x.id, src: x.src, alt: x.alt || '', w: x.w, h: x.h }; });
    photosSig = sig(photos);
    teks = (m && m.teks && m.teks.items) || [];
    teksEdit = {};
    links = (m && m.link && m.link.items) || [];
    linkEdit = {}; seo = null;
    projects = (((m && m.proyek) || {}).items || []).slice();
    projOrderDirty = false; closeForm();
    videos = (((m && m.video) || {}).items || []).slice();
    videoOrderDirty = false; closeVideoForm();
    cloud = (m && m.cloud) || cloud;
    statusData = (m && m.status) || statusData;
    statsData = (m && m.stats) || statsData;
    var ids = (m && m.devlog_ids) || [];
    devlog = ((m && m.devlog) || []).map(function (x, i) { var o = {}; for (var k in x) o[k] = x[k]; o._id = ids[i] || ''; return o; });
    closeDevForm();
    maint = (m && m.maintenance) || {};
    renderPhotos(); renderTeks(); renderLinks(); renderProjects(); renderVideos(); renderCloud(); renderStatus(); renderDevlog(); renderMaint();
    catatan = (m && m.catatan) || ''; renderPanduan();
    if (!$('viewSeo').classList.contains('hidden') && !seoSaving) loadSeo();
  }

  function refresh() { return api('GET').then(renderAll); }

  var loginFail = 0, lockTimer = null, loggingIn = false;
  function startLock(sec, reason) {
    sec = Math.max(5, Number(sec) || 60);
    var t = $('loginTimer'), b = $('btnLogin'), end = Date.now() + sec * 1000;
    clearInterval(lockTimer); b.disabled = true; loginFail = 0;
    say($('loginMsg'), reason || 'Kamu salah 5 kali, coba lagi setelah 1 menit.', 'err');
    function tick() {
      var left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      t.textContent = Math.floor(left / 60) + ':' + ('0' + (left % 60)).slice(-2);
      if (!left) { clearInterval(lockTimer); t.textContent = ''; b.disabled = false; say($('loginMsg'), ''); }
    }
    tick(); lockTimer = setInterval(tick, 500);
  }

  function login() {
    if (loggingIn || lockTimer) return;
    var v = $('pw').value;
    if (!v) { say($('loginMsg'), 'Isi password dulu.', 'err'); return; }
    loggingIn = true; $('btnLogin').disabled = true;
    setPw(v); say($('loginMsg'), 'Memeriksa…');
    api('GET', null, { 'X-Aksi': 'login' }).then(renderAll)
      .then(function () { loggingIn = false; $('btnLogin').disabled = false; loginFail = 0; $('pw').value = ''; say($('loginMsg'), ''); showPanel(true); })
      .catch(function (e) {
        loggingIn = false; $('btnLogin').disabled = false;
        setPw('');
        if (e.status === 429) { startLock(e.retry || 60, 'Terlalu banyak percobaan ke server, coba lagi setelah hitungan selesai.'); return; }
        if (e.status === 401) {
          loginFail++;
          if (loginFail >= 5) { startLock(60, 'Kamu salah 5 kali, coba lagi setelah 1 menit.'); return; }
          say($('loginMsg'), 'Password salah (sisa ' + (5 - loginFail) + ' percobaan).', 'err');
          return;
        }
        say($('loginMsg'), e.message, 'err');
      });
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
  $('tabPanduan').onclick = function () { showTab('panduan'); };
  $('btnUnduh').onclick = unduhPanduan;
  $('pw').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
  $('btnLogout').onclick = function () { setPw(''); queue = []; teksEdit = {}; linkEdit = {}; seo = null; closeForm(); closeVideoForm(); closeDevForm(); catatan = ''; renderPanduan(); setDock(false); showTab('foto'); stopWatch(); say($('undoMsg'), ''); renderQueue(); stopHeartbeat(); showPanel(false); };
  $('btnUpload').onclick = uploadAll;
  $('btnSaveFoto').onclick = saveFoto;
  $('btnSaveTeks').onclick = saveTeks;
  $('btnUndo').onclick = undoLast;
  $('teksFilter').addEventListener('input', applyFilter);
  $('tabFoto').onclick = function () { showTab('foto'); };
  $('tabTeks').onclick = function () { showTab('teks'); };
  $('tabLink').onclick = function () { showTab('link'); };
  $('tabSeo').onclick = function () { showTab('seo'); };
  $('btnSaveLink').onclick = saveLinks;
  $('tabProyek').onclick = function () { showTab('proyek'); };
  $('btnNewProj').onclick = function () { openForm(null); };
  $('btnCancelProj').onclick = closeForm;
  $('btnSaveProj').onclick = saveProj;
  $('tabVideo').onclick = function () { showTab('video'); };
  $('btnNewVideo').onclick = function () { openVideoForm(null); };
  $('btnCancelVideo').onclick = closeVideoForm;
  $('btnSaveVideo').onclick = saveVideo;
  $('btnSaveVideoOrder').onclick = saveVideoOrder;
  $('btnUploadCloud').onclick = uploadCloudVideo;
  $('btnSaveCloud').onclick = saveCloud;
  $('btnPrev').onclick = function () { setDock($('prevFrame').classList.contains('hidden')); };
  $('btnPrevReload').onclick = reloadPreview;
  $('prevPage').onchange = function () { setPreview($('prevPage').value); };
  $('seoPage').addEventListener('change', function () { setPreview(seoPath()); });
  $('tabDevlog').onclick = function () { showTab('devlog'); };
  $('btnNewDev').onclick = function () { openDevForm(null); };
  $('btnCancelDev').onclick = closeDevForm;
  $('btnSaveDev').onclick = saveDev;
  $('tabMaint').onclick = function () { showTab('maint'); };
  if ($('tabDownloader')) $('tabDownloader').onclick = function () { showTab('downloader'); };
  $('btnSaveMaint').onclick = saveMaint;
  ['m_aktif', 'm_pesan', 'm_kembali'].forEach(function (id) { $(id).addEventListener('input', updateMaintBtn); $(id).addEventListener('change', updateMaintBtn); });
  $('devForm').addEventListener('input', function () { devDirty = true; });
  $('btnSaveOrder').onclick = function () { projPost({ action: 'proyek_order', ids: projects.map(function (p) { return p.id; }) }, 'Urutan tersimpan.'); };
  $('projForm').addEventListener('input', function () { projDirty = true; renderProjectPreview(); });
  $('teksList').addEventListener('input', function (e) { if (e.target.tagName === 'TEXTAREA') renderTeksPreview(e.target); });
  $('videoForm').addEventListener('input', function (e) {
    videoDirty = true; renderVideoPreview();
    if (e.target && e.target.id === 'v_url') {
      videoResolveNo++; clearTimeout(videoResolveTimer);
      var u = $('v_url').value.trim();
      if (isTiktokUrl(u) && !hasTiktokId(u)) videoResolveTimer = setTimeout(function () { resolveTiktok(false); }, 800);
    }
  });
  $('v_tipe').addEventListener('change', function () { syncVideoMode(); renderVideoPreview(); });
  $('btnResolveVideo').onclick = function () { clearTimeout(videoResolveTimer); resolveTiktok(true); };
  $('linkFilter').addEventListener('input', filterLinks);
  $('btnSaveSeo').onclick = saveSeo;
  $('seoPage').onchange = loadSeo;
  Object.keys(SEO).forEach(function (k) { $(SEO[k]).addEventListener('input', updateSeoBtn); });
  $('files').onchange = function (e) {
    Array.prototype.forEach.call(e.target.files, function (f) {
      if (/^image\//.test(f.type)) queue.push({ file: f, alt: '' });
    });
    e.target.value = ''; renderQueue();
  };

  if ($('btnCekBug')) $('btnCekBug').addEventListener('click', function () { location.href = '/cekbug'; });
  if ($('btnAgent')) $('btnAgent').addEventListener('click', function () { location.href = '/agent'; });

  if (OWNER_PAGE) {
    document.title = 'Pemilik — DMSdev';
    $('pageTitle').textContent = 'Panel Pemilik';
    $('pageSub').textContent = 'Khusus pemilik: akses penuh ke semua fitur.';
    $('pwLabel').textContent = 'Password pemilik';
  }

  if (pw()) { refresh().then(function () { showPanel(true); }).catch(function () { setPw(''); }); }
})();


(function () {
  function mountAdminDownloader() {
    var box = document.getElementById('viewDownloader');
    if (!box) return;
    if (!box.dataset.dlMounted) {
      box.dataset.dlMounted = '1';
      if (typeof window.initDownloader === 'function') {
        window.initDownloader(box);
      } else {
        document.dispatchEvent(new CustomEvent('dms:init-downloader', { detail: { root: box } }));
      }
    }
  }
  document.addEventListener('click', function (e) {
    if (e.target && (e.target.id === 'tabDownloader' || (e.target.closest && e.target.closest('#tabDownloader')))) {
      setTimeout(mountAdminDownloader, 30);
    }
  });
  var origShowTab = window.showTab;
  if (typeof origShowTab === 'function') {
    window.showTab = function (name) {
      var res = origShowTab.apply(this, arguments);
      if (String(name).toLowerCase() === 'downloader') setTimeout(mountAdminDownloader, 30);
      return res;
    };
  }
})();
