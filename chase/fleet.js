/* Chirp Chase · fleet.js
   The hangar's catalogue: airframes, modules, liveries, the goals that unlock them, and what a loadout does to the rules.
   No graphics here: ships.js draws these, game.js plays by CC.L. */
(function () {
'use strict';
const K = CC.K;

/* Airframes. The traits follow antenna physics: a small antenna throws a wide beam (broad swath, weak echo);
   a big one makes a tight beam (narrow swath, strong echo, clean image). `real` says what is real and what is game licence.
   bars: swath, gain, agility, thrust, hull (1 to 5), shown in the hangar. gain widens the green band of the power needle. */
CC.SHIPS = {
  dart: { name: 'Dart', cls: 'Wide beam', slots: 3, sw: 1.2, gain: 0, lat: 1.2, thrust: 1, hull: 0, bars: [4, 2, 5, 3, 2],
    line: 'A long, narrow radar blade. Less antenna than the Kite, so a wider beam: broad swath, modest gain. Light and quick.',
    real: 'Real: the long phased-array antenna, the fold-out solar wings and the electric thruster. Styling: the swept wings and the V-tail. At this height there is almost no air, so nothing needs to be streamlined.' },
  kite: { name: 'Kite', cls: 'All-rounder', slots: 3, sw: 1, gain: 1, lat: 1, thrust: 1.05, hull: 0, bars: [3, 3, 3, 4, 2],
    line: 'One flat wing: radar tiles underneath, solar cells on top. The standard airframe: a clean image, a fair swath, nothing it cannot do.',
    real: 'Real: this layout flies today on small radar satellites. A flat phased-array antenna with solar cells on its back folds into a small launch volume. The catch: it turns its radar side to the ground to image and its solar side to the sun to charge.' },
  parasol: { name: 'Parasol', cls: 'High gain', slots: 3, sw: .85, gain: 2, lat: .75, thrust: 1, hull: 0, bars: [2, 5, 2, 3, 2], need: 'orbit6',
    line: 'A big mesh dish. A big antenna gathers more echo and makes a tight beam: the cleanest images, the narrowest swath. Heavy to turn.',
    real: 'Real: unfolding mesh reflectors fly today on radar and communications satellites. One feed gives one tight beam, which is why the swath is narrow; dishes built for wide swaths use a row of feeds.' },
  petal: { name: 'Petal', cls: 'Design study', slots: 4, sw: 1, gain: 0, lat: .9, thrust: .9, hull: 1, bars: [3, 2, 3, 2, 5], need: 'tags8',
    line: 'Six petals round an armoured hex core. Takes one hit between ground stations and carries four modules.',
    real: 'A design study: nothing like it has flown. Three separate radar panels would act as one thinned antenna with strong side lobes, and real shielding stops grains of debris, not collisions.' }
};
CC.SHIP_ORDER = ['kite', 'dart', 'parasol', 'petal'];   // the Kite is what a new player flies

/* Modules. `line` is what it does in the game, `real` is what the real thing does, including where the game cheats. */
CC.MODS = {
  wheels: { name: 'Reaction wheels', line: 'Sidestep 30% faster.',
    real: 'Flywheels inside the body. Spin one up and the satellite turns the other way, with no fuel used. That is how a radar satellite re-aims across the track. Wheels only turn a satellite; they cannot move it sideways as the game does.' },
  amp: { name: 'Chirp amp', line: 'A wider green band on the power needle.', need: 'img5',
    real: 'The amplifier sets how much power each chirp carries; more power lifts the echo above the noise. Sharpness across the track comes from something else: how wide a range of frequencies the chirp sweeps.' },
  antenna: { name: 'Receive array', line: 'Swath 25% wider.', need: 'orbit3',
    real: 'Extra receive channels. With several, the radar listens to a wider strip at once and sorts the echoes afterwards, which is called digital beamforming. Simply making an antenna bigger does the opposite: the beam gets narrower.' },
  thruster: { name: 'Hall thruster', line: 'Every burn lasts 30% longer.', need: 'img40',
    real: 'It ionises xenon or krypton and throws it out at 10 to 20 km a second. Very frugal with propellant, but the push is less than the weight of a sheet of paper, so real manoeuvres take hours or days, not seconds.' },
  scan: { name: 'ScanSAR', line: 'Scan mode covers a 35% wider strip.', need: 'orbit5',
    real: 'The beam hops between several strips side by side. The swath gets much wider, but each strip is lit for less time, so the image is coarser along the track. That is why Scan images stop at grade B here: the game\'s trade is the real one.' },
  shield: { name: 'Whipple shield', line: 'Shrugs off the first debris hit after each ground station.', need: 'debris8',
    real: 'A thin outer plate with a gap behind it. A fragment shatters on the plate and the cloud spreads out before it reaches the wall. Real shields stop debris up to millimetres across; nothing stops pieces the size of the ones in this game.' },
  recorder: { name: 'Recorder', line: 'Images survive a missed downlink ring.', need: 'ringloss',
    real: 'Solid-state memory. A radar collects far more data than it can send live, so it stores the raw echoes and sends them down when a ground station comes into view.' },
  decoy: { name: 'Decoys', line: 'The first interceptor after each ground station chases a decoy.', need: 'near8',
    real: 'Game licence: no imaging satellite carries decoys. Real operators track nearby objects from the ground and move out of the way days ahead.' },
  squint: { name: 'Beam steering', line: 'The swath slides sideways to meet a marker, in every mode.', need: 'perfect10',
    real: 'A phased array swings its beam without turning the satellite, by delaying the signal a little more across each row of elements. Across the track that changes the look angle. Swinging the beam forward or back along the track is called squint.' },
  ai: { name: 'On-board AI', line: 'Rescues a bad release: grade C becomes B.', need: 'a30',
    real: 'A processor that forms the image on the satellite and can pick out ships or changes in it, which shortens the wait for an answer. It cannot repair a badly exposed image: that part is the game cheating.' },
  laser: { name: 'Laser link', line: 'Banks your images midway between ground stations.', need: 'ring6',
    real: 'An optical terminal sends data by laser to a relay satellite in a much higher orbit, which passes it to the ground. No waiting for a ground station to come into view.' },
  wingman: { name: 'Radar twin', line: 'A second satellite images two markers you miss between ground stations.', need: 'tags3',
    real: 'Radar satellites do fly in formation. Two that look at the same ground from slightly different places can measure its height, as the TanDEM-X pair did for a global elevation map. A whole constellation revisits a place more often.' }
};
CC.MOD_ORDER = ['wheels', 'amp', 'antenna', 'thruster', 'scan', 'shield', 'recorder', 'decoy', 'squint', 'ai', 'laser', 'wingman'];
CC.FOIL_NOTE = 'The gold is not gold. It is amber plastic film with a skin of aluminium, a dozen or more layers thick, and it keeps heat in and sunlight out the way a vacuum flask does. Black film is used where stray light or static would be a problem.';

CC.FOILS = {
  gold: { name: 'Gold', color: 0xd9a441, rough: .32 },
  silver: { name: 'Silver', color: 0xc9ced6, rough: .27 },
  black: { name: 'Black', color: 0x3a3028, rough: .36, need: 'eyeA' },
  copper: { name: 'Copper', color: 0xc86f3f, rough: .3, need: 'fireA' }
};
CC.ACCENTS = {
  amber: { name: 'Amber', color: 0xffb52e },
  cyan: { name: 'Cyan', color: 0x4fd8ff },
  white: { name: 'White', color: 0xf2f4f6 },
  magenta: { name: 'Magenta', color: 0xff3d8a, need: 'near15' },
  green: { name: 'Green', color: 0x4dffb5, need: 'img100' }
};

/* Goals are counted over your whole career, so every one of them can be reached by playing more. */
CC.GOALS = {
  orbit3: { text: 'Reach orbit 2', test: c => c.bestOrbit >= 2 },
  orbit5: { text: 'Reach orbit 4', test: c => c.bestOrbit >= 4 },
  orbit6: { text: 'Reach orbit 5', test: c => c.bestOrbit >= 5 },
  img5: { text: 'Downlink 5 images', test: c => c.images >= 5 },
  img40: { text: 'Downlink 40 images', test: c => c.images >= 40 },
  img100: { text: 'Downlink 100 images', test: c => c.images >= 100 },
  a30: { text: 'Take 30 grade A images', test: c => c.gradeA >= 30 },
  perfect10: { text: 'Take 10 perfect images', test: c => c.perfect >= 10 },
  debris8: { text: 'Get hit by debris 8 times', test: c => c.debris >= 8 },
  near8: { text: 'Score 8 near misses', test: c => c.near >= 8 },
  near15: { text: 'Score 15 near misses', test: c => c.near >= 15 },
  ringloss: { text: 'Lose images at a missed ring', test: c => c.ringLoss >= 1 },
  ring6: { text: 'Bank 6 images at one ring', test: c => c.bestRing >= 6 },
  tags3: { text: 'Tag the bogey 3 times', test: c => c.tags >= 3 },
  tags8: { text: 'Tag the bogey 8 times', test: c => c.tags >= 8 },
  eyeA: { text: 'Image the hurricane eye at grade A', test: c => c.eyeA >= 1 },
  fireA: { text: 'Map the wildfire at grade A', test: c => c.fireA >= 1 }
};
CC.newCareer = () => ({ runs: 0, images: 0, gradeA: 0, perfect: 0, tags: 0, bestOrbit: 0, debris: 0, near: 0, ringLoss: 0, bestRing: 0, eyeA: 0, fireA: 0, runTags: 0 });

/* ---------- money. Prices are in thousands of euros. An item with a price has to be bought; everything else is yours from the start.
   Sized against what a run earns: a casual run nets about 30, so the first module takes a run or two and an airframe six to eight. ---------- */
CC.PRICE = { 'ship:parasol': 220, 'ship:petal': 320,
  'mod:amp': 25, 'mod:recorder': 40, 'mod:antenna': 45, 'mod:thruster': 60, 'mod:shield': 60, 'mod:scan': 70, 'mod:decoy': 80, 'mod:squint': 110, 'mod:wingman': 120, 'mod:ai': 130, 'mod:laser': 150,
  'foil:black': 20, 'foil:copper': 20, 'wing:optical': 180, 'wing:thermal': 150, 'wing:sigint': 170 };
/* What opens when. The game starts as three things: steer, chirp, deliver. Everything else arrives with the mission that explains it.
   A feature is also open if you already own or have used what it gates, so nobody loses anything they had. */
CC.UNLOCKS = [
  { id: 'ops', name: 'Operations', line: 'Free play: one course a day, the same on every try, harder at every ground station.', after: 'First light', had: s => (s.best || 0) > 0 },
  { id: 'shop', name: 'The hangar shop', line: 'Images pay from now on. The invoice is on this screen; modules, airframes and paint are in the hangar.', after: 'First light', had: s => (s.owned || []).length > 0 },
  { id: 'tag', name: 'Tagging in free play', line: 'In Operations you can now go for the bogey: close to 36 km and a TAG button appears.', after: 'Tag', had: s => ((s.career || {}).tags || 0) > 0 },
  { id: 'damage', name: 'Damage and repair', line: 'From now on every hit breaks something: the solar wing, the radar or the wheels. Each has three levels, and a hit on one that has none left loses the satellite. The hangar mends it.', after: 'Storm chaser', had: s => { const d = s.dmg || {}; return Object.keys(d).some(k => d[k] && (d[k].solar || d[k].radar || d[k].wheels)); } },
  { id: 'spot', name: 'Spot orders in free play', line: 'Violet squares now turn up in Operations.', after: 'Dark fleet', had: s => (s.career.bestOrbit || 0) >= 3 },
  { id: 'scan', name: 'Scan orders in free play', line: 'Clusters for one wide sweep now turn up in Operations.', after: 'Dark fleet', had: s => (s.career.bestOrbit || 0) >= 3 },
  { id: 'dark', name: 'Search boxes in free play', line: 'Boxes at sea with one hull that is not transmitting.', after: 'Dark fleet', had: s => (s.career.bestOrbit || 0) >= 4 },
  { id: 'wing', name: 'Wingmen', line: 'A second small satellite with a different sensor: camera, heat or radio. In the hangar.', after: 'Dark fleet', had: s => !!s.wing || (s.owned || []).some(k => k.indexOf('wing:') === 0) },
  { id: 'sites', name: 'Watch sites in free play', line: 'The port is a watch site: image it every orbit for change maps.', after: 'Change watch', had: s => (s.career.bestOrbit || 0) >= 3 },
  { id: 'convoy', name: 'Convoys in free play', line: 'Columns of trucks on the move. They will not keep still for you.', after: 'Change watch', had: s => false },
  { id: 'mobile', name: 'Truck antennas in free play', line: 'Some customers bring their own antennas: several small ground stations along the track instead of one ring.', after: 'Change watch', had: s => false },
  { id: 'walls', name: 'Interceptors abreast', line: 'From orbit 4 in Operations they come two and three abreast.', after: 'It has noticed', had: s => false },
  { id: 'insar', name: 'Repeat passes in free play', line: 'Your last orbit is drawn as a dashed line. Where you took a good image over land, a REPEAT PASS marker waits one orbit later.', after: 'Millimetres', had: s => false },
  { id: 'fleet', name: 'The constellation', line: 'Sister satellites and a ground station of your own. In the hangar, under Fleet.', after: 'Its name', had: s => (Array.isArray(s.fleet) && s.fleet.length > 0) || !!s.base }
];
CC.unlockOf = id => CC.UNLOCKS.find(u => u.id === id);
CC.has = function (store, id) {
  const u = CC.unlockOf(id); if (!u || !store || store.all) return true;
  if (window.__CC_TEST && !window.__CC_LOCKS) return true;   // the automated checks fly with everything open unless they ask for the locks
  if (store.had && store.had[id]) return true;   // opened under the old campaign: it stays open
  const i = CC.MISSIONS.findIndex(m => m.name === u.after); if (i >= 0 && (store.camp || [])[i] > 0) return true;
  try { return !!u.had(store); } catch (e) { return false; }
};
CC.openNow = store => CC.UNLOCKS.filter(u => CC.has(store, u.id)).map(u => u.id);
CC.lockText = id => { const u = CC.unlockOf(id); return u ? 'Opens when you finish the mission \u201c' + u.after + '\u201d.' : ''; };

/* The constellation: sister satellites of your own, spread round the same orbit and bought one at a time.
   Each costs more than the one before and adds a little less, so there is always a next one to save for. Twelve satellites, you included, is a full ring. */
CC.FLEET = { max: 12, life: 120, price: n => 250 + 60 * n, pass: 1, hand: 1, look: k => .3 * Math.pow(.74, k), share: .5 };
/* life: station passes a sister lasts (two an orbit) before it burns up. price(n): thousand euros, n = sisters you fly now. pass: what each sister bills on its own orders per station pass.
   hand: missed markers each sister takes per half orbit, paid at `share` of a grade B. look(k): what the k-th extra look at a watched target pays, as a share of your image. */
CC.fleetOf = store => Array.isArray(store && store.fleet) ? store.fleet : (store.fleet = []);   // one number per sister: the station passes it has left
CC.sisters = store => store ? CC.fleetOf(store).length : 0;
CC.fleetPrice = store => CC.sisters(store) >= CC.FLEET.max - 1 ? 0 : CC.FLEET.price(CC.sisters(store));
CC.lookSum = n => { let a = 0; for (let k = 0; k < n; k++) a += CC.FLEET.look(k); return a; };
CC.buySister = function (store) { const p = CC.fleetPrice(store); if (!p) return 'full'; if ((store.cash || 0) < p) return 'poor'; store.cash = Math.round((store.cash - p) * 10) / 10; CC.fleetOf(store).push(CC.FLEET.life); return 'ok'; };
/* After a run: every sister is that many station passes older. Returns how many burned up. */
CC.ageFleet = function (store, passes) { const f = CC.fleetOf(store), n0 = f.length; store.fleet = f.map(v => v - passes).filter(v => v > 0); return n0 - store.fleet.length; };
/* A ground station of your own: one more downlink on every half orbit, and nobody charges you for the pass. */
CC.BASE_PRICE = 90;
CC.buyBase = function (store) { if (store.base) return 'full'; if ((store.cash || 0) < CC.BASE_PRICE) return 'poor'; store.cash = Math.round((store.cash - CC.BASE_PRICE) * 10) / 10; store.base = true; return 'ok'; };
/* What to save for next: the cheapest thing not yet owned, and after the hangar is empty, always the next sister. */
CC.nextGoal = function (store) {
  const out = []; for (const k of Object.keys(CC.PRICE)) { const p = k.split(':'); if (!CC.owns(store, p[0], p[1])) out.push([CC.PRICE[k], CC.itemName(k)]); }
  if (!store.base) out.push([CC.BASE_PRICE, 'Own ground station']); const fp = CC.fleetPrice(store); if (fp) out.push([fp, 'Sister satellite ' + (CC.sisters(store) + 1)]);
  out.sort((a, b) => a[0] - b[0]); return out;
};
/* Wingmen: a second small satellite with a different sensor. One flies with you at a time. */
CC.WINGS = {
  optical: { name: 'Optical wingman', tag: 'OPT', line: 'Adds a colour photograph to each marker you image well, in daylight under clear sky. The pair sells as one fused product. Blind at night and under cloud.',
    real: 'A telescope and a camera chip. It records reflected sunlight, so it needs the sun up and no cloud in the way: on average about two thirds of the Earth is under cloud at any moment. What it does deliver is the picture everyone can read without training.' },
  thermal: { name: 'Thermal wingman', tag: 'IR', line: 'Adds a heat image to anything warm you image well, day or night: ships, ports, cities, fires, the volcano. Thick cloud blocks it.',
    real: 'An infrared sensor measures the heat a surface gives off. It works at night, it shows which engine, furnace or fire is running, and it sees through thin smoke. Thick cloud stops it, and its pixels are much coarser than a camera\'s.' },
  sigint: { name: 'SIGINT wingman', tag: 'RF', line: 'Takes no pictures. Hears ship radars and marks hidden hulls for you, and files a paid report on every emitter you pass.',
    real: 'A set of antennas that listens instead of looking. From the direction and arrival time of a radio signal it works out where the transmitter is, to within a few kilometres. A ship with its transponder off usually still runs its navigation radar, so it can be heard. It tells you where to look, not what is there.' }
};
CC.WING_ORDER = ['optical', 'thermal', 'sigint'];
const cat = kind => kind === 'ship' ? CC.SHIPS : kind === 'mod' ? CC.MODS : kind === 'foil' ? CC.FOILS : kind === 'wing' ? CC.WINGS : CC.ACCENTS;
CC.price = (kind, id) => { const it = cat(kind)[id]; return CC.PRICE[kind + ':' + id] || (it && it.need ? 15 : 0); };
CC.money = k => Math.abs(k) < .05 ? '\u20ac0' : (k < 0 ? '\u2212' : '') + '\u20ac' + (Math.abs(k) >= 100 ? Math.round(Math.abs(k)) : Math.round(Math.abs(k) * 10) / 10) + 'k';
CC.buy = function (store, kind, id) {
  if (CC.owns(store, kind, id)) return true; const p = CC.price(kind, id);
  if ((store.cash || 0) < p) return false; store.cash -= p; (store.owned = store.owned || []).push(kind + ':' + id); return true;
};
/* Once, when the shop opens: whatever the old goals had already unlocked stays yours. */
CC.grandfather = function (store) {
  if (store.owned) return; store.owned = []; if (store.cash == null) store.cash = 0;
  for (const kind of ['ship', 'mod', 'foil', 'accent']) for (const id in cat(kind)) { const it = cat(kind)[id]; if (it.need && CC.GOALS[it.need] && CC.GOALS[it.need].test(store.career)) store.owned.push(kind + ':' + id); }
};
/* Is this item yours? Items with no goal are yours from the start. */
CC.owns = function (store, kind, id) {
  const it = cat(kind)[id]; if (!it) return false;
  return !CC.price(kind, id) || !!store.all || (store.owned || []).indexOf(kind + ':' + id) >= 0;
};
CC.needText = (kind, id) => CC.money(CC.price(kind, id));
/* Everything owned right now, as 'kind:id' keys: compared before and after a run to announce what is new. */
CC.ownedKeys = function (store) {
  const out = [];
  for (const kind of ['ship', 'mod', 'foil', 'accent', 'wing']) for (const id in cat(kind)) if (CC.owns(store, kind, id)) out.push(kind + ':' + id);
  return out;
};
CC.itemName = key => { const p = key.split(':'), it = cat(p[0])[p[1]]; return it.name + (p[0] === 'ship' ? ' airframe' : p[0] === 'foil' ? ' foil' : p[0] === 'accent' ? ' accent' : ''); };

/* Make a stored loadout valid: an owned airframe, owned modules, no more than its slots. */
CC.cleanLoadout = function (store) {
  CC.grandfather(store);
  if (!CC.SHIPS[store.ship] || !CC.owns(store, 'ship', store.ship)) store.ship = 'kite';
  if (store.wing && !(CC.WINGS[store.wing] && CC.owns(store, 'wing', store.wing))) store.wing = null;
  const seen = {}, max = CC.SHIPS[store.ship].slots;
  store.mods = (Array.isArray(store.mods) ? store.mods : []).filter(m => CC.MODS[m] && CC.owns(store, 'mod', m) && !seen[m] && (seen[m] = 1)).slice(0, max);
  const lv = store.livery = Object.assign({ foil: 'gold', accent: 'amber', name: 'CHIRP', num: '02' }, store.livery || {});
  if (!CC.owns(store, 'foil', lv.foil)) lv.foil = 'gold';
  if (!CC.owns(store, 'accent', lv.accent)) lv.accent = 'amber';
  lv.name = String(lv.name || '').replace(/[^A-Za-z0-9 \-]/g, '').slice(0, 10).toUpperCase() || 'CHIRP';
  lv.num = String(lv.num || '').replace(/[^0-9]/g, '').slice(0, 2) || '02';
};

/* What the loadout does to the rules. game.js and gfx.js read CC.L; the power needle's green band lives in CC.ZONE. */
/* ---------- damage. A hit that nothing absorbs may break one of three systems, up to three levels each. It stays broken, and costs performance, until it is repaired in the hangar. ---------- */
CC.DMG = {
  solar: { name: 'Solar wing', eff: 'Less power: every burn is 8% shorter per level.', k: .08 },
  radar: { name: 'Radar antenna', eff: 'Dead elements: the swath is 8% narrower per level.', k: .08 },
  wheels: { name: 'Reaction wheels', eff: 'Slower to turn: sidestep 10% slower per level.', k: .1 }
};
CC.DMG_P = .75;    // how often a fragment that hits you breaks something (a ramming always does)
CC.REPAIR = 1.5;   // thousand euros per level
CC.FIRST_PAY = 25;   // the least the first Operations run pays: the price of a first module
CC.FREE_LOSSES = 3;  // the insurer waives its excess on the first three satellites lost
/* The seven-day bonus: every day of the last seven on which something was banked adds 10% to analysis pay, up to 50%. A missed day costs one step, not the streak. */
CC.streak = s => { const ds = s.days || [], now = new Date(); let n = 0; for (let k = 0; k < 7; k++) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - k), p = v => (v < 10 ? '0' : '') + v; if (ds.indexOf(d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())) >= 0) n++; } return n; };
CC.streakPct = s => Math.min(5, CC.streak(s)) * 10;
CC.EXCESS = 20;    // what the insurer keeps back when a satellite is lost outright: dearer than repairing it would have been
/* Damage belongs to the airframe that took it: a spare airframe in the hangar is a way to keep flying while the other waits for repair. */
CC.runDmg = null;   // Operations flies a fresh satellite on every run: while one is flying, its damage lives here and nowhere else
CC.HOT_ORBIT = 4;    // the orbit in which the Operations music changes from the calm theme to the driving one
CC.PATCH_A = 5;      // grade A images in one downlink that earn a repair in flight
CC.dmgOf = (store, id) => { if (CC.runDmg && (!id || id === store.ship)) return CC.runDmg; let all = store.dmg; if (!all || all.solar != null) all = store.dmg = all && all.solar != null ? { [store.ship]: { solar: all.solar | 0, radar: all.radar | 0, wheels: all.wheels | 0 } } : {}; id = id || store.ship; return all[id] || (all[id] = { solar: 0, radar: 0, wheels: 0 }); };
CC.dmgTotal = (store, id) => { const d = CC.dmgOf(store, id); return (d.solar || 0) + (d.radar || 0) + (d.wheels || 0); };
/* Repairs go level by level, worst system first, for as long as the money lasts. Returns how many levels were mended. */
CC.repair = function (store, id) { const d = CC.dmgOf(store, id); let n = 0; while ((store.cash || 0) >= CC.REPAIR) { const k = ['solar', 'radar', 'wheels'].sort((a, b) => (d[b] || 0) - (d[a] || 0))[0]; if (!d[k]) break; d[k]--; store.cash = Math.round((store.cash - CC.REPAIR) * 10) / 10; n++; } return n; };
CC.applyLoadout = function (store) {
  CC.cleanLoadout(store);
  const sh = CC.SHIPS[store.ship], has = {}; for (const m of store.mods) has[m] = true;
  const L = CC.L = {
    ship: store.ship, mods: store.mods.slice(), has,
    swHalf: K.SW_HALF * sh.sw * (has.antenna ? 1.25 : 1),
    latV: K.LATV * sh.lat * (has.wheels ? 1.3 : 1),
    thrust: sh.thrust * (has.thruster ? 1.3 : 1),
    cap: null,
    squint: has.squint ? 7 : 0,
    hull: sh.hull, shield: has.shield ? 1 : 0
  };
  CC.ZONE.a0 = Math.max(.42, .58 - .035 * sh.gain - (has.amp ? .07 : 0)); CC.ZONE.a1 = Math.min(.94, .86 + .015 * sh.gain + (has.amp ? .035 : 0));   // antenna gain and amplifier power both widen the green band
  CC.ZONE0 = { a0: CC.ZONE.a0, a1: CC.ZONE.a1 };
  { const d = CC.dmgOf(store); L.thrust *= 1 - CC.DMG.solar.k * (d.solar || 0); L.swHalf *= 1 - CC.DMG.radar.k * (d.radar || 0); L.latV *= 1 - CC.DMG.wheels.k * (d.wheels || 0); }   // what is broken stays broken until it is repaired
  return L;
};
CC.L = { ship: 'kite', mods: [], has: {}, swHalf: K.SW_HALF, latV: K.LATV, thrust: 1, cap: null, squint: 0, hull: 0, shield: 0 };
})();
