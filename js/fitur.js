(() => {
  const C = window.SITE || {};
  const $ = id => document.getElementById(id);

  const tg = $('tgBtn');
  /* tgBtn dibiarkan */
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

  // Pilihan aksen cyber RGB - jelas dan kontras di dark mode
  const pal = [
    ['RGB Cyber', '#00f5ff', '#ff007f', '#8b5cf6', '#00ff88'],
    ['Neon Cyan', '#00f5ff', '#00b8ff', '#8b5cf6', '#00ff88'],
    ['Magenta Pulse', '#ff007f', '#ff4da6', '#8b5cf6', '#00f5ff'],
    ['Violet Matrix', '#8b5cf6', '#6366f1', '#ff007f', '#00ff88'],
    ['Toxic Green', '#00ff88', '#00f5ff', '#8b5cf6', '#b4ff00']
  ];
  const accBtn = $('accentToggle'), accLabel = $('accentLabel');
  let ai = 0;
  try { ai = parseInt(localStorage.getItem('accent') || '0', 10) % pal.length; } catch (e) {}
  if (!Number.isFinite(ai) || ai < 0) ai = 0;
  const hexRgb = (h) => { h = (h || '').replace('#',''); if (h.length===3) h=h.split('').map(c=>c+c).join(''); const n=parseInt(h,16); return [(n>>16)&255,(n>>8)&255,n&255].join(','); };
  const applyAccent = () => {
    const p = pal[ai];
    const r = document.documentElement;
    r.style.setProperty('--accent', p[1]);
    r.style.setProperty('--accent-2', p[2]);
    r.style.setProperty('--accent-3', p[3]);
    r.style.setProperty('--accent-4', p[4]);
    r.style.setProperty('--accent-rgb', hexRgb(p[1]));
    r.style.setProperty('--accent-2-rgb', hexRgb(p[2]));
    r.style.setProperty('--accent-3-rgb', hexRgb(p[3]));
    r.style.setProperty('--accent-4-rgb', hexRgb(p[4]));
    r.style.setProperty('--rgb-gradient', 'linear-gradient(135deg, ' + p[1] + ', ' + p[3] + ', ' + p[2] + ')');
    if (accLabel) accLabel.textContent = 'Warna: ' + p[0];
    if (accBtn) {
      accBtn.title = 'Ganti warna aksen (' + p[0] + ')';
      const dot = accBtn.querySelector('.dot');
      if (dot) { dot.style.background = p[1]; dot.style.boxShadow = '0 0 10px ' + p[1]; }
    }
  };
  applyAccent();
  if (accBtn) accBtn.addEventListener('click', () => {
    ai = (ai + 1) % pal.length; applyAccent();
    try { localStorage.setItem('accent', String(ai)); } catch (e) {}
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
        '<div class="glass-card detail-card"><div><h2>Proyek tidak ditemukan</h2><p class="detail-desk">Link-nya mungkin salah. Pilih salah satu proyek di bawah.</p></div></div>' + more(null);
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
      '<div><span class="card-cat">' + p.kat + '</span><h2>' + p.judul + '</h2><p class="detail-desk">' + p.desk + '</p>' +
      (p.tech.length ? '<div class="skill-chips">' + p.tech.map(t => '<span>' + t + '</span>').join('') + '</div>' : '') +
      list(p.fiturJudul || 'Fitur', p.fitur) + (p.tantangan ? '<h4>Tantangan</h4><p>' + p.tantangan + '</p>' : '') +
      '<div class="hero-actions detail-links">' +
      p.links.map(l => '<a class="btn-primary" data-project-id="' + key + '" href="' + l.url + '"' + (/^https?:/.test(l.url) ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + l.label + '</a>').join('') +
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

// === KALKULATOR ESTIMASI JASA & BOOKING 15 MENIT (TERHUBUNG KE BOT TELEGRAM) ===
(function () {
  const typeEl = document.getElementById("calcType");
  const pagesEl = document.getElementById("calcExtraPages");
  const addonEls = document.querySelectorAll(".calc-addon");
  const totalEl = document.getElementById("calcTotalText");
  const orderBtn = document.getElementById("calcOrderBtn");
  function getBotUsername() { return (window.DMS_TELEGRAM_BOT || "").replace(/^@/, "").trim(); }
  function buildTelegramUrl(startPayload, fallbackText) {
    const botUser = getBotUsername();
    if (botUser) return `https://t.me/${botUser}?start=${encodeURIComponent(startPayload)}`;
    return `https://t.me/${(window.SITE && window.SITE.telegram) || "DMsDev"}?text=${encodeURIComponent(fallbackText)}`;
  }
  function updateEstimate() {
    if (!typeEl || !totalEl || !orderBtn) return;
    const base = parseInt(typeEl.value || "0", 10);
    const pkgCodeMap = { "50000": "lp", "75000": "pf", "100000": "sq", "150000": "ct" };
    const pkgCode = pkgCodeMap[String(base)] || "pf";
    const typeName = typeEl.options[typeEl.selectedIndex]?.dataset?.name || "Website";
    const extraPages = Math.max(0, parseInt(pagesEl?.value || "0", 10));
    let addonsTotal = 0; const pickedAddons = []; const addonCodes = [];
    addonEls.forEach((cb, idx) => { if (cb.checked) { addonsTotal += parseInt(cb.value || "0", 10); pickedAddons.push(cb.dataset.label); addonCodes.push("a" + (idx + 1)); } });
    const total = base + extraPages * 20000 + addonsTotal;
    const formatted = "Rp " + total.toLocaleString("id-ID");
    totalEl.textContent = formatted;
    const addonPart = addonCodes.length ? addonCodes.join("") : "none";
    const payload = `ord_${pkgCode}_p${extraPages}_${addonPart}`;
    const fallbackMsg = `Halo Dimas (DMSdev), saya tertarik pesan jasa web:\n• Paket: ${typeName}\n• Tambahan Halaman: ${extraPages}\n• Fitur Tambahan: ${pickedAddons.length ? pickedAddons.join(", ") : "Standar"}\n• Estimasi Awal: ${formatted}`;
    orderBtn.href = buildTelegramUrl(payload, fallbackMsg);
  }
  if (typeEl) { typeEl.addEventListener("change", updateEstimate); if (pagesEl) pagesEl.addEventListener("input", updateEstimate); addonEls.forEach((cb) => cb.addEventListener("change", updateEstimate)); updateEstimate(); }
  const bookDate = document.getElementById("bookDate"); const bookTime = document.getElementById("bookTime"); const bookTopic = document.getElementById("bookTopic"); const bookBtn = document.getElementById("bookNowBtn");
  if (bookDate && !bookDate.value) { const tomorrow = new Date(Date.now() + 86400000); bookDate.value = tomorrow.toISOString().split("T")[0]; }
  function updateBookingLink() {
    if (!bookBtn) return;
    const d = bookDate?.value || "fleksibel"; const t = bookTime?.value || "19:30 WIB";
    const tCode = t.replace(/[^0-9]/g, "") || "1930"; const topic = bookTopic?.value || "Pembuatan Website";
    const topicCode = topic.toLowerCase().includes("game") ? "game" : (topic.toLowerCase().includes("rekrut") ? "chat" : "web");
    const payload = `book_${d}_${tCode}_${topicCode}`;
    const fallbackText = `Halo Dimas, saya ingin booking sesi diskusi 15 menit:\n• Tanggal: ${d}\n• Jam: ${t}\n• Topik: ${topic}`;
    bookBtn.href = buildTelegramUrl(payload, fallbackText);
  }
  if (bookBtn) { [bookDate, bookTime, bookTopic].forEach((el) => el && el.addEventListener("change", updateBookingLink)); updateBookingLink(); }
  const botUser = getBotUsername();
  if (botUser) { document.querySelectorAll('a[href="https://t.me/DMsDev"]').forEach((a) => { if (a.textContent.toLowerCase().includes("pesan")) a.href = `https://t.me/${botUser}?start=jasa`; }); }
})();

// === PELACAKAN KLIK & STATISTIK SEDERHANA (NON-INVASIF) ===
(function () {
  const PAGE_KEYS = ["index", "tentang", "proyek", "detail", "galeri", "game", "kontak", "devlog"];
  const HIT_KEY = "dms_stats_hit";
  function pageKey() {
    let p = (location.pathname.split("/").pop() || "index.html").replace(/\.html$/, "");
    if (p === "admin" || p === "pemilik") return "";
    return PAGE_KEYS.indexOf(p) >= 0 ? p : "";
  }
  function hit(type, key) {
    if (!type || !key) return;
    let seen = {};
    try { seen = JSON.parse(sessionStorage.getItem(HIT_KEY) || "{}"); } catch (e) {}
    const id = type + ":" + key;
    if (seen[id]) return;
    seen[id] = Date.now();
    try { sessionStorage.setItem(HIT_KEY, JSON.stringify(seen)); } catch (e) {}
    try {
      const live = JSON.parse(sessionStorage.getItem("dms_stats_live") || "{}");
      if (type === "page") live[key] = (live[key] || 0) + 1;
      if (type === "project_click") live[key] = ((live[key] && live[key].clicks) || 0) + 1;
      sessionStorage.setItem("dms_stats_live", JSON.stringify(live));
      window.dispatchEvent(new CustomEvent("dms:stats-hit", { detail: { type: type, key: key } }));
    } catch (e) {}
    const body = JSON.stringify({ action: "stats_hit", type: type, key: key });
    try {
      if (navigator.sendBeacon) {
        const blob = new Blob([body], { type: "application/json" });
        if (navigator.sendBeacon("/api/upload", blob)) return;
      }
      fetch("/api/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: body, keepalive: true, credentials: "omit" }).catch(() => {});
    } catch (e) {}
  }
  const pk = pageKey();
  if (pk) setTimeout(function () { hit("page", pk); }, 1200);
  document.addEventListener("click", (e) => {
    const link = e.target.closest("a, button");
    if (!link) return;
    const href = link.getAttribute("href") || "";
    const label = (link.innerText || link.id || "cta").trim().slice(0, 40);
    let eventName = "";
    if (href.includes("rimbaangker.apk")) eventName = "download_rimba_apk";
    else if (href.includes("scratch.mit.edu")) eventName = "play_scratch_game";
    else if (href.includes("sociabuzz.com")) eventName = "click_sociabuzz";
    else if (href.includes("t.me/DMsDev")) eventName = "click_telegram_cta";
    if (eventName && typeof window.va === "function") window.va("event", { name: eventName, label });
    const card = link.closest("[data-project-id]");
    const pid = link.getAttribute("data-project-id") || (card && card.getAttribute("data-project-id"));
    if (pid && (/detail\.html/.test(href) || link.classList.contains("card-link"))) hit("project_click", pid);
  });
})();
