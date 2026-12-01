/* Animasi cyber: reveal stagger + smooth scroll ringan (Lenis/GSAP) dengan guard lite/reduced-motion/saveData. */
(function () {
  'use strict';
  var BASE = '/js/vendor/';
  var REVEAL_SEL = '.reveal, .project-card, .hub-card, .glass-card, .devlog-entry, .faq-item, .galeri-photo-card, .media-video-card, .audio-item-card, .skill-chips span, .filter-btn';
  var TEXT_SEL = 'main h1, main h2, main h3, main h4, main p, main li, main summary';
  var SKIP = '#devlogRotasi, #formMsg, #noProjectMsg, .lightbox, .toast, .hp-field, [data-no-anim], .scroll-progress, .cursor-glow, .cyber-bg';
  var s = { on: false, lenis: null, tick: null, io: null, to: null, els: [], loaded: null };

  function blocked() {
    var c = navigator.connection || {};
    return document.body.classList.contains('lite-mode') ||
      (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      !!c.saveData || /2g$/.test(c.effectiveType || '');
  }

  function loadScript(src) {
    return new Promise(function (ok, fail) {
      var el = document.createElement('script');
      el.src = src; el.async = true; el.onload = ok; el.onerror = fail;
      document.head.appendChild(el);
    });
  }
  function loadLibs(needLenis) {
    if (!s.loaded) s.loaded = loadScript(BASE + 'gsap.min.js?v=1');
    return s.loaded.then(function () {
      if (needLenis && !window.Lenis) return loadScript(BASE + 'lenis.min.js?v=1');
    });
  }

  function startLenis() {
    if (s.lenis || !window.Lenis || !window.gsap) return;
    s.lenis = new window.Lenis({ lerp: 0.1, smoothWheel: true, anchors: true });
    s.tick = function (t) { s.lenis.raf(t * 1000); };
    window.gsap.ticker.add(s.tick);
    window.gsap.ticker.lagSmoothing(0);
  }

  function uniq(list) {
    var seen = [];
    return Array.prototype.filter.call(list, function (el) {
      if (!el || seen.indexOf(el) !== -1) return false;
      if (el.closest && el.closest(SKIP)) return false;
      if (el.closest && el.closest('.liquid-nav, .floating-controls, footer')) return false;
      if (!el.textContent && !el.querySelector) return false;
      seen.push(el); return true;
    });
  }

  function prep(el, i) {
    if (el._cyberReady) return;
    el._cyberReady = true;
    el.style.opacity = '0';
    el.style.transform = 'translateY(22px)';
    el.style.transition = 'opacity .65s cubic-bezier(.22,1,.36,1), transform .65s cubic-bezier(.22,1,.36,1)';
    el.style.transitionDelay = ((i % 6) * 70) + 'ms';
    el.style.willChange = 'opacity, transform';
  }

  function show(el) {
    el.style.opacity = '1';
    el.style.transform = 'translateY(0)';
    el.classList.add('visible');
    var clear = function () { el.style.willChange = ''; };
    el.addEventListener('transitionend', clear, { once: true });
  }

  function startReveal() {
    if (s.io || !('IntersectionObserver' in window)) return;
    var nodes = uniq(document.querySelectorAll(REVEAL_SEL));
    var textNodes = uniq(document.querySelectorAll(TEXT_SEL)).filter(function (el) { return !el.closest('.reveal, .project-card, .hub-card, .glass-card'); });
    s.els = nodes.concat(textNodes);
    var vh = window.innerHeight || 800;
    s.els.forEach(function (el, i) {
      if (el.getBoundingClientRect().top > vh * 0.92) prep(el, i);
      else el.classList.add('visible');
    });
    s.io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { show(e.target); s.io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    s.els.forEach(function (el) { if (el.style.opacity === '0') s.io.observe(el); });
  }

  function clearStyles() {
    s.els.forEach(function (el) {
      el.style.opacity = ''; el.style.transform = ''; el.style.transition = ''; el.style.transitionDelay = ''; el.style.willChange = '';
    });
  }

  function stop() {
    if (!s.on) return;
    s.on = false;
    try {
      if (s.io) { s.io.disconnect(); s.io = null; }
      if (window.gsap && s.tick) window.gsap.ticker.remove(s.tick);
      if (s.lenis) { s.lenis.destroy(); s.lenis = null; }
      clearStyles();
    } catch (e) {}
    s.els = []; s.tick = null;
  }

  function start() {
    if (s.on || blocked()) return;
    s.on = true;
    var needLenis = !!(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches);
    loadLibs(needLenis).then(function () {
      if (!s.on || blocked()) { s.on = true; stop(); return; }
      try { if (needLenis) startLenis(); startReveal(); } catch (e) { stop(); }
    }).catch(function () { s.on = true; stop(); });
  }

  new MutationObserver(function () { if (blocked()) stop(); else start(); })
    .observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('dms:lite', function () { if (blocked()) stop(); else start(); });
  window.addEventListener('beforeprint', function () { clearStyles(); });

  function boot() { (window.requestIdleCallback || function (f) { setTimeout(f, 300); })(start); }
  if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot, { once: true });
})();
