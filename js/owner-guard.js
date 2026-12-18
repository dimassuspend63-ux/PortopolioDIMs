(function () {
  'use strict';
  var OWNER_KEY = 'own';
  var RADAR_KEY = 'dms_radar_on';
  var page = document.body ? document.body.getAttribute('data-owner-page') : '';
  var verified = false;

  function readPassword() {
    try {
      return sessionStorage.getItem(OWNER_KEY) || sessionStorage.getItem('adm') || '';
    } catch (e) {
      return '';
    }
  }

  function radarOn() {
    try {
      return localStorage.getItem(RADAR_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function isCandidate() {
    return Boolean(readPassword()) || radarOn();
  }

  function apply(on) {
    document.documentElement.setAttribute('data-owner', on ? '1' : '0');
    var nodes = document.querySelectorAll('[data-owner-only]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].hidden = !on;
      if (on) {
        nodes[i].removeAttribute('aria-hidden');
      } else {
        nodes[i].setAttribute('aria-hidden', 'true');
      }
    }
    if (on) {
      document.body.classList.remove('cekbug-locked');
      window.dispatchEvent(new Event('resize'));
    }
  }

  function verify(password) {
    return fetch('/api/upload', {
      method: 'GET',
      headers: { 'X-Admin-Password': password },
      cache: 'no-store'
    }).then(function (response) {
      if (!response.ok) return null;
      return response.json();
    }).then(function (data) {
      return Boolean(data && data.peran === 'pemilik');
    }).catch(function () {
      return false;
    });
  }

  function deny() {
    try {
      sessionStorage.removeItem(OWNER_KEY);
    } catch (e) {}
    location.replace('/pemilik');
  }

  function accept() {
    if (verified) return;
    verified = true;
    apply(true);
    document.dispatchEvent(new CustomEvent('dms:owner-ok'));
  }

  function init() {
    apply(false);
    if (page === 'cekbug') {
      var password = readPassword();
      if (radarOn()) {
        accept();
        return;
      }
      if (!password) {
        deny();
        return;
      }
      verify(password).then(function (valid) {
        if (valid) accept();
        else deny();
      });
      return;
    }
    if (isCandidate()) apply(true);
  }

  window.DMSOwnerGuard = {
    password: readPassword,
    radar: radarOn,
    verify: verify
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
