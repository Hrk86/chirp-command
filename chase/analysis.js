/* Chirp Chase · analysis.js   (prototype, in the test copy only)

   The second half of the job: saying what is in the picture.

   After a run, the images that reached the ground can be analysed. Each is opened as the picture it is: the place that was imaged, at the
   sharpness of the mode it was taken in (and of the satellite that took it), as clean as its grade. The player taps what they see and
   names it. How precisely a thing can be named depends on the picture: "vessel" in a Scan sweep, "large ship" in a Strip image, "tanker"
   in a Spot image. The better the annotation, the more the image pays: up to double.

   The player's model watches. After two labels of a kind it starts suggesting marks, and it is kept between runs. It is a simulation of a
   learned detector, not one: a table of what the player called each kind of appearance. So it repeats the player's mistakes with full
   confidence, which is the point.

   The pictures are generated. A scene is a list of shapes in metres, made from the image's own seed; a view of it is drawn at the picture's
   resolution and then given the texture and the speckle a radar image has. Nothing here is real radar data. A scene made from real
   imagery would replace paint() and keep everything else.

   There is also a practice scene, reached from the title: one stretch of coast seen in all three modes at once. */
(function () {
'use strict';
const CC = window.CC, U = CC.u, clamp = U.clamp, TAU = Math.PI * 2, $ = id => document.getElementById(id);
const KM = 1000, D2R = Math.PI / 180, FINE = 2.9;   // FINE: metres per pixel below which a thing's own details show. Just under Strip's 3 m cell, so only Spot gets there
let PAINT_TIER = 1;

/* ---------- what there is to find ---------- */
const CLS = {
  container: { name: 'Container ship', fam: 'vessel', t2: 'ship', len: 330, tell: 'Rows of bright boxes along the whole deck, and a bridge block near the stern.' },
  bulk:      { name: 'Bulk carrier', fam: 'vessel', t2: 'ship', len: 250, tell: 'Hatch covers in a row, like the rungs of a ladder. Bridge at the stern.' },
  tanker:    { name: 'Tanker', fam: 'vessel', t2: 'ship', len: 280, tell: 'A smooth, darker deck with one bright pipe run down the middle. Bridge at the stern.' },
  ferry:     { name: 'Ferry', fam: 'vessel', t2: 'ship', len: 160, tell: 'Short and wide, bright from end to end: the superstructure covers the whole hull.' },
  warship:   { name: 'Warship', fam: 'vessel', t2: 'ship', len: 140, tell: 'Slender and pointed, the bright block amidships and a flat dark deck aft.' },
  fishing:   { name: 'Fishing boat', fam: 'vessel', t2: 'craft', len: 26, tell: 'About 25 m, with booms sticking out to both sides. Usually several working the same water.' },
  tug:       { name: 'Tug', fam: 'vessel', t2: 'craft', len: 32, tell: 'Stubby and wide for its length, bright at the front. Found at harbour entrances and beside large ships.' },
  turbine:   { name: 'Wind turbine', fam: 'offshore', t2: 'turbine', len: 0, tell: 'A bright dot with a streak along the flight direction: the blades keep turning while the radar looks. Always in a regular row or grid.' },
  farm:      { name: 'Fish farm', fam: 'offshore', t2: 'farm', len: 0, tell: 'Faint rings in tidy rows close to shore, with one small barge beside them.' },
  crane:     { name: 'Harbour crane', fam: 'shore', t2: 'crane', len: 0, tell: 'Very bright, in a row on the quay edge, each with a streak towards the radar: tall steel falls over in a radar picture.' },
  tankfull:  { name: 'Storage tank, full', fam: 'shore', t2: 'tank', len: 0, tell: 'A ring with two bright arcs close together: the floating roof sits high.' },
  tankempty: { name: 'Storage tank, empty', fam: 'shore', t2: 'tank', len: 0, tell: 'A ring with two bright arcs far apart: the floating roof has gone down with the level.' },
  airliner:  { name: 'Airliner', fam: 'shore', t2: 'aircraft', len: 48, tell: 'A bright cross of 40 to 60 m on dark, smooth apron.' },
  lightac:   { name: 'Light aircraft', fam: 'shore', t2: 'aircraft', len: 10, tell: 'A cross of about 10 m. Only a very sharp picture shows it at all.' },
  truck:     { name: 'Truck', fam: 'shore', t2: 'vehicle', len: 11, tell: 'A bright fleck about 10 m long, the cab its brightest end, with a short shadow on the side away from the radar.' },
  launcher:  { name: 'Launcher', fam: 'shore', t2: 'vehicle', len: 22, tell: 'Twice as long as a truck, with a long shadow when the tube is up. It stands in the open only briefly.' },
  radarset:  { name: 'Radar set', fam: 'shore', t2: 'vehicle', len: 9, tell: 'One very hard point with a thin shadow: the antenna on its mast. A cabin beside it.' },
  mover:     { name: 'Moving vehicle', fam: 'shore', t2: 'vehicle', len: 12, tell: 'A smear beside the road, not on it. The picture is built up over seconds, and whatever drives in that time lands off to one side.' },
  /* what is not there: bright things that are no object */
  buoy:      { name: 'Navigation buoy', none: true, len: 3, tell: 'A single hard point with no shape, often in pairs along a channel.' },
  rock:      { name: 'Rocks', none: true, len: 110, tell: 'Bright and ragged, close inshore, and in the same place on every pass.' },
  wave:      { name: 'Sea clutter', none: true, len: 90, tell: 'Breaking waves in rough water throw up bright patches. They have no shape and are gone in the next picture.' },
  revet:     { name: 'Empty position', none: true, len: 36, tell: 'An earth wall in a U, bright on the side that faces the radar. It is there on every pass. Nothing stands inside.' },
  shed:      { name: 'Building', none: true, len: 30, tell: 'A bright edge towards the radar and a hard shadow behind it. Straight sides, and it was there last time.' },
  glint:     { name: 'Speckle', none: true, len: 20, tell: 'No two passes have the same grain. A small coloured fleck with no shape is noise, not a change.' }
};
/* What is mapped as an area, not tapped as a thing. In a single picture the area is painted; in a pair, only what is new. */
const AREA = {
  flood:  { name: 'Flood water', one: 'Paint the flood water', two: 'Paint the water that is new', gain: 'The water gained', col: '#4aa8ff', sign: -1,
            tell: 'Calm water sends the pulse away from the radar: black, with a ragged edge that follows the low ground. The river was there before the flood: an even band. A lake has a clean round shore.' },
  burn:   { name: 'Burn scar', one: 'Paint the burn scar', two: 'Paint what has burnt since', gain: 'The fire took', col: '#ff9a3d', sign: -1,
            tell: 'Forest that has burnt has lost its leaves and answers less: a duller, smoother patch with a ragged edge, longest downwind. A clear-cut is dull too, but it has straight sides.' },
  lava:   { name: 'Lava', one: 'Paint the lava', two: 'Paint the lava that is new', gain: 'The lava covered another', col: '#ff4d6a', sign: 1,
            tell: 'Lava is rough rock and answers strongly: a bright tongue running downhill from the vent. An old flow looks exactly the same. Only a second pass shows which one is moving.' },
  damage: { name: 'Roofs lost', one: 'Paint where roofs are missing', two: 'Paint where roofs are missing', col: '#e86bff', sign: -1,
            tell: 'A standing wall and the ground in front of it make a corner that shines. Where the corners are gone, the block goes dull. Lava that has arrived shows bright instead.' }
};
const LEAVES = Object.keys(CLS).filter(k => !CLS[k].none);
const LAB = { vessel: 'Vessel', offshore: 'Offshore structure', none: 'Nothing: clutter', ship: 'Large ship', craft: 'Small craft', turbine: 'Wind turbine', farm: 'Fish farm', crane: 'Harbour crane', tank: 'Storage tank', aircraft: 'Aircraft', vehicle: 'Vehicle', arrived: 'Arrived', left: 'Left' };
const ATLAS = LEAVES.concat(Object.keys(AREA));   // everything that can be collected: kinds of thing identified in a Spot image, kinds of area mapped
for (const k of LEAVES) LAB[k] = CLS[k].name;
/* the labels each sharpness supports, grouped for the chooser */
const TIERS = {   // the third entry says where the group belongs, so a picture of open sea does not offer aircraft
  1: [['At sea', ['vessel', 'offshore'], 'sea'], ['', ['none']]],
  2: [['At sea', ['ship', 'craft', 'turbine', 'farm'], 'sea'], ['On land', ['crane', 'tank', 'aircraft', 'vehicle'], 'land'], ['', ['none']]],
  3: [['Ships', ['container', 'bulk', 'tanker', 'ferry', 'warship'], 'sea'], ['Small craft', ['fishing', 'tug'], 'sea'], ['Offshore', ['turbine', 'farm'], 'off'], ['On shore', ['crane', 'tankfull', 'tankempty', 'airliner', 'lightac'], 'land'], ['Vehicles', ['truck', 'launcher', 'radarset', 'mover'], 'veh'], ['', ['none']]],
  c: [['Since the first pass', ['arrived', 'left']], ['', ['none']]]
};
const KEY = {   // the recognition key for the coarser pictures; the sharpest uses each object's own tell
  1: { vessel: 'A compact bright blob on dark water, alone or in loose groups. Zoom in: it is longer than it is wide.', offshore: 'Bright dots in a regular grid that are there on every pass: a wind farm.', none: 'Rough water throws up bright patches that look like small ships. They have no shape and sit where the sea itself is brightest.' },
  2: { ship: 'A long bright hull, 100 to 400 m. Use the scale bar.', craft: 'A bright fleck under 50 m.', turbine: 'A dot with a streak along the flight direction, in a row or grid.', farm: 'Faint rings in rows near the shore.', crane: 'Very bright blocks in a row on a quay edge, each with a streak towards the radar.', tank: 'Bright rings in tidy groups on land.', aircraft: 'A small bright cross on dark, smooth ground.', vehicle: 'A bright fleck of 10 to 20 m on open ground with a shadow beside it. This picture cannot say which kind.', none: 'At sea: single hard points are buoys, ragged patches inshore are rocks, shapeless patches on rough water are waves. On land: buildings have straight sides, and an earth wall with nothing in it is an empty position.' },
  c: { arrived: 'Red in the Change view: it answers now and did not before. Check the After picture: it has a shape.', left: 'Cyan in the Change view: it answered before and does not now. Check the Before picture: it had a shape.', none: 'No two passes have the same grain. Small coloured flecks without a shape are speckle, and so is the edge of the water where the tide has moved.' }
};
const truth = (o, tier) => CLS[o.cls].none ? 'none' : tier === 'c' ? (o.in[1] ? 'arrived' : 'left') : tier === 1 ? CLS[o.cls].fam : tier === 2 ? CLS[o.cls].t2 : o.cls;
/* What a thing looks like at each sharpness. Things that look alike share a key: that is what the model generalises over. */
const LOOK = {
  1: o => (CLS[o.cls].t2 === 'ship' ? 'big' : 'dot'),
  2: o => (CLS[o.cls].t2 === 'ship' ? 'ship' : o.cls === 'fishing' || o.cls === 'tug' || o.cls === 'rock' || o.cls === 'wave' || o.cls === 'glint' ? 'small' : o.cls === 'buoy' ? 'point' : o.cls === 'revet' ? 'wall' : o.cls === 'shed' ? 'block' : CLS[o.cls].t2),
  3: o => o.cls,
  c: o => (CLS[o.cls].none ? 'fleck' : o.in[1] ? 'new' : 'gone')   // in a pair of pictures: what appeared, what went, and what is only grain
};
const SIM = { 'big|dot': .3, 'small|point': .5, 'container|bulk': .35, 'tankfull|tankempty': .5, 'airliner|lightac': .4, 'fishing|tug': .5, 'buoy|fishing': .25, 'rock|fishing': .2, 'vehicle|block': .3, 'vehicle|wall': .25, 'truck|launcher': .4, 'truck|mover': .3, 'truck|shed': .2, 'truck|radarset': .3, 'new|fleck': .3, 'gone|fleck': .3 };
const sim = (a, b) => a === b ? 2.5 : SIM[a + '|' + b] || SIM[b + '|' + a] || 0;
const FAMCOL = { vessel: '#7fe6ff', ship: '#7fe6ff', craft: '#7fe6ff', offshore: '#c79bff', turbine: '#c79bff', farm: '#c79bff', shore: '#ffb52e', crane: '#ffb52e', tank: '#ffb52e', aircraft: '#ffb52e', vehicle: '#ffb52e', arrived: '#ff7a6b', left: '#5fe6e0', none: '#93a8b0' };
const colOf = label => FAMCOL[label] || FAMCOL[(CLS[label] || {}).fam] || '#eef4f6';
/* can a picture of this sharpness show the thing at all? */
const kindShows = (o, tier) => { const c = o.cls; return c === 'glint' ? true : tier === 1 ? CLS[c].t2 === 'ship' || c === 'turbine' || c === 'wave' || c === 'rock' : tier === 2 ? c !== 'lightac' : c !== 'wave'; };

/* The three imaging modes as pictures: cell size in metres, how many looks were averaged (speckle), which labels they support, how much ground one image covers.
   The numbers are placeholders for the prototype, the same for every satellite except for the two factors in pictureOf(). */
const BASE = {
  scan:  { name: 'Scan', cell: 20, looks: 6, tier: 1, ext: 30 * KM },
  strip: { name: 'Strip', cell: 3, looks: 3, tier: 2, ext: 6 * KM },
  spot:  { name: 'Spot', cell: .5, looks: 2, tier: 3, ext: 1.6 * KM }
};
const spec = (mode, o) => { const b = BASE[mode], cell = b.cell * ((o && o.blur) || 1); return { id: mode, name: b.name, cell, looks: Math.max(1, b.looks * ((o && o.clean) || 1)), tier: b.tier, ext: b.ext * ((o && o.wide) || 1), minSpan: cell * 110 }; };

/* ---------- drawing ----------
   Each fill is a colour used as three numbers: red = how strongly the surface answers the radar, green = how much its texture varies,
   blue = how built-up it is (isolated very bright corners). paint() turns that into a radar picture. px is metres per pixel.
   x is range (the radar looks from the left), y is the flight direction. */
const ink = (v, t, u) => 'rgb(' + (v | 0) + ',' + ((t || 0) | 0) + ',' + ((u || 0) | 0) + ')';
function poly(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); }
function line(c, x0, y0, x1, y1, w, col, cap) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = cap || 'butt'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
function dot(c, x, y, rad, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill(); }
function flare(c, x, y, px, k) { if (px > 12) return; const l = px * k; line(c, x - l, y, x + l, y, px * .9, ink(120, 0)); line(c, x, y - l, x, y + l, px * .9, ink(120, 0)); }   // a very strong point spills along both axes of the picture

function drawShip(c, o, px) {
  const L = o.len, B = o.cls === 'ferry' ? 27 : o.cls === 'warship' ? 17 : o.cls === 'fishing' ? 7 : o.cls === 'tug' ? 11 : L * .145, a = (o.hdg - 90) * D2R;
  if (o.move) {   // the wake stays on the true track; the hull is drawn where the radar puts it
    const bx = o.tx - Math.cos(a) * L * .5, by = o.ty - Math.sin(a) * L * .5, wl = Math.min(2400, L * 8);
    for (const s of [-1, 1]) line(c, bx, by, bx - Math.cos(a + s * .16) * wl, by - Math.sin(a + s * .16) * wl, Math.max(9, px * .9), ink(50, 60));
    line(c, bx, by, bx - Math.cos(a) * wl * .7, by - Math.sin(a) * wl * .7, Math.max(22, px), ink(9, 0));
  }
  if (L / px < 5 || px > 12) { line(c, o.x - Math.cos(a) * L * .42, o.y - Math.sin(a) * L * .42, o.x + Math.cos(a) * L * .42, o.y + Math.sin(a) * L * .42, Math.max(B, px * 1.5), ink(o.len > 60 ? 236 : 170, 0), 'round'); return; }
  c.save(); c.translate(o.x, o.y); c.rotate(a);   // local frame: bow at +L/2
  const hull = (bow, stern) => { c.beginPath(); c.moveTo(L / 2, 0); c.lineTo(L / 2 - bow, B / 2); c.lineTo(-L / 2 + stern, B / 2); c.lineTo(-L / 2, B / 2 - stern * .6); c.lineTo(-L / 2, -B / 2 + stern * .6); c.lineTo(-L / 2 + stern, -B / 2); c.lineTo(L / 2 - bow, -B / 2); c.closePath(); };
  const big = CLS[o.cls].t2 === 'ship', fine = px < FINE, lw = Math.max(1.6, px * .8);
  if (!fine) {   // sharp enough to see a hull, not what is on it: every large ship looks the same, a small one is a fleck
    hull(big ? L * .12 : L * .3, big ? L * .03 : L * .1); c.fillStyle = ink(big ? 150 : 190, 110); c.fill(); c.strokeStyle = ink(215, 0); c.lineWidth = Math.max(2.5, px * .7); c.stroke();
    if (big) { c.fillStyle = ink(255, 0); c.fillRect(-L * .36, -B * .36, L * .1, B * .72); }
    c.restore(); if (big) flare(c, o.x - Math.cos(a) * L * .31, o.y - Math.sin(a) * L * .31, px, 5); return;
  }
  const edge = () => { c.strokeStyle = ink(225, 0); c.lineWidth = lw; c.stroke(); };
  if (o.cls === 'container') { hull(L * .1, L * .02); c.fillStyle = ink(120, 90); c.fill(); edge();
    for (let x = -L * .44; x < L * .38; x += 14.5) { if (x > -L * .27 && x < -L * .2) continue; for (let y = -B / 2 + 3; y < B / 2 - 4; y += 6.2) { c.fillStyle = ink(175 + ((x * 7 + y * 13) % 5 + 5) % 5 * 16, 0); c.fillRect(x, y, 12.4, 5.2); } }
    c.fillStyle = ink(255, 0); c.fillRect(-L * .27, -B * .42, L * .055, B * .84);
  } else if (o.cls === 'bulk') { hull(L * .1, L * .02); c.fillStyle = ink(105, 90); c.fill(); edge();
    const n = L > 250 ? 7 : 5, w = L * .68 / n; for (let i = 0; i < n; i++) { const x = -L * .3 + i * w; c.fillStyle = ink(205, 0); c.fillRect(x + w * .14, -B * .3, w * .72, B * .6); c.fillStyle = ink(60, 0); c.fillRect(x + w * .46, -B * .3, w * .08, B * .6); }
    c.fillStyle = ink(255, 0); c.fillRect(-L * .45, -B * .4, L * .09, B * .8);
  } else if (o.cls === 'tanker') { hull(L * .09, L * .02); c.fillStyle = ink(74, 70); c.fill(); edge();
    c.fillStyle = ink(225, 0); c.fillRect(-L * .32, -lw, L * .7, lw * 2); c.fillRect(-L * .02 - lw, -B * .4, lw * 2.4, B * .8); for (let i = 0; i < 6; i++) c.fillRect(-L * .28 + i * L * .12, -4 - lw, lw * 1.3, 8 + lw * 2);
    c.fillStyle = ink(255, 0); c.fillRect(-L * .45, -B * .38, L * .08, B * .76);
  } else if (o.cls === 'ferry') { hull(L * .1, L * .08); c.fillStyle = ink(170, 10); c.fill(); edge();
    c.fillStyle = ink(240, 0); c.fillRect(-L * .4, -B * .42, L * .78, B * .84); c.fillStyle = ink(150, 0); for (let i = 0; i < 9; i++) c.fillRect(-L * .36 + i * L * .083, -B * .42, 1.6, B * .84); c.fillStyle = ink(255, 0); c.fillRect(L * .2, -B * .2, L * .08, B * .4);
  } else if (o.cls === 'warship') { c.beginPath(); c.moveTo(L / 2, 0); c.quadraticCurveTo(L * .2, B / 2, -L * .3, B / 2); c.lineTo(-L / 2, B * .3); c.lineTo(-L / 2, -B * .3); c.lineTo(-L * .3, -B / 2); c.quadraticCurveTo(L * .2, -B / 2, L / 2, 0); c.closePath(); c.fillStyle = ink(125, 10); c.fill(); edge();
    c.fillStyle = ink(250, 0); c.fillRect(-L * .1, -B * .34, L * .26, B * .68); c.fillStyle = ink(255, 0); c.fillRect(L * .04, -2.2, 4.4, 4.4); dot(c, L * .3, 0, 2.6, ink(240, 0)); c.fillStyle = ink(48, 0); c.fillRect(-L * .46, -B * .3, L * .2, B * .6);
  } else if (o.cls === 'fishing') { hull(L * .3, L * .1); c.fillStyle = ink(170, 10); c.fill(); edge(); c.fillStyle = ink(255, 0); c.fillRect(-L * .05, -B * .3, L * .26, B * .6); line(c, -L * .12, -B * 1.9, -L * .12, B * 1.9, Math.max(1.1, px * .7), ink(220, 0));
  } else { hull(L * .2, L * .12); c.fillStyle = ink(165, 10); c.fill(); edge(); c.fillStyle = ink(255, 0); c.fillRect(L * .02, -B * .34, L * .3, B * .68); c.fillStyle = ink(70, 0); c.fillRect(-L * .42, -B * .3, L * .3, B * .6); }
  c.restore();
  if (big) flare(c, o.x - Math.cos(a) * L * .4, o.y - Math.sin(a) * L * .4, px, 7);
}
function drawThing(c, o, px) {
  const x = o.x, y = o.y;
  if (o.cls === 'turbine') { if (px <= 12) { line(c, x, y, x - 80, y, Math.max(3, px * .8), ink(170, 0)); line(c, x, y - 90, x, y + 90, Math.max(5, px * .9), ink(95, 0)); } dot(c, x, y, Math.max(7, px * .85), ink(255, 0)); flare(c, x, y, px, 6);
  } else if (o.cls === 'farm') { if (px > 30) return; c.save(); c.translate(x, y); c.rotate(o.hdg * D2R); c.strokeStyle = ink(px > 8 ? 66 : 118, 0); c.lineWidth = Math.max(2.2, px * .7);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { c.beginPath(); c.arc(-180 + i * 90, -45 + j * 90, 32, 0, TAU); c.stroke(); } c.fillStyle = ink(215, 0); c.fillRect(215, -8, 26, 16); c.restore();
  } else if (o.cls === 'crane') { if (px > 12) { dot(c, x, y, Math.max(16, px * .9), ink(250, 0)); return; }
    c.fillStyle = ink(8, 0); c.fillRect(x + 12, y - 11, 54, 22); line(c, x, y, x - 62, y, Math.max(5, px), ink(175, 0));   // shadow away from the radar, the top laid over towards it
    if (px >= FINE) { c.fillStyle = ink(252, 0); c.fillRect(x - 12, y - 12, 24, 24); } else { const w = Math.max(2.4, px * .9); c.strokeStyle = ink(250, 0); c.lineWidth = w; c.strokeRect(x - 14, y - 13, 28, 26); line(c, x - 70, y - 7, x + 14, y - 7, w, ink(245, 0)); line(c, x - 70, y + 7, x + 14, y + 7, w, ink(245, 0)); dot(c, x - 70, y, Math.max(3, px), ink(255, 0)); }
    flare(c, x, y, px, 7);
  } else if (o.cls === 'tankfull' || o.cls === 'tankempty') { const R0 = o.rad; if (px > 12) { dot(c, x, y, Math.max(R0 * .8, px * .8), ink(205, 0)); return; }
    dot(c, x, y, R0, ink(58, 6)); c.fillStyle = ink(7, 0); c.beginPath(); c.ellipse(x + R0 * .55, y, R0 * .8, R0 * .98, 0, -Math.PI / 2, Math.PI / 2); c.fill();
    const arc = (dx, v, w) => { c.strokeStyle = ink(v, 0); c.lineWidth = w; c.beginPath(); c.arc(x - dx, y, R0, Math.PI * .62, Math.PI * 1.38); c.stroke(); };
    arc(o.h * .85, 245, Math.max(3.4, px));                                                     // the top rim, laid over towards the radar
    if (px < FINE) arc(o.h * .85 * (o.cls === 'tankfull' ? .86 : .16), 215, Math.max(2.6, px * .9));   // the floating roof: high when full, deep down when empty
    c.strokeStyle = ink(96, 0); c.lineWidth = Math.max(1.4, px * .4); c.beginPath(); c.arc(x, y, R0, 0, TAU); c.stroke();
  } else if (o.cls === 'airliner' || o.cls === 'lightac') { const L = o.len, a = (o.hdg - 90) * D2R; if (px > 14) return; if (L / px < 3) { dot(c, x, y, Math.max(L * .4, px * .7), ink(200, 0)); return; }
    c.save(); c.translate(x, y); c.rotate(a); const w = Math.max(L * .09, px * .7); line(c, -L / 2, 0, L / 2, 0, w, ink(245, 0), 'round'); c.strokeStyle = ink(235, 0); c.lineWidth = w * .9; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-L * .12, -L * .5); c.lineTo(L * .08, 0); c.lineTo(-L * .12, L * .5); c.stroke(); c.beginPath(); c.moveTo(-L * .5, -L * .17); c.lineTo(-L * .43, 0); c.lineTo(-L * .5, L * .17); c.stroke(); c.restore();
  } else if (CLS[o.cls].t2 === 'vehicle') { const L = o.len, a = (o.hdg - 90) * D2R; if (px > 8) return;
    if (o.cls === 'mover') { const w = Math.max(3.4, px * 1.5); c.fillStyle = ink(120, 0); c.fillRect(x - w / 2, y - L * 1.7, w, L * 3.4); c.fillStyle = ink(215, 0); c.fillRect(x - w * .36, y - L * .75, w * .72, L * 1.5); return; }   // driving while the picture was being built: smeared along the flight direction
    if (px >= FINE) { dot(c, x, y, Math.max(L * .3, px * .75), ink(o.cls === 'launcher' ? 245 : 205, 0)); if (o.cls === 'launcher') { dot(c, x + Math.max(6, px * 1.5), y, Math.max(L * .22, px * .7), ink(6, 0)); flare(c, x, y, px, 2.4); } return; }   // too coarse for a shape: a fleck, the long one with a hint of shadow
    const w = o.cls === 'launcher' ? 3.6 : 3, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a)), ex = ca * L / 2 + sa * w / 2, ey = sa * L / 2 + ca * w / 2, sh = o.cls === 'launcher' ? 17 : o.cls === 'radarset' ? 0 : 4.5;
    if (sh) { c.fillStyle = ink(5, 0); c.fillRect(x, y - ey, ex + sh, ey * 2); }   // the shadow falls away from the radar; a raised tube throws a long one
    c.save(); c.translate(x, y);
    if (o.cls === 'radarset') { line(c, 0, 0, 16, 0, Math.max(1, px * .7), ink(4, 0)); c.rotate(a); c.fillStyle = ink(185, 0); c.fillRect(-L * .6, 2.6, L * .62, 3); c.fillRect(-L * .1, -5.6, 3.2, 2.6); c.restore(); dot(c, x, y, Math.max(1.3, px * .8), ink(255, 0)); flare(c, x, y, px, 9); return; }
    c.rotate(a); c.fillStyle = ink(o.cls === 'launcher' ? 205 : 180, 0); c.fillRect(-L / 2, -w / 2, L, w); c.fillStyle = ink(255, 0); c.fillRect(L / 2 - 3, -w / 2, 3, w);
    if (o.cls === 'launcher') { c.fillStyle = ink(250, 0); c.fillRect(-L / 2, -w * .28, L * .72, w * .56); }
    c.restore();
  } else if (o.cls === 'revet') { if (px > 12) return; c.save(); c.translate(x, y); c.rotate(o.hdg * D2R); c.strokeStyle = ink(px >= FINE ? 150 : 172, 120); c.lineWidth = Math.max(4.5, px * .9); c.lineJoin = 'round'; c.lineCap = 'butt'; c.beginPath(); c.moveTo(-17, -16); c.lineTo(16, -16); c.lineTo(16, 16); c.lineTo(-17, 16); c.stroke(); c.restore();
  } else if (o.cls === 'shed') { if (px > 14) return; const w = o.len, h = o.len * .52; c.fillStyle = ink(5, 0); c.fillRect(x - w / 2 + 4, y - h / 2, w + 10, h); c.fillStyle = ink(118, 40); c.fillRect(x - w / 2, y - h / 2, w, h); line(c, x - w / 2, y - h / 2, x - w / 2, y + h / 2, Math.max(2.4, px * .8), ink(250, 0));
  } else if (o.cls === 'glint') { const rr = U.rng(o.seed); for (let i = 0; i < 3; i++) dot(c, x + (rr() - .5) * o.rad, y + (rr() - .5) * o.rad, Math.max(o.rad * (.25 + rr() * .3), px * .9), ink(120 + rr() * 60, 0));
  } else if (o.cls === 'buoy') { if (px > 12) return; dot(c, x, y, Math.max(1.6, px * .62), ink(255, 0)); if (px < FINE) flare(c, x, y, px, 9);
  } else if (o.cls === 'rock') { const rr = U.rng(o.seed), n = 23; c.fillStyle = ink(px > 12 ? 215 : 178, 255); c.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * TAU, d = 22 + rr() * 46; c.lineTo(x + Math.cos(a) * d * 1.3, y + Math.sin(a) * d * .8); } c.closePath(); c.fill(); for (let i = 0; i < 7; i++) dot(c, x + (rr() - .5) * 190, y + (rr() - .5) * 120, 4 + rr() * 11, ink(150 + rr() * 60, 255));
  } else if (o.cls === 'wave') { if (PAINT_TIER === 3) return; /* sharp enough, a breaking wave is just water */ const g = c.createRadialGradient(x, y, 0, x, y, Math.max(o.rad, px * 1.4)); g.addColorStop(0, ink(px > 12 ? 215 : 170, 255)); g.addColorStop(.55, ink(118, 255)); g.addColorStop(1, 'rgba(60,160,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, Math.max(o.rad, px * 1.4), 0, TAU); c.fill(); }
}
/* ground pieces the scenes share */
const G = {
  sea: (c, b, v, t) => { c.fillStyle = ink(v || 21, t || 62); c.fillRect(b.x0 - 10, b.y0 - 10, b.x1 - b.x0 + 20, b.y1 - b.y0 + 20); },
  rough: (c, z, v) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, ink(v || 46, 150)); g.addColorStop(.6, ink((v || 46) - 10, 120)); g.addColorStop(1, 'rgba(21,62,0,0)'); c.save(); c.translate(z.x, z.y); c.scale(z.rx, z.ry); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.restore(); },
  land: (c, pts) => { poly(c, pts); c.fillStyle = ink(92, 150); c.fill(); },
  fields: (c, list, b) => { for (const f of list) { if (f.x < b.x0 - 700 || f.x > b.x1 + 700 || f.y < b.y0 - 700 || f.y > b.y1 + 700) continue; c.save(); c.translate(f.x, f.y); c.rotate(f.a); c.fillStyle = ink(f.v, f.t); c.fillRect(-f.w / 2, -f.h / 2, f.w, f.h); c.restore(); } },
  town: (c, pts, px, ox, oy) => { poly(c, pts); c.fillStyle = ink(104, 120, 215); c.fill(); if (px < 30) { c.save(); poly(c, pts); c.clip(); for (let k = -40; k < 70; k++) { line(c, ox + k * 190, oy - 2000, ox + k * 190 + 1500, oy + 9000, Math.max(14, px * .8), ink(40, 20)); line(c, ox - 1000, oy + k * 230, ox + 8000, oy + k * 230 - 1100, Math.max(14, px * .8), ink(40, 20)); } c.restore(); } },
  water: (c, pts, w) => { c.strokeStyle = ink(21, 62); c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'butt'; poly(c, pts); c.stroke(); },
  road: (c, x0, y0, x1, y1, px) => line(c, x0, y0, x1, y1, Math.max(16, px * .7), ink(38, 10)),
  quay: (c, x0, y0, x1, y1, w, px) => line(c, x0, y0, x1, y1, Math.max(w, px * 1.1), ink(168, 90)),
  mole: (c, x0, y0, x1, y1, px) => line(c, x0, y0, x1, y1, Math.max(26, px * 1.2), ink(182, 255)),
  yard: (c, blocks, px) => { for (const b of blocks) { if (px > 12) { c.fillStyle = ink(188, 80); c.fillRect(b.x, b.y, b.w, b.h); continue; } c.fillStyle = ink(74, 30); c.fillRect(b.x, b.y, b.w, b.h); for (let k = 0; k < 4; k++) { c.fillStyle = ink(b.v - 34 + ((k * 37 + (b.y | 0)) % 5) * 15, 40); c.fillRect(b.x + 4 + k * 32, b.y + 6, 23, b.h - 12); if (px <= 3) { c.fillStyle = ink(60, 0); for (let q = 1; q < 6; q++) c.fillRect(b.x + 4 + k * 32, b.y + 6 + q * (b.h - 12) / 6 - 1.2, 23, 2.4); } } } },
  bridge: (c, x, y0, y1, px) => [[0, 235], [13, 168], [26, 118]].forEach(b => line(c, x + b[0], y0, x + b[0], y1, Math.max(7, px * .8), ink(b[1], 0))),   // a bridge answers three times: deck, deck-and-water, and once more
  runway: (c, w, px, apron) => { const dx = w.x1 - w.x0, dy = w.y1 - w.y0, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;   // smooth concrete is the darkest thing on land
    c.fillStyle = ink(62, 60); poly(c, [[w.x0 - nx * 420 - dx * .03, w.y0 - ny * 420 - dy * .03], [w.x1 - nx * 420 + dx * .03, w.y1 - ny * 420 + dy * .03], [w.x1 + nx * 560 + dx * .03, w.y1 + ny * 560 + dy * .03], [w.x0 + nx * 560 - dx * .03, w.y0 + ny * 560 - dy * .03]]); c.fill();
    line(c, w.x0, w.y0, w.x1, w.y1, Math.max(52, px), ink(12, 0)); line(c, w.x0 + nx * 210, w.y0 + ny * 210, w.x1 + nx * 210, w.y1 + ny * 210, Math.max(24, px * .7), ink(14, 0));
    if (apron) { c.fillStyle = ink(15, 0); poly(c, apron.pts); c.fill(); c.save(); c.translate(apron.bx, apron.by); c.rotate(Math.atan2(dy, dx)); c.fillStyle = ink(8, 0); c.fillRect(10, -30, 260, 90); c.fillStyle = ink(220, 40); c.fillRect(-20, -30, 250, 60); c.restore(); } }
};
function drawScene(c, px, b, e) {   // e: which of the two passes, where there are two
  SC.ground(c, px, b, e); const seen = o => o.x > b.x0 - 2600 && o.x < b.x1 + 2600 && o.y > b.y0 - 2600 && o.y < b.y1 + 2600;
  for (const o of SC.objs) { if (!seen(o) || !o.in[e]) continue; if (CLS[o.cls].fam === 'vessel') drawShip(c, o, px); else drawThing(c, o, px); }
}

/* ---------- from reflectivity to a radar picture ---------- */
function hsh(x, y) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; }
const H = 1 / 4294967296;
function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), a = hsh(xi, yi) * H, b = hsh(xi + 1, yi) * H, c = hsh(xi, yi + 1) * H, d = hsh(xi + 1, yi + 1) * H; return a + (b - a) * sx + (c - a + (a - b + d - c) * sx) * sy; }
const off = document.createElement('canvas'), offc = off.getContext('2d', { willReadFrequently: true });
/* Draws the part of the scene a view shows into a small canvas at the picture's own sharpness, then speckles it.
   Returns where that canvas sits in scene metres, so the caller can stretch it over the screen: a picture cannot be made sharper by zooming in. */
function paint(view, M, draft, e) {
  e = e ? 1 : 0;
  const spanY = view.span * view.h / view.w; PAINT_TIER = M.tier;
  let px = Math.max(view.span / view.w * (draft ? 2.4 : 1), M.cell); const cap = draft ? 230 : 500; if (view.span / px > cap) px = view.span / cap;
  const x0 = Math.floor((view.cx - view.span / 2) / px) * px, y0 = Math.floor((view.cy - spanY / 2) / px) * px, ow = Math.ceil(view.span / px) + 1, oh = Math.ceil(spanY / px) + 1;
  off.width = ow; off.height = oh; offc.setTransform(1 / px, 0, 0, 1 / px, -x0 / px, -y0 / px);
  drawScene(offc, px, { x0, y0, x1: x0 + ow * px, y1: y0 + oh * px }, e);
  offc.setTransform(1, 0, 0, 1, 0, 0);
  const img = offc.getImageData(0, 0, ow, oh), d = img.data, looks = Math.min(80, M.looks * Math.max(1, (px / M.cell) * (px / M.cell))), fineTex = px < 60, sd = SC.salt | 0, ix0 = Math.round(x0 / px) + sd, iy0 = Math.round(y0 / px) - sd, sq = 1 / Math.sqrt(looks), nx = (sd % 977) * 1000, ny = (sd % 613) * 1000;
  for (let j = 0, p = 0; j < oh; j++) for (let i = 0; i < ow; i++, p += 4) {
    const wx = x0 + (i + .5) * px + nx, wy = y0 + (j + .5) * px + ny, Gt = d[p + 1] / 255, B = d[p + 2];
    let amp = d[p] / 255 * (1 + Gt * ((vnoise((wx * .8 + wy * .6) / 1150, (wy * .8 - wx * .6) / 1150) - .5) * .75 + (vnoise((wx * .6 - wy * .8) / 410 + 7.3, (wy * .6 + wx * .8) / 410 - 2.1) - .5) * .5 + (fineTex ? (vnoise(wx / 118 + 3.1, wy / 118) - .5) * .5 : 0) + (px < 5 ? (vnoise((wx * .7 + wy * .7) / 8.3 + 1.7, (wy * .7 - wx * .7) / 8.3) - .5) * .9 : 0)));   // layers of unevenness, each turned a different way so no grid shows; the finest only where the picture is sharp enough
    const hb = hsh(ix0 + i, iy0 + j), h1 = e ? hsh(ix0 + i + 15485863, iy0 + j + 32452843) : hb, u1 = (h1 & 65535) / 65536, u2 = (h1 >>> 16) / 65536;   // the grain is new on every pass; walls and corners stay where they are
    if (B > 8) { if ((hb & 65535) / 65536 < B / 255 * (px > 12 ? .34 : .17)) amp = Math.max(amp, .62 + .38 * (hb >>> 16) / 65536); else amp *= .86; }   // built-up ground: a scatter of very strong corners
    let s; if (looks <= 1.3) s = -Math.log(1 - u2 + 1e-6); else if (looks <= 4) { const h2 = hsh(ix0 + i + 7919 + e * 611953, iy0 + j - 104729); s = (-Math.log(1 - u1 + 1e-6) - Math.log(1 - u2 + 1e-6) - Math.log(1 - (h2 & 65535) / 65536 + 1e-6)) / 3; if (looks < 2.6) s = .5 * s - .5 * Math.log(1 - (h2 >>> 16) / 65536 + 1e-6) * .9; }
    else { const h2 = hsh(ix0 + i + 7919 + e * 611953, iy0 + j - 104729); s = Math.max(.05, 1 + (u1 + u2 + (h2 & 65535) / 65536 + (h2 >>> 16) / 65536 - 2) * 1.732 * sq); }   // speckle: every cell is the sum of many echoes, and they interfere
    const v = Math.pow(Math.min(1, amp * Math.sqrt(s) * 1.12), .86) * 255;
    d[p] = v * .96; d[p + 1] = v; d[p + 2] = v * 1.03; d[p + 3] = 255;
  }
  offc.putImageData(img, 0, 0);
  return { x0, y0, px, ow, oh };
}
/* Two passes in one picture, the way analysts look at change: the later pass in red, the earlier one in green and blue.
   Where nothing changed the three agree and the picture is grey. Brighter than before comes out red, darker than before cyan.
   Both passes are averaged harder first, or the grain alone would colour everything. */
function paintPair(view, M, draft) {
  const Mc = Object.assign({}, M, { looks: M.looks * 7 }), a = paint(view, Mc, draft, 0), d0 = offc.getImageData(0, 0, a.ow, a.oh).data.slice();
  const b = paint(view, Mc, draft, 1), img = offc.getImageData(0, 0, b.ow, b.oh), d = img.data;
  for (let p = 0; p < d.length; p += 4) { const v1 = d[p + 1], v0 = d0[p + 1]; d[p] = v1; d[p + 1] = v0; d[p + 2] = v0; }
  offc.putImageData(img, 0, 0); return b;
}

/* ---------- scenes ----------
   A scene: its size in metres, the things in it, how its ground is drawn, and which pictures of it exist. */
let SC = null, NOW = [150, 150];   // NOW: the minute of each pass, for scenes in which something spreads
function sceneBase(seed, w, h) {
  const r = U.rng(seed || 1), R = (a, b) => a + (b - a) * r(), objs = [];
  const add = (cls, x, y, o) => { const ob = Object.assign({ id: objs.length, cls, x, y, hdg: 0, len: CLS[cls].len, seed: (r() * 1e9) | 0, in: [1, 1] }, o); objs.push(ob); return ob; };
  const done = () => { for (const o of objs) { o.rad = o.cls === 'farm' ? 250 : o.cls === 'turbine' ? 70 : o.cls === 'crane' ? 45 : o.rad || Math.max(o.cls === 'mover' ? 22 : 6, o.len / 2); if (o.move) { const vx = Math.sin(o.hdg * D2R); o.tx = o.x; o.ty = o.y; o.y += vx * Math.min(210, o.len * .8); } } };   // moving towards or away from the radar: displaced along the track
  /* a free place: not too close to anything already there */
  const place = (x0, y0, x1, y1, gap) => { for (let k = 0; k < 60; k++) { const x = R(x0, x1), y = R(y0, y1); if (objs.every(o => Math.hypot(o.x - x, o.y - y) > gap + (o.rad || o.len / 2 || 30))) return [x, y]; } return null; };
  return { r, R, objs, add, done, place, w, h, salt: (seed || 1) % 100000, T: NOW.slice() };
}
const bigShip = r => { const u = r(); return u < .3 ? 'container' : u < .55 ? 'bulk' : u < .8 ? 'tanker' : u < .92 ? 'ferry' : 'warship'; };
const lenOf = (cls, R) => CLS[cls].len * (CLS[cls].t2 === 'ship' ? R(.82, 1.12) : 1);

/* open water: what a "vessel", "dark vessel", "oil slick" or "hurricane" image shows */
function seaScene(it, M) {
  const E = M.ext, B = sceneBase(it.seed, E, E), { r, R, add, place } = B, t = it.type, storm = t === 'cyclone', rough = storm ? 1 : r() < .35 ? R(.4, .8) : 0, mid = E / 2, m = E * .08;
  const slick = t === 'spill' ? { x: mid + R(-.1, .1) * E, y: mid + R(-.1, .1) * E, a: R(0, Math.PI), pts: [] } : null;
  if (slick) { const n = 22; for (let i = 0; i < n; i++) { const a = i / n * TAU, d = E * (M.tier === 3 ? .5 : .2) * R(.55, 1.15); slick.pts.push([Math.cos(a) * d * 1.9, Math.sin(a) * d * .55]); } }
  if (M.tier === 1) {                                         // a wide sweep: a sea lane's worth of traffic
    const n = 5 + (r() * 7 | 0); for (let i = 0; i < n; i++) { const p = place(m, m, E - m, E - m, 900); if (p) { const c = bigShip(r); add(c, p[0], p[1], { hdg: R(0, 360), move: r() < .6 ? 1 : 0, len: lenOf(c, R) }); } }
    if (r() < .6) { const cols = 3 + (r() * 3 | 0), rows = 3 + (r() * 3 | 0), x0 = R(m, E - m - cols * 800), y0 = R(m, E - m - rows * 800); for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) add('turbine', x0 + i * 800, y0 + j * 800, { h: 100 }); }
    const nw = rough ? 4 + (r() * 5 | 0) : r() < .5 ? 2 : 0; for (let i = 0; i < nw; i++) { const p = place(m, m, E - m, E - m, 700); if (p) add('wave', p[0], p[1], { rad: R(35, 70) }); }
  } else {
    const fineP = M.tier === 3, sub = t === 'darkship' ? (r() < .6 ? 'tanker' : r() < .5 ? 'bulk' : 'fishing') : t === 'spill' ? 'tanker' : bigShip(r);
    const s0 = add(sub, mid + R(-.12, .12) * E, mid + R(-.12, .12) * E, { hdg: R(0, 360), move: t === 'vessel' && r() < .7 ? 1 : 0 }); s0.len = lenOf(sub, R);
    if (t === 'darkship' && sub !== 'fishing' && r() < .55) { const a = (s0.hdg - 90) * D2R, d = s0.len * .145 + 26; const s1 = add(r() < .6 ? 'tanker' : 'bulk', s0.x - Math.sin(a) * d, s0.y + Math.cos(a) * d, { hdg: s0.hdg + (r() < .5 ? 0 : 180) }); s1.len = s0.len * R(.7, .95); }   // two hulls side by side in open water: cargo is changing ships
    if (fineP) { if (r() < .4) { const a = R(0, TAU), d = s0.len * R(.75, 1.1); add(r() < .5 ? 'tug' : 'fishing', s0.x + Math.cos(a) * d, s0.y + Math.sin(a) * d, { hdg: R(0, 360) }); } if (r() < .35) { const p = place(m, m, E - m, E - m, 120); if (p) add('buoy', p[0], p[1], {}); } }
    else {
      const more = r() * 3 | 0; for (let i = 0; i < more; i++) { const p = place(m, m, E - m, E - m, 700); if (p) { const c = bigShip(r); add(c, p[0], p[1], { hdg: R(0, 360), move: r() < .5 ? 1 : 0, len: lenOf(c, R) }); } }
      if (r() < .6) { const n = 2 + (r() * 4 | 0), cx = R(E * .2, E * .8), cy = R(E * .2, E * .8); for (let i = 0; i < n; i++) { const p = place(Math.max(m, cx - 700), Math.max(m, cy - 700), Math.min(E - m, cx + 700), Math.min(E - m, cy + 700), 90); if (p) add('fishing', p[0], p[1], { hdg: R(0, 360) }); } }
      if (r() < .3) { const p = place(m, m, E - m, E - m, 300); if (p) add('tug', p[0], p[1], { hdg: R(0, 360) }); }
      if (r() < .5) { const p = place(E * .15, E * .15, E * .85, E * .85, 300); if (p) { add('buoy', p[0], p[1], {}); if (r() < .6) add('buoy', p[0] + 70, p[1] + 290, {}); } }
      if (r() < .22) { const n = 3 + (r() * 3 | 0), x0 = R(m, E * .3), y = R(m, E - m); for (let i = 0; i < n; i++) add('turbine', x0 + i * 760, y, { h: 100 }); }
      if (r() < .14) { const p = place(E * .2, E * .2, E * .8, E * .8, 500); if (p) add('farm', p[0], p[1], { hdg: R(-20, 20) }); }
      const nw = storm ? 3 + (r() * 3 | 0) : rough ? 1 + (r() * 3 | 0) : 0; for (let i = 0; i < nw; i++) { const p = place(m, m, E - m, E - m, 260); if (p) add('wave', p[0], p[1], { rad: R(32, 60) }); }
    }
  }
  B.done(); B.groups = ['sea', 'off']; const zones = []; if (rough && !storm) for (let i = 0; i < 2; i++) zones.push({ x: R(0, E), y: R(0, E), rx: E * R(.35, .6), ry: E * R(.2, .4) });
  const eye = storm ? { x: R(-.2, 1.2) * E, y: R(-.2, 1.2) * E } : null;
  B.ground = (c, px, b) => {
    G.sea(c, b, storm ? 44 : 21 + rough * 9, storm ? 215 : 62 + rough * 70); for (const z of zones) G.rough(c, z, 40 + rough * 14);
    if (eye) { c.lineCap = 'round'; for (let k = 0; k < 16; k++) { const rad = E * (.25 + k * .11); c.strokeStyle = ink(k % 2 ? 62 : 30, 190); c.lineWidth = E * .05; c.beginPath(); c.arc(eye.x, eye.y, rad, k * 1.1, k * 1.1 + 2.4); c.stroke(); } }   // rain bands: the wind writes its own pattern on the water
    if (slick) { const p = slick.pts, n = p.length, mid = i => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2]; c.save(); c.translate(slick.x, slick.y); c.rotate(slick.a); c.fillStyle = ink(8, 14); c.beginPath(); const m0 = mid(0); c.moveTo(m0[0], m0[1]); for (let i = 1; i <= n; i++) { const q = p[i % n], m = mid(i); c.quadraticCurveTo(q[0], q[1], m[0], m[1]); } c.closePath(); c.fill(); c.restore(); }   // oil flattens the little waves, and flat water sends nothing back
  };
  return B;
}
/* a harbour: quay with cranes and berthed ships, a container yard, a tank farm, a breakwater */
function portScene(it, M) {
  const F = 6 * KM, B = sceneBase(it.seed, F, F), { r, R, add } = B, qx = F * R(.56, .66), y0 = F * .18, y1 = F * .8, blocks = [], fields = [];
  const coast = [[qx + R(200, 500), -200], [qx + 120, y0 - 420], [qx, y0], [qx, y1], [qx - R(400, 900), y1 + 380], [qx - R(300, 700), F + 200], [F + 400, F + 400], [F + 400, -400]];
  const nb = 2 + (r() * 2 | 0); let y = y0 + 260;
  for (let i = 0; i < nb && y < y1 - 500; i++) { const c = r() < .55 ? 'container' : r() < .6 ? 'bulk' : 'ferry', L = lenOf(c, R); add(c, qx - (c === 'ferry' ? 20 : L * .0725) - 12, y + L / 2, { hdg: r() < .5 ? 0 : 180, len: L, dyn: .7 }); const nc = c === 'ferry' ? 0 : 2 + (r() * 2 | 0); for (let k = 0; k < nc; k++) add('crane', qx + 14, y + L * (k + .6) / (nc + .2), { h: 70 }); y += L + R(140, 420); }
  for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) if (r() < .85 && y0 + 60 + i * 250 < y1 - 240) blocks.push({ x: qx + 120 + j * 170, y: y0 + 60 + i * 250, w: 130, h: 200, v: R(170, 240) });
  const jy = Math.min(F - 700, y1 + 620), jx = qx - R(1200, 1700); add('tanker', jx, jy - 60, { hdg: 90, len: lenOf('tanker', R), dyn: .6 });   // an oil jetty away from the quay, and the tanks it feeds
  const tx = Math.min(F - 1100, qx + R(150, 500)), ty = Math.min(F - 800, y1 + 250); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) if (r() < .92) add(r() < .5 ? 'tankfull' : 'tankempty', tx + i * 250, ty + j * 250, { rad: R(27, 38), h: 19 });
  const nt = 1 + (r() * 2 | 0); for (let i = 0; i < nt; i++) add('tug', qx - R(500, 1500), R(y0 + 200, y1 - 200), { hdg: R(0, 360), dyn: .5 });
  { const ax = qx - R(1500, 2300); for (let i = 0; i < 3; i++) { const c = bigShip(r); add(c, ax + R(-250, 250), F * (.2 + i * .13) + R(-60, 60), { hdg: 250 + R(-5, 5), len: lenOf(c, R), dyn: .45 }); } }   // the roads: ships waiting for a berth, a different set on every pass
  const mx = qx - R(1900, 2500); add('buoy', mx - 260, F * .47, {}); add('buoy', mx - 260, F * .55, {});
  if (r() < .5) for (let i = 0; i < 3; i++) add('fishing', R(300, mx - 500), R(400, F - 400), { hdg: R(0, 360) });
  if (r() < .5) add('rock', qx - R(250, 600), R(150, y0 - 500), {});
  for (let i = 0; i < 40; i++) fields.push({ x: R(qx + 900, F + 300), y: R(-200, F + 200), w: R(180, 520), h: R(140, 420), a: R(-.5, .5), v: R(58, 128), t: R(60, 230) });
  const town = [[qx + 950, y0 - 300], [F + 300, y0 - 500], [F + 300, y1 - 300], [qx + 900, y1 - 500]];
  B.done(); B.groups = ['sea', 'land'];
  B.ground = (c, px, b) => { G.sea(c, b); G.land(c, coast); G.fields(c, fields, b); G.town(c, town, px, qx + 900, y0 - 500); G.yard(c, blocks, px);
    c.fillStyle = ink(66, 40); c.fillRect(tx - 110, ty - 110, 990, 480); G.quay(c, qx, y0 - 30, qx, y1 + 30, 34, px); G.quay(c, jx - 190, jy, jx + 190, jy, 16, px); G.quay(c, jx, jy, jx, jy + 900, 14, px);
    G.mole(c, qx + 60, y0 - 380, mx, F * .43, px); G.mole(c, qx - 300, y1 + 420, mx, F * .59, px); };
  return window4(B, M, () => { const s = B.objs.find(o => CLS[o.cls].t2 === 'ship'); return (it.pair || r() < .6) && s ? [qx - 500, s.y] : [tx + 380, ty + 130]; });
}
/* an airfield: runway, apron with airliners, a row of light aircraft, a fuel farm */
function airfieldScene(it, M) {
  const F = 6 * KM, B = sceneBase(it.seed, F, F), { r, R, add } = B, a = R(-.5, .5) + (r() < .5 ? 0 : Math.PI / 2), cx = F / 2, cy = F / 2, hl = R(1350, 1750), dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
  const rw = { x0: cx - dx * hl, y0: cy - dy * hl, x1: cx + dx * hl, y1: cy + dy * hl }, ax = cx + nx * 470 - dx * 250, ay = cy + ny * 470 - dy * 250;
  const P = (u, v) => [ax + dx * u + nx * v, ay + dy * u + ny * v], apron = { pts: [P(-120, -90), P(900, -90), P(900, 150), P(-120, 150)], bx: P(40, 210)[0], by: P(40, 210)[1] }, fields = [];
  const na = 3 + (r() * 4 | 0); for (let i = 0; i < na; i++) { const p = P(40 + i * 125, 20); add('airliner', p[0], p[1], { hdg: a / D2R + 180 + R(-6, 6), len: R(38, 62) }); }
  const nl = 2 + (r() * 4 | 0); for (let i = 0; i < nl; i++) { const p = P(560 + i * 38, 95); add('lightac', p[0], p[1], { hdg: a / D2R + 180 + R(-25, 25) }); }
  const fp = P(-560, 260); for (let i = 0; i < 3; i++) if (r() < .9) add(r() < .5 ? 'tankfull' : 'tankempty', fp[0] + i * 120, fp[1], { rad: R(20, 28), h: 14 });
  for (let i = 0; i < 70; i++) fields.push({ x: R(-300, F + 300), y: R(-300, F + 300), w: R(180, 620), h: R(140, 480), a: R(-.5, .5), v: R(58, 128), t: R(60, 230) });
  const hang = [P(980, 40), P(1090, 40), P(-300, 120)], road = [P(300, 330), P(300, 2600)];
  B.done(); B.groups = ['land'];
  B.ground = (c, px, b) => { c.fillStyle = ink(92, 150); c.fillRect(b.x0 - 10, b.y0 - 10, b.x1 - b.x0 + 20, b.y1 - b.y0 + 20); G.fields(c, fields, b); G.road(c, road[0][0], road[0][1], road[1][0], road[1][1], px); G.runway(c, rw, px, apron);
    for (const h of hang) { c.save(); c.translate(h[0], h[1]); c.rotate(a); c.fillStyle = ink(8, 0); c.fillRect(-10, -26, 100, 72); c.fillStyle = ink(215, 50); c.fillRect(-40, -34, 80, 68); c.restore(); }
    c.fillStyle = ink(60, 30); c.fillRect(fp[0] - 60, fp[1] - 60, 360, 120); };
  return window4(B, M, () => P(330, 40));
}
/* a city on a river: bridges, a river port with a crane or two, a tank farm */
function cityScene(it, M) {
  const F = 6 * KM, B = sceneBase(it.seed, F, F), { r, R, add } = B, ry = F * R(.4, .6), river = [[-300, ry + R(-300, 300)], [F * .3, ry + R(-200, 200)], [F * .62, ry + R(-200, 200)], [F + 300, ry + R(-300, 300)]], fields = [];
  const yAt = x => { for (let i = 0; i < river.length - 1; i++) if (x <= river[i + 1][0]) { const t = (x - river[i][0]) / (river[i + 1][0] - river[i][0]); return river[i][1] + (river[i + 1][1] - river[i][1]) * t; } return ry; };
  const bridges = [F * R(.2, .35), F * R(.6, .8)], px0 = F * R(.4, .52), py = yAt(px0) + 150;
  for (let i = 0; i < 2; i++) add('crane', px0 + i * 150, py + 14, { h: 55 });
  if (r() < .7) { const c = r() < .6 ? 'bulk' : 'ferry'; add(c, px0 + 80, py - 34, { hdg: 90, len: Math.min(190, lenOf(c, R) * .7) }); }
  if (r() < .6) add('tug', px0 - R(250, 600), yAt(px0 - 400) + R(-40, 40), { hdg: R(60, 120) });
  const tx = F * R(.55, .72), ty = yAt(tx) + R(420, 700); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if (r() < .92) add(r() < .5 ? 'tankfull' : 'tankempty', tx + i * 240, ty + j * 240, { rad: R(25, 36), h: 18 });
  for (let i = 0; i < 30; i++) fields.push({ x: R(-300, F + 300), y: r() < .5 ? R(-300, F * .12) : R(F * .88, F + 300), w: R(180, 620), h: R(140, 480), a: R(-.5, .5), v: R(58, 128), t: R(60, 230) });
  const town = [[F * .04, F * .1], [F * .96, F * .07], [F * .98, F * .9], [F * .05, F * .93]], dmg = [];
  if (it.type === 'town' && it.pair) { const ang = R(0, TAU), ex = F / 2 + Math.cos(ang) * F * .52, ey = F / 2 + Math.sin(ang) * F * .52;   // the flow comes in over one edge; ahead of it, ash and fire take the roofs
    for (let i = 0; i < 30; i++) { const u = Math.pow(r(), .7), d = u * F * .44, lat = R(-1, 1) * (170 + d * .36); dmg.push(mkBlob(r, ex - Math.cos(ang) * d - Math.sin(ang) * lat, ey - Math.sin(ang) * d + Math.cos(ang) * lat, R(130, 250), 152 + u * 70 + R(-4, 4), { lava: u < .28 })); }
    B.area = 'damage'; B.inside = spreadOf(dmg); B.front = T => frontOf(dmg, T, F); B.alike = (x, y) => Math.abs(y - yAt(x)) < 170; }
  const rubble = dmg.filter(d => !d.lava), flow = dmg.filter(d => d.lava);
  B.done(); B.groups = ['sea', 'land'];
  B.ground = (c, px, b, e) => { c.fillStyle = ink(92, 150); c.fillRect(b.x0 - 10, b.y0 - 10, b.x1 - b.x0 + 20, b.y1 - b.y0 + 20); G.fields(c, fields, b); G.town(c, town, px, 0, 0); if (dmg.length) { drawSpread(c, rubble, B.T[e], ink(60, 100, 0)); drawSpread(c, flow, B.T[e], ink(205, 240, 0)); } c.fillStyle = ink(66, 40); c.fillRect(tx - 110, ty - 110, 700, 470);
    G.water(c, river, 300); G.quay(c, px0 - 60, py, px0 + 260, py, 26, px); for (const bx of bridges) G.bridge(c, bx, yAt(bx) - 210, yAt(bx) + 210, px); };
  return window4(B, M, () => B.area ? B.front(B.T[1]) : r() < .5 ? [tx + 240, ty + 120] : [px0 + 80, py]);
}
/* These scenes are laid out at Strip size. A Spot image is a small window on one part of it; anything half outside is left out. */
function window4(B, M, focus, size) {
  const F = B.w, E = Math.min(F, size || M.ext); if (E >= F * .98) return B;
  const f = focus(), ox = clamp(f[0] - E / 2, 0, F - E), oy = clamp(f[1] - E / 2, 0, F - E), g = B.ground;
  B.objs = B.objs.filter(o => o.x - o.rad > ox + 4 && o.x + o.rad < ox + E - 4 && o.y - o.rad > oy + 4 && o.y + o.rad < oy + E - 4); B.objs.forEach((o, i) => { o.id = i; o.x -= ox; o.y -= oy; if (o.move) { o.tx -= ox; o.ty -= oy; } });
  B.ground = (c, px, b, e) => { c.save(); c.translate(-ox, -oy); g(c, px, { x0: b.x0 + ox, y0: b.y0 + oy, x1: b.x1 + ox, y1: b.y1 + oy }, e); c.restore(); }; B.w = B.h = E;
  if (B.inside) { const f = B.inside, al = B.alike; B.inside = (x, y, T) => f(x + ox, y + oy, T); if (al) B.alike = (x, y) => al(x + ox, y + oy); }
  return B;
}
/* ---------- shapes with an uneven edge ----------
   A patch whose radius wobbles round its centre. The same numbers draw it and say what is inside it, so what is painted and what is scored agree. */
const wob = (d, th) => 1 + .2 * Math.sin(d.n1 * th + d.p1) + .11 * Math.sin(d.n2 * th + d.p2) + .06 * Math.sin(d.n3 * th + d.p3);
const mkBlob = (r, x, y, rad, t, o) => Object.assign({ x, y, r: rad, t: t || 0, n1: 2 + (r() * 2 | 0), n2: 5 + (r() * 3 | 0), n3: 11 + (r() * 5 | 0), p1: r() * TAU, p2: r() * TAU, p3: r() * TAU }, o);
const spreadOf = discs => (x, y, T) => { for (const d of discs) { if (d.t > T) continue; const dx = x - d.x, dy = y - d.y, q = dx * dx + dy * dy, m = d.r * 1.38; if (q > m * m) continue; if (q < d.r * d.r * .39 || Math.sqrt(q) < d.r * wob(d, Math.atan2(dy, dx))) return true; } return false; };
function drawSpread(c, discs, T, col) { c.fillStyle = col; c.beginPath(); for (const d of discs) if (d.t <= T) { const n = d.r > 400 ? 56 : 34; for (let i = 0; i <= n; i++) { const th = i / n * TAU, rr = d.r * wob(d, th), x = d.x + Math.cos(th) * rr, y = d.y + Math.sin(th) * rr; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.closePath(); } c.fill(); }
const frontOf = (discs, T, F) => { let best = null; for (const d of discs) if (d.t <= T && d.x > F * .15 && d.x < F * .85 && d.y > F * .15 && d.y < F * .85 && (!best || d.t > best.t)) best = d; return best ? [best.x, best.y] : [F / 2, F / 2]; };
const inRect = (f, x, y) => { const c = Math.cos(-f.a), s = Math.sin(-f.a), u = (x - f.x) * c - (y - f.y) * s, v = (x - f.x) * s + (y - f.y) * c; return Math.abs(u) < f.w / 2 && Math.abs(v) < f.h / 2; };

/* ---------- land scenes: a dispersal site, a launcher in the open, a convoy, an emitter ----------
   These are delivered as a chip round the place that was tasked, not as the whole swath: nobody looks for a truck in 36 square kilometres. */
const CHIP = 1.6 * KM, CHIP_SPOT = 560;
const landFill = (c, b, v, t) => { c.fillStyle = ink(v || 92, t || 150); c.fillRect(b.x0 - 10, b.y0 - 10, b.x1 - b.x0 + 20, b.y1 - b.y0 + 20); };
const woodsDraw = (c, list) => drawSpread(c, list, 1, ink(124, 222));
const track = (c, x0, y0, x1, y1, px) => line(c, x0, y0, x1, y1, Math.max(7, px * .7), ink(58, 30));
function someFields(B, n, keep) { const { R } = B, F = B.w, out = []; for (let i = 0; i < n; i++) { const f = { x: R(-300, F + 300), y: R(-300, F + 300), w: R(180, 620), h: R(140, 480), a: R(-.5, .5), v: R(62, 122), t: R(60, 230) }; if (!keep || keep(f)) out.push(f); } return out; }
function someWoods(B, n, keep, lo, hi) { const { r, R } = B, F = B.w, out = []; for (let i = 0; i < n; i++) { const w = mkBlob(r, R(0, F), R(0, F), R(lo || 320, hi || 900)); if (!keep || keep(w)) { out.push(w); for (let k = 0; k < 2; k++) out.push(mkBlob(r, w.x + R(-1, 1) * w.r, w.y + R(-1, 1) * w.r, w.r * R(.45, .8))); } } return out; }
/* a dispersal site: earth-walled positions along a track, some occupied, some not, and which ones changes from pass to pass */
function fieldScene(it, M) {
  const F = CHIP, B = sceneBase(it.seed, F, F), { r, R, add } = B, a = R(-.5, .5), cx = F * R(.44, .56), cy = F * R(.44, .56), dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx, n = 6 + (r() * 3 | 0);
  const P = (u, v) => [cx + dx * u + nx * v, cy + dy * u + ny * v], far = q => Math.hypot(q.x - cx, q.y - cy) > 330 + q.r;
  for (let i = 0; i < n; i++) { const p = P((i - (n - 1) / 2) * 128, (i % 2 ? 1 : -1) * 60), h = a / D2R + (i % 2 ? 90 : -90), rv = add('revet', p[0], p[1], { hdg: h, rad: 25 }); rv.holds = add(r() < .25 ? 'launcher' : 'truck', p[0], p[1], { hdg: h + 90, dyn: .55 }); }
  const nt = 1 + (r() * 3 | 0); for (let i = 0; i < nt; i++) { const p = P(R(-n * 60, n * 60), R(-5, 5)); add('truck', p[0], p[1], { hdg: a / D2R + 90, dyn: .5 }); }
  const fp = P(R(-380, 380), (r() < .5 ? 1 : -1) * R(380, 540)); for (let i = 0; i < 3; i++) add('shed', fp[0] + i * 58 + R(-6, 6), fp[1] + R(-24, 24), { len: R(22, 36) });
  const fields = someFields(B, 12), woods = someWoods(B, 5, far, 150, 330), t0 = P(-1400, 0), t1 = P(1400, 0), t2 = P(0, 0), t3 = [fp[0], fp[1]];
  B.done(); B.groups = ['land', 'veh'];
  B.ground = (c, px, b) => { landFill(c, b); G.fields(c, fields, b); woodsDraw(c, woods); track(c, t0[0], t0[1], t1[0], t1[1], px); track(c, t2[0], t2[1], t3[0], t3[1], px); };
  B.look = [cx, cy, 1000];
  return window4(B, M, () => [cx, cy], M.tier === 3 ? CHIP_SPOT : F);
}
/* a launcher that has left the trees: one long vehicle in a clearing with its escort, and a farm that looks a little like it */
function telScene(it, M) {
  const F = CHIP, B = sceneBase(it.seed, F, F), { r, R, add } = B, cx = F * R(.42, .58), cy = F * R(.42, .58), a = R(0, 180), far = q => Math.hypot(q.x - cx, q.y - cy) > 130 + q.r * 1.3;
  add('launcher', cx, cy, { hdg: a }); const ne = 1 + (r() * 2 | 0); for (let i = 0; i < ne; i++) add('truck', cx + R(-60, 60), cy + (i ? 1 : -1) * R(24, 52), { hdg: a + R(-25, 25) });
  if (r() < .5) add('revet', cx + R(-150, 150), cy + (r() < .5 ? 1 : -1) * R(110, 170), { hdg: R(0, 360), rad: 25 });
  const fx = clamp(cx + (r() < .5 ? 1 : -1) * R(400, 600), 160, F - 280), fy = clamp(cy + R(-450, 450), 160, F - 160); for (let i = 0; i < 3; i++) add('shed', fx + i * 56, fy + R(-22, 22), { len: R(22, 38) }); if (r() < .7) add('truck', fx - 44, fy + R(30, 55), { hdg: R(0, 180) });
  const fields = someFields(B, 8), woods = someWoods(B, 9, far, 170, 360), ry = cy + R(170, 260);
  B.done(); B.groups = ['land', 'veh'];
  B.ground = (c, px, b) => { landFill(c, b); G.fields(c, fields, b); woodsDraw(c, woods); c.fillStyle = ink(88, 140); c.beginPath(); c.ellipse(cx, cy, 120, 95, a * D2R, 0, TAU); c.fill(); G.road(c, -200, ry - 90, F + 200, ry + 90, px); track(c, cx, cy, cx + 30, ry, px); track(c, fx, fy, fx, ry, px); };
  B.look = [cx, cy, 1100];
  return window4(B, M, () => [cx, cy], M.tier === 3 ? CHIP_SPOT : F);
}
/* vehicles on a road while the picture is being built: each one lands beside the road, all by the same amount, because they all drive at the same speed */
function convoyScene(it, M) {
  const F = CHIP, B = sceneBase(it.seed, F, F), { r, R, add } = B, y0 = F * R(.35, .65), sl = R(-.2, .2), yAt = x => y0 + (x - F / 2) * sl, off = (r() < .5 ? 1 : -1) * R(50, 105), n = 5 + (r() * 4 | 0), x0 = F * R(.3, .42);
  for (let i = 0; i < n; i++) { const x = x0 + i * R(62, 96); add('mover', x, yAt(x) + off, { hdg: 90 }); }
  const np = 1 + (r() * 2 | 0); for (let i = 0; i < np; i++) { const x = x0 - R(110, 300) - i * 70; add('truck', x, yAt(x), { hdg: 180 + Math.atan(sl) / D2R }); }
  const fx = F * R(.3, .7), fy = yAt(fx) - Math.sign(off) * R(150, 260); for (let i = 0; i < 2; i++) add('shed', fx + i * 60, fy, { len: R(24, 36) });
  const fields = someFields(B, 12), woods = someWoods(B, 4, w => Math.abs(w.y - yAt(w.x)) > w.r * 1.4 + 160, 150, 300);
  B.done(); B.groups = ['land', 'veh'];
  B.ground = (c, px, b) => { landFill(c, b); G.fields(c, fields, b); woodsDraw(c, woods); G.road(c, -300, yAt(-300), F + 300, yAt(F + 300), px); track(c, fx, fy, fx, yAt(fx), px); };
  B.look = [clamp(x0 + n * 38, 560, F - 560), clamp(yAt(x0 + n * 38), 560, F - 560), 1100];
  return window4(B, M, () => [x0 + n * 38, yAt(x0 + n * 38) + off / 2], M.tier === 3 ? CHIP_SPOT : F);
}
/* something that transmits: a fenced compound with an antenna on a mast, the vehicles that run it, and the farm next door */
function emitterScene(it, M) {
  const F = CHIP, B = sceneBase(it.seed, F, F), { r, R, add } = B, cx = F * R(.42, .58), cy = F * R(.42, .58), far = q => Math.hypot(q.x - cx, q.y - cy) > 150 + q.r * 1.3;
  add('radarset', cx + R(-20, 20), cy + R(-20, 20), { hdg: R(0, 180) }); if (r() < .4) add('radarset', cx + R(30, 55), cy + R(-50, 50), { hdg: R(0, 180) });
  const nt = 2 + (r() * 2 | 0); for (let i = 0; i < nt; i++) add('truck', cx - 52 + i * 14, cy + 44 + i * 9, { hdg: R(70, 110) }); add('shed', cx - 48, cy - 46, { len: 26 });
  const fx = clamp(cx + (r() < .5 ? 1 : -1) * R(400, 600), 160, F - 280), fy = clamp(cy + R(-450, 450), 160, F - 160); for (let i = 0; i < 3; i++) add('shed', fx + i * 58, fy + R(-22, 22), { len: R(22, 38) }); if (r() < .6) add('truck', fx - 42, fy + 38, { hdg: R(0, 180) });
  const fields = someFields(B, 10), woods = someWoods(B, 5, far, 150, 320);
  B.done(); B.groups = ['land', 'veh'];
  B.ground = (c, px, b) => { landFill(c, b); G.fields(c, fields, b); woodsDraw(c, woods); track(c, cx, cy + 90, cx - 120, F + 200, px); c.fillStyle = ink(72, 60); c.fillRect(cx - 90, cy - 90, 180, 180); if (px < 12) { c.strokeStyle = ink(160, 0); c.lineWidth = Math.max(1.8, px * .7); c.strokeRect(cx - 90, cy - 90, 180, 180); } };
  B.look = [cx, cy, 1000];
  return window4(B, M, () => [cx, cy], M.tier === 3 ? CHIP_SPOT : F);
}

/* ---------- areas that spread: flood water, a burn scar, lava ----------
   Each is a set of patches, and every patch has the minute at which the water, the fire or the rock reached it. The picture taken at minute T shows the
   patches reached by then. That is what makes two passes worth more than one: the same place at two times, and the difference is how fast it moves. */
/* a river out of its bed: the dyke gives way in one place after another, and from each breach the water runs out over the low bank */
function floodScene(it, M) {
  const F = 6 * KM, B = sceneBase(it.seed, F, F), { r, R } = B, ry = F * R(.38, .62), river = [[-300, ry + R(-450, 450)], [F * .25, ry + R(-320, 320)], [F * .5, ry + R(-320, 320)], [F * .75, ry + R(-320, 320)], [F + 300, ry + R(-450, 450)]];
  const yAt = x => { for (let i = 0; i < river.length - 1; i++) if (x <= river[i + 1][0]) { const t = (x - river[i][0]) / (river[i + 1][0] - river[i][0]); return river[i][1] + (river[i + 1][1] - river[i][1]) * t; } return ry; };
  const side = r() < .5 ? 1 : -1, discs = [], nb = 4, order = [0, 1, 2, 3].sort(() => r() - .5);
  for (let k = 0; k < nb; k++) { const bx = F * (.14 + .72 * (k + R(.25, .75)) / nb), by = yAt(bx), reach = R(1300, 2100), start = [-60, 55, 150, 250][order[k]] + R(-15, 15), dur = R(150, 190), sd = order[k] === 3 && r() < .5 ? -side : side;
    for (let i = 0; i < 40; i++) { const u = Math.sqrt(r()), ang = R(-1.15, 1.15), d = u * reach; discs.push(mkBlob(r, bx + Math.sin(ang) * d * 1.15, by + sd * (Math.cos(ang) * d * .9 + 40), R(170, 330) * (1 - u * .4), start + u * dur + R(-8, 8))); }
    for (let i = 0; i < 14; i++) { const u = R(.75, 1.12), ang = R(-1.2, 1.2), d = u * reach; discs.push(mkBlob(r, bx + Math.sin(ang) * d * 1.15, by + sd * (Math.cos(ang) * d * .9 + 40), R(50, 110), start + Math.min(1, u) * dur + R(0, 25))); } }   // puddles ahead of the edge
  const lake = mkBlob(r, F * R(.15, .85), clamp(ry - side * R(1500, 2300), 400, F - 400), R(240, 380)); lake.n1 = 2; lake.p3 = 0;
  const hi = f => side * (f.y - yAt(f.x)) < -300, fields = someFields(B, 80), smooth = someFields(B, 14, hi).slice(0, 4).map(f => Object.assign(f, { v: 33, t: 18, w: f.w * 1.3, h: f.h * 1.3 }));   // very smooth fields answer almost as little as water, and they have straight sides
  const vx = F * R(.3, .7), vy = yAt(vx) + side * R(700, 1300), town = [[vx - 520, vy - 330], [vx + 480, vy - 400], [vx + 560, vy + 360], [vx - 470, vy + 410]], inLake = spreadOf([lake]);
  B.done(); B.area = 'flood'; B.inside = spreadOf(discs); B.front = T => frontOf(discs, T, F);
  B.alike = (x, y) => Math.abs(y - yAt(x)) < 120 || inLake(x, y, 1) || smooth.some(f => inRect(f, x, y));
  B.ground = (c, px, b, e) => { landFill(c, b); G.fields(c, fields, b); G.fields(c, smooth, b); G.town(c, town, px, vx - 600, vy - 500); G.road(c, vx, vy, vx + 300, vy - side * 4000, px); G.road(c, vx, vy, vx - 4000, vy + side * 900, px);
    drawSpread(c, [lake], 1, ink(15, 24)); drawSpread(c, discs, B.T[e], ink(10, 14)); G.water(c, river, 190); G.bridge(c, vx + 300, yAt(vx + 300) - 150, yAt(vx + 300) + 150, px); };
  return window4(B, M, () => B.front(B.T[0]));
}
/* a forest fire seen through its own smoke: the scar grows downwind from where it started */
function fireScene(it, M) {
  const F = 6 * KM, B = sceneBase(it.seed, F, F), { r, R } = B, w = R(0, TAU), wx = Math.cos(w), wy = Math.sin(w), ix = F / 2 - wx * F * R(.24, .32), iy = F / 2 - wy * F * R(.24, .32), L = F * R(.62, .74), discs = [];
  for (let i = 0; i < 80; i++) { const u = Math.pow(r(), .8), s = u * L, lat = R(-1, 1) * (190 + s * .3); discs.push(mkBlob(r, ix + wx * s - wy * lat, iy + wy * s + wx * lat, R(150, 290), -20 + u * 330 + Math.abs(lat) * .04 + R(-8, 8))); }
  for (let i = 0; i < 26; i++) { const u = R(.05, 1.05), s = u * L, lat = (r() < .5 ? -1 : 1) * (230 + s * .32) * R(.9, 1.25); discs.push(mkBlob(r, ix + wx * s - wy * lat, iy + wy * s + wx * lat, R(45, 110), -20 + Math.min(1, u) * 330 + R(10, 40))); }   // spot fires ahead of the edge
  const cuts = someFields(B, 16).map(f => Object.assign(f, { v: 56, t: 70, w: f.w * 1.5, h: f.h * 1.4 })), pasture = someFields(B, 14).map(f => Object.assign(f, { v: 86, t: 150 }));
  const lake = mkBlob(r, F / 2 + wy * F * R(.24, .34), F / 2 - wx * F * R(.24, .34), R(220, 360)), vx = clamp(ix + wx * L * 1.1, 600, F - 600), vy = clamp(iy + wy * L * 1.1, 600, F - 600), town = [[vx - 420, vy - 300], [vx + 400, vy - 340], [vx + 440, vy + 320], [vx - 380, vy + 340]], inLake = spreadOf([lake]);
  B.done(); B.area = 'burn'; B.inside = spreadOf(discs); B.front = T => frontOf(discs, T, F);
  B.alike = (x, y) => inLake(x, y, 1) || cuts.some(f => inRect(f, x, y));
  B.ground = (c, px, b, e) => { landFill(c, b, 126, 222); G.fields(c, pasture, b); G.fields(c, cuts, b); drawSpread(c, [lake], 1, ink(15, 24)); drawSpread(c, discs, B.T[e], ink(50, 64));
    G.road(c, vx, vy, vx - wy * 5000, vy + wx * 5000, px); G.road(c, vx, vy, vx + wy * 5000, vy - wx * 5000, px); G.town(c, town, px, vx - 500, vy - 400); };
  return window4(B, M, () => B.front(B.T[0]));
}
/* a volcano: old flows down its flanks, and one new one that is still moving, towards the town */
function volcanoScene(it, M) {
  const F = 6 * KM, B = sceneBase(it.seed, F, F), { r, R } = B, cx = F * R(.38, .5), cy = F * R(.42, .58), Rc = F * R(.32, .37), a0 = R(-.7, .7), discs = [], fields = someFields(B, 60, f => Math.hypot(f.x - cx, f.y - cy) > Rc * .95), gul = [];
  for (let i = 0; i < 46; i++) gul.push({ a: i / 46 * TAU + R(-.05, .05), r0: Rc * R(.08, .22), r1: Rc * R(.45, .9), w: R(.012, .03), v: r() < .5 ? 76 : 124 });   // ravines down the cone: each a thin wedge, a little darker or brighter than the slope
  const tongue = (ang, len, born, fat) => { let x = cx, y = cy, a = ang; const n = 26; for (let i = 0; i <= n; i++) { const u = i / n; a += R(-.15, .15); x += Math.cos(a) * len / n; y += Math.sin(a) * len / n; discs.push(mkBlob(r, x + R(-30, 30), y + R(-30, 30), (95 + 120 * Math.sin(Math.PI * Math.min(1, u * 1.1)) + R(0, 40)) * fat, born ? -55 + u * 330 + R(-5, 5) : -1e6)); } };
  const no = 2 + (r() * 2 | 0); for (let i = 0; i < no; i++) tongue(a0 + Math.PI * (.55 + i * .45) + R(-.2, .2), Rc * R(.7, 1.05), false, R(.75, 1.05));
  tongue(a0, Rc * 1.3, true, 1.15); const tx = cx + Math.cos(a0) * Rc * 1.56, ty = cy + Math.sin(a0) * Rc * 1.56, town = [[tx - 420, ty - 380], [tx + 420, ty - 420], [tx + 460, ty + 400], [tx - 400, ty + 420]];
  B.done(); B.area = 'lava'; B.inside = spreadOf(discs); B.front = T => frontOf(discs.filter(d => d.t > -1e5), T, F);
  B.ground = (c, px, b, e) => { landFill(c, b); G.fields(c, fields, b);
    { const g = c.createRadialGradient(cx, cy, 0, cx, cy, Rc); g.addColorStop(0, ink(112, 215)); g.addColorStop(.8, ink(100, 185)); g.addColorStop(1, 'rgba(92,150,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, Rc, 0, TAU); c.fill(); }
    { const g = c.createLinearGradient(cx - Rc, 0, cx + Rc, 0); g.addColorStop(0, 'rgba(92,150,0,0)'); g.addColorStop(.32, 'rgba(176,200,0,.5)'); g.addColorStop(.5, 'rgba(120,200,0,.15)'); g.addColorStop(.7, 'rgba(40,120,0,.55)'); g.addColorStop(1, 'rgba(92,150,0,0)'); c.save(); c.beginPath(); c.arc(cx, cy, Rc * .86, 0, TAU); c.clip(); c.fillStyle = g; c.fillRect(cx - Rc, cy - Rc, Rc * 2, Rc * 2); c.restore(); }   // the slope that faces the radar is bright and squeezed together, the far one is dim
    if (px < 40) for (const q of gul) { c.fillStyle = ink(q.v, 190); c.beginPath(); c.moveTo(cx + Math.cos(q.a) * q.r0, cy + Math.sin(q.a) * q.r0); c.lineTo(cx + Math.cos(q.a - q.w) * q.r1, cy + Math.sin(q.a - q.w) * q.r1); c.lineTo(cx + Math.cos(q.a + q.w) * q.r1, cy + Math.sin(q.a + q.w) * q.r1); c.closePath(); c.fill(); }
    G.town(c, town, px, tx - 500, ty - 500); G.road(c, tx, ty, tx + Math.cos(a0 + 1.4) * 5000, ty + Math.sin(a0 + 1.4) * 5000, px);
    drawSpread(c, discs, B.T[e], ink(186, 250)); dot(c, cx, cy, 150, ink(9, 0)); c.strokeStyle = ink(235, 0); c.lineWidth = Math.max(18, px); c.beginPath(); c.arc(cx, cy, 150, -1.2, 1.2); c.stroke(); };
  return window4(B, M, () => B.front(B.T[0]));
}
const SCENES = { vessel: seaScene, darkship: seaScene, spill: seaScene, cyclone: seaScene, port: portScene, airfield: airfieldScene, city: cityScene, town: cityScene, field: fieldScene, tel: telScene, convoy: convoyScene, emitter: emitterScene, flood: floodScene, fire: fireScene, volcano: volcanoScene };
const TYPE_NAME = { vessel: 'Vessel', darkship: 'Dark vessel', spill: 'Oil slick', cyclone: 'Hurricane', port: 'Port', airfield: 'Airfield', city: 'City', town: 'Town', field: 'Dispersal site', tel: 'Launcher', convoy: 'Convoy', emitter: 'Emitter', flood: 'Flood', fire: 'Wildfire', volcano: 'Volcano' };
const AREA_OF = { flood: 'flood', fire: 'burn', volcano: 'lava' }, PAIRS = { port: 1, field: 1, town: 1, flood: 1, fire: 1, volcano: 1 };   // which images are area maps, and which places are worth a second look

/* what the satellite and the grade do to the picture */
function pictureOf(it) {
  const st = CC.store || {}, sh = (CC.SHIPS || {})[st.ship] || { sw: 1, gain: 1, name: 'Satellite' }, mods = st.mods || [];
  const M = spec(it.mode, { wide: sh.sw * (mods.indexOf('antenna') >= 0 ? 1.25 : 1), clean: (1 + sh.gain * .35 + (mods.indexOf('amp') >= 0 ? .4 : 0)) * (it.grade === 'B' ? .45 : 1), blur: it.grade === 'B' ? 1.5 : 1 });
  M.sat = sh.name; return M;
}
/* Which things are there on which pass. Ships at a berth and vehicles in their positions come and go between looks; cranes and walls do not.
   A pair must have something to find, and it always has grain that only looks like change. */
function applyPasses(B, it) {
  const pres = (o, j) => hsh(o.seed, j * 7919 + 13) * H < o.dyn, j0 = it.j0 || 0, j1 = it.pair ? (it.j1 != null ? it.j1 : j0 + 1) : j0, dyn = B.objs.filter(o => o.dyn);
  for (const o of dyn) o.in = [pres(o, j0) ? 1 : 0, pres(o, j1) ? 1 : 0];
  if (!it.pair || B.area) return;
  if (!dyn.length) { B.pair = null; it.pair = null; return; }   // nothing in this window comes or goes: it is read as one picture
  for (let k = 0, n = dyn.filter(o => o.in[0] !== o.in[1]).length; n < 2 && k < dyn.length; k++) { const o = dyn[(k * 5 + (it.seed % 7)) % dyn.length]; if (o.in[0] === o.in[1]) { o.in[1] = o.in[1] ? 0 : 1; n++; } }
  const { r, R } = B, cell = B.modes[it.mode].cell, ng = 3 + (r() * 3 | 0);
  for (let i = 0; i < ng; i++) B.objs.push({ id: B.objs.length, cls: 'glint', x: R(B.w * .08, B.w * .92), y: R(B.h * .08, B.h * .92), hdg: 0, len: 20, seed: (r() * 1e9) | 0, in: i % 2 ? [1, 0] : [0, 1], rad: Math.max(9, cell * R(3, 6)) });
}
/* The squares an area is painted on. For each one: how much of it is covered (now, or newly since the first pass), and whether it holds something that only looks like it. */
const TILE_N = 16;
function tilesOf(B) {
  const N = TILE_N, tw = B.w / N, tr = new Uint8Array(N * N), grow = new Float32Array(N * N), al = B.alike || (() => false);
  const cov = (i, j, f) => { let n = 0; for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) if (f((i + (a + .5) / 5) * tw, (j + (b + .5) / 5) * tw)) n++; return n / 25; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const c0 = cov(i, j, (x, y) => B.inside(x, y, B.T[0])), c1 = B.pair ? cov(i, j, (x, y) => B.inside(x, y, B.T[1])) : c0, t = B.pair ? c1 - c0 : c0;
    grow[j * N + i] = t; tr[j * N + i] = t >= (B.pair ? .3 : .45) ? 1 : t >= (B.pair ? .1 : .15) ? 2 : (B.pair && c0 >= .5) || cov(i, j, al) >= .4 ? 3 : 0; }   // 1 covered · 2 on the edge, right either way · 3 a look-alike, or already there on the first pass
  for (let n = tr.reduce((a, t) => a + (t === 1 ? 1 : 0), 0); n < 3; n++) { let best = -1; for (let k = 0; k < tr.length; k++) if (tr[k] !== 1 && grow[k] > .02 && (best < 0 || grow[k] > grow[best])) best = k; if (best < 0) break; tr[best] = 1; }   // a short gap moves the edge by less than a square: the squares it moved most in still count
  return { N, tw, tr, km2: tw * tw / 1e6 };
}
function imageScene(it) {
  NOW = [it.T0 || 150, (it.T0 || 150) + (it.pair ? it.pair.gap : 0)];
  const M = pictureOf(it), B = SCENES[it.type](it, M), km = v => (v >= 1000 ? Math.round(v / 100) / 10 + ' km' : Math.round(v) + ' m');
  B.kind = 'image'; B.item = it; B.pair = it.pair || null; B.order = [it.mode]; B.modes = {}; B.modes[it.mode] = M; B.cov = () => [{ x0: 0, y0: 0, x1: B.w, y1: B.h }]; B.spotN = 0;
  if (!(AREA_OF[it.type] || (B.area && B.pair))) B.area = null;
  applyPasses(B, it);
  B.specText = M.name + ' · ' + (M.cell < 1 ? String(Math.round(M.cell * 100) / 100) : String(Math.round(M.cell * 10) / 10)) + ' m · ' + km(B.w) + ' across · ' + M.sat;
  return B;
}

/* the practice scene: one stretch of coast with a harbour, seen in all three modes */
const P_SIZE = 40 * KM, P_STRIP = { x0: 12.5 * KM, y0: 0, x1: 27.5 * KM, y1: P_SIZE }, SPOT_SIZE = 5 * KM, ANCHOR = { x: 17.4 * KM, y: 14.4 * KM, r: 3.2 * KM };
function practiceScene() {
  const B = sceneBase(8128, P_SIZE, P_SIZE), { r, R } = B, add = (cls, x, y, o) => B.add(cls, x * KM, y * KM, o);
  const pts = [[26, -1], [25.3, 3.5], [26.3, 7.5], [25.2, 11.5], [24.5, 14.8], [24.7, 17.0], 'h', [26.32, 17.6], [26.32, 18.2], [26.32, 20.6], [26.35, 21.6], [26.0, 22.3], [24.9, 22.5], 'n', [24.5, 24.5], [25.4, 27.2], [24.9, 30.4], [24.4, 34], [25.2, 37], [25.8, 41]];
  const coast = []; let rough = true;
  for (let i = 0; i < pts.length; i++) { const p = pts[i]; if (p === 'h') { rough = false; continue; } if (p === 'n') { rough = true; continue; } const q = coast.length ? coast[coast.length - 1] : null;
    if (q && rough) for (let k = 1; k < 7; k++) { const t = k / 7; coast.push([q[0] + (p[0] - q[0]) * t + R(-.16, .16), q[1] + (p[1] - q[1]) * t + R(-.1, .1)]); } coast.push([p[0], p[1]]); }
  const land = coast.map(p => [p[0] * KM, p[1] * KM]).concat([[P_SIZE + 2000, P_SIZE + 2000], [P_SIZE + 2000, -2000]]), fields = [], blocks = [], zone = { x: 8 * KM, y: 5 * KM, rx: 9 * KM, ry: 4.5 * KM };
  [['tanker', -1.5, -1.1], ['bulk', .1, -1.5], ['tanker', 1.5, -.7], ['container', -1.0, .5], ['tanker', .6, .4], ['bulk', -.1, 1.6]].forEach(a => add(a[0], 17.4 + a[1], 14.4 + a[2], { hdg: 250 + R(-4, 4), anchor: true, len: CLS[a[0]].len * R(.86, 1.1) }));   // waiting at anchor: they all swing the same way and have no wake
  add('container', 26.27, 18.75, { hdg: 180 }); add('container', 26.27, 19.85, { hdg: 0, len: 366 }); add('tanker', 25.6, 21.5, { hdg: 90 }); add('ferry', 25.55, 18.12, { hdg: 90 }); add('warship', 24.95, 17.86, { hdg: 100 });
  add('tug', 23.9, 19.6, { hdg: 70 }); add('tug', 24.5, 20.1, { hdg: 200 });
  [18.42, 18.62, 18.82, 19.62, 19.84, 20.06].forEach(y => add('crane', 26.34, y, { h: 70 }));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) add(r() < .5 ? 'tankfull' : 'tankempty', 25.3 + i * .26, 22.85 + j * .25, { rad: R(27, 38), h: 19 });
  add('container', 12.0, 24.5, { hdg: 62, move: 1, len: 300 }); add('ferry', 20.6, 19.7, { hdg: 272, move: 1 }); add('bulk', 7.5, 6.5, { hdg: 178, move: 1 });
  for (let i = 0; i < 6; i++) add('fishing', 15.2 + R(-1.3, 1.3), 27.6 + R(-1.2, 1.2), { hdg: R(0, 360) });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) add('turbine', 4.2 + i * .8, 28 + j * .8, { h: 100 });
  add('farm', 22.6, 9.4, { hdg: 8 }); add('farm', 23.0, 33.2, { hdg: -14 });
  const rw = { x0: 31.2 * KM, y0: 8.8 * KM, x1: 34.0 * KM, y1: 10.6 * KM }, apron = { pts: [[31.9 * KM, 9.82 * KM], [32.9 * KM, 10.46 * KM], [32.78 * KM, 10.66 * KM], [31.78 * KM, 10.02 * KM]], bx: 32.05 * KM, by: 10.36 * KM };
  for (let i = 0; i < 4; i++) add('airliner', 32.05 + i * .11, 10.02 + i * .071, { hdg: 302, len: R(40, 58) });
  for (let i = 0; i < 3; i++) add('lightac', 32.62 + i * .035, 10.42 + i * .022, { hdg: 302 + R(-20, 20) });
  for (let i = 0; i < 6; i++) { const t = i / 5, x = 14.5 + (23.2 - 14.5) * t, y = 21.8 + (19.7 - 21.8) * t; add('buoy', x - .035, y - .15, {}); add('buoy', x + .035, y + .15, {}); }
  [[24.1, 12.6], [23.7, 25.6], [24.5, 5.2]].forEach(p => add('rock', p[0], p[1], {}));
  [[14.4, 4.6], [15.9, 6.3], [13.6, 7.6]].forEach(p => add('wave', p[0], p[1], { rad: R(35, 60) }));
  for (let i = 0; i < 9; i++) { const a = R(0, TAU), d = Math.sqrt(r()); add('wave', 7 + Math.cos(a) * d * 6.5, 5 + Math.sin(a) * d * 3.4, { rad: R(35, 70) }); }
  for (let i = 0; i < 150; i++) fields.push({ x: R(27.5, 40) * KM, y: R(0, 40) * KM, w: R(180, 620), h: R(140, 480), a: R(-.5, .5), v: R(58, 128), t: R(60, 230) });
  for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) if (r() < .86) blocks.push({ x: (26.46 + j * .17) * KM, y: (18.27 + i * .255) * KM, w: 130, h: 200, v: R(170, 240) });
  const town = [[27.6, 16.2], [31.4, 15.6], [32.2, 19.5], [31.2, 24.0], [27.4, 23.6], [26.9, 20.6]].map(p => [p[0] * KM, p[1] * KM]), river = [[24.4, 29.25], [26.5, 29.1], [28.5, 29.6], [31, 29.2], [34, 30.2], [37, 29.8], [41, 30.4]].map(p => [p[0] * KM, p[1] * KM]);
  B.done();
  B.ground = (c, px, b) => { G.sea(c, b); G.rough(c, zone); G.land(c, land); G.fields(c, fields, b); G.water(c, river, 250); G.town(c, town, px, 26.5 * KM, 15 * KM);
    G.road(c, 31.5 * KM, 16 * KM, 32.4 * KM, 10.9 * KM, px); G.road(c, 27.4 * KM, 23.6 * KM, 27.4 * KM, 40 * KM, px); G.runway(c, rw, px, apron); G.yard(c, blocks, px);
    c.fillStyle = ink(66, 40); c.fillRect(25.15 * KM, 22.7 * KM, 1.1 * KM, .8 * KM);
    const q = (x0, y0, x1, y1, w) => G.quay(c, x0 * KM, y0 * KM, x1 * KM, y1 * KM, w, px); q(26.33, 18.15, 26.33, 20.65, 34); q(24.95, 17.1, 24.95, 17.8, 22); q(25.55, 17.32, 25.55, 18.05, 22); q(25.6, 22.4, 25.6, 21.58, 16); q(25.4, 21.58, 25.8, 21.58, 16);
    G.mole(c, 24.7 * KM, 17.0 * KM, 23.3 * KM, 18.7 * KM, px); G.mole(c, 24.9 * KM, 22.5 * KM, 23.4 * KM, 20.6 * KM, px); G.bridge(c, 27.4 * KM, 28.86 * KM, 29.56 * KM, px); };
  B.kind = 'practice'; B.order = ['scan', 'strip', 'spot']; B.modes = { scan: spec('scan'), strip: spec('strip'), spot: spec('spot') }; B.spotN = 2; B.salt = 0;
  B.cov = mode => mode === 'scan' ? [{ x0: 0, y0: 0, x1: P_SIZE, y1: P_SIZE }] : mode === 'strip' ? [P_STRIP] : S.spots;
  return B;
}

/* ---------- the session ---------- */
const freshModel = () => ({ 1: {}, 2: {}, 3: {}, c: {}, area: {} });   // what was called what at each sharpness, what was called a change, and how many squares of each area were painted
const S = { mode: 'scan', view: { cx: 0, cy: 0, span: 1, w: 300, h: 300 }, views: {}, spots: [], tasking: null, marks: {}, props: [], model: freshModel(), sel: null, done: false, reveal: false, labels: 0, queue: null, qi: 0, total: 0, after: null, result: null, ev: 'c', tiles: null, tprops: null, stroke: null };
const labSave = () => { const s = CC.store; const v = s.lab || (s.lab = {}); v.atlas = v.atlas || {}; v.model = v.model || freshModel(); v.model.c = v.model.c || {}; v.model.area = v.model.area || {}; v.images = v.images || 0; return v; };
const saveNow = () => { if (CC.saveStore) CC.saveStore(); };
const snd = (n, a) => { if (CC.snd) CC.snd(n, a); }, buzz = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };
let tickAt = 0; const tick = () => { const t = performance.now(); if (t - tickAt > 45) { tickAt = t; snd('lock'); buzz(5); } };
let cv, cx2, ov, oc, dpr = 1, last = null, idleT = 0;
const M = mode => SC.modes[mode || S.mode];
const LT = () => (SC.pair ? 'c' : M().tier);   // the kind of name this picture asks for: by sharpness, or, in a pair, what changed
const inBox = (o, b) => o.x >= b.x0 && o.x <= b.x1 && o.y >= b.y0 && o.y <= b.y1;
const shows = (o, mode) => !!SC.modes[mode] && kindShows(o, SC.modes[mode].tier) && SC.cov(mode).some(b => inBox(o, b)) && (SC.pair ? o.in[0] !== o.in[1] : !!o.in[0] && !(o.holds && o.holds.in[0]));   // in a pair only what differs can be marked; an earth wall counts as empty only when it is
const candidates = mode => SC.area ? [] : SC.objs.filter(o => shows(o, mode));
const anyShows = o => SC.order.some(m => shows(o, m));

/* the model: for each sharpness, what the player called each kind of appearance. Kept between runs. */
/* A finer name carries its coarser ones: what you call "tanker" in a Spot picture is a "large ship" in a Strip picture and a "vessel" in a Scan picture, so the model learns all three from the one label. */
const T2_FAM = { ship: 'vessel', craft: 'vessel', turbine: 'offshore', farm: 'offshore' };
const coarser = (label, from, to) => { if (label === 'none') return 'none'; const l2 = from === 3 ? (CLS[label] || {}).t2 : label; if (to === 2) return l2 || null; return T2_FAM[l2] || null; };
function teach(o, tier, label, n) { if (tier === 'c') { const a = LOOK.c(o), row = S.model.c[a] || (S.model.c[a] = {}); row[label] = Math.max(0, (row[label] || 0) + n); return; }
  for (let t = tier; t >= 1; t--) { if (t < tier && !kindShows(o, t)) continue; const l = t === tier ? label : coarser(label, tier, t); if (!l) continue; const a = LOOK[t](o), m = S.model[t], row = m[a] || (m[a] = {}); row[l] = Math.max(0, (row[l] || 0) + n); } }
function suggest(o, tier) {
  const a = LOOK[tier](o), m = S.model[tier], score = {}; let tot = 0;
  for (const b in m) { const w = sim(a, b); if (!w) continue; for (const l in m[b]) { const v = m[b][l] * w; if (v) { score[l] = (score[l] || 0) + v; tot += v; } } }
  let best = null; for (const l in score) if (!best || score[l] > score[best]) best = l;
  if (!best || tot < 5) return null; const conf = score[best] / (tot + 2); return conf >= .5 && best !== 'none' ? { label: best, conf, n: score[best] / 2.5 } : null;
}
/* areas: the model learns by the picture. It keeps how many pictures of a kind you have mapped, weighted by how well, and what share of your squares were something else.
   After one good picture it starts to paint by itself, look-alikes included if you painted those; after half a dozen it does it well. */
const areaMem = kind => { const a = S.model.area, m = a[kind] || (a[kind] = { ok: 0, bad: 0, n: 0 }); m.n = m.n || 0; return m; };
const AREA_START = .8, SURE_AREA = 6;
function proposeArea() {
  const A = SC.tiles, m = areaMem(SC.area); if (m.ok < AREA_START) return; const rec = clamp(.3 + .13 * m.ok, .3, .94), fr = m.bad / (m.n + 1.5), out = new Set();
  for (let k = 0; k < A.tr.length; k++) { if (S.tiles[k]) continue; const u = hsh(k + SC.salt, 77) * H, t = A.tr[k]; if ((t === 1 && u < rec) || (t === 2 && u < rec * .5) || (t === 3 && u < fr)) out.add(k); }
  if (out.size) S.tprops = out;
}
function propose() {
  const tier = LT(); S.props = []; S.tprops = null; if (S.done || S.tasking) return; if (SC.area) { proposeArea(); return; }
  for (const o of candidates(S.mode)) { const m = S.marks[o.id]; if (m && m.tier >= tier) continue; const s = suggest(o, tier); if (s) S.props.push({ o, label: s.label, conf: s.conf }); }
}
function setMark(o, label, by) {
  const tier = LT(), old = S.marks[o.id];
  learn(o, tier, label, old); if (by === 'you') S.labels++; tick();
  S.marks[o.id] = { tier, label, by, mode: S.mode }; propose(); hud(); overlay();
}
/* Every mark left in a picture is a lesson, whether you placed it or accepted it from the model: a confirmed suggestion is training data too, right or wrong. */
function learn(o, tier, label, old) { const had = old && old.tier === tier; if (had) teach(o, tier, old.label, -1); teach(o, tier, label, 1); if (S.queue && !had) { const sv = labSave(); sv.labels = (sv.labels || 0) + 1; } }
function clearMark(o) { const old = S.marks[o.id]; if (old) { teach(o, old.tier, old.label, -1); if (S.queue) { const sv = labSave(); sv.labels = Math.max(0, (sv.labels || 0) - 1); } } delete S.marks[o.id]; propose(); hud(); overlay(); }

/* ---------- the view ---------- */
const whole = () => ({ x0: 0, y0: 0, x1: SC.w, y1: SC.h });
function bounds() { if (S.tasking) return whole(); const b = SC.cov(S.mode); if (!b.length) return whole(); return { x0: Math.min(...b.map(q => q.x0)), y0: Math.min(...b.map(q => q.y0)), x1: Math.max(...b.map(q => q.x1)), y1: Math.max(...b.map(q => q.y1)) }; }
const picMode = () => S.tasking ? 'scan' : S.mode;
function fit(b) { const v = S.view, w = b.x1 - b.x0, h = b.y1 - b.y0; v.cx = (b.x0 + b.x1) / 2; v.cy = (b.y0 + b.y1) / 2; v.span = Math.max(w, h * v.w / v.h) * 1.04; }
function clampView() {
  const v = S.view, b = bounds(), maxSpan = Math.max(b.x1 - b.x0, (b.y1 - b.y0) * v.w / v.h) * 1.08;
  v.span = clamp(v.span, Math.min(M(picMode()).minSpan, maxSpan), maxSpan); const sy = v.span * v.h / v.w;
  v.cx = v.span >= b.x1 - b.x0 ? (b.x0 + b.x1) / 2 : clamp(v.cx, b.x0 + v.span / 2, b.x1 - v.span / 2); v.cy = sy >= b.y1 - b.y0 ? (b.y0 + b.y1) / 2 : clamp(v.cy, b.y0 + sy / 2, b.y1 - sy / 2);
}
const toScreen = (x, y) => { const v = S.view, k = v.w / v.span; return [(x - (v.cx - v.span / 2)) * k, (y - (v.cy - v.span * v.h / v.w / 2)) * k]; };
const toWorld = (sx, sy) => { const v = S.view, k = v.span / v.w; return [v.cx - v.span / 2 + sx * k, v.cy - v.span * v.h / v.w / 2 + sy * k]; };
function render(draft) {
  if (!cv || !SC) return; clampView(); const v = S.view, mode = picMode();
  last = !SC.pair ? paint(v, M(mode), draft, 0) : S.ev === 'c' ? paintPair(v, M(mode), draft) : paint(v, M(mode), draft, S.ev === 'b' ? S.bk : S.ev); last.mode = mode;
  cx2.setTransform(1, 0, 0, 1, 0, 0); cx2.fillStyle = '#05080b'; cx2.fillRect(0, 0, cv.width, cv.height);
  const k = v.w / v.span * dpr, a = toScreen(last.x0, last.y0);
  cx2.imageSmoothingEnabled = true; cx2.imageSmoothingQuality = 'high'; cx2.drawImage(off, 0, 0, last.ow, last.oh, a[0] * dpr, a[1] * dpr, last.ow * last.px * k, last.oh * last.px * k);
  { const boxes = S.tasking ? [whole()] : SC.cov(mode); cx2.save(); cx2.beginPath(); cx2.rect(0, 0, cv.width, cv.height); for (const b of boxes) { const p = toScreen(b.x0, b.y0), q = toScreen(b.x1, b.y1); cx2.rect(p[0] * dpr, p[1] * dpr, (q[0] - p[0]) * dpr, (q[1] - p[1]) * dpr); } cx2.clip('evenodd'); cx2.fillStyle = '#05080b'; cx2.fillRect(0, 0, cv.width, cv.height); cx2.restore(); }   // what was not imaged is not there to look at
  overlay();
}
function schedule() { render(true); clearTimeout(idleT); idleT = setTimeout(() => render(false), 170); }

/* marks, suggestions, the scale bar: everything drawn over the picture */
function niceLen(m) { const p = Math.pow(10, Math.floor(Math.log10(m))), f = m / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; }
function overlay() {
  if (!ov || !SC) return; const v = S.view, k = v.w / v.span; oc.setTransform(dpr, 0, 0, dpr, 0, 0); oc.clearRect(0, 0, v.w, v.h); oc.font = '600 10px "IBM Plex Mono",ui-monospace,Menlo,monospace'; oc.textBaseline = 'middle';
  const mode = picMode(), tier = SC.pair ? 'c' : M(mode).tier;
  const onScr = o => { const p = toScreen(o.x, o.y), r = o.rad * k + 12; return p[0] > -r && p[0] < v.w + r && p[1] > -r && p[1] < v.h + r; };
  const box = (o, col, dash, w) => { const p = toScreen(o.x, o.y), r = Math.max(11, o.rad * k + 5); oc.strokeStyle = col; oc.lineWidth = w || 1.5; oc.setLineDash(dash || []); oc.strokeRect(p[0] - r, p[1] - r, r * 2, r * 2); oc.setLineDash([]); return [p[0], p[1], r]; };
  const tags = [];
  const tag = (x, y, text, col) => { const w = oc.measureText(text).width + 8; x = clamp(x, 2, v.w - w - 2); y = clamp(y, 9, v.h - 9); for (let i = 0; i < 5 && tags.some(r => x < r[0] + r[2] + 2 && x + w + 2 > r[0] && Math.abs(y - r[1]) < 17); i++) y = y - 17 < 9 ? y + 34 : y - 17; tags.push([x, y, w]); oc.fillStyle = 'rgba(3,7,10,.82)'; oc.fillRect(x, y - 8, w, 16); oc.fillStyle = col; oc.fillText(text, x + 4, y + .5); };
  if (SC.kind === 'practice' && mode === 'scan' && !S.done) {   // where the sharper pictures are
    const outline = (b, text, col) => { const p = toScreen(b.x0, b.y0), q = toScreen(b.x1, b.y1); oc.strokeStyle = col; oc.lineWidth = 1; oc.setLineDash([5, 5]); oc.strokeRect(p[0], p[1], q[0] - p[0], q[1] - p[1]); oc.setLineDash([]); oc.fillStyle = col; oc.fillText(text, clamp(p[0] + 5, 4, v.w - 60), clamp(p[1] + 10, 10, v.h - 10)); };
    if (!S.tasking) outline(P_STRIP, 'STRIP', 'rgba(255,181,46,.75)'); S.spots.forEach((b, i) => outline(b, 'SPOT ' + (i + 1), 'rgba(199,155,255,.9)'));
  }
  if (SC.area) tilesOverlay(v, k); else
  if (S.tasking) { const b = S.tasking, p = toScreen(b.x - SPOT_SIZE / 2, b.y - SPOT_SIZE / 2), q = toScreen(b.x + SPOT_SIZE / 2, b.y + SPOT_SIZE / 2); oc.fillStyle = 'rgba(199,155,255,.14)'; oc.fillRect(p[0], p[1], q[0] - p[0], q[1] - p[1]); oc.strokeStyle = '#c79bff'; oc.lineWidth = 2; oc.strokeRect(p[0], p[1], q[0] - p[0], q[1] - p[1]); tag(p[0], p[1] - 11, '5 × 5 km', '#c79bff'); }
  else if (S.reveal) {   // after the report: what everything was
    for (const o of SC.objs) { if (!onScr(o) || !anyShows(o)) continue; const m = S.marks[o.id], none = CLS[o.cls].none, ok = m && m.label === truth(o, m.tier); const col = m ? (ok ? '#4dffb5' : '#ff3d6a') : none ? 'rgba(147,168,176,.55)' : '#eef4f6'; const b = box(o, col, m ? [] : [3, 3], m ? 2 : 1); if (S.sel === o || b[2] > 26) tag(b[0] - b[2], b[1] - b[2] - 10, CLS[o.cls].name, col); }
  } else {
    for (const o of candidates(mode)) { const m = S.marks[o.id]; if (!m || !onScr(o)) continue; const col = colOf(m.label), b = box(o, col, m.tier < tier ? [2, 3] : [], m.by === 'model' ? 1.2 : 1.8); if (b[2] > 22 || S.sel === o) tag(b[0] - b[2], b[1] - b[2] - 10, LAB[m.label] + (m.by === 'model' ? ' · model' : ''), col); }
    for (const pr of S.props) { if (!onScr(pr.o)) continue; const b = box(pr.o, '#ffe08a', [4, 3], 1.4); tag(b[0] - b[2], b[1] + b[2] + 10, LAB[pr.label] + '? ' + Math.round(pr.conf * 100) + '%', '#ffe08a'); }
  }
  if (S.sel && !S.reveal) { const p = toScreen(S.sel.x, S.sel.y), r = Math.max(15, S.sel.rad * k + 9); oc.strokeStyle = '#fff'; oc.lineWidth = 2; oc.strokeRect(p[0] - r, p[1] - r, r * 2, r * 2); }
  { const m = niceLen(v.span * .3), w = m * k, x = 12, y = v.h - 16; oc.fillStyle = 'rgba(3,7,10,.7)'; oc.fillRect(x - 6, y - 15, w + 12, 26); oc.strokeStyle = '#eef4f6'; oc.lineWidth = 2; oc.beginPath(); oc.moveTo(x, y - 4); oc.lineTo(x, y + 3); oc.lineTo(x + w, y + 3); oc.lineTo(x + w, y - 4); oc.stroke(); oc.fillStyle = '#eef4f6'; oc.fillText(m >= 1000 ? m / 1000 + ' km' : m + ' m', x + 4, y - 7); }
  { const x = v.w - 92, y = v.h - 16; oc.fillStyle = 'rgba(3,7,10,.7)'; oc.fillRect(x - 6, y - 10, 92, 20); oc.fillStyle = '#93a8b0'; oc.fillText('RADAR', x, y); oc.strokeStyle = '#93a8b0'; oc.lineWidth = 1.5; oc.beginPath(); oc.moveTo(x + 42, y); oc.lineTo(x + 76, y); oc.moveTo(x + 70, y - 4); oc.lineTo(x + 76, y); oc.lineTo(x + 70, y + 4); oc.stroke(); }
}

/* the squares of an area picture: painted, suggested, and, after sending, what was right */
function tilesOverlay(v, k) {
  const A = SC.tiles, N = A.N, s = A.tw * k, o = toScreen(0, 0), col = AREA[SC.area].col;
  oc.lineWidth = 1; oc.strokeStyle = 'rgba(238,244,246,.1)'; oc.beginPath(); for (let i = 0; i <= N; i++) { oc.moveTo(o[0] + i * s, o[1]); oc.lineTo(o[0] + i * s, o[1] + N * s); oc.moveTo(o[0], o[1] + i * s); oc.lineTo(o[0] + N * s, o[1] + i * s); } oc.stroke();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * N + i, x = o[0] + i * s, y = o[1] + j * s, p = S.tiles[q], t = A.tr[q];
    if (S.reveal) { if (p) { const ok = t === 1 || t === 2; oc.fillStyle = ok ? 'rgba(77,255,181,.2)' : 'rgba(255,61,106,.3)'; oc.fillRect(x + 1, y + 1, s - 2, s - 2); oc.strokeStyle = ok ? '#4dffb5' : '#ff3d6a'; oc.lineWidth = 1.6; oc.strokeRect(x + 1.5, y + 1.5, s - 3, s - 3); }
      else if (t === 1) { oc.strokeStyle = '#eef4f6'; oc.lineWidth = 1.5; oc.setLineDash([4, 3]); oc.strokeRect(x + 2.5, y + 2.5, s - 5, s - 5); oc.setLineDash([]); } continue; }
    if (p) { oc.globalAlpha = .26; oc.fillStyle = col; oc.fillRect(x + 1, y + 1, s - 2, s - 2); oc.globalAlpha = 1; oc.strokeStyle = col; oc.lineWidth = p === 2 ? 1 : 1.7; oc.strokeRect(x + 1.5, y + 1.5, s - 3, s - 3); }
    else if (S.tprops && S.tprops.has(q)) { oc.strokeStyle = '#ffe08a'; oc.lineWidth = 1.4; oc.setLineDash([4, 3]); oc.strokeRect(x + 2.5, y + 2.5, s - 5, s - 5); oc.setLineDash([]); } }
}
const tileAt = (sx, sy) => { const A = SC.tiles, w = toWorld(sx, sy), i = Math.floor(w[0] / A.tw), j = Math.floor(w[1] / A.tw); return i >= 0 && j >= 0 && i < A.N && j < A.N ? j * A.N + i : -1; };
function strokeTo(p) {   // painting: every square the finger crosses, not only where the events happened to land
  const st = S.stroke, a = st.last, d = Math.hypot(p[0] - a[0], p[1] - a[1]), n = Math.max(1, Math.ceil(d / 7)); let any = false;
  for (let i = 1; i <= n; i++) { const k = tileAt(a[0] + (p[0] - a[0]) * i / n, a[1] + (p[1] - a[1]) * i / n); if (k >= 0 && (S.tiles[k] ? 1 : 0) !== st.val) { S.tiles[k] = st.val; any = true; } }
  st.last = p; if (any) { if (S.tprops) S.tprops = null; tick(); overlay(); areaLine(); }
}
const km2 = v => (v >= 10 ? String(Math.round(v)) : v >= 1 ? v.toFixed(1) : v.toFixed(2)) + ' km²';
function areaLine() { if (!SC.area || S.done) return; let n = 0; for (let k = 0; k < S.tiles.length; k++) if (S.tiles[k]) n++; const A = AREA[SC.area];
  $('labModel').textContent = S.tprops ? 'Your model suggests ' + S.tprops.size + (S.tprops.size === 1 ? ' square.' : ' squares.') + ' Accept them, or paint yourself.' : n ? 'Painted ' + km2(n * SC.tiles.km2) + '. Drag to paint. Start on a painted square to rub out.' : (SC.pair ? A.two : A.one) + ': drag across it.'; $('labAccept').hidden = !S.tprops; }

/* ---------- what the player does ---------- */
function hit(sx, sy) { if (SC.area) return null; const v = S.view, k = v.w / v.span, w = toWorld(sx, sy); let best = null, bd = 1e9; const list = S.reveal ? SC.objs.filter(anyShows) : candidates(picMode()); for (const o of list) { const d = Math.hypot(o.x - w[0], o.y - w[1]), reach = Math.max(o.rad, 24 / k); if (d < reach && d < bd) { bd = d; best = o; } } return best; }
function tap(sx, sy) {
  if (S.tasking) { const w = toWorld(sx, sy); S.tasking.x = clamp(w[0], SPOT_SIZE / 2, SC.w - SPOT_SIZE / 2); S.tasking.y = clamp(w[1], SPOT_SIZE / 2, SC.h - SPOT_SIZE / 2); overlay(); return; }
  if (SC.area) return;
  const o = hit(sx, sy); S.sel = o; overlay();
  if (!o) { closeSheet(); if (!S.done) say(SC.pair ? 'Nothing changed there.' : 'No echo to mark there.'); return; }
  if (S.reveal) openTruth(o); else if (!S.done) openChooser(o);
}
function say(text) { const el = $('labSay'); el.textContent = text; el.className = 'on'; clearTimeout(say.t); say.t = setTimeout(() => { el.className = ''; }, 1700); }
function measured(o, mode) { const c = Math.round(M(mode).cell * 10) / 10, L = o.cls === 'farm' ? 460 : CLS[o.cls].t2 === 'tank' ? o.rad * 2 : o.cls === 'turbine' || o.cls === 'crane' ? 0 : o.cls === 'wave' ? o.rad * 2 : o.len; if (!L) return ''; if (L < c * 1.5) return 'Smaller than one cell of this picture (' + c + ' m).'; const q = c >= 10 ? Math.round(L / c) * c : c >= 2 ? Math.round(L / 5) * 5 : Math.round(L); return 'About ' + q + ' m across its longest side.'; }
function closeSheet() { $('labPick').hidden = true; }
function openChooser(o) {
  const mode = S.mode, tier = LT(), m = S.marks[o.id], pr = S.props.find(p => p.o === o), el = $('labPick'), list = $('labPickList'); list.textContent = '';
  $('labPickTitle').textContent = pr ? 'Your model says: ' + LAB[pr.label] + ' (' + Math.round(pr.conf * 100) + '%)' : m ? 'Marked: ' + LAB[m.label] + (m.tier < tier ? '. This picture can say more.' : '') : 'What is it?';
  $('labPickNote').textContent = SC.pair ? (S.ev === 'c' ? 'Red: brighter than before. Cyan: darker.' : 'Compare with the other pass.') : measured(o, mode);
  for (const grp of TIERS[tier]) { if (grp[2] && SC.groups && SC.groups.indexOf(grp[2]) < 0) continue; const row = document.createElement('div'); row.className = 'lrow'; if (grp[0]) { const h = document.createElement('i'); h.textContent = grp[0]; row.appendChild(h); }
    for (const l of grp[1]) { const b = document.createElement('button'); b.textContent = LAB[l]; b.style.setProperty('--c', colOf(l)); if ((pr && pr.label === l) || (m && m.label === l && m.tier === tier)) b.className = 'on'; b.addEventListener('click', () => { setMark(o, l, pr && pr.label === l ? 'model' : 'you'); S.sel = null; closeSheet(); overlay(); }); row.appendChild(b); } list.appendChild(row); }
  $('labPickClear').hidden = !m; $('labPickClear').onclick = () => { clearMark(o); S.sel = null; closeSheet(); };
  $('labPickBack').onclick = () => { S.sel = null; closeSheet(); overlay(); }; el.hidden = false;
}
function openTruth(o) {
  const m = S.marks[o.id], el = $('labPick'), list = $('labPickList'); list.textContent = ''; const ok = m && m.label === truth(o, m.tier);
  $('labPickTitle').textContent = CLS[o.cls].name + (SC.pair && !CLS[o.cls].none ? (o.in[1] ? ': arrived' : ': left') : ''); $('labPickNote').textContent = (m ? 'You said: ' + LAB[m.label] + (m.by === 'model' ? ' (accepted from your model)' : '') + (ok ? '. Right.' : '. Not right.') : CLS[o.cls].none ? 'You left it alone. Right.' : 'Not marked.');
  const p = document.createElement('p'); p.className = 'ltell'; p.textContent = CLS[o.cls].tell; list.appendChild(p);
  $('labPickClear').hidden = true; $('labPickBack').onclick = () => { S.sel = null; closeSheet(); overlay(); }; el.hidden = false;
}
/* a pair can be looked at four ways. Blink shows the two passes in turn: whatever jumps has changed. */
function setView(v) { if (!SC || !SC.pair) return; clearInterval(S.blinkT); S.blinkT = 0; S.ev = v === 'c' || v === 'b' ? v : +v; snd('lock');
  if (v === 'b') { S.bk = 1; S.blinkT = setInterval(() => { if ($('lab').hidden || !SC || !SC.pair || S.ev !== 'b') { clearInterval(S.blinkT); S.blinkT = 0; return; } S.bk = S.bk ? 0 : 1; const el = $('labViews').querySelector('[data-v="b"] small'); if (el) el.textContent = S.bk ? 'after' : 'before'; render(false); }, 620); }
  hud(); render(false); }
function setMode(mode) {
  if (!SC.modes[mode]) return;
  if (mode === 'spot' && SC.kind === 'practice' && !S.spots.length) { if (S.done) say('No Spot scene was collected.'); else startTasking(); return; }
  if (S.tasking) S.tasking = null; S.views[S.mode] = Object.assign({}, S.view); S.mode = mode; S.sel = null; closeSheet();
  if (S.views[mode]) Object.assign(S.view, S.views[mode], { w: S.view.w, h: S.view.h }); else fit(bounds());
  propose(); hud(); render(false);
}
function startTasking() { if (SC.kind !== 'practice' || S.spots.length >= SC.spotN || S.done) return; S.views[S.mode] = Object.assign({}, S.view); closeSheet(); S.sel = null; S.tasking = { x: clamp(S.view.cx, SPOT_SIZE / 2, SC.w - SPOT_SIZE / 2), y: clamp(S.view.cy, SPOT_SIZE / 2, SC.h - SPOT_SIZE / 2) }; fit(whole()); S.props = []; hud(); render(false); }   // placing is done on the whole Scan picture, so the box can go anywhere
function collect() { const b = S.tasking; if (!b) return; S.spots.push({ x0: b.x - SPOT_SIZE / 2, y0: b.y - SPOT_SIZE / 2, x1: b.x + SPOT_SIZE / 2, y1: b.y + SPOT_SIZE / 2 }); S.tasking = null; S.mode = 'spot'; delete S.views.spot; fit(S.spots[S.spots.length - 1]); propose(); hud(); render(false); }
function acceptAll() { if (SC.area) { const n = S.tprops ? S.tprops.size : 0; if (S.tprops) for (const k of S.tprops) S.tiles[k] = 2; S.tprops = null; snd('B'); hud(); overlay(); say(n + (n === 1 ? ' square' : ' squares') + ' accepted from your model.'); return; }
  const list = S.props.slice(), tier = LT(); for (const pr of list) { learn(pr.o, tier, pr.label, S.marks[pr.o.id]); S.marks[pr.o.id] = { tier, label: pr.label, by: 'model', mode: S.mode }; } snd('B'); propose(); hud(); overlay(); say(list.length + ' accepted from your model.'); }

/* ---------- the bars round the picture ---------- */
const money = v => CC.money ? CC.money(v) : '€' + Math.round(v * 10) / 10 + 'k';
/* ---------- what an analysis pays ----------
   pay = what the image was billed × how much the picture can say × how right the analysis is.
   The bill already holds the type, the mode and the grade. How much a picture can say depends on its sharpness: a Scan image can only say that something
   is there, a Strip image what class it is, a Spot image which type. An area picture says how far something reaches. Two passes of one place say what
   changed, and that is worth half as much again; more still the sooner the second look came, because it dates the change more closely. */
const REV = gap => clamp(1.5 - .5 * gap / 95, .75, 1.5);
const isArea = it => !!AREA_OF[it.type] || (it.type === 'town' && !!it.pair);
function depthOf(it) { const t = BASE[it.mode].tier; if (it.pair) return { f: Math.round(1.5 * REV(it.pair.gap) * 100) / 100, word: 'change' }; if (isArea(it)) return { f: 1, word: 'extent' }; return t === 1 ? { f: .5, word: 'detect' } : t === 2 ? { f: .75, word: 'classify' } : { f: 1, word: 'identify' }; }
const worth = it => Math.round(it.eur * depthOf(it).f * 10) / 10;
const FIND = .5;   // the first time a kind goes into the atlas: a one-off, in thousands
const gapWord = g => (g >= 120 ? Math.round(g / 6) / 10 + ' h' : Math.round(g) + ' min');
const keyOf = it => it.type + '|' + it.mode + (it.pair ? '|2' : '');
function hud() {
  const img = SC.kind === 'image', it = SC.item, pair = !!SC.pair, area = SC.area; $('labTabs').hidden = img; $('labSpec').hidden = !img; $('labViews').hidden = !pair;
  if (img) { const d = depthOf(it);
    $('labWho').textContent = 'Image ' + (S.qi + 1) + '/' + S.queue.length + ' · ' + (pair ? 'two passes' : 'grade ' + it.grade) + ' · ' + money(it.eur);
    $('labAsk').textContent = TYPE_NAME[it.type] + (it.n > 1 ? ' sweep' : '') + (pair ? ', ' + gapWord(it.pair.gap) + ' apart: ' : ': ') + (area ? (pair ? AREA[area].two : AREA[area].one).toLowerCase() : pair ? 'mark what changed' : 'mark what is in it');
    $('labSpec').textContent = SC.specText + ' · ' + d.word + ' ×' + d.f + (pair ? (it.pair.by === 'sister' ? ' · second look by a sister satellite' : ' · your own second pass') : '');
    if (pair) for (const b of $('labViews').children) { const v = b.dataset.v; b.classList.toggle('on', String(S.ev) === v); if (v === '1') b.lastElementChild.textContent = '+ ' + gapWord(it.pair.gap); if (v === 'b') b.lastElementChild.textContent = S.ev === 'b' ? (S.bk ? 'after' : 'before') : 'flick'; } }
  else { $('labWho').textContent = 'Practice · port authority asks'; $('labAsk').textContent = 'How many tankers are waiting at anchor?'; for (const b of $('labTabs').children) { const m = b.dataset.m; b.classList.toggle('on', (S.tasking ? 'spot' : S.mode) === m); if (m === 'spot') b.lastElementChild.textContent = S.spots.length ? '0.5 m · 5 × 5 km · ' + S.spots.length + ' of ' + SC.spotN : SC.spotN + ' scenes to place'; } }
  const n = Object.keys(S.marks).length; $('labAtlas').textContent = 'Atlas ' + Object.keys(labSave().atlas).length + ' / ' + ATLAS.length;
  const lineEl = $('labModel'), task = $('labTaskBar'); task.hidden = !S.tasking; $('labBar').hidden = !!S.tasking;
  $('labAccept').hidden = !(S.props.length || S.tprops) || S.done; $('labMore').hidden = !(SC.kind === 'practice' && S.mode === 'spot' && S.spots.length < SC.spotN && !S.done);
  lineEl.textContent = S.done ? (S.reveal ? (area ? 'Green: right. Red: nothing there. Dashed: missed.' : 'Tap anything to see what it was and how to tell.') : 'Sent.') : S.props.length ? 'Your model suggests ' + S.props.length + (S.props.length > 1 ? ' marks.' : ' mark.') + ' Tap one to check it.' : pair && !n ? 'Tap what shows red or cyan and say what happened.' : !n ? 'Tap anything bright and say what it is.' : n + ' marked. ' + (S.labels < 2 && !img ? 'Your model starts helping at two labels of a kind.' : pair ? 'Flick between Before and After to be sure.' : M().tier < 3 ? 'A sharper picture could name them more exactly.' : 'Your model has nothing to add here.');
  if (area) areaLine();
  $('labReport').textContent = S.done ? (img ? 'Result' : 'Report') : img ? 'Send' : 'File report'; $('labKeyBtn').hidden = S.done;
}

/* ---------- the reckoning ---------- */
const TRUE_LOOKS = { 1: {}, 2: {}, 3: {}, c: { 'new>arrived': 1, 'gone>left': 1 } }; for (const t of [1, 2, 3]) for (const k in CLS) { const o = { cls: k }; if (kindShows(o, t)) TRUE_LOOKS[t][LOOK[t](o) + '>' + truth(o, t)] = 1; }
function assess() {
  const R = { id: 0, cls: 0, det: 0, ok: 0, wrong: 0, alarm: 0, rej: 0, missed: 0, pts: 0, max: 0, n: 0, mOk: 0, mBad: 0, taught: [], fresh: 0 }, atlas = labSave().atlas;
  for (const o of SC.objs) {
    const tiers = SC.order.filter(m => shows(o, m)).map(m => SC.modes[m].tier); if (!tiers.length) continue; const top = Math.max(...tiers), m = S.marks[o.id], none = CLS[o.cls].none;
    if (!none) { R.max += top; R.n++; }
    if (!m) { if (!none) R.missed++; continue; }
    const ok = m.label === truth(o, m.tier); if (m.by === 'model') { if (ok) R.mOk++; else R.mBad++; }
    if (none) { if (m.label === 'none') { R.rej++; R.pts++; } else { R.alarm++; R.pts--; } continue; }
    if (!ok) { R.wrong++; R.pts--; continue; }
    R.ok++; R.pts += m.tier; if (m.tier === 3) { R.id++; if (!atlas[o.cls]) { atlas[o.cls] = 1; R.fresh++; } } else if (m.tier === 2) R.cls++; else R.det++;
  }
  /* what the model has been taught that is never so at that sharpness */
  for (const t of [3, 2, 1]) for (const a in S.model[t]) for (const l in S.model[t][a]) { const n = S.model[t][a][l]; if (n < 2 || l === 'none') continue; if (!TRUE_LOOKS[t][a + '>' + l]) R.taught.push({ n, label: l, look: a, tier: t }); }
  R.q = R.n ? clamp((R.ok - .5 * (R.wrong + R.alarm)) / R.n, 0, 1) : 0;
  return R;
}
const lookWord = t => t.look === 'dot' ? 'single bright dots' : t.look === 'small' ? 'small bright flecks' : t.look === 'big' ? 'large bright blobs' : t.look === 'point' ? 'single hard points' : t.look === 'new' ? 'things that appeared' : t.look === 'gone' ? 'things that went' : t.look === 'fleck' ? 'flecks of speckle' : t.look === 'wall' ? 'empty earth walls' : t.look === 'block' ? 'buildings' : (LAB[t.look] || (CLS[t.look] && CLS[t.look].name) || 'that shape').toLowerCase() + 's';
/* an image of the run: things named, changes called, or squares painted */
function assessImage() {
  const sv = labSave(), atlas = sv.atlas, R = { ok: 0, wrong: 0, alarm: 0, rej: 0, missed: 0, n: 0, mOk: 0, mBad: 0, taught: [], fresh: [], arr: 0, lef: 0 };
  if (SC.area) { const A = SC.tiles; R.area = SC.area; R.hit = R.fals = R.alike = R.edge = R.painted = 0; R.km2 = A.km2;
    for (let k = 0; k < A.tr.length; k++) { const t = A.tr[k], p = S.tiles[k]; if (t === 1) R.n++; if (!p) continue; R.painted++; if (t === 1) { R.hit++; if (p === 2) R.mOk++; } else if (t === 2) R.edge++; else { R.fals++; if (t === 3) R.alike++; if (p === 2) R.mBad++; } }
    R.q = R.n ? clamp((R.hit - .5 * R.fals) / R.n, 0, 1) : 0; if (R.q >= .5 && !atlas[R.area]) { atlas[R.area] = 1; R.fresh.push(R.area); }
    return R; }
  const tier = LT();
  for (const o of candidates(S.mode)) { const m = S.marks[o.id], none = CLS[o.cls].none, tr = truth(o, tier); if (!none) { R.n++; if (tr === 'arrived') R.arr++; else if (tr === 'left') R.lef++; }
    if (!m) { if (!none) R.missed++; continue; } const ok = m.label === tr; if (m.by === 'model') { if (ok) R.mOk++; else R.mBad++; }
    if (none) { if (m.label === 'none') R.rej++; else R.alarm++; continue; } if (!ok) { R.wrong++; continue; }
    R.ok++; if (tier === 3 && !atlas[o.cls]) { atlas[o.cls] = 1; R.fresh.push(o.cls); } }
  for (const t of ['c', 3, 2, 1]) for (const a in S.model[t]) for (const l in S.model[t][a]) { const n = S.model[t][a][l]; if (n < 2 || l === 'none') continue; if (!TRUE_LOOKS[t][a + '>' + l]) R.taught.push({ n, label: l, look: a, tier: t }); }
  R.q = R.n ? clamp((R.ok - .5 * (R.wrong + R.alarm)) / R.n, 0, 1) : 0;
  return R;
}
function modelLine(R) {
  const mt = R.mOk + R.mBad, unit = R.area ? ['square', 'squares'] : ['mark', 'marks']; let s = mt ? 'Your model placed ' + mt + ' ' + unit[mt === 1 ? 0 : 1] + ': ' + R.mOk + ' right, ' + R.mBad + ' wrong.' : 'Your model placed none of the ' + unit[1] + '.';
  if (R.area) { const m = areaMem(R.area), share = m.n ? m.bad / m.n : 0; if (share > .12) s += ' Of the squares you have painted as ' + AREA[R.area].name.toLowerCase() + ', about one in ' + Math.max(2, Math.round(1 / share)) + ' was something else. It paints those too.'; return s; }
  if (R.taught.length) { const t = R.taught[0]; s += ' You have taught it that ' + lookWord(t) + ' are "' + LAB[t.label] + '" (' + t.n + ' labels). It repeats that wherever it looks, until you label a few of them correctly.'; }
  else if (R.mBad) s += ' Where it was wrong it had only seen things that look alike at that sharpness, and no counter-examples.';
  return s;
}
function countUp(el, v, run) { clearInterval(el._t); if (!run || window.__CC_TEST || !(v > 0)) { el.textContent = '+ ' + money(v); return; } let i = 0; const n = 14; el.textContent = '+ ' + money(0); el._t = setInterval(() => { i++; el.textContent = '+ ' + money(Math.round(v * (1 - Math.pow(1 - i / n, 2)) * 10) / 10); if (i >= n) clearInterval(el._t); }, 34); }
/* what the customer now knows: the sentence the analysis was for */
function productLine(it, R) {
  if (R.area) { const A = AREA[R.area], t = R.n * R.km2, you = (R.hit + R.edge) * R.km2;
    if (it.pair) return (R.area === 'damage' ? 'Roofs lost in ' + gapWord(it.pair.gap) + ': over ' + km2(t) + ' of the town.' : A.gain + ' ' + km2(t) + ' in ' + gapWord(it.pair.gap) + ', which is ' + km2(t / it.pair.gap * 60) + ' an hour.') + ' You mapped ' + km2(you) + '.' + (R.area === 'damage' ? ' Counted through ash and at night: the first pass is what the second is measured against.' : ' That rate is what a second pass is for: one picture cannot have it.');
    return A.name + ': ' + km2(t) + '. You mapped ' + km2(you) + '. One picture says where it is. How fast it moves takes a second pass of the same place.'; }
  if (it.pair) return 'Since the look ' + gapWord(it.pair.gap) + ' before: ' + R.arr + ' arrived, ' + R.lef + ' left.' + (it.pair.by === 'sister' ? ' The second look came from a sister satellite, which is why it came so soon.' : '') + ' The sooner the second look, the closer a change can be dated, and the more it pays.';
  const t = M().tier; return t < 3 ? 'A ' + M().name + ' image only supports ' + (t === 1 ? '"vessel" or "structure"' : 'classes like "large ship" or "vehicle"') + '. A Spot image of the same place would name types, and pay for it.' : 'Named by type. That is as much as one picture can say.';
}
function showReport() {
  const first = !S.result, img = SC.kind === 'image', R = S.result || (S.result = img ? assessImage() : assess()), put = (id, t) => { $(id).textContent = t; }, sv = labSave();
  if (first) { S.done = true; S.props = []; S.tprops = null;
    if (img) { const it = SC.item, d = depthOf(it); it.q = R.q; it.finds = Math.round(R.fresh.length * FIND * 10) / 10; it.bonus = Math.round((it.eur * d.f * R.q + it.finds) * 10) / 10; S.total += it.bonus; sv.images++; const k = keyOf(it); sv.done = sv.done || {}; sv.done[k] = (sv.done[k] || 0) + 1;
      if (R.area) { const m = areaMem(R.area); m.ok = Math.round((m.ok + R.q) * 100) / 100; m.bad = Math.round((m.bad + (R.painted ? R.fals / R.painted : 0)) * 100) / 100; m.n++; sv.squares = (sv.squares || 0) + R.painted; } }
    saveNow(); }
  let rows;
  if (img) { const it = SC.item, d = depthOf(it), pc = Math.round(R.q * 100);
    rows = R.area ? [['Covered', R.hit + ' of ' + R.n + ' squares'], ['Painted where nothing was', R.fals - R.alike], [it.pair ? 'Painted, but already there before' : 'Look-alikes painted', R.alike]] : SC.pair ? [['Changes found', R.ok + ' of ' + R.n], ['Called the wrong way round', R.wrong], ['Speckle called a change', R.alarm], ['Speckle dismissed', R.rej]] : [['Named correctly', R.ok + ' of ' + R.n], ['Named wrongly', R.wrong], ['False alarms', R.alarm], ['Clutter dismissed', R.rej]];
    put('labRepHead', (R.area ? 'Map ' : SC.pair ? 'Change report ' : 'Annotation ') + pc + '%'); put('labRepWhy', productLine(it, R));
    put('labRepEq', money(it.eur) + ' billed × ' + d.word + ' ' + d.f + ' × ' + pc + '% right' + (it.finds ? ' + ' + money(it.finds) + ' first ' + (R.fresh.length > 1 ? 'finds' : 'find') : ''));
    countUp($('labRepScore'), it.bonus, first); if (first) snd(R.fresh.length ? 'stamp' : R.q >= .8 ? 'A' : R.q >= .4 ? 'B' : 'C'); }
  else { rows = [['Identified by type', R.id], ['Classified', R.cls], ['Detected only', R.det], ['Named wrongly', R.wrong], ['False alarms', R.alarm], ['Clutter correctly dismissed', R.rej], ['Not marked', R.missed]];
    const said = SC.objs.filter(o => { const m = S.marks[o.id]; return m && m.label === 'tanker' && Math.hypot(o.x - ANCHOR.x, o.y - ANCHOR.y) < ANCHOR.r; }).length, real = SC.objs.filter(o => o.cls === 'tanker' && o.anchor).length, seen = S.spots.some(b => SC.objs.filter(o => o.anchor).every(o => inBox(o, b)));
    put('labRepHead', said === real ? 'Answer: ' + said + ' tankers at anchor. Correct.' : 'Answer: ' + said + ' tankers at anchor. There were ' + real + '.');
    put('labRepWhy', said === real ? 'The port authority has its number. Three ships get a berth in turn.' : !S.spots.length ? 'Nothing was imaged sharply enough to tell a tanker from any other large ship. That takes a Spot scene over the anchorage.' : !seen ? 'No Spot scene covered the whole anchorage, so some of the waiting ships could only be called "large ship".' : 'The anchorage was imaged sharply enough. The count went wrong in the naming.');
    put('labRepEq', ''); put('labRepScore', Math.max(0, R.pts) + ' of ' + R.max + ' points'); }
  const list = $('labRepList'); list.textContent = ''; for (const r of rows) { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('b'); a.textContent = r[0]; b.textContent = r[1]; d.appendChild(a); d.appendChild(b); list.appendChild(d); }
  const fresh = img ? R.fresh.length : R.fresh, names = img && fresh ? ' (' + R.fresh.map(k => (AREA[k] || CLS[k]).name).join(', ') + ')' : '';
  put('labRepModel', modelLine(R)); put('labRepAtlas', (fresh ? fresh + ' new in your atlas' + names + '. ' : '') + Object.keys(sv.atlas).length + ' of ' + ATLAS.length + ' kinds so far.' + (img && !R.area && !SC.pair && M().tier < 3 && !fresh ? ' Only a Spot image can add things to the atlas.' : ''));
  $('labRepNew').hidden = img; $('labRepNext').hidden = !img; if (img) $('labRepNext').textContent = S.qi + 1 < S.queue.length ? 'Next image' : 'Finish';
  $('labRep').hidden = false; hud(); overlay();
}
function openKey() {
  const tier = SC.pair ? 'c' : M(picMode()).tier, list = $('labKeyList'); list.textContent = ''; const row = (name, text, col) => { const d = document.createElement('div'), b = document.createElement('b'), p = document.createElement('p'); b.textContent = name; if (col) b.style.color = col; p.textContent = text; d.appendChild(b); d.appendChild(p); list.appendChild(d); };
  $('labKeyTitle').textContent = SC.area || SC.pair ? 'How to read this picture' : 'What ' + M(picMode()).name + ' can tell apart';
  if (SC.pair) { row('Change view', 'The later pass in red, the earlier one in green and blue. Grey: nothing changed. Red: brighter than before. Cyan: darker than before.', '#eef4f6'); row('Before and After', 'The two passes as they came down. The grain differs, the ground does not. Flick between them: what jumps is what changed.', '#eef4f6'); }
  if (SC.area) { const A = AREA[SC.area]; row(A.name, A.tell, A.col); row('The squares', 'Paint a square when about half of it or more is covered. A square on the edge is right either way.' + (SC.pair ? ' What was already there on the first pass is not new: leave it.' : ''), '#eef4f6'); }
  else { const labels = [].concat(...TIERS[tier].filter(g => !(g[2] && SC.groups && SC.groups.indexOf(g[2]) < 0)).map(g => g[1])), land = SC.groups && SC.groups.indexOf('sea') < 0;
    for (const l of labels) row(LAB[l], tier === 3 ? (l === 'none' ? (land ? 'A building has straight sides, a bright edge towards the radar, and it was there last time. An earth wall with nothing in it is an empty position.' : 'Buoys are single hard points. Rocks are ragged and close inshore.') : CLS[l].tell) : KEY[tier][l], colOf(l)); }
  $('labKeyReset').hidden = true; $('labKey').hidden = false;
}
function openAtlas() {
  const list = $('labKeyList'), sv = labSave(), atlas = sv.atlas; list.textContent = ''; $('labKeyTitle').textContent = 'Atlas: ' + Object.keys(atlas).length + ' of ' + ATLAS.length + ' collected';
  for (const l of ATLAS) { const d = document.createElement('div'), b = document.createElement('b'), p = document.createElement('p'), has = !!atlas[l], k = AREA[l] || CLS[l]; b.textContent = has ? k.name : 'Not yet collected'; b.style.color = has ? (AREA[l] ? AREA[l].col : colOf(l)) : '#93a8b0';
    p.textContent = has ? k.tell : AREA[l] ? 'Something that spreads. Map one well.' : k.fam === 'vessel' ? 'Something afloat. Name one in a Spot image.' : k.fam === 'offshore' ? 'Something fixed at sea.' : k.t2 === 'vehicle' ? 'Something on wheels.' : 'Something on shore.'; d.appendChild(b); d.appendChild(p); list.appendChild(d); }
  let n = 0; for (const t of [1, 2, 3, 'c']) for (const a in sv.model[t]) for (const l in sv.model[t][a]) n += sv.model[t][a][l]; const sq = sv.squares || 0;
  { const d = document.createElement('div'), b = document.createElement('b'), p = document.createElement('p'); b.textContent = 'Your model'; p.textContent = n || sq ? 'Trained on ' + (sv.labels || 0) + ' marks and ' + sq + ' painted squares of yours, kept between runs. If it has learned something wrong, do a few of those correctly, or start it again from nothing.' : 'Nothing learned yet. It starts suggesting marks after two of a kind, and areas after a picture or two.'; d.appendChild(b); d.appendChild(p); list.appendChild(d); }
  $('labKeyReset').hidden = !(n || sq); $('labKey').hidden = false;
}

/* ---------- opening, closing, input ---------- */
function load(scene) { clearInterval(S.blinkT); S.blinkT = 0; SC = scene; if (SC.area && !SC.tiles) SC.tiles = tilesOf(SC); Object.assign(S, { mode: SC.order[0], views: {}, spots: [], tasking: null, marks: {}, props: [], sel: null, done: false, reveal: false, labels: 0, result: null, ev: 'c', tiles: SC.area ? new Uint8Array(TILE_N * TILE_N) : null, tprops: null, stroke: null }); $('labRep').hidden = true; $('labKey').hidden = true; closeSheet(); hud(); size(); fit(bounds()); if (SC.look && SC.w > SC.look[2] * 1.2) { S.view.cx = SC.look[0]; S.view.cy = SC.look[1]; S.view.span = SC.look[2]; } propose(); hud(); render(false); if (cv && !window.__CC_TEST) { cv.style.transition = 'none'; cv.style.opacity = '0'; requestAnimationFrame(() => { cv.style.transition = 'opacity .22s ease-out'; cv.style.opacity = '1'; }); } }
function size() { const st = $('labStage'), r = st.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1); const w = Math.max(120, Math.round(r.width)), h = Math.max(120, Math.round(r.height)); for (const c of [cv, ov]) { c.width = w * dpr; c.height = h * dpr; c.style.width = w + 'px'; c.style.height = h + 'px'; } S.view.w = w; S.view.h = h; }
function show() { CC.overlay = true; S.fromModes = !$('modes').hidden; for (const id of ['title', 'modes', 'results']) $(id).hidden = true; $('lab').hidden = false; cv = $('labPic'); ov = $('labOver'); cx2 = cv.getContext('2d'); oc = ov.getContext('2d'); for (const id of ['labRunIntro', 'labIntro', 'labSum']) $(id).hidden = true; }
function open() { show(); S.queue = null; S.after = null; S.model = freshModel(); load(practiceScene()); $('labIntro').hidden = !!labSave().seen; }   // practice has a model of its own, new each time: it is there to play with
/* The images of a run that can be analysed: the billed ones, best paid first. A Scan sweep is one picture.
   Some become pairs: a watch site imaged again an orbit later, an event imaged on two passes, or, with sister satellites in the plane, a second look
   from the next one along, 95 minutes divided by the number of satellites later. */
function itemsOf(g) {
  const out = [], sweeps = {}, ev = {}, sis = g.sis || 0;
  for (const im of g.delivered || []) { if (!im || im.type === 'bogey' || im.fake || im.noOrder || im.grade === 'C' || !BASE[im.mode] || !(im.eur > 0)) continue;
    const type = im.type === 'change' || im.type === 'phase' ? im.of : im.type; if (!type || !SCENES[type]) continue;   /* an interferogram is also a second image of its scene */
    if (im.mode === 'scan' && !(type === 'vessel' || type === 'darkship')) continue;
    const seed = (im.seed || Math.round((im.t0 || 1) * 977 + type.length * 131)) >>> 0;
    if (im.mode === 'scan') { const k = String(im.t0); if (sweeps[k]) { sweeps[k].eur += im.eur; sweeps[k].n++; continue; } sweeps[k] = { type: 'vessel', mode: 'scan', grade: im.grade, eur: im.eur, seed, n: 1 }; out.push(sweeps[k]); continue; }
    const it = { type, mode: im.mode, grade: im.grade, eur: im.eur, seed, n: 1, j0: 0, T0: 150 }, min = (im.leg || 0) * 47.5, sister = () => { if (sis) { it.pair = { gap: Math.round(95 / (sis + 1)), by: 'sister' }; it.j1 = it.j0 + 1; } };
    if (im.type === 'change') { const k = Math.max(1, im.chg || 1); it.pair = { gap: Math.max(1, im.gap || 1) * 95, by: 'you' }; it.j0 = 2 * (k - 1); it.j1 = 2 * k; if (AREA_OF[type]) it.T0 = 150 + 95 * (k - 1); }
    else if (AREA_OF[type] && im.event) { const e = ev[type] || (ev[type] = { min0: min, seed, last: null }); it.seed = e.seed; it.T0 = 150 + (min - e.min0);   // the tasked event is one place: the same flood on a later pass has had that much longer to spread
      if (e.last != null && min - e.last >= 20) { it.pair = { gap: min - e.last, by: 'you' }; it.T0 -= it.pair.gap; } else sister(); e.last = min; }
    else if (PAIRS[type] && im.site) sister();   // a sister takes a second look at watch sites and events, not at routine orders
    out.push(it); }
  for (const it of out) it.eur = Math.round(it.eur * (g.pm || 1) * 10) / 10;
  return out.sort((a, b) => worth(b) - worth(a));
}
const PER_RUN = 3, AUTO_RATE = .5;   // images analysed by hand per run; what an unreviewed machine annotation is worth next to a reviewed one
/* By hand: three different kinds of picture. The best-paid come first, but every time a kind has been done it counts for less,
   so the valuable ones come round often, the others now and then, and the model gets to see everything. */
function pickQueue(items) { const done = labSave().done || {}, best = {}; for (const it of items) { const k = keyOf(it); if (!best[k]) best[k] = it; }   /* items arrive best-paid first */
  const score = k => worth(best[k]) * (best[k].pair ? 1.25 : 1) / (1 + .6 * (done[k] || 0)), keys = Object.keys(best).sort((a, b) => score(b) - score(a)), out = keys.slice(0, PER_RUN).map(k => best[k]);
  for (const it of items) if (out.length < PER_RUN && out.indexOf(it) < 0) out.push(it); return out; }
/* Everything not done by hand goes to the model alone. It marks what it has learned to recognise and nothing else, and nobody checks it. */
const SURE = 20;   // labels of one look before the model marks every one of them by itself; for areas it is SURE_AREA well-mapped pictures
function autoAnnotate(items) {
  const R = { n: 0, total: 0, q: 0, marked: 0 };
  for (const it of items) { let q = 0;
    if (isArea(it)) { const m = S.model.area[AREA_OF[it.type] || 'damage']; if (m && m.ok >= AREA_START) { q = clamp(Math.min(1, m.ok / SURE_AREA) * (1 - 1.5 * m.bad / ((m.n || 1) + 1.5)), 0, 1); R.marked++; } }
    else { const B = imageScene(it), tier = B.modes[it.mode].tier, lt = B.pair ? 'c' : tier; let n = 0, ok = 0, bad = 0;
      for (const o of B.objs) { if (!kindShows(o, tier) || (B.pair ? o.in[0] === o.in[1] : !o.in[0] || (o.holds && o.holds.in[0]))) continue; const none = CLS[o.cls].none, s = suggest(o, lt); if (!none) n++; if (!s || (o.seed % 1000) / 1000 >= s.n / SURE) continue; /* unwatched, it marks only what it is sure of, and it gets surer with every label of that look */ R.marked++; if (!none && s.label === truth(o, lt)) ok++; else bad++; }
      if (!n) continue; q = clamp((ok - .5 * bad) / n, 0, 1); }
    it.autoQ = q; it.autoBonus = Math.round(it.eur * depthOf(it).f * q * AUTO_RATE * 10) / 10; R.n++; R.q += q; R.total += it.autoBonus; }
  R.q = R.n ? R.q / R.n : 0; R.total = Math.round(R.total * 10) / 10; return R;
}
function openRun(items, after) { show(); S.all = items; S.queue = pickQueue(items); S.qi = 0; S.total = 0; S.after = after || null; S.model = labSave().model; load(imageScene(S.queue[0])); const sv = labSave(); if (!sv.seenRun) { sv.seenRun = 1; saveNow(); $('labRunIntro').hidden = false; } }
function next() { $('labRep').hidden = true; if (S.qi + 1 < S.queue.length) { S.qi++; load(imageScene(S.queue[S.qi])); return; } finish(); }
function finish() {   // the hand-made part is over: the model does the rest, and the sum goes on the invoice
  const q = S.queue, total = Math.round(S.total * 10) / 10, n = q.filter(i => i.q != null).length, rest = (S.all || []).filter(i => i.q == null), A = autoAnnotate(rest), put = (id, t) => { $(id).textContent = t; };
  S.sum = { total, n, auto: A.total, autoN: A.n }; $('labRep').hidden = true; closeSheet();
  put('labSumHead', 'Analysis: ' + money(total + A.total) + ' on top'); const list = $('labSumList'); list.textContent = '';
  const rowsS = q.filter(i => i.q != null).map(i => { const d = depthOf(i); return [TYPE_NAME[i.type] + ' · ' + d.word + ' ×' + d.f + ' · ' + Math.round(i.q * 100) + '%', money(i.bonus)]; }); snd('orbit');
  for (const r of rowsS.concat([['Your model alone · ' + A.n + (A.n === 1 ? ' image' : ' images') + ' · half rate', money(A.total)]])) { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('b'); a.textContent = r[0]; b.textContent = r[1]; d.appendChild(a); d.appendChild(b); list.appendChild(d); }
  { const sv = labSave(), sq = sv.squares || 0; put('labSumNote', !rest.length ? 'There were no other images to analyse.' : !A.marked ? 'Your model did not recognise anything in the other ' + rest.length + ' images yet. It needs two labels of a kind, or a painted area or two, before it does that kind by itself.' : 'Your model has learned from ' + (sv.labels || 0) + ' marks' + (sq ? ' and ' + sq + ' painted squares' : '') + '. It went through the other ' + rest.length + ' images by itself and got ' + Math.round(A.q * 100) + '% of what was in them. Unwatched, it marks only what it has seen often, and nobody checks it, so it pays half. Every image you do makes it surer.'); }
  $('labSum').hidden = false;
}
function finished() { const s = S.sum || { total: 0, n: 0, auto: 0, autoN: 0 }, after = S.after; $('labSum').hidden = true; close(); if (after) after(s); }
function close() { clearInterval(S.blinkT); S.blinkT = 0; CC.overlay = false; $('lab').hidden = true; saveNow(); if (S.queue) $('results').hidden = false; else $(S.fromModes ? 'modes' : 'title').hidden = false; S.fromModes = false; }
function back() { if (S.queue && !$('labSum').hidden) { finished(); return; } if (S.queue && !S.done && Object.keys(S.marks).length && !back.armed) { back.armed = true; say('Leaving sends the rest as they are. Tap again to leave.'); setTimeout(() => { back.armed = false; }, 2600); return; } back.armed = false; if (S.queue) finish(); else close(); }
/* on the results sheet: offer the analysis once per run */
CC.onResults = g => { const box = $('resLab'); if (!box) return; const items = g.shop && g.inv && g.inv.analysis == null ? itemsOf(g) : [];   /* once per run: the invoice is new for every run and remembers it */ box.hidden = !items.length; if (!items.length) return;
  const pick = pickQueue(items), n = pick.length, top = Math.round(pick.reduce((a, i) => a + worth(i), 0) * 10) / 10, rest = items.length - n, pairs = pick.filter(i => i.pair).length; $('resLabText').textContent = 'Your images are down. Work through ' + (n === 1 ? 'one of them' : n + ' of them') + ' and ' + (n === 1 ? 'it pays' : 'they pay') + ' up to ' + money(top) + ' more.' + (pairs ? ' ' + (pairs === 1 ? 'One is' : pairs + ' are') + ' two passes of the same place: what changed in between pays most.' : '') + (rest > 0 ? ' Your model takes the other ' + rest + '.' : '');
  $('resLabBtn').onclick = () => openRun(items, s => { const I = g.inv; if (I.analysis != null) return; const pct = CC.streakPct ? CC.streakPct(CC.store) : 0, base = s.total + s.auto, bonus = Math.round(base * pct) / 100, sum = base + bonus; I.streak = bonus; I.streakN = CC.streak ? CC.streak(CC.store) : 0; { const sv = labSave(); sv.last = { n: s.n, autoN: s.autoN, eur: sum }; } I.analysis = s.total; I.analysisN = s.n; I.auto = s.auto; I.autoN = s.autoN; I.net = Math.round((I.net + sum) * 10) / 10; CC.store.cash = Math.round(((CC.store.cash || 0) + sum) * 10) / 10; saveNow(); if (CC.showResults) CC.showResults(); }); };
function wire() {
  if (!$('lab')) return; const o = $('labOver'), ptr = new Map(); let pinch = 0, moved = false, t0 = 0, sx0 = 0, sy0 = 0;
  const pos = e => { const r = o.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  o.addEventListener('pointerdown', e => { e.preventDefault(); try { o.setPointerCapture(e.pointerId); } catch (err) {} const p = pos(e); ptr.set(e.pointerId, p); if (ptr.size === 1) { moved = false; t0 = performance.now(); sx0 = p[0]; sy0 = p[1];
      if (SC.area && !S.done) { const k = tileAt(p[0], p[1]); if (k >= 0) { S.stroke = { val: S.tiles[k] ? 0 : 1, last: p }; S.tiles[k] = S.stroke.val; if (S.tprops) S.tprops = null; tick(); overlay(); areaLine(); } } } else { S.stroke = null; moved = true; const a = [...ptr.values()]; pinch = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); } });
  o.addEventListener('pointermove', e => { const q = ptr.get(e.pointerId); if (!q) return; const p = pos(e), v = S.view, k = v.span / v.w;
    if (ptr.size === 1 && S.stroke) { strokeTo(p); ptr.set(e.pointerId, p); return; }
    if (ptr.size === 1) { if (SC.area && !S.done) { ptr.set(e.pointerId, p); return; } if (Math.hypot(p[0] - sx0, p[1] - sy0) > 7) moved = true; if (moved) { if (S.tasking && Math.hypot(...toScreen(S.tasking.x, S.tasking.y).map((c, i) => c - q[i])) < 90) { S.tasking.x = clamp(S.tasking.x + (p[0] - q[0]) * k, SPOT_SIZE / 2, SC.w - SPOT_SIZE / 2); S.tasking.y = clamp(S.tasking.y + (p[1] - q[1]) * k, SPOT_SIZE / 2, SC.h - SPOT_SIZE / 2); overlay(); } else { v.cx -= (p[0] - q[0]) * k; v.cy -= (p[1] - q[1]) * k; schedule(); } } }
    else if (ptr.size === 2) { const a0 = [...ptr.values()], ox = (a0[0][0] + a0[1][0]) / 2, oy = (a0[0][1] + a0[1][1]) / 2; ptr.set(e.pointerId, p); const a = [...ptr.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]), mx = (a[0][0] + a[1][0]) / 2, my = (a[0][1] + a[1][1]) / 2; v.cx -= (mx - ox) * k; v.cy -= (my - oy) * k; if (pinch > 0 && d > 0) zoomAt(mx, my, pinch / d); else schedule(); pinch = d; }
    ptr.set(e.pointerId, p); });
  let lastTap = [0, 0, 0];
  const up = e => { if (!ptr.has(e.pointerId)) return; const p = ptr.get(e.pointerId); ptr.delete(e.pointerId); pinch = 0; if (S.stroke) { S.stroke = null; propose(); areaLine(); overlay(); return; } if (SC.area) return; if (e.type !== 'pointerup' || moved || ptr.size || performance.now() - t0 >= 450) return;
    const now = performance.now(); if (now - lastTap[2] < 330 && Math.hypot(p[0] - lastTap[0], p[1] - lastTap[1]) < 34 && !S.tasking) { lastTap = [0, 0, 0]; S.sel = null; closeSheet(); zoomAt(p[0], p[1], .42); return; }   // a second tap in the same place zooms in there
    lastTap = [p[0], p[1], now]; tap(p[0], p[1]); };
  o.addEventListener('pointerup', up); o.addEventListener('pointercancel', up); o.addEventListener('lostpointercapture', up);
  o.addEventListener('wheel', e => { e.preventDefault(); const p = pos(e); zoomAt(p[0], p[1], Math.exp(e.deltaY * .0016)); }, { passive: false });
  for (const b of $('labTabs').children) b.addEventListener('click', () => setMode(b.dataset.m));
  for (const b of $('labViews').children) b.addEventListener('click', () => setView(b.dataset.v));
  $('labBack').addEventListener('click', back); $('labIn').addEventListener('click', () => zoomAt(S.view.w / 2, S.view.h / 2, .5)); $('labOut').addEventListener('click', () => zoomAt(S.view.w / 2, S.view.h / 2, 2));
  $('labAccept').addEventListener('click', acceptAll); $('labMore').addEventListener('click', startTasking); $('labCollect').addEventListener('click', collect); $('labTaskCancel').addEventListener('click', () => { S.tasking = null; Object.assign(S.view, S.views[S.mode] || {}, { w: S.view.w, h: S.view.h }); propose(); hud(); render(false); });
  $('labReport').addEventListener('click', showReport); $('labKeyBtn').addEventListener('click', openKey); $('labKeyClose').addEventListener('click', () => { $('labKey').hidden = true; }); $('labAtlas').addEventListener('click', openAtlas);
  $('labKeyReset').addEventListener('click', () => { const sv = labSave(); sv.model = freshModel(); sv.labels = 0; sv.squares = 0; sv.done = {}; if (S.queue) S.model = sv.model; saveNow(); propose(); hud(); overlay(); openAtlas(); say('Your model starts again from nothing.'); });
  $('labRepSee').addEventListener('click', () => { S.reveal = true; $('labRep').hidden = true; hud(); overlay(); }); $('labRepNew').addEventListener('click', () => { S.model = freshModel(); load(practiceScene()); }); $('labRepClose').addEventListener('click', () => { $('labRep').hidden = true; }); $('labRepNext').addEventListener('click', next);
  $('labIntroGo').addEventListener('click', () => { $('labIntro').hidden = true; labSave().seen = 1; saveNow(); }); $('labRunGo').addEventListener('click', () => { $('labRunIntro').hidden = true; }); $('labSumGo').addEventListener('click', finished);
  const lb = $('labBtn'); if (lb) lb.addEventListener('click', open);
  if (window.ResizeObserver) new ResizeObserver(() => { if ($('lab').hidden || !cv || !SC) return; const r = $('labStage').getBoundingClientRect(); if (Math.abs(r.width - S.view.w) > 1 || Math.abs(r.height - S.view.h) > 1) { size(); render(false); } }).observe($('labStage'));
  addEventListener('resize', () => { if ($('lab').hidden || !SC) return; size(); render(false); });
}
function zoomAt(sx, sy, f) { const v = S.view, w = toWorld(sx, sy), b = bounds(), max = Math.max(b.x1 - b.x0, (b.y1 - b.y0) * v.w / v.h) * 1.08, span = clamp(v.span * f, Math.min(M(picMode()).minSpan, max), max), k = span / v.span; v.cx = w[0] + (v.cx - w[0]) * k; v.cy = w[1] + (v.cy - w[1]) * k; v.span = span; schedule(); }
wire();
CC.lab = { open, openRun, itemsOf, imageScene, close, next, S, CLS, BASE, SCENES, AREA, depthOf, worth, pickQueue, tilesOf, LT, autoAnnotate, scene: () => SC, setMode, tap, setMark, clearMark, acceptAll, assess, showReport, startTasking, collect, render, candidates, truth, suggest, toScreen, zoomAt, fit, bounds, load, practiceScene, M };
})();
