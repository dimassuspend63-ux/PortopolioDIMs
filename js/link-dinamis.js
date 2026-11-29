(function () {
  if (!document.querySelector('[data-link]')) return;
  var OK = /^(https?:\/\/|mailto:|tel:)/i;
  function safe(u) { return !/[\x00-\x20\\]/.test(u) && (OK.test(u) || (u.indexOf('//') !== 0 && u.split(/[\/?#]/)[0].indexOf(':') === -1)); }
  fetch('/data/link.json', { cache: 'no-cache' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (m) {
      if (!m || !m.items) return;
      m.items.forEach(function (it) {
        if (typeof it.url !== 'string' || !it.url || it.url === it.orig || !safe(it.url)) return;
        var el = document.querySelector('[data-link="' + it.id + '"]');
        if (el) el.setAttribute('href', it.url);
      });
    })
    .catch(function () {});
})();
