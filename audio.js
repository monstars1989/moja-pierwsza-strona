/* Dźwięk przestrzenny 3D (Web Audio API: PannerNode z HRTF). Najlepiej w słuchawkach.
   Uwaga: prawdziwego Dolby Atmos przeglądarka nie obsługuje – to dźwięk binauralny HRTF.
   Dźwięki są osadzone w assets/dzwieki.js (base64, mp3), bo fetch nie działa z file://. Ładują się dopiero po kliknięciu „Włącz dźwięk”.
   MUZYKA: domyślnie podkład 00-podklad. Nowy utwór: wrzuć assets/muzyka/utwor.mp3 (+ intro.mp3) i uruchom
   `python narzedzia/muzyka-do-base64.py` – powstanie assets/muzyka.js, który ten moduł wczyta automatycznie.
   Analizator (AnalyserNode) liczy bas/środek/wysokie i uderzenia – z tego korzysta wizualizacja. Ducking: Snd.duck(true) ścisza muzykę na czas mowy narratora.
   API: enable/disable/toggle, play(nazwa, x, y, głośność), sweep(nazwa, x1,y1, x2,y2, czas), loop(...), tick(), bass(), energy(), onBeat(fn), duck(bool), spectrum(), wave() */
(function () {
  'use strict';
  var S = window.Snd = { on: false, ready: false, introMusic: false };
  var ac = null, master = null, musicGain = null, fxGain = null, an = null, bedSrc = null, bufs = {}, loadP = null, loops = [], lastT = {}, fft = null, wavBuf = null;
  var KEY = { dron: '01', spawanie: '02', zatrzask: '03', gasienice: '04', pajak: '05', puls: '06', przelot: '07', start: '08', hotspot: '09', przejscie: '10' };
  // nazwy pochodne: [dźwięk bazowy, tempo odtwarzania, głośność]
  var ALIAS = { laser: ['spawanie', 2.3, 0.22], boom: ['puls', 0.5, 0.65], trafienie: ['zatrzask', 1.7, 0.45], swoosh: ['przelot', 1.0, 0.5], eksplozja: ['puls', 0.35, 0.8] };
  var GAP = { dron: 0, spawanie: 2500, zatrzask: 120, gasienice: 0, pajak: 0, puls: 1500, przelot: 1800, start: 4000, hotspot: 100, przejscie: 900, laser: 140, boom: 260, trafienie: 120, swoosh: 1200, eksplozja: 400 };
  var VOL = { dron: 0.5, spawanie: 0.45, zatrzask: 0.6, gasienice: 0.4, pajak: 0.4, puls: 0.6, przelot: 0.6, start: 0.7, hotspot: 0.55, przejscie: 0.55 };
  var CFGA = (window.PS_CFG && PS_CFG.audio) || { music: 0.34, duck: 0.16, voice: 1.55, fx: 1, ambient: 0.09 }; // mikser: wartości z config.js
  var MAXLOOPS = 5, MUSIC_VOL = CFGA.music, DUCK = CFGA.duck, VOICE_GAIN = CFGA.voice, ducked = false, vbufs = {}, voiceSrc = null, voiceBus = null;
  var btn = document.getElementById('snd');
  var small = window.PS_CFG ? PS_CFG.small : innerWidth < 700;
  var moodLP = null, wetG = null, orbs = [], mixM = null, i0 = 0, iDur = 0, scrollAng = 0;
  var beatCbs = [], bassAvg = 0.2, lastBeat = 0, curBass = 0, curMid = 0, curHigh = 0, synT = 0;

  function b64ToBuf(s) { var bin = atob(s), u = new Uint8Array(bin.length), i; for (i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
  function loadScript(src, optional) {
    return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = optional ? ok : no; document.head.appendChild(s); });
  }
  function decodeB64(b64) {
    return new Promise(function (ok, no) { var r = ac.decodeAudioData(b64ToBuf(b64), ok, no); if (r && r.catch) r.catch(no); });
  }
  function mkPanner() {
    var p = ac.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.5; p.maxDistance = 60; p.rolloffFactor = 1.1;
    return p;
  }
  function pos3(x, y, z) {
    var W = innerWidth || 1, H = innerHeight || 1;
    return [((x == null ? W / 2 : x) / W - 0.5) * 12, -((y == null ? H / 2 : y) / H - 0.5) * 6, -(z == null ? 2 : z)];
  }
  function setPos(p, x, y, z) {
    var q = pos3(x, y, z);
    if (p.positionX) { p.positionX.value = q[0]; p.positionY.value = q[1]; p.positionZ.value = q[2]; } else p.setPosition(q[0], q[1], q[2]);
  }
  // utwór zapętlony z crossfade (planowanie na zegarze AudioContext, więc zgrane także po wyciszeniu/wznowieniu)
  // dwa podkłady: ciemny = utwor.mp3, jasny = 00 (podkład z dzwieki.js); każdy w pętli z crossfade, przy zmianie motywu przenikanie ~1,5 s.
  // Poziomy wyrównane do wspólnego odniesienia -16 LUFS (utwor.mp3 -12,7 LUFS => x0,69; podkład 00 -16,4 LUFS => x1,0).
  var trk = {}, XF = 2.5, THEME_XF = 1.5, NORM = { ciemny: 0.69, jasny: 1.0 };
  function trkBuf(name) { return name === 'jasny' ? (bufs['00'] || bufs.utwor) : (bufs.utwor || bufs['00']); }
  function xfSchedule(t) {
    var dur = t.buf.duration / musicRate, when = Math.max(t.next, ac.currentTime + 0.05), src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = t.buf; src.playbackRate.value = musicRate; src.connect(g); g.connect(t.g);
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(1, when + XF); g.gain.setValueAtTime(1, when + dur - XF); g.gain.linearRampToValueAtTime(0, when + dur);
    src.start(when); src.stop(when + dur + 0.1); t.next = when + dur - XF;
  }
  function startTrack(name) {
    if (trk[name]) return trk[name]; var b = trkBuf(name); if (!b) return null;
    var t = trk[name] = { buf: b, g: ac.createGain(), next: ac.currentTime + 0.05, timer: 0, norm: (name === 'ciemny' && bufs.utwor) || (name === 'jasny' && !bufs['00']) ? NORM.ciemny : NORM.jasny };
    t.g.gain.value = 0; t.g.connect(musicGain); xfSchedule(t); xfSchedule(t);
    t.timer = setInterval(function () { if (ac && t.next - ac.currentTime < 6) xfSchedule(t); }, 1000); return t;
  }
  function setActive(name, instant) { // płynnie: aktywny utwór w górę, drugi w dół i po wyciszeniu zatrzymany
    var tt = ac.currentTime, d = instant ? 0.05 : THEME_XF, on = startTrack(name); if (!on) return;
    Object.keys(trk).forEach(function (k) {
      var t = trk[k]; if (!t) return; t.g.gain.cancelScheduledValues(tt); t.g.gain.setValueAtTime(t.g.gain.value, tt);
      if (k === name) t.g.gain.linearRampToValueAtTime(t.norm, tt + d);
      else { t.g.gain.linearRampToValueAtTime(0, tt + d); setTimeout(function () { if (trk[k] === t && S.curTrack !== k) { clearInterval(t.timer); try { t.g.disconnect(); } catch (e) {} trk[k] = null; } }, d * 1000 + 300); }
    });
    S.curTrack = name;
  }
  function startMusic() {
    if (!S.on || bedSrc) return;
    if (!trkBuf('ciemny')) return;
    musicGain.gain.cancelScheduledValues(ac.currentTime); musicGain.gain.setValueAtTime(0, ac.currentTime); musicGain.gain.linearRampToValueAtTime(ducked ? MUSIC_VOL * DUCK : MUSIC_VOL, ac.currentTime + 2);
    bedSrc = { xf: true }; setActive(mood ? 'jasny' : 'ciemny', true);
  }

  // pogłos dużej sali: impuls generowany w kodzie (szum z wykładniczym zanikiem, stereo)
  function makeIR(sec) {
    var n = Math.floor(ac.sampleRate * sec), buf = ac.createBuffer(2, n, ac.sampleRate), ch, i;
    for (ch = 0; ch < 2; ch++) { var d = buf.getChannelData(ch); for (i = 0; i < n; i++) { var k = i / n; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 2.6) * (i < ac.sampleRate * 0.03 ? i / (ac.sampleRate * 0.03) : 1); } }
    return buf;
  }
  // muzyka jako przestrzeń: bas stały w środku, pozostałe pasma jako źródła HRTF krążące wokół głowy (także za plecami), do tego pogłos hali
  function buildMusic3D() {
    mixM = ac.createGain(); mixM.connect(master);
    var conv = ac.createConvolver(); conv.buffer = makeIR(small ? 1.3 : 2.6); var wet = wetG = ac.createGain(); wet.gain.value = small ? 0.18 : 0.26;
    moodLP = ac.createBiquadFilter(); moodLP.type = 'lowpass'; moodLP.frequency.value = 22000; moodLP.Q.value = 0.5; musicGain.connect(moodLP); // filtr nastroju (jasny: wieczorne, stłumione brzmienie)
    mixM.connect(conv); conv.connect(wet); wet.connect(master);
    var lowF = ac.createBiquadFilter(); lowF.type = 'lowpass'; lowF.frequency.value = 180; lowF.Q.value = 0.7; moodLP.connect(lowF); lowF.connect(mixM);
    var edges = small ? [180, 2500, 22000] : [180, 900, 2500, 6000, 22000], i;
    for (i = 0; i < edges.length - 1; i++) {
      var hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = edges[i]; hp.Q.value = 0.7; moodLP.connect(hp);
      var node = hp; if (edges[i + 1] < 20000) { var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = edges[i + 1]; lp.Q.value = 0.7; hp.connect(lp); node = lp; }
      var pan = mkPanner(); pan.refDistance = 1; pan.rolloffFactor = 0.6; node.connect(pan); pan.connect(mixM);
      orbs.push({ pan: pan, w: (0.14 + i * 0.1) * (i % 2 ? -1 : 1), r: 2.2 + i * 0.45, ph: i * 1.9, ye: 0.5 + i * 0.35, yw: 0.18 + i * 0.07 });
    }
  }
  // tryb jasny: plaża – fale, mewy i stukot krabów (syntezowane w Web Audio)
  var mood = false, amb = null, musicRate = 1;
  function noiseBuf(sec) { var n = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), i; for (i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; }
  function startAmb() {
    if (amb || !ac || !S.on) return;
    var src = ac.createBufferSource(); src.buffer = noiseBuf(3); src.loop = true; var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650;
    var g = ac.createGain(); g.gain.value = CFGA.ambient; var lfo = ac.createOscillator(); lfo.frequency.value = 0.11; var lg = ac.createGain(); lg.gain.value = 0.07; lfo.connect(lg); lg.connect(g.gain);
    src.connect(lp); lp.connect(g); g.connect(fxGain); src.start(); lfo.start(); amb = { src: src, lfo: lfo, t: 0 };
    (function gullLoop() { amb && (amb.t = setTimeout(function () { gull(); if (amb) gullLoop(); }, 9000 + Math.random() * 9000)); })();
  }
  function stopAmb() { if (!amb) return; try { amb.src.stop(); amb.lfo.stop(); } catch (e) {} clearTimeout(amb.t); amb = null; }
  function gull() {
    if (!S.on || !mood || !ac) return;
    var o = ac.createOscillator(), g = ac.createGain(), p = mkPanner(), t = ac.currentTime; o.type = 'triangle';
    o.frequency.setValueAtTime(1500, t); o.frequency.linearRampToValueAtTime(2400, t + 0.18); o.frequency.linearRampToValueAtTime(1700, t + 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    p.positionX && (p.positionX.value = (Math.random() - 0.5) * 12, p.positionY.value = 2 + Math.random() * 2, p.positionZ.value = -4);
    o.connect(g); g.connect(p); p.connect(fxGain); o.start(t); o.stop(t + 0.6);
  }
  S.setMood = function (light) { mood = !!light; musicRate = 1; if (moodLP && ac) { var t = ac.currentTime; moodLP.frequency.cancelScheduledValues(t); moodLP.frequency.linearRampToValueAtTime(mood ? 7000 : 22000, t + 1.5); wetG.gain.linearRampToValueAtTime(mood ? (small ? 0.3 : 0.42) : (small ? 0.18 : 0.26), t + 1.5); } if (bedSrc && bedSrc.xf && ac) setActive(mood ? 'jasny' : 'ciemny'); /* osobny podkład na motyw, crossfade 1,5 s */ if (S.on) { if (mood) startAmb(); else stopAmb(); } };
  S.intro3D = function (ms) { i0 = performance.now(); iDur = ms; };
  S.setScroll = function (y) { scrollAng = y * 0.0016; };
  function orbit(now) {
    var t = now * 0.001, e = iDur ? Math.min(1, (now - i0) / iDur) : 1, boost = iDur && e < 1 ? 1 + 5 * (1 - e) * (1 - e) : 1, sweep = iDur && e < 1 ? (-2.6 + 5.2 * e) * (1 - e * 0.5) : 0;
    for (var i = 0; i < orbs.length; i++) {
      var o = orbs[i], ang = o.ph + (t * o.w + scrollAng) * boost + (boost > 1 ? (1 - e) * 5 * (i % 2 ? -1 : 1) : 0), q = [Math.cos(ang) * o.r, Math.sin(t * o.yw + o.ph) * o.ye + sweep, Math.sin(ang) * o.r];
      if (o.pan.positionX) { o.pan.positionX.value = q[0]; o.pan.positionY.value = q[1]; o.pan.positionZ.value = q[2]; } else o.pan.setPosition(q[0], q[1], q[2]);
    }
  }
  S.play = function (name, x, y, vol, rate) {
    var al = ALIAS[name], base = name, rt = rate || 1, v = vol;
    if (al) { base = al[0]; rt = rate || al[1]; if (v == null) v = al[2]; }
    var k = KEY[base]; if (!S.on || !ac || !bufs[k]) return;
    var now = performance.now(); if (lastT[name] && now - lastT[name] < (GAP[name] || 0)) return; lastT[name] = now;
    var src = ac.createBufferSource(), g = ac.createGain(), p = mkPanner();
    src.buffer = bufs[k]; src.playbackRate.value = rt * (0.94 + Math.random() * 0.12); g.gain.value = (v == null ? VOL[base] : v); setPos(p, x, y, 2 + Math.random() * 2);
    src.connect(g); g.connect(p); p.connect(fxGain); src.start(0);
    src.onended = function () { try { src.disconnect(); g.disconnect(); p.disconnect(); } catch (e) {} };
  };
  // przelot: źródło przesuwa się po przestrzeni od (x1,y1) do (x2,y2), np. z lewej na prawą (słychać w słuchawkach)
  S.sweep = function (name, x1, y1, x2, y2, dur, vol) {
    var al = ALIAS[name], base = al ? al[0] : name, k = KEY[base]; if (!S.on || !ac || !bufs[k]) return;
    var now = performance.now(); if (lastT[name] && now - lastT[name] < (GAP[name] || 0)) return; lastT[name] = now;
    var src = ac.createBufferSource(), g = ac.createGain(), p = mkPanner(), a = pos3(x1, y1, 2.5), b = pos3(x2, y2, 2.5), t0 = ac.currentTime;
    src.buffer = bufs[k]; src.playbackRate.value = al ? al[1] : 1; g.gain.value = vol == null ? (al ? al[2] : VOL[base]) : vol;
    if (p.positionX) {
      p.positionX.setValueAtTime(a[0], t0); p.positionX.linearRampToValueAtTime(b[0], t0 + dur);
      p.positionY.setValueAtTime(a[1], t0); p.positionY.linearRampToValueAtTime(b[1], t0 + dur);
      p.positionZ.setValueAtTime(a[2], t0); p.positionZ.linearRampToValueAtTime(b[2], t0 + dur);
    } else p.setPosition(a[0], a[1], a[2]);
    src.connect(g); g.connect(p); p.connect(fxGain); src.start(0); src.stop(t0 + Math.max(dur, 0.5) + 0.3);
    src.onended = function () { try { src.disconnect(); g.disconnect(); p.disconnect(); } catch (e) {} };
  };
  S.loop = function (name, getPos, vol) {
    var k = KEY[name]; if (!S.on || !ac || !bufs[k] || loops.length >= MAXLOOPS) return null;
    var src = ac.createBufferSource(), g = ac.createGain(), p = mkPanner(), L;
    src.buffer = bufs[k]; src.loop = true; g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(vol == null ? VOL[name] : vol, ac.currentTime + 0.4);
    src.connect(g); g.connect(p); p.connect(fxGain); src.start(0, Math.random() * Math.max(0.1, src.buffer.duration - 0.1));
    L = { src: src, g: g, p: p, pos: getPos, stop: function () {
      var i = loops.indexOf(L); if (i < 0) return; loops.splice(i, 1);
      try { g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0, ac.currentTime, 0.12); src.stop(ac.currentTime + 0.6); } catch (e) {}
      setTimeout(function () { try { src.disconnect(); g.disconnect(); p.disconnect(); } catch (e) {} }, 800);
    } };
    loops.push(L); S.tick(); return L;
  };
  // lektor/kawały: dekodowane nagrania, wzmocnione (+55%) i przepuszczone przez limiter, żeby nie przesterowały
  S.voice = function (key, onend) {
    var b = vbufs[key]; if (!S.on || !ac || !b) return false;
    S.stopVoice(); var src = ac.createBufferSource(); src.buffer = b; src.connect(voiceBus); voiceSrc = src;
    src.onended = function () { if (voiceSrc === src) { voiceSrc = null; if (onend) onend(); } }; src.start(0); return true;
  };
  S.stopVoice = function () { if (voiceSrc) { var v = voiceSrc; voiceSrc = null; try { v.onended = null; v.stop(); } catch (e) {} } };
  S.duck = function (on) {
    ducked = !!on; if (!ac || !musicGain) return;
    var t = ac.currentTime; musicGain.gain.cancelScheduledValues(t); musicGain.gain.setValueAtTime(musicGain.gain.value, t);
    musicGain.gain.linearRampToValueAtTime(ducked ? MUSIC_VOL * DUCK : MUSIC_VOL, t + (ducked ? 0.25 : 0.9));
  };
  // jeśli jest assets/muzyka/intro.mp3 (po zbudowaniu muzyka.js): zagraj go raz przy intro, potem pętla utworu
  S.playIntro = function () {
    if (!S.on || !bufs.intro || bedSrc) return false;
    var src = ac.createBufferSource(); src.buffer = bufs.intro; src.connect(musicGain); bedSrc = src;
    musicGain.gain.cancelScheduledValues(ac.currentTime); musicGain.gain.setValueAtTime(MUSIC_VOL, ac.currentTime);
    src.onended = function () { if (bedSrc === src) { bedSrc = null; startMusic(); } }; src.start(0); return true;
  };
  S.onBeat = function (fn) { beatCbs.push(fn); };
  S.bass = function () { return curBass; };
  S.energy = function () { return (curBass + curMid + curHigh) / 3; };
  S.mid = function () { return curMid; };
  S.high = function () { return curHigh; };
  S.spectrum = function () { return fft; };
  S.wave = function () { if (an && S.on) { an.getByteTimeDomainData(wavBuf); return wavBuf; } return null; };
  S.tick = function (dt) {
    var i;
    for (i = loops.length - 1; i >= 0; i--) { var q = loops[i].pos(); if (!q) { loops[i].stop(); continue; } setPos(loops[i].p, q.x, q.y, 2.5); }
    var bass, mid, high, now = performance.now(); if (S.on && orbs.length) orbit(now);
    if (an && S.on) {
      an.getByteFrequencyData(fft);
      var sb = 0, sm = 0, sh = 0; for (i = 1; i < 8; i++) sb += fft[i]; for (i = 8; i < 40; i++) sm += fft[i]; for (i = 40; i < 120; i++) sh += fft[i];
      bass = sb / 7 / 255; mid = sm / 32 / 255; high = sh / 80 / 255;
    } else { // bez dźwięku: sztuczny puls (żeby wizualizacja też żyła)
      synT += (dt || 16) * 0.001; var ph = (synT * 2.0) % 1;
      bass = Math.pow(Math.max(0, 1 - ph * 3), 2) * 0.8 + 0.1; mid = 0.25 + 0.15 * Math.sin(synT * 3.1); high = 0.2 + 0.1 * Math.sin(synT * 7);
    }
    curBass += (bass - curBass) * 0.6; curMid += (mid - curMid) * 0.4; curHigh += (high - curHigh) * 0.4;
    bassAvg += (curBass - bassAvg) * 0.03;
    if (curBass > 0.42 && curBass > bassAvg * 1.3 && now - lastBeat > 260) { lastBeat = now; for (i = 0; i < beatCbs.length; i++) beatCbs[i](curBass); }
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
      if (!master) {
        master = ac.createGain(); an = ac.createAnalyser(); an.fftSize = 512; an.smoothingTimeConstant = 0.6; fft = new Uint8Array(an.frequencyBinCount); wavBuf = new Uint8Array(an.fftSize);
        master.connect(an); an.connect(ac.destination);
        voiceBus = ac.createGain(); voiceBus.gain.value = VOICE_GAIN; var lim = ac.createDynamicsCompressor(); lim.threshold.value = -10; lim.knee.value = 4; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.15; voiceBus.connect(lim); lim.connect(master);
        musicGain = ac.createGain(); buildMusic3D(); fxGain = ac.createGain(); fxGain.gain.value = CFGA.fx; fxGain.connect(master);
      }
      ac.resume();
    } catch (e) { ui(); return; }
    S.on = true; ui();
    document.dispatchEvent(new CustomEvent('snd:change', { detail: true })); if (mood) startAmb();
    if (S.ready) { if (!S.playIntro()) startMusic(); S.play('start'); return; }
    if (!loadP) {
      loadP = loadScript('assets/dzwieki.js', false).then(function () {
        var ks = Object.keys(window.__DZWIEKI); return Promise.all(ks.map(function (k) { return decodeB64(window.__DZWIEKI[k]).then(function (b) { bufs[k] = b; }).catch(function () {}); }));
      }).then(function () { return loadScript('assets/glos.js', true); }).then(function () {
        var g = window.__GLOS || {}; return Promise.all(Object.keys(g).map(function (k) { return decodeB64(g[k]).then(function (b) { vbufs[k] = b; }).catch(function () {}); }));
      }).then(function () { return loadScript('assets/muzyka.js', true); }).then(function () { // opcjonalny nowy utwór
        var m = window.__MUZYKA; if (!m) return;
        return Promise.all([m.utwor ? decodeB64(m.utwor).then(function (b) { bufs.utwor = b; }) : 0, m.intro ? decodeB64(m.intro).then(function (b) { bufs.intro = b; S.introMusic = true; }) : 0]).catch(function () {});
      }).then(function () { S.ready = true; if (!S.playIntro()) startMusic(); S.play('start'); document.dispatchEvent(new CustomEvent('snd:ready')); })
        .catch(function () { if (window.console) console.warn('Nie udało się wczytać dźwięków'); });
    }
  };
  S.disable = function () {
    if (!S.on) return; S.on = false;
    try { ac.suspend(); } catch (e) {}
    if (window.speechSynthesis) window.speechSynthesis.cancel(); S.stopVoice();
    ui(); document.dispatchEvent(new CustomEvent('snd:change', { detail: false }));
  };
  document.addEventListener('visibilitychange', function () { if (!ac) return; try { if (document.hidden) ac.suspend(); else if (S.on) ac.resume(); } catch (e) {} }); // karta w tle: cisza i oszczędność baterii
  S.toggle = function () { if (S.on) S.disable(); else { S.enable(); try { ac && ac.resume(); } catch (e) {} } };
  if (btn) btn.addEventListener('click', function (e) { e.stopPropagation(); S.toggle(); });
  ui();
})();
