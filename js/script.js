const nav = document.getElementById('liquidNav');
const pill = document.getElementById('liquidPill');
const navItems = document.querySelectorAll('.nav-item');

function movePill(el) {
  if (!el || !pill) return;
  pill.style.width = `${el.offsetWidth}px`;
  pill.style.transform = `translate3d(${el.offsetLeft - 6}px, 0, 0)`;
}

window.addEventListener('load', () => {
  movePill(document.querySelector('.nav-item.active') || navItems[0]);
});

window.addEventListener('resize', () => {
  movePill(document.querySelector('.nav-item.active') || navItems[0]);
});

navItems.forEach(item => {
  item.addEventListener('mouseenter', () => movePill(item));
  item.addEventListener('click', () => {
    navItems.forEach(i => i.classList.remove('active'));
    item.classList.add('active');
    movePill(item);
  });
});

nav.addEventListener('mouseleave', () => {
  movePill(document.querySelector('.nav-item.active') || navItems[0]);
});

const sections = document.querySelectorAll('section[id]');
const progressBar = document.getElementById('scrollProgress');
let scrollTicking = false;

window.addEventListener('scroll', () => {
  if (!scrollTicking) {
    requestAnimationFrame(() => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (maxScroll > 0) {
        progressBar.style.width = `${(window.scrollY / maxScroll) * 100}%`;
      }
      let current = '';
      sections.forEach(sec => {
        if (window.scrollY >= sec.offsetTop - 220) {
          current = sec.getAttribute('id');
        }
      });
      if (current) {
        navItems.forEach(item => {
          item.classList.toggle('active', item.dataset.section === current);
        });
        const active = document.querySelector('.nav-item.active');
        if (active && !nav.matches(':hover')) movePill(active);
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


// === ANDROID TOUCH-FOLLOW LIQUID GLASS ===
(function () {
  if (!nav || !pill || !navItems.length) return;

  let isTouching = false;
  let hasDragged = false;
  let startX = 0;
  let hoveredItem = null;

  function findItemAtX(clientX) {
    const navRect = nav.getBoundingClientRect();
    const relX = clientX - navRect.left + nav.scrollLeft;
    let closest = navItems[0];
    let minDist = Infinity;

    navItems.forEach((item) => {
      const center = item.offsetLeft + item.offsetWidth / 2;
      const dist = Math.abs(relX - center);
      if (dist < minDist) {
        minDist = dist;
        closest = item;
      }
    });
    return closest;
  }

  nav.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    isTouching = true;
    hasDragged = false;
    startX = e.touches[0].clientX;
    hoveredItem = findItemAtX(startX);
  }, { passive: true });

  nav.addEventListener('touchmove', (e) => {
    if (!isTouching || e.touches.length !== 1) return;
    const x = e.touches[0].clientX;
    if (Math.abs(x - startX) > 6) {
      hasDragged = true;
      pill.classList.add('is-dragging');
    }
    if (!hasDragged) return;

    const target = findItemAtX(x);
    if (target) {
      hoveredItem = target;
      const navRect = nav.getBoundingClientRect();
      const rawLeft = x - navRect.left + nav.scrollLeft - target.offsetWidth / 2;
      const maxLeft = nav.scrollWidth - target.offsetWidth - 6;
      const clampedLeft = Math.max(6, Math.min(rawLeft, maxLeft));

      pill.style.width = `${target.offsetWidth}px`;
      pill.style.transform = `translate3d(${clampedLeft - 6}px, 0, 0) scale(1.06)`;
    }
  }, { passive: true });

  function finishTouch() {
    if (!isTouching) return;
    isTouching = false;
    pill.classList.remove('is-dragging');

    const activeEl = document.querySelector('.nav-item.active') || navItems[0];
    if (hasDragged && hoveredItem) {
      movePill(hoveredItem, false);
      const href = hoveredItem.getAttribute('href');
      if (href && !hoveredItem.classList.contains('active')) {
        try {
          sessionStorage.setItem('dms_pill_from', JSON.stringify({
            left: hoveredItem.offsetLeft,
            width: hoveredItem.offsetWidth
          }));
        } catch (err) {}
        setTimeout(() => {
          window.location.href = href;
        }, 140);
      } else {
        movePill(activeEl, false);
      }
    } else {
      movePill(activeEl, false);
    }
  }

  nav.addEventListener('touchend', finishTouch, { passive: true });
  nav.addEventListener('touchcancel', finishTouch, { passive: true });
})();
