const nav = document.getElementById('liquidNav');
const pill = document.getElementById('liquidPill');
const navItems = document.querySelectorAll('.nav-item');

function getActiveNavItem() {
  let active = document.querySelector('.nav-item.active');
  if (!active && navItems.length) {
    const file = window.location.pathname.split('/').pop() || 'index.html';
    active = Array.from(navItems).find(i => i.getAttribute('href') === file) || navItems[0];
    if (active) active.classList.add('active');
  }
  return active;
}

function centerNavItem(el, smooth = false) {
  if (!nav || !el) return;
  const targetScroll = el.offsetLeft - (nav.clientWidth / 2) + (el.offsetWidth / 2);
  nav.scrollTo({
    left: Math.max(0, targetScroll),
    behavior: smooth ? 'smooth' : 'auto'
  });
}

function setPillCoords(leftPos, width, instant = false) {
  if (!pill || !navItems.length) return;
  const minLeft = navItems[0].offsetLeft;
  const maxLeft = navItems[navItems.length - 1].offsetLeft;
  const safeLeft = Math.max(minLeft, Math.min(leftPos, maxLeft));

  if (instant) pill.classList.add('no-anim');
  pill.style.opacity = '1';
  pill.style.width = `${width}px`;
  pill.style.transform = `translate3d(${safeLeft - 6}px, 0, 0)`;
  if (instant) {
    void pill.offsetWidth;
    pill.classList.remove('no-anim');
  }
}

function movePill(el, instant = false) {
  if (!el || !pill) return;
  setPillCoords(el.offsetLeft, el.offsetWidth, instant);
}

function savePillOrigin(el) {
  if (!el) return;
  try {
    sessionStorage.setItem('dms_pill_from', JSON.stringify({
      left: el.offsetLeft,
      width: el.offsetWidth
    }));
  } catch (e) {}
}

function initLiquidPill() {
  const active = getActiveNavItem();
  if (!active) return;

  centerNavItem(active, false);

  let prev = null;
  try {
    const raw = sessionStorage.getItem('dms_pill_from');
    if (raw) {
      prev = JSON.parse(raw);
      sessionStorage.removeItem('dms_pill_from');
    }
  } catch (e) {}

  if (prev && typeof prev.left === 'number' && Math.abs(prev.left - active.offsetLeft) > 2) {
    setPillCoords(prev.left, prev.width, true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        movePill(active, false);
      });
    });
  } else {
    movePill(active, true);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initLiquidPill);
} else {
  initLiquidPill();
}

window.addEventListener('load', () => {
  const active = getActiveNavItem();
  if (active) {
    centerNavItem(active, false);
    movePill(active, true);
  }
});

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    const active = getActiveNavItem();
    if (active) movePill(active, true);
  });
}

window.addEventListener('resize', () => {
  const active = getActiveNavItem();
  if (active) movePill(active, true);
});

const isTouchDevice = () => window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

navItems.forEach(item => {
  item.addEventListener('mouseenter', () => {
    if (!isTouchDevice()) movePill(item, false);
  });
  item.addEventListener('click', () => {
    const current = getActiveNavItem();
    savePillOrigin(current || item);
  });
});

if (nav) {
  nav.addEventListener('mouseleave', () => {
    if (!isTouchDevice()) movePill(getActiveNavItem(), false);
  });

  let touching = false;
  let dragged = false;
  let startX = 0;
  let targetItem = null;

  function itemFromClientX(clientX) {
    const rect = nav.getBoundingClientRect();
    const contentX = clientX - rect.left + nav.scrollLeft;
    let best = navItems[0];
    let bestDist = Infinity;
    navItems.forEach(item => {
      const mid = item.offsetLeft + item.offsetWidth / 2;
      const d = Math.abs(contentX - mid);
      if (d < bestDist) {
        bestDist = d;
        best = item;
      }
    });
    return best;
  }

  nav.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    touching = true;
    dragged = false;
    startX = e.touches[0].clientX;
    targetItem = itemFromClientX(startX);
  }, { passive: true });

  nav.addEventListener('touchmove', (e) => {
    if (!touching || e.touches.length !== 1) return;
    const x = e.touches[0].clientX;
    if (Math.abs(x - startX) > 18) {
      dragged = true;
      pill.classList.add('is-dragging');
    }
    if (!dragged) return;

    const item = itemFromClientX(x);
    if (item) {
      targetItem = item;
      const rect = nav.getBoundingClientRect();
      const rawLeft = x - rect.left + nav.scrollLeft - item.offsetWidth / 2;
      const minLeft = navItems[0].offsetLeft;
      const maxLeft = navItems[navItems.length - 1].offsetLeft;
      const clampedLeft = Math.max(minLeft, Math.min(rawLeft, maxLeft));

      pill.style.opacity = '1';
      pill.style.width = `${item.offsetWidth}px`;
      pill.style.transform = `translate3d(${clampedLeft - 6}px, 0, 0) scale(1.05)`;

      if (x > rect.right - 32) nav.scrollLeft += 8;
      if (x < rect.left + 32) nav.scrollLeft -= 8;
    }
  }, { passive: true });

  nav.addEventListener('touchend', (e) => {
    if (!touching) return;
    touching = false;
    pill.classList.remove('is-dragging');

    const active = getActiveNavItem();
    if (dragged && targetItem) {
      e.preventDefault();
      movePill(targetItem, false);
      centerNavItem(targetItem, true);
      const href = targetItem.getAttribute('href');
      if (href && targetItem !== active) {
        savePillOrigin(active || targetItem);
        setTimeout(() => {
          window.location.href = href;
        }, 180);
      } else {
        movePill(active, false);
      }
    }
  }, { passive: false });

  nav.addEventListener('touchcancel', () => {
    touching = false;
    dragged = false;
    pill.classList.remove('is-dragging');
    movePill(getActiveNavItem(), false);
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
          if (!nav.matches(':hover') && !isTouchDevice()) movePill(matched, false);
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

const words = ['Web Modern', 'Game Android', 'UI Interaktif', 'Aplikasi Kreatif'];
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

filterBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    filterBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const filter = btn.dataset.filter;
    cards.forEach(card => {
      card.style.display = (filter === 'all' || card.dataset.category === filter) ? 'block' : 'none';
    });
  });
});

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
