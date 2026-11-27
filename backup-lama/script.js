const nav = document.getElementById('liquidNav');
const pill = document.getElementById('liquidPill');
const navItems = document.querySelectorAll('.nav-item');

function movePill(el) {
  if (!el || !pill) return;
  pill.style.width = `${el.offsetWidth}px`;
  pill.style.transform = `translateX(${el.offsetLeft - 6}px)`;
}

window.addEventListener('load', () => {
  const active = document.querySelector('.nav-item.active') || navItems[0];
  movePill(active);
});

window.addEventListener('resize', () => {
  const active = document.querySelector('.nav-item.active') || navItems[0];
  movePill(active);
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
  const active = document.querySelector('.nav-item.active') || navItems[0];
  movePill(active);
});

const sections = document.querySelectorAll('section[id]');
window.addEventListener('scroll', () => {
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
});

const glow = document.getElementById('cursorGlow');
window.addEventListener('mousemove', e => {
  glow.style.left = `${e.clientX}px`;
  glow.style.top = `${e.clientY}px`;
});

const words = ['Web Modern', 'Game Android', 'UI Interaktif', 'Aplikasi Kreatif'];
let wordIdx = 0;
let charIdx = 0;
let deleting = false;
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
typeLoop();

const filterBtns = document.querySelectorAll('.filter-btn');
const cards = document.querySelectorAll('.project-card');

filterBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    filterBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const filter = btn.dataset.filter;
    cards.forEach(card => {
      const show = filter === 'all' || card.dataset.category === filter;
      card.style.display = show ? 'block' : 'none';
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

const audio = document.getElementById('bgAudio');
const audioToggle = document.getElementById('audioToggle');
const audioLabel = document.getElementById('audioLabel');

audioToggle.addEventListener('click', () => {
  if (audio.paused) {
    audio.play();
    audioToggle.classList.add('playing');
    audioLabel.textContent = 'Audio: On';
  } else {
    audio.pause();
    audioToggle.classList.remove('playing');
    audioLabel.textContent = 'Audio: Off';
  }
});

const copyBtn = document.getElementById('copyEmailBtn');
const toast = document.getElementById('toast');
copyBtn.addEventListener('click', () => {
  navigator.clipboard.writeText(copyBtn.dataset.email);
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2500);
});

const observer = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (entry.isIntersecting) entry.target.classList.add('visible');
  });
}, { threshold: 0.12 });

document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
