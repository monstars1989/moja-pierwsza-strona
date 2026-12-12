/* Jeden plik konfiguracji jakości i wydajności (czytają go script.js, agent.js, audio.js, zachod.js).
   Poziomy jakości: niski / średni / wysoki / ultra. Wybór automatyczny wg rozdzielczości ekranu (screen * dpr), GPU i rdzeni;
   w trakcie działania jakość spada dynamicznie, gdy fps jest za niski (script.js: PS_CFG.downgrade()).
   Co włącza który poziom – tabela TIERS poniżej i w README. */
(function () {
  'use strict';
  var dpr = window.devicePixelRatio || 1;
  var phys = Math.max(screen.width, screen.height) * dpr;               // fizyczna dłuższa krawędź ekranu w pikselach
  var cores = navigator.hardwareConcurrency || 8, mem = navigator.deviceMemory || 8;
  var phone = innerWidth < 700 || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700);
  var gpu = '';
  try { var c = document.createElement('canvas'), g = c.getContext('webgl'), e = g && g.getExtension('WEBGL_debug_renderer_info'); gpu = e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; } catch (err) {}
  var gpuWeak = /swiftshader|llvmpipe|software|microsoft basic/i.test(gpu), gpuMid = /intel|uhd|iris|mali|adreno|powervr|apple (a|m)\d/i.test(gpu) && !/apple m(1|2|3|4)\s?(pro|max|ultra)/i.test(gpu);

  var TIERS = {
    // tex: rozmiar tekstur sceny jasnej (1k wbudowane, 2k i 4k doładowywane), aniso: filtrowanie anizotropowe, shadow: mapa cieni (0 = bez cieni), aa: FXAA w post-processingu
    niski:  { q: 0.45, dpr2d: 1,    glDpr: 1,    gpuCap: 1,   video: 'plakat', particles: 0.4, post: false, msaa: false, tex: '1k', aniso: 4,  shadow: 0,    aa: false },
    sredni: { q: 0.7,  dpr2d: 1.25, glDpr: 1.25, gpuCap: 1.25, video: '1080',  particles: 0.7, post: false, msaa: true,  tex: '1k', aniso: 8,  shadow: 0,    aa: false },
    wysoki: { q: 1,    dpr2d: 1.5,  glDpr: 2,    gpuCap: 2,   video: 'auto',  particles: 1,   post: true,  msaa: true,  tex: '2k', aniso: 16, shadow: 2048, aa: true },
    ultra:  { q: 1.25, dpr2d: 2,    glDpr: 2.5,  gpuCap: 3,   video: '1440',  particles: 1.25, post: true, msaa: true,  tex: '4k', aniso: 16, shadow: 4096, aa: true }
  };
  var order = ['niski', 'sredni', 'wysoki', 'ultra'];
  function pick() {
    var m = /[?&]jakosc=(niski|sredni|wysoki|ultra)/.exec(location.search); if (m) return m[1];   // wymuszenie poziomu (testy): index.html?jakosc=ultra
    if (phone) return (cores >= 6 && mem >= 4 && !gpuWeak) ? 'sredni' : 'niski';
    if (gpuWeak || cores <= 4 || mem <= 4) return 'sredni';
    if (gpuMid && phys > 2600) return 'sredni';
    if (phys >= 3200 && cores >= 8 && !gpuMid) return 'ultra';   // 4K na mocnym GPU
    return 'wysoki';                                              // 1080p i 1440p
  }
  var tierName = pick(), T = TIERS[tierName];
  var P = window.PS_CFG = {
    tier: tierName, tiers: TIERS, gpu: gpu, physPx: phys,
    small: phone || tierName === 'niski' || tierName === 'sredni' && (cores <= 4 || innerWidth < 700),
    reduce: matchMedia('(prefers-reduced-motion: reduce)').matches,
    audio: { music: 0.15, duck: 0.16, voice: 1.55, fx: 1, ambient: 0.09 } // mikser: poziomy i ducking w jednym miejscu
  };
  function apply() {
    var t = TIERS[P.tier], s = P.small;
    P.quality = t.q; P.post = t.post; P.msaa = t.msaa; P.tex = t.tex; P.aniso = t.aniso; P.shadow = t.shadow; P.aa = t.aa;
    var qp = /[?&]dbg=([a-z0-9,]+)/.exec(location.search); if (qp) { qp[1].split(',').forEach(function (k) { if (k === 'nosh') P.shadow = 0; if (k === 'nopost') P.post = false; if (k === 'notex') P.tex = '1k'; if (k === 'noaa') P.aa = false; if (k === 'nobloom') P.nobloom = true; if (k === 'nomsaa') P.msaa = false; }); } // diagnostyka (testy): ?dbg=nosh,nopost,notex
    P.dpr = Math.min(dpr, t.dpr2d);                       // płótna 2D
    P.glDpr = Math.min(dpr, t.glDpr);                     // WebGL (adaptacyjnie w dół)
    P.glDprMax = Math.min(dpr, t.gpuCap);                 // sufit dla dynamicznej rozdzielczości
    P.burstScale = s ? 0.4 : t.particles;                 // wielkość wybuchów
    P.particles = Math.round((s ? 240 : 600) * t.particles);
    P.introParticles = Math.round((s ? 140 : 360) * t.particles);
    P.rainColumns = Math.round((s ? 66 : 150) * t.particles);
    P.squads = s ? 1 : (P.tier === 'ultra' ? 4 : 3); P.squadSize = s ? 6 : 5;
    P.swarm = s ? 5 : (P.tier === 'ultra' ? 14 : 10);
    P.carriers = s ? 3 : 6;
    P.agentParticles = Math.round((s ? 1100 : 2800) * (P.tier === 'ultra' ? 1.4 : 1));
    // film tła (ciemny): 1080p lub 1440p wg wysokości ekranu w pikselach fizycznych; telefon: plakat
    P.photo = P.tier === 'ultra' ? '4k' : P.tier === 'wysoki' ? '1440' : '1080'; // zdjęcie plaży w tle laguny (assets/plaza)
    P.video = t.video === 'auto' ? (Math.min(screen.width, screen.height) * dpr > 1300 || phys > 2700 ? '1440' : '1080') : t.video;
  }
  P.downgrade = function () { var i = order.indexOf(P.tier); if (i > 0) { P.tier = order[i - 1]; apply(); return true; } return false; };
  apply();
})();
