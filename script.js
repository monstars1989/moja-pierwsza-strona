(function () {
  'use strict';
  var root = document.documentElement;
  var TAU = Math.PI * 2;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var small = innerWidth < 700 || (navigator.hardwareConcurrency || 8) <= 4;
  var Q = small ? 0.5 : 1;            // jakość (skaluje liczbę cząsteczek), zmniejsza się adaptacyjnie
  var DPR = Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.5);
  var W = 0, H = 0, mouse = { x: 0.5, y: 0.5 };
  var dark = true, C = {};
  var rnd = Math.random;

  /* ---------- motyw ---------- */
  var themeBtn = document.getElementById('theme');
  function readColors() {
    var cs = getComputedStyle(root);
    dark = root.dataset.motyw !== 'jasny';
    ['fx1', 'fx2', 'fx3', 'fx4'].forEach(function (k) { C[k] = cs.getPropertyValue('--' + k).trim().replace(/\s+/g, ''); });
    themeBtn.setAttribute('aria-pressed', dark ? 'true' : 'false');
  }
  themeBtn.addEventListener('click', function () {
    var n = dark ? 'jasny' : 'ciemny';
    root.dataset.motyw = n;
    try { localStorage.setItem('motyw', n); } catch (e) {}
    readColors();
    if (reduce) drawBG(0, true);
  });
  readColors();
  function rgba(k, a) { return 'rgba(' + C[k] + ',' + a.toFixed(3) + ')'; }

  /* ---------- płótna ---------- */
  var bgc = document.getElementById('fx'), bx = bgc.getContext('2d');
  var rbc = document.getElementById('rb'), rx = rbc.getContext('2d');
  var inc = document.getElementById('introfx'), ix = inc.getContext('2d');
  var fcc = document.getElementById('fxc'), cx2 = fcc.getContext('2d');
  function sizeCanvas(c, ctx) {
    c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  function resize() {
    W = innerWidth; H = innerHeight;
    sizeCanvas(bgc, bx); sizeCanvas(rbc, rx); sizeCanvas(inc, ix); sizeCanvas(fcc, cx2);
    if (typeof glResize === 'function') glResize();
    if (reduce && window.__bgReady) drawBG(0, true);
  }
  var rt; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(resize, 120); });
  resize();

  addEventListener('pointermove', function (e) {
    mouse.x = e.clientX / Math.max(W, 1); mouse.y = e.clientY / Math.max(H, 1);
    var t = e.target && e.target.closest && e.target.closest('.card, .panel');
    if (t) { var r = t.getBoundingClientRect(); t.style.setProperty('--mx', (e.clientX - r.left) + 'px'); t.style.setProperty('--my', (e.clientY - r.top) + 'px'); }
  }, { passive: true });

  /* ---------- mózg 3D ---------- */
  var nodes = [], edges = [], pulses = [], ang = 0;
  (function buildBrain() {
    var N = 150, i, j;
    for (i = 0; i < N; i++) {
      var u = rnd() * 2 - 1, ph = rnd() * TAU, r = Math.sqrt(1 - u * u), k = 0.72 + rnd() * 0.28;
      var x = r * Math.cos(ph) * 1.15 * k, y = u * 0.82 * k, z = r * Math.sin(ph) * 0.95 * k;
      if (y < -0.35) y *= 0.7;
      x += x > 0 ? 0.08 : -0.08;
      nodes.push({ x: x, y: y, z: z, fire: 0, sx: 0, sy: 0, sz: 0, sf: 1 });
    }
    var seen = {};
    for (i = 0; i < N; i++) {
      var d = [];
      for (j = 0; j < N; j++) if (j !== i) { var dx = nodes[i].x - nodes[j].x, dy = nodes[i].y - nodes[j].y, dz = nodes[i].z - nodes[j].z; d.push([dx * dx + dy * dy + dz * dz, j]); }
      d.sort(function (a, b) { return a[0] - b[0]; });
      for (j = 0; j < 3; j++) { var a = Math.min(i, d[j][1]), b = Math.max(i, d[j][1]), key = a + '_' + b; if (!seen[key]) { seen[key] = 1; edges.push([a, b]); } }
    }
  })();
  function addPulse(e) { pulses.push({ e: e, t: 0, v: 0.5 + rnd() * 0.7, rev: rnd() < 0.5, c: rnd() < 0.7 ? 'fx3' : 'fx2' }); }

  /* ---------- tło: pył, iskry, lasery, spadające znaki ---------- */
  var dust = [], sparks = [], lasers = [], streams = [], laserT = 6000;
  var GLY = '01{}<>/=;()$#tokenclaudegitAI2FA'.split('');
  var WORDS = ['token', 'claude', 'git', 'AI', '0101', 'push', 'commit', 'test', '2FA', 'diff'];
  function initDust() {
    dust.length = 0;
    for (var i = 0; i < 140; i++) dust.push({ x: rnd(), y: rnd(), z: 0.2 + rnd() * 0.8, p: rnd() * TAU, s: rnd() < 0.15 ? 2 : 1 });
    streams.length = 0;
    for (i = 0; i < 8; i++) streams.push({ x: rnd(), y: rnd() * 1.4 - 0.2, v: 0.04 + rnd() * 0.07, len: 6 + (rnd() * 8 | 0), ch: [] });
  }
  initDust(); window.__bgReady = true;
  function addSpark(arr, x, y, vx, vy, life, col) { arr.push({ x: x, y: y, vx: vx, vy: vy, l: life, m: life, c: col || 'fx4' }); }
  function burst(arr, x, y, n, sp, col) { for (var i = 0; i < n; i++) { var a = rnd() * TAU, s = sp * (0.3 + rnd()); addSpark(arr, x, y, Math.cos(a) * s, Math.sin(a) * s - sp * 0.2, 0.4 + rnd() * 0.6, col); } }
  function newLaser() {
    var side = rnd() * 4 | 0, x1, y1, x2, y2;
    if (side < 2) { x1 = rnd() * W; y1 = side ? H + 10 : -10; x2 = rnd() * W; y2 = side ? -10 : H + 10; }
    else { y1 = rnd() * H; x1 = side === 2 ? -10 : W + 10; y2 = rnd() * H; x2 = side === 2 ? W + 10 : -10; }
    lasers.push({ x1: x1, y1: y1, x2: x2, y2: y2, t: 0, d: 0.9 + rnd() * 0.7, c: rnd() < 0.5 ? 'fx2' : 'fx1' });
  }

  function drawBG(dt, still) {
    var i, j, e, a, b, t = dt;
    bx.clearRect(0, 0, W, H);
    bx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    var lum = (dark ? 1 : 0.75) * (W > 900 ? 1 : 0.55);
    // --- mózg ---
    if (!still) ang += t * 0.00018;
    var S = Math.min(W * (W > 900 ? 0.30 : 0.5), H * 0.46), cx = W * (W > 900 ? 0.7 : 0.5) + (mouse.x - 0.5) * 30, cy = H * 0.5 + (mouse.y - 0.5) * 24;
    var ca = Math.cos(ang), sa = Math.sin(ang), tilt = 0.28, ct = Math.cos(tilt), st = Math.sin(tilt);
    for (i = 0; i < nodes.length; i++) {
      var n = nodes[i], x1 = n.x * ca + n.z * sa, z1 = -n.x * sa + n.z * ca, y1 = n.y * ct - z1 * st, z2 = n.y * st + z1 * ct;
      var f = 2.8 / (2.8 + z2);
      n.sx = cx + x1 * S * f; n.sy = cy + y1 * S * f; n.sz = z2; n.sf = f;
      if (n.fire > 0) n.fire = Math.max(0, n.fire - t * 0.0016);
    }
    bx.lineWidth = 1;
    bx.strokeStyle = rgba('fx1', 0.10 * lum); bx.beginPath();
    for (i = 0; i < edges.length; i++) { a = nodes[edges[i][0]]; b = nodes[edges[i][1]]; if (a.sz + b.sz > 0) { bx.moveTo(a.sx, a.sy); bx.lineTo(b.sx, b.sy); } }
    bx.stroke();
    bx.strokeStyle = rgba('fx1', 0.30 * lum); bx.beginPath();
    for (i = 0; i < edges.length; i++) { a = nodes[edges[i][0]]; b = nodes[edges[i][1]]; if (a.sz + b.sz <= 0) { bx.moveTo(a.sx, a.sy); bx.lineTo(b.sx, b.sy); } }
    bx.stroke();
    for (i = 0; i < nodes.length; i++) {
      n = nodes[i];
      var al = (0.25 + 0.5 * (1 - (n.sz + 1) / 2)) * lum;
      bx.fillStyle = rgba('fx1', al); bx.beginPath(); bx.arc(n.sx, n.sy, 1.4 + 1.6 * n.sf, 0, TAU); bx.fill();
      if (n.fire > 0) { bx.fillStyle = rgba('fx2', n.fire * 0.55 * lum); bx.beginPath(); bx.arc(n.sx, n.sy, 4 + 9 * n.fire, 0, TAU); bx.fill(); }
    }
    if (!still) {
      var maxP = Math.floor(22 * Q);
      if (pulses.length < maxP && rnd() < 0.18) addPulse(edges[rnd() * edges.length | 0]);
      for (i = pulses.length - 1; i >= 0; i--) {
        var p = pulses[i]; p.t += t * 0.001 * p.v;
        a = nodes[p.e[p.rev ? 1 : 0]]; b = nodes[p.e[p.rev ? 0 : 1]];
        if (p.t >= 1) {
          b.fire = 1; pulses.splice(i, 1);
          if (rnd() < 0.85) { var nb = []; for (j = 0; j < edges.length; j++) if (edges[j][0] === (p.rev ? p.e[0] : p.e[1]) || edges[j][1] === (p.rev ? p.e[0] : p.e[1])) nb.push(edges[j]); if (nb.length) { var ne = nb[rnd() * nb.length | 0]; var np = { e: ne, t: 0, v: p.v, rev: ne[1] === (p.rev ? p.e[0] : p.e[1]), c: p.c }; pulses.push(np); } }
          continue;
        }
        var px = a.sx + (b.sx - a.sx) * p.t, py = a.sy + (b.sy - a.sy) * p.t;
        bx.fillStyle = rgba(p.c, 0.18 * lum); bx.beginPath(); bx.arc(px, py, 7, 0, TAU); bx.fill();
        bx.fillStyle = rgba(p.c, 0.95 * lum); bx.beginPath(); bx.arc(px, py, 2.2, 0, TAU); bx.fill();
      }
    }
    // --- spadające znaki ---
    bx.font = '12px ui-monospace, Consolas, monospace';
    var ns = Math.floor(streams.length * Q);
    for (i = 0; i < ns; i++) {
      var s = streams[i]; if (!still) { s.y += s.v * t * 0.001; if (s.y > 1.3) { s.y = -0.1; s.x = rnd(); } }
      for (j = 0; j < s.len; j++) {
        if (!s.ch[j] || (!still && rnd() < 0.01)) s.ch[j] = GLY[rnd() * GLY.length | 0];
        bx.fillStyle = rgba('fx3', (j === 0 ? 0.55 : 0.28 * (1 - j / s.len)) * lum);
        bx.fillText(s.ch[j], s.x * W, s.y * H - j * 14);
      }
    }
    // --- pył ---
    var nd = Math.floor(dust.length * Q);
    for (i = 0; i < nd; i++) {
      var d = dust[i];
      if (!still) { d.p += t * 0.0006 * d.z; d.y -= t * 0.00002 * d.z; if (d.y < -0.02) d.y = 1.02; }
      bx.fillStyle = rgba(i % 7 === 0 ? 'fx4' : 'fx1', (0.18 + 0.3 * d.z) * lum);
      bx.fillRect(((d.x + Math.sin(d.p) * 0.01) * W) + (mouse.x - 0.5) * 20 * d.z, d.y * H, d.s, d.s);
    }
    if (still) return;
    // --- lasery ---
    laserT -= t;
    if (laserT <= 0 && lasers.length < 1) { newLaser(); laserT = 6000 + rnd() * 5000; }
    for (i = lasers.length - 1; i >= 0; i--) {
      var L = lasers[i]; L.t += t * 0.001; var q = L.t / L.d;
      if (q >= 1) { lasers.splice(i, 1); continue; }
      var inten = Math.sin(Math.PI * q) * (0.8 + 0.2 * rnd());
      bx.lineCap = 'round';
      bx.strokeStyle = rgba(L.c, 0.12 * inten * lum); bx.lineWidth = 9; bx.beginPath(); bx.moveTo(L.x1, L.y1); bx.lineTo(L.x2, L.y2); bx.stroke();
      bx.strokeStyle = rgba(L.c, 0.8 * inten * lum); bx.lineWidth = 1.6; bx.stroke();
      if (rnd() < 0.5) { var tt = rnd(); addSpark(sparks, L.x1 + (L.x2 - L.x1) * tt, L.y1 + (L.y2 - L.y1) * tt, (rnd() - 0.5) * 90, (rnd() - 0.5) * 90, 0.5, L.c); }
    }
    // --- iskry ---
    if (rnd() < 0.012 * Q) burst(sparks, rnd() * W, rnd() * H, 6, 100, 'fx4');
    stepSparks(sparks, bx, t, lum);
    bx.globalCompositeOperation = 'source-over';
  }
  function stepSparks(arr, c, t, lum) {
    var dts = t * 0.001;
    for (var i = arr.length - 1; i >= 0; i--) {
      var s = arr[i]; s.l -= dts;
      if (s.l <= 0) { arr.splice(i, 1); continue; }
      s.x += s.vx * dts; s.y += s.vy * dts; s.vy += 160 * dts;
      c.strokeStyle = rgba(s.c, (s.l / s.m) * (lum || 1)); c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x - s.vx * 0.04, s.y - s.vy * 0.04); c.stroke();
    }
  }

  /* ---------- roboty (opływowe, zaokrąglone) ---------- */
  var robots = [], rsparks = [], queue = [], introDone = false, lastSpawn = 0, hot = 0;
  var maxDeliver = small ? 3 : 4, maxAmbient = 3;
  var COLS = ['fx1', 'fx2', 'fx3'];
  var maxAmbient2 = small ? 2 : 3;

  /* strefy zakazane: prostokąty bloków tekstu, przycisków i menu (roboty ich unikają i latają pod nimi) */
  var zones = [], zonesT = -1e9, ZSEL = '.top, h1, h2, h3, main p, .chips li, .btn, .badge, .timeline li, #capt.on';
  function refreshZones(now) {
    if (now - zonesT < 60) return; zonesT = now; zones.length = 0;
    var els = document.querySelectorAll(ZSEL), i, rc;
    for (i = 0; i < els.length; i++) { rc = els[i].getBoundingClientRect(); if (rc.width < 2 || rc.height < 2 || rc.bottom < -40 || rc.top > H + 40) continue; zones.push({ l: rc.left, t: rc.top, r: rc.right, b: rc.bottom, k: els[i].classList.contains('top') ? 'nav' : els[i].id === 'capt' ? 'capt' : 'text' }); }
  }
  addEventListener('scroll', function () { zonesT = -1e9; }, { passive: true });
  function inZone(x, y, pad) {
    for (var i = 0; i < zones.length; i++) { var z = zones[i]; if (x > z.l - pad && x < z.r + pad && y > z.t - pad && y < z.b + pad) return z; }
    return null;
  }
  function rectHitsZone(l, t, r, b, excl) {
    for (var i = 0; i < zones.length; i++) { var z = zones[i]; if (excl && excl.indexOf(z.k) >= 0) continue; if (l < z.r && r > z.l && t < z.b && b > z.t) return true; }
    return false;
  }
  window.__zones = function () { refreshZones(performance.now() + 1e6 * 0); zonesT = -1e9; refreshZones(performance.now()); return zones.map(function (z) { return { l: z.l, t: z.t, r: z.r, b: z.b }; }); };
  window.__hit = function (l, t, r, b, excl) { zonesT = -1e9; refreshZones(performance.now()); return rectHitsZone(l, t, r, b, excl); };
  function repel(r, rad, dts) {
    var z = inZone(r.x, r.y, rad); if (!z) return;
    var dl = r.x - (z.l - rad), dr = (z.r + rad) - r.x, dtp = r.y - (z.t - rad), db = (z.b + rad) - r.y, m = Math.min(dl, dr, dtp, db), f = 2600 * dts;
    if (m === dl) r.vx -= f; else if (m === dr) r.vx += f; else if (m === dtp) r.vy -= f; else r.vy += f;
  }
  // wolny punkt przy bloku (poza strefami zakazanymi), do którego robot dowozi ramkę
  function freeSpot(el) {
    var rc = el.getBoundingClientRect(), cx = rc.left + rc.width / 2, c = [[rc.left - 20, rc.top - 20], [rc.right + 20, rc.top - 20], [cx, rc.top - 26], [rc.left - 20, rc.bottom + 20], [rc.right + 20, rc.bottom + 20], [cx, rc.bottom + 26], [rc.left - 24, rc.top + rc.height / 2], [rc.right + 24, rc.top + rc.height / 2]], i;
    for (i = 0; i < c.length; i++) if (c[i][0] > 16 && c[i][0] < W - 16 && c[i][1] > 20 && c[i][1] < H - 16 && !inZone(c[i][0], c[i][1], 26)) return { x: c[i][0], y: c[i][1] };
    return null;
  }

  function edgePoint() {
    var s = rnd() * 4 | 0, m = 60;
    if (s === 0) return { x: rnd() * W, y: -m };
    if (s === 1) return { x: rnd() * W, y: H + m };
    if (s === 2) return { x: -m, y: rnd() * H };
    return { x: W + m, y: rnd() * H };
  }
  function spawnRobot(el, ambient) {
    var p = edgePoint(), r = {
      x: p.x, y: p.y, vx: 0, vy: 0, s: ambient ? 0.55 + rnd() * 0.35 : 0.85 + rnd() * 0.45,
      c: COLS[rnd() * 3 | 0], el: el || null, st: ambient ? 'idle' : 'in', t: 0, ph: rnd() * TAU,
      tx: rnd() * W, ty: rnd() * H, amb: !!ambient, carry: !ambient, face: 0
    };
    if (!ambient) { r.spot = freeSpot(el); if (!r.spot) return null; r.spotT = 0; }
    var tg = target(r); r.vx = (tg.x - r.x) * 0.5 + (rnd() - 0.5) * 120; r.vy = (tg.y - r.y) * 0.5 + (rnd() - 0.5) * 120;
    if (GL && !ambient && miniFactory) { r.d3 = miniFactory(); r.mini = true; GL.sc.add(r.d3); }
    robots.push(r); return r;
  }
  function inView(rc) { return rc.bottom > 40 && rc.top < H - 10 && rc.right > 0 && rc.left < W; }
  function target(r) {
    if (r.amb || !r.el) return { x: r.tx, y: r.ty };
    return r.spot || { x: r.x, y: r.y };
  }
  function revealEl(el) {
    if (el.classList.contains('in')) return;
    el.classList.add('in');
  }
  function dispatch(now) {
    if (!introDone || !queue.length) return;
    if (now - lastSpawn < 130) return;
    var active = 0; robots.forEach(function (r) { if (!r.amb) active++; });
    if (active >= maxDeliver) { flushOld(now); return; }
    queue.sort(function (a, b) { return a.getBoundingClientRect().top - b.getBoundingClientRect().top; });
    var el = queue.shift();
    if (!inView(el.getBoundingClientRect()) || !GL || !miniFactory || !spawnRobot(el, false)) { el.classList.add('in'); return; }
    lastSpawn = now;
  }

  function flushOld(now) { // bezpiecznik: ramka nigdy nie czeka dłużej niż ok. 2 s
    for (var i = queue.length - 1; i >= 0; i--) if (queue[i].__q && now - queue[i].__q > 1800) { queue[i].classList.add('in'); queue.splice(i, 1); }
  }
  function pill(c, x, y, w, h) { // zaokrąglony prostokąt / kapsuła
    var r = Math.min(w, h) / 2;
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function drawRobot(c, r, t, lum) {
    var sp = Math.hypot(r.vx, r.vy), sq = Math.min(sp / 900, 0.22), bob = Math.sin(t * 0.004 + r.ph) * 2;
    var rot = Math.max(-0.45, Math.min(0.45, r.vx * 0.0008));
    var al = (r.amb ? 0.6 : 1);
    c.save(); c.translate(r.x, r.y + bob); c.rotate(rot); c.scale(r.s * (1 - sq * 0.5), r.s * (1 + sq));
    c.globalAlpha = al;
    var col = rgba(r.c, 1), dim = rgba(r.c, 0.22), body = dark ? '#0b1428' : '#ffffff';
    if (!small) { c.shadowColor = rgba(r.c, 0.9); c.shadowBlur = 10; }
    c.lineWidth = 1.8; c.lineCap = 'round'; c.lineJoin = 'round';
    // płomień dyszy
    var fl = 7 + Math.sin(t * 0.04 + r.ph) * 3 + sp * 0.01;
    c.fillStyle = rgba('fx4', 0.85); c.beginPath(); c.moveTo(-5, 15); c.quadraticCurveTo(0, 15 + fl * 2, 5, 15); c.quadraticCurveTo(0, 15 + fl * 0.7, -5, 15); c.fill();
    // ramiona (łagodne krzywe)
    c.strokeStyle = col; c.lineWidth = 3.2;
    var sw = Math.sin(t * 0.006 + r.ph) * 3;
    c.beginPath(); c.moveTo(-10, 2); c.quadraticCurveTo(-19, 4 + sw, -17, 12 - sw); c.stroke();
    c.beginPath(); c.moveTo(10, 2); c.quadraticCurveTo(19, 4 - sw, 17, 12 + sw); c.stroke();
    c.lineWidth = 1.8;
    // korpus: jajo/kapsuła
    c.fillStyle = body; c.beginPath(); c.moveTo(0, -2); c.bezierCurveTo(14, -2, 13, 17, 0, 17); c.bezierCurveTo(-13, 17, -14, -2, 0, -2); c.fill(); c.stroke();
    c.shadowBlur = 0;
    c.fillStyle = dim; c.beginPath(); c.ellipse(0, 9, 5, 3.4, 0, 0, TAU); c.fill();
    // głowa: kopuła
    c.fillStyle = body; if (!small) c.shadowBlur = 10;
    c.beginPath(); c.moveTo(-12, -4); c.bezierCurveTo(-14, -22, 14, -22, 12, -4); c.bezierCurveTo(8, 0, -8, 0, -12, -4); c.fill(); c.stroke();
    c.shadowBlur = 0;
    // wizjer i oczy
    c.fillStyle = dim; c.beginPath(); pill(c, -9, -12, 18, 8); c.fill();
    var blink = (Math.sin(t * 0.0013 + r.ph * 5) > 0.985) ? 0.15 : 1;
    c.fillStyle = rgba('fx3', 1); if (r.c === 'fx3') c.fillStyle = rgba('fx1', 1);
    c.beginPath(); c.ellipse(-4, -8, 2.3, 2.3 * blink, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(4, -8, 2.3, 2.3 * blink, 0, 0, TAU); c.fill();
    // antena z bańką
    c.strokeStyle = col; c.beginPath(); c.moveTo(0, -17); c.quadraticCurveTo(4 + Math.sin(t * 0.005 + r.ph) * 3, -22, 1, -25); c.stroke();
    c.fillStyle = (Math.sin(t * 0.01 + r.ph) > 0) ? rgba('fx2', 1) : rgba('fx4', 1);
    c.beginPath(); c.arc(1, -26, 2.4, 0, TAU); c.fill();
    // przenoszona paczka (zaokrąglona kapsuła z danymi)
    if (r.carry) {
      c.strokeStyle = col; c.fillStyle = dim; c.beginPath(); pill(c, -9, 17, 18, 12); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-5, 21); c.lineTo(3, 21); c.moveTo(-5, 25); c.lineTo(0, 25); c.stroke();
    }
    c.restore();
  }

  function stepRobots(t, now) {
    var dts = t * 0.001, i; refreshZones(now);
    // ambient: utrzymuj tłok
    var amb = 0; robots.forEach(function (r) { if (r.amb) amb++; });
    if (introDone && !small && amb < maxAmbient && rnd() < 0.02) spawnRobot(null, true);
    for (i = robots.length - 1; i >= 0; i--) {
      var r = robots[i], tg = target(r), dx = tg.x - r.x, dy = tg.y - r.y, d = Math.hypot(dx, dy);
      r.t += dts;
      if (r.st === 'in') {
        var k = 14, damp = 3.2; // sprężyna z lekkim przeregulowaniem
        r.vx += (dx * k - r.vx * damp) * dts; r.vy += (dy * k - r.vy * damp) * dts;
        var rcv = r.el.getBoundingClientRect(); if (r.t - r.spotT > 0.25) { r.spotT = r.t; var ns = freeSpot(r.el); if (ns) r.spot = ns; }
        if (!inView(rcv) && r.t > 0.4) { revealEl(r.el); r.st = 'out'; r.carry = false; pickExit(r); }
        else if ((d < 24 && Math.hypot(r.vx, r.vy) < 260) || r.t > 1.4) { r.st = 'work'; r.t = 0; r.carry = false; sfx('spawanie', r.x, r.y); revealEl(r.el); sfx('zatrzask', r.x, r.y); }
      } else if (r.st === 'work') {
        r.vx += (dx * 20 - r.vx * 5) * dts; r.vy += (dy * 20 - r.vy * 5) * dts;
        if (rnd() < 0.5) addSpark(rsparks, r.x + (rnd() - 0.5) * 30, r.y + 8, (rnd() - 0.5) * 80, 20 + rnd() * 50, 0.5, 'fx4');
        if (r.t > 0.5) { r.st = 'out'; pickExit(r); }
      } else if (r.st === 'out') {
        var ex = r.tx - r.x, ey = r.ty - r.y, ed = Math.hypot(ex, ey) || 1;
        r.vx += (ex / ed) * 900 * dts; r.vy += (ey / ed) * 900 * dts;
        if (r.x < -90 || r.x > W + 90 || r.y < -90 || r.y > H + 90) { dropGL(r); robots.splice(i, 1); continue; }
      } else { // idle: krąży po ekranie
        if (d < 40 || r.t > 5) { r.tx = rnd() * W; r.ty = rnd() * H; r.t = 0; }
        r.vx += (dx * 1.2 - r.vx * 1.4) * dts; r.vy += (dy * 1.2 - r.vy * 1.4) * dts;
      }
      var rad = r.mini ? 22 * r.s : 28 * r.s;
      repel(r, rad, dts);
      r.x += r.vx * dts; r.y += r.vy * dts;
      var zz = inZone(r.x, r.y, rad);
      if (zz && r.st === 'out') { burst(rsparks, r.x, r.y, 6, 80, r.c); dropGL(r); robots.splice(i, 1); continue; }
      for (var it = 0; zz && it < 5; it++) { // twarda blokada: nie wchodzimy w blok tekstu (kilka przejść przy sąsiednich blokach)
        var d1 = r.x - (zz.l - rad), d2 = (zz.r + rad) - r.x, d3 = r.y - (zz.t - rad), d4 = (zz.b + rad) - r.y, mm = Math.min(d1, d2, d3, d4);
        if (mm === d1) { r.x = zz.l - rad - 1; r.vx = Math.min(r.vx, 0); } else if (mm === d2) { r.x = zz.r + rad + 1; r.vx = Math.max(r.vx, 0); } else if (mm === d3) { r.y = zz.t - rad - 1; r.vy = Math.min(r.vy, 0); } else { r.y = zz.b + rad + 1; r.vy = Math.max(r.vy, 0); }
        zz = inZone(r.x, r.y, rad);
      }
      if (zz) { burst(rsparks, r.x, r.y, 6, 80, r.c); dropGL(r); robots.splice(i, 1); if (r.el) revealEl(r.el); continue; }
      if (rnd() < 0.12) addSpark(rsparks, r.x, r.y + 16 * r.s, (rnd() - 0.5) * 30 - r.vx * 0.05, 30 + rnd() * 40, 0.35, 'fx4');
    }
  }
  function pickExit(r) { var p = edgePoint(); r.tx = p.x < 0 ? -200 : p.x > W ? W + 200 : p.x; r.ty = p.y < 0 ? -200 : p.y > H ? H + 200 : p.y; }
  function drawRobots(t, now) {
    rx.clearRect(0, 0, W, H);
    var lum = dark ? 1 : 0.8;
    rx.globalCompositeOperation = 'source-over';
    // wiązki montażowe
    for (var i = 0; i < robots.length; i++) {
      var r = robots[i];
      if (r.st === 'work' && r.el) {
        var rc = r.el.getBoundingClientRect(), q = Math.sin(Math.PI * Math.min(r.t / 0.75, 1));
        rx.strokeStyle = rgba(r.c, 0.5 * q); rx.lineWidth = 1.4; rx.beginPath(); rx.moveTo(r.x, r.y + 14 * r.s); rx.lineTo(rc.left + rc.width / 2, rc.top + Math.min(rc.height, 120) / 2); rx.stroke();
      }
    }
    for (i = 0; i < robots.length; i++) if (!robots[i].d3) drawRobot(rx, robots[i], now, lum);
    rx.shadowBlur = 0;
    rx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    stepSparks(rsparks, rx, t, lum);
    drawClickFx(t, lum);
    rx.globalCompositeOperation = 'source-over';
  }


  /* ---------- 3D: nanoboty z wzorcowego portfolio (three.js, zbudowane do jednego pliku nanoboty.js) ---------- */
  var GL = null;
  function gl3count() { var n = 0; robots.forEach(function (r) { if (r.d3) n++; }); return n; }
  function dropGL(r) { r.dead = true; if (r.snd) { r.snd.stop(); r.snd = null; } if (r.d3 && GL) { GL.sc.remove(r.d3); try { r.d3.dispose && r.d3.dispose(); } catch (e) {} r.d3 = null; } }
  function glResize() {
    if (!GL) return;
    GL.ren.setPixelRatio(DPR); GL.ren.setSize(W, H, false);
    GL.cam.aspect = W / H; GL.cam.position.z = (H / 2) / Math.tan(15 * Math.PI / 180); GL.cam.updateProjectionMatrix();
  }
  function initGL() {
    if (reduce || !window.Nano || GL) return;
    try {
      var N = window.Nano, T = N.THREE, cv = document.createElement('canvas');
      cv.id = 'gl'; cv.setAttribute('aria-hidden', 'true'); document.body.insertBefore(cv, rbc);
      var ren = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: !small, powerPreference: 'high-performance' });
      ren.setClearColor(0x000000, 0);
      var sc = new T.Scene(), cam = new T.PerspectiveCamera(30, W / H, 10, 5000);
      sc.environment = N.studioEnvironment(ren, small ? 'low' : 'high');
      var dl = new T.DirectionalLight(0xffffff, 2.2); dl.position.set(-300, 400, 500); sc.add(dl);
      sc.add(new T.AmbientLight(0xffffff, 0.6));
      GL = { N: N, T: T, ren: ren, sc: sc, cam: cam, cv: cv };
      glResize();
      if (window.Agent) Agent.init({ GL: GL, small: small, W: function () { return W; }, H: function () { return H; }, mouse: mouse,
        introDone: function () { return introDone; }, onAssembled: function (x, y) { burst(rsparks, x, y, 30, 220, 'fx1'); },
        overlaps: function (l, t, r, b) { return rectHitsZone(l, t, r, b, ['nav', 'capt']); } });
      flyT = 5000; buildMiniKit();
    } catch (e) { GL = null; if (window.console) console.warn('WebGL niedostępny, zostają roboty 2D'); }
  }
  function stepGL(dt, now) {
    if (!GL) return;
    var dts = dt * 0.001, i;
    for (i = 0; i < robots.length; i++) {
      var r = robots[i]; if (!r.d3) continue;
      r.d3.position.set(r.x - W / 2, -(r.y - H / 2), 0);
      r.d3.scale.setScalar(22 * r.s); r.d3.rotation.y += dts * 3;
    }
    if (window.Agent && Agent.ready) Agent.update(dt, now);
    stepFly(dts, dt); stepSwarm(dts, dt);
    if (window.Snd && Snd.on) syncSounds();
    GL.ren.render(GL.sc, GL.cam);
  }
  /* mini-drony z filmu: okrągłe, sześciokątny pancerz, świecący rdzeń (rój po orbitach + dostawcy sekcji) */
  var miniFactory = null, swarm = [], swarmC = { x: 0, y: 0, R: 200, init: false };
  function buildMiniKit() {
    var T = GL.T, core = new T.MeshBasicMaterial({ color: 0xbff8ff }), shell = new T.MeshStandardMaterial({ color: 0x24344f, metalness: 0.85, roughness: 0.28, emissive: 0x0a2a44, emissiveIntensity: 0.7 }), rim = new T.MeshBasicMaterial({ color: 0x3fd8ff });
    var gCore = new T.SphereGeometry(0.32, 14, 10), gPlate = new T.CylinderGeometry(0.3, 0.3, 0.1, 6), gRing = new T.TorusGeometry(0.62, 0.05, 6, 6), gCap = new T.CylinderGeometry(0.34, 0.34, 0.08, 6);
    var cv = document.createElement('canvas'); cv.width = cv.height = 64; var x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(120,235,255,.6)'); g.addColorStop(0.3, 'rgba(60,170,255,.22)'); g.addColorStop(1, 'rgba(30,100,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    var spr = new T.SpriteMaterial({ map: new T.CanvasTexture(cv), blending: T.AdditiveBlending, transparent: true, depthWrite: false });
    miniFactory = function () {
      var grp = new T.Group(), i, pv, pl;
      grp.add(new T.Mesh(gCore, core));
      for (i = 0; i < 6; i++) { pv = new T.Group(); pv.rotation.y = i * Math.PI / 3; pl = new T.Mesh(gPlate, shell); pl.position.x = 0.56; pl.rotation.z = Math.PI / 2; pv.add(pl); grp.add(pv); }
      var top = new T.Mesh(gCap, shell); top.position.y = 0.5; var bot = new T.Mesh(gCap, shell); bot.position.y = -0.5; grp.add(top, bot);
      var ring = new T.Mesh(gRing, rim); ring.rotation.x = Math.PI / 2; grp.add(ring);
      var sp = new T.Sprite(spr); sp.scale.set(2.3, 2.3, 1); grp.add(sp);
      grp.userData.spin = 1 + rnd() * 2; return grp;
    };
    var n = small ? 5 : 10;
    for (var j = 0; j < n; j++) {
      var m = miniFactory(); m.scale.setScalar(16 + rnd() * 8); m.visible = false; GL.sc.add(m);
      swarm.push({ g: m, base: m.scale.x, k: 1, sx: 0, sy: 0, rad: 14, th: rnd() * TAU, w: (0.25 + rnd() * 0.5) * (rnd() < 0.5 ? 1 : -1), k: 0.8 + rnd() * 0.75, incl: (rnd() - 0.5) * 1.2, roll: (rnd() - 0.5) * 1.6 });
    }
  }
  var ev = null;
  function stepSwarm(dts, dt) {
    if (!swarm.length) return;
    var tx, ty, tR, vr = vid ? vid.getBoundingClientRect() : null;
    if (vr && vr.bottom > 0 && vr.top < H) { tx = vr.left + vr.width * 0.62; ty = vr.top + vr.height * 0.46; tR = Math.min(vr.height, vr.width * 0.5) * 0.42; }
    else { tx = W * (W > 900 ? 0.7 : 0.5); ty = H * 0.5; tR = Math.min(W * (W > 900 ? 0.3 : 0.5), H * 0.46) * 0.95; }
    if (!swarmC.init) { swarmC.x = tx; swarmC.y = ty; swarmC.R = tR; swarmC.init = true; }
    var f = Math.min(1, dts * 2.5); swarmC.x += (tx - swarmC.x) * f; swarmC.y += (ty - swarmC.y) * f; swarmC.R += (tR - swarmC.R) * f;
    if (!ev) ev = new GL.T.Euler();
    var vis = introDone, i, s, q = Math.floor(swarm.length * Math.max(0.4, Q));
    for (i = 0; i < swarm.length; i++) {
      s = swarm[i]; s.g.visible = vis; if (!vis) continue;
      s.th += s.w * dts; ev.set(s.incl, 0, s.roll);
      s.g.position.set(Math.cos(s.th) * swarmC.R * s.k, 0, Math.sin(s.th) * swarmC.R * s.k * 0.7).applyEuler(ev);
      s.g.position.x += swarmC.x - W / 2; s.g.position.y = -(swarmC.y - H / 2) + s.g.position.y; s.g.position.z *= 0.6;
      s.g.rotation.y += dts * s.g.userData.spin;
      s.sx = s.g.position.x + W / 2; s.sy = H / 2 - s.g.position.y; s.rad = s.base * 0.9;
      var inz = !!inZone(s.sx, s.sy, s.rad); s.k = inz ? 0 : Math.min(1, s.k + dts * 3); s.g.scale.setScalar(Math.max(0.001, s.base * s.k)); s.g.visible = s.k > 0.05;
    }
  }
  /* dźwięk przestrzenny: źródła idą za robotami */
  function sfx(n, x, y, v) { if (window.Snd && Snd.on) Snd.play(n, x, y, v); }
  function syncSounds() {
    var i, r, w;
  }
  /* przelatujący w tle dron w jakości wysokiej (4K) */
  var fly = null, flyT = 1e9;
  function stepFly(dts, dt) {
    if (small) return;
    if (!fly) {
      if (!introDone) return; flyT -= dt; if (flyT > 0) return;
      var a = edgePoint(), b = edgePoint(); if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < W * 0.6) b = { x: W - a.x, y: H - a.y };
      fly = { b: GL.N.createDron({ quality: 'high', light: true, shadow: false, hover: 0 }), t: 0, d: 8 + rnd() * 3, a: a, c: { x: rnd() * W, y: rnd() * H }, e: b, x: a.x, y: a.y, px: a.x, py: a.y };
      fly.b.scale.setScalar(150); fly.b.setAction('move'); GL.sc.add(fly.b); sfx('przelot', a.x, a.y);
      fly.snd = (window.Snd && Snd.on) ? Snd.loop('dron', function () { return fly ? { x: fly.x, y: fly.y } : null; }, 0.35) : null;
      return;
    }
    fly.t += dts; var q = fly.t / fly.d, u = 1 - q;
    fly.px = fly.x; fly.py = fly.y;
    fly.x = u * u * fly.a.x + 2 * u * q * fly.c.x + q * q * fly.e.x; fly.y = u * u * fly.a.y + 2 * u * q * fly.c.y + q * q * fly.e.y;
    var vx = (fly.x - fly.px) / Math.max(dts, 0.001), vy = (fly.y - fly.py) / Math.max(dts, 0.001);
    fly.b.position.set(fly.x - W / 2, -(fly.y - H / 2), -260);
    fly.b.rotation.set(Math.max(-0.5, Math.min(0.5, vy * 0.0006)), Math.max(-1.1, Math.min(1.1, vx * 0.0012)), Math.max(-0.5, Math.min(0.5, -vx * 0.0008)));
    fly.b.update(dts);
    var fz = !!inZone(fly.x, fly.y, 70); fly.k = fz ? 0 : Math.min(1, (fly.k == null ? 1 : fly.k) + dts * 3); fly.b.scale.setScalar(Math.max(0.01, 150 * fly.k)); fly.b.visible = fly.k > 0.05;
    if (q >= 1) { GL.sc.remove(fly.b); try { fly.b.dispose && fly.b.dispose(); } catch (e) {} if (fly.snd) fly.snd.stop(); fly = null; flyT = 9000 + rnd() * 8000; }
  }

  window.__ents = function () {
    var out = [], i, r, s, rd, a = window.Agent && Agent.screen;
    for (i = 0; i < robots.length; i++) { r = robots[i], rd = (r.mini ? 22 : 28) * r.s; out.push({ k: r.mini ? 'mini-dostawca' : 'robot2d', l: r.x - rd, t: r.y - rd, r: r.x + rd, b: r.y + rd }); }
    for (i = 0; i < swarm.length; i++) { s = swarm[i]; if (s.g.visible && s.k > 0.5) out.push({ k: 'mini-rój', l: s.sx - s.rad, t: s.sy - s.rad, r: s.sx + s.rad, b: s.sy + s.rad }); }
    if (fly && fly.b.visible && fly.k > 0.5) out.push({ k: 'dron-4K', l: fly.x - 70, t: fly.y - 70, r: fly.x + 70, b: fly.y + 70 });
    if (a && a.alpha > 0.1) out.push({ k: 'asystent', l: a.x - a.h * 0.28, t: a.y - a.h / 2, r: a.x + a.h * 0.28, b: a.y + a.h / 2 });
    return out;
  };
  /* ---------- film mózgu: leniwe ładowanie, pauza poza kadrem, reduced-motion = plakat ---------- */
  var vid = document.getElementById('mozg-video');
  if (vid) {
    if (!small && innerWidth >= 800) vid.poster = 'assets/wideo/mozg-poster-1600.webp';
    if (!reduce && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { if (!vid.getAttribute('src')) vid.src = (small || innerWidth < 800) ? 'assets/wideo/mozg-720.mp4' : 'assets/wideo/mozg-1080.mp4'; var pr = vid.play(); if (pr && pr.catch) pr.catch(function () {}); }
          else if (vid.pause) vid.pause();
        });
      }, { rootMargin: '150px' }).observe(vid);
    }
  }

  /* ---------- klik: dźwięk + błysk/fala/iskry/laser (za każdym razem inny efekt) ---------- */
  var csparks = [], fxs = [], fxOrder = ['ring', 'flash', 'sparks', 'laser', 'scan', 'shock'], fxIdx = rnd() * 6 | 0, lastSnd = '', SND = ['hotspot', 'zatrzask', 'puls', 'przejscie', 'spawanie', 'przelot'];
  function clickFx(x, y, el, quiet) {
    var t = fxOrder[fxIdx % fxOrder.length]; fxIdx += 1 + (rnd() * 2 | 0);
    var col = COLS[rnd() * 3 | 0];
    if (el && el.classList) { el.classList.remove('zap'); void el.offsetWidth; el.classList.add('zap'); setTimeout(function () { el.classList.remove('zap'); }, 650); }
    if (!quiet) { var n; do { n = SND[rnd() * SND.length | 0]; } while (n === lastSnd); lastSnd = n; sfx(n, x, y); }
    if (reduce) return;
    if (t === 'ring') { fxs.push({ t: 'ring', x: x, y: y, l: 0, d: 0.8, c: col }); fxs.push({ t: 'ring', x: x, y: y, l: -0.15, d: 0.8, c: 'fx1' }); }
    else if (t === 'flash') fxs.push({ t: 'flash', x: x, y: y, l: 0, d: 0.5, c: col });
    else if (t === 'sparks') { burst(csparks, x, y, 34, 300, 'fx4'); burst(csparks, x, y, 14, 200, col); fxs.push({ t: 'flash', x: x, y: y, l: 0, d: 0.25, c: 'fx4' }); }
    else if (t === 'laser') { var p = edgePoint(); fxs.push({ t: 'laser', x1: p.x, y1: p.y, x: x, y: y, l: 0, d: 0.45, c: col }); burst(csparks, x, y, 16, 220, col); }
    else if (t === 'scan') fxs.push({ t: 'scan', y: y, l: 0, d: 0.7, c: col });
    else { fxs.push({ t: 'ring', x: x, y: y, l: 0, d: 0.6, c: col }); var tg = el && el.closest ? (el.closest('.card, .panel') || el) : null; if (tg && tg.classList) { tg.classList.add('shake'); setTimeout(function () { tg.classList.remove('shake'); }, 400); } }
    if (fxs.length > 24) fxs.splice(0, fxs.length - 24);
  }
  function drawClickFx(dt, lum) {
    var dts = dt * 0.001; cx2.clearRect(0, 0, W, H); if (!fxs.length && !csparks.length) return; var rx = cx2; rx.globalCompositeOperation = dark ? 'lighter' : 'source-over'; rx.lineCap = 'round';
    for (var i = fxs.length - 1; i >= 0; i--) {
      var f = fxs[i]; f.l += dts; if (f.l < 0) continue; var q = f.l / f.d; if (q >= 1) { fxs.splice(i, 1); continue; }
      if (f.t === 'ring') { rx.strokeStyle = rgba(f.c, (1 - q) * 0.9 * lum); rx.lineWidth = 1 + 4 * (1 - q); rx.beginPath(); rx.arc(f.x, f.y, 8 + q * 190, 0, TAU); rx.stroke(); }
      else if (f.t === 'flash') { var rr = 40 + q * 280, g = rx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rr); g.addColorStop(0, rgba(f.c, (1 - q) * 0.85 * lum)); g.addColorStop(1, rgba(f.c, 0)); rx.fillStyle = g; rx.fillRect(f.x - rr, f.y - rr, rr * 2, rr * 2); }
      else if (f.t === 'laser') { rx.strokeStyle = rgba(f.c, (1 - q) * 0.25 * lum); rx.lineWidth = 8; rx.beginPath(); rx.moveTo(f.x1, f.y1); rx.lineTo(f.x, f.y); rx.stroke(); rx.strokeStyle = rgba(f.c, (1 - q) * 0.95 * lum); rx.lineWidth = 2; rx.stroke(); }
      else if (f.t === 'scan') { var yy = f.y + (q - 0.5) * H * 1.2; var g2 = rx.createLinearGradient(0, yy - 60, 0, yy + 4); g2.addColorStop(0, rgba(f.c, 0)); g2.addColorStop(1, rgba(f.c, (1 - q) * 0.5 * lum)); rx.fillStyle = g2; rx.fillRect(0, yy - 60, W, 64); rx.fillStyle = rgba(f.c, (1 - q) * lum); rx.fillRect(0, yy, W, 2); }
    }
    stepSparks(csparks, rx, dt, lum); rx.globalCompositeOperation = 'source-over';
  }
  addEventListener('click', function (e) {
    var el = e.target && e.target.closest && e.target.closest('a, button, .card, .panel, .chips li, .timeline li, .badge, .agent-img, .logo, .theme, .hero-art');
    if (!el) return;
    clickFx(e.clientX || innerWidth / 2, e.clientY || innerHeight / 2, el, el.id === 'snd');
  }, true);

  /* ---------- efekt pisania w hero ---------- */
  var typedStarted = false, caretEl = null;
  var PHRASES = ['whoami', 'reklama --wizualna --eventy', 'wykończenia --pod-klucz', 'ai --narzędzia --wyceny', 'git push --uczę-się'];
  function startTyping() {
    if (typedStarted) return; typedStarted = true;
    var h1 = document.getElementById('h-hero'); h1.style.minHeight = h1.offsetHeight + 'px'; var walker = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT), items = [], n;
    while ((n = walker.nextNode())) { items.push({ n: n, t: n.nodeValue }); }
    var full = h1.textContent; h1.setAttribute('aria-label', full);
    items.forEach(function (it) { it.n.nodeValue = ''; });
    var cur = document.createElement('span'); cur.className = 'caret'; cur.setAttribute('aria-hidden', 'true'); caretEl = cur;
    var ii = 0, ci = 0;
    (function step() {
      if (ii >= items.length) { setTimeout(function () { cur.remove(); }, 1200); termLoop(); return; }
      var it = items[ii]; it.n.nodeValue = it.t.slice(0, ++ci);
      it.n.parentNode.insertBefore(cur, it.n.nextSibling);
      if (ci >= it.t.length) { ii++; ci = 0; }
      setTimeout(step, 55);
    })();
  }
  function termLoop() {
    var el = document.getElementById('typed'), pi = 0;
    function typeP() {
      var s = PHRASES[pi % PHRASES.length], i = 0; el.textContent = '';
      (function add() { el.textContent = s.slice(0, ++i); if (i < s.length) setTimeout(add, 60); else setTimeout(del, 1700); })();
    }
    function del() { var s = el.textContent; (function rm() { s = s.slice(0, -1); el.textContent = s; if (s.length) setTimeout(rm, 25); else { pi++; setTimeout(typeP, 250); } })(); }
    typeP();
  }

  /* ---------- obserwator sekcji ---------- */
  var els = document.querySelectorAll('.reveal');
  if (reduce || !('IntersectionObserver' in window)) {
    els.forEach(function (e) { e.classList.add('in'); });
    document.getElementById('typed').textContent = 'whoami';
    drawBG(0, true);
    return;
  }
  var io = new IntersectionObserver(function (ws) {
    ws.forEach(function (w) { if (w.isIntersecting) { w.target.__q = performance.now(); queue.push(w.target); io.unobserve(w.target); (function (t) { setTimeout(function () { t.classList.add('in'); }, 2000); })(w.target); } });
  }, { threshold: 0.1 });
  els.forEach(function (e) { io.observe(e); });
  // zabezpieczenie: gdyby pętla nie ruszyła, ramki i tak dostaną poświatę (treść jest widoczna zawsze)
  setTimeout(function () { if (!window.__ok) els.forEach(function (e) { e.classList.add('in'); }); }, 4000);

  /* ---------- intro: deszcz tokenów w 3D ---------- */
  var intro = document.getElementById('intro'), introEl = document.getElementById('introtxt'), bar = document.getElementById('introbar'), skipBtn = document.getElementById('skip');
  var introOn = root.classList.contains('intro'), introT = 0, INTRO_MS = 4200, lines = ['> inicjalizacja…', '> ładowanie sieci neuronowej…', '> roboty w drodze…', '> start.'];
  var cols = [], ICH = '01{}<>/=;()$#abcdef'.split('');
  function buildCols() {
    cols.length = 0; var n = small ? 26 : 58;
    for (var i = 0; i < n; i++) cols.push({ x: (i / (n - 1) - 0.5) * 2.3, z: rnd() * 1.5 - 0.6, y: rnd() * -1.4, v: 0.25 + rnd() * 0.45, L: 10 + (rnd() * 10 | 0), ch: [], w: rnd() < 0.2 ? WORDS[rnd() * WORDS.length | 0] : null });
  }
  buildCols();
  function drawIntro(dt) {
    introT += dt;
    ix.globalCompositeOperation = 'source-over';
    ix.fillStyle = '#02040a'; ix.fillRect(0, 0, W, H);
    var a = 0.5 * Math.sin(introT * 0.0006), ca = Math.cos(a), sa = Math.sin(a), D = W * 0.9, cx = W / 2, cy = H / 2;
    ix.textAlign = 'center'; ix.globalCompositeOperation = 'lighter';
    for (var i = 0; i < cols.length; i++) {
      var c = cols[i]; c.y += c.v * dt * 0.001; if (c.y > 1.5) { c.y = -0.3; c.w = rnd() < 0.2 ? WORDS[rnd() * WORDS.length | 0] : null; }
      var X = c.x * W * 0.5, Z = c.z * W * 0.6, x1 = X * ca + Z * sa, z1 = -X * sa + Z * ca, f = D / (D + z1);
      var px = cx + x1 * f, sz = Math.max(8, 16 * f), hy = cy + (c.y - 0.5) * H * f;
      ix.font = sz + 'px ui-monospace, Consolas, monospace';
      var depthA = Math.min(1, f * 0.8);
      for (var j = 0; j < c.L; j++) {
        if (!c.ch[j] || rnd() < 0.03) c.ch[j] = ICH[rnd() * ICH.length | 0];
        var yy = hy - j * sz * 1.2; if (yy < -20 || yy > H + 20) continue;
        ix.fillStyle = j === 0 ? 'rgba(220,255,235,' + depthA + ')' : 'rgba(57,255,136,' + (depthA * (1 - j / c.L) * 0.75).toFixed(3) + ')';
        ix.fillText(c.ch[j], px, yy);
      }
      if (c.w) { ix.font = '700 ' + (sz * 1.1) + 'px ui-monospace, Consolas, monospace'; ix.fillStyle = 'rgba(25,240,255,' + depthA + ')'; ix.fillText(c.w, px, hy + sz * 1.4); }
    }
    ix.textAlign = 'start';
    var pr = Math.min(introT / INTRO_MS, 1); bar.style.width = (pr * 100) + '%';
    var li = Math.min(Math.floor(pr * lines.length), lines.length - 1); introEl.textContent = lines.slice(0, li + 1).join('\n');
    if (introT >= INTRO_MS) endIntro(false);
  }
  var introEnded = false;
  function endIntro(fast) {
    if (introEnded) return; introEnded = true;
    if (fast) intro.style.transitionDuration = '.3s';
    intro.classList.add('out'); root.classList.remove('intro');
    introDone = true; lastSpawn = performance.now(); if (window.Agent) Agent.begin(); startTyping();
    setTimeout(function () { intro.style.display = 'none'; }, fast ? 350 : 850);
    // pierwsza fala robotów: tłok od krawędzi
    if (!small) for (var i = 0; i < 2; i++) spawnRobot(null, true);
  }
  if (!introOn) { introDone = true; intro.style.display = 'none'; introEnded = true; }
  else {
    skipBtn.addEventListener('click', function () { endIntro(true); });
    addEventListener('keydown', function (e) { if (e.key === 'Escape') endIntro(true); });
    skipBtn.focus({ preventScroll: true });
  }

  /* ---------- główna pętla ---------- */
  var last = 0, ema = 16, slow = 0, running = false;
  function frame(now) {
    if (document.hidden) { running = false; return; }
    requestAnimationFrame(frame);
    var dt = Math.min(now - last, 50); last = now; if (dt <= 0) return;
    ema = ema * 0.95 + dt * 0.05;
    if (ema > 24) { if (++slow > 45 && Q > 0.3) { Q *= 0.8; slow = 0; } } else slow = Math.max(0, slow - 1);
    window.__ok = true;
    if (!introEnded) drawIntro(dt);
    drawBG(dt, false);
    dispatch(now);
    stepRobots(dt, now);
    stepGL(dt, now);
    if (window.Snd) Snd.tick();
    drawRobots(dt, now);
  }
  (function loadNano() {
    var sc = document.createElement('script'); sc.src = 'nanoboty.js'; sc.async = true;
    sc.onload = initGL; sc.onerror = function () {}; document.head.appendChild(sc);
  })();
  function start() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) start(); });
  start();
})();
