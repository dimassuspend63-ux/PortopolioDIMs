/* Animasi tambahan: Lenis (smooth scroll desktop) + GSAP (teks muncul bertahap saat scroll).
   Dimuat malas setelah halaman selesai; tidak dimuat di Mode Ringan, kurangi gerakan, hemat data, atau jaringan 2G. */
(function () {
  'use strict';
  var BASE = '/js/vendor/';
  var SEL = 'main h1, main h2, main h3, main h4, main p, main li, main summary';
  var SKIP = '#devlogRotasi, #formMsg, #noProjectMsg, .lightbox, .toast, .hp-field, [data-no-anim]';
  var s = { on: false, lenis: null, tick: null, io: null, els: [], loaded: null };

  function blocked() {
    var c = navigator.connection || {};
    return document.body.classList.contains('lite-mode') ||
      (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      !!c.saveData || /2g$/.test(c.effectiveType || '');
  }

  function loadScript(src) {
    return new Promise(function (ok, fail) {
      var el = document.createElement('script');
      el.src = src; el.async = true;
      el.onload = ok; el.onerror = fail;
      document.head.appendChild(el);
    });
  }

  function loadLibs(needLenis) {
    if (!s.loaded) {
      s.loaded = loadScript(BASE + 'gsap.min.js?v=1');
    }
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

  var HIDE = { opacity: 0, y: 20 };

  function hide(el) {
    window.gsap.killTweensOf(el);
    window.gsap.set(el, HIDE);
    el._ah = true;
  }

  // Teks muncul saat masuk layar dan disembunyikan lagi saat keluar layar,
  // jadi animasinya main ulang tiap kali dilihat (scroll turun maupun naik).
  function startReveal() {
    if (s.io || !window.gsap || !('IntersectionObserver' in window)) return;
    var vh = window.innerHeight || 800;
    var list = Array.prototype.filter.call(document.querySelectorAll(SEL), function (el) {
      return !el.closest(SKIP) && el.textContent.trim();
    });
    if (!list.length) return;
    s.els = list;
    list.forEach(function (el) {
      el._ah = false;
      // Yang sudah terlihat saat halaman dibuka dibiarkan, supaya tidak berkedip.
      if (el.getBoundingClientRect().top > vh * 0.92) hide(el);
    });
    s.io = new IntersectionObserver(function (entries) {
      var show = [];
      entries.forEach(function (e) {
        var el = e.target;
        if (e.isIntersecting) {
          if (el._ah) { el._ah = false; show.push(el); }
        } else if (!el._ah) {
          hide(el);
        }
      });
      if (show.length) {
        window.gsap.killTweensOf(show);
        window.gsap.to(show, {
          opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.07,
          clearProps: 'opacity,transform', overwrite: 'auto'
        });
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });
    list.forEach(function (el) { s.io.observe(el); });
  }

  function stop() {
    if (!s.on) return;
    s.on = false;
    try {
      if (s.io) { s.io.disconnect(); s.io = null; }
      if (window.gsap) {
        window.gsap.killTweensOf(s.els);
        window.gsap.set(s.els, { clearProps: 'opacity,transform' });
        s.els.forEach(function (el) { el._ah = false; });
        if (s.tick) window.gsap.ticker.remove(s.tick);
      }
      if (s.lenis) { s.lenis.destroy(); s.lenis = null; }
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

  window.addEventListener('beforeprint', function () {
    if (window.gsap && s.els.length) window.gsap.set(s.els, { clearProps: 'opacity,transform' });
  });

  new MutationObserver(function () { if (blocked()) stop(); else start(); })
    .observe(document.body, { attributes: true, attributeFilter: ['class'] });

  function boot() { (window.requestIdleCallback || function (f) { setTimeout(f, 300); })(start); }
  if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot, { once: true });
})();
