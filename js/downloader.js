(function () {
  'use strict';

  var roots = document.querySelectorAll('[data-dl]');
  if (!roots.length) return;

  for (var r = 0; r < roots.length; r++) {
    initDownloader(roots[r]);
  }

  function initDownloader(root) {
    var mode = root.getAttribute('data-mode') || 'public';
    var isOwner = mode === 'owner';

    var tabs = root.querySelectorAll('.dl-tab');
    var input = root.querySelector('.dl-input');
    var btnPaste = root.querySelector('.dl-btn-paste');
    var btnClear = root.querySelector('.dl-btn-clear');
    var btnCheck = root.querySelector('.dl-btn-primary');
    var errorBox = root.querySelector('.dl-error');
    var resultBox = root.querySelector('.dl-result');
    var thumb = root.querySelector('.dl-thumb');
    var videoTitle = root.querySelector('.dl-video-title');
    var durationEl = root.querySelector('.dl-duration');
    var authorEl = root.querySelector('.dl-author');
    var platformBadge = root.querySelector('.dl-platform-badge');
    var formatsBox = root.querySelector('.dl-formats');
    var btnText = btnCheck ? btnCheck.querySelector('.dl-btn-text') : null;
    var spinner = btnCheck ? btnCheck.querySelector('.dl-spinner') : null;

    var currentPlatform = 'tiktok';
    var checking = false;

    function showError(msg) {
      errorBox.textContent = msg;
      errorBox.hidden = false;
      resultBox.hidden = true;
    }

    function clearError() {
      errorBox.textContent = '';
      errorBox.hidden = true;
    }

    function setChecking(on) {
      checking = on;
      if (btnCheck) {
        btnCheck.disabled = on;
        if (btnText) btnText.hidden = on;
        if (spinner) spinner.hidden = !on;
      }
      if (btnPaste) btnPaste.disabled = on;
      if (btnClear) btnClear.disabled = on;
      if (input) input.disabled = on;
      for (var i = 0; i < tabs.length; i++) {
        tabs[i].disabled = on;
      }
    }

    function formatDuration(seconds) {
      var s = parseInt(seconds, 10) || 0;
      var m = Math.floor(s / 60);
      var sec = s % 60;
      return m + ':' + (sec < 10 ? '0' : '') + sec;
    }

    function formatSize(bytes) {
      if (!bytes || bytes === '0') return '';
      var b = parseFloat(bytes);
      if (isNaN(b)) return '';
      if (b < 1024) return b + ' B';
      if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
      return (b / (1024 * 1024)).toFixed(1) + ' MB';
    }

    function validateUrl(url, platform) {
      try {
        var u = new URL(url);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
        var host = u.hostname.toLowerCase();
        if (platform === 'tiktok') {
          return host === 'tiktok.com' || host.endsWith('.tiktok.com');
        } else if (platform === 'youtube') {
          return host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be';
        }
        return false;
      } catch (e) {
        return false;
      }
    }

    function switchTab(platform) {
      currentPlatform = platform;
      for (var i = 0; i < tabs.length; i++) {
        var tab = tabs[i];
        var isActive = tab.getAttribute('data-platform') === platform;
        tab.classList.toggle('active', isActive);
        tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
      }
      clearError();
      resultBox.hidden = true;
      if (input) input.value = '';
    }

    function renderFormats(formats) {
      formatsBox.innerHTML = '';
      if (!formats || !formats.length) return;

      for (var i = 0; i < formats.length; i++) {
        var f = formats[i];
        var link = document.createElement('a');
        link.className = 'dl-format-btn';
        link.href = f.downloadUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.setAttribute('role', 'listitem');

        var left = document.createElement('div');
        left.className = 'dl-format-left';

        var iconWrap = document.createElement('div');
        iconWrap.className = 'dl-format-icon';
        var ext = (f.ext || 'mp4').toLowerCase();
        if (ext === 'mp3') {
          iconWrap.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
        } else {
          iconWrap.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
        }
        left.appendChild(iconWrap);

        var info = document.createElement('div');
        info.className = 'dl-format-info';

        var quality = document.createElement('div');
        quality.className = 'dl-format-quality';
        quality.textContent = f.quality || '';
        info.appendChild(quality);

        var extEl = document.createElement('div');
        extEl.className = 'dl-format-ext';
        extEl.textContent = ext;
        info.appendChild(extEl);

        left.appendChild(info);
        link.appendChild(left);

        if (f.size) {
          var sizeEl = document.createElement('div');
          sizeEl.className = 'dl-format-size';
          sizeEl.textContent = formatSize(f.size);
          link.appendChild(sizeEl);
        }

        formatsBox.appendChild(link);
      }
    }

    function renderResult(data) {
      if (data.thumbnail) { thumb.src = data.thumbnail; thumb.style.display = 'block'; } else { thumb.removeAttribute('src'); thumb.style.display = 'none'; }
      thumb.alt = data.title || 'Video thumbnail';
      videoTitle.textContent = data.title || '';
      durationEl.textContent = data.duration ? formatDuration(data.duration) : '';
      authorEl.textContent = data.author ? '@' + data.author : '';
      platformBadge.textContent = (data.platform || 'tiktok').toUpperCase();
      platformBadge.setAttribute('data-platform', data.platform || 'tiktok');
      renderFormats(data.formats);
      resultBox.hidden = false;
      errorBox.hidden = true;
    }

    function doCheck() {
      var url = input ? input.value.trim() : '';
      if (!url) {
        showError('Masukkan link video terlebih dahulu.');
        return;
      }

      if (!validateUrl(url, currentPlatform)) {
        var msg = currentPlatform === 'tiktok'
          ? 'Link TikTok tidak valid. Gunakan link dari tiktok.com atau vt.tiktok.com.'
          : 'Link YouTube tidak valid. Gunakan link dari youtube.com atau youtu.be.';
        showError(msg);
        return;
      }

      if (currentPlatform === 'youtube' && mode === 'public') {
        showError('Fitur YouTube belum tersedia untuk publik (Coming Soon). Gunakan link TikTok.');
        return;
      }

      clearError();
      setChecking(true);

      var body = { url: url, platform: currentPlatform };
      var headers = { 'Content-Type': 'application/json' };

      if (isOwner && currentPlatform === 'youtube') {
        var pw = '';
        try { pw = sessionStorage.getItem('own') || ''; } catch (e) {}
        if (!pw) {
          try { pw = sessionStorage.getItem('adm') || ''; } catch (e) {}
        }
        if (!pw) {
          var pwInput = document.getElementById('pw');
          if (pwInput) pw = pwInput.value || '';
        }
        if (pw) {
          headers['X-Admin-Password'] = pw;
        }
      }

      var controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var fetchTimer = controller ? setTimeout(function () { controller.abort(); }, 15000) : null;
      fetch('/api/download', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(body),
        signal: controller ? controller.signal : undefined
      }).then(function (res) {
        if (fetchTimer) clearTimeout(fetchTimer);
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) {
            var msg = data.message || 'Gagal (' + res.status + ')';
            throw new Error(msg);
          }
          return data;
        });
      }).then(function (data) {
        if (data.success && data.formats && data.formats.length) {
          renderResult(data);
        } else {
          showError(data.message || 'Tidak ada format unduhan yang tersedia.');
        }
      }).catch(function (err) {
        if (fetchTimer) clearTimeout(fetchTimer);
        if (err && err.name === 'AbortError') {
          showError('Permintaan melebihi batas waktu (timeout). Coba lagi.');
        } else {
          showError((err && err.message) || 'Terjadi kesalahan, coba lagi.');
        }
      }).then(function () {
        setChecking(false);
      });
    }

    function pasteFromClipboard() {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        showError('Izin clipboard ditolak, tempel manual dengan tahan lalu Tempel');
        return;
      }
      navigator.clipboard.readText().then(function (text) {
        if (input) {
          input.value = text.trim();
          input.focus();
        }
      }).catch(function () {
        showError('Izin clipboard ditolak, tempel manual dengan tahan lalu Tempel');
      });
    }

    function clearInput() {
      if (input) {
        input.value = '';
        input.focus();
      }
      clearError();
      resultBox.hidden = true;
    }

    for (var i = 0; i < tabs.length; i++) {
      (function (tab) {
        tab.addEventListener('click', function () {
          if (tab.disabled) return;
          var platform = tab.getAttribute('data-platform');
          if (platform === 'youtube' && mode === 'public') {
            showError('Fitur YouTube belum tersedia untuk publik (Coming Soon). Gunakan link TikTok.');
            return;
          }
          switchTab(platform);
        });
      })(tabs[i]);
    }

    if (btnCheck) btnCheck.addEventListener('click', doCheck);
    if (btnPaste) btnPaste.addEventListener('click', pasteFromClipboard);
    if (btnClear) btnClear.addEventListener('click', clearInput);
    if (input) {
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          doCheck();
        }
      });
    }

    if (true) {
      var ytTab = root.querySelector('.dl-tab[data-platform="youtube"]');
      if (ytTab) {
        ytTab.disabled = true;
        ytTab.setAttribute('aria-disabled', 'true');
      }
    }
  }
})();

(function () {
  var soonMsg = 'Downloader YouTube sedang Coming Soon (belum ada server gratis yang stabil). Gunakan TikTok.';
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('button, [role="tab"], a') : null;
    if (!btn) return;
    var label = ((btn.dataset && btn.dataset.platform) || btn.id || btn.textContent || '').toLowerCase();
    if (label.indexOf('youtube') !== -1 || label.indexOf('yt') !== -1) {
      var box = btn.closest ? btn.closest('#viewDownloader, #downloader, .downloader-wrap, .card, section, form, body') : document.body;
      if (box && (box.id === 'viewDownloader' || box.id === 'downloader' || /downloader/i.test(box.className || ''))) {
        e.preventDefault();
        e.stopPropagation();
        if (btn.tagName === 'BUTTON') {
          btn.disabled = true;
          btn.setAttribute('aria-disabled', 'true');
          if (btn.textContent.indexOf('Coming Soon') === -1) {
            btn.textContent = btn.textContent.trim() + ' (Coming Soon)';
          }
        }
        var errEl = box.querySelector('.dl-error, .error-msg, [role="alert"]');
        if (errEl) {
          errEl.textContent = soonMsg;
          errEl.style.display = 'block';
        } else {
          alert(soonMsg);
        }
      }
    }
  }, true);
})();
