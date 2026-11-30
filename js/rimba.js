/* Latar hutan: pohon, kabut, kunang-kunang, paralaks saat digulir */
(function () {
  'use strict';
  var b = document.body, box = document.createElement('div');
  box.className = 'hutan'; box.setAttribute('aria-hidden', 'true');
  function pohon(n, min, max, seed) {
    var d = '', x = 0, r = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (var i = 0; i <= n; i++) {
      var h = min + r() * (max - min), w = h * .17, s = h / 6;
      d += 'M' + x + ' ' + (400 - h);
      for (var k = 1; k <= 5; k++) d += 'L' + (x + w * k / 4) + ' ' + (400 - h + s * k) + 'L' + (x + w * k / 9) + ' ' + (400 - h + s * k - 4);
      d += 'L' + (x + 4) + ' 400L' + (x - 4) + ' 400';
      for (var j = 5; j >= 1; j--) d += 'L' + (x - w * j / 9) + ' ' + (400 - h + s * j - 4) + 'L' + (x - w * j / 4) + ' ' + (400 - h + s * j);
      d += 'Z'; x += 800 / n * (.7 + r() * .6);
    }
    return d + 'M0 385H800V400H0Z';
  }
  function layer(c, d) { return '<svg class="' + c + '" viewBox="0 0 800 400" preserveAspectRatio="xMidYMax slice"><g><path d="' + d + '"/></g></svg>'; }
  box.innerHTML = '<div class="bulan"></div>' + layer('l1', pohon(22, 170, 330, 7)) + '<div class="kabut a"></div>' +
    layer('l2', pohon(14, 150, 300, 21)) + '<div class="kabut b"></div>' + layer('l3', pohon(18, 60, 180, 99)) + '<div class="lentera"></div>' +
    [[2,55],[89,70],[5,93]].map(function (m, i) { return '<div class="mata" style="left:' + m[0] + '%;top:' + m[1] + '%;animation-delay:' + i + 's"></div>'; }).join('') +
    '<div class="kelelawar" style="top:24%"></div><div class="kelelawar" style="top:31%;animation-delay:.7s;width:30px;height:13px"></div><canvas></canvas>';
  b.classList.add('rimba'); document.documentElement.classList.add('rimba-html'); b.prepend(box);
  var video = document.getElementById('bgVideo');
  if (video) video.setAttribute('src', 'data:,'); // latar video lama tidak diunduh

  var cv = box.querySelector('canvas'), g = cv.getContext('2d'), W, H, f = [], touch = null;
  var diam = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function size() { W = cv.width = innerWidth; H = cv.height = innerHeight; }
  size(); addEventListener('resize', size);
  for (var i = 0; i < 12; i++) f.push({ x: Math.random() * W, y: H * .25 + Math.random() * H * .75, a: Math.random() * 7, s: .08 + Math.random() * .2, r: .7 + Math.random() * .8 });
  addEventListener('pointermove', function (e) { touch = { x: e.clientX, y: e.clientY, t: Date.now() }; }, { passive: true });
  addEventListener('pointerdown', function (e) { touch = { x: e.clientX, y: e.clientY, t: Date.now() }; }, { passive: true });
  var daun = [];
  for (var n = 0; n < 7; n++) daun.push({ x: Math.random() * W, y: Math.random() * H, v: .35 + Math.random() * .6, a: Math.random() * 7, r: 3 + Math.random() * 4 });
  var mata = box.querySelectorAll('.mata'), lx = W / 2, ly = H * .7;
  function lentera(t) {
    var aktif = touch && Date.now() - touch.t < 4000;
    var tx = aktif ? touch.x : W * (.5 + .32 * Math.sin(t / 2600)), ty = aktif ? touch.y : H * (.62 + .18 * Math.sin(t / 1900));
    lx += (tx - lx) * .08; ly += (ty - ly) * .08;
    box.style.setProperty('--lx', lx + 'px'); box.style.setProperty('--ly', ly + 'px');
    // mata muncul di gelap, bersembunyi saat tersorot lentera
    for (var i = 0; i < mata.length; i++) {
      var dx = mata[i].offsetLeft - lx, dy = mata[i].offsetTop - ly;
      mata[i].classList.toggle('lihat', Math.sqrt(dx * dx + dy * dy) > 170 && Math.sin(t / 2100 + i * 2.1) > -.35);
    }
    daun.forEach(function (d) {
      d.a += .025; d.y += d.v; d.x += Math.sin(d.a) * .8 + .15;
      if (d.y > H + 10) { d.y = -10; d.x = Math.random() * W; }
      if (d.x > W + 10) d.x = -10;
      g.save(); g.translate(d.x, d.y); g.rotate(d.a); g.fillStyle = 'rgba(196,148,60,.75)';
      g.beginPath(); g.ellipse(0, 0, d.r, d.r * .45 * Math.abs(Math.cos(d.a * 1.7)) + 1, 0, 0, 7); g.fill(); g.restore();
    });
  }
  var layers = box.querySelectorAll('svg');
  addEventListener('scroll', function () {
    if (diam || b.classList.contains('lite-mode')) return;
    for (var i = 0; i < layers.length; i++) layers[i].style.setProperty('--y', Math.min(scrollY * (.03 + i * .035), 90) + 'px');
  }, { passive: true });
  function draw(t) {
    if (!document.hidden && !b.classList.contains('lite-mode')) {
      g.clearRect(0, 0, W, H);
      lentera(t);
      f.forEach(function (p) {
        p.a += (Math.random() - .5) * .25; p.x += Math.cos(p.a) * p.s; p.y += Math.sin(p.a) * p.s - .08;
        if (touch && Date.now() - touch.t < 2500) { p.x += (touch.x - p.x) * .006; p.y += (touch.y - p.y) * .006; }
        if (p.x < -10) p.x = W + 10; if (p.x > W + 10) p.x = -10; if (p.y < -10) p.y = H + 10; if (p.y > H + 10) p.y = H * .3;
        var o = .1 + .5 * Math.pow(Math.sin(t / 1400 + p.r * 9), 2);
        var q = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        q.addColorStop(0, 'rgba(240,255,150,' + o + ')'); q.addColorStop(.25, 'rgba(200,255,110,' + o * .5 + ')'); q.addColorStop(1, 'rgba(200,255,110,0)');
        g.fillStyle = q; g.beginPath(); g.arc(p.x, p.y, p.r * 4, 0, 7); g.fill();
      });
    }
    if (!diam) requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);

  // pembuka: sekali per kunjungan, ketuk untuk lewati
  var sudah = false;
  if (document.querySelector('#beranda.hero')) try { sudah = sessionStorage.getItem('pembuka') === '1'; sessionStorage.setItem('pembuka', '1'); } catch (e) {}
  var ringan = false;
  try { ringan = localStorage.getItem('lite') === '1'; } catch (e) {}
  if (!sudah && !diam && !ringan && document.querySelector('#beranda.hero')) {
    var o = document.createElement('div'); o.className = 'pembuka'; o.setAttribute('aria-hidden', 'true');
    o.innerHTML = '<span></span><b>Dimas</b><span></span>';
    b.appendChild(o);
    var buang = function () { o.remove(); };
    o.onclick = buang; setTimeout(buang, 3000);
  }
})();
