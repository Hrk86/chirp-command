/* Chirp Chase · gfx.js
   The 3D scene: planet, sky, satellites, markers, beams, and the finishing pass. Everything here follows the state in CC.G. */
(function () {
'use strict';
const { TAU, clamp, lerp, smooth, frac, rng } = CC.u, K = CC.K, R = K.R, ALT = K.ALT, Sh = CC.shaders;
const gfx = CC.gfx = { VW: 1, VH: 1 };
if (window.__CC_TEST) setTimeout(() => { gfx.rcs = rcs; }, 0);

let renderer, scene, camera, earth, earthMat, atmoMat, hemi, sunLight, chirpLight, ghostSp, noAisTag;
const aisTags = [], boxTags = [], rfTags = [], duoTags = [], dkTags = [], telTags = [], spTags = [], rfKind = { nav: [], atc: [], tv: [] }, ripples = [], upLines = [], pingLines = [], waves = [], packets = [], burnFx = [], crowdFx = [], ashFx = [], fountFx = [], dartFx = [], bogeyShell = [], finDots = [], koFlame = []; let laneTag, burnFall = 0, ashGlow = null, bogeyCore = null, jamHalo = null, finRing = null, finRing2 = null, finA = 0, koBoost = null, koSpark = null, koTag = null, koPad = null, koDeck = null, koPosed = false;
let rig, satG, ship = null, shipSig = '', beamCol = 0xffb52e, zoneBand, beamG, footMat, edgeMat, coneMat, guideMat, zoneMat, sweep, sweepMat, pressLine, pressMat;
let lockLine, lockMat, bogeyG, bogeyPlume, bogeyLight, stars, starMat, sunCore, sunGlow, sunStreak, streaks, streakPos, glowTex;
let baseFov = 70, lightningT = 1, lapGate, gateMat, gateLabel, gateN = 0;
const pbr = [], debrisPool = [], intPool = [], stalkPool = [], ribbons = [], markers = [], rings = [], cdPool = [], eventLabels = {}, amb = { kind: null, next: -1, t: 0, lastT: 0, lastS: 0, n: 0 };
const plumes = [], T = { fp: new THREE.Vector3(), fl: new THREE.Vector3(), ip: new THREE.Vector3(), il: new THREE.Vector3() }, post = { on: false }, Q = { dpr: 1, bloom: true, acc: 0, n: 0, warm: 0, fixed: false };
const COL = { chirp: 0xffb52e, bogey: 0xff3d6a, link: 0x4dffb5, good: 0x7dff9a, event: 0xff6a3c };

/* Put an object ds ahead of the player along the orbit, at cross-track x and altitude alt. Returns the angle round the planet. */
/* Where things are drawn. The planet is turned so that the ground under your satellite is always the top of the sphere (CX is your cross-track position),
   and everything else sits on that sphere by how far ahead and how far to the side it is. Over the original corridor this is the flat picture it always was;
   over a wide field the ground no longer falls away under markers at the edges. */
/* Side thrusters. Nothing banks up here, because there is no air to bank on: the satellite is pushed sideways by a short burst of cold gas,
   coasts, and is stopped by a burst from the other side. The body holds its attitude on its reaction wheels the whole time; a burst nudges it
   a little, because no thruster pushes exactly through the middle, and the wheels take that out again. */
const rcs = { L: [], R: [], lamp: [], flare: 0, pv: 0, a: 0, kick: 0, kv: 0, emit: 0 }, RCS_T = .36;
let CX = 0, aheadB = 0, camLean = 0, atmoMesh = null, ghostOn = 0, holo = null, holoK = 0, heroLight = null;
const koGlow = [], KO_Z0 = 230;   // how far behind the release point the launch site lies
const ghostRib = [], repTags = [], GH_N = 50, GH_DS = 14, ghostP = { position: new THREE.Vector3() };
function ahead(o, ds, x, alt) {
  const a = ds / R, b = aheadB = (x - CX) / R, rr = R + alt, cb = Math.cos(b);
  o.position.set(CX + rr * Math.sin(b), rr * cb * Math.cos(a) - R, -rr * cb * Math.sin(a));
  return a;
}
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), c); return new THREE.CanvasTexture(c); };
function dataTex(b, repeatT, aniso, mips) {
  const t = new THREE.DataTexture(b.data, b.w, b.h, THREE.RGBAFormat);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = repeatT ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = mips === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.generateMipmaps = mips !== false;
  t.anisotropy = aniso || 1; t.needsUpdate = true; return t;
}
function spr(color, size, opacity) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: opacity == null ? 1 : opacity, fog: false }));
  s.scale.setScalar(size); return s;
}
const labels = [];
function labelTex(lines, color) {
  return canvasTex(256, 64, g => {
    g.clearRect(0, 0, 256, 64); g.textAlign = 'center'; g.fillStyle = color; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 6;
    g.font = '600 26px "IBM Plex Mono", ui-monospace, Menlo, monospace'; g.fillText(lines[0], 128, lines[1] ? 28 : 40);
    if (lines[1]) { g.font = '500 17px "IBM Plex Mono", ui-monospace, Menlo, monospace'; g.fillText(lines[1], 128, 52); }
  });
}
function mkLabel(lines, color) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(lines, color), transparent: true, depthWrite: false, fog: false }));
  s.scale.set(22, 5.5, 1); labels.push({ s, lines, color }); return s;
}
function redrawLabels() { for (const l of labels) { const old = l.s.material.map; l.s.material.map = labelTex(l.lines, l.color); if (old) old.dispose(); } }
/* Metal and foil are shaded in linear light and converted for the screen at the end, unlike the rest of the scene, which is authored in screen colours. */
const std = (o) => {
  const m = new THREE.MeshStandardMaterial(Object.assign({ fog: false }, o));
  m.color.convertSRGBToLinear(); if (m.map) m.map.encoding = THREE.sRGBEncoding;
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n\tgl_FragColor.rgb = pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(0.4545));'); };
  pbr.push(m); return m;
};
const lineGeo = pts => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([].concat.apply([], pts), 3)); return g; };

/* ================= setup ================= */
gfx.init = function (canvas) {
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { return false; }
  gfx.renderer = renderer;
  const coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  Q.dpr = window.__CC_TEST ? 1 : Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2); Q.fixed = !!window.__CC_TEST;
  renderer.setPixelRatio(Q.dpr);
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x010305);
  scene.fog = new THREE.Fog(0x4d9ebd, 130, 430);
  camera = new THREE.PerspectiveCamera(70, 1, .5, 16000);
  hemi = new THREE.HemisphereLight(0x0a1018, 0x6fb0c8, .8); scene.add(hemi);       // dark sky above, earthshine from below
  sunLight = new THREE.DirectionalLight(0xfff2e0, 2.2); scene.add(sunLight);
  chirpLight = new THREE.PointLight(COL.chirp, 0, 40); scene.add(chirpLight);
  ['a', 'c0', 'c1', 'l0', 'l1', 'v', 'sun', 'up'].forEach(k => T[k] = new THREE.Vector3());
  T.col = new THREE.Color(); T.col2 = new THREE.Color();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  glowTex = canvasTex(64, 64, g => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.22, 'rgba(255,255,255,.55)'); gr.addColorStop(.6, 'rgba(255,255,255,.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  const streakTex = canvasTex(256, 32, g => { const gr = g.createLinearGradient(0, 0, 256, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 32); const gv = g.createLinearGradient(0, 0, 0, 32); gv.addColorStop(0, 'rgba(0,0,0,1)'); gv.addColorStop(.5, 'rgba(0,0,0,0)'); gv.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = gv; g.fillRect(0, 0, 256, 32); });

  /* --- reflections for the metal and foil: a tiny painted sky with the Earth below and the sun in it --- */
  try {
    const env = canvasTex(256, 128, g => {
      g.fillStyle = '#010305'; g.fillRect(0, 0, 256, 128);
      const gr = g.createLinearGradient(0, 56, 0, 128); gr.addColorStop(0, '#9fe0ee'); gr.addColorStop(.12, '#3f96b0'); gr.addColorStop(1, '#12404f'); g.fillStyle = gr; g.fillRect(0, 60, 256, 68);
      const sg = g.createRadialGradient(96, 34, 0, 96, 34, 26); sg.addColorStop(0, '#ffffff'); sg.addColorStop(.25, '#fff0d0'); sg.addColorStop(1, 'rgba(255,240,208,0)'); g.fillStyle = sg; g.fillRect(60, 0, 80, 70);
    });
    env.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(env).texture; pm.dispose();
  } catch (e) {}

  /* --- planet: a band of the sphere under the flight path. Its surface repeats three times round, one repeat per orbit --- */
  earth = new THREE.Group(); earth.position.y = -R; earth.rotation.order = 'ZYX'; scene.add(earth);   // spun about its pole first, then rolled under you
  const bandGeo = new THREE.SphereGeometry(R, 320, 48, 0, TAU, Math.PI / 2 - K.BAND / 2, K.BAND); bandGeo.rotateZ(Math.PI / 2);
  const noise = CC.bakeNoise(), P = CC.PLACES;
  earthMat = new THREE.ShaderMaterial({
    uniforms: { tData: { value: dataTex(CC.bakeData(), false, aniso) }, tNoise: { value: dataTex(noise, true, aniso) }, tNoiseL: { value: dataTex(noise, true, 1, false) }, tWave: { value: dataTex(CC.bakeWave(), true, aniso) },
      uTime: { value: 0 }, uFlash: { value: new THREE.Vector3() }, uSw: { value: new THREE.Vector4() }, uSwOn: { value: 0 }, uFr: { value: new THREE.Vector4() }, uFrP: { value: new THREE.Vector4(0, 0, 0, 1) },
      uHur: { value: new THREE.Vector2(P.cyclone.x, P.cyclone.f * K.LAP) }, uFire: { value: new THREE.Vector2(P.fire.x, P.fire.f * K.LAP) },
      uVol: { value: new THREE.Vector2(P.volcano.x, P.volcano.f * K.LAP) }, uCity: { value: new THREE.Vector2(P.city.x, P.city.f * K.LAP) }, uTown: { value: new THREE.Vector2(P.town.x, P.town.f * K.LAP) }, uErupt: { value: new THREE.Vector2(1, 0) }, uFar: { value: new THREE.Vector4(0, 1, 0, 0) }, uDim: { value: 0 }, uWx: { value: new THREE.Vector3() }, uGrow: { value: 1 } },
    vertexShader: Sh.earthVert, fragmentShader: Sh.earthFrag, fog: false });
  earth.add(new THREE.Mesh(bandGeo, earthMat));
  earth.add(new THREE.Mesh(new THREE.SphereGeometry(R - 12, 96, 64), new THREE.ShaderMaterial({ uniforms: { tNoise: earthMat.uniforms.tNoise, tNoiseL: earthMat.uniforms.tNoiseL, uFar: earthMat.uniforms.uFar }, vertexShader: Sh.capVert, fragmentShader: Sh.capFrag, fog: false })));   // the rest of the planet, beyond the mapped band: only the finale's camera ever gets far enough away to see it
  atmoMat = new THREE.ShaderMaterial({
    uniforms: { uCenter: { value: new THREE.Vector3(0, -R, 0) }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uF: { value: 0 }, uFarW: { value: new THREE.Vector4(0, 1, 0, 0) } },
    vertexShader: Sh.atmoVert, fragmentShader: Sh.atmoFrag, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const atmo = atmoMesh = new THREE.Mesh(new THREE.SphereGeometry(R + 90, 96, 48), atmoMat); atmo.position.y = -R; scene.add(atmo);

  /* --- sky --- */
  {
    const r = rng(8), pos = [], col = [];
    for (let i = 0; i < 2600; i++) {
      let u = r() * 2 - 1; const a = r() * TAU;
      if (i % 3 === 0) u = (r() + r() + r() - 1.5) * .22;      // a denser band, like the Milky Way
      const q = Math.sqrt(1 - u * u), k = .3 + .7 * Math.pow(r(), 3.5);
      const x = q * Math.cos(a), y = u, z = q * Math.sin(a), c = Math.cos(1), s = Math.sin(1);
      pos.push(7000 * (x * c - y * s), 7000 * (x * s + y * c), 7000 * z); col.push(k, k * (.95 + .1 * r()), k * (.92 + .2 * r()));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    starMat = new THREE.PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false });
    stars = new THREE.Points(geo, starMat); stars.renderOrder = -3; scene.add(stars);
    sunGlow = spr(0xffe2b8, 5200, .5); sunCore = spr(0xffffff, 620, 1);
    sunStreak = new THREE.Sprite(new THREE.SpriteMaterial({ map: streakTex, color: 0xffd9a8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .5, fog: false })); sunStreak.scale.set(11000, 260, 1);
    [sunGlow, sunStreak, sunCore].forEach(s => { s.renderOrder = -2; scene.add(s); });
  }

  buildPlayer(); buildBogey(); buildMarkers(); buildPools(); buildAmbient();

  /* --- speed streaks, only while the thruster is lit --- */
  {
    const N = 60; streakPos = new Float32Array(N * 6);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
    streaks = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xcfeef5, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    streaks.frustumCulled = false; streaks.userData = { z: new Float32Array(N), x: new Float32Array(N), y: new Float32Array(N) };
    for (let i = 0; i < N; i++) { streaks.userData.z[i] = -Math.random() * 700; streaks.userData.x[i] = (Math.random() * 2 - 1) * 110; streaks.userData.y[i] = ALT - 14 + Math.random() * 40; }
    scene.add(streaks);
  }
  buildPost();
  if (document.fonts && document.fonts.load) document.fonts.load('600 26px "IBM Plex Mono"').then(redrawLabels).catch(() => {});
  return true;
};

/* ----- your satellite: a five-panel wing, solar cells on top and the radar array underneath, a slim foil-wrapped body and a mast ----- */
function buildPlayer() {
  const r = rng(21);
  const solarTex = canvasTex(256, 256, g => {
    g.fillStyle = '#9aa4b2'; g.fillRect(0, 0, 256, 256);                                   // silver frame
    for (let by = 0; by < 2; by++) for (let bx = 0; bx < 2; bx++) {                        // four cell blocks to a panel
      const ox = 8 + bx * 124, oy = 8 + by * 124;
      for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) { const v = r(); g.fillStyle = 'rgb(' + (8 + v * 8 | 0) + ',' + (13 + v * 12 | 0) + ',' + (26 + v * 24 | 0) + ')'; g.fillRect(ox + x * 29 + 1, oy + y * 23 + 1, 27, 21); }
      g.fillStyle = 'rgba(190,200,215,.5)'; for (let x = 0; x < 4; x++) { g.fillRect(ox + x * 29 + 9, oy, .8, 116); g.fillRect(ox + x * 29 + 19, oy, .8, 116); }
    }
  });
  const arrayTex = canvasTex(128, 128, g => { g.fillStyle = '#c9ced4'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#b3bac3'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) g.fillRect(x * 16 + 3, y * 16 + 3, 10, 10); g.strokeStyle = '#858e9a'; g.lineWidth = 2; g.strokeRect(1, 1, 126, 126); });
  const foilN = dataTex(CC.bakeFoil(), true, 1);
  const M = gfx.mats = {
    gold: std({ color: 0xd9a441, metalness: 1, roughness: .34, normalMap: foilN, normalScale: new THREE.Vector2(.6, .6) }),
    cells: std({ color: 0x9fb0cc, map: solarTex, metalness: .1, roughness: .66 }),
    array: std({ color: 0xffffff, map: arrayTex, metalness: .15, roughness: .7 }),
    silver: std({ color: 0xb9c1cc, metalness: .6, roughness: .6 }),
    dark: std({ color: 0x2a2d35, metalness: .85, roughness: .42 }),
    stealth: std({ color: 0x30333c, metalness: .9, roughness: .36 }),
    glass: std({ color: 0x07090d, metalness: 1, roughness: .08 }),
    redCells: std({ color: 0x8a5560, map: solarTex, metalness: .6, roughness: .25 }),
    scrap: std({ color: 0x9ea2aa, metalness: .9, roughness: .38 })
  };
  rig = new THREE.Group(); scene.add(rig);
  satG = new THREE.Group(); satG.position.y = ALT; rig.add(satG);
  for (const side of ['L', 'R']) for (let i = 0; i < 8; i++) { const s = spr(0xe4f0ff, 1, 0); s.visible = false; rig.add(s); rcs[side].push({ s, age: 9, pw: 0, j: 0 }); }   // the side thrusters' gas
  for (let i = 0; i < 2; i++) { const s = spr(0xffffff, 1, 0); s.visible = false; rig.add(s); rcs.lamp.push(s); }
  beamG = new THREE.Group(); rig.add(beamG);
  lockMat = new THREE.LineBasicMaterial({ color: COL.chirp, transparent: true, opacity: .8, fog: false });
  lockLine = new THREE.Line(lineGeo([[0, 0, 0], [0, 0, -1]]), lockMat); lockLine.frustumCulled = false; lockLine.visible = false; scene.add(lockLine);
  gfx.setShip();
}
/* Put the chosen airframe, modules and livery on the rig, and redraw the swath to the loadout's width. Called when the loadout changes. */
gfx.setShip = function () {
  const L = CC.L, st = CC.store || {}, lv = CC.coldLiv ? Object.assign({}, st.livery, { name: 'CHIRP', num: '01' }) : st.livery || {}, sig = [L.ship, L.mods.join('+'), lv.foil, lv.accent, lv.name, lv.num, CC.lend || st.wing || ''].join('|');
  if (sig === shipSig) { if (ship) ship.setDamage(CC.dmgOf(CC.store)); return; } shipSig = sig;   // same satellite: only its damage may have changed in the hangar
  if (ship) ship.dispose();
  ship = gfx.ship = CC.buildShip(L.ship, { livery: lv, mods: L.mods, wing: CC.lend || CC.store.wing }); ship.setDamage(CC.dmgOf(CC.store));   // a sensor wingman flies where the radar twin would
  satG.add(ship.root);
  plumes.length = 0;
  for (const p of ship.plumes) { const a = spr(0x7fe6ff, 1, 0), b = spr(0xffffff, 1, 0); a.position.copy(p); a.position.z += .45; b.position.copy(p); ship.root.add(a, b); plumes.push({ a, b }); }

  if (!gfx.bm) gfx.setBeam({ half: L.swHalf, near: K.SW_NEAR, far: K.SW_FAR, mid: K.SW_MID }, COL.chirp);
};
/* The radar footprint on the ground. Each imaging mode has its own shape and colour: Strip a medium amber rectangle, Spot a small violet square, Scan a wide white one. */
gfx.setBeam = function (bm, color) {
  gfx.bm = bm; beamCol = color;
  while (beamG.children.length) { const c = beamG.children[0]; beamG.remove(c); c.geometry.dispose(); c.material.dispose(); }
  const gy = d => -d * d / (2 * R) + .6;
  const xl = K.SW_OFF - bm.half, xr = K.SW_OFF + bm.half;
  const Pq = [[xl, gy(bm.near), -bm.near], [xr, gy(bm.near), -bm.near], [xr, gy(bm.far), -bm.far], [xl, gy(bm.far), -bm.far]];
  const quad = p => lineGeo([p[0], p[1], p[2], p[0], p[2], p[3]]);
  const add = (o) => { o.frustumCulled = false; beamG.add(o); return o; };
  const flatMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  footMat = flatMat(color, .05); add(new THREE.Mesh(quad(Pq), footMat));
  edgeMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: .95, fog: false });
  add(new THREE.Line(lineGeo(Pq.concat([Pq[0]])), edgeMat));
  zoneMat = flatMat(COL.good, .1);                                                   // the green band of the power needle, drawn on the ground; it slides with the band
  zoneBand = add(new THREE.Mesh(quad([[xl, 0, 0], [xr, 0, 0], [xr, 0, -1], [xl, 0, -1]]), zoneMat));
  sweepMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false, depthWrite: false });
  sweep = add(new THREE.Mesh(quad([[xl, .25, .9], [xr, .25, .9], [xr, .25, -.9], [xl, .25, -.9]]), sweepMat));
  const apex = [0, ALT - .4, 0], cone = [];
  for (let i = 0; i < 4; i++) cone.push(apex, Pq[i], Pq[(i + 1) % 4]);
  coneMat = flatMat(color, .035); add(new THREE.Mesh(lineGeo(cone), coneMat));
  const gp = []; for (let d = bm.far; d <= 360; d += 12) gp.push([K.SW_OFF, gy(d), -d]);
  guideMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: .3, fog: false });
  add(new THREE.Line(lineGeo(gp), guideMat));
  const nd = Math.max(4, Math.round(bm.half * 2 / 3)), dash = []; for (let i = 0; i < nd; i++) { const a = xl + (xr - xl) * (i + .15) / nd, b = xl + (xr - xl) * (i + .85) / nd; dash.push([a, 0, 0], [b, 0, 0]); }
  pressMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .7, fog: false });
  pressLine = add(new THREE.LineSegments(lineGeo(dash), pressMat));
};

/* ----- the bogey: a dark inspector satellite ----- */
function buildBogey() {
  const M = gfx.mats;
  bogeyG = new THREE.Group(); scene.add(bogeyG);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 4.4, 8), M.stealth); body.rotation.x = Math.PI / 2; bogeyG.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 12), M.glass); nose.position.z = -2.3; bogeyG.add(nose);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, .07, 6, 24), new THREE.MeshBasicMaterial({ color: COL.bogey, fog: false })); ring.position.z = -1.7; bogeyG.add(ring);
  [-1, 1].forEach(sd => {
    const w = new THREE.Mesh(new THREE.BoxGeometry(6.4, .08, 2.4), M.redCells); w.position.set(sd * 4.9, 0, .4); w.rotation.z = sd * .16; bogeyG.add(w);
    const st = new THREE.Mesh(new THREE.BoxGeometry(1.4, .12, .2), M.dark); st.position.set(sd * 1.9, 0, .4); bogeyG.add(st);
  });
  const noz = new THREE.Mesh(new THREE.CylinderGeometry(.5, .8, .9, 12), M.dark); noz.rotation.x = Math.PI / 2; noz.position.z = 2.6; bogeyG.add(noz);
  bogeyPlume = spr(0xff8a4a, 7, 1); bogeyPlume.position.set(0, 0, 4.2); bogeyG.add(bogeyPlume);
  bogeyLight = spr(COL.bogey, 5, 1); bogeyLight.position.set(0, 1.6, 0); bogeyG.add(bogeyLight);
  /* What is under the shell (The long chase, after the second tag): a faceted dark core with one pale ring, half the size. Everything above is the shell and comes off. */
  bogeyG.children.forEach(c => { if (c !== bogeyPlume && c !== bogeyLight) bogeyShell.push(c); });
  bogeyCore = new THREE.Group(); { const c1 = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 0), M.stealth); c1.scale.set(.8, .7, 1.9); bogeyCore.add(c1);
    const rg = new THREE.Mesh(new THREE.TorusGeometry(.95, .06, 6, 20), new THREE.MeshBasicMaterial({ color: 0xd8c8ff, fog: false })); rg.position.z = -.5; bogeyCore.add(rg);
    for (const sd of [-1, 1]) { const fin = new THREE.Mesh(new THREE.BoxGeometry(1.9, .05, .9), M.dark); fin.position.set(sd * 1.5, 0, .9); fin.rotation.z = sd * .5; bogeyCore.add(fin); } }
  bogeyCore.visible = false; bogeyG.add(bogeyCore);
  jamHalo = spr(0xff3df0, 1, 0); jamHalo.visible = false; bogeyG.add(jamHalo);
  for (let i = 0; i < 3; i++) { const g = new THREE.Group(), cone = new THREE.Mesh(new THREE.ConeGeometry(.42, 3.4, 6), new THREE.MeshBasicMaterial({ color: 0xff4a5a, fog: false })); cone.rotation.x = Math.PI / 2; g.add(cone);   // a dart: a small red arrow, point towards you
    const gl = spr(0xff3b5c, 5, .9); g.add(gl); g.visible = false; scene.add(g); dartFx.push(g); }
  bogeyG.scale.setScalar(1.5);
}

/* ----- target markers and the downlink ring: pooled, placed each frame ----- */
function buildMarkers() {
  const flat = g => { g.rotateX(-Math.PI / 2); return g; };
  const GEO = { ring: flat(new THREE.RingGeometry(5.6, 6.3, 40)), pillar: new THREE.CylinderGeometry(.14, .14, 12, 5), gem: new THREE.OctahedronGeometry(1.6, 0), tile: flat(new THREE.PlaneGeometry(11, 11)) };
  const tileMat = new THREE.MeshBasicMaterial({ color: 0x8a4dff, transparent: true, opacity: .42, depthWrite: false, fog: false, side: THREE.DoubleSide });   // not additive: it has to stay violet over white cloud
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: COL.chirp, transparent: true, opacity: .9, fog: false, blending: THREE.AdditiveBlending, depthWrite: false });
    const pillar = new THREE.Mesh(GEO.pillar, mat); pillar.position.y = 6.5; g.add(pillar);
    const gem = new THREE.Mesh(GEO.gem, mat); gem.position.y = 14; g.add(gem);
    const ring = new THREE.Mesh(GEO.ring, mat); ring.position.y = .6; g.add(ring);
    const lm = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, fog: false });
    const sqr = new THREE.LineLoop(lineGeo([[-5.5, .7, -5.5], [5.5, .7, -5.5], [5.5, .7, 5.5], [-5.5, .7, 5.5]]), lm); sqr.visible = false; g.add(sqr);          // Spot: a small square
    const wide = new THREE.LineLoop(lineGeo([[-21, .7, -17], [21, .7, -17], [21, .7, 17], [-21, .7, 17]]), lm); wide.visible = false; g.add(wide);       // Scan: a wide box round the cluster
    g.traverse(o => { o.frustumCulled = false; });
    const tile = new THREE.Mesh(GEO.tile, tileMat); tile.position.y = .5; tile.visible = false; tile.frustumCulled = false; g.add(tile);                                  // Spot: the square is filled, so it reads as a violet square from far off
    g.visible = false; scene.add(g); markers.push({ g, mat, gem, ring, lm, sqr, wide, tile });
  }
  eventLabels.cyclone = mkLabel(['HURRICANE', 'IMAGE THE EYE'], '#ff8a5c'); eventLabels.fire = mkLabel(['WILDFIRE', 'MAP THE BURN'], '#ff8a5c');
  eventLabels.volcano = mkLabel(['VOLCANO', 'MAP THE LAVA'], '#ff8a5c'); eventLabels.city = mkLabel(['NIGHT CITY', 'IMAGE THE PORT'], '#ff8a5c');
  for (let i = 0; i < 6; i++) { const l = mkLabel(['AIS'], '#8ff0c8'); l.scale.set(26, 6.5, 1); aisTags.push(l); }   // a ship that says who it is
  for (let i = 0; i < 2; i++) { const l = mkLabel(['SEARCH BOX', 'SCAN IT'], '#f2f6f8'); l.scale.set(30, 7.5, 1); boxTags.push(l); }
  noAisTag = mkLabel(['NO AIS'], '#ff3b5c'); noAisTag.scale.set(30, 7.5, 1);
  for (let i = 0; i < 3; i++) { const l = mkLabel(['UPLINK', 'IMAGE IT'], '#ffb52e'); l.scale.set(30, 7.5, 1); rfTags.push(l); }   // a transmitter that answers the bogey
  [['nav', 'SHIP RADAR'], ['atc', 'AIRPORT RADAR'], ['tv', 'TV MAST']].forEach(([k, name]) => { for (let i = 0; i < 3; i++) { const l = mkLabel([name, 'NOT OURS'], '#a9b8c0'); l.scale.set(30, 7.5, 1); rfKind[k].push(l); l.visible = false; scene.add(l); } });
  /* radio on the ground: three rings spreading from every transmitter the listening satellite has heard */
  { const geo = new THREE.RingGeometry(.9, 1, 48); geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) { const g = new THREE.Group(), rs = []; for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false })); g.add(m); rs.push(m); } g.visible = false; scene.add(g); ripples.push({ g, rs }); }
    const mkLine = col => { const l = new THREE.Line(lineGeo([[0, 0, 0], [0, 1, 0]]), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false })); l.frustumCulled = false; l.visible = false; scene.add(l); return l; };
    for (let i = 0; i < 3; i++) { upLines.push(mkLine(0xffb52e)); pingLines.push(mkLine(0x5aebff)); }
    /* and above each one, the sign everyone reads as radio: arcs opening upward, pulsing. It is what you see from far off, before the rings are big enough */
    const waveTex = canvasTex(128, 128, g => { g.strokeStyle = '#fff'; g.lineCap = 'round'; [[22, 7], [40, 6], [58, 5]].forEach(a => { g.lineWidth = a[1]; g.beginPath(); g.arc(64, 118, a[0], Math.PI * 1.2, Math.PI * 1.8); g.stroke(); }); g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 116, 6, 0, TAU); g.fill(); });
    for (let i = 0; i < 8; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: waveTex, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0, fog: false })); sp.center.set(.5, .06); sp.visible = false; scene.add(sp); waves.push(sp); }
    for (let i = 0; i < 9; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc45a, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0, fog: false })); sp.visible = false; scene.add(sp); packets.push(sp); } }
  for (let i = 0; i < 2; i++) { const l = mkLabel(['DARK VESSEL', 'SPOT IT'], '#b98cff'); l.scale.set(30, 7.5, 1); dkTags.push(l); }
  for (let i = 0; i < 2; i++) { const l = mkLabel(['SPOT ORDER', 'SWITCH TO SPOT'], '#b98cff'); l.scale.set(30, 7.5, 1); spTags.push(l); }   // an ordinary violet square says what it is, from as far off as it can be seen
  { const l = mkLabel(['LAUNCHER', 'SPOT IT'], '#b98cff'); l.scale.set(30, 7.5, 1); telTags.push(l); laneTag = mkLabel(['SAME LANE', 'SWATH CENTRE HERE'], '#5aebff'); laneTag.scale.set(30, 7.5, 1); }   // the hull the sweep found, wherever it turns up   // found by the listening wingman, not by an order
  for (let i = 0; i < 4; i++) { const l = mkLabel(['2 SENSORS'], '#ffd76a'); l.scale.set(28, 7, 1); duoTags.push(l); }   // an order for radar plus the wingman's product
  for (const l of aisTags.concat(boxTags, rfTags, duoTags, dkTags, telTags, spTags, [noAisTag, laneTag])) { l.visible = false; scene.add(l); }
  for (let i = 0; i < 2; i++) { const l = mkLabel(['REPEAT PASS', 'SAME LANE AS LAST ORBIT'], '#9ff3e6'); l.scale.set(34, 8.5, 1); l.visible = false; scene.add(l); repTags.push(l); }
  /* What the two passes would give if you took the image now: a small picture standing over a repeat-pass scene, readable from far enough out to steer by.
     Off last orbit's line it is all stripes; they widen as you come onto the line, and what is left is the ground's own movement. */
  holo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { uP: { value: new THREE.Vector4(0, 0, 0, 0) } }, transparent: true, depthWrite: false, depthTest: false, fog: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec4 uP; varying vec2 vUv; void main(){ vec2 q = (vUv - .5) * 2.; vec2 e = q - vec2(.1, -.06);' +
      'float ph = .5 + uP.x * exp(-dot(e, e) * 5.) + uP.y * 5. * (q.x + .2 * q.y);' +
      'float pix = fract(sin(dot(floor(vUv * 34.), vec2(12.9898, 78.233))) * 43758.5453), keep = step(uP.z * .92, pix);' +
      'ph = mix(pix * 7.3, ph, keep); vec3 c = .5 + .5 * cos(6.2832 * (ph + vec3(0., .333, .667))); c = mix(mix(vec3(dot(c, vec3(.33))), c, .35) * .5, c, keep);' +
      'float ed = max(abs(q.x), abs(q.y)), fr = smoothstep(.9, .93, ed); gl_FragColor = vec4(mix(c, vec3(.62, .96, 1.), fr), uP.w * mix(.86, 1., fr)); }' }));
  holo.frustumCulled = false; holo.visible = false; holo.renderOrder = 6; scene.add(holo);
  /* Ghost orbits: where you flew one orbit ago, and fainter, the orbit before that. A flat ribbon at your own altitude, dashed, running out ahead of you. */
  for (let i = 0; i < 2; i++) { const g = new THREE.BufferGeometry(), pos = new Float32Array(GH_N * 6), col = new Float32Array(GH_N * 6), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (let k = 0; k < GH_N - 1; k++) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; m.visible = false; m.renderOrder = 3; scene.add(m); ghostRib.push({ m, pos, col }); }
  eventLabels.volq = mkLabel(['VOLCANO', 'ROUTINE IMAGE'], '#ff8a5c'); eventLabels.vent = mkLabel(['VENT', 'SPOT IT'], '#cdb0ff'); eventLabels.town0 = mkLabel(['TOWN', 'SPOT IT: THE BEFORE'], '#7fe6ff'); eventLabels.town1 = mkLabel(['TOWN', 'SPOT AGAIN, SAME LANE'], '#7fe6ff');
  eventLabels.key = mkLabel(['DESERT SITE', 'IMAGE IT: THE FIRST PASS'], '#ffb52e');
  eventLabels.site0 = mkLabel(['WATCH SITE', 'TAKE BASELINE'], '#7fe6ff'); eventLabels.site1 = mkLabel(['WATCH SITE', 'REVISIT: FIND CHANGE'], '#7fe6ff');
  for (const k in eventLabels) { eventLabels[k].visible = false; scene.add(eventLabels[k]); }
  /* the start line of every orbit: a gate across the lane with the orbit number over it */
  lapGate = new THREE.Group(); lapGate.visible = false; scene.add(lapGate);
  gateMat = new THREE.MeshBasicMaterial({ color: 0xeef4f6, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const GW = K.XMAX + 8, GH = ALT + 13;
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(GW * 2, 2.6), gateMat); gl.rotation.x = -Math.PI / 2; gl.position.y = .7; lapGate.add(gl);
  const gb = new THREE.Mesh(new THREE.BoxGeometry(GW * 2, .4, .4), gateMat); gb.position.y = GH; lapGate.add(gb);
  [-1, 1].forEach(sd => { const p = new THREE.Mesh(new THREE.BoxGeometry(.5, GH, .5), gateMat); p.position.set(sd * GW, GH / 2, 0); lapGate.add(p); const cap = spr(0xeef4f6, 10, .8); cap.position.set(sd * GW, GH, 0); lapGate.add(cap); });
  gateLabel = mkLabel(['ORBIT 2', 'START'], '#eef4f6'); gateLabel.position.y = GH + 9; gateLabel.scale.set(52, 13, 1); lapGate.add(gateLabel); gateN = 2;
  lapGate.traverse(o => { o.frustumCulled = false; });
  // the downlink ring that closes every orbit
  const torus = new THREE.TorusGeometry(K.GATE_R + .6, .34, 8, 56), disc = new THREE.CircleGeometry(K.GATE_R + .4, 40);
  const cone = new THREE.CylinderGeometry(K.GATE_R, 1.2, ALT, 28, 1, true); cone.translate(0, -ALT / 2, 0);
  for (let i = 0; i < 2; i++) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: COL.link, transparent: true, opacity: .95, fog: false, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(torus, mat); g.add(ring);
    const discMat = new THREE.MeshBasicMaterial({ color: COL.link, transparent: true, opacity: .06, fog: false, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    g.add(new THREE.Mesh(disc, discMat));
    const beamMat = new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(COL.link) }, uAlpha: { value: .16 } }, vertexShader: Sh.beamVert, fragmentShader: Sh.beamFrag, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    g.add(new THREE.Mesh(cone, beamMat));
    const lb = mkLabel(['GROUND STATION', 'DOWNLINK'], '#4dffb5'); lb.position.y = K.GATE_R + 5; g.add(lb);
    g.visible = false; scene.add(g); rings.push({ g, mat, ring, discMat, beamMat });
  }
}

/* ----- passing traffic. None of it can touch you: a launch climbing out of the atmosphere ahead, a train of freshly released satellites
   crossing your track, a carrier stage letting its payloads go. All three are invented hardware, like everything else that flies here. ----- */
function buildAmbient() {
  const M = gfx.mats, { mesh, B, Cy, Sp, basic } = gfx.kit, A = amb, H = Math.PI / 2; gfx.amb = amb;
  const tag = (txt, g, y, w) => { const l = mkLabel([txt], '#cfe3ff'); l.scale.set(w || 13, (w || 13) / 4, 1); l.position.y = y; l.material.opacity = .8; g.add(l); return l; };
  const flatSat = () => { const g = new THREE.Group(); g.add(mesh(B(2, .09, 1.25), M.cells), mesh(B(.5, .3, .9), M.gold, 0, -.18, 0), mesh(B(2.04, .04, .06), M.scrap, 0, .03, .63), spr(0xdfeaff, 2.4, .85)); g.visible = false; scene.add(g); return g; };
  // the train
  A.train = []; for (let i = 0; i < 18; i++) { const g = flatSat(); g.scale.setScalar(2.3); A.train.push(g); }
  A.trainTag = new THREE.Group(); tag('SATELLITE TRAIN', A.trainTag, 6); A.trainTag.visible = false; scene.add(A.trainTag);
  // the launch: a small two-stage rocket, nose along +y inside, turned to fly along the group's +z
  const rk = A.rocket = new THREE.Group(), body = new THREE.Group(); body.rotation.x = H; rk.add(body);
  const st1 = A.st1 = new THREE.Group(); st1.add(mesh(Cy(.36, .36, 3.2, 12), M.silver, 0, -.6, 0), mesh(Cy(.37, .37, .22, 12), M.dark, 0, 1.1, 0), mesh(Cy(.37, .37, .3, 12), M.dark, 0, -1.6, 0), mesh(Cy(.2, .34, .4, 10, true), M.dark, 0, -2.4, 0));
  body.add(st1, mesh(Cy(.33, .33, 1.3, 12), M.silver, 0, 1.85, 0), mesh(Cy(.42, .34, .5, 12), M.silver, 0, 2.75, 0), mesh(new THREE.ConeGeometry(.42, 1.1, 12), M.silver, 0, 3.55, 0), mesh(Cy(.34, .34, .12, 12), M.gold, 0, 2.4, 0));
  A.plume = spr(0xffc27a, 8, .95); A.core = spr(0xffffff, 3, 1); body.add(A.plume, A.core);
  [[0xffb060, 5, .6, -6], [0xff9a50, 6, .34, -9], [0xffe6c8, 8, .15, -12.5]].forEach(o => { const f = spr(o[0], o[1], o[2]); f.position.y = o[3]; st1.add(f); });   // the first stage's long flame
  rk.scale.setScalar(2.2); A.rocketTag = tag('LAUNCH', rk, 3.2, 5);
  /* The kick-off's booster: two stages and an engine along +z, unit radius, hung behind the satellite's own fairing and scaled to it when the sequence runs. */
  { koBoost = new THREE.Group(); const cyl = (r0, r1, len, mat, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 20), mat); m.rotation.x = Math.PI / 2; m.position.z = z + len / 2; koBoost.add(m); return m; };
    cyl(1, 1, 2.6, M.silver, 0); cyl(1.03, 1.03, .45, M.dark, 2.6); cyl(1, 1, 9, M.silver, 3.05); cyl(1.03, 1.03, .6, M.gold, 7.4); cyl(.5, .88, 1.3, M.dark, 12.05);
    [[0xffffff, 3.4, 1, 14], [0xffc27a, 8, .95, 15.4], [0xffb060, 7, .6, 19.5], [0xff9a50, 8, .36, 24.5], [0xffe6c8, 11, .16, 30.5]].forEach(o => { const f = spr(o[0], o[1], o[2]); f.position.z = o[3]; f.userData = { s: o[1], o: o[2] }; koBoost.add(f); koFlame.push(f); });
    [[0xffffff, 4.2, 1], [0xffb870, 13, .75], [0xffa860, 8, .5], [0xff9a50, 7, .36], [0xff8a40, 6, .24], [0xffd9b0, 5, .14], [0xbfd6ff, 34, .1]].forEach(o => { const s = spr(o[0], o[1], o[2]); s.userData = { s: o[1], o: o[2] }; s.visible = false; scene.add(s); koGlow.push(s); });   // the climb, as it looks from orbit: a light with a tail, and the pale bloom of its exhaust in thin air
    heroLight = new THREE.PointLight(0xd6e6ff, 0, 70); scene.add(heroLight);   // a cool rim on the hardware while it unfolds
    koBoost.visible = false; satG.add(koBoost); koPad = spr(0xffb060, 1, 0); koPad.material.depthTest = false; koPad.visible = false; scene.add(koPad);   // the glow on the ground under it at liftoff
    koDeck = new THREE.Group(); const dk = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.7, .7, 28), M.dark); dk.position.y = -.35; koDeck.add(dk);   // and what it stands on: a launch platform at sea, with a service tower
    const tw = new THREE.Mesh(new THREE.BoxGeometry(.45, 7.5, .45), M.silver); tw.position.set(-2.1, 3.75, .4); koDeck.add(tw); const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, .16, .16), M.silver); arm.position.set(-1.3, 5.6, .4); koDeck.add(arm);
    [[2.7, .25, 1.6], [-2.7, .25, -1.6], [1.6, .25, -2.7], [-1.5, .25, 2.8], [-2.1, 7.7, .4]].forEach((p, i) => { const l = spr(i === 4 ? 0xff5a4a : 0xffe2b0, i === 4 ? 1.1 : 1.5, .9); l.position.set(p[0], p[1], p[2]); koDeck.add(l); }); koDeck.visible = false; scene.add(koDeck); }
  A.drop = new THREE.Group(); A.drop.add(mesh(Cy(.36, .36, 3.2, 10), M.silver, 0, 0, 0, H), mesh(Cy(.37, .37, .3, 10), M.dark, 0, 0, 1.2, H)); A.drop.scale.setScalar(2.2); A.drop.visible = false; scene.add(A.drop); rk.visible = false; scene.add(rk);
  A.flash = spr(0xffffff, 1, 0); A.flash.visible = false; scene.add(A.flash);
  A.puffs = []; for (let i = 0; i < 72; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false })); sp.visible = false; scene.add(sp); A.puffs.push({ sp, on: false }); }   // exhaust left hanging in the air: plain white, not glowing
  // the carrier: a tank stage with a payload mast, front along -z
  const cr = A.carrier = new THREE.Group(), cb = A.cbody = new THREE.Group(); cb.rotation.x = -H; cr.add(cb);
  cb.add(mesh(Cy(2, 2, 7, 18), M.silver, 0, -1, 0), mesh(Cy(2.04, 2.04, .5, 18), M.gold, 0, 1.9, 0), mesh(Cy(2.03, 2.03, .3, 18), M.dark, 0, -3.9, 0), mesh(Cy(.9, 1.7, 1.7, 14, true), M.dark, 0, -5.35, 0),
    mesh(Cy(.7, 2, 1, 18), M.dark, 0, 3, 0), mesh(Cy(.4, .4, 6, 8), M.scrap, 0, 6.4, 0), mesh(Cy(.7, .7, .12, 10), M.scrap, 0, 9.4, 0));
  for (let i = 0; i < 4; i++) { const a = i * H + H / 2; cb.add(mesh(Sp(.5, 10, 8), M.silver, Math.cos(a) * 1.45, -4.7, Math.sin(a) * 1.45)); }
  [-1, 1].forEach(sd => cb.add(mesh(B(.06, 2.4, 1.5), M.array, sd * 2.08, -1, 0)));
  A.slots = []; for (let k = 0; k < 8; k++) { const a = (k % 4) * H + (k > 3 ? H / 2 : 0), y = k > 3 ? 5 : 7.6, m = mesh(B(.22, 1.9, 1.4), M.cells, Math.cos(a) * .85, y, Math.sin(a) * .85, 0, -a, 0); cb.add(m); A.slots.push({ m, a, y }); }
  A.cglow = spr(0xbfd6ff, 5, .5); A.cglow.position.set(0, -6.3, 0); cb.add(A.cglow);
  cr.scale.setScalar(1.15); tag('DEPLOYMENT', cr, 9); cr.visible = false; scene.add(cr);
  A.free = []; for (let k = 0; k < 8; k++) A.free.push({ g: flatSat(), on: false });
  A.seq = ['launch', 'train', 'carrier'];
}
function ambientHide() {
  const A = amb; for (const g of A.train) g.visible = false; for (const f of A.free) { f.g.visible = false; f.on = false; } for (const p of A.puffs) { p.sp.visible = false; p.on = false; }
  A.rocket.visible = A.drop.visible = A.flash.visible = A.carrier.visible = A.trainTag.visible = false; A.kind = null;
}
function ambientStep(live) {
  const A = amb, G = CC.G, dg = clamp(G.t - A.lastT, 0, .1), day = CC.light(G.s / K.LAP);
  if (!live || G.mode === 'count' || G.s < A.lastS - 50) { if (A.kind || A.next >= 0) ambientHide(); A.next = -1; A.lastT = G.t; A.lastS = G.s; return; }
  A.lastT = G.t; A.lastS = G.s;
  if (A.next < 0) A.next = G.s + K.LAP * (.13 + .08 * Math.random());
  if (!A.kind) {
    if (G.mode !== 'run' || G.s < A.next) return;
    A.side = Math.random() < .5 ? -1 : 1; let kind = A.seq[A.n % 3];
    if (kind === 'launch' && !CC.isLand(G.s - 200, 0)) kind = A.seq[(A.n + 1) % 3];   // a launch needs land behind it to have left from
    if (kind === A.seq[A.n % 3]) A.n++; else { const i = A.n % 3, j = (A.n + 1) % 3, x = A.seq[i]; A.seq[i] = A.seq[j]; A.seq[j] = x; A.n++; }
    A.kind = kind; A.t = 0; A.emit = 0; A.rel = 0; A.x0 = clamp(G.x - 22, -60, 60);   // the launch and the carrier keep to your left, clear of the swath
    for (const sl of A.slots) sl.m.visible = true;
  }
  A.t += dg; const t = A.t, again = () => { ambientHide(); A.next = G.s + K.LAP * (.38 + .3 * Math.random()); };
  /* Everything far ahead is squeezed against the horizon, so all three sights come close: within about a hundred kilometres, and mostly below you. */
  if (A.kind === 'train') {   // a slightly lower orbit: the chain crosses under your nose from one side to the other
    let any = false;
    A.train.forEach((g, i) => {
      const ti = t - i * .28, x = -A.side * 74 + A.side * 30 * ti, ds = 104 - 16.5 * ti; g.visible = ti > 0 && ti < 5;
      if (!g.visible) return; any = true;
      const a = ahead(g, ds, x, K.ALT - 9 + Math.sin(i * 1.7) * .5); g.rotation.set(-a, A.side * .7, .2);
      const gl = g.children[3], w = .5 + .5 * Math.sin(t * 2.6 - i * .55); gl.scale.setScalar((2 + 3 * w * w) * (.5 + .5 * day)); gl.material.opacity = .55 + .4 * day;
    });
    const h = clamp(t - .6, 0, 4.9); A.trainTag.visible = t < 5.6; ahead(A.trainTag, 104 - 16.5 * h, -A.side * 74 + A.side * 30 * h, K.ALT - 9);
    if (!any && t > 1) again();
  } else if (A.kind === 'launch') {
    /* It left the ground a while ago. You meet it on the way up: it rises out of the haze ahead of you, drops its first stage and pulls away, its exhaust streaming back underneath. */
    const rk = A.rocket, staged = t > 5, u = t - 5;
    const at = v => ({ ds: 96 - 22 * v + 2.6 * v * v, x: A.x0 + .4 * v, alt: 3 + 4.4 * v });
    const p = at(t), q = at(t + .15), fl = .85 + .15 * Math.sin(G.clock * 40);
    ahead({ position: T.v }, q.ds, q.x, q.alt); ahead(rk, p.ds, p.x, p.alt); rk.lookAt(T.v); rk.visible = true;
    A.st1.visible = !staged; A.plume.position.y = staged ? .6 : -3.6; A.core.position.y = staged ? .9 : -2.9;
    A.plume.scale.setScalar((staged ? 6 : 7) * fl); A.plume.material.color.setHex(staged ? 0xbcd4ff : 0xffc27a); A.plume.material.opacity = staged ? .55 : .95; A.core.scale.setScalar(staged ? 1.5 : 2.6 * fl);
    A.rocketTag.material.opacity = clamp(t, 0, .8) * clamp((12 - t) * .6, 0, 1);
    if (staged) {   // the spent first stage tumbles away behind
      const d0 = at(5); ahead(A.drop, d0.ds - 4 - 26 * u - 9 * u * u, d0.x - 1.2 * u, d0.alt - 2 + 3 * u - .9 * u * u); A.drop.rotation.set(u * 1.7, u * .5, u * 1.1); A.drop.visible = u < 3.6;
      A.flash.visible = u < .4; if (u < .4) { ahead(A.flash, p.ds - 6, p.x, p.alt - 2); A.flash.scale.setScalar(5 + 36 * u); A.flash.material.opacity = 1 - u / .4; }
    } else A.drop.visible = A.flash.visible = false;
    A.emit -= dg;
    if (A.emit <= 0 && t < 5) { A.emit = .045; const f = A.puffs.find(o => !o.on); if (f) { f.on = true; f.s = G.s + p.ds - 7; f.x = p.x + (Math.random() - .5); f.alt = Math.max(1, p.alt - 4); f.age = 0; f.k = 1; } }
    for (const f of A.puffs) {
      if (!f.on) continue; f.age += dg; const ds = f.s - G.s; if (f.age > 5 || ds < -70) { f.on = false; f.sp.visible = false; continue; }
      ahead(f.sp, ds, f.x, f.alt); f.sp.visible = true; f.sp.scale.setScalar(2.4 + f.age * 5);
      const c = .22 + .78 * day; f.sp.material.opacity = .6 * Math.exp(-f.age / 1.6); if (f.age < .12) f.sp.material.color.setRGB(1, .8, .5); else f.sp.material.color.setRGB(c, c, c * 1.03);
    }
    if (t > 13) again();
  } else if (A.kind === 'carrier') {   // a stage just below you sliding back along one side, letting its payloads go one by one
    const go = Math.max(0, t - 12.5), ds = 56 + 95 * Math.exp(-t / 4.2) + 3.2 * go * go, x = A.x0, alt = K.ALT - 6 + go * 1.2, cr = A.carrier, a = ahead(cr, ds, x, alt);   // it settles alongside, empties its mast, then burns away
    cr.rotation.set(-a, 0, 0); A.cbody.rotation.y = t * .12; cr.visible = true; A.cglow.material.opacity = go ? .95 : .25 + .2 * Math.sin(G.clock * 9); A.cglow.scale.setScalar(go ? 9 : 5);
    if (t > 1.5 + A.rel * 1.2 && A.rel < 8) {   // one payload at a time, pushed off sideways
      const sl = A.slots[7 - A.rel], f = A.free[A.rel], an = sl.a + t * .12; sl.m.visible = false; f.on = true; f.age = 0;
      f.ds = ds + sl.y * 1.15; f.x = x + Math.cos(an) * 1.2; f.alt = alt + Math.sin(an) * 1.2; f.vx = Math.cos(an) * 3 - 1.2; f.va = Math.sin(an) * 1.6 + .3; f.vd = -5 + A.rel * .45; f.sp = 1.2 + Math.random(); A.rel++;
    }
    for (const f of A.free) {
      if (!f.on) continue; f.age += dg; f.ds += f.vd * dg; f.x += f.vx * dg; f.alt += f.va * dg;
      const b = ahead(f.g, f.ds, f.x, f.alt); f.g.rotation.set(-b + f.age * f.sp * .5, f.age * .7, f.age * f.sp); f.g.visible = f.ds > -40;
      const gl = f.g.children[3]; gl.scale.setScalar((1.2 + 2 * Math.pow(.5 + .5 * Math.sin(f.age * f.sp * 2), 4)) * (.45 + .55 * day));
    }
    if (t > 18.5) again();
  }
}

/* ----- debris, hostile satellites and their threat lines ----- */
function buildPools() {
  const M = gfx.mats;
  const mesh = (geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), Cy = (r0, r1, l, n, open) => new THREE.CylinderGeometry(r0, r1, l, n || 8, 1, !!open), Sp = (r, a, b) => new THREE.SphereGeometry(r, a || 10, b || 8);
  const basic = c => new THREE.MeshBasicMaterial({ color: c, fog: false });
  gfx.kit = { mesh, B, Cy, Sp, basic };
  /* Wreckage, not rocks: every piece is something a satellite is made of. Each stays inside a unit sphere, so the hit radius still fits what you see. */
  const crumple = (geo, amt, seed) => {
    const p = geo.attributes.position, q = rng(seed), seen = {};
    for (let i = 0; i < p.count; i++) { const k = p.getX(i).toFixed(2) + p.getY(i).toFixed(2) + p.getZ(i).toFixed(2), f = seen[k] || (seen[k] = 1 + (q() - .5) * amt); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); }
    geo.computeVertexNormals(); return geo;
  };
  const wreck = [
    () => { const g = new THREE.Group();   // a torn solar panel, folded at its hinge
      g.add(mesh(B(1.25, .05, .9), M.cells, -.58, 0, 0, 0, 0, .12), mesh(B(.95, .05, .9), M.cells, .5, .2, 0, 0, 0, -.5), mesh(B(.07, .1, 1), M.scrap, .05, .02, 0), mesh(Cy(.035, .035, 1.1, 5), M.scrap, -.85, .12, .25, 0, 0, 1.1)); return g; },
    () => { const g = new THREE.Group();   // a ball of crumpled gold foil, a sheet still attached
      g.add(mesh(crumple(new THREE.IcosahedronGeometry(.82, 1), .6, 7), M.gold), mesh(B(.55, .03, .4), M.gold, .72, .3, .1, .4, .3, .8)); return g; },
    () => { const g = new THREE.Group();   // a length of truss
      for (let i = 0; i < 3; i++) { const a = i * TAU / 3; g.add(mesh(Cy(.04, .04, 1.9, 5), M.scrap, Math.cos(a) * .3, 0, Math.sin(a) * .3)); }
      for (let k = -1; k <= 1; k++) g.add(mesh(new THREE.TorusGeometry(.33, .03, 4, 3), M.silver, 0, k * .7, 0, Math.PI / 2, 0, k));
      g.add(mesh(B(.5, .04, .4), M.gold, .2, .95, 0, .3, 0, .5)); g.rotation.z = .9; return g; },
    () => { const g = new THREE.Group();   // a pressure tank with its strap and a torn feed pipe
      g.add(mesh(Sp(.6, 12, 9), M.silver, 0, -.22, 0), mesh(Sp(.6, 12, 9), M.silver, 0, .22, 0), mesh(Cy(.6, .6, .44, 12), M.silver), mesh(Cy(.625, .625, .09, 12), M.dark, 0, .08, 0), mesh(Cy(.05, .05, .6, 5), M.scrap, .28, .9, 0, 0, 0, -.5), mesh(Sp(.2, 8, 6), M.glass, .48, -.1, .3)); return g; },
    () => { const g = new THREE.Group();   // an electronics box trailing its harness
      g.add(mesh(B(.9, .6, .7), M.dark), mesh(B(.94, .1, .74), M.gold, 0, .1, 0), mesh(B(.3, .3, .05), M.array, .1, 0, .37), mesh(Cy(.03, .03, 1.1, 4), M.scrap, -.68, -.2, .1, 0, 0, 1.2), mesh(Cy(.03, .03, .8, 4), M.scrap, -.6, .35, -.2, .5, 0, .9), mesh(B(.5, .04, .5), M.scrap, .55, -.42, 0, .2, 0, .6)); return g; }
  ].map(f => f());
  const chip = new THREE.TetrahedronGeometry(.15, 0);
  for (let i = 0; i < 40; i++) {
    const g = new THREE.Group(), m = wreck[i % wreck.length].clone(), h = spr(COL.bogey, 8, .6), q = rng(300 + i);
    for (let k = 0; k < 3; k++) m.add(mesh(chip, k ? M.scrap : M.gold, (q() - .5) * 2.4, (q() - .5) * 2.4, (q() - .5) * 2.4, q() * 3, q() * 3, 0));   // small fragments travelling with it
    g.add(m, h); g.visible = false; scene.add(g); debrisPool.push({ g, m });
  }
  /* The interceptor: a kill vehicle. Faceted body, seeker dome up front, four divert thrusters round the waist, a red running band. It comes at you nose first. */
  const interceptor = () => {
    const g = new THREE.Group(), eye = basic(COL.bogey), H = Math.PI / 2;
    g.add(mesh(Cy(.52, .7, 2.6, 8), M.stealth, 0, 0, 0, H), mesh(Cy(.71, .71, .1, 8), eye, 0, 0, .5, H), mesh(Cy(.4, .53, .5, 8), M.dark, 0, 0, 1.52, H), mesh(Sp(.36, 12, 8), M.glass, 0, 0, 1.72), mesh(Sp(.16, 8, 6), eye, 0, 0, 1.97));
    g.add(mesh(Cy(.27, .5, .6, 10, true), M.dark, 0, 0, -1.55, H), mesh(Cy(.74, .74, .16, 8), M.scrap, 0, 0, -.95, H));
    for (let i = 0; i < 4; i++) {
      const a = i * H, c = Math.cos(a), sn = Math.sin(a), a2 = a + H / 2;
      g.add(mesh(Cy(.15, .23, .5, 6), M.dark, c * .8, sn * .8, -.1, 0, 0, a - H), mesh(Cy(.1, .1, .04, 6), eye, c * 1.06, sn * 1.06, -.1, 0, 0, a - H));          // divert thruster and its hot throat
      g.add(mesh(B(.06, 1.05, 1.15), M.dark, Math.cos(a2) * 1.02, Math.sin(a2) * 1.02, -1.05, .0, 0, a2 - H), mesh(B(.07, .16, 1.15), M.scrap, Math.cos(a2) * 1.5, Math.sin(a2) * 1.5, -1.05, 0, 0, a2 - H));   // fin with a bright tip rail
    }
    const glow = spr(COL.bogey, 9, .9); glow.position.z = 2.1; g.add(glow);
    const tail = spr(0xff8a4a, 4, .8); tail.position.z = -2.1; g.add(tail);
    g.scale.setScalar(1.5); g.visible = false; scene.add(g); return { g, glow };
  };
  /* The stalker: an inspector that creeps up from behind. Boxy bus, three orange eyes, two grappling arms reaching forward, small wings. */
  const stalker = () => {
    const g = new THREE.Group(), eye = basic(0xff8a2a), H = Math.PI / 2;
    g.add(mesh(B(1.3, 1, 2.2), M.stealth), mesh(B(1.34, .16, 2.24), M.gold, 0, .2, 0), mesh(B(.9, .62, .5), M.dark, 0, 0, -1.3), mesh(Cy(.02, .02, .9, 4), M.scrap, .35, .9, .6), mesh(Cy(.3, .3, .06, 12), M.array, .35, 1.36, .6));
    [-.26, 0, .26].forEach(x => g.add(mesh(Sp(.12, 8, 6), eye, x, .04, -1.57)));
    [-1, 1].forEach(sd => {
      g.add(mesh(B(.14, .14, 1.9), M.scrap, sd * .86, -.12, -1.75, 0, sd * -.2, 0), mesh(Sp(.13, 8, 6), M.dark, sd * .68, -.12, -.85));                      // arm and shoulder joint
      g.add(mesh(B(.07, .3, .55), M.scrap, sd * 1.14, -.12, -2.85, 0, sd * .35, 0), mesh(B(.07, .3, .55), M.scrap, sd * .9, -.12, -2.85, 0, sd * -.35, 0));    // claw
      g.add(mesh(B(1.7, .05, .9), M.redCells, sd * 1.62, .1, .4, 0, 0, sd * .12), mesh(Cy(.2, .3, .4, 8, true), M.dark, sd * .36, 0, 1.28, H));                // wing, thruster
    });
    const glow = spr(0xff8a2a, 2.4, .9); glow.position.z = -1.75; g.add(glow);
    const tail = spr(0xff8a4a, 1.8, .8); tail.position.z = 1.5; g.add(tail);
    g.scale.setScalar(1.5); g.visible = false; scene.add(g); return { g, glow };
  };
  gfx.pools = { debrisPool, intPool, stalkPool };
  for (let i = 0; i < 6; i++) intPool.push(interceptor());
  for (let i = 0; i < 3; i++) stalkPool.push(stalker());
  for (let i = 0; i < 8; i++) {
    const SEG = 14, pos = new Float32Array((SEG + 1) * 6), idx = [];
    for (let k = 0; k < SEG; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: COL.bogey, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.frustumCulled = false; m.visible = false; scene.add(m); ribbons.push({ m, pos, SEG });
  }
  {   // countdown rings for focus time
    const ringTex = canvasTex(128, 128, g => { g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 57, 0, TAU); g.stroke(); g.lineWidth = 9; for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8; g.beginPath(); g.arc(64, 64, 57, a - .16, a + .16); g.stroke(); } });
    ghostSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, color: 0x5aebff, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: .95, fog: false })); ghostSp.visible = false; scene.add(ghostSp);
    for (let i = 0; i < 6; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, color: 0xff3b5c, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0, fog: false })); sp.visible = false; scene.add(sp); cdPool.push(sp); }
  }
}
function setRibbon(rb, d0, d1, x, w, alt, opacity) {
  for (let i = 0; i <= rb.SEG; i++) {
    const d = lerp(d0, d1, i / rb.SEG), a = d / R, rr = R + alt, y = rr * Math.cos(a) - R, z = -rr * Math.sin(a), o = i * 6;
    rb.pos[o] = x - w; rb.pos[o + 1] = y; rb.pos[o + 2] = z; rb.pos[o + 3] = x + w; rb.pos[o + 4] = y; rb.pos[o + 5] = z;
  }
  rb.m.geometry.attributes.position.needsUpdate = true; rb.m.material.opacity = opacity; rb.m.visible = true;
}

/* ----- bloom and grade pass ----- */
function buildPost() {
  try {
    post.mk = (w, h, depth, ms) => {
      const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: depth, stencilBuffer: depth };   // asking for stencil buys a 24-bit depth buffer; 16 bits makes thin panels flicker
      w = Math.max(2, w | 0); h = Math.max(2, h | 0);
      if (ms && renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget) { const t = new THREE.WebGLMultisampleRenderTarget(w, h, o); t.samples = 4; return t; }
      return new THREE.WebGLRenderTarget(w, h, o);
    };
    post.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); post.qs = new THREE.Scene();
    post.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); post.quad.frustumCulled = false; post.qs.add(post.quad);
    const sm = (frag, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: Sh.quadVert, fragmentShader: frag, depthTest: false, depthWrite: false });
    post.bright = sm(Sh.brightFrag, { tIn: { value: null }, uPx: { value: new THREE.Vector2() } });
    post.blur = sm(Sh.blurFrag, { tIn: { value: null }, uDir: { value: new THREE.Vector2() } });
    post.comp = sm(Sh.compFrag, { tScene: { value: null }, tB1: { value: null }, tB2: { value: null }, uTime: { value: 0 }, uBurn: { value: 0 }, uBloom: { value: 1 }, uFocus: { value: 0 } });
    post.on = true;
  } catch (e) { post.on = false; }
}
function sizePost() {
  if (!post.on) return;
  const v = renderer.getDrawingBufferSize(new THREE.Vector2());
  ['scene', 'a', 'b', 'c', 'd'].forEach(k => { if (post[k]) post[k].dispose(); });
  post.scene = post.mk(v.x, v.y, true, true);
  post.a = post.mk(v.x / 4, v.y / 4, false); post.b = post.mk(v.x / 4, v.y / 4, false);
  post.c = post.mk(v.x / 8, v.y / 8, false); post.d = post.mk(v.x / 8, v.y / 8, false);
}
function pass(mat, target) { post.quad.material = mat; renderer.setRenderTarget(target); renderer.render(post.qs, post.cam); }

gfx.resize = function () {
  gfx.VW = window.innerWidth; gfx.VH = window.innerHeight;
  renderer.setPixelRatio(Q.dpr); renderer.setSize(gfx.VW, gfx.VH, false);
  camera.aspect = gfx.VW / gfx.VH; baseFov = gfx.VW < gfx.VH ? 76 : 58; camera.userData.a = 0;
  sizePost();
  if (gfx.alt && gfx.alt.resize) gfx.alt.resize();
};
/* Step the quality down if the device cannot keep up: first resolution, then bloom, then resolution again. */
gfx.adapt = function (ms) {
  if (Q.fixed) return;
  if (Q.warm < 90) { Q.warm++; return; }
  Q.acc += ms; Q.n++;
  if (Q.n < 60) return;
  const avg = Q.acc / Q.n; Q.acc = 0; Q.n = 0;
  if (avg > 27) {
    if (Q.dpr > 1.01) Q.dpr = Math.max(1, Q.dpr - .25); else if (Q.bloom) Q.bloom = false; else if (Q.dpr > .71) Q.dpr -= .15; else { Q.fixed = true; return; }
    Q.warm = 30; gfx.resize();
  }
};
gfx.frame = function () {
  const alt = gfx.alt, sc = alt ? alt.scene : scene, cm = alt ? alt.camera : camera;
  if (alt && alt.pre) alt.pre(renderer);
  if (post.on && Q.bloom && post.scene) {
    const G = CC.G;
    renderer.setRenderTarget(post.scene); renderer.render(sc, cm);
    post.bright.uniforms.tIn.value = post.scene.texture; post.bright.uniforms.uPx.value.set(1 / post.scene.width, 1 / post.scene.height); pass(post.bright, post.a);
    post.blur.uniforms.tIn.value = post.a.texture; post.blur.uniforms.uDir.value.set(1 / post.a.width, 0); pass(post.blur, post.b);
    post.blur.uniforms.tIn.value = post.b.texture; post.blur.uniforms.uDir.value.set(0, 1 / post.a.height); pass(post.blur, post.a);
    post.blur.uniforms.tIn.value = post.a.texture; post.blur.uniforms.uDir.value.set(1 / post.c.width, 0); pass(post.blur, post.d);
    post.blur.uniforms.tIn.value = post.d.texture; post.blur.uniforms.uDir.value.set(0, 1 / post.c.height); pass(post.blur, post.c);
    const u = post.comp.uniforms; u.tScene.value = post.scene.texture; u.tB1.value = post.a.texture; u.tB2.value = post.c.texture; u.uTime.value = G.clock % 100; u.uBurn.value = alt ? 0 : G.burn; u.uFocus.value = alt ? 0 : Math.max(G.focusK || 0, (G.teachK || 0) * .6, (G.liveK || 0) * .85);
    pass(post.comp, null);
  } else { renderer.setRenderTarget(null); renderer.render(sc, cm); }
};
/* Screen position of a point ds ahead at cross-track x, for the HUD bracket. */
gfx.project = function (ds, x, alt) {
  ahead({ position: T.v }, ds, x, alt);
  camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); T.v.project(camera);
  return { x: (T.v.x * .5 + .5) * gfx.VW, y: (-T.v.y * .5 + .5) * gfx.VH, vis: T.v.z < 1 };
};

/* ================= per frame: everything that follows from the state ================= */
gfx.view = function (dt) {
  const G = CC.G, f = frac(G.s / K.LAP), L = CC.light(f), dayF = smooth(0, .3, L);
  const live = G.mode === 'run' || G.mode === 'final' || G.mode === 'count', intro = G.mode === 'intro';
  const final = G.mode === 'final';
  CX = G.x; earth.rotation.x = G.s / R; earth.rotation.z = CX / R; earth.position.x = CX; atmoMesh.position.x = CX; atmoMat.uniforms.uCenter.value.x = CX;

  // sun, sky and light
  const sy = lerp(.12, .45, L), sn = 1 / Math.hypot(.5, sy, .7);
  T.sun.set(-.5 * sn, sy * sn, -.7 * sn);
  sunLight.position.copy(T.sun).multiplyScalar(100);
  sunLight.color.setRGB(1, lerp(.5, .96, smooth(.15, .75, L)), lerp(.25, .9, smooth(.15, .75, L)));
  sunLight.intensity = 2.6 * dayF;
  hemi.groundColor.setRGB(lerp(.06, .30, L), lerp(.10, .52, L), lerp(.16, .62, L)); hemi.intensity = .45 + .35 * L;
  let koFill = 0; if (intro) { koFill = (1 - (G.finK || 0)) * (.4 + .6 * smooth(CC.KO.arr - .6, CC.KO.arr + 1, G.koT)) * (1 - smooth(CC.KO.bogey - 1.3, CC.KO.bogey + 1.7, G.koT)); hemi.intensity += .75 * koFill; hemi.groundColor.lerp(T.col2.setRGB(.42, .56, .7), koFill); }   // the kick-off happens at night: enough fill to see the hardware
  hemi.color.setRGB(.039 + .4 * koFill, .063 + .46 * koFill, .094 + .54 * koFill);
  for (const m of pbr) m.envMapIntensity = .1 + .95 * L + .5 * koFill;
  for (const m of ship.M.list) if (m.envMapIntensity !== undefined) m.envMapIntensity = .1 + .95 * L;
  T.col.setRGB(lerp(.025, .30, L) + .55 * L * (1 - L), lerp(.05, .62, L) + .22 * L * (1 - L), lerp(.08, .74, L) + .05 * L * (1 - L)); scene.fog.color.copy(T.col);
  const u = earthMat.uniforms, P = CC.PLACES;
  u.uTime.value = G.clock;
  const turns = G.s / K.LAP, orb = Math.max(1, G.orbit || 1);                    // weather: the storm tracks, the fire spreads, cloud fields drift and thicken or clear from orbit to orbit
  u.uHur.value.set(P.cyclone.x, P.cyclone.f * K.LAP); u.uGrow.value = CC.fireGrow(orb);
  { const fw = smooth(.18, .75, G.finK || 0), a = G.s / R, sx = intro ? -.74 : -.62, sy = intro ? -.28 : .45, sz = intro ? .61 : .64, ca = Math.cos(a), sa = Math.sin(a);   // the far sun: up and to the left of where the finale's camera ends, turned into the planet's frame
    u.uFar.value.set(sx, sy * ca + sz * sa, -sy * sa + sz * ca, fw); atmoMat.uniforms.uFarW.value.set(sx, sy, sz, fw); }
  { const A = live ? CC.arc : null, e = u.uErupt.value, er = A ? (A.blown ? 1.6 : .22) : 1, fl = A ? A.flow || 0 : 0;   // the mountain: asleep, simmering (everywhere outside its mission) or erupting, and how far the flow has run
    if (!live) e.set(CC.quietVol && G.mode === 'title' ? .22 : 1, 0); else { e.x += (er - e.x) * Math.min(1, dt * (er > e.x ? 1.8 : 3)); e.y += (fl - e.y) * Math.min(1, dt * 2); } }
  u.uWx.value.set(turns * .037, turns * .011, .07 * Math.sin(turns * 2.3 + 1));
  const fk = live ? (G.focusK || 0) : 0, nf = 1 - L, pop = Math.max(nf, fk);   // hazards and markers glow harder at night and in focus time
  u.uDim.value = fk;
  const sq = G.sq || 0, bm = gfx.bm, bz = live ? (G.bz || 0) : 0, beamOn = G.mode === 'run' || (G.mode === 'count' && G.dep >= 1) || (intro && G.koBeam);
  u.uSw.value.set(frac(.5 + (G.s + (bm.near + bm.far) / 2 + bz) / K.SPHERE), .5 - ((G.x + K.SW_OFF + sq) / R) / K.BAND, (bm.far - bm.near) / 2 / K.SPHERE, bm.half / (R * K.BAND));
  u.uSwOn.value = beamOn ? (G.jammed || G.dead ? (Math.random() < (G.dead ? .12 : .35) ? .5 : 0) : .55 + .5 * (G.charging ? 1 : G.pulse)) : 0;   // jammed: the swath on the ground stutters and dies
  u.uFlash.value.z = Math.max(0, u.uFlash.value.z - dt * 7);
  let dEye = f * K.LAP - P.cyclone.f * K.LAP; if (dEye > K.LAP / 2) dEye -= K.LAP;
  if (Math.abs(dEye) < 420) {   // lightning inside the storm when you are near it
    lightningT -= dt;
    if (lightningT <= 0) { lightningT = .25 + Math.random() * 1.2; const a = Math.random() * TAU, rr = 16 + Math.random() * 84; u.uFlash.value.set(P.cyclone.x + Math.cos(a) * rr, P.cyclone.f * K.LAP + Math.sin(a) * rr, 1); }
  }
  atmoMat.uniforms.uF.value = f; atmoMat.uniforms.uSun.value.copy(T.sun);

  // your satellite
  rig.position.x = G.x;
  { const LV = Math.max(1, CC.L.latV), flying = G.mode === 'run' || G.mode === 'final' || G.mode === 'count';
    const acc = flying && dt > 0 ? clamp((G.vx - rcs.pv) / dt / (LV * 9), -1, 1) : 0; rcs.pv = G.vx; rcs.a += (acc - rcs.a) * Math.min(1, dt * 26);
    const fire = Math.abs(rcs.a) > .1 && !G.dead ? rcs.a : 0;                                       // which way it is being pushed, if at all
    rcs.kv += (fire * 16 - rcs.kick * 95 - rcs.kv * 14) * dt; rcs.kick += rcs.kv * dt;                // the nudge, sprung back by the wheels
    satG.rotation.z = .4 + clamp(rcs.kick, -.06, .06); satG.rotation.y = 0;                          // rolled 23 degrees to look sideways, and held there
    if (fire) { rcs.emit -= dt; if (rcs.emit <= 0) { rcs.emit = .034; const p = (fire > 0 ? rcs.L : rcs.R).find(o => o.age >= RCS_T); if (p) { p.age = 0; p.pw = clamp(Math.abs(fire) * 1.5, .35, 1); p.j = Math.random(); } } }   // pushed to the right by the thruster on the left
    for (const side of ['L', 'R']) { const sd = side === 'L' ? -1 : 1; for (const p of rcs[side]) { if (p.age >= RCS_T) { if (p.s.visible) p.s.visible = false; continue; } p.age += dt; const u = Math.min(1, p.age / RCS_T);
      p.s.visible = true; const len = (2.6 + u * 5.4) * (.65 + .5 * p.pw); p.s.position.set(sd * (1.2 + u * 7), ALT - .36 + (p.j - .5) * .8 * u, .1 + (p.j - .5) * 1.5 * u); p.s.scale.set(len, len * (.5 + .35 * u), 1); p.s.material.opacity = Math.min(1, 1.7 * Math.pow(1 - u, 1.25) * p.pw); } }
    rcs.flare += ((fire ? Math.min(1, Math.abs(fire) * 2) : 0) - rcs.flare) * Math.min(1, dt * 22); for (const sd of [-1, 1]) { const fl = rcs.lamp[sd < 0 ? 0 : 1], on = fire && (fire > 0) === (sd < 0) ? rcs.flare : 0; fl.visible = on > .02; fl.position.set(sd * .95, ALT - .36, .1); fl.scale.setScalar(.9 + 1.3 * on); fl.material.opacity = on; } }   // and the nozzle itself lights up while it fires   // each burst is a short jet that widens and is gone in a third of a second
  { const wd = CC.dmgOf(CC.store).wheels || 0; satG.rotation.z += Math.sin(G.clock * 4.3) * .04 * wd; satG.rotation.x = Math.sin(G.clock * 3.1 + 1) * .025 * wd; }   // failing wheels: the satellite cannot hold still
  { /* Burn-up. The satellite tumbles, sinks toward the air, glows, comes apart and leaves a streak. Everything here is a function of how long it has been falling. */
    const bt = G.mode === 'burn' ? G.burnT || 0 : 0, gone = G.mode === 'fail' && G.burnedUp;
    if (!burnFx.length) { for (let i = 0; i < 11; i++) { const s = spr(0xffb060, 1, 0); if (i > 0) { s.material.blending = THREE.NormalBlending; s.material.depthTest = false; } s.renderOrder = 20 - i; s.visible = false; rig.add(s); burnFx.push(s); } }   // the head glows additively; the trail is ordinary paint, so it also shows over white cloud
    satG.visible = !gone; satG.position.z = 0;
    /* The kick-off: the satellite rides its rocket up a quarter-ellipse, straight up off the ground and level by the time it is at height. The booster is a child of the satellite
       group, so it follows; at separation it falls back along the track. */
    if (intro) { koPosed = true; const KO = CC.KO, u = G.koU || 0, burn = G.koBurn || 0, y0 = R * (Math.cos(KO_Z0 / R) - 1) + 1, fl = .85 + .15 * Math.sin(G.clock * 43), nearK = 1 - (G.finK || 0);
      koDeck.visible = false; koBoost.visible = false;                                                   // the rocket itself is never shown: only its light
      satG.scale.setScalar(1); satG.position.set(0, ALT, 0); satG.rotation.set(0, 0, .4 * (G.dep || 0)); satG.visible = G.koT >= KO.arr - .25;   // on station as the light goes out
      /* The climb, watched from where the satellite will be let go: a light coming up off the night side behind you, turning over onto the orbit and arriving. */
      koGlow.forEach((sp, i) => { const lag = i < 2 || i === 6 ? 0 : (i - 1) * (.01 + .045 * (1 - u)), uu = Math.max(0, u - lag), aa = uu * Math.PI / 2;
        sp.position.set(0, y0 + (ALT - y0) * Math.sin(aa), KO_Z0 * Math.cos(aa)); sp.visible = burn > .02 && u - lag > 0;
        const far = i === 6 ? smooth(.25, .8, u) * (1 - smooth(.9, 1, u)) : 1; sp.scale.setScalar(sp.userData.s * (.5 + .9 * u) * fl * (i === 6 ? .5 + 1.6 * u : 1)); sp.material.opacity = sp.userData.o * burn * far * (.35 + .65 * nearK); });
      koPad.visible = burn > .02 && u < .45; koPad.position.set(0, y0 + 1, KO_Z0); koPad.scale.setScalar((30 + 22 * burn) * fl); koPad.material.opacity = .9 * burn * (1 - u / .45);
    } else if (koPosed) { koPosed = false; satG.position.set(0, ALT, 0); satG.rotation.x = 0; satG.scale.setScalar(1); koBoost.visible = false; koPad.visible = false; koDeck.visible = false; for (const sp of koGlow) sp.visible = false; heroLight.intensity = 0; }
    if (bt > 0) {
      const fall = smooth(.5, 5, bt), heat = smooth(1.1, 3.2, bt), spin = bt * bt * .55; burnFall = fall;
      satG.rotation.x += spin * 1.3; satG.rotation.y += spin * .7; satG.rotation.z += spin; satG.position.y = ALT - fall * (ALT - 3.2); satG.position.z = -fall * 26;
      ship.setExplode(smooth(3.1, 5, bt) * 1.2); satG.scale.setScalar(1 - smooth(3.7, 5, bt) * .75);   // it comes apart, and what is left gets smaller as it burns away
      burnFx.forEach((s, i) => { const tail = i > 1, k = tail ? (i - 1) / 9 : 0; s.visible = heat > .01; s.position.set(tail ? Math.sin(i * 2.1 + bt * 9) * .8 * k : 0, satG.position.y + (tail ? k * (3 + fall * 13) : 0), satG.position.z + (tail ? k * (5 + fall * 21) : 0));
        s.scale.setScalar(tail ? (9 + heat * 12) * (1 - k * .6) : i === 0 ? 10 + heat * 26 + Math.sin(bt * 31) * 2.5 : 6 + heat * 9); s.material.opacity = heat * (tail ? .8 * (1 - k * .85) : i === 0 ? .95 : .9);
        s.material.color.setHex(i === 0 ? (bt > 4 ? 0xffffff : 0xffd9a0) : i === 1 ? 0xffb347 : i < 5 ? 0xff8a1e : i < 8 ? 0xe0461a : 0x5a4a48); });
    } else { burnFall = 0; if (satG.scale.x !== 1 && !intro) satG.scale.setScalar(1); if (ship.ex && G.mode !== 'hangar') ship.setExplode(0); for (const s of burnFx) s.visible = false; }
  }
  const pk = plumes.length > 1 ? .8 : 1;
  for (const p of plumes) { p.a.scale.setScalar(.01 + G.burn * (4.2 + Math.random() * 1.1) * pk); p.a.material.opacity = G.burn * .8; p.b.scale.setScalar(.01 + G.burn * 1.8 * pk); p.b.material.opacity = G.burn; }
  const counting = G.mode === 'count';
  ship.setDeploy(counting || intro ? G.dep : 1); ship.fairing(counting || intro ? G.fair : -1); ship.blink(G.clock); ship.setScars(CC.dmgTotal(CC.store));
  chirpLight.position.set(G.x + 2, ALT - 2, -3); chirpLight.intensity = (G.charging ? .6 + G.charge : G.pulse) * 1.6;
  if (intro) { const KO = CC.KO, k = smooth(KO.arr - .4, KO.arr + 1.2, G.koT) * (G.koCam || 0); heroLight.position.set(-11, ALT + 8, 9); heroLight.intensity = 2.1 * k;   // the close-up: a cool rim from behind, and a little warmth from the camera's side
    chirpLight.position.set(7, ALT - 4, -12); chirpLight.intensity = Math.max(chirpLight.intensity, .8 * k); }

  // swath, power needle and the press line
  let any = false;
  for (const t of CC.targets) if (t.inSw && !t.state) any = true;
  beamG.visible = beamOn; beamG.position.x = sq; beamG.position.z = -bz;
  const z = G.charging ? CC.zone(G.charge) : null, hot = G.charging && G.charge > CC.ZONE.b1;
  const zc = !z ? (any ? 0xffffff : beamCol) : z === 'A' ? COL.good : hot ? COL.bogey : z === 'B' ? 0xffd27a : beamCol;
  edgeMat.color.setHex(zc);
  footMat.opacity = .04 + G.pulse * .3 + (any ? .05 : 0); footMat.color.setHex(G.pulse > .05 && G.lastZone === 'A' ? COL.good : beamCol);
  coneMat.opacity = .03 + G.pulse * .16 + (G.charging ? .05 : 0);
  zoneMat.opacity = G.charging ? .3 : .12;
  const len = bm.far - bm.near, sd = bm.near + G.charge * len, Zn = CC.ZONE, zd = bm.near + Zn.a0 * len;
  zoneBand.position.set(0, -zd * zd / (2 * R) + .7, -zd); zoneBand.scale.z = Math.max(.5, (Math.min(1, Zn.a1) - Zn.a0) * len);
  sweep.position.set(0, -sd * sd / (2 * R) + .6, -sd); sweepMat.opacity = G.charging ? 1 : 0; sweepMat.color.setHex(zc);
  const pd = bm.mid + G.v * .45;                                   // start holding when a marker crosses this line
  pressLine.position.set(0, -pd * pd / (2 * R) + .7, -pd); pressMat.opacity = G.charging ? .15 : .6;

  // camera: a top-down beauty pose for the title and results, blending into the chase pose, which looks well down so the Earth fills the frame
  if (G.finK > 0 && G.mode === 'title') G.finK = Math.max(0, G.finK - dt * 1.1);   // back from the finale: the camera comes in again instead of cutting
  G.camBlend = lerp(G.camBlend, live || G.mode === 'burn' || G.finK > 0 || G.mode === 'intro' ? 1 : 0, Math.min(1, dt * (live ? 2.2 : 1.4)));   // the fall is watched from the flight view, not from the title's
  const k = G.camBlend * G.camBlend * (3 - 2 * G.camBlend), tall = gfx.VW < gfx.VH;
  const fw = K.W, wideK = fw > 1 ? 1 : 0; camLean += (clamp(G.vx / Math.max(1, CC.L.latV), -1, 1) * (live ? 1 : 0) - camLean) * Math.min(1, dt * 3.5);   // how hard you are going sideways, smoothed
  T.c1.set(G.x - .15 * G.x / fw - wideK * camLean * 5, ALT + 30 + G.burn * 1.5, 26 + G.burn * 3); T.l1.set(G.x - .07 * G.x / fw + 2.5 + wideK * camLean * 3.5, ALT - 18 - burnFall * 9, -44 - burnFall * 10);   // and the camera follows it down a little
  T.c0.set(G.x + 7 + Math.sin(G.clock * .2) * 2, ALT + (tall ? 60 : 34) + Math.sin(G.clock * .13), tall ? 22 : 10); T.l0.set(G.x + (tall ? 5.1 : -1), ALT, tall ? 22 : -3);
  const lift = (1 - k) * 200;                                        // title and results hang high above the weather; the run dives down to flight altitude
  rig.position.y = lift;
  camera.position.lerpVectors(T.c0, T.c1, k); camera.position.y += lift;
  T.a.lerpVectors(T.l0, T.l1, k); T.a.y += lift;
  const fz = live ? Math.max(G.focusK || 0, (G.teachK || 0) * .6) : 0, fe = fz * fz * (3 - 2 * fz);
  camera.position.lerp(T.a, .09 * fe);                               // focus time: the camera leans in
  G.shake = Math.max(0, G.shake - dt * 2.6);
  const sh = G.shake * 1.5 + G.burn * .07;
  camera.position.x += (Math.random() - .5) * sh; camera.position.y += (Math.random() - .5) * sh;
  T.up.set(-.5 * (1 - k), k, -.87 * (1 - k)).normalize(); camera.up.copy(T.up);   // the horizon stays level: the camera trails the satellite across the field, it does not bank with it
  if (G.mode === 'intro' && G.koCam > 0) { const KO = CC.KO, q = G.koCam, e = q * q * (3 - 2 * q), t = G.koT, u = G.koU || 0;   // the kick-off's own camera
    const hq = smooth(KO.arr - 1.2, KO.cam0 + .4, t), az = lerp(2.86, .5, hq), rr = (tall ? 27 : 18) * lerp(1.08, .92, Math.sin(hq * Math.PI)), up = lerp(1.6, 6.5, hq);   // in front of it looking back, round its sunward side, to behind and above
    T.ip.set(Math.sin(az) * rr, ALT + up, Math.cos(az) * rr);
    const aa = u * Math.PI / 2, y0 = R * (Math.cos(KO_Z0 / R) - 1) + 1, w = (1 - smooth(.55, 1, u)) * .8;   // until it arrives, the eye is on the light
    T.il.set(0, lerp(ALT - .4, y0 + (ALT - y0) * Math.sin(aa), w), lerp(0, KO_Z0 * Math.cos(aa), w)); camera.position.lerp(T.ip, e); T.a.lerp(T.il, e); }
  /* The finale: the camera leaves. From the chase pose it backs straight out until the whole planet fits the frame, a little above the orbit's plane so the orbit reads as a ring. */
  if (G.finK > 0) { const q = G.finK, e = q * q * q * (q * (q * 6 - 15) + 10), D = R * (tall ? 3.9 : 2.9), az = .42 + (G.finT || 0) * .012;   // nearly in the orbit's plane, so the orbit crosses the face of the planet instead of circling its edge
    T.fp.set(Math.sin(az) * .82, .5, Math.cos(az) * .82).normalize().multiplyScalar(D); T.fp.y -= R; T.fl.set(0, -R * (tall ? 1.3 : 1.06), 0);
    camera.position.lerp(T.fp, e); T.a.lerp(T.fl, e); }
  if (G.rearT > 0 && live) { camera.position.set(G.x + (tall ? 2.2 : 4.4), ALT + 2.9, tall ? -19 : -15); T.a.set(G.x - .4, ALT - .2, 9); camera.up.set(0, 1, 0); }   // the look behind: from just ahead of the satellite, back along the orbit
  camera.lookAt(T.a);
  const koLens = G.mode === 'intro' ? (G.koCam || 0) * (1 - (G.finK || 0)) * smooth(CC.KO.arr - 2.5, CC.KO.arr + 1, G.koT) : 0;   // the close-up is shot on a longer lens
  const fov = baseFov + G.burn * 8 * (1 - .6 * fe) - (1 - k) * 22 - fe * 4.5 - koLens * (tall ? 20 : 16);
  if (Math.abs(camera.fov - fov) > .02 || camera.userData.a !== camera.aspect) { camera.fov = fov; camera.userData.a = camera.aspect; camera.updateProjectionMatrix(); }

  // stars fade in daylight; the sun sinks behind the limb as night comes
  stars.position.copy(camera.position); stars.rotation.x = G.s / R; starMat.opacity = .22 + .78 * (1 - L);
  const elev = lerp(-.34, Math.asin(T.sun.y), smooth(0, .3, L)), az = Math.atan2(.5, .7);
  T.v.set(-Math.sin(az) * Math.cos(elev), Math.sin(elev), -Math.cos(az) * Math.cos(elev)).multiplyScalar(11000).add(camera.position);
  const sI = smooth(0, .12, L);
  [sunCore, sunGlow, sunStreak].forEach(s => s.position.copy(T.v));
  { const o = intro ? 1 - (G.finK || 0) : 1; sunCore.material.opacity = sI * o; sunGlow.material.opacity = sI * .5 * o; sunStreak.material.opacity = sI * .45 * o; }   // from far off in the kick-off the only bright point is the launch site
  T.col2.setRGB(1, lerp(.55, .95, smooth(.1, .6, L)), lerp(.3, .86, smooth(.1, .6, L))); sunGlow.material.color.copy(T.col2); sunStreak.material.color.copy(T.col2);

  // bogey
  const ga = ahead(bogeyG, G.gap, G.bx, ALT + 1.5);
  bogeyG.rotation.set(-ga, 0, Math.sin(G.bt * .8) * .35);
  bogeyPlume.scale.setScalar((G.bburn > 0 ? 14 : 6.5) + Math.random() * 1.5);
  bogeyLight.material.opacity = G.dark ? 0 : (G.clock % .5) < .25 ? 1 : .3; bogeyPlume.material.opacity = G.dark && G.bburn <= 0 ? .08 : 1;
  { const off = !!G.shellOff && live; if (bogeyCore.visible !== off) { bogeyCore.visible = off; for (const c of bogeyShell) c.visible = !off; }   // the shell is gone: what flies on is the core
    const tk = live ? G.trk : null, hot = tk ? (G.jammed ? 1 : tk.warn > 0 ? .6 : 0) : 0; jamHalo.visible = hot > 0;
    if (hot) { jamHalo.scale.setScalar((G.jammed ? 26 : 12) * (.8 + .4 * Math.random())); jamHalo.material.opacity = (G.jammed ? .55 : .8) * (Math.random() < .8 ? 1 : .2); }
    bogeyLight.material.color.setHex(hot ? 0xff3df0 : off ? 0xd8c8ff : COL.bogey); }
  bogeyG.visible = G.gap < 1400 && G.mode !== 'title' && !(G.mode === 'intro' && !G.koBogey) && !G.cold;
  const stare = live && !final && G.spotTgt;
  lockLine.visible = final || !!stare;
  if (stare) { ahead({ position: T.v }, stare.s - G.s, stare.x, 1); const p = lockLine.geometry.attributes.position; p.setXYZ(0, G.x, ALT, 0); p.setXYZ(1, T.v.x, T.v.y, T.v.z); p.needsUpdate = true; lockMat.opacity = .5 + .5 * G.charge; lockMat.color.setHex(0xc79bff); }
  if (final) {
    const p = lockLine.geometry.attributes.position;
    p.setXYZ(0, G.x, ALT, 0); p.setXYZ(1, bogeyG.position.x, bogeyG.position.y, bogeyG.position.z); p.needsUpdate = true;
    lockMat.opacity = G.lockOn ? 1 : G.aligned ? .55 : .18; lockMat.color.setHex(G.lockOn ? 0xffffff : COL.chirp);
  }

  // targets: a marker each
  for (const m of markers) m.g.visible = false;
  for (const kx in eventLabels) eventLabels[kx].visible = false;
  let ai = 0, bi = 0, rfi = 0, dui = 0, dki = 0, tli = 0, rpi = 0, uli = 0, spi = 0; const rki = { nav: 0, atc: 0, tv: 0 }; for (const l of aisTags.concat(boxTags, rfTags, duoTags, dkTags, telTags, spTags, rfKind.nav, rfKind.atc, rfKind.tv, upLines, waves, packets)) l.visible = false; for (const rp of ripples) rp.g.visible = false; let pki = 0;
  let rti = 0; for (const l of repTags) l.visible = false;
  noAisTag.visible = !!(G.noAis && G.t - G.noAis.t < 2.4 && G.noAis.s - G.s > -40); if (noAisTag.visible) ahead(noAisTag, G.noAis.s - G.s, G.noAis.x, 11);
  for (const t of CC.targets) {
    const ds = t.s - G.s;
    if (ds < -70 || ds > 700) continue;
    if ((t.dark || t.rf) && !t.rev) continue;                                                    // nobody knows this one is there yet
    if (!t.state && t.type === 'darkship' && t.need === 'spot' && dki < dkTags.length) { const l = dkTags[dki++]; ahead(l, ds, t.x, 22); l.visible = true; }   // labelled from as far as it can be seen
    if (!t.state && t.rep && rti < repTags.length) { const l = repTags[rti++]; ahead(l, ds, t.x, G.frLive && G.frLive.s === t.s ? clamp(15 + ds * .115, 17, 62) + 12 : 22); l.visible = true; }
    if (!t.state && t.need === 'spot' && t.type !== 'darkship' && t.type !== 'tel' && !t.site && !t.vent && !t.rep && G.im !== 'spot' && ds < 760 && spi < spTags.length) { const l = spTags[spi++]; ahead(l, ds, t.x, 22); l.visible = true; }   // until you are in SPOT
    if (!t.state && t.type === 'tel' && t.need === 'spot' && tli < telTags.length) { const l = telTags[tli++]; ahead(l, ds, t.x, 22); l.visible = true; }
    if (!t.state && ds < 460) {
      if (t.ais && ai < aisTags.length) { const l = aisTags[ai++]; ahead(l, ds, t.x, 10); l.visible = true; }
      if (t.rf && t.rfk === 'up' && rfi < rfTags.length) { const l = rfTags[rfi++]; ahead(l, ds, t.x, 12); l.visible = true; }
      if (t.rf && t.rfk !== 'up' && rfKind[t.rfk] && rki[t.rfk] < 3) { const l = rfKind[t.rfk][rki[t.rfk]++]; ahead(l, ds, t.x, 12); l.visible = true; }
      if (t.duo && dui < duoTags.length) { const l = duoTags[dui++]; ahead(l, ds, t.x, 10); l.visible = true; }
      if (t.lead && t.box != null && !(G.boxDone && G.boxDone[t.box]) && bi < boxTags.length) { const l = boxTags[bi++]; ahead(l, ds, t.x, 24); l.visible = true; }
    }
    if (t.rf && !t.state && rpi < ripples.length) {   // it is transmitting: rings on the ground, amber if it answers the bogey
      const rp = ripples[rpi++], up = t.rfk === 'up', ra = ahead(rp.g, ds, t.x, .5); rp.g.rotation.set(-ra, 0, 0); rp.g.visible = true;
      rp.rs.forEach((m, k) => { const ph = (G.clock * (up ? 1.1 : .7) + k / 3 + t.id * .37) % 1; m.scale.setScalar(3 + ph * (up ? 30 : 22)); m.material.opacity = (1 - ph) * (up ? 1 : .6); m.material.color.setHex(up ? 0xffb52e : 0xcfe3ea); });
      { const wv = waves[rpi - 1], beat = (G.clock * (up ? 1.6 : 1) + t.id * .3) % 1, far = clamp(ds / 420, .35, 1.25); ahead(wv, ds, t.x, 3); wv.scale.setScalar((16 + 9 * beat) * far); wv.material.opacity = (up ? 1 : .6) * (1 - beat * .75); wv.material.color.setHex(up ? 0xffb52e : 0xdfeef2); wv.visible = true; }
      if (up && uli < upLines.length && bogeyG.visible) { const l = upLines[uli++], p = l.geometry.attributes.position, fl = .35 + .45 * Math.abs(Math.sin(G.clock * 13 + t.id)) * (Math.sin(G.clock * 3.1 + t.id * 2) > -.3 ? 1 : .15);   // and a link that flickers up to the bogey while it talks
        p.setXYZ(0, rp.g.position.x, rp.g.position.y, rp.g.position.z); p.setXYZ(1, bogeyG.position.x, bogeyG.position.y, bogeyG.position.z); p.needsUpdate = true; l.material.opacity = fl; l.visible = true;
        for (let k = 0; k < 3 && pki < packets.length; k++) { const pk = packets[pki++], u = (G.clock * .8 + k / 3 + t.id * .21) % 1; pk.position.copy(rp.g.position).lerp(bogeyG.position, u); pk.scale.setScalar(2.2 + 2.4 * u); pk.material.opacity = .9 * Math.sin(u * Math.PI); pk.visible = true; } }   // packets climbing the link
    }
    const m = markers[t.id % markers.length], a = ahead(m.g, ds, t.x, 0);
    m.g.rotation.set(-a, 0, 0); m.g.visible = true; m.gem.rotation.y += dt * 2.4;
    const base = t.rep ? 0x8ff5e0 : t.event ? COL.event : t.rf ? (t.rfk === 'up' ? 0xffb52e : 0x8fa3ad) : t.site ? 0x7fe6ff : t.need === 'spot' ? 0xa468ff : t.need === 'scan' ? 0xf2f6f8 : COL.chirp;
    m.sqr.visible = t.need === 'spot' && !t.state; m.sqr.scale.setScalar(t.wide || 1); m.tile.visible = m.sqr.visible && !t.site; m.tile.scale.setScalar((t.wide || 1) * clamp(ds / 210, 1, 3.4));   // drawn larger while it is far away, so it can be seen coming; true size from 210 km in m.wide.visible = !!t.lead && !t.state; m.lm.color.setHex(base); m.lm.opacity = .55 + .4 * Math.sin(G.clock * 7);
    if (t.fake && !t.state) m.g.visible = (G.clock * 9 % 1) < .72;                                    // a decoy gives itself away by flickering
    if (!t.state) { m.gem.scale.setScalar((t.event ? 1.5 + Math.sin(G.clock * 9) * .25 : 1) * (t.inSw ? 1.5 : 1) * (1 + .35 * pop)); m.ring.scale.setScalar(t.event ? 1.5 : 1); m.mat.opacity = .9; m.mat.color.setHex(t.inSw ? (t.need === 'spot' && !t.site ? 0xc9a6ff : 0xffffff) : base); if (t.need === 'scan' && !t.lead) m.gem.scale.multiplyScalar(.7); }
    else if (t.state === 'miss') { m.mat.opacity = .22; m.mat.color.setHex(0x5b6676); m.gem.scale.setScalar(1); m.ring.scale.setScalar(1); }
    else { t.fx = Math.max(0, t.fx - dt * 1.6); m.ring.scale.setScalar(1 + (1 - t.fx) * 2.4); m.gem.scale.setScalar(.2 + t.fx * 1.6); m.mat.opacity = t.fx * .9; m.mat.color.setHex(t.state === 'A' ? COL.good : 0xffffff); }
    if (t.event && !t.state && eventLabels[t.type]) { const lb = eventLabels[t.quiet ? 'volq' : t.type]; ahead(lb, ds, t.x, 21); lb.visible = true; }
    if (t.site && !t.state) { const st = G.sites && G.sites[t.site], rev = CC.siteRev(t, st), lb = eventLabels[t.type === 'town' ? (rev ? 'town1' : 'town0') : rev ? 'site1' : 'site0']; ahead(lb, ds, t.x, 21); lb.visible = true; }
    if (t.vent && !t.state) { const lb = eventLabels.vent; ahead(lb, ds, t.x, 21); lb.visible = true; }
    if (t.key && !t.rep && !t.state) { const lb = eventLabels.key; ahead(lb, ds, t.x, 21); lb.visible = true; }
  }
  /* the finale's cast: the orbit as a thin ring and every satellite on it as a point of light with a tail. You, the bogey ahead of you, your sisters spread round behind,
     and late on, a third light climbing onto an orbit of its own. */
  { const on = G.finK > .02;
    if (on && !finRing) { const pts = []; for (let i = 0; i <= 200; i++) { const a = i / 200 * TAU; pts.push(new THREE.Vector3(0, Math.cos(a) * (R + ALT + 4) - R, -Math.sin(a) * (R + ALT + 4))); }
      const geo = new THREE.BufferGeometry().setFromPoints(pts); finRing = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffd58a, transparent: true, opacity: 0, fog: false })); scene.add(finRing);
      finRing2 = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xff6a7a, transparent: true, opacity: 0, fog: false })); finRing2.position.y = -R; finRing2.geometry = geo.clone().translate(0, R, 0); finRing2.rotation.z = .5; scene.add(finRing2);
      const mk = (color, size, tail, kind) => { const d = { kind, size, tail: [] }; for (let i = 0; i < tail; i++) { const s = spr(color, 1, 0); s.visible = false; scene.add(s); d.tail.push(s); } finDots.push(d); };
      mk(0xffc24a, 400, 26, 'you'); mk(0xff3b5c, 370, 26, 'bogey'); for (let i = 0; i < 8; i++) mk(0xffe2a8, 230, 10, 'sis'); mk(0xff3b5c, 350, 22, 'third');
      [['you', 'YOU', '#ffc24a'], ['bogey', 'BOGEY 2', '#ff5a72'], ['third', 'UNCATALOGUED', '#ff5a72']].forEach(([k, txt, col]) => { const l = mkLabel([txt], col); l.scale.set(1500, 375, 1); l.visible = false; scene.add(l); finDots.find(d => d.kind === k).tag = l; }); }
    if (finRing) { finRing.visible = finRing2.visible = on; for (const d of finDots) { for (const s of d.tail) s.visible = false; if (d.tag) d.tag.visible = false; } }
    if (on && !koSpark) { koSpark = spr(0xffd9a0, 1, 0); scene.add(koSpark); koTag = mkLabel(['LAUNCH SITE'], '#ffc24a'); koTag.scale.set(1500, 375, 1); scene.add(koTag); }
    if (koSpark) { const ko = on && G.mode === 'intro', q = G.finK; koSpark.visible = koTag.visible = ko; if (ko) { koSpark.position.set(0, 20, 74); koSpark.scale.setScalar((300 + 70 * Math.sin(G.clock * 9)) * q); koSpark.material.opacity = q; koTag.position.set(900, 60, 74); koTag.material.opacity = smooth(.55, .9, q); finRing.material.opacity = .5 * q; finRing2.visible = false; } }
    if (on && G.mode !== 'intro') { const q = G.finK, e = q * q * (3 - 2 * q), t3 = Math.max(0, (G.finT || 0) - 7.3), held = G.mode !== 'finale';
      finA = held ? finA + dt * .95 : 3.6 * e + .95 * Math.max(0, (G.finT || 0) - 5.4); finRing.material.opacity = .55 * e;   // round the back while the camera leaves, then up the face of the planet at a pace you can follow finRing2.material.opacity = (held ? .3 : .3 * Math.min(1, t3 / 1.5)) * e;
      const nSis = Math.min(8, CC.sisters ? CC.sisters(CC.store) : 0); let si = 0;
      for (const d of finDots) { let a0, rise = 1, inc = 0, vis = e;
        if (d.kind === 'you') a0 = finA; else if (d.kind === 'bogey') a0 = finA + .16 + .3 * e;
        else if (d.kind === 'sis') { if (si >= nSis) continue; a0 = finA - (++si) * TAU / (nSis + 1); }
        else { if (!held && t3 <= 0) continue; rise = held ? 1 : Math.min(1, t3 / 1.6); inc = .5; a0 = held ? finA * .9 + 1.6 : 5 + .6 * t3; vis = e; }
        d.tail.forEach((s, i) => { const a = a0 - i * .05, rr = R + (ALT + 4) * rise + (rise < 1 ? -30 * (1 - rise) : 0), y = Math.cos(a) * rr, z = -Math.sin(a) * rr, k = 1 - i / d.tail.length;
          s.position.set(-Math.sin(inc) * y, Math.cos(inc) * y - R, z); s.scale.setScalar(d.size * (i ? .2 + .45 * k : 1) * (.55 + .45 * e) * (d.kind === 'third' && rise < 1 ? 1.5 : 1)); s.material.opacity = vis * (i ? .8 * k * k : 1); s.visible = true; });
        if (d.tag && e > .6) { const h = d.tail[0].position; d.tag.position.set(h.x * 1.0, h.y, h.z); T.fl.set(h.x, h.y + R, h.z).normalize(); d.tag.position.addScaledVector(T.fl, 300); d.tag.material.opacity = (e - .6) / .4 * vis; d.tag.visible = true; } } } }
  /* the eruption column: ash climbing out of the vent, and the glow under it. The shader paints the plume on the ground; this is the part that stands up */
  { if (!ashFx.length) { for (let i = 0; i < 12; i++) { const s = spr(0x3a3531, 1, 0); s.material.blending = THREE.NormalBlending; s.visible = false; scene.add(s); ashFx.push(s); } ashGlow = spr(0xff6a1e, 1, 0); ashGlow.visible = false; scene.add(ashGlow);
      for (let i = 0; i < 5; i++) { const s = spr(i < 2 ? 0xffd27a : 0xff7a22, 1, 0); s.visible = false; scene.add(s); fountFx.push(s); } }
    const A = live ? CC.arc : null, e = earthMat.uniforms.uErupt.value.x, P = CC.PLACES, vs = (Math.floor(G.s / K.LAP) + P.volcano.f) * K.LAP, ds = vs - G.s, on = !!(A && A.blown) && e > .45 && ds > -90 && ds < 1500, k = clamp((e - .45) / .9, 0, 1), bang = A ? Math.exp(-Math.max(0, G.t - A.blowT) * 1.6) : 0;   // 'bang': the first seconds, when the glow is at its biggest
    const top = ALT * .78;   // the column stops short of your own height: you fly over it, not through it
    ashFx.forEach((s, i) => { s.visible = on; if (!on) return; const u = ((G.clock * .14 + i / ashFx.length) % 1), h = Math.pow(u, 1.5) * top + 1.2;   // each puff climbs, swells and thins, then starts again at the vent
      ahead(s, ds + u * 34 + Math.sin(i * 2.3) * 2.5, P.volcano.x + u * 20 + Math.sin(i * 1.7 + G.clock * .6) * 2 * u, h); s.scale.setScalar((9 + 46 * u) * (.7 + .3 * k)); s.material.opacity = k * .86 * Math.sin(Math.min(1, u * 5) * Math.PI / 2) * (1 - u * u); });
    fountFx.forEach((s, i) => { s.visible = on; if (!on) return; const u = (G.clock * (1.1 + i * .13) + i * .37) % 1, hh = (4 + 10 * bang + 3 * k) * (i + 1) / 5;   // the fountain: bright beads thrown up from the vent, highest in the first seconds
      ahead(s, ds + Math.sin(i * 3.1) * 1.2, P.volcano.x + Math.sin(i * 1.9 + G.clock * 3) * .8, 1 + hh * (4 * u * (1 - u) + .25)); s.scale.setScalar((5 + 3 * Math.sin(G.clock * 13 + i)) * (1 + 1.4 * bang)); s.material.opacity = k * (.55 + .45 * bang); });
    ashGlow.visible = on; if (on) { ahead(ashGlow, ds, P.volcano.x, 1.5); ashGlow.scale.setScalar((22 + 6 * Math.sin(G.clock * 11) + 5 * Math.sin(G.clock * 4.3)) * (1 + 3.2 * bang)); ashGlow.material.opacity = Math.min(1, .85 * k + bang); } }
  /* the crowd: every other transmitter in earshot, small and pale, as far out as the ground goes. Only with a listening satellite alongside */
  { if (!crowdFx.length) { const geo = new THREE.RingGeometry(.86, 1, 32); geo.rotateX(-Math.PI / 2); for (let i = 0; i < 14; i++) { const g = new THREE.Group(), rs = []; for (let k = 0; k < 2; k++) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xcfe3ea, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false })); g.add(m); rs.push(m); } const dot = spr(0xd8ecf2, 3, 0); dot.material.depthTest = false; dot.position.y = 1.4; g.add(dot); g.visible = false; scene.add(g); crowdFx.push({ g, rs, dot }); } }   // rings for close up, a blinking point of light for far off
    let ci = 0; const hear = live && G.wing === 'sigint';
    if (hear) for (const c of CC.crowd) { const ds = c.s - G.s; if (ds < -30 || ds > 640 || ci >= crowdFx.length) continue; const f = crowdFx[ci++], a = ahead(f.g, ds, c.x, .4), fade = Math.min(1, (640 - ds) / 120);
      f.g.rotation.set(-a, 0, 0); f.g.visible = true; f.rs.forEach((m, k) => { const ph = (G.clock * (.45 + c.k * .5) + k / 2 + c.k * 7) % 1; m.scale.setScalar(2 + ph * (9 + c.k * 8)); m.material.opacity = (1 - ph) * .55 * fade; });
      { const bl = Math.pow(Math.abs(Math.sin(G.clock * (1.3 + c.k * 2.2) + c.k * 40)), 6); f.dot.scale.setScalar((3 + 5 * bl) * clamp(ds / 300, .6, 1.5)); f.dot.material.opacity = (.22 + .7 * bl) * fade; } }
    for (; ci < crowdFx.length; ci++) crowdFx[ci].g.visible = false; }
  // what the listening satellite has just registered: a brief line from the transmitter up to it
  pingLines.forEach((l, i) => { const pg = (G.pings || [])[i], age = pg ? G.clock - pg.t : 9; l.visible = !!pg && age < .8 && live; if (!l.visible) return;
    const q = l.geometry.attributes.position, a = (pg.s - G.s) / R, rr = R + .5; q.setXYZ(0, pg.x, rr * Math.cos(a) - R, -rr * Math.sin(a)); q.setXYZ(1, G.x + 3.8, ALT + .7, 5.6); q.needsUpdate = true; l.material.opacity = (1 - age / .8) * .9; });
  // the start line of the next orbit, kept in view until it is well behind
  {
    const nb = Math.floor((G.s + 70) / K.LAP) + 1, ds = nb * K.LAP - G.s;
    lapGate.visible = (G.mode === 'run' || G.mode === 'final') && ds < 900;
    if (lapGate.visible) {
      const a = ahead(lapGate, ds, 0, 0); lapGate.rotation.set(-a, 0, -aheadB); lapGate.scale.x = K.W; gateLabel.scale.x = 52 / K.W; gateMat.opacity = .5 + .25 * Math.sin(G.clock * 6);
      if (gateN !== nb + 1) { gateN = nb + 1; const e = labels.find(l => l.s === gateLabel); e.lines = ['ORBIT ' + gateN, 'START']; const old = gateLabel.material.map; gateLabel.material.map = labelTex(e.lines, e.color); if (old) old.dispose(); }
    }
  }
  // the downlink ring
  for (const rp of rings) rp.g.visible = false;
  for (const g of CC.rings) {
    const ds = g.s - G.s; if (ds < -120 || ds > 800) continue;
    const rp = rings[(g.id != null ? g.id : g.n) % rings.length], a = ahead(rp.g, ds, g.x, ALT); rp.g.rotation.set(-a, 0, 0); rp.g.visible = true; rp.g.scale.setScalar(g.small ? .66 : 1);   // a mobile station's beam is narrower
    if (!g.state) { const p = .75 + .25 * Math.sin(G.clock * 5); rp.mat.opacity = p; rp.mat.color.setHex(COL.link); rp.ring.scale.setScalar(1); rp.discMat.opacity = .05 + (G.board.length ? .05 * p : 0); rp.beamMat.uniforms.uAlpha.value = .16; }
    else { g.fx = Math.max(0, g.fx - dt * 1.8); if (g.state === 'hit') { rp.ring.scale.setScalar(1 + (1 - g.fx) * 1.6); rp.mat.opacity = g.fx; rp.mat.color.setHex(0xffffff); } else { rp.mat.opacity = .25; rp.mat.color.setHex(0x5b6676); } rp.discMat.opacity = 0; rp.beamMat.uniforms.uAlpha.value = .16 * g.fx; }
  }

  // debris
  for (const p of debrisPool) p.g.visible = false;
  for (const d of CC.debris) {
    const p = debrisPool[d.id % debrisPool.length], a = ahead(p.g, d.s - G.s, d.x, d.alt);
    p.g.rotation.x = -a; p.g.visible = !d.gone; p.m.scale.set(d.sx, d.sy, d.sz);
    const gl = p.g.children[1]; gl.scale.setScalar(6.5 * (1 + .5 * pop)); gl.material.opacity = .45 + .35 * pop;   // enough to flag it as a hazard without hiding what it is
    p.m.rotation.x += d.spin * dt; p.m.rotation.y += d.spin * .7 * dt;
  }
  // hostile satellites and their threat lines
  for (const p of intPool) p.g.visible = false;
  for (const p of stalkPool) p.g.visible = false;
  for (const rb of ribbons) rb.m.visible = false;
  let ri = 0;
  { const ds0 = live && G.trk ? G.trk.darts : null; dartFx.forEach((g, i) => { const d = ds0 && ds0[i]; g.visible = !!d && !d.done; if (!g.visible) return;
      const aim = Math.min(1, d.t / .62), fly = clamp((d.t - .62) / .3, 0, 1), dz = (G.gap - 5) * (1 - fly) - 2 * fly, x = lerp(G.bx, d.x, aim);   // it leaves the bogey sideways onto your lane, then comes straight down it
      const a = ahead(g, dz, x, ALT + .6); g.rotation.set(-a, 0, 0); g.scale.setScalar(1 + .25 * Math.sin(G.clock * 40));
      if (ri < ribbons.length) setRibbon(ribbons[ri++], 2, Math.max(8, G.gap - 4), d.x, 1.1, ALT - .6, (G.clock % .16) < .08 ? .75 : .4); }); }
  for (const h of CC.hostiles) {
    const ds = h.s - G.s, blink = (G.clock % .24) < .12;
    if (h.kind === 'int') {
      const p = intPool[h.id % intPool.length], a = ahead(p.g, ds, h.x, ALT + .3);
      p.g.rotation.set(-a, 0, G.clock * 3); p.g.visible = ds > -60; p.glow.scale.setScalar((h.commit ? (blink ? 15 : 9) : 9) * (1 + .5 * pop));
      if (ds > 4 && ri < ribbons.length) setRibbon(ribbons[ri++], 2, Math.min(ds, 620), h.x, h.commit ? 1.5 : .6, ALT - .6, h.commit ? (blink ? .7 : .4) : .16);
    } else {
      const p = stalkPool[h.id % stalkPool.length], a = ahead(p.g, ds, h.x, ALT + .3 + (h.rise || 0));
      p.g.rotation.set(-a, 0, (h.rise || 0) * .04); p.g.visible = true;
      if ((h.st === 'lunge' || h.st === 'dash') && !h.passed && ri < ribbons.length) setRibbon(ribbons[ri++], ds, 110, h.lockX, 1.7, ALT - .6, blink ? .75 : .45);
    }
  }

  // the lane you flew on the last pass over a watch site: put the swath centre on it and the two images line up
  { const run = G.mode === 'run' || G.mode === 'final', g0 = run && CC.ghostX ? CC.ghostX(G.s, 1) : NaN, near = !isNaN(g0) && Math.abs(G.x - g0) < 3 * (1 + (K.W - 1) * .45);   // on last orbit's line the ribbon lights up
    ghostOn += ((near ? 1 : 0) - ghostOn) * Math.min(1, dt * 8);
    ghostRib.forEach((rb, i) => { let any = false; const sA = Math.ceil((G.s - 40) / GH_DS) * GH_DS, wv = i ? .3 : .55, lum = i ? .14 : .42 + .2 * ghostOn;
      for (let k = 0; k < GH_N; k++) { const s = sA + k * GH_DS, ds = s - G.s, gx = run ? CC.ghostX(s, i + 1) : NaN, o = k * 6, ok = !isNaN(gx);
        if (ok) { any = true; ahead(ghostP, ds, gx, ALT - .35); } else if (!k) ghostP.position.set(G.x, ALT, 0);
        const p = ghostP.position, w = wv * (1 + Math.max(0, ds) / 320), dash = Math.round(s / GH_DS) % 2 ? 1 : .12, c = ok ? lum * dash * smooth(6, 40, ds) * (1 - smooth(360, 650, ds)) : 0;
        rb.pos[o] = p.x - w; rb.pos[o + 1] = p.y; rb.pos[o + 2] = p.z; rb.pos[o + 3] = p.x + w; rb.pos[o + 4] = p.y; rb.pos[o + 5] = p.z;
        const cr = c * lerp(.45, .8, ghostOn), cg = c * lerp(.9, 1, ghostOn), cb = c; rb.col[o] = rb.col[o + 3] = cr; rb.col[o + 1] = rb.col[o + 4] = cg; rb.col[o + 2] = rb.col[o + 5] = cb; }
      rb.m.visible = any; if (any) { rb.m.geometry.attributes.position.needsUpdate = true; rb.m.geometry.attributes.color.needsUpdate = true; } });
    /* the interferogram on the ground: faint and full of stripes while you are off the line, opening into clean rings as you come onto it, and bright the moment the second image is taken */
    const fr = u.uFr.value, fp = u.uFrP.value, h = G.frHit, lv = G.frLive, age = h ? G.clock - h.c0 : 9;
    if (run && h && age < 3.4) { fr.set(h.x, frac(h.s / K.LAP) * K.LAP, 36, h.lost ? .55 * (1 - smooth(.4, 1.3, age)) : 1 - smooth(1.8, 3.4, age)); fp.set(h.rings, h.ramp, h.noise, lerp(.55, 1, smooth(0, .28, age))); }
    else if (run && lv) { const ds = lv.s - G.s, coh = 1 - lv.noise; fr.set(lv.x, frac(lv.s / K.LAP) * K.LAP, 36, (.25 + .4 * coh) * (1 - smooth(380, 560, ds))); fp.set(lv.rings, lv.ramp, lv.noise, .72); }
    else fr.w = 0;
    { const on = run && lv && !(h && age < .6), ds = on ? lv.s - G.s : 0; holoK += ((on && ds > 40 ? 1 : 0) - holoK) * Math.min(1, dt * 7); holo.visible = holoK > .02 && !!lv;
      if (holo.visible) { const sc = clamp(15 + ds * .115, 17, 62); ahead(holo, ds, lv.x, 7 + sc / 2); holo.quaternion.copy(camera.quaternion); holo.scale.set(sc, sc, 1); holo.material.uniforms.uP.value.set(lv.rings, lv.ramp, lv.noise, holoK * (1 - smooth(470, 560, ds))); holo.userData.top = 7 + sc + 4; } } }
  ghostSp.visible = !!(live && G.ghost && G.ghost.s - G.s > -10 && G.ghost.s - G.s < 640); laneTag.visible = ghostSp.visible && G.ghost.s - G.s > 70;
  if (ghostSp.visible) { ahead(ghostSp, G.ghost.s - G.s, G.ghost.x, 1.5); ghostSp.scale.setScalar(13 + 2 * Math.sin(G.clock * 6)); ahead(laneTag, G.ghost.s - G.s, G.ghost.x, 9); }
  // focus time: a ring closes on each threat in your path and touches it as it reaches you
  for (const c of cdPool) c.visible = false;
  if (fk > .04) {
    let ci = 0; const v = Math.max(60, G.v);
    const put = (ds, x, alt, tt, size, col) => {
      if (ci >= cdPool.length || !(tt > 0) || tt > 1.6) return; const c = cdPool[ci++], u = tt / 1.6;
      ahead(c, ds, x, alt); c.scale.setScalar(size * (1 + 3.4 * u)); c.material.opacity = fk * (1 - .3 * u); c.material.color.setHex(col); c.visible = true;
    };
    for (const h of CC.hostiles) { if (h.passed || h.kind !== 'int') continue; const ds = h.s - G.s; if (Math.abs(h.x - G.x) < 22) put(ds, h.x, ALT + .3, ds / (v + 140), 7.5, 0xff3b5c); }
    for (const d of CC.debris) { if (d.gone || d.passed) continue; const ds = d.s - G.s; if (Math.abs(d.x - G.x) < d.r + 12) put(ds, d.x, d.alt, ds / v, d.r * 2 + 3.5, 0xffb52e); }
  }
  if (fk > .25) for (const d of CC.debris) {   // in focus time every piece of debris ahead gets a lane mark
    const ds = d.s - G.s; if (d.gone || ds < 2 || ds > 190 || ri >= ribbons.length) continue;
    setRibbon(ribbons[ri++], Math.max(2, ds - 8), ds + 8, d.x, d.r + 1.2, ALT - .6, .55 * fk);
  }

  ambientStep(live);

  // streaks
  {
    const ud = streaks.userData, n = ud.z.length, sl = G.v * .045 * (1 + G.burn * .8), adv = G.v * 1.25 * dt;
    for (let i = 0; i < n; i++) {
      ud.z[i] += adv;
      if (ud.z[i] > camera.position.z + 8) { ud.z[i] = -260 - Math.random() * 460; ud.x[i] = camera.position.x + (Math.random() * 2 - 1) * 120; ud.y[i] = ALT - 14 + Math.random() * 40; }
      const o = i * 6; streakPos[o] = ud.x[i]; streakPos[o + 1] = ud.y[i]; streakPos[o + 2] = ud.z[i]; streakPos[o + 3] = ud.x[i]; streakPos[o + 4] = ud.y[i]; streakPos[o + 5] = ud.z[i] - sl;
    }
    streaks.geometry.attributes.position.needsUpdate = true;
    streaks.material.opacity = G.burn * .16;
  }
};
})();
