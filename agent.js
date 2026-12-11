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
  // kawały (głos Marek, pliki assets/glos/zart-NN.mp3); tekst = napis pod spodem; kulturalne, bez nazwisk, firm i cen
  var ZARTY = [
    'Programista idzie do sklepu. Żona mówi: kup chleb, a jak będą jajka, kup dziesięć. Wraca z dziesięcioma chlebami. Bo jajka były.',
    'Dlaczego programista myli Halloween ze Świętami? Bo trzydziestego pierwszego października to dwudziestego piątego grudnia, jeśli liczyć ósemkowo.',
    'Mój ulubiony komunikat w Gicie: poprawka. A potem: poprawka poprawki. A potem: ostateczna poprawka, naprawdę ostateczna.',
    'To działało u mnie. Najstarsza wymówka w informatyce, starsza niż sam internet.',
    'Zapytałem sztuczną inteligencję o radę w remoncie. Powiedziała: zmierz siedem razy, potnij raz. A potem dodała: nie wiem, co jest w ścianie. Taką szczerość cenię.',
    'Remont ma trzy etapy: jeszcze miesiąc, jeszcze tydzień i prawie skończone. Ten ostatni trwa najdłużej.',
    'Programista bez kawy jest jak pętla bez warunku wyjścia. Nikt nie wie, co zrobi, ale na pewno będzie to trwało długo.',
    'Majster mówi: zrobione na oko, równo jak stół. Poziomica milczy z szacunku.',
    'Dlaczego agent AI poszedł do terapeuty? Bo za dużo halucynował. Potem nauczył się mówić: nie wiem. I od razu mu lepiej.',
    'W informatyce są dwa trudne problemy: nazywanie rzeczy, unieważnianie pamięci podręcznej i błędy o jeden.',
    'Klient dzwoni do ekipy: potrzebuję tego na wczoraj. Majster na to: spokojnie, wczoraj akurat mieliśmy wolny termin.',
    'Majster ogłasza: jeszcze tylko fugi i kończymy. A po przerwie śniadaniowej okazuje się, że jeszcze tylko listwy, parapety i jedna drobna poprawka.'
  ];
  var JOKES = ZARTY.map(function (t, i) { return { id: 'zart-' + (i + 1), tekst: t, plik: 'assets/glos/zart-' + (i < 9 ? '0' : '') + (i + 1) + '.mp3', zart: true }; });
  var lastJoke = -1, jokeT = 40 + Math.random() * 20, lastScrollT = 0;
  addEventListener('scroll', function () { lastScrollT = performance.now(); }, { passive: true });
  A.joke = function (idx) {
    if (!soundOn || speaking) return false; // kawał nigdy nie przerywa narracji ani innego kawału
    var i = idx != null ? idx : (function () { var k; do { k = (Math.random() * JOKES.length) | 0; } while (k === lastJoke); return k; })();
    lastJoke = i; say(JOKES[i]); A.gesture(Math.random() < 0.5 ? 'taniec' : 'podskok'); return true;
  };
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
    if (window.Snd) Snd.duck(false);
    speaking = false; A.voice = 0; clearTimeout(fakeT);
    if (window.speechSynthesis) speechSynthesis.cancel();
    if (audioEl) { try { audioEl.pause(); } catch (e) {} audioEl = null; }
    if (window.Snd && Snd.stopVoice) Snd.stopVoice();
  }
  function done(item) {
    if (curItem !== item) return; if (window.Snd) Snd.duck(false); speaking = false; A.voice = 0; hideCaptionLater(3500);
    // czasem puenta po narracji sekcji
    if (!item.zart && soundOn && Math.random() < 0.35 && ['zajecia', 'nauka', 'projekty', 'sciezka'].indexOf(item.id) >= 0) setTimeout(function () { if (soundOn && !speaking && curItem === item) A.joke(); }, 1300);
  }
  function say(item) {
    if (!soundOn || !item) return;
    stopSpeech(); curItem = item; spoken[item.id] = true; showCaption(item.tekst);
    A.gesture(GESTY[item.id] || 'macha');
    speaking = true; if (window.Snd) Snd.duck(true);
    if (item.plik && window.Snd && Snd.voice) { // nagranie przez Web Audio (wzmocnione, z limiterem) – działa też po dwukliku
      var vk = item.plik.replace(/^.*\//, '').replace(/\.mp3$/, '');
      if (Snd.voice(vk, function () { done(item); })) return;
    }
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
  var dg = null, mats = [], plane, pts, pPos, pTarget, pStart, pDelay, NP = 0, t0 = -1, started = false, built = false;
  var ap = 0, autoT = 3, cur = { x: 0, y: 0, h: 300, tx: 0, ty: 0, th: 300, gy: 0, gp: 0 };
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
    model = gltf.scene; holder = new T.Group(); rig = new T.Group(); dg = new T.Group(); dg.rotation.order = 'YZX'; dg.position.y = 0.5; rig.position.y = -0.5; holder.add(dg); dg.add(rig); rig.add(model);
    G.ren.localClippingEnabled = true;
    plane = new T.Plane(new T.Vector3(0, -1, 0), 0);
    model.traverse(function (o) {
      if (o.isBone) { bones[o.name.toLowerCase()] = o; rest[o.name.toLowerCase()] = o.quaternion.clone(); }
      if (!o.isMesh) return;
      skinned = o; o.frustumCulled = false;
      if (o.material.map) { o.material.map.anisotropy = G.ren.capabilities.getMaxAnisotropy(); o.material.map.needsUpdate = true; }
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
    var RIGK = 1 / RAW_H;
    // cząsteczki: losowe wierzchołki siatki jako cele
    holder.updateMatrixWorld(true); if (skinned.skeleton) skinned.skeleton.update();
    var pos = skinned.geometry.attributes.position, cnt = pos.count;
    NP = (window.PS_CFG && PS_CFG.agentParticles) || (S ? 1100 : 2800); pTarget = new Float32Array(NP * 3); pStart = new Float32Array(NP * 3); pPos = new Float32Array(NP * 3); pDelay = new Float32Array(NP);
    var v = new T.Vector3();
    for (var i = 0; i < NP; i++) {
      var vi = (Math.random() * cnt) | 0; v.fromBufferAttribute(pos, vi);
      if (skinned.applyBoneTransform) skinned.applyBoneTransform(vi, v); // pozycja po szkieletowaniu (poza bind pose)
      v.applyMatrix4(skinned.matrixWorld); rig.worldToLocal(v); // dokładnie to samo przekształcenie co model (pozycja, skala, obrót)
      pTarget[i * 3] = v.x; pTarget[i * 3 + 1] = v.y; pTarget[i * 3 + 2] = v.z;
      var a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), r = RAW_H * (0.7 + Math.random() * 1.6);
      pStart[i * 3] = Math.sin(b) * Math.cos(a) * r; pStart[i * 3 + 1] = RAW_H * 0.5 + Math.cos(b) * r * 0.9; pStart[i * 3 + 2] = Math.sin(b) * Math.sin(a) * r;
      pDelay[i] = Math.max(0, Math.min(1, v.y / RAW_H)) * 2.6 + Math.random() * 0.5;
    }
    var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pPos, 3));
    var dot = (function () { var c = document.createElement('canvas'); c.width = c.height = 32; var x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.4, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32); return new T.CanvasTexture(c); })();
    pts = new T.Points(geo, new T.PointsMaterial({ color: 0x67e8f9, size: S ? 5 : 6, sizeAttenuation: false, map: dot, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    pts.frustumCulled = false; rig.add(pts);
    holder.visible = false; G.sc.add(holder); holder.position.z = -60;
    built = true; A.ready = true; setTimeout(loadSide, 2500);
    document.documentElement.classList.add('agent-on');
    if (ctx.introDone && ctx.introDone()) A.begin();
  }

  var lastTr = null;
  function setAlpha(al) {
    var tr = al < 0.99; if (tr !== lastTr) { lastTr = tr; mats.forEach(function (m) { m.transparent = tr; m.needsUpdate = true; }); }
    mats.forEach(function (m) { m.opacity = al; });
  }

  /* ---------- taniec na wejściu: groove w rytm (120 BPM) → zejście do parteru → obroty, windmill, headspin → freeze → wstaje i macha ---------- */
  var dance = { on: false, t: 0, spin: 0, P: {} };
  var DT = 10.6, BPM_T = 0.5; // czas trwania; długość uderzenia (120 BPM)
  var SEG = [ // [od, do]
    ['groove', 0, 3.6], ['down', 3.6, 4.4], ['step', 4.4, 5.6], ['windmill', 5.6, 7.3], ['head', 7.3, 8.5], ['freeze', 8.5, 9.6], ['up', 9.6, 10.6]
  ];
  function segAt(t) { for (var i = 0; i < SEG.length; i++) if (t < SEG[i][2]) return SEG[i][0]; return 'end'; }
  function danceTarget(seg, t, amp) {
    var s1 = Math.sin(t * Math.PI * 2 / (BPM_T * 2)), b4 = Math.sin(t * Math.PI * 2 / BPM_T), T = { dx: 0, dy: 0.5, lie: 0, tilt: 0, spinRate: 0, hz: 0, hy: 0, sx: 0, sz: 0, ULl: 0, ULr: 0, LLl: 0, LLr: 0, RA: 0.12, LA: -0.12, RF: 0, LF: 0, hx: 0, lz: 0, rz: 0 };
    if (seg === 'groove') { // kołysanie, krok w bok, ruchy rąk w rytm
      T.dx = 0.07 * s1 * amp; T.dy = 0.5 - 0.014 * Math.abs(b4) * amp; T.hz = 0.14 * s1 * amp; T.sz = -0.08 * s1 * amp; T.sx = 0.05 * b4 * amp;
      T.ULl = -0.4 * Math.max(0, s1) * amp; T.ULr = -0.4 * Math.max(0, -s1) * amp; T.LLl = 0.6 * Math.max(0, s1) * amp; T.LLr = 0.6 * Math.max(0, -s1) * amp;
      T.RA = 0.7 + 0.7 * Math.sin(t * Math.PI * 2 / BPM_T) * amp; T.LA = -(0.7 + 0.7 * Math.sin(t * Math.PI * 2 / BPM_T + Math.PI) * amp);
      T.RF = 0.9 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 / BPM_T)); T.LF = -0.9 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 / BPM_T + Math.PI)); T.hx = 0.14 * b4 * amp;
    } else if (seg === 'down') { T.dy = 0.3; T.ULl = T.ULr = -1.15; T.LLl = T.LLr = 1.75; T.sx = 0.3; T.RA = 0.9; T.LA = -0.9; T.hx = 0.2; }
    else if (seg === 'step') { // „sześć kroków” w przysiadzie z obrotem
      var w = Math.sin(t * 14); T.dy = 0.3; T.spinRate = 5.5; T.ULl = -1.1 + 0.45 * w; T.ULr = -1.1 - 0.45 * w; T.LLl = T.LLr = 1.7; T.sx = 0.45; T.RA = 0.5; T.LA = -0.5; T.hx = 0.2;
    } else if (seg === 'windmill') { // na plecach, obrót wokół pionu, nogi nożycami
      var w2 = Math.sin(t * 10); T.dy = 0.15; T.lie = 1.35; T.spinRate = 5.2; T.ULl = -1.5 + 0.5 * w2; T.ULr = -1.5 - 0.5 * w2; T.LLl = T.LLr = 0.5; T.RA = 1.0; T.LA = -1.0; T.hx = -0.2;
    } else if (seg === 'head') { // headspin w uproszczeniu: do góry nogami, szybki obrót
      T.dy = 0.5; T.lie = Math.PI; T.spinRate = 9; T.lz = 0.35; T.rz = -0.35; T.ULl = -0.2; T.ULr = -0.2; T.RA = 0.5; T.LA = -0.5;
    } else if (seg === 'freeze') { // pozycja zamrożona: przechył, jedna ręka podpiera, kolano w górę
      T.dy = 0.3; T.lie = 2.35; T.ULl = -1.25; T.LLl = 1.5; T.ULr = -0.25; T.RA = 1.25; T.LA = -0.3; T.hx = 0.25;
    }
    return T;
  }
  function danceStep(dts, now, sn) {
    dance.t += dts; var seg = segAt(dance.t), amp = 0.75 + 0.55 * (sn ? sn.bass() : 0.3), P = dance.P, T = danceTarget(seg, dance.t, amp), k = Math.min(1, dts * (seg === 'groove' ? 14 : 9)), key;
    if (seg === 'end') { dance.on = false; A.gesture('macha'); gestT = 0; return; }
    for (key in T) P[key] = (P[key] == null ? T[key] : P[key] + (T[key] - P[key]) * k);
    dance.spin += (T.spinRate - (dance.spinR || 0)) * Math.min(1, dts * 6) * 0 + 0; dance.spinR = (dance.spinR || 0) + (T.spinRate - (dance.spinR || 0)) * Math.min(1, dts * 6);
    dance.spin += dance.spinR * dts;
    if (seg === 'up') { var s0 = dance.spin; dance.spin += (Math.round(s0 / (Math.PI * 2)) * Math.PI * 2 - s0) * Math.min(1, dts * 6); }
    dg.position.x = P.dx; dg.position.y = P.dy; dg.rotation.set(P.tilt, dance.spin, P.lie);
    rig.rotation.set(0, 0, 0); rig.position.y = -0.5;
    applyBone('hips', 0, P.hy, P.hz); applyBone('spine', P.sx, 0, P.sz);
    applyBone('leftupleg', P.ULl, 0, P.lz); applyBone('rightupleg', P.ULr, 0, P.rz); applyBone('leftleg', P.LLl, 0, 0); applyBone('rightleg', P.LLr, 0, 0);
    applyBone('rightarm', P.RA, 0, 0); applyBone('leftarm', P.LA, 0, 0); applyBone('rightforearm', P.RF, 0, 0); applyBone('leftforearm', P.LF, 0, 0);
    applyBone('neck', 0, 0, 0); applyBone('head', P.hx, 0, 0);
  }
  A.dance = function () { if (!built || !started || ap < 0.9 || dance.on) return false; dance.on = true; dance.t = 0; dance.spin = 0; dance.spinR = 0; dance.P = {}; return true; };
  A.ap = function () { return ap; }; A.dbg = function () { return { ap: ap, aT: cur.aT, a: cur.a, k: cur.k, h: cur.h, x: cur.x, y: cur.y, built: built, started: started }; };
  A.dancing = function () { return dance.on; };
  A.hit = function (x, y) { // kliknięcie w postać: nowy kawał i taniec
    var s = A.screen; if (!s || ap < 0.8 || x < s.x - s.h * 0.28 || x > s.x + s.h * 0.28 || y < s.y - s.h / 2 || y > s.y + s.h / 2) return false;
    A.dance(); if (soundOn) A.joke(); return true;
  };
  /* ---------- mały pomocnik 3D (robot-3d.glb z pakietu): unosi się obok Agenta w hero, patrzy za kursorem, buja się w rytm ---------- */
  var side = null, sideHolder = null;
  function loadSide() {
    if (S || side !== null) return; side = false;
    var sc = document.createElement('script'); sc.src = 'assets/pomocnik.js';
    sc.onload = function () {
      try {
        new N.GLTFLoader().setMeshoptDecoder(N.MeshoptDecoder).parse(b64ToBuf(window.__R3D), '', function (g) {
          sideHolder = new T.Group(); var m = g.scene, bb = new T.Box3().setFromObject(m); m.position.sub(bb.getCenter(new T.Vector3())); sideHolder.add(m);
          m.traverse(function (o) { if (o.isMesh && o.material && o.material.map) { o.material.map.anisotropy = G.ren.capabilities.getMaxAnisotropy(); } });
          sideHolder.visible = false; G.sc.add(sideHolder); side = true;
        }, function () {});
      } catch (e) {}
    };
    sc.onerror = function () {}; document.head.appendChild(sc);
  }
  function stepSide(dts, now, W, H, m, sn) {
    if (!side || !sideHolder) return;
    var show = ap > 0.95 && cur.k < 0.15 && cur.a > 0.5 && W >= 1000;
    sideHolder.visible = show; if (!show) { A.side = null; return; }
    var sz = cur.h * 0.26, bass = sn ? sn.bass() : 0, bob = Math.sin(now * 0.003) * cur.h * 0.02 + bass * cur.h * 0.02;
    var px = cur.x + cur.h * 0.42, py = cur.y - cur.h * 0.62 + bob;
    sideHolder.scale.setScalar(sz); sideHolder.position.set(px - W / 2, -(py - H / 2), -40);
    var yaw = Math.max(-0.7, Math.min(0.7, (m.x * W - px) / W * 1.6)), pit = Math.max(-0.4, Math.min(0.4, (m.y * H - py) / H * 0.6));
    sideHolder.rotation.y += (yaw - sideHolder.rotation.y) * Math.min(1, dts * 6); sideHolder.rotation.x += (pit - sideHolder.rotation.x) * Math.min(1, dts * 6); sideHolder.rotation.z = Math.sin(now * 0.002) * 0.08;
    A.side = { x: px, y: py, r: sz * 0.5 };
  }
  A.begin = function () { if (!built || started) return; started = true; ap = 0; holder.visible = true; };

  /* ---------- gesty ---------- */
  A.gesture = function (g) { gest = g; gestT = 0; };
  function setPose() {
    var wave = Math.sin(gestT * 7);
    pose.RA = poseT.RA = 0.12; pose.LA = poseT.LA = -0.12; poseT.RF = 0; poseT.LF = 0;
    if (gest === 'macha') { poseT.RA = 1.75; poseT.RF = wave * 0.5; }
    else if (gest === 'wskazuje') { poseT.RA = 1.0; poseT.RF = 0.25; }
    else if (gest === 'prezentuje') { poseT.RA = 0.75; poseT.LA = -0.75; }
    else if (gest === 'taniec') { poseT.RA = 1.4 + Math.sin(gestT * 9) * 0.5; poseT.LA = -(1.4 + Math.cos(gestT * 9) * 0.5); poseT.RF = Math.sin(gestT * 9) * 0.6; }
    else if (gest === 'podskok') { poseT.RA = 1.7; poseT.LA = -1.7; }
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
    if (ctx.overlaps && cur.h > 10 && (ctx.overlaps(cur.x - cur.h * 0.3, cur.y - cur.h - 4, cur.x + cur.h * 0.3, cur.y + 4) || ctx.overlaps(cur.tx - cur.th * 0.3, cur.ty - cur.th - 4, cur.tx + cur.th * 0.3, cur.ty + 4))) aT = 0;
    cur.aT = aT;
  }

  A.update = function (dt, now) {
    if (!built || !started) return;
    var dts = dt * 0.001, W = ctx.W(), H = ctx.H(), m = ctx.mouse;
    layout();
    var f = Math.min(1, dts * 5); if (cur.h === 300 && cur.x === 0) { cur.x = cur.tx; cur.y = cur.ty; cur.h = cur.th; }
    cur.x += (cur.tx - cur.x) * f; cur.y += (cur.ty - cur.y) * f; cur.h += (cur.th - cur.h) * f;
    var wantAsm = (cur.aT == null ? 1 : cur.aT) > 0.05;
    ap += (wantAsm ? dts / 4.8 : -dts / 2.4); ap = ap < 0 ? 0 : ap > 1 ? 1 : ap;
    cur.a = (cur.a == null ? 1 : cur.a) + ((wantAsm ? cur.aT : cur.a) - (cur.a == null ? 1 : cur.a)) * Math.min(1, dts * 5);
    setAlpha(cur.a);
    if (ap < 0.004) { holder.visible = false; A.screen = null; return; } holder.visible = true;
    holder.scale.setScalar(cur.h);
    holder.position.set(cur.x - W / 2, -(cur.y - H / 2), -60);
    U.uTime.value = now * 0.001;
    var sn = S_snd(), bassV = sn ? sn.bass() : 0;
    A.voice += ((speaking ? 0.35 + 0.35 * Math.abs(Math.sin(now * 0.016)) + (A.voice > 0.9 ? 0.2 : 0) : 0) - A.voice) * Math.min(1, dts * 14);
    U.uVoice.value = Math.max(A.voice, bassV * 1.1); // rdzeń pulsuje w rytm muzyki
    // składanie / rozbieranie sterowane postępem ap (0..1): cząsteczki zlatują się na ciało, model pojawia się w ich miejscu, cząsteczki gasną
    var t = ap * 5.2, dur = 1.5, progress = Math.min(1, Math.max(0, (t - 0.9) / 3.4));
    plane.constant = ap >= 0.995 ? 1e5 : holder.position.y + RAW_H * progress * cur.h / RAW_H;
    plane.normal.set(0, -1, 0);
    var i, e, p;
    if (ap < 0.995) {
      for (i = 0; i < NP; i++) {
        p = (t - pDelay[i]) / dur; p = p < 0 ? 0 : p > 1 ? 1 : p; e = 1 - Math.pow(1 - p, 3);
        var sw = (1 - e) * Math.sin(now * 0.002 + i) * 0.12;
        pPos[i * 3] = pStart[i * 3] + (pTarget[i * 3] - pStart[i * 3]) * e + sw;
        pPos[i * 3 + 1] = pStart[i * 3 + 1] + (pTarget[i * 3 + 1] - pStart[i * 3 + 1]) * e;
        pPos[i * 3 + 2] = pStart[i * 3 + 2] + (pTarget[i * 3 + 2] - pStart[i * 3 + 2]) * e + sw;
      }
      pts.geometry.attributes.position.needsUpdate = true;
      pts.material.opacity = Math.min(1, ap / 0.08) * (ap < 0.82 ? 1 : Math.max(0, 1 - (ap - 0.82) / 0.18));
      pts.visible = pts.material.opacity > 0.01;
    } else pts.visible = false; // po złożeniu cząsteczki gasną całkowicie
    if (ap >= 0.99 && !A.done) { A.done = true; if (!A.danced) { A.danced = true; setTimeout(function () { A.dance(); }, 700); } if (sn) sn.play('puls', cur.x, cur.y - cur.h * 0.5); if (ctx.onAssembled) ctx.onAssembled(cur.x, cur.y - cur.h * 0.5); }
    if (ap < 0.5) A.done = false;
    // częstsze gesty
    if (A.disco && gest !== 'taniec') { A.gesture('taniec'); gestT = 0; }
    jokeT -= dts; if (jokeT <= 0) { if (soundOn && !speaking && ap > 0.95 && performance.now() - lastScrollT > 8000) { A.joke(); jokeT = 40 + Math.random() * 20; } else jokeT = 6; }
    autoT -= dts; if (autoT <= 0 && !speaking && ap > 0.95) { A.gesture(['macha', 'wskazuje', 'prezentuje'][(Math.random() * 3) | 0]); gestT = 3.2; autoT = 2.5 + Math.random() * 2.5; }
    // ruch: oddech, głowa śledzi kursor, gesty albo taniec
    gestT += dts;
    if (dance.on) danceStep(dts, now, sn);
    else {
      setPose();
      cur.ra = smooth(cur.ra || 0.12, poseT.RA, dts); cur.la = smooth(cur.la || -0.12, poseT.LA, dts); cur.rf = smooth(cur.rf || 0, poseT.RF, dts);
      applyBone('rightarm', cur.ra, 0, 0); applyBone('leftarm', cur.la, 0, 0); applyBone('rightforearm', 0, 0, cur.rf);
      ['leftupleg', 'rightupleg', 'leftleg', 'rightleg', 'hips', 'spine'].forEach(function (n) { applyBone(n, 0, 0, 0); }); applyBone('leftforearm', 0, 0, 0);
      var headX = cur.x, headY = cur.y - cur.h * 0.9;
      var yaw = Math.max(-0.6, Math.min(0.6, (m.x * W - headX) / W * 1.4)), pitch = Math.max(-0.3, Math.min(0.35, (m.y * H - headY) / H * 0.5));
      cur.gy += (yaw - cur.gy) * Math.min(1, dts * 6); cur.gp += (pitch - cur.gp) * Math.min(1, dts * 6);
      applyBone('neck', 0, cur.gy * 0.4, 0); applyBone('head', cur.gp, cur.gy * 0.6, 0);
      // powrót korpusu po tańcu
      dg.position.x += (0 - dg.position.x) * Math.min(1, dts * 6); dg.position.y += (0.5 - dg.position.y) * Math.min(1, dts * 6);
      dg.rotation.x += (0 - dg.rotation.x) * Math.min(1, dts * 6); dg.rotation.z += (0 - dg.rotation.z) * Math.min(1, dts * 6);
      var sp0 = dg.rotation.y; dg.rotation.y += (Math.round(sp0 / (Math.PI * 2)) * Math.PI * 2 - sp0) * Math.min(1, dts * 5);
      rig.rotation.y = Math.sin(now * 0.0004) * 0.08 + cur.gy * 0.15;
      var dancing = gest === 'taniec' || gest === 'podskok' || A.disco, hop = dancing ? Math.abs(Math.sin(now * 0.007)) * 0.045 : 0;
      rig.position.y = -0.5 + Math.sin(now * 0.0018) * 0.004 + hop; rig.rotation.z = dancing && gest === 'taniec' || A.disco ? Math.sin(now * 0.006) * 0.07 : 0;
    }
    stepSide(dts, now, W, H, m, sn);
    A.screen = { x: cur.x, y: cur.y - cur.h * 0.5, h: cur.h, alpha: cur.a };
  };
  function S_snd() { return window.Snd && window.Snd.on ? window.Snd : null; }
})();
