/* Efekty ozywiajace strone (lekki canvas 2D, pointer-events: none, wylaczone przy prefers-reduced-motion):
   - kursor / palec: ciemny = slad znakow-tokenow rozpadajacych sie za kursorem; jasny = iskry zachodu slonca i kregi na wodzie
   - jasny: kilka ptakow nad zatoka (skrzydla machaja, odlatuja od kursora)
   Limit czastek: 60 (telefon 24). Petla zatrzymuje sie, gdy karta jest w tle albo nic sie nie dzieje. */
(function () {
  'use strict';
  var CFG = window.PS_CFG || {}, reduce = !!CFG.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;
  // przycisk GitHub (ciemny): fala po kliknieciu i krotka reakcja przed otwarciem linku
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('#kontakt .btn.primary'); if (!b || ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey) return;
    var r = b.getBoundingClientRect(), s = document.createElement('span'); s.className = 'rip'; s.style.left = (ev.clientX - r.left) + 'px'; s.style.top = (ev.clientY - r.top) + 'px'; b.appendChild(s); b.classList.add('go');
    ev.preventDefault(); var href = b.href; setTimeout(function () { b.classList.remove('go'); s.remove(); window.open(href, '_blank', 'noopener'); }, 320);
  });
  var root = document.documentElement, small = !!CFG.small || innerWidth < 700, MAXP = small ? 24 : 60, TAU = Math.PI * 2;
  var cv = document.createElement('canvas'); cv.id = 'cur'; cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(cv);
  var cx = cv.getContext('2d'), W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  function size() { W = innerWidth; H = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  size(); addEventListener('resize', size);
  var P = [], rings = [], ptr = { x: -99, y: -99, px: -99, py: -99, on: false, t: 0 }, CH = '01{}<>/=;$#AI'.split(''), light = false, running = false, last = 0, acc = 0;
  var birds = []; for (var i = 0; i < (small ? 4 : 7); i++) birds.push({ x: Math.random() * 1.2 - 0.1, y: 0.1 + Math.random() * 0.22, v: 0.012 + Math.random() * 0.016, ph: Math.random() * TAU, s: 0.7 + Math.random() * 0.7, fx: 0, fy: 0 });
  function wake() { if (!running && !document.hidden) { running = true; last = performance.now(); requestAnimationFrame(loop); } }
  function move(x, y) {
    ptr.px = ptr.on ? ptr.x : x; ptr.py = ptr.on ? ptr.y : y; ptr.x = x; ptr.y = y; ptr.on = true; ptr.t = performance.now();
    var d = Math.hypot(ptr.x - ptr.px, ptr.y - ptr.py); if (d < 3) return; acc += d;
    while (acc > 14 && P.length < MAXP) { acc -= 14; var k = Math.random(), px = ptr.px + (ptr.x - ptr.px) * k, py = ptr.py + (ptr.y - ptr.py) * k;
      P.push(light ? { x: px, y: py, vx: (Math.random() - 0.5) * 30, vy: -10 - Math.random() * 30, l: 0.7 + Math.random() * 0.5, m: 1.2, r: 1.5 + Math.random() * 2.2, c: Math.random() < 0.5 ? '255,206,120' : '255,150,110' }
                  : { x: px, y: py, vx: (Math.random() - 0.5) * 26, vy: 20 + Math.random() * 50, l: 0.8 + Math.random() * 0.6, m: 1.4, ch: CH[Math.random() * CH.length | 0], c: Math.random() < 0.75 ? '90,190,255' : '25,240,255' }); }
    if (light && y > H * 0.58 && rings.length < 6 && Math.random() < 0.18) rings.push({ x: x, y: y, t: 0 });
    wake();
  }
  addEventListener('pointermove', function (e) { light = root.dataset.motyw === 'jasny'; move(e.clientX, e.clientY); }, { passive: true });
  addEventListener('touchmove', function (e) { var t = e.touches[0]; if (t) { light = root.dataset.motyw === 'jasny'; move(t.clientX, t.clientY); } }, { passive: true });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) wake(); });
  new MutationObserver(function () { light = root.dataset.motyw === 'jasny'; P.length = 0; rings.length = 0; wake(); }).observe(root, { attributes: true, attributeFilter: ['data-motyw'] });
  function bird(b, tt) { // sylwetka: dwie krzywe skrzydel, machanie sinusem
    var x = b.x * W, y = b.y * H, s = 9 * b.s * (W < 700 ? 0.8 : 1), f = Math.sin(tt * 5.2 + b.ph) * 0.8;
    cx.beginPath(); cx.moveTo(x - s * 2, y - f * s); cx.quadraticCurveTo(x - s, y - s * (0.9 + f), x, y); cx.quadraticCurveTo(x + s, y - s * (0.9 + f), x + s * 2, y - f * s); cx.lineWidth = 1.7 * b.s; cx.stroke();
  }
  // okragli latajacy roboty (jak w ciemnym trybie) takze w jasnym: male, w wolnych miejscach, omijaja tresc (strefy z script.js)
  var bots = [{ x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, ph: 0 }, { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, ph: 2 }], CAND = [[0.955, 0.13], [0.045, 0.90], [0.955, 0.80], [0.93, 0.5], [0.05, 0.07], [0.955, 0.93], [0.5, 0.06]], botT = 0, botInit = false;
  function pickBots() {
    var used = {}; bots.forEach(function (b, bi) {
      var best = null; for (var i = 0; i < CAND.length; i++) { if (used[i]) continue; var c = CAND[(i + bi * 2) % CAND.length], l = c[0] * W - 26, t = c[1] * H - 26;
        if (window.__hit && window.__hit(l, t, l + 52, t + 52)) continue; best = { c: c, i: i }; break; }
      if (best) { used[best.i] = 1; b.tx = best.c[0]; b.ty = best.c[1]; } if (!botInit) { b.x = b.tx; b.y = b.ty; } }); botInit = true;
  }
  function roundBot(b, tt) {
    var x = b.x * W, y = b.y * H + Math.sin(tt * 1.4 + b.ph) * 4, g = cx.createRadialGradient(x - 3, y - 4, 1, x, y, 11);
    cx.save(); cx.translate(x, y); cx.scale(1.2, 1.2); cx.translate(-x, -y);
    cx.fillStyle = 'rgba(255,190,110,.28)'; cx.beginPath(); cx.arc(x, y, 14, 0, TAU); cx.fill();
    g.addColorStop(0, '#fffaf2'); g.addColorStop(1, '#e2c9ae'); cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, 9, 0, TAU); cx.fill();
    cx.fillStyle = '#0d3d46'; cx.beginPath(); cx.ellipse(x, y - 0.5, 6.6, 3.7, 0, 0, TAU); cx.fill();
    cx.fillStyle = '#ffe2a8'; cx.beginPath(); cx.arc(x - 2.5, y - 0.5, 1.5, 0, TAU); cx.arc(x + 2.5, y - 0.5, 1.5, 0, TAU); cx.fill();
    cx.strokeStyle = 'rgba(217,122,75,.9)'; cx.lineWidth = 1; cx.beginPath(); cx.ellipse(x, y + 5.8, 7.8, 2, 0, 0, Math.PI); cx.stroke();
    cx.fillStyle = 'rgba(255,184,107,' + (0.5 + 0.4 * Math.sin(tt * 9 + b.ph)).toFixed(2) + ')'; cx.beginPath(); cx.arc(x, y + 11, 1.8, 0, TAU); cx.fill(); cx.restore();
  }
  function loop(now) {
    if (document.hidden) { running = false; return; }
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    light = root.dataset.motyw === 'jasny'; var tt = now / 1000, i;
    cx.clearRect(0, 0, W, H);
    // ptaki (jasny): lecą powoli w prawo, odsuwają się od kursora
    var showBirds = light && !root.classList.contains('splash') && !root.classList.contains('intro');
    if (showBirds) {
      cx.strokeStyle = 'rgba(40,24,40,.78)'; cx.lineCap = 'round';
      for (i = 0; i < birds.length; i++) { var b = birds[i]; b.x += b.v * dt; b.y += Math.sin(tt * 0.4 + b.ph) * 0.004 * dt;
        if (ptr.on && now - ptr.t < 2500) { var dx = b.x * W - ptr.x, dy = b.y * H - ptr.y, d = Math.hypot(dx, dy); if (d < 160) { b.fx += dx / (d + 1) * 0.35 * dt; b.fy += dy / (d + 1) * 0.35 * dt; } }
        b.x += b.fx * dt * 60 / W * 60; b.y += b.fy * dt * 60 / H * 60; b.fx *= 0.94; b.fy *= 0.94;
        if (b.x > 1.12) { b.x = -0.1; b.y = 0.08 + Math.random() * 0.24; } if (b.y < 0.04) b.y = 0.04; if (b.y > 0.5) b.y = 0.5; bird(b, tt); }
    }
    if (showBirds) { botT -= dt; if (botT <= 0) { botT = 0.6; if (!document.getElementById('splash') || true) pickBots(); }
      for (i = 0; i < bots.length; i++) { var bb = bots[i]; bb.x += (bb.tx - bb.x) * Math.min(1, dt * 1.2); bb.y += (bb.ty - bb.y) * Math.min(1, dt * 1.2); roundBot(bb, tt); } }
    // czastki sladu
    cx.textAlign = 'center'; cx.font = '13px ui-monospace, Consolas, monospace';
    for (i = P.length - 1; i >= 0; i--) { var p = P[i]; p.l -= dt; if (p.l <= 0) { P.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; var a = Math.min(1, p.l / p.m);
      if (p.ch) { cx.fillStyle = 'rgba(' + p.c + ',' + (a * 0.85).toFixed(2) + ')'; cx.fillText(p.ch, p.x, p.y); }
      else { cx.fillStyle = 'rgba(' + p.c + ',' + (a * 0.9).toFixed(2) + ')'; cx.beginPath(); cx.arc(p.x, p.y, p.r * (0.5 + a * 0.5), 0, TAU); cx.fill(); } }
    // kregi na wodzie
    cx.lineWidth = 1.2; for (i = rings.length - 1; i >= 0; i--) { var r = rings[i]; r.t += dt; if (r.t > 1.4) { rings.splice(i, 1); continue; } cx.strokeStyle = 'rgba(255,248,230,' + (0.5 * (1 - r.t / 1.4)).toFixed(2) + ')'; cx.beginPath(); cx.ellipse(r.x, r.y, 6 + r.t * 46, 2 + r.t * 12, 0, 0, TAU); cx.stroke(); }
    if (!showBirds && !P.length && !rings.length && (!light || root.classList.contains('splash') || root.classList.contains('intro') ? true : false)) { running = false; cx.clearRect(0, 0, W, H); return; } // nic do rysowania: petla odpoczywa do kolejnego ruchu
    requestAnimationFrame(loop);
  }
  wake(); setInterval(function () { if (!running && root.dataset.motyw === 'jasny' && !root.classList.contains('splash') && !root.classList.contains('intro')) wake(); }, 700); // jasny: po splashu ptaki i roboty startuja same
})();
