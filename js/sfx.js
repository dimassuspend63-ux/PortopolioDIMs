(() => {
  const base = new URL('.', document.currentScript?.src || location.href).href;
  const files = {
    click: 'assets/sfx/click.wav',
    toggle: 'assets/sfx/toggle.wav',
    success: 'assets/sfx/success.wav',
    error: 'assets/sfx/error.wav'
  };

  window.playSfx = (name = 'click') => {
    if (localStorage.getItem('dms_sfx_mute') === '1') return;
    const file = files[name];
    if (!file) return;
    const audio = new Audio(new URL('../' + file, base).href);
    audio.volume = 0.85;
    audio.play().catch(() => {});
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('a, button, [role="button"], [data-sfx]');
    if (!el) return;
    playSfx(el.dataset.sfx || 'click');

    if (el.tagName === 'A' && el.href && !el.target && !el.href.startsWith('javascript:') && !el.getAttribute('href').startsWith('#')) {
      e.preventDefault();
      setTimeout(() => { location.href = el.href; }, 120);
    }
  }, true);
})();
