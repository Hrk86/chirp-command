/* Chirp Chase: the exhibits of the case file.
   Every finding comes with the record that proved it: a frame, a plot, a radar image, a log. Each is drawn here on a small canvas,
   in the style of the instrument it came from. CC.exhibit(id, store) returns { canvas, kind }. */
(function () {
'use strict';
const CC = window.CC, TAU = Math.PI * 2, W = 320, H = 200, SC = 2;
const INK = '#eef4f6', DIM = 'rgba(147,168,176,.95)', AMB = '#ffb52e', RED = '#ff3d6a', GRN = '#4dffb5', CYN = '#7fe6ff', BG = '#05090c';
const rnd = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const font = (g, px, bold) => { g.font = (bold ? '600 ' : '500 ') + px + 'px ui-monospace,Menlo,Consolas,monospace'; };
const txt = (g, s, x, y, col, px, align, bold) => { font(g, px || 8, bold); g.fillStyle = col || DIM; g.textAlign = align || 'left'; g.fillText(s, x, y); };
const paper = (g, col) => { g.fillStyle = col || BG; g.fillRect(0, 0, W, H); };
const grid = (g, step, a) => { g.strokeStyle = 'rgba(127,230,255,' + (a || .08) + ')'; g.lineWidth = .5; g.beginPath(); for (let x = step; x < W; x += step) { g.moveTo(x, 0); g.lineTo(x, H); } for (let y = step; y < H; y += step) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke(); };
const line = (g, pts, col, w, dash) => { g.strokeStyle = col; g.lineWidth = w || 1; g.setLineDash(dash || []); g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); g.setLineDash([]); };
const brackets = (g, x, y, w, h, col, k) => { k = k || 6; g.strokeStyle = col; g.lineWidth = 1.2; g.beginPath();
  [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(c => { g.moveTo(c[0] + c[2] * k, c[1]); g.lineTo(c[0], c[1]); g.lineTo(c[0], c[1] + c[3] * k); }); g.stroke(); };
const ring = (g, x, y, r, col, w) => { g.strokeStyle = col; g.lineWidth = w || 1; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); };
/* radar speckle: a block of coarse grey cells around a base brightness */
const speck = (g, r, x, y, w, h, base, amp, cell) => { for (let j = 0; j < h; j += cell) for (let i = 0; i < w; i += cell) { const v = Math.max(0, Math.min(255, base + (-Math.log(1 - r() * .98) - 1) * amp)) | 0; g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(x + i, y + j, cell, cell); } };
const blip = (g, x, y, s, arm) => { g.fillStyle = '#fff'; g.fillRect(x - s / 2, y - s / 2, s, s); if (arm) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = .8; g.beginPath(); g.moveTo(x - arm, y); g.lineTo(x + arm, y); g.moveTo(x, y - arm); g.lineTo(x, y + arm); g.stroke(); } };
const stars = (g, r, n, y1) => { for (let i = 0; i < n; i++) { const s = r() < .12 ? 1.6 : 1; g.fillStyle = 'rgba(255,255,255,' + (.25 + r() * .7) + ')'; g.fillRect(r() * W, r() * (y1 || H), s, s); } };
const chip = (g, type, grade, seed, changes, mode, x, y, s) => { const c = CC.sarChip(type, grade, seed, false, changes || 0, mode, null, true); g.imageSmoothingEnabled = false; g.drawImage(c, x, y, s, s); g.imageSmoothingEnabled = true; g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.strokeRect(x + .5, y + .5, s - 1, s - 1); };
const notes = (g, x, y, rows) => rows.forEach((row, i) => txt(g, row[0], x, y + i * 15, row[1] || DIM, row[2] || 8.5, 'left', row[3]));
const grain = (g, r) => { for (let i = 0; i < 520; i++) { g.fillStyle = 'rgba(' + (r() < .5 ? '255,255,255' : '0,0,0') + ',' + (.03 + r() * .05) + ')'; g.fillRect(r() * W, r() * H, 1 + r() * 1.5, 1); } };

const DRAW = {
  loss(g, r) {   // the insurer's form, with the one frame nobody would admit as evidence
    paper(g, '#0b0f12'); g.fillStyle = 'rgba(238,244,246,.06)'; g.fillRect(10, 10, 186, 180); g.strokeStyle = 'rgba(238,244,246,.35)'; g.lineWidth = 1; g.strokeRect(10.5, 10.5, 185, 179);
    txt(g, 'NOTICE OF LOSS', 20, 28, INK, 10, 'left', true); txt(g, 'claim 2291-C', 186, 28, DIM, 7.5, 'right');
    const row = (k, v, y, col) => { txt(g, k, 20, y, DIM, 7.5); txt(g, v, 96, y, col || INK, 8.5, 'left', true); line(g, [[20, y + 5], [186, y + 5]], 'rgba(238,244,246,.14)', .5); };
    row('ASSET', 'CHIRP-01', 48); row('IN ORBIT', '212 days', 66); row('LAST CONTACT', '03:41:09', 84); row('THIRD PARTY', 'none identified', 102);
    txt(g, 'CAUSE', 20, 124, DIM, 7.5); [['debris', 1], ['collision', 0], ['other', 0]].forEach((c, i) => { const x = 62 + i * 46; g.strokeStyle = INK; g.lineWidth = 1; g.strokeRect(x, 116, 8, 8); if (c[1]) line(g, [[x - 1, 119], [x + 3, 124], [x + 10, 113]], RED, 1.8); txt(g, c[0], x + 12, 124, c[1] ? RED : DIM, 8, 'left', !!c[1]); });
    txt(g, 'The excess applies.', 20, 146, INK, 8.5); txt(g, 'Signed on behalf of the insurer', 20, 176, DIM, 7);
    g.fillStyle = '#02040a'; g.fillRect(206, 28, 104, 78); g.strokeStyle = 'rgba(238,244,246,.35)'; g.strokeRect(206.5, 28.5, 103, 77);   // the rear camera's last frame: dark, out of focus, two arms
    g.save(); g.filter = 'blur(1.6px)'; g.fillStyle = '#10151b'; g.fillRect(246, 56, 26, 20); line(g, [[246, 60], [230, 48], [220, 58], [214, 52]], 'rgba(150,170,185,.6)', 2.4); line(g, [[246, 72], [228, 82], [218, 72], [212, 80]], 'rgba(150,170,185,.6)', 2.4); g.restore();
    txt(g, 'REAR CAMERA \u00b7 LAST FRAME', 258, 22, DIM, 7, 'center'); txt(g, 'not admitted:', 258, 122, RED, 8, 'center', true); txt(g, 'out of focus', 258, 134, RED, 8, 'center', true);
  },
  map(g, r) {   // the town under the ash: what is gone in cyan, what is new in red
    paper(g); chip(g, 'town', 'A', 9104, 2, 'spot', 12, 14, 172);
    notes(g, 196, 30, [['DAMAGE MAP', INK, 9, true], ['2 passes \u00b7 same lane', DIM], ['', DIM], ['roofs gone      214', CYN], ['lava, new       red', RED], ['', DIM], ['on the ground  02:41', GRN], ['town moved     02:55', GRN], ['', DIM], ['bogey overhead: yes', AMB]]);
  },
  sight(g, r) {   // the first frame it turned up in
    paper(g, '#02040a'); stars(g, r, 130);
    line(g, [[193, 95], [208, 89]], '#fff', 1.8); brackets(g, 181, 74, 40, 36, AMB, 8);
    txt(g, 'NOT IN CATALOGUE', 201, 66, AMB, 8.5, 'center', true); txt(g, 'RANGE 200 km \u00b7 HOLDING', 201, 124, DIM, 8, 'center');
    txt(g, 'STAR TRACKER B \u00b7 0.4 s', 10, 190, DIM, 8);
  },
  station(g, r) {   // the pass over the polar station: same track, 26 seconds ahead of you
    paper(g); const cx = 100, cy = 104, R = 78;
    [1, 2 / 3, 1 / 3].forEach(k => ring(g, cx, cy, R * k, 'rgba(127,230,255,.22)', .8)); line(g, [[cx - R, cy], [cx + R, cy]], 'rgba(127,230,255,.16)', .6); line(g, [[cx, cy - R], [cx, cy + R]], 'rgba(127,230,255,.16)', .6);
    txt(g, 'N', cx, cy - R - 4, DIM, 8, 'center'); txt(g, 'S', cx, cy + R + 10, DIM, 8, 'center');
    const P = t => [cx - 66 + 132 * t, cy + 46 - 96 * t + 30 * Math.sin(t * Math.PI)], arc = []; for (let i = 0; i <= 24; i++) arc.push(P(i / 24)); line(g, arc, 'rgba(238,244,246,.55)', 1, [3, 3]);
    const a = P(.6), b = P(.44); g.fillStyle = RED; g.fillRect(a[0] - 3, a[1] - 3, 6, 6); g.fillStyle = GRN; g.beginPath(); g.arc(b[0], b[1], 3.4, 0, TAU); g.fill();
    txt(g, 'OBJECT', a[0] + 7, a[1] - 4, RED, 8, 'left', true); txt(g, 'YOU', b[0] + 7, b[1] + 10, GRN, 8, 'left', true);
    notes(g, 196, 44, [['STATION LOG', INK, 8.5, true], ['02:14:07  beam crossed', RED], ['          no ID', RED], ['          no downlink', RED], ['02:14:33  CHIRP-02', GRN], ['          lock, 8 images', GRN], ['', DIM], ['26 s apart', AMB, 8.5, true], ['200 km at 7.6 km/s', DIM]]);
  },
  moves(g, r) {   // altitude over a day: a dead object only sinks
    paper(g); grid(g, 20, .06); const x0 = 34, x1 = 304, yb = 166;
    line(g, [[x0, 26], [x0, yb], [x1, yb]], DIM, .8); txt(g, 'km', 12, 30, DIM, 8); txt(g, '00:00', x0, 180, DIM, 8, 'center'); txt(g, '12:00', (x0 + x1) / 2, 180, DIM, 8, 'center'); txt(g, '24:00', x1, 180, DIM, 8, 'right');
    line(g, [[x0, 112], [x1, 124]], 'rgba(147,168,176,.7)', 1, [4, 4]); txt(g, 'what wreckage would do', x0 + 6, 130, DIM, 8, 'left');
    line(g, [[x0, 112], [116, 114], [122, 84], [208, 86], [214, 142], [x1, 144]], CYN, 1.8);
    [[119, 84, 'BURN 1  +4 km', -10], [211, 142, 'BURN 2  \u22127 km', 16]].forEach(b => { g.fillStyle = AMB; g.beginPath(); g.moveTo(b[0], b[1] - 5); g.lineTo(b[0] + 5, b[1] + 4); g.lineTo(b[0] - 5, b[1] + 4); g.fill(); txt(g, b[2], b[0] + 9, b[1] + b[3] * .4 + 2, AMB, 8.5, 'left', true); });
    txt(g, 'ORBIT RECORD \u00b7 24 h', 300, 22, DIM, 8, 'right');
  },
  debris(g, r) {   // pieces left in your lane
    paper(g, '#000'); speck(g, r, 0, 0, W, H, 26, 20, 4);
    line(g, [[20, 176], [300, 30]], 'rgba(77,255,181,.55)', 1, [5, 4]); txt(g, 'YOUR GROUND TRACK', 24, 192, GRN, 8, 'left', true);
    for (let i = 0; i < 6; i++) { const t = .14 + i * .14 + (r() - .5) * .04, x = 20 + 280 * t + (r() - .5) * 14, y = 176 - 146 * t + (r() - .5) * 14; blip(g, x, y, 2 + r() * 2.5, 6 + r() * 5); ring(g, x, y, 9, AMB, 1); }
    txt(g, '6 FRAGMENTS', 300, 190, AMB, 8.5, 'right', true); txt(g, 'RADAR IMAGE \u00b7 STRIP', 10, 14, INK, 8);
  },
  isar1(g, r) {
    paper(g); chip(g, 'bogey', 'C', 4471, 0, undefined, 16, 20, 160);
    notes(g, 192, 40, [['INVERSE SAR', INK, 8.5, true], ['looks        1', DIM], ['resolution  ~2 m', DIM], ['', DIM], ['body         1', AMB], ['wings        2', AMB], ['', DIM], ['catalogue', DIM], ['match     none', RED, 8.5, true]]);
  },
  jam(g, r) {   // a waterfall: time runs down, your chirps are the thin slanted lines, the jammer is the slab
    paper(g, '#020308'); const x0 = 22, x1 = 298, y0 = 22, y1 = 168, heat = v => { v = Math.max(0, Math.min(1, v)); return 'rgb(' + ((v * v * 255) | 0) + ',' + ((v * 200) | 0) + ',' + ((60 + 120 * (1 - v) * v * 2) | 0) + ')'; };
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 3) { const on = y > 92, band = on && x > 110 && x < 236, chirpX = x0 + ((y - y0) * 5.2 % (x1 - x0)), hit = Math.abs(x - chirpX) < 3; g.fillStyle = heat(.08 + r() * .12 + (band ? .5 + r() * .45 : 0) + (hit ? .55 : 0)); g.fillRect(x, y, 3, 2); }
    line(g, [[x0, 92], [x1, 92]], 'rgba(255,255,255,.6)', .8, [2, 3]); txt(g, 'JAMMER ON', x1, 88, RED, 8.5, 'right', true); txt(g, 'YOUR CHIRP', 60, 36, GRN, 8.5, 'left', true);
    txt(g, 'X-BAND \u00b7 300 MHz', x0, 182, DIM, 8); txt(g, 'time \u2193', x1, 182, DIM, 8, 'right'); txt(g, 'RECEIVER \u00b7 WATERFALL', x0, 14, INK, 8);
  },
  decoy(g, r) {   // markers on the tasking map that were never ordered
    paper(g, '#06121a'); grid(g, 20, .07);
    g.fillStyle = 'rgba(60,86,70,.55)'; g.beginPath(); g.moveTo(190, 0); g.bezierCurveTo(170, 60, 240, 90, 216, 140); g.bezierCurveTo(206, 170, 250, 190, 250, 200); g.lineTo(W, H); g.lineTo(W, 0); g.fill();
    const dia = (x, y, col) => { g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 8, y); g.lineTo(x, y + 8); g.lineTo(x - 8, y); g.closePath(); g.stroke(); };
    [[70, 60, 1], [246, 112, 1], [128, 128, 0], [176, 44, 0]].forEach(m => { dia(m[0], m[1], m[2] ? GRN : RED); if (m[2]) txt(g, 'ORDER ' + (m[0] < 100 ? '0412' : '0413'), m[0] + 12, m[1] + 3, GRN, 8); else { line(g, [[m[0] - 11, m[1] - 11], [m[0] + 11, m[1] + 11]], RED, 1.5); line(g, [[m[0] + 11, m[1] - 11], [m[0] - 11, m[1] + 11]], RED, 1.5); txt(g, 'NO ORDER', m[0] + 14, m[1] + 3, RED, 8, 'left', true); } });
    txt(g, 'TASKING MAP', 10, 14, INK, 8); txt(g, 'ordered 2 \u00b7 markers seen 4', 10, 190, AMB, 8.5, 'left', true);
  },
  dark(g, r) {   // the same second, two sensors
    paper(g, '#000'); g.save(); g.beginPath(); g.rect(0, 0, 158, H); g.clip(); stars(g, r, 40); g.restore();
    ring(g, 79, 98, 20, 'rgba(147,168,176,.7)', 1); g.setLineDash([3, 3]); ring(g, 79, 98, 20, 'rgba(147,168,176,.7)', 1); g.setLineDash([]); txt(g, 'NOTHING', 79, 136, DIM, 8.5, 'center', true);
    speck(g, r, 162, 0, 158, H, 22, 18, 4); blip(g, 241, 98, 7, 16); g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(229, 96, 24, 3); brackets(g, 219, 78, 44, 40, AMB, 7);
    line(g, [[160, 0], [160, H]], 'rgba(255,255,255,.4)', 1); txt(g, 'CAMERA', 10, 16, INK, 8.5, 'left', true); txt(g, 'RADAR', 172, 16, INK, 8.5, 'left', true); txt(g, 'night side \u00b7 03:02:11', 10, 190, DIM, 8); txt(g, 'same second', 172, 190, AMB, 8);
  },
  escort(g, r) {   // range against time: nothing closes this fast unless it is coming the other way
    paper(g); grid(g, 20, .06); const x0 = 40, x1 = 300, y0 = 26, yb = 164;
    line(g, [[x0, y0], [x0, yb], [x1, yb]], DIM, .8); txt(g, 'range', 8, 24, DIM, 8); txt(g, '900 km', 36, 34, DIM, 7.5, 'right'); txt(g, '0', 36, yb + 2, DIM, 7.5, 'right'); txt(g, '0 s', x0, 178, DIM, 8, 'center'); txt(g, '60 s', x1, 178, DIM, 8, 'right');
    line(g, [[x0, 30], [x1 - 6, yb - 2]], RED, 2); line(g, [[x0 + 40, 30], [x1, yb - 14]], 'rgba(255,61,106,.5)', 1.2, [4, 3]);
    g.fillStyle = GRN; g.beginPath(); g.arc(x1 - 6, yb - 2, 4, 0, TAU); g.fill(); txt(g, 'YOU', x1 - 34, yb + 14, GRN, 8.5, 'right', true);
    txt(g, 'CLOSING 15 km/s', 150, 70, RED, 9.5, 'left', true); txt(g, 'head-on, opposite orbit', 150, 84, DIM, 8); txt(g, 'TRACK RADAR', 300, 20, DIM, 8, 'right');
  },
  stalker(g, r) {   // the rear camera
    paper(g, '#02040a'); stars(g, r, 70, 130);
    const gr = g.createRadialGradient(160, 520, 330, 160, 520, 372); gr.addColorStop(0, '#0a2c4a'); gr.addColorStop(.85, '#1d6fa5'); gr.addColorStop(1, 'rgba(120,200,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(160, 520, 372, 0, TAU); g.fill();
    g.fillStyle = '#07090c'; g.strokeStyle = 'rgba(200,220,235,.55)'; g.lineWidth = 1; g.fillRect(146, 76, 30, 22); g.strokeRect(146, 76, 30, 22); g.fillRect(180, 82, 26, 10); g.strokeRect(180, 82, 26, 10);
    [[[146, 80], [126, 66], [112, 78], [104, 72]], [[146, 94], [124, 104], [110, 94], [102, 100]]].forEach(a => { line(g, a, 'rgba(200,220,235,.8)', 2.2); a.slice(1, 3).forEach(p => { g.fillStyle = '#c8dceb'; g.beginPath(); g.arc(p[0], p[1], 1.8, 0, TAU); g.fill(); }); });
    line(g, [[104, 72], [98, 66]], 'rgba(200,220,235,.8)', 1.6); line(g, [[104, 72], [99, 78]], 'rgba(200,220,235,.8)', 1.6); line(g, [[102, 100], [96, 96]], 'rgba(200,220,235,.8)', 1.6); line(g, [[102, 100], [98, 107]], 'rgba(200,220,235,.8)', 1.6);
    brackets(g, 88, 54, 128, 62, AMB, 9); txt(g, 'RANGE 900 m \u00b7 STEADY', 152, 132, AMB, 8.5, 'center', true); txt(g, 'REAR CAMERA', 10, 16, INK, 8); txt(g, 'arms: 2', 310, 16, DIM, 8, 'right');
  },
  isar3(g, r) {
    paper(g); chip(g, 'bogey', 'A', 4471, 0, undefined, 16, 20, 160);
    notes(g, 192, 40, [['INVERSE SAR', INK, 8.5, true], ['looks        4', DIM], ['resolution 0.4 m', DIM], ['', DIM], ['antennas     3', AMB], ['seeker       1', AMB], ['mast         1', AMB], ['', DIM], ['match  withheld', RED, 8.5, true]]);
  },
  quiet(g, r) {   // three transponder tracks stop; three radar echoes carry on
    paper(g, '#06121a'); grid(g, 20, .07); const xt = 168;
    line(g, [[xt, 18], [xt, 182]], 'rgba(255,61,106,.8)', 1, [4, 3]); txt(g, 'OBJECT RISES 03:41', xt, 13, RED, 8.5, 'center', true);
    [[36, 54, .12], [28, 104, -.05], [44, 150, -.2]].forEach((s, i) => { const P = d => [s[0] + d, s[1] - d * s[2]]; for (let d = 0; d < xt - s[0] - 4; d += 9) { const p = P(d); g.fillStyle = GRN; g.beginPath(); g.arc(p[0], p[1], 1.5, 0, TAU); g.fill(); }
      const e = P(xt - s[0] - 4); line(g, [[e[0] - 4, e[1] - 4], [e[0] + 4, e[1] + 4]], GRN, 1.4); line(g, [[e[0] + 4, e[1] - 4], [e[0] - 4, e[1] + 4]], GRN, 1.4);
      [38, 84].forEach(d => { const p = P(xt - s[0] + d); blip(g, p[0], p[1], 3.5, 7); }); if (!i) { txt(g, 'AIS', 40, s[1] - 9, GRN, 8.5, 'left', true); txt(g, 'RADAR ONLY', 310, 26, INK, 8.5, 'right', true); } });
    txt(g, '3 transponders off within 60 s', 10, 192, AMB, 8.5, 'left', true);
  },
  listen(g, r) {   // what went through the polar station turned up elsewhere; what went through the trucks did not
    paper(g); const x0 = 96, x1 = 306, lane = (y, name, col) => { line(g, [[x0, y], [x1, y]], 'rgba(147,168,176,.45)', .8); txt(g, name, x0 - 8, y + 3, col, 8, 'right', true); };
    lane(48, 'POLAR STATION', INK); lane(92, 'ELSEWHERE', RED); lane(140, 'TRUCK ANTENNAS', INK); lane(176, 'ELSEWHERE', DIM);
    [112, 158, 214].forEach(x => { g.fillStyle = GRN; g.fillRect(x, 42, 16, 12); g.fillStyle = RED; g.fillRect(x + 22, 86, 16, 12); line(g, [[x + 8, 54], [x + 30, 86]], 'rgba(255,61,106,.7)', 1, [2, 2]); });
    txt(g, '< 1 h', 262, 74, RED, 9, 'left', true);
    [120, 176, 232, 270].forEach(x => { g.fillStyle = GRN; g.fillRect(x, 134, 16, 12); }); txt(g, 'nothing', 200, 172, DIM, 8.5, 'center', true);
    txt(g, 'DELIVERY LOG', 10, 16, INK, 8); txt(g, 'time \u2192', 306, 16, DIM, 8, 'right');
  },
  port(g, r) {
    paper(g); chip(g, 'port', 'A', 9104, 2, undefined, 16, 20, 160);
    notes(g, 192, 40, [['CHANGE MAP', INK, 8.5, true], ['two passes,', DIM], ['same lane', DIM], ['', DIM], ['red   arrived', RED], ['cyan  gone', CYN], ['', DIM], ['on the quay:', DIM], ['long cargo', AMB, 8.5, true]]);
  },
  cargo(g, r) {
    paper(g); chip(g, 'tel', 'A', 2207, 0, 'spot', 16, 20, 160);
    line(g, [[120, 168], [160, 168]], AMB, 2); line(g, [[120, 164], [120, 172]], AMB, 1.5); line(g, [[160, 164], [160, 172]], AMB, 1.5); txt(g, '20 m', 140, 162, AMB, 8, 'center', true);
    notes(g, 192, 40, [['SPOT \u00b7 0.5 m', INK, 8.5, true], ['desert, open', DIM], ['ground', DIM], ['', DIM], ['vehicle      1', AMB], ['length   ~22 m', AMB], ['', DIM], ['quay cargo:', DIM], ['same length', RED, 8.5, true]]);
  },
  guide(g, r) {   // the convoy changes road twice, each time just after a pass
    paper(g, '#141009'); for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(190,150,90,' + (.03 + r() * .06) + ')'; g.fillRect(r() * W, r() * H, 6 + r() * 30, 3 + r() * 10); }
    const A = [[10, 60], [90, 66], [150, 58], [232, 70], [312, 62]], B = [[10, 146], [80, 138], [150, 150], [236, 140], [312, 150]];
    line(g, A, 'rgba(238,244,246,.35)', 3); line(g, B, 'rgba(238,244,246,.35)', 3); line(g, [[104, 65], [128, 146]], 'rgba(238,244,246,.35)', 3); line(g, [[206, 144], [226, 69]], 'rgba(238,244,246,.35)', 3);
    line(g, [[10, 60], [90, 66], [104, 65], [128, 146], [150, 150], [206, 144], [226, 69], [232, 70], [312, 62]], AMB, 2, [6, 4]);
    [[92, 'PASS 1'], [194, 'PASS 2']].forEach(p => { line(g, [[p[0] - 14, 14], [p[0] + 14, 186]], 'rgba(255,61,106,.85)', 1.2); txt(g, p[1], p[0] - 18, 12, RED, 8.5, 'left', true); });
    g.fillStyle = AMB; g.fillRect(300, 57, 9, 9); txt(g, 'CONVOY', 296, 50, AMB, 8.5, 'right', true); txt(g, 'road changed twice, each time after a pass', 10, 194, INK, 8);
  },
  terminals(g, r) {   // four transmitters, each fixed by two bearings
    paper(g, '#06121a'); grid(g, 20, .07);
    g.fillStyle = 'rgba(60,86,70,.5)'; g.beginPath(); g.moveTo(0, 120); g.bezierCurveTo(70, 96, 120, 150, 190, 118); g.bezierCurveTo(240, 96, 280, 130, W, 104); g.lineTo(W, H); g.lineTo(0, H); g.fill();
    [[62, 148, -.4], [142, 160, .3], [214, 138, -.2], [276, 152, .5]].forEach((e, i) => { line(g, [[20 + i * 30, 10], [e[0], e[1]]], 'rgba(127,230,255,.55)', .8, [3, 3]); line(g, [[300 - i * 26, 14], [e[0], e[1]]], 'rgba(127,230,255,.55)', .8, [3, 3]);
      g.strokeStyle = AMB; g.lineWidth = 1.5; g.beginPath(); g.ellipse(e[0], e[1], 12, 6, e[2], 0, TAU); g.stroke(); g.fillStyle = AMB; g.fillRect(e[0] - 1.5, e[1] - 1.5, 3, 3); txt(g, 'T' + (i + 1), e[0], e[1] + 18, AMB, 8.5, 'center', true); });
    txt(g, 'RF GEOLOCATION', 10, 16, INK, 8); txt(g, 'on air only when it is overhead: 4 of 4', 10, 192, AMB, 8.5, 'left', true); txt(g, 'licence on file: 0', 310, 16, RED, 8.5, 'right', true);
  },
  photo(g, r) {   // the same vehicle in the same second, once for the minister and once for the analyst
    paper(g, '#000'); g.fillStyle = '#b79a68'; g.fillRect(0, 0, 158, H); for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(' + (r() < .5 ? '90,70,40' : '235,215,170') + ',' + (.05 + r() * .12) + ')'; g.fillRect(r() * 158, r() * H, 2 + r() * 9, 1 + r() * 3); }
    g.save(); g.translate(79, 104); g.rotate(-.42); g.fillStyle = 'rgba(40,30,18,.55)'; g.fillRect(-36, 4, 76, 13); g.fillStyle = '#5d6348'; g.fillRect(-38, -8, 76, 14); g.fillStyle = '#434a36'; g.fillRect(-38, -8, 16, 14); g.fillStyle = '#7c8262'; g.fillRect(-18, -5, 54, 8); g.restore();
    line(g, [[0, 160], [158, 92]], 'rgba(120,96,60,.7)', 5);
    g.save(); g.beginPath(); g.rect(162, 0, 158, H); g.clip(); chip(g, 'tel', 'A', 2207, 0, 'spot', 150, -4, 208); g.restore();
    line(g, [[160, 0], [160, H]], 'rgba(255,255,255,.5)', 1); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, W, 22); g.fillRect(0, 178, W, 22);
    txt(g, 'CAMERA', 10, 15, INK, 8.5, 'left', true); txt(g, 'RADAR', 172, 15, INK, 8.5, 'left', true); txt(g, '11:42:07 · clear sky', 10, 192, DIM, 8); txt(g, 'same second · same vehicle', 310, 192, AMB, 8.5, 'right', true);
  },
  noticed(g, r) {   // how close it came, and what got through anyway
    paper(g); grid(g, 20, .06); const x0 = 40, x1 = 300, yb = 150;
    line(g, [[x0, 24], [x0, yb], [x1, yb]], DIM, .8); txt(g, 'range', 8, 22, DIM, 8); txt(g, '900 m', 36, 34, DIM, 7.5, 'right'); txt(g, '0', 36, yb + 2, DIM, 7.5, 'right');
    const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push([x0 + (x1 - x0) * t, 30 + (yb - 36) * (1 - Math.pow(Math.abs(t - .62) / .62, 1.6)) * (t < .62 ? 1 : .96) + (t > .62 ? (t - .62) * 60 : 0) * -1]); }
    line(g, pts, RED, 1.8); const m = pts[25]; ring(g, m[0], m[1], 6, AMB, 1.2); txt(g, 'CLOSEST 40 m', m[0] + 10, m[1] - 8, AMB, 8.5, 'left', true);
    for (let i = 0; i < 12; i++) { g.fillStyle = GRN; g.fillRect(x0 + 10 + i * 21, yb + 10, 9, 9); } txt(g, '12 images delivered', x1, yb + 34, GRN, 8.5, 'right', true); txt(g, 'PROXIMITY LOG · INSPECTOR', 300, 18, DIM, 8, 'right');
  },
  dig(g, r) {   // the interferogram of the desert site: two passes, one colour turn per 1.5 cm
    paper(g); const X = 14, Y = 22, S = 156, im = g.createImageData(S, S), d = im.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const qx = (x / S - .5) * 2, qy = (y / S - .5) * 2, ex = (qx - .22) * 1.25, ey = qy + .12;
      let ph = .5 + 3 * Math.exp(-(ex * ex + ey * ey) * 5.5) + .1 * Math.sin(qx * 2.1 + 1) * Math.cos(qy * 1.7); const lost = r() < .05; if (lost) ph = r() * 7; else ph += (r() - .5) * .09;
      const k = lost ? .5 : .92, i = (y * S + x) * 4; d[i] = 255 * k * (.5 + .5 * Math.cos(6.2832 * ph)); d[i + 1] = 255 * k * (.5 + .5 * Math.cos(6.2832 * (ph + .333))); d[i + 2] = 255 * k * (.5 + .5 * Math.cos(6.2832 * (ph + .667))); d[i + 3] = 255; }
    const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d').putImageData(im, 0, 0); g.drawImage(c, X, Y);
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.strokeRect(X + .5, Y + .5, S - 1, S - 1);
    g.strokeStyle = 'rgba(5,9,12,.85)'; g.lineWidth = 1.6; [[38, 86, 30, 20], [42, 116, 26, 18], [30, 146, 34, 16]].forEach(b => g.strokeRect(X + b[0], Y + b[1], b[2], b[3]));   // the earth walls, where nothing moved
    txt(g, 'EARTH WALLS', X + 30, Y + 80, 'rgba(5,9,12,.9)', 7.5, 'left', true); brackets(g, X + 78, Y + 36, 62, 62, '#fff', 7);
    txt(g, 'INTERFEROGRAM \u00b7 DESERT SITE', X, 15, INK, 8.5, 'left', true);
    notes(g, 184, 40, [['PASS 1   day 20, 03:12', DIM], ['PASS 2   day 20, 04:47', DIM], ['same lane \u00b7 two passes', DIM], ['', DIM], ['3 RINGS', AMB, 9.5, true], ['4.7 cm down', AMB, 9.5, true], ['beside the walls', AMB], ['', DIM], ['one turn of colour', DIM], ['= 1.5 cm of ground', DIM]]);
  },
  name(g, r) {   // the catalogue card
    paper(g, '#0a0d10'); g.fillStyle = '#e9e4d6'; g.fillRect(18, 16, 284, 168); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; g.strokeRect(22.5, 20.5, 275, 159);
    const ink = '#1a1c1e', row = (k, v, y, bold) => { txt(g, k, 32, y, 'rgba(26,28,30,.6)', 8); txt(g, v, 118, y, ink, bold ? 11 : 9, 'left', bold); line(g, [[116, y + 4], [206, y + 4]], 'rgba(26,28,30,.25)', .5); };
    txt(g, 'CATALOGUE OF SPACE OBJECTS', 32, 36, ink, 8.5, 'left', true); line(g, [[32, 42], [290, 42]], ink, 1);
    row('OBJECT', '61702', 62, true); row('COMMON NAME', 'BOGEY', 84, true); row('OWNER', 'not stated', 104); row('LAUNCH', 'not stated', 122); row('PURPOSE', 'not stated', 140); row('SOURCE', 'operator report', 158); txt(g, 'CHIRP-01, three looks', 118, 170, 'rgba(26,28,30,.7)', 8);
    g.fillStyle = '#000'; g.fillRect(216, 54, 74, 74); chip(g, 'bogey', 'A', 4471, 0, undefined, 218, 56, 70); txt(g, 'entered day 30', 290, 142, 'rgba(26,28,30,.7)', 7.5, 'right');
  },
  gone(g, r) {   // re-entry, seen from above
    paper(g, '#01030a'); stars(g, r, 90, 120);
    const gr = g.createRadialGradient(160, 640, 440, 160, 640, 500); gr.addColorStop(0, '#061a2e'); gr.addColorStop(.9, '#14507c'); gr.addColorStop(1, 'rgba(110,190,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(160, 640, 500, 0, TAU); g.fill();
    const tr = g.createLinearGradient(60, 60, 236, 132); tr.addColorStop(0, 'rgba(255,170,60,0)'); tr.addColorStop(.7, 'rgba(255,190,90,.75)'); tr.addColorStop(1, '#fff'); line(g, [[60, 60], [236, 132]], tr, 3.2);
    [[212, 126, 2.4], [198, 112, 1.8], [224, 140, 1.6], [186, 120, 1.3], [170, 100, 1.2], [206, 136, 1.1]].forEach(f => { const fg = g.createLinearGradient(f[0] - 30, f[1] - 12, f[0], f[1]); fg.addColorStop(0, 'rgba(255,150,50,0)'); fg.addColorStop(1, 'rgba(255,220,150,.9)'); line(g, [[f[0] - 30, f[1] - 12], [f[0], f[1]]], fg, f[2]); });
    const gl = g.createRadialGradient(236, 132, 0, 236, 132, 16); gl.addColorStop(0, 'rgba(255,255,255,.95)'); gl.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = gl; g.fillRect(216, 112, 40, 40);
    txt(g, 'RE-ENTRY · 04:17 UTC', 10, 16, INK, 8); txt(g, 'open ocean · nothing recovered', 10, 192, DIM, 8); txt(g, 'OBJECT 61702', 310, 16, AMB, 8.5, 'right', true);
  }
};
const KIND = { loss: 'Insurer’s form', map: 'Change map', sight: 'Star tracker frame', station: 'Station pass log', moves: 'Orbit record', debris: 'Radar image', isar1: 'Inverse SAR, one look', jam: 'Receiver waterfall', decoy: 'Order map', dark: 'Camera and radar', escort: 'Track radar', stalker: 'Rear camera frame',
  isar3: 'Inverse SAR, four looks', quiet: 'AIS and radar', listen: 'Delivery log', port: 'Change map', cargo: 'Spot image', dig: 'Interferogram', guide: 'Ground track and convoy',
  terminals: 'RF geolocation', photo: 'Photograph and radar image', noticed: 'Proximity log', name: 'Catalogue entry', gone: 'Tracking camera frame' };

/* One exhibit, drawn fresh. A page that is not in the file yet has none. */
CC.exhibit = function (id) {
  const fn = DRAW[id]; if (!fn) return null;
  const c = document.createElement('canvas'); c.width = W * SC; c.height = H * SC; const g = c.getContext('2d'), r = rnd(977 + id.length * 131 + id.charCodeAt(0) * 17 + id.charCodeAt(id.length - 1));
  g.scale(SC, SC); g.textBaseline = 'alphabetic';
  try { fn(g, r); } catch (e) { paper(g); txt(g, 'RECORD UNREADABLE', W / 2, H / 2, DIM, 9, 'center'); }
  grain(g, r); brackets(g, 4, 4, W - 8, H - 8, 'rgba(238,244,246,.35)', 10);
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', KIND[id] || 'Exhibit');
  return { canvas: c, kind: KIND[id] || 'Exhibit' };
};
})();
