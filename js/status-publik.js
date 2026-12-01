(function () {
  var box = document.getElementById('adminStatusBadgePublic');
  if (!box) return;
  function show(online) {
    box.textContent = online ? 'Admin Online' : 'Admin Offline';
    box.className = 'public-status-badge ' + (online ? 'on' : 'off');
    box.setAttribute('aria-label', online ? 'Admin sedang online' : 'Admin sedang offline');
  }
  var cacheKey = 'dms_status_publik';
  try {
    var cached = JSON.parse(sessionStorage.getItem(cacheKey) || 'null');
    if (cached && typeof cached.online === 'boolean') show(cached.online);
  } catch (e) {}
  function fetchStatus() {
    return fetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'status_public' }),
      cache: 'no-store'
    }).then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
      .then(function (j) {
        var online = !!(j && j.admin && j.admin.online);
        show(online);
        try { sessionStorage.setItem(cacheKey, JSON.stringify({ online: online, at: Date.now() })); } catch (e) {}
      }).catch(function () {});
  }
  fetchStatus();
  setInterval(fetchStatus, 60000);
})();
