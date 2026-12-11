/* Tryb jasny: „Zatoka o zachodzie” – scena 3D w three.js (ładowana leniwie dopiero po przełączeniu na jasny).
   Kamera płynie po turkusowej wodzie ku porośniętej zielenią skale, wlatuje do jaskini, przepływa tunelem (sekcje wyłaniają się w trakcie przewijania)
   i wypływa na lagunę o zachodzie słońca: biały piasek, palmy pod światło, domki na palach.
   Niebo: three.js Sky z niskim słońcem + PMREM; woda: three.js Water z mapą normalnych; piasek i skały: tekstury PBR CC0 (Poly Haven);
   ACES, bloom, mgiełka. Źródła i licencje: README. Tekstury osadzone jako data URI (assets/wyspa-tex.js), bo WebGL nie wczyta obrazów z file://. */
(function () {
  'use strict';
  var Y = window.Zachod = { ready: false, fail: false, camZ: 0 };
  var N, T, R, scene, cam, comp, bloom, sky, water, sun, shoreMat, frondMat, camLight, exitGlow, uTime = { value: 0 };
  var small = false, o = null, W = 1, H = 1, ptr = { x: 0, y: 0 }, prog = 0, curP = 0, introT = 0, TAU = Math.PI * 2, rnd = Math.random, motes, moteP, MN = 0;
  /* ---------- szum i teren ---------- */
  function hash(x, z) { var h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); }
  function vnoise(x, z) { var ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz); var a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1); return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; }
  function fbm(x, z) { var v = 0, a = 0.5; for (var i = 0; i < 4; i++) { v += a * vnoise(x, z); x = x * 2.03 + 11.1; z = z * 2.03 + 5.3; a *= 0.5; } return v; }



  function loadTex(key, srgb, rep) {
    var t = new T.Texture(), img = new Image(); img.onload = function () { t.image = img; t.needsUpdate = true; }; img.src = window.__WYSPA_TEX[key];
    t.wrapS = t.wrapT = T.RepeatWrapping; if (rep) t.repeat.set(rep, rep); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy()); return t;
  }
  function canvasTex(w, h, fn) { var c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }

  /* wyspa z piasku na końcu laguny */
  var ISLE = { x: 0, z: -112 };
  function isleH(x, z) { var dx = (x - ISLE.x) / 24, dz = (z - ISLE.z) / 15; return 2.1 * Math.exp(-(dx * dx + dz * dz)) - 0.55 + (fbm(x * 0.2, z * 0.2) - 0.5) * 0.5 + (fbm(x * 1.1, z * 1.1) - 0.5) * 0.1; }

  Y.init = function (opts) {
    o = opts; N = o.N; T = N.THREE; small = !!o.small;
    try {
      R = new T.WebGLRenderer({ canvas: o.canvas, antialias: o.msaa !== false, powerPreference: 'high-performance' });
      R.setPixelRatio(o.dpr || (small ? 1.25 : Math.min(window.devicePixelRatio || 1, 2))); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 0.44; R.outputColorSpace = T.SRGBColorSpace;
      scene = new T.Scene(); scene.fog = new T.FogExp2(0xe8935f, 0.0034);
      cam = new T.PerspectiveCamera(50, 1, 0.3, 30000); cam.position.set(0, 1.7, 90);
      buildSky(); buildWater(); buildIsland(); buildMassif(); buildPalms(); buildBungalows(); buildMotes(); lights();
      if (!small && o.post !== false) { comp = new N.EffectComposer(R); comp.addPass(new N.RenderPass(scene, cam)); bloom = new N.UnrealBloomPass(new T.Vector2(256, 256), 0.3, 0.7, 0.88); comp.addPass(bloom); comp.addPass(new N.OutputPass()); }
      Y.resize(o.W, o.H); Y.ready = true;
    } catch (e) { Y.fail = true; if (window.console) console.warn('Zatoka 3D niedostępna', e); }
  };
  Y.resize = function (w, h) { W = w; H = h; if (!R) return; R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < 0.9 ? 62 : 50; cam.updateProjectionMatrix(); if (comp) comp.setSize(w, h); };
  Y.setDpr = function (d) { if (!R) return; R.setPixelRatio(d); if (comp) comp.setPixelRatio(d); R.setSize(W, H, false); if (comp) comp.setSize(W, H); };
  Y.getDpr = function () { return R ? R.getPixelRatio() : 1; };
  Y.setProgress = function (p) { prog = Math.max(0, Math.min(1, p)); };
  Y.pointer = function (x, y) { ptr.x = x * 2 - 1; ptr.y = y * 2 - 1; };

  /* ---------- niebo: niskie słońce ---------- */
  function buildSky() {
    sky = new N.Sky(); sky.scale.setScalar(12000); var u = sky.material.uniforms; u.turbidity.value = 12; u.rayleigh.value = 3.2; u.mieCoefficient.value = 0.012; u.mieDirectionalG.value = 0.92;
    sun = new T.Vector3(); sun.setFromSphericalCoords(1, T.MathUtils.degToRad(90 - 3.8), T.MathUtils.degToRad(143)); u.sunPosition.value.copy(sun);
    var pm = new T.PMREMGenerator(R), es = new T.Scene(); es.add(sky); var envRT = pm.fromScene(es); scene.add(sky); scene.environment = envRT.texture; scene.environmentIntensity = 0.85; pm.dispose();
    // tarcza słońca i poświata (dla bloomu)
    var halo = canvasTex(128, 128, function (c) { var g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,248,220,1)'); g.addColorStop(0.18, 'rgba(255,196,120,.85)'); g.addColorStop(0.5, 'rgba(255,120,70,.25)'); g.addColorStop(1, 'rgba(255,100,60,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    var sp = new T.Sprite(new T.SpriteMaterial({ map: halo, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); sp.scale.setScalar(1000); sp.material.opacity = 0.5; sp.position.copy(sun).multiplyScalar(9000); scene.add(sp);
  }
  function lights() {
    var l = new T.DirectionalLight(0xffa36a, 3.2); l.position.copy(sun).multiplyScalar(80); scene.add(l);
    scene.add(new T.HemisphereLight(0xffc89a, 0x3a5a6a, 0.55));
    camLight = new T.PointLight(0xffb07a, 0, 16, 1.6); scene.add(camLight); // „latarka” w tunelu
  }

  /* ---------- woda ---------- */
  function buildWater() {
    water = new N.Water(new T.PlaneGeometry(30000, 30000), { textureWidth: small ? 256 : 512, textureHeight: small ? 256 : 512, waterNormals: loadTex('water_n', false, 1), sunDirection: sun.clone().normalize(), sunColor: 0xffb070, waterColor: 0x0b9ea8, distortionScale: 2.4, fog: true, alpha: 1 });
    water.rotation.x = -Math.PI / 2; water.material.uniforms.size.value = 3.6; scene.add(water);
  }

  /* ---------- wyspa z piasku + płycizna z pianą ---------- */
  function buildIsland() {
    var nx = small ? 90 : 150, nz = small ? 60 : 100, g = new T.PlaneGeometry(90, 56, nx, nz); g.rotateX(-Math.PI / 2); var p = g.attributes.position, i, dep = new Float32Array(p.count);
    for (i = 0; i < p.count; i++) { var x = p.getX(i) + ISLE.x, z = p.getZ(i) + ISLE.z, h = isleH(x, z); p.setXYZ(i, x, h, z); dep[i] = -h; }
    g.computeVertexNormals();
    var m = new T.MeshStandardMaterial({ map: loadTex('sand_d', true, 10), normalMap: loadTex('sand_n', false, 10), roughnessMap: loadTex('sand_r', false, 10), roughness: 1, color: new T.Color(3.6, 3.2, 2.7), normalScale: new T.Vector2(1, 1) });
    scene.add(new T.Mesh(g, m));
    var sg = g.clone(); sg.setAttribute('aDepth', new T.BufferAttribute(dep, 1)); var sp = sg.attributes.position; for (i = 0; i < sp.count; i++) { if (sp.getY(i) > 0.02) continue; }
    var sh = new T.Mesh(sg, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: uTime }, vertexShader: 'attribute float aDepth; varying float vD; varying vec3 vW; void main(){ vD=aDepth; vec4 w=modelMatrix*vec4(position.x,0.03,position.z,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'varying float vD; varying vec3 vW; uniform float uT; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} void main(){ if(vD<-0.02) discard; float d=clamp(vD,0.,2.2);' +
        ' vec3 shallow=vec3(0.52,0.96,0.88), mid=vec3(0.05,0.66,0.74); vec3 c=mix(shallow,mid,smoothstep(0.0,1.1,d)); float a=smoothstep(2.2,0.05,d)*0.8;' +
        ' float wave=sin(vW.z*2.0-uT*1.0+n(vW.xz*0.5)*5.)*0.5+0.5; float foam=smoothstep(0.1,0.0,d+wave*0.08-0.03)*(0.55+0.45*n(vW.xz*3.+uT*0.4)); c=mix(c,vec3(1.,.95,.88),clamp(foam,0.,1.)); a=max(a,clamp(foam,0.,1.)*0.9); gl_FragColor=vec4(c,a*smoothstep(0.0,0.03,d+0.02)); }' }));
    sh.renderOrder = 2; scene.add(sh);
  }

  /* ---------- masyw skalny z jaskinią i tunelem ---------- */
  function rockGeo(r, seed, moss) {
    var g = new T.IcosahedronGeometry(r, small ? 4 : 5), p = g.attributes.position, col = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2), v = new T.Vector3(), i;
    for (i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); var n = fbm(v.x * 0.5 + seed, v.z * 0.5 + seed * 1.7) + 0.5 * fbm(v.x * 1.6 + seed, v.y * 1.6 + seed), k = 1 + (n - 0.75) * 0.55; v.multiplyScalar(k); v.y *= 0.8; p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals(); var nrm = g.attributes.normal;
    for (i = 0; i < p.count; i++) { var up = nrm.getY(i), mm = moss ? Math.max(0, Math.min(1, (up - 0.35) * 2.4 + (fbm(p.getX(i) * 1.2 + seed, p.getZ(i) * 1.2) - 0.5) * 0.8)) : 0; col[i * 3] = 1 - mm * 0.55; col[i * 3 + 1] = 1 - mm * 0.12; col[i * 3 + 2] = 1 - mm * 0.62; uv[i * 2] = (p.getX(i) + p.getZ(i) * 0.6) * 0.35; uv[i * 2 + 1] = (p.getY(i) + p.getZ(i) * 0.4) * 0.35; }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
  }

  var TUN = { r: 3.7, y: 3.1, z0: 7, z1: -64 };
  function buildMassif() {
    var rm = new T.MeshStandardMaterial({ map: loadTex('rock_d', true, 1), normalMap: loadTex('rock_n', false, 1), roughnessMap: loadTex('rock_r', false, 1), roughness: 1, vertexColors: true, color: 0xe0d6c6, normalScale: new T.Vector2(1.5, 1.5), envMapIntensity: 0.9 });
    // tunel: wnętrze (BackSide), woda płynie dalej pod nim
    var len = TUN.z0 - TUN.z1, tg = new T.CylinderGeometry(TUN.r, TUN.r, len, 36, small ? 40 : 80, true), p = tg.attributes.position, i, col = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2);
    tg.rotateX(Math.PI / 2); p = tg.attributes.position;
    for (i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(y, x), n = (fbm(a * 2.2 + 3, z * 0.25) - 0.5) * 1.5 + (fbm(a * 6, z * 0.9) - 0.5) * 0.4, rr = Math.hypot(x, y) + n;
      p.setXYZ(i, Math.cos(a) * rr, Math.sin(a) * rr, z); var zz = z + len / 2, moss = Math.max(0, 1 - Math.abs(zz) / 10) * 0.7 + Math.max(0, 1 - Math.abs(zz - len) / 8) * 0.5; // mech przy wlocie i wylocie
      col[i * 3] = 0.55 - moss * 0.25; col[i * 3 + 1] = 0.5 + moss * 0.12; col[i * 3 + 2] = 0.45 - moss * 0.28; uv[i * 2] = a * 2.0; uv[i * 2 + 1] = z * 0.25;
    }
    tg.setAttribute('color', new T.BufferAttribute(col, 3)); tg.setAttribute('uv', new T.BufferAttribute(uv, 2)); tg.computeVertexNormals();
    var tun = new T.Mesh(tg, new T.MeshStandardMaterial({ map: rm.map, normalMap: rm.normalMap, roughnessMap: rm.roughnessMap, roughness: 1, vertexColors: true, side: T.BackSide, envMapIntensity: 0.12, color: 0xfff0e0 }));
    tun.position.set(0, TUN.y, (TUN.z0 + TUN.z1) / 2); tun.material.map.repeat.set(1, 1); scene.add(tun);
    // bryły zewnętrzne (poza przekrojem tunelu): dach, ściany, łuk przy wlocie i wylocie
    var R2 = [
      [0, 15, -6, 17, 7, 13, 1], [0, 15, -26, 17, 7, 13, 2], [0, 15, -46, 17, 7, 13, 3], [0, 14, -58, 14, 6, 9, 4],
      [-17, 6, -6, 11, 9, 13, 5], [-17, 6, -28, 11, 9, 14, 6], [-17, 6, -50, 11, 9, 13, 7], [17, 6, -6, 11, 9, 13, 8], [17, 6, -28, 11, 9, 14, 9], [17, 6, -50, 11, 9, 13, 10],
      [-9, 5, 5.5, 3.3, 3.6, 3.2, 11], [9, 5, 5.5, 3.3, 3.6, 3.2, 12], [-7, 10.5, 5, 3.4, 3, 3.2, 13], [7, 10.5, 5, 3.4, 3, 3.2, 14], [0, 13, 4.5, 6.5, 3.4, 3.4, 15],
      [-9, 5, -62.5, 3.3, 3.6, 3.2, 16], [9, 5, -62.5, 3.3, 3.6, 3.2, 17], [0, 12.5, -63, 6, 3.4, 3.4, 18],
      [-34, 7, 0, 12, 10, 14, 19], [34, 7, -3, 13, 10, 14, 20], [-30, 4, -40, 10, 8, 12, 21], [30, 4, -45, 10, 8, 12, 22]
    ];
    R2.forEach(function (s) { var m = new T.Mesh(rockGeo(1, s[6] * 3.1, true), rm); m.scale.set(s[3], s[4], s[5]); m.position.set(s[0], s[1], s[2]); m.rotation.y = s[6]; scene.add(m); });
    // wylot: blask zachodu
    var glow = canvasTex(128, 128, function (c) { var g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.5, 'rgba(255,180,100,.7)'); g.addColorStop(1, 'rgba(255,140,80,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    exitGlow = new T.Sprite(new T.SpriteMaterial({ map: glow, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); exitGlow.scale.set(16, 14, 1); exitGlow.position.set(0, TUN.y, TUN.z1 - 1.5); scene.add(exitGlow);
  }

  /* ---------- palmy pod światło ---------- */
  function frondGeometry(L, Wd) {
    var segs = 14, pos = [], uvs = [], idx = [], i;
    for (i = 0; i <= segs; i++) { var t = i / segs, y = L * t * 0.82, z = -Math.pow(t, 2) * L * 0.34 * 0.0 + 0, drop = -Math.pow(t, 2.1) * L * 0.42, w = Wd * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) * (1 - t * 0.25);
      pos.push(-w, y * 0 + drop, t * L, w, drop, t * L); uvs.push(0, t, 1, t); if (i < segs) { var a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }

  function buildPalms() {
    var bark = canvasTex(128, 256, function (c, w, h) { c.fillStyle = '#6b4a2b'; c.fillRect(0, 0, w, h); for (var i = 0; i < 18; i++) { c.fillStyle = 'rgba(30,18,8,' + (0.25 + rnd() * 0.25) + ')'; c.fillRect(0, i * (h / 18) + rnd() * 4, w, 4 + rnd() * 4); } });
    bark.wrapS = bark.wrapT = T.RepeatWrapping; bark.repeat.set(2, 6);
    var leaf = canvasTex(256, 512, function (c, w, h) { c.clearRect(0, 0, w, h); c.strokeStyle = '#27561f'; c.lineWidth = 3; c.beginPath(); c.moveTo(w / 2, h); c.lineTo(w / 2, 0); c.stroke();
      for (var i = 0; i < 46; i++) { var y = h - i * (h / 46) - 6, len = (w / 2 - 6) * Math.sin(Math.PI * Math.min(1, (i / 46) * 0.9 + 0.1)); for (var s = -1; s <= 1; s += 2) { var g = c.createLinearGradient(w / 2, y, w / 2 + s * len, y - 26); g.addColorStop(0, '#2a6b25'); g.addColorStop(1, '#9ad24c'); c.strokeStyle = g; c.lineWidth = 8; c.beginPath(); c.moveTo(w / 2, y); c.quadraticCurveTo(w / 2 + s * len * 0.6, y - 6, w / 2 + s * len, y - 30); c.stroke(); } } });
    frondMat = new T.MeshStandardMaterial({ map: leaf, alphaTest: 0.35, side: T.DoubleSide, roughness: 0.5, color: 0xffffff });
    frondMat.onBeforeCompile = function (sh) { sh.uniforms.uTime = uTime; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float sw = pow(uv.y, 1.6); transformed.x += sin(uTime*1.1 + position.z*0.9 + instanceMatrix[3].x) * 0.1 * sw; transformed.y += sin(uTime*1.5 + position.z*1.3) * 0.06 * sw;'); };
    var trunkMat = new T.MeshStandardMaterial({ map: bark, roughness: 0.9 }), fg = frondGeometry(3.6, 0.95), dummy = new T.Object3D();
    var spots = small ? [[-10, -108, 1], [9, -113, 1.1], [0, -118, 0.9]] : [[-12, -106, 1], [-4, -112, 1.15], [8, -108, 1], [14, -114, 0.9], [2, -120, 1.05], [-16, -116, 0.85]];
    spots.forEach(function (s, pi) {
      var gy = isleH(s[0], s[1]), h = (6.6 + rnd() * 2) * s[2], base = new T.Vector3(s[0], gy - 0.1, s[1]), lean = (pi % 2 ? -1 : 1) * (1.2 + rnd() * 1.6), top = base.clone().add(new T.Vector3(lean, h, (rnd() - 0.5) * 1.2)), mid = base.clone().add(new T.Vector3(lean * 0.2, h * 0.55, 0));
      scene.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([base, mid, top]), 24, 0.2 * s[2], 9, false), trunkMat));
      var nf = small ? 9 : 13, inst = new T.InstancedMesh(fg, frondMat, nf);
      for (var i = 0; i < nf; i++) { dummy.position.copy(top); dummy.rotation.set(-0.35 + rnd() * 0.5, i / nf * TAU + rnd() * 0.3, 0); dummy.rotation.order = 'YXZ'; var sc = (0.85 + rnd() * 0.45) * s[2]; dummy.scale.set(sc, sc, sc); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix); }
      inst.frustumCulled = false; scene.add(inst);
      var bush = new T.InstancedMesh(fg, frondMat, 6); for (i = 0; i < 6; i++) { dummy.position.set(base.x + (rnd() - 0.5) * 0.4, base.y + 0.25, base.z + (rnd() - 0.5) * 0.4); dummy.rotation.set(-0.2 + rnd() * 0.3, i / 6 * TAU, 0); dummy.rotation.order = 'YXZ'; var bs = 0.32 + rnd() * 0.2; dummy.scale.set(bs, bs, bs); dummy.updateMatrix(); bush.setMatrixAt(i, dummy.matrix); } bush.frustumCulled = false; scene.add(bush);
    });
  }

  /* ---------- domki na palach z pomostem ---------- */
  function buildBungalows() {
    var wood = new T.MeshStandardMaterial({ color: 0x7a5636, roughness: 0.85 }), wall = new T.MeshStandardMaterial({ color: 0xf0e0c4, roughness: 0.8 }), thatch = new T.MeshStandardMaterial({ color: 0x9c7a46, roughness: 1 }), win = new T.MeshBasicMaterial({ color: 0xffc27a });
    var pos = small ? [[-26, -96], [30, -104]] : [[-26, -96], [-34, -108], [-30, -122], [30, -100], [38, -113], [32, -127]], i;
    pos.forEach(function (q) {
      var g = new T.Group(); g.position.set(q[0], 0, q[1]);
      var deck = new T.Mesh(new T.BoxGeometry(7, 0.25, 5), wood); deck.position.y = 1.5; g.add(deck);
      var cab = new T.Mesh(new T.BoxGeometry(4.2, 2.2, 3.2), wall); cab.position.y = 2.75; g.add(cab);
      var roof = new T.Mesh(new T.ConeGeometry(3.7, 1.9, 4), thatch); roof.rotation.y = Math.PI / 4; roof.position.y = 4.8; roof.scale.set(1.15, 1, 0.9); g.add(roof);
      var w1 = new T.Mesh(new T.PlaneGeometry(1.2, 0.9), win); w1.position.set(0, 2.9, 1.61); g.add(w1);
      for (var k = 0; k < 4; k++) { var pile = new T.Mesh(new T.CylinderGeometry(0.14, 0.14, 3.2, 6), wood); pile.position.set(k % 2 ? 3 : -3, 0, k < 2 ? 2.1 : -2.1); g.add(pile); }
      var jet = new T.Mesh(new T.BoxGeometry(1.1, 0.16, 26), wood); jet.position.set(q[0] < 0 ? 4.5 : -4.5, 1.45, 14 * (q[1] < -110 ? 1 : -1) * 0 + 12); jet.rotation.y = 0; g.add(jet);
      scene.add(g);
    });
  }

  /* ---------- drobiny złota w powietrzu ---------- */
  function buildMotes() {
    MN = small ? 60 : 140; moteP = new Float32Array(MN * 4); var pos = new Float32Array(MN * 3), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
    var spr = canvasTex(64, 64, function (c) { var gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,236,190,.9)'); gr.addColorStop(1, 'rgba(255,210,150,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); });
    motes = new T.Points(g, new T.PointsMaterial({ map: spr, size: 0.28, transparent: true, depthWrite: false, opacity: 0.5, color: 0xffe2b0, fog: false })); motes.frustumCulled = false; scene.add(motes);
    for (var i = 0; i < MN; i++) { moteP[i * 4] = (rnd() - 0.5) * 16; moteP[i * 4 + 1] = rnd() * 7; moteP[i * 4 + 2] = -rnd() * 30; moteP[i * 4 + 3] = rnd() * TAU; }
  }

  /* ---------- trasa kamery zależna od przewijania ---------- */
  var KEY = [[0, 70], [0.165, 18], [0.25, 6], [0.75, -61], [0.865, -75], [1, -88]];
  function pathZ(p) { for (var i = 1; i < KEY.length; i++) if (p <= KEY[i][0]) { var a = KEY[i - 1], b = KEY[i], u = (p - a[0]) / (b[0] - a[0]); u = u * u * (3 - 2 * u) * 0.35 + u * 0.65; return a[1] + (b[1] - a[1]) * u; } return KEY[KEY.length - 1][1]; }
  function sstep(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  Y.update = function (dt, now) {
    if (!Y.ready) return; var t = now * 0.001, dts = dt * 0.001; uTime.value = t; introT += dts;
    var lag = introT < 4 ? 1.1 : 3.2; curP += (prog - curP) * Math.min(1, dts * lag);
    var z = pathZ(curP) + (introT < 4 ? (1 - sstep(0, 4, introT)) * 34 : 0); Y.camZ = z;
    var inside = sstep(12, 2, z) * (1 - sstep(-58, -69, z)); // 0 na zewnątrz, 1 w tunelu
    var sway = Math.sin(t * 0.35) * (0.5 - inside * 0.3), bob = Math.sin(t * 0.9) * 0.06;
    cam.position.set(sway + ptr.x * 0.5, 1.75 + bob - ptr.y * 0.2 + (curP > 0.86 ? (curP - 0.86) * 4 : 0), z); cam.lookAt(sway * 0.4 + ptr.x * 2, 2.8 + (inside > 0.5 ? 0 : 0.6) - ptr.y * 0.8, z - 30);
    camLight.position.copy(cam.position); camLight.intensity = inside * 14;
    R.toneMappingExposure = 0.44 + inside * 0.5; if (bloom) bloom.strength = 0.3 + sstep(-58, -66, z) * (1 - sstep(-66, -78, z)) * 0.55;
    exitGlow.material.opacity = 0.7 + inside * 0.3; exitGlow.scale.set(16 + (1 - sstep(-56, -64, z)) * 0, 14, 1);
    scene.fog.density = 0.0034 + inside * 0.004;
    for (var i = 0; i < MN; i++) { var a = moteP[i * 4 + 3] + t * 0.15; motes.geometry.attributes.position.setXYZ(i, cam.position.x + moteP[i * 4] + Math.sin(a) * 0.6, 0.6 + ((moteP[i * 4 + 1] + t * 0.12 * (1 + (i % 3))) % 7), z + moteP[i * 4 + 2]); }
    motes.geometry.attributes.position.needsUpdate = true;
    if (comp) comp.render(); else R.render(scene, cam);
  };
  Y.degrade = function () { var d = Y.getDpr(); if (d > 1) Y.setDpr(Math.max(1, d - 0.25)); else if (bloom && comp) { var k = comp.passes.indexOf(bloom); if (k >= 0) comp.passes.splice(k, 1); bloom = null; } };
})();
