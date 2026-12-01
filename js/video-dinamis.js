(function () {
  var grid = document.getElementById('videoGrid');
  var filterBar = document.getElementById('galeriFilterBar');
  var videoWrap = document.getElementById('galeriVideoWrap');
  var audioWrap = document.getElementById('galeriAudioWrap');
  var photoWrap = document.getElementById('galeriPhotoWrap');
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function setFilter(f) {
    var showVideo = f === 'all' || f === 'video';
    var showFoto = f === 'all' || f === 'foto';
    if (videoWrap) videoWrap.style.display = showVideo ? '' : 'none';
    if (audioWrap) audioWrap.style.display = showVideo ? '' : 'none';
    if (photoWrap) photoWrap.style.display = showFoto ? '' : 'none';
    if (filterBar) Array.prototype.forEach.call(filterBar.querySelectorAll('[data-gfilter]'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-gfilter') === f);
    });
  }
  if (filterBar) filterBar.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-gfilter]');
    if (!btn) return;
    setFilter(btn.getAttribute('data-gfilter'));
  });

  function isTiktok(v) { return (v.kategori || '') === 'tiktok' || /tiktok\.com/i.test(v.url || ''); }
  function tiktokId(v) {
    var m = String(v.url || v.embedUrl || '').match(/\/video\/(\d{6,})/);
    return m ? m[1] : '';
  }
  function fallbackCard(v, title) {
    var visual = v.thumb ? '<img src="' + esc(v.thumb) + '" alt="' + title + '" loading="lazy" decoding="async">' : '<div class="video-facade-bg"></div>';
    return '<div class="video-fallback">' + visual + '<div class="video-fallback-shade"></div><div class="video-fallback-body">' +
      '<span class="card-cat">VIDEO TIKTOK</span><h5>Embed tidak tersedia</h5>' +
      '<p>Video ini tidak bisa diputar di halaman. Tonton langsung di TikTok.</p>' +
      '<a class="btn-glass" href="' + esc(v.url) + '" target="_blank" rel="noopener noreferrer">Buka di TikTok ↗</a>' +
      '</div></div>';
  }
  function card(v) {
    var title = esc(v.judul || 'Video');
    var desk = esc(v.deskripsi || '');
    var cat = esc((v.kategori || 'video').toUpperCase());
    var media = '';
    var pakaiFallback = !!v.fallback || (isTiktok(v) && !tiktokId(v));
    if (v.tipe === 'file' && v.url) {
      media = '<video controls playsinline preload="none"' + (v.thumb ? ' poster="' + esc(v.thumb) + '"' : '') + '><source src="' + esc(v.url) + '"></video>';
    } else if (pakaiFallback) {
      media = fallbackCard(v, title);
    } else if (v.embedUrl) {
      var thumb = v.thumb ? '<img src="' + esc(v.thumb) + '" alt="' + title + '" loading="lazy" decoding="async">' : '<div class="video-facade-bg"></div>';
      media = '<button type="button" class="video-facade" data-embed="' + esc(v.embedUrl) + '" data-title="' + title + '">' + thumb + '<span class="video-facade-play">▶</span></button>';
    } else if (v.url) {
      media = '<a class="btn-glass" href="' + esc(v.url) + '" target="_blank" rel="noopener noreferrer">Buka Video</a>';
    }
    var tiktokLink = (isTiktok(v) && v.url && !pakaiFallback) ? '<a class="video-tiktok-link" href="' + esc(v.url) + '" target="_blank" rel="noopener noreferrer">Buka di TikTok ↗</a>' : '';
    return '<article class="glass-card media-video-card"><div class="video-shell">' + media + '</div><div class="video-meta"><span class="card-cat">' + cat + '</span><h4>' + title + '</h4>' + (desk ? '<p>' + desk + '</p>' : '') + tiktokLink + '</div></article>';
  }

  function bindFacades(root) {
    Array.prototype.forEach.call(root.querySelectorAll('.video-facade'), function (btn) {
      btn.addEventListener('click', function () {
        var src = btn.getAttribute('data-embed');
        if (!src) return;
        var iframe = document.createElement('iframe');
        iframe.src = src + (src.indexOf('?') >= 0 ? '&' : '?') + 'autoplay=1';
        iframe.title = btn.getAttribute('data-title') || 'Video';
        iframe.loading = 'lazy';
        iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
        iframe.allowFullscreen = true;
        iframe.style.width = '100%';
        iframe.style.aspectRatio = '16/9';
        iframe.style.border = '0';
        iframe.style.display = 'block';
        btn.replaceWith(iframe);
      }, { once: true });
    });
  }

  if (!grid) return;
  fetch('/data/video.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
    .then(function (m) {
      var items = (m && m.items) || [];
      if (!items.length) {
        grid.innerHTML = '<div class="glass-card" style="padding:16px;color:var(--muted)">Belum ada video.</div>';
        return;
      }
      grid.innerHTML = items.map(card).join('');
      bindFacades(grid);
    })
    .catch(function () { grid.innerHTML = '<div class="glass-card" style="padding:16px;color:var(--muted)">Video belum dapat dimuat.</div>'; });
})();
