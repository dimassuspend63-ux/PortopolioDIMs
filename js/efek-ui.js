/* Efek UI: ripple tombol, sorotan RGB mengikuti kursor, shimmer saat gambar dimuat. Mati di Mode Ringan. */
(function () {
  var BTN = '.btn-primary,.btn-glass,.btn-download,.btn-support,.filter-btn,.control-pill';
  var CARD = '.project-card,.hub-card,.tilt-card';
  var IMG = '.project-card img,.galeri-photo-card img,.detail-card img';
  function lite() { return document.body.classList.contains('lite-mode'); }

  document.addEventListener('pointerdown', function (e) {
    if (lite() || e.button > 0 || !e.target.closest) return;
    var b = e.target.closest(BTN);
    if (!b || b.disabled) return;
    var r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2;
    var s = document.createElement('span');
    s.className = 'ui-ripple';
    s.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px';
    b.appendChild(s);
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 650);
  }, { passive: true });

  var raf = 0;
  document.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' || raf || lite() || !e.target.closest) return;
    var c = e.target.closest(CARD);
    if (!c) return;
    raf = requestAnimationFrame(function () {
      raf = 0;
      var r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  }, { passive: true });

  function track(img) {
    if (img.dataset.skel || (img.complete && img.naturalWidth)) return;
    img.dataset.skel = '1';
    img.classList.add('img-skel');
    var done = function () { img.classList.remove('img-skel'); };
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  }
  function scan(root) { if (root && root.querySelectorAll) root.querySelectorAll(IMG).forEach(track); }
  scan(document);
  new MutationObserver(function (ms) {
    ms.forEach(function (m) {
      m.addedNodes.forEach(function (n) {
        if (n.nodeType !== 1) return;
        if (n.matches && n.matches(IMG)) track(n);
        scan(n);
      });
    });
  }).observe(document.body, { childList: true, subtree: true });
})();
