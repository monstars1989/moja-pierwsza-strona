/* Oprawa (runda 2):
   1) Oś czasu (jasny: sekcja „Trasa”, ciemny: „Ścieżka”) jako delikatny obiekt 3D: przechył i paralaksa zależne od przewijania,
      miękki cień na ścianie, zawieszenie z lian i pnączy rysowanych w SVG (własny kod, bez zasobów zewnętrznych), lekkie kołysanie.
      Telefon: mniejszy przechył; „ogranicz ruch”: bez ruchu (liany zostają, statyczne).
   2) Przycisk GitHub 3D (style w style.css / jasny.css) + gaśnięcie strony jak stary telewizor po kliknięciu:
      obraz ściska się do poziomej linii, potem do jasnej kropki, chwilę szumi, robi się czarno, po ok. 1 s przejście na GitHub
      w tej samej karcie. Cichy dźwięk wyłączenia tylko, gdy dźwięk strony jest włączony. Środkowy klik, Ctrl/Cmd/Shift+klik:
      zwykłe działanie przeglądarki. „Ogranicz ruch”: od razu przejście, bez animacji. */
(function () {
  'use strict';
  var root = document.documentElement, CFG = window.PS_CFG || {};
  var reduce = !!CFG.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches;
  var phone = innerWidth < 800 || !!CFG.small;
  var SVGNS = 'http://www.w3.org/2000/svg';

  /* ---------- 1. oś czasu 3D z lianami ---------- */
  function targets() { return [document.querySelector('#j-sciezka .j-panel'), document.querySelector('#sciezka .timeline') || document.querySelector('.timeline')].filter(Boolean); }
  function rndSeq(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function leaf(g, x, y, ang, len, cls) { // liść: dwa łuki Béziera + nerw
    var w = len * 0.42, a = ang * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    function P(u, v) { return (x + u * ca - v * sa).toFixed(1) + ' ' + (y + u * sa + v * ca).toFixed(1); }
    var p = document.createElementNS(SVGNS, 'path'); p.setAttribute('class', cls);
    p.setAttribute('d', 'M' + P(0, 0) + ' C' + P(len * 0.3, -w) + ' ' + P(len * 0.8, -w * 0.7) + ' ' + P(len, 0) + ' C' + P(len * 0.8, w * 0.7) + ' ' + P(len * 0.3, w) + ' ' + P(0, 0) + 'Z');
    g.appendChild(p);
    var n = document.createElementNS(SVGNS, 'path'); n.setAttribute('class', 'tl-vein'); n.setAttribute('d', 'M' + P(len * 0.05, 0) + ' L' + P(len * 0.85, 0)); g.appendChild(n);
  }
  function drawVines(host) {
    var old = host.querySelector(':scope > .tl-vines'); if (old) old.remove();
    var W = host.offsetWidth, H = host.offsetHeight; if (W < 40 || H < 40) return;
    var pad = 26, sv = document.createElementNS(SVGNS, 'svg'); sv.setAttribute('class', 'tl-vines'); sv.setAttribute('aria-hidden', 'true'); sv.setAttribute('focusable', 'false');
    sv.setAttribute('width', W + pad * 2); sv.setAttribute('height', H + pad * 2); sv.setAttribute('viewBox', '0 0 ' + (W + pad * 2) + ' ' + (H + pad * 2));
    var r = rndSeq(7 + (W | 0)), X0 = pad, Y0 = pad, X1 = pad + W;
    // górna lina z pnączem (zwis), dwa uchwyty na rogach
    var top = document.createElementNS(SVGNS, 'g'); top.setAttribute('class', 'tl-sway tl-top');
    var sag = Math.min(26, W * 0.04), path = document.createElementNS(SVGNS, 'path');
    path.setAttribute('class', 'tl-stem'); path.setAttribute('d', 'M' + (X0 - 14) + ' ' + (Y0 - 6) + ' C' + (X0 + W * 0.3) + ' ' + (Y0 + sag) + ' ' + (X0 + W * 0.7) + ' ' + (Y0 + sag) + ' ' + (X1 + 14) + ' ' + (Y0 - 6)); top.appendChild(path);
    var path2 = path.cloneNode(); path2.setAttribute('class', 'tl-stem thin'); path2.setAttribute('d', 'M' + (X0 - 8) + ' ' + (Y0 - 2) + ' C' + (X0 + W * 0.35) + ' ' + (Y0 + sag * 1.5) + ' ' + (X0 + W * 0.62) + ' ' + (Y0 - sag * 0.2) + ' ' + (X1 + 8) + ' ' + (Y0 + 4)); top.appendChild(path2);
    var n = Math.max(8, Math.round(W / 34)), i;
    for (i = 0; i < n; i++) { var u = (i + 0.5) / n, x = X0 - 14 + (W + 28) * u, y = Y0 - 6 + 4 * sag * u * (1 - u) * 0.75 + 6; leaf(top, x, y, (i % 2 ? 1 : -1) * (40 + r() * 50) + 90, 12 + r() * 9, i % 3 ? 'tl-leaf' : 'tl-leaf b'); }
    sv.appendChild(top);
    // dwie zwisające liany po bokach (każda z własnym kołysaniem)
    [[X0 + 6, 1], [X1 - 6, -1]].forEach(function (s, k) {
      var g = document.createElementNS(SVGNS, 'g'); g.setAttribute('class', 'tl-sway tl-side s' + k); g.style.transformOrigin = s[0] + 'px ' + Y0 + 'px';
      var L = Math.min(H * (0.55 + r() * 0.25), H - 10), d = 'M' + s[0] + ' ' + Y0, yy, xx = s[0], seg = 6;
      for (var j = 1; j <= seg; j++) { yy = Y0 + L * j / seg; var nx = s[0] + s[1] * (Math.sin(j * 1.3 + k) * 7 - 4); d += ' S' + ((xx + nx) / 2 + s[1] * 5).toFixed(1) + ' ' + (yy - L / seg / 2).toFixed(1) + ' ' + nx.toFixed(1) + ' ' + yy.toFixed(1); xx = nx; }
      var st = document.createElementNS(SVGNS, 'path'); st.setAttribute('class', 'tl-stem'); st.setAttribute('d', d); g.appendChild(st);
      var m = Math.round(L / 22);
      for (var q = 1; q <= m; q++) { var yq = Y0 + L * q / (m + 0.5), xq = s[0] + s[1] * (Math.sin((q / m) * 6 * 1.3 / 1.3 + k) * 6 - 4); leaf(g, xq, yq, s[1] > 0 ? (q % 2 ? 150 + r() * 40 : 20 + r() * 40) : (q % 2 ? 30 - r() * 40 : 160 - r() * 40), 10 + r() * 8, q % 3 ? 'tl-leaf' : 'tl-leaf b'); }
      sv.appendChild(g);
    });
    sv.style.left = -pad + 'px'; sv.style.top = -pad + 'px';
    host.appendChild(sv);
  }
  function setupTimeline() {
    var ts = targets(); if (!ts.length) return;
    ts.forEach(function (t) {
      t.classList.add('tl3d'); drawVines(t);
      if ('ResizeObserver' in window) { var lw = 0, lh = 0; new ResizeObserver(function () { if (Math.abs(t.offsetWidth - lw) > 4 || Math.abs(t.offsetHeight - lh) > 4) { lw = t.offsetWidth; lh = t.offsetHeight; drawVines(t); } }).observe(t); }
    });
    if (reduce) return;
    var amp = phone ? 0.45 : 1, ticking = false;
    function upd() {
      ticking = false; var vh = innerHeight;
      ts.forEach(function (t) {
        var r = t.getBoundingClientRect(); if (r.bottom < -200 || r.top > vh + 200 || !r.height) return;
        var p = Math.max(-1, Math.min(1, ((r.top + r.height / 2) - vh / 2) / vh)); // -1 nad środkiem, 1 pod środkiem ekranu
        t.style.setProperty('--tl-x', (p * 7 * amp).toFixed(2)); t.style.setProperty('--tl-y', (-p * 4.5 * amp).toFixed(2)); t.style.setProperty('--tl-par', (p * 22 * amp).toFixed(1));
      });
    }
    addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true });
    addEventListener('resize', upd); upd();
  }

  /* ---------- 2. przycisk GitHub: gaśnięcie jak telewizor z lat 70. ---------- */
  function tvSound() { // krótki, cichy „pstryk” i opadający pisk kineskopu (Web Audio, bez plików)
    if (!(window.Snd && Snd.on)) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), t = ac.currentTime, g = ac.createGain(); g.connect(ac.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      var o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(1800, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.55); o.connect(g); o.start(t); o.stop(t + 0.72);
      var len = Math.round(ac.sampleRate * 0.35), nb = ac.createBuffer(1, len, ac.sampleRate), d = nb.getChannelData(0); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      var ns = ac.createBufferSource(), ng = ac.createGain(), bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; ng.gain.value = 0.025; ns.buffer = nb; ns.connect(bp); bp.connect(ng); ng.connect(ac.destination); ns.start(t + 0.42);
      setTimeout(function () { try { ac.close(); } catch (e) {} }, 1500);
    } catch (e) {}
  }
  function noiseURL() { var c = document.createElement('canvas'); c.width = 160; c.height = 90; var x = c.getContext('2d'), im = x.createImageData(160, 90), d = im.data; for (var i = 0; i < d.length; i += 4) { var v = Math.random() * 255 | 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } x.putImageData(im, 0, 0); return c.toDataURL(); }
  var busy = false;
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a.gh3d'); if (!a) return;
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return; // nowa karta / okno: zwykłe działanie
    if (reduce || busy) return; // „ogranicz ruch”: od razu przejście (domyślne działanie linku)
    ev.preventDefault(); busy = true;
    var ov = document.getElementById('tvoff');
    if (!ov) { ov = document.createElement('div'); ov.id = 'tvoff'; ov.setAttribute('aria-hidden', 'true'); ov.innerHTML = '<i class="tv-line"></i><i class="tv-noise"></i>'; root.appendChild(ov); } // poza <body>: nie jest przycinana razem ze stroną
    if (!document.getElementById('tvflash')) { var fl = document.createElement('div'); fl.id = 'tvflash'; fl.setAttribute('aria-hidden', 'true'); document.body.appendChild(fl); } // rozjaśnienie obrazu w trakcie ściskania
    ov.querySelector('.tv-noise').style.backgroundImage = 'url(' + noiseURL() + ')';
    var st = document.getElementById('tv-status'); if (!st) { st = document.createElement('p'); st.id = 'tv-status'; st.className = 'sr-only'; st.setAttribute('role', 'status'); document.body.appendChild(st); }
    st.textContent = 'Przechodzę na GitHub…';
    tvSound(); root.style.setProperty('--tv-sy', (window.scrollY || 0) + 'px'); root.classList.add('tv-off');
    var href = a.href; setTimeout(function () { location.href = href; }, 1050);
  });
  addEventListener('pageshow', function () { root.classList.remove('tv-off'); busy = false; }); // powrót przyciskiem „wstecz” (bfcache): strona znów włączona

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupTimeline); else setupTimeline();
})();
