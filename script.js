(function () {
  'use strict';
  var root = document.documentElement;
  var TAU = Math.PI * 2;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var small = innerWidth < 700 || (navigator.hardwareConcurrency || 8) <= 4;
  var Q = small ? 0.5 : 1;            // jakość (skaluje liczbę cząsteczek), zmniejsza się adaptacyjnie
  var DPR = Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.5);
  var W = 0, H = 0, mouse = { x: 0.5, y: 0.5 };
  var dark = true, C = {}, RGB = {};
  var rnd = Math.random;

  /* ---------- motyw ---------- */
  var themeBtn = document.getElementById('theme');
  function readColors() {
    var cs = getComputedStyle(root);
    dark = root.dataset.motyw !== 'jasny';
    ['fx1', 'fx2', 'fx3', 'fx4'].forEach(function (k) { C[k] = cs.getPropertyValue('--' + k).trim().replace(/\s+/g, ''); });
    ['fx1', 'fx2', 'fx3', 'fx4'].forEach(function (k) { RGB[k] = 'rgb(' + C[k] + ')'; });
    themeBtn.setAttribute('aria-pressed', dark ? 'true' : 'false');
  }
  function setTheme(n) {
    root.dataset.motyw = n; try { localStorage.setItem('motyw', n); } catch (e) {} readColors();
    if (window.__bgMedia) window.__bgMedia(); if (!dark && window.__loadWyspa) window.__loadWyspa();
    if (reduce) drawBG(0, true);
  }
  themeBtn.addEventListener('click', function () { // przejście: fala od przycisku (View Transitions), zapas: błysk
    var n = dark ? 'jasny' : 'ciemny';
    if (reduce) { setTheme(n); return; }
    var r = themeBtn.getBoundingClientRect(), x = innerWidth / 2, y = innerHeight * 0.56, R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    if (document.startViewTransition) {
      var vt = document.startViewTransition(function () { setTheme(n); });
      vt.ready.then(function () {
        root.animate({ clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + R + 'px at ' + x + 'px ' + y + 'px)'] }, { duration: 1500, easing: 'cubic-bezier(.75,0,.25,1)', pseudoElement: '::view-transition-new(root)' });
      }).catch(function () {});
    } else { root.classList.add('theme-flash'); setTimeout(function () { setTheme(n); }, 180); setTimeout(function () { root.classList.remove('theme-flash'); }, 700); }
    cam.sh = 0.9; smBoost = 1; if (window.Snd && Snd.on) { Snd.play('przejscie'); Snd.sweep('swoosh', x, y, innerWidth / 2, innerHeight / 2, 1.2, 0.7); }
  });
  readColors();
  function rgba(k, a) { return 'rgba(' + C[k] + ',' + a.toFixed(3) + ')'; }

  /* ---------- płótna ---------- */
  var bgc = document.getElementById('fx'), bx = bgc.getContext('2d');
  var rbc = document.getElementById('rb'), rx = rbc.getContext('2d');
  var inc = document.getElementById('introfx'), ix = inc.getContext('2d');
  var fcc = document.getElementById('fxc'), cx2 = fcc.getContext('2d');
  var sfc = document.getElementById('splashfx'), sx = sfc.getContext('2d');
  function sizeCanvas(c, ctx) {
    c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  function resize() {
    W = innerWidth; H = innerHeight;
    sizeCanvas(bgc, bx); sizeCanvas(rbc, rx); sizeCanvas(inc, ix); sizeCanvas(fcc, cx2); sizeCanvas(sfc, sx);
    if (typeof glResize === 'function') glResize();
    if (typeof isleResize === 'function' && isleC) isleResize();
    if (window.Wyspa && Wyspa.ready) Wyspa.resize(W, H);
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
  var NET = false; // sieć neuronów na canvasie wyłączona (nie dubluje filmu mózgu w tle)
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
    // --- mózg (sieć neuronów wyłączona: tło to film mózgu) ---
    if (NET) {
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
    }
    // --- spadające znaki ---
    bx.font = '12px ui-monospace, Consolas, monospace';
    var ns = dark ? Math.floor(streams.length * Q) : 0;
    for (i = 0; i < ns; i++) {
      var s = streams[i]; if (!still) { s.y += s.v * t * 0.001; if (s.y > 1.3) { s.y = -0.1; s.x = rnd(); } }
      for (j = 0; j < s.len; j++) {
        if (!s.ch[j] || (!still && rnd() < 0.01)) s.ch[j] = GLY[rnd() * GLY.length | 0];
        bx.fillStyle = rgba('fx3', (j === 0 ? 0.55 : 0.28 * (1 - j / s.len)) * lum);
        bx.fillText(s.ch[j], s.x * W, s.y * H - j * 14);
      }
    }
    // --- pył ---
    var nd = dark ? Math.floor(dust.length * Q) : 0;
    for (i = 0; i < nd; i++) {
      var d = dust[i];
      if (!still) { d.p += t * 0.0006 * d.z; d.y -= t * 0.00002 * d.z; if (d.y < -0.02) d.y = 1.02; }
      bx.fillStyle = rgba(i % 7 === 0 ? 'fx4' : 'fx1', (0.18 + 0.3 * d.z) * lum);
      var dxp = ((d.x + Math.sin(d.p) * 0.01) * W) + (mouse.x - 0.5) * 20 * d.z, dyp = d.y * H;
      if (!still && inZone(dxp, dyp, 4)) continue; // pył nie prześwieca przez litery (bez „dodatkowych kropek” przy tekście)
      bx.fillRect(dxp, dyp, d.s, d.s);
    }
    if (still) return;
    // --- lasery ---
    laserT -= t;
    if (dark && laserT <= 0 && lasers.length < 1) { newLaser(); laserT = 6000 + rnd() * 5000; }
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
  var robots = [], rsparks = [], introDone = false, lastSpawn = 0, hot = 0;
  var maxAmbient = 3;
  var COLS = ['fx1', 'fx2', 'fx3'];
  var maxAmbient2 = small ? 2 : 3;

  /* strefy zakazane: prostokąty bloków tekstu, przycisków i menu (roboty ich unikają i latają pod nimi) */
  var zones = [], zonesT = -1e9, ZSEL = '.top .nav, h1, h2, h3, main p, .chips li, .btn, .badge, .timeline li, #capt.on';
  function refreshZones(now) {
    if (now - zonesT < 60) return; zonesT = now; zones.length = 0;
    var els = document.querySelectorAll(ZSEL), i, rc;
    for (i = 0; i < els.length; i++) { rc = els[i].getBoundingClientRect(); if (rc.width < 2 || rc.height < 2 || rc.bottom < -40 || rc.top > H + 40) continue; zones.push({ l: rc.left, t: rc.top, r: rc.right, b: rc.bottom, k: els[i].classList.contains('nav') ? 'nav' : els[i].id === 'capt' ? 'capt' : 'text' }); }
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
  // wolny punkt przy bloku (poza strefami zakazanymi), do którego robot dowozi element
  function freeSpot(el) {
    var rc = el.getBoundingClientRect(), cx = rc.left + rc.width / 2, cy = rc.top + rc.height / 2, o = 38;
    var c = [[rc.left - o, rc.top - o], [rc.right + o, rc.top - o], [cx, rc.top - o], [rc.left - o, cy], [rc.right + o, cy], [rc.left - o, rc.bottom + o], [rc.right + o, rc.bottom + o], [cx, rc.bottom + o]], i;
    for (i = 0; i < c.length; i++) if (c[i][0] > 16 && c[i][0] < W - 16 && c[i][1] > 70 && c[i][1] < H - 16 && !inZone(c[i][0], c[i][1], 24)) return { x: c[i][0], y: c[i][1] };
    return null;
  }
  function edgePoint() {
    var s = rnd() * 4 | 0, m = 60;
    if (s === 0) return { x: rnd() * W, y: -m };
    if (s === 1) return { x: rnd() * W, y: H + m };
    if (s === 2) return { x: -m, y: rnd() * H };
    return { x: W + m, y: rnd() * H };
  }
  function spawnRobot(el, ambient) { // ambient = małe roboty 2D w tle
    var p = edgePoint(), r = { x: p.x, y: p.y, vx: 0, vy: 0, s: 0.55 + rnd() * 0.3, c: COLS[rnd() * 3 | 0], el: null, st: 'idle', t: 0, ph: rnd() * TAU, tx: rnd() * W, ty: rnd() * H, amb: true, carry: false };
    r.vx = (r.tx - r.x) * 0.3; r.vy = (r.ty - r.y) * 0.3; robots.push(r); return r;
  }
  function inView(rc) { return rc.bottom > 40 && rc.top < H - 10 && rc.right > 0 && rc.left < W; }
  function target(r) { return { x: r.tx, y: r.ty }; }

  /* ---------- składanie przy przewijaniu: postęp elementu zależy od jego pozycji na ekranie, nie od czasu ---------- */
  var pieces = [], PSEL = '.eyebrow, h2, .sub, .panel, .panel p, .card, .timeline li, .chips li, #kontakt .btn', maxCarry = small ? 3 : 6, piecesOn = false;
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function initPieces() {
    var sel = PSEL.split(', ').map(function (x) { return x.indexOf('#') === 0 ? x : 'main section:not(.hero) ' + x; }).join(', ');
    document.querySelectorAll(sel).forEach(function (el) {
      el.classList.add('piece');
      pieces.push({ el: el, p: 1, st: '', ty: 0, robot: null, E: edgePoint(), X: edgePoint(), spot: null, spotT: -9, glow: false, big: el.matches('.panel, .card, h2, .panel p, .sub, .timeline li, .btn'), noSpot: false });
    });
    root.classList.add('pieces'); piecesOn = true;
  }
  function updatePieces(now) {
    if (!piecesOn) return;
    var i, pc, rc, p, st, top;
    for (i = 0; i < pieces.length; i++) { pc = pieces[i]; pc.rc = pc.el.getBoundingClientRect(); }
    for (i = 0; i < pieces.length; i++) {
      pc = pieces[i]; rc = pc.rc; top = rc.top - pc.ty; // pozycja bez przesunięcia wynikającego z animacji
      if (top + rc.height < -60) p = 1; else if (top > H * 1.04) p = 0; else p = clamp01((H * 0.98 - top) / (H * 0.38));
      pc.p = p; st = p >= 1 ? 'done' : p <= 0 ? 'hide' : 'build';
      pc.ty = st === 'done' ? 0 : st === 'hide' ? 40 : (1 - p) * 40;
      if (st !== pc.st) { pc.el.dataset.st = st; pc.st = st; }
      if (st === 'build') pc.el.style.setProperty('--p', p.toFixed(3));
      if (p >= 0.75 && !pc.glow) { pc.glow = true; pc.el.classList.remove('glow'); void pc.el.offsetWidth; pc.el.classList.add('glow'); assembleFx(pc); }
      else if (p < 0.4 && pc.glow) { pc.glow = false; pc.el.classList.remove('glow'); }
      // robot-nosiciel: tylko gdy element jest w pasie składania i widoczny
      if (!pc.robot && pc.big && st === 'build' && p < 0.5 && introDone && !pc.noSpot && inView(rc) && carriers() < maxCarry) {
        pc.spot = freeSpot(pc.el); pc.spotT = 0;
        if (!pc.spot) pc.noSpot = true; else spawnCarrier(pc);
      }
      if (st !== 'build') pc.noSpot = false;
    }
  }
  function carriers() { var n = 0; for (var i = 0; i < robots.length; i++) if (robots[i].piece) n++; return n; }
  function spawnCarrier(pc) {
    var r = { x: pc.E.x, y: pc.E.y, vx: 0, vy: 0, s: 0.9 + rnd() * 0.3, c: COLS[rnd() * 3 | 0], el: pc.el, piece: pc, st: 'carry', t: 0, ph: rnd() * TAU, tx: 0, ty: 0, amb: false, carry: true };
    r.vx = (pc.spot.x - r.x) * 0.4; r.vy = (pc.spot.y - r.y) * 0.4;
    if (GL && miniFactory) { r.d3 = miniFactory(); r.mini = true; r.crate = makeCrate(); r.d3.add(r.crate); GL.sc.add(r.d3); }
    pc.robot = r; robots.push(r); return r;
  }
  function makeCrate() { // paczka z elementem (siatka), znika w chwili wkładania
    var T = GL.T, g = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.3, 0.9, 1.3)), new T.LineBasicMaterial({ color: 0x7defff, transparent: true, opacity: 0.9 }));
    g.position.y = -1.25; return g;
  }
  function releaseCarrier(r, remove) {
    if (r.piece) { r.piece.robot = null; }
    if (remove) { r.dead = true; }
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
    updatePieces(now);
    var amb = 0; robots.forEach(function (r) { if (r.amb) amb++; });
    if (introDone && !small && amb < maxAmbient && rnd() < 0.02) spawnRobot(null, true);
    for (i = robots.length - 1; i >= 0; i--) {
      var r = robots[i], rad = (r.mini ? 22 * r.s : 28 * r.s) + 6, pc = r.piece, tg, dx, dy;
      r.t += dts;
      if (pc) {
        var p = pc.p;
        if (pc.st !== 'build' || r.dead) { dropGL(r); if (pc.robot === r) pc.robot = null; robots.splice(i, 1); continue; }
        if (r.t - pc.spotT > 0.25) { pc.spotT = r.t; var ns = freeSpot(pc.el); if (ns) pc.spot = ns; }
        var S = pc.spot || { x: r.x, y: r.y };
        if (p < 0.55) { var u = p / 0.55; u = 1 - (1 - u) * (1 - u); tg = { x: pc.E.x + (S.x - pc.E.x) * u, y: pc.E.y + (S.y - pc.E.y) * u }; if (r.st !== 'carry') r.st = 'carry'; }
        else if (p < 0.8) { tg = S; if (r.st !== 'work') { r.st = 'work'; r.carry = false; if (r.crate) r.crate.visible = false; sfx('zatrzask', r.x, r.y); } }
        else { var w = (p - 0.8) / 0.2; tg = { x: S.x + (pc.X.x - S.x) * w, y: S.y + (pc.X.y - S.y) * w }; if (r.st !== 'leave') { r.st = 'leave'; sfx('spawanie', r.x, r.y); } }
        dx = tg.x - r.x; dy = tg.y - r.y;
        r.vx += (dx * 16 - r.vx * 4.2) * dts; r.vy += (dy * 16 - r.vy * 4.2) * dts;
        if (r.st === 'work' && rnd() < 0.5) addSpark(rsparks, r.x + (rnd() - 0.5) * 24, r.y + 8, (rnd() - 0.5) * 80, 20 + rnd() * 50, 0.5, 'fx4');
      } else { // ambient: krąży po ekranie
        dx = r.tx - r.x; dy = r.ty - r.y;
        if (Math.hypot(dx, dy) < 40 || r.t > 5) { r.tx = rnd() * W; r.ty = rnd() * H; r.t = 0; }
        r.vx += (dx * 1.2 - r.vx * 1.4) * dts; r.vy += (dy * 1.2 - r.vy * 1.4) * dts;
      }
      repel(r, rad, dts);
      r.x += r.vx * dts; r.y += r.vy * dts;
      var zz = inZone(r.x, r.y, rad);
      for (var it = 0; zz && it < 5; it++) { // twarda blokada: nie wchodzimy w blok tekstu (kilka przejść przy sąsiednich blokach)
        var d1 = r.x - (zz.l - rad), d2 = (zz.r + rad) - r.x, d3 = r.y - (zz.t - rad), d4 = (zz.b + rad) - r.y, mm = Math.min(d1, d2, d3, d4);
        if (mm === d1) { r.x = zz.l - rad - 1; r.vx = Math.min(r.vx, 0); } else if (mm === d2) { r.x = zz.r + rad + 1; r.vx = Math.max(r.vx, 0); } else if (mm === d3) { r.y = zz.t - rad - 1; r.vy = Math.min(r.vy, 0); } else { r.y = zz.b + rad + 1; r.vy = Math.max(r.vy, 0); }
        zz = inZone(r.x, r.y, rad);
      }
      if (zz) { burst(rsparks, r.x, r.y, 6, 80, r.c); dropGL(r); if (pc && pc.robot === r) pc.robot = null; robots.splice(i, 1); continue; }
      if (pc && pc.st === 'build' && pc.p > 0.8 && (r.x < -80 || r.x > W + 80 || r.y < -80 || r.y > H + 80)) { dropGL(r); pc.robot = null; robots.splice(i, 1); continue; }
      if (rnd() < 0.1) addSpark(rsparks, r.x, r.y + 16 * r.s, (rnd() - 0.5) * 30 - r.vx * 0.05, 30 + rnd() * 40, 0.35, 'fx4');
    }
  }
  function pickExit(r) { var p = edgePoint(); r.tx = p.x < 0 ? -200 : p.x > W ? W + 200 : p.x; r.ty = p.y < 0 ? -200 : p.y > H ? H + 200 : p.y; }
  function drawRobots(t, now) {
    rx.clearRect(0, 0, W, H);
    var lum = dark ? 1 : 0.8;
    rx.globalCompositeOperation = 'source-over';
    drawDisco(lum, now); drawBattle(lum, now); rx.globalCompositeOperation = dark ? 'lighter' : 'source-over'; rx.globalAlpha = 1;
    rx.globalCompositeOperation = 'source-over';
    // hologram elementu w trakcie składania + wiązka robota
    for (var i = 0; i < robots.length; i++) {
      var r = robots[i], pc = r.piece; if (!pc || !pc.rc) continue;
      var rc = pc.rc, a = Math.sin(Math.PI * clamp01(pc.p)) * 0.9;
      rx.setLineDash([6, 5]); rx.strokeStyle = rgba(r.c, a * 0.8 * lum); rx.lineWidth = 1.2; rx.strokeRect(rc.left, rc.top, rc.width, rc.height); rx.setLineDash([]);
      if (r.st === 'work') { rx.strokeStyle = rgba(r.c, 0.6 * lum); rx.lineWidth = 1.4; rx.beginPath(); rx.moveTo(r.x, r.y + 12 * r.s); rx.lineTo(rc.left + rc.width / 2, rc.top + Math.min(rc.height, 60) / 2); rx.stroke(); }
    }
    for (i = 0; i < robots.length; i++) if (!robots[i].d3 && dark) drawRobot(rx, robots[i], now, lum);
    drawCrabs(now);
    rx.shadowBlur = 0;
    rx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    stepSparks(rsparks, rx, t, lum);
    drawClickFx(t, lum);
    rx.globalCompositeOperation = 'source-over';
  }



  /* ---------- bitwa w tle: eskadry dronów, lasery, trafienia, wybuchy, HUD (pule obiektów, pod treścią, w wolnych strefach) ---------- */
  var QM = small ? 0.4 : 1, NPART = small ? 240 : 600, CK = ['fx1', 'fx2', 'fx3', 'fx4'];
  var pX = new Float32Array(NPART), pY = new Float32Array(NPART), pVX = new Float32Array(NPART), pVY = new Float32Array(NPART), pL = new Float32Array(NPART), pM = new Float32Array(NPART), pS = new Float32Array(NPART), pC = new Uint8Array(NPART), pI = 0;
  function pfx(x, y, vx, vy, life, c, sz) { var i = pI; pI = (pI + 1) % NPART; pX[i] = x; pY[i] = y; pVX[i] = vx; pVY[i] = vy; pL[i] = life; pM[i] = life; pC[i] = c; pS[i] = sz; }
  function pburst(x, y, n, sp, c, sz) { n = Math.ceil(n * QM); for (var i = 0; i < n; i++) { var a = rnd() * TAU, v = sp * (0.25 + rnd()); pfx(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.35 + rnd() * 0.7, c, sz || 2); } }
  var rings = [];
  function addRing(x, y, c, max, dur) { if (rings.length > 10) rings.shift(); rings.push({ x: x, y: y, l: 0, d: dur || 0.7, c: c, max: max || 150 }); }
  var cam = { sh: 0, zoom: 1, zt: 1 }, smBoost = 0;
  var fighters = [], squads = [], lasersB = [], battleT = 1500, kills = 0, hudLog = ['system gotowy'], hudLogT = 0, squadId = 0, nextTeam = 0, NSQ = small ? 1 : 3, SQN = small ? 6 : 5;
  var LOGS = ['skan sektora', 'roj przechwycony', 'łączność ok', 'synchronizacja…', 'tarcza: 87%', 'cel namierzony', 'ładowanie modułu', 'trasa przeliczona', 'sygnał wzmocniony', 'patrol wrócił'];
  function hex() { return ((rnd() * 4095) | 0).toString(16).toUpperCase(); }
  function logLine(t) { hudLog.push(t); if (hudLog.length > 5) hudLog.shift(); }
  function spawnSquad() {
    var team = nextTeam; nextTeam ^= 1; var dir = team === 0 ? 1 : -1, y0 = H * (0.14 + rnd() * 0.72), y1 = H * (0.14 + rnd() * 0.72), sp = 120 + rnd() * 90;
    var x0 = dir > 0 ? -90 : W + 90, x1 = dir > 0 ? W + 120 : -120, dur = Math.abs(x1 - x0) / sp;
    var sq = { team: team, dir: dir, x: x0, by: y0, vx: (x1 - x0) / dur, vy: (y1 - y0) / dur, t: 0, ph: rnd() * TAU, id: ++squadId, members: [] }, i, f;
    for (i = 0; i < SQN; i++) {
      f = { x: x0 - dir * Math.ceil(i / 2) * 34, y: y0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 24, vx: sq.vx, vy: sq.vy, team: team, hp: 3, s: 0.9 + rnd() * 0.3, cool: 0.5 + rnd() * 1.4, ox: -dir * Math.ceil(i / 2) * 34, oy: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 24, trail: new Float32Array(14), tT: 0, lock: 0, sq: sq, alive: true, hd: 0 };
      for (var k = 0; k < 7; k++) { f.trail[k * 2] = f.x; f.trail[k * 2 + 1] = f.y; }
      fighters.push(f); sq.members.push(f);
    }
    squads.push(sq); logLine('eskadra ' + sq.id + ' wchodzi w sektor');
    if (window.Snd && Snd.on) Snd.sweep('swoosh', dir > 0 ? 0 : W, y0, dir > 0 ? W : 0, y1, Math.min(dur, 9), 0.55);
  }
  function explode(f, big) {
    f.alive = false; var c = rnd() < 0.5 ? 3 : (f.team ? 1 : 0);
    pburst(f.x, f.y, big ? 46 : 14, big ? 300 : 140, c, 2.4); pburst(f.x, f.y, big ? 20 : 6, big ? 180 : 90, 3, 3);
    if (big) { addRing(f.x, f.y, 3, 150, 0.7); addRing(f.x, f.y, f.team ? 1 : 0, 90, 0.5); cam.sh = Math.min(1, cam.sh + 0.35); smBoost = Math.min(1.2, smBoost + 0.5); kills++; logLine('cel zniszczony #' + hex()); if (window.Snd && Snd.on) Snd.play(rnd() < 0.5 ? 'eksplozja' : 'boom', f.x, f.y); }
  }
  function pushOut(e, rad) { // twardo poza strefami zakazanymi (bloki tekstu, menu); false = utknął
    var zz = inZone(e.x, e.y, rad), it;
    for (it = 0; zz && it < 5; it++) {
      var d1 = e.x - (zz.l - rad), d2 = (zz.r + rad) - e.x, d3 = e.y - (zz.t - rad), d4 = (zz.b + rad) - e.y, mm = Math.min(d1, d2, d3, d4);
      if (mm === d1) { e.x = zz.l - rad - 1; e.vx = Math.min(e.vx, 0); } else if (mm === d2) { e.x = zz.r + rad + 1; e.vx = Math.max(e.vx, 0); } else if (mm === d3) { e.y = zz.t - rad - 1; e.vy = Math.min(e.vy, 0); } else { e.y = zz.b + rad + 1; e.vy = Math.max(e.vy, 0); }
      zz = inZone(e.x, e.y, rad);
    }
    return !zz;
  }
  function stepBattle(dts, now) {
    if (!introDone) return;
    if (!dark) { if (fighters.length) { fighters.length = 0; squads.length = 0; lasersB.length = 0; } return; }
    var i, j, f, sq;
    battleT -= dts * 1000; if (battleT <= 0 && squads.length < NSQ) { spawnSquad(); battleT = 1800 + rnd() * 3000; }
    hudLogT -= dts; if (hudLogT <= 0) { hudLogT = 2 + rnd() * 2.5; logLine(LOGS[rnd() * LOGS.length | 0] + ' [' + hex() + ']'); }
    for (i = squads.length - 1; i >= 0; i--) {
      sq = squads[i]; sq.t += dts; sq.x += sq.vx * dts; sq.by += sq.vy * dts;
      var alive = 0; for (j = 0; j < sq.members.length; j++) if (sq.members[j].alive) alive++;
      if (!alive || (sq.dir > 0 ? sq.x > W + 140 : sq.x < -140)) { for (j = 0; j < sq.members.length; j++) sq.members[j].alive = false; squads.splice(i, 1); }
    }
    for (i = fighters.length - 1; i >= 0; i--) {
      f = fighters[i]; if (!f.alive) { fighters.splice(i, 1); continue; }
      sq = f.sq; var wob = Math.sin(sq.t * 1.3 + sq.ph) * 38, tx = sq.x + f.ox, ty = sq.by + wob + f.oy;
      f.vx += ((tx - f.x) * 7 - f.vx * 3.2) * dts; f.vy += ((ty - f.y) * 7 - f.vy * 3.2) * dts;
      var rad = 10 * f.s + 6, zl = inZone(f.x, f.y, rad + 14);
      if (zl) { var cxz = (zl.l + zl.r) / 2, cyz = (zl.t + zl.b) / 2, ex = f.x - cxz, ey = f.y - cyz, ed = Math.hypot(ex, ey) || 1; f.vx += ex / ed * 2200 * dts; f.vy += ey / ed * 2200 * dts; }
      f.x += f.vx * dts; f.y += f.vy * dts;
      if (!pushOut(f, rad)) { explode(f, false); continue; }
      f.hd = Math.atan2(f.vy, f.vx); f.lock = Math.max(0, f.lock - dts);
      f.tT -= dts; if (f.tT <= 0) { f.tT = 0.03; for (var k = 6; k > 0; k--) { f.trail[k * 2] = f.trail[k * 2 - 2]; f.trail[k * 2 + 1] = f.trail[k * 2 - 1]; } f.trail[0] = f.x; f.trail[1] = f.y; }
      f.cool -= dts;
      if (f.cool <= 0 && lasersB.length < (small ? 10 : 30)) {
        var best = null, bd = (small ? 340 : 440) * (small ? 340 : 440);
        for (j = 0; j < fighters.length; j++) { var e = fighters[j]; if (e.team === f.team || !e.alive) continue; var dd = (e.x - f.x) * (e.x - f.x) + (e.y - f.y) * (e.y - f.y); if (dd < bd) { bd = dd; best = e; } }
        f.cool = 0.5 + rnd() * 1.1;
        if (best) {
          lasersB.push({ x1: f.x, y1: f.y, x2: best.x, y2: best.y, l: 0, d: 0.16, c: f.team ? 1 : 0 });
          pburst(f.x, f.y, 3, 90, f.team ? 1 : 0, 2); pburst(best.x, best.y, 7, 150, 3, 2); if (rnd() < 0.3) addRing(best.x, best.y, 3, 40, 0.35);
          best.hp--; best.lock = 0.35;
          if (window.Snd && Snd.on) { Snd.play('laser', f.x, f.y); if (rnd() < 0.5) Snd.play('trafienie', best.x, best.y); }
          if (best.hp <= 0) explode(best, true);
        }
      }
    }
    // cząsteczki
    for (i = 0; i < NPART; i++) { if (pL[i] <= 0) continue; pL[i] -= dts; pX[i] += pVX[i] * dts; pY[i] += pVY[i] * dts; pVX[i] *= 0.985; pVY[i] = pVY[i] * 0.985 + 60 * dts; }
    for (i = lasersB.length - 1; i >= 0; i--) { lasersB[i].l += dts; if (lasersB[i].l > lasersB[i].d) lasersB.splice(i, 1); }
    for (i = rings.length - 1; i >= 0; i--) { rings[i].l += dts; if (rings[i].l > rings[i].d) rings.splice(i, 1); }
  }
  function drawBattle(lum, now) {
    var i, j, f, c;
    rx.lineCap = 'round';
    for (i = 0; i < rings.length; i++) { var rg = rings[i], q = rg.l / rg.d; rx.strokeStyle = RGB[CK[rg.c]]; rx.globalAlpha = (1 - q) * 0.8 * lum; rx.lineWidth = 1 + 3 * (1 - q); rx.beginPath(); rx.arc(rg.x, rg.y, 6 + q * rg.max, 0, TAU); rx.stroke(); }
    for (i = 0; i < lasersB.length; i++) { var ls = lasersB[i], a = 1 - ls.l / ls.d; rx.strokeStyle = RGB[CK[ls.c]]; rx.globalAlpha = a * 0.3 * lum; rx.lineWidth = 6; rx.beginPath(); rx.moveTo(ls.x1, ls.y1); rx.lineTo(ls.x2, ls.y2); rx.stroke(); rx.globalAlpha = a * lum; rx.lineWidth = 1.6; rx.stroke(); }
    for (c = 0; c < 4; c++) { rx.fillStyle = RGB[CK[c]]; for (i = 0; i < NPART; i++) { if (pL[i] <= 0 || pC[i] !== c) continue; rx.globalAlpha = Math.min(1, pL[i] / pM[i] * 1.4) * lum; rx.fillRect(pX[i], pY[i], pS[i], pS[i]); } }
    for (i = 0; i < fighters.length; i++) {
      f = fighters[i]; var col = RGB[f.team ? 'fx2' : 'fx1'];
      rx.strokeStyle = col; rx.lineWidth = 1.4;
      for (j = 0; j < 6; j++) { rx.globalAlpha = (1 - j / 6) * 0.45 * lum; rx.beginPath(); rx.moveTo(f.trail[j * 2], f.trail[j * 2 + 1]); rx.lineTo(f.trail[j * 2 + 2], f.trail[j * 2 + 3]); rx.stroke(); }
      rx.save(); rx.globalAlpha = lum; rx.translate(f.x, f.y); rx.rotate(f.hd); rx.scale(f.s, f.s);
      rx.fillStyle = dark ? '#0b1428' : '#ffffff'; rx.beginPath(); rx.moveTo(9, 0); rx.lineTo(-6, 6); rx.lineTo(-3, 0); rx.lineTo(-6, -6); rx.closePath(); rx.fill(); rx.stroke();
      rx.fillStyle = col; rx.beginPath(); rx.arc(1, 0, 2, 0, TAU); rx.fill();
      rx.fillStyle = RGB.fx4; rx.globalAlpha = (0.5 + 0.4 * Math.sin(now * 0.05 + f.x)) * lum; rx.beginPath(); rx.arc(-6, 0, 2.6, 0, TAU); rx.fill();
      rx.restore();
      if (f.lock > 0) { var b = 13 * f.s; rx.strokeStyle = RGB.fx3; rx.globalAlpha = Math.min(1, f.lock * 4) * lum; rx.lineWidth = 1.2; rx.beginPath(); rx.moveTo(f.x - b, f.y - b + 5); rx.lineTo(f.x - b, f.y - b); rx.lineTo(f.x - b + 5, f.y - b); rx.moveTo(f.x + b - 5, f.y - b); rx.lineTo(f.x + b, f.y - b); rx.lineTo(f.x + b, f.y - b + 5); rx.moveTo(f.x + b, f.y + b - 5); rx.lineTo(f.x + b, f.y + b); rx.lineTo(f.x + b - 5, f.y + b); rx.moveTo(f.x - b + 5, f.y + b); rx.lineTo(f.x - b, f.y + b); rx.lineTo(f.x - b, f.y + b - 5); rx.stroke(); }
    }
    rx.globalAlpha = 1;
    if (W >= 1440 && dark) drawHud(lum, now);
  }
  function drawHud(lum, now) { // radar, liczniki i log w lewym marginesie (poza kolumną treści)
    var ox = 14, oy = H - 236, cxr = ox + 60, cyr = oy + 62, R = 56, i;
    rx.save(); rx.strokeStyle = RGB.fx3; rx.fillStyle = RGB.fx3; rx.lineWidth = 1; rx.globalAlpha = 0.5 * lum;
    rx.beginPath(); rx.arc(cxr, cyr, R, 0, TAU); rx.stroke(); rx.beginPath(); rx.arc(cxr, cyr, R / 2, 0, TAU); rx.stroke();
    rx.beginPath(); rx.moveTo(cxr - R, cyr); rx.lineTo(cxr + R, cyr); rx.moveTo(cxr, cyr - R); rx.lineTo(cxr, cyr + R); rx.stroke();
    var sa = now * 0.0022; for (i = 0; i < 6; i++) { rx.globalAlpha = (0.5 - i * 0.08) * lum; rx.beginPath(); rx.moveTo(cxr, cyr); rx.lineTo(cxr + Math.cos(sa - i * 0.08) * R, cyr + Math.sin(sa - i * 0.08) * R); rx.stroke(); }
    for (i = 0; i < fighters.length; i++) { var f = fighters[i], dx = (f.x / W - 0.5) * 2 * R * 0.95, dy = (f.y / H - 0.5) * 2 * R * 0.95; if (dx * dx + dy * dy > R * R) continue; rx.fillStyle = f.team ? RGB.fx2 : RGB.fx1; rx.globalAlpha = 0.9 * lum; rx.fillRect(cxr + dx - 1.5, cyr + dy - 1.5, 3, 3); }
    rx.fillStyle = RGB.fx3; rx.globalAlpha = 0.6 * lum; rx.font = '10px ui-monospace, Consolas, monospace';
    rx.fillText('AKTYWNE ' + fighters.length + '  ZESTRZ. ' + kills, ox, oy + 138);
    for (i = 0; i < hudLog.length; i++) { rx.globalAlpha = (0.25 + 0.12 * i) * lum; rx.fillText('> ' + hudLog[i], ox, oy + 156 + i * 14); }
    rx.restore();
  }
  // przy składaniu sekcji: fala uderzeniowa, spawanie iskrami, błysk, glitch nagłówka, skan laserem
  function assembleFx(pc) {
    var rc = pc.rc || pc.el.getBoundingClientRect(); if (!inView(rc)) return;
    var cx = rc.left + rc.width / 2, cy = rc.top + rc.height / 2, c = rnd() < 0.5 ? 0 : 1;
    addRing(cx, cy, c, Math.min(260, rc.width * 0.6), 0.8);
    var rb = pc.robot; pburst(rb ? rb.x : (pc.spot ? pc.spot.x : cx), rb ? rb.y : (pc.spot ? pc.spot.y : rc.top), 14, 220, 3, 2);
    fxs.push({ t: 'flash', x: cx, y: cy, l: 0, d: 0.35, c: c ? 'fx2' : 'fx1' });
    if (pc.big && rc.height > 60) fxs.push({ t: 'scan2', x: rc.left, y: rc.top, w: rc.width, h: rc.height, l: 0, d: 0.7, c: 'fx1' });
    if (pc.el.matches('h2')) { pc.el.classList.add('glitchy'); setTimeout(function () { pc.el.classList.remove('glitchy'); }, 480); }
    cam.sh = Math.min(1, cam.sh + 0.1);
    if (window.Snd && Snd.on) Snd.play('trafienie', cx, cy);
  }
  function stepCam(dts) {
    cam.zoom += (cam.zt - cam.zoom) * Math.min(1, dts * 2.2); cam.sh *= Math.pow(0.03, dts); smBoost *= Math.pow(0.15, dts);
    if (!bgEl) return;
    var jx = (rnd() - 0.5) * cam.sh * 16, jy = (rnd() - 0.5) * cam.sh * 16, px = -(mouse.x - 0.5) * 18, py = -(mouse.y - 0.5) * 10 - Math.min(40, (window.scrollY || 0) * 0.012);
    bgEl.style.transform = 'translate3d(' + (px + jx).toFixed(1) + 'px,' + (py + jy).toFixed(1) + 'px,0) scale(' + cam.zoom.toFixed(3) + ')';
  }

  /* ---------- kule dyskotekowe 3D, konfetti, easter eggi (disco: 5 kliknięć w logo, „kawa”) ---------- */
  var balls = [], discoT = 0, keyBuf = '', logoN = 0, logoT = 0, coffee = null, discoCards = [], discoCardsT = 0;
  function confetti(x, y, n) { for (var c = 0; c < 4; c++) pburst(x, y, Math.ceil(n / 4), 430, c, 5); }
  // kula dyskotekowa: kilka tysięcy lusterek (InstancedMesh) z mikro-odchyleniem kątów i szczelinami, materiał fizyczny + mapa otoczenia, błyski na pojedynczych kafelkach
  function makeMirrorBall(T) {
    var rings = (small || GLDPR < 1.1) ? 40 : 56, tiles = [], i, j, n, phi, th;
    for (i = 0; i < rings; i++) { phi = (i + 0.5) / rings * Math.PI; n = Math.max(5, Math.round(2 * Math.PI * Math.sin(phi) * rings / Math.PI * 0.98)); for (j = 0; j < n; j++) { th = (j + (i % 2) * 0.5) / n * TAU; tiles.push([Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th), Math.PI / rings * 0.86, 2 * Math.PI * Math.sin(phi) / n * 0.86]); } }
    var mat = new T.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 3.2 });
    var inst = new T.InstancedMesh(new T.BoxGeometry(1, 1, 0.3), mat, tiles.length), d = new T.Object3D(), col = new T.Color(), up = new T.Vector3(0, 0, 1), nv = new T.Vector3(), eu = new T.Euler(), q2 = new T.Quaternion();
    for (i = 0; i < tiles.length; i++) {
      var t = tiles[i]; nv.set(t[0], t[1], t[2]); d.position.copy(nv); d.quaternion.setFromUnitVectors(up, nv); eu.set((rnd() - 0.5) * 0.09, (rnd() - 0.5) * 0.09, (rnd() - 0.5) * 0.09); q2.setFromEuler(eu); d.quaternion.multiply(q2);
      d.scale.set(t[4] * (0.9 + rnd() * 0.08), t[3] * (0.9 + rnd() * 0.08), 1); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); inst.setColorAt(i, col.setHSL(0.56 + rnd() * 0.1, 0.12 * rnd(), 0.75 + rnd() * 0.25));
    }
    var grp = new T.Group(); grp.add(inst); grp.add(new T.Mesh(new T.SphereGeometry(0.965, 32, 24), new T.MeshStandardMaterial({ color: 0x090c12, metalness: 0.9, roughness: 0.45 })));
    var cv = document.createElement('canvas'); cv.width = cv.height = 64; var x = cv.getContext('2d'); x.translate(32, 32); var gr = x.createRadialGradient(0, 0, 0, 0, 0, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(-32, -32, 64, 64); x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 2; x.beginPath(); x.moveTo(-30, 0); x.lineTo(30, 0); x.moveTo(0, -30); x.lineTo(0, 30); x.stroke();
    var tex = new T.CanvasTexture(cv), sprites = [];
    for (i = 0; i < 12; i++) { var sp = new T.Sprite(new T.SpriteMaterial({ map: tex, blending: T.AdditiveBlending, transparent: true, depthWrite: false })); sp.scale.set(0.5, 0.5, 1); grp.add(sp); sprites.push(sp); }
    var halo = new T.Sprite(new T.SpriteMaterial({ map: tex, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.35 })); halo.scale.set(4, 4, 1); grp.add(halo);
    grp.userData = { tiles: tiles, sprites: sprites, halo: halo, spT: 0 }; return grp;
  }
  function buildDisco() {
    if (small || W < 1260) return;
    var T = GL.T, geo = new T.IcosahedronGeometry(1, 2), ropeG = new T.BoxGeometry(1, 1, 1), ropeM = new T.MeshBasicMaterial({ color: 0x7defff, transparent: true, opacity: 0.6 }), k;
    for (k = 0; k < 2; k++) {
      var m = makeMirrorBall(T), rp = new T.Mesh(ropeG, new T.MeshStandardMaterial({ color: 0xcfd6e6, metalness: 1, roughness: 0.25, envMapIntensity: 2 }));
      m.visible = false; rp.visible = false; GL.sc.add(m); GL.sc.add(rp);
      var bx = Math.max(44, (W - 1080) / 2 - 54); balls.push({ m: m, rp: rp, x: k ? W - bx : bx, y: -140, ty: 118, R: 34, spin: 0.9 + k * 0.35, flash: 0, ph: k * 2 });
    }
  }
  function stepDisco(dts) {
    if (!balls.length || !introDone) return;
    var bass = window.Snd ? Snd.bass() : 0, boost = discoT > 0 ? 1 : 0; discoT = Math.max(0, discoT - dts);
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i]; b.y += (b.ty - b.y) * Math.min(1, dts * 1.3); b.flash = Math.max(0, b.flash - dts * 2); b.m.visible = b.rp.visible = true;
      var sc = b.R * (1 + bass * 0.18 + b.flash * 0.25); b.m.scale.setScalar(sc); b.m.position.set(b.x - W / 2, -(b.y - H / 2), -20); b.m.rotation.y += dts * b.spin * (1 + bass * 3 + boost * 5); b.m.rotation.x = 0.3;
      var ud = b.m.userData; ud.spT -= dts; if (ud.spT <= 0) { ud.spT = 0.09; for (var si = 0; si < ud.sprites.length; si++) { var tl = ud.tiles[rnd() * ud.tiles.length | 0], sps = ud.sprites[si]; sps.position.set(tl[0] * 1.03, tl[1] * 1.03, tl[2] * 1.03); sps.material.opacity = rnd() < 0.5 ? 0 : 0.5 + rnd() * 0.5; sps.scale.setScalar(0.25 + rnd() * 0.5 + bass * 0.4); } }
      ud.halo.material.opacity = 0.25 + bass * 0.5 + b.flash * 0.4;
      var top = b.y - sc; b.rp.scale.set(2, Math.max(1, top + 30), 2); b.rp.position.set(b.x - W / 2, -((top - 30) / 2 - H / 2), -20);
    }
  }
  function drawDisco(lum, now) { // snopy światła i plamki odbić (pod treścią), w rytm muzyki
    if (!balls.length || !introDone) return;
    var bass = window.Snd ? Snd.bass() : 0, boost = discoT > 0 ? 1 : 0, i, k;
    rx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    for (k = 0; k < balls.length; k++) {
      var b = balls[k], a0 = now * 0.0004 * (1 + boost * 3) + b.ph;
      for (i = 0; i < 6; i++) {
        var ang = a0 + i * TAU / 6, hue = (now * 0.04 + k * 120 + i * 50) % 360, al = 0.03 + bass * 0.08 + boost * 0.05;
        rx.fillStyle = 'hsla(' + hue.toFixed(0) + ',100%,60%,' + al.toFixed(3) + ')'; rx.beginPath(); rx.moveTo(b.x, b.y); rx.lineTo(b.x + Math.cos(ang - 0.05) * 1300, b.y + Math.sin(ang - 0.05) * 1300); rx.lineTo(b.x + Math.cos(ang + 0.05) * 1300, b.y + Math.sin(ang + 0.05) * 1300); rx.closePath(); rx.fill();
        var dist = 240 + ((now * 0.0002 + i * 0.37 + k * 0.2) % 1) * 760; rx.fillStyle = 'hsla(' + hue.toFixed(0) + ',100%,70%,0.8)'; rx.beginPath(); rx.arc(b.x + Math.cos(ang) * dist, b.y + Math.sin(ang) * dist, 3 + bass * 5, 0, TAU); rx.fill();
      }
    }
    rx.globalCompositeOperation = 'source-over';
  }
  function drawDiscoSpots(now) { // plamki odbić biegające po krawędziach kart (cienkie, na ramce)
    if (!balls.length || !introDone) return;
    if (now - discoCardsT > 300) { discoCardsT = now; discoCards = []; document.querySelectorAll('.card, .panel').forEach(function (el) { var r = el.getBoundingClientRect(); if (r.bottom > 0 && r.top < H) discoCards.push(r); }); }
    if (!discoCards.length) return; var bass = window.Snd ? Snd.bass() : 0;
    cx2.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    for (var k = 0; k < 10; k++) {
      var r = discoCards[k % discoCards.length], per = 2 * (r.width + r.height), d = (((now * 0.00022 * (1 + k % 3)) + k * 0.31) % 1) * per, x, y;
      if (d < r.width) { x = r.left + d; y = r.top; } else if (d < r.width + r.height) { x = r.right; y = r.top + d - r.width; } else if (d < 2 * r.width + r.height) { x = r.right - (d - r.width - r.height); y = r.bottom; } else { x = r.left; y = r.bottom - (d - 2 * r.width - r.height); }
      cx2.fillStyle = 'hsla(' + ((now * 0.05 + k * 36) % 360).toFixed(0) + ',100%,70%,0.9)'; cx2.beginPath(); cx2.arc(x, y, 2.5 + bass * 4, 0, TAU); cx2.fill();
    }
    cx2.globalCompositeOperation = 'source-over';
  }
  function discoHit(x, y) {
    for (var i = 0; i < balls.length; i++) { var b = balls[i]; if (Math.hypot(x - b.x, y - b.y) < b.R * 1.4) { b.flash = 1; confetti(b.x, b.y, 100); fxs.push({ t: 'flash', x: b.x, y: b.y, l: 0, d: 0.6, c: 'fx4' }); addRing(b.x, b.y, 3, 180, 0.8); if (window.Snd && Snd.on) { Snd.play('hotspot', b.x, b.y); Snd.play('boom', b.x, b.y); } discoT = Math.max(discoT, 3); cam.sh = Math.min(1, cam.sh + 0.3); return true; } }
    return false;
  }
  function startDisco(sec) {
    discoT = sec; root.classList.add('disco-on'); if (window.Agent) Agent.disco = true;
    for (var i = 0; i < balls.length; i++) confetti(balls[i].x, balls[i].y, 80); confetti(W / 2, H * 0.3, 90); cam.sh = 1; smBoost = 1; logLine('TRYB DISCO');
    if (window.Snd && Snd.on) { Snd.play('boom', W / 2, H / 2); Snd.sweep('swoosh', 0, H / 2, W, H / 2, 1.5, 0.7); }
    setTimeout(function () { root.classList.remove('disco-on'); if (window.Agent) Agent.disco = false; }, sec * 1000);
  }
  function startCoffee() { // drony przynoszą kubek
    var p = edgePoint(); coffee = { x: p.x, y: p.y, vx: 0, vy: 0, t: 0 }; logLine('dostawa kawy w drodze');
  }
  function stepCoffee(dts) {
    if (!coffee) return; var ag = window.Agent && Agent.screen, tx = ag ? ag.x : W / 2, ty = ag ? ag.y - ag.h * 0.1 : H / 2; coffee.t += dts;
    coffee.vx += ((tx - coffee.x) * 5 - coffee.vx * 2.6) * dts; coffee.vy += ((ty - coffee.y) * 5 - coffee.vy * 2.6) * dts; coffee.x += coffee.vx * dts; coffee.y += coffee.vy * dts;
    cx2.font = '38px serif'; cx2.textAlign = 'center'; cx2.globalAlpha = 1; cx2.fillText('☕', coffee.x, coffee.y); cx2.textAlign = 'start'; pburst(coffee.x, coffee.y + 12, 1, 60, 3, 2);
    if (Math.hypot(tx - coffee.x, ty - coffee.y) < 36 || coffee.t > 4) { confetti(coffee.x, coffee.y, 40); if (window.Agent && Agent.joke) Agent.joke(6); coffee = null; }
  }
  addEventListener('keydown', function (e) { if (e.key && e.key.length === 1) { keyBuf = (keyBuf + e.key.toLowerCase()).slice(-4); if (keyBuf === 'kawa') { keyBuf = ''; startCoffee(); } } });

  /* ---------- tryb jasny: tropikalna wyspa (canvas 2D, warstwy z ruchem) i krabi rave ---------- */
  var isleC = document.getElementById('isle'), ic = isleC.getContext('2d'), isleBase = null, ID = Math.min(DPR, 1.25), clouds = [], dustI = [], crabs = [], NCR = small ? 7 : 20, crabBeat = 0;
  for (var ci0 = 0; ci0 < 5; ci0++) clouds.push({ x: rnd(), y: 0.05 + rnd() * 0.22, s: 0.7 + rnd() * 0.8, v: 0.004 + rnd() * 0.006 });
  for (var di0 = 0; di0 < (small ? 30 : 70); di0++) dustI.push({ x: rnd(), y: rnd(), v: 0.01 + rnd() * 0.03, p: rnd() * TAU });
  function isleResize() {
    isleC.width = Math.round(W * ID); isleC.height = Math.round(H * ID); ic.setTransform(ID, 0, 0, ID, 0, 0);
    var b = document.createElement('canvas'); b.width = isleC.width; b.height = isleC.height; var g = b.getContext('2d'); g.scale(ID, ID), i;
    var hz = H * 0.40, i, x, y;
    var sk = g.createLinearGradient(0, 0, 0, hz); sk.addColorStop(0, '#46b0f2'); sk.addColorStop(1, '#d4f0ff'); g.fillStyle = sk; g.fillRect(0, 0, W, hz + 2);
    var sn = g.createRadialGradient(W * 0.78, H * 0.1, 0, W * 0.78, H * 0.1, H * 0.55); sn.addColorStop(0, 'rgba(255,244,180,.98)'); sn.addColorStop(0.25, 'rgba(255,222,120,.5)'); sn.addColorStop(1, 'rgba(255,222,120,0)'); g.fillStyle = sn; g.fillRect(0, 0, W, hz + 2);
    g.fillStyle = 'rgba(70,110,120,.35)'; g.beginPath(); g.moveTo(W * 0.38, hz); g.quadraticCurveTo(W * 0.5, hz - H * 0.07, W * 0.64, hz); g.fill(); // wyspa w oddali
    var sea = g.createLinearGradient(0, hz, 0, H * 0.62); sea.addColorStop(0, '#2bb6c9'); sea.addColorStop(0.55, '#35d3c6'); sea.addColorStop(1, '#8cf0dc'); g.fillStyle = sea; g.fillRect(0, hz, W, H * 0.24);
    var sand = g.createLinearGradient(0, H * 0.58, 0, H); sand.addColorStop(0, '#f8e7b4'); sand.addColorStop(1, '#e6c48a'); g.fillStyle = sand; g.beginPath(); g.moveTo(0, H);
    for (x = 0; x <= W; x += 20) g.lineTo(x, H * 0.6 + Math.sin(x * 0.006) * 10); g.lineTo(W, H); g.fill();
    for (i = 0; i < 320; i++) { x = rnd() * W; y = H * 0.63 + rnd() * H * 0.37; g.fillStyle = 'rgba(' + (120 + rnd() * 60 | 0) + ',' + (95 + rnd() * 50 | 0) + ',' + (60 + rnd() * 40 | 0) + ',' + (0.25 + rnd() * 0.35).toFixed(2) + ')'; g.beginPath(); g.ellipse(x, y, 1.5 + rnd() * 3.5, 1 + rnd() * 2.2, 0, 0, TAU); g.fill(); }
    // skały porośnięte zielenią + jaskinia (czarna sylwetka wejścia)
    var rk = g.createLinearGradient(0, H * 0.24, 0, H * 0.7); rk.addColorStop(0, '#7b7a6f'); rk.addColorStop(1, '#4f4d47'); g.fillStyle = rk; g.beginPath(); g.moveTo(0, H * 0.72); g.lineTo(0, H * 0.3); g.lineTo(W * 0.06, H * 0.23); g.lineTo(W * 0.14, H * 0.3); g.lineTo(W * 0.21, H * 0.27); g.lineTo(W * 0.28, H * 0.43); g.lineTo(W * 0.31, H * 0.64); g.lineTo(W * 0.2, H * 0.71); g.fill();
    g.fillStyle = '#3f9a45'; for (i = 0; i < 26; i++) { x = rnd() * W * 0.28; y = H * 0.25 + rnd() * H * 0.2; g.beginPath(); g.ellipse(x, y, 14 + rnd() * 26, 6 + rnd() * 10, rnd(), 0, TAU); g.fill(); }
    var cv0 = g.createRadialGradient(W * 0.14, H * 0.64, 2, W * 0.14, H * 0.64, W * 0.07); cv0.addColorStop(0, '#000'); cv0.addColorStop(0.8, '#050403'); cv0.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = cv0; g.beginPath(); g.ellipse(W * 0.14, H * 0.63, W * 0.055, H * 0.11, 0, Math.PI, TAU); g.lineTo(W * 0.195, H * 0.7); g.lineTo(W * 0.085, H * 0.7); g.fill();
    g.fillStyle = '#5d5b54'; g.beginPath(); g.moveTo(W * 0.9, H * 0.66); g.lineTo(W * 0.93, H * 0.55); g.lineTo(W * 0.98, H * 0.52); g.lineTo(W, H * 0.6); g.lineTo(W, H * 0.68); g.fill();
    g.strokeStyle = '#7a5230'; g.lineWidth = 15; g.lineCap = 'round'; // pnie palm
    [[0.87, 0.66, 0.83, 0.38, 0.86, 0.22], [0.72, 0.63, 0.75, 0.42, 0.71, 0.3]].forEach(function (p) { g.beginPath(); g.moveTo(W * p[0], H * p[1]); g.quadraticCurveTo(W * p[2], H * p[3], W * p[4], H * p[5]); g.stroke(); });
    isleBase = b; isleCave.x = W * 0.14; isleCave.y = H * 0.66;
  }
  var isleCave = { x: 0, y: 0 };
  function frond(g, x, y, len, ang, sway) {
    var a = ang + sway, ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len, mx = (x + ex) / 2 + Math.cos(a + 1.57) * len * 0.22, my = (y + ey) / 2 + Math.sin(a + 1.57) * len * 0.22 + len * 0.1;
    g.fillStyle = '#2f9a3d'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my - len * 0.12, ex, ey); g.quadraticCurveTo(mx, my + len * 0.1, x, y); g.fill();
    g.strokeStyle = '#1f6f2c'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
  }
  function drawIsle(now) {
    var t = now * 0.001, hz = H * 0.40, i, k;
    if (!(window.Wyspa && Wyspa.fail)) { // normalnie: sama przezroczysta warstwa z liśćmi nad kulami (scenę rysuje wyspa.js)
      ic.clearRect(0, 0, W, H); for (i = 0; i < balls.length; i++) { var b0 = balls[i]; if (!b0.m.visible) continue; for (k = 0; k < 5; k++) frond(ic, b0.x, 0, 78 + (k % 2) * 14, Math.PI * (0.3 + k * 0.1), Math.sin(t * 1.4 + k) * 0.08); }
      return;
    }
    ic.drawImage(isleBase, 0, 0, W, H);
    for (i = 0; i < clouds.length; i++) { var c = clouds[i]; c.x += c.v * 0.016; if (c.x > 1.2) c.x = -0.2; ic.fillStyle = 'rgba(255,255,255,.85)'; for (k = 0; k < 4; k++) { ic.beginPath(); ic.ellipse(c.x * W + k * 34 * c.s, c.y * H + (k % 2) * 8, 46 * c.s, 20 * c.s, 0, 0, TAU); ic.fill(); } }
    ic.lineWidth = 1.6;
    for (k = 0; k < 7; k++) { var yy = hz + (H * 0.2) * (k / 7) + 6; ic.strokeStyle = 'rgba(255,255,255,' + (0.18 + k * 0.03).toFixed(2) + ')'; ic.beginPath(); for (var x = 0; x <= W; x += 24) { var wy = yy + Math.sin(x * 0.012 + t * (0.8 + k * 0.1) + k) * (2 + k * 0.7); if (x) ic.lineTo(x, wy); else ic.moveTo(x, wy); } ic.stroke(); }
    ic.strokeStyle = 'rgba(255,255,255,.85)'; ic.lineWidth = 3; ic.beginPath(); for (var x2 = 0; x2 <= W; x2 += 20) { var fy = H * 0.6 + Math.sin(x2 * 0.006) * 10 - 3 + Math.sin(x2 * 0.03 + t * 1.6) * 3; if (x2) ic.lineTo(x2, fy); else ic.moveTo(x2, fy); } ic.stroke();
    var pal = [[0.86, 0.22, 90], [0.71, 0.3, 70]]; for (i = 0; i < pal.length; i++) for (k = 0; k < 7; k++) frond(ic, W * pal[i][0], H * pal[i][1], pal[i][2] + (k % 2) * 16, -Math.PI + k * (Math.PI / 6) + 0.1, Math.sin(t * 1.2 + k + i) * 0.1);
    for (i = 0; i < balls.length; i++) { var b = balls[i]; if (!b.m.visible) continue; for (k = 0; k < 5; k++) frond(ic, b.x, 0, 78 + (k % 2) * 14, Math.PI * (0.3 + k * 0.1), Math.sin(t * 1.4 + k) * 0.08); } // kule wiszą na palmach
    for (i = 0; i < dustI.length; i++) { var d = dustI[i]; d.y -= d.v * 0.016; d.x += 0.004 * 0.016 * (1 + Math.sin(t + d.p)); if (d.y < 0) { d.y = 1; d.x = rnd(); } ic.fillStyle = 'rgba(255,215,120,.55)'; ic.fillRect(d.x * W, d.y * H, 2, 2); }
    ic.fillStyle = 'rgba(255,248,230,.2)'; ic.fillRect(0, 0, W, H);
  }
  function crabTarget(c) { for (var i = 0; i < 16; i++) { var x = W * (0.04 + rnd() * 0.92), y = H * (0.66 + rnd() * 0.3); if (!inZone(x, y, 38)) { c.tx = x; c.ty = y; return true; } } return false; }
  function stepCrabs(dts, now) {
    if (dark || (window.Wyspa && !Wyspa.fail)) { crabs.length = 0; return; }
    if (introDone && crabs.length < NCR && rnd() < 0.06) { var c0 = { x: isleCave.x + (rnd() - 0.5) * 30, y: isleCave.y + 20, vx: 0, vy: 0, s: 0.8 + rnd() * 0.6, d: rnd(), tx: 0, ty: 0, t: 0, nt: 0 }; if (crabTarget(c0)) crabs.push(c0); }
    for (var i = crabs.length - 1; i >= 0; i--) {
      var c = crabs[i]; c.t += dts; if (c.t > c.nt) { c.nt = c.t + 2.5 + rnd() * 3.5; crabTarget(c); }
      var dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy) || 1, sp = d > 30 ? 150 : 0;
      c.vx += ((dx / d) * sp - c.vx) * Math.min(1, dts * 5); c.vy += ((dy / d) * sp - c.vy) * Math.min(1, dts * 5); c.x += c.vx * dts; c.y += c.vy * dts;
      if (!pushOut(c, 16 * c.s + 6)) { pburst(c.x, c.y, 8, 90, 3, 2); crabs.splice(i, 1); }
    }
  }
  function drawCrab(c, x, y, s, now, crate, ph) { // krab: korpus, oczy na szypułkach, szczypce, 6 odnóży
    var bob = Math.abs(Math.sin(ph * Math.PI)), rs = RGB.fx2 || '#d6321e';
    c.save(); c.translate(x, y - bob * 9 * s); c.scale(s, s); c.lineCap = 'round';
    c.strokeStyle = '#8f2014'; c.lineWidth = 2.2;
    for (var k = 0; k < 3; k++) for (var sd = -1; sd <= 1; sd += 2) { var w = Math.sin(ph * TAU * 2 + k * 1.3 + sd) * 3; c.beginPath(); c.moveTo(sd * 8, 2 + k * 2); c.lineTo(sd * (15 + k), 6 + k * 3 + w); c.lineTo(sd * (19 + k), 13 + k * 2 + w * 0.4); c.stroke(); }
    var up = bob * 8;
    for (sd = -1; sd <= 1; sd += 2) { var lift = (sd > 0 ? 1 : -1) * Math.sin(ph * TAU) > 0 ? up : 0; c.strokeStyle = '#a82616'; c.lineWidth = 3; c.beginPath(); c.moveTo(sd * 9, -1); c.lineTo(sd * 17, -8 - lift); c.stroke();
      c.fillStyle = rs; c.beginPath(); c.arc(sd * 20, -12 - lift, 6.5, 0, TAU); c.fill(); c.fillStyle = '#0003'; c.beginPath(); c.moveTo(sd * 20, -12 - lift); c.lineTo(sd * 26, -18 - lift); c.lineTo(sd * 23, -10 - lift); c.fill(); }
    var g = c.createRadialGradient(-3, -4, 1, 0, 0, 14); g.addColorStop(0, '#ff6a4f'); g.addColorStop(1, '#b52416'); c.fillStyle = g; c.beginPath(); c.ellipse(0, 2, 13, 9, 0, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.strokeStyle = '#8f2014'; c.lineWidth = 1.5; for (sd = -1; sd <= 1; sd += 2) { c.beginPath(); c.moveTo(sd * 4, -3); c.lineTo(sd * 5, -10); c.stroke(); c.beginPath(); c.arc(sd * 5, -11, 3, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(sd * 5, -11, 1.3, 0, TAU); c.fill(); c.fillStyle = '#fff'; }
    if (crate) { c.fillStyle = '#d9a766'; c.strokeStyle = '#8a5a26'; c.lineWidth = 1.5; c.fillRect(-9, -28, 18, 11); c.strokeRect(-9, -28, 18, 11); }
    c.restore();
  }
  function crabPhase(c, now) { return (now * 0.00213 + (c ? c.d * 0.3 : 0)) % 1; }
  function drawCrabs(now) {
    if (dark || (window.Wyspa && !Wyspa.fail)) return;
    for (var i = 0; i < crabs.length; i++) { var c = crabs[i]; drawCrab(rx, c.x, c.y, c.s, now, false, crabPhase(c, now)); }
    for (i = 0; i < robots.length; i++) { var r = robots[i]; if (r.piece) drawCrab(rx, r.x, r.y, r.s * 1.1, now, r.carry, crabPhase(r, now) * 1); }
  }

  isleResize();
  /* ---------- realistyczna wyspa 3D (wyspa.js + tekstury PBR ładowane dopiero po przełączeniu na jasny) ---------- */
  var wyspaLoading = false, isle3 = document.getElementById('isle3');
  function loadWyspa() {
    if (wyspaLoading || reduce || !window.Nano) return; wyspaLoading = true;
    function sc(src, cb) { var e = document.createElement('script'); e.src = src; e.onload = cb; e.onerror = function () { if (window.Wyspa) Wyspa.fail = true; }; document.head.appendChild(e); }
    sc('assets/wyspa-tex.js', function () { sc('wyspa.js', function () {
      Wyspa.init({ N: window.Nano, canvas: isle3, small: small, W: W, H: H, on: true, free: function (x, y, pad) { return !inZone(x, y, pad); } });
    }); });
  }
  window.__loadWyspa = loadWyspa;
  function wy() { return window.Wyspa && Wyspa.ready && !dark; }
  /* ---------- 3D: nanoboty z wzorcowego portfolio (three.js, zbudowane do jednego pliku nanoboty.js) ---------- */
  var GL = null;
  function gl3count() { var n = 0; robots.forEach(function (r) { if (r.d3) n++; }); return n; }
  function dropGL(r) { r.dead = true; if (r.snd) { r.snd.stop(); r.snd = null; } if (r.d3 && GL) { GL.sc.remove(r.d3); try { r.d3.dispose && r.d3.dispose(); } catch (e) {} r.d3 = null; } }
  var GLDPR = small ? 1.25 : Math.min(window.devicePixelRatio || 1, 2), slowGL = 0;
  function glResize() {
    if (!GL) return;
    GL.ren.setPixelRatio(GLDPR); GL.ren.setSize(W, H, false);
    GL.cam.aspect = W / H; GL.cam.position.z = (H / 2) / Math.tan(15 * Math.PI / 180); GL.cam.updateProjectionMatrix();
  }
  function initGL() {
    if (reduce || !window.Nano || GL) return;
    try {
      var N = window.Nano, T = N.THREE, cv = document.createElement('canvas');
      cv.id = 'gl'; cv.setAttribute('aria-hidden', 'true'); document.body.insertBefore(cv, rbc);
      var ren = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: !small, powerPreference: 'high-performance' });
      ren.setClearColor(0x000000, 0); ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.08; ren.outputColorSpace = T.SRGBColorSpace;
      var sc = new T.Scene(), cam = new T.PerspectiveCamera(30, W / H, 10, 5000);
      sc.environment = N.studioEnvironment(ren, small ? 'low' : 'high');
      var dl = new T.DirectionalLight(0xffffff, 2.2); dl.position.set(-300, 400, 500); sc.add(dl);
      var dl2 = new T.DirectionalLight(0xff4fd8, 0.9); dl2.position.set(500, -200, 300); sc.add(dl2); var dl3 = new T.DirectionalLight(0x4fe8ff, 1.1); dl3.position.set(-500, 200, -300); sc.add(dl3); // światło obrysowe (rim)
      sc.add(new T.AmbientLight(0xffffff, 0.6));
      GL = { N: N, T: T, ren: ren, sc: sc, cam: cam, cv: cv };
      glResize();
      if (window.Agent) Agent.init({ GL: GL, small: small, W: function () { return W; }, H: function () { return H; }, mouse: mouse,
        introDone: function () { return introDone; }, onAssembled: function (x, y) { burst(rsparks, x, y, 30, 220, 'fx1'); },
        overlaps: function (l, t, r, b) { return rectHitsZone(l, t, r, b, ['nav', 'capt']); } });
      flyT = 5000; buildMiniKit(); buildDisco();
    } catch (e) { GL = null; if (window.console) console.warn('WebGL niedostępny, zostają roboty 2D'); }
  }
  function stepGL(dt, now) {
    if (!GL) return;
    var dts = dt * 0.001, i;
    for (i = 0; i < robots.length; i++) {
      var r = robots[i]; if (!r.d3) continue;
      r.d3.position.set(r.x - W / 2, -(r.y - H / 2), 0);
      r.d3.visible = dark; r.d3.scale.setScalar(22 * r.s); r.d3.rotation.y += dts * 3;
    }
    if (window.Agent && Agent.ready) Agent.update(dt, now);
    stepFly(dts, dt); stepSwarm(dts, dt); stepDisco(dts);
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
    var bc = brainCenter(), tx = bc.x, ty = bc.y, tR = bc.R;
    if (!swarmC.init) { swarmC.x = tx; swarmC.y = ty; swarmC.R = tR; swarmC.init = true; }
    var f = Math.min(1, dts * 2.5); swarmC.x += (tx - swarmC.x) * f; swarmC.y += (ty - swarmC.y) * f; swarmC.R += (tR - swarmC.R) * f;
    if (!ev) ev = new GL.T.Euler();
    var vis = introDone, i, s, q = Math.floor(swarm.length * Math.max(0.4, Q));
    for (i = 0; i < swarm.length; i++) {
      s = swarm[i]; s.g.visible = vis && dark; if (!s.g.visible) continue;
      s.th += s.w * dts; ev.set(s.incl, 0, s.roll);
      s.g.position.set(Math.cos(s.th) * swarmC.R * s.k, 0, Math.sin(s.th) * swarmC.R * s.k * 0.7).applyEuler(ev);
      s.g.position.x += swarmC.x - W / 2; s.g.position.y = -(swarmC.y - H / 2) + s.g.position.y; s.g.position.z *= 0.6;
      s.g.rotation.y += dts * s.g.userData.spin;
      s.sx = s.g.position.x + W / 2; s.sy = H / 2 - s.g.position.y; s.rad = s.base * 0.9;
      var inz = !!inZone(s.sx, s.sy, s.rad); s.k = inz ? 0 : Math.min(1, s.k + dts * 3); s.g.scale.setScalar(Math.max(0.001, s.base * s.k)); s.g.visible = s.k > 0.05 && dark;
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
    if (!dark) { if (fly) { GL.sc.remove(fly.b); if (fly.snd) fly.snd.stop(); fly = null; flyT = 8000; } return; }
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
    if (window.Agent && Agent.side) out.push({ k: 'pomocnik', l: Agent.side.x - Agent.side.r, t: Agent.side.y - Agent.side.r, r: Agent.side.x + Agent.side.r, b: Agent.side.y + Agent.side.r });
    if (wy()) Wyspa.ents().forEach(function (e) { out.push(e); });
    for (i = 0; i < crabs.length; i++) { var cr = crabs[i], cr2 = 18 * cr.s; out.push({ k: 'krab', l: cr.x - cr2, t: cr.y - cr2, r: cr.x + cr2, b: cr.y + cr2 }); }
    for (i = 0; i < balls.length; i++) { var bb = balls[i]; if (bb.m.visible) out.push({ k: 'kula-disco', l: bb.x - bb.R, t: bb.y - bb.R, r: bb.x + bb.R, b: bb.y + bb.R }); }
    for (i = 0; i < fighters.length; i++) { var ff = fighters[i], fr = 10 * ff.s; out.push({ k: 'mysliwiec', l: ff.x - fr, t: ff.y - fr, r: ff.x + fr, b: ff.y + fr }); }
    if (fly && fly.b.visible && fly.k > 0.5) out.push({ k: 'dron-4K', l: fly.x - 70, t: fly.y - 70, r: fly.x + 70, b: fly.y + 70 });
    if (a && a.alpha > 0.1) out.push({ k: 'asystent', l: a.x - a.h * 0.28, t: a.y - a.h / 2, r: a.x + a.h * 0.28, b: a.y + a.h / 2 });
    return out;
  };
  /* ---------- tło całej strony: film mózgu (komputer), plakat (telefon i reduced-motion) ---------- */
  var bgEl = document.getElementById('bg'), bgv = document.getElementById('bgv'), bgWant = false, desktopBg = !small && innerWidth >= 800;
  function bgMedia() { // ciemny: film mózgu; jasny: jaśniejsza scena (hologram mózgu z dronami, odwrócony do wersji „dzień”)
    if (!bgEl) return;
    if (!dark) { if (bgv) bgv.pause(); if (window.Snd) Snd.setMood(true); return; } if (window.Snd) Snd.setMood(false);
    var poster = desktopBg ? 'assets/wideo/mozg-poster-1600.webp' : 'assets/wideo/mozg-poster-800.webp';
    bgEl.style.setProperty('--bgposter', 'url(' + poster + ')');
    if (!bgWant || reduce || !bgv) return;
    var src = 'assets/wideo/mozg-1080.mp4';
    if (bgv.getAttribute('src') !== src) { bgEl.classList.remove('vid'); bgv.src = src; }
    var pr = bgv.play(); if (pr && pr.catch) pr.catch(function () {});
  }
  window.__bgMedia = bgMedia;
  if (bgv) bgv.addEventListener('playing', function () { bgEl.classList.add('vid'); });
  function startBgVideo() { if (reduce || !desktopBg || !bgv) return; bgWant = true; bgMedia(); }
  bgMedia();
  document.addEventListener('visibilitychange', function () { if (!bgv || !bgv.getAttribute('src')) return; if (document.hidden) bgv.pause(); else { var pr = bgv.play(); if (pr && pr.catch) pr.catch(function () {}); } });
  // środek mózgu w kadrze tła (object-fit: cover, object-position 62% 50%), do orbit mini-dronów
  function brainCenter() {
    var vw = 3840 / 1638, sc = Math.max(W / vw, H), dw = sc * vw, dh = sc;
    return { x: (W - dw) * 0.62 + dw * 0.62, y: (H - dh) * 0.5 + dh * 0.46, R: dh * 0.3 };
  }

  /* ---------- dym / mgła: fbm w WebGL, mała rozdzielczość, reaguje na przewijanie ---------- */
  var smoke = document.getElementById('smoke'), sg = null, smU = {}, smS = 0, smT = 0, smLastY = 0, smFrame = 0;
  function initSmoke() {
    if (reduce || !smoke) return;
    try { sg = smoke.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }); } catch (e) { sg = null; }
    if (!sg) { smoke.style.display = 'none'; return; }
    var oct = small ? 3 : 5;
    var vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    var fs = 'precision mediump float;uniform vec2 r;uniform float t,s,l,k;'
      + 'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}'
      + 'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}'
      + 'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<' + oct + ';i++){v+=a*n(p);p=p*2.02+vec2(1.7,9.2);a*=.5;}return v;}'
      + 'void main(){vec2 uv=gl_FragCoord.xy/r;vec2 q=uv*vec2(r.x/r.y,1.)*1.5;q.y-=s*.0009;q+=vec2(t*.025,t*.012);'
      + 'float a=fbm(q+fbm(q*.8+t*.03));a=smoothstep(.38,.9,a);'
      + 'vec3 c=mix(mix(vec3(.08,.28,.7),vec3(.4,.75,1.),a),mix(vec3(.72,.62,1.),vec3(1.,.72,.88),a),l);float al=min(.8,a*(.30-.12*l)*(1.+k*2.5));'
      + 'gl_FragColor=vec4(c*al,al);}';
    function sh(type, src) { var o = sg.createShader(type); sg.shaderSource(o, src); sg.compileShader(o); return o; }
    var pr = sg.createProgram(); sg.attachShader(pr, sh(sg.VERTEX_SHADER, vs)); sg.attachShader(pr, sh(sg.FRAGMENT_SHADER, fs)); sg.linkProgram(pr);
    if (!sg.getProgramParameter(pr, sg.LINK_STATUS)) { sg = null; smoke.style.display = 'none'; return; }
    sg.useProgram(pr);
    var bf = sg.createBuffer(); sg.bindBuffer(sg.ARRAY_BUFFER, bf); sg.bufferData(sg.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), sg.STATIC_DRAW);
    var loc = sg.getAttribLocation(pr, 'p'); sg.enableVertexAttribArray(loc); sg.vertexAttribPointer(loc, 2, sg.FLOAT, false, 0, 0);
    smU = { r: sg.getUniformLocation(pr, 'r'), t: sg.getUniformLocation(pr, 't'), s: sg.getUniformLocation(pr, 's'), l: sg.getUniformLocation(pr, 'l'), k: sg.getUniformLocation(pr, 'k') };
    smokeResize();
  }
  function smokeResize() {
    if (!sg) return; var k = small ? 0.2 : 0.32;
    smoke.width = Math.max(64, Math.round(W * k)); smoke.height = Math.max(64, Math.round(H * k)); sg.viewport(0, 0, smoke.width, smoke.height);
  }
  function stepSmoke(dt) {
    if (!sg) return; if (small && (++smFrame & 1)) return;
    var sy = window.scrollY || 0, v = Math.abs(sy - smLastY); smLastY = sy;
    smS += (sy - smS) * 0.08; smT += dt * 0.001 * (1 + Math.min(v, 60) * 0.06);
    sg.clearColor(0, 0, 0, 0); sg.clear(sg.COLOR_BUFFER_BIT);
    sg.uniform2f(smU.r, smoke.width, smoke.height); sg.uniform1f(smU.t, smT); sg.uniform1f(smU.s, smS); sg.uniform1f(smU.l, dark ? 0 : 1); sg.uniform1f(smU.k, smBoost);
    sg.drawArrays(sg.TRIANGLE_STRIP, 0, 4);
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
  function RGBc(k, a) { return rgba(k, a); }
  function drawClickFx(dt, lum) {
    var dts = dt * 0.001; cx2.clearRect(0, 0, W, H); drawDiscoSpots(performance.now()); stepCoffee(dts); if (!fxs.length && !csparks.length) return; var rx = cx2; rx.globalCompositeOperation = dark ? 'lighter' : 'source-over'; rx.lineCap = 'round';
    for (var i = fxs.length - 1; i >= 0; i--) {
      var f = fxs[i]; f.l += dts; if (f.l < 0) continue; var q = f.l / f.d; if (q >= 1) { fxs.splice(i, 1); continue; }
      if (f.t === 'ring') { rx.strokeStyle = rgba(f.c, (1 - q) * 0.9 * lum); rx.lineWidth = 1 + 4 * (1 - q); rx.beginPath(); rx.arc(f.x, f.y, 8 + q * 190, 0, TAU); rx.stroke(); }
      else if (f.t === 'flash') { var rr = 40 + q * 280, g = rx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rr); g.addColorStop(0, rgba(f.c, (1 - q) * 0.85 * lum)); g.addColorStop(1, rgba(f.c, 0)); rx.fillStyle = g; rx.fillRect(f.x - rr, f.y - rr, rr * 2, rr * 2); }
      else if (f.t === 'laser') { rx.strokeStyle = rgba(f.c, (1 - q) * 0.25 * lum); rx.lineWidth = 8; rx.beginPath(); rx.moveTo(f.x1, f.y1); rx.lineTo(f.x, f.y); rx.stroke(); rx.strokeStyle = rgba(f.c, (1 - q) * 0.95 * lum); rx.lineWidth = 2; rx.stroke(); }
      else if (f.t === 'scan2') { var sy2 = f.y + f.h * q; rx.fillStyle = RGBc(f.c, (1 - q * 0.5) * 0.28 * lum); rx.fillRect(f.x, sy2 - 22, f.w, 22); rx.fillStyle = RGBc(f.c, (1 - q * 0.5) * lum); rx.fillRect(f.x, sy2, f.w, 2); }
      else if (f.t === 'scan') { var yy = f.y + (q - 0.5) * H * 1.2; var g2 = rx.createLinearGradient(0, yy - 60, 0, yy + 4); g2.addColorStop(0, rgba(f.c, 0)); g2.addColorStop(1, rgba(f.c, (1 - q) * 0.5 * lum)); rx.fillStyle = g2; rx.fillRect(0, yy - 60, W, 64); rx.fillStyle = rgba(f.c, (1 - q) * lum); rx.fillRect(0, yy, W, 2); }
    }
    stepSparks(csparks, rx, dt, lum); rx.globalCompositeOperation = 'source-over';
  }
  addEventListener('click', function (e) {
    if (discoHit(e.clientX, e.clientY)) return;
    var el = e.target && e.target.closest && e.target.closest('a, button, .card, .panel, .chips li, .timeline li, .badge, .agent-img, .logo, .theme, .hero-art');
    if (!el && window.Agent && Agent.hit && Agent.hit(e.clientX, e.clientY)) { clickFx(e.clientX, e.clientY, null, true); return; }
    if (!el) return;
    if (el.classList && el.classList.contains('logo')) { var tn = performance.now(); logoN = (tn - logoT < 3000) ? logoN + 1 : 1; logoT = tn; if (logoN >= 5) { logoN = 0; startDisco(12); } }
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

  /* ---------- start składania: wersja statyczna (reduced-motion) albo przewijana ---------- */
  if (reduce || !('IntersectionObserver' in window)) {
    document.getElementById('typed').textContent = 'whoami';
    drawBG(0, true);
    return;
  }
  initPieces();
  // zabezpieczenie: gdyby pętla nie ruszyła, wszystko jest od razu złożone
  setTimeout(function () { if (!window.__ok) root.classList.remove('pieces'); }, 4000);

  /* ---------- ekran startowy + intro z wizualizacją muzyki (AnalyserNode) ---------- */
  var intro = document.getElementById('intro'), splash = document.getElementById('splash'), introEl = document.getElementById('introtxt'), bar = document.getElementById('introbar'), skipBtn = document.getElementById('skip');
  var curtain = document.getElementById('curtain');
  var introOn = root.classList.contains('intro'), introStarted = false, introT = 0, INTRO_MS = 8000, introEnded = false, flashI = 0;
  var lines = ['> inicjalizacja…', '> ładowanie sieci neuronowej…', '> uzbrajanie dronów…', '> wlot w mózg…'];
  var cols = [], ICH = '01{}<>/=;()$#abcdef'.split('');
  var NI = small ? 140 : 360, iX = new Float32Array(NI), iY = new Float32Array(NI), iVX = new Float32Array(NI), iVY = new Float32Array(NI), iL = new Float32Array(NI), iP = 0;
  function buildCols() {
    cols.length = 0; var n = small ? 66 : 150;
    for (var i = 0; i < n; i++) cols.push({ x: (i / (n - 1) - 0.5) * 2.3, z: rnd() * 1.5 - 0.6, y: rnd() * -1.4, v: 0.25 + rnd() * 0.45, L: 8 + (rnd() * 7 | 0), k: 0.55 + rnd() * 0.95, ch: [], w: rnd() < 0.2 ? WORDS[rnd() * WORDS.length | 0] : null });
  }
  buildCols();
  function introBeat(b) { // eksplozja cząsteczek na uderzeniu basu + błysk
    flashI = Math.min(1, 0.45 + b); var n = Math.ceil(70 * QM), cx = W / 2, cy = H / 2;
    for (var i = 0; i < n; i++) { var a = rnd() * TAU, v = 180 + rnd() * 520, k = iP; iP = (iP + 1) % NI; iX[k] = cx; iY[k] = cy; iVX[k] = Math.cos(a) * v; iVY[k] = Math.sin(a) * v; iL[k] = 0.8 + rnd() * 0.9; }
  }
  function specAt(i, n, t) { // widmo z analizatora albo sztuczne (bez dźwięku)
    var f = window.Snd && Snd.on ? Snd.spectrum() : null;
    if (f) return f[1 + ((i / n) * 90 | 0)] / 255;
    var b = window.Snd ? Snd.bass() : 0.3; return Math.max(0, 0.12 + 0.55 * b * (1 - i / n * 1.3) + 0.12 * Math.sin(t * 0.004 + i * 0.7));
  }
  function drawSplash(dt) {
    sx.fillStyle = '#02040a'; sx.fillRect(0, 0, W, H); sx.globalCompositeOperation = 'lighter';
    var t = performance.now() * 0.001, n = small ? 40 : 90, i;
    for (i = 0; i < n; i++) { var a = i * 2.399, r = (0.08 + ((i * 0.618) % 1) * 0.55) * Math.min(W, H) + Math.sin(t * 0.4 + i) * 12, ang = a + t * (0.05 + (i % 5) * 0.01); sx.fillStyle = 'rgba(25,240,255,' + (0.15 + 0.25 * ((i % 7) / 7)).toFixed(2) + ')'; sx.fillRect(W / 2 + Math.cos(ang) * r * 1.5, H / 2 + Math.sin(ang) * r * 0.9, 2, 2); }
    sx.strokeStyle = 'rgba(25,240,255,.12)'; sx.lineWidth = 1; sx.beginPath(); sx.arc(W / 2, H / 2, Math.min(W, H) * (0.22 + 0.01 * Math.sin(t * 2)), 0, TAU); sx.stroke();
    sx.globalCompositeOperation = 'source-over';
  }
  function drawIntro(dt) {
    introT += dt;
    var bass = window.Snd ? Snd.bass() : 0.3, hi = window.Snd ? Snd.high() : 0.2, cx = W / 2, cy = H / 2, m = Math.min(W, H), i, k;
    ix.globalCompositeOperation = 'source-over'; ix.fillStyle = '#02040a'; ix.fillRect(0, 0, W, H);
    var a = 0.5 * Math.sin(introT * 0.0006), ca = Math.cos(a), sa = Math.sin(a), D = W * 0.9;
    ix.textAlign = 'center'; ix.globalCompositeOperation = 'lighter'; ix.globalAlpha = 0.55 + bass * 0.6;
    for (i = 0; i < cols.length; i++) {
      var c = cols[i]; c.y += c.v * dt * 0.001 * (1 + bass); if (c.y > 1.5) { c.y = -0.3; c.w = rnd() < 0.2 ? WORDS[rnd() * WORDS.length | 0] : null; }
      var X = c.x * W * 0.5, Z = c.z * W * 0.6, x1 = X * ca + Z * sa, z1 = -X * sa + Z * ca, f = D / (D + z1);
      var px = cx + x1 * f, sz = Math.max(7, 15 * f * c.k), hy = cy + (c.y - 0.5) * H * f;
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
    ix.textAlign = 'start'; ix.globalAlpha = 1;
    // widmo: słupki dookoła + pierścienie pulsujące basem
    var nb = small ? 40 : 72, R0 = m * 0.2 + bass * 28, rot = introT * 0.0004;
    for (i = 0; i < nb; i++) {
      var sp = specAt(i, nb, introT), ang = i / nb * TAU + rot, len = 8 + sp * m * 0.32, cs = Math.cos(ang), sn = Math.sin(ang);
      ix.strokeStyle = i % 3 ? 'rgba(25,240,255,' + (0.35 + sp * 0.6).toFixed(2) + ')' : 'rgba(255,43,214,' + (0.35 + sp * 0.6).toFixed(2) + ')'; ix.lineWidth = small ? 2 : 3;
      ix.beginPath(); ix.moveTo(cx + cs * R0, cy + sn * R0); ix.lineTo(cx + cs * (R0 + len), cy + sn * (R0 + len)); ix.stroke();
    }
    for (k = 0; k < 3; k++) { ix.strokeStyle = 'rgba(' + (k === 1 ? '255,43,214' : '25,240,255') + ',' + (0.55 - k * 0.14).toFixed(2) + ')'; ix.lineWidth = 2; ix.beginPath(); ix.arc(cx, cy, Math.max(3, R0 - 16 - k * 26 - bass * 20 * (k + 1)), 0, TAU); ix.stroke(); }
    // fala
    var wv = window.Snd && Snd.on ? Snd.wave() : null; ix.strokeStyle = 'rgba(57,255,136,.8)'; ix.lineWidth = 2; ix.beginPath();
    var steps = small ? 48 : 96; for (i = 0; i <= steps; i++) { var vv = wv ? (wv[(i / steps * (wv.length - 1)) | 0] - 128) / 128 : Math.sin(i * 0.35 + introT * 0.01) * (0.2 + bass * 0.5) * Math.sin(i / steps * Math.PI); var xx = W * 0.08 + (W * 0.84) * i / steps, yy2 = cy + vv * m * 0.16; if (i) ix.lineTo(xx, yy2); else ix.moveTo(xx, yy2); }
    ix.stroke();
    // eksplozje cząsteczek
    var dts = dt * 0.001; ix.fillStyle = 'rgba(180,250,255,.9)';
    for (i = 0; i < NI; i++) { if (iL[i] <= 0) continue; iL[i] -= dts; iX[i] += iVX[i] * dts; iY[i] += iVY[i] * dts; iVX[i] *= 0.97; iVY[i] *= 0.97; ix.globalAlpha = Math.min(1, iL[i]); ix.fillRect(iX[i], iY[i], 2.5, 2.5); }
    ix.globalAlpha = 1;
    if (flashI > 0.01) { ix.globalCompositeOperation = 'lighter'; ix.fillStyle = 'rgba(120,230,255,' + (flashI * 0.22).toFixed(3) + ')'; ix.fillRect(0, 0, W, H); flashI *= Math.pow(0.02, dts); }
    ix.globalCompositeOperation = 'source-over';
    var pr = Math.min(introT / INTRO_MS, 1); bar.style.width = (pr * 100) + '%';
    var li = Math.min(Math.floor(pr * lines.length), lines.length - 1); introEl.textContent = lines.slice(0, li + 1).join('\n');
    // kamera wlatuje w mózg: ostatnie 1,4 s – powiększenie i rozjaśnienie
    var rem = INTRO_MS - introT; if (rem < 1400) { var z = 1 - rem / 1400; inc.style.transform = 'scale(' + (1 + z * z * 2.4).toFixed(3) + ')'; intro.style.opacity = String(Math.max(0, 1 - z * z * 0.9)); }
    if (introT >= INTRO_MS) endIntro(false);
  }
  function beginIntro(snd) {
    if (introStarted) return; introStarted = true;
    try { localStorage.setItem('start', snd ? 'dzwiek' : 'cisza'); } catch (e) {}
    INTRO_MS = snd ? 8000 : 6000;
    if (snd && window.Snd) { Snd.enable(); Snd.intro3D(INTRO_MS); }
    splash.classList.add('out'); root.classList.remove('splash'); intro.classList.remove('wait'); setTimeout(function () { splash.style.display = 'none'; }, 700);
    introT = 0; skipBtn.focus({ preventScroll: true });
  }
  function endIntro(fast) {
    if (introEnded) return; introEnded = true;
    intro.style.transition = 'opacity ' + (fast ? '.3s' : '.9s') + ' ease'; intro.style.opacity = '';
    startBgVideo(); if (!dark) loadWyspa();
    if (curtain) { curtain.className = 'show'; requestAnimationFrame(function () { requestAnimationFrame(function () { curtain.className = 'show open'; }); }); setTimeout(function () { curtain.className = ''; }, 3200); }
    intro.classList.add('out'); root.classList.remove('intro', 'splash');
    introDone = true; lastSpawn = performance.now(); if (window.Agent) Agent.begin(); startTyping();
    cam.zoom = 2.3; cam.zt = 1; cam.sh = 0.6; smBoost = 0.8; // wyjście z mózgu na stronę
    setTimeout(function () { intro.style.display = 'none'; splash.style.display = 'none'; }, fast ? 350 : 950);
    if (!small) for (var i = 0; i < 2; i++) spawnRobot(null, true);
  }
  if (!introOn) { introDone = true; intro.style.display = 'none'; splash.style.display = 'none'; introEnded = true; }
  else {
    var enterBtn = document.getElementById('enter'), muteBtn = document.getElementById('enter-mute');
    enterBtn.addEventListener('click', function () { beginIntro(true); });
    muteBtn.addEventListener('click', function () { beginIntro(false); });
    skipBtn.addEventListener('click', function () { endIntro(true); });
    addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (!introStarted) beginIntro(false); endIntro(true); } });
    if (!root.classList.contains('splash')) beginIntro(false); // zapamiętany wybór „bez dźwięku”: bez ekranu startowego
    else { try { if (localStorage.getItem('start') === 'dzwiek') document.getElementById('splash-hint').textContent = 'ostatnio: z dźwiękiem · najlepiej w słuchawkach'; } catch (e) {} enterBtn.focus({ preventScroll: true }); }
  }
  if (window.Snd) Snd.onBeat(function (b) {
    if (!dark && window.Wyspa && Wyspa.ready) Wyspa.beat(b);
    if (!dark && introEnded && crabs.length) { var cb = crabs[rnd() * crabs.length | 0]; pburst(cb.x, cb.y + 8, 4, 80, 3, 2); if (window.Snd) Snd.clatter(cb.x, cb.y); }
    if (introStarted && !introEnded) introBeat(b);
    else if (introEnded) { cam.sh = Math.min(1, cam.sh + b * 0.1); smBoost = Math.min(1.2, smBoost + 0.1); var ag = window.Agent && Agent.screen; if (ag) addRing(ag.x, ag.y, 0, 90 + b * 80, 0.8); }
  });

  /* ---------- główna pętla ---------- */
  var last = 0, ema = 16, slow = 0, running = false;
  function frame(now) {
    if (document.hidden) { running = false; return; }
    requestAnimationFrame(frame);
    var dt = Math.min(now - last, 50); last = now; if (dt <= 0) return;
    ema = ema * 0.95 + dt * 0.05;
    if (ema > 24) { if (++slow > 45 && Q > 0.3) { Q *= 0.8; slow = 0; } } else slow = Math.max(0, slow - 1);
    if (ema > 22 && GLDPR > 1) { if (++slowGL > 80) { GLDPR = Math.max(1, GLDPR - 0.25); glResize(); slowGL = 0; if (window.Wyspa) Wyspa.degrade(); } } else slowGL = Math.max(0, slowGL - 1);
    window.__ok = true;
    if (!introEnded) { if (introStarted) drawIntro(dt); else if (root.classList.contains('splash')) drawSplash(dt); }
    drawBG(dt, false);
    stepRobots(dt, now);
    stepGL(dt, now);
    stepBattle(dt * 0.001, now); stepCrabs(dt * 0.001, now);
    if (!dark) { drawIsle(now); if (window.Wyspa && Wyspa.ready) { var cl = []; for (var ri = 0; ri < robots.length; ri++) if (robots[ri].piece) cl.push(robots[ri]); Wyspa.carriers(cl); Wyspa.pointer(mouse.x, mouse.y); Wyspa.update(dt, now); } }
    stepCam(dt * 0.001);
    stepSmoke(dt);
    if (window.Snd) { Snd.setScroll(window.scrollY || 0); Snd.tick(dt); }
    drawRobots(dt, now);
  }
  initSmoke();
  addEventListener('resize', function () { setTimeout(smokeResize, 160); });
  (function loadNano() {
    var sc = document.createElement('script'); sc.src = 'nanoboty.js'; sc.async = true;
    sc.onload = initGL; sc.onerror = function () {}; document.head.appendChild(sc);
  })();
  function start() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) start(); });
  start();
})();
