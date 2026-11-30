/* Sidebar menu untuk /admin dan /pemilik */
(function () {
  'use strict';
  var b = document.body, nav = document.querySelector('.tabs'), buka = document.getElementById('btnMenu'), label = document.getElementById('menuAktif');
  function set(on) { b.classList.toggle('menu-buka', on); buka.setAttribute('aria-expanded', on); }
  function sinkron() {
    var aktif = nav.querySelector('button.on');
    label.textContent = aktif ? aktif.textContent : '';
    b.classList.toggle('di-devlog', !!aktif && aktif.id === 'tabDevlog');
  }
  buka.onclick = function () { set(true); };
  document.getElementById('tirai').onclick = function () { set(false); };
  nav.addEventListener('click', function (e) { if (e.target.closest('button')) set(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
  new MutationObserver(sinkron).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true, characterData: true });
  sinkron();
})();
