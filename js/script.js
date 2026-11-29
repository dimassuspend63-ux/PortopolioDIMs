const nav = document.getElementById('liquidNav');
const pill = document.getElementById('liquidPill');
const navItems = document.querySelectorAll('.nav-item');

function getActiveItem() {
  let active = document.querySelector('.nav-item.active');
  if (!active && navItems.length) {
    const currentFile = window.location.pathname.split('/').pop() || 'index.html';
    active = Array.from(navItems).find(item => {
      const href = (item.getAttribute('href') || '').split('/').pop();
      return href === currentFile || (currentFile === '' && href === 'index.html');
    }) || navItems[0];
    if (active) active.classList.add('active');
  }
  return active;
}

function movePill(el, instant = false) {
  if (!el || !pill) return;
  if (instant) pill.style.transition = 'none';
  pill.style.opacity = '1';
  pill.style.width = `${el.offsetWidth}px`;
  pill.style.transform = `translate3d(${el.offsetLeft - 6}px, 0, 0)`;
  if (instant) {
    void pill.offsetWidth;
    pill.style.transition = '';
  }
}

function centerActiveNav(el, smooth = false) {
  if (!nav || !el) return;
  const targetLeft = el.offsetLeft - (nav.clientWidth / 2) + (el.offsetWidth / 2);
  nav.scrollTo({
    left: Math.max(0, targetLeft),
    behavior: smooth ? 'smooth' : 'auto'
  });
}

function syncLiquidNav(instant = true) {
  const active = getActiveItem();
  if (!active) return;
  movePill(active, instant);
  centerActiveNav(active, !instant);
}

syncLiquidNav(true);
window.addEventListener('DOMContentLoaded', () => syncLiquidNav(true));
window.addEventListener('load', () => syncLiquidNav(true));
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => syncLiquidNav(true));
}
window.addEventListener('resize', () => syncLiquidNav(true));

let touchActive = false;
let lastTouchTime = 0;

navItems.forEach(item => {
  item.addEventListener('mouseenter', () => {
    if (!touchActive && Date.now() - lastTouchTime > 450) {
      movePill(item, false);
    }
  });
  item.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      lastTouchTime = 0;
      movePill(item, false);
    }
  });
  item.addEventListener('click', () => {
    navItems.forEach(i => i.classList.remove('active'));
    item.classList.add('active');
    movePill(item, false);
  });
});

if (nav) {
  nav.addEventListener('mouseleave', () => {
    if (!touchActive && Date.now() - lastTouchTime > 450) {
      movePill(getActiveItem(), false);
    }
  });

  // Dukungan geser jari (touch drag) sekaligus mouse
  let touchMoved = false;
  let touchStartX = 0;
  let touchStartY = 0;
  let hoveredNav = null;

  function getItemAtFinger(clientX) {
    const rect = nav.getBoundingClientRect();
    const xInNav = clientX - rect.left + nav.scrollLeft;
    let nearest = navItems[0];
    let nearestDist = Infinity;
    navItems.forEach(item => {
      const center = item.offsetLeft + item.offsetWidth / 2;
      const dist = Math.abs(xInNav - center);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = item;
      }
    });
    return nearest;
  }

  nav.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    touchActive = true;
    touchMoved = false;
    lastTouchTime = Date.now();
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    hoveredNav = getItemAtFinger(touchStartX);
  }, { passive: true });

  nav.addEventListener('touchmove', (e) => {
    if (!touchActive || e.touches.length !== 1) return;
    lastTouchTime = Date.now();
    const dx = e.touches[0].clientX - touchStartX;
    const dy = e.touches[0].clientY - touchStartY;

    if (!touchMoved && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) {
      touchMoved = true;
    }
    if (!touchMoved) return;

    const candidate = getItemAtFinger(e.touches[0].clientX);
    if (candidate && candidate !== hoveredNav) {
      hoveredNav = candidate;
      movePill(candidate, false);
    }

    const rect = nav.getBoundingClientRect();
    if (e.touches[0].clientX > rect.right - 28) nav.scrollLeft += 10;
    if (e.touches[0].clientX < rect.left + 28) nav.scrollLeft -= 10;
  }, { passive: true });

  nav.addEventListener('touchend', (e) => {
    if (!touchActive) return;
    touchActive = false;
    lastTouchTime = Date.now();

    if (touchMoved && hoveredNav) {
      e.preventDefault();
      const active = getActiveItem();
      const href = hoveredNav.getAttribute('href');
      movePill(hoveredNav, false);
      centerActiveNav(hoveredNav, true);
      if (href && hoveredNav !== active) {
        setTimeout(() => {
          window.location.href = href;
        }, 160);
      }
    }
  }, { passive: false });

  nav.addEventListener('touchcancel', () => {
    touchActive = false;
    touchMoved = false;
    lastTouchTime = Date.now();
    movePill(getActiveItem(), false);
  }, { passive: true });
}

const sections = document.querySelectorAll('section[id]');
const progressBar = document.getElementById('scrollProgress');
let scrollTicking = false;

window.addEventListener('scroll', () => {
  if (!scrollTicking) {
    requestAnimationFrame(() => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (maxScroll > 0 && progressBar) {
        progressBar.style.width = `${(window.scrollY / maxScroll) * 100}%`;
      }
      let current = '';
      sections.forEach(sec => {
        if (window.scrollY >= sec.offsetTop - 220) {
          current = sec.getAttribute('id');
        }
      });
      if (current) {
        const matched = Array.from(navItems).find(i => i.dataset.section === current);
        if (matched) {
          navItems.forEach(item => item.classList.toggle('active', item === matched));
          if (nav && !nav.matches(':hover') && !touchActive) movePill(matched, false);
        }
      }
      scrollTicking = false;
    });
    scrollTicking = true;
  }
}, { passive: true });

const glow = document.getElementById('cursorGlow');
let mouseX = -500, mouseY = -500, glowTicking = false;

window.addEventListener('mousemove', e => {
  mouseX = e.clientX - 180;
  mouseY = e.clientY - 180;
  if (!glowTicking && !document.body.classList.contains('lite-mode')) {
    requestAnimationFrame(() => {
      glow.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0)`;
      glowTicking = false;
    });
    glowTicking = true;
  }
}, { passive: true });

document.querySelectorAll('.tilt-card').forEach(card => {
  card.addEventListener('mousemove', e => {
    if (document.body.classList.contains('lite-mode')) return;
    const rect = card.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    card.style.transform = `perspective(900px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 5).toFixed(2)}deg) translateY(-3px)`;
  });
  card.addEventListener('mouseleave', () => {
    card.style.transform = '';
  });
});

let langEn = false;
try { langEn = localStorage.getItem('lang') === 'en'; } catch (e) {}
const words = langEn
  ? ['Modern Web', 'Android Games', 'Interactive UI', 'Creative Apps']
  : ['Web Modern', 'Game Android', 'UI Interaktif', 'Aplikasi Kreatif'];
let wordIdx = 0, charIdx = 0, deleting = false;
const typingEl = document.getElementById('typingText');

function typeLoop() {
  const currentWord = words[wordIdx];
  typingEl.textContent = deleting
    ? currentWord.substring(0, charIdx--)
    : currentWord.substring(0, charIdx++);

  if (!deleting && charIdx > currentWord.length) {
    deleting = true;
    setTimeout(typeLoop, 1400);
    return;
  }
  if (deleting && charIdx < 0) {
    deleting = false;
    wordIdx = (wordIdx + 1) % words.length;
    charIdx = 0;
  }
  setTimeout(typeLoop, deleting ? 45 : 90);
}
if (typingEl) typeLoop();

const filterBtns = document.querySelectorAll('.filter-btn');
const cards = document.querySelectorAll('.project-card');
const searchInput = document.getElementById('projectSearch');
const noProjectMsg = document.getElementById('noProjectMsg');
let activeCategory = 'all';

function applyProjectFilters() {
  if (!cards.length) return;
  const q = searchInput ? searchInput.value.trim().toLowerCase() : '';
  let visibleCount = 0;

  cards.forEach(card => {
    const catMatch = activeCategory === 'all' || card.dataset.category === activeCategory;
    const textMatch = !q || card.textContent.toLowerCase().includes(q);
    const show = catMatch && textMatch;
    card.style.display = show ? 'block' : 'none';
    if (show) visibleCount++;
  });

  if (noProjectMsg) {
    noProjectMsg.style.display = visibleCount === 0 ? 'block' : 'none';
  }
}

filterBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    filterBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeCategory = btn.dataset.filter || 'all';
    applyProjectFilters();
  });
});

if (searchInput) {
  searchInput.addEventListener('input', applyProjectFilters);
}

const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightboxImg');
document.querySelectorAll('.lightbox-trigger').forEach(img => {
  img.addEventListener('click', () => {
    lightboxImg.src = img.src;
    lightbox.classList.add('open');
  });
});
lightbox.addEventListener('click', () => lightbox.classList.remove('open'));

const tracks = [
  { name: 'Space', src: 'assets/audio/space.mp3' }
  // Tambah lagu baru di sini, contoh:
  // { name: 'Theme 2', src: 'assets/audio/theme2.mp3' }
];
let trackIdx = 0;
const audio = document.getElementById('bgAudio');
const audioToggle = document.getElementById('audioToggle');
const audioLabel = document.getElementById('audioLabel');
const trackSwitch = document.getElementById('trackSwitch');
const trackName = document.getElementById('trackName');

if (tracks.length < 2) trackSwitch.style.display = 'none';

audioToggle.addEventListener('click', () => {
  if (audio.paused) {
    audio.play().then(() => {
      audioToggle.classList.add('active');
      audioLabel.textContent = 'Audio: On';
    }).catch(() => {});
  } else {
    audio.pause();
    audioToggle.classList.remove('active');
    audioLabel.textContent = 'Audio: Off';
  }
});

trackSwitch.addEventListener('click', () => {
  const wasPlaying = !audio.paused;
  trackIdx = (trackIdx + 1) % tracks.length;
  audio.src = tracks[trackIdx].src;
  trackName.textContent = tracks[trackIdx].name;
  if (wasPlaying) audio.play().catch(() => {});
});

const liteToggle = document.getElementById('liteToggle');
const liteLabel = document.getElementById('liteLabel');
const bgVideo = document.getElementById('bgVideo');

function setLite(on, save = true) {
  document.body.classList.toggle('lite-mode', on);
  liteToggle.classList.toggle('active', on);
  liteLabel.textContent = on ? 'Mode Ringan: On' : 'Mode Ringan: Off';
  if (save) {
    try { localStorage.setItem('lite', on ? '1' : '0'); } catch (e) {}
  }
  if (on) {
    bgVideo.pause();
  } else {
    if (!bgVideo.getAttribute('src')) bgVideo.src = bgVideo.dataset.src;
    bgVideo.play().catch(() => {});
  }
}

liteToggle.addEventListener('click', () => {
  setLite(!document.body.classList.contains('lite-mode'));
});

// Otomatis aktif di HP lemah / hemat data, kecuali pengguna sudah memilih sendiri.
let savedLite = null;
try { savedLite = localStorage.getItem('lite'); } catch (e) {}
const weakDevice =
  (navigator.connection && navigator.connection.saveData) ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
  (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
  (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
setLite(savedLite !== null ? savedLite === '1' : !!weakDevice, false);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    bgVideo.pause();
  } else if (!document.body.classList.contains('lite-mode')) {
    bgVideo.play().catch(() => {});
  }
});

const copyBtn = document.getElementById('copyEmailBtn');
const toast = document.getElementById('toast');
if (copyBtn) copyBtn.addEventListener('click', () => {
  if (navigator.clipboard) navigator.clipboard.writeText(copyBtn.dataset.email).catch(() => {});
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2500);
});

const observer = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (entry.isIntersecting) entry.target.classList.add('visible');
  });
}, { threshold: 0.1 });

document.querySelectorAll('.reveal').forEach(el => observer.observe(el));

document.addEventListener('click', e => {
  if (e.target.classList.contains('lightbox-trigger')) {
    const lb = document.getElementById('lightbox');
    const lbImg = document.getElementById('lightboxImg');
    if (lb && lbImg) {
      lbImg.src = e.target.src;
      lb.classList.add('open');
    }
  }
});

// Lanjutkan musik saat pindah halaman
(function () {
  let st = null;
  try { st = JSON.parse(sessionStorage.getItem('audioState')); } catch (e) {}
  if (st && st.on) {
    trackIdx = Math.min(st.idx || 0, tracks.length - 1);
    audio.src = tracks[trackIdx].src;
    trackName.textContent = tracks[trackIdx].name;
    audio.addEventListener('loadedmetadata', () => { if (st.t) audio.currentTime = st.t; }, { once: true });
    audio.play().then(() => {
      audioToggle.classList.add('active');
      audioLabel.textContent = 'Audio: On';
    }).catch(() => {});
  }
  window.addEventListener('pagehide', () => {
    try {
      sessionStorage.setItem('audioState', JSON.stringify({ on: !audio.paused, t: audio.currentTime, idx: trackIdx }));
    } catch (e) {}
  });
})();


// === PROTEKSI ANTI-SPAM FORMULIR ===
(function () {
  const loadedAt = Date.now();
  let lastSubmitAt = 0;

  document.querySelectorAll('form').forEach(form => {
    form.addEventListener('submit', (e) => {
      const hp = form.querySelector('input[name="website_url"]');
      const now = Date.now();
      if ((hp && hp.value.trim() !== '') || (now - loadedAt < 2000) || (now - lastSubmitAt < 5000)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return false;
      }
      lastSubmitAt = now;
    }, true);
  });
})();
