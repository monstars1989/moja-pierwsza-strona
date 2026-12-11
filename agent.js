/* Asystent AI: duża biała postać 3D (GLB osadzony w assets/asystent-*.js jako base64, bo fetch nie działa z file://).
   Składa się na starcie z roju świecących cząsteczek, śledzi kursor głową, gestykuluje przy sekcjach.
   Narrator: speechSynthesis (pl-PL) + napisy. Teksty w NARRACJA – pole `plik` pozwala później podmienić syntezator na nagrany mp3. */
(function () {
  'use strict';
  var A = window.Agent = { ready: false, voice: 0 };

  /* ---------- narracja: sekcja → tekst → plik ---------- */
  var NARRACJA = [
    { id: 'start',    tekst: 'Cześć! Jestem asystentem AI. Złożyłem się z cząsteczek, żeby oprowadzić cię po tej stronie. Przewijaj, a ja powiem, co tu znajdziesz.', plik: 'assets/glos/01-start.mp3' },
    { id: 'o-mnie',   tekst: 'Patryk to praktyk z budowy, który uczy się programować. Zna pracę od strony ekipy i klienta, a dziś łączy to doświadczenie z AI.', plik: 'assets/glos/02-o-mnie.mp3' },
    { id: 'zajecia',  tekst: 'Zajmuje się trzema rzeczami: budowlanką i wykończeniami, narzędziami z AI oraz weryfikacją i bezpieczeństwem. Gdy czegoś nie wiadomo, mam powiedzieć nie wiem, a nie zgadywać.', plik: 'assets/glos/03-zajecia.mp3' },
    { id: 'sciezka',  tekst: 'Jego droga zaczęła się od reklamy wizualnej i eventów, potem przyszły wykończenia pod klucz, a teraz jest AI w służbie firm remontowych.', plik: 'assets/glos/04-sciezka.mp3' },
    { id: 'nauka',    tekst: 'Uczy się w kursie AI Master Mentoring: pracy z Claude, Gita i GitHuba, bezpiecznej pracy z AI, terminala, czytania kodu, testów i tego, jak działa internet.', plik: 'assets/glos/05-nauka.mp3' },
    { id: 'projekty', tekst: 'Jest na początku drogi, więc pokazuje tylko to, co naprawdę istnieje. Jedno narzędzie jest w budowie, a ta strona jest gotowa.', plik: 'assets/glos/06-projekty.mp3' },
    { id: 'kontakt',  tekst: 'To już prawie koniec. Zajrzyj na jego GitHub, tam są repozytoria i aktualne postępy. Dziękuję za wizytę!', plik: 'assets/glos/07-kontakt.mp3' }
  ];
  var GESTY = { start: 'macha', 'o-mnie': 'prezentuje', zajecia: 'wskazuje', sciezka: 'prezentuje', nauka: 'wskazuje', projekty: 'prezentuje', kontakt: 'macha' };
  var cap = document.getElementById('capt'), capTxt = cap && cap.querySelector('.txt');
  var spoken = {}, speaking = false, curItem = null, capTimer = 0, voicePl = null, fakeT = 0, audioEl = null, soundOn = false;

  function pickVoice() {
    if (!window.speechSynthesis) return;
    var vs = speechSynthesis.getVoices() || [];
    voicePl = null;
    for (var i = 0; i < vs.length; i++) if (/^pl/i.test(vs[i].lang)) { voicePl = vs[i]; break; }
  }
  if (window.speechSynthesis) { pickVoice(); speechSynthesis.addEventListener && speechSynthesis.addEventListener('voiceschanged', pickVoice); }

  function showCaption(t) { if (!cap) return; capTxt.textContent = t; cap.classList.add('on'); clearTimeout(capTimer); }
  function hideCaptionLater(ms) { clearTimeout(capTimer); capTimer = setTimeout(function () { cap && cap.classList.remove('on'); }, ms || 3500); }
  function stopSpeech() {
    speaking = false; A.voice = 0; clearTimeout(fakeT);
    if (window.speechSynthesis) speechSynthesis.cancel();
    if (audioEl) { try { audioEl.pause(); } catch (e) {} audioEl = null; }
  }
  function done(item) { if (curItem !== item) return; speaking = false; A.voice = 0; hideCaptionLater(3500); }
  function say(item) {
    if (!soundOn || !item) return;
    stopSpeech(); curItem = item; spoken[item.id] = true; showCaption(item.tekst);
    A.gesture(GESTY[item.id] || 'macha');
    speaking = true;
    if (item.plik) { // nagranie (po podmianie): <audio> działa też z file://
      audioEl = new Audio(item.plik); audioEl.onended = function () { done(item); }; audioEl.onerror = function () { fallback(item); };
      audioEl.play().catch(function () { fallback(item); }); return;
    }
    if (window.speechSynthesis && voicePl) {
      var u = new SpeechSynthesisUtterance(item.tekst); u.lang = 'pl-PL'; u.voice = voicePl; u.rate = 1.0; u.pitch = 1.0;
      u.onend = function () { done(item); }; u.onerror = function () { done(item); };
      u.onboundary = function () { A.voice = 1; };
      try { speechSynthesis.speak(u); return; } catch (e) {}
    }
    fallback(item);
  }
  function fallback(item) { // brak głosu pl-PL: same napisy w tempie czytania
    speaking = true; clearTimeout(fakeT); fakeT = setTimeout(function () { done(item); }, Math.max(2500, item.tekst.length * 62));
  }
  A.say = say; A.NARRACJA = NARRACJA;

  /* ---------- sekcje → narracja ---------- */
  var secEls = [];
  function observe() {
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (ws) {
      ws.forEach(function (w) {
        if (!w.isIntersecting) return;
        var id = w.target.id === 'start' ? 'start' : w.target.id;
        if (A.onSection) A.onSection(id);
        var it = NARRACJA.filter(function (n) { return n.id === id; })[0];
        if (it && soundOn && !spoken[id]) say(it);
      });
    }, { threshold: 0.45 });
    NARRACJA.forEach(function (n) { var e = document.getElementById(n.id); if (e) { secEls.push(e); io.observe(e); } });
  }
  observe();
  document.addEventListener('snd:change', function (e) {
    soundOn = !!e.detail;
    if (!soundOn) { stopSpeech(); if (cap) cap.classList.remove('on'); return; }
    // po włączeniu: od razu powitanie (albo aktualna sekcja)
    var cur = 'start', mid = innerHeight * 0.45;
    secEls.forEach(function (s) { var r = s.getBoundingClientRect(); if (r.top <= mid && r.bottom >= mid) cur = s.id; });
    spoken = {}; say(NARRACJA.filter(function (n) { return n.id === cur; })[0] || NARRACJA[0]);
  });

  /* ---------- model 3D ---------- */
  var G = null, T = null, N = null, S = null, ctx = null;
  var holder, rig, model, skinned, bones = {}, rest = {}, U = { uTime: { value: 0 }, uVoice: { value: 0 }, uHeadY: { value: 1.42 } };
  var mats = [], plane, pts, pPos, pTarget, pStart, pDelay, NP = 0, t0 = -1, started = false, built = false;
  var cur = { x: 0, y: 0, h: 300, tx: 0, ty: 0, th: 300, gy: 0, gp: 0 };
  var gest = 'idle', gestT = 0, RAW_H = 1.7;
  var pose = { RA: 0, LA: 0, RF: 0, LF: 0 }, poseT = { RA: 0, LA: 0, RF: 0, LF: 0 };

  A.init = function (c) {
    ctx = c; G = c.GL; if (!G || !G.N.GLTFLoader) return;
    N = G.N; T = G.T; S = c.small;
    var s = document.createElement('script'); s.src = S ? 'assets/asystent-tel.js' : 'assets/asystent-pc.js';
    s.onload = build; s.onerror = function () {}; document.head.appendChild(s);
  };
  function b64ToBuf(b) { var bin = atob(b), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }

  function build() {
    try {
      var loader = new N.GLTFLoader().setMeshoptDecoder(N.MeshoptDecoder);
      loader.parse(b64ToBuf(window.__ASYSTENT), '', function (g) { try { setup(g); } catch (e) { if (window.console) console.warn('Asystent 3D niedostępny', e); } }, function () {});
    } catch (e) { if (window.console) console.warn('Asystent 3D niedostępny', e); }
  }
  function setup(gltf) {
    model = gltf.scene; holder = new T.Group(); rig = new T.Group(); holder.add(rig); rig.add(model);
    G.ren.localClippingEnabled = true;
    plane = new T.Plane(new T.Vector3(0, -1, 0), 0);
    model.traverse(function (o) {
      if (o.isBone) { bones[o.name.toLowerCase()] = o; rest[o.name.toLowerCase()] = o.quaternion.clone(); }
      if (!o.isMesh) return;
      skinned = o; o.frustumCulled = false;
      var m = new T.MeshPhysicalMaterial({ map: o.material.map, metalness: 0.1, roughness: 0.25, clearcoat: 0.9, clearcoatRoughness: 0.18, envMapIntensity: 1.1, clippingPlanes: [plane], transparent: false });
      m.onBeforeCompile = function (sh) {
        sh.uniforms.uTime = U.uTime; sh.uniforms.uVoice = U.uVoice; sh.uniforms.uHeadY = U.uHeadY;
        sh.vertexShader = 'varying vec3 vLoc;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vLoc = transformed;');
        sh.fragmentShader = 'uniform float uTime; uniform float uVoice; uniform float uHeadY; varying vec3 vLoc; float aC; float aG;\n' + sh.fragmentShader
          .replace('#include <map_fragment>', '#include <map_fragment>\n vec3 cT = diffuseColor.rgb; float lum = dot(cT, vec3(0.299, 0.587, 0.114)); aC = smoothstep(0.32, 0.55, lum); aG = smoothstep(0.06, 0.2, (cT.g + cT.b) * 0.5 - cT.r) * smoothstep(0.18, 0.35, cT.b);')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.62, 0.25, aC);')
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(0.35, 0.1, aC);')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float flow = 0.6 + 0.4 * sin(vLoc.y * 14.0 - uTime * 4.5); float vo = vLoc.y > uHeadY ? (1.0 + uVoice * 3.0) : 1.0;\n totalEmissiveRadiance += vec3(0.37, 0.92, 0.83) * aG * 2.4 * (0.8 + 0.2 * sin(uTime * 5.0)) * flow * vo;');
      };
      o.material = m; mats.push(m);
    });
    var bb = new T.Box3().setFromObject(model); RAW_H = bb.max.y - bb.min.y;
    model.position.y -= bb.min.y;
    rig.scale.setScalar(1 / RAW_H); // wysokość postaci = 1 jednostka; holder.scale = piksele
    // cząsteczki: losowe wierzchołki siatki jako cele
    var pos = skinned.geometry.attributes.position, cnt = pos.count;
    NP = S ? 1100 : 2800; pTarget = new Float32Array(NP * 3); pStart = new Float32Array(NP * 3); pPos = new Float32Array(NP * 3); pDelay = new Float32Array(NP);
    var v = new T.Vector3();
    for (var i = 0; i < NP; i++) {
      v.fromBufferAttribute(pos, (Math.random() * cnt) | 0); v.y -= bb.min.y;
      pTarget[i * 3] = v.x; pTarget[i * 3 + 1] = v.y; pTarget[i * 3 + 2] = v.z;
      var a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), r = RAW_H * (0.7 + Math.random() * 1.6);
      pStart[i * 3] = Math.sin(b) * Math.cos(a) * r; pStart[i * 3 + 1] = RAW_H * 0.5 + Math.cos(b) * r * 0.9; pStart[i * 3 + 2] = Math.sin(b) * Math.sin(a) * r;
      pDelay[i] = (v.y / RAW_H) * 2.6 + Math.random() * 0.5;
    }
    var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pPos, 3));
    var dot = (function () { var c = document.createElement('canvas'); c.width = c.height = 32; var x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.4, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32); return new T.CanvasTexture(c); })();
    pts = new T.Points(geo, new T.PointsMaterial({ color: 0x67e8f9, size: S ? 5 : 6, sizeAttenuation: false, map: dot, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    pts.frustumCulled = false; rig.add(pts);
    holder.visible = false; G.sc.add(holder); holder.position.z = -60;
    built = true; A.ready = true;
    document.documentElement.classList.add('agent-on');
    if (ctx.introDone && ctx.introDone()) A.begin();
  }

  var lastTr = null;
  function setAlpha(al) {
    var tr = al < 0.99; if (tr !== lastTr) { lastTr = tr; mats.forEach(function (m) { m.transparent = tr; m.needsUpdate = true; }); }
    mats.forEach(function (m) { m.opacity = al; });
    if (pts) pts.visible = al > 0.5;
  }
  A.begin = function () { if (!built || started) return; started = true; t0 = performance.now(); holder.visible = true; };

  /* ---------- gesty ---------- */
  A.gesture = function (g) { gest = g; gestT = 0; };
  function setPose() {
    var wave = Math.sin(gestT * 7);
    pose.RA = poseT.RA = 0.12; pose.LA = poseT.LA = -0.12; poseT.RF = 0; poseT.LF = 0;
    if (gest === 'macha') { poseT.RA = 1.75; poseT.RF = wave * 0.5; }
    else if (gest === 'wskazuje') { poseT.RA = 1.0; poseT.RF = 0.25; }
    else if (gest === 'prezentuje') { poseT.RA = 0.75; poseT.LA = -0.75; }
    if (gestT > 5.5 && gest !== 'idle') gest = 'idle';
  }
  var rq = null;
  var eu = null;
  function applyBone(name, ex, ey, ez) {
    var b = bones[name], r = rest[name]; if (!b || !r) return;
    if (!rq) { rq = new T.Quaternion(); eu = new T.Euler(); }
    eu.set(ex, ey, ez); rq.setFromEuler(eu); b.quaternion.copy(r).multiply(rq);
  }
  function smooth(o, k, dt) { return o + (k - o) * Math.min(1, dt * 6); }

  /* ---------- układ: hero (w slocie) → dok przy prawej krawędzi ---------- */
  function layout() {
    var W = ctx.W(), H = ctx.H(), slot = document.querySelector('.hero-art'), mob = W < 800;
    var rc = slot ? slot.getBoundingClientRect() : { left: W * 0.6, top: 100, width: 300, height: 500 };
    var heroH = mob ? Math.min(rc.height, 250) : Math.max(rc.height, 440), heroCX = rc.left + rc.width / 2, heroBottom = rc.top + rc.height - (mob ? 0 : 0);
    if (mob) { // telefon: tylko w hero, pod tekstem, mniejszy; jedzie razem ze stroną
      cur.tx = heroCX; cur.th = heroH; cur.ty = heroBottom; cur.k = 0; cur.aT = (rc.bottom < 0 || rc.top > H) ? 0 : 1; return;
    }
    // komputer: duży w hero (obok tekstu), potem mały półprzezroczysty dok w rogu, który znika, gdy nachodzi na tekst
    var sy = window.scrollY || 0;
    var dockH = Math.min(H * 0.3, 250), dockCX = W - dockH * 0.3 - 16, dockBottom = H - 8;
    var k = Math.min(1, Math.max(0, (sy - 40) / Math.max(200, rc.height * 0.8))); k = k * k * (3 - 2 * k);
    cur.tx = heroCX + (dockCX - heroCX) * k; cur.th = heroH + (dockH - heroH) * k; cur.ty = heroBottom + (dockBottom - heroBottom) * k; cur.k = k;
    var aT = k < 0.3 ? 1 : 0.6;
    if (k >= 0.3 && ctx.overlaps && ctx.overlaps(cur.tx - cur.th * 0.3, cur.ty - cur.th - 4, cur.tx + cur.th * 0.3, cur.ty + 4)) aT = 0;
    cur.aT = aT;
  }

  A.update = function (dt, now) {
    if (!built || !started) return;
    var dts = dt * 0.001, W = ctx.W(), H = ctx.H(), m = ctx.mouse;
    layout();
    var f = Math.min(1, dts * 5); if (cur.h === 300 && cur.x === 0) { cur.x = cur.tx; cur.y = cur.ty; cur.h = cur.th; }
    cur.x += (cur.tx - cur.x) * f; cur.y += (cur.ty - cur.y) * f; cur.h += (cur.th - cur.h) * f;
    cur.a = (cur.a == null ? 1 : cur.a) + ((cur.aT == null ? 1 : cur.aT) - (cur.a == null ? 1 : cur.a)) * Math.min(1, dts * 5);
    setAlpha(cur.a); if (cur.a < 0.02) { holder.visible = false; A.screen = null; return; } holder.visible = true;
    holder.scale.setScalar(cur.h);
    holder.position.set(cur.x - W / 2, -(cur.y - H / 2), -60);
    U.uTime.value = now * 0.001;
    A.voice += ((speaking ? 0.35 + 0.35 * Math.abs(Math.sin(now * 0.016)) + (A.voice > 0.9 ? 0.2 : 0) : 0) - A.voice) * Math.min(1, dts * 14);
    U.uVoice.value = A.voice;
    // składanie z cząsteczek
    var t = (performance.now() - t0) / 1000, tReveal = 0, dur = 1.5;
    var progress = Math.min(1, Math.max(0, (t - 0.9) / 3.4));
    var revealY = RAW_H * progress, assembled = t > 5.2;
    plane.constant = assembled ? 1e5 : holder.position.y + revealY * cur.h / RAW_H;
    plane.normal.set(0, -1, 0);
    var i, d, e, p;
    for (i = 0; i < NP; i++) {
      p = (t - pDelay[i]) / dur; p = p < 0 ? 0 : p > 1 ? 1 : p; e = 1 - Math.pow(1 - p, 3);
      var sw = (1 - e) * Math.sin(t * 2 + i) * 0.12;
      pPos[i * 3] = pStart[i * 3] + (pTarget[i * 3] - pStart[i * 3]) * e + sw;
      pPos[i * 3 + 1] = pStart[i * 3 + 1] + (pTarget[i * 3 + 1] - pStart[i * 3 + 1]) * e;
      pPos[i * 3 + 2] = pStart[i * 3 + 2] + (pTarget[i * 3 + 2] - pStart[i * 3 + 2]) * e + sw;
    }
    pts.geometry.attributes.position.needsUpdate = true;
    pts.material.opacity = t < 4.5 ? 1 : Math.max(0.28, 1 - (t - 4.5) * 0.5);
    if (assembled && !A.done) { A.done = true; if (S_snd()) S_snd().play('puls', cur.x, cur.y - cur.h * 0.5); if (ctx.onAssembled) ctx.onAssembled(cur.x, cur.y - cur.h * 0.5); }
    // aura: po złożeniu cząsteczki lekko drżą wokół ciała
    if (assembled) for (i = 0; i < NP; i += 1) { pPos[i * 3] += Math.sin(now * 0.002 + i) * 0.0012; pPos[i * 3 + 2] += Math.cos(now * 0.0023 + i * 1.7) * 0.0012; }
    // ruch: oddech, głowa śledzi kursor, gesty
    gestT += dts; setPose();
    cur.ra = smooth(cur.ra || 0.12, poseT.RA, dts); cur.la = smooth(cur.la || -0.12, poseT.LA, dts); cur.rf = smooth(cur.rf || 0, poseT.RF, dts);
    applyBone('rightarm', cur.ra, 0, 0); applyBone('leftarm', cur.la, 0, 0); applyBone('rightforearm', 0, 0, cur.rf);
    var headX = cur.x, headY = cur.y - cur.h * 0.9;
    var yaw = Math.max(-0.6, Math.min(0.6, (m.x * W - headX) / W * 1.4)), pitch = Math.max(-0.3, Math.min(0.35, (m.y * H - headY) / H * 0.5));
    cur.gy += (yaw - cur.gy) * Math.min(1, dts * 6); cur.gp += (pitch - cur.gp) * Math.min(1, dts * 6);
    applyBone('neck', 0, cur.gy * 0.4, 0); applyBone('head', cur.gp, cur.gy * 0.6, 0);
    rig.rotation.y = Math.sin(now * 0.0004) * 0.08 + cur.gy * 0.15;
    var br = Math.sin(now * 0.0018) * 0.004; rig.position.y = br;
    A.screen = { x: cur.x, y: cur.y - cur.h * 0.5, h: cur.h, alpha: cur.a };
  };
  function S_snd() { return window.Snd && window.Snd.on ? window.Snd : null; }
})();
