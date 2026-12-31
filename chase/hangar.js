/* Chirp Chase · hangar.js
   The hangar: your satellite on a turntable under studio light. Pick an airframe, fit modules to its hardpoints, paint it, pull it apart.
   It draws through the same finishing pass as the game (gfx.alt) and writes the loadout to CC.store. */
(function () {
'use strict';
const { TAU, clamp, lerp } = CC.u, PI = Math.PI, gfx = CC.gfx;
const $ = id => document.getElementById(id);
const H = CC.hangar = { open: false };
const SHIP_Y = 3.4;
let scene, cam, reflCam, reflRT, stage, floor, floorMat, padMat, ship = null, built = false;
let yaw = .9, vyaw = 0, pitch = .36, zoom = 1, idle = 9, ex = 0, exTo = 0, dep = 1, depGo = false, clock = 0, off = { x: 0, y: 0 }, fit = 30;
const view = { ship: 'kite', tab: 'frame', preview: null, part: null, note: '', mod: null };
const spots = [], v = new THREE.Vector3();
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const hex = c => '#' + ('000000' + c.toString(16)).slice(-6);
const store = () => CC.store;

/* ================= the room ================= */
function build() {
  built = true;
  const renderer = gfx.renderer;
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x04070a);
  cam = new THREE.PerspectiveCamera(34, 1, 1, 400); reflCam = new THREE.PerspectiveCamera(34, 1, 1, 400);
  const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); return new THREE.CanvasTexture(c); };
  /* studio reflections: a big soft box overhead and two strip lights, painted on a small sky */
  try {
    const env = canvasTex(512, 256, g => {
      g.fillStyle = '#05080b'; g.fillRect(0, 0, 512, 256);
      const fl = g.createLinearGradient(0, 150, 0, 256); fl.addColorStop(0, '#0a1116'); fl.addColorStop(1, '#141d24'); g.fillStyle = fl; g.fillRect(0, 150, 512, 106);
      const soft = (x, y, w, h, col, blur) => { g.save(); g.filter = 'blur(' + blur + 'px)'; g.fillStyle = col; g.fillRect(x, y, w, h); g.restore(); };
      const cg = g.createLinearGradient(0, 0, 0, 70); cg.addColorStop(0, '#26323b'); cg.addColorStop(1, '#05080b'); g.fillStyle = cg; g.fillRect(0, 0, 512, 70);
      soft(120, 0, 210, 22, '#ffffff', 5); soft(420, 30, 46, 22, '#dfeaf5', 5);
      soft(18, 84, 26, 70, '#cfe6ff', 4); soft(262, 80, 20, 76, '#fff0dc', 4); soft(396, 96, 60, 12, '#9fd8ff', 3);
    });
    env.mapping = THREE.EquirectangularReflectionMapping; env.encoding = THREE.sRGBEncoding;
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(env).texture; pm.dispose(); env.dispose();
  } catch (e) {}
  scene.add(new THREE.HemisphereLight(0x22313b, 0x0b0f12, .7));
  const key = new THREE.DirectionalLight(0xfff3e2, 1.7); key.position.set(7, 14, 9); scene.add(key);
  const rim = new THREE.DirectionalLight(0x86d4ff, 1.5); rim.position.set(-9, 6, -10); scene.add(rim);

  /* the wall: dark, with tall light slits */
  const wall = canvasTex(1024, 256, g => {
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#020406'); gr.addColorStop(.62, '#0a1218'); gr.addColorStop(1, '#03060a'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 256);
    g.fillStyle = 'rgba(255,255,255,.035)'; for (let i = 0; i < 16; i++) g.fillRect(i * 64 + 30, 0, 2, 256); g.fillRect(0, 150, 1024, 2); g.fillRect(0, 96, 1024, 1);
    [[120, .5], [330, .32], [560, .55], [800, .3], [935, .42]].forEach(s => { const x = s[0], lg = g.createLinearGradient(x - 26, 0, x + 26, 0); lg.addColorStop(0, 'rgba(150,215,245,0)'); lg.addColorStop(.5, 'rgba(190,232,250,' + s[1] + ')'); lg.addColorStop(1, 'rgba(150,215,245,0)'); g.fillStyle = lg; g.fillRect(x - 26, 44, 52, 150); g.fillStyle = 'rgba(235,248,255,' + (s[1] + .25) + ')'; g.fillRect(x - 2, 50, 4, 138); });
  });
  wall.wrapS = THREE.RepeatWrapping;
  const wm = new THREE.Mesh(new THREE.CylinderGeometry(70, 70, 46, 48, 1, true), new THREE.MeshBasicMaterial({ map: wall, side: THREE.BackSide, fog: false })); wm.position.y = 21; scene.add(wm);
  /* soft boxes overhead: you see them only as reflections in the floor and the panels */
  [[0, 26, -6, 26, 12], [-20, 24, 10, 8, 16]].forEach(b => { const m = new THREE.Mesh(new THREE.PlaneGeometry(b[3], b[4]), new THREE.MeshBasicMaterial({ color: 0xa9bcc8, fog: false })); m.rotation.x = PI / 2; m.position.set(b[0], b[1], b[2]); scene.add(m); });

  /* the floor: polished, with a turntable ring. It mirrors the room from a second camera. */
  reflRT = new THREE.WebGLRenderTarget(256, 256, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, stencilBuffer: true });
  floorMat = new THREE.ShaderMaterial({
    uniforms: { tRefl: { value: reflRT.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uAccent: { value: new THREE.Color(0xffb52e) }, uTurn: { value: 0 } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: [
      'uniform sampler2D tRefl; uniform vec2 uRes; uniform vec3 uAccent; uniform float uTurn; varying vec3 vW;',
      'void main(){',
      '  vec2 uv = gl_FragCoord.xy / uRes; uv.y = 1.0 - uv.y;',
      '  float r = length(vW.xz); vec2 px = 2.2 / uRes * (1.0 + r * .05);',
      '  vec3 refl = texture2D(tRefl, uv).rgb * .28;',
      '  refl += (texture2D(tRefl, uv + vec2(px.x, 0.)).rgb + texture2D(tRefl, uv - vec2(px.x, 0.)).rgb + texture2D(tRefl, uv + vec2(0., px.y)).rgb + texture2D(tRefl, uv - vec2(0., px.y)).rgb) * .12;',
      '  refl += (texture2D(tRefl, uv + px * 1.6).rgb + texture2D(tRefl, uv - px * 1.6).rgb + texture2D(tRefl, uv + vec2(px.x, -px.y) * 1.6).rgb + texture2D(tRefl, uv + vec2(-px.x, px.y) * 1.6).rgb) * .06;',
      '  vec3 V = normalize(cameraPosition - vW); float fres = .42 + .5 * pow(1.0 - max(V.y, 0.0), 3.0);',
      '  vec3 base = mix(vec3(.030,.042,.052), vec3(.008,.012,.016), smoothstep(6., 46., r));',
      '  vec2 gq = abs(fract(vW.xz / 4.0) - .5); float grid = smoothstep(.492, .5, max(gq.x, gq.y)) * .05 * (1.0 - smoothstep(20., 60., r));',
      '  float a = atan(vW.z, vW.x) + uTurn, ring = smoothstep(.07, .0, abs(r - 9.6));',
      '  float tick = smoothstep(.05, .0, abs(fract(a / 6.2831853 * 24.0) - .5) * r * .26) * step(9.9, r) * step(r, 10.5);',
      '  float pad = 1.0 - smoothstep(9.3, 9.6, r);',
      '  vec3 col = base + grid + pad * vec3(.012,.016,.02) + refl * fres * (1.0 - smoothstep(30., 66., r));',
      '  col += uAccent * (ring * .95 + tick * .5);',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'].join('\n'), fog: false });
  floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), floorMat); floor.rotation.x = -PI / 2; scene.add(floor);

  /* the stand: a slim column and a glowing pad the satellite floats over */
  stage = new THREE.Group(); scene.add(stage);
  const dark = new THREE.MeshStandardMaterial({ color: 0x0d1013, metalness: .9, roughness: .35, fog: false });
  const col = new THREE.Mesh(new THREE.CylinderGeometry(.3, .6, SHIP_Y - 2.3, 24), dark); col.position.y = (SHIP_Y - 2.3) / 2; scene.add(col);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, .22, 32), dark); foot.position.y = .11; scene.add(foot);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(.75, .3, .25, 24), dark); head.position.y = SHIP_Y - 2.25; scene.add(head);
  padMat = new THREE.MeshBasicMaterial({ color: 0xffb52e, fog: false });
  const pad = new THREE.Mesh(new THREE.TorusGeometry(.62, .035, 8, 40), padMat); pad.rotation.x = PI / 2; pad.position.y = SHIP_Y - 2.1; scene.add(pad);

  bind();
}

/* ================= the satellite on the stand ================= */
function shownMods() {
  const s = store(), max = CC.SHIPS[view.ship].slots, list = s.mods.slice(0, max);
  if (view.preview && list.indexOf(view.preview) < 0) { if (list.length >= max) list[max - 1] = view.preview; else list.push(view.preview); }
  return list;
}
function rebuild(reveal) {
  if (ship) { stage.remove(ship.root); ship.dispose(); }
  { const sm = shownMods(), wg = store().wing; ship = CC.buildShip(view.ship, { studio: true, livery: store().livery, mods: sm, wing: wg, scars: CC.dmgTotal(store(), view.ship) }); ship.setDamage(CC.dmgOf(store(), view.ship)); }
  for (const m of ship.M.list) if (m.envMapIntensity !== undefined) m.envMapIntensity = 1.25;
  ship.root.position.y = SHIP_Y; stage.add(ship.root); ship.setExplode(ex);
  if (reveal) { dep = 0; depGo = true; ship.setDeploy(0); }
  const a = CC.ACCENTS[store().livery.accent] || CC.ACCENTS.amber; floorMat.uniforms.uAccent.value.setHex(a.color); padMat.color.setHex(a.color);
  layout(); makeSpots();
}
function layout() {
  if (!built) return;
  const W = gfx.VW, Hh = gfx.VH, pr = $('hPanel').getBoundingClientRect(), side = pr.width < W * .7;
  const pw = side ? pr.width : 0, ph = side ? 0 : pr.height, top = side ? 0 : 56;
  off.x = pw / 2; off.y = (ph - top) / 2;
  cam.aspect = W / Hh; cam.fov = W < Hh ? 40 : 32;
  cam.setViewOffset(W, Hh, off.x, off.y, W, Hh); cam.updateProjectionMatrix();
  const t = Math.tan(cam.fov * PI / 360), size = ship ? ship.size : 7.5;
  fit = size / Math.min(t * (Hh - ph - top) / Hh, t * cam.aspect * (W - pw) / W) * 1.02;
  const s = gfx.renderer.getDrawingBufferSize(new THREE.Vector2()); floorMat.uniforms.uRes.value.copy(s);
  reflRT.setSize(Math.max(2, s.x >> 1), Math.max(2, s.y >> 1));
}

/* ================= labels pinned to the model ================= */
function makeSpots() {
  const box = $('hSpots'); box.textContent = ''; spots.length = 0;
  if (!ship) return;
  if (view.tab === 'mods') {
    const list = shownMods(), mine = store().mods;
    ship.hard.forEach((h, i) => {
      const id = list[i], b = el('button', 'spot' + (id ? ' on' : ' empty'), id ? CC.MODS[id].name : 'Slot ' + (i + 1));
      if (id && mine.indexOf(id) >= 0 && view.ship === store().ship) { b.setAttribute('aria-label', 'Remove ' + CC.MODS[id].name); b.addEventListener('click', () => toggleMod(id)); } else b.disabled = !id;
      box.appendChild(b); spots.push({ b, node: h, at: new THREE.Vector3(0, .7, 0), dy: (i % 2 ? 15 : -15) });
    });
  } else if (view.tab === 'inspect') {
    ship.parts.forEach(p => {
      if (p.quiet || (exTo ? !p.inner : p.inner)) return;   // assembled: what you see from outside. Exploded: what is inside, numbered like a parts diagram
      const n = p.inner ? ship.parts.filter(q => q.inner).indexOf(p) + 1 : 0, b = el('button', 'spot' + (n ? ' num' : '') + (view.part === p.key ? ' on' : ''), n ? String(n) : p.name); if (n) b.setAttribute('aria-label', p.name);
      b.addEventListener('click', () => { view.part = p.key; idle = 0; render(); });
      box.appendChild(b); spots.push({ b, node: p.g, at: p.anchor });
    });
  }
}
function placeSpots() {
  for (const s of spots) {
    v.copy(s.at); s.node.localToWorld(v); v.project(cam);
    s.on = v.z < 1; s.x = (v.x * .5 + .5) * gfx.VW; s.y = (-v.y * .5 + .5) * gfx.VH + (s.dy || 0);
    if (!s.w) s.w = s.b.offsetWidth || 90;
  }
  const live = spots.filter(s => s.on).sort((a, b) => a.y - b.y);   // labels that would sit on top of each other are pushed apart, top to bottom
  for (let i = 1; i < live.length; i++) for (let j = 0; j < i; j++) {
    const a = live[j], b = live[i];
    if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 4 && b.y - a.y < 26) b.y = a.y + 26;
  }
  for (const s of spots) { s.b.style.display = s.on ? '' : 'none'; if (s.on) s.b.style.transform = 'translate(-50%,-50%) translate(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px)'; }
}

/* ================= the panel ================= */
function save() { CC.saveStore(); }
/* Buying: the first tap on something you do not own names the price, the second tap buys it. */
function tryBuy(kind, id, name) {
  const s = store(), p = CC.price(kind, id), key = kind + ':' + id;
  if ((s.cash || 0) < p) { view.buy = null; view.note = name + ' costs ' + CC.money(p) + '. You have ' + CC.money(s.cash || 0) + '. Images pay.'; return false; }
  if (view.buy !== key) { view.buy = key; view.note = name + ' costs ' + CC.money(p) + '. Tap it again to buy.'; return false; }
  CC.buy(s, kind, id); view.buy = null; view.note = 'Bought: ' + name + '. ' + CC.money(s.cash) + ' left.'; save(); return true;
}
function pickShip(id) {
  const s = store(); view.ship = id; view.preview = null; view.part = null;
  if (!CC.owns(s, 'ship', id)) { if (CC.has(s, 'shop')) tryBuy('ship', id, CC.SHIPS[id].name + ' airframe'); else { view.buy = null; view.note = 'Airframes are for sale later. ' + CC.lockText('shop'); } } else { view.note = ''; view.buy = null; }
  if (CC.owns(s, 'ship', id)) { s.ship = id; CC.cleanLoadout(s); save(); }
  rebuild(true); render();
}
function toggleMod(id) {
  const s = store(), i = s.mods.indexOf(id), max = CC.SHIPS[s.ship].slots; view.preview = null; view.note = ''; view.mod = id;
  if (!CC.owns(s, 'mod', id)) { view.preview = id; if (tryBuy('mod', id, CC.MODS[id].name)) view.preview = null; }
  else if (view.ship !== s.ship) view.note = 'You are looking at a locked airframe. Modules fit to your ' + CC.SHIPS[s.ship].name + '.';
  else if (i >= 0) s.mods.splice(i, 1);
  else if (s.mods.length >= max) view.note = 'All ' + max + ' slots are full. Remove a module first.';
  else s.mods.push(id);
  save(); rebuild(false); render();
}
function render() {
  const s = store(), body = $('hBody'), sh = CC.SHIPS[view.ship], mine = CC.owns(s, 'ship', view.ship);
  $('hName').textContent = s.livery.name + ' ' + s.livery.num; $('hHead').textContent = 'Hangar · ' + sh.name + ' · ' + CC.money(s.cash || 0) + (s.all ? ' · unlocked' : '');
  $('hFly').textContent = mine ? 'Fly' : 'Fly ' + CC.SHIPS[s.ship].name;
  document.querySelectorAll('#hTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === view.tab));
  body.textContent = '';
  const gate = { mods: 'shop', livery: 'shop', wing: 'wing', fleet: 'fleet' }[view.tab];   // what the story has not opened yet says so, and says when
  document.querySelectorAll('#hTabs button').forEach(b => { const k = { mods: 'shop', livery: 'shop', wing: 'wing', fleet: 'fleet' }[b.dataset.tab]; b.classList.toggle('shut', !!k && !CC.has(s, k)); });
  if (gate && !CC.has(s, gate)) {
    const u = CC.unlockOf(gate), card = el('div', 'hinfo'); card.appendChild(el('b', '', 'Not yet')); card.appendChild(el('p', '', u.name + ': ' + u.line)); card.appendChild(el('small', '', CC.lockText(gate))); body.appendChild(card);
  } else if (view.tab === 'frame') {
    const row = el('div', 'hrow');
    CC.SHIP_ORDER.forEach(id => {
      const d = CC.SHIPS[id], own = CC.owns(s, 'ship', id), c = el('button', 'hcard' + (id === view.ship ? ' on' : '') + (own ? '' : ' locked'));
      c.appendChild(el('small', '', d.cls + ' · ' + d.slots + ' slots')); c.appendChild(el('b', '', d.name)); c.appendChild(el('p', '', d.line));
      const bars = el('div', 'bars');
      ['Swath', 'Gain', 'Agility', 'Thrust', 'Hull'].forEach((n, i) => { bars.appendChild(el('span', '', n)); const p = el('span', 'pips'); for (let j = 0; j < 5; j++) p.appendChild(el('i', j < d.bars[i] ? 'f' : '')); bars.appendChild(p); });
      c.appendChild(bars); c.appendChild(el('em', '', own ? (id === s.ship ? 'Yours · selected' : 'Yours · tap to fly it') + (CC.dmgTotal(s, id) ? ' · damaged' : '') : CC.needText('ship', id) + (view.buy === 'ship:' + id ? ' · tap again to buy' : '')));
      c.addEventListener('click', () => pickShip(id)); row.appendChild(c);
    });
    body.appendChild(row);
    if (view.note) body.appendChild(el('p', 'hnote', view.note));
    if (CC.owns(s, 'ship', view.ship) && CC.has(s, 'damage')) { const d = CC.dmgOf(s, view.ship), tot = CC.dmgTotal(s, view.ship), card = el('div', 'hinfo');   // what is broken, what it costs you, what it costs to mend
      card.appendChild(el('b', '', CC.SHIPS[view.ship].name + (tot ? ' · damaged' : ' · no damage')));
      if (!tot) card.appendChild(el('p', '', 'A hit that nothing absorbs breaks the solar wing, the radar antenna or the reaction wheels: one level for debris, two for a ramming. Each has three levels. A hit on a system that is already at level 3 loses the satellite. Damage stays on this airframe until it is repaired here.'));
      else { ['solar', 'radar', 'wheels'].forEach(k => { if (d[k]) card.appendChild(el('p', '', CC.DMG[k].name + ' · level ' + d[k] + ' of 3. ' + CC.DMG[k].eff + (d[k] >= 3 ? ' Critical: one more hit here loses the satellite.' : ''))); });
        const cost = tot * CC.REPAIR, can = Math.min(tot, Math.floor((s.cash || 0) / CC.REPAIR)), rb = el('button', 'hbtn on', can >= tot ? 'Repair all · ' + CC.money(cost) : can ? 'Repair ' + can + ' of ' + tot + ' levels · ' + CC.money(can * CC.REPAIR) : 'Repair · ' + CC.money(CC.REPAIR) + ' a level');
        rb.addEventListener('click', () => { const n = CC.repair(s, view.ship); if (n) { view.note = (CC.dmgTotal(s, view.ship) ? n + (n > 1 ? ' levels' : ' level') + ' repaired, worst first. ' : 'Repaired. ') + CC.money(s.cash) + ' left.'; save(); rebuild(false); } else view.note = 'A repair costs ' + CC.money(CC.REPAIR) + ' a level. You have ' + CC.money(s.cash || 0) + '.'; render(); }); card.appendChild(rb); }
      body.appendChild(card); }
    const cur = row.querySelector('.on'); if (cur && cur.scrollIntoView) try { row.scrollLeft = cur.offsetLeft - row.offsetLeft - 8; } catch (e) {}
  } else if (view.tab === 'mods') {
    const max = CC.SHIPS[s.ship].slots, n = el('p', 'hnote');
    n.appendChild(el('b', '', s.mods.length + ' of ' + max + ' slots')); n.appendChild(document.createTextNode(view.note ? ' · ' + view.note : ' · tap a module to fit or remove it.'));
    body.appendChild(n);
    const md = CC.MODS[view.mod], card = el('div', 'hinfo stick');
    card.appendChild(el('b', '', md ? md.name : 'What is real?')); card.appendChild(el('p', '', md ? md.real : 'Tap a module to fit it and to read what the real thing does, and where the game takes a liberty.'));
    body.appendChild(card);
    const grid = el('div', 'hgrid');
    CC.MOD_ORDER.forEach(id => {
      const d = CC.MODS[id], own = CC.owns(s, 'mod', id), on = s.mods.indexOf(id) >= 0, b = el('button', 'hmod' + (on ? ' on' : '') + (own ? '' : ' locked') + (view.preview === id ? ' pre' : ''));
      b.appendChild(el('b', '', d.name)); b.appendChild(el('span', '', own ? d.line : CC.needText('mod', id) + ' · ' + d.line)); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.addEventListener('click', () => toggleMod(id)); grid.appendChild(b);
    });
    body.appendChild(grid);
  } else if (view.tab === 'wing') {
    const grid = el('div', 'hgrid');
    [null].concat(CC.WING_ORDER).forEach(id => {
      const d = id ? CC.WINGS[id] : { name: 'No wingman', line: 'Fly alone.' }, own = !id || CC.owns(s, 'wing', id), on = (s.wing || null) === id, b = el('button', 'hmod' + (on ? ' on' : '') + (own ? '' : ' locked'));
      b.appendChild(el('b', '', d.name)); b.appendChild(el('span', '', own ? d.line : CC.needText('wing', id) + ' · ' + d.line)); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.addEventListener('click', () => { view.wing = id; if (id && !own && !tryBuy('wing', id, d.name)) { render(); return; } if (own) view.note = ''; s.wing = id; save(); rebuild(false); render(); }); grid.appendChild(b);
    });
    body.appendChild(grid); const n = el('p', 'hnote'); n.appendChild(el('b', '', 'One wingman at a time')); n.appendChild(document.createTextNode(view.note ? ' · ' + view.note : ' · it flies just behind you with a different sensor.')); body.insertBefore(n, grid);
    const wd = CC.WINGS[view.wing || s.wing], card = el('div', 'hinfo stick'); card.appendChild(el('b', '', wd ? wd.name : 'Why a second sensor?')); card.appendChild(el('p', '', wd ? wd.real : 'Radar sees through cloud and darkness but shows a grey world of echoes. A camera, a heat sensor and a radio receiver each see something radar cannot, and each has its own blind spot.')); body.appendChild(card);
  } else if (view.tab === 'fleet') {
    const F = CC.FLEET, f = CC.fleetOf(s), n = f.length, price = CC.fleetPrice(s), M = CC.money, gap = Math.round(95 / (n + 1));
    if (view.note) body.appendChild(el('p', 'hnote', view.note));
    { const card = el('div', 'hinfo'); card.appendChild(el('b', '', n ? 'Constellation of ' + (n + 1) : 'One satellite'));
      card.appendChild(el('p', '', n ? 'Your sisters follow the same track over the ground, spaced in time. One passes any place ' + gap + ' minutes after you.' : 'A sister satellite follows the same track over the ground, 47 minutes behind you. Everything you image, it sees again.'));
      const pips = el('div', 'fpips'); for (let i = 0; i < F.max; i++) pips.appendChild(el('i', i === 0 ? 'me' : i <= n ? 'f' : '')); card.appendChild(pips);
      if (n) { card.appendChild(el('small', '', 'Each station pass: ' + M(F.pass * n) + ' from their own orders · ' + (F.hand * n === 1 ? 'one missed marker' : 'up to ' + F.hand * n + ' missed markers') + ' taken per half orbit · watched markers pay +' + Math.round(CC.lookSum(n) * 100) + '%'));
        card.appendChild(el('small', '', 'Service life left, in orbits: ' + f.map(v => Math.ceil(v / 2)).join(' · '))); }
      else card.appendChild(el('small', '', 'Each sister: ' + M(F.pass) + ' a station pass from its own orders · takes ' + (F.hand === 1 ? 'one marker' : F.hand + ' markers') + ' you miss per half orbit · looks again at everything worth watching. It lasts ' + F.life / 2 + ' orbits, then burns up.'));
      const b = el('button', 'hbtn on', price ? (view.buy === 'fleet' ? 'Tap again · ' : 'Launch sister ' + (n + 1) + ' · ') + M(price) : 'Full ring: twelve satellites');
      b.addEventListener('click', () => { if (!price) return; if ((s.cash || 0) < price) { view.buy = null; view.note = 'Sister ' + (n + 1) + ' costs ' + M(price) + '. You have ' + M(s.cash || 0) + '.'; }
        else if (view.buy !== 'fleet') { view.buy = 'fleet'; view.note = 'Sister ' + (n + 1) + ' costs ' + M(price) + ' and lasts ' + F.life / 2 + ' orbits. Tap again to launch.'; }
        else { CC.buySister(s); view.buy = null; view.note = 'Launched. Constellation of ' + (n + 2) + '. ' + M(s.cash) + ' left.'; save(); } render(); });
      card.appendChild(b); if (price && n) card.appendChild(el('small', '', 'Every sister costs more than the last: more operators, more ground contacts, more coordination.')); body.appendChild(card); }
    { const card = el('div', 'hinfo'); card.appendChild(el('b', '', s.base ? 'Own ground station · built' : 'Own ground station'));
      card.appendChild(el('p', '', 'A ground station of your own, mid-way on every half orbit, in free play. It takes your four oldest images as you pass, without a ring to fly through. And no station charges you a fee again.'));
      if (!s.base) { const b = el('button', 'hbtn on', (view.buy === 'base' ? 'Tap again · ' : 'Build · ') + M(CC.BASE_PRICE));
        b.addEventListener('click', () => { if ((s.cash || 0) < CC.BASE_PRICE) { view.buy = null; view.note = 'The station costs ' + M(CC.BASE_PRICE) + '. You have ' + M(s.cash || 0) + '.'; } else if (view.buy !== 'base') { view.buy = 'base'; view.note = 'The station costs ' + M(CC.BASE_PRICE) + '. Tap again to build.'; } else { CC.buyBase(s); view.buy = null; view.note = 'Built. ' + M(s.cash) + ' left.'; save(); } render(); });
        card.appendChild(b); }
      body.appendChild(card); }
    { const card = el('div', 'hinfo'); card.appendChild(el('b', '', 'Why more than one?'));
      card.appendChild(el('p', '', 'One satellite gives you a picture. To see change you need the same place from the same lane again, and a single satellite repeats its exact track after a day at best, often many. More satellites on that track cut the wait to hours or minutes. Each flies its own slightly turned orbit, because the Earth rotates underneath. That is the product: not images, but knowing what changed since the last one.'));
      card.appendChild(el('p', '', 'A satellite this low is slowed by the last traces of air and carries fuel for a few years. Then it comes down and burns up, by design. A constellation is never finished. It is replenished.')); body.appendChild(card); }
  } else if (view.tab === 'livery') {
    const sw = (kind, cat, cur, label) => {
      body.appendChild(el('p', 'hnote', label));
      const row = el('div', 'swatches');
      Object.keys(cat).forEach(id => {
        const own = CC.owns(s, kind, id), b = el('button', 'sw' + (cur === id ? ' on' : '') + (own ? '' : ' locked')); b.style.setProperty('--c', hex(cat[id].color));
        b.setAttribute('aria-label', cat[id].name + (own ? '' : ', locked: ' + CC.needText(kind, id))); b.title = cat[id].name;
        b.addEventListener('click', () => { if (!own) { if (!tryBuy(kind, id, cat[id].name + (kind === 'foil' ? ' foil' : ' accent'))) { render(); return; } } view.note = ''; s.livery[kind] = id; save(); ship.setLivery(s.livery); const a = CC.ACCENTS[s.livery.accent]; floorMat.uniforms.uAccent.value.setHex(a.color); padMat.color.setHex(a.color); render(); });
        row.appendChild(b);
      });
      body.appendChild(row);
    };
    sw('foil', CC.FOILS, s.livery.foil, 'Foil blanket'); sw('accent', CC.ACCENTS, s.livery.accent, 'Accent');
    if (view.note) body.appendChild(el('p', 'hnote', view.note));
    const f = el('div', 'hfield');
    const field = (label, key, max, mode) => { const l = el('label', '', label), i = el('input'); i.value = s.livery[key]; i.maxLength = max; i.inputMode = mode; i.autocomplete = 'off'; i.spellcheck = false; i.addEventListener('input', () => { s.livery[key] = i.value; CC.cleanLoadout(s); save(); ship.setLivery(s.livery); $('hName').textContent = s.livery.name + ' ' + s.livery.num; }); i.addEventListener('blur', () => { i.value = s.livery[key]; }); l.appendChild(i); f.appendChild(l); };
    field('Name', 'name', 10, 'text'); field('Hull number', 'num', 2, 'numeric'); body.appendChild(f);
    body.appendChild(el('p', 'hnote', CC.FOIL_NOTE));
  } else {
    const row = el('div', 'cta');
    const bx = el('button', 'hbtn' + (exTo ? ' on' : ''), exTo ? 'Assemble' : 'Exploded view'); bx.addEventListener('click', () => { exTo = exTo ? 0 : 1; idle = 0; render(); });
    const bd = el('button', 'hbtn', 'Replay deploy'); bd.addEventListener('click', () => { dep = 0; depGo = true; exTo = 0; render(); });
    row.appendChild(bx); row.appendChild(bd);
    if (CC.dmgTotal(s, view.ship)) { const c = CC.dmgTotal(s, view.ship) * CC.REPAIR, br = el('button', 'hbtn', 'Repair · ' + CC.money(c)); br.addEventListener('click', () => { if (CC.repair(s, view.ship)) { save(); ship.setDamage(CC.dmgOf(s, view.ship)); ship.setScars(CC.dmgTotal(s, view.ship)); } else view.note = 'A repair costs ' + CC.money(CC.REPAIR) + ' a level. You have ' + CC.money(s.cash || 0) + '.'; render(); }); row.appendChild(br); }
    body.appendChild(row);
    if (exTo && ship) {   // the key to the numbers
      const lst = el('div', 'hparts');
      ship.parts.filter(q => q.inner).forEach((q, i) => { const b = el('button', 'hpart' + (view.part === q.key ? ' on' : '')); b.appendChild(el('i', '', String(i + 1))); b.appendChild(document.createTextNode(q.name)); b.addEventListener('click', () => { view.part = q.key; idle = 0; render(); }); lst.appendChild(b); });
      body.appendChild(lst);
    }
    const p = ship && ship.parts.find(q => q.key === view.part), info = el('div', 'hinfo');
    info.appendChild(el('b', '', p ? p.name : sh.name)); info.appendChild(el('p', '', p ? p.info : sh.real + ' Tap a label on the model to see what each part does.' + (CC.dmgTotal(s, view.ship) ? ' The damage is from your runs: it stays until you repair it.' : '')));
    body.appendChild(info);
  }
  layout(); makeSpots();
}

/* ================= input ================= */
function bind() {
  const cv = $('gl'), pts = new Map(); let pinch = 0;
  cv.addEventListener('pointerdown', e => { if (!H.open) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); idle = 0; vyaw = 0; });
  cv.addEventListener('pointermove', e => {
    if (!H.open || !pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; idle = 0;
    if (pts.size >= 2) { const a = Array.from(pts.values()), d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); if (pinch) zoom = clamp(zoom * pinch / d, .55, 1.25); pinch = d; return; }
    yaw += dx * .0085; vyaw = dx * .0085 * 60; pitch = clamp(pitch + dy * .005, -.12, 1.25);
  });
  const up = e => { pts.delete(e.pointerId); pinch = 0; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { if (!H.open) return; e.preventDefault(); zoom = clamp(zoom * (1 + Math.sign(e.deltaY) * .08), .55, 1.25); idle = 0; }, { passive: false });
  document.querySelectorAll('#hTabs button').forEach(b => b.addEventListener('click', () => { view.tab = b.dataset.tab; view.note = ''; if (view.tab !== 'mods' && view.preview) { view.preview = null; rebuild(false); } if (view.tab !== 'inspect') exTo = 0; render(); }));
  $('hBack').addEventListener('click', () => H.hide());
  $('hFly').addEventListener('click', () => { H.hide(true); });
  let taps = 0, tapT = 0;   // five quick taps on the heading unlock everything, for showing the game off
  $('hHead').addEventListener('click', () => { const now = Date.now(); taps = now - tapT < 600 ? taps + 1 : 1; tapT = now; if (taps >= 5) { taps = 0; store().all = !store().all; save(); CC.cleanLoadout(store()); view.note = ''; rebuild(false); render(); } });
}

/* ================= open, close, per frame ================= */
H.show = function () {
  if (!built) build();
  H.open = true; view.ship = store().ship; view.preview = null; view.part = null; view.note = ''; view.mod = null; view.tab = 'frame'; exTo = 0; ex = 0; zoom = 1; pitch = .36; idle = 9;
  $('hangar').hidden = false;
  gfx.alt = { scene, camera: cam, pre: preRender, resize: layout };
  rebuild(true); render();
};
H.hide = function (fly) {
  H.open = false; $('hangar').hidden = true; gfx.alt = null;
  if (ship) { stage.remove(ship.root); ship.dispose(); ship = null; }
  $('hSpots').textContent = ''; spots.length = 0;
  CC.flow.leaveHangar(!!fly);
};
function preRender(renderer) {
  floor.visible = false;
  reflCam.fov = cam.fov; reflCam.aspect = cam.aspect; reflCam.setViewOffset(gfx.VW, gfx.VH, off.x, -off.y, gfx.VW, gfx.VH); reflCam.updateProjectionMatrix();
  reflCam.position.set(cam.position.x, -cam.position.y, cam.position.z); reflCam.up.set(0, 1, 0); reflCam.lookAt(0, -(H.ty || SHIP_Y), 0);
  renderer.setRenderTarget(reflRT); renderer.render(scene, reflCam);
  floor.visible = true;
}
H.update = function (dt) {
  if (!H.open || !ship) return;
  clock += dt; idle += dt;
  if (Math.abs(vyaw) > .001 && idle > 0) { yaw += vyaw * dt; vyaw *= Math.pow(.02, dt); }
  if (idle > 2.5 && !view.part) yaw += dt * .16;
  ex = lerp(ex, exTo, Math.min(1, dt * 4)); if (Math.abs(ex - ship.ex) > .0005) ship.setExplode(ex);
  if (depGo) { dep = Math.min(1, dep + dt / 2.2); ship.setDeploy(dep); if (dep >= 1) depGo = false; }
  stage.rotation.y = yaw; ship.root.position.y = SHIP_Y + ex * 2.6 + Math.sin(clock * .9) * .06; ship.blink(clock);
  floorMat.uniforms.uTurn.value = yaw;
  const d = fit * zoom * (1 + ex * .1);   // stay close when it comes apart: the small boxes are the point
  const ty = SHIP_Y - .2 + ex * 2.2;
  cam.position.set(0, ty + d * Math.sin(pitch), d * Math.cos(pitch)); cam.up.set(0, 1, 0); cam.lookAt(0, ty, 0); H.ty = ty;
  cam.updateMatrixWorld(); stage.updateMatrixWorld(true); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  placeSpots();
};
/* for tests and screenshots */
H.debug = { ship: () => ship, scene: () => scene, set(o) { if (o.tab) view.tab = o.tab; if (o.ship) { view.ship = o.ship; rebuild(false); } if (o.yaw != null) yaw = o.yaw; if (o.pitch != null) pitch = o.pitch; if (o.zoom != null) zoom = o.zoom; if (o.ex != null) { exTo = o.ex; ex = o.ex; } if (o.dep != null) { dep = o.dep; depGo = false; ship.setDeploy(dep); } if (o.part !== undefined) view.part = o.part; idle = 0; vyaw = 0; render(); } };
})();
