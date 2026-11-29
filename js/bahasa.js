(function () {
  var lang = 'id';
  try { lang = localStorage.getItem('lang') === 'en' ? 'en' : 'id'; } catch (e) {}

  var box = document.querySelector('.floating-controls');
  if (box) {
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'langToggle'; b.className = 'control-pill';
    b.title = lang === 'en' ? 'Bahasa Indonesia' : 'English';
    b.textContent = lang === 'en' ? '🌐 EN' : '🌐 ID';
    b.onclick = function () {
      try { localStorage.setItem('lang', lang === 'en' ? 'id' : 'en'); } catch (e) {}
      location.reload();
    };
    box.insertBefore(b, box.firstChild);
  }
  if (lang !== 'en') return;

  var D = {}, SKIP = { SCRIPT: 1, STYLE: 1, CODE: 1, PRE: 1, TEXTAREA: 1 };
  var ATTR = ['placeholder', 'aria-label', 'title', 'alt'];
  var PREFIX = [[/^Mode Ringan:/, 'Light Mode:'], [/^Warna:/, 'Color:']];
  function norm(s) { return s.replace(/\s+/g, ' ').trim(); }

  function tr(k) {
    if (Object.prototype.hasOwnProperty.call(D, k)) return D[k];
    if (k.indexOf('PageSpeed mobile') === 0) {
      return k.replace('Performa', 'Performance').replace('Aksesibilitas', 'Accessibility').replace('Praktik Terbaik', 'Best Practices');
    }
    for (var i = 0; i < PREFIX.length; i++) if (PREFIX[i][0].test(k)) return k.replace(PREFIX[i][0], PREFIX[i][1]);
    return null;
  }
  function doText(n) {
    var p = n.parentNode;
    if (!p || SKIP[p.tagName]) return;
    var v = n.nodeValue;
    if (!v || !v.trim()) return;
    var k = norm(v), t = tr(k);
    if (t == null || t === k) return;
    n.nodeValue = /^\s*/.exec(v)[0] + t + /\s*$/.exec(v)[0];
  }
  function walk(n) {
    if (n.nodeType === 3) return doText(n);
    if (n.nodeType !== 1 || SKIP[n.tagName]) return;
    ATTR.forEach(function (a) {
      var v = n.getAttribute(a);
      if (v) { var t = tr(norm(v)); if (t != null && t !== v) n.setAttribute(a, t); }
    });
    for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
  }

  fetch('/data/teks-en.json', { cache: 'no-cache' })
    .then(function (r) { return r.ok ? r.json() : {}; })
    .then(function (d) {
      D = d || {};
      document.documentElement.lang = 'en';
      var t = tr(norm(document.title)); if (t) document.title = t;
      walk(document.body);
      new MutationObserver(function (ms) {
        ms.forEach(function (m) {
          if (m.type === 'characterData') doText(m.target);
          else m.addedNodes.forEach(walk);
        });
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
      window.dispatchEvent(new Event('resize'));
    })
    .catch(function () {});
})();
