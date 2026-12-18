(() => {
  const STORAGE_KEY = 'dms_bug_radar';
  const SESSION_KEY = 'dms_radar_session';
  const MAX_LOGS = 25;

  const params = new URLSearchParams(location.search);
  if (params.get('radar') === '1') {
    sessionStorage.setItem(SESSION_KEY, '1');
  } else if (params.get('radar') === '0') {
    sessionStorage.removeItem(SESSION_KEY);
  }

  const isAllowedPage = () => {
    const p = (location.pathname || '').toLowerCase();
    const isCekbug = p.includes('cekbug.html');
    const isAdmin = p.includes('admin.html') && !document.body.classList.contains('biasa');
    return isCekbug || isAdmin;
  };

  const isOwnerRadar = () => isAllowedPage() || sessionStorage.getItem(SESSION_KEY) === '1';

  const readLogs = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch (_) {
      return [];
    }
  };

  const writeLogs = (logs) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(logs.slice(0, MAX_LOGS)));
    } catch (_) {}
  };

  let badge = null;
  let panel = null;

  const updateBadge = () => {
    if (!badge) return;
    const count = readLogs().length;
    badge.textContent = count > 0 ? `BUG: ${count}` : 'RADAR: 0';
    badge.style.borderColor = count > 0 ? 'rgba(255,0,127,0.75)' : 'rgba(0,245,255,0.4)';
    badge.style.color = count > 0 ? '#ff4da6' : '#00f5ff';
    badge.style.boxShadow = count > 0
      ? '0 0 18px rgba(255,0,127,0.35)'
      : '0 0 12px rgba(0,245,255,0.18)';
  };

  const renderPanel = () => {
    if (!panel) return;
    const logs = readLogs();
    const list = panel.querySelector('[data-radar-list]');
    if (!list) return;
    list.innerHTML = '';

    if (!logs.length) {
      const empty = document.createElement('div');
      empty.textContent = 'Tidak ada error JavaScript atau aset 404 yang tercatat.';
      empty.style.cssText = 'color:#9aa4b8;font-size:12.5px;padding:12px 0;';
      list.appendChild(empty);
      return;
    }

    logs.forEach((item) => {
      const card = document.createElement('div');
      card.style.cssText = 'padding:10px;border-radius:10px;background:rgba(255,0,127,0.08);border:1px solid rgba(255,0,127,0.28);margin-bottom:8px;font-size:12px;line-height:1.45;word-break:break-word;';

      const head = document.createElement('div');
      head.style.cssText = 'color:#ff7ab8;font-weight:700;margin-bottom:3px;';
      head.textContent = `[${item.time}] ${item.type} • ${item.page}`;

      const msg = document.createElement('div');
      msg.style.cssText = 'color:#f2f6ff;';
      msg.textContent = item.message;

      const src = document.createElement('div');
      src.style.cssText = 'color:#9aa4b8;font-size:11px;margin-top:3px;';
      src.textContent = item.source;

      card.append(head, msg, src);
      list.appendChild(card);
    });
  };

  const recordBug = (type, message, source) => {
    const logs = readLogs();
    const page = location.pathname.split('/').pop() || 'index.html';
    const sig = `${type}|${page}|${message}|${source}`;
    if (logs[0] && logs[0].sig === sig) return;

    const now = new Date();
    const time = now.toTimeString().slice(0, 8);
    logs.unshift({ sig, type, page, message: String(message), source: String(source || '-'), time });
    writeLogs(logs);
    updateBadge();
    if (panel && panel.style.display === 'flex') renderPanel();
    if (isOwnerRadar() && typeof window.playSfx === 'function') {
      window.playSfx('error');
    }
  };

  window.addEventListener('error', (e) => {
    if (e.target && e.target !== window) {
      const el = e.target;
      const raw = (el.getAttribute && (el.getAttribute('src') || el.getAttribute('href'))) || '';
      const url = raw.trim();
      if (url && !url.includes('/_vercel/')) {
        recordBug('ASET 404', `Gagal memuat <${el.tagName.toLowerCase()}>`, url);
      }
      return;
    }
    recordBug('JS ERROR', e.message || 'Unknown error', `${e.filename || 'inline'}:${e.lineno || 0}`);
  }, true);

  window.addEventListener('unhandledrejection', (e) => {
    const reason = e.reason && (e.reason.message || String(e.reason));
    recordBug('PROMISE ERROR', reason || 'Unhandled promise rejection', location.href);
  });

  const mountUI = () => {
    if (!isOwnerRadar() || document.getElementById('dmsBugBadge')) return;

    badge = document.createElement('button');
    badge.id = 'dmsBugBadge';
    badge.type = 'button';
    badge.style.cssText = 'position:fixed;top:76px;left:14px;z-index:9998;padding:7px 13px;border-radius:999px;background:rgba(8,10,18,0.88);border:1px solid rgba(0,245,255,0.4);color:#00f5ff;font:700 11px/1 system-ui,sans-serif;letter-spacing:0.6px;cursor:pointer;backdrop-filter:blur(10px);';

    panel = document.createElement('div');
    panel.id = 'dmsBugPanel';
    panel.style.cssText = 'position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(4,6,12,0.78);backdrop-filter:blur(8px);';

    const box = document.createElement('div');
    box.style.cssText = 'width:100%;max-width:460px;max-height:78vh;display:flex;flex-direction:column;background:#0b0e18;border:1px solid rgba(0,245,255,0.35);border-radius:16px;padding:16px;color:#f2f6ff;font-family:system-ui,sans-serif;box-shadow:0 18px 48px rgba(0,0,0,0.7);';

    const top = document.createElement('div');
    top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;';

    const title = document.createElement('strong');
    title.textContent = 'DMSdev Bug Radar (Owner)';
    title.style.cssText = 'font-size:14px;color:#00f5ff;';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Tutup';
    closeBtn.style.cssText = 'background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.16);color:#fff;border-radius:8px;padding:5px 10px;font-size:12px;cursor:pointer;';
    closeBtn.onclick = () => { panel.style.display = 'none'; };

    top.append(title, closeBtn);

    const list = document.createElement('div');
    list.setAttribute('data-radar-list', '1');
    list.style.cssText = 'overflow-y:auto;flex:1;padding-right:2px;';

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.textContent = 'Salin Log';
    copyBtn.style.cssText = 'flex:1;padding:8px 10px;border-radius:9px;border:1px solid rgba(0,245,255,0.4);background:rgba(0,245,255,0.14);color:#00f5ff;font-size:12px;font-weight:600;cursor:pointer;';
    copyBtn.onclick = () => {
      const text = JSON.stringify(readLogs(), null, 2);
      if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
      copyBtn.textContent = 'Tersalin!';
      setTimeout(() => { copyBtn.textContent = 'Salin Log'; }, 1200);
    };

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.textContent = 'Hapus Log';
    clearBtn.style.cssText = 'flex:1;padding:8px 10px;border-radius:9px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.06);color:#f2f6ff;font-size:12px;cursor:pointer;';
    clearBtn.onclick = () => {
      writeLogs([]);
      updateBadge();
      renderPanel();
    };

    const offBtn = document.createElement('button');
    offBtn.type = 'button';
    offBtn.textContent = 'Matikan Radar';
    offBtn.style.cssText = 'padding:8px 10px;border-radius:9px;border:1px solid rgba(255,0,127,0.35);background:rgba(255,0,127,0.12);color:#ff7ab8;font-size:12px;cursor:pointer;';
    offBtn.onclick = () => {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem('dms_radar_on');
      if (panel) panel.remove();
      if (badge) badge.remove();
    };

    actions.append(copyBtn, clearBtn, offBtn);
    box.append(top, list, actions);
    panel.appendChild(box);
    panel.addEventListener('click', (e) => {
      if (e.target === panel) panel.style.display = 'none';
    });

    badge.onclick = () => {
      renderPanel();
      panel.style.display = 'flex';
    };

    document.body.append(badge, panel);
    updateBadge();
  };

  window.openBugRadar = () => {
    sessionStorage.setItem(SESSION_KEY, '1');
    mountUI();
    if (panel) {
      renderPanel();
      panel.style.display = 'flex';
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountUI, { once: true });
  } else {
    mountUI();
  }
})();
