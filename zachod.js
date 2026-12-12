/* Tryb jasny: „Zatoka o zachodzie” – scena 3D w three.js (ładowana leniwie dopiero po przełączeniu na jasny).
   Kamera płynie po turkusowej wodzie ku porośniętej zielenią skale, wlatuje do jaskini, przepływa tunelem (sekcje wyłaniają się w trakcie przewijania)
   i wypływa na lagunę o zachodzie słońca: biały piasek, palmy pod światło, domki na palach.
   Niebo: three.js Sky z niskim słońcem + PMREM; woda: three.js Water z mapą normalnych; piasek i skały: tekstury PBR CC0 (Poly Haven);
   ACES, bloom, mgiełka. Źródła i licencje: README. Tekstury osadzone jako data URI (assets/wyspa-tex.js), bo WebGL nie wczyta obrazów z file://. */
(function () {
  'use strict';
  var Y = window.Zachod = { ready: false, fail: false, camZ: 0 };
  var N, T, R, scene, cam, comp, bloom, sky, water, sun, shoreMat, frondMat, camLight, exitGlow, uTime = { value: 0 }, uWind = { value: 1 };
  var FOG_W = null, FOG_C = null, dropS = null, dropR = null, dropT = 0, dropX = 0, dropZ = 0;
  var sunDir = null, FROND_G = null, tunMat = null, sandMat = null, rockMat = null, TXS = {}, aniso = 8, sunL = null, tunTex = null,  rays = [], photo = null, photoMat = null, small = false, o = null, W = 1, H = 1, ptr = { x: 0, y: 0 }, prog = 0, curP = 0, introT = 0, TAU = Math.PI * 2, rnd = Math.random, motes, moteP, MN = 0;
  /* ---------- szum i teren ---------- */
  function hash(x, z) { var h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); }
  function vnoise(x, z) { var ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz); var a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1); return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; }
  function fbm(x, z) { var v = 0, a = 0.5; for (var i = 0; i < 4; i++) { v += a * vnoise(x, z); x = x * 2.03 + 11.1; z = z * 2.03 + 5.3; a *= 0.5; } return v; }



  function loadTex(key, srgb, rep) {
    var t = new T.Texture(), img = new Image(); img.onload = function () { t.image = img; t.needsUpdate = true; }; img.src = window.__WYSPA_TEX[key];
    t.wrapS = t.wrapT = T.RepeatWrapping; if (rep) t.repeat.set(rep, rep); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso; TXS[key] = t; return t;
  }
  /* Doładowanie tekstur w wyższej rozdzielczości (2k/4k Poly Haven, CC0): scena rusza od razu z wbudowanym 1k, potem obrazy są podmieniane w miejscu */
  Y.upgrade = function () {
    // PRZYCZYNA „mrygania na czarno”: wcześniej tekstura była najpierw dispose(), a dopiero potem dostawała nowy obraz 2k/4k – przez kilka klatek GPU
    // pokazywał czarne bloki. Teraz nowa tekstura jest wgrywana do GPU z wyprzedzeniem (initTexture) i dopiero wtedy podmieniana w materiałach; stara jest zwalniana po podmianie.
    var H = window.__WYSPA_TEX_HI; if (!H || !R) return;
    var map = { sand_d: 'sand_d', sand_n: 'sand_n', sand_o: 'sand_r', rock_d: 'rock_d', rock_n: 'rock_n', rock_o: 'rock_r' }, keys = Object.keys(map), i = 0;
    function swap(oldT, nt) { [sandMat, rockMat, tunMat].forEach(function (m) { if (!m) return; ['map', 'normalMap', 'roughnessMap', 'aoMap'].forEach(function (slot) { if (m[slot] === oldT) m[slot] = nt; }); }); }
    function next() {
      if (i >= keys.length) { window.__WYSPA_TEX_HI = null; return; }
      var k = keys[i++], old = TXS[map[k]], img = new Image(); img.onload = function () {
        var go = function () {
          var nt = new T.Texture(img); nt.wrapS = nt.wrapT = T.RepeatWrapping; nt.repeat.copy(old.repeat); nt.colorSpace = old.colorSpace; nt.anisotropy = aniso; nt.generateMipmaps = true; nt.minFilter = T.LinearMipmapLinearFilter; nt.needsUpdate = true;
          try { R.initTexture(nt); } catch (e) {}
          if (/_o$/.test(k)) { var m = k[0] === 's' ? sandMat : rockMat; [m, k[0] === 'r' ? tunMat : null].forEach(function (mm) { if (mm) { mm.aoMap = nt; mm.aoMapIntensity = 1; mm.needsUpdate = true; } }); }
          else swap(old, nt);
          TXS[map[k]] = nt; if (!/_o$/.test(k)) setTimeout(function () { old.dispose(); }, 500);
          setTimeout(next, 120); };
        if (img.decode) img.decode().then(go, go); else go();
      }; img.src = H[k];
    }
    next();
  };
  function canvasTex(w, h, fn) { var c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }

  /* wyspa z piasku na końcu laguny */
  var ISLE = { x: 0, z: -112 };
  function isleH(x, z) { var dx = (x - ISLE.x) / 24, dz = (z - ISLE.z) / 15; return 2.1 * Math.exp(-(dx * dx + dz * dz)) - 0.55 + (fbm(x * 0.2, z * 0.2) - 0.5) * 0.5 + (fbm(x * 1.1, z * 1.1) - 0.5) * 0.1; }

  Y.init = function (opts) {
    o = opts; N = o.N; T = N.THREE; small = !!o.small; aniso = Math.max(1, o.aniso || 8);
    try {
      R = new T.WebGLRenderer({ canvas: o.canvas, antialias: o.msaa !== false, powerPreference: 'high-performance' });
      o.canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); }, false); o.canvas.addEventListener('webglcontextrestored', function () { renderNow(); }, false); /* utrata kontekstu: przeglądarka go odtworzy, three.js wgra zasoby ponownie */
      aniso = Math.min(aniso, R.capabilities.getMaxAnisotropy()); R.setPixelRatio(o.dpr || (small ? 1.25 : Math.min(window.devicePixelRatio || 1, 2))); if (o.shadow) { R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; } R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 0.44; R.outputColorSpace = T.SRGBColorSpace;
      scene = new T.Scene(); scene.fog = new T.FogExp2(0xf0a068, 0.0034); FOG_W = new T.Color(0xf0a068); FOG_C = new T.Color(0xb4cad4);
      cam = new T.PerspectiveCamera(50, 1, 0.3, 30000); cam.position.set(0, 1.7, 90);
      buildSky(); buildWater(); buildIsland(); buildPalms(); buildMassif(); buildBungalows(); buildMotes(); buildDrop(); buildPhoto(); lights();
      if (!small && o.post !== false) { comp = new N.EffectComposer(R); comp.addPass(new N.RenderPass(scene, cam)); comp.addPass(sanitizePass()); if (!(window.PS_CFG && PS_CFG.nobloom)) { bloom = new N.UnrealBloomPass(new T.Vector2(256, 256), 0.3, 0.7, 0.88); comp.addPass(bloom); } comp.addPass(new N.OutputPass()); if (o.aa) comp.addPass(fxaaPass()); }
      Y.resize(o.W, o.H); Y.ready = true; if (o.photoSize) Y.loadPhoto(o.photoSize);
    } catch (e) { Y.fail = true; if (window.console) console.warn('Zatoka 3D niedostępna', e); }
  };
  Y.resize = function (w, h) { W = w; H = h; if (!R) return; R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < 0.9 ? 62 : 50; cam.updateProjectionMatrix(); if (comp) comp.setSize(w, h); layoutPhoto(); renderNow(); };
  function renderNow() { if (!Y.ready || !scene) return; try { if (comp) comp.render(); else R.render(scene, cam); } catch (e) {} } // zmiana rozmiaru czyści płótno: od razu rysujemy klatkę, żeby nie mignęła pusta
  Y.setDpr = function (d) { if (!R) return; R.setPixelRatio(d); if (comp) comp.setPixelRatio(d); R.setSize(W, H, false); if (comp) comp.setSize(W, H); renderNow(); };
  Y.getDpr = function () { return R ? R.getPixelRatio() : 1; };
  Y.setProgress = function (p) { prog = Math.max(0, Math.min(1, p)); };
  Y.snap = function () { curP = prog; introT = 99; }; // natychmiastowe ustawienie kamery (testy)
  Y.pointer = function (x, y) { ptr.x = x * 2 - 1; ptr.y = y * 2 - 1; };

  /* ---------- wygładzanie krawędzi w post-processingu (renderer nie robi MSAA do bufora kompozytora): FXAA na obrazie po tonemappingu ---------- */
  // PRZYCZYNA „mrygania na czarno”: UnrealBloomPass rozmywa bufor HDR; pojedyncze piksele NaN/Inf (bardzo jasne sprite'y addytywne, odbicia słońca) rozlewają się
  // w blokach czerni na cały obszar. Ten przebieg przed bloomem obcina wartości (min/max odrzucają NaN i Inf, bez isnan, którego kompilatory D3D nie lubią) i jasność do bezpiecznego zakresu.
  function sanitizePass() {
    var scn = new T.Scene(), camO = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    var mat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); vec3 k = min(max(c.rgb, vec3(0.)), vec3(24.)); gl_FragColor = vec4(k, 1.); }' });
    scn.add(new T.Mesh(g, mat)); scn.children[0].frustumCulled = false;
    return { isPass: true, enabled: true, needsSwap: true, renderToScreen: false, setSize: function () {}, dispose: function () { g.dispose(); mat.dispose(); },
      render: function (r, write, read) { mat.uniforms.tDiffuse.value = read.texture; r.setRenderTarget(write); r.render(scn, camO); } };
  }
  function fxaaPass() {
    var scn = new T.Scene(), camO = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    var mat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tDiffuse: { value: null }, res: { value: new T.Vector2(1, 1) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform sampler2D tDiffuse; uniform vec2 res; varying vec2 vUv;' +
        'float lu(vec3 c){ return dot(c, vec3(.299, .587, .114)); }' +
        'void main(){ vec3 m = texture2D(tDiffuse, vUv).rgb, nw = texture2D(tDiffuse, vUv + vec2(-1., -1.) * res).rgb, ne = texture2D(tDiffuse, vUv + vec2(1., -1.) * res).rgb, sw = texture2D(tDiffuse, vUv + vec2(-1., 1.) * res).rgb, se = texture2D(tDiffuse, vUv + vec2(1., 1.) * res).rgb;' +
        ' float lM = lu(m), lNW = lu(nw), lNE = lu(ne), lSW = lu(sw), lSE = lu(se), lmin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lmax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));' +
        ' vec2 d = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE)); float dr = max((lNW + lNE + lSW + lSE) * .03125, .0078125), rc = 1. / (min(abs(d.x), abs(d.y)) + dr);' +
        ' d = clamp(d * rc, vec2(-8.), vec2(8.)) * res;' +
        ' vec3 a = .5 * (texture2D(tDiffuse, vUv + d * (1. / 3. - .5)).rgb + texture2D(tDiffuse, vUv + d * (2. / 3. - .5)).rgb);' +
        ' vec3 b = a * .5 + .25 * (texture2D(tDiffuse, vUv + d * -.5).rgb + texture2D(tDiffuse, vUv + d * .5).rgb);' +
        ' float lB = lu(b); gl_FragColor = vec4((lB < lmin || lB > lmax) ? a : b, 1.); }' });
    scn.add(new T.Mesh(g, mat)); scn.children[0].frustumCulled = false;
    return { isPass: true, enabled: true, needsSwap: false, renderToScreen: false, setSize: function (w, h) { mat.uniforms.res.value.set(1 / w, 1 / h); }, dispose: function () { g.dispose(); mat.dispose(); },
      render: function (r, write, read) { mat.uniforms.tDiffuse.value = read.texture; r.setRenderTarget(this.renderToScreen ? null : write); r.render(scn, camO); } };
  }

  /* ---------- niebo: niskie słońce ---------- */
  var skyMat;
  function buildSky() {
    sunDir = new T.Vector3(); sun = new T.Vector3(); sun.setFromSphericalCoords(1, T.MathUtils.degToRad(90 - 3.2), T.MathUtils.degToRad(143));
    skyMat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: sun.clone() }, uT: uTime },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vD; uniform vec3 uSun; uniform float uT;' +
        'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}' +
        'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(7.1,3.3);a*=.5;}return v;}' +
        'void main(){ vec3 d=normalize(vD); float el=clamp(d.y,0.,1.); float sd=max(dot(d,normalize(uSun)),0.);' +
        ' vec3 zen=vec3(.13,.17,.40), mid=vec3(.62,.30,.50), pink=vec3(.98,.50,.45), gold=vec3(1.,.66,.28), hor=vec3(1.,.82,.50);' +
        ' vec3 c=mix(hor,gold,smoothstep(0.,.05,el)); c=mix(c,pink,smoothstep(.03,.2,el)); c=mix(c,mid,smoothstep(.15,.45,el)); c=mix(c,zen,smoothstep(.4,.95,el));' +
        ' c+=vec3(1.,.55,.2)*pow(sd,6.)*.55+vec3(1.,.8,.5)*pow(sd,40.)*.9;' +
        ' float disc=smoothstep(.99985,.99993,sd); c=mix(c,vec3(1.,.96,.82)*3.,disc);' +
        // cirrusy: smugi rozciągnięte wzdłuż poziomu, podświetlone od spodu przez słońce
        ' vec2 q=d.xz/(el+.28)*vec2(1.6,5.); float cl=fbm(q*1.1+vec2(uT*.006,0.))*fbm(q*2.3-vec2(uT*.01,3.));' +
        ' float cir=smoothstep(.22,.62,cl)*smoothstep(.0,.07,el)*(1.-smoothstep(.55,.9,el));' +
        ' vec3 cc=mix(vec3(1.,.5,.35),vec3(1.,.82,.6),pow(sd,2.)); c=mix(c,cc*1.15,cir*.65);' +
        ' c*=mix(.55,1.,smoothstep(-.02,.06,d.y)); if(d.y<0.) c=hor*.9;' +
        ' gl_FragColor=vec4(c,1.); }' });
    var dome = new T.Mesh(new T.SphereGeometry(12000, 48, 24), skyMat); dome.renderOrder = -10; scene.add(dome);
    var pm = new T.PMREMGenerator(R), es = new T.Scene(); es.add(dome); var envRT = pm.fromScene(es); scene.add(dome); scene.environment = envRT.texture; scene.environmentIntensity = 0.9; pm.dispose();
    var halo = canvasTex(128, 128, function (c) { var g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,240,200,.9)'); g.addColorStop(0.2, 'rgba(255,180,100,.5)'); g.addColorStop(0.55, 'rgba(255,110,70,.14)'); g.addColorStop(1, 'rgba(255,100,60,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    var sp = new T.Sprite(new T.SpriteMaterial({ map: halo, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.55 })); sp.scale.setScalar(1300); sp.position.copy(sun).multiplyScalar(9000); scene.add(sp);
  }
  function lights() {
    var l = sunL = new T.DirectionalLight(0xff9a55, 4.2); sunDir.copy(sun).setY(Math.sin(T.MathUtils.degToRad(8.5))).normalize(); l.position.copy(sunDir).multiplyScalar(90); scene.add(l, l.target); // złote, ciepłe światło zachodu (cienie: słońce wyżej o kilka stopni niż tarcza, żeby cienie nie były kilometrowe)
    if (o.shadow) { var sc = l.shadow.camera; l.castShadow = true; l.shadow.mapSize.set(o.shadow, o.shadow); sc.left = -50; sc.right = 50; sc.top = 50; sc.bottom = -50; sc.near = 1; sc.far = 220; l.shadow.bias = -0.0005; l.shadow.normalBias = 0.06; l.shadow.radius = 2.5; }
    scene.add(new T.HemisphereLight(0xffb27a, 0x6a4a5a, 0.7));
    camLight = new T.PointLight(0xd6edf3, 0, 20, 1.4); scene.add(camLight); // „latarka” w tunelu (chłodna, jasna, z lekkim migotaniem)
  }

  /* ---------- woda ---------- */
  function buildWater() {
    water = new N.Water(new T.PlaneGeometry(30000, 30000), { textureWidth: small ? 256 : 512, textureHeight: small ? 256 : 512, waterNormals: loadTex('water_n', false, 1), sunDirection: sun.clone().normalize(), sunColor: 0xffa060, waterColor: 0x0a96a4, distortionScale: 2.4, fog: true, alpha: 1 });
    water.rotation.x = -Math.PI / 2; water.material.uniforms.size.value = 3.6; scene.add(water);
    // laguna za wylotem (nastrój płycizn Malediwów): turkus przechodzący z odległością w lazur, kaustyki, Fresnel wody (rf0 ok. 0,035 zamiast 0,3):
    // patrząc w dół woda jest przejrzysta i turkusowa, lustrem nieba staje się dopiero pod małym kątem
    var wf = water.material.fragmentShader, wf0 = wf;
    wf = wf.replace('void main() {', 'float lh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float ln(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(lh(i),lh(i+vec2(1,0)),f.x),mix(lh(i+vec2(0,1)),lh(i+vec2(1,1)),f.x),f.y);}\n float lcaus(vec2 p, float t){ float a=ln(p+vec2(t*.31,t*.17)), b=ln(p*1.63-vec2(t*.23,-t*.29)+3.1), c=ln(p*2.71+vec2(-t*.19,t*.21)+7.7); float v=1.-abs(a+b*.72-c*.95-.38); return pow(clamp(v,0.,1.),' + (small ? '7.' : '9.') + '); }\nvoid main() {')
      .replace('float rf0 = 0.3;', 'float lagK = smoothstep(-64.0, -80.0, worldPosition.z); float rf0 = mix(0.3, 0.035, lagK);')
      .replace('vec3 scatter = max( 0.0, dot( surfaceNormal, eyeDirection ) ) * waterColor;', 'vec3 scatter = max( 0.0, dot( surfaceNormal, eyeDirection ) ) * waterColor;\n if (lagK > 0.001) { vec2 cp = worldPosition.xz * 0.42 + surfaceNormal.xz * 0.6; float cs = lcaus(cp, time * 0.9) + 0.55 * lcaus(cp * 1.9 + 4.0, time * 1.2); float dd = smoothstep(6.0, 90.0, distance); vec3 lag = mix(vec3(0.34, 0.95, 0.86), vec3(0.03, 0.48, 0.74), dd) * (0.62 + 0.38 * theta) + vec3(1.0, 0.96, 0.82) * cs * (1.0 - dd) * 0.55; scatter = mix(scatter, lag, lagK); }');
    if (wf !== wf0 && wf.indexOf('lcaus(cp') > 0 && wf.indexOf('float lagK') > 0) { water.material.fragmentShader = wf; water.material.needsUpdate = true; }
  }

  /* ---------- wyspa z piasku + płycizna z pianą ---------- */
  function buildIsland() {
    var nx = small ? 90 : 150, nz = small ? 60 : 100, g = new T.PlaneGeometry(90, 56, nx, nz); g.rotateX(-Math.PI / 2); var p = g.attributes.position, i, dep = new Float32Array(p.count);
    for (i = 0; i < p.count; i++) { var x = p.getX(i) + ISLE.x, z = p.getZ(i) + ISLE.z, h = isleH(x, z); p.setXYZ(i, x, h, z); dep[i] = -h; }
    g.computeVertexNormals();
    var m = sandMat = new T.MeshStandardMaterial({ map: loadTex('sand_d', true, 10), normalMap: loadTex('sand_n', false, 10), roughnessMap: loadTex('sand_r', false, 10), roughness: 1, color: new T.Color(11, 10, 8.8), normalScale: new T.Vector2(1.1, 1.1), envMapIntensity: 1.4 });
    m.onBeforeCompile = function (sh) { // jasny, ciepły piasek: lekkie odszumienie koloru i podniesienie cieni (piasek z przodu nie wpada w brąz)
      sh.uniforms.uT = uTime; sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vWp; uniform float uT;\n float sh1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float sn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(sh1(i),sh1(i+vec2(1,0)),f.x),mix(sh1(i+vec2(0,1)),sh1(i+vec2(1,1)),f.x),f.y);}\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3,.59,.11))), diffuseColor.rgb, .42);\n float gr = sh1(floor(vWp.xz * 260.)); diffuseColor.rgb *= .93 + .14 * gr; /* drobne ziarno */\n float rip = sn(vWp.xz * vec2(1.3, 3.4) + vec2(uT * .04, 0.) + sn(vWp.xz * .5 + uT * .01) * 3.); diffuseColor.rgb *= .94 + .1 * smoothstep(.35, .75, rip); /* falbanki wiatrowe */\n float wetS = smoothstep(.55, .0, vWp.y + sn(vWp.xz * 1.4) * .12); diffuseColor.rgb *= 1. - .34 * wetS; /* ciemniejszy mokry pas przy brzegu */\n float gl = pow(sh1(floor(vWp.xz * 90.) + floor(uT * 2.5 + sh1(floor(vWp.xz * 90.)) * 6.)), 24.); diffuseColor.rgb += vec3(1., .9, .7) * gl * .25 * (1. - wetS); /* migotanie ziarenek */')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1., .86, .66) * .16;');
    };
    var sandMesh = new T.Mesh(g, m); sandMesh.receiveShadow = true; scene.add(sandMesh);
    var sg = g.clone(); sg.setAttribute('aDepth', new T.BufferAttribute(dep, 1)); var sp = sg.attributes.position; for (i = 0; i < sp.count; i++) { if (sp.getY(i) > 0.02) continue; }
    var sh = new T.Mesh(sg, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: uTime }, vertexShader: 'attribute float aDepth; varying float vD; varying vec3 vW; void main(){ vD=aDepth; vec4 w=modelMatrix*vec4(position.x,0.03,position.z,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'varying float vD; varying vec3 vW; uniform float uT; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} void main(){ if(vD<-0.02) discard; float d=clamp(vD,0.,2.2);' +
        ' vec3 shallow=vec3(0.52,0.96,0.88), mid=vec3(0.05,0.66,0.74); vec3 c=mix(shallow,mid,smoothstep(0.0,1.1,d)); float a=smoothstep(2.2,0.05,d)*0.8;' +
        ' float wave=sin(vW.z*2.0-uT*1.0+n(vW.xz*0.5)*5.)*0.5+0.5; float foam=smoothstep(0.1,0.0,d+wave*0.08-0.03)*(0.55+0.45*n(vW.xz*3.+uT*0.4)); c=mix(c,vec3(1.,.95,.88),clamp(foam,0.,1.)); a=max(a,clamp(foam,0.,1.)*0.9); gl_FragColor=vec4(c,a*smoothstep(0.0,0.03,d+0.02)); }' }));
    sh.renderOrder = 2; scene.add(sh);
  }

  /* ---------- masyw skalny z jaskinią i tunelem ---------- */
  function fbm3(x, y, z) { return fbm(x + y * 0.7, z + y * 1.3); }
  function smoothNormals(g) { // uśrednia normalne wierzchołków w tym samym miejscu (gładka skała zamiast płaskich ścianek)
    var p = g.attributes.position, n = g.attributes.normal, acc = {}, keys = new Array(p.count), i, k, a;
    for (i = 0; i < p.count; i++) { k = Math.round(p.getX(i) * 1e4) + '_' + Math.round(p.getY(i) * 1e4) + '_' + Math.round(p.getZ(i) * 1e4); keys[i] = k; a = acc[k] || (acc[k] = [0, 0, 0]); a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); }
    for (i = 0; i < p.count; i++) { a = acc[keys[i]]; var l = Math.hypot(a[0], a[1], a[2]) || 1; n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
    n.needsUpdate = true;
  }
  function rockGeo(r, seed, moss) {
    var g = new T.IcosahedronGeometry(r, small ? 8 : 14), p = g.attributes.position, col = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2), v = new T.Vector3(), i;
    for (i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); v.normalize();
      var big = fbm3(v.x * 2.1 + seed, v.y * 2.1, v.z * 2.1 + seed * 1.7), ridge = 1 - Math.abs(2 * fbm3(v.x * 5 + seed, v.y * 5, v.z * 5) - 1), fine = fbm3(v.x * 14 + seed, v.y * 14, v.z * 14);
      var terr = Math.floor((v.y * 0.5 + 0.5) * 7) / 7 - (v.y * 0.5 + 0.5); // tarasy skalne
      var k = 1 + (big - 0.5) * 0.95 + ridge * 0.3 + (fine - 0.5) * 0.12 + terr * 0.18;
      v.multiplyScalar(r * k); p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals(); smoothNormals(g); var nrm = g.attributes.normal;
    for (i = 0; i < p.count; i++) {
      var up = nrm.getY(i), px = p.getX(i), py = p.getY(i), pz = p.getZ(i), crev = fbm3(px * 0.7 + seed, py * 0.7, pz * 0.7), mm = moss ? Math.max(0, Math.min(1, (up - 0.1) * 3.2 + (fbm3(px * 0.9 + seed, py * 0.5, pz * 0.9) - 0.5) * 1.1)) : 0, dk = 0.75 + 0.4 * crev;
      col[i * 3] = dk * (1 - mm * 0.62); col[i * 3 + 1] = dk * (1 - mm * 0.1); col[i * 3 + 2] = dk * (1 - mm * 0.68);
      uv[i * 2] = (px + pz * 0.6) * 0.28 / Math.max(1, r * 0.12); uv[i * 2 + 1] = (py + pz * 0.4) * 0.28 / Math.max(1, r * 0.12);
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
  }

  var TUN = { r: 3.7, y: 3.1, z0: 7, z1: -64 };
  function tunFlare(a, zl) { var h = (TUN.z0 - TUN.z1) / 2, u = Math.max(0, Math.min(1, (zl - (h - 7)) / 7)); return u * u * (1.5 + 1.0 * fbm3(Math.cos(a) * 1.3 + 7, Math.sin(a) * 1.3, 2)) * (function (x) { x = Math.max(0, Math.min(1, (x + 0.55) / 0.75)); return x * x * (3 - 2 * x); })(Math.sin(a)); } // lejek wlotu (dół mniej, żeby nie wchodził w wodę)
  function tunR(a, zl) { var c = Math.cos(a), sn = Math.sin(a); return tunFlare(a, zl) + TUN.r + (fbm3(c * 1.5 + 3, sn * 1.5, zl * 0.25) - 0.5) * 1.8 + (fbm3(c * 4, sn * 4, zl * 0.9) - 0.5) * 0.55 + (fbm3(c * 10, sn * 10, zl * 2.2) - 0.5) * 0.18; }
  function tunnelTable() { // tekstura promienia tunelu (kąt × z): skały są wycinane w shaderze od środka tunelu, więc nie wystają w ściany i nie ma szczelin
    var NA = 512, NZ = 256, d = new Uint8Array(NA * NZ * 4), len = TUN.z0 - TUN.z1, i, j;
    for (j = 0; j < NZ; j++) for (i = 0; i < NA; i++) { var a = (i / (NA - 1) - 0.5) * TAU, r = tunR(a, (j / (NZ - 1) - 0.5) * len), k = (j * NA + i) * 4; d[k] = Math.max(0, Math.min(255, Math.round((r - 1.5) / 8 * 255))); d[k + 3] = 255; }
    var t = new T.DataTexture(d, NA, NZ, T.RGBAFormat); t.wrapS = T.RepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t;
  }
  function buildMassif() {
    var rm = rockMat = new T.MeshStandardMaterial({ map: loadTex('rock_d', true, 1), normalMap: loadTex('rock_n', false, 1), roughnessMap: loadTex('rock_r', false, 1), roughness: 1, vertexColors: true, color: new T.Color(2.2, 1.9, 1.6), normalScale: new T.Vector2(2.0, 2.0), envMapIntensity: 1.8 });
    tunTex = tunnelTable(); var tz0 = TUN.z1, tzl = TUN.z0 - TUN.z1, tyy = TUN.y;
    rm.onBeforeCompile = function (sh) {
      sh.uniforms.uTun = { value: tunTex }; sh.uniforms.uTz = { value: new T.Vector3(tz0, tzl, tyy) };
      sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vWp; uniform sampler2D uTun; uniform vec3 uTz;\n' + sh.fragmentShader
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n float tunAO = 1.0; { float tz = (vWp.z - uTz.x) / uTz.y; vec2 q = vWp.xy - vec2(0.0, uTz.z); float rr = 1.5 + texture2D(uTun, vec2(atan(q.y, q.x) / 6.2831853 + 0.5, clamp(tz, 0.002, 0.998))).r * 8.0; float ed = length(q) - rr; if (tz > 0.0 && tz < 1.0 && ed < 0.04) discard; if (tz >= 1.0 && ed < 0.04 && vWp.z - uTz.x - uTz.y < 5.0) discard; /* przed ścianą otwór ciągnie się dalej: bryły wokół wlotu nie zasłaniają przejścia */ float near = smoothstep(uTz.y + 4.0, uTz.y - 1.0, vWp.z - uTz.x) * step(-0.2, tz); tunAO = mix(1.0, mix(.3, 1., smoothstep(0.0, 3.6, ed)), near * step(0.9, tz) + (1. - step(0.9, tz)) * step(0.0, tz)); }')
        .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3,.59,.11))), diffuseColor.rgb, .6) * tunAO; /* AO przy krawędzi wlotu: skała ciemnieje ku otworowi */');
    };
    // tunel: wnętrze (BackSide), woda płynie dalej pod nim
    var len = TUN.z0 - TUN.z1, RS = small ? 36 : 64, tg = new T.CylinderGeometry(TUN.r, TUN.r, len, RS, small ? 60 : 140, true), p, i, col, uv;
    tg.rotateX(Math.PI / 2); p = tg.attributes.position; col = new Float32Array(p.count * 3); uv = new Float32Array(p.count * 2);
    for (i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(y, x), rr = tunR(a, z);
      p.setXYZ(i, Math.cos(a) * rr, Math.sin(a) * rr, z); var zz = z + len / 2, moss = Math.max(0, 1 - Math.abs(zz) / 10) * 0.7 + 0 * Math.max(0, 1 - Math.abs(zz - len) / 8), dk = 0.55 + 0.4 * fbm3(Math.cos(a) * 2.5 + 9, Math.sin(a) * 2.5, z * 0.5);
      var mz = Math.max(0, Math.min(1, (z - (len / 2 - 10)) / 9.5)); dk = dk + (0.95 - dk) * mz * 0.6; col[i * 3] = dk * (0.9 + 0.1 * mz) - moss * 0.2; col[i * 3 + 1] = dk * 1.0 + moss * 0.12; col[i * 3 + 2] = dk * (1.04 - 0.08 * mz) - moss * 0.18; /* chłodny szaro-niebieski kamień z zielonym mchem */ uv[i * 2] = (i % (RS + 1)) / RS * 21; uv[i * 2 + 1] = z * 0.42;
    }
    tg.setAttribute('color', new T.BufferAttribute(col, 3)); tg.setAttribute('uv', new T.BufferAttribute(uv, 2)); tg.computeVertexNormals();
    tunMat = new T.MeshStandardMaterial({ map: rm.map, normalMap: rm.normalMap, roughnessMap: rm.roughnessMap, roughness: 1, vertexColors: true, side: T.BackSide, envMapIntensity: 0.4, color: 0xdceaf0, normalScale: new T.Vector2(2.4, 2.4) });
    tunMat.userData.uIn = { value: 0 };
    tunMat.onBeforeCompile = function (sh) { // wilgoć i połysk przy wodzie + kaustyki z odbicia wody na ścianach
      sh.uniforms.uT = uTime; sh.uniforms.uIn = tunMat.userData.uIn; sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n float g0 = dot(diffuseColor.rgb, vec3(.3,.59,.11)); diffuseColor.rgb = mix(vec3(g0), diffuseColor.rgb, .1) * vec3(.9, 1., 1.06);\n float d1 = cn(vWp.xy * 2.2 + vWp.z * .5), d2 = cn(vWp.zy * 5.3 + 3.1), d3 = cn(vWp.xz * 13. + vWp.y * 3.), crk = pow(1. - abs(2. * cn(vWp.zy * 1.7 + vWp.x * .9) - 1.), 16.), crk2 = pow(1. - abs(2. * cn(vWp.xy * 3.4 + vWp.z) - 1.), 22.);\n diffuseColor.rgb *= (.72 + .55 * d1) * (.86 + .3 * d2) * (.92 + .16 * d3) * (1. - crk * .6 - crk2 * .35); /* szum wielowarstwowy, spękania i ciemniejsze zagłębienia (AO) */\n float mouth = smoothstep(' + (TUN.z0 - 10).toFixed(1) + ', ' + (TUN.z0 - 0.5).toFixed(1) + ', vWp.z); vec3 tw = texture2D(map, vMapUv).rgb * vec3(2.2, 1.9, 1.6); tw = mix(vec3(dot(tw, vec3(.3,.59,.11))), tw, .6) * (.86 + .28 * d1); diffuseColor.rgb = mix(diffuseColor.rgb, tw, mouth * .85); /* przy wlocie kolor i ton jak skała klifu: brak szwu materiału */\n diffuseColor.rgb *= mix(.55, 1., smoothstep(' + (TUN.z0 - 26).toFixed(1) + ', ' + (TUN.z0 - 3).toFixed(1) + ', vWp.z)) * mix(1., .78, smoothstep(' + (TUN.z0 - 3).toFixed(1) + ', ' + (TUN.z0 - 9).toFixed(1) + ', vWp.z) * smoothstep(' + (TUN.z0 - 20).toFixed(1) + ', ' + (TUN.z0 - 9).toFixed(1) + ', vWp.z)); /* AO: głębiej ciemniej, pierścień cienia tuż za krawędzią */').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n float mo2 = smoothstep(' + (TUN.z0 - 10).toFixed(1) + ', ' + (TUN.z0 - 0.5).toFixed(1) + ', vWp.z); reflectedLight.directDiffuse *= mix(vec3(.42, .56, .66), vec3(1.), mo2); reflectedLight.directSpecular *= mix(vec3(.6, .72, .8), vec3(.5), mo2); reflectedLight.indirectDiffuse *= 1. + mo2 * 1.5; vec3 warm = mix(vec3(1.), vec3(1.16, .56, .32), mo2) * mix(.42, 1., smoothstep(' + (TUN.z0 - 0.1).toFixed(1) + ', ' + (TUN.z0 - 3.6).toFixed(1) + ', vWp.z)); reflectedLight.directDiffuse *= warm * (1. - mo2 * .5); reflectedLight.indirectDiffuse *= warm; /* przy wlocie ton i światło jak ściana klifu (ciepły zachód), ciemniejsza fuga przy samej krawędzi */ reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.13, .26, .3) * (.55 + .45 * smoothstep(3.4, .2, vWp.y));');
      sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vWp; uniform float uT; uniform float uIn;\n float ch(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float cn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ch(i),ch(i+vec2(1,0)),f.x),mix(ch(i+vec2(0,1)),ch(i+vec2(1,1)),f.x),f.y);}\n float caus(vec2 p){ float a=cn(p+uT*.35), b=cn(p*1.7-uT*.27+3.1), c=cn(p*2.9+uT*.2+7.7); float v=1.-abs(a+b*.7-c*.9); return pow(clamp(v,0.,1.),9.); }\n' + sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n float wet = 1.0 - smoothstep(0.3, 2.8, vWp.y); roughnessFactor = mix(roughnessFactor, 0.1, wet * 0.9); roughnessFactor = mix(roughnessFactor, 0.14, smoothstep(.55, .8, cn(vWp.zy * 2.6 + vWp.x)) * .8);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float cs = caus(vWp.xz * 0.9 + vec2(vWp.y * 0.6, 0.)) + 0.6 * caus(vWp.zx * 1.6 + vec2(0., vWp.y)); totalEmissiveRadiance += vec3(1.0, 0.68, 0.34) * cs * wet * (0.4 + 0.6 * uIn) * 0.26;');
    };
    var tun = new T.Mesh(tg, tunMat); tun.position.set(0, TUN.y, (TUN.z0 + TUN.z1) / 2); scene.add(tun);
    // bryły zewnętrzne: nieregularne klify wokół tunelu i wlotu (nie wchodzą w przekrój tunelu)
    var R2 = [
      [0, 16, -6, 17, 8, 13, 1], [0, 16, -26, 17, 8, 13, 2], [0, 16, -46, 17, 8, 13, 3], [0, 15, -58, 14, 7, 9, 4],
      [-18, 7, -6, 12, 11, 13, 5], [-18, 7, -28, 12, 11, 14, 6], [-18, 7, -50, 12, 11, 13, 7], [18, 7, -6, 12, 11, 13, 8], [18, 7, -28, 12, 11, 14, 9], [18, 7, -50, 12, 11, 13, 10],
      [-9.5, 5, 5.5, 3.6, 4.2, 3.4, 11], [9.5, 5, 5.5, 3.6, 4.2, 3.4, 12], [-7.5, 10.5, 4.5, 3.8, 3.4, 3.6, 13], [7.5, 10.5, 4.5, 3.8, 3.4, 3.6, 14], [0, 13.2, 4, 7.2, 3.8, 3.8, 15],
      [-9.5, 5, -62.5, 3.6, 4.2, 3.4, 16], [9.5, 5, -62.5, 3.6, 4.2, 3.4, 17], [0, 12.8, -63, 6.5, 3.6, 3.6, 18],
      [-26, 10, 3, 11, 13, 10, 19], [27, 9, -1, 12, 12, 11, 20], [-36, 6, -22, 11, 10, 14, 21], [36, 6, -30, 11, 10, 14, 22], [-24, 5, 14, 6, 6, 5, 23], [25, 4, 13, 5, 5, 5, 24]
    ];
    for (var ra = -40; ra <= 220; ra += 18) { var rad = ra * Math.PI / 180, rs = 3.4 + 0.9 * Math.abs(Math.sin(ra * 1.7)), rimR = tunR(rad, (TUN.z0 - TUN.z1) / 2) + rs * 0.85; R2.push([Math.cos(rad) * rimR, TUN.y + Math.sin(rad) * rimR, TUN.z0 - 0.3 + 0.4 * Math.sin(ra), rs, rs * 0.95, 2.4, 41 + ra / 18, 1]); } // pierścień brył wokół wlotu: krawędź lejka jest zawsze schowana w skale
    var dummy = new T.Object3D(), veg = [], vc = 0;
    R2.forEach(function (s) {
      var gm = rockGeo(1, s[6] * 3.1, true), m = new T.Mesh(gm, rm); m.scale.set(s[3], s[4], s[5]); m.position.set(s[0], s[1], s[2]); m.rotation.y = s[6]; m.castShadow = m.receiveShadow = !!o.shadow; scene.add(m);
      if (!s[7]) { // roślinność na wierzchu (bez pierścienia wokół wlotu: tam tylko pnącza): krzaki i paprocie z liści palm w małej skali
        m.updateMatrixWorld(true); var pos = gm.attributes.position, nrm = gm.attributes.normal, n = 0, tries = 0, wv = new T.Vector3();
        while (n < (small ? 4 : 9) && tries++ < 600) { var ix = (rnd() * pos.count) | 0; if (nrm.getY(ix) < 0.6) continue; wv.fromBufferAttribute(pos, ix).applyMatrix4(m.matrixWorld); if (wv.z < 9 && wv.z > -67 && Math.hypot(wv.x, wv.y - TUN.y) < tunR(Math.atan2(wv.y - TUN.y, wv.x), wv.z - (TUN.z0 + TUN.z1) / 2) + 11) continue; veg.push([wv.x, wv.y - 0.15, wv.z, rnd() * TAU, 0.9 + rnd() * 0.8]); n++; }
      }
    });
    // krzewy na skałach + zwisające liście nad wlotem i wylotem
    var vi = new T.InstancedMesh(FROND_G, frondMat, veg.length * 3 + 40 + 260);
    veg.forEach(function (q) { for (var k = 0; k < 3; k++) { dummy.position.set(q[0], q[1], q[2]); dummy.rotation.set(-0.25 + rnd() * 0.5, q[3] + k * 2.09, 0); dummy.rotation.order = 'YXZ'; var s = q[4] * (0.8 + rnd() * 0.4); dummy.scale.set(s, s, s); dummy.updateMatrix(); vi.setMatrixAt(vc++, dummy.matrix); } });
    for (i = 0; i < 4; i++) { var zz2 = 7.2; dummy.position.set(-3.6 + i * 2.4 + rnd() * 0.5, 6.7 + rnd() * 0.4, zz2); dummy.rotation.set(1.1 + rnd() * 0.4, rnd() * 0.6 - 0.3, 0); dummy.rotation.order = 'YXZ'; var hs = 0.55 + rnd() * 0.25; dummy.scale.set(hs, hs, hs); dummy.updateMatrix(); vi.setMatrixAt(vc++, dummy.matrix); }
    // pnącza zwisające z krawędzi wlotu: zakrywają łączenie ściany i tunelu (jedna scalona geometria + listki w instancjach)
    var VN = small ? 9 : 18, vp = [], vn = [], vx = [], base = 0, hh = (TUN.z0 - TUN.z1) / 2;
    for (i = 0; i < VN; i++) {
      var va = Math.PI * (0.12 + 0.76 * (i + rnd() * 0.6) / VN), vr = tunR(va, hh) + 0.25 + rnd() * 0.35, L = 1.3 + rnd() * 2.8 * Math.sin(va), vz = TUN.z0 + 0.15 + rnd() * 0.3;
      var sx = Math.cos(va) * vr, sy = TUN.y + Math.sin(va) * vr, dx = (rnd() - 0.5) * 0.5, pts = [];
      for (var k2 = 0; k2 <= 5; k2++) { var u2 = k2 / 5; pts.push(new T.Vector3(sx + dx * u2 * u2 + Math.sin(u2 * 5 + i) * 0.08, sy - L * u2, vz + 0.12 * Math.sin(u2 * 3.1))); }
      var crv = new T.CatmullRomCurve3(pts), tb = new T.TubeGeometry(crv, small ? 8 : 14, 0.03 + rnd() * 0.015, 4, false), tp = tb.attributes.position, tn = tb.attributes.normal, ti = tb.index.array;
      for (var j2 = 0; j2 < tp.count; j2++) { vp.push(tp.getX(j2), tp.getY(j2), tp.getZ(j2)); vn.push(tn.getX(j2), tn.getY(j2), tn.getZ(j2)); }
      for (j2 = 0; j2 < ti.length; j2++) vx.push(ti[j2] + base); base += tp.count; tb.dispose();
      for (var u3 = 0.12; u3 < 1 && vc < vi.instanceMatrix.count; u3 += 0.16 + rnd() * 0.1) { var lp = crv.getPoint(u3); dummy.position.copy(lp); dummy.rotation.order = 'YXZ'; dummy.rotation.set(0.6 + rnd() * 0.9, rnd() * TAU, (rnd() - 0.5) * 0.8); var ls = 0.09 + rnd() * 0.07; dummy.scale.set(ls, ls, ls); dummy.updateMatrix(); vi.setMatrixAt(vc++, dummy.matrix); }
    }
    var vgeo = new T.BufferGeometry(); vgeo.setAttribute('position', new T.Float32BufferAttribute(vp, 3)); vgeo.setAttribute('normal', new T.Float32BufferAttribute(vn, 3)); vgeo.setIndex(vx);
    var vines = new T.Mesh(vgeo, new T.MeshStandardMaterial({ color: 0x4a5e26, roughness: 0.85 })); vines.castShadow = !!o.shadow; scene.add(vines);
    vi.count = vc; vi.frustumCulled = false; scene.add(vi);
    // wylot: ciepły blask zachodu + smugi światła (god rays) z pyłem
    var glow = canvasTex(128, 128, function (c) { var g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.5, 'rgba(255,170,90,.75)'); g.addColorStop(1, 'rgba(255,130,70,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    exitGlow = new T.Sprite(new T.SpriteMaterial({ map: glow, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); exitGlow.scale.set(16, 14, 1); exitGlow.position.set(0, TUN.y, TUN.z1 - 1.5); scene.add(exitGlow);
    var rayMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uT: uTime, uI: { value: 0 } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 vU; uniform float uT; uniform float uI; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} void main(){ float a=pow(1.-abs(2.*vU.x-1.),2.)*smoothstep(0.,.18,vU.y)*pow(1.-vU.y,.9); float fl=.55+.45*n(vec2(vU.y*9.-uT*.5,vU.x*4.)); gl_FragColor=vec4(vec3(1.,.9,.72)*a*fl*uI*.5,1.); }' });
    for (i = 0; i < 9; i++) { var pg = new T.PlaneGeometry(1.1 + (i % 3) * 0.7, 46); pg.rotateX(Math.PI / 2); var pm = new T.Mesh(pg, rayMat); pm.rotation.z = i * Math.PI / 9; pm.position.set((i % 3 - 1) * 0.5, TUN.y + (i % 2 ? 0.3 : -0.3), TUN.z1 + 22); pm.renderOrder = 3; scene.add(pm); rays.push(pm); }
    rays.mat = rayMat;
  }

  /* ---------- miejsce na zdjęcie plaży (render Patryka): płaszczyzna w tle laguny z parallaxem, wtapiana w wodę i mgłę ---------- */
  var PHOTO = { aspect: 2688 / 1152, horizon: 0.6, z: -262, gain: 1.9 }; // proporcje szer./wys., horyzont na 55% wysokości od góry
  function buildPhoto() {
    var tex = canvasTex(1536, 640, function (c, w, h) { // placeholder: odległy brzeg o zachodzie (zastąpiony przez zdjęcie z assets/plaza/)
      var hz = h * PHOTO.horizon, g = c.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, '#3b3d78'); g.addColorStop(0.45, '#c26a7a'); g.addColorStop(0.8, '#ffa760'); g.addColorStop(1, '#ffd08a'); c.fillStyle = g; c.fillRect(0, 0, w, hz);
      var sg = c.createLinearGradient(0, hz, 0, h); sg.addColorStop(0, '#f2a971'); sg.addColorStop(0.15, '#5fcfc8'); sg.addColorStop(1, '#1d8f9a'); c.fillStyle = sg; c.fillRect(0, hz, w, h - hz);
      c.fillStyle = 'rgba(58,40,60,.78)'; c.beginPath(); c.moveTo(0, hz); for (var x = 0; x <= w; x += 8) { c.lineTo(x, hz - 14 - 22 * Math.max(0, Math.sin(x * 0.006 + 1)) * Math.max(0, Math.sin(x * 0.0021)) - 5 * Math.sin(x * 0.05)); } c.lineTo(w, hz); c.fill();
    });
    photoMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uTex: { value: tex }, uA: { value: 0 }, uFog: { value: new T.Color(0xf0a068) }, uGain: { value: PHOTO.gain }, uHz: { value: PHOTO.horizon } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 vU; uniform sampler2D uTex; uniform float uA; uniform vec3 uFog; uniform float uGain; uniform float uHz; void main(){ vec4 t = texture2D(uTex, vU); float ex = smoothstep(0., .05, vU.x) * smoothstep(1., .95, vU.x); float bot = smoothstep(0., uHz * .55, 1. - vU.y - (1. - uHz) * .0) ; float low = smoothstep(0., .08, vU.y); float top = smoothstep(1., .965, vU.y); vec3 c = mix(t.rgb * uGain, uFog, .12); gl_FragColor = vec4(c, ex * low * top * uA); }' });
    var geo = new T.PlaneGeometry(1, 1); photo = new T.Mesh(geo, photoMat); photo.renderOrder = 1; scene.add(photo); layoutPhoto();
  }
  function layoutPhoto() { if (!photo) return; var d = 262, w = 2 * Math.tan(cam.fov * Math.PI / 360) * d * cam.aspect * 1.06, h = w / PHOTO.aspect; /* cały obraz bez przycinania: szerokość = szerokość widoku, horyzont ~55% wysokości */ photo.scale.set(w, h, 1); photo.userData.h = h; }
  Y.loadPhoto = function (size) { // size: '1080' | '1440' | '4k' – plik assets/plaza/plaza-<size>.js (base64); manifest.js mówi, które istnieją (brak = zostaje placeholder, bez błędów 404)
    var m = document.createElement('script'); m.src = 'assets/plaza/manifest.js'; m.onerror = function () {};
    m.onload = function () {
      var have = window.__PLAZA_SIZES || []; if (have.indexOf(size) < 0) size = have.indexOf('1440') >= 0 ? '1440' : have[0]; if (!size) return;
      var s = document.createElement('script'); s.src = 'assets/plaza/plaza-' + size + '.js'; s.onerror = function () {};
      s.onload = function () { if (!window.__PLAZA) return; var img = new Image(); img.onload = function () { var t = new T.Texture(img); t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.needsUpdate = true; photoMat.uniforms.uTex.value = t; photoMat.uniforms.uGain.value = window.__PLAZA_GAIN || PHOTO.gain; }; img.src = window.__PLAZA; };
      document.head.appendChild(s);
    };
    document.head.appendChild(m);
  };

  /* ---------- palmy pod światło ---------- */
  function frondGeometry(L, Wd) {
    var segs = 14, pos = [], uvs = [], idx = [], i;
    for (i = 0; i <= segs; i++) { var t = i / segs, y = L * t * 0.82, z = -Math.pow(t, 2) * L * 0.34 * 0.0 + 0, drop = -Math.pow(t, 2.1) * L * 0.42, w = Wd * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) * (1 - t * 0.25);
      pos.push(-w, y * 0 + drop, t * L, w, drop, t * L); uvs.push(0, t, 1, t); if (i < segs) { var a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }

  function taperedTrunk(curve, segs, rad, r0, r1) { // pień zwężający się ku górze, z rozszerzoną podstawą; v biegnie wzdłuż pnia (pierścienie kory)
    var pos = [], uv = [], idx = [], i, j, up = new T.Vector3(0, 0, 1), L = curve.getLength();
    for (i = 0; i <= segs; i++) {
      var t = i / segs, c = curve.getPoint(t), tg = curve.getTangent(t), nx = new T.Vector3().crossVectors(tg, up); if (nx.lengthSq() < 1e-4) nx.set(1, 0, 0); nx.normalize(); var ny = new T.Vector3().crossVectors(tg, nx).normalize();
      var r = r0 + (r1 - r0) * t + r0 * 0.7 * Math.exp(-t * 16);
      for (j = 0; j <= rad; j++) { var a = j / rad * TAU, cs = Math.cos(a), sn = Math.sin(a); pos.push(c.x + (nx.x * cs + ny.x * sn) * r, c.y + (nx.y * cs + ny.y * sn) * r, c.z + (nx.z * cs + ny.z * sn) * r); uv.push(j / rad, t * L * 0.22); }
      if (i < segs) for (j = 0; j < rad; j++) { var p = i * (rad + 1) + j, q = p + rad + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); }
    }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }

  function buildPalms() {
    var bark = canvasTex(256, 512, function (c, w, h) { var bg = c.createLinearGradient(0, 0, w, 0); bg.addColorStop(0, '#5a3d22'); bg.addColorStop(0.5, '#7d5a36'); bg.addColorStop(1, '#5a3d22'); c.fillStyle = bg; c.fillRect(0, 0, w, h); for (var i = 0; i < 44; i++) { var yy = i * (h / 44) + rnd() * 3; c.fillStyle = 'rgba(28,16,6,' + (0.35 + rnd() * 0.25) + ')'; c.fillRect(0, yy, w, 3 + rnd() * 3); c.fillStyle = 'rgba(200,160,110,.22)'; c.fillRect(0, yy + 6, w, 2); } for (i = 0; i < 260; i++) { c.fillStyle = 'rgba(25,14,6,' + (0.08 + rnd() * 0.14) + ')'; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 4 + rnd() * 10); } }); // pierścienie + włókna
    bark.wrapS = bark.wrapT = T.RepeatWrapping; bark.repeat.set(2, 1);
    var leaf = canvasTex(512, 1024, function (c, w, h) { c.clearRect(0, 0, w, h); c.lineCap = 'round'; c.strokeStyle = '#2b5a22'; c.lineWidth = 12; c.beginPath(); c.moveTo(w / 2, h); c.lineTo(w / 2, 0); c.stroke(); // gruba żyłka środkowa
      var NL = 24; for (var i = 0; i < NL; i++) { var y = h - i * (h / NL) - 18, len = (w / 2 - 14) * Math.sin(Math.PI * Math.min(1, (i / NL) * 0.9 + 0.1)); for (var s = -1; s <= 1; s += 2) { var g = c.createLinearGradient(w / 2, y, w / 2 + s * len, y - 50); g.addColorStop(0, '#2a6b25'); g.addColorStop(0.55, '#4f9a33'); g.addColorStop(1, '#9ad24c'); c.strokeStyle = g; c.lineWidth = 27; c.beginPath(); c.moveTo(w / 2, y); c.quadraticCurveTo(w / 2 + s * len * 0.6, y - 14, w / 2 + s * len, y - 60); c.stroke(); c.strokeStyle = 'rgba(20,50,16,.55)'; c.lineWidth = 4; c.beginPath(); c.moveTo(w / 2, y); c.quadraticCurveTo(w / 2 + s * len * 0.6, y - 14, w / 2 + s * len * 0.96, y - 58); c.stroke(); } } }); // 24 szerokich listków: wyraźne, bez cienkich kresek
    leaf.generateMipmaps = true; leaf.minFilter = T.LinearMipmapLinearFilter; leaf.anisotropy = Math.max(4, aniso);
    var direct = o.msaa !== false && (small || o.post === false); // a2c działa tylko z MSAA na ekranie (bez post-processingu)
    frondMat = new T.MeshStandardMaterial({ map: leaf, alphaTest: direct ? 0.5 : 0.42, alphaToCoverage: direct, side: T.DoubleSide, roughness: 0.5, color: 0xffffff }); // alphaToCoverage + MSAA: liście bez poszarpanych krawędzi i bez mory
    frondMat.onBeforeCompile = function (sh) { sh.uniforms.uTime = uTime; sh.uniforms.uWind = uWind; sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float sw = pow(uv.y, 1.6); float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 0.9 + instanceMatrix[3].y * 0.6; transformed.x += (sin(uTime*(0.8 + fract(ph)*0.6) + position.z*0.9 + ph) * 0.11 + sin(uTime*0.37 + ph*2.0) * 0.05) * sw * uWind; transformed.y += sin(uTime*1.5*(0.85 + fract(ph*1.3)*0.3) + position.z*1.3 + ph) * 0.06 * sw * uWind; transformed.z += sin(uTime*0.9 + ph) * 0.04 * sw * uWind;'); };
    var trunkMat = new T.MeshStandardMaterial({ map: bark, roughness: 0.9 }), fg = FROND_G = frondGeometry(3.6, 0.95), dummy = new T.Object3D();
    var spots = small ? [[-10, -108, 1], [9, -113, 1.1], [0, -118, 0.9]] : [[-12, -106, 1], [-4, -112, 1.15], [8, -108, 1], [14, -114, 0.9], [2, -120, 1.05], [-16, -116, 0.85]];
    spots.forEach(function (s, pi) {
      var gy = isleH(s[0], s[1]), h = (6.6 + rnd() * 2) * s[2], base = new T.Vector3(s[0], gy - 0.1, s[1]), lean = (pi % 2 ? -1 : 1) * (1.2 + rnd() * 1.6), top = base.clone().add(new T.Vector3(lean, h, (rnd() - 0.5) * 1.2)), mid = base.clone().add(new T.Vector3(lean * 0.2, h * 0.55, 0));
      var wph = rnd() * 6, pts = [], k; for (k = 0; k <= 5; k++) { var tk = k / 5; pts.push(new T.Vector3(base.x + lean * Math.pow(tk, 1.6) * 1.1 + Math.sin(tk * 3.4 + wph) * 0.32 * tk, base.y + h * tk, base.z + (top.z - base.z) * tk + Math.cos(tk * 2.6 + wph) * 0.22 * tk)); }
      var tcurve = new T.CatmullRomCurve3(pts); top = tcurve.getPoint(1); // naturalny, lekko falisty pień (nie łuk)
      var trunk = new T.Mesh(taperedTrunk(tcurve, 30, 10, 0.27 * s[2], 0.13 * s[2]), trunkMat); trunk.castShadow = !!o.shadow; scene.add(trunk);
      var nf = small ? 12 : 18, inst = new T.InstancedMesh(fg, frondMat, nf);
      for (var i = 0; i < nf; i++) { dummy.position.copy(top); dummy.position.y += i * 0.012; dummy.rotation.set(-0.6 + rnd() * 0.85, i * 2.39996 + rnd() * 0.25, 0); /* różne kąty opadania i kąt złoty: liście nie leżą w jednej płaszczyźnie, bez z-fightingu i moiry */ dummy.rotation.order = 'YXZ'; var sc = (0.85 + rnd() * 0.45) * s[2]; dummy.scale.set(sc, sc, sc); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix); }
      inst.frustumCulled = false; inst.castShadow = !!o.shadow; scene.add(inst);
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
      g.traverse(function (c) { if (c.isMesh && c.material !== win) c.castShadow = !!o.shadow; }); scene.add(g);
    });
  }

  /* ---------- drobiny złota w powietrzu ---------- */
  function buildMotes() {
    MN = small ? 60 : 140; moteP = new Float32Array(MN * 4); var pos = new Float32Array(MN * 3), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
    var spr = canvasTex(64, 64, function (c) { var gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,236,190,.9)'); gr.addColorStop(1, 'rgba(255,210,150,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); });
    motes = new T.Points(g, new T.PointsMaterial({ map: spr, size: 0.28, transparent: true, depthWrite: false, opacity: 0.5, color: 0xffe2b0, fog: false })); motes.frustumCulled = false; scene.add(motes);
    for (var i = 0; i < MN; i++) { moteP[i * 4] = (rnd() - 0.5) * 16; moteP[i * 4 + 1] = rnd() * 7; moteP[i * 4 + 2] = -rnd() * 30; moteP[i * 4 + 3] = rnd() * TAU; }
  }

  /* ---------- kropla wody z sufitu tunelu + kręgi na wodzie (co kilka sekund, tuż przed kamerą) ---------- */
  function buildDrop() {
    var dt = canvasTex(32, 32, function (c) { var g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(235,250,255,1)'); g.addColorStop(0.4, 'rgba(180,225,240,.6)'); g.addColorStop(1, 'rgba(180,225,240,0)'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); });
    dropS = new T.Sprite(new T.SpriteMaterial({ map: dt, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })); dropS.scale.set(0.09, 0.2, 1); dropS.visible = false; scene.add(dropS);
    var rg = new T.RingGeometry(0.7, 1, 48); rg.rotateX(-Math.PI / 2);
    dropR = new T.Mesh(rg, new T.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, fog: false })); dropR.visible = false; dropR.renderOrder = 3; scene.add(dropR);
  }
  function stepDrop(t, z, inside) {
    if (!dropS) return; if (inside < 0.3 || window.PS_CFG && window.PS_CFG.reduce) { dropS.visible = dropR.visible = false; return; }
    if (t > dropT) { dropT = t + 3.2 + Math.random() * 2.4; dropX = (Math.random() - 0.5) * 1.6; dropZ = z - 5 - Math.random() * 3; dropS.userData.t0 = t; }
    var k = (t - dropS.userData.t0) / 0.75, y0 = TUN.y + 2.6; // spadek ~0,75 s
    if (k >= 0 && k < 1) { dropS.visible = true; dropR.visible = false; dropS.position.set(dropX, y0 - k * k * (y0 - 0.2), dropZ); }
    else { dropS.visible = false; var r = (t - dropS.userData.t0 - 0.75); if (r >= 0 && r < 1.4) { dropR.visible = true; dropR.position.set(dropX, 0.06, dropZ); var s = 0.05 + r * 0.9; dropR.scale.set(s, 1, s); dropR.material.opacity = Math.pow(1 - r / 1.4, 2) * 0.22; } else dropR.visible = false; }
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
    camLight.position.copy(cam.position); camLight.intensity = inside * (30 + (Math.sin(t * 7.3) * 0.5 + Math.sin(t * 12.1 + 1.7) * 0.35 + Math.sin(t * 2.3) * 0.4) * 2.4); /* migotliwe światło */
    water.material.uniforms.time.value = t * 0.85; /* fale płyną */
    scene.fog.color.copy(FOG_W).lerp(FOG_C, inside); /* mgła w tunelu chłodna i jasna, na zewnątrz ciepła */
    stepDrop(t, z, inside);
    R.toneMappingExposure = 0.44 + inside * (small ? 0.45 : 0.62); /* mniej prześwietlenia wylotu, zwłaszcza na telefonie */ if (bloom) bloom.strength = 0.3 + sstep(-58, -66, z) * (1 - sstep(-66, -78, z)) * 0.55;
    exitGlow.material.opacity = (small ? 0.45 + inside * 0.1 : 0.7 + inside * 0.3) * sstep(-71, -55, z) * 0.8; /* gaśnie, zanim kamera do niego doleci (wcześniej biały kadr przy wylocie) */ exitGlow.scale.set(16 + (1 - sstep(-56, -64, z)) * 0, 14, 1);
    scene.fog.density = 0.0034 + inside * 0.004 * (1 - sstep(-34, -58, z) * 0.85); /* przy wylocie mgła rzednie: ostre tło plaży */
    tunMat.userData.uIn.value = inside; var tq = Math.round(inside * 20) / 20; if (tq !== Y.tq) { Y.tq = tq; document.documentElement.style.setProperty('--j-tun', tq); } /* karty: w tunelu trochę mocniejsze szkło (kontrast), na plaży bardziej przejrzyste */
    rays.mat.uniforms.uI.value = inside * (0.6 + 0.4 * sstep(-30, -58, z)); motes.material.opacity = 0.5 + inside * 0.45;
    water.material.uniforms.distortionScale.value = 2.4; water.material.uniforms.waterColor.value.setHex(inside > 0.5 ? 0x08707c : 0x0a96a4); water.material.uniforms.waterColor.value.lerp(new T.Color(0x0a96a4), 1 - inside);
    if (photo) { photo.position.set(cam.position.x * 0.88, cam.position.y + (PHOTO.horizon - 0.5) * photo.userData.h, PHOTO.z); photoMat.uniforms.uA.value = sstep(0.8, 0.9, curP); }
    for (var i = 0; i < MN; i++) { var a = moteP[i * 4 + 3] + t * 0.15; motes.geometry.attributes.position.setXYZ(i, cam.position.x + moteP[i * 4] + Math.sin(a) * 0.6, 0.6 + ((moteP[i * 4 + 1] + t * 0.12 * (1 + (i % 3))) % 7), z + moteP[i * 4 + 2]); }
    motes.geometry.attributes.position.needsUpdate = true;
    if (sunL && sunL.castShadow) { var tz = Math.round((z - 22) / 4) * 4; sunL.target.position.set(0, 3, tz); sunL.position.copy(sunDir).multiplyScalar(90).add(sunL.target.position); sunL.target.updateMatrixWorld(); sunL.position.x += Math.sin(t * 0.13) * 5; } else if (sunL) sunL.intensity = 4.2 + Math.sin(t * 0.7) * 0.15; // cienie delikatnie wędrują; mapa cieni podąża za kamerą (skok co 4 m, bez migotania)
    if (comp) comp.render(); else R.render(scene, cam);
  };
  Y.state = function () { return { uA: photoMat.uniforms.uA.value, w: photoMat.uniforms.uTex.value.image && photoMat.uniforms.uTex.value.image.width, pos: photo.position.toArray(), scale: photo.scale.toArray(), cam: cam.position.toArray(), curP: curP }; }; // podgląd stanu (testy)
  Y.degrade = function () { var d = Y.getDpr(); if (d > 1) Y.setDpr(Math.max(1, d - 0.25)); else if (bloom && comp) { var k = comp.passes.indexOf(bloom); if (k >= 0) comp.passes.splice(k, 1); bloom = null; } };
})();
