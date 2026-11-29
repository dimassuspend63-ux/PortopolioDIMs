(function () {
  'use strict';
  var API = '/api/upload';
  var $ = function (id) { return document.getElementById(id); };
  var queue = []; // {file, alt}

  function tok() { try { return sessionStorage.getItem('adm_t') || ''; } catch (e) { return ''; } }
  function setTok(v) { try { if (v) sessionStorage.setItem('adm_t', v); else sessionStorage.removeItem('adm_t'); } catch (e) {} }

  function say(el, text, kind) { el.textContent = text || ''; el.className = 'msg' + (kind ? ' ' + kind : ''); }

  function api(method, body) {
    return fetch(API, {
      method: method,
      headers: { 'X-Admin-Token': tok(), 'Content-Type': 'application/json' },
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

  function renderList(m) {
    var box = $('list'); box.textContent = '';
    var items = (m && m.foto) || [];
    $('count').textContent = items.length;
    items.forEach(function (f) {
      var row = document.createElement('div'); row.className = 'item';
      var img = document.createElement('img'); img.alt = f.alt || 'foto'; img.src = '/' + f.src; img.loading = 'lazy';
      var mid = document.createElement('div'); mid.className = 'meta'; mid.textContent = (f.alt || 'foto') + ' · ' + f.id;
      var del = document.createElement('button'); del.type = 'button'; del.className = 'danger'; del.textContent = 'Hapus';
      del.onclick = function () {
        if (!confirm('Hapus foto ini dari galeri?')) return;
        del.disabled = true; say($('listMsg'), 'Menghapus…');
        api('POST', { action: 'delete', id: f.id }).then(function () {
          say($('listMsg'), 'Terhapus. Situs diperbarui ±1 menit.', 'ok'); return refresh();
        }).catch(function (e) { del.disabled = false; say($('listMsg'), e.message, 'err'); });
      };
      row.appendChild(img); row.appendChild(mid); row.appendChild(del);
      box.appendChild(row);
    });
  }

  function refresh() { return api('GET').then(renderList); }

  function login() {
    var v = $('pw').value, c = $('code').value;
    if (!v) { say($('loginMsg'), 'Isi password dulu.', 'err'); return; }
    say($('loginMsg'), 'Memeriksa…');
    fetch(API, {
      method: 'POST',
      headers: { 'X-Admin-Password': v, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'login', code: c })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok || !j.token) throw new Error(j.error || ('Gagal (' + r.status + ')'));
        setTok(j.token); return refresh();
      });
    }).then(function () { $('pw').value = ''; $('code').value = ''; say($('loginMsg'), ''); showPanel(true); })
      .catch(function (e) { setTok(''); $('code').value = ''; say($('loginMsg'), e.message, 'err'); });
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
      if (done) say($('upMsg'), done + ' foto berhasil diunggah' + (failed ? ', ' + failed + ' gagal' : '') + '. Situs diperbarui ±1 menit.', failed ? 'err' : 'ok');
      return refresh();
    }).catch(function (e) { if (e.status === 401) { setTok(''); showPanel(false); } renderQueue(); });
  }

  $('btnLogin').onclick = login;
  $('pw').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
  $('code').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
  $('btnLogout').onclick = function () { setTok(''); queue = []; renderQueue(); showPanel(false); };
  $('btnUpload').onclick = uploadAll;
  $('files').onchange = function (e) {
    Array.prototype.forEach.call(e.target.files, function (f) {
      if (/^image\//.test(f.type)) queue.push({ file: f, alt: '' });
    });
    e.target.value = ''; renderQueue();
  };

  if (tok()) { refresh().then(function () { showPanel(true); }).catch(function () { setTok(''); }); }
})();
