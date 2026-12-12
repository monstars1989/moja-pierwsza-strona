/* Robocik-przewodnik: jeden mały robot (własny rysunek SVG), który wprowadza na stronę i „pokazuje” kolejne sekcje przy przewijaniu:
   podlatuje do wolnego miejsca obok bloku tekstu, wskazuje go ręką i mówi krótką kwestię w dymku.
   Nigdy nie zasłania tekstu: miejsce (robot + dymek) jest wybierane tak, żeby nie nachodziło na żaden blok tekstu, przycisk, menu ani obrazek pomocnika (strefy zakazane).
   Działa w obu trybach: ciemny (neonowy, cyjan) i jasny (ceramiczny, kremowo-złoty z turkusem). Przy „ogranicz ruch” go nie ma. */
(function () {
  'use strict';
  if (window.PS_CFG && PS_CFG.reduce) return;
  var root = document.documentElement, G = window.Guide = { on: false };

  /* ---------- kwestie przewodnika (krótkie; narrator czyta osobno dłuższe opisy sekcji) ---------- */
  var LINES = {
    ciemny: {
      start: 'Cześć! Jestem robocikiem-przewodnikiem. Przewijaj, a pokażę ci wszystko po kolei.',
      'o-mnie': 'O, tutaj: kim właściwie jest Patryk.',
      zajecia: 'Trzy rzeczy, jedno podejście.',
      sciezka: 'Spójrz na jego ścieżkę: od reklamy do AI.',
      nauka: 'Tu jest nauka: kurs i narzędzia.',
      projekty: 'Projekty. Uczciwie i po kolei.',
      kontakt: 'To już koniec trasy. Zajrzyj na GitHuba!'
    },
    jasny: {
      start: 'Dobry wieczór! Pokażę ci zatokę. Wpłyń ze mną głębiej.',
      'o-mnie': 'Tutaj Patryk opowiada o sobie.',
      zajecia: 'Trzy rzeczy, które robi na co dzień.',
      sciezka: 'Tak wyglądała jego droga.',
      nauka: 'A tu czego się uczy.',
      projekty: 'Zobacz, co powstaje na brzegu.',
      kontakt: 'To już brzeg. Zajrzyj na GitHuba!'
    }
  };

  /* ---------- rysunek: korpus, głowa z wizjerem, antena, wskazująca ręka, dysza ---------- */
  var SVG = '<svg viewBox="0 0 100 124" width="100%" height="100%" aria-hidden="true" focusable="false">' +
    '<defs><radialGradient id="gg-glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="var(--g-glow)" stop-opacity=".9"/><stop offset="1" stop-color="var(--g-glow)" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="gg-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--g-body1)"/><stop offset="1" stop-color="var(--g-body2)"/></linearGradient></defs>' +
    '<ellipse class="g-flame" cx="50" cy="112" rx="15" ry="10" fill="url(#gg-glow)"/>' +
    '<path class="g-jet" d="M42 104h16l-3 8h-10z" fill="var(--g-trim)"/>' +
    '<line x1="50" y1="14" x2="50" y2="6" stroke="var(--g-trim)" stroke-width="3" stroke-linecap="round"/><circle class="g-tip" cx="50" cy="5" r="4.2" fill="var(--g-glow)"/>' +
    '<rect x="29" y="68" width="42" height="38" rx="17" fill="url(#gg-body)" stroke="var(--g-line)" stroke-width="1.6"/>' +
    '<circle cx="50" cy="86" r="6.5" fill="var(--g-visor)"/><circle class="g-core" cx="50" cy="86" r="3.4" fill="var(--g-eye)"/>' +
    '<g class="g-arm-l"><path d="M31 78c-9 2-11 12-8 17" fill="none" stroke="var(--g-line)" stroke-width="6.4" stroke-linecap="round"/><path d="M31 78c-9 2-11 12-8 17" fill="none" stroke="var(--g-body1)" stroke-width="4" stroke-linecap="round"/><circle cx="23" cy="96" r="4" fill="var(--g-trim)"/></g>' +
    '<g class="g-arm-r"><path d="M69 78h19" fill="none" stroke="var(--g-line)" stroke-width="6.4" stroke-linecap="round"/><path d="M69 78h19" fill="none" stroke="var(--g-body1)" stroke-width="4" stroke-linecap="round"/><circle cx="90" cy="78" r="4.6" fill="var(--g-trim)"/><path d="M93 78l6-1.5M93 78l6 1.5" stroke="var(--g-trim)" stroke-width="2" stroke-linecap="round"/></g>' +
    '<rect x="12" y="15" width="76" height="56" rx="26" fill="url(#gg-body)" stroke="var(--g-line)" stroke-width="1.8"/>' +
    '<rect x="20" y="24" width="60" height="38" rx="18" fill="var(--g-visor)"/>' +
    '<ellipse cx="33" cy="30" rx="9" ry="3.2" fill="#fff" opacity=".16"/>' +
    '<g class="g-eyes"><ellipse class="g-eye" cx="38" cy="43" rx="5.2" ry="6.4" fill="var(--g-eye)"/><ellipse class="g-eye" cx="62" cy="43" rx="5.2" ry="6.4" fill="var(--g-eye)"/></g>' +
    '<path d="M44 54q6 4.4 12 0" fill="none" stroke="var(--g-eye)" stroke-width="2.2" stroke-linecap="round"/>' +
    '<circle cx="19" cy="45" r="3" fill="var(--g-trim)"/><circle cx="81" cy="45" r="3" fill="var(--g-trim)"/></svg>';

  var el = null, bub = null, bot = null, armR = null, curId = '', spot = null, timer = 0, bubT = 0, started = false, lastRect = null, flip = false, flyT = 0;

  function build() {
    el = document.createElement('div'); el.id = 'guide'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="g-bub" role="presentation"><span class="g-txt"></span></div><div class="g-bot" title="Robocik-przewodnik">' + SVG + '</div>';
    document.body.appendChild(el); bub = el.querySelector('.g-bub'); bot = el.querySelector('.g-bot'); armR = el.querySelector('.g-arm-r');
    bot.addEventListener('click', function () { if (G.gesture) G.gesture('hop'); say(curId || 'start', true); bot.classList.add('hop'); setTimeout(function () { bot.classList.remove('hop'); }, 700); });
    var s = document.createElement('style');
    s.textContent = '#guide{position:fixed;left:0;top:0;z-index:62;width:0;height:0;pointer-events:none;will-change:transform;transition:transform 1.1s cubic-bezier(.45,.05,.2,1);}' +
      '#guide .g-bot{position:absolute;left:0;top:0;width:var(--g-w,64px);height:calc(var(--g-w,64px)*1.24);pointer-events:auto;cursor:pointer;animation:g-bob 3.2s ease-in-out infinite;filter:drop-shadow(0 8px 10px rgba(0,0,0,.35));transition:transform .6s cubic-bezier(.3,.7,.2,1);}' +
      '#guide.flip .g-bot{transform:scaleX(-1);}' +
      '#guide .g-bot.hop{animation:g-hop .7s ease-out;}' +
      '#guide .g-arm-r{transform-origin:69px 78px;transition:transform .8s cubic-bezier(.3,.7,.2,1);}' +
      '#guide .g-arm-l{transform-origin:31px 78px;animation:g-wag 3.2s ease-in-out infinite;}' +
      '#guide .g-flame{animation:g-fl .5s ease-in-out infinite alternate;transform-origin:50px 112px;}' +
      '#guide .g-tip,#guide .g-core{animation:g-pulse 1.8s ease-in-out infinite;}' +
      '#guide .g-eyes{transform-origin:50px 43px;animation:g-blink 5s infinite;}' +
      '#guide .g-bub{position:absolute;max-width:var(--g-bw,230px);padding:10px 14px;border-radius:16px;font:600 .82rem/1.35 var(--g-font);color:var(--g-ink);background:var(--g-bubbg);border:1px solid var(--g-bubline);box-shadow:var(--g-bubsh);opacity:0;transform:scale(.86);transform-origin:var(--g-org,50% 100%);transition:opacity .35s,transform .45s cubic-bezier(.3,1.4,.4,1);pointer-events:none;width:max-content;}' +
      '#guide .g-bub.on{opacity:1;transform:scale(1);}' +
      '@keyframes g-bob{0%,100%{translate:0 0}50%{translate:0 -7px}}@keyframes g-hop{0%{translate:0 0}35%{translate:0 -18px}70%{translate:0 2px}100%{translate:0 0}}' +
      '@keyframes g-wag{0%,100%{rotate:0deg}50%{rotate:9deg}}@keyframes g-fl{from{transform:scale(.85,.7);opacity:.7}to{transform:scale(1.15,1.2);opacity:1}}' +
      '@keyframes g-pulse{50%{opacity:.45}}@keyframes g-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}' +
      /* tryb ciemny: biały korpus z cyjanowymi liniami (jak Agent), neonowy dymek w stylu terminala */
      ':root{--g-body1:#f3f7ff;--g-body2:#b9c7dc;--g-line:#1b2a3a;--g-trim:#19f0ff;--g-visor:#06121a;--g-eye:#19f0ff;--g-glow:#19f0ff;--g-ink:#c9fbff;--g-bubbg:rgba(2,16,22,.92);--g-bubline:rgba(25,240,255,.65);--g-bubsh:0 0 22px rgba(25,240,255,.35);--g-font:ui-monospace,Consolas,monospace;}' +
      /* tryb jasny: kremowa ceramika, złoto i koral, turkusowy wizjer, dymek jak karteczka z zatoki */
      ':root[data-motyw="jasny"]{--g-body1:#fff6ea;--g-body2:#f2d6b8;--g-line:#8a5a3a;--g-trim:#d97a4b;--g-visor:#1d6670;--g-eye:#ffe2a8;--g-glow:#ffb86b;--g-ink:#2a1d26;--g-bubbg:linear-gradient(160deg,rgba(255,248,238,.97),rgba(255,234,214,.95));--g-bubline:rgba(201,122,43,.55);--g-bubsh:0 12px 30px rgba(60,20,40,.28);--g-font:"Source Sans 3","Segoe UI",system-ui,sans-serif;}' +
      ':root[data-motyw="jasny"] #guide .g-bub{font-family:"Cormorant Garamond",Georgia,serif;font-style:italic;font-weight:700;font-size:1.08rem;line-height:1.25;}' +
      '@media (max-width:700px){#guide{--g-w:46px;--g-bw:176px;}#guide .g-bub{font-size:.74rem;padding:8px 11px;}:root[data-motyw="jasny"] #guide .g-bub{font-size:.95rem;}}' +
      '#guide.g3d .g-bot{--g-w:96px;height:calc(var(--g-w)*2.05);animation:none;filter:drop-shadow(0 10px 14px rgba(20,10,30,.35));}#guide.g3d .g-bot>svg{display:none}#guide .g-gl{width:100%;height:100%;display:block}' +
      ':root[data-motyw="ciemny"] #guide.g3d .g-bot{filter:drop-shadow(0 0 14px rgba(25,240,255,.35)) drop-shadow(0 10px 14px rgba(0,0,0,.5));}' +
      '@media (max-width:700px){#guide.g3d .g-bot{--g-w:60px;}}' +
      '@media print{#guide{display:none}}';
    document.head.appendChild(s);
  }

  /* ---------- przewodnik 3D: biały robot (ten sam model GLB co asystent, assets/asystent-*.js), ładowany leniwie ----------
     Własne małe płótno WebGL w miejscu rysunku SVG (SVG zostaje jako zapas: brak WebGL, błąd modelu).
     Poziomy z config.js: niski i telefon → lżejszy model (-tel), mniejsza rozdzielczość i 30 kl./s; wyższe → pełny model, 60 kl./s.
     Światło: jasny tryb ciepły zachód (złoto i róż), ciemny chłodny błękit z cyjanową poświatą. */
  var R3 = null;
  function init3D() {
    var cfg = window.PS_CFG || {}, lite = !!cfg.small || cfg.tier === 'niski' || cfg.tier === 'sredni', waited = 0, asked = false;
    (function wait() {
      if (window.Nano && Nano.GLTFLoader && window.__ASYSTENT) return make();
      waited += 250;
      if (waited > 2500 && !window.__ASYSTENT && !asked) { asked = true; var s = document.createElement('script'); s.src = lite ? 'assets/asystent-tel.js' : 'assets/asystent-pc.js'; s.async = true; document.head.appendChild(s); }
      if (waited < 30000) setTimeout(wait, 250);
    })();
    function make() {
      try {
        var N = window.Nano, T = N.THREE, cv = document.createElement('canvas'); cv.className = 'g-gl';
        var ren = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: !lite, powerPreference: 'low-power', premultipliedAlpha: true });
        ren.setClearColor(0x000000, 0); ren.outputColorSpace = T.SRGBColorSpace; ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.05;
        var sc = new T.Scene(), cam = new T.PerspectiveCamera(24, 0.5, 0.1, 20); cam.position.set(0, 0.56, 2.75); cam.lookAt(0, 0.5, 0);
        var hemi = new T.HemisphereLight(0xffffff, 0x333333, 1.2), key = new T.DirectionalLight(0xffffff, 2.4), rim = new T.DirectionalLight(0xffffff, 2.2), fill = new T.PointLight(0xffffff, 0.8, 6);
        key.position.set(-1.4, 2.2, 2.4); rim.position.set(1.6, 1.4, -2.2); fill.position.set(0.9, 0.4, 1.6); sc.add(hemi, key, rim, fill);
        var glow = { value: new T.Color(0x19f0ff) }, gi = { value: 1 };
        new N.GLTFLoader().setMeshoptDecoder(N.MeshoptDecoder).parse(b64(window.__ASYSTENT), '', function (g) {
          var model = g.scene, holder = new T.Group(), rig = new T.Group(), bones = {}, rest = {};
          model.traverse(function (o) {
            if (o.isBone) { bones[o.name.toLowerCase()] = o; rest[o.name.toLowerCase()] = o.quaternion.clone(); }
            if (!o.isMesh) return; o.frustumCulled = false;
            var m = new T.MeshPhysicalMaterial({ map: o.material.map, metalness: 0.12, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 });
            m.onBeforeCompile = function (sh) { // jasne części jak lakierowana ceramika, turkusowe linie świecą (kolor zależny od trybu)
              sh.uniforms.uGlow = glow; sh.uniforms.uGi = gi;
              sh.fragmentShader = 'uniform vec3 uGlow; uniform float uGi; float aG;\n' + sh.fragmentShader
                .replace('#include <map_fragment>', '#include <map_fragment>\n vec3 cT = diffuseColor.rgb; aG = smoothstep(0.06, 0.2, (cT.g + cT.b) * 0.5 - cT.r);')
                .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uGlow * aG * uGi;');
            };
            o.material = m;
          });
          var bb = new T.Box3().setFromObject(model), h = bb.max.y - bb.min.y; model.position.y -= bb.min.y; model.position.x -= (bb.max.x + bb.min.x) / 2; model.position.z -= (bb.max.z + bb.min.z) / 2;
          rig.scale.setScalar(1 / h); rig.add(model); holder.add(rig); sc.add(holder);
          var bot0 = el.querySelector('.g-bot'); bot0.appendChild(cv); el.classList.add('g3d');
          R3 = { T: T, ren: ren, sc: sc, cam: cam, holder: holder, rig: rig, bones: bones, rest: rest, hemi: hemi, key: key, rim: rim, fill: fill, glow: glow, gi: gi, lite: lite,
            q: new T.Quaternion(), e: new T.Euler(), cur: { ra: 0.1, la: -0.1, rf: 0, yaw: 0, hop: 0 }, gest: 'macha', gestT: 0, last: 0, mode: '' };
          size3D(); requestAnimationFrame(loop3D);
        }, function () {});
      } catch (err) { R3 = null; }
    }
  }
  function b64(s) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
  function size3D() {
    if (!R3) return; var b = el.querySelector('.g-bot'), w = b.offsetWidth || 70, h = b.offsetHeight || 150, dpr = Math.min(window.devicePixelRatio || 1, R3.lite ? 1.5 : 2);
    R3.ren.setPixelRatio(dpr); R3.ren.setSize(w, h, false); R3.cam.aspect = w / h; R3.cam.updateProjectionMatrix();
  }
  function moodLights() { // ciepły zachód (jasny) / chłodny błękit z neonem (ciemny)
    var m = active(); if (R3.mode === m) return; R3.mode = m;
    if (m === 'jasny') { R3.hemi.color.set(0xffe2bd); R3.hemi.groundColor.set(0x6a3a4a); R3.hemi.intensity = 1.6; R3.key.color.set(0xffc58a); R3.key.intensity = 3.2; R3.rim.color.set(0xff7f8f); R3.rim.intensity = 2.6; R3.fill.color.set(0x7fe0d8); R3.fill.intensity = 0.7; R3.glow.value.set(0x5fe3d2); R3.gi.value = 0.9; R3.ren.toneMappingExposure = 1.2; }
    else { R3.hemi.color.set(0xa9cfff); R3.hemi.groundColor.set(0x0a1424); R3.hemi.intensity = 1.0; R3.key.color.set(0xcfe6ff); R3.key.intensity = 2.2; R3.rim.color.set(0x19f0ff); R3.rim.intensity = 3.2; R3.fill.color.set(0x4f7dff); R3.fill.intensity = 0.9; R3.glow.value.set(0x19f0ff); R3.gi.value = 1.7; R3.ren.toneMappingExposure = 1.0; }
  }
  function bone3(n, x, y, z) { var b = R3.bones[n], r = R3.rest[n]; if (!b || !r) return; R3.e.set(x, y, z); R3.q.setFromEuler(R3.e); b.quaternion.copy(r).multiply(R3.q); }
  G.gesture = function (g) { if (R3) { R3.gest = g; R3.gestT = 0; } };
  function loop3D(now) {
    if (!R3) return; requestAnimationFrame(loop3D);
    if (document.hidden || !G.on || (R3.lite && now - R3.last < 32)) return; // telefon i słabsze poziomy: ~30 kl./s
    var dt = Math.min(0.05, (now - (R3.last || now)) / 1000); R3.last = now; R3.gestT += dt; moodLights();
    var c = R3.cur, g = R3.gest, t = now / 1000, k = Math.min(1, dt * 6), wave = Math.sin(t * 9), ra = 0.12, la = -0.12, rf = 0;
    if (g === 'macha') { ra = 1.45; rf = 0.35 + wave * 0.3; } else if (g === 'wskazuje') { ra = 0.75 + (G.pointUp || 0) * 0.5; rf = 0.3; } else if (g === 'hop') { ra = 0.9; la = -0.9; }
    if (R3.gestT > (g === 'wskazuje' ? 4.5 : 2.8) && g !== 'idle') R3.gest = 'idle';
    c.ra += (ra - c.ra) * k; c.la += (la - c.la) * k; c.rf += (rf - c.rf) * k; c.hop += ((g === 'hop' && R3.gestT < 0.5 ? 0.08 : 0) - c.hop) * Math.min(1, dt * 10);
    bone3('rightarm', c.ra, 0, 0); bone3('leftarm', c.la + Math.sin(t * 1.6) * 0.05, 0, 0); bone3('rightforearm', 0, 0, c.rf); bone3('leftforearm', 0, 0, 0);
    var yawT = -0.35 + Math.sin(t * 0.5) * 0.08; // ciało zwrócone w stronę pokazywanego bloku (lustro poniżej wybiera stronę) c.yaw += (yawT - c.yaw) * Math.min(1, dt * 3);
    bone3('neck', 0, Math.sin(t * 0.7) * 0.1, 0); bone3('head', 0.05 + Math.sin(t * 1.1) * 0.03, Math.sin(t * 0.45) * 0.15, 0);
    R3.holder.scale.x = flip ? 1 : -1; R3.rig.rotation.y = c.yaw; // prawa ręka modelu zawsze po stronie bloku
    R3.holder.position.y = Math.sin(t * 1.9) * 0.018 + c.hop; R3.holder.rotation.z = Math.sin(t * 0.9) * 0.025; // unoszenie się w powietrzu
    R3.ren.render(R3.sc, R3.cam);
  }

  /* ---------- strefy zakazane (bloki tekstu, przyciski, menu, obrazki pomocników, sterowanie, napisy) ---------- */
  var AVOID_L = '.j-panel, .j-card, .j-rail ol, .j-mark, #ctl, #capt.on, .j-btn', AVOID_D = '.top .nav, #ctl, h1, h2, h3, main p, .chips li, .btn, .badge, .timeline li, .timeline, .panel, .card, .hero-text, .helper, .hero-art, #capt.on, .term';
  function active() { return root.dataset.motyw === 'jasny' ? 'jasny' : 'ciemny'; }
  function rects() {
    var out = [], q = document.querySelectorAll(active() === 'jasny' ? AVOID_L : AVOID_D), i, r, W = innerWidth, H = innerHeight;
    for (i = 0; i < q.length; i++) { r = q[i].getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < -20 || r.top > H + 20 || r.right < -20 || r.left > W + 20) continue; out.push({ l: r.left, t: r.top, r: r.right, b: r.bottom }); }
    var ag = active() === 'ciemny' && window.Agent && Agent.screen; if (ag && ag.alpha > 0.1) out.push({ l: ag.x - ag.h * 0.3, t: ag.y - ag.h / 2, r: ag.x + ag.h * 0.3, b: ag.y + ag.h / 2 });
    return out;
  }
  function hit(a, z, pad) { return a.l < z.r + pad && a.r > z.l - pad && a.t < z.b + pad && a.b > z.t - pad; }
  function hitAny(a, zs, pad) { for (var i = 0; i < zs.length; i++) if (hit(a, zs[i], pad)) return true; return false; }

  /* ---------- sekcja pod środkiem ekranu i blok, który przewodnik ma „pokazać” ---------- */
  function sections() { var out = [], q = document.querySelectorAll('[data-narr]'), i; for (i = 0; i < q.length; i++) if (q[i].offsetParent !== null || getComputedStyle(q[i]).position === 'fixed') out.push(q[i]); return out; }
  function current() {
    var ss = sections(), mid = innerHeight * 0.5, best = null, bd = 1e9, i, r, d;
    for (i = 0; i < ss.length; i++) { r = ss[i].getBoundingClientRect(); if (r.height < 2) continue; d = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid)); if (d < bd) { bd = d; best = ss[i]; } }
    return best;
  }
  function targetRect(sec) { // główny blok sekcji w kadrze: panel (jasny) albo nagłówek + treść (ciemny)
    var q = sec.querySelectorAll(active() === 'jasny' ? '.j-panel, .j-card' : '.panel, .card, .timeline, .chips, .hero-text, h2'), i, r, u = null;
    for (i = 0; i < q.length; i++) { r = q[i].getBoundingClientRect(); if (r.width < 2 || r.bottom < 0 || r.top > innerHeight) continue; if (!u) u = { l: r.left, t: r.top, r: r.right, b: r.bottom }; else { u.l = Math.min(u.l, r.left); u.t = Math.min(u.t, r.top); u.r = Math.max(u.r, r.right); u.b = Math.max(u.b, r.bottom); } }
    if (!u) { r = sec.getBoundingClientRect(); u = { l: r.left, t: Math.max(0, r.top), r: r.right, b: Math.min(innerHeight, r.bottom) }; }
    return u;
  }

  /* ---------- wybór miejsca: robot + dymek poza strefami zakazanymi, jak najbliżej pokazywanego bloku ---------- */
  function boxSize() { return { w: bot.offsetWidth || 64, h: bot.offsetHeight || 80 }; }
  function bubSize(txt) { var t = bub.querySelector('.g-txt'); if (t.textContent !== txt) t.textContent = txt; return { w: bub.offsetWidth || 200, h: bub.offsetHeight || 50 }; }
  var BUBMODES = ['up', 'side-in', 'down']; // dymek: nad robotem, z boku (w stronę środka ekranu), pod nim
  function layout(spot, rb, bs, txt) { // geometria dymka względem robota dla wybranego trybu
    var gap = 8, cx = spot.x + rb.w / 2, left = cx < innerWidth / 2, m = spot.mode, bx, by;
    if (m === 'up') { bx = Math.max(8 - spot.x, Math.min(innerWidth - 8 - bs.w - spot.x, rb.w / 2 - bs.w / 2)); by = -bs.h - gap; }
    else if (m === 'down') { bx = Math.max(8 - spot.x, Math.min(innerWidth - 8 - bs.w - spot.x, rb.w / 2 - bs.w / 2)); by = rb.h + gap; }
    else { bx = left ? rb.w + gap : -bs.w - gap; by = rb.h / 2 - bs.h / 2; }
    return { bx: bx, by: by };
  }
  function pickSpot(sec, txt) {
    var zs = rects(), T = targetRect(sec), rb = boxSize(), bs = txt ? bubSize(txt) : { w: 0, h: 0 }, W = innerWidth, H = innerHeight, step = 28, x, y, best = null, bestRobotOnly = null, i, mode;
    var tcx = (T.l + T.r) / 2, tcy = (T.t + T.b) / 2, pad = 10;
    for (y = 74; y <= H - rb.h - 10; y += step) for (x = 10; x <= W - rb.w - 10; x += step) {
      var rr = { l: x, t: y, r: x + rb.w, b: y + rb.h };
      if (hitAny(rr, zs, pad + 6)) continue;
      var dx = x + rb.w / 2 - tcx, dy = y + rb.h / 2 - tcy, dist = Math.hypot(dx, dy) + (current_spot_bias(x, y)), ok = false;
      if (txt) for (i = 0; i < BUBMODES.length; i++) {
        mode = BUBMODES[i]; var sp = { x: x, y: y, mode: mode }, lo = layout(sp, rb, bs), br = { l: x + lo.bx, t: y + lo.by, r: x + lo.bx + bs.w, b: y + lo.by + bs.h };
        if (br.l < 6 || br.r > W - 6 || br.t < 70 || br.b > H - 6 || hitAny(br, zs, 14)) continue;
        if (!best || dist + i * 14 < best.d) best = { x: x, y: y, mode: mode, d: dist + i * 14, bx: lo.bx, by: lo.by }; ok = true; break;
      }
      if (!ok && (!bestRobotOnly || dist < bestRobotOnly.d)) bestRobotOnly = { x: x, y: y, mode: 'none', d: dist };
    }
    return { spot: best || bestRobotOnly, T: T, rb: rb };
  }
  function current_spot_bias(x, y) { return spot ? Math.hypot(x - spot.x, y - spot.y) * 0.08 : 0; } // lekka preferencja małych przeskoków

  function place(res, instant) {
    var sp = res.spot, T = res.T, rb = res.rb; if (!sp) return;
    spot = sp; var cxr = sp.x + rb.w / 2, cyr = sp.y + rb.h * 0.62, tx = (T.l + T.r) / 2, ty = (T.t + T.b) / 2;
    // jeśli blok jest po lewej – odwróć robota i wskazuj lewą ręką (lustro), kąt ręki w stronę środka bloku
    flip = tx < cxr; el.classList.toggle('flip', flip);
    var dx = Math.abs(tx - cxr), dy = ty - cyr, ang = Math.max(-62, Math.min(62, Math.atan2(dy, Math.max(dx, 40)) * 180 / Math.PI));
    armR.style.transform = 'rotate(' + ang.toFixed(1) + 'deg)'; G.pointUp = -ang / 62; // 3D: ręka wyżej, gdy blok jest wyżej
    if (instant) { el.style.transition = 'none'; }
    el.style.transform = 'translate3d(' + Math.round(sp.x) + 'px,' + Math.round(sp.y) + 'px,0)';
    if (instant) { void el.offsetWidth; el.style.transition = ''; }
    // dymek: pozycja względem robota (bez odbicia – dymek jest poza .g-bot, więc tekst nie jest lustrzany)
    if (sp.mode === 'none') bub.classList.remove('on'); else { bub.style.left = sp.bx + 'px'; bub.style.top = sp.by + 'px'; bub.style.setProperty('--g-org', sp.mode === 'up' ? '50% 100%' : sp.mode === 'down' ? '50% 0' : (sp.bx > 0 ? '0 50%' : '100% 50%')); }
  }

  function say(id, force) {
    var sec = current(), line = (LINES[active()] || LINES.ciemny)[id]; if (!sec || !line) return;
    var res = pickSpot(sec, line); place(res, false); G.line = line; G.spot = res.spot; if (G.gesture && !force) G.gesture(id === 'start' ? 'macha' : 'wskazuje'); /* 3D: wita machaniem, potem wskazuje sekcję */
    clearTimeout(bubT); bub.classList.remove('on'); // dymek pojawia się dopiero po dolocie robota
    if (res.spot && res.spot.mode !== 'none') { var t = bub.querySelector('.g-txt'), sp = res.spot; t.textContent = line; bubT = setTimeout(function () { if (spot !== sp) return; bub.classList.add('on'); bubT = setTimeout(function () { bub.classList.remove('on'); }, 3200 + line.length * 70); }, 1000); }
  }

  /* ---------- pętla: zmiana sekcji → podlot i kwestia; w trakcie przewijania sprawdza, czy robot nie wjechał pod tekst ---------- */
  var lastSec = '', settleT = 0, lastScroll = 0;
  addEventListener('scroll', function () { lastScroll = performance.now(); }, { passive: true });
  function tick() {
    if (!el || document.hidden || !G.on) return;
    var sec = current(); if (!sec) return; var id = sec.getAttribute('data-narr');
    var scrolling = performance.now() - lastScroll < 260;
    if (id !== lastSec) { if (scrolling) { clearTimeout(settleT); settleT = setTimeout(function () { lastSec = id; say(id); }, 320); lastSec = id + '?'; } else { lastSec = id; say(id); } return; }
    if (spot) { // czy bieżące miejsce (robot + dymek) nadal jest wolne?
      var rb = boxSize(), zs = rects(), rr = { l: spot.x, t: spot.y, r: spot.x + rb.w, b: spot.y + rb.h }, bad = hitAny(rr, zs, 6);
      if (!bad && spot.mode !== 'none' && bub.classList.contains('on')) { var bs = { w: bub.offsetWidth, h: bub.offsetHeight }, br = { l: spot.x + spot.bx, t: spot.y + spot.by, r: spot.x + spot.bx + bs.w, b: spot.y + spot.by + bs.h }; if (hitAny(br, zs, 4) || br.t < 66 || br.b > innerHeight - 4 || br.l < 4 || br.r > innerWidth - 4) { bub.classList.remove('on'); if (!scrolling) { var rs2 = pickSpot(sec, G.line || ''); place(rs2, false); } } /* dymek nigdy nie jest ucięty przez brzeg ekranu */ }
      if (bad && !scrolling) { var res = pickSpot(sec, ''); place(res, false); }
      else if (bad && scrolling) bub.classList.remove('on');
    }
  }
  addEventListener('resize', function () { if (G.on) { clearTimeout(settleT); settleT = setTimeout(function () { var s = current(); if (s) place(pickSpot(s, ''), true); }, 200); } });
  new MutationObserver(function () { if (G.on) { lastSec = ''; } }).observe(root, { attributes: true, attributeFilter: ['data-motyw'] });

  function begin() {
    if (started) return; started = true; build(); G.on = true; init3D(); addEventListener('resize', function () { setTimeout(size3D, 120); });
    var sec = current(); if (sec) { // wlot z boku ekranu, potem pierwsza kwestia
      var rb = boxSize(); el.style.transition = 'none'; el.style.transform = 'translate3d(' + (-rb.w - 20) + 'px,' + Math.round(innerHeight * 0.55) + 'px,0)'; void el.offsetWidth; el.style.transition = '';
      setTimeout(function () { lastSec = sec.getAttribute('data-narr'); say(lastSec); }, 450);
    }
    setInterval(tick, 200);
  }
  // start po intro: klasy „intro” i „splash” znikają z <html>
  function waitIntro() {
    if (!root.classList.contains('intro') && !root.classList.contains('splash') && document.readyState !== 'loading') { setTimeout(begin, 900); return; }
    var mo = new MutationObserver(function () { if (!root.classList.contains('intro') && !root.classList.contains('splash')) { mo.disconnect(); setTimeout(begin, 1400); } });
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
  }
  window.__guide = function () { if (!el || !G.on) return null; var r = bot.getBoundingClientRect(), o = { l: r.left, t: r.top, r: r.right, b: r.bottom }; if (bub.classList.contains('on')) { var q = bub.getBoundingClientRect(); o.bub = { l: q.left, t: q.top, r: q.right, b: q.bottom }; } return o; };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', waitIntro); else waitIntro();
})();
