/* Chirp Chase · ships.js
   The three airframes and the module pods, modelled in code. All of them are invented for this game.
   CC.buildShip(id, { studio }) returns a ship with: root (add it to a scene), setDeploy, setExplode, setLivery, setScars, setMods, fairing, dispose.
   Axes: +Y up, the satellite flies towards -Z. */
(function () {
'use strict';
const { TAU, rng } = CC.u, PI = Math.PI;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t, a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
let TX = null;

/* ================= textures, painted once and shared by every ship ================= */
function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), c); return c; }
function ctex(c, srgb) { const t = new THREE.CanvasTexture(c); if (srgb) t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
/* a normal map from the brightness of a height canvas */
function normalFrom(c, k) {
  const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data;
  return ctex(canvas(w, h, g => {
    const im = g.createImageData(w, h), o = im.data, H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k, l = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      o[i] = (-dx * l * .5 + .5) * 255; o[i + 1] = (dy * l * .5 + .5) * 255; o[i + 2] = (l * .5 + .5) * 255; o[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }), false);
}
function textures() {
  if (TX) return TX;
  const r = rng(77); TX = {};
  /* solar cells: two columns by four rows to a tile, cropped corners, bus bars and fine fingers */
  const cellPath = (g, x, y, w, h) => { const c = 5; g.beginPath(); g.moveTo(x + c, y); g.lineTo(x + w - c, y); g.lineTo(x + w, y + c); g.lineTo(x + w, y + h - c); g.lineTo(x + w - c, y + h); g.lineTo(x + c, y + h); g.lineTo(x, y + h - c); g.lineTo(x, y + c); g.closePath(); };
  TX.cells = ctex(canvas(256, 256, g => {
    g.fillStyle = '#20242b'; g.fillRect(0, 0, 256, 256);
    for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 2; cx++) {
      const x = cx * 128 + 3, y = cy * 64 + 3, v = r();
      const gr = g.createLinearGradient(x, y, x + 122, y + 58); gr.addColorStop(0, 'rgb(' + (9 + v * 6 | 0) + ',' + (14 + v * 8 | 0) + ',' + (30 + v * 16 | 0) + ')'); gr.addColorStop(1, 'rgb(' + (5 + v * 4 | 0) + ',' + (8 + v * 6 | 0) + ',' + (19 + v * 10 | 0) + ')');
      cellPath(g, x, y, 122, 58); g.fillStyle = gr; g.fill();
      g.fillStyle = 'rgba(150,170,205,.10)'; for (let i = 3; i < 58; i += 3) g.fillRect(x + 2, y + i, 118, .6);
      g.fillStyle = 'rgba(196,206,222,.55)'; g.fillRect(x + 39, y + 1, 1.4, 56); g.fillRect(x + 81, y + 1, 1.4, 56);
      g.fillStyle = 'rgba(205,212,224,.8)'; g.fillRect(x + 37, y - 3, 5, 4); g.fillRect(x + 79, y - 3, 5, 4);
    }
  }), true);
  TX.cellsN = normalFrom(canvas(256, 256, g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#b4b4b4';
    for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 2; cx++) { cellPath(g, cx * 128 + 3, cy * 64 + 3, 122, 58); g.fill(); }
    g.fillStyle = '#fff'; for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 2; cx++) { g.fillRect(cx * 128 + 42, cy * 64 + 4, 2, 56); g.fillRect(cx * 128 + 84, cy * 64 + 4, 2, 56); }
  }), 2.2);
  /* radar tiles: cream radiating patches in a grey lattice */
  const tilesDraw = (g, lo, hi, dot) => {
    g.fillStyle = lo; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = hi; g.fillRect(x * 64 + 3, y * 64 + 3, 58, 58); if (dot) { g.fillStyle = dot; [[9, 9], [55, 9], [9, 55], [55, 55]].forEach(p => g.fillRect(x * 64 + p[0] - 1.5, y * 64 + p[1] - 1.5, 3, 3)); g.strokeStyle = 'rgba(120,124,128,.35)'; g.lineWidth = 1; g.strokeRect(x * 64 + 16.5, y * 64 + 16.5, 31, 31); } }
  };
  TX.tiles = ctex(canvas(128, 128, g => tilesDraw(g, '#6f7680', '#dcd8cc', '#8f8d86')), true);
  TX.tilesN = normalFrom(canvas(128, 128, g => tilesDraw(g, '#000', '#c8c8c8', null)), 2.4);
  /* the back of a panel: ribs, gold traces and connector boxes */
  const deckDraw = (g, h) => {
    g.fillStyle = h ? '#404040' : '#1a1d23'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = h ? '#9a9a9a' : '#262a32'; for (let i = 0; i < 4; i++) { g.fillRect(0, 14 + i * 64, 256, 12); g.fillRect(14 + i * 64, 0, 5, 256); }
    g.fillStyle = h ? '#d0d0d0' : '#3a3f49'; g.fillRect(0, 0, 256, 4); g.fillRect(0, 0, 4, 256);
    if (!h) {
      g.strokeStyle = '#b98f3e'; g.lineWidth = 2; g.beginPath(); g.moveTo(40, 0); g.lineTo(40, 96); g.lineTo(150, 96); g.lineTo(150, 256); g.moveTo(46, 0); g.lineTo(46, 90); g.lineTo(210, 90); g.lineTo(210, 170); g.stroke();
      g.fillStyle = '#9aa2ad'; [[146, 120, 14, 22], [204, 166, 16, 12], [84, 190, 22, 14], [30, 140, 12, 18]].forEach(b => g.fillRect(b[0], b[1], b[2], b[3]));
      g.fillStyle = '#0f1115'; [[100, 40, 30, 18], [176, 206, 26, 26]].forEach(b => g.fillRect(b[0], b[1], b[2], b[3]));
    } else { g.fillStyle = '#e0e0e0'; [[146, 120, 14, 22], [204, 166, 16, 12], [84, 190, 22, 14], [30, 140, 12, 18], [100, 40, 30, 18], [176, 206, 26, 26]].forEach(b => g.fillRect(b[0], b[1], b[2], b[3])); }
  };
  TX.deck = ctex(canvas(256, 256, g => deckDraw(g, false)), true);
  TX.deckN = normalFrom(canvas(256, 256, g => deckDraw(g, true)), 2);
  /* crinkled foil blanket */
  { const b = CC.bakeFoil(), t = new THREE.DataTexture(b.data, b.w, b.h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; TX.foilN = t; }
  /* knitted wire mesh, used as an alpha map */
  TX.meshA = ctex(canvas(64, 64, g => { g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#fff'; g.lineWidth = 2.2; for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } }), false);
  /* a scorch mark with bright scratches */
  TX.scorch = new THREE.CanvasTexture(canvas(128, 128, g => {
    for (let i = 0; i < 26; i++) { const a = r() * TAU, d = r() * 30, rad = 10 + r() * 26, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(8,6,5,.5)'); gr.addColorStop(1, 'rgba(8,6,5,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
    g.strokeStyle = 'rgba(215,222,232,.75)'; g.lineWidth = 1;
    for (let i = 0; i < 7; i++) { const a = r() * TAU, l = 14 + r() * 30; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * l, 64 + Math.sin(a) * l); g.lineTo(64 + Math.cos(a + .3) * l * 1.3, 64 + Math.sin(a + .3) * l * 1.3); g.stroke(); }
    g.fillStyle = '#050403'; g.beginPath(); g.arc(64, 64, 5, 0, TAU); g.fill();
  }));
  TX.glow = new THREE.CanvasTexture(canvas(64, 64, g => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.22, 'rgba(255,255,255,.55)'); gr.addColorStop(.6, 'rgba(255,255,255,.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }));
  return TX;
}

/* ================= materials: one set per ship, so a livery can recolour them ================= */
const gamma = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n\tgl_FragColor.rgb = pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(0.4545));'); };
function materials(studio) {
  const T = textures(), list = [], v2 = s => new THREE.Vector2(s, s);
  const mk = (o, phys) => { const m = new (phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)(Object.assign({ fog: false }, o)); m.color.convertSRGBToLinear(); m.onBeforeCompile = gamma; list.push(m); return m; };
  const lamp = c => { const m = new THREE.MeshBasicMaterial({ color: c, fog: false }); list.push(m); return m; };
  const M = {
    list,
    foil: mk({ color: 0xd9a441, metalness: 1, roughness: .32, normalMap: T.foilN, normalScale: v2(.75) }),
    cells: studio ? mk({ color: 0xa9b4cc, map: T.cells, normalMap: T.cellsN, normalScale: v2(.6), metalness: .6, roughness: .32, clearcoat: .7, clearcoatRoughness: .1 }, true)
                  : mk({ color: 0xb4c0dc, map: T.cells, normalMap: T.cellsN, normalScale: v2(.35), metalness: 0, roughness: .9 }),   // rough on purpose: in the chase you look towards the sun, and a glossy panel turns into a white glare
    tiles: mk({ color: 0xffffff, map: T.tiles, normalMap: T.tilesN, normalScale: v2(.8), metalness: .1, roughness: .7 }),
    deck: mk({ color: 0xffffff, map: T.deck, normalMap: T.deckN, normalScale: v2(.9), metalness: studio ? .65 : .2, roughness: studio ? .46 : .88 }),
    alu: mk({ color: 0xb9c1cc, metalness: .95, roughness: .36 }),
    black: mk({ color: 0x15171c, metalness: .5, roughness: .5 }),
    alu2: mk({ color: 0xb9c1cc, metalness: .95, roughness: .36, side: THREE.DoubleSide }), black2: mk({ color: 0x15171c, metalness: .5, roughness: .5, side: THREE.DoubleSide }),
    white: mk({ color: studio ? 0x8a9098 : 0xb9bec6, metalness: 0, roughness: .55 }),
    dish: mk({ color: studio ? 0x9aa0a8 : 0xc0c5cc, metalness: 0, roughness: .5, side: THREE.DoubleSide }),
    shell: mk({ color: 0xdfe3e8, metalness: .1, roughness: .5, side: THREE.DoubleSide }),
    accent: mk({ color: 0xffb52e, metalness: .25, roughness: .42 }),
    mesh: mk({ color: 0xe9c26c, metalness: 1, roughness: .34, alphaMap: T.meshA, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    glass: mk({ color: 0x05070a, metalness: 1, roughness: .06 }),
    gAmber: lamp(0xffc45a), gCyan: lamp(0x8ff0ff), gGreen: lamp(0x6dffb0), gRed: lamp(0xff5a6e),
    scorch: new THREE.MeshBasicMaterial({ map: T.scorch, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  };
  list.push(M.scorch);
  M.dead = new THREE.MeshBasicMaterial({ color: 0x07080a, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); list.push(M.dead);   // a dead cell or a dead radar element
  M.bare = mk({ color: 0x8b9099, metalness: .8, roughness: .45, side: THREE.DoubleSide }); M.kapton = mk({ color: 0xa8742a, metalness: .55, roughness: .4, side: THREE.DoubleSide }); M.dead.side = THREE.DoubleSide;
  [M.bare, M.kapton].forEach(m => { m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -3; });   // bare structure where the surface is gone
  return M;
}

/* ================= a small modelling kit ================= */
function kit() {
  let cur = null;
  const k = {
    at(g) { cur = g; return g; },
    grp(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); (parent || cur).add(g); return g; },
    mesh(geo, m, x, y, z, rx, ry, rz) { const o = new THREE.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); cur.add(o); return o; },
    box(m, w, h, d, x, y, z, rx, ry, rz) { return k.mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, rx, ry, rz); },
    cyl(m, r0, r1, h, seg, x, y, z, rx, ry, rz) { return k.mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m, x, y, z, rx, ry, rz); },
    strut(m, a, b, rad) { const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, d.length(), 6), m); o.position.copy(a).add(b).multiplyScalar(.5); o.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); cur.add(o); return o; },
    /* a flat panel from a convex outline in x and z: a frame-coloured body with a textured face on top and underneath */
    slab(pts, t, top, bot, edge, uTop, uBot) {
      const sh = new THREE.Shape(); pts.forEach((p, i) => i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1]));
      const body = new THREE.ExtrudeGeometry(sh, { depth: t - .02, bevelEnabled: false }); body.rotateX(PI / 2); body.translate(0, t / 2 - .01, 0);
      k.mesh(body, edge);
      let cx = 0, cz = 0; pts.forEach(p => { cx += p[0] / pts.length; cz += p[1] / pts.length; });
      const ins = pts.map(p => { const dx = p[0] - cx, dz = p[1] - cz, l = Math.hypot(dx, dz) || 1, m = Math.min(.07, l * .2); return [p[0] - dx / l * m, p[1] - dz / l * m]; });
      const a = ins[0], b = ins[1], c = ins[2], up = ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])) > 0;
      const face = (y, m, u, topSide) => {
        const pos = [], uv = [], nor = [], idx = [];
        ins.forEach(p => { pos.push(p[0], y, p[1]); uv.push(p[0] / u, p[1] / u); nor.push(0, topSide ? 1 : -1, 0); });
        for (let i = 1; i < ins.length - 1; i++) (up === topSide) ? idx.push(0, i, i + 1) : idx.push(0, i + 1, i);
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
        return k.mesh(g, m);
      };
      face(t / 2 + .003, top, uTop || 1, true); face(-t / 2 - .003, bot, uBot || 1, false);
    }
  };
  return k;
}
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/* ================= module pods: each sits on a hardpoint, base at the origin, about one unit square ================= */
const POD = {
  wheels(k, M, g) { k.box(M.alu, .9, .1, .9, 0, .11, 0); [[-.23, -.2], [.23, -.2], [0, .22]].forEach(p => { k.cyl(M.black, .21, .21, .2, 20, p[0], .27, p[1]); k.cyl(M.alu, .07, .07, .25, 10, p[0], .27, p[1]); k.mesh(new THREE.TorusGeometry(.2, .024, 6, 20), M.accent, p[0], .27, p[1], PI / 2); }); },
  amp(k, M, g) { k.box(M.black, .8, .26, .8, 0, .19, 0); for (let i = 0; i < 6; i++) k.box(M.alu, .74, .2, .04, 0, .42, -.3 + i * .12); k.box(M.gAmber, .82, .05, .05, 0, .2, .41); k.box(M.gAmber, .82, .05, .05, 0, .2, -.41); },
  antenna(k, M, g) { k.box(M.alu, .08, .34, .08, -.3, .22, 0); k.box(M.alu, .08, .5, .08, .3, .3, 0); const t = k.grp(g, 0, .47, 0); t.rotation.z = .28; k.at(t); k.slab(rect(-.52, -.5, .52, .5), .05, M.tiles, M.deck, M.alu, 1, 2.2); k.at(g); },
  scan(k, M, g) { k.box(M.alu, .9, .1, .2, 0, .11, 0); [-.5, 0, .5].forEach((a, i) => { const t = k.grp(g, (i - 1) * .3, .34, 0); t.rotation.z = -a; k.at(t); k.slab(rect(-.13, -.48, .13, .48), .04, M.tiles, M.black, M.alu, 1, 1); k.at(g); }); k.box(M.gAmber, .9, .03, .04, 0, .17, 0); },
  squint(k, M, g) { k.box(M.alu, .07, .3, .07, -.4, .2, 0); k.box(M.alu, .07, .3, .07, .4, .2, 0); k.mesh(new THREE.TorusGeometry(.4, .035, 8, 28), M.alu, 0, .36, 0, PI / 2); const t = k.grp(g, 0, .36, 0); t.rotation.set(.3, 0, .28); k.at(t); k.cyl(M.tiles, .33, .33, .05, 24); k.cyl(M.black, .1, .1, .09, 12); k.at(g); },
  recorder(k, M, g) { k.box(M.black, .82, .34, .6, 0, .23, 0); k.box(M.alu, .86, .05, .64, 0, .08, 0); for (let i = 0; i < 4; i++) k.box(M.gGreen, .06, .06, .02, -.27 + i * .18, .3, -.31); k.box(M.alu, .5, .04, .04, 0, .43, 0); k.box(M.alu, .04, .06, .04, -.23, .41, 0); k.box(M.alu, .04, .06, .04, .23, .41, 0); },
  laser(k, M, g) { k.cyl(M.alu, .27, .3, .2, 20, 0, .16, 0); k.mesh(new THREE.SphereGeometry(.24, 20, 14), M.white, 0, .44, 0); k.cyl(M.black, .1, .1, .32, 14, 0, .44, -.24, PI / 2); k.cyl(M.gGreen, .075, .075, .02, 14, 0, .44, -.405, PI / 2); },
  ai(k, M, g) { k.box(M.foil, .74, .08, .74, 0, .1, 0); k.box(M.black, .5, .06, .5, 0, .17, 0); k.box(M.gCyan, .24, .03, .24, 0, .21, 0); for (let i = 0; i < 5; i++) { k.box(M.alu, .03, .05, .03, -.3 + i * .15, .16, .33); k.box(M.alu, .03, .05, .03, -.3 + i * .15, .16, -.33); } },
  thruster(k, M, g) { k.box(M.alu, .5, .3, .3, 0, .21, -.15); k.cyl(M.black, .34, .3, .42, 24, 0, .4, .16, PI / 2); k.mesh(new THREE.TorusGeometry(.2, .045, 8, 24), M.gCyan, 0, .4, .375); k.cyl(M.alu, .07, .07, .1, 10, 0, .4, .37, PI / 2); },
  shield(k, M, g) { [[.62, M.alu2], [.52, M.black2]].forEach(p => k.mesh(new THREE.CylinderGeometry(p[0], p[0], .7, 18, 1, true, PI - .85, 1.7), p[1], 0, .42, .32)); k.box(M.alu, .06, .3, .5, -.3, .2, .05); k.box(M.alu, .06, .3, .5, .3, .2, .05); },
  decoy(k, M, g) { k.box(M.alu, .7, .1, .7, 0, .11, 0); [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17]].forEach(p => { k.cyl(M.black, .13, .13, .5, 14, p[0], .38, p[1], -.2); k.cyl(M.gRed, .1, .1, .02, 14, p[0], .635, p[1] - .05, -.2); }); },
  wingman(k, M, g) { k.box(M.alu, .1, .28, .7, -.3, .2, 0); k.box(M.alu, .1, .28, .7, .3, .2, 0); k.box(M.black, .7, .06, .2, 0, .35, 0); k.mesh(new THREE.SphereGeometry(.26, 18, 8, 0, TAU, 0, 1.0), M.dish, 0, .22, 0, PI); k.cyl(M.gCyan, .04, .04, .06, 8, 0, .5, 0); }
};
function buildPod(id, k, M, mount) {
  const g = k.grp(mount, 0, 0, 0); k.at(g);
  k.box(M.black, 1.02, .06, 1.02, 0, .03, 0);
  POD[id](k, M, g);
  return g;
}
/* The wingman: a second small satellite. The radar twin is a little copy of you; the three sensor wingmen each carry what their sensor needs, so you can tell them apart at a glance. */
function buildWingman(k, M, parent, kind) {
  const g = k.grp(parent, 0, 0, 0); k.at(g);
  if (kind === 'optical') {            // a telescope: a white tube with a dark mouth and an open lid, one wing kept out of its view
    k.box(M.white, .8, .7, .9, 0, 0, .35); k.box(M.foil, .84, .16, .94, 0, -.1, .35);
    k.cyl(M.white, .36, .36, 1.5, 24, 0, 0, -.7, PI / 2); k.cyl(M.black, .37, .37, .1, 24, 0, 0, -1.42, PI / 2); k.cyl(M.glass, .3, .3, .04, 24, 0, 0, -1.3, PI / 2);
    k.box(M.white, .74, .04, .74, 0, .62, -1.6, -.9, 0, 0); k.box(M.alu, .06, .3, .06, 0, .45, -1.38);
    k.box(M.cells, .9, .05, 1.5, 0, .5, .45); k.box(M.alu, .06, .14, .06, 0, .41, .45); k.cyl(M.gCyan, .05, .05, .06, 8, .3, .37, .7);
  } else if (kind === 'thermal') {     // infrared: a gold body, a short dark baffle, and a big white radiator turned to cold space to keep the detector cold
    k.box(M.foil, .8, .6, 1.1, 0, 0, .1); k.box(M.black, .84, .64, .06, 0, 0, .66);
    k.cyl(M.black, .24, .4, .6, 20, 0, -.1, -.72, PI / 2); k.cyl(M.glass, .2, .2, .04, 20, 0, -.1, -.5, PI / 2);
    k.box(M.white, .06, 1.2, 1.3, .62, .25, .1, 0, 0, -.35); k.box(M.alu, .3, .05, .05, .48, 0, .1);
    k.cyl(M.alu2, .13, .13, .5, 14, -.2, .42, .2, 0, 0, PI / 2); k.cyl(M.gAmber, .05, .05, .06, 8, -.3, .32, -.3);
    k.box(M.cells, 1.2, .05, .8, -1.05, 0, .2); k.box(M.alu, .3, .04, .06, -.52, 0, .2);
  } else if (kind === 'sigint') {      // a listener: a dark body, four long whip antennas, a flat spiral antenna underneath and a boom
    k.box(M.black, .75, .5, 1.1, 0, 0, 0); k.box(M.accent, .77, .06, 1.12, 0, .12, 0);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(p => k.cyl(M.alu, .02, .012, 2.3, 6, p[0] * .95, .55, p[1] * .9, p[1] * .55, 0, -p[0] * .65));
    k.cyl(M.dish, .46, .46, .04, 24, 0, -.3, .1); k.cyl(M.accent, .3, .3, .05, 24, 0, -.32, .1); k.cyl(M.alu, .03, .03, 1.4, 6, 0, 0, -1.2, PI / 2); k.cyl(M.alu2, .1, .1, .5, 10, 0, 0, -1.75, PI / 2);
    [-1, 1].forEach(sd => { k.box(M.cells, 1.0, .05, .7, sd * 1.0, 0, .2); k.box(M.alu, .26, .04, .06, sd * .5, 0, .2); }); k.cyl(M.gCyan, .05, .05, .06, 8, 0, .28, .4);
  } else {
    k.box(M.foil, .8, .55, 1.2, 0, 0, 0); k.box(M.black, .84, .59, .06, 0, 0, -.6); k.box(M.accent, .83, .58, .1, 0, 0, .1);
    [-1, 1].forEach(sd => { k.box(M.alu, .3, .04, .06, sd * .52, 0, 0); k.box(M.cells, 1.5, .05, 1.0, sd * 1.4, 0, 0); });
    k.mesh(new THREE.SphereGeometry(.3, 18, 8, 0, TAU, 0, 1.0), M.dish, 0, -.5, -.1); k.cyl(M.black, .12, .2, .25, 12, 0, 0, .72, PI / 2);
  }
  g.scale.setScalar(kind ? 1.25 : 1); return g;
}

/* ================= the airframes ================= */
const BUILD = {};

/* ----- Dart: a radar blade for a spine, swept solar wings, a V-tail of radiators ----- */
/* ================= what is inside the bus =================
   Ten boxes every satellite carries in some form. Assembled, they sit hidden inside the body. In the exploded view they come out,
   grow to a readable size and line up in two rows, so each can be tapped and named. o: c centre of the bus, h half its size, up which way is clear, ax its long axis. */
function internals(S, k, M, part, o) {
  const fit = Math.min(o.h[0], o.h[1], o.h[2]) * .5, show = .78, z = o.ax === 'z', hA = z ? o.h[2] : o.h[0], hC = z ? o.h[0] : o.h[2];
  const sph = r => new THREE.SphereGeometry(r, 18, 12);
  const L = [
    ['obc', 'Computer', 'Runs the satellite. It works through the list of commands sent up from the ground, watches every temperature and voltage, and puts the whole craft into a safe mode if something looks wrong. Its chips are chosen and shielded to survive radiation.',
      () => { k.box(M.black, 1.4, .42, 1); k.box(M.accent, 1.16, .05, .76, 0, .235, 0); [-.3, .1, .4].forEach(x => k.box(M.alu, .22, .09, .22, x, .29, -.1)); }],
    ['batt', 'Battery', 'Lithium-ion cells. A radar pulse draws several kilowatts, far more than the solar panels deliver, so the battery is charged in sunlight and emptied in short bursts. It also carries the satellite through the third of each orbit spent in the Earth\'s shadow.',
      () => { for (let i = 0; i < 6; i++) k.cyl(M.alu2, .2, .2, 1, 14, (i % 3 - 1) * .44, (i < 3 ? .2 : -.24), 0, PI / 2); k.box(M.black, 1.4, .92, .08, 0, -.02, .54); k.box(M.black, 1.4, .92, .08, 0, -.02, -.54); }],
    ['pcdu', 'Power unit', 'Takes whatever the solar panels deliver, charges the battery and feeds every other box a steady voltage. It also holds the fuses: one failed unit must not drag the rest down with it.',
      () => { k.box(M.alu, 1.3, .46, .9); for (let i = 0; i < 6; i++) k.box(M.black, .05, .16, .86, -.5 + i * .2, .3, 0); }],
    ['wheels', 'Reaction wheels', 'Four small flywheels: three would do, the fourth is a spare. Speed one up and the satellite turns the other way, without using any propellant. This is how the antenna is pointed.',
      () => { k.box(M.black, 1.3, .12, 1.3, 0, -.3, 0); [[-.36, -.36], [.36, -.36], [-.36, .36], [.36, .36]].forEach(p => k.cyl(M.alu, .3, .3, .2, 20, p[0], .02, p[1], p[1] * .9, 0, -p[0] * .9)); }],
    ['star', 'Star tracker', 'A small camera that photographs the stars and compares them with a catalogue, to work out which way the satellite is facing to a few thousandths of a degree. The tube in front keeps stray sunlight out.',
      () => { k.box(M.alu, .6, .4, .6, 0, -.3, 0); k.cyl(M.black, .36, .24, .8, 20, 0, .26, 0); k.cyl(M.glass, .2, .2, .04, 16, 0, -.08, 0); }],
    ['gnss', 'Navigation receiver', 'The same kind of receiver as in a phone, built to work at 7.5 km a second. It fixes the orbit to a few centimetres and stamps every radar pulse with the time. A radar image is only as sharp as the knowledge of where the antenna was.',
      () => { k.box(M.white, .9, .3, .9); k.box(M.accent, .46, .05, .46, 0, .18, 0); k.cyl(M.alu, .04, .04, .3, 8, .34, .3, .34); }],
    ['rfe', 'Radar electronics', 'Makes the chirp and listens for its echo: a signal generator, the amplifiers that feed the antenna, and a receiver that turns what comes back into numbers, hundreds of millions of them every second.',
      () => { k.box(M.black, 1.5, .56, 1); k.box(M.accent, 1.52, .08, 1.02, 0, .12, 0); for (let i = 0; i < 5; i++) k.cyl(M.alu, .06, .06, .16, 10, -.5 + i * .25, 0, .56, PI / 2); }],
    ['xband', 'Downlink transmitter', 'The fast link to the ground. During the ten minutes or so that a station is in view, it pours the stored images down through a small horn antenna. Everything the customer ever sees comes through here.',
      () => { k.box(M.alu, 1, .46, .8); k.cyl(M.alu2, .12, .36, .5, 18, .2, -.46, 0); k.box(M.black, .3, .1, .5, -.3, .27, 0); }],
    ['ttc', 'Command radio', 'A slow, sturdy radio for commands up and health data down. Its stub antennas hear from almost every direction, so the satellite can still be reached when it is tumbling and nothing else works.',
      () => { k.box(M.white, .8, .34, .6); [-1, 1].forEach(sd => k.cyl(M.alu, .03, .03, .7, 8, sd * .28, .5, 0, 0, 0, sd * .25)); }],
    ['tank', 'Propellant tank', 'A few kilograms of xenon or krypton for the electric thruster. That is enough for years of holding the orbit against the thin air that still drags at this height, and for stepping aside when debris comes close.',
      () => { k.mesh(sph(.52), M.white, 0, 0, 0); k.cyl(M.black, .535, .535, .09, 24, 0, 0, 0); k.cyl(M.alu, .05, .05, .5, 8, 0, .62, 0); }]
  ];
  L.forEach((d, i) => {
    const col = i % 5 - 2, row = i < 5 ? 0 : 1, a = col * hA * .34, c = (row ? .3 : -.3) * hC;                 // where it lives inside the bus
    const rest = z ? [o.c[0] + c, o.c[1], o.c[2] + a] : [o.c[0] + a, o.c[1], o.c[2] + c];
    const out = z ? [-c, o.up * (2.8 + row * 2.3), col * 2.4 - a] : [col * 2.4 - a, o.up * (2.8 + row * 2.3), -c];   // where the exploded view puts it: two tidy rows clear of the body
    const g = part(d[0], d[1], d[2], out, [rest[0], rest[1] + show * 1.15, rest[2]]), p = S.parts[S.parts.length - 1], t = k.grp(g, rest[0], rest[1], rest[2]);
    t.scale.setScalar(fit); p.inner = true; p.t = t; p.m0 = fit; p.m1 = show; k.at(t); d[3]();
  });
}

BUILD.dart = function (S, k, M, part) {
  let g = k.at(part('radar', 'Radar blade', 'A phased-array antenna: it sends each chirp and listens for the echo. Being narrow, it throws a wide beam across the track. Along the track the detail comes from the satellite\u2019s own motion, the synthetic aperture, which has an odd rule: the finest detail is about half the antenna\u2019s length, so shorter is sharper.', [0, -2.4, 0], [0, -.1, -3.4]));
  k.slab(rect(-.75, -5.5, .75, 5.5), .16, M.deck, M.tiles, M.alu, 2.2, 1);
  k.slab([[-.75, -5.52], [0, -7.1], [.75, -5.52]], .16, M.accent, M.accent, M.accent);
  k.box(M.accent, 1.5, .18, .1, 0, 0, 5.55);
  k.cyl(M.alu, .05, .05, .5, 8, 0, -.33, -2.7); k.mesh(new THREE.SphereGeometry(.5, 24, 8, 0, TAU, 0, .95), M.dish, 0, -1.0, -2.7); k.cyl(M.black, .05, .09, .2, 8, 0, -.62, -2.7);
  [-.6, .6].forEach(x => k.cyl(M.black, .05, .09, .16, 8, x, -.14, 5.2, 0, 0, 0));
  S.hard.push(k.grp(g, 0, .085, -2.3), k.grp(g, 0, .085, -4.1), k.grp(g, 0, .085, 4.2));
  S.scar(g, .1, .09, -1.2, 1.1); S.scar(g, -.2, .09, 3.0, .9);

  g = k.at(part('bus', 'Bus', 'Computer, batteries and radios, wrapped in blankets of metallised film that hold their temperature steady between sunlight and shadow.', [0, 0, 0], [0, .6, 2.2]));
  k.box(M.foil, 1.7, .95, 2.8, 0, .56, .9);
  internals(S, k, M, part, { c: [0, .56, .9], h: [.85, .475, 1.4], up: 1, ax: 'z' }); k.at(g);
  k.box(M.black, 1.74, .99, .07, 0, .56, -.52); k.box(M.black, 1.74, .99, .07, 0, .56, 2.32);
  k.box(M.accent, 1.73, .98, .14, 0, .56, -.2);
  S.plate(g, 1.9, .46, .858, .58, 1.1, PI / 2); S.plate(g, 1.9, .46, -.858, .58, 1.1, -PI / 2);
  S.scar(g, .3, 1.045, 1.0, .8, true);

  g = k.at(part('avionics', 'Avionics deck', 'Star trackers measure where the satellite points to a few thousandths of a degree. GPS gives its position and the time. The radar needs all three to turn echoes into a sharp image. The white plate radiates waste heat to space.', [0, 1.9, 0], [0, 1.1, 1.2]));
  k.box(M.white, 1.25, .05, 1.5, 0, 1.06, 1.25);
  [-1, 1].forEach(sd => { k.cyl(M.black, .15, .12, .46, 12, sd * .5, 1.2, -.1, -.5, 0, -sd * .5); k.cyl(M.glass, .12, .12, .02, 12, sd * .5 + sd * .105, 1.385, -.1 - .11, -.5, 0, -sd * .5); });
  k.cyl(M.alu, .2, .2, .05, 16, 0, 1.06, .2); k.cyl(M.white, .13, .13, .07, 16, 0, 1.07, .2);

  S.hinges = [];
  [1, -1].forEach(sd => {
    const wg = part(sd > 0 ? 'wingR' : 'wingL', 'Solar wing', 'Three hinged panels of solar cells a side, folded flat against the bus for launch. A radar makes its own light, so it draws kilowatts while imaging and recharges its batteries in between.', [sd * 2.6, 0, 0], [sd * 3.6, .5, 1.6], sd < 0);
    k.at(wg); k.box(M.alu, .5, .07, .09, sd * 1.08, .5, .35); k.box(M.alu, .5, .07, .09, sd * 1.08, .5, 1.45);
    let parent = wg, hx = sd * 1.33, hy = .5, hz = .9;
    const w = 1.72, c = 2.0, s = .55;
    for (let i = 0; i < 3; i++) {
      const h = k.grp(parent, hx, hy, hz); S.hinges.push({ g: h, sd, i }); k.at(h);
      k.slab([[0, -c / 2], [sd * w, -c / 2 + s * w], [sd * w, c / 2 + s * w], [0, c / 2]], .07, M.cells, M.deck, M.alu, 1.1, 2.2);
      k.cyl(M.alu, .05, .05, c * .92, 8, 0, 0, 0, PI / 2);
      if (i === 2) { k.box(M.accent, .09, .09, c, sd * (w + .03), 0, s * w); S.lamp(h, sd * (w + .1), .05, s * w + c / 2, sd > 0 ? 0x6dffb0 : 0xff5a6e, .9); }
      if (i === 1) S.scar(h, sd * .9, .045, .5, 1.2);
      parent = h; hx = sd * (w + .1); hy = 0; hz = s * (w + .1);
    }
  });

  g = k.at(part('prop', 'Propulsion', 'An electric thruster holds the orbit against the thin drag up here. A real one pushes less hard than a sheet of paper weighs, so the chase is the game\u2019s licence. The fins are radiators.', [0, .5, 2.8], [0, 1.2, 2.6]));
  k.cyl(M.black, .42, .2, .55, 20, 0, .56, 2.64, PI / 2); k.cyl(M.alu, .3, .3, .12, 20, 0, .56, 2.4, PI / 2);
  [1, -1].forEach(sd => { const f = k.grp(g, sd * .45, 1.0, 1.75); f.rotation.z = sd * .9; k.at(f); k.slab([[0, -.7], [sd * 1.5, -.1], [sd * 1.5, .55], [0, .7]], .05, M.white, M.white, M.alu, 1, 1); k.box(M.accent, .08, .06, .66, sd * 1.5, 0, .225); k.at(g); });
  S.plumes.push(V3(0, .56, 3.15));
  S.lamp(S.parts[0].g, 0, .12, -6.9, 0xffffff, 1.1, true);
  S.deployFn = t => { for (const h of S.hinges) { const f = 1 - ease(t, .12 + h.i * .13, .6 + h.i * .16); h.g.rotation.z = h.sd * (h.i === 0 ? 1.52 : h.i === 1 ? -3.02 : 3.02) * f; } };
  S.fair = { r: 3.3, len: 14.6, y: .9, z: -.2 }; S.size = 7.4; S.wingAt = [-4.6, 1.0, -4.0];
};

/* ----- Kite: one long flat wing of six panels, solar cells above and radar tiles below, a slim body under the middle ----- */
BUILD.kite = function (S, k, M, part) {
  const PW = 2.6, PL = 1.95;
  let g = k.at(part('bus', 'Bus', 'A slim body under the middle of the wing, with a saddle on top for modules. Computer, batteries and radios live here.', [0, 0, 0], [1.2, -.5, .4]));
  k.box(M.foil, 1.3, .56, 2.5, 0, -.42, 0); k.box(M.black, 1.34, .6, .07, 0, -.42, -1.27); k.box(M.black, 1.34, .6, .07, 0, -.42, 1.27);
  internals(S, k, M, part, { c: [0, -.42, 0], h: [.65, .28, 1.25], up: -1, ax: 'z' }); k.at(g);
  k.box(M.foil, 2.72, .3, 1.5, 0, .2, 0); k.box(M.accent, 2.74, .32, .12, 0, .2, -.62); k.box(M.black, 2.5, .03, 1.2, 0, .36, .06);
  S.plate(g, 1.9, .42, .652, -.42, 0, PI / 2); S.plate(g, 1.9, .42, -.652, -.42, 0, -PI / 2);
  [-.84, 0, .84].forEach(x => { const h = k.grp(g, x, .375, .06); h.scale.setScalar(.8); S.hard.push(h); });
  S.scar(g, .5, .38, .3, .7);

  S.hinges = [];
  [-1, 1].forEach(dz => {
    const wg = part(dz < 0 ? 'wingF' : 'wingA', 'Radar wing', 'One wing does both jobs: solar cells on one face, radar tiles on the other. Its six panels fold onto the bus for launch. Each tile is a small antenna; together they form one beam that can be steered electronically.', [0, 0, dz * 2.4], [0, .15, dz * 4.4], dz > 0);
    let parent = wg, hz = dz * .8;
    for (let i = 0; i < 3; i++) {
      const h = k.grp(parent, 0, 0, hz); S.hinges.push({ g: h, dz, i }); k.at(h);
      k.slab(rect(-PW / 2, dz < 0 ? -PL : 0, PW / 2, dz < 0 ? 0 : PL), .08, M.cells, M.tiles, M.alu, 1.1, 1);
      k.cyl(M.alu, .055, .055, PW * .96, 8, 0, 0, 0, 0, 0, PI / 2);
      k.box(M.foil, .16, .03, PL * .9, 0, .05, dz * PL / 2);                                       // harness run down the spine
      if (i === 2) { k.box(M.accent, PW, .1, .09, 0, 0, dz * (PL + .02)); S.lamp(h, PW / 2, .06, dz * PL, 0x6dffb0, .9); S.lamp(h, -PW / 2, .06, dz * PL, 0xff5a6e, .9); if (dz < 0) S.lamp(h, 0, .1, -PL - .1, 0xffffff, 1.1, true); }
      if (i === 1) S.scar(h, dz * .5, .05, dz * 1.0, 1.2); if (i === 0 && dz > 0) S.scar(h, -.6, .05, .9, 1.0);
      parent = h; hz = dz * (PL + .07);
    }
  });

  g = k.at(part('avionics', 'Keel mast', 'A mast under the body holds the downlink dish clear of the wing. The star trackers sit beside it and tell the satellite where it points.', [0, -2.0, 0], [.7, -2.3, .3]));
  k.strut(M.alu, V3(0, -.7, .3), V3(.8, -2.5, .3), .05); k.box(M.black, .32, .22, .32, .8, -2.5, .3);
  k.mesh(new THREE.SphereGeometry(.55, 24, 8, 0, TAU, 0, .95), M.dish, .8, -3.12, .3); k.cyl(M.black, .05, .1, .2, 8, .8, -2.72, .3);
  [-1, 1].forEach(sd => { k.cyl(M.black, .12, .15, .42, 12, sd * .5, -.82, -.7, .4, 0, sd * .6); });

  g = k.at(part('prop', 'Propulsion', 'Two small electric thrusters at the back of the body, below the wing so their plumes miss it.', [0, -.6, 2.4], [0, -.5, 1.6]));
  [-1, 1].forEach(sd => { k.cyl(M.black, .24, .12, .36, 16, sd * .34, -.42, 1.46, PI / 2); S.plumes.push(V3(sd * .34, -.42, 1.85)); });
  S.deployFn = t => { for (const h of S.hinges) { const f = 1 - ease(t, .12 + h.i * .13, .6 + h.i * .16); h.g.rotation.x = -h.dz * [1.52, -3.02, 3.02][h.i] * f; } };
  S.fair = { r: 3.0, len: 9.4, y: .9, z: 0 }; S.size = 7.4; S.wingAt = [-4.6, .9, 2.6];
};

/* ----- Parasol: an octagonal boom under a wire-mesh dish that opens like an umbrella, with a solar tail ----- */
BUILD.parasol = function (S, k, M, part) {
  const HY = 3.5, DZ = -.5, RAD = 4.5, F = 3.0, NR = 16, NS = 64, NG = 9;
  const oct = (r, len) => { const geo = new THREE.CylinderGeometry(r, r, len, 8); geo.rotateY(PI / 8); geo.rotateX(PI / 2); return geo; };
  let g = k.at(part('bus', 'Bus', 'An eight-sided boom holding the computer, batteries and radios. Everything else hangs off it.', [0, 0, 0], [0, -.7, -1.6]));
  k.mesh(oct(.7, 5.2), M.foil, 0, 0, .2); k.mesh(oct(.72, .08), M.black, 0, 0, -2.42); k.mesh(oct(.72, .08), M.black, 0, 0, 2.82);
  internals(S, k, M, part, { c: [0, 0, .2], h: [.5, .5, 2.4], up: 1, ax: 'z' }); k.at(g);
  k.mesh(oct(.712, .14), M.accent, 0, 0, -1.95); k.mesh(oct(.712, .14), M.accent, 0, 0, 2.45);
  S.plate(g, 1.5, .4, .652, 0, -1.0, PI / 2); S.plate(g, 1.5, .4, -.652, 0, -1.0, -PI / 2);
  k.mesh(new THREE.SphereGeometry(.4, 20, 8, 0, TAU, 0, 1.0), M.dish, 0, -1.25, -1.6); k.cyl(M.alu, .05, .05, .5, 8, 0, -.85, -1.6);
  const hp = (x, y, z, rz) => { const h = k.grp(g, x, y, z); h.rotation.z = rz; S.hard.push(h); };
  hp(0, .655, 1.2, 0); hp(-.655, 0, .7, PI / 2); hp(.655, 0, .7, -PI / 2);
  S.scar(g, 0, .66, 2.1, .7); S.scar(g, .1, .66, -1.6, .6);

  g = k.at(part('feed', 'Feed horn', 'The radar transmits from here up into the dish, which focuses each chirp into a tight beam and gathers the echo on the way back.', [0, 1.3, 0], [0, 1.1, DZ]));
  k.box(M.alu, .5, .2, .6, 0, .74, DZ); k.cyl(M.alu, .3, .12, .55, 20, 0, 1.1, DZ); k.cyl(M.black, .26, .26, .02, 20, 0, 1.37, DZ);
  k.strut(M.alu, V3(0, .64, -2.2), V3(0, HY - .12, DZ - .2), .035); [-1, 1].forEach(sd => k.strut(M.alu, V3(sd * .45, .5, 2.45), V3(sd * .15, HY - .12, DZ + .15), .035));

  g = k.at(part('reflector', 'Mesh reflector', 'Gold-plated wire mesh stretched on sixteen ribs. Its holes are far smaller than the radar\u2019s wavelength, so to radar it is a solid mirror. It folds like an umbrella for launch.', [0, 2.8, 0], [2.6, HY - .5, DZ + 1.2]));
  const dish = k.grp(g, 0, HY, DZ), prof = r => -r * r / (4 * F);
  const sh = new THREE.Shape(); const N = 14;
  for (let i = 0; i <= N; i++) { const r = .25 + (RAD - .25) * i / N; i ? sh.lineTo(r, prof(r) + .05) : sh.moveTo(r, prof(r) + .05); }
  for (let i = N; i >= 0; i--) { const r = .25 + (RAD - .25) * i / N; sh.lineTo(r, prof(r) - .035); }
  const ribGeo = new THREE.ExtrudeGeometry(sh, { depth: .05, bevelEnabled: false }); ribGeo.translate(0, 0, -.025);
  const ribs = new THREE.InstancedMesh(ribGeo, M.alu, NR); ribs.frustumCulled = false; dish.add(ribs);
  const pos = new Float32Array((NG + 1) * (NS + 1) * 3), uv = [], idx = [];
  for (let j = 0; j <= NS; j++) for (let i = 0; i <= NG; i++) uv.push(j / NS * NR * 3, i / NG * 14);
  for (let j = 0; j < NS; j++) for (let i = 0; i < NG; i++) { const a = j * (NG + 1) + i, b = a + NG + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sg.setIndex(idx);
  const surf = new THREE.Mesh(sg, M.mesh); surf.frustumCulled = false; surf.renderOrder = 3; dish.add(surf);
  k.at(dish); k.cyl(M.alu, .3, .38, .24, 20, 0, .04, 0); k.cyl(M.accent, .31, .31, .06, 20, 0, .19, 0); k.cyl(M.alu, .03, .03, .7, 6, 0, .55, 0); S.lamp(dish, 0, .95, 0, 0xffffff, 1.0, true);
  const mat = new THREE.Matrix4(), rz = new THREE.Matrix4();
  const setDish = phi => {
    const c = Math.cos(phi), s = Math.sin(phi);
    rz.makeRotationZ(-phi);
    for (let i = 0; i < NR; i++) { mat.makeRotationY(i / NR * TAU).multiply(rz); ribs.setMatrixAt(i, mat); }
    ribs.instanceMatrix.needsUpdate = true;
    for (let j = 0; j <= NS; j++) {
      const th = j / NS * TAU, sag = 1 - Math.abs(Math.cos(NR / 2 * th)), ct = Math.cos(th), st = Math.sin(th);
      for (let i = 0; i <= NG; i++) {
        const r0 = .3 + (RAD - .3) * i / NG, q = r0 / RAD, r = r0 * (1 - .07 * q * q * sag), y = prof(r) - .1 * sag * q * (1 - q) * 4 * .5;
        const rr = r * c + y * s, yy = -r * s + y * c, o = (j * (NG + 1) + i) * 3;
        pos[o] = rr * ct; pos[o + 1] = yy; pos[o + 2] = -rr * st;
      }
    }
    sg.attributes.position.needsUpdate = true; sg.computeVertexNormals();
  };

  g = k.at(part('solar', 'Solar tail', 'Three panels of solar cells trailing behind the dish, clear of its shadow.', [0, 0, 2.8], [0, .1, 6.2]));
  k.box(M.alu, .08, .08, .5, .35, 0, 3.05); k.box(M.alu, .08, .08, .5, -.35, 0, 3.05);
  S.hinges = []; let parent = g, hz = 3.32;
  for (let i = 0; i < 3; i++) {
    const h = k.grp(parent, 0, 0, hz); S.hinges.push({ g: h, i }); k.at(h);
    k.slab(rect(-1.25, 0, 1.25, 1.85), .07, M.cells, M.deck, M.alu, 1.1, 2.2);
    k.cyl(M.alu, .05, .05, 2.3, 8, 0, 0, 0, 0, 0, PI / 2);
    if (i === 2) { k.box(M.accent, 2.5, .09, .09, 0, 0, 1.88); S.lamp(h, 1.25, .05, 1.9, 0x6dffb0, .9); S.lamp(h, -1.25, .05, 1.9, 0xff5a6e, .9); }
    if (i < 2) S.scar(h, i ? -.4 : .5, .045, .95, 1.1);
    parent = h; hz = 1.95;
  }

  g = k.at(part('prop', 'Propulsion', 'Two electric thrusters slung under the boom, so their plumes pass beneath the solar tail.', [0, -1.4, 1.2], [0, -.9, 2.5]));
  [-1, 1].forEach(sd => { k.box(M.alu, .3, .26, .5, sd * .42, -.7, 2.2); k.cyl(M.black, .27, .14, .42, 16, sd * .42, -.78, 2.62, PI / 2); S.plumes.push(V3(sd * .42, -.78, 3.05)); });
  S.deployFn = t => { setDish((1 - ease(t, .1, .78)) * 1.08); for (const h of S.hinges) { const f = 1 - ease(t, .3 + h.i * .1, .74 + h.i * .12); h.g.rotation.x = (h.i === 0 ? -1.52 : h.i === 1 ? 3.02 : -3.02) * f; } };
  S.fair = { r: 3.2, len: 13.4, y: 1.2, z: .6 }; S.size = 7.6; S.wingAt = [-5.3, -.2, 3.4];
};

/* ----- Petal: a hexagonal core with six two-part petals, solar cells alternating with foil-backed radar panels ----- */
BUILD.petal = function (S, k, M, part) {
  const A = 1.5 * Math.cos(PI / 6);
  let g = k.at(part('bus', 'Hex core', 'Six equipment bays round a central tank. The petals hinge from its top edges.', [0, 0, 0], [A, -.1, 0]));
  internals(S, k, M, part, { c: [0, 0, 0], h: [1.2, .46, 1], up: -1, ax: 'x' }); k.at(g);
  k.cyl(M.foil, 1.5, 1.5, 1.0, 6); k.cyl(M.black, 1.53, 1.53, .08, 6, 0, .5, 0); k.cyl(M.black, 1.53, 1.53, .08, 6, 0, -.5, 0); k.cyl(M.accent, 1.512, 1.512, .12, 6, 0, .3, 0);
  S.plate(g, 1.3, .36, A + .012, -.08, 0, PI / 2); S.plate(g, 1.3, .36, -A - .012, -.08, 0, -PI / 2);

  g = k.at(part('avionics', 'Sensor deck', 'A star tracker turret, a round radiator to shed heat, and four hardpoints for modules.', [0, 1.9, 0], [0, 1.0, 0]));
  k.cyl(M.white, .56, .56, .06, 28, 0, .57, 0); k.cyl(M.black, .28, .34, .3, 20, 0, .72, 0); k.mesh(new THREE.SphereGeometry(.25, 20, 10, 0, TAU, 0, PI / 2), M.glass, 0, .86, 0); k.mesh(new THREE.TorusGeometry(.56, .03, 6, 32), M.alu, 0, .6, 0, PI / 2);
  for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, h = k.grp(g, Math.sin(a) * .93, .545, Math.cos(a) * .93); h.rotation.y = a; h.scale.setScalar(.62); S.hard.push(h); }

  g = k.at(part('feed', 'Radar electronics', 'Transmitter and receiver sit under the core and drive the three radar petals, whose tiles face the ground.', [0, -1.8, 0], [0, -.9, 0]));
  k.cyl(M.white, 1.25, 1.25, .06, 6, 0, -.57, 0); k.cyl(M.alu, .16, .42, .5, 20, 0, -.85, 0); k.cyl(M.black, .4, .4, .02, 20, 0, -1.11, 0);

  S.hinges = [];
  for (let i = 0; i < 6; i++) {
    const th = PI / 6 + i * PI / 3, solar = i % 2 === 0;
    const pg = part((solar ? 'solar' : 'radar') + i, solar ? 'Solar petal' : 'Radar petal', solar ? 'Three petals carry solar cells on top.' : 'Three petals are radar panels: an insulating blanket on top, radiating tiles underneath, facing the ground.', [Math.sin(th) * 1.9, 0, Math.cos(th) * 1.9], [Math.sin(th) * 4.2, .9, Math.cos(th) * 4.2], i > 1);
    const base = k.grp(pg, Math.sin(th) * A, .45, Math.cos(th) * A); base.rotation.y = th - PI / 2;
    const h0 = k.grp(base, .07, 0, 0); k.at(h0);
    const top = solar ? M.cells : M.foil, bot = solar ? M.deck : M.tiles, ut = solar ? 1.1 : 2.7, ub = solar ? 2.2 : 1;
    k.slab([[0, -.72], [2.6, -1.75], [2.6, 1.75], [0, .72]], .07, top, bot, M.alu, ut, ub);
    k.cyl(M.alu, .06, .06, 1.4, 8, 0, 0, 0, PI / 2);
    if (i === 0 || i === 3) S.scar(h0, 1.5, .045, .2, 1.3); if (i === 2) S.scar(h0, 1.2, .045, -.4, 1.0);
    const h1 = k.grp(h0, 2.7, 0, 0); k.at(h1);
    k.slab([[0, -1.75], [1.5, -1.35], [2.15, -.6], [2.15, .6], [1.5, 1.35], [0, 1.75]], .07, top, bot, M.alu, ut, ub);
    k.cyl(M.alu, .05, .05, 3.3, 8, 0, 0, 0, PI / 2); k.box(M.accent, .08, .09, 1.15, 2.17, 0, 0);
    if (i === 4) S.scar(h1, 1.0, .045, .3, 1.1); if (i === 1) S.scar(h1, .9, .045, -.2, .9);
    if (solar) S.lamp(h1, 2.25, .05, 0, i === 0 ? 0x6dffb0 : i === 2 ? 0xffffff : 0xff5a6e, .8, i === 2);
    S.hinges.push({ a: h0, b: h1, i });
  }

  g = k.at(part('prop', 'Propulsion', 'One electric thruster on the rear corner, below the petals.', [0, -.7, 2.2], [0, -.3, 1.9]));
  k.box(M.alu, .4, .3, .3, 0, -.25, 1.52); k.cyl(M.black, .36, .18, .46, 20, 0, -.25, 1.86, PI / 2); S.plumes.push(V3(0, -.25, 2.3));
  S.deployFn = t => { for (const h of S.hinges) { const f = 1 - ease(t, .1 + (h.i % 3) * .07, .7 + (h.i % 3) * .08), f2 = 1 - ease(t, .3 + (h.i % 3) * .07, .9 + (h.i % 3) * .05); h.a.rotation.z = .14 + f * 1.36; h.b.rotation.z = .12 + f2 * 1.1; } };
  S.fair = { r: 3.6, len: 9.5, y: 1.4, z: 0 }; S.size = 7.2; S.wingAt = [-5.0, 1.3, 3.6];
};

/* ================= building a ship ================= */
CC.buildShip = function (id, o) {
  o = o || {};
  const T = textures(), M = materials(!!o.studio), k = kit(), root = new THREE.Group();
  const S = { id, root, M, parts: [], hard: [], plumes: [], scars: [], lamps: [], pods: [], wing: null, dep: -1, ex: 0 };
  const plateCanvas = canvas(512, 128, () => {}), plateTex = new THREE.CanvasTexture(plateCanvas); plateTex.encoding = THREE.sRGBEncoding; plateTex.anisotropy = 8;
  M.plate = new THREE.MeshStandardMaterial({ map: plateTex, metalness: .3, roughness: .5, fog: false, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); M.plate.onBeforeCompile = gamma; M.list.push(M.plate);
  const part = (key, name, info, ex, anchor, quiet) => { const g = new THREE.Group(); root.add(g); S.parts.push({ key, name, info, g, ex: V3(ex[0], ex[1], ex[2]), anchor: V3(anchor[0], anchor[1], anchor[2]), quiet: !!quiet }); return g; };
  S.plate = (parent, w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.plate); m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); };
  S.scar = (parent, x, y, z, size, flat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), M.scorch); m.position.set(x, y, z); m.rotation.set(-PI / 2, 0, S.scars.length * 1.7); m.visible = false; m.renderOrder = 2; parent.add(m); S.scars.push(m); };
  S.lamp = (parent, x, y, z, color, size, steady) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.scale.setScalar(size); s.position.set(x, y, z); parent.add(s); S.lamps.push({ s, steady: !!steady }); };
  BUILD[id](S, k, M, part);
  root.updateWorldMatrix(true, true); for (const p of S.parts) if (!p.inner) p.box = new THREE.Box3().setFromObject(p.g);   // where each outer part is, for placing damage on it

  S.setDeploy = t => { t = Math.min(1, Math.max(0, t)); if (Math.abs(t - S.dep) < 1e-4) return; S.dep = t; S.deployFn(t); };
  S.setExplode = e => { S.ex = e; for (const p of S.parts) { p.g.position.copy(p.ex).multiplyScalar(e); if (p.off) p.g.position.add(p.off); if (p.t) p.t.scale.setScalar(p.m0 + (p.m1 - p.m0) * e); } };
  S.setScars = n => { S.scars.forEach((m, i) => m.visible = i < n); };
  /* Damage you can see. Three systems, three levels each: the solar array, the radar antenna and the body with its reaction wheels.
     Every level burns marks into the real surfaces of that part, kills cells or radar elements in patches and bends the part further out of true at its root.
     From level two a piece hangs loose and the part throws sparks. */
  S.dmg = []; S.sparks = [];
  const surf = p => {   // the triangles of a part, so marks land exactly on its surfaces
    if (p.tris) return p.tris; const out = [], a = V3(), b = V3(), c = V3(), n = V3(), e = V3();
    p.g.traverse(o => {
      if (!o.isMesh || !o.geometry || o.userData.dmg || o.material === M.scorch || o.material === M.plate) return;
      const pos = o.geometry.attributes.position, ix = o.geometry.index; if (!pos) return; const N = ix ? ix.count : pos.count;
      for (let i = 0; i + 2 < N; i += 3) {
        a.fromBufferAttribute(pos, ix ? ix.getX(i) : i); b.fromBufferAttribute(pos, ix ? ix.getX(i + 1) : i + 1); c.fromBufferAttribute(pos, ix ? ix.getX(i + 2) : i + 2);
        n.subVectors(b, a).cross(e.subVectors(c, a)); const ar = n.length() / 2; if (ar < .05) continue;
        out.push({ o, a: a.clone(), b: b.clone(), c: c.clone(), n: n.clone().normalize(), ar });
      }
    });
    p.tris = out; return out;
  };
  const pickTri = (list, q) => { let tot = 0; for (const t of list) tot += t.ar; let r = q() * tot; for (const t of list) { r -= t.ar; if (r <= 0) return t; } return list[list.length - 1]; };
  const onTri = (t, q) => {   // a point on the triangle, kept off its edges, and how far it is from the nearest one
    let u = q(), v = q(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = [.16 + .52 * (1 - u - v), .16 + .52 * u, .16 + .52 * v];
    const P = V3().addScaledVector(t.a, w[0]).addScaledVector(t.b, w[1]).addScaledVector(t.c, w[2]), el = [t.b.distanceTo(t.c), t.c.distanceTo(t.a), t.a.distanceTo(t.b)];
    const d = Math.min(w[0] * 2 * t.ar / el[0], w[1] * 2 * t.ar / el[1], w[2] * 2 * t.ar / el[2]);
    const dir = (el[0] >= el[1] && el[0] >= el[2] ? V3().subVectors(t.c, t.b) : el[1] >= el[2] ? V3().subVectors(t.a, t.c) : V3().subVectors(t.b, t.a)).normalize();
    return { P, d, dir };
  };
  const stick = (t, at, obj, lift, turn) => { const X = at.dir.clone(); if (turn) X.applyAxisAngle(t.n, turn); const Y = V3().crossVectors(t.n, X);
    obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, t.n)); obj.position.copy(at.P).addScaledVector(t.n, lift); obj.userData.dmg = 1; obj.renderOrder = 2; t.o.add(obj); S.dmg.push(obj); return obj; };
  const tear = (z, q) => { const sh = new THREE.Shape(), n = 7; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + q() * .5, r = z * (.45 + .55 * q()); i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r * .75) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r * .75); } return new THREE.ShapeGeometry(sh); };   // a ragged hole
  const DMG_PARTS = { solar: o => /^Solar/.test(o.name) || o.key === 'wingF', radar: o => /^Radar (blade|petal)|^Mesh reflector/.test(o.name) || o.key === 'wingA', wheels: o => o.key === 'bus' };
  S.setDamage = d => {
    for (const m of S.dmg) { if (m.parent) m.parent.remove(m); if (m.isSprite) m.material.dispose(); else if (m.geometry) m.geometry.dispose(); } S.dmg.length = 0; S.sparks.length = 0;
    for (const p of S.parts) if (p.off) { p.g.quaternion.identity(); p.off.set(0, 0, 0); }
    const q = rng(77);
    ['solar', 'radar', 'wheels'].forEach((key, ki) => {
      const Lv = Math.min(3, (d && d[key]) || 0), ps = S.parts.filter(o => !o.inner && o.box && DMG_PARTS[key](o)); if (!Lv || !ps.length) return;
      ps.forEach((p, pi) => {   // knocked out of true: a part that sticks out droops about its root, one on the centre line is skewed
        const lv = Math.max(0, Lv - pi); if (!lv || pi > 1) return; if (!p.off) p.off = V3();
        const c = p.box.getCenter(V3()), r = Math.hypot(c.x, c.z), ax = V3(), Q = new THREE.Quaternion();
        if (ki === 2) return;
        if (r > .9) { ax.set(-c.z / r, 0, c.x / r); Q.setFromAxisAngle(ax, (ki === 0 ? .1 : .07) * lv * (pi ? -1 : 1)); } else Q.setFromAxisAngle(ax.set(0, 1, 0), .035 * lv);
        const piv = p.box.clampPoint(V3(0, c.y, 0), V3()); p.g.quaternion.copy(Q); p.off.copy(piv).sub(piv.clone().applyQuaternion(Q));
      });
      const all = []; ps.slice(0, 2).forEach(p => { for (const t of surf(p)) all.push(t); }); if (!all.length) return;
      const face = ki === 0 ? all.filter(t => t.o.material === M.cells) : ki === 1 ? all.filter(t => t.o.material === M.tiles || t.o.material === M.mesh) : [];
      for (let i = 0; i < Lv * 2 + 1; i++) { const t = pickTri(all, q), at = onTri(t, q), z = clamp(at.d * 2.6, .45, 1.5) * (.8 + .4 * q()); stick(t, at, new THREE.Mesh(new THREE.PlaneGeometry(z, z), M.scorch), .03, q() * 6.28); }
      if (face.length) for (let i = 0; i < Lv * 2; i++) { const t = pickTri(face, q), at = onTri(t, q), z = clamp(at.d * 1.4, .2, .5); stick(t, at, new THREE.Mesh(tear(z, q), i % 2 ? (ki === 0 ? M.kapton : M.bare) : M.dead), .022, q() * 6.28); }   // cells and elements torn out: a black hole, or the bare layer underneath
      for (let i = 0; i < Lv - 1; i++) { const t = pickTri(all, q), at = onTri(t, q), m = stick(t, at, new THREE.Mesh(new THREE.BoxGeometry(.7, .5, .04), ki === 0 ? M.cells : ki === 1 ? M.tiles : M.foil), .16, q() * 6.28); m.rotateX(.5 + q() * .5); m.rotateY(q() - .5); }   // a piece hanging loose
      for (let i = 0; i < Lv - 1; i++) { const t = pickTri(all, q), at = onTri(t, q), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: ki === 2 ? 0xffb060 : 0xbfe4ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0 }));
        stick(t, at, sp, .12, 0); sp.renderOrder = 6; S.sparks.push({ s: sp, ph: q() * 40, z: ki === 2 ? 1.5 : 1.9 }); }
    });
    S.setExplode(S.ex || 0);
  };
  S.setLivery = lv => {
    const f = CC.FOILS[lv.foil] || CC.FOILS.gold, a = CC.ACCENTS[lv.accent] || CC.ACCENTS.amber;
    M.foil.color.setHex(f.color).convertSRGBToLinear(); M.foil.roughness = f.rough; M.accent.color.setHex(a.color).convertSRGBToLinear();
    const g = plateCanvas.getContext('2d'), hex = '#' + ('000000' + a.color.toString(16)).slice(-6);
    g.clearRect(0, 0, 512, 128); g.fillStyle = 'rgba(12,14,18,.92)'; g.fillRect(0, 0, 512, 128); g.fillStyle = hex; g.fillRect(0, 0, 14, 128); g.fillRect(0, 118, 512, 10);
    g.textBaseline = 'middle'; g.fillStyle = '#f2f4f6'; g.font = '900 84px "Big Shoulders Display", "Arial Narrow", Impact, sans-serif'; g.textAlign = 'left'; g.fillText(lv.name || 'CHIRP', 34, 62, 330);
    g.fillStyle = hex; g.textAlign = 'right'; g.fillText(lv.num || '01', 496, 62, 120);
    plateTex.needsUpdate = true;
  };
  S.wingKind = (o && o.wing) || null;
  S.setMods = ids => {
    for (const p of S.pods) { p.parent.remove(p); p.traverse(n => { if (n.geometry) n.geometry.dispose(); }); }
    S.pods.length = 0; S.wing = null;
    (ids || []).forEach((mid, i) => { if (!POD[mid] || !S.hard[i]) return; S.pods.push(buildPod(mid, k, M, S.hard[i])); if (mid === 'wingman') { S.wing = buildWingman(k, M, root, null); S.wing.position.set(S.wingAt[0], S.wingAt[1], S.wingAt[2]); S.pods.push(S.wing); } });
    if (S.wingKind) { const w = buildWingman(k, M, root, S.wingKind); w.position.set(S.wingAt[0] < 0 ? 3.8 : -3.8, .7, 5.6); w.scale.multiplyScalar(1.3); S.pods.push(w); S.wing2 = w; }   // the sensor wingman trails off the other quarter from the radar twin, clear of every airframe's panels
  };
  /* The launch fairing: two half shells that split and fall behind. t from 0 to 1; outside that it is gone. */
  let fair = null;
  S.fairing = t => {
    if (t < 0 || t >= 1) { if (fair) fair.visible = false; return; }
    if (!fair) {
      fair = new THREE.Group(); root.add(fair); const F = S.fair, pts = [], n = 14;
      for (let i = 0; i <= n; i++) { const u = i / n; pts.push(new THREE.Vector2(F.r * Math.sin(u * PI / 2) * (.25 + .75 * Math.sqrt(Math.sin(u * PI / 2))), F.len / 2 - u * F.len * .34)); }
      pts.push(new THREE.Vector2(F.r, -F.len / 2 + .6), new THREE.Vector2(F.r * .86, -F.len / 2));
      fair.userData.h = [1, -1].map(sd => {
        const g = new THREE.Group(), geo = new THREE.LatheGeometry(pts, 20, sd > 0 ? 0 : PI, PI); geo.rotateX(-PI / 2);
        g.add(new THREE.Mesh(geo, M.shell));
        const band = new THREE.LatheGeometry([new THREE.Vector2(F.r + .02, -F.len * .12), new THREE.Vector2(F.r + .02, -F.len * .12 - .5)], 20, sd > 0 ? 0 : PI, PI); band.rotateX(-PI / 2);
        g.add(new THREE.Mesh(band, M.accent)); g.position.set(0, F.y, F.z); fair.add(g); return { g, sd };
      });
    }
    fair.visible = true; const e = t * t, F = S.fair;
    for (const h of fair.userData.h) { h.g.position.set(h.sd * e * 12, F.y - e * 4, F.z + e * 30); h.g.rotation.set(0, -h.sd * t * .9, -h.sd * t * .7); }
  };
  S.blink = clock => { const on = (clock % 1.3) < .14; for (const l of S.lamps) l.s.material.opacity = l.steady ? .9 : on ? 1 : .12;
    for (const k of S.sparks) { const f = Math.sin(clock * 23 + k.ph) * Math.sin(clock * 7.3 + k.ph * 2.1), lit = f > .42; k.s.material.opacity = lit ? 1 : 0; if (lit) k.s.scale.setScalar(k.z * (.55 + .6 * Math.abs(Math.sin(clock * 61 + k.ph)))); } };   // a damaged part arcs in fits and starts
  S.dispose = () => { root.traverse(n => { if (n.geometry) n.geometry.dispose(); if (n.isSprite) n.material.dispose(); }); for (const m of M.list) m.dispose(); plateTex.dispose(); if (root.parent) root.parent.remove(root); };
  S.setDeploy(1); S.setLivery(o.livery || {}); S.setMods(o.mods || []); S.setScars(o.scars || 0);
  return S;
};
})();
