(function () {
  var grid = document.getElementById('photoGrid');
  if (!grid) return;
  fetch('/data/galeri.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
    .then(function (m) {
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
