/* Tryb jasny: realistyczna tropikalna wyspa w three.js (ładowana leniwie dopiero po przełączeniu na jasny).
   Niebo: three.js Sky (fizyczne rozpraszanie) + PMREM do oświetlenia; woda: three.js Water z mapą normalnych + płycizna z pianą;
   piasek i skały: tekstury PBR CC0 (Poly Haven), skały z przemieszczeniem wierzchołków i mchem, jaskinia; palmy proceduralne z liśćmi z alfą i wiatrem w shaderze;
   kraby 3D (chityna z połyskiem, odnóża animowane hierarchią kości), pył piasku; światło: złote słońce, cienie PCFSoft, ACES, delikatny bloom, głębia ostrości, mgła.
   Licencje i źródła: README. Wszystko osadzone (data URI w assets/wyspa-tex.js), bo WebGL nie wczyta obrazów z file://. */
(function () {
  'use strict';
  var Y = window.Wyspa = { ready: false, fail: false };
  var N, T, R, scene, cam, comp, bokeh, bloom, sky, water, sun, shore, dustPts, dustPos, dustVel, dustLife, DN = 0, dustI = 0, shoreMat, frondMat, uTime = { value: 0 };
  var crabs = [], carriers = [], palms = [], small = false, o = null, W = 1, H = 1, ptr = { x: 0, y: 0 }, cave = new (function () { this.x = -8.2; this.y = 0.9; this.z = -2.2; })(), lastBeat = 0, beatK = 0, crabGeo = null, crateMesh = null;
  var TAU = Math.PI * 2, rnd = Math.random;

  /* ---------- szum i teren ---------- */
  function hash(x, z) { var h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); }
  function vnoise(x, z) { var ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz); var a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1); return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; }
  function fbm(x, z) { var v = 0, a = 0.5; for (var i = 0; i < 4; i++) { v += a * vnoise(x, z); x = x * 2.03 + 11.1; z = z * 2.03 + 5.3; a *= 0.5; } return v; }
  function groundH(x, z) { return 0.15 * (z + 6) - 0.4 + (fbm(x * 0.18, z * 0.18) - 0.5) * 0.9 + (fbm(x * 0.9, z * 0.9) - 0.5) * 0.12 + Math.max(0, z - 6) * 0.05; }

  function loadTex(key, srgb, rep) {
    var t = new T.Texture(), img = new Image(); img.onload = function () { t.image = img; t.needsUpdate = true; }; img.src = window.__WYSPA_TEX[key];
    t.wrapS = t.wrapT = T.RepeatWrapping; if (rep) t.repeat.set(rep, rep); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy()); return t;
  }
  function canvasTex(w, h, fn) { var c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }

  Y.init = function (opts) {
    o = opts; N = o.N; T = N.THREE; small = !!o.small;
    try {
      var cv = o.canvas; R = new T.WebGLRenderer({ canvas: cv, antialias: !small, powerPreference: 'high-performance' });
      R.setPixelRatio(small ? 1 : Math.min(window.devicePixelRatio || 1, 1.75)); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 0.42; R.outputColorSpace = T.SRGBColorSpace;
      if (!small) { R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; }
      scene = new T.Scene(); scene.fog = new T.FogExp2(0xb9d9ee, 0.0055);
      cam = new T.PerspectiveCamera(45, 1, 0.3, 20000); cam.position.set(0, 2.6, 10);
      buildSky(); buildWater(); buildTerrain(); buildRocks(); buildPalms(); buildCrabs(); buildDust();
      lights();
      if (!small) { comp = new N.EffectComposer(R); comp.addPass(new N.RenderPass(scene, cam)); bokeh = (window.__DOF === false) ? null : new N.BokehPass(scene, cam, { focus: 9, aperture: 0.00009, maxblur: 0.006 }); if (bokeh) comp.addPass(bokeh); bloom = new N.UnrealBloomPass(new T.Vector2(256, 256), 0.12, 0.5, 0.97); comp.addPass(bloom); comp.addPass(new N.OutputPass()); }
      Y.resize(o.W, o.H); Y.ready = true;
    } catch (e) { Y.fail = true; if (window.console) console.warn('Wyspa 3D niedostępna', e); }
  };
  Y.resize = function (w, h) { W = w; H = h; if (!R) return; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); if (comp) { comp.setSize(w, h); } };

  /* ---------- niebo, słońce ---------- */
  function buildSky() {
    sky = new N.Sky(); sky.scale.setScalar(10000); var u = sky.material.uniforms; u.turbidity.value = 2.6; u.rayleigh.value = 2.3; u.mieCoefficient.value = 0.0035; u.mieDirectionalG.value = 0.8;
    sun = new T.Vector3(); var phi = T.MathUtils.degToRad(90 - 30), theta = T.MathUtils.degToRad(115); sun.setFromSphericalCoords(1, phi, theta); u.sunPosition.value.copy(sun);
    scene.add(sky);
    var pm = new T.PMREMGenerator(R), es = new T.Scene(); es.add(sky.clone ? sky : sky); // sky tymczasowo w scenie środowiska
    var envRT = pm.fromScene(es); scene.add(sky); scene.environment = envRT.texture; scene.environmentIntensity = 0.9; pm.dispose();
  }
  function lights() {
    var l = new T.DirectionalLight(0xffd9a2, 5.2); l.position.copy(sun).multiplyScalar(60); l.target.position.set(0, 0, 0);
    if (!small) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); var s = l.shadow.camera; s.left = -22; s.right = 22; s.top = 18; s.bottom = -18; s.near = 1; s.far = 140; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.05; }
    scene.add(l, l.target); scene.add(new T.HemisphereLight(0xbfe3ff, 0xe8cf9a, 0.9));
  }

  /* ---------- woda i płycizna z pianą ---------- */
  function buildWater() {
    var nrm = loadTex('water_n', false, 1);
    water = new N.Water(new T.PlaneGeometry(20000, 20000), { textureWidth: small ? 256 : 512, textureHeight: small ? 256 : 512, waterNormals: nrm, sunDirection: sun.clone().normalize(), sunColor: 0xfff3dc, waterColor: 0x0aa5ab, distortionScale: 1.5, fog: true, alpha: 1 });
    water.rotation.x = -Math.PI / 2; water.material.uniforms.size.value = 5.5; scene.add(water);
    // płycizna: turkus przy brzegu (głębokość z wysokości terenu) + piana
    var nx = 140, nz = 36, g = new T.PlaneGeometry(70, 14, nx, nz), pos = g.attributes.position, dep = new Float32Array(pos.count), i;
    g.rotateX(-Math.PI / 2);
    for (i = 0; i < pos.count; i++) { var x = pos.getX(i), z = pos.getZ(i) - 7; pos.setZ(i, z); dep[i] = -groundH(x, z); }
    pos.needsUpdate = true; g.setAttribute('aDepth', new T.BufferAttribute(dep, 1));
    shoreMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: uTime }, vertexShader: 'attribute float aDepth; varying float vD; varying vec3 vW; void main(){ vD=aDepth; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'varying float vD; varying vec3 vW; uniform float uT; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} void main(){ if(vD<-0.02) discard; float d=clamp(vD,0.,1.6);' +
        ' vec3 shallow=vec3(0.36,0.93,0.86), mid=vec3(0.05,0.66,0.72); vec3 c=mix(shallow,mid,smoothstep(0.0,0.9,d)); float a=smoothstep(1.6,0.05,d)*0.85;' +
        ' float wave=sin(vW.z*2.2-uT*1.1+n(vW.xz*0.6)*5.)*0.5+0.5; float foam=smoothstep(0.12,0.0,d+wave*0.1-0.03)*(0.55+0.45*n(vW.xz*3.+uT*0.4)); foam+=smoothstep(0.5,0.4,abs(d-0.35-wave*0.22))*0.25*n(vW.xz*4.-uT*0.3);' +
        ' c=mix(c,vec3(1.),clamp(foam,0.,1.)); a=max(a,clamp(foam,0.,1.)*0.95); gl_FragColor=vec4(c,a*smoothstep(0.0,0.03,d+0.02)); }' });
    shore = new T.Mesh(g, shoreMat); shore.position.y = 0.025; shore.renderOrder = 2; scene.add(shore);
  }

  /* ---------- piasek ---------- */
  function buildTerrain() {
    var nx = small ? 90 : 160, nz = small ? 60 : 110, g = new T.PlaneGeometry(90, 60, nx, nz); g.rotateX(-Math.PI / 2); var p = g.attributes.position, i;
    for (i = 0; i < p.count; i++) { var x = p.getX(i), z = p.getZ(i) - 8; p.setZ(i, z); p.setY(i, groundH(x, z)); }
    g.computeVertexNormals();
    var m = new T.MeshStandardMaterial({ map: loadTex('sand_d', true, 14), normalMap: loadTex('sand_n', false, 14), roughnessMap: loadTex('sand_r', false, 14), roughness: 1, metalness: 0, color: new T.Color(1.95, 1.75, 1.38), normalScale: new T.Vector2(1.1, 1.1) });
    var t = new T.Mesh(g, m); t.receiveShadow = true; scene.add(t);
  }

  /* ---------- skały z przemieszczeniem, mchem i jaskinią ---------- */
  function rockGeo(r, seed, moss) {
    var g = new T.IcosahedronGeometry(r, small ? 4 : 5), p = g.attributes.position, col = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2), v = new T.Vector3(), i;
    for (i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); var n = fbm(v.x * 0.5 + seed, v.z * 0.5 + seed * 1.7) + 0.5 * fbm(v.x * 1.6 + seed, v.y * 1.6 + seed), k = 1 + (n - 0.75) * 0.55; v.multiplyScalar(k); v.y *= 0.8; p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals(); var nrm = g.attributes.normal;
    for (i = 0; i < p.count; i++) { var up = nrm.getY(i), mm = moss ? Math.max(0, Math.min(1, (up - 0.35) * 2.4 + (fbm(p.getX(i) * 1.2 + seed, p.getZ(i) * 1.2) - 0.5) * 0.8)) : 0; col[i * 3] = 1 - mm * 0.55; col[i * 3 + 1] = 1 - mm * 0.12; col[i * 3 + 2] = 1 - mm * 0.62; uv[i * 2] = (p.getX(i) + p.getZ(i) * 0.6) * 0.35; uv[i * 2 + 1] = (p.getY(i) + p.getZ(i) * 0.4) * 0.35; }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
  }
  function buildRocks() {
    var rm = new T.MeshStandardMaterial({ map: loadTex('rock_d', true, 1), normalMap: loadTex('rock_n', false, 1), roughnessMap: loadTex('rock_r', false, 1), roughness: 1, vertexColors: true, color: 0xd8d2c6, normalScale: new T.Vector2(1.4, 1.4) });
    var set = [[-9.5, -5.5, 5.2, 1, 0.9], [-5.8, -3.8, 2.6, 2, 0.6], [-13.5, -4.2, 3.6, 3, 0.8], [-7.2, -8.5, 3.8, 4, 0.7], [-3.4, -5.6, 1.7, 5, 0.5], [13.5, -5, 3.0, 6, 0.6], [16.5, -2.5, 2.0, 7, 0.4]];
    set.forEach(function (s) { var m = new T.Mesh(rockGeo(s[2], s[3] * 3.1, true), rm); m.position.set(s[0], groundH(s[0], s[1]) + s[2] * 0.35, s[1]); m.rotation.y = s[3]; m.castShadow = !small; m.receiveShadow = true; scene.add(m); });
    // jaskinia: czarny wlot w dużej skale + obrzeże
    var mouth = new T.Mesh(new T.SphereGeometry(1, 28, 20), new T.MeshBasicMaterial({ color: 0x030201, fog: false })); mouth.scale.set(1.8, 1.55, 1.1); mouth.position.set(cave.x, groundH(cave.x, cave.z) + 1.2, cave.z); scene.add(mouth);
    
  }

  /* ---------- palmy: pień z teksturą kory, liście z alfą, wiatr w shaderze ---------- */
  function frondGeometry(L, Wd) {
    var segs = 14, pos = [], uvs = [], idx = [], i;
    for (i = 0; i <= segs; i++) { var t = i / segs, y = L * t * 0.82, z = -Math.pow(t, 2) * L * 0.34 * 0.0 + 0, drop = -Math.pow(t, 2.1) * L * 0.42, w = Wd * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) * (1 - t * 0.25);
      pos.push(-w, y * 0 + drop, t * L, w, drop, t * L); uvs.push(0, t, 1, t); if (i < segs) { var a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function buildPalms() {
    var bark = canvasTex(128, 256, function (c, w, h) { c.fillStyle = '#7a5836'; c.fillRect(0, 0, w, h); for (var i = 0; i < 18; i++) { c.fillStyle = 'rgba(40,24,10,' + (0.25 + rnd() * 0.25) + ')'; c.fillRect(0, i * (h / 18) + rnd() * 4, w, 4 + rnd() * 4); } for (i = 0; i < 400; i++) { c.fillStyle = 'rgba(' + (90 + rnd() * 60 | 0) + ',' + (60 + rnd() * 40 | 0) + ',30,.35)'; c.fillRect(rnd() * w, rnd() * h, 2, 8); } });
    bark.wrapS = bark.wrapT = T.RepeatWrapping; bark.repeat.set(2, 6);
    var leaf = canvasTex(256, 512, function (c, w, h) { c.clearRect(0, 0, w, h); c.strokeStyle = '#2d6a24'; c.lineWidth = 3; c.beginPath(); c.moveTo(w / 2, h); c.lineTo(w / 2, 0); c.stroke();
      for (var i = 0; i < 46; i++) { var y = h - i * (h / 46) - 6, len = (w / 2 - 6) * Math.sin(Math.PI * Math.min(1, (i / 46) * 0.9 + 0.1)); for (var s = -1; s <= 1; s += 2) { var g = c.createLinearGradient(w / 2, y, w / 2 + s * len, y - 26); g.addColorStop(0, '#2f7d2a'); g.addColorStop(1, '#8fd04a'); c.strokeStyle = g; c.lineWidth = 5; c.beginPath(); c.moveTo(w / 2, y); c.quadraticCurveTo(w / 2 + s * len * 0.6, y - 6, w / 2 + s * len, y - 30); c.stroke(); } } });
    frondMat = new T.MeshStandardMaterial({ map: leaf, alphaTest: 0.45, side: T.DoubleSide, roughness: 0.55, color: 0xffffff });
    frondMat.onBeforeCompile = function (sh) { sh.uniforms.uTime = uTime; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float sw = pow(uv.y, 1.6); transformed.x += sin(uTime*1.4 + position.z*0.9 + instanceMatrix[3].x) * 0.12 * sw; transformed.y += sin(uTime*1.9 + position.z*1.3) * 0.07 * sw;'); };
    var trunkMat = new T.MeshStandardMaterial({ map: bark, roughness: 0.9 }), fg = frondGeometry(3.6, 0.95), spots = small ? [[9.5, -3.2, 1], [-2.5, -12, 0.8]] : [[9.5, -3.2, 1], [12.5, -6.5, 1.15], [-3, -12, 0.85], [6.5, -9, 0.9]];
    spots.forEach(function (s, pi) {
      var h = (6.5 + rnd() * 2) * s[2], base = new T.Vector3(s[0], groundH(s[0], s[1]) - 0.1, s[1]), lean = (rnd() - 0.5) * 3 + (pi % 2 ? -1.6 : 1.4), top = base.clone().add(new T.Vector3(lean, h, (rnd() - 0.5) * 1.5)), mid = base.clone().add(new T.Vector3(lean * 0.2, h * 0.55, 0));
      var curve = new T.CatmullRomCurve3([base, mid, top]), tg = new T.TubeGeometry(curve, 24, 0.2 * s[2], 9, false), trunk = new T.Mesh(tg, trunkMat); trunk.castShadow = !small; scene.add(trunk);
      var nf = small ? 9 : 13, dummy = new T.Object3D(), inst = new T.InstancedMesh(fg, frondMat, nf);
      for (var i = 0; i < nf; i++) { dummy.position.copy(top); dummy.rotation.set(-0.35 + rnd() * 0.5, i / nf * TAU + rnd() * 0.3, 0); dummy.rotation.order = 'YXZ'; var sc = (0.85 + rnd() * 0.45) * s[2]; dummy.scale.set(sc, sc, sc); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix); }
      inst.castShadow = !small; inst.frustumCulled = false; scene.add(inst); palms.push(inst);
      // krzak u podstawy
      var bush = new T.InstancedMesh(fg, frondMat, 7); for (i = 0; i < 7; i++) { dummy.position.set(base.x + (rnd() - 0.5) * 0.4, base.y + 0.2, base.z + (rnd() - 0.5) * 0.4); dummy.rotation.set(-0.2 + rnd() * 0.3, i / 7 * TAU, 0); dummy.rotation.order = 'YXZ'; var bs = 0.35 + rnd() * 0.2; dummy.scale.set(bs, bs, bs); dummy.updateMatrix(); bush.setMatrixAt(i, dummy.matrix); } bush.frustumCulled = false; scene.add(bush);
    });
  }

  /* ---------- kraby 3D: chityna, szczypce, odnóża (hierarchia stawów), instancjonowane geometrie ---------- */
  function makeCrab() {
    if (!crabGeo) crabGeo = { s: new T.SphereGeometry(1, 20, 14), c: new T.CylinderGeometry(1, 1, 1, 8), k: new T.ConeGeometry(1, 1, 8),
      shell: new T.MeshPhysicalMaterial({ color: 0xc23a22, roughness: 0.32, metalness: 0.05, clearcoat: 0.9, clearcoatRoughness: 0.22, sheen: 0.6, sheenColor: new T.Color(0xff9a70) }),
      dark: new T.MeshStandardMaterial({ color: 0x8c2414, roughness: 0.5 }), eye: new T.MeshPhysicalMaterial({ color: 0x050505, roughness: 0.05, clearcoat: 1 }), belly: new T.MeshStandardMaterial({ color: 0xe9b59a, roughness: 0.6 }) };
    var G = crabGeo, g = new T.Group(), legs = [], claws = [], i, s;
    function mesh(geo, mat, sx, sy, sz, x, y, z) { var m = new T.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = !small; g.add(m); return m; }
    mesh(G.s, G.shell, 0.62, 0.3, 0.46, 0, 0.3, 0); mesh(G.s, G.shell, 0.4, 0.18, 0.3, 0, 0.42, 0.02); mesh(G.s, G.belly, 0.5, 0.1, 0.36, 0, 0.16, 0);
    for (s = -1; s <= 1; s += 2) {
      var st = mesh(G.c, G.dark, 0.022, 0.16, 0.022, s * 0.15, 0.5, 0.36); st.rotation.x = 0.3; mesh(G.s, G.eye, 0.055, 0.055, 0.055, s * 0.15, 0.6, 0.4);
      var arm = new T.Group(); arm.position.set(s * 0.52, 0.3, 0.2); g.add(arm); var up = new T.Mesh(G.c, G.shell); up.scale.set(0.05, 0.3, 0.05); up.rotation.z = s * -1.1; up.position.set(s * 0.12, 0.08, 0.1); arm.add(up);
      var cl = new T.Group(); cl.position.set(s * 0.3, 0.15, 0.3); arm.add(cl); var palm = new T.Mesh(G.s, G.shell, 1); palm.scale.set(0.2, 0.12, 0.15); palm.castShadow = !small; cl.add(palm);
      var p1 = new T.Mesh(G.k, G.dark); p1.scale.set(0.05, 0.22, 0.05); p1.rotation.set(Math.PI / 2, 0, -s * 0.35); p1.position.set(s * 0.06, 0.02, 0.18); cl.add(p1); var p2 = p1.clone(); p2.rotation.z = s * 0.35; p2.position.x = s * 0.1; cl.add(p2);
      claws.push({ arm: arm, claw: cl, s: s });
      for (i = 0; i < 4; i++) { var leg = new T.Group(); leg.position.set(s * 0.46, 0.26, -0.18 + i * 0.12); g.add(leg); var u = new T.Mesh(G.c, G.shell); u.scale.set(0.03, 0.2, 0.03); u.rotation.z = s * -1.2; u.position.set(s * 0.1, -0.03, 0); leg.add(u); var lo = new T.Group(); lo.position.set(s * 0.2, -0.08, 0); leg.add(lo); var l2 = new T.Mesh(G.c, G.dark); l2.scale.set(0.022, 0.2, 0.022); l2.rotation.z = s * 0.35; l2.position.set(s * 0.04, -0.09, 0); lo.add(l2); legs.push({ g: leg, lo: lo, s: s, i: i }); }
    }
    g.userData = { legs: legs, claws: claws }; g.scale.setScalar(0.5); return g;
  }
  function buildCrabs() {
    var n = (window.PS_CFG && PS_CFG.crabs) || (small ? 6 : 14), i; for (i = 0; i < n; i++) { var g = makeCrab(); g.visible = false; scene.add(g); crabs.push({ g: g, x: cave.x, z: cave.z + 0.8, tx: 0, tz: 0, ph: rnd(), sp: 0.9 + rnd() * 0.6, hop: 0, vis: false, life: 0, sx: 0, sy: 0, rad: 30, st: 'wait', t: -rnd() * 6, nt: 0 }); }
    var cn = (window.PS_CFG && PS_CFG.carriers) || (small ? 3 : 6); for (i = 0; i < cn; i++) { var cg = makeCrab(); cg.visible = false; scene.add(cg); carriers.push({ g: cg, crate: crate(cg), used: false }); }
  }
  function crate(g) { var m = new T.Mesh(new T.BoxGeometry(0.5, 0.32, 0.4), new T.MeshStandardMaterial({ color: 0xd1a15f, roughness: 0.8 })); m.position.set(0, 0.95, 0.1); g.add(m); return m; }
  function project(x, y, z, out) { var v = new T.Vector3(x, y, z).project(cam); out.x = (v.x * 0.5 + 0.5) * W; out.y = (-v.y * 0.5 + 0.5) * H; return out; }
  var tmp = { x: 0, y: 0 };
  function pickTarget(c) {
    for (var k = 0; k < 14; k++) { var x = -9 + rnd() * 18, z = 1.5 + rnd() * 6; project(x, groundH(x, z), z, tmp); if (tmp.x > 20 && tmp.x < W - 20 && tmp.y > H * 0.55 && tmp.y < H - 10 && o.free(tmp.x, tmp.y, 44)) { c.tx = x; c.tz = z; return true; } }
    return false;
  }
  function animateCrab(g, ph, dance, walk, dts, time) {
    var d = g.userData, a = Math.sin(ph * TAU), i;
    d.legs.forEach(function (L) { var w = Math.sin(time * (walk ? 14 : 8) + L.i * 1.4 + (L.s > 0 ? 0 : 1.6)) * (walk ? 0.45 : 0.2 * dance); L.g.rotation.z = L.s * (0.2 + 0.08 * Math.abs(a) * dance) + 0; L.g.rotation.y = w * 0.6; L.lo.rotation.z = L.s * (0.5 + Math.max(0, w) * 0.5); });
    d.claws.forEach(function (C) { var up = dance * (0.6 + 0.6 * Math.max(0, C.s * a)) ; C.arm.rotation.z = C.s * -(0.1 + up * 0.8); C.arm.rotation.x = -up * 0.5; C.claw.rotation.y = Math.sin(time * 9 + C.s) * 0.25 * dance; });
  }

  /* ---------- pył piasku i drobiny w świetle ---------- */
  function buildDust() {
    DN = small ? 180 : 420; dustPos = new Float32Array(DN * 3); dustVel = new Float32Array(DN * 3); dustLife = new Float32Array(DN); var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(dustPos, 3));
    var spr = canvasTex(64, 64, function (c) { var gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,240,200,.9)'); gr.addColorStop(1, 'rgba(255,230,170,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); });
    dustPts = new T.Points(g, new T.PointsMaterial({ map: spr, size: 0.3, transparent: true, depthWrite: false, opacity: 0.4, color: 0xefd7a0, sizeAttenuation: true })); dustPts.frustumCulled = false; scene.add(dustPts);
    for (var i = 0; i < DN; i++) dustPos[i * 3 + 1] = -99;
  }
  function puff(x, y, z, n) { for (var k = 0; k < n; k++) { var i = dustI; dustI = (dustI + 1) % DN; dustPos[i * 3] = x + (rnd() - 0.5) * 0.4; dustPos[i * 3 + 1] = y + 0.05; dustPos[i * 3 + 2] = z + (rnd() - 0.5) * 0.4; dustVel[i * 3] = (rnd() - 0.5) * 0.8; dustVel[i * 3 + 1] = 0.5 + rnd() * 0.9; dustVel[i * 3 + 2] = (rnd() - 0.5) * 0.8; dustLife[i] = 0.7 + rnd() * 0.8; } }
  Y.beat = function (b) { beatK = Math.min(1.2, 0.5 + b); lastBeat = performance.now(); };

  /* ---------- pętla ---------- */
  Y.carriers = function (list) { // kraby-nosiciele sekcji: pozycja ekranowa z gry, model 3D w scenie
    for (var i = 0; i < carriers.length; i++) { var c = carriers[i], r = list[i]; if (!r) { c.g.visible = false; continue; }
      var d = 9, v = new T.Vector3((r.x / W) * 2 - 1, -((r.y / H) * 2 - 1), 0.5).unproject(cam), dir = v.sub(cam.position).normalize(), p = cam.position.clone().add(dir.multiplyScalar(d));
      c.g.visible = true; c.g.position.copy(p); c.g.rotation.y = Math.PI + Math.atan2(r.vx || 0, 200) * 0.6; c.g.scale.setScalar(0.5 * (r.s || 1)); c.crate.visible = !!r.carry; animateCrab(c.g, ((performance.now() * 0.00213) % 1), 1, true, 0.016, performance.now() * 0.001); }
  };
  Y.ents = function () {
    var out = []; for (var i = 0; i < crabs.length; i++) { var c = crabs[i]; if (c.g.visible) out.push({ k: 'krab3d', l: c.sx - c.rad, t: c.sy - c.rad, r: c.sx + c.rad, b: c.sy + c.rad }); } return out;
  };
  Y.update = function (dt, now, bass) {
    if (!Y.ready) return; var t = now * 0.001, dts = dt * 0.001; uTime.value = t; var i;
    cam.position.set(Math.sin(t * 0.045) * 1.6 + ptr.x * 0.8, 2.7 + Math.sin(t * 0.06) * 0.15 - ptr.y * 0.3, 10 - (Math.sin(t * 0.03) * 0.5 + 0.5) * 2.2); cam.lookAt(0, 8.5 + Math.sin(t * 0.05) * 0.3, -30); cam.updateMatrixWorld();
    if (water) water.material.uniforms.time.value = t * 0.5; beatK *= Math.pow(0.04, dts);
    var beatPh = (t * 2.13) % 1;
    for (i = 0; i < crabs.length; i++) {
      var c = crabs[i]; c.t += dts;
      if (c.st === 'wait') { if (c.t > 0 && o.on && pickTarget(c)) { c.st = 'walk'; c.x = cave.x + (rnd() - 0.5); c.z = cave.z + 1.2; c.g.visible = true; } continue; }
      var dx = c.tx - c.x, dz = c.tz - c.z, d = Math.hypot(dx, dz), walking = d > 0.25;
      if (walking) { c.x += dx / d * c.sp * 1.6 * dts; c.z += dz / d * c.sp * 1.6 * dts; c.g.rotation.y += ((Math.atan2(dx, dz)) - c.g.rotation.y) * Math.min(1, dts * 6); } else { c.g.rotation.y += (0 - c.g.rotation.y) * Math.min(1, dts * 4); if (c.t > c.nt) { c.nt = c.t + 3 + rnd() * 4; pickTarget(c); } }
      var ph = (beatPh + c.ph * 0.3) % 1, hop = walking ? 0.03 : Math.abs(Math.sin(ph * Math.PI)) * (0.18 + beatK * 0.25); if (!walking && c.hop < 0.1 && hop > 0.14 && rnd() < 0.5) puff(c.x, groundH(c.x, c.z), c.z, 3); c.hop = hop;
      c.g.position.set(c.x, groundH(c.x, c.z) + hop, c.z); animateCrab(c.g, ph, walking ? 0.5 : 1, walking, dts, t + c.ph * 3);
      project(c.x, groundH(c.x, c.z) + 0.3, c.z, tmp); c.sx = tmp.x; c.sy = tmp.y; var dist = cam.position.distanceTo(c.g.position); c.rad = 0.38 * H * 1.207 / dist + 8;
      if (!o.free(c.sx, c.sy, c.rad + 6)) { c.g.visible = false; if (c.t > 0.5 && !walking) { c.st = 'wait'; c.t = -1; } } else c.g.visible = true;
    }
    for (i = 0; i < DN; i++) { if (dustLife[i] <= 0) continue; dustLife[i] -= dts; dustPos[i * 3] += dustVel[i * 3] * dts; dustPos[i * 3 + 1] += dustVel[i * 3 + 1] * dts; dustPos[i * 3 + 2] += dustVel[i * 3 + 2] * dts; dustVel[i * 3 + 1] -= 1.6 * dts; if (dustLife[i] <= 0) dustPos[i * 3 + 1] = -99; }
    dustPts.geometry.attributes.position.needsUpdate = true;
    if (comp) { if (bokeh) bokeh.uniforms.focus.value = 9; comp.render(); } else R.render(scene, cam);
  };
  Y.pointer = function (x, y) { ptr.x = x * 2 - 1; ptr.y = y * 2 - 1; };
  Y.setOn = function (v) { if (o) o.on = v; };
  Y.degrade = function () { if (!R) return; var pr = R.getPixelRatio(); if (pr > 1) { R.setPixelRatio(Math.max(1, pr - 0.25)); if (comp) comp.setPixelRatio(R.getPixelRatio()); } else if (bokeh && comp) { var idx = comp.passes.indexOf(bokeh); if (idx >= 0) comp.passes.splice(idx, 1); bokeh = null; } };
})();
