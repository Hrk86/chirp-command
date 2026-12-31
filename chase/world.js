/* Chirp Chase · world.js
   Constants, the procedural planet (height, moisture, cloud cover and city maps), SAR image chips,
   and what each leg of an orbit contains. One orbit is once round the sphere, so the planet never repeats within a lap. */
(function () {
'use strict';
const CC = window.CC = {};

/* ---------- helpers ---------- */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const frac = f => f - Math.floor(f);
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const fmtScore = n => Math.round(n).toLocaleString('en-US');
CC.u = { TAU, clamp, lerp, smooth, frac, rng, fmtScore };

/* ---------- tuning. Distances are game units, shown to the player as km ---------- */
const K = CC.K = {
  R: 1500, ALT: 26,                    // planet radius, flight altitude of the satellites
  XMAX: 40, LATV: 50,                  // cross-track limit and top lateral speed
  V0: 150, V_SURGE: 58,                // cruise speed at the start; extra speed while the thruster fires
  SW_OFF: 10, SW_HALF: 9,              // radar swath: offset right of the ground track, half width
  SW_NEAR: 31, SW_FAR: 103,            // swath reach ahead of the satellite
  START_GAP: 200, FINAL_GAP: 36, LOST_GAP: 560, LAST_GAP: 500,
  DWELL: 1.2,                          // seconds of beam on the bogey to tag it
  CHARGE_T: .6,                        // seconds for the power needle to swing from empty to full
  GATE_R: 9.5,                         // how close to the centre of the downlink ring counts as through
  COUNT_T: 2.4
};
K.SPHERE = TAU * K.R;
K.W = 1;                               // how wide the corridor is, as a multiple of the original 40 km either side
CC.setField = w => { K.W = w; K.XMAX = 40 * w; K.LATV = 50 * (w > 1 ? w * .95 : 1); };   // a wider field is crossed at nearly the same pace: sideways speed grows with it
K.LAP = K.SPHERE;                      // one orbit of ground track: once round the globe, about a minute
K.LEG = K.LAP / 2;                     // from one ground station to the next. The difficulty steps up every leg
K.BAND = Math.PI / 3;                  // width of the mapped band, in radians
K.SW_MID = (K.SW_NEAR + K.SW_FAR) / 2;
CC.PAY = { A: .8, B: .5, C: 0 };     // seconds of thruster an image earns
CC.PTS = { A: 300, B: 200, C: 100 };
/* The power needle. Green is grade A, the amber shoulders are B, too little is noisy and too much saturates. */
CC.ZONE = { a0: .58, a1: .86, b0: .36, b1: .96 };   // the live band; game.js moves it with the ground, the orbit and the mode
CC.ZONE0 = { a0: .58, a1: .86 };                    // the band your loadout gives on mid-bright ground
/* Exposure: bright scenes saturate and dark scenes sink into the noise, so the green band sits lower or higher on the needle. -1 bright, +1 dark, otherwise mid.
   This is the class; game.js places each scene somewhere of its own inside it (sceneEv), and lets the band move over open water. */
CC.EXPO = { vessel: -1, darkship: -1, port: -1, city: -1, town: -1, cyclone: -1, volcano: -1, spill: 1, flood: 1 };   // storm-roughened sea and rough lava scatter a lot back; flat water mirrors the pulse away
CC.expoOf = (type, s) => { const e = CC.EXPO[type]; if (e !== undefined) return e; const b = CC.biome(frac(s / K.LAP)); return b === 'ice' ? -1 : b === 'desert' ? 1 : 0; };
/* Imaging modes. Strip is the standard pass. Spot stares at one small scene for detail. Scan sweeps a wide strip and takes everything in it, coarsely. */
CC.MODES = ['strip', 'spot', 'scan'];
CC.MODE = { strip: { name: 'Strip', color: 0xffb52e }, spot: { name: 'Spot', color: 0xc79bff }, scan: { name: 'Scan', color: 0xf2f6f8 } };
CC.zone = c => c >= CC.ZONE.a0 && c <= CC.ZONE.a1 ? 'A' : c >= CC.ZONE.b0 && c <= CC.ZONE.b1 ? 'B' : 'C';
/* Fixed places on every orbit, as a fraction of the lap and a cross-track offset. */
/* Places along the orbit, as a fraction of the way round. The pass runs: tropical ocean, a coast with a port, rainforest, desert, mountains,
   forest, the ice cap and the first ground station, a cold ocean, then the night side with a port city, and open sea back to the start. */
CC.PLACES = { field: { f: .262, x: 6 }, cyclone: { f: .09, x: 30 }, port: { f: .148, x: -10 }, volcano: { f: .33, x: -16 }, town: { f: .365, x: -6 }, fire: { f: .40, x: 12 }, city: { f: .70, x: 14 } };
CC.EVENTS = ['cyclone', 'fire', 'volcano', 'city'];
CC.LEG_EVENTS = [['cyclone', 'volcano', 'fire'], ['city']];          // which events lie on the day leg and on the night leg of an orbit
/* Which of the day side's events are tasked on each orbit: one at first, so every orbit asks for something different. */
CC.dayEvents = o => o <= 1 ? ['fire'] : o === 2 ? ['cyclone'] : o === 3 ? ['volcano', 'fire'] : o === 4 ? ['cyclone', 'volcano'] : ['cyclone', 'volcano', 'fire'];
/* Weather moves. The hurricane tracks towards the coast over five orbits, then a new one forms; the wildfire spreads. */
CC.stormAt = n => { const k = (n - 1) % 5; return { f: .078 + k * .011, x: 34 - k * 9 }; };
CC.fireGrow = n => 1 + .1 * Math.min(Math.max(n - 1, 0), 5);
const bump = (f, a, b, w) => smooth(a - w, a + w, f) * (1 - smooth(b - w, b + w, f));
/* What the ground is at a point of the orbit, for the look of it and for the radar: ice is bright, dry sand is dark. */
CC.biome = f => f > .452 && f < .552 ? 'ice' : f > .225 && f < .30 ? 'desert' : f > .305 && f < .36 ? 'mountain' : f > .16 && f < .22 ? 'forest' : '';

CC.FACTS = {
  darkship: { name: 'Dark vessel', fact: 'Ships have to broadcast who and where they are (AIS). One that has switched it off still reflects radar. A wide scan finds every hull; the ones with no matching signal get a closer look.' },
  field:    { name: 'Dispersal site', fact: 'Vehicles under nets and behind earth walls look alike in a single image. Two images from the same point of the orbit, compared, show which positions filled or emptied in between.' },
  tel:      { name: 'Launcher', fact: 'A mobile launcher is a long vehicle that moves between passes. In the open, radar shows it as a bright block with a long shadow. At this wavelength it cannot see through dense forest.' },
  emitter:  { name: 'Emitter', fact: 'Found by its radio signal, not by a customer\'s order: a radar, a relay or a jammer that somebody switched on. The listening satellite said where to look. The radar image says what it is.' },
  convoy:   { name: 'Convoy', fact: 'A radar image is built up over seconds. Anything that moves in that time is shifted along the flight direction, so the vehicles show up beside their road, not on it.' },
  vessel:   { name: 'Vessel',    fact: 'Steel hulls bounce the pulse straight back. A ship shows bright on dark water, transponder on or off.' },
  spill:    { name: 'Oil slick',      fact: 'Oil flattens the small waves that scatter radar, so a slick reads as a dark patch on the sea.' },
  airfield: { name: 'Airfield',       fact: 'Runways are smooth and mirror the pulse away from the sensor. They show as dark lines, day or night.' },
  flood:    { name: 'Flood extent',   fact: 'Calm floodwater reflects the pulse away, so flooded ground turns black, even under full cloud.' },
  fire:     { name: 'Wildfire',       fact: 'Smoke hides the ground from cameras. Radar passes through it and maps the burn scar while the fire is still going.' },
  port:     { name: 'Port',           fact: 'Cranes, containers and ships are metal with sharp corners, which bounce a radar pulse straight back. A port is one of the brightest things a radar sees.' },
  phase:    { name: 'Interferogram',  fact: 'A radar echo carries its phase: where in the wave it was when it came back. Image one place twice from the same lane and subtract the phases. Every full turn of the colours is ground that moved 1.5 cm toward or away from the satellite between the two passes. Game licence: here the second pass comes one orbit later. A real satellite is back in the same lane after a day at best.' },
  change:   { name: 'Change map',     fact: 'Two radar images taken from the same point in the orbit line up pixel for pixel. Compare them and only what changed is left: a ship that sailed, a new building, a flooded field.' },
  volcano:  { name: 'Volcano',        fact: 'Ash hides an eruption from cameras for days. Radar maps the fresh lava through it and shows how far the ground has swollen.' },
  town:     { name: 'Town',           fact: 'Two radar images from the same lane cancel wherever nothing moved. A roof that is in the first and missing from the second is counted as lost, through ash, smoke and night.' },
  city:     { name: 'City at night',  fact: 'Radar brings its own light, so a city images the same at midnight as at noon. Buildings bounce the pulse straight back and shine.' },
  cyclone:  { name: 'Hurricane',      fact: 'Radar reads wind from how rough the sea is, so the eye and the rain bands show through the cloud deck.' },
  bogey:    { name: 'Unknown object', fact: 'Aim the radar at another satellite and its own motion does the scanning. That is inverse SAR.' }
};

/* What an orbit holds. Each of the first few adds one thing; after that everything gets denser and faster. */
/* The level table is indexed by leg: half an orbit, from one ground station to the next, about half a minute. */
CC.baseLevel = function (n) {
  const intro = n === 1 ? 'Image the markers to stay on the bogey.'
    : n === 2 ? 'Debris from the bogey. Steer round it.'
    : n === 3 ? 'Interceptors, head-on. Stay off their red lines.'
    : n === 5 ? 'A stalker comes up behind. Sidestep when it lunges.'
    : n === 4 ? 'More debris. The bogey is pulling harder.' : 'Faster. More of everything.';
  return {
    n, intro,
    targets: Math.min(11, 7 + Math.floor((n - 1) / 2)),
    shed: n < 2 ? 0 : Math.max(1.15, 3.2 - (n - 2) * .42),   // seconds between debris drops; 0 means none
    shedMax: n < 4 ? 1 : n < 7 ? 2 : 3,
    ints: n < 3 ? 0 : Math.min(5, n - 2),
    pairs: n >= 6,
    stalkers: n < 5 ? 0 : n < 9 ? 1 : 2,
    drift: 4 + (n - 1) * 3.2,                               // how fast the bogey pulls away while you coast; it never stops growing
    speed: Math.min(1.5, 1 + (n - 1) * .04),
    expo: true,                                             // the ground decides where the green band sits (the first two missions switch this off)
    spot: n < 3 ? 0 : n < 7 ? 1 : 2,                        // markers that want Spot mode
    scan: n < 4 ? 0 : n < 8 ? 1 : 2,                        // clusters that want Scan mode
    rfn: 1, rfNoise: 2, rfCrowd: 5,             // transmitters: one that answers the bogey, two ordinary ones you could image by mistake, and a crowd of others off your track. Only a listening wingman hears any of them
    dark: 'sea',                                            // outside the missions, a cluster over water is a search box with one hull that is not transmitting
    chargeT: Math.max(.4, .6 - (n - 1) * .018),             // the needle swings faster every leg
    band: Math.max(.72, 1 - (n - 1) * .03),                 // and its green band narrows
    wob: n < 3 ? 0 : Math.min(.07, .028 + (n - 3) * .007), // over open water the band does not stand still, and less so every leg
    sites: ['port'], siteFrom: 2                            // the port is a watch site from the second orbit on
  };
};
/* A mission swaps in its own level table through the hook; everything else reads CC.level. */
/* Free play only asks for what the story has already taught: Spot, Scan, search boxes and watch sites join in as their missions are won. */
CC.OPS_DRIFT = [9, 1];   // Operations is the runner: the bogey pulls harder there than the level table says, and from the first leg (the first number is added, the second multiplies), so a careless run ends in about a minute
CC.level = n => { if (CC.levelHook) return CC.levelHook(n, CC.baseLevel); const lv = CC.baseLevel(n), s = CC.store, has = id => !CC.has || CC.has(s, id); if (!has('spot')) lv.spot = 0; if (!has('scan')) lv.scan = 0; if (!has('dark')) lv.dark = false; if (!has('sites')) lv.sites = [];
  if (has('convoy') && n >= 3 && n % 3 === 0) lv.convoys = 1; if (has('mobile') && n >= 4 && n % 4 === 0) lv.mobile = 3;   // what the missions Column and Relay taught comes back as kinds of order
  lv.drift = lv.drift * CC.OPS_DRIFT[1] + CC.OPS_DRIFT[0];
  if (has('walls') && n >= 7) Object.assign(lv, { intN: 3, intWall: 13, intCommit: .6, intHome: 34 });   // and from orbit 4 the interceptors come abreast, as in Head-on
  return lv; };

/* ---------- campaign: seven short missions, each about one thing. goal() says how far along you are; stars() rates a win ---------- */
{
  const rank = { C: 1, B: 2, A: 3 }, imgs = G => G.shots.filter(i => i.type !== 'bogey');
  const best = (G, type) => G.shots.reduce((m, i) => i.type === type ? Math.max(m, rank[i.grade]) : m, 0);
  const plainRun = { events: [], expo: false, spot: 0, scan: 0, sites: [] };
  CC.MISSIONS = [
    { name: 'First light', short: 'Take 3 images', three: 'Three stars: all three at grade A.',
      brief: 'Hold CHIRP as a marker reaches the dashed line and release in the green. Three images and you are done.',
      level: (n, base) => Object.assign(base(1), plainRun), legs: 2,
      goal: G => ({ n: imgs(G).length, of: 3, done: imgs(G).length >= 3 }),
      stars: G => { const a = imgs(G).filter(i => i.grade === 'A').length; return a >= 3 ? 3 : a >= 2 ? 2 : 1; } },
    { name: 'Downlink', short: 'Bank 4 images at one ground station', three: 'Three stars: bank seven at one station.',
      brief: 'An image only counts once it is on the ground. Fly through the green ring over the ground station with four on board.',
      level: (n, base) => Object.assign(base(1), plainRun, { targets: 9 }), legs: 2,
      goal: G => ({ n: Math.max(G.ringBest, G.board.length), of: 4, done: G.ringBest >= 4 }),
      stars: G => G.ringBest >= 7 ? 3 : G.ringBest >= 6 ? 2 : 1 },
    { name: 'Light and dark', short: 'Take 4 grade A images', three: 'Three stars: do it before the first ground station.',
      brief: 'The ground decides the chirp. Bright scenes (ships, ice) need a short one, dark scenes (oil slicks, floods, desert sand) a long one. No two scenes are equally bright: watch the green band slide as each marker comes in, and read the line under CHIRP.',
      level: (n, base) => Object.assign(base(1), plainRun, { expo: true, targets: 9 }), legs: 3,
      goal: G => { const a = imgs(G).filter(i => i.grade === 'A').length; return { n: a, of: 4, done: a >= 4 }; },
      stars: G => G.leg <= 1 ? 3 : G.leg <= 2 ? 2 : 1 },
    { name: 'Storm chaser', short: 'Image the hurricane eye and downlink it', three: 'Three stars: bring home a grade A of the eye.',
      brief: 'Priority tasking: a hurricane. Put the swath on the eye, then carry the image through the debris to the ground station.',
      level: (n, base) => Object.assign(base(2), plainRun, { events: ['cyclone'], expo: true }), legs: 4,
      goal: G => { const home = G.delivered.some(i => i.type === 'cyclone'), n = home ? 2 : G.board.some(i => i.type === 'cyclone') ? 1 : 0; return { n, of: 2, done: home }; },
      stars: G => G.delivered.reduce((m, i) => i.type === 'cyclone' ? Math.max(m, rank[i.grade]) : m, 1) },
    { name: 'Tag', tense: true, short: 'Tag the bogey', three: 'Three stars: tag it before the second ground station.',
      brief: 'Every image fires your thruster. Close to 36 km and a TAG button appears: tap it, slide in behind the bogey and hold CHIRP until the ring fills.',
      level: (n, base) => Object.assign(base(Math.min(n, 2)), plainRun, { expo: true, drift: 5 + n }), legs: 5,
      goal: G => ({ n: G.tags, of: 1, done: G.tags >= 1 }),
      stars: G => G.leg <= 2 ? 3 : G.leg <= 3 ? 2 : 1 },
    { name: 'Spotlight', short: 'Take 3 Spot images', three: 'Three stars: do it before the first ground station.',
      brief: 'A violet square wants detail. Switch to SPOT, line the small square up on it and hold CHIRP until the needle is full. You cannot dodge while you stare.',
      level: (n, base) => Object.assign(base(2), plainRun, { expo: true, spot: 3, targets: 9 }), legs: 3,
      goal: G => ({ n: G.spots, of: 3, done: G.spots >= 3 }),
      stars: G => G.leg <= 1 ? 3 : G.leg <= 2 ? 2 : 1 },
    { name: 'Head-on', tense: true, short: 'Hold contact past 2 ground stations', three: 'Three stars: never get rammed. Rammed four times and the insurer withdraws cover.',
      fail: G => G.rams >= 4 ? 'Rammed four times. The insurer has withdrawn cover for the day.' : '',
      brief: 'They come three abreast now, pick their lines late and leave a gap between each. Stepping aside is not enough: find the gap between two red lines, or get clear of the whole wall. And keep imaging, or the object is gone.',
      level: (n, base) => Object.assign(base(4), plainRun, { expo: true, ints: 6, intN: 3, intWall: 13, intCommit: .6, intHome: 34, shed: 0, drift: 11 }),
      goal: G => ({ n: G.leg - 1, of: 2, done: G.leg >= 3 }),
      stars: G => G.rams === 0 ? 3 : G.rams <= 1 ? 2 : 1 },
    { name: 'Wide area', short: 'Sweep 2 clusters with Scan', three: 'Three stars: take all three markers in both sweeps.',
      brief: 'A white box holds three small targets. Switch to SCAN, put the wide swath over the box and one chirp takes them all, at grade B.',
      level: (n, base) => Object.assign(base(3), plainRun, { expo: true, scan: 2, ints: 1 }), legs: 3,
      goal: G => ({ n: G.multi, of: 2, done: G.multi >= 2 }),
      stars: G => G.full >= 2 ? 3 : G.full >= 1 ? 2 : 1 },
    { name: 'Ash', arc: true, short: 'Follow the eruption to a damage map', three: 'Three stars: the vent on file, and the damage map at grade A by the third orbit.',
      brief: 'One image of the volcano first. If it shows anything new, the next orbit is SPOT work: the vent, then the town below it. The orbit after that is the same SPOT on the town from the same lane. Two images that line up subtract, and what is left over is the damage.',
      level: (n, base) => Object.assign(base(3), { events: [], sites: [], arc: true, angle: true, modes: true, spot: 0, scan: 0, drift: 7 }), legs: 12,   // three orbits is a long job: the bogey is not the point of this one
      /* What is due now, for the line under the orbit counter. */
      now: G => { const A = CC.arc || {}; return !A.seen ? 'Image the volcano' : !A.base ? (A.vent ? 'SPOT the town' : 'SPOT the vent, then the town') : A.vent ? 'SPOT the town again, same lane' : 'SPOT the vent, and the town again'; },
      /* The damage map closes the job. The vent is the observatory's half of it: wanted, and counted in the stars, but nobody waits another orbit for it. */
      goal: G => { const A = CC.arc || {}, n = (A.seen ? 1 : 0) + (A.base ? 1 : 0) + (A.dmg ? 1 : 0); return { n, of: 3, done: n >= 3 }; },
      stars: G => { const A = CC.arc || {}, dm = G.shots.reduce((m, i) => i.type === 'change' ? Math.max(m, rank[i.grade]) : m, 0), orb = Math.ceil(G.leg / 2); return A.vent && orb <= 3 && dm >= 3 ? 3 : orb <= 4 && dm >= 2 ? 2 : 1; } },
    { name: 'Change watch', short: 'Detect change at the port twice', three: 'Three stars: both change maps at grade A.',
      brief: 'Image the port, then image it again on the next orbit. Two images from the same spot show what changed in between. Miss an orbit and you start over.',
      level: (n, base) => Object.assign(base(Math.min(n + 1, 3)), { events: [], sites: ['port'], siteFrom: 1, drift: 7 }), legs: 8,
      goal: G => ({ n: G.changes, of: 2, done: G.changes >= 2 }),
      stars: G => { const w = G.shots.filter(i => i.type === 'change').reduce((m, i) => Math.min(m, rank[i.grade]), 3); return Math.max(1, w); } },
    { name: 'The long chase', tense: true, tricks: true, finale: true, short: 'Tag the bogey 3 times', three: 'Three stars: do it within two orbits.',
      brief: 'Three tags, and it answers each one. After the first it jams you: your radar is down for a few seconds at a time, so fly and wait. On every approach after that it shoots back down your lane: step off the red line, then come back. After the second it drops its shell at you, and what is left is smaller and quicker.',
      level: (n, base) => base(n + 2),
      goal: G => ({ n: G.tags, of: 3, done: G.tags >= 3 }),
      stars: G => G.leg <= 4 ? 3 : G.leg <= 6 ? 2 : 1 }
  ];
}

/* ---------- the story. Act 1, "First light": a new operator, ordinary customers, and an object ahead that is in nobody's catalogue.
   Told dry. story: read before launch. after: one line on a win. The case file collects what is known about the bogey. ---------- */
CC.ACT1 = [
  { day: 1, client: 'a logistics firm', scene: .92, story: 'Commissioning is over. The satellite works, which surprised at least one person on the team. Your first customer wants three images of anything at all, mostly to test the invoice address. There is also an object ahead of you that is in no catalogue. It is probably nothing.',
    after: 'Three images delivered. The customer says they are very grey. That is how radar looks. The object ahead is still ahead.' },
  { day: 2, client: 'the same logistics firm', scene: .46, beat: 'ring', story: 'An image on the satellite is a rumour. An image on the ground is a product. The polar station has a slot for you. So, it seems, does the object: it is heading for the same station.',
    after: 'The images are on the ground. The station log shows one other pass today, by nobody.' },
  { day: 3, client: 'an insurer', scene: .135, beat: 'hop', story: 'An insurer wants ships, slicks and floods in one pass, and would like them all to look the same. They will not. Meanwhile, keep an eye on the object. Things in catalogues hold their orbit.',
    after: 'The insurer is satisfied, which is rare. We asked the catalogue people about the object. They asked us what object.' },
  { day: 5, client: 'civil protection', scene: .07, beat: 'drop', story: 'A hurricane. Every camera in orbit sees the top of a cloud. You see the sea underneath it. Civil protection wants the eye, on the ground, today. The object is over the storm as well. It does not appear to be helping.',
    after: 'The eye is on the ground and the forecast got better. The object left wreckage in your path on its way out. All of it on your side. We have started writing things down.',
    summary: 'End of Act 1. Known: it keeps station ahead of you, uses your ground station, changes orbit when it likes, and litters. Not known: whose it is, what it wants, what it does next.' }
];
{
  const M = CC.MISSIONS, by = n => M.find(m => m.name === n), rank = { C: 1, B: 2, A: 3 };
  const quiet = { events: [], sites: [], spot: 0, scan: 0, expo: true };
  M.push(
    { name: 'Dark fleet', short: 'Identify 3 dark vessels', three: 'Three stars: do it before the second ground station.',
      brief: 'A search box at sea shows two ships with AIS tags. There are more hulls than names. SCAN the whole box: the hull with no tag sets off the alarm, and a violet marker appears further on. SPOT that one.',
      level: (n, base) => Object.assign(base(3), quiet, { scan: 2, dark: true, modes: true, ints: n > 1 ? 1 : 0, shed: n > 1 ? 2.4 : 0 }), legs: 5,   // the first half orbit is left in peace: it is where the routine is learned
      goal: G => ({ n: G.darkId, of: 3, done: G.darkId >= 3 }), stars: G => G.leg <= 2 ? 3 : G.leg <= 3 ? 2 : 1 },
    { name: 'Relay', short: 'Bank 10 images through mobile stations', three: 'Three stars: miss no more than one station.',
      brief: 'Four small rings a leg instead of one big one. Each takes three images at most, oldest first. An image loses value while it waits on board, so take the next ring rather than the next marker.',
      level: (n, base) => Object.assign(base(3), quiet, { mobile: 4, fresh: true, ints: 1, targets: 10 }), legs: 4,
      goal: G => { const n = G.delivered.filter(i => i.type !== 'bogey').length; return { n, of: 10, done: n >= 10 }; }, stars: G => G.ringMiss <= 1 ? 3 : G.ringMiss <= 3 ? 2 : 1 },
    { name: 'Hide and seek', short: 'Find 2 launchers', three: 'Three stars: never revisit from the wrong lane.',
      brief: 'One image of the site shows nothing. Two do. Orbit 1: image the dispersal site in the desert. Orbit 2: image it again from the same lane, with the middle of your swath on the cyan ring. The two images are compared, a violet marker appears ahead where a launcher has arrived: switch to SPOT and stare at it. Twice.',
      level: (n, base) => Object.assign(base(Math.min(n + 1, 3)), { events: [], sites: ['field'], siteFrom: 1, angle: true, modes: true, drift: 5, spot: 0, scan: 0 }), legs: 10,
      goal: G => ({ n: G.launchers, of: 2, done: G.launchers >= 2 }), stars: G => G.offAngle === 0 ? 3 : G.offAngle === 1 ? 2 : 1 },
    { name: 'Millimetres', insar: true, short: 'Take 3 interferograms, one of them of the desert site', three: 'Three stars: all three with clean rings, inside two orbits.',
      brief: 'Orbit 1: image the amber markers over land as usual, the desert site among them. Orbit 2: a dashed line shows the lane you just flew, and a REPEAT PASS marker stands where a good image was taken over land. Stay on the line and image the place again. The small picture over the marker shows what you would get: stripes mean you are off the line.',
      level: (n, base) => Object.assign(base(2), quiet, { insar: true, dry: true, targets: 9, drift: 5, shed: n > 2 ? 2.6 : 0 }), legs: 8,   // the first orbit is left in peace: it is the one the second is measured against
      now: G => G.orbit < 2 ? 'Image the markers over land' : G.phaseSite ? 'Fly the dashed line: repeat passes' : 'Fly the dashed line to the desert site',
      goal: G => { const site = G.phaseSite ? 1 : 0, n = Math.min(2, (G.phaseN || 0) - site) + site; return { n, of: 3, done: n >= 3 }; },
      stars: G => (G.phaseClean || 0) >= 3 && G.leg <= 4 ? 3 : (G.phaseClean || 0) >= 2 ? 2 : 1 },
    { name: 'Column', short: 'Image 6 moving vehicles', three: 'Three stars: three of them at grade A.',
      brief: 'These markers slide sideways while you approach. Put the swath where they will be, not where they are. One SCAN sweep can take a whole column.',
      level: (n, base) => Object.assign(base(3), quiet, { convoys: 2, scan: 0, expo: false, ints: 1 }), legs: 4,
      goal: G => ({ n: G.moved, of: 6, done: G.moved >= 6 }), stars: G => { const a = G.shots.filter(i => i.type === 'convoy' && i.grade === 'A').length; return a >= 3 ? 3 : a >= 1 ? 2 : 1; } });
  /* Act 3, "The proof": four missions that turn a pattern into something nobody can wave away. Two of them lend you a wingman for the job. */
  M.push(
    { name: 'Fingerprint', short: 'Image 4 of its ground terminals', three: 'Three stars: image no ordinary transmitter.', wing: 'sigint',
      brief: 'A listening satellite flies with you today. Every transmitter it hears starts to pulse on the ground. White rings are ordinary: a ship, an airport, a TV mast. Amber rings with a line up to the bogey are its terminals. Image four of those, and leave the white ones alone.',
      level: (n, base) => Object.assign(base(3), quiet, { rfOn: true, rfn: 3, rfNoise: 5, rfCrowd: 16, targets: 5, ints: n > 1 ? 1 : 0 }), legs: 6,
      goal: G => ({ n: G.upN, of: 4, done: G.upN >= 4 }), stars: G => G.falseLeads === 0 ? 3 : G.falseLeads <= 1 ? 2 : 1 },
    { name: 'Daylight', short: 'Bring back 9 photographs', three: 'Three stars: do it within three half orbits.', wing: 'optical',
      brief: 'A camera satellite flies with you today. Every marker you image at grade A or B also gets a photograph, but only in daylight under a clear sky. Under cloud and on the night side it brings back nothing.',
      level: (n, base) => Object.assign(base(3), quiet, { convoys: 1, ints: 1, targets: 10 }), legs: 6,
      goal: G => { const n = G.shots.filter(i => i.mode === 'optical').length; return { n, of: 9, done: n >= 9 }; }, stars: G => G.leg <= 3 ? 3 : G.leg <= 4 ? 2 : 1 },
    { name: 'It has noticed', tense: true, short: 'Deliver 12 images', three: 'Three stars: take no more than one hit.',
      brief: 'Interceptors from the front, the inspector from behind, and twelve images that have to reach the ground. Only images banked at a ground station count.',
      level: (n, base) => Object.assign(base(Math.min(n + 2, 5)), quiet, { stalkers: 1, ints: 2, targets: 9 }), legs: 6,
      goal: G => { const n = G.delivered.filter(i => i.type !== 'bogey' && i.grade !== 'C' && !i.fake).length; return { n, of: 12, done: n >= 12 }; }, stars: G => G.contacts + G.rams <= 1 ? 3 : G.contacts + G.rams <= 3 ? 2 : 1 },
    { name: 'Its name', tense: true, slow: true, short: 'Tag the bogey 3 times', three: 'Three stars: do it within two orbits.',
      brief: 'Close to 36 km, slide in behind it and hold CHIRP until the ring fills. Three times in one flight. It will jam, plant decoys and go dark. Keep imaging to stay close.',
      level: (n, base) => Object.assign(base(Math.min(n + 1, 4)), quiet, { drift: 5 + n }), legs: 12,
      goal: G => ({ n: G.tags, of: 3, done: G.tags >= 3 }), stars: G => G.leg <= 4 ? 3 : G.leg <= 7 ? 2 : 1 });
  const ACT3 = [
    ['Fingerprint', { day: 24, client: 'a regulator with a spectrum problem', scene: .33, story: 'Something on the ground answers it. For this job a listening satellite flies with you, on loan. It takes no pictures: it hears transmitters and marks where they are. You image what it marks. Bring back four.',
      after: 'Four transmitters, all silent unless the object is overhead. The regulator has no licence on file for any of them. The regulator sounded tired.' }],
    ['Daylight', { day: 27, client: 'a ministry, through a law firm', scene: .262, story: 'The people who decide things do not read radar. They want a photograph. A camera satellite flies with you today. It needs the sun up and a clear sky, so choose your markers.',
      after: 'Nine photographs, each with the radar image of the same second. The law firm asked whether the vehicles could be made to look less long. They could not.' }],
    ['It has noticed', { day: 28, client: 'everyone who received the photographs', scene: .58, story: 'The photographs went out this morning. By the afternoon its escort had changed orbit to meet yours, and the thing with arms is closing from behind. Twelve images have to reach the ground today. Deliver first. Dodge second.',
      after: 'Twelve delivered. It has now spent more fuel on us than on anything else it does. We take that as a review.' }],
    ['Its name', { day: 30, client: 'the catalogue', scene: .4, story: 'Three clean looks in one flight, and the catalogue will have to write something in the box. It will do everything it has done before, at once. It has also never been this close to being described.',
      after: 'Three looks, published within the hour. Nobody has claimed it. The catalogue had to call it something.',
      summary: 'End of the case. It has a number, a name it did not choose and a file anyone can read. Eleven days later it came down. Since Tuesday there is another object 200 km ahead of you. It is not in the catalogue.' }]
  ];
  /* Act 2, "The pattern": the skill missions get their place in the story, the new ones carry the evidence. */
  const ACT2 = [
    ['Tag', { day: 8, client: 'ourselves', scene: .30, story: 'We would like a picture of it. Radar can image a satellite the way it images a ship, if you sit behind it long enough. Close the gap and hold the beam. It may object.',
      after: 'One coarse image. A body and two wings. We sent it to four agencies. Three replied that it is not theirs. One did not reply.' }],
    ['Spotlight', { day: 9, client: 'a port authority', scene: .148, story: 'The port authority wants detail on three berths. This has nothing to do with the object, except that it slowed down over the port as well.',
      after: 'Three sharp images. In one, a ship lies at a quay that the port\'s own records show as empty.' }],
    ['Wide area', { day: 10, client: 'the coast guard', scene: .03, story: 'The coast guard wants a wide look at the approaches. One sweep, many ships. They are counting something and will not say what.',
      after: 'The count does not match the port register. More hulls than names.' }],
    ['Dark fleet', { day: 12, client: 'the coast guard', scene: .6, story: 'Ships have to broadcast who they are. Some of the hulls off this coast have stopped. A wide scan finds all of them; the quiet ones need a closer look. The object is overhead again. It is always overhead when they go quiet.',
      after: 'Three ships with their transponders off, all bound for the same port. Each went quiet within a minute of the object rising.' }],
    ['Relay', { day: 14, client: 'civil protection', scene: .2, story: 'The client has stopped using the polar station. Things sent through it were turning up elsewhere within the hour. They now bring their own antennas, on trucks: small dishes, short contacts, three images a pass. Do not hoard.',
      after: 'Ten images down, none of them through the polar station. Nothing leaked. We are not saying those two facts are related. We are writing them next to each other.' }],
    ['Change watch', { day: 16, client: 'the port authority, quietly', scene: .148, story: 'Something is unloaded at the port between your passes. Image the same quay on two orbits and compare. Nobody on the quay will mind: it is dark, and they think that helps.',
      after: 'The change map shows cargo that arrives between passes and is gone by the next. Long cargo.' }],
    ['Hide and seek', { day: 19, client: 'someone who did not give a name', scene: .262, story: 'The long cargo went inland. There is a dispersal site in the desert: earth walls, nets, tracks. One image tells you nothing. Two from exactly the same lane tell you which position filled.',
      after: 'Two launchers, found by subtraction. Both were moved the night after the object changed orbit. We have stopped calling that a coincidence.' }],
    ['Millimetres', { day: 20, client: 'the same someone', scene: .262, story: 'The images from the desert show trucks leaving the site every night, loaded with earth. Nobody has seen a hole. A radar echo also carries its phase: fly the same orbit twice, image the same ground, and the two echoes interfere. Every ring of colour is a centimetre and a half that the ground moved in between. If somebody is digging, the ground will say so.',
      after: 'Three interferograms. Two show desert doing what desert does, which is nothing. The third has rings beside the earth walls: the ground there sank by centimetres between two passes. Nothing was added to the site. Something is being taken out from under it.' }],
    ['Column', { day: 21, client: 'the same someone', scene: .33, story: 'A convoy is moving between sites and will not keep still for you. In your image the vehicles will sit beside their road instead of on it. That is physics, not a mistake.',
      after: 'The convoy changed road twice, both times just after the object passed over. Somebody is giving directions from orbit.',
      summary: 'End of Act 2. Known: ships go quiet under it, it listens at the polar station, and what they unload ends up in the desert, some of it under the desert, on roads it chooses. Not known: its name. That takes proof.' }]
  ];
  CC.ACT1.forEach((a, i) => Object.assign(M[i], a, { act: 1 }));
  ACT2.forEach(([n, o]) => Object.assign(by(n), o, { act: 2 })); ACT3.forEach(([n, o]) => Object.assign(by(n), o, { act: 3 }));
  /* The epilogue. The first object came down; the ones after it did not wait long. These three are set after the case is closed. */
  Object.assign(by('Head-on'), { epi: true, day: 53, client: 'the insurer', scene: .58, story: 'Object 61702 burned up twelve days ago. The one that turned up afterwards has been ahead of you ever since and already has an escort. They come at you three abreast and choose their lines late. The insurer would like to know whether this is going to be a regular thing.',
    after: 'A whole orbit with company, and the contact held. The insurer has stopped asking and started a spreadsheet.' });
  Object.assign(by('Ash'), { epi: true, day: 57, client: 'a volcano observatory, then civil protection', scene: .33, story: 'Ordinary work, for once. A volcano observatory orders the same image every month and has filed forty years of nothing. There is a town at the foot of the mountain. The new object is overhead while we take the picture. It seems to like what we like.',
    after: 'The damage map reached civil protection eleven minutes after the pass. The town had been empty since our second orbit, which is what the second orbit was for. The object watched all three. We have stopped finding that surprising, which is its own problem.' });
  Object.assign(by('The long chase'), { epi: true, day: 62, client: 'the catalogue, again', scene: .4, story: 'Same method as last time: three looks in one flight, and the catalogue has to write a second card. This one has read our report on the first one. It starts where the other left off.',
    after: 'Three looks. The catalogue has entered it as BOGEY 2. Nobody has claimed this one either. Somewhere, somebody is building a third.' });
  CC.OLD_ORDER = M.slice(0, 11).map(m => m.name);   // the order saved stars were recorded in before the acts existed
  CC.V4_ORDER = ['First light', 'Downlink', 'Light and dark', 'Storm chaser'].concat(ACT2.map(a => a[0]), ['Head-on', 'Ash', 'The long chase']);   // the order stars were saved in (Ash stands where Night shift stood) before Act 3
  const order = ['First light', 'Downlink', 'Light and dark', 'Storm chaser'].concat(ACT2.map(a => a[0]), ACT3.map(a => a[0]), ['Head-on', 'Ash', 'The long chase']);
  CC.V5_ORDER = order.filter(n => n !== 'Millimetres');   // the order stars were saved in before Millimetres went into Act 2; it also keeps every older mission on the course it always had
  CC.MISSIONS = order.map(by);
  CC.ACTS = { 0: 'Act 1 · First light', 4: 'Act 2 · The pattern' }; CC.ACTS[4 + ACT2.length] = 'Act 3 · The proof'; CC.ACTS[4 + ACT2.length + ACT3.length] = 'Epilogue · The next one';
}
/* ---------- the campaign as it is flown: twelve missions in three acts. The twenty above stay as building blocks: eight of them fold into the twelve,
   and what they taught turns up in Operations as a kind of order. Each mission has one moment that is shown in flight instead of told in the briefing.
   A briefing is one line of story and one line of task, about forty words together. ---------- */
{
  const ALL = CC.MISSIONS, by = n => ALL.find(m => m.name === n), rank = { C: 1, B: 2, A: 3 }, imgs = G => G.shots.filter(i => i.type !== 'bogey'), st = () => CC.G || {};
  const quiet = { events: [], sites: [], spot: 0, scan: 0, expo: true }, plainRun = { events: [], expo: false, spot: 0, scan: 0, sites: [] };
  CC.ALL_MISSIONS = ALL; CC.V6_ORDER = ALL.map(m => m.name);   // the order stars were saved in while there were twenty
  const T = [
    ['First light', 1, { day: 1, client: 'a logistics firm', scene: .92, beat: 'ring', legs: 3, short: 'Deliver 3 images', three: 'Three stars: three of them at grade A.',
      story: 'CHIRP-02 is on station. The insurer wrote \u201cdebris\u201d on the form. There is an object 200 km ahead that is in no catalogue. It is probably nothing.',
      brief: 'Take three images and fly through the green ring to deliver them.',
      after: 'Three images on the ground. The object crossed the station\u2019s beam eleven seconds before you did. The station logged it as noise.',
      level: (n, base) => Object.assign(base(1), plainRun),
      now: G => G.board.length >= 3 ? 'Through the green ring' : 'Take 3 images',
      goal: G => { const done = G.ringBest >= 3; return { n: done ? 4 : Math.min(3, G.board.length), of: 4, done }; },
      stars: G => { const a = G.delivered.filter(i => i.grade === 'A').length; return a >= 3 ? 3 : a >= 2 ? 2 : 1; } }],
    ['Light and dark', 1, { day: 3, client: 'the insurer, as a customer', scene: .135, beat: 'hop',
      story: 'The insurer is now a customer and wants its flood plains sharp. The object is still ahead. The catalogue has no record of it and no interest.',
      brief: 'Bright ground: short hold. Dark ground: long hold. Take four grade A images.',
      after: 'Four sharp images. The object changed orbit twice while you took them. The insurer has thanked us for our letter.' }],
    ['Storm chaser', 1, { day: 5, client: 'civil protection', scene: .07, beat: 'drop',
      story: 'A hurricane is coming ashore and nobody can see under the cloud. Radar can. Civil protection wants the eye before landfall.',
      brief: 'Image the eye and bring it home through the ring. Expect company.',
      after: 'The eye is on the ground. Over it, the object left wreckage in your lane. The insurer says this proves there is debris up there.',
      summary: 'End of Act 1. It keeps station ahead of us, uses our ground station, changes orbit when it likes, and litters. The form still says debris.' }],
    ['Tag', 2, { day: 8, client: 'ourselves', scene: .30,
      story: 'If the insurer wants proof, we will take its picture. Nobody has asked us to. Nobody has said no.',
      brief: 'Image markers to close the gap. Inside 36 km press TAG and hold the beam on the bogey.',
      after: 'One radar image, coarse. A body, two wings, and something folded at its side. The catalogue calls it interesting and has opened a ticket.' }],
    ['Dark fleet', 2, { day: 12, client: 'the coast guard', scene: .6, legs: 8, short: 'Identify 2 dark vessels', three: 'Three stars: both inside two orbits.',
      story: 'Ships keep switching off their transponders in the same waters. We checked the dates. They are the days the object passes overhead.',
      brief: 'SCAN a search box to find the hull with no name. One orbit later, SPOT it where you found it. Find two.',
      after: 'Two ships with no names, both where the object had just been. Under it, transponders go quiet.',
      level: (n, base) => n === 1 ? Object.assign(base(2), plainRun, { expo: true, spot: 3, targets: 8, modes: true }) : Object.assign(base(3), quiet, { scan: 2, dark: true, modes: true, ints: n > 4 ? 1 : 0, shed: n > 4 ? 2.4 : 0 }),   // half an orbit of Spot practice, then search boxes. One satellite cannot look twice in one pass: what a Scan finds is Spotted one orbit later
      now: G => G.leg <= 1 ? 'SPOT the violet squares' : (G.darkFound || 0) > G.darkId ? 'SPOT the dark hull' : 'SCAN the search boxes',
      goal: G => ({ n: G.darkId, of: 2, done: G.darkId >= 2 }), stars: G => G.leg <= 4 ? 3 : G.leg <= 6 ? 2 : 1 }],
    ['Change watch', 2, { day: 16, client: 'a port authority, quietly', scene: .148, legs: 10, short: 'Find the change at the port, then image 3 trucks', three: 'Three stars: the change map at grade A.',
      story: 'One port has a night shift that is not in its own records. The port authority would like to know what it unloads, without asking.',
      brief: 'SPOT the port on two orbits from the same lane. Then image three of the trucks that leave.',
      after: 'Long cargo on the quay that was not there an orbit earlier, and a column of trucks taking it inland. The object was overhead for both.',
      level: (n, base) => Object.assign(base(Math.min(n + 1, 3)), { events: [], sites: ['port'], siteFrom: 1, drift: 7 }, (st().changes || 0) >= 1 ? { convoys: 1, sites: [] } : {}),   // once the change is on file, what is left of the mission is the column
      now: G => G.changes < 1 ? (G.sites.port ? 'SPOT the port again, same lane' : 'SPOT the port') : 'Image the trucks',
      goal: G => { const n = Math.min(1, G.changes) + Math.min(3, G.moved); return { n, of: 4, done: G.changes >= 1 && G.moved >= 3 }; },
      stars: G => Math.max(1, G.shots.reduce((m, i) => i.type === 'change' ? Math.max(m, rank[i.grade]) : m, 0)) }],
    ['Hide and seek', 2, { day: 19, client: 'someone who did not give a name', scene: .262, legs: 10, short: 'Find the launcher', three: 'Three stars: every pass from the same lane.',
      story: 'The trucks ended up in the desert. What they carried is parked under nets, and it moves when nobody is looking.',
      brief: 'SPOT the site each orbit from the same lane. When a position fills, SPOT it on the next orbit.',
      after: 'A launcher, long as two trucks, backing under its net while you watched. It did not hurry. It knew when you would be gone.',
      goal: G => ({ n: G.launchers, of: 1, done: G.launchers >= 1 }) }],
    ['Millimetres', 2, { day: 20, client: 'the same someone', scene: .262, seedI: 51,   // the course it has flown since it was added
      story: 'Every night trucks leave the desert site loaded with earth. Nobody has seen a hole. Radar can measure ground that moved by millimetres.',
      brief: 'Orbit 1: image the markers over land. Orbit 2: fly the dashed line and image them again.',
      after: 'Rings beside the earth walls: the ground there is sinking. Nothing was added. Something is being taken out, and kept underneath.' }],
    ['Ash', 2, { day: 23, client: 'a volcano observatory, then civil protection', scene: .33,
      story: 'A volcano that has done nothing for forty years is on the monthly list. This is the monthly image.',
      brief: 'Image the volcano. If anything changes, SPOT what is asked for, and the town twice from the same lane.',
      after: 'The damage map was on the ground before the ash settled, and the town was moved in time. The object was overhead on every pass and helped nobody.',
      summary: 'End of Act 2. Ships go quiet under it, cargo moves at night, launchers hide in the desert, and the ground there is hollow. So far only we know.' }],
    ['Two witnesses', 3, { from: 'Fingerprint', day: 26, client: 'a regulator, and a ministry through a law firm', scene: .33, wing: 'sigint', wing2: 'optical', legs: 10, short: 'Image 3 of its transmitters, then bring 3 photographs', three: 'Three stars: no ordinary transmitter imaged by mistake.',
      story: 'Our images convince us. They do not convince a ministry. Two operators will fly with us: one listens, one carries a camera.',
      brief: 'Image three transmitters the listener links to the bogey. Then bring back three photographs.',
      after: 'Transmitters that speak only when it is overhead, and a photograph of each. The photographs went to everyone on Thursday.',
      level: (n, base) => (st().upN || 0) >= 3 ? Object.assign(base(3), quiet, { ints: 1, targets: 10 }) : Object.assign(base(3), quiet, { rfOn: true, rfn: 3, rfNoise: 5, rfCrowd: 16, targets: 5, ints: n > 2 ? 1 : 0 }),
      now: G => G.upN < 3 ? 'Image the transmitters linked to the bogey' : 'Photographs: image markers in daylight',
      goal: G => { const ph = G.shots.filter(i => i.mode === 'optical').length, n = Math.min(3, G.upN) + (G.upN >= 3 ? Math.min(3, ph) : 0); return { n, of: 6, done: n >= 6 }; },
      stars: G => G.falseLeads === 0 ? 3 : G.falseLeads <= 1 ? 2 : 1 }],
    ['It has noticed', 3, { day: 28, client: 'everyone who received the photographs', scene: .58,
      story: 'The photographs went out on Thursday. On Friday something left the object\u2019s side and dropped behind us. We have met it before.',
      brief: 'Deliver twelve good images. When the rear warning flashes, sidestep.',
      after: 'Twelve images down and CHIRP-02 in one piece. The insurer has asked whether the thing behind us is the debris. We have said yes.',
      level: (n, base) => Object.assign(base(Math.min(n + 2, 5)), quiet, { stalkers: 1, ints: 2, targets: 9 }, n >= 3 ? { intN: 3, intWall: 13, intCommit: .6, intHome: 34 } : {}) }],   // from the second orbit they come abreast, as in Head-on
    ['Its name', 3, { day: 30, client: 'the catalogue', scene: .4, tricks: true, finale: true, legs: 14, slow: false,
      story: 'The catalogue will give it a number for three radar images from one pass. It will not sit still for them.',
      brief: 'Tag the bogey three times. It answers each tag with something new.',
      after: 'The catalogue has given it a number. The insurer has reclassified the loss of CHIRP-01 as \u201cthird party\u201d. The excess still applies.',
      summary: 'Since Tuesday there is another object 200 km ahead of you. It is in no catalogue. Operations is where it lives.' }]
  ];
  CC.MISSIONS = T.map(([name, act, o]) => { const src = by(o.from || name), m = Object.assign({}, src, o, { name, act }); delete m.epi; delete m.from; if (!o.summary) delete m.summary; if (!o.beat) delete m.beat; return m; });
  CC.ACTS = { 0: 'Act 1 \u00b7 Debris', 3: 'Act 2 \u00b7 The pattern', 9: 'Act 3 \u00b7 The proof' };
  CC.SEED_AS = { 'Two witnesses': 'Fingerprint' };   // which old course a renamed mission flies
  /* how a save with twenty missions becomes one with twelve: a mission counts as flown when everything folded into it was */
  CC.FROM20 = { 'Two witnesses': ['Fingerprint', 'Daylight'] };
  CC.HAD20 = { ops: 'Downlink', shop: 'Downlink', tag: 'Tag', damage: 'Storm chaser', spot: 'Spotlight', scan: 'Wide area', dark: 'Dark fleet', wing: 'Dark fleet', sites: 'Change watch', insar: 'Millimetres', fleet: 'Its name', mobile: 'Relay', convoy: 'Column', walls: 'Head-on' };   // what each of those missions had opened in free play
}
/* The case file, now the claim file: one page per thing learned, each a piece of evidence against the word “debris”. test() reads the save: campaign stars and career totals. */
{
  const won = n => s => s.camp[CC.MISSIONS.findIndex(m => m.name === n)] > 0, day = n => CC.MISSIONS.find(m => m.name === n).day;
  CC.FILE = [
  { id: 'loss', t: 'CHIRP-01', line: 'Lost after 212 days in orbit: three hits from behind in four seconds, and one frame from the rear camera. The insurer wrote “debris”. This file exists to change that word.', how: 'Fly the first pass.', test: s => !!s.intro, replay: true },
  { id: 'sight', t: 'First sighting', day: day('First light'), line: 'An object about 200 km ahead in your orbit. In no catalogue. Could be a spent rocket stage. Spent stages do not usually keep their distance.', how: 'Finish First light.', test: won('First light') },
  { id: 'station', t: 'It likes your ground station', day: day('First light'), line: 'It flew through the polar station\'s beam just ahead of you. No downlink was logged. Either nobody was listening, or it was.', how: 'Finish First light.', test: won('First light') },
  { id: 'moves', t: 'It manoeuvres', day: day('Light and dark'), line: 'Two orbit changes in one day. That takes fuel, and somebody to decide.', how: 'Finish Light and dark.', test: won('Light and dark') },
  { id: 'debris', t: 'It sheds wreckage', day: day('Storm chaser'), line: 'Over the hurricane it left pieces behind: panel, foil, a tank. Possibly careless. Every piece was in your lane.', how: 'Finish Storm chaser.', test: won('Storm chaser') },
  { id: 'isar1', t: 'Radar image, coarse', line: 'Inverse SAR: the target\'s own motion builds the picture. A body and two wings. That describes most satellites and all dragonflies.', how: 'Tag the bogey once.', test: s => s.career.tags >= 1 },
  { id: 'jam', t: 'It jams', line: 'Once tagged, it floods your receiver whenever you get close. It knows your frequency. Nobody told it.', how: 'Tag the bogey 3 times in all.', test: s => s.career.tags >= 3 },
  { id: 'decoy', t: 'It plants decoys', line: 'False markers that flicker. Whoever built this has seen an order book before.', how: 'Tag it twice in one run.', test: s => (s.career.runTags || 0) >= 2 },
  { id: 'dark', t: 'It goes dark', line: 'On the night side its lights go out. Radar does not mind. It seems not to know that yet.', how: 'Tag it 3 times in one run.', test: s => (s.career.runTags || 0) >= 3 },
  { id: 'escort', t: 'It has company', line: 'Small, fast, head-on, and very interested in the exact place you are about to be.', how: 'Reach orbit 2.', test: s => s.career.bestOrbit >= 2 },
  { id: 'stalker', t: 'Something follows you', line: 'An inspector with arms. It keeps behind you and waits for you to be busy.', how: 'Reach orbit 3.', test: s => s.career.bestOrbit >= 3 },
  { id: 'isar3', t: 'Radar image, sharp', line: 'Four looks in one run. Antennas, a seeker, a mast. Sharp enough to compare with a brochure, if anyone admitted to printing one.', how: 'Tag it 4 times in one run.', test: s => (s.career.runTags || 0) >= 4 },
  { id: 'quiet', t: 'Ships go quiet under it', day: day('Dark fleet'), line: 'Three ships switched off their transponders within a minute of it rising. Radar found them anyway. It may not know that.', how: 'Finish Dark fleet.', test: won('Dark fleet') },
  { id: 'listen', t: 'It listens at the polar station', day: day('Two witnesses'), line: 'What went through the polar station was known elsewhere within the hour. The client now brings its own antennas, on trucks. Nothing has leaked since.', how: 'Finish Two witnesses.', test: won('Two witnesses') },
  { id: 'port', t: 'Something is unloaded at night', day: day('Change watch'), line: 'The change map of the port shows cargo that arrives between passes and is gone by the next. Long cargo.', how: 'Finish Change watch.', test: won('Change watch') },
  { id: 'cargo', t: 'The cargo', day: day('Hide and seek'), line: 'Long vehicles in the desert that were not there one orbit earlier. The same length as the cargo on the quay.', how: 'Finish Hide and seek.', test: won('Hide and seek') },
  { id: 'dig', t: 'The ground is sinking', day: day('Millimetres'), line: 'Rings in the interferogram beside the earth walls: centimetres of subsidence between two passes, in a desert with no water to pump. Nothing was added to the site. Something is being taken out from under it.', how: 'Finish Millimetres.', test: won('Millimetres') },
  { id: 'map', t: 'The damage map', day: day('Ash'), line: 'A town under ash, mapped from orbit before the ash had settled. The object was overhead on every pass and helped nobody. This is what the satellite is for.', how: 'Finish Ash.', test: won('Ash') },
  { id: 'guide', t: 'It gives directions', day: day('Change watch'), line: 'The convoy changed road twice, both times just after the object passed overhead. It is not watching them. It is working with them.', how: 'Finish Change watch.', test: won('Change watch') },
  { id: 'terminals', t: 'It phones home', day: day('Two witnesses'), line: 'Four transmitters that speak only when it is overhead, and to nobody else. None is on a list of anything. One is on the roof of a customs shed.', how: 'Finish Two witnesses.', test: won('Two witnesses') },
  { id: 'photo', t: 'A photograph', day: day('Two witnesses'), line: 'A radar image convinces an analyst. A photograph convinces a minister. We now have both of the same vehicle, taken in the same second.', how: 'Finish Two witnesses.', test: won('Two witnesses') },
  { id: 'noticed', t: 'It has noticed', day: day('It has noticed'), line: 'The inspector came for us the day the photographs went out. Closest approach: 40 metres. Twelve images reached the ground anyway.', how: 'Finish It has noticed.', test: won('It has noticed') },
  { id: 'name', t: 'Its name', day: day('Its name'), line: 'Nobody claimed it. The catalogue needed a word for the box and took the one from our logs. Object 61702. Common name: BOGEY.', how: 'Finish Its name.', test: won('Its name') },
  { id: 'gone', t: 'It came down', day: 41, line: 'Eleven days after publication it lowered its own orbit and burned up over open ocean. Whoever owned it has said nothing. The insurer has asked whether this changes the premium.', how: 'Finish Its name.', test: won('Its name') }
  ];
  { const at = CC.FILE.map((p, i) => p.day ? i : -1).filter(i => i >= 0), byDay = at.map(i => CC.FILE[i]).sort((p, q) => p.day - q.day); at.forEach((i, k) => { CC.FILE[i] = byDay[k]; }); }   // the dated pages read in the order things happened
}
CC.fileFound = s => CC.FILE.filter(e => e.test(s)).map(e => e.id);

/* Daylight over one orbit (0..1). The shaders repeat this curve. */
CC.light = f => { f = frac(f); return clamp(1 - smooth(.56, .66, f) + smooth(.86, .95, f), 0, 1); };

/* ---------- noise ---------- */
function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let xf = x - xi, yf = y - yi, zf = z - zi;
  xf = xf * xf * (3 - 2 * xf); yf = yf * yf * (3 - 2 * yf); zf = zf * zf * (3 - 2 * zf);
  const a = hash3(xi, yi, zi), b = hash3(xi + 1, yi, zi), c = hash3(xi, yi + 1, zi), d = hash3(xi + 1, yi + 1, zi);
  const e = hash3(xi, yi, zi + 1), f = hash3(xi + 1, yi, zi + 1), g = hash3(xi, yi + 1, zi + 1), h = hash3(xi + 1, yi + 1, zi + 1);
  const l1 = a + (b - a) * xf, l2 = c + (d - c) * xf, l3 = e + (f - e) * xf, l4 = g + (h - g) * xf;
  const m1 = l1 + (l2 - l1) * yf, m2 = l3 + (l4 - l3) * yf;
  return (m1 + (m2 - m1) * zf) * 2 - 1;
}
function fbm(x, y, z, oct) {
  let s = 0, a = .5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, z * f); f *= 2.03; a *= .5; }
  return s;
}
/* Tileable 2D value-noise fbm, for the textures the shaders sample. */
function tile(x, y, cells, oct, seed) {
  let s = 0, a = .5, norm = 0;
  for (let o = 0; o < oct; o++) {
    const fx = x * cells, fy = y * cells, x0 = Math.floor(fx), y0 = Math.floor(fy);
    let tx = fx - x0, ty = fy - y0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const h = (i, j) => hash3(((i % cells) + cells) % cells, ((j % cells) + cells) % cells, seed + o * 101);
    s += a * lerp(lerp(h(x0, y0), h(x0 + 1, y0), tx), lerp(h(x0, y0 + 1), h(x0 + 1, y0 + 1), tx), ty);
    norm += a; a *= .5; cells *= 2;
  }
  return s / norm;
}

/* ---------- the planet's maps, one orbit long and seamless end to end ---------- */
const HW = 4096, HH = 512;
const hmap = new Float32Array(HW * HH), mmap = new Float32Array(HW * HH), cmap = new Float32Array(HW * HH);
const cities = [];
/* Sea level over the orbit: open ocean, then a continent, then ocean again. */
const SEA = [[0, .34], [.125, .34], [.16, -.28], [.43, -.28], [.47, .1], [.54, .1], [.58, .34], [.62, .34], [.66, -.26], [.79, -.26], [.83, .32], [1, .34]];
function curve(pts, f) {
  for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1]; if (f >= p[0] && f <= q[0]) return lerp(p[1], q[1], smooth(p[0], q[0], f)); }
  return pts[pts.length - 1][1];
}
function buildMaps() {
  const k = 1 / 300, kr = K.LAP * k / TAU, cy = CC.PLACES.cyclone, fi = CC.PLACES.fire, vo = CC.PLACES.volcano, ci = CC.PLACES.city;
  for (let j = 0; j < HH; j++) {
    const x = (j / (HH - 1) - .5) * K.BAND * K.R;
    for (let i = 0; i < HW; i++) {
      const f = frac(i / HW + .5), a = f * TAU, px = kr * Math.cos(a), py = kr * Math.sin(a), pz = x * k, idx = j * HW + i;
      const along = d => { d = (f - d) * K.LAP; return d > K.LAP / 2 ? d - K.LAP : d < -K.LAP / 2 ? d + K.LAP : d; };
      const dF = Math.hypot(along(fi.f), x - fi.x);
      const gF = Math.exp(-dF * dF / (220 * 220)), rain = bump(f, .165, .215, .012), dry = bump(f, .228, .298, .012), high = bump(f, .31, .355, .014), cap = bump(f, .455, .55, .012);
      const dV = Math.hypot(along(vo.f), x - vo.x), dY = Math.hypot(along(ci.f), x - ci.x);
      hmap[idx] = fbm(px + 11.3, py + 4.1, pz + 7.7, 4) - curve(SEA, f) + gF * .5 + high * .34 + rain * .1 + dry * .3 + Math.exp(-dV * dV / (95 * 95)) * .8 + Math.exp(-dY * dY / (150 * 150)) * .42;   // solid forest under the fire, a mountain belt, a peak for the volcano, dry land for the city
      mmap[idx] = clamp(.5 + fbm(px * 1.7 + 40, py * 1.7, pz * 1.7 + 9, 3) * 1.1 + gF * .5 + rain * .4 - dry * .75, 0, 1);
      cmap[idx] = clamp(.5 + fbm(px * 1.3 + 80, py * 1.3 + 20, pz * 1.3, 3) * 1.2 - Math.exp(-dF * dF / (300 * 300)) * .5 + rain * .16 - dry * .4 + cap * .08, 0, 1);
    }
  }
  const cr = rng(99); cities.length = 0;
  for (let n = 0; n < 27000 && cities.length < 1100; n++) {
    const s = cr() * K.LAP, x = (cr() * 2 - 1) * 700, h = mapAt(hmap, s, x), dF = Math.hypot(s - fi.f * K.LAP, x - fi.x);
    const bio = CC.biome(s / K.LAP);
    if (h > .012 && (h < .1 || cr() < .4) && dF > 200 && bio !== 'ice' && (bio !== 'desert' || cr() < .15)) cities.push({ s, x, size: 5 + cr() * cr() * 30 });   // more of them along the coasts
  }
}
/* Sample a map at ground-track distance s and cross-track x. */
function mapAt(m, s, x) {
  const u = frac(.5 + s / K.LAP) * HW, v = clamp(.5 + (x / K.R) / K.BAND, 0, 1) * (HH - 1);
  const i0 = Math.floor(u) % HW, i1 = (i0 + 1) % HW, j0 = Math.floor(v), j1 = Math.min(HH - 1, j0 + 1);
  const fu = u - Math.floor(u), fv = v - j0;
  return lerp(lerp(m[j0 * HW + i0], m[j0 * HW + i1], fu), lerp(m[j1 * HW + i0], m[j1 * HW + i1], fu), fv);
}
CC.isLand = (s, x) => mapAt(hmap, s, x) > 0;
CC.cloudAt = (s, x) => { const c = CC.PLACES.cyclone, ds = (frac(s / K.LAP) - c.f) * K.LAP; return Math.hypot(ds, x - c.x) < 235 ? 1 : mapAt(cmap, s, x); };   // the hurricane is cloud too
CC.WARM = { vessel: 1, darkship: 1, port: 1, city: 1, town: 1, fire: 1, volcano: 1, tel: 1, convoy: 1, emitter: 1, airfield: 1 }; CC.EMIT = { vessel: 1, darkship: 1, port: 1, city: 1, town: 1, tel: 1, convoy: 1, emitter: 1, airfield: 1 };
/* Can this wingman get its own product of this target? Optical needs daylight and clear sky, thermal something warm under thin cloud, SIGINT something that transmits. */
CC.wingCan = (w, t) => w === 'optical' ? CC.light(t.s / K.LAP) > .55 && CC.cloudAt(t.s, t.x) < .6 : w === 'thermal' ? !!CC.WARM[t.type] && CC.cloudAt(t.s, t.x) < .72 : !!CC.EMIT[t.type];   // cloud cover over a point, 0 to 1: what an optical or thermal sensor has to see through

/* The maps packed for the planet shader: R height, G moisture, B cloud cover, A city glow. Row 0 is v = 0. */
CC.bakeData = function () {
  const out = new Uint8Array(HW * HH * 4);
  for (let j = 0; j < HH; j++) {
    const src = (HH - 1 - j) * HW;
    for (let i = 0; i < HW; i++) {
      const o = (j * HW + i) * 4, k = src + i;
      out[o] = clamp(hmap[k] * .55 + .5, 0, 1) * 255; out[o + 1] = mmap[k] * 255; out[o + 2] = cmap[k] * 255;
    }
  }
  const tex = K.LAP / HW;
  for (const c of cities) {
    const cu = frac(.5 + c.s / K.LAP) * HW, cv = (.5 - (c.x / K.R) / K.BAND) * HH, rad = Math.max(1.1, c.size / tex * .6), n = Math.ceil(rad * 2.5);
    for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
      const i = ((Math.round(cu) + di) % HW + HW) % HW, j = Math.round(cv) + dj; if (j < 0 || j >= HH) continue;
      const d2 = di * di + dj * dj, o = (j * HW + i) * 4 + 3;
      out[o] = Math.min(255, out[o] + 255 * Math.exp(-d2 / (rad * rad)) * clamp(c.size / 22, .35, 1));
    }
  }
  return { data: out, w: HW, h: HH };
};
/* Four channels of tileable noise the shaders use for detail. */
CC.bakeNoise = function () {
  const N = 256, out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let ch = 0; ch < 4; ch++) {
    const v = tile(x / N, y / N, 8, 4, 7 + ch * 31);
    out[(y * N + x) * 4 + ch] = clamp(.5 + (v - .5) * 2.1, 0, 1) * 255;
  }
  return { data: out, w: N, h: N };
};
/* A tileable wave normal map: RG hold the slope of a choppy height field. */
function normalMap(N, cells, oct, seed, strength, fold) {
  const hgt = new Float32Array(N * N), out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = tile(x / N, y / N, cells, oct, seed); hgt[y * N + x] = fold ? Math.abs(v - .5) * 2 : v; }
  const at = (x, y) => hgt[((y + N) % N) * N + (x + N) % N];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4;
    out[o] = clamp(.5 + (at(x - 1, y) - at(x + 1, y)) * strength, 0, 1) * 255;
    out[o + 1] = clamp(.5 + (at(x, y - 1) - at(x, y + 1)) * strength, 0, 1) * 255;
    out[o + 2] = 255; out[o + 3] = 255;
  }
  return { data: out, w: N, h: N };
}
CC.bakeWave = () => normalMap(256, 16, 3, 301, 5, false);
CC.bakeFoil = () => normalMap(128, 6, 4, 911, 3.2, true);   // crinkled foil for the satellite

/* ---------- what the wingmen send down. Each starts from the same scene the radar saw and shows it the way its own sensor would. ---------- */
const WET = { vessel: 1, darkship: 1, spill: 1, cyclone: 1, sea: 1 };
CC.optChip = function (type, seed) {   // a camera: colour, shape, a few clouds drifting through
  const src = CC.sarChip(type, 'A', seed, false, 0, 'raw'), c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d'), r = rng((seed || 1) + 11); g.drawImage(src, 0, 0);
  const im = g.getImageData(0, 0, 96, 96), d = im.data, wet = !!WET[type];
  for (let i = 0; i < d.length; i += 4) {
    const v = d[i] / 255, n = (r() - .5) * 14; let R, G, B;
    if (wet) { R = 12 + 70 * v * v; G = 50 + 95 * v; B = 84 + 125 * v; } else { R = 74 + 105 * v; G = 96 + 72 * v; B = 52 + 58 * v; }
    if (v > .8) { R = G = B = 232; } if (v < .06 && !wet) { R = 30; G = 34; B = 30; }   // paint and metal come out white, shadow nearly black
    d[i] = clamp(R + n, 0, 255); d[i + 1] = clamp(G + n, 0, 255); d[i + 2] = clamp(B + n, 0, 255);
  }
  g.putImageData(im, 0, 0);
  for (let k = 0; k < 3; k++) { const x = r() * 96, y = r() * 96, q = 12 + r() * 16, gr = g.createRadialGradient(x, y, 1, x, y, q); gr.addColorStop(0, 'rgba(255,255,255,.72)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - q, y - q, q * 2, q * 2); g.fillStyle = 'rgba(0,10,20,.22)'; g.beginPath(); g.ellipse(x + 7, y + 6, q * .6, q * .42, 0, 0, TAU); g.fill(); }   // a cloud and the shadow it throws
  return c.toDataURL('image/png');
};
const HEAT = [[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]];
CC.thermChip = function (type, seed) {   // infrared: coarse pixels, cold water, warm land, and whatever is running glows
  const src = CC.sarChip(type, 'A', seed, false, 0, 'raw'), c = document.createElement('canvas'); c.width = c.height = 40;
  const g = c.getContext('2d'), r = rng((seed || 1) + 23); g.drawImage(src, 0, 0, 40, 40);
  const im = g.getImageData(0, 0, 40, 40), d = im.data, wet = !!WET[type], hot = { vessel: .9, darkship: .9, port: .8, city: .7, town: .6, fire: 1, volcano: 1, tel: .75, convoy: .7 }[type] || 0;
  for (let i = 0; i < d.length; i += 4) {
    const px = (i >> 2) % 40, py = ((i >> 2) / 40) | 0, v = d[i] / 255, dd = Math.hypot(px - 20, py - 20);
    let t = (wet ? .14 : .3) + (v > .75 ? .25 * hot + .1 : 0) + (r() - .5) * .05 + hot * Math.exp(-dd * dd / (type === 'fire' || type === 'city' ? 120 : 14));
    t = clamp(t, 0, .999) * 7; const a = HEAT[t | 0], b = HEAT[Math.min(7, (t | 0) + 1)], f = t - (t | 0);
    d[i] = a[0] + (b[0] - a[0]) * f; d[i + 1] = a[1] + (b[1] - a[1]) * f; d[i + 2] = a[2] + (b[2] - a[2]) * f;
  }
  g.putImageData(im, 0, 0); return c.toDataURL('image/png');
};
CC.rfChip = function (seed) {   // not an image at all: two bearings, the ellipse where they cross, a frequency
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'), r = rng((seed || 1) + 5), x = 38 + r() * 22, y = 36 + r() * 20;
  g.fillStyle = '#06121a'; g.fillRect(0, 0, 96, 96); g.strokeStyle = 'rgba(120,200,220,.18)'; g.lineWidth = 1; for (let k = 12; k < 96; k += 12) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 96); g.moveTo(0, k); g.lineTo(96, k); g.stroke(); }
  g.strokeStyle = 'rgba(90,235,255,.8)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(4, 92); g.lineTo(x + (x - 4) * .5, y + (y - 92) * .5); g.moveTo(92, 88); g.lineTo(x + (x - 92) * .5, y + (y - 88) * .5); g.stroke(); g.setLineDash([]);
  g.strokeStyle = '#ffb52e'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, 13, 7, -.5, 0, TAU); g.stroke(); g.fillStyle = '#ffb52e'; g.fillRect(x - 1.5, y - 1.5, 3, 3);
  g.fillStyle = 'rgba(210,235,245,.9)'; g.font = '8px monospace'; g.fillText('9.4 GHz', 6, 12); g.fillText('\u00b1 3 km', 56, 12);
  return c.toDataURL('image/png');
};
/* What the three imaging modes send down, for the results screen. Figures are typical for small X-band radar satellites. */
CC.MODE_FACTS = {
  spot: { name: 'Spot', res: 'Under 1 m', fact: 'Spotlight: the beam stays on one place while the satellite flies past, so the radar listens to it for longer. A longer synthetic antenna means finer detail: well under a metre, but only a few kilometres of ground per image.' },
  scan: { name: 'Scan sweep', res: '15 m and coarser', fact: 'ScanSAR: the beam hops between neighbouring strips in short bursts and stitches them together. One pass covers 100 km and more, at the price of coarse pixels. The faint stripes where bursts meet are called scalloping.' },
  optical: { name: 'Optical', res: 'Colour, under 1 m', fact: 'A camera image: reflected sunlight, in colour, readable by anyone. It only exists because the sun was up and the sky was clear over this spot. Over most of the planet, most of the time, one of the two is missing.' },
  thermal: { name: 'Thermal', res: 'Heat, tens of metres', fact: 'An infrared image shows temperature, not shape. The bright spots are what is running: an engine, a furnace, a fire front. It works at night, and its pixels are much coarser than a camera\'s.' },
  rf: { name: 'RF reports', res: 'Position only', fact: 'Not an image. Each report is a radio transmitter located from orbit: two bearings cross and an ellipse marks where it must be, a few kilometres across. A ship\'s navigation radar sends near 9.4 GHz whether or not its transponder is on.' },
  strip: { name: 'Strip', res: 'About 3 m', fact: 'Stripmap: the beam looks sideways at a fixed angle and sweeps one continuous strip as the satellite flies.' }
};
/* ---------- SAR image chips: a reflectivity sketch, then speckle. Grade decides how clean it comes out ---------- */
CC.sarChip = function (type, grade, seed, saturated, changes, mode, panels, asCanvas) {
  /* The imaging mode decides what comes down. Strip: the standard square scene. Spot: twice the pixels on a smaller scene, more looks, less grain.
     Scan: three sub-swaths side by side, far fewer pixels per kilometre, with the stripes real ScanSAR shows where its bursts meet. */
  const spot = mode === 'spot', scan = mode === 'scan';
  const S = Math.round((grade === 'A' ? 96 : grade === 'B' ? 64 : 48) * (spot ? 2 : scan ? .75 : 1)), W = scan ? S * 3 : S;
  const c = document.createElement('canvas'); c.width = W; c.height = S;
  const g = c.getContext('2d'), r = rng(seed || 1), k = S / 96;
  const gray = v => { v = v | 0; return 'rgb(' + v + ',' + v + ',' + v + ')'; };
  const blob = (cx, cy, rad, v) => { g.fillStyle = gray(v); g.beginPath(); for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU, rr = rad * (.65 + .5 * r()); g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * .75); } g.closePath(); g.fill(); };
  const fields = (base, n) => { g.fillStyle = gray(base); g.fillRect(0, 0, 96, 96); for (let i = 0; i < n; i++) { g.fillStyle = gray(base - 26 + r() * 58); g.fillRect(r() * 96 - 10, r() * 96 - 10, 12 + r() * 22, 8 + r() * 18); } };
  const sketch = type => {
  g.save();
  if (type === 'vessel' || type === 'darkship') {
    g.fillStyle = gray(30); g.fillRect(0, 0, 96, 96);
    g.translate(48, 48); g.rotate(r() * Math.PI);
    g.strokeStyle = gray(10); g.lineWidth = 2.4; g.beginPath(); g.moveTo(-8, 0); g.lineTo(-52, -10); g.moveTo(-8, 0); g.lineTo(-52, 10); g.stroke();
    g.strokeStyle = gray(72); g.lineWidth = 1.2; g.beginPath(); g.moveTo(-12, 0); g.lineTo(-52, 0); g.stroke();
    g.strokeStyle = gray(120); g.lineWidth = 1; g.beginPath(); g.moveTo(4, -34); g.lineTo(4, 34); g.moveTo(-30, 0); g.lineTo(38, 0); g.stroke();
    g.fillStyle = gray(255); g.fillRect(-13, -3, 26, 6); g.fillStyle = gray(190); g.fillRect(-7, -4.5, 10, 9);
  } else if (type === 'spill') {
    g.fillStyle = gray(74); g.fillRect(0, 0, 96, 96);
    g.strokeStyle = gray(60); g.lineWidth = 1.5; for (let y = -20; y < 120; y += 7) { g.beginPath(); g.moveTo(0, y); g.lineTo(96, y + 18); g.stroke(); }
    blob(44, 50, 26, 8); blob(62, 40, 15, 8); blob(28, 62, 11, 9);
    g.fillStyle = gray(255); g.fillRect(70, 26, 5, 5);
    g.strokeStyle = gray(150); g.lineWidth = 1; g.beginPath(); g.moveTo(72.5, 10); g.lineTo(72.5, 44); g.moveTo(58, 28.5); g.lineTo(88, 28.5); g.stroke();
  } else if (type === 'airfield') {
    fields(108, 16);
    g.strokeStyle = gray(9); g.lineCap = 'butt';
    g.lineWidth = 6; g.beginPath(); g.moveTo(8, 72); g.lineTo(90, 22); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(22, 16); g.lineTo(66, 88); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.moveTo(16, 60); g.lineTo(40, 34); g.lineTo(78, 22); g.stroke();
    g.fillStyle = gray(20); g.fillRect(52, 54, 26, 16);
    g.fillStyle = gray(250); for (let i = 0; i < 5; i++) g.fillRect(55 + i * 4.6, 58 + (i % 2) * 5, 2.2, 2.2);
    g.fillStyle = gray(240); g.fillRect(80, 52, 9, 3); g.fillRect(86, 52, 3, 14);
  } else if (type === 'flood') {
    fields(122, 18);
    g.strokeStyle = gray(8); g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(-4, 26); g.bezierCurveTo(30, 6, 44, 70, 66, 54); g.bezierCurveTo(80, 44, 86, 76, 100, 70); g.stroke();
    blob(34, 44, 17, 9); blob(60, 60, 20, 9); blob(80, 70, 12, 10); blob(18, 24, 10, 10);
    g.fillStyle = gray(236); for (let i = 0; i < 14; i++) g.fillRect(40 + r() * 28, 16 + r() * 22, 2.4, 2.4);
  } else if (type === 'port') {
    fields(110, 14);
    g.fillStyle = gray(24); g.beginPath(); g.moveTo(96, 20); g.lineTo(96, 96); g.lineTo(8, 96); g.lineTo(40, 58); g.closePath(); g.fill();           // the harbour basin
    g.strokeStyle = gray(240); g.lineWidth = 2.5; g.beginPath(); g.moveTo(96, 20); g.lineTo(40, 58); g.lineTo(8, 96); g.stroke();                  // quay wall
    g.fillStyle = gray(225); [[52, 56], [64, 47], [76, 38]].forEach(p => g.fillRect(p[0], p[1], 3, 22));                                           // piers
    g.fillStyle = gray(255); [[57, 60], [69, 52], [81, 44], [46, 80], [70, 82]].forEach(p => g.fillRect(p[0], p[1] + r() * 6, 2.4, 9));             // ships alongside and at anchor
    for (let i = 0; i < 26; i++) { g.fillStyle = gray(150 + r() * 100); g.fillRect(14 + r() * 40, 10 + r() * 34, 4, 3); }                          // container stacks
  } else if (type === 'volcano') {
    fields(96, 8);
    for (let i = 6; i > 0; i--) { g.fillStyle = gray(70 + (6 - i) * 14 + r() * 10); g.beginPath(); g.ellipse(48, 50, i * 6.2, i * 5.4, .3, 0, TAU); g.fill(); }
    g.strokeStyle = gray(236); g.lineWidth = 3; g.lineCap = 'round';
    for (let i = 0; i < 4; i++) { const a = .5 + i * .45 + r() * .2; g.beginPath(); g.moveTo(48, 50); g.quadraticCurveTo(48 + Math.cos(a) * 18, 50 + Math.sin(a) * 26, 48 + Math.cos(a + .25) * (30 + r() * 12), 50 + Math.sin(a + .25) * (30 + r() * 12)); g.stroke(); }
    g.fillStyle = gray(245); g.beginPath(); g.arc(48, 50, 7, 0, TAU); g.fill(); g.fillStyle = gray(10); g.beginPath(); g.arc(49, 51, 4.5, 0, TAU); g.fill();
  } else if (type === 'town') {   // a small town on farmland: one main road, blocks of roofs either side of it
    fields(104, 12);
    g.strokeStyle = gray(22); g.lineWidth = 3; g.beginPath(); g.moveTo(-4, 30); g.quadraticCurveTo(46, 44, 100, 78); g.stroke();
    for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { const px = 16 + x * 7.4, py = 14 + y * 7.4, d = Math.hypot(px - 48, py - 48); if (d > 34 || r() < .16 + d * .012) continue; g.fillStyle = gray(150 + r() * 105); g.fillRect(px, py, 4.6, 4.6); }
    g.fillStyle = gray(255); for (let i = 0; i < 6; i++) g.fillRect(26 + r() * 44, 26 + r() * 44, 2.6, 2.6);
  } else if (type === 'city') {
    g.fillStyle = gray(60); g.fillRect(0, 0, 96, 96);
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) { if (r() < .2) continue; g.fillStyle = gray(120 + r() * 135); g.fillRect(x * 8 + 1.5, y * 8 + 1.5, 5.2, 5.2); }
    g.strokeStyle = gray(12); g.lineWidth = 9; g.beginPath(); g.moveTo(-4, 70); g.bezierCurveTo(30, 52, 60, 96, 100, 62); g.stroke();
    g.strokeStyle = gray(232); g.lineWidth = 1.6; g.beginPath(); g.moveTo(34, 58); g.lineTo(50, 80); g.stroke();
    g.fillStyle = gray(255); for (let i = 0; i < 9; i++) g.fillRect(8 + r() * 80, 6 + r() * 40, 3, 3);
  } else if (type === 'fire') {
    fields(128, 22);
    blob(46, 50, 30, 30); blob(64, 38, 18, 26); blob(30, 66, 14, 28);
    g.strokeStyle = gray(210); g.lineWidth = 1.4; g.beginPath(); for (let i = 0; i <= 16; i++) { const a = -1.2 + i / 16 * 2.6; g.lineTo(52 + Math.cos(a) * (30 + r() * 6), 46 + Math.sin(a) * (26 + r() * 6)); } g.stroke();
    g.strokeStyle = gray(60); g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 84); g.lineTo(96, 70); g.stroke();
  } else if (type === 'cyclone') {
    g.fillStyle = gray(92); g.fillRect(0, 0, 96, 96);
    g.translate(48, 48); g.rotate(r() * TAU);
    for (let arm = 0; arm < 4; arm++) {
      g.strokeStyle = gray(arm % 2 ? 150 : 52); g.lineWidth = 7; g.beginPath();
      for (let t = 0; t < 40; t++) { const a = arm * TAU / 4 + t * .14, rr = 9 + t * 1.55; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      g.stroke();
    }
    g.fillStyle = gray(214); g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill();
    g.fillStyle = gray(14); g.beginPath(); g.arc(0, 0, 6.5, 0, TAU); g.fill();
  } else if (type === 'field') {
    fields(96, 9);
    g.strokeStyle = gray(26); g.lineWidth = 2; g.beginPath(); g.moveTo(-4, 80); g.bezierCurveTo(30, 60, 50, 70, 100, 30); g.stroke();
    for (let i = 0; i < 6; i++) { const x = 16 + (i % 3) * 28 + r() * 6, y = 22 + (i > 2 ? 34 : 0) + r() * 6; g.strokeStyle = gray(214); g.lineWidth = 2; g.beginPath(); g.arc(x, y, 7, .3, Math.PI - .3, true); g.stroke(); if (r() < .5) { g.fillStyle = gray(250); g.fillRect(x - 3.5, y - 3, 7, 2.6); } }
  } else if (type === 'tel') {
    fields(102, 8);
    g.strokeStyle = gray(28); g.lineWidth = 3; g.beginPath(); g.moveTo(-4, 62); g.lineTo(100, 40); g.stroke();
    g.translate(50, 44); g.rotate(-.2); g.fillStyle = gray(6); g.fillRect(-13, 3, 30, 8); g.fillStyle = gray(255); g.fillRect(-14, -4, 28, 6); g.fillStyle = gray(215); g.fillRect(-14, -6, 7, 9);
    g.fillStyle = gray(255); g.fillRect(12, -5.5, 2.5, 2.5); g.strokeStyle = gray(150); g.lineWidth = 1; g.beginPath(); g.moveTo(13, -22); g.lineTo(13, 12); g.moveTo(0, -4); g.lineTo(28, -4); g.stroke();
  } else if (type === 'convoy') {
    fields(110, 12);
    g.strokeStyle = gray(16); g.lineWidth = 4; g.beginPath(); g.moveTo(-4, 70); g.lineTo(100, 34); g.stroke();
    for (let i = 0; i < 5; i++) { const x = 16 + i * 15, y = 63 - i * 5.2; g.fillStyle = gray(70); g.fillRect(x - 2, y - 1.5, 4, 3); g.fillStyle = gray(255); g.fillRect(x - 2.5, y - 15 - r() * 3, 5, 3); g.fillStyle = gray(170); g.fillRect(x - 2.5, y - 12, 5, 6); }   // each vehicle imaged beside the road, a smear trailing back to where it really was
  } else if (type === 'emitter') {
    fields(98, 10);
    g.strokeStyle = gray(24); g.lineWidth = 2; g.beginPath(); g.moveTo(-4, 78); g.lineTo(46, 52); g.stroke();
    g.fillStyle = gray(70); g.fillRect(34, 36, 30, 24); g.fillStyle = gray(6); g.fillRect(49, 22, 2, 26); g.fillStyle = gray(255); g.fillRect(47, 46, 5, 5);   // a fenced compound, a mast that shows as one bright point and a long shadow
    g.strokeStyle = gray(240); g.lineWidth = 2; g.beginPath(); g.arc(58, 54, 5, 0, TAU); g.stroke(); g.fillStyle = gray(250); g.fillRect(38, 40, 7, 3); g.fillRect(38, 53, 7, 3);
  } else if (type === 'sea') {
    g.fillStyle = gray(34); g.fillRect(0, 0, 96, 96);
    g.strokeStyle = gray(46); g.lineWidth = 1.5; for (let y = -20; y < 120; y += 9) { g.beginPath(); g.moveTo(0, y); g.lineTo(96, y + 14); g.stroke(); }
    if (r() < .6) { g.fillStyle = gray(235); g.fillRect(20 + r() * 56, 20 + r() * 56, 5, 2); }
  } else if (type === 'land') {
    fields(112, 18);
    g.strokeStyle = gray(30); g.lineWidth = 2; g.beginPath(); g.moveTo(-4, 20 + r() * 50); g.bezierCurveTo(30, 10 + r() * 70, 60, 20 + r() * 70, 100, 30 + r() * 40); g.stroke();
  } else {   // bogey, imaged against empty space
    g.fillStyle = gray(3); g.fillRect(0, 0, 96, 96);
    g.translate(48, 48); g.rotate(-.5 + r());
    g.strokeStyle = gray(130); g.lineWidth = 1; g.beginPath(); g.moveTo(0, -44); g.lineTo(0, 44); g.moveTo(-44, 0); g.lineTo(44, 0); g.moveTo(-22, -30); g.lineTo(-22, 30); g.moveTo(22, -30); g.lineTo(22, 30); g.stroke();
    g.fillStyle = gray(112); g.fillRect(-34, -5, 24, 10); g.fillRect(10, -5, 24, 10);
    g.strokeStyle = gray(232); g.strokeRect(-34, -5, 24, 10); g.strokeRect(10, -5, 24, 10);
    g.fillStyle = gray(255); g.fillRect(-8, -7, 16, 14); g.fillRect(-23, -1.5, 3, 3); g.fillRect(20, -1.5, 3, 3);
  }
  g.restore();
  };
  if (scan) {
    const wet = type === 'vessel' || type === 'spill' || type === 'cyclone', bg = wet ? 'sea' : 'land';
    const got = panels && panels.length ? panels.slice(0, 3) : [type], list = got.length >= 3 ? got : got.length === 2 ? [got[0], got[1], bg] : [bg, got[0], bg];
    list.forEach((ty, i) => { g.save(); g.beginPath(); g.rect(i * S, 0, S, S); g.clip(); g.translate(i * S, 0); g.scale(k, k); sketch(ty); g.restore(); });
  } else if (spot) {
    g.save(); g.scale(k, k); g.translate(48, 48); g.scale(1.45, 1.45); g.translate(-48, -48); sketch(type);
    if (type === 'vessel' || type === 'airfield' || type === 'flood' || type === 'port' || type === 'city' || type === 'town') {   // what the finer resolution adds: single bright scatterers and short radar shadows
      const q = rng((seed || 1) * 7 + 5);
      for (let i = 0; i < 44; i++) { const a = q() * TAU, rr = (type === 'vessel' ? 2 : 6) + q() * (type === 'vessel' ? 9 : 30); g.fillStyle = gray(150 + q() * 105); g.fillRect(48 + Math.cos(a) * rr, 48 + Math.sin(a) * rr * (type === 'vessel' ? .3 : .8), .8, .8); }
      g.strokeStyle = gray(6); g.lineWidth = .6; for (let i = 0; i < (type === 'vessel' ? 0 : 8); i++) { const x = 22 + q() * 52, y = 22 + q() * 52; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3 + q() * 5, y + 1 + q() * 2); g.stroke(); }
    }
    g.restore();
  } else { g.save(); g.scale(k, k); sketch(type); g.restore(); }
  if (mode === 'raw') return c;   // the clean scene, before the radar's speckle: the other sensors start from it
  const im = g.getImageData(0, 0, W, S), d = im.data, noisy = grade === 'C' && !saturated, hot = grade === 'C' && saturated, looks = spot ? 6 : scan ? 2 : 3;
  for (let i = 0; i < d.length; i += 4) {
    let sp = 0; for (let n = 0; n < looks; n++) sp -= Math.log(1 - r());
    sp /= looks;                                                                  // multi-look speckle: three looks for Strip, more for Spot, fewer for Scan
    let o = d[i] * sp * 1.04 + 4 * r();
    if (scan) { const px = (i >> 2) % W, py = ((i >> 2) / W) | 0; o *= [.88, 1.05, .95][Math.min(2, (px / S) | 0)] * (1 + .17 * Math.sin(py / S * TAU * 5)); }   // sub-swath gain steps and scalloping
    if (noisy) o = o * .4 + 150 * r() * r();          // too little power: the scene sinks into the noise floor
    else if (hot) o = o * 3.4 + 70;                   // too much power: the receiver clips
    else if (grade === 'B') o = o * .9 + 26 * r();
    d[i] = d[i + 1] = d[i + 2] = Math.min(255, o);
  }
  g.putImageData(im, 0, 0);
  if (changes && type === 'town') {   // the damage map: the flow came in from the mountain side; every roof under it was in the first image and is not in the second
    const q = rng((seed || 1) * 31 + 977); g.save(); g.scale(k, k);
    const lobe = () => { g.beginPath(); g.moveTo(-6, -6); g.lineTo(34, -6); g.bezierCurveTo(52, 10, 70, 30, 62, 52); g.bezierCurveTo(56, 66, 36, 64, 28, 50); g.bezierCurveTo(18, 34, 2, 30, -6, 26); g.closePath(); };
    g.globalAlpha = .34; g.fillStyle = '#ff465a'; lobe(); g.fill(); g.globalAlpha = 1; g.strokeStyle = '#ff465a'; g.lineWidth = 1.4; lobe(); g.stroke();
    g.save(); lobe(); g.clip(); g.fillStyle = '#5aebff'; for (let i = 0; i < 34; i++) g.fillRect(4 + q() * 60, 2 + q() * 60, 3.4, 3.4); g.restore();   // roofs that were there and are not: cyan, as in every change picture
    g.strokeStyle = '#ff465a'; g.lineWidth = 1.2; for (let i = 0; i < 3; i++) { const x = 60 + q() * 24, y = 58 + q() * 26; g.strokeRect(x, y, 7, 5); }   // what is new: vehicles and tents on the far side of town
    g.restore();
  } else
  if (changes) {   // a change map: what has appeared since the last pass is boxed in red, what has gone in cyan
    const q = rng((seed || 1) * 31 + changes * 977); g.save(); g.scale(k, k);
    for (let i = 0; i < 2 + Math.min(changes, 4); i++) {
      const x = 14 + q() * 66, y = 14 + q() * 66, w = 4 + q() * 7, h = 3 + q() * 5, col = q() < .45 ? '#ff465a' : '#5aebff';
      g.globalAlpha = .85; g.fillStyle = col; g.fillRect(x, y, w, h); g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = 1.2; g.strokeRect(x - 3, y - 3, w + 6, h + 6);
    }
    g.restore();
  }
  return asCanvas ? c : c.toDataURL('image/png');
};

/* An interferogram chip: the phase difference of two passes, one turn of the colours per 1.5 cm of ground movement. rings: how many turns the middle of the scene moved;
   ramp: stripes left over from flying the second pass off the first one's line; noise: how much of the scene no longer lines up at all. */
CC.phaseChip = function (seed, rings, ramp, noise) {
  const S = 96, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data, r = rng((seed || 1) + 17), ax = .8 + .5 * r(), tilt = (r() - .5) * .5, w0 = r() * 6.28;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const qx = (x / S - .5) * 2, qy = (y / S - .5) * 2, ex = qx - .1, ey = (qy + .06) * ax;
    let ph = .5 + rings * Math.exp(-(ex * ex + ey * ey) * 5) + ramp * 5 * (qx + tilt * qy) + .12 * Math.sin(qx * 2.3 + w0) * Math.cos(qy * 1.9 - w0);
    const lost = r() < noise * .9; if (lost) ph = r() * 7.3; else ph += (r() - .5) * (.08 + noise * .5);
    const k = lost ? .5 : 1, i = (y * S + x) * 4;
    d[i] = 255 * k * (.5 + .5 * Math.cos(6.2832 * ph)); d[i + 1] = 255 * k * (.5 + .5 * Math.cos(6.2832 * (ph + .333))); d[i + 2] = 255 * k * (.5 + .5 * Math.cos(6.2832 * (ph + .667))); d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return c.toDataURL('image/png');
};

/* ---------- what flies past in orbit n: targets, the downlink ring, hostile arrivals ---------- */
CC.buildWorld = buildMaps;
/* Everything on one leg. Geography keeps its place (port, city, volcano); the storm and the fire follow the weather;
   routine taskings fall wherever there is room, and what they are follows the ground under them. */
CC.genLeg = function (n) {
  const lv = CC.level(n), r = rng(1000 + n * 7919 + (CC.seed || 0)), s0 = (n - 1) * K.LEG, P = CC.PLACES, out = { n, targets: [], threats: [] };
  const orbit = Math.ceil(n / 2), half = (n - 1) % 2, o0 = (orbit - 1) * K.LAP;
  const mk = (s, x, type, o) => Object.assign({ s, x, type, ex: CC.expoOf(type, s), event: false, state: null, inSw: false, fx: 0, seed: (r() * 1e9) | 0 }, o);
  out.ring = { s: s0 + .955 * K.LEG, x: (r() * 2 - 1) * 22 * K.W, n, id: n * 4, state: null, fx: 0 };
  /* mobile ground stations: several small dishes along the leg. Each hears you briefly, so it takes three images at most. */
  out.rings = lv.mobile ? [.2, .45, .7, .955].slice(4 - lv.mobile).map((f, k) => ({ s: s0 + f * K.LEG, x: (r() * 2 - 1) * 20 * K.W, n, id: n * 4 + k, small: true, cap: 3, state: null, fx: 0 })) : [out.ring];
  out.ring = out.rings[out.rings.length - 1];
  if (lv.cold) for (const q of out.rings) q.s += 1e7;   // the opening has no ground station in it
  // events on this leg: a mission names them, otherwise they rotate from orbit to orbit
  const here = CC.LEG_EVENTS[half], ev = lv.events ? here.filter(e => lv.events.indexOf(e) >= 0) : half === 0 ? CC.dayEvents(orbit) : here;
  for (const e of ev) { const p = e === 'cyclone' ? CC.stormAt(orbit) : P[e]; out.targets.push(mk(o0 + p.f * K.LAP, p.x, e, { event: true, seed: 7001 + orbit * 13 + CC.EVENTS.indexOf(e) })); }
  for (const nm of lv.sites || []) if (P[nm] && (P[nm].f < .5) === (half === 0) && orbit >= (lv.siteFrom || 1)) out.targets.push(mk(o0 + P[nm].f * K.LAP, P[nm].x, nm, { site: nm, orbit, seed: 9100 + nm.length }));
  /* The eruption (mission Ash). What waits at the volcano depends on what the earlier orbits brought back: first the routine image,
     then a SPOT on the vent and one on the town below it, until each is on file. The town is a watch site, so its second SPOT from the same lane is the damage map. */
  if (lv.arc && half === 0) { const A = CC.arc || {}, vs = o0 + P.volcano.f * K.LAP, ts = o0 + P.town.f * K.LAP;
    if (!A.seen) out.targets.push(mk(vs, P.volcano.x, 'volcano', { event: true, quiet: !A.blown, seed: 7001 + orbit * 13 + 2 }));
    else { if (!A.vent) out.targets.push(mk(vs, P.volcano.x, 'volcano', { need: 'spot', vent: true, clear: 470, wide: 1.5, seed: 7031 + orbit }));   // once the vent is on file, the last orbit belongs to the town
      out.targets.push(mk(ts, P.town.x, 'town', { site: 'town', need: 'spot', clear: 470, wide: 1.5, orbit, seed: 9104 })); } }   // 'clear': no routine order in the run-up, so there is room to change mode and line up
  if (lv.insar && half === 0) out.targets.push(mk(o0 + P.field.f * K.LAP, P.field.x, 'field', { key: true, seed: 9140 }));   // Millimetres: the desert site is an ordinary order on every orbit, until its repeat pass takes its place
  // routine taskings
  const kind = (s, x) => { const q = r(), b = CC.biome(frac(s / K.LAP)), land = CC.isLand(s, x); return b === 'ice' ? (land ? 'airfield' : 'vessel') : land ? (b === 'desert' || q < .55 || lv.dry ? 'airfield' : 'flood') : (q < .78 ? 'vessel' : 'spill'); };
  const plain = [], FW = K.W; let px = (r() * 2 - 1) * 12 * FW;
  if (lv.cold && n === 1) [[640, 10], [1520, 27], [2380, -5]].forEach(([d, x]) => { const t = mk(s0 + d, x, kind(s0 + d, x)); out.targets.push(t); plain.push(t); });   // the opening: three markers, the first dead ahead, then one to each side
  for (let i = 0, tries = 0; i < (lv.cold ? 0 : lv.targets) && tries < 400; tries++) {
    const lo = n === 1 ? .07 : .03, s = s0 + (lo + (.91 - lo) * r()) * K.LEG;
    if (out.targets.some(t => Math.abs(t.s - s) < (t.event || t.site ? 300 : 235) || (t.clear && t.s - s > 0 && t.s - s < t.clear))) continue;
    let x = px; for (let k = 0; k < 8; k++) { x = clamp(px + (r() * 2 - 1) * 32 * FW, 8 - 34 * FW, 8 + 34 * FW); if (Math.abs(x - px) > 8) break; }
    px = x; const t = mk(s, x, kind(s, x)); out.targets.push(t); plain.push(t); i++;
  }
  plain.sort((a, b) => a.s - b.s);
  /* Transmitters. They are on the ground whoever flies over, but only a listening wingman puts them on the map. Most are ordinary: a ship's radar, an airport, a TV mast.
     A few answer the bogey ('up'): those are the ones worth an image. */
  { const on = !CC.levelHook || lv.rfOn, kinds = []; for (let i = 0; i < (on ? lv.rfn || 0 : 0); i++) kinds.push('up'); for (let i = 0; i < (on ? lv.rfNoise || 0 : 0); i++) kinds.push('any');
    for (let i = 0, tries = 0; i < kinds.length && tries < 90; tries++) {
      const s = s0 + (.1 + .8 * r()) * K.LEG, x = (r() * 2 - 1) * 26 * K.W + 8;
      if (out.targets.some(t => Math.abs(t.s - s) < (kinds[i] === 'up' ? 190 : 150))) continue;
      const kind = kinds[i] === 'up' ? 'up' : CC.isLand(s, x) ? (r() < .5 ? 'atc' : 'tv') : 'nav';
      out.targets.push(mk(s, x, 'emitter', { rf: true, ex: 0, rfk: kind })); i++;
    } }
  /* The crowd: the rest of the radio world. Phones masts, radars, relays, well off your track or too small to be worth a marker. Nothing to image: they are there because the air is never quiet. (Their own dice.) */
  { const rc = rng(7000 + n * 131 + (CC.seed || 0)), nc = !CC.levelHook || lv.rfOn ? lv.rfCrowd || 0 : 0; out.crowd = [];
    for (let i = 0; i < nc; i++) { const s = s0 + (.04 + .92 * rc()) * K.LEG, side = rc() < .5 ? -1 : 1, x = rc() < .45 ? (rc() * 2 - 1) * 34 + 6 : side * (30 + rc() * 38); if (out.targets.some(t => Math.abs(t.s - s) < 60 && Math.abs(t.x - x) < 26)) continue; out.crowd.push({ s, x, k: rc() }); } }
  { const wg = CC.lend || (CC.store && CC.store.wing), rq = rng((r() * 1e9) | 0);   // two-sensor orders: a customer wants radar and your wingman's product of the same target, and pays double the radar price for the pair. (Their own dice, so the course is the same whoever flies it.)
    if (wg) for (const t of plain) if (rq() < .18 && CC.wingCan(wg, t)) t.duo = wg; }
  for (let i = 0; i < (lv.scan || 0) && plain.length > 2; i++) {   // a cluster: three small markers side by side, one Scan chirp takes them all
    let at = 1 + (r() * (plain.length - 1) | 0);
    if (lv.dark === true || (lv.dark === 'sea' && !CC.levelHook)) { const wet = plain.map((p, j) => j).filter(j => j > 0 && !CC.isLand(plain[j].s, plain[j].x)); if (wet.length) at = wet[r() * wet.length | 0]; else if (lv.dark === true) break; }   // a search box at sea: three hulls, one of them not transmitting
    const t = plain.splice(at, 1)[0]; t.need = 'scan'; t.grp = n * 10 + i; t.lead = true; t.x = clamp(t.x, 8 - 20 * K.W, 8 + 20 * K.W);
    const grp = [t]; [-1, 1].forEach(sd => { const s2 = t.s + sd * 9, x2 = t.x + sd * 13, m = mk(s2, x2, kind(s2, x2), { need: 'scan', grp: t.grp }); out.targets.push(m); grp.push(m); });
    if (lv.dark === true || (lv.dark === 'sea' && !CC.levelHook && !CC.isLand(t.s, t.x))) {   // a search box: two ships that say who they are, and a third hull that does not. Its marker stays hidden until a sweep finds it
      grp.forEach(m => { m.type = 'vessel'; m.ex = CC.expoOf('vessel', m.s); m.box = t.grp; m.ais = true; }); const d = grp[1 + (r() * 2 | 0)]; d.dark = true; d.ais = false;
    }
  }
  for (let i = 0; i < (lv.spot || 0) && plain.length > 1; i++) plain.splice(r() * plain.length | 0, 1)[0].need = 'spot';   // a marker that wants detail
  for (let i = 0; i < (lv.convoys || 0) && plain.length > 1; i++) {   // a column on the move: three vehicles that slide sideways together
    const t = plain.splice(r() * plain.length | 0, 1)[0], vx = (r() < .5 ? -1 : 1) * 8; t.x = clamp(t.x, 8 - 18 * K.W, 8 + 18 * K.W);
    [t, mk(t.s + 13, t.x, 'convoy'), mk(t.s + 26, t.x, 'convoy')].forEach((m, k) => { m.type = 'convoy'; m.ex = 0; m.vx = vx; m.x0 = t.x; if (k) out.targets.push(m); });
  }
  out.targets.sort((a, b) => a.s - b.s);
  // hostiles
  const where = []; for (let i = 0; i < lv.ints; i++) where.push(.1 + .76 * (i + r()) / lv.ints);
  for (const f of where) out.threats.push({ s: s0 + f * K.LEG, k: 'int', n: lv.intN ? (r() < .6 ? lv.intN : 2) : lv.pairs && r() < .45 ? 2 : 1 });
  for (let i = 0; i < lv.stalkers; i++) out.threats.push({ s: s0 + [.34, .7][i] * K.LEG, k: 'stalk' });
  /* Keep an interceptor's arrival clear of the moment you fly a shot or the ring, so two demands never land on the same second. */
  const v = K.V0 * lv.speed, lead = 900 * v / (v + 140);
  for (const th of out.threats) {
    if (th.k !== 'int') continue;
    for (let tries = 0; tries < 6; tries++) {
      const at = th.s + lead;
      if (Math.abs(out.ring.s - at) < 150) { th.s -= 240; continue; }
      if (out.targets.some(t => Math.abs(t.s - K.SW_MID - at) < 105)) { th.s += 85; continue; }
      break;
    }
  }
  /* A SPOT stare is a long second with no steering. Over the vent and the town nothing arrives head-on: an interceptor due there turns up just after. */
  { const held = out.targets.filter(t => t.clear); if (held.length) { const a = Math.min(...held.map(t => t.s)) - 440, b = Math.max(...held.map(t => t.s)) + 70; for (const th of out.threats) if (th.k === 'int' && th.s > a - lead && th.s < b + 560) th.s = b + 600; } }   // its warning waits until you are past and have read what the image showed
  out.threats.sort((a, b) => a.s - b.s);
  return out;
};
})();
