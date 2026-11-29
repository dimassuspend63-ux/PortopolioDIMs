// Devlog live: aktivitas terbaru dari GitHub + entri manual dari data/devlog.json
(() => {
  'use strict';
  const REPO = 'dimassuspend63-ux/PortopolioDIMs';
  const BRANCH = 'main';
  const MAX = 8;
  const TTL = 5 * 60 * 1000;
  const CACHE_KEY = 'dms_devlog_commits_v1';

  const host = document.querySelector('.devlog-timeline') || document.querySelector('main');
  if (!host) return;

  const st = document.createElement('style');
  st.textContent = `
.dl-live{margin:0 0 18px;padding:20px 22px}
.dl-live h3{margin:0;font-size:1.1rem;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.dl-badge{font-size:.72rem;letter-spacing:.06em;padding:3px 10px;border-radius:999px;color:#4ade80;border:1px solid rgba(74,222,128,.35);background:rgba(74,222,128,.1)}
.dl-list{list-style:none;margin:14px 0 0;padding:0}
.dl-list li{display:flex;gap:12px;padding:9px 0;border-top:1px solid rgba(255,255,255,.08);font-size:.92rem;align-items:baseline}
.dl-t{margin-left:auto;color:var(--muted,#a1a1b5);font-size:.8rem;white-space:nowrap}
.dl-foot{margin:10px 0 0;font-size:.78rem;color:var(--muted,#a1a1b5)}
.dl-h{margin:0 0 8px;font-size:1.1rem}
.dl-p{margin:0;font-size:.92rem;color:#d4d4d8;line-height:1.65}
.dl-entry{margin-bottom:18px}`;
  document.head.appendChild(st);

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  const RULES = [
    ['Galeri', '📷', r => /hapus/i.test(r) ? 'Foto dihapus dari galeri' : /tambah|upload|unggah/i.test(r) ? 'Foto baru ditambahkan ke galeri' : 'Galeri diperbarui'],
    ['Teks', '✏️', r => { const m = r.match(/(\d+)\s*bagian/i); return m ? m[1] + ' teks halaman diperbarui' : 'Teks halaman diperbarui'; }],
    ['Link', '🔗', r => { const m = r.match(/(\d+)\s*(link|tautan)/i); return m ? m[1] + ' link diperbarui' : 'Link diperbarui'; }],
    ['SEO', '🔎', () => 'Judul tab dan SEO diperbarui'],
    ['Proyek', '📁', r => /hapus/i.test(r) ? 'Proyek dihapus' : /tambah/i.test(r) ? 'Proyek baru ditambahkan' : 'Proyek diperbarui'],
    ['Undo', '↩️', () => 'Perubahan sebelumnya dibatalkan'],
    ['Admin', '🛠️', () => 'Pembaruan dari admin']
  ];

  function describe(message) {
    const first = String(message).split('\n')[0].trim();
    const m = first.match(/^([A-Za-z]+):\s*(.*)$/);
    if (!m) return null;
    const rule = RULES.find(r => r[0].toLowerCase() === m[1].toLowerCase());
    return rule ? { icon: rule[1], text: rule[2](m[2]) } : null;
  }

  function ago(iso) {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return 'baru saja';
    if (s < 3600) return Math.floor(s / 60) + ' menit lalu';
    if (s < 86400) return Math.floor(s / 3600) + ' jam lalu';
    if (s < 172800) return 'kemarin';
    if (s < 2592000) return Math.floor(s / 86400) + ' hari lalu';
    return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  async function getCommits() {
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(CACHE_KEY)); } catch (e) {}
    if (cached && Date.now() - cached.t < TTL) return cached.data;
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 8000);
      const r = await fetch('https://api.github.com/repos/' + REPO + '/commits?sha=' + BRANCH + '&per_page=50',
        { headers: { Accept: 'application/vnd.github+json' }, signal: ctl.signal });
      clearTimeout(timer);
      if (!r.ok) throw new Error(String(r.status));
      const raw = await r.json();
      const data = raw.map(c => ({ m: c.commit.message, d: (c.commit.committer || c.commit.author).date }));
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), data })); } catch (e) {}
      return data;
    } catch (e) {
      return cached ? cached.data : null;
    }
  }

  async function renderManual() {
    let list = null;
    try {
      const r = await fetch('/data/devlog.json?t=' + Math.floor(Date.now() / 60000));
      if (r.ok) list = await r.json();
    } catch (e) {}
    if (!Array.isArray(list)) return;
    list.slice().sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal))).reverse().forEach(e => {
      if (!e || !e.judul) return;
      const d = new Date(String(e.tanggal) + 'T00:00:00+07:00');
      const tgl = isNaN(d) ? '' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
      const a = el('article', 'glass-card devlog-entry dl-entry');
      const meta = el('div', 'devlog-meta');
      meta.append(el('span', 'devlog-tag', String(e.tag || 'UPDATE').slice(0, 24)), el('span', '', tgl));
      a.append(meta, el('h3', 'dl-h', String(e.judul).slice(0, 200)), el('p', 'dl-p', String(e.isi || '').slice(0, 1200)));
      host.insertBefore(a, host.firstChild);
    });
  }

  async function renderLive() {
    const data = await getCommits();
    if (!data) return;
    const items = data.map(c => ({ d: c.d, x: describe(c.m) })).filter(i => i.x).slice(0, MAX);
    if (!items.length) return;
    const card = el('div', 'glass-card dl-live');
    const h = el('h3');
    h.append('📡 Aktivitas Terbaru ', el('span', 'dl-badge', '● LIVE'));
    const ul = el('ul', 'dl-list');
    items.forEach(i => {
      const li = el('li');
      const t = el('time', 'dl-t', ago(i.d));
      t.dateTime = i.d;
      t.title = new Date(i.d).toLocaleString('id-ID');
      li.append(el('span', '', i.x.icon), el('span', '', i.x.text), t);
      ul.append(li);
    });
    card.append(h, ul, el('p', 'dl-foot', 'Diambil langsung dari riwayat perubahan di GitHub (jenis perubahan dan waktunya saja).'));
    host.insertBefore(card, host.firstChild);
  }

  const sk = el('div', 'glass-card devlog-entry skel-block');
  sk.append(el('div', 'skel-line w60'), el('div', 'skel-line'), el('div', 'skel-line w80'));
  host.insertBefore(sk, host.firstChild);
  renderManual().then(renderLive).finally(() => sk.remove());
})();
