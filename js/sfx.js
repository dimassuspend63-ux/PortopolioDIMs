(() => {
  const root = document.currentScript
    ? new URL('../', document.currentScript.src).href
    : new URL('./', location.href).href;

  const files = {
    click: 'assets/sfx/click.wav',
    toggle: 'assets/sfx/toggle.wav',
    success: 'assets/sfx/success.wav',
    error: 'assets/sfx/error.wav'
  };

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  const buffers = {};
  let loading = false;
  let loaded = false;

  const isMuted = () => localStorage.getItem('dms_sfx_mute') === '1';

  const getContext = () => {
    if (!ctx && AudioCtx) {
      ctx = new AudioCtx({ latencyHint: 'interactive' });
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const preloadAll = () => {
    if (loading || loaded || isMuted() || !AudioCtx) return;
    loading = true;
    const ac = getContext();
    Promise.all(
      Object.entries(files).map(([key, rel]) =>
        fetch(new URL(rel, root).href)
          .then((r) => r.arrayBuffer())
          .then((ab) => ac.decodeAudioData(ab))
          .then((buf) => { buffers[key] = buf; })
          .catch(() => {})
      )
    ).finally(() => {
      loading = false;
      loaded = true;
    });
  };

  window.playSfx = (name = 'click') => {
    if (isMuted() || !AudioCtx) return;
    const ac = getContext();
    if (!loaded) preloadAll();
    const buffer = buffers[name];
    if (!ac || !buffer) return;

    const src = ac.createBufferSource();
    const gain = ac.createGain();
    src.buffer = buffer;
    gain.gain.value = 0.85;
    src.connect(gain);
    gain.connect(ac.destination);
    src.start(0);
  };

  window.toggleSfxMute = () => {
    const nextMuted = !isMuted();
    localStorage.setItem('dms_sfx_mute', nextMuted ? '1' : '0');
    if (!nextMuted) {
      preloadAll();
      setTimeout(() => window.playSfx('toggle'), 60);
    }
    return nextMuted;
  };

  window.addEventListener('load', () => {
    setTimeout(preloadAll, 300);
  }, { once: true });

  const unlock = () => {
    getContext();
    preloadAll();
  };
  document.addEventListener('pointerdown', unlock, { once: true, passive: true });

  document.addEventListener('click', (e) => {
    if (e.target.closest('a[href]')) return;

    const btn = e.target.closest('button, [role="switch"], [data-sfx]');
    if (!btn) return;

    const explicit = btn.dataset.sfx;
    if (explicit && files[explicit]) {
      window.playSfx(explicit);
      return;
    }

    const meta = `${btn.id} ${btn.className} ${btn.textContent}`.toLowerCase();

    if (btn.getAttribute('role') === 'switch' || /\b(toggle|switch|lite|accent|theme|mode|mute)\b/.test(meta)) {
      window.playSfx('toggle');
      return;
    }

    if (/\b(logout|out|keluar|login|masuk|save|simpan|kirim|submit|send|hapus|delete|copy|salin)\b/.test(meta)) {
      window.playSfx('click');
    }
  }, true);
})();
