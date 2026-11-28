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


// === SEAMLESS LIQUID GLASS PILL ACROSS PAGES ===
(function () {
  const nav = document.getElementById("liquidNav");
  const pill = document.getElementById("liquidPill");
  if (!nav || !pill) return;

  const items = nav.querySelectorAll(".nav-item");
  const activeItem = nav.querySelector(".nav-item.active");

  function getMetrics(el) {
    return {
      left: el.offsetLeft,
      width: el.offsetWidth,
      scrollLeft: nav.scrollLeft
    };
  }

  function applyMetrics(m, instant) {
    if (instant) pill.classList.add("no-anim");
    pill.style.left = m.left + "px";
    pill.style.width = m.width + "px";
    pill.style.transform = "translateX(0)";
    if (instant) {
      void pill.offsetWidth;
      pill.classList.remove("no-anim");
    }
  }

  items.forEach((item) => {
    item.addEventListener("click", () => {
      try {
        sessionStorage.setItem("dms_prev_pill", JSON.stringify(getMetrics(item)));
        sessionStorage.setItem("dms_from_nav", "1");
      } catch (e) {}
    });
  });

  function syncPill() {
    if (!activeItem) return;
    let prev = null;
    let fromNav = false;
    try {
      fromNav = sessionStorage.getItem("dms_from_nav") === "1";
      const raw = sessionStorage.getItem("dms_prev_pill");
      if (raw) prev = JSON.parse(raw);
      sessionStorage.removeItem("dms_from_nav");
    } catch (e) {}

    const target = getMetrics(activeItem);
    if (fromNav && prev && typeof prev.left === "number") {
      applyMetrics(prev, true);
      requestAnimationFrame(() => {
        applyMetrics(target, false);
      });
    } else {
      applyMetrics(target, true);
    }

    if (activeItem.scrollIntoView) {
      activeItem.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", syncPill);
  } else {
    syncPill();
  }
  window.addEventListener("load", () => {
    if (activeItem) applyMetrics(getMetrics(activeItem), true);
  });
})();
