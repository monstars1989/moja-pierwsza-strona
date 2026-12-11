/* Dźwięk przestrzenny 3D (Web Audio API: PannerNode z HRTF). Najlepiej w słuchawkach.
   Uwaga: prawdziwego Dolby Atmos przeglądarka nie obsługuje – to dźwięk binauralny HRTF.
   Dźwięki są osadzone w assets/dzwieki.js (base64, mp3), bo fetch nie działa z file://. Plik ładuje się dopiero po kliknięciu „Włącz dźwięk”.
   API: Snd.enable() / Snd.disable() / Snd.toggle() / Snd.play(nazwa, x, y, głośność) / Snd.loop(nazwa, () => ({x, y}), głośność) / Snd.tick() */
(function () {
  'use strict';
  var S = window.Snd = { on: false, ready: false };
  var ac = null, master = null, bedGain = null, bedSrc = null, bufs = {}, loadP = null, loops = [], lastT = {};
  var KEY = { dron: '01', spawanie: '02', zatrzask: '03', gasienice: '04', pajak: '05', puls: '06', przelot: '07', start: '08', hotspot: '09', przejscie: '10' };
  var GAP = { dron: 0, spawanie: 2500, zatrzask: 120, gasienice: 0, pajak: 0, puls: 1500, przelot: 2000, start: 4000, hotspot: 100, przejscie: 900 };
  var VOL = { dron: 0.5, spawanie: 0.45, zatrzask: 0.6, gasienice: 0.4, pajak: 0.4, puls: 0.6, przelot: 0.6, start: 0.7, hotspot: 0.55, przejscie: 0.55 };
  var MAXLOOPS = 5;
  var btn = document.getElementById('snd');

  function b64ToBuf(s) { var bin = atob(s), u = new Uint8Array(bin.length), i; for (i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
  function loadData() {
    return new Promise(function (ok, no) {
      if (window.__DZWIEKI) return ok();
      var s = document.createElement('script'); s.src = 'assets/dzwieki.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s);
    });
  }
  function decode(k) {
    return new Promise(function (ok, no) { var r = ac.decodeAudioData(b64ToBuf(window.__DZWIEKI[k]), ok, no); if (r && r.catch) r.catch(no); })
      .then(function (b) { bufs[k] = b; });
  }
  function mkPanner() {
    var p = ac.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.5; p.maxDistance = 60; p.rolloffFactor = 1.1;
    return p;
  }
  function setPos(p, x, y, z) {
    var W = innerWidth || 1, H = innerHeight || 1;
    var X = ((x == null ? W / 2 : x) / W - 0.5) * 12, Y = -((y == null ? H / 2 : y) / H - 0.5) * 6, Z = -(z == null ? 2 : z);
    if (p.positionX) { p.positionX.value = X; p.positionY.value = Y; p.positionZ.value = Z; } else p.setPosition(X, Y, Z);
  }
  function startBed() {
    if (!S.on || bedSrc || !bufs['00']) return;
    bedSrc = ac.createBufferSource(); bedSrc.buffer = bufs['00']; bedSrc.loop = true; bedSrc.connect(bedGain);
    bedGain.gain.setValueAtTime(0, ac.currentTime); bedGain.gain.linearRampToValueAtTime(0.2, ac.currentTime + 2.5);
    bedSrc.start(0);
  }

  S.play = function (name, x, y, vol) {
    var k = KEY[name]; if (!S.on || !ac || !bufs[k]) return;
    var now = performance.now(); if (lastT[name] && now - lastT[name] < (GAP[name] || 0)) return; lastT[name] = now;
    var src = ac.createBufferSource(), g = ac.createGain(), p = mkPanner();
    src.buffer = bufs[k]; g.gain.value = (vol == null ? VOL[name] : vol); setPos(p, x, y, 2 + Math.random() * 2);
    src.connect(g); g.connect(p); p.connect(master); src.start(0);
    src.onended = function () { try { src.disconnect(); g.disconnect(); p.disconnect(); } catch (e) {} };
  };
  S.loop = function (name, getPos, vol) {
    var k = KEY[name]; if (!S.on || !ac || !bufs[k] || loops.length >= MAXLOOPS) return null;
    var src = ac.createBufferSource(), g = ac.createGain(), p = mkPanner(), L;
    src.buffer = bufs[k]; src.loop = true; g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(vol == null ? VOL[name] : vol, ac.currentTime + 0.4);
    src.connect(g); g.connect(p); p.connect(master); src.start(0, Math.random() * Math.max(0.1, src.buffer.duration - 0.1));
    L = { src: src, g: g, p: p, pos: getPos, stop: function () {
      var i = loops.indexOf(L); if (i < 0) return; loops.splice(i, 1);
      try { g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0, ac.currentTime, 0.12); src.stop(ac.currentTime + 0.6); } catch (e) {}
      setTimeout(function () { try { src.disconnect(); g.disconnect(); p.disconnect(); } catch (e) {} }, 800);
    } };
    loops.push(L); S.tick(); return L;
  };
  S.tick = function () {
    for (var i = loops.length - 1; i >= 0; i--) { var q = loops[i].pos(); if (!q) { loops[i].stop(); continue; } setPos(loops[i].p, q.x, q.y, 2.5); }
  };
  function ui() {
    if (!btn) return;
    btn.setAttribute('aria-pressed', S.on ? 'true' : 'false');
    btn.querySelector('.lbl').textContent = S.on ? 'Wycisz' : 'Włącz dźwięk';
    btn.querySelector('.ic').textContent = S.on ? '🔊' : '🔇';
    btn.title = S.on ? 'Wycisz dźwięk' : 'Włącz dźwięk (najlepiej w słuchawkach)';
  }
  S.enable = function () {
    if (S.on) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (!master) { master = ac.createGain(); master.connect(ac.destination); bedGain = ac.createGain(); bedGain.connect(master); }
      ac.resume();
    } catch (e) { ui(); return; }
    S.on = true; ui();
    document.dispatchEvent(new CustomEvent('snd:change', { detail: true }));
    if (S.ready) { startBed(); S.play('start'); return; }
    if (!loadP) {
      loadP = loadData().then(function () {
        var ks = Object.keys(window.__DZWIEKI); return Promise.all(ks.map(function (k) { return decode(k).catch(function () {}); }));
      }).then(function () { S.ready = true; startBed(); S.play('start'); document.dispatchEvent(new CustomEvent('snd:ready')); })
        .catch(function () { if (window.console) console.warn('Nie udało się wczytać dźwięków'); });
    }
  };
  S.disable = function () {
    if (!S.on) return; S.on = false;
    try { ac.suspend(); } catch (e) {}
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    ui(); document.dispatchEvent(new CustomEvent('snd:change', { detail: false }));
  };
  S.toggle = function () { if (S.on) S.disable(); else { S.enable(); try { ac && ac.resume(); } catch (e) {} } };
  if (btn) btn.addEventListener('click', function (e) { e.stopPropagation(); S.toggle(); });
  ui();
})();
