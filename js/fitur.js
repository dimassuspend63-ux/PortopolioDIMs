(() => {
  const C = window.SITE || {};
  const $ = id => document.getElementById(id);

  const forumLink = C.bot ? 'https://t.me/' + C.bot + '?start=forum' : '';
  ['tgBtn', 'forumBtn'].forEach(id => { const b = $(id); if (b) { if (forumLink) b.href = forumLink; else b.remove(); } });
  const form = $('feedbackForm');
  if (form) form.addEventListener('submit', e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    $('formMsg').textContent = 'Membuka aplikasi email kamu…';
    location.href = 'mailto:' + C.email + '?subject=' + encodeURIComponent('Masukan: ' + d.topik) +
      '&body=' + encodeURIComponent(d.pesan + '\n\n— ' + d.nama);
  });

  const log = $('changelog');
  if (log && C.changelog) log.innerHTML = C.changelog.map(c =>
    '<div class="log-item"><strong>' + c.v + '</strong><span>' + c.info + '</span></div>').join('');

  const pal = [['Indigo', '#6366f1', '#ec4899'], ['Cyan', '#06b6d4', '#22c55e'], ['Jingga', '#f97316', '#ef4444'], ['Ungu', '#a855f7', '#6366f1']];
  const accBtn = $('accentToggle'), accLabel = $('accentLabel');
  let ai = 0;
  try { ai = parseInt(localStorage.getItem('accent') || '0', 10) % pal.length; } catch (e) {}
  const applyAccent = () => {
    const p = pal[ai];
    document.documentElement.style.setProperty('--accent', p[1]);
    document.documentElement.style.setProperty('--accent-2', p[2]);
    if (accLabel) accLabel.textContent = 'Warna: ' + p[0];
  };
  applyAccent();
  if (accBtn) accBtn.addEventListener('click', () => {
    ai = (ai + 1) % pal.length; applyAccent();
    try { localStorage.setItem('accent', ai); } catch (e) {}
  });

  const box = $('detail');
  if (box && typeof PROYEK !== 'undefined') {
    const keys = Object.keys(PROYEK);
    const key = new URLSearchParams(location.search).get('p');
    const p = PROYEK[key];
    const more = skip => '<h3 style="margin:34px 0 14px">Proyek lainnya</h3><div class="hub-grid">' +
      keys.filter(k => k !== skip).map(k => '<a class="glass-card hub-card" href="detail.html?p=' + k + '"><span class="card-cat">' +
        PROYEK[k].kat + '</span><h3>' + PROYEK[k].judul + '</h3><p>' + PROYEK[k].desk + '</p></a>').join('') + '</div>';
    if (!p) {
      box.innerHTML = '<a class="back-link" href="proyek.html">← Semua proyek</a>' +
        '<div class="glass-card detail-card"><div><h1>Proyek tidak ditemukan</h1><p class="detail-desk">Link-nya mungkin salah. Pilih salah satu proyek di bawah.</p></div></div>' + more(null);
      return;
    }
    document.title = p.judul + ' — DMSdev';
    const md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute('content', p.desk);
    const i = keys.indexOf(key);
    const prev = keys[(i - 1 + keys.length) % keys.length], next = keys[(i + 1) % keys.length];
    const list = (t, a) => a && a.length ? '<h4>' + t + '</h4><ul>' + a.map(x => '<li>' + x + '</li>').join('') + '</ul>' : '';
    box.innerHTML = '<a class="back-link" href="proyek.html">← Semua proyek</a>' +
      '<div class="glass-card detail-card"><img class="lightbox-trigger" src="' + p.img + '" alt="' + p.judul + '">' +
      '<div><span class="card-cat">' + p.kat + '</span>' + (p.status ? ' <span class="devlog-tag" style="margin-left:8px">' + p.status + '</span>' : '') + '<h1>' + p.judul + '</h1><p class="detail-desk">' + p.desk + '</p>' +
      (p.tech.length ? '<div class="skill-chips">' + p.tech.map(t => '<span>' + t + '</span>').join('') + '</div>' : '') +
      list('Fitur', p.fitur) + (p.tantangan ? '<h4>Tantangan</h4><p>' + p.tantangan + '</p>' : '') +
      '<div class="hero-actions detail-links">' +
      p.links.map(l => '<a class="btn-primary" href="' + l.url + '"' + (/^https?:/.test(l.url) ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + l.label + '</a>').join('') +
      '<button class="btn-glass" id="shareBtn" type="button">Bagikan</button>' +
      '<a class="btn-glass" href="kontak.html">Tanya soal proyek ini</a></div>' +
      '</div></div>';
    if (p.embed) box.insertAdjacentHTML('beforeend',
      '<div class="scratch-embed-box"><span class="devlog-tag">GAME WEB SCRATCH • BUKAN APK</span>' +
      '<h3 style="margin:10px 0 6px;font-size:1.15rem">🎮 Mainkan Langsung di Browser (Scratch)</h3>' +
      '<p style="font-size:.88rem;opacity:.9;max-width:540px;margin:0 auto">Game ini dibuat dengan <strong>Scratch</strong> dan bisa dimainkan di browser tanpa unduh APK. Klik bendera hijau untuk mulai.</p>' +
      '<div class="scratch-frame-wrap"><iframe src="' + p.embed + '/embed" allowfullscreen loading="lazy" title="' + p.judul + ' (Scratch)"></iframe></div>' +
      '<div style="display:flex;justify-content:center"><a class="btn-primary" href="' + p.embed + '" target="_blank" rel="noopener noreferrer">Buka Layar Penuh di Scratch ↗</a></div></div>');
    box.insertAdjacentHTML('beforeend',
      '<div class="hero-actions" style="margin-top:22px"><a class="btn-glass" href="detail.html?p=' + prev + '">← ' + PROYEK[prev].judul + '</a>' +
      '<a class="btn-glass" href="detail.html?p=' + next + '">' + PROYEK[next].judul + ' →</a></div>' + more(key));
    const shareBtn = $('shareBtn');
    if (shareBtn) shareBtn.addEventListener('click', async () => {
      const data = { title: p.judul + ' — DMSdev', url: location.href };
      try {
        if (navigator.share) { await navigator.share(data); return; }
        await navigator.clipboard.writeText(location.href);
        const t = $('toast');
        if (t) { t.textContent = 'Link proyek disalin'; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2500); }
      } catch (e) {}
    });
  }
})();


// === PELACAKAN KLIK & KONVERSI ===
(function () {
  document.addEventListener("click", (e) => {
    const link = e.target.closest("a, button");
    if (!link) return;
    const href = link.getAttribute("href") || "";
    const label = (link.innerText || link.id || "cta").trim().slice(0, 40);

    let eventName = "";
    if (href.includes("rimbaangker.apk")) eventName = "download_rimba_apk";
    else if (href.includes("scratch.mit.edu")) eventName = "play_scratch_game";
    else if (href.includes("sociabuzz.com")) eventName = "click_sociabuzz";
    else if (href.includes("?start=forum")) eventName = "click_forum_telegram";

    if (eventName) {
      if (typeof window.va === "function") window.va("event", { name: eventName, label });
    }
  });
})();
