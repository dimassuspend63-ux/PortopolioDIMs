(function () {
  var e = document.createElement('script');
  e.src = '/js/efek-ui.js?v=2'; e.defer = true;
  document.head.appendChild(e);
})();
(function () {
  var s = document.createElement('script');
  s.src = '/js/bahasa.js?v=1'; s.defer = true;
  document.head.appendChild(s);
})();
(function () {
  if (!document.querySelector('[data-teks]')) return;
  fetch('/data/teks.json', { cache: 'no-cache' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (m) {
      if (!m || !m.items) return;
      m.items.forEach(function (it) {
        if (typeof it.text !== 'string' || !it.text || it.text === it.orig) return;
        var el = document.querySelector('[data-teks="' + it.id + '"]');
        if (el) el.textContent = it.text;
      });
    })
    .catch(function () {});
})();
