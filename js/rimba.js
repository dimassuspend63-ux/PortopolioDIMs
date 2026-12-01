/* Compat rimba: tema cyber RGB. Menjaga hook class lama tanpa memuat latar hutan. */
(function () {
  'use strict';
  var b = document.body;
  if (!b) return;
  b.classList.add('rimba');
  document.documentElement.classList.add('rimba-html');

  // Hapus sisa background hutan jika ada dari cache/script lama
  var old = document.querySelector('.hutan');
  if (old && old.parentNode) old.parentNode.removeChild(old);

  var video = document.getElementById('bgVideo');
  if (video) {
    try { video.pause(); } catch (e) {}
    video.removeAttribute('src');
    video.style.display = 'none';
  }

  // Cyber-bg utama dibuat oleh script.js; ini hanya fallback jika script.js belum jalan.
  if (!document.getElementById('cyberBg')) {
    var c = navigator.connection || {};
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var save = !!c.saveData || /2g/.test(c.effectiveType || '');
    var wrap = document.createElement('div');
    wrap.className = 'cyber-bg'; wrap.id = 'cyberBg'; wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML = '<div class="cyber-orb a"></div><div class="cyber-orb b"></div><div class="cyber-orb c"></div><canvas></canvas>';
    b.prepend(wrap);
    var canvas = wrap.querySelector('canvas');
    var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    if (ctx && !reduce && !save) {
      var w=0,h=0,ps=[],raf=0;
      function resize(){ var dpr=Math.min(window.devicePixelRatio||1,2); w=canvas.width=Math.floor(innerWidth*dpr); h=canvas.height=Math.floor(innerHeight*dpr); canvas.style.width=innerWidth+'px'; canvas.style.height=innerHeight+'px'; ctx.setTransform(dpr,0,0,dpr,0,0); }
      function mk(){ ps=[]; var n=innerWidth<700?14:24; for(var i=0;i<n;i++) ps.push({x:Math.random()*innerWidth,y:Math.random()*innerHeight,r:Math.random()*1.6+.4,vx:(Math.random()-.5)*.2,vy:(Math.random()-.5)*.2,a:Math.random()*.4+.15,c:['rgba(0,245,255,','rgba(255,0,127,','rgba(139,92,246,','rgba(0,255,136,'][i%4]}); }
      function run(){ return !b.classList.contains('lite-mode') && !document.hidden; }
      function draw(){ raf=0; if(!run()){ ctx.clearRect(0,0,innerWidth,innerHeight); return; } ctx.clearRect(0,0,innerWidth,innerHeight); for(var i=0;i<ps.length;i++){ var p=ps[i]; p.x+=p.vx; p.y+=p.vy; if(p.x<-10)p.x=innerWidth+10; if(p.x>innerWidth+10)p.x=-10; if(p.y<-10)p.y=innerHeight+10; if(p.y>innerHeight+10)p.y=-10; ctx.beginPath(); ctx.fillStyle=p.c+p.a+')'; ctx.arc(p.x,p.y,p.r,0,Math.PI*2); ctx.fill(); } raf=requestAnimationFrame(draw); }
      resize(); mk(); raf=requestAnimationFrame(draw);
      addEventListener('resize', function(){ resize(); mk(); }, {passive:true});
      document.addEventListener('visibilitychange', function(){ if(run() && !raf) raf=requestAnimationFrame(draw); });
    }
  }
})();
