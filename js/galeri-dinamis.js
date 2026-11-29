(function () {
  var grid = document.getElementById('photoGrid');
  if (!grid) return;
  var ph = [];
  for (var i = 0; i < 6; i++) { var sk = document.createElement('div'); sk.className = 'galeri-photo-card skeleton-card'; grid.appendChild(sk); ph.push(sk); }
  function clearSkel() { ph.forEach(function (s) { if (s.parentNode) s.parentNode.removeChild(s); }); ph = []; }
  fetch('/data/galeri.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
    .then(function (m) {
      clearSkel();
      (m.foto || []).forEach(function (f) {
        var card = document.createElement('div');
        card.className = 'galeri-photo-card';
        var img = document.createElement('img');
        img.src = '/' + f.src;
        img.alt = f.alt || 'foto';
        img.loading = 'lazy';
        img.className = 'lightbox-trigger';
        if (f.w && f.h) { img.width = f.w; img.height = f.h; }
        card.appendChild(img);
        grid.appendChild(card);
      });
    })
    .catch(function () { grid.textContent = 'Foto belum dapat dimuat.'; });
})();
