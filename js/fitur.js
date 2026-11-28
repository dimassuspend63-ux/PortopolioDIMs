(() => {
  const C = window.SITE || {};
  const $ = id => document.getElementById(id);

  const tg = $('tgBtn');
  if (tg) { if (C.telegram) tg.href = 'https://t.me/' + C.telegram; else tg.remove(); }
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
  if (box && window.PROYEK) {
    const key = new URLSearchParams(location.search).get('p');
    const p = PROYEK[key];
    if (!p) { box.innerHTML = '<div class="glass-card detail-card"><h2>Proyek tidak ditemukan</h2><p><a class="btn-glass" href="proyek.html">Kembali ke Proyek</a></p></div>'; return; }
    document.title = p.judul + ' — DMSdev';
    const list = (t, a) => a && a.length ? '<h4>' + t + '</h4><ul>' + a.map(x => '<li>' + x + '</li>').join('') + '</ul>' : '';
    box.innerHTML = '<a class="back-link" href="proyek.html">← Semua proyek</a>' +
      '<div class="glass-card detail-card"><img class="lightbox-trigger" src="' + p.img + '" alt="' + p.judul + '">' +
      '<div><span class="card-cat">' + p.kat + '</span><h2>' + p.judul + '</h2><p class="detail-desk">' + p.desk + '</p>' +
      (p.tech.length ? '<div class="skill-chips">' + p.tech.map(t => '<span>' + t + '</span>').join('') + '</div>' : '') +
      list('Fitur', p.fitur) + (p.tantangan ? '<h4>Tantangan</h4><p>' + p.tantangan + '</p>' : '') +
      (p.links.length ? '<div class="hero-actions detail-links">' + p.links.map(l => '<a class="btn-primary" href="' + l.u + '">' + l.t + '</a>').join('') + '</div>' : '') +
      '</div></div>';
  }
})();


try { localStorage.removeItem("dms_theme"); document.body.classList.remove("light-mode"); } catch (e) {}

// === INTERACTIVE SCRATCH EMBED DI DETAIL PROYEK ===
(function () {
  const isDetail = window.location.pathname.includes("detail");
  if (!isDetail) return;

  function mountScratchEmbed() {
    const query = (window.location.search + " " + document.body.innerText).toLowerCase();
    if (!query.includes("dark") && !query.includes("gdd") && !query.includes("scratch")) return;
    if (document.getElementById("scratchEmbedBox")) return;

    const container = document.querySelector("main") || document.body;
    const box = document.createElement("div");
    box.id = "scratchEmbedBox";
    box.className = "scratch-embed-box";
    box.innerHTML = `
      <span class="devlog-tag">GAME WEB SCRATCH • BUKAN APK</span>
      <h3 style="margin: 10px 0 6px; font-size: 1.15rem;">🎮 Mainkan Langsung di Browser (Scratch)</h3>
      <p style="font-size: 0.88rem; opacity: 0.9; max-width: 540px; margin: 0 auto;">
        Game ini sudah selesai dibuat menggunakan <strong>Scratch</strong> sebagai game berbasis web (tidak perlu unduh APK di HP). Klik bendera hijau untuk mulai bermain:
      </p>
      <div class="scratch-frame-wrap">
        <iframe src="https://scratch.mit.edu/projects/1385955710/embed" allowtransparency="true" allowfullscreen loading="lazy" title="Dark Knight Scratch Game"></iframe>
      </div>
      <div style="display: flex; justify-content: center; gap: 10px; flex-wrap: wrap;">
        <a href="https://scratch.mit.edu/projects/1385955710" target="_blank" rel="noopener noreferrer" class="btn-primary">
          Buka Layar Penuh di Scratch ↗
        </a>
      </div>
    `;
    container.appendChild(box);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountScratchEmbed);
  } else {
    mountScratchEmbed();
  }
})();

// === KALKULATOR ESTIMASI JASA & BOOKING 15 MENIT (TERHUBUNG KE BOT TELEGRAM) ===
(function () {
  const typeEl = document.getElementById("calcType");
  const pagesEl = document.getElementById("calcExtraPages");
  const addonEls = document.querySelectorAll(".calc-addon");
  const totalEl = document.getElementById("calcTotalText");
  const orderBtn = document.getElementById("calcOrderBtn");

  function getBotUsername() {
    return (window.DMS_TELEGRAM_BOT || "").replace(/^@/, "").trim();
  }

  function buildTelegramUrl(startPayload, fallbackText) {
    const botUser = getBotUsername();
    if (botUser) {
      return `https://t.me/${botUser}?start=${encodeURIComponent(startPayload)}`;
    }
    return `https://t.me/DMsDev?text=${encodeURIComponent(fallbackText)}`;
  }

  function updateEstimate() {
    if (!typeEl || !totalEl || !orderBtn) return;
    const base = parseInt(typeEl.value || "0", 10);
    const pkgCodeMap = { "50000": "lp", "75000": "pf", "100000": "sq", "150000": "ct" };
    const pkgCode = pkgCodeMap[String(base)] || "pf";
    const typeName = typeEl.options[typeEl.selectedIndex]?.dataset?.name || "Website";
    const extraPages = Math.max(0, parseInt(pagesEl?.value || "0", 10));

    let addonsTotal = 0;
    const pickedAddons = [];
    const addonCodes = [];

    addonEls.forEach((cb, idx) => {
      if (cb.checked) {
        addonsTotal += parseInt(cb.value || "0", 10);
        pickedAddons.push(cb.dataset.label);
        addonCodes.push("a" + (idx + 1));
      }
    });

    const total = base + extraPages * 20000 + addonsTotal;
    const formatted = "Rp " + total.toLocaleString("id-ID");
    totalEl.textContent = formatted;

    // Payload ringkas (maks 64 karakter) untuk dibaca otomatis oleh Bot Telegram
    const addonPart = addonCodes.length ? addonCodes.join("") : "none";
    const payload = `ord_${pkgCode}_p${extraPages}_${addonPart}`;

    const fallbackMsg =
      `Halo Dimas (DMSdev), saya tertarik pesan jasa web:
` +
      `• Paket: ${typeName}
` +
      `• Tambahan Halaman: ${extraPages}
` +
      `• Fitur Tambahan: ${pickedAddons.length ? pickedAddons.join(", ") : "Standar"}
` +
      `• Estimasi Awal: ${formatted}`;

    orderBtn.href = buildTelegramUrl(payload, fallbackMsg);
  }

  if (typeEl) {
    typeEl.addEventListener("change", updateEstimate);
    if (pagesEl) pagesEl.addEventListener("input", updateEstimate);
    addonEls.forEach((cb) => cb.addEventListener("change", updateEstimate));
    updateEstimate();
  }

  const bookDate = document.getElementById("bookDate");
  const bookTime = document.getElementById("bookTime");
  const bookTopic = document.getElementById("bookTopic");
  const bookBtn = document.getElementById("bookNowBtn");

  if (bookDate && !bookDate.value) {
    const tomorrow = new Date(Date.now() + 86400000);
    bookDate.value = tomorrow.toISOString().split("T")[0];
  }

  function updateBookingLink() {
    if (!bookBtn) return;
    const d = bookDate?.value || "fleksibel";
    const t = bookTime?.value || "19:30 WIB";
    const tCode = t.replace(/[^0-9]/g, "") || "1930";
    const topic = bookTopic?.value || "Pembuatan Website";
    const topicCode = topic.toLowerCase().includes("game") ? "game" : (topic.toLowerCase().includes("rekrut") ? "chat" : "web");

    const payload = `book_${d}_${tCode}_${topicCode}`;
    const fallbackText =
      `Halo Dimas, saya ingin booking sesi diskusi 15 menit:
` +
      `• Tanggal: ${d}
` +
      `• Jam: ${t}
` +
      `• Topik: ${topic}`;

    bookBtn.href = buildTelegramUrl(payload, fallbackText);
  }

  if (bookBtn) {
    [bookDate, bookTime, bookTopic].forEach((el) => el && el.addEventListener("change", updateBookingLink));
    updateBookingLink();
  }

  // Arahkan tombol "Pesan via Telegram" di kartu layanan ke bot jika bot sudah diatur
  const botUser = getBotUsername();
  if (botUser) {
    document.querySelectorAll('a[href="https://t.me/DMsDev"]').forEach((a) => {
      if (a.textContent.toLowerCase().includes("pesan")) {
        a.href = `https://t.me/${botUser}?start=jasa`;
      }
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
    else if (href.includes("t.me/DMsDev")) eventName = "click_telegram_cta";

    if (eventName) {
      if (typeof window.va === "function") {
        window.va("event", { name: eventName, label });
      }
      try {
        const stats = JSON.parse(localStorage.getItem("dms_click_stats") || "{}");
        stats[eventName] = (stats[eventName] || 0) + 1;
        localStorage.setItem("dms_click_stats", JSON.stringify(stats));
      } catch (err) {}
    }
  });
})();
