/* Chirp Chase · game.js
   Run state, rules, HUD, sound and input. The scene in gfx.js only draws what this file decides.
   The rules in one breath: image targets to fire your thruster and close on the bogey; fall too far behind and the run ends.
   One orbit is once round the planet. It has two ground stations (legs); each one banks your images and steps the difficulty up. */
(function () {
'use strict';
const { TAU, clamp, lerp, frac, rng, fmtScore } = CC.u, K = CC.K, gfx = CC.gfx, FACTS = CC.FACTS;
const $ = id => document.getElementById(id);

const store = CC.store = { best: 0, bestOrbit: 0, muted: false, ship: 'dart', mods: ['wheels'], livery: { foil: 'gold', accent: 'amber', name: 'CHIRP', num: '01' }, career: CC.newCareer(), scars: 0, all: false, camp: [0, 0, 0, 0, 0, 0, 0], daily: { day: '', best: 0 } };
const FRESH = JSON.stringify(store);   // a new player's save, for starting over
const SAVED = ['best', 'bestOrbit', 'muted', 'music', 'easy', 'file', 'cash', 'owned', 'wing', 'dmg', 'fleet', 'base', 'ship', 'mods', 'livery', 'career', 'scars', 'all', 'camp', 'daily', 'intro', 'v'];
function saveStore() { try { localStorage.setItem('chirpchase.v2', JSON.stringify(store)); } catch (e) {} }
CC.saveStore = saveStore;

const IN = CC.IN = { left: false, right: false, chirp: false, chirpEdge: false };
const G = CC.G = { mode: 'boot', paused: false, clock: 0, t: 0, s: 0, x: 0, tx: 0, vx: 0, v: K.V0, burn: 0, gap: K.START_GAP, bx: 0, bt: 0, bburn: 0, camBlend: 0, shake: 0, pulse: 0, charge: 0, charging: false, board: [], orbit: 1, lv: CC.level(1) };
/* Is this visit to a watch site a revisit that gives a change map? Normally only one orbit after the last image. The town under the volcano is the exception:
   its "before" image stays good however many orbits you take to get back to it. */
CC.siteRev = (t, st) => !!st && st.last > 0 && (st.last === t.orbit - 1 || (t.type === 'town' && st.last < t.orbit));
CC.targets = []; CC.rings = []; CC.threats = []; CC.debris = []; CC.hostiles = []; CC.crowd = [];

/* ================= sound: every effect is synthesised ================= */
const AU = { ctx: null, out: null, burnGain: null, fail: false, sil: null };
/* iPhone: Web Audio is silenced by the ring/silent switch unless the page's audio session is "playback".
   Newer iOS has navigator.audioSession; older iOS needs a silent audio element playing in a loop. (Carried over from Chirp Command.) */
function iosSession() {
  if (store.muted) return;
  try { if (navigator.audioSession) { if (navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; return; } } catch (e) {}
  if (!AU.sil && /iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document) {
    try { AU.sil = new Audio('data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA=='); AU.sil.loop = true; AU.sil.setAttribute('playsinline', ''); AU.sil.play().catch(() => { AU.sil = null; }); } catch (e) { AU.sil = null; }
  }
}
function audioInit() {
  if (AU.fail) return;
  try {
    if (!AU.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      AU.ctx = new C(); AU.out = AU.ctx.createGain(); AU.out.gain.value = store.muted ? 0 : .8; AU.lp = AU.ctx.createBiquadFilter(); AU.lp.type = 'lowpass'; AU.lp.frequency.value = 20000; AU.out.connect(AU.lp); AU.lp.connect(AU.ctx.destination);   // everything passes one filter, which closes in focus time
      const len = AU.ctx.sampleRate * 1.5, buf = AU.ctx.createBuffer(1, len, AU.ctx.sampleRate), ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      const src = AU.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const lp = AU.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      AU.burnGain = AU.ctx.createGain(); AU.burnGain.gain.value = 0;
      src.connect(lp); lp.connect(AU.burnGain); AU.burnGain.connect(AU.out); src.start();
      AU.noise = buf;
      AU.chg = AU.ctx.createOscillator(); AU.chg.type = 'sine'; AU.chgGain = AU.ctx.createGain(); AU.chgGain.gain.value = 0;
      AU.chg.connect(AU.chgGain); AU.chgGain.connect(AU.out); AU.chg.start();     // the chirp itself: pitch follows the power needle
    }
    if (CC.MUS) CC.MUS.attach(AU.ctx, AU.out);
    iosSession();
    if (AU.ctx.state === 'suspended') AU.ctx.resume();
  } catch (e) { AU.fail = true; }
}
function tone(f0, f1, dur, type, vol, delay) {
  if (!AU.ctx || AU.fail) return;
  try {
    const t = AU.ctx.currentTime + (delay || 0), o = AU.ctx.createOscillator(), g = AU.ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(AU.out); o.start(t); o.stop(t + dur + .03);
  } catch (e) {}
}
function burst(vol, dur) {
  if (!AU.ctx || AU.fail) return;
  try { const t = AU.ctx.currentTime, s = AU.ctx.createBufferSource(), g = AU.ctx.createGain(); s.buffer = AU.noise; s.loop = dur > 1; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(g); g.connect(AU.out); s.start(t); s.stop(t + dur + .05); } catch (e) {}
}
const SND = {
  fire: c => tone(500 + c * 1900, 2600, .08, 'sine', .16),
  lock: () => tone(1900, 1900, .05, 'sine', .06),
  A: () => { tone(880, 880, .1, 'triangle', .2); tone(1320, 1320, .1, 'triangle', .18, .06); tone(1760, 1760, .22, 'triangle', .18, .12); },
  B: () => { tone(880, 880, .12, 'triangle', .2); tone(1320, 1320, .16, 'triangle', .16, .07); },
  C: () => tone(520, 430, .18, 'triangle', .14),
  miss: () => tone(300, 190, .16, 'sawtooth', .05),
  reentry: () => { tone(48, 120, 4.6, 'sawtooth', .16); tone(90, 300, 4.4, 'triangle', .1, .3); for (let i = 0; i < 16; i++) tone(900 + (i * 733) % 1700, 200, .05, 'square', .05, .8 + i * .24 + (i % 3) * .05); tone(160, 30, 1.2, 'sine', .4, 4.3); },   // a rumble that climbs, crackle as it breaks up, one last thud
  stamp: () => { tone(150, 52, .2, 'sine', .34); tone(700, 180, .05, 'square', .06); tone(90, 40, .28, 'triangle', .2, .02); },   // a page goes into the file
  count: () => tone(660, 660, .09, 'square', .07),
  go: () => tone(990, 990, .3, 'square', .08),
  orbit: () => { tone(660, 660, .12, 'triangle', .14); tone(990, 990, .25, 'triangle', .14, .1); },
  downlink: n => { for (let i = 0; i < 3 + n * 2; i++) tone(1200 + (i % 4) * 300, 1200 + (i % 4) * 300, .05, 'square', .05, i * .045); tone(1568, 1568, .3, 'triangle', .16, (3 + n * 2) * .045); },
  erupt: () => { burst(.5, 1.6); tone(46, 28, 2.2, 'sawtooth', .22); tone(72, 36, 1.8, 'triangle', .16, .12); tone(120, 50, .5, 'square', .06, .05); },   // the mountain goes
  jam: () => { burst(.22, 2.6); tone(2400, 300, .5, 'sawtooth', .07); tone(60, 60, 2.4, 'square', .05, .1); },   // the receiver fills with noise
  dart: () => { tone(1700, 2600, .09, 'square', .07); tone(1700, 2600, .09, 'square', .07, .14); },
  finale: () => { [[196, 0], [247, .5], [294, 1], [392, 1.6], [494, 2.3], [587, 3.1]].forEach(([f, t]) => { tone(f, f, 7.5 - t, 'triangle', .07, t); tone(f * 2.003, f * 2.003, 6.5 - t, 'sine', .03, t + .1); }); tone(98, 98, 8, 'sine', .12); },   // a chord that keeps adding notes while the camera leaves
  launch: () => { burst(.34, 9.5); tone(38, 64, 9.5, 'sawtooth', .2); tone(55, 92, 9.5, 'triangle', .13, .2); tone(110, 150, 6, 'sawtooth', .04, .6); },   // the kick-off: nine seconds of rocket
  radio: () => { tone(2475, 2475, .11, 'sine', .035); tone(2475, 2475, .05, 'sine', .02, .16); },   // a line from the ground
  chirpDemo: () => { tone(500, 2600, .34, 'sawtooth', .05); tone(2600, 2600, .06, 'sine', .03, .5); },   // out, and the echo back
  alarm: () => { for (let i = 0; i < 3; i++) { tone(740, 740, .12, 'square', .07, i * .26); tone(988, 988, .12, 'square', .07, i * .26 + .13); } },
  warn: () => { tone(1250, 1250, .07, 'square', .09); tone(1250, 1250, .07, 'square', .09, .12); },
  beep: () => tone(1050, 1050, .05, 'square', .06),
  whoosh: () => { burst(.25, .3); tone(1600, 300, .3, 'sine', .07); },
  crash: () => { burst(.5, .35); tone(150, 38, .32, 'sine', .6); },
  duck: on => { try { if (AU.lp) AU.lp.frequency.setTargetAtTime(on ? 640 : 20000, AU.ctx.currentTime, on ? .06 : .16); } catch (e) {} },   // the world goes muffled in focus time
  focus: on => { SND.duck(on); if (on) { tone(880, 220, .28, 'sine', .16); tone(110, 42, .55, 'sine', .34); } else tone(220, 660, .22, 'sine', .1); },
  clang: () => { burst(.25, .12); tone(520, 300, .18, 'triangle', .3); tone(1240, 900, .22, 'sine', .12); },
  deploy: () => { burst(.3, .2); tone(90, 60, .5, 'sine', .35); tone(240, 520, 1.1, 'sawtooth', .05, .5); tone(520, 520, .06, 'square', .1, 1.7); },
  tag: () => { [660, 880, 1100, 1320, 1760].forEach((f, i) => tone(f, f, .28, 'triangle', .18, i * .09)); },
  lose: () => tone(330, 110, .7, 'sawtooth', .09)
};

/* ================= HUD ================= */
const UI = {}, cache = {};
let toastT = 0, hintKey = '';
/* The grade of an image, shown as one big letter over the swath: readable at speed, with one short line on why. Also a flash at the screen edge and, where the phone can, a buzz. */
function pop(grade, sub, cls) {
  const el = UI.pop; if (!el) return; el.className = ''; void el.offsetWidth;
  el.firstChild.textContent = grade || ''; el.lastChild.textContent = sub || ''; el.className = 'on g' + (grade || 'N') + (cls ? ' ' + cls : '');
  const fx = $('fx'); fx.classList.remove('gA', 'gB', 'gC'); if (grade) { void fx.offsetWidth; fx.classList.add('g' + grade); }
  try { if (navigator.vibrate && grade) navigator.vibrate(grade === 'A' ? (cls === 'perfect' ? [14, 40, 14] : 14) : grade === 'B' ? 8 : [30, 30, 30]); } catch (e) {}
}
/* The first mission's coach. It names one thing to do, and focusStep holds the clock until it is done. */
let guideKey = '';
function guideSay(key, big, small, dir) {
  const el = UI.guide; if (!el || guideKey === key) return; guideKey = key;
  if (!key) { el.className = ''; return; }
  el.querySelector('b').textContent = big; el.querySelector('span').textContent = small || ''; el.className = 'on' + (dir ? (dir > 0 ? ' right' : ' left') : '');
  $('chirpBtn').classList.toggle('want', key === 'hold'); $('chirpBtn').classList.toggle('letgo', key === 'release');
}
/* The coach for the imaging modes: which mode the next marker wants, where to put the box, when to hold. The first of each kind stops the clock; later ones only get the words. */
function guideModes(gd, clear) {
  const t = CC.targets.find(t => !t.state && !t.fake && t.need && !(t.dark && !t.rev) && !(t.rf && !t.rev) && !t.noGuide && t.s - G.s > K.SW_NEAR + 4 && (t.need !== 'scan' || t.lead));
  const site = CC.targets.find(t => !t.state && t.site && !t.noGuide && t.s - G.s > K.SW_NEAR + 4);
  if (site && site.s - G.s <= 640 && (!t || site.s < t.s)) return guideSite(gd, site, clear);
  if (!t || t.s - G.s > 640) { if (gd.note && G.t < gd.note.until) { guideSay('note' + gd.note.a, gd.note.a, gd.note.b); return 0; } return clear(); }
  const need = t.need, first = !(gd.done[need] > 0), ds = t.s - G.s, dx = t.x - (G.x + K.SW_OFF + G.sq), off = t.x - (G.tx + K.SW_OFF + G.sq), Z = CC.ZONE, slow = v => first ? 1 : v;
  if (gd.at !== t) { gd.at = t; gd.t0 = performance.now(); } else if (performance.now() - gd.t0 > 20000) { t.noGuide = true; return clear(); }
  if (G.im !== need) { guideSay('sw' + need, 'Switch to ' + need.toUpperCase(), need === 'scan' ? (t.box != null ? 'A search box. One wide sweep takes every hull in it.' : 'A cluster. One wide sweep takes all three.') : t.type === 'darkship' ? 'The ship with no name is ahead, marked violet. It needs a close look.' : t.type === 'tel' ? 'Change found: one position filled. The launcher is ahead, marked violet.' : 'A violet square wants detail.'); return slow(.5); }
  if (need === 'scan') {
    const room = Math.max(3, G.bm.half - 14.5), press = G.bm.mid + G.v * .45 + 6;
    if (G.charging) { if (G.charge >= (Z.a0 + Z.a1) / 2 - .05) { guideSay('release', 'Let go', 'One sweep takes the whole box.'); return slow(.5); } guideSay('keep', 'Keep holding', 'Let go when the needle reaches the green.'); return .45; }
    if (Math.abs(off) > room * .8) { guideSay(off > 0 ? 'aimR' : 'aimL', off > 0 ? 'Steer right' : 'Steer left', t.box != null ? 'Put your wide swath over the whole white box. One hull in it has no marker.' : 'Put your wide swath over all three markers.', off); return ds < 430 ? slow(.6) : 0; }
    if (Math.abs(dx) > room) { guideSay('wait', 'Lined up', 'Wait for the markers to reach the box.'); return ds < 430 ? slow(.5) : 0; }
    if (ds <= press) { guideSay('hold', 'Hold CHIRP', t.box != null ? 'The box is at the dashed line.' : 'The markers are at the dashed line.'); return slow(.6); }
    guideSay('wait', 'Lined up', 'Wait for the markers to reach the dashed line.'); return 0;
  }
  if (G.spotTgt === t) { guideSay('stare', 'Keep holding', 'The needle fills while you stare. Do not steer.'); return 0; }
  if (Math.abs(off) > G.bm.half * .5) { guideSay(off > 0 ? 'aimR' : 'aimL', off > 0 ? 'Steer right' : 'Steer left', 'Put the small square on the violet marker.', off); return ds < 360 ? slow(.6) : 0; }
  if (Math.abs(dx) > G.bm.half * .6) { guideSay('wait', 'Lined up', 'Wait for the violet marker to come closer.'); return ds < 360 ? slow(.5) : 0; }
  if (ds <= 196) { guideSay('hold', 'Hold CHIRP', 'Keep holding until the needle is full.'); return slow(.6); }
  guideSay('wait', 'Lined up', 'Wait for the violet marker to come closer.'); return 0;
}
/* The coach at a watch site. First visit: the baseline. A visit one orbit later: the comparison, and where the mission asks for it, from the same lane as before. */
function guideSite(gd, t, clear) {
  const st = G.sites[t.site], rev = !!(st && st.last === t.orbit - 1), lane = rev && !!G.lv.angle, ds = t.s - G.s, Z = CC.ZONE, press = G.bm.mid + G.v * .45 + 6;
  const first = !(gd.done[rev ? 'rev' : 'base'] > 0), slow = v => first ? 1 : v, what = FACTS[t.type] ? FACTS[t.type].name.toLowerCase() : 'site';
  if (gd.at !== t) { gd.at = t; gd.t0 = performance.now(); } else if (performance.now() - gd.t0 > 20000) { t.noGuide = true; return clear(); }
  if (G.im !== 'strip' && G.modesOn) { guideSay('swstrip', 'Switch to STRIP', 'The ' + what + ' is next. A watch site wants the standard pass.'); return slow(.5); }
  const want = lane ? t.x - st.dx : t.x, dx = want - (G.x + K.SW_OFF + G.sq), off = want - (G.tx + K.SW_OFF + G.sq), tol = lane ? LANE_TOL * .45 : G.bm.half * .45;   // where the middle of the swath should be
  if (G.charging) { if (ds < G.bm.near) return clear(); if (G.charge >= (Z.a0 + Z.a1) / 2 - .05) { guideSay('release', 'Let go', rev ? 'The second image of the same place.' : 'This image is the baseline.'); return slow(.5); } guideSay('keep', 'Keep holding', 'Let go when the needle reaches the green.'); return .45; }
  if (Math.abs(off) > tol && ds > K.SW_NEAR + 20) { guideSay(off > 0 ? 'aimR' : 'aimL', off > 0 ? 'Steer right' : 'Steer left', lane ? 'Same lane as last orbit: put the middle of your swath on the cyan ring.' : rev ? 'The ' + what + ' again, one orbit later. Image it to see what changed.' : 'The ' + what + '. Image it: this first image is the baseline.', off); return ds < 520 ? slow(.6) : 0; }
  if (Math.abs(dx) > tol * 1.3) { guideSay('wait', 'Lined up', 'Wait for the site to reach the dashed line.'); return ds < 520 && ds > press ? slow(.5) : 0; }
  if (ds <= press) { guideSay('hold', 'Hold CHIRP', lane ? 'You are in last orbit\'s lane.' : rev ? 'Same place, one orbit later.' : 'The site is at the dashed line.'); return slow(.6); }
  guideSay('wait', 'Lined up', 'Wait for the site to reach the dashed line.'); return 0;
}
function guideHold() {
  const gd = G.guide; if (!gd || G.mode !== 'run' || G.paused) { if (guideKey) { guideSay(''); $('chirpBtn').classList.remove('want', 'letgo'); } return 0; }
  const clear = () => { guideSay(''); $('chirpBtn').classList.remove('want', 'letgo'); return 0; };
  if (gd.done) return guideModes(gd, clear);
  if (gd.n < 2) {
    const t = CC.targets.find(t => !t.state && !t.fake && !t.noGuide && t.s - G.s > K.SW_NEAR), first = gd.n === 0; if (!t) return clear();
    if (gd.at !== t) { gd.at = t; gd.t0 = performance.now(); } else if (performance.now() - gd.t0 > 16000) { t.noGuide = true; return clear(); }   // never hold the clock for ever on one marker
    const ds = t.s - G.s, dx = t.x - (G.x + K.SW_OFF + G.sq), off = t.x - (G.tx + K.SW_OFF + G.sq), Z = CC.ZONE, press = G.bm.mid + G.v * .45 + 6;   // off: how far the place you are steering to is from the marker. press: the dashed line, where holding has to start
    if (G.charging) { if (ds < G.bm.near) return clear(); if (G.charge >= (Z.a0 + Z.a1) / 2 - .05) { guideSay('release', 'Let go', 'The needle is in the green.'); return first ? 1 : .6; } guideSay('keep', 'Keep holding', 'Let go when the needle reaches the green.'); return .45; }
    if (ds <= press && Math.abs(dx) <= G.bm.half) { guideSay('hold', 'Hold CHIRP', 'The marker is at the dashed line.'); return first ? 1 : .7; }
    if (ds < 430 && ds > press && Math.abs(off) > G.bm.half * .45) { guideSay(off > 0 ? 'aimR' : 'aimL', off > 0 ? 'Steer right' : 'Steer left', 'Put the yellow box on the marker.', off); return first ? 1 : .7; }
    if (ds < 430 && ds > press && Math.abs(dx) > G.bm.half * .55) { guideSay('wait', 'Lined up', 'Wait for the marker to reach the dashed line.'); return first ? .9 : .5; }   // the clock stays held while the satellite finishes sliding across
    if (ds < 430 && ds > press) { guideSay('wait', 'Lined up', 'Wait for the marker to reach the dashed line.'); return 0; }
    return clear();
  }
  const ring = CC.rings.find(r => !r.state);
  if (gd.ring || !ring) { if (ring && ring.state) gd.ring = true; return clear(); }
  const rs = ring.s - G.s, rx = ring.x - G.x; if (rs < 0) { gd.ring = true; return clear(); }
  if (rs < 520 && Math.abs(rx) > K.GATE_R * .5) { guideSay(rx > 0 ? 'ringR' : 'ringL', rx > 0 ? 'Steer right' : 'Steer left', 'Fly through the green ring to deliver your images.', rx); return .7; }
  if (rs < 520) { guideSay('ringOk', 'Through the ring', 'Images only count once they are on the ground.'); return 0; }
  if (gd.n >= 2 && rs > 520) { guideSay('more', 'Good. Keep imaging', 'Every image fires your thruster.'); return 0; }
  return clear();
}
function toast(big, small, cls, dur) {
  const el = UI.toast; el.className = 'on ' + (cls || '');
  el.firstElementChild.textContent = big; el.lastElementChild.textContent = small || '';
  toastT = dur || 1.2;
}
function hint(key, text) {
  if (hintKey === key) { if (text && (G.hintT += 1 / 60) > 7) UI.hint.className = ''; return; }
  hintKey = key; G.hintT = 0; UI.hint.textContent = text || ''; UI.hint.className = text ? 'on' : '';
}
function setText(el, key, val) { if (cache[key] !== val) { cache[key] = val; el.textContent = val; } }
function addChip(img, second) {
  const el = document.createElement('div'), md = img.mode && img.mode !== 'strip' ? img.mode : '', wingP = md === 'optical' || md === 'thermal'; el.className = 'chip' + (md ? ' m-' + md : '');
  const tx = document.createElement('div'), b = document.createElement('b'), pic = document.createElement('img');
  b.textContent = md === 'scan' && img.sweep > 1 ? 'Scan sweep \u00d7' + img.sweep : FACTS[img.type].name;
  tx.appendChild(b); tx.appendChild(document.createTextNode(img.type === 'bogey' ? 'Inverse SAR' : (wingP ? (md === 'optical' ? 'Optical · clear sky' : 'Thermal · heat') + (img.duo ? ' · order' : '') : (md === 'spot' ? 'Spot · ' : md === 'scan' ? 'Scan · ' : '') + 'Grade ' + img.grade) + (img.grade === 'C' ? (img.sat ? ' · saturated' : ' · noisy') : '')));
  pic.src = img.url; pic.alt = ''; el.appendChild(tx); el.appendChild(pic);
  const box = second ? $('chips2') : UI.chips; box.textContent = ''; box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 700); }, 2400);
}
function updateHud(dt) {
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) UI.toast.className = ''; }
  if (G.mode === 'title' || G.mode === 'boot' || G.mode === 'intro') return;
  const fo = G.focusOn ? 2 : (G.mode === 'run' || G.mode === 'final') ? 1 : 0; if (cache.focus !== fo) { cache.focus = fo; UI.focus.hidden = !fo; UI.focus.classList.toggle('on', fo === 2); }
  if (fo) { const fw = Math.round(Math.max(0, G.focus) / FOCUS_MAX * 100); if (cache.fw !== fw) { cache.fw = fw; UI.focusFill.style.width = fw + '%'; } }
  if (G.mis) setText(UI.goal, 'goal', (G.mis.now ? G.mis.now(G) : G.mis.short) + ' · ' + Math.min(G.goalN, G.goalOf) + '/' + G.goalOf);
  setText(UI.orbit, 'orbit', String(Math.max(1, G.orbit)));
  { const dd = CC.dmgOf(store), crit = dd.solar >= 3 || dd.radar >= 3 || dd.wheels >= 3, dn = CC.dmgTotal(store) + (crit ? 100 : 0); if (cache.dmgN !== dn) { cache.dmgN = dn; UI.dmgTag.hidden = !dn; UI.dmgTag.textContent = dn ? (crit ? 'Critical ' : 'Damage ') + (dn % 100) : ''; UI.dmgTag.classList.toggle('crit', crit); } }
  setText(UI.score, 'score', fmtScore(G.score));
  setText(UI.board, 'board', (G.board.length ? ' · ' + G.board.length + ' on board' + (G.inv && G.shop ? ' · ' + CC.money(G.board.reduce((a, i) => a + (i.eur || 0), 0)) : '') : '') + (G.tags ? ' · ' + G.tags + (G.tags > 1 ? ' tags' : ' tag') : '') + (G.wing ? ' · ' + CC.WINGS[G.wing].tag + ' ' + G.wingN : '') + (G.easy ? ' · easy' : ''));
  setText(UI.gapkm, 'gap', String(Math.max(0, Math.round(G.gap))));
  const lap = clamp(frac(G.s / K.LAP), 0, 1) * 100 | 0, far = clamp(G.gap / K.LOST_GAP, 0, 1) * 100 | 0, danger = G.gap > K.LOST_GAP * .72;
  if (cache.lap !== lap) { cache.lap = lap; UI.lapfill.style.width = lap + '%'; const tk = UI.lapbar.children; for (let i = 1; i < tk.length; i++) tk[i].style.left = ((lap + i * 100 / tk.length) % 100) + '%'; }   // the sisters, spread round the orbit, moving with you
  if (cache.far !== far) { cache.far = far; UI.gapfill.style.width = far + '%'; }
  if (cache.danger !== danger) { cache.danger = danger; UI.gapbox.classList.toggle('danger', danger); }
  const Z = CC.ZONE, zk = (Z.a0 * 100 | 0) + '|' + (Z.a1 * 100 | 0) + '|' + (Z.b0 * 100 | 0) + '|' + (Z.b1 * 100 | 0);
  if (cache.zk !== zk) { cache.zk = zk; const st = UI.chirpBtn.style, pc = v => clamp(v * 100, 0, 100).toFixed(0) + '%'; st.setProperty('--a0', pc(Z.a0)); st.setProperty('--a1', pc(Z.a1)); st.setProperty('--b0', pc(Z.b0)); st.setProperty('--b1', pc(Z.b1)); }
  { const tg = G.inRange && G.mode === 'run' ? Math.ceil(G.rangeT) : 0; if (cache.tg !== tg) { cache.tg = tg; UI.tagBtn.hidden = !tg; if (tg) UI.tagBtn.lastElementChild.textContent = tg + ' s'; } }
  const mk = G.im + '|' + G.want + '|' + (G.jammed ? 2 : G.jamOn ? 1 : 0);
  if (cache.mk !== mk) { cache.mk = mk; for (const b of UI.modeSw.children) { b.classList.toggle('on', b.dataset.m === G.im); b.classList.toggle('want', b.dataset.m === G.want && G.want !== G.im); } UI.chirpBtn.classList.toggle('jam', G.jamOn || G.jammed); UI.chirpBtn.classList.toggle('dead', G.jammed); { const fx = $('fx'); fx.classList.toggle('jam', G.jammed); } UI.chirpSub.textContent = G.jammed ? 'radar down' : G.jamOn ? 'jammed' : G.im === 'spot' ? 'hold on the target' : 'hold \u00b7 release in green'; }
  const ch = G.charge.toFixed(3), cOn = G.charging || (G.mode === 'final' && IN.chirp);
  if (cache.ch !== ch) { cache.ch = ch; UI.chirpBtn.style.setProperty('--ch', ch); }
  if (cache.cOn !== cOn) { cache.cOn = cOn; UI.chirpBtn.classList.toggle('on', cOn); }
  // bogey bracket
  const p = gfx.project(G.gap, G.bx, K.ALT + 1.5);
  const show = p.vis && (G.mode === 'run' || G.mode === 'final' || G.mode === 'count') && !(G.dark && G.gap > 70);
  if (show) {
    UI.bracket.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px)';
    UI.bracket.style.setProperty('--sz', clamp(3000 / Math.max(20, G.gap), 24, 96).toFixed(0) + 'px');
    UI.bracket.style.setProperty('--p', (G.dwell / dwellNeed()).toFixed(3));
    setText(UI.bracketTxt, 'br', G.mode === 'final' ? 'HOLD CHIRP' : G.inRange ? 'IN RANGE' : 'BOGEY');
  }
  if (cache.brShow !== show) { cache.brShow = show; UI.bracket.style.display = show ? '' : 'none'; }
  // the stalker behind you
  const st = CC.hostiles.find(h => h.kind === 'stalk' && !h.passed);
  const rear = st ? (st.st === 'chase' ? 'chase' : 'lunge') : '';
  if (cache.rear !== rear) { cache.rear = rear; UI.rear.hidden = !rear; UI.rear.className = rear; UI.rear.firstElementChild.textContent = rear === 'lunge' ? 'Evade now' : 'Stalker behind'; }
  UI.rear.style.visibility = toastT > 0 ? 'hidden' : '';   // the stalker warning shares its slot with the headlines
  if (st) setText(UI.rearTxt, 'rearTxt', rear === 'lunge' ? '' : Math.max(0, Math.round(G.s - st.s)) + ' km');
}

/* ================= game flow ================= */
function ensureLeg(n) {   // a leg is half an orbit, from one ground station to the next
  if (G.made[n]) return; G.made[n] = true;
  const o = CC.genLeg(n);
  for (const t of o.targets) { t.id = G.ids++; CC.targets.push(t); }
  for (const g of o.rings) CC.rings.push(g); for (const th of o.threats) CC.threats.push(th);
  for (const c of o.crowd || []) CC.crowd.push(c); while (CC.crowd.length && CC.crowd[0].s < G.s - 400) CC.crowd.shift();
  const s0 = (n - 1) * K.LEG, s1 = n * K.LEG; G.carry = (G.carry || []).filter(c => { if (c.s < s0 || c.s >= s1) return true; const t = cueSpot(Math.min(c.s, s1 - 420), c.x, 'darkship', -1, c.seed); t.again = c.again; return false; });
}
function resetRun() {
  Object.assign(G, { t: 0, s: -K.V0 * K.COUNT_T, x: 0, tx: 0, vx: 0, v: K.V0, burn: 0, gap: K.START_GAP, surge: 0, combo: 0, stun: 0, shake: 0, pulse: 0,
    bx: 0, bt: 0, bburn: 0, tags: 0, shed: 3, dwell: 0, finalT: 0, count: K.COUNT_T, endT: 0, shown: false, hits: 0, rams: 0, near: 0, swTone: null, lastZone: null,
    charging: false, charge: 0, cdir: 1, board: [], shots: [], delivered: [], ti: 0, ids: 0, score: 0, orbit: 0, leg: 0, lv: CC.level(1), made: {}, beepT: 0,
    rand: rng(4471), didShot: false, didCap: false, passed: 0, paused: false, lastCount: 9, lockOn: false, aligned: false,
    focus: 1, focusOn: false, focusK: 0, focusT: 0, focused: 0, teach: null, teachK: 0, wing: store.wing || null, wingN: 0, wingTold: {}, rf: 0, leads: 0, duos: 0, dmgN: 0, carry: [], upN: 0, falseLeads: 0, pings: [], sis: CC.sisters(store), base: !!store.base, handLeft: 0, fleetNew: 0, inv: { pass: 0, hand: 0, handN: 0, look: 0, lookN: 0, duo: 0, billed: 0, eur: 0, rejected: 0, unbilled: 0, late: 0, lost: 0, fees: 0, repairs: 0, extra: 0, fee: 0, net: 0 }, darkId: 0, boxDone: {}, boxTold: false, noAis: null, launchers: 0, moved: 0, offAngle: 0, ringMiss: 0, beatN: 0, hop: 0, ghost: null, easy: !!store.easy, pm: store.easy ? .5 : 1, sites: {}, changes: 0, siteTold: false, lapT0: 0,
    im: 'strip', modesOn: false, want: 'strip', bz: 0, zc: .72, spotTgt: null, spotT: 0, spotDx: 0, spotWait: false, spots: 0, multi: 0, full: 0, told: {}, jamOn: false, dark: false, sq: 0, dep: 0, fair: 0, scarN: 0, hullLeft: 0, shieldLeft: 0, decoyLeft: 0, wingLeft: 0, lasered: false, ringBest: 0, ringLost: 0, contacts: 0, unlocked: [] });
  IN.chirp = IN.chirpEdge = IN.left = IN.right = false;
  CC.targets.length = 0; CC.rings.length = 0; CC.threats.length = 0; CC.debris.length = 0; CC.hostiles.length = 0; CC.crowd.length = 0;
  Object.assign(CC.PLACES.cyclone, CC.stormAt(1)); ensureLeg(1);
  UI.chips.textContent = ''; $('chips2').textContent = ''; hint('', ''); UI.toast.className = '';
}
/* ----- imaging modes: each has its own footprint on the ground ----- */
const SPOT_T = .9, LANE_TOL = 6.5;   // how far the swath centre may sit from last orbit's lane for the two images to line up
function beamDims(m) {
  const L = CC.L;
  if (m === 'spot') return { half: Math.max(4.5, L.swHalf * .5), near: 53, far: 82, mid: 67.5 };
  if (m === 'scan') return { half: Math.min(34, L.swHalf * 2.1 * (L.has.scan ? 1.35 : 1)), near: K.SW_NEAR, far: 149, mid: 90 };
  return { half: L.swHalf, near: K.SW_NEAR, far: K.SW_FAR, mid: K.SW_MID };
}
function setMode(m, quiet) {
  if (!CC.MODE[m] || m === G.im || (m !== 'strip' && !G.modesOn)) return;
  G.im = m; G.bm = beamDims(m); gfx.setBeam(G.bm, CC.MODE[m].color);
  G.charging = false; G.charge = 0; G.spotTgt = null; G.spotT = 0; G.bz = 0;
  if (!quiet) tone(m === 'spot' ? 1320 : m === 'scan' ? 660 : 880, m === 'spot' ? 1760 : m === 'scan' ? 520 : 880, .07, 'square', .08);
}
function showModes(on) { G.modesOn = on; UI.modeSw.hidden = !on; }
function setLoadout() {
  const L = CC.applyLoadout(store); gfx.setShip(); G.im = 'strip'; G.bm = beamDims('strip'); gfx.setBeam(G.bm, CC.MODE.strip.color);
  UI.chirpBtn.style.setProperty('--a0', CC.ZONE.a0 * 100 + '%'); UI.chirpBtn.style.setProperty('--a1', CC.ZONE.a1 * 100 + '%');
  return L;
}
/* ----- modes: Operations is the endless run, Daily orbit is one seeded course a day, Campaign is seven short missions ----- */
let RUN = { kind: 'ops', mi: 0 };
const today = () => { const d = new Date(), p = n => (n < 10 ? '0' : '') + n; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
const daySeed = day => { let h = 7; for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) % 1000003; return h * 13; };
/* three stars, the unearned ones dimmed: an outlined star reads as a full one at a glance */
function setStars(el, n) { el.textContent = ''; el.setAttribute('aria-label', n + ' of 3 stars'); for (let i = 0; i < 3; i++) { const s = document.createElement('span'); s.textContent = '\u2605'; s.className = i < n ? 'st on' : 'st'; el.appendChild(s); } }
function begin(kind, mi) { RUN = { kind, mi: mi || 0 }; startRun(); }
function paceLabel() {
  for (const b of $('pace').querySelectorAll('button')) b.classList.toggle('on', (b.dataset.e === '1') === !!store.easy);
  $('paceNote').textContent = store.easy ? 'Everything at three-quarter speed, a slower bogey, a wider green band. Half points.' : 'Full speed, full points.';
}
function openModes() {
  if (G.mode !== 'title' && G.mode !== 'fail') return;
  audioInit(); if (G.mode === 'fail') toTitle();
  const d = store.daily, el = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };
  paceLabel();
  $('mOpsBest').textContent = store.best ? fmtScore(store.best) : '';
  $('mDailyBest').textContent = d.day === today() && d.best ? fmtScore(d.best) : 'New today';
  [['mOps', 'ops', 'The endless chase. Harder at every ground station.'], ['mDaily', 'daily', 'One course a day, the same on every try.']].forEach(([id, key, text]) => { const b = $(id), ok = CC.has(store, key); b.classList.toggle('locked', !ok); b.setAttribute('aria-disabled', ok ? 'false' : 'true'); b.querySelector('small').textContent = ok ? text : CC.lockText(key); });
  $('mReset').querySelector('small').textContent = 'Erase progress and begin again from the first flight.';
  const list = $('mList'); list.textContent = '';
  CC.MISSIONS.forEach((m, i) => {
    const open = i === 0 || store.camp[i - 1] > 0 || store.camp[i] > 0 || store.all, b = document.createElement('button'), sp = document.createElement('span');
    b.className = 'mode mrow' + (open ? '' : ' locked'); b.disabled = !open;
    sp.appendChild(el('b', m.name)); sp.appendChild(el('small', open ? m.short : 'Finish ' + CC.MISSIONS[i - 1].name + ' first'));
    const em = document.createElement('em'); setStars(em, store.camp[i] || 0);
    b.appendChild(el('i', i + 1)); b.appendChild(sp); b.appendChild(em);
    if (CC.ACTS[i]) list.appendChild(el('h3', CC.ACTS[i]));
    b.addEventListener('click', () => openBrief(i)); list.insertBefore(b, null);
  });
  const found = CC.fileFound(store).length, can = CC.FILE.filter(e => !e.blank).length;
  $('mFileN').textContent = found + ' / ' + CC.FILE.length; { const nx = CC.MISSIONS.findIndex((m, i) => m.act && !(store.camp[i] > 0)); $('mFileSub').textContent = (found ? '' : 'Empty. Nobody has asked yet. ') + (nx >= 0 ? 'Next lead: ' + CC.MISSIONS[nx].name + '.' : 'Every written lead followed. Act 3 is not written yet.'); }
  CC.quietVol = false; $('title').hidden = true; $('brief').hidden = true; $('file').hidden = true; $('modes').hidden = false; $('modes').scrollTop = 0;
}
/* The card before a campaign mission: the story so far (Act 1), how to fly it, what counts. */
let briefFor = 0;
function openBrief(i) {
  if (G.mode === 'fail') toTitle(); if (G.mode !== 'title') return;
  const m = CC.MISSIONS[i]; briefFor = i; audioInit(); CC.quietVol = !!m.arc;   // behind the Ash briefing the mountain is still asleep
  $('bfEyebrow').textContent = (m.act ? 'Act ' + m.act + ' · Day ' + m.day + ' · ' : m.epi ? 'Epilogue · Day ' + m.day + ' · ' : '') + 'Mission ' + (i + 1);
  if (m.scene != null) { Object.assign(CC.PLACES.cyclone, CC.stormAt(1)); G.s = m.scene * K.LAP; }   // the planet behind the card turns to where this mission happens
  $('bfTitle').textContent = m.name; $('bfStory').textContent = m.story || ''; $('bfStory').hidden = !m.story; $('bfIntro').hidden = i !== 0;   // the first mission's sheet is where the kick-off can be watched again
  $('bfHow').textContent = m.brief; $('bfGoal').textContent = (m.client ? 'Customer: ' + m.client + '. ' : '') + 'Objective: ' + m.short + '. ' + m.three + (store.easy ? ' Easy is on.' : '');
  $('title').hidden = true; $('modes').hidden = true; $('file').hidden = true; $('brief').hidden = false; $('brief').scrollTop = 0;
}
/* A finding's exhibit: the record that proved it, with its number, what kind of record it is and the day it was filed. */
function exhibitFig(e, i, stamp) {
  const ex = CC.exhibit && CC.exhibit(e.id); if (!ex) return null;
  const f = document.createElement('figure'), cap = document.createElement('figcaption'), n = document.createElement('b'), k = document.createElement('span');
  f.className = 'exh'; n.textContent = 'Exhibit ' + (i < 9 ? '0' : '') + (i + 1); k.textContent = ex.kind + (e.day ? ' · day ' + e.day : ''); cap.appendChild(n); cap.appendChild(k); f.appendChild(ex.canvas); f.appendChild(cap);
  return f;
}
function openFile() {
  const found = CC.fileFound(store), list = $('flList'), open = CC.FILE.filter(e => !e.blank).length; list.textContent = '';
  $('flStatus').textContent = (found.length ? found.length + ' of ' + CC.FILE.length + ' pages. ' : 'No pages yet. ') + (found.indexOf('name') >= 0 ? 'It has a number and a name. Case closed.' : 'Identification: not yet possible.');
  { const c = store.career, pic = $('flImg'), cap = $('flCap'), rt = c.runTags || 0;   // the one picture that matters, as sharp as you have managed to get it
    pic.hidden = !c.tags; if (c.tags) pic.src = CC.sarChip('bogey', rt >= 4 ? 'A' : rt >= 2 ? 'B' : 'C', 4471, false);
    cap.textContent = !c.tags ? 'No image of it yet. Close to 36 km and hold the beam on it.' : rt >= 4 ? 'Inverse SAR, four looks. As sharp as it gets from here.' : 'Inverse SAR. More tags in one run sharpen it.'; }
  CC.FILE.forEach((e, i) => {
    const d = document.createElement('div'), tx = document.createElement('div'), b = document.createElement('b'), p = document.createElement('p'), has = found.indexOf(e.id) >= 0, fig = has ? exhibitFig(e, i) : null;
    d.className = 'page' + (has ? (fig ? ' has' : '') : ' blank'); b.textContent = has ? (e.day ? 'Day ' + e.day + ' · ' : '') + e.t : e.blank ? e.t : 'Blank page'; p.textContent = has ? e.line : e.blank || e.how;
    if (fig) { const bt = document.createElement('button'); bt.className = 'exbtn'; bt.setAttribute('aria-expanded', 'false'); bt.setAttribute('aria-label', 'Exhibit ' + (i + 1) + ': ' + e.t + '. Enlarge'); bt.appendChild(fig);
      bt.addEventListener('click', () => { const on = d.classList.toggle('open'); bt.setAttribute('aria-expanded', on ? 'true' : 'false'); }); d.appendChild(bt); }
    else if (!has) { const n = document.createElement('div'); n.className = 'noex'; n.textContent = '?'; n.setAttribute('aria-hidden', 'true'); d.appendChild(n); }
    tx.appendChild(b); tx.appendChild(p); d.appendChild(tx); list.appendChild(d);
  });
  $('modes').hidden = true; $('file').hidden = false; $('file').scrollTop = 0;
}
function closeModes() { $('modes').hidden = true; $('title').hidden = false; }
function startRun() {
  G.noUnfold = false;   // only a run that follows straight on from the kick-off skips the unfolding
  const mis = RUN.kind === 'camp' ? CC.MISSIONS[RUN.mi] : null;
  CC.lend = mis && mis.wing ? mis.wing : null;   // some missions lend you a wingman for the job
  G.trk = mis && mis.tricks ? { jamNext: 1e9, warn: 0, jam: 0, dartNext: 1, darts: [], shellDue: false, hits: 0 } : null; G.jammed = false; G.shellOff = false;   // The long chase: this bogey answers every tag with something new
  CC.arc = mis && mis.arc ? { blown: false, seen: false, vent: false, base: false, dmg: false, flow: 0, s0: 0, s1: 0, hold: 0, blowT: 0 } : null;   // the eruption: what has been brought back so far decides what waits at the volcano next orbit
  audioInit(); setLoadout();
  CC.seed = RUN.kind === 'daily' ? daySeed(today()) : mis ? 500 + RUN.mi * 101 : 0;
  CC.levelHook = mis ? (n, base) => { const lv = mis.level(n, base); lv.intro = ''; return lv; } : null;
  resetRun(); showModes(false); G.bm = beamDims('strip'); gfx.setBeam(G.bm, CC.MODE.strip.color); G.rand = rng(4471 + CC.seed); G.kind = RUN.kind; G.mis = mis; G.mi = RUN.mi; G.outcome = ''; G.day = today(); G.next = null; G.goalN = 0; G.goalOf = 1;
  G.finK = 0; G.finT = 0; $('finale').hidden = true; $('intro').hidden = true; G.noUnfold = false; G.inRange = false; G.rangeT = 0; G.sights = 0; G.letGo = 0; G.rangeTold = false;
  G.mode = 'count'; G.burnedUp = false; G.flashed = false; G.burnT = 0; G.failWhy = ''; G.keys0 = CC.ownedKeys(store); G.feat0 = CC.openNow(store); G.shop = CC.has(store, 'shop');
  if (CC.lend) G.wing = CC.lend;
  /* The first flights run slow. The first mission also stops the clock at each step until you have done it. */
  G.pace = mis ? ([.62, .7, .8, .9][RUN.mi] || 1) : (store.career.runs < 2 && !store.all ? .85 : 1);
  G.guide = mis && RUN.mi === 0 ? { n: 0, ring: false } : mis && ['Spotlight', 'Wide area', 'Dark fleet', 'Change watch', 'Hide and seek'].indexOf(mis.name) >= 0 ? { done: { scan: 0, spot: 0, base: 0, rev: 0 } } : null; G.guideK = 0; guideSay('');   // the missions that teach Spot, Scan and the dark fleet get the same coach
  $('title').hidden = true; $('modes').hidden = true; $('results').hidden = true; $('pause').hidden = true; $('hud').hidden = false; $('brief').hidden = true; $('file').hidden = true;
  UI.goal.hidden = !mis; $('hud').classList.toggle('mis', !!mis);
  { const bar = UI.lapbar; while (bar.children.length > 1) bar.removeChild(bar.lastChild); for (let i = 0; i < G.sis; i++) { const e = document.createElement('span'); e.className = 'tk'; bar.appendChild(e); } cache.lap = -1; }   // one tick per sister on the orbit bar
  gfx.resize(); SND.deploy();
}
function openHangar() {
  if (G.mode !== 'title' && G.mode !== 'fail') return;
  audioInit(); G.mode = 'hangar'; G.paused = false;
  $('title').hidden = true; $('results').hidden = true; $('hud').hidden = true;
  CC.hangar.show(); gfx.resize();
}
CC.flow = { leaveHangar(fly) { setLoadout(); if (fly) startRun(); else toTitle(); gfx.resize(); } };
function toTitle() {
  if (CC.lend) { CC.lend = null; gfx.setShip(); }   // a borrowed wingman goes back after the mission
  G.mode = 'title'; G.paused = false; G.charging = false; G.charge = 0; G.board = []; CC.quietVol = false; $('finale').hidden = true;
  CC.targets.length = 0; CC.rings.length = 0; CC.debris.length = 0; CC.hostiles.length = 0; CC.crowd.length = 0;
  Object.assign(CC.PLACES.cyclone, CC.stormAt(1)); G.orbit = 1;
  G.s = CC.PLACES.cyclone.f * K.LAP - 120; G.clock0 = G.clock;
  $('title').hidden = false; $('modes').hidden = true; $('results').hidden = true; $('pause').hidden = true; $('hud').hidden = true; $('brief').hidden = true; $('file').hidden = true;
  $('bestLine').textContent = store.best ? 'Your best: ' + fmtScore(store.best) + ', reaching orbit ' + store.bestOrbit + '.' + (CC.sisters(store) ? ' Constellation of ' + (CC.sisters(store) + 1) + '.' : '') : 'Orbital mechanics simplified without mercy.';
}
/* The soundtrack follows the game: the polka for the title, Operations and the Daily orbit, faster at every ground station;
   the calm theme in the hangar and on most missions; the driving one on the tense missions. Focus time drags the tempo down with it. */
function music() {
  const M = CC.MUS; if (!M || !AU.ctx || AU.fail) return;
  if (store.muted || store.music === false || document.hidden) { if (M.now) M.stop(); return; }
  let tr = 'polka', bpm = 132, lv = 1; const m = G.mode;
  if (m === 'hangar') { tr = 'orbit'; bpm = 96; }
  else if (m === 'intro') { tr = 'orbit'; bpm = 84; lv = .5; }   // the kick-off: the calm theme, quietly, under the rocket
  else if (m === 'count' || m === 'run' || m === 'final') {
    if (G.mis) { tr = G.mis.slow ? 'polka' : G.mis.tense ? 'boss' : 'orbit'; bpm = G.mis.slow ? 88 : G.mis.tense ? 150 : 100; }
    else bpm = Math.min(208, 132 + (Math.max(1, G.leg) - 1) * 7) + (G.gap > K.LOST_GAP * .8 ? 8 : 0);
    bpm *= 1 - .36 * Math.max(G.focusK || 0, (G.teachK || 0) * .8);
    if (G.paused) lv = .3;
  }
  M.play(tr, Math.round(bpm), lv);
}
function musicLabel() { const t = store.music === false ? 'Music off' : 'Music on'; $('musicBtn').textContent = t; $('musicBtn2').textContent = t; }
function setPaused(p) {
  if (G.mode !== 'run' && G.mode !== 'final' && G.mode !== 'count') return;
  G.paused = p; $('pause').hidden = !p;
  if (p) { IN.chirp = IN.left = IN.right = false; if (AU.burnGain) AU.burnGain.gain.value = 0; if (AU.chgGain) AU.chgGain.gain.value = 0; }
}
function flashHit() { const fx = $('fx'); fx.classList.remove('hit'); void fx.offsetWidth; fx.classList.add('hit'); try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) {} }
/* A new leg starts at every ground station: the threat level steps up. Every second leg is a new orbit: the weather has moved on. */
function newLeg(k) {
  const o = Math.ceil(k / 2), fresh = o !== G.orbit, L = CC.L;
  G.leg = k; G.lv = CC.level(k); ensureLeg(k); G.lasered = false;
  G.ownAt = G.base && !G.mis && !G.lv.mobile ? (k - .5) * K.LEG : 0;   // your own dish hears you mid-way, wherever you fly
  if (G.sis) { G.handLeft = CC.FLEET.hand * G.sis; if (k > 1) { const p = CC.FLEET.pass * G.sis; G.inv.pass += p; G.fleetNew += p; } }   // every station pass, each sister has delivered its own orders
  G.hullLeft = L.hull; G.shieldLeft = L.shield; G.decoyLeft = L.has.decoy ? 1 : 0; G.wingLeft = L.has.wingman ? 2 : 0;   // contact with a ground station resets the airframe's protections
  if (!G.modesOn && (G.lv.spot || G.lv.scan || G.lv.modes)) showModes(true);
  if (G.tags >= 2) {   // the bogey has learned to plant decoy markers
    for (let i = 0; i < (G.tags >= 4 ? 2 : 1); i++) for (let tries = 0; tries < 8; tries++) {
      const s = ((k - 1) + .22 + G.rand() * .62) * K.LEG;
      if (CC.targets.some(t => Math.abs(t.s - s) < 110) || CC.rings.some(g => Math.abs(g.s - s) < 160)) continue;
      CC.targets.push({ id: G.ids++, s, x: (G.rand() * 2 - 1) * 26, type: 'vessel', ex: -1, fake: true, event: false, state: null, inSw: false, fx: 0, seed: 1 }); break;
    }
    CC.targets.sort((a, b) => a.s - b.s);
  }
  if (!fresh) { if (!G.mis) toast('Level ' + k, G.lv.intro, 'cool', 2.6); return; }
  G.orbit = o; Object.assign(CC.PLACES.cyclone, CC.stormAt(o));
  const lap = o > 1 ? 'Orbit ' + (o - 1) + ' done in ' + (G.t - G.lapT0).toFixed(0) + ' s. ' : ''; G.lapT0 = G.t;
  if (G.mis) toast(o === 1 ? G.mis.name : 'Orbit ' + o, o === 1 ? G.mis.short : G.mis.now ? G.mis.now(G) + '.' : lap, 'cool big', o === 1 ? 3.4 : G.mis.now ? 3.2 : 2.4);
  else toast('Orbit ' + o, lap + G.lv.intro, 'cool big', o === 1 ? 3.4 : 3);
  if (o > 1) { SND.orbit(); UI.orbit.classList.remove('pop'); void UI.orbit.offsetWidth; UI.orbit.classList.add('pop'); }
}

/* ----- debris shed by the bogey ----- */
function shedDebris() {
  const lv = G.lv, r = G.rand, bs = G.s + G.gap;
  G.shed = lv.shed * (.75 + r() * .5);
  const slots = [-18, -9, 0, 9, 18], n = 1 + (r() * lv.shedMax | 0);
  for (let i = 0; i < n; i++) {
    const off = slots.splice(r() * slots.length | 0, 1)[0];
    let x = clamp(G.bx + off, -K.XMAX - 4, K.XMAX + 4);
    for (const t of CC.targets) if (!t.state && Math.abs(bs - (t.s - K.SW_MID)) < 70 && Math.abs(x - (t.x - K.SW_OFF)) < 6) x += x > t.x - K.SW_OFF ? 9 : -9;   // never park debris where a shot is flown from
    for (const g of CC.rings) if (!g.state && Math.abs(bs - g.s) < 60 && Math.abs(x - g.x) < K.GATE_R + 3) x += x > g.x ? 12 : -12;                           // nor inside the ring
    const sz = 1.7 + r() * .9;
    CC.debris.push({ id: G.ids++, s: bs - 4 - i * 7, x, alt: K.ALT + (r() - .5), r: sz, sx: sz * (.7 + r() * .6), sy: sz * (.7 + r() * .6), sz: sz * (.7 + r() * .6), spin: 1 + r() * 3, passed: false, gone: false });
  }
}
function knock(stun, big, small) {
  G.stun = stun; G.surge *= .5; G.combo = 0; G.shake = 1.2; flashHit();   // a hit costs half the burn you had left, not all of it: what it really costs is hardware toast(big, small, 'bad', 1.2); SND.crash();
}

/* ----- hostile satellites ----- */
function spawnThreat(th) {
  if (th.k === 'int') {
    let fooled = false;
    const wall = G.lv.intWall && (th.n || 1) > 1, gap = G.lv.intWall || 0, gid = wall ? ++G.ids : 0;   // a wall: they arrive abreast and each takes its own line, so the way out is a gap, not a side
    for (let i = 0; i < (th.n || 1); i++) { const h = { kind: 'int', id: G.ids++, s: G.s + 900 + i * (wall ? 14 : 110), x: clamp(G.x + (G.rand() * 2 - 1) * 26 + (i ? 16 : 0), -K.XMAX, K.XMAX), commit: false, passed: false, off: wall ? (i - ((th.n || 1) - 1) / 2) * gap : 0, grp: gid }; if (G.decoyLeft > 0) { G.decoyLeft--; h.off = G.x > 0 ? -16 : 16; fooled = true; } CC.hostiles.push(h); }
    toast('Interceptor', fooled ? (th.n > 1 ? 'One took the decoy. Stay off the other red line.' : 'It took the decoy. Hold your lane.') : wall && th.n > 2 ? 'Three abreast. Take the gap between two red lines.' : wall ? 'Two abreast. Go between them or well clear.' : th.n > 1 ? 'Two, head-on. Stay off their red lines.' : 'Head-on. Stay off its red line.', fooled ? 'cool' : 'bad', 1.5); SND.alarm();
  } else {
    CC.hostiles.push({ kind: 'stalk', id: G.ids++, s: G.s - 170, x: G.x, st: 'chase', t: 0, lockX: 0, passed: false, rise: 0 });
    toast('Stalker behind', 'It lunges when it is close. Sidestep then.', 'bad', 2); SND.alarm();
  }
}
function ram() {
  G.scarN++;
  if (G.hullLeft > 0) { G.hullLeft--; G.shake = .7; toast('Armour held', 'Rammed, and the petals took it.', 'cool', 1.2); SND.clang(); return; }
  G.rams++; const lost = G.board.length > 0; if (lost) { G.inv.lost++; G.board.pop(); }
  knock(.75, 'Rammed', lost ? 'An image was knocked off board.' : 'The gap is opening.'); damage(1, true);
}
function nearMiss() { G.near++; G.score += 150 * G.leg * G.pm; G.surge = Math.min(4, G.surge + .2); toast('Near miss', '+' + fmtScore(150 * G.leg * G.pm), 'cool', .8); SND.whoosh(); }
function updHostiles(dt) {
  for (let i = CC.hostiles.length - 1; i >= 0; i--) {
    const h = CC.hostiles[i];
    if (h.kind === 'int') {   // head-on: homes in on you, then commits to a line a moment before it arrives
      h.s -= 140 * dt; const ds = h.s - G.s;
      if (!h.commit) { const hv = G.lv.intHome || 22; h.x += clamp(G.x + h.off - h.x, -hv * dt, hv * dt); if (ds / (G.v + 140) < (G.lv.intCommit || .7)) { h.commit = true; SND.warn(); if (h.grp) for (const o of CC.hostiles) if (o.grp === h.grp) o.commit = true; } }   // a wall commits as one, so the gap you see is the gap you get
      if (!h.passed && ds <= 1.5) { h.passed = true; const dx = Math.abs(h.x - G.x); if (dx < 4.2) ram(); else if (dx < 7.5) nearMiss(); }
      if (ds < -80) CC.hostiles.splice(i, 1);
    } else if (h.st === 'chase') {   // from behind: closes steadily, falls back while your thruster fires
      h.s += (K.V0 * G.lv.speed + 30) * dt; h.x += clamp(G.x - h.x, -30 * dt, 30 * dt);
      const ds = h.s - G.s;
      G.beepT -= dt; if (G.beepT <= 0) { G.beepT = lerp(.14, .8, clamp(-ds / 170, 0, 1)); SND.beep(); }
      if (ds < -270) { CC.hostiles.splice(i, 1); toast('Stalker shaken', '', 'cool', 1); }
      else if (ds > -13) { h.st = 'lunge'; h.t = .75; h.lockX = G.x; SND.warn(); toast('Evade', 'Sidestep now.', 'bad', .9); }
    } else if (h.st === 'lunge') {   // it has picked your lane: you have a moment to leave it
      h.t -= dt; h.s = G.s - 13; h.x += (h.lockX - h.x) * Math.min(1, dt * 10);
      if (h.t <= 0) h.st = 'dash';
    } else {
      h.s += (G.v + 230) * dt; h.x = h.lockX; if (h.passed) h.rise += 30 * dt;
      const ds = h.s - G.s;
      if (!h.passed && ds >= 0) { h.passed = true; if (Math.abs(h.lockX - G.x) < 4.2) ram(); else nearMiss(); }
      if (ds > 520) CC.hostiles.splice(i, 1);
    }
  }
}

/* ----- imaging, downlink and tagging the bogey ----- */
function fireChirp() {
  const c = G.charge, L = CC.L, scan = G.im === 'scan'; let z = CC.zone(c);
  if (z === 'C' && L.has.ai) z = 'B';            // on-board AI rescues a bad release
  if (z === 'A' && scan) z = 'B';                // a scan trades resolution for width
  G.charging = false; G.charge = 0; G.pulse = 1; G.lastZone = z; G.didShot = true; SND.fire(c);
  const hit = CC.targets.filter(t => t.inSw && !t.state);
  if (!hit.length) { if (store.career.images < 40 || G.guide) pop('', 'Nothing in the swath', 'miss'); return; }
  if (scan) {                                    // one chirp takes everything in the wide swath
    const quiet = hit.filter(t => t.dark && !t.rev);   // a hull with no transponder: the sweep finds it and cues a closer look a little further on
    if (quiet.length) {
      for (const t of quiet) { t.rev = true; G.boxDone[t.box] = true; G.noAis = { s: t.s, x: t.x, t: G.t }; cueSpot(t.s + 620, clamp(t.x + (G.rand() * 2 - 1) * 5, -24, 38), 'darkship', -1, (t.seed || 1) + 3); }   // far enough ahead to change mode and lane without hurry

    }
    const seen = hit.filter(t => !t.fake).sort((a, b) => a.x - b.x), real = seen.length;
    const pano = real ? CC.sarChip(seen[0].type, z, seen[0].seed, c > CC.ZONE.b1, 0, 'scan', seen.map(t => t.type)) : null;   // one wide image for the whole sweep
    hit.forEach((t, i) => capture(t, z, c, { scan: true, url: pano, n: real, quiet: i > 0 || hit.length > 1 }));
    if (real >= 2) pop(z, 'Sweep \u00d7' + real, z === 'C' ? 'bad' : '');
    if (G.guide && G.guide.done && real >= 2) { G.guide.done.scan++; if (quiet.length) G.guide.note = { until: G.t + 2.4, a: 'One hull has no name', b: 'It was not transmitting. A violet marker appears ahead: that is the ship.' }; }
    if (real >= 2) { G.multi++; if (real >= 3) G.full++; toast('Sweep \u00d7' + real, 'One chirp, ' + real + ' images at grade ' + z + '.', 'good', 1.4); if (z !== 'C') SND.A(); }
    if (quiet.length) { toast('No AIS', 'Three hulls, two names. One ship is not transmitting: SPOT the violet marker ahead.', 'bad', 3); SND.alarm(); }
    else if (seen.some(t => t.ais && !G.boxDone[t.box])) toast('Sweep', 'Every hull in that sweep has a name. The box was wider than your sweep.', 'cool', 2.2);
    return;
  }
  let best = null, bd = 1e9;
  for (const t of hit) { const dd = Math.abs(t.s - G.s - G.bm.mid); if (dd < bd) { bd = dd; best = t; } }
  capture(best, z, c);
}
/* Spot mode: hold CHIRP with a marker in the small square and the beam stares at it. The needle fills instead of swinging;
   full is grade A, letting go early gives less. You have to hold your lane the whole time. */
function spotStep(dt) {
  IN.chirpEdge = false;
  const bm = G.bm, lane = G.x + K.SW_OFF + G.sq; let t = G.spotTgt;
  if (t && (t.state || t.s - G.s < -32)) t = G.spotTgt = null;   // the beam swings back to keep staring as you pass over, like a real spotlight collect
  if (!IN.chirp) {
    if (t && G.spotT > .2) capture(t, G.spotT / SPOT_T >= .6 ? 'B' : 'C', .5, { spot: true });
    G.spotTgt = null; G.spotT = 0; G.spotWait = false; G.charging = false; G.charge = 0; G.bz = 0; return;
  }
  if (G.spotWait) return;
  if (!t) for (const c of CC.targets) { const ds = c.s - G.s; if (c.state || ds < K.SW_NEAR + 4 || ds > 200) continue; if (Math.abs(c.x - lane) <= bm.half * (c.wide || 1)) { t = G.spotTgt = c; G.spotT = 0; G.spotDx = 0; SND.lock(); } break; }   // 'wide': a vent or a town is a bigger thing to stare at than a ship
  if (t) {
    const dx = Math.abs(t.x - lane);
    if (dx <= bm.half * (t.wide || 1)) { G.spotT += dt * Math.max(1, G.v / K.V0); G.spotDx = Math.max(G.spotDx, dx); G.pulse = Math.max(G.pulse, .45); }   // a stare is a stretch of orbit, not a stretch of time: fly faster and it fills faster else G.spotT = Math.max(0, G.spotT - dt * 1.6);
    G.bz = t.s - G.s - bm.mid;
    if (G.spotT >= SPOT_T) { G.lastZone = 'A'; G.pulse = 1; SND.fire(.8); capture(t, 'A', .72, { spot: true }); G.spotTgt = null; G.spotT = 0; G.spotWait = true; G.bz = 0; t = null; }
  }
  G.charging = !!t; G.charge = t ? G.spotT / SPOT_T : 0;
}
/* ---------- what an image is worth, in thousands of euros. Only an ordered image pays, and only once it is on the ground.
   Grade A pays in full, B 60%, C is rejected. Nobody ordered a picture of the bogey or of a decoy. ---------- */
function priceOf(t, grade, o, chg) {
  if (t.fake || t.type === 'bogey' || grade === 'C') return 0;
  let p = o.wing ? .6 : o.spot ? 3 : o.scan ? .5 : 1;
  if (t.event) p *= 2; if (t.site) p = chg ? 2.5 : 1; if (t.type === 'town') p = chg ? 6 : 3; if (t.type === 'darkship') p = 4; if (t.type === 'tel') p = 5; if (t.type === 'convoy') p = 1.5; if (t.type === 'emitter') p = t.rfk === 'up' ? 2 : 0;
  return p * (grade === 'A' ? 1 : .6);
}
const FEE = { big: .3, small: .1 };
/* A hit that nothing absorbed. Nearly half the time it breaks something: the system is worse from this moment, shows it, and stays that way until the hangar repairs it. */
/* The end of a satellite that took one hit too many: attitude control goes, it drops into the air and burns. The run is over. The insurer replaces the airframe, less an excess. */
function burnUp(k) {
  if (G.mode !== 'run' && G.mode !== 'final') return;
  G.inRange = false;
  G.mode = 'burn'; G.burnT = 0; G.burnedUp = true; G.focusOn = false; G.teach = null; G.guide = null; guideSay(''); G.charging = false; G.charge = 0; G.surge = 0; IN.chirp = IN.left = IN.right = false; hint('', '');
  toast('Loss of vehicle', (k && CC.DMG[k] ? CC.DMG[k].name + ' took a hit it had nothing left for. ' : 'Attitude control is gone. ') + 'It is coming down.', 'bad mid', 3.4); SND.duck(false); SND.reentry();
}
/* A hit that nothing absorbed breaks something, every time: one level for a fragment, two for something that rammed you on purpose. Which system is luck.
   Each system has three levels to give. Hit one that has none left and the satellite is lost: so the danger climbs with every hit instead of waiting at the far end.
   A hit costs less distance than it used to and more hardware: losing the bogey and losing the satellite are now about as likely as each other. (Easy: four hits in ten are scrapes.) */
function damage(n, sure) {
  if (!CC.has(store, 'damage')) return;
  if (G.rand() > (sure ? (G.easy ? .6 : 1) : (G.easy ? .45 : CC.DMG_P))) return;   // a ramming always breaks something; a fragment usually does
  const d = CC.dmgOf(store), k = ['solar', 'radar', 'wheels'][(G.rand() * 3) | 0], L = CC.L;
  if ((d[k] || 0) >= 3) { burnUp(k); return; }
  const add = Math.min(n || 1, 3 - (d[k] || 0)), f = Math.pow(1 - CC.DMG[k].k, add); d[k] = (d[k] || 0) + add; G.dmgN += add;
  if (k === 'solar') L.thrust *= f; else if (k === 'wheels') L.latV *= f; else { L.swHalf *= f; G.bm = beamDims(G.im); gfx.setBeam(G.bm, CC.MODE[G.im].color); }
  if (gfx.ship && gfx.ship.setDamage) gfx.ship.setDamage(d);
  if (d[k] >= 3) toast(CC.DMG[k].name + ' critical', 'Level 3 of 3. One more hit there and the satellite is lost.', 'bad', 3.2);
  else toast(CC.DMG[k].name + ' damaged', CC.DMG[k].eff.split(':')[0] + '. Level ' + d[k] + ' of 3, until the hangar repairs it.', 'bad', 2.6);
}
/* ---------- the wingman: a second small satellite just behind you with another kind of sensor. It looks at each marker as you pass over it. ---------- */
const WARM = CC.WARM, EMIT = CC.EMIT;
function wingSay(k, title, sub) { if (G.wingTold[k]) return; G.wingTold[k] = true; toast(title, sub, 'cool', 2.6); }
/* The constellation at work. A marker you missed, or took at a grade nobody pays for, goes to the next sister while it still has room: the customer gets a plain image, late, at half price. */
function handOff(t, missed) {
  if (!G.sis || G.handLeft <= 0 || t.fake || t.type === 'bogey') return '';
  const v = priceOf(t, 'B', {}, 0) * CC.FLEET.share; if (!v) return ''; G.handLeft--; G.inv.hand += v; G.inv.handN++; G.fleetNew += v; t.handed = true;
  if (!G.told.hand) { G.told.hand = true; G.sayLater = { at: G.t + (missed ? .9 : 1.5), a: 'Handed off', b: 'The next sister takes it, ' + Math.round(95 / (G.sis + 1)) + ' min behind you. Half price.' }; }
  return '';
}
/* Something worth watching, imaged well: every sister looks again as it comes over. The first extra look pays most; on a watch site it is the change map, without waiting an orbit. */
function secondLook(t, img, chg) {
  if (!G.sis || !img.eur) return ''; const watch = t.site || t.event || t.type === 'darkship' || t.type === 'tel' || t.type === 'convoy'; if (!watch) return '';
  let v = img.eur * CC.lookSum(G.sis); const base = t.site && !chg;
  if (base) v += 1.5 * (img.grade === 'A' ? 1 : .6) - img.eur * CC.FLEET.look(0);   // the baseline becomes a change map this orbit
  G.inv.look += v; G.inv.lookN++; G.fleetNew += v;
  return base ? 'A sister passes in ' + Math.round(95 / (G.sis + 1)) + ' min: change map this orbit.' : '';
}
function wingLook(t) {
  const w = G.wing; if (!w || t.fake || t.type === 'bogey' || ((t.dark || t.rf) && !t.rev)) return;
  const day = CC.light(t.s / K.LAP) > .55, cloud = CC.cloudAt(t.s, t.x), fused = t.state === 'A' || t.state === 'B', k = t.state === 'A' ? 1 : .6;   // its product only sells together with a good radar image of the same target: a fused product
  const duo = fused && t.duo === w && t.img;   // a two-sensor order: the pair is billed on the radar image, at twice its price
  if (duo) { t.img.eur *= 2; t.img.duo = true; G.duos++; toast('Two-sensor order', 'Radar and ' + CC.WINGS[w].tag + ' of the same target. Double pay.', 'good', 1.8); SND.A(); }
  const send = (mode, eur, url) => { const img = { type: t.type, grade: 'A', mode, duo: !!duo, perfect: false, sat: false, event: t.event, pts: 0, url, eur: duo ? 0 : eur * k, t0: G.t }; G.board.push(img); G.shots.push(img); G.wingN++; addChip(img, true); };
  if (w !== 'sigint' && !fused) return;
  if (w === 'optical') {
    if (!day) return wingSay('night', 'Optical: night', 'No sunlight, no picture. The radar does not care.');
    if (cloud > .6) return wingSay('cloud', 'Optical: cloud', 'It photographed the top of a cloud. Nobody ordered that.');
    send('optical', .6, CC.optChip(t.type, t.seed)); wingSay('ok', 'Optical wingman', 'Daylight and clear sky: photographed. It sells together with your radar image.');
  } else if (w === 'thermal') {
    if (cloud > .72) return wingSay('cloud', 'Thermal: cloud', 'Thick cloud is as opaque to heat as to light.');
    if (!WARM[t.type]) return wingSay('cold', 'Thermal: nothing warm', 'Water, fields and floods have no engine. It images what is running.');
    send('thermal', .5, CC.thermChip(t.type, t.seed)); wingSay('ok', 'Thermal wingman', 'Something warm: imaged, day or night.');
  } else if (w === 'sigint' && EMIT[t.type]) { G.inv.extra += duo ? 0 : .08; G.rf++; G.wingN++; wingSay('ok', 'SIGINT wingman', 'A transmitter located and reported. No picture, but it pays.'); }
}
/* A cue: something an earlier image found, marked for a Spot look a little further on, in a clear stretch of track. */
function cueSpot(s, x, type, ex, seed) {
  /* The marker has to sit where the story says it is, and you need a clear run to change mode and lane. So it only steps aside for things that cannot move
     (an event, a watch site, another box); routine orders in its way are dropped at no cost: priority tasking. */
  const fixed = q => q.event || q.site || q.need || q.grp != null || q.box != null || q.rf || q.dark || q.type === 'bogey' || q.fake, near = q => !q.state && q.s > s - 330 && q.s < s + 170;
  for (let k = 0; k < 5 && CC.targets.some(q => near(q) && fixed(q)); k++) s += 90;
  for (const q of CC.targets) if (near(q) && !fixed(q) && q.s - G.s > 160) { q.state = 'gone'; q.fx = 0; }
  const t = { id: G.ids++, s, x, type, need: 'spot', ex, event: false, state: null, inSw: false, fx: 0, seed }; CC.targets.push(t); CC.targets.sort((p, q) => p.s - q.s); return t;
}
/* A dark vessel you found but did not identify does not vanish: it is a ship, and one orbit later it is still near the same place. It comes up again, up to twice. */
function carryOver(t) {
  if (t.type !== 'darkship' || t.need !== 'spot' || t.carried || (t.again || 0) >= 2) return; t.carried = true;
  G.carry.push({ s: t.s + K.LAP, x: t.x, seed: t.seed, again: (t.again || 0) + 1 });
  G.sayLater = { at: G.t + .8, a: 'It slipped past', b: 'The dark vessel will be near the same place next orbit. SPOT it then.' };
}
function capture(t, grade, c, o) {
  o = o || {};
  if (t.fake) { t.state = 'miss'; t.fx = 1; G.combo = 0; if (!o.quiet) { toast('Decoy', 'Nothing there. The bogey planted it.', 'bad', 1.3); SND.miss(); } return; }
  const wrong = t.need === 'spot' && !o.spot;                      // a target that wants detail, taken with a coarse mode
  if (wrong) grade = 'C';
  const perfect = grade === 'A' && (o.spot ? G.spotDx <= 2.2 : Math.abs(t.x - (G.x + K.SW_OFF + G.sq)) <= 3.4), sat = !o.spot && c > CC.ZONE.b1;
  const fit = o.spot && t.need === 'spot' ? 1.7 : 1;               // the right mode on the right target pays
  if (t.ais && !o.scan && !G.boxDone[t.box] && !G.boxTold) { G.boxTold = true; toast('Flight', 'That box wanted a SCAN. One at a time, you only image the ships that want to be found.', 'cool', 3.2); }
  if (o.spot && t.need === 'spot' && grade !== 'C') G.spots++;
  if (o.spot && grade !== 'C') { if (t.type === 'darkship') G.darkId++; if (t.type === 'tel') G.launchers++; }
  if (t.type === 'convoy' && grade !== 'C') G.moved++;
  G.focus = Math.min(FOCUS_MAX, G.focus + (grade === 'A' ? .3 : grade === 'B' ? .12 : 0) + (perfect ? .1 : 0));   // focus time is earned by good images
  t.state = grade; t.fx = 1; G.didCap = true; if (grade === 'C') carryOver(t);
  if (grade !== 'C') G.combo++;
  let chg = 0, offAngle = false;   // a watch site imaged on consecutive orbits gives a change map; the chain counts the revisits
  const counted = !(t.need === 'spot' && t.site && (wrong || grade === 'C')), arc = CC.arc;   // a site that wants SPOT only goes on file as a SPOT image that came out
  if (arc && t.type === 'volcano') { if (t.event && !arc.seen) { arc.seen = true; arc.s0 = G.s; arc.said = 'seen'; } else if (t.vent && o.spot && grade !== 'C' && !arc.vent) { arc.vent = true; arc.said = 'vent'; } }
  if (t.site && counted) { const st = G.sites[t.site] || (G.sites[t.site] = { last: 0, chain: 0 }); st.chain = CC.siteRev(t, st) ? st.chain + 1 : 1; st.last = t.orbit; chg = st.chain - 1;
    const dxNow = t.x - (G.x + K.SW_OFF + G.sq);   // which side of the target the swath centre passed: the same on both passes, or the images do not line up
    if (chg && G.lv.angle && Math.abs(dxNow - st.dx) > LANE_TOL * (t.wide || 1)) { chg = 0; st.chain = 1; G.offAngle++; offAngle = true; }
    st.dx = dxNow; G.ghost = null; if (chg) G.changes++;
    if (arc && t.type === 'town') { if (chg) { arc.dmg = true; arc.said = 'dmg'; } else { arc.base = true; arc.s1 = G.s; arc.said = offAngle ? 'lane' : 'base'; } }
    if (G.guide && G.guide.done && grade !== 'C') { G.guide.done[chg ? 'rev' : 'base']++; G.guide.note = offAngle ? { until: G.t + 3.2, a: 'Different lane', b: 'The two images do not line up. This one is the new baseline: same lane next orbit.' } : chg ? null : { until: G.t + 3, a: 'Baseline taken', b: G.lv.angle ? 'One image shows nothing yet. Next orbit: same place, same lane.' : 'One image shows nothing yet. Image it again next orbit.' }; } }
  const stray = t.rf && t.rfk !== 'up';   // an ordinary transmitter: a fine image of something nobody asked about
  if (stray) { G.falseLeads++; G.combo = 0; } else if (t.rf && grade !== 'C') G.upN++;
  const secs = (stray ? 0 : 1) * (CC.PAY[grade] + (perfect ? .15 : 0)) * (t.event ? 2.2 : chg ? 1.5 + .25 * Math.min(chg, 4) : 1) * (1 + .08 * Math.min(Math.max(G.combo - 1, 0), 6)) * CC.L.thrust * fit;
  G.surge = Math.min(4, G.surge + secs);                       // every image fires the thruster
  const img = { type: chg ? 'change' : t.type, grade, perfect, sat, event: t.event, pts: (CC.PTS[grade] + (perfect ? 100 : 0)) * (t.event ? 3 : chg ? 2 + Math.min(chg, 4) : 1) * fit, mode: o.spot ? 'spot' : o.scan ? 'scan' : 'strip', sweep: o.n || 1, url: o.url || CC.sarChip(t.type, grade, t.seed, sat, chg, o.spot ? 'spot' : o.scan ? 'scan' : 'strip') };
  img.t0 = G.t; img.eur = priceOf(t, grade, o, chg); img.fake = !!t.fake; img.noOrder = stray; t.img = img; G.board.push(img); G.shots.push(img); addChip(img);
  const fleetSay = grade === 'C' ? handOff(t) : secondLook(t, img, chg);
  if (chg && t.site === 'field') {   // the clean change map points at the position that filled
    cueSpot(t.s + 560, clamp(t.x + (G.rand() < .5 ? -10 : 10), -24, 38), 'tel', 0, (G.rand() * 1e9) | 0);
  }
  const streak = G.combo > 1 && grade !== 'C' ? ' · streak ' + G.combo : '';
  if (o.quiet) return;
  { const Z = CC.ZONE, early = c < (grade === 'C' ? Z.b0 : Z.a0);   // the grade, big enough to read at speed, and one word on what went wrong
    if (stray) pop('', 'Not ours: ' + ({ nav: 'a ship radar', atc: 'an airport radar', tv: 'a TV mast' }[t.rfk] || 'ordinary') + '. No burn.', 'miss'); else
    pop(grade, wrong ? 'Needs SPOT' : grade === 'A' ? (perfect ? 'Perfect' : G.combo > 1 ? 'Streak ' + G.combo : 'Sharp') : o.spot ? (grade === 'B' ? 'Let go a bit early' : 'Let go too early') : grade === 'B' ? (early ? 'A bit early' : 'A bit long') : early ? 'Too early' : 'Held too long', grade === 'A' && perfect ? 'perfect' : '');
    if (G.guide && grade !== 'C') { if (G.guide.done) { if (o.spot) G.guide.done.spot++; } else G.guide.n++; } }
  if (wrong) { toast('Too coarse', t.site ? 'This one needs SPOT mode. It comes round again next orbit.' : 'A violet square needs SPOT mode.', 'bad', t.site ? 2.2 : 1.4); SND.C(); return; }
  if (arc && arc.said) { const say = arc.said; arc.said = '';
    arc.hold = G.t + 5;   // nothing else gets to talk over this
    if (say === 'seen') { toast('Eruption on file', 'A new vent, and lava moving on the town below it. Next orbit: SPOT the vent, then SPOT the town.', 'good big', 4.8); SND.A(); return; }
    if (say === 'vent') { toast('Vent located', 'The flow front is six kilometres from the first houses. Now the town.', 'good', 2.4); SND.A(); return; }
    if (say === 'base') { toast('Town on file', 'Every roof counted. Same SPOT from the same lane next orbit, and we can count again.', 'cool', 3.4); SND.A(); return; }
    if (say === 'lane') { toast('Different lane', 'The two town images do not line up. This one is the new "before": same lane next orbit.', 'bad', 3.4); SND.B(); return; }
    if (say === 'dmg') { toast('Damage map', (180 + (t.seed % 60)) + ' roofs in the first image are missing from the second.', 'good', 3.2); SND.A(); return; } }
  if (o.spot && grade === 'A') { toast(perfect ? 'Spot \u00b7 Perfect' : 'Spot image', (fit > 1 ? 'Long burn' : 'Thruster') + streak, 'good', 1); SND.A(); return; }
  if (t.site) { if (offAngle) toast('Different angle', 'The two images do not line up. This one is the new baseline.', 'bad', 2.2); else if (chg) toast('Change detected', t.site === 'field' ? 'One position filled since the last pass. SPOT it.' : 'Revisit ' + chg + ' · grade ' + grade + ' · long burn', 'good', 2); else if (fleetSay) toast('Baseline taken', fleetSay, 'cool', 2.4); else toast('Baseline taken', 'Image it again next orbit' + (G.lv.angle ? ', from the same lane.' : ' to see what changed.'), 'cool', 2); SND.A(); }
  else if (o.spot && t.type === 'darkship' && grade !== 'C') { toast('Dark vessel identified', 'Name, flag and deck cargo. It would have preferred otherwise.', 'good', 1.6); SND.A(); }
  else if (o.spot && t.type === 'tel' && grade !== 'C') { toast('Launcher found', 'A long vehicle that was not there yesterday.', 'good', 1.6); SND.A(); }
  else if (t.event) { toast(FACTS[t.type].name + ' imaged', 'Grade ' + grade + ' · long burn', 'good', 1.6); SND.A(); }
  else if (grade === 'A') SND.A(); else if (grade === 'B') SND.B(); else SND.C();   // plain images: the big letter says it all
}
/* the wingman picks up a marker you flew past: a rough image, a short burn */
function wingCapture(t) {
  G.wingLeft--; t.state = 'C'; t.fx = 1;
  G.surge = Math.min(4, G.surge + .2 * CC.L.thrust);
  const img = { type: t.type, grade: 'C', perfect: false, sat: false, event: t.event, pts: CC.PTS.C * (t.event ? 3 : 1), url: CC.sarChip(t.type, 'C', t.seed, false), eur: .3, t0: G.t };   // coarse, but it was ordered: it sells at the archive rate
  G.board.push(img); G.shots.push(img); addChip(img); toast('Wingman', 'It caught the one you missed.', 'cool', 1); SND.C();
}
function bank(label, cap) {
  const take = G.board.splice(0, cap || G.board.length), n = take.length, left = G.board.length; let pts = 0;   // a small dish takes the oldest images first and leaves the rest on board
  const I = G.inv; let eur = 0;
  for (const im of take) {
    pts += im.pts * (G.lv.fresh && im.t0 != null ? clamp(1.1 - (G.t - im.t0) / 40, .35, 1) : 1); G.delivered.push(im);
    const full = im.eur || 0, fresh = im.t0 != null ? clamp(1 - (G.t - im.t0 - 30) / 66, .5, 1) : 1;   // the client pays less for an image that sat on board: full price for half a minute, then it slides to half
    if (im.duo && im.mode !== 'optical' && im.mode !== 'thermal') I.duo++;
    if (im.type === 'bogey' || im.fake || im.noOrder) I.unbilled++; else if (im.duo && !full) { } else if (!full) I.rejected++; else if (im.mode === 'optical' || im.mode === 'thermal') { I.extra += full * fresh; eur += full * fresh; } else { I.billed++; I.eur += full * fresh; I.late += full * (1 - fresh); eur += full * fresh; }
  }
  if (n && !G.base) I.fees += cap ? FEE.small : FEE.big;   // where the client is waiting, an image is worth less the longer it sat on board
  pts = Math.round(pts * (1 + .1 * n) * G.leg * G.pm); G.score += pts; G.ringBest = Math.max(G.ringBest, n);
  const fl = G.fleetNew > .05 ? ' · fleet ' + CC.money(G.fleetNew) : ''; G.fleetNew = 0;   // what the sisters earned since the last pass
  toast(label, n ? '+' + fmtScore(pts) + ' · ' + n + (n > 1 ? ' images' : ' image') + (left ? ' · ' + left + ' still on board' : '') + (eur ? ' · ' + CC.money(eur) : '') + fl : 'Nothing on board.' + fl, 'link', 1.5); SND.downlink(n);
}
function downlink(g) {
  g.state = 'hit'; g.fx = 1; G.surge = Math.min(4, G.surge + .4); bank(g.small ? 'Mobile station' : 'Downlink', g.cap);
}
function missRing(g) {
  g.state = 'miss'; g.fx = 1; G.ringMiss++;
  if (g.small) { toast('Missed the station', 'A small dish, a narrow beam. The next one is not far.', '', 1.2); return; }
  if (G.board.length) { const n = G.board.length; if (CC.L.has.recorder) toast('Missed the ring', 'The recorder kept ' + n + (n > 1 ? ' images.' : ' image.'), 'cool', 1.4); else { G.inv.lost += n; G.board = []; G.ringLost++; toast('Missed the ring', n + (n > 1 ? ' images' : ' image') + ' lost.', 'bad', 1.4); } SND.miss(); }
}
/* Tagging is a choice, and not one the first missions offer. Until the mission that teaches it, getting close is a sighting and the bogey leaves.
   From then on, being in range puts a TAG button on the screen for a few seconds: take it and the duel starts; leave it and nothing is lost. */
const TAG_I = CC.MISSIONS.findIndex(m => m.name === 'Tag');
const canTag = () => G.mis ? G.mi >= TAG_I : CC.has(store, 'tag');
function tagGo() {
  if (G.mode !== 'run' || !G.inRange || G.paused) return;
  G.inRange = false; G.mode = 'final'; G.dwell = 0; G.finalT = 0; G.charging = false; G.charge = 0; G.spotTgt = null; G.spotT = 0; toast('On its tail', 'Sit behind it and hold CHIRP.', 'good big', 1.6); SND.go();
}
const dwellNeed = () => K.DWELL * (G.shellOff ? 1.3 : 1);   // without its shell there is less of it to hold a beam on
/* The long chase. This bogey has read the report on the last one, and every tag gets an answer you can see:
   after the first, a jammer (your radar is down for a few seconds at a time); on every approach after that, darts fired back down your own lane;
   after the second, it drops its shell at you and flies on as something smaller and quicker. */
const DART_AIM = .62, DART_FLY = .3;
function trickStep(dt, final) {
  const tk = G.trk; if (!tk) return;
  if (tk.jam > 0) { tk.jam -= dt; if (tk.jam <= 0) { G.jammed = false; tk.jamNext = G.t + 9 + G.rand() * 4; toast('Radar back', 'It will do that again.', 'cool', 1.3); SND.go(); } }
  else if (tk.warn > 0) { if (final) tk.warn = 0; else { tk.warn -= dt; if (tk.warn <= 0) { tk.jam = 2.3; G.jammed = true; G.charging = false; G.charge = 0; G.spotTgt = null; G.spotT = 0; toast('Jammed', 'Nothing images until it stops. It cannot burn while it jams, so it is not getting away either.', 'bad', 2.3); SND.jam(); } } }
  else if (G.tags >= 1 && !final && G.t >= tk.jamNext && G.gap < 460 && G.gap > K.FINAL_GAP + 30 && G.bburn <= 0) { tk.warn = .9; toast('Jammer', 'Its emitter is charging.', 'bad', .9); SND.warn(); }
  if (tk.shellDue && !final && G.gap > 175) { tk.shellDue = false; G.shellOff = true;   // far enough ahead that the pieces can be dodged
    const bs = G.s + G.gap; [-13, -4.5, 4.5, 13].forEach((off, i) => { const sz = 2 + G.rand() * .8; CC.debris.push({ id: G.ids++, s: bs - 6 - i * 9, x: clamp(G.bx + off + (G.rand() - .5) * 3, -K.XMAX - 4, K.XMAX + 4), alt: K.ALT + (G.rand() - .5), r: sz, sx: sz * 1.5, sy: sz * .25, sz: sz * 1.1, spin: 2 + G.rand() * 3, passed: false, gone: false, panel: true }); });
    toast('It dropped its shell', 'Four panels coming back at you. What is left is smaller and quicker.', 'bad', 3); SND.alarm(); }
  if (final && G.tags >= 1) { tk.dartNext -= dt; if (tk.dartNext <= 0) { tk.dartNext = G.tags >= 2 ? 1.25 : 1.6; tk.darts.push({ id: G.ids++, x: G.bxAt(DART_AIM + DART_FLY - .15), t: 0, done: false }); SND.dart(); if (!tk.told) { tk.told = true; toast('It shoots back', 'A dart down the lane you are about to be in. Stay off the red line, then come back.', 'bad', 2.6); } } }
  else if (!final) { tk.dartNext = .75; }
  for (let i = tk.darts.length - 1; i >= 0; i--) { const d = tk.darts[i]; d.t += dt;
    if (!d.done && d.t >= DART_AIM + DART_FLY) { d.done = true; if (final && Math.abs(G.x - d.x) < 4.2) { tk.hits++; G.dwell = 0; G.shake = Math.max(G.shake, 1); flashHit(); toast('Dart', 'Lock broken. Step off its red line, then back.', 'bad', 1.3); SND.clang(); } else if (final) SND.whoosh(); }
    if (d.t > DART_AIM + DART_FLY + .25 || (!final && d.done)) tk.darts.splice(i, 1); }
}
function tagDone() {
  G.tags++; G.dwell = 0; G.lockOn = false;
  const pts = 1500 * G.leg * G.pm; G.score += pts;
  G.inv.unbilled++;
  const img = { type: 'bogey', grade: 'A', url: CC.sarChip('bogey', G.tags > 2 ? 'A' : G.tags > 1 ? 'B' : 'C', 4471, false) };
  G.shots.push(img); G.delivered.push(img); addChip(img);
  G.mode = 'run'; G.bburn = (240 + 15 * G.tags - G.gap) / 190; G.shed = 2.4;       // it burns away and the chase starts over, a little longer each time
  let trick = G.tags === 1 ? 'It has started jamming your needle when you are close.' : G.tags === 2 ? 'It now plants decoy markers. They flicker.' : G.tags === 3 ? 'It goes dark at night from now on.' : 'It is burning away.';
  const tk = G.trk; if (tk) { tk.darts.length = 0; tk.warn = 0;
    if (G.tags === 1) { trick = 'Its answer: a jammer. Your radar goes down in bursts.'; tk.jamNext = G.t + 3.2; }
    else if (G.tags === 2) { trick = 'Its answer: it is coming apart on purpose.'; tk.shellDue = true; tk.jamNext = Math.max(tk.jamNext, G.t + 7); }
    else trick = 'That is three.'; }
  toast('Tagged', '+' + fmtScore(pts) + ' · ' + trick, 'good big', tk ? 3.2 : 2.6); SND.tag();
}
/* ---------- the kick-off ----------
   What a new player sees before the first mission, and what anyone can watch again from the First light briefing. It is flown by the game's own engine:
   the planet from far off, a launch on the night side, release and unfolding, what a radar does that a camera cannot, and the thing ahead.
   Each beat has a caption. It ends in the play position at dawn, and the first mission counts in from there. SKIP ends it at any time. */
const KO = { T: 37.6, dive0: 5.2, dive1: 9.6, lift: 7.6, up: 9.4, fair: 17.4, sep: 18.1, dep: 19, fly0: 12.5, fly1: 22, beam: 23.2, chirps: [24.1, 25.7, 27.9, 29.4], panel: [24.3, 30.3], bogey: 30.8 };
const KO_CAP = [
  [.7, 'Day 0', 'One company. One radar satellite. It is on top of a rocket, down there on the night side.'],
  [7.7, 'Liftoff', 'Up to 550 kilometres, and fast enough sideways that falling becomes going round. One lap takes 95 minutes.'],
  [17.4, 'Released', 'The antenna unfolds. This is not a camera. It sends a chirp of microwaves at the ground and times the echo.'],
  [23.6, 'Cloud. Night.', 'Neither stops a radar. That is the business: a picture whenever a customer needs one.'],
  [27.4, 'The odd part', 'Every good picture also fires your thruster. Nobody on the team has questioned this.'],
  [31.1, 'One more thing', 'There is an object ahead of you that is in no catalogue. It is probably nothing.'],
  [36.8, '', '']];
function koDistance(t0) { let d = 0; for (let t = t0; t < KO.T; t += 1 / 120) d += K.V0 * CC.u.smooth(KO.fly0, KO.fly1, t) / 120; return d; }
function startIntro(after) {
  audioInit(); if (CC.lend) { CC.lend = null; gfx.setShip(); }
  for (const id of ['title', 'modes', 'brief', 'file', 'results', 'pause']) $(id).hidden = true; $('hud').hidden = true; $('finale').hidden = true; toastT = 0; UI.toast.className = '';
  CC.targets.length = 0; CC.rings.length = 0; CC.debris.length = 0; CC.hostiles.length = 0; CC.crowd.length = 0; CC.arc = null; G.trk = null; G.mis = null; CC.quietVol = false;
  Object.assign(CC.PLACES.cyclone, CC.stormAt(1)); G.orbit = 1;
  Object.assign(G, { mode: 'intro', paused: false, koT: 0, koStep: -1, koAfter: after || 'mission', koU: 0, koBurn: 0, koSep: 0, koCam: 1, koChirp: 0, finK: 1, finT: 0, camBlend: 1, x: 0, tx: 0, vx: 0, v: 0, burn: 0, pulse: 0, shake: 0, charging: false, charge: 0,
    gap: 1300, bx: 0, bt: 0, bburn: 0, dark: false, fair: 0, dep: 0, koBeam: false, koBogey: false, s: -K.V0 * K.COUNT_T - koDistance(0), focusK: 0, teachK: 0, jammed: false, shellOff: false, inRange: false, im: 'strip' });
  G.koS0 = G.s; G.bm = beamDims('strip'); gfx.setBeam(G.bm, CC.MODE.strip.color); IN.skip = false; IN.chirp = false;
  const el = $('intro'); el.hidden = false; el.classList.remove('out'); $('inPanel').hidden = true; $('inCap').className = '';
  { const a = $('inCam').getContext('2d'), r = CC.u.rng(77); a.fillStyle = '#04070b'; a.fillRect(0, 0, 192, 192);   // what a camera has of the same place: night, and cloud
    for (let i = 0; i < 60; i++) { a.fillStyle = 'rgba(' + (30 + r() * 26 | 0) + ',' + (38 + r() * 26 | 0) + ',' + (52 + r() * 30 | 0) + ',' + (.05 + r() * .09) + ')'; a.beginPath(); a.arc(r() * 192, r() * 192, 16 + r() * 46, 0, 7); a.fill(); }
    const b = $('inSar').getContext('2d'), chip = CC.sarChip('port', 'A', 4242, false, 0, 'strip', 0, true); b.imageSmoothingEnabled = false; b.drawImage(chip, 0, 0, 192, 192); }
}
function introStep(dt) {
  const t0 = G.koT, t = (G.koT += dt), sm = CC.u.smooth, crossed = x => t0 < x && t >= x;
  G.finK = 1 - sm(KO.dive0, KO.dive1, t);                                   // the dive from far off to the launch
  G.koU = Math.pow(clamp((t - KO.lift) / KO.up, 0, 1), 1.7);                // how far up the climb is
  G.koBurn = t > KO.lift - .7 && t < KO.lift + KO.up ? Math.min(1, (t - KO.lift + .7) / .7) : 0;
  G.fair = t < KO.fair ? 0 : (t - KO.fair) / 1.5; G.koSep = clamp((t - KO.sep) / 2.4, 0, 1); G.dep = clamp((t - KO.dep) / 2.9, 0, 1);
  G.koCam = 1 - sm(21.5, 23.7, t); G.koBeam = t > KO.beam; G.koBogey = t > KO.bogey;                                         // from watching the launch to the play position
  G.v = K.V0 * sm(KO.fly0, KO.fly1, t); G.s += G.v * dt; G.bt += dt;
  G.pulse = Math.max(0, G.pulse - dt * 2.4); G.burn = lerp(G.burn, 0, Math.min(1, dt * 2.2)); G.koChirp = Math.max(0, G.koChirp - dt * 1.1);
  if (t > KO.lift - .2 && t < KO.lift + KO.up) G.shake = Math.max(G.shake, .32 * (1 - G.koU * .7));
  if (crossed(KO.lift - .7)) SND.launch(); if (crossed(KO.fair)) SND.clang(); if (crossed(KO.sep)) SND.whoosh(); if (crossed(KO.dep + 2.9)) SND.lock();
  KO.chirps.forEach((c, i) => { if (crossed(c)) { G.pulse = 1; G.koChirp = 1; SND.chirpDemo(); if (i > 1) { G.burn = 1; SND.whoosh(); } } });   // the last two also fire the thruster, which is the odd part
  if (crossed(KO.panel[0])) $('inPanel').hidden = false; if (crossed(KO.panel[1])) $('inPanel').hidden = true;
  if (t > KO.bogey) { G.gap = lerp(G.gap, t < 34.9 ? 100 : 200, Math.min(1, dt * (t < 34.9 ? .6 : 1.3))); G.bx = 9 * Math.sin(G.bt * .7); if (crossed(KO.bogey + .5)) SND.alarm(); } else G.gap = 1300;
  let n = -1; for (let i = 0; i < KO_CAP.length; i++) if (t >= KO_CAP[i][0]) n = i;
  if (n !== G.koStep) { G.koStep = n; const c = KO_CAP[n], el = $('inCap'); if (!c || !c[1]) el.className = ''; else { el.firstElementChild.textContent = c[1]; el.lastElementChild.textContent = c[2]; el.className = ''; void el.offsetWidth; el.className = 'on'; SND.radio(); } }
  if (t >= KO.T || IN.skip) endIntro();
}
function endIntro() {
  const whole = !IN.skip, after = G.koAfter; store.intro = 1; saveStore();
  $('intro').hidden = true; $('inPanel').hidden = true; G.finK = 0; G.koT = 0; G.koU = 1; G.koBurn = 0; G.koSep = 1; G.koCam = 0; G.gap = 400; G.burn = 0; G.pulse = 0; IN.skip = false;
  if (after === 'mission' && whole) { begin('camp', 0); G.noUnfold = true; }   // watched to the end: straight into the first mission, and the count-in does not unfold the satellite a second time
  else { toTitle(); openBrief(0); }                                            // skipped, or watched again from the briefing: the first mission's briefing sheet
}
/* The finale of The long chase. The third tag is not followed by a results sheet: the camera leaves, until the whole planet is in the frame
   and every satellite on this orbit is a point of light going round it. Then the results. A tap skips it. */
const FIN_T = 10.4;
function startFinale() {
  G.mode = 'finale'; G.finT = 0; G.finK = 0; G.finStep = -1; IN.skip = false; G.jammed = false; $('fx').classList.remove('jam'); if (G.trk) G.trk.darts.length = 0;
  G.charging = false; G.charge = 0; G.focusOn = false; G.teach = null; G.guide = null; guideSay(''); hint('', ''); SND.duck(false);
  $('hud').hidden = true; SND.finale();
}
function finaleSay(n) {
  const el = $('finale'), laps = (G.s / K.LAP).toFixed(1), sis = CC.sisters ? CC.sisters(store) : 0;
  const say = [['Three looks', 'The catalogue has entered it as BOGEY 2.'],
    ['This is all of it', 'You went round it ' + laps + ' times for three pictures' + (sis ? ', with ' + sis + (sis > 1 ? ' sisters' : ' sister') + ' on the same orbit.' : '.')],
    ['A new contact', 'Nobody has claimed this one either.']][n];
  if (!say) { el.hidden = true; return; }
  el.firstElementChild.textContent = say[0]; el.lastElementChild.textContent = say[1]; el.hidden = false; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); if (n === 2) SND.warn();
}
function endRun(outcome) {
  $('finale').hidden = true; G.inRange = false;
  G.jammed = false; $('fx').classList.remove('jam'); if (G.trk) G.trk.darts.length = 0;
  const burned = outcome === 'burn'; outcome = outcome === 'won' || outcome === 'time' ? outcome : 'lost'; G.outcome = outcome; G.burnedUp = burned; G.focusOn = false; G.teach = null; SND.duck(false);
  G.mode = 'fail'; G.endT = burned ? 1.2 : 0; G.shown = false; G.charging = false; G.charge = 0; hint('', '');
  let half = 0; for (const im of G.board) { half += im.pts; G.delivered.push(im); }
  G.score += Math.round(half * .5 * G.leg * G.pm); G.board = [];
  G.newBest = G.kind === 'ops' && G.score > store.best;
  if (G.newBest) { store.best = G.score; store.bestOrbit = G.orbit; }
  const c = store.career, shots = G.shots.filter(i => i.type !== 'bogey');
  c.runs++; c.images += G.delivered.filter(i => i.type !== 'bogey').length; c.gradeA += shots.filter(i => i.grade === 'A').length; c.perfect += shots.filter(i => i.perfect).length;
  c.tags += G.tags; c.runTags = Math.max(c.runTags || 0, G.tags); c.bestOrbit = Math.max(c.bestOrbit, G.orbit); c.debris += G.contacts; c.near += G.near; c.ringLoss += G.ringLost; c.bestRing = Math.max(c.bestRing, G.ringBest);
  if (shots.some(i => i.type === 'cyclone' && i.grade === 'A')) c.eyeA++; if (shots.some(i => i.type === 'fire' && i.grade === 'A')) c.fireA++;
  store.scars = 0;
  const had = G.keys0 || []; G.unlocked = CC.ownedKeys(store).filter(k => had.indexOf(k) < 0).map(CC.itemName);
  if (G.mis) { G.stars = outcome === 'won' ? G.mis.stars(G) : 0; if (G.stars > (store.camp[G.mi] || 0)) store.camp[G.mi] = G.stars; }
  { const I = G.inv; I.fee = G.mis && outcome === 'won' ? 4 + 2 * (G.stars || 1) : 0;   // a campaign mission pays its contract on success
    I.net = (I.eur + I.extra + I.fee + I.pass + I.hand + I.look - I.fees - I.repairs) * G.pm; store.cash = Math.max(0, (store.cash || 0) + I.net);
    G.burned = G.sis ? CC.ageFleet(store, Math.max(1, G.leg - 1)) : 0;
    if (burned) { I.excess = Math.min(store.cash, CC.EXCESS); store.cash = Math.round((store.cash - I.excess) * 10) / 10; const d = CC.dmgOf(store); d.solar = d.radar = d.wheels = 0; } }   // a new airframe of the same type, undamaged, less the insurer's excess   // the fleet is that much older; what ran out of fuel has come down
  G.opened = CC.openNow(store).filter(id => (G.feat0 || []).indexOf(id) < 0).map(CC.unlockOf);
  { const before = store.file || [], now = CC.fileFound(store); G.filed = now.filter(id => before.indexOf(id) < 0).map(id => CC.FILE.find(e => e.id === id)); store.file = now;
    const mine = e => G.mis && e.how === 'Finish ' + G.mis.name + '.' ? 0 : 1; G.filed.sort((a, b) => mine(a) - mine(b)); }   // what this mission proved comes first   // new pages for the case file
  if (G.kind === 'daily') { if (store.daily.day !== G.day) store.daily = { day: G.day, best: 0 }; G.dayBest = G.score > store.daily.best; if (G.dayBest) store.daily.best = G.score; }
  saveStore();
  toast(outcome === 'won' ? 'Mission complete' : outcome === 'time' ? 'Out of orbits' : 'Contact lost', '', (outcome === 'won' ? 'good' : 'bad') + ' mid', 1.8);
  if (outcome === 'won') SND.tag(); else SND.lose();
}
function showResults() {
  const sent = G.delivered.filter(c => c.type !== 'bogey'), nA = G.shots.filter(c => c.type !== 'bogey' && c.grade === 'A').length;
  $('resEyebrow').textContent = (G.burnedUp ? 'Loss of vehicle · ' : G.newBest ? 'New best · ' : 'Contact lost · ') + 'orbit ' + G.orbit + (G.easy ? ' · easy, half points' : '');
  $('resTitle').textContent = fmtScore(G.score);
  let v = G.burnedUp ? 'The satellite was lost in orbit ' + G.orbit + ' and burned up. A replacement is on the pad.' : 'The bogey got more than ' + K.LOST_GAP + ' km ahead in orbit ' + G.orbit + '.';
  v += G.tags ? ' You tagged it ' + G.tags + (G.tags > 1 ? ' times.' : ' time.') : G.burnedUp ? ' One system took a hit it had nothing left for. Repair damage in the hangar before a system reaches level 3.' : ' Release in the green for grade A: those burns close the gap fastest.';
  if (store.best && !G.newBest) v += ' Your best is ' + fmtScore(store.best) + '.';
  $('resVerdict').textContent = v;
  const again = $('againBtn'), home = $('homeBtn'); again.textContent = 'Fly again'; home.textContent = 'Title';
  if (G.mis) {
    const won = G.outcome === 'won', more = G.mi + 1 < CC.MISSIONS.length;
    $('resEyebrow').textContent = 'Mission ' + (G.mi + 1) + ' · ' + G.mis.name;
    if (won) setStars($('resTitle'), G.stars); else $('resTitle').textContent = 'Failed';
    $('resVerdict').textContent = won ? (G.mis.after ? G.mis.after + ' ' : '') + (G.stars >= 3 ? (G.mis.after ? '' : 'Three stars. Nothing left to prove here.') : G.mis.three) + (more ? '' : ' That was the last mission. Operations and the Daily orbit are where it goes on.')
      : G.failWhy ? G.failWhy + ' ' + G.mis.brief : G.burnedUp ? 'One system took a hit it had nothing left for, and the satellite burned up. A replacement is on the pad: repair damage in the hangar before a system reaches level 3.' : (G.outcome === 'time' ? 'Out of time. ' : 'The bogey got away. ') + G.mis.brief;
    if (won && more) { again.textContent = 'Next mission'; G.next = G.mi + 1; } else again.textContent = won ? 'Fly again' : 'Retry';
    home.textContent = 'Missions';
  } else if (G.kind === 'daily') {
    $('resEyebrow').textContent = 'Daily orbit · ' + G.day + ' · orbit ' + G.orbit;
    $('resVerdict').textContent = (G.dayBest ? 'Your best today.' : 'Today\u2019s best is ' + fmtScore(store.daily.best) + '.') + ' The course stays the same on every try until midnight.';
  }
  $('stOrbit').textContent = G.orbit; $('stTags').textContent = G.tags; $('stSent').textContent = sent.length; $('stA').textContent = nA;
  $('resMore').textContent = 'Near misses ' + G.near + ' · Rammed ' + G.rams + ' · Debris hits ' + G.hits;
  { const I = G.inv, box = $('resInv'), M = CC.money, mk = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; }, row = (a, b, cls) => { const d = document.createElement('div'); if (cls) d.className = cls; d.appendChild(mk('span', a)); d.appendChild(mk('b', b)); box.appendChild(d); };
    box.textContent = '';
    row('Billed · ' + I.billed + (I.billed === 1 ? ' image' : ' images'), M(I.eur));
    if (I.extra) row('Wingman products', M(I.extra));
    if (I.fee) row('Contract fee', M(I.fee));
    if (I.pass) row('Constellation · ' + G.sis + (G.sis === 1 ? ' sister, own orders' : ' sisters, own orders'), M(I.pass));
    if (I.lookN) row('Second looks · ' + I.lookN, M(I.look));
    if (I.handN) row('Hand-offs · ' + I.handN, M(I.hand));
    if (I.rejected) row('Rejected · ' + I.rejected + ' at grade C', M(0), 'dim');
    if (I.unbilled) row('Not ordered · ' + I.unbilled + (I.unbilled === 1 ? ' image' : ' images'), M(0), 'dim');
    const left = G.board.length + I.lost; if (left) row('Never reached the ground · ' + left, M(0), 'dim');
    if (I.late > .05) row('Late discount', M(-I.late), 'dim');
    if (I.fees) row('Ground station fees', M(-I.fees));
    if (G.burnedUp) row('Replacement satellite · insurance excess', M(-(I.excess || 0)));
    if (I.duo) row('Two-sensor orders · ' + I.duo, 'double, in billed', 'dim');
    if (G.dmgN && !G.burnedUp) row('Damage taken · ' + G.dmgN + (G.dmgN === 1 ? ' level' : ' levels'), 'repair: ' + M(CC.dmgTotal(store) * CC.REPAIR), 'dim');
    if (G.easy) row('Easy: half pay', '\u00d7 0.5', 'dim');
    row('Net', M(I.net), 'net'); row('Balance', M(store.cash || 0), 'bal');
    const all = CC.nextGoal(store), can = all.filter(c => c[0] <= (store.cash || 0)).sort((a, b) => b[0] - a[0]), say = t => { const d = document.createElement('p'); d.textContent = t; box.appendChild(d); };
    if (G.burned) say(G.burned === 1 ? 'One sister satellite reached the end of its service life and burned up.' : G.burned + ' sister satellites reached the end of their service life and burned up.');
    else if (CC.sisters(store)) { const lo = Math.min.apply(null, CC.fleetOf(store)); if (lo <= 24) say('Oldest sister: ' + Math.ceil(lo / 2) + (lo <= 2 ? ' orbit' : ' orbits') + ' of service left.'); }
    if (can.length) say('In the hangar you can now afford: ' + can.slice(0, 3).map(c => c[1]).join(' · ') + (can.length > 3 ? ' and more.' : '.'));
    else if (all.length) say('Saving for: ' + all[0][1] + ' · ' + M(store.cash || 0) + ' of ' + M(all[0][0]) + '.');
    else if (CC.sisters(store) >= CC.FLEET.max - 1) say('Full ring: twelve satellites. They do not last. Keep it flying.');
  }
  const ul = $('resUnlock'), filed = G.filed || []; ul.hidden = !G.unlocked.length; ul.textContent = '';
  { const box = $('resPages'), card = (t, line, cls) => { const d = document.createElement('div'), b = document.createElement('b'), p = document.createElement('p'); d.className = 'page' + (cls || ''); b.textContent = t; p.textContent = line; d.appendChild(b); d.appendChild(p); box.appendChild(d); };
    box.textContent = '';
    for (const e of filed) {   // each new page arrives with its exhibit, and is stamped into the file
      const i = CC.FILE.indexOf(e), first = e === filed[0], fig = exhibitFig(e, i, first); if (!fig) { card('Case file · ' + e.t, e.line, ' new'); continue; }
      const d = document.createElement('div'), p = document.createElement('p');
      if (first) { const sm = document.createElement('small'), h = document.createElement('h3'); d.className = 'page find'; const st = document.createElement('span'); st.className = 'stamp'; st.textContent = 'Filed'; st.setAttribute('aria-hidden', 'true'); sm.textContent = 'New finding · page ' + (i + 1) + ' of ' + CC.FILE.length; h.textContent = e.t; p.textContent = e.line; d.appendChild(sm); d.appendChild(st); d.appendChild(fig); d.appendChild(h); d.appendChild(p); }
      else { const bt = document.createElement('button'), tx = document.createElement('div'), b = document.createElement('b'); d.className = 'page has new'; bt.className = 'exbtn'; bt.setAttribute('aria-expanded', 'false'); bt.setAttribute('aria-label', 'Exhibit ' + (i + 1) + ': ' + e.t + '. Enlarge'); bt.appendChild(fig);   // further pages from the same run: smaller, a tap opens them
        bt.addEventListener('click', () => { const on = d.classList.toggle('open'); bt.setAttribute('aria-expanded', on ? 'true' : 'false'); }); b.textContent = 'Also filed · ' + e.t; p.textContent = e.line; tx.appendChild(b); tx.appendChild(p); d.appendChild(bt); d.appendChild(tx); }
      box.appendChild(d);
    }
    if (filed.length) setTimeout(() => SND.stamp(), 560);
    if (G.mis && G.outcome === 'won' && G.mis.summary) card('Where this leaves us', G.mis.summary, ' sum');
    for (const u of G.opened || []) card('Unlocked · ' + u.name, u.line, ' open');   // what this win has opened
    box.hidden = !box.children.length; }
  $('resInv').hidden = !CC.has(store, 'shop');
  if (G.unlocked.length) { const b = document.createElement('b'); b.textContent = 'Unlocked in the hangar: '; ul.appendChild(b); ul.appendChild(document.createTextNode(G.unlocked.join(' · '))); }
  const haul = $('haul'); haul.textContent = '';
  const rank = { C: 0, B: 1, A: 2 }, by = {}, modes = {};
  for (const c of G.delivered) {
    if (c.mode && c.mode !== 'strip' && CC.MODE_FACTS[c.mode]) { const m = modes[c.mode] || (modes[c.mode] = { best: c, n: 0 }); m.n++; if (rank[c.grade] * 10 + (c.sweep || 1) > rank[m.best.grade] * 10 + (m.best.sweep || 1)) m.best = c; continue; }
    const b = by[c.type] || (by[c.type] = { best: c, n: 0 }); b.n++; if (rank[c.grade] >= rank[b.best.grade]) b.best = c;
  }
  const order = ['change', 'tel', 'darkship', 'convoy', 'field', 'cyclone', 'fire', 'volcano', 'town', 'city', 'port', 'bogey', 'vessel', 'spill', 'airfield', 'flood'].filter(k => by[k]);
  if (!order.length && !Object.keys(modes).length && !G.rf) { const p = document.createElement('p'); p.className = 'none'; p.textContent = 'No images this run. Hold CHIRP as a marker reaches the dashed line and release when the swath turns green.'; haul.appendChild(p); }
  if (G.rf) { const fig = document.createElement('figure'), pic = document.createElement('img'), cap = document.createElement('figcaption'), sm = document.createElement('small'), p = document.createElement('p'), F = CC.MODE_FACTS.rf;
    pic.src = CC.rfChip(G.rf); pic.alt = 'Radio emitter location plot'; cap.textContent = F.name + ' \u00d7' + G.rf; sm.textContent = F.res; cap.appendChild(sm); p.textContent = F.fact; fig.appendChild(pic); fig.appendChild(cap); fig.appendChild(p); haul.appendChild(fig); }
  for (const m of ['spot', 'scan', 'optical', 'thermal']) {
    if (!modes[m]) continue;
    const fig = document.createElement('figure'), pic = document.createElement('img'), cap = document.createElement('figcaption'), sm = document.createElement('small'), p = document.createElement('p'), bm = modes[m].best, F = CC.MODE_FACTS[m];
    fig.className = 'm-' + m; pic.src = bm.url; pic.alt = 'Simulated radar image, ' + F.name;
    cap.textContent = F.name + (m === 'scan' ? ' \u00d7' + (bm.sweep || 1) : ' · ' + FACTS[bm.type].name);
    sm.textContent = F.res + ' · best grade ' + bm.grade + (modes[m].n > 1 ? ' · ' + modes[m].n + ' taken' : '');
    cap.appendChild(sm); p.textContent = F.fact; fig.appendChild(pic); fig.appendChild(cap); fig.appendChild(p); haul.appendChild(fig);
  }
  for (const k of order) {
    const fig = document.createElement('figure'), pic = document.createElement('img'), cap = document.createElement('figcaption'), sm = document.createElement('small'), p = document.createElement('p');
    pic.src = by[k].best.url; pic.alt = 'Simulated radar image: ' + FACTS[k].name;
    cap.textContent = FACTS[k].name + (by[k].n > 1 ? ' ×' + by[k].n : '');
    sm.textContent = k === 'bogey' ? 'Inverse SAR' : k === 'change' ? 'Best grade ' + by[k].best.grade : 'Strip · best grade ' + by[k].best.grade;
    cap.appendChild(sm); p.textContent = FACTS[k].fact; fig.appendChild(pic); fig.appendChild(cap); fig.appendChild(p); haul.appendChild(fig);
  }
  $('hud').hidden = true; $('results').hidden = false; haul.scrollLeft = 0; $('results').scrollTop = 0;
}

/* ================= simulation ================= */
const TASK = { cyclone: 'Priority tasking. Put the swath on the eye.', fire: 'Priority tasking. Map the burn through the smoke.', volcano: 'Priority tasking. Map the lava under the ash.', city: 'Priority: image the port. Radar needs no daylight.' };
/* Focus time. When a threat and a shot, or two threats, fall into the same second, time slows so you can read them.
   It runs on a small reserve that refills while things are calm, so it cannot carry a whole orbit. */
const FOCUS_MAX = 1.6, FOCUS_SLOW = .3;
/* Easy: the whole run plays at three-quarter speed, the bogey pulls away more slowly, a miss costs less and the green band is wider. Half points. */
const EASY_T = .75;
function crowded() {
  let hz = 0, shot = false; const v = Math.max(60, G.v);
  for (const h of CC.hostiles) {
    if (h.passed) continue;
    if (h.kind === 'int') { const tt = (h.s - G.s) / (v + 140); if (tt > 0 && tt < 1.2 && Math.abs(h.x - G.x) < 15) hz++; }
    else if (h.st === 'lunge' || h.st === 'dash') hz++;
  }
  for (const d of CC.debris) { if (d.passed || d.gone) continue; const tt = (d.s - G.s) / v; if (tt > 0 && tt < 1.05 && Math.abs(d.x - G.x) < d.r + 7) hz++; }
  if (G.mode === 'run') for (const t of CC.targets) { if (t.state) continue; const ds = t.s - G.s; if (ds > K.SW_NEAR && ds < G.bm.mid + v * 1.0) { shot = true; break; } }
  return hz >= 2 || (hz >= 1 && (shot || G.charging));
}
function focusStep(dt) {
  const want = crowded();
  if (!G.focusOn && want && G.focus > .5) { G.focusOn = true; G.focusT = 0; G.focused++; SND.focus(true); }
  if (G.focusOn) { G.focus -= dt * 1.25; G.focusT += dt; if (G.focus <= 0 || (!want && G.focusT > .4)) { G.focusOn = false; G.focus = Math.max(0, G.focus); SND.focus(false); } }   // deeper than it was, and it burns the reserve faster
  else G.focus = Math.min(FOCUS_MAX, G.focus + dt * .02);   // it barely refills by itself: good images refill it
  G.focusK = lerp(G.focusK, G.focusOn ? 1 : 0, Math.min(1, dt * (G.focusOn ? 10 : 3.6)));
  /* The first time a run calls for another imaging mode, the moment is held until the switch is made (or a few seconds pass). */
  const tc = G.teach; let hold = 0;
  if (tc) { tc.t += dt; if (G.im === tc.need || tc.t > 3.4) { if (!tc.done) { tc.done = true; SND.duck(G.focusOn); } tc.out = (tc.out || 0) + dt; if (tc.out > .5) G.teach = null; } else hold = 1; }
  G.teachK = lerp(G.teachK || 0, hold, Math.min(1, dt * (hold ? 7 : 4)));
  const k = Math.max(G.focusK, G.teachK * .95), gh = guideHold();
  G.guideK = lerp(G.guideK || 0, gh, Math.min(1, dt * (gh > G.guideK ? 9 : 6)));
  return (1 - (1 - FOCUS_SLOW) * k * k * (3 - 2 * k)) * (1 - .94 * G.guideK);                                // eased in and out
}
function steer(dt) {
  const LV = CC.L.latV;
  if (IN.left) G.tx -= LV * 1.15 * dt;
  if (IN.right) G.tx += LV * 1.15 * dt;
  G.tx = clamp(G.tx, -K.XMAX, K.XMAX);
  const want = clamp((G.tx - G.x) * 10, -LV, LV);
  G.vx += (want - G.vx) * Math.min(1, dt * 14); G.x += G.vx * dt;
}
function sim(dt) {
  G.t += dt; steer(G.guideK > .15 ? lerp(dt, (G.rdt || dt) * .8, G.guideK) : dt);   // while the tutorial holds the clock, steering still answers at once
  if (G.ownAt && G.s >= G.ownAt) { G.ownAt = 0; if (G.board.length && G.mode === 'run') bank('Own station', 4); }
  if (CC.arc) { const A = CC.arc; A.flow = !A.seen ? 0 : !A.base ? Math.min(.6, .22 + .38 * (G.s - A.s0) / (K.LAP * .8)) : Math.min(1, .6 + .4 * (G.s - A.s1) / (K.LAP * .7)); }   // the flow creeps while you are round the far side: slowly until the town is on file, then it arrives
  if (G.sayLater && G.t >= G.sayLater.at) { toast(G.sayLater.a, G.sayLater.b, 'cool', 2.4); G.sayLater = null; }
  if (G.sis && !G.told.fleet && G.t > 2.5 && !G.mis) { G.told.fleet = true; toast('Constellation of ' + (G.sis + 1), G.sis === 1 ? 'One sister follows your ground track: it takes what you miss and looks twice.' : G.sis + ' sisters follow your ground track: they take what you miss and look again.', 'cool', 2.6); }
  const n = Math.floor(G.s / K.LEG) + 1;
  if (n !== G.leg) newLeg(n);
  if (frac(G.s / K.LEG) > .5) ensureLeg(G.leg + 1);
  const lv = G.lv, base = K.V0 * lv.speed;
  let final = G.mode === 'final';

  // speed: cruise, or faster while the thruster burns off what your images earned, or slow after a hit
  const thrust = G.surge > 0 && !final && G.stun <= 0;
  if (thrust) G.surge = Math.max(0, G.surge - dt);
  G.burn = lerp(G.burn, thrust ? 1 : 0, Math.min(1, dt * 7));
  G.stun -= dt;
  const vb = base + (G.bburn > 0 ? 190 : final ? 0 : lv.drift * (G.easy ? .7 : 1)); G.bburn -= dt;
  const vt = final ? base : G.stun > 0 ? base * .55 : thrust ? base + K.V_SURGE : base;
  G.v += clamp(vt - G.v, -90 * dt, 140 * dt);
  G.s += G.v * dt;

  // the bogey: weaves, sheds debris, pulls away while you coast. In range it dodges harder with every tag.
  G.bt += dt;
  const amp = final ? Math.min(26, 14 + G.tags * 3) : Math.min(26, 8 + G.leg * 2.5), w = final ? Math.min(1.5, .95 + G.tags * .1) + (G.shellOff ? .22 : 0) : .8;
  G.bx += (amp * Math.sin(w * G.bt) + amp * .32 * Math.sin(w * 2.5 * G.bt + 1.3) + G.hop - G.bx) * Math.min(1, dt * 5);
  const beat = G.mis && !final && G.mis.beat;   // Act 1: the bogey does, in front of you, what the briefing says it does
  if (beat === 'ring') { const g = CC.rings.find(r => !r.state); if (g) { const d = g.s - (G.s + G.gap); if (d > -30 && d < 380) G.bx += (g.x - G.bx) * Math.min(1, dt * 7); if (d < 0 && !G.beatN) { G.beatN = 1; g.fx = 1; toast('Flight', 'It just flew through your ground station\u2019s beam. Ahead of you in the queue.', 'cool', 3.2); SND.warn(); } } }
  if (beat === 'hop' && G.beatN < 2 && G.t > 9 + G.beatN * 11) { G.beatN++; G.hop = G.beatN === 1 ? 24 : -22; G.bburn = Math.max(G.bburn, .12); toast('Flight', G.beatN === 1 ? 'It just changed orbit. Things in catalogues do not do that.' : 'It moved again. Second time today.', 'cool', 3); SND.warn(); }
  if (beat === 'drop' && !G.beatN && G.s + G.gap > CC.PLACES.cyclone.f * K.LAP + (G.orbit - 1) * K.LAP) { G.beatN = 1; shedDebris(); shedDebris(); toast('Flight', 'It dropped something over the eye. Several somethings.', 'bad', 3); SND.warn(); }
  G.bxAt = tt => clamp(amp * Math.sin(w * (G.bt + tt)) + amp * .32 * Math.sin(w * 2.5 * (G.bt + tt) + 1.3) + G.hop, -K.XMAX, K.XMAX);   // where its weave will have taken it: a dart is aimed there, because that is where you have to be to tag it
  trickStep(dt, final);
  if (final) {
    G.gap = lerp(G.gap, K.FINAL_GAP - 4, Math.min(1, dt * 2)); G.finalT += dt;
    if (G.finalT > 7) { G.mode = 'run'; final = false; G.bburn = .7; G.dwell = 0; toast('It slipped away', '', 'bad', 1.2); }
  } else {
    if (G.inRange) {   // in range, and the choice is yours: it sits there while you keep imaging, until you go for it or the moment passes
      G.gap = lerp(G.gap, K.FINAL_GAP - 4, Math.min(1, dt * 2)); G.rangeT -= dt;
      if (G.rangeT <= 0) { G.inRange = false; G.bburn = .7; G.letGo = (G.letGo || 0) + 1; if (G.letGo <= 1) toast('It opened the gap', 'You let it go. It will come back into range.', 'cool', 1.8); }   // said once: after that it just leaves
    } else
    { const dg = (vb - G.v) * dt; G.gap += G.jammed && dg > 0 ? dg * .4 : dg; }   // a jammer eats its power: it holds its lead while it jams, it does not build one
    const arcAt = s => !!CC.arc && CC.targets.some(t => !t.state && (t.vent || t.type === 'town') && t.s - s > -70 && t.s - s < 440);   // nothing is dropped where a stare has to be flown
    if (lv.shed) { G.shed -= dt; if (G.shed <= 0) { if (G.gap > 90 && G.bburn <= 0 && !arcAt(G.s + G.gap)) shedDebris(); else G.shed = .4; } }
    /* The tag can wait; the mountain cannot. With the volcano or the town coming up there is no tag phase, or a long burn off the vent would put the bogey in range just as the town goes by underneath. */
    const arcSoon = !!CC.arc && (G.t < CC.arc.hold || CC.targets.some(t => !t.state && (t.vent || t.quiet || t.type === 'town' || (t.event && t.type === 'volcano')) && t.s - G.s > -40 && t.s - G.s < 1500));
    if (G.gap <= K.FINAL_GAP && G.bburn <= 0 && !G.inRange) {
      if (arcSoon) G.gap = Math.max(G.gap, K.FINAL_GAP - 4);
      else if (!canTag()) { G.sights = (G.sights || 0) + 1; const pts = 400 * G.leg * G.pm; G.score += pts; G.bburn = .8;   // before the story gets to tagging, close is as close as it goes: you saw it, and it leaves
        if (G.sights === 1) toast('Sighting', '+' + fmtScore(pts) + ' \u00b7 Close enough to see it. It opened the gap again.', 'good', 2.4); else toast('Sighting ' + G.sights, '+' + fmtScore(pts), 'good', 1); SND.go(); }
      else { G.inRange = true; G.rangeT = 6; if (!G.rangeTold) { G.rangeTold = true; toast('In range', 'Tap TAG to go for it, or keep imaging.', 'good big', 2.4); } else toast('In range', '', 'good', .9); SND.go(); } }
  }

  // hostiles arrive at set points of the orbit
  while (G.ti < CC.threats.length && CC.threats[G.ti].s <= G.s) spawnThreat(CC.threats[G.ti++]);
  updHostiles(dt);

  // laser link: bank what is on board halfway round
  const L = CC.L;
  if (L.has.laser && !G.lasered && frac(G.s / K.LEG) > .5) { G.lasered = true; if (G.board.length && !final) bank('Laser link'); }
  // squint: the swath slides sideways to meet the next marker
  if (L.squint) { let want = 0; for (const t of CC.targets) { const ds = t.s - G.s; if (!t.state && ds > K.SW_NEAR && ds < 260) { want = clamp(t.x - (G.x + K.SW_OFF), -L.squint, L.squint); break; } } G.sq += (want - G.sq) * Math.min(1, dt * 7); }

  // the green band follows what the next marker is made of, how far into the run you are, and the mode
  let nt = null; for (const t of CC.targets) if (!t.state && !((t.dark || t.rf) && !t.rev) && !(t.rf && t.rfk !== 'up') && t.s - G.s > K.SW_NEAR - 2) { nt = t; break; }
  G.want = nt && G.modesOn ? (nt.need || 'strip') : G.im;
  if (!(G.guide && G.guide.done) && nt && nt.need && !G.told[nt.need] && nt.s - G.s < 740) { G.told[nt.need] = true; if (G.im !== nt.need && !final) { G.teach = { need: nt.need, t: 0 }; SND.duck(true); } if (nt.need === 'spot') toast('Spot target', 'Violet square: switch to SPOT and hold CHIRP on it.', 'cool', 2.6); else if (nt.box != null) toast('Search box', 'Two ships with AIS tags, maybe more hulls. Switch to SCAN and sweep the whole box.', 'cool', 2.8); else toast('Cluster', 'White box: switch to SCAN and take all three at once.', 'cool', 2.6); }
  {
    const Z = CC.ZONE, Z0 = CC.ZONE0, lv = G.lv, hw = (Z0.a1 - Z0.a0) / 2 * (lv.band || 1) * (G.easy ? 1.25 : 1), cls = nt && lv.expo && G.im !== 'spot' ? (nt.ex || 0) : 0;
    if (!G.charging) G.zc += ((Z0.a0 + Z0.a1) / 2 + (cls < 0 ? -.17 : cls > 0 ? .12 : 0) - G.zc) * Math.min(1, dt * 7);
    if (G.im === 'spot') { Z.a0 = .93; Z.a1 = 1.02; Z.b0 = .6; Z.b1 = 1.02; }
    else { Z.a0 = G.zc - hw; Z.a1 = Math.min(.97, G.zc + hw); Z.b0 = Math.max(.08, Z.a0 - .2); Z.b1 = cls > 0 ? 1.02 : Math.min(.985, Z.a1 + .1); }
    if (cls && !G.told['e' + cls] && nt.s - G.s < 420) { G.told['e' + cls] = true; if (cls < 0) toast('Bright target', 'Metal and ice shine on radar: release early.', 'cool', 2.2); else toast('Dark target', 'Calm water and dry sand give a weak echo: hold longer.', 'cool', 2.2); }
  }
  G.jamOn = !G.trk && G.tags >= 1 && !final && G.im !== 'spot' && G.gap < 160 && Math.sin(G.t * .8) > .25;   // close to a bogey that has learned to jam, the needle stutters in bursts
  G.dark = G.tags >= 3 && CC.light(frac(G.s / K.LAP)) < .15; // and after the third tag it switches its lights off at night

  // targets against the swath
  let inSw = null;
  for (let i = CC.targets.length - 1; i >= 0; i--) {
    const t = CC.targets[i], ds = t.s - G.s;
    if (ds < -110) { CC.targets.splice(i, 1); continue; }
    if (t.type === 'town' && !t.alerted && ds < 700) { t.alerted = true; const st = G.sites[t.site], rev = CC.siteRev(t, st);   // the town under the volcano: SPOT work, and the second look has to match the first
      if (rev) { G.ghost = { s: t.s, x: t.x - clamp(st.dx, -2.5, 2.5) }; G.sayLater = { at: G.t + 1.1, a: 'The town again',   // the ring never sits so far off the town that a SPOT from it would not lock
 b: 'Same SPOT, same lane: put the middle of your swath on the cyan ring.' }; }
      else G.sayLater = { at: G.t + 1.1, a: 'The town', b: 'SPOT it after the vent. This image is the "before".' }; }
    if (t.site && !t.alerted && ds < 700) { t.alerted = true; const st = G.sites[t.site], rev = st && st.last === t.orbit - 1, what = t.site === 'field' ? 'dispersal site' : 'port';
      if (rev) { toast('Revisit', G.lv.angle ? 'Same lane as last time: put the swath centre on the cyan ring.' : 'Same ' + what + ', one orbit later. Image it to find the change.', 'cool', 2.4); if (G.lv.angle) G.ghost = { s: t.s, x: t.x - st.dx }; }
      else if (!G.siteTold) { G.siteTold = true; toast('Watch site', 'A ' + what + '. Image it now, and again next orbit.', 'cool', 2.2); } }
    if (t.quiet && CC.arc && !CC.arc.blown && ds < 520) { const A = CC.arc; A.blown = true; A.blowT = G.t; A.hold = G.t + 4; t.quiet = false;   // it goes off in front of you: the routine image is now the first image of an eruption
      G.shake = Math.max(G.shake || 0, 1); { const fx = $('fx'); fx.classList.remove('gA', 'gB', 'gC', 'hit', 'erupt'); void fx.offsetWidth; fx.classList.add('erupt'); try { if (navigator.vibrate) navigator.vibrate([80, 40, 160]); } catch (e) {} } toast('It is erupting', 'Forty years of nothing just ended in front of you. Image it.', 'bad big', 3.4); SND.erupt(); }
    if (t.event && !t.alerted && ds < 760) { t.alerted = true; if (t.quiet) toast('Volcano', 'Routine order: the monthly image for the observatory.', 'cool', 2.6); else { toast(FACTS[t.type].name, TASK[t.type], 'bad', 2.6); SND.alarm(); } }
    if (!t.wl && t.s - G.s < 0 && G.wing) { t.wl = true; wingLook(t); }
    if (t.state) continue;
    if (t.dark && !t.rev && G.wing === 'sigint' && t.s - G.s < 430) {   // its navigation radar gives it away long before you get there
      t.rev = true; t.state = 'gone'; G.boxDone[t.box] = true; G.inv.extra += .08; G.rf++; cueSpot(t.s + 600, clamp(t.x + (G.rand() * 2 - 1) * 5, -24, 38), 'darkship', -1, (t.seed || 1) + 3);
      toast('RF hit', 'A ship\u2019s radar with no AIS behind it. SPOT the violet marker ahead.', 'bad', 2.8); SND.alarm(); continue; }
    if (t.rf && !t.rev) {
      if (G.wing === 'sigint' && t.s - G.s < 600 && t.s - G.s > 60) {   // heard: it starts to pulse on the ground, and a line shows what registered it
        t.rev = true; G.rf++; G.pings.push({ s: t.s, x: t.x, t: G.clock }); if (G.pings.length > 3) G.pings.shift(); SND.lock();
        const up = t.rfk === 'up', k = up ? 'rfUp' : 'rfAny'; if (up) G.leads++;
        if (!G.wingTold[k]) { G.wingTold[k] = true; if (up) toast('Uplink', 'Amber rings and a line to the bogey: one of its terminals. Image it.', 'good', 3); else toast('Ordinary transmitter', 'White rings: a ship, an airport, a mast. Not ours. Leave it.', 'cool', 3); } }
      else { t.inSw = false; if (t.s - G.s < K.SW_NEAR - 2) t.state = 'gone'; continue; }
    }
    if (t.dark && !t.rev) { t.inSw = false; if (t.s - G.s < K.SW_NEAR - 2) { t.state = 'gone'; continue; } if (G.im !== 'scan') continue; }   // a hull nobody knows about: only a wide sweep can find it, and passing it is no miss
    if (t.vx) { t.x += t.vx * dt; if (Math.abs(t.x - t.x0) > 15) { t.vx = -t.vx; t.x = clamp(t.x, t.x0 - 15, t.x0 + 15); } }   // a convoy keeps moving while you line up
    const dx = t.x - (G.x + K.SW_OFF + G.sq);
    t.inSw = !final && ds >= G.bm.near + G.bz && ds <= G.bm.far + G.bz && Math.abs(dx) <= G.bm.half;
    if (t.inSw) inSw = t;
    if (ds < K.SW_NEAR - 2 && t !== G.spotTgt && t.rf && t.rfk !== 'up') { t.state = 'gone'; continue; }   // an ordinary transmitter left alone: correct
    if (ds < K.SW_NEAR - 2 && t !== G.spotTgt && G.jammed) { t.state = 'gone'; t.fx = 0; continue; }   // jammed: it went by unimaged, and that is not held against you
    if (ds < K.SW_NEAR - 2 && t !== G.spotTgt) { if (!final && G.wingLeft > 0 && !t.fake) { wingCapture(t); continue; } t.state = 'miss'; t.fx = 1; if (t.fake) continue; if (!final) { carryOver(t); handOff(t, true); G.combo = 0; G.passed++; G.gap += (t.event ? 24 : 9) * (G.easy ? .6 : 1); SND.miss();   // a missed marker lets the bogey jump ahead
      if (CC.arc && t.vent) { if (!CC.arc.vent) toast('Missed the vent', 'It comes round again next orbit.', 'bad', 1.8); }
      else if (CC.arc && t.type === 'town') { if (CC.siteRev(t, G.sites.town)) toast('Missed the town', 'The "before" image stays on file. Same SPOT, same lane, next orbit.', 'bad', 2.6); else toast('Missed the town', 'It comes round again next orbit.', 'bad', 1.8); }
      else if (t.event) toast('Missed it', 'The ' + FACTS[t.type].name.toLowerCase() + ' comes round again.', 'bad', 1.3); else if (t.site && G.sites[t.site] && G.sites[t.site].last === t.orbit - 1) toast('Chain broken', 'No image of the site this orbit. The next one is a new baseline.', 'bad', 1.6); } }
  }
  if (inSw && inSw !== G.swTone) SND.lock();
  G.swTone = inSw;

  // chirp: hold to swing the power needle, release to fire. On the bogey, hold the beam for the dwell.
  if (final) {
    IN.chirpEdge = false; G.spotTgt = null; G.bz = 0;
    const aligned = Math.abs(G.x - G.bx) < 6.5;
    if (IN.chirp && aligned) { G.dwell += dt; G.pulse = 1; } else G.dwell = Math.max(0, G.dwell - dt * .45);
    G.lockOn = IN.chirp && aligned; G.aligned = aligned;
    if (G.dwell >= dwellNeed()) { tagDone(); return; }
  } else if (G.jammed) { IN.chirpEdge = false; G.charging = false; G.charge = 0; G.spotTgt = null; G.spotT = 0;
  } else {
    if (G.im === 'spot') spotStep(dt);
    else if (IN.chirpEdge) { IN.chirpEdge = false; G.charging = true; G.charge = 0; G.cdir = 1; }
    if (G.charging && G.im !== 'spot') {
      G.charge += G.cdir * dt / (G.lv.chargeT || K.CHARGE_T) * (G.jamOn ? 1 + .55 * Math.sin(G.t * 21 + 2 * Math.sin(G.t * 6.3)) : 1);
      if (G.charge >= 1) { G.charge = 1; G.cdir = -1; } else if (G.charge <= 0) { G.charge = 0; G.cdir = 1; }
      if (!IN.chirp) fireChirp();
    }
  }

  // the downlink ring at the end of the orbit
  for (let i = CC.rings.length - 1; i >= 0; i--) {
    const g = CC.rings[i], ds = g.s - G.s;
    if (!g.state && ds <= 0) { if (Math.abs(g.x - G.x) <= K.GATE_R * (g.small ? .66 : 1)) downlink(g); else missRing(g); }
    if (ds < -160) CC.rings.splice(i, 1);
  }
  // debris
  for (let i = CC.debris.length - 1; i >= 0; i--) {
    const d = CC.debris[i], ds = d.s - G.s;
    if (!d.passed && ds <= 1.5) { d.passed = true; if (!final && !d.gone && Math.abs(d.x - G.x) < d.r + 2) { d.gone = true; G.contacts++; G.scarN++; if (G.shieldLeft > 0) { G.shieldLeft--; G.shake = .5; toast('Shield took it', '', 'cool', 1); SND.clang(); } else if (G.hullLeft > 0) { G.hullLeft--; G.shake = .5; toast('Armour held', '', 'cool', 1); SND.clang(); } else { G.hits++; knock(.65, 'Debris hit', 'The gap is opening.'); damage(1); } } }
    if (ds < -40) CC.debris.splice(i, 1);
  }

  // coaching, first orbit only
  if (final) hint('final', 'In range. Slide in behind the bogey and hold CHIRP.');
  else if (G.guide) hint('', '');
  else if (G.mis && G.leg === 1 && G.t < 9 && G.mis.brief.length < 150) hint('brief', G.mis.brief);   // a long briefing was read on the briefing sheet: it does not belong over the view
  else if (G.leg === 1 && !G.didCap && G.passed < 3) hint('aim', 'Put the swath on a marker. Hold CHIRP as it reaches the dashed line, release in the green.');
  else if (G.leg === 1 && G.didCap && G.t < 16) hint('burn', 'Every image fires your thruster. Close the gap before the bogey gets away.');
  else if (G.leg === 1 && frac(G.s / K.LEG) > .8 && frac(G.s / K.LEG) < .95) hint('ring', 'Fly through the green ring over the ground station to downlink your images.');
  else hint('', '');

  if (G.mis) { const gl = G.mis.goal(G); G.goalN = gl.n; G.goalOf = gl.of; if (gl.done) return G.mis.finale ? startFinale() : endRun('won'); if (G.mis.legs && G.leg > G.mis.legs) return endRun('time'); if (G.mis.fail && (G.failWhy = G.mis.fail(G))) return endRun('lost'); }   // some missions can also be lost outright
  if (G.gap >= K.LOST_GAP) endRun();
}
function step(dt) {
  G.clock += dt; music();
  if (G.mode === 'hangar') { CC.hangar.update(dt); return; }
  if (!G.paused) {
    if (G.mode === 'title') {   // drift slowly over the hurricane
      G.s += 13 * dt; G.x = CC.PLACES.cyclone.x - 12 + Math.sin(G.clock * .25) * 4; G.tx = G.x; G.vx = Math.cos(G.clock * .25) * 2; G.burn = lerp(G.burn, 0, dt * 3); G.v = K.V0;
    } else if (G.mode === 'intro') { introStep(dt);
    } else if (G.mode === 'count') {
      G.count -= dt; G.s += K.V0 * dt; steer(dt);
      const u = 1 - G.count / K.COUNT_T, was = G.dep; G.fair = u / .36; G.dep = clamp((u - .18) / .7, 0, 1);   // the fairing splits, then the satellite unfolds
      if (G.noUnfold) { G.fair = 2; G.dep = 1; }                                                                 // straight from the kick-off: that has happened already
      if (was < 1 && G.dep >= 1) { G.pulse = 1; SND.lock(); }
      const n = Math.ceil(G.count / .8);
      if (n !== G.lastCount && n > 0) { G.lastCount = n; toast(String(n), '', 'mid', .7); SND.count(); }
      if (G.count <= 0) { G.mode = 'run'; G.s = 0; IN.chirpEdge = false; SND.go(); }
    }
    else if (G.mode === 'run' || G.mode === 'final') { G.rdt = dt; sim(dt * focusStep(dt) * (G.easy ? EASY_T : 1) * (G.pace || 1)); }
    else if (G.mode === 'burn') {   // five seconds nobody can do anything about
      G.focusOn = false; G.focusK = lerp(G.focusK, 0, Math.min(1, dt * 5)); G.burnT += dt; G.s += G.v * dt * Math.max(.4, 1 - G.burnT * .1); G.burn = 0; G.gap += 60 * dt; G.shake = Math.max(G.shake, Math.min(1.4, G.burnT * .35));
      if (G.burnT > 4.4 && !G.flashed) { G.flashed = true; const fx = $('fx'); fx.classList.remove('gA', 'gB', 'gC', 'hit', 'burn'); void fx.offsetWidth; fx.classList.add('burn'); }
      if (G.burnT > 5) endRun('burn');
    }
    else if (G.mode === 'finale') {
      G.finT += dt; G.focusK = lerp(G.focusK, 0, Math.min(1, dt * 5)); G.s += G.v * dt * Math.max(0, 1 - G.finT * .45); G.burn = lerp(G.burn, 0, dt * 3); G.bt += dt; G.gap += 30 * dt; G.shake = 0;
      G.finK = clamp((G.finT - 1) / 4.4, 0, 1);   // a second to take the tag in, then the pull-back
      const n = G.finT < .25 ? -1 : G.finT < 3.7 ? 0 : G.finT < 7.3 ? 1 : 2; if (n !== G.finStep) { G.finStep = n; finaleSay(n); }
      if (G.finT > FIN_T || (G.finT > 1.5 && IN.skip)) { G.finK = 1; endRun('won'); }
    }
    else if (G.mode === 'fail') {
      G.focusOn = false; G.focusK = lerp(G.focusK, 0, Math.min(1, dt * 5));
      G.endT += dt; G.s += G.v * dt; G.burn = lerp(G.burn, 0, dt * 4); G.bt += dt; G.gap += 80 * dt;
      if (G.endT > 2 && !G.shown) { G.shown = true; showResults(); }
    }
  }
  G.pulse = Math.max(0, G.pulse - dt * 4.5);
  gfx.view(dt);
  if (AU.burnGain) AU.burnGain.gain.value = G.paused ? 0 : G.burn * .22;
  if (AU.chg) { const on = G.charging && !G.paused; AU.chgGain.gain.value = on ? .09 : 0; if (on) AU.chg.frequency.value = 480 * Math.pow(5, G.charge); }
  updateHud(dt);
}

/* ================= input ================= */
function bindInput() {
  const KEY = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  const press = () => { if (G.mode === 'run' || G.mode === 'final') { IN.chirp = true; IN.chirpEdge = true; } else if (G.mode === 'finale') IN.skip = true; };
  addEventListener('pointerdown', () => { if (G.mode === 'finale') IN.skip = true; });
  addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (e.repeat) { if (e.code === 'Space' || (e.code || '').startsWith('Arrow')) e.preventDefault(); return; }
    if (G.mode === 'intro') { if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); if (G.koT > .6) IN.skip = true; } return; }   // any of the usual keys skips the kick-off
    if (KEY[e.code]) { IN[KEY[e.code]] = true; e.preventDefault(); }
    else if (e.code === 'Space') { e.preventDefault(); press(); }
    else if (e.code === 'KeyP' || e.code === 'Escape') { if (G.mode === 'hangar') { if (e.code === 'Escape') CC.hangar.hide(); } else setPaused(!G.paused); }
    else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') setMode(CC.MODES[+e.code.slice(5) - 1]);
    else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); const i = CC.MODES.indexOf(G.im), d = e.code === 'ArrowUp' || e.code === 'KeyW' ? 1 : 2; setMode(CC.MODES[(i + d) % 3]); }
    else if (e.code === 'KeyT' || e.code === 'Enter') tagGo();
    else if (e.code === 'KeyH') openHangar();
    else if (e.code === 'Enter') { if (G.mode === 'hangar') return; if (!$('modes').hidden) { if (CC.has(store, 'ops')) begin('ops'); } else if (G.mode === 'title' && !$('playBtn').disabled) openModes(); else if (!$('results').hidden) $('againBtn').click(); else if (G.paused) setPaused(false); }
  });
  addEventListener('keyup', e => { if (KEY[e.code]) IN[KEY[e.code]] = false; else if (e.code === 'Space') IN.chirp = false; });
  const drag = el => {   // drag anywhere on the view or the pad to steer
    let id = null, lx = 0;
    el.addEventListener('pointerdown', e => { if (id !== null || G.mode === 'hangar') return; id = e.pointerId; lx = e.clientX; try { el.setPointerCapture(id); } catch (err) {} e.preventDefault(); });
    el.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const w = Math.min(gfx.VW, 520); G.tx = clamp(G.tx + (e.clientX - lx) * (2 * K.XMAX * 1.5 / w), -K.XMAX, K.XMAX); lx = e.clientX; });
    const up = e => { if (e.pointerId === id) id = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  drag($('gl')); drag($('pad'));
  const chirpBtn = $('chirpBtn');
  chirpBtn.addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); try { chirpBtn.setPointerCapture(e.pointerId); } catch (err) {} press(); });
  const cu = () => { IN.chirp = false; };
  chirpBtn.addEventListener('pointerup', cu); chirpBtn.addEventListener('pointercancel', cu);
  [chirpBtn, $('gl')].forEach(el => el.addEventListener('contextmenu', e => e.preventDefault()));

  for (const b of UI.modeSw.children) b.addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); setMode(b.dataset.m); });
  $('playBtn').addEventListener('click', () => { if (!store.all && !(store.camp[0] > 0) && !store.career.runs) { if (store.intro) openBrief(0); else startIntro('mission'); } else openModes(); });   // a first flight starts with the kick-off, then the first mission
  $('inSkip').addEventListener('click', e => { e.stopPropagation(); if (G.mode === 'intro') IN.skip = true; });
  $('bfIntro').addEventListener('click', () => startIntro('brief'));
  $('mOps').addEventListener('click', () => { if (CC.has(store, 'ops')) begin('ops'); }); $('mDaily').addEventListener('click', () => { if (CC.has(store, 'daily')) begin('daily'); });
  { const rb = $('mReset'); let armed = 0; rb.addEventListener('click', () => { if (Date.now() - armed > 4000) { armed = Date.now(); rb.querySelector('small').textContent = 'Tap again to erase stars, money, hangar and case file.'; return; }
      armed = 0; const keep = { muted: store.muted, music: store.music }; for (const k of SAVED) delete store[k]; Object.assign(store, JSON.parse(FRESH), keep, { v: 5 }); saveStore(); setLoadout(); $('modes').hidden = true; toTitle(); }); } $('mBack').addEventListener('click', closeModes);
  $('hangarBtn').addEventListener('click', openHangar); $('hangarBtn2').addEventListener('click', openHangar);
  $('againBtn').addEventListener('click', () => { if (G.next != null) openBrief(G.next); else startRun(); });
  $('bfGo').addEventListener('click', () => { $('brief').hidden = true; begin('camp', briefFor); });
  $('bfBack').addEventListener('click', openModes); $('mFile').addEventListener('click', openFile); $('flBack').addEventListener('click', openModes);
  $('homeBtn').addEventListener('click', () => { if (G.mis) openModes(); else toTitle(); });
  $('pauseBtn').addEventListener('click', () => setPaused(true));
  $('resumeBtn').addEventListener('click', () => setPaused(false));
  $('restartBtn').addEventListener('click', startRun);
  $('quitBtn').addEventListener('click', toTitle);
  $('muteBtn').addEventListener('click', () => {
    store.muted = !store.muted; saveStore(); audioInit();
    if (AU.out) AU.out.gain.value = store.muted ? 0 : .8;
    $('muteBtn').textContent = store.muted ? 'Sound off' : 'Sound on';
    if (!store.muted) tone(520, 2600, .13, 'sine', .2);
  });
  for (const b of $('pace').querySelectorAll('button')) b.addEventListener('click', () => { store.easy = b.dataset.e === '1'; saveStore(); paceLabel(); });
  const tog = () => { store.music = store.music === false; saveStore(); audioInit(); musicLabel(); music(); };
  $('musicBtn').addEventListener('click', tog); $('musicBtn2').addEventListener('click', tog);
  addEventListener('pointerdown', audioInit, true); addEventListener('keydown', audioInit, true);   // the first touch anywhere starts the sound, so the title has its music
  document.addEventListener('visibilitychange', () => { if (document.hidden) { setPaused(true); if (CC.MUS) CC.MUS.stop(); } else if (AU.ctx && AU.ctx.state !== 'running') AU.ctx.resume().catch(() => {}); });
  addEventListener('resize', gfx.resize);
}

/* ================= boot ================= */
function start(saved) {
  try { Object.assign(store, JSON.parse(localStorage.getItem('chirpchase.v2') || '{}')); } catch (e) {}
  if (saved && typeof saved === 'object') for (const k of SAVED) if (k in saved) store[k] = saved[k];
  store.career = Object.assign(CC.newCareer(), store.career || {}); store.career.bestOrbit = Math.max(store.career.bestOrbit, store.bestOrbit || 0);
  try { if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => { const o = {}; for (const k of SAVED) o[k] = store[k]; return o; }); } catch (e) {}
  ['toast', 'hint', 'chips', 'orbit', 'score', 'board', 'lapfill', 'gapbox', 'gapkm', 'gapfill', 'chirpBtn', 'bracket', 'rear', 'rearTxt', 'focus', 'focusFill', 'goal', 'modeSw', 'dmgTag', 'lapbar', 'pop', 'guide', 'tagBtn'].forEach(k => UI[k] = $(k));
  UI.tagBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); tagGo(); });
  UI.bracketTxt = UI.bracket.querySelector('span'); UI.chirpSub = UI.chirpBtn.querySelector('small');
  $('muteBtn').textContent = store.muted ? 'Sound off' : 'Sound on'; musicLabel();
  setTimeout(() => {   // let the title paint before the planet is generated
    const cannot = why => { $('playBtn').textContent = 'Cannot start'; $('bestLine').textContent = why; $('bestLine').style.color = 'var(--bogey)'; };
    if (typeof THREE === 'undefined') { cannot('The 3D library did not load. Check your connection and reload.'); return; }
    CC.buildWorld(); CC.applyLoadout(store);
    if (!gfx.init($('gl'))) { cannot('This game needs WebGL, which this browser is not offering. Try another browser or turn on hardware acceleration.'); return; }
    CC.grandfather(store);
    { const v0 = store.v || 0;
      if (v0 < 3) { store.bestOrbit = Math.ceil((store.bestOrbit || 0) / 2); store.career.bestOrbit = Math.ceil(store.career.bestOrbit / 2); }   // orbits are twice as long as they were
      if (v0 < 4 && store.camp && store.camp.some(x => x > 0)) { const old = store.camp.slice(); store.camp = CC.MISSIONS.map(m => { const j = CC.OLD_ORDER.indexOf(m.name); return j >= 0 ? old[j] || 0 : 0; }); }   // the campaign was reordered into acts: stars follow their missions
      if (v0 === 4 && store.camp && store.camp.some(x => x > 0)) { const old = store.camp.slice(); store.camp = CC.MISSIONS.map(m => { const j = CC.V4_ORDER.indexOf(m.name); return j >= 0 ? old[j] || 0 : 0; }); }   // Act 3 went in before the extra missions: stars follow their missions
      if (v0 < 5) { store.v = 5; saveStore(); } }
    bindInput(); setLoadout(); gfx.resize(); toTitle();
    const pb = $('playBtn'); pb.disabled = false; pb.textContent = 'Play'; $('hangarBtn').disabled = false;
    if (window.__CC_TEST) { window.__cc = { G, IN, K, step, frame: gfx.frame, damage, burnUp, tagGo, startIntro, startRun, showResults, endRun, CC, store, openHangar, setLoadout, toTitle, begin, openModes, setMode, music, audioInit, AU, setPaused, openBrief, openFile }; step(.016); gfx.frame(); return; }
    let last = 0;
    const loop = ts => { requestAnimationFrame(loop); const raw = ts - last; last = ts; step(Math.min(.05, raw / 1000 || .016)); gfx.frame(); if (!G.paused && raw < 500) gfx.adapt(raw); };
    requestAnimationFrame(loop);
  }, 30);
}
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(start);
else start((window.claude && window.claude.hot && window.claude.hot.data) || {});
})();
