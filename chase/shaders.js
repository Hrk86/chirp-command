/* Chirp Chase · shaders.js
   GLSL for the planet, the atmosphere and the finishing pass. The planet is computed per pixel from the baked maps
   (height, moisture, cloud cover, city glow), tileable noise and a wave normal map. The hurricane and the wildfire
   are drawn analytically on top, so they stay sharp however close you fly. */
(function () {
'use strict';
const S = CC.shaders = {};

/* Shared: one orbit of ground track and the width of the mapped band, in world units, and the daylight curve (matches CC.light). */
const COMMON = `
const float LAP = 9424.778;
const float BR = 1570.7963;
float dayL(float f){ return clamp(1.0 - smoothstep(.56, .66, f) + smoothstep(.86, .95, f), 0., 1.); }
/* In play, day and night are a place on the orbit. From far away that reads as a dark wedge, so as the camera leaves, the light becomes one sun on one side of a ball. */
uniform vec4 uFar;   // xyz: that sun, in the planet's own turning frame. w: how far the camera has left, 0 to 1
uniform vec4 uFarW;  // the same in world space, for the air
float dayAt(float f, vec3 p){ return mix(dayL(f), smoothstep(-.16, .36, dot(p, uFar.xyz)), uFar.w); }
`;

/* The rest of the planet. The mapped band is a sixth of the sphere either side of the ground track; beyond it nothing is baked, so the caps are drawn from noise alone:
   sea, some land, cloud, and the same day and night as the band, which blends into this at its two edges. Only the finale ever sees it. */
const CAP = `
vec3 capCol(vec3 p){
  vec3 w = pow(abs(p), vec3(5.)); w /= (w.x + w.y + w.z);
  vec2 a = p.yz * .9 + .13, b = p.xz * .9 + .37, c = p.xy * .9 + .71;
  vec4 m1 = texture2D(tNoiseL, a) * w.x + texture2D(tNoiseL, b) * w.y + texture2D(tNoiseL, c) * w.z;
  vec4 m2 = texture2D(tNoiseL, a * 3.7) * w.x + texture2D(tNoiseL, b * 3.7) * w.y + texture2D(tNoiseL, c * 3.7) * w.z;
  vec4 m3 = texture2D(tNoise, a * 13.) * w.x + texture2D(tNoise, b * 13.) * w.y + texture2D(tNoise, c * 13.) * w.z;
  float L = dayAt(fract(atan(-p.z, p.y) / 6.2831853), p), dF = smoothstep(0., .3, L);
  float h = m1.r * .55 + m2.g * .3 + m3.b * .15;
  float land = smoothstep(.545, .57, h);
  vec3 sea = mix(vec3(.03, .22, .23), vec3(.008, .058, .078), smoothstep(.54, .3, h)) * (.85 + .3 * m3.g);
  vec3 gr = mix(vec3(.05, .11, .06), vec3(.29, .26, .17), smoothstep(.57, .7, h + (m2.b - .5) * .1)) * (.8 + .4 * m3.r);
  vec3 sunC = mix(vec3(1., .46, .2), vec3(1., .96, .9), smoothstep(.15, .75, L));
  vec3 am = mix(vec3(.16, .22, .30), vec3(.13, .20, .26), L);
  vec3 col = mix(sea, gr, land) * (sunC * .96 * dF + am);
  float cd = smoothstep(.57, .84, m2.r * .5 + m3.a * .16 + m1.b * .4);
  return mix(col, vec3(.74, .78, .80) * .85 * (sunC * dF + am * 1.4), cd * .85);
}
`;
S.capVert = `
varying vec3 vObj; varying vec3 vWorld; varying vec3 vN;
void main(){ vObj = position; vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; vN = mat3(modelMatrix) * normalize(position); gl_Position = projectionMatrix * viewMatrix * wp; }`;
S.capFrag = COMMON + `
uniform sampler2D tNoise; uniform sampler2D tNoiseL;
varying vec3 vObj; varying vec3 vWorld; varying vec3 vN;
` + CAP + `
void main(){
  vec3 p = normalize(vObj); float L = dayAt(fract(atan(-p.z, p.y) / 6.2831853), p);
  vec3 col = capCol(p);
  float vy = max(dot(normalize(cameraPosition - vWorld), normalize(vN)), .02), fog = 1. - exp(-pow(.21 / vy, 1.7));   // the same air as over the band
  vec3 haze = mix(vec3(.025, .05, .08), vec3(.30, .62, .74), L) + vec3(.5, .2, .05) * 1.1 * L * (1. - L);
  gl_FragColor = vec4(mix(col, haze, fog * .92), 1.);
}`;

S.earthVert = `
varying vec2 vUv; varying vec3 vWorld; varying vec3 vN; varying vec3 vF; varying vec3 vR; varying vec3 vObj;
void main(){
  vUv = uv; vObj = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec3 n = normalize(position);
  vec3 f = normalize(cross(n, vec3(1.0, 0.0, 0.0)));   // flight direction along the ground track
  vec3 r = cross(f, n);                                 // cross-track, to the right
  mat3 m = mat3(modelMatrix);
  vN = m * n; vF = m * f; vR = m * r;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

S.earthFrag = COMMON + `
uniform sampler2D tData; uniform sampler2D tNoise; uniform sampler2D tNoiseL; uniform sampler2D tWave;
uniform float uTime;
uniform vec3 uFlash;      // lightning: world position inside the lap, strength
uniform vec4 uSw;         // radar swath on the ground: centre uv, half size in uv
uniform float uSwOn;
uniform vec4 uFr;         // an interferogram on the ground: (cross-track, along the lap, radius, strength)
uniform vec4 uFrP;        // its phase: rings in the middle, stripes from flying off the line, how much is lost to noise, how far it has opened
uniform vec2 uHur;        // hurricane eye: (cross-track, along the lap)
uniform vec2 uFire;       // wildfire centre
uniform vec2 uVol;        // volcano
uniform vec2 uCity;       // the port city you pass at night
uniform vec2 uTown;       // the town at the foot of the volcano
uniform vec2 uErupt;      // x: how hard the volcano is going (1 is its usual simmer). y: how far its main flow has run towards the town, 0 to 1
uniform float uDim;       // focus time: the Earth steps back so threats stand out
uniform vec3 uWx;         // weather: cloud drift (uv), and how cloudy this orbit is
uniform float uGrow;      // how far the wildfire has spread
varying vec2 vUv; varying vec3 vWorld; varying vec3 vN; varying vec3 vF; varying vec3 vR; varying vec3 vObj;

` + CAP + `
vec2 uvo(vec2 d){ return vec2(d.y / LAP, -d.x / BR); }                 // (right, forward) in world units to uv
vec4 nz(vec2 uv, float k){ return texture2D(tNoise, vec2(uv.x * 3. * k, (.5 - uv.y) * .5 * k)); }   // k repeats per third of the way round
vec4 dat(vec2 uv){ return texture2D(tData, uv); }
vec2 rel(vec2 uv, vec2 c){                                                      // world offset from a place on the lap
  vec2 d = vec2((.5 - uv.y) * BR, fract(uv.x + .5) * LAP) - c;
  d.y = mod(d.y + LAP * .5, LAP) - LAP * .5; return d;
}
float hgt(vec2 uv){
  float h = (dat(uv).r - .5) / .55;
  vec4 a = nz(uv, 8.), b = nz(uv, 34.);
  float land = smoothstep(-.02, .12, h);
  return h + land * ((1. - abs(a.r * 2. - 1.) - .55) * .24 + (1. - abs(b.g * 2. - 1.) - .5) * .075) + (b.r - .5) * .03;   // ridged: valleys and spines
}
float fair(vec2 uv){                                                           // fair-weather cloud fields
  vec2 w = vec2(uTime * .00004, 0.) + uWx.xy;
  float cov = dat(uv).b + uWx.z;
  float d = nz(uv + w, 5.).g * .5 + nz(uv + w * 1.5, 21.).g * .32 + nz(uv + w * 2., 89.).g * .18;
  return smoothstep(.52, .74, cov) * smoothstep(.46, .70, d);
}
float hurricane(vec2 d, out float wall){                                       // spiral bands, dense core, clear eye
  float r = length(d) + .001, a = atan(d.y, d.x), lr = log(r);
  float th = a + lr * 2.6 - uTime * .035;
  vec2 q = vec2(th * .4775, lr * 1.9 - a * .3183);                             // noise laid along the spiral arms
  float n = texture2D(tNoiseL, q).g * .46 + texture2D(tNoiseL, q * vec2(3., 2.) + .37).b * .32 + texture2D(tNoiseL, q * vec2(9., 5.) + .11).r * .22;
  n = smoothstep(.22, .8, n);
  float core = smoothstep(210., 55., r);
  float arms = pow(.5 + .5 * cos(th * 2.), 1.4) * smoothstep(440., 140., r);
  float eye = smoothstep(11., 19., r);
  wall = smoothstep(52., 19., r) * eye;
  float dens = (core * .8 + arms * .78) * (.30 + 1.3 * n) + wall * .45;
  return clamp(dens * 1.25 - .1, 0., 1.) * eye * smoothstep(455., 380., r);
}
float smoke(vec2 d){                                                           // plumes streaming downwind of the fire
  vec2 wd = vec2(.5547, .8321), wp = vec2(-.8321, .5547);
  float al = dot(d, wd), ac = dot(d, wp);
  float m = smoothstep(-150., 0., al) * smoothstep(900., 240., al) * smoothstep(170. + al * .28, 60. + al * .12, abs(ac));
  vec2 q = vec2(ac * .0075, al * .0021 - uTime * .03);
  float n = texture2D(tNoiseL, q).r * .52 + texture2D(tNoiseL, q * vec2(2.3, 2.1) + .31).g * .3 + texture2D(tNoiseL, q * vec2(6.1, 5.3) + .7).b * .18;
  return m * smoothstep(.52, .70, n + .10 * smoothstep(300., 0., al));          // a few separate plumes with clear air between them
}
void main(){
  vec3 N = normalize(vN), F = normalize(vF), Rv = normalize(vR);
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 Vw = toCam / dist;
  vec3 Vt = vec3(dot(Vw, Rv), dot(Vw, N), dot(Vw, F));                         // view vector in (right, up, forward)

  float FO = fract(vUv.x + .5);                                                // how far round the orbit this piece of ground is
  float L = dayAt(FO, normalize(vObj));
  float dayF = smoothstep(0., .3, L);
  vec3 St = normalize(vec3(-.5, mix(.12, .45, L), .7));                        // sun: ahead and to the left, never high, so relief and glint read
  vec2 sd = normalize(St.xz);
  vec3 sunCol = mix(vec3(1., .46, .2), vec3(1., .96, .9), smoothstep(.15, .75, L));

  vec4 D = dat(vUv);
  vec4 n1 = nz(vUv, 8.), n3 = nz(vUv, 34.), n4 = nz(vUv, 144.);
  float h = hgt(vUv);
  float slope = (h - hgt(vUv + uvo(sd * 2.4))) / 2.4;                          // how much the ground leans toward the sun
  float land = smoothstep(-.004, .004, h);
  float water = 1. - land;

  // what the ground is made of: dark forest, drier lowland, rock, a little snow on the spines
  float e = clamp(h * 1.8, 0., 1.);
  float moist = clamp(D.g * 1.3 - .1 + (n1.b - .5) * .4, 0., 1.);
  vec3 low = mix(vec3(.30, .27, .17), vec3(.035, .095, .05), moist);
  vec3 mid = mix(vec3(.27, .24, .17), vec3(.07, .12, .07), moist * .8);
  vec3 landC = mix(low, mid, smoothstep(.15, .5, e));
  landC = mix(landC, vec3(.24, .23, .22), smoothstep(.55, .85, e));
  landC = mix(landC, vec3(.80, .83, .86), smoothstep(.86, .97, e + (n3.a - .5) * .2));
  landC *= .78 + .44 * n4.r;
  float FOw = FO + (n1.g - .5) * .02;
  float sand = smoothstep(.24, .08, moist) * (1. - smoothstep(.5, .8, e)) * smoothstep(.212, .232, FOw) * (1. - smoothstep(.296, .316, FOw));   // the desert belt: pale dunes with long ripples
  landC = mix(landC, vec3(.47, .36, .22) * (.8 + .4 * nz(vUv + vec2(0., n1.r * .004), 55.).r) * (.9 + .25 * n4.g), sand);
  landC = mix(vec3(.42, .39, .30), landC, smoothstep(0., .025, h));
  float dp = smoothstep(0., -.25, h);
  vec3 seaC = mix(vec3(.03, .22, .23), vec3(.008, .058, .078), dp) * (.82 + .36 * n1.g);
  vec3 alb = mix(seaC, landC, land);
  // the ice cap: snow on the land, pack ice on the sea, broken by dark leads towards its edge
  float Fw = FO + (n1.r - .5) * .022 + (n3.g - .5) * .006;
  float cold = smoothstep(.445, .468, Fw) * (1. - smoothstep(.538, .562, Fw));
  float leads = smoothstep(.46, .5, abs(n3.b - .5) * 2. + .5 * abs(n1.a - .5)) * (1. - land);
  float ice = cold * (1. - leads * smoothstep(1., .55, cold) * .9) * (1. - .75 * leads * (1. - land) * .3);
  alb = mix(alb, vec3(.60, .68, .75) * (.78 + .34 * n4.r) * (.84 + .3 * n3.a) * (.9 + .2 * n1.b), ice);
  land = max(land, ice);                                                        // ice behaves like ground: no glitter, no waves
  water = 1. - land;

  // the wildfire: a burn scar with glowing fronts round its edge
  vec2 dF = rel(vUv, uFire) * (1.5 / uGrow), dH = rel(vUv, uHur) * 1.8;   // the same shapes, drawn smaller: a hurricane is about a twentieth of the way round
  float rF = length(dF), scar = 0., front = 0.;
  if (rF < 300.) {
    float mf = smoothstep(290., 30., rF);
    float bb = n1.r * .5 + n3.b * .5 + (mf - .5) * .6;
    scar = smoothstep(.585, .605, bb) * land;
    front = (1. - smoothstep(0., .011, abs(bb - .595))) * land * (.7 + 1.2 * n4.a) * smoothstep(300., 180., rF) * (.8 + .2 * sin(uTime * 9. + n3.r * 40.))
          * smoothstep(.38, .58, nz(vUv, 21.).a);                               // only stretches of each edge are burning
    alb = mix(alb, vec3(.028, .024, .022), scar * .88);
  }
  // the volcano: a dark cone, a glowing crater, lava running down one flank
  vec2 dV = rel(vUv, uVol) * 1.4; float rV = length(dV), lava = 0., er = uErupt.x;
  if (rV < 150.) {
    alb = mix(alb, vec3(.05, .045, .042) * (.7 + .6 * n4.r), smoothstep(150., 20., rV) * .85 * land);
    float ang = atan(dV.y, dV.x);
    float flow = smoothstep(.6, .7, texture2D(tNoiseL, vec2(ang * .8 + sin(rV * .07) * .035, rV * .0008 + .37)).r) * smoothstep(125., 10., rV) * (.5 + .7 * n3.g) * smoothstep(-.3, .5, dot(dV / max(rV, 1.), vec2(.6, .8)));
    lava = (smoothstep(11., 4., rV) * 1.2 * (.3 + .7 * min(er, 1.6)) + flow * min(er, 1.6)) * (.75 + .25 * sin(uTime * 6. + n3.r * 30.)) * land;
  }
  // the town below it: roofs between streets, small enough to lose
  vec2 tw = rel(vUv, uTown); float rT = length(tw);
  if (rT < 40.) {
    vec2 w = tw + (n1.rg - .5) * 5. + (n3.rg - .5) * 1.6;
    vec2 g1 = abs(fract(w / 2.3) - .5), g2 = abs(fract(w / 11.5 + .25) - .5);
    float edge = smoothstep(34., 18., rT + (n3.b - .5) * 14.), dens = smoothstep(.34, .58, n1.b * .45 + n3.g * .3 + smoothstep(30., 0., rT) * .6);   // a ragged edge: towns are not round
    float road = smoothstep(.43, .5, max(g2.x, g2.y)), roof = (1. - smoothstep(.30, .42, max(g1.x, g1.y))) * (1. - road);
    alb = mix(alb, vec3(.17, .17, .17), road * dens * edge * .7 * land);
    alb = mix(alb, vec3(.66, .62, .56) * (.7 + .6 * n4.r), roof * dens * edge * .9 * land);
  }
  // the main flow of an eruption: one tongue from the vent towards the town, as long as uErupt.y says, crusted over except down its middle and at its front
  if (uErupt.y > .002) {
    vec2 av = rel(vUv, uVol), ab = uTown - uVol; float Lf = length(ab); vec2 dr = ab / Lf;
    float al = dot(av, dr), ac = dot(av, vec2(-dr.y, dr.x)), run = (Lf + 18.) * uErupt.y;
    if (al > -8. && al < run + 24. && abs(ac) < 70.) {
      float uu = clamp(al / max(run, 1.), 0., 1.), wob = (n1.r - .5) * 30. * smoothstep(0., 90., al) + (n3.g - .5) * 7.;
      float wd = mix(6., 10., uu) + 12. * smoothstep(.7, 1., uu);                                   // a narrow channel that fans out at the front
      float body = smoothstep(wd, wd * .55, abs(ac + wob)) * smoothstep(-8., 8., al) * smoothstep(run + (n3.b - .5) * 16., run - 9., al) * land;
      alb = mix(alb, vec3(.05, .043, .04) * (.7 + .6 * n4.r), body * .94);
      float crust = smoothstep(.3, .7, n4.g * .6 + n3.r * .4), open = smoothstep(wd * .45, 0., abs(ac + wob)) * .9 + smoothstep(.82, 1., uu) * 1.1;
      lava += body * (.18 + open) * (1. - .75 * crust) * (.75 + .25 * sin(uTime * 5. + n3.r * 30.));
    }
  }
  // the port city: a street grid that only shows once the sun is down
  vec2 dYw = rel(vUv, uCity), dY = dYw * 1.9; float rY = length(dY), town = 0.;
  if (rY < 340.) {
    vec2 w = dYw + (n1.rg - .5) * 9.;                                            // streets are not quite straight
    vec2 g1 = abs(fract(w / 3.6) - .5), g2 = abs(fract(w / 29. + .25) - .5);
    float st = smoothstep(.40, .5, max(g1.x, g1.y)) * .30 + smoothstep(.468, .5, max(g2.x, g2.y)) * .9 + smoothstep(.6, .9, n4.a) * .55;
    float dens = smoothstep(.30, .62, n1.b * .55 + n3.g * .25 + smoothstep(250., 0., rY) * .55);   // districts, with dark gaps between them
    town = smoothstep(330., 60., rY) * st * dens * (.55 + .9 * n4.r);
  }

  // cloud, storm and smoke, a few km up: looked up along the view ray for parallax, along the sun ray for shadows
  const float HC = 7.0;
  vec2 oV = Vt.xz / max(Vt.y, .25) * HC, oS = St.xz / max(St.y, .35) * HC;
  float cd = fair(vUv + uvo(oV)), csh = fair(vUv + uvo(oS));
  float wall = 0., wallS = 0., storm = 0.;
  if (length(dH) < 480.) {
    storm = hurricane(dH + oV * 1.5, wall); float hs = hurricane(dH + oS * 1.5, wallS);
    cd = max(cd, storm); csh = max(csh, hs);
  }
  float sm = 0., smS = 0.;
  if (rF < 1050.) { sm = smoke(dF + oV * .7); smS = smoke(dF + oS * .7); }
  if (rV < 1150.) { float pl = min(1.5, .3 + .7 * er); sm = max(sm, min(1., smoke(dV * .8 + oV * .7) * pl)); smS = max(smS, min(1., smoke(dV * .8 + oS * .7) * pl)); }   // the ash plume, thin while the mountain sleeps

  // light
  float diff = clamp(St.y * 1.5 + .2 + slope * land * 30., 0., 1.4);
  float shadow = 1. - .74 * smoothstep(.05, .6, max(csh, smS * .85));
  vec3 amb = mix(vec3(.16, .22, .30), vec3(.13, .20, .26), L);                 // moonlight on the night side, skylight by day
  vec3 col = alb * (sunCol * diff * dayF * shadow * 1.1 + amb);

  // ocean: sun glitter off small waves, and the sky mirrored at grazing angles
  vec2 wv = (texture2D(tWave, vec2(vUv.x * 3. * 80. + uTime * .02, (.5 - vUv.y) * 40.)).rg - .5)
          + (texture2D(tWave, vec2(vUv.x * 3. * 330. - uTime * .05, (.5 - vUv.y) * 165. + uTime * .03)).rg - .5) * .7;
  vec3 Nw = normalize(vec3(wv.x * .2, 1., wv.y * .2));
  float nh = max(dot(Nw, normalize(St + Vt)), 0.);
  float spec = pow(nh, 220.) * 2.2 + pow(nh, 36.) * .10;
  float fres = .02 + .98 * pow(1. - max(Vt.y, 0.), 5.);
  vec3 sky = mix(vec3(.03, .05, .08), vec3(.36, .62, .74), L);
  col += water * (sunCol * spec * dayF * shadow + sky * fres * .5);

  // towns at night, and the fire itself
  float spark = smoothstep(.5, .78, n4.a) * 1.9 + smoothstep(.55, .7, n3.a) * .5;
  vec3 lights = vec3(1., .72, .40) * (D.a * (.3 + spark) * 3. + .2 * smoothstep(.82, .93, n4.a) * smoothstep(.5, .75, n1.g) + town * 1.5) * land * (1. - dayF) * (1. - scar) * (1. - ice);
  col += lights * (1. - .85 * smoothstep(.1, .6, cd));
  vec3 fireC = vec3(1., .36, .06) * front * (3.4 + 1.0 * (1. - dayF)) + vec3(1., .30, .04) * scar * smoothstep(.90, .98, n4.b) * .7 + vec3(1., .30, .04) * lava * 2.1;
  col += fireC;

  // smoke: grey-brown, lit from the sun side and from the fire underneath
  float sAlpha = smoothstep(0., .5, sm) * .95;
  vec3 smokeC = vec3(.25, .24, .235) * (.55 + .9 * n3.g) * (sunCol * clamp(.5 + (sm - smS) * 1.3, .2, 1.05) * dayF + amb * 1.3)
              + vec3(.55, .18, .03) * max(smoothstep(330., 40., rF), smoothstep(260., 30., rV)) * (.25 + .5 * (1. - dayF));
  col = mix(col, smokeC, sAlpha);
  col += fireC * sAlpha * .5;                                                 // fronts still glow through thin smoke

  // the cloud deck: thicker is brighter, the side away from the sun is darker, tops are lumpy
  float thick = smoothstep(.1, .95, cd);
  float ctex = nz(vUv + uvo(oV), 89.).g * .6 + nz(vUv + uvo(oV), 377.).b * .4;
  float cshade = min(clamp(.60 + (cd - csh) * 1.3, .24, 1.1) * mix(.46, 1.0, thick) * (.68 + .58 * ctex), 1.08);
  vec3 cloudC = vec3(.74, .78, .80) * cshade * (sunCol * dayF + amb * 1.4) + vec3(.9) * wall * .12 * dayF + lights * .2;
  vec2 fd = rel(vUv, uFlash.xy);
  cloudC += vec3(.75, .85, 1.) * uFlash.z * exp(-dot(fd, fd) / 900.) * 2.2 * step(.05, storm);
  col = mix(col, cloudC, smoothstep(.03, .42, cd) * .97);

  // inside the swath you see what the radar sees: backscatter with speckle. No night, no cloud, no smoke.
  float du = fract(vUv.x - uSw.x + .5) - .5, dv = vUv.y - uSw.y;
  float m = (1. - smoothstep(uSw.z * .93, uSw.z, abs(du))) * (1. - smoothstep(uSw.w * .88, uSw.w, abs(dv))) * uSwOn;
  if (m > .002) {
    float spk = n4.r * n4.b * 3.6 + .12;
    float rough = .5 + (n3.b - .5) * 1.3;
    float bs = mix(.06 + .05 * rough + storm * .12, .34 + .3 * rough + slope * 9., land) * (1. - scar * .75) * (1. - sand * .55) + ice * .35;   // dry sand is dark to radar, ice is bright
    bs += (D.a * (1.1 + spark) + town * .9 + lava * .35) * land;
    col = mix(col, min(vec3(1., .95, .86) * clamp(bs, 0., 1.6) * spk, vec3(.86)), min(m, 1.) * .9);
  }

  // an interferogram: the phase difference between this pass and the one an orbit ago, one turn of the colours per ring. Cloud and night do not stop it.
  if (uFr.w > .003) {
    vec2 fq = rel(vUv, uFr.xy) / uFr.z; float fbox = max(abs(fq.x) / .66, abs(fq.y)) / uFrP.w;   // a scene: longer along the track than across it, like the image it comes from
    float fm = (1. - smoothstep(.9, 1., fbox)) * uFr.w;
    if (fm > .003) {
      vec2 fe = fq - vec2(.1, -.06);
      float ph = .5 + uFrP.x * exp(-dot(fe, fe) * 7.) + uFrP.y * 5. * (fq.x + .2 * fq.y) + (n1.g - .5) * .3;   // still ground is one calm colour
      float lost = max(uFrP.z, 1. - land);                      // water never holds still between two passes, and neither does a pass flown off the line
      float pix = fract(sin(dot(floor(vUv * vec2(9400., 1570.)), vec2(12.9898, 78.233))) * 43758.5453);
      float keep = step(lost * .92, pix);
      ph = mix(pix * 7.3, ph + (n4.g - .5) * (.08 + lost * .6), keep);
      vec3 fc = .5 + .5 * cos(6.2832 * (ph + vec3(0., .333, .667)));
      fc = mix(mix(vec3(dot(fc, vec3(.33))), fc, .35) * .42, fc * (.62 + .5 * n4.r * n4.b * 3.2), keep);   // what no longer lines up is grey noise; the rest rides on the radar picture underneath
      col = mix(col, fc, fm * .8 * (1. - .35 * uFrP.z));
      col += vec3(.55, .95, 1.) * smoothstep(.9, .96, fbox) * (1. - smoothstep(.96, 1., fbox)) * uFr.w * .7;   // and the frame of the scene
    }
  }

  // the two edges of the mapped band run out into the rest of the planet
  { float edge = smoothstep(.40, .492, abs(vUv.y - .5)); if (edge > .001) col = mix(col, capCol(normalize(vObj)), edge); }
  // air between you and the ground
  float fog = 1. - exp(-pow(.21 / max(Vt.y, .02), 1.7));                         // by how slanted the view is, so it holds at any height
  vec3 haze = mix(vec3(.025, .05, .08), vec3(.30, .62, .74), L) + vec3(.5, .2, .05) * 1.1 * L * (1. - L);
  col = mix(col, haze, fog * .92);
  col *= 1. - .5 * uDim;
  gl_FragColor = vec4(col, 1.);
}`;

/* The limb: for every view ray, how low it passes over the planet decides how much air it crosses. */
S.atmoVert = `
varying vec3 vWorld;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
S.atmoFrag = COMMON + `
uniform vec3 uCenter; uniform vec3 uSun; uniform float uF;
varying vec3 vWorld;
void main(){
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  vec3 oc = uCenter - ro;
  float tca = dot(oc, rd);
  float hh = sqrt(max(dot(oc, oc) - tca * tca, 0.)) - 1500.;
  vec3 pt = ro + rd * max(tca, 0.) - uCenter;                                  // where the ray passes closest to the planet
  float L = mix(dayL(fract(uF + atan(-pt.z, pt.y) * .1591549)), smoothstep(-.16, .36, dot(normalize(pt), uFarW.xyz)), uFarW.w);
  float dayF = smoothstep(0., .3, L);
  float hp = max(hh, 0.);
  float thin = exp(-hp / 3.0), mid = exp(-hp / 10.), wide = exp(-hp / 30.);
  vec3 scat = mix(vec3(1., .40, .12), vec3(.20, .66, .82), smoothstep(.05, .7, L));
  vec3 col = scat * (thin * .95 + mid * .5 + wide * .12) * (.09 + .91 * dayF) + vec3(.9, 1., 1.) * thin * .3 * dayF;
  col *= 1. + 2.4 * pow(max(dot(rd, uSun), 0.), 10.) * dayF;
  float ag = exp(-pow((hh - 9.) / 2.6, 2.));                                   // airglow: the thin green line on the night side
  col += vec3(.22, .75, .40) * ag * .22 * (1. - dayF);
  col *= smoothstep(-60., 80., tca);
  gl_FragColor = vec4(col, 1.);
}`;

/* Bloom and the grade: cool teal shadows, slightly drained colour, a firm vignette. */
S.quadVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
S.brightFrag = `
uniform sampler2D tIn; uniform vec2 uPx; varying vec2 vUv;
void main(){
  vec3 c = (texture2D(tIn, vUv + uPx * vec2(-1., -1.)).rgb + texture2D(tIn, vUv + uPx * vec2(1., -1.)).rgb
          + texture2D(tIn, vUv + uPx * vec2(-1., 1.)).rgb + texture2D(tIn, vUv + uPx * vec2(1., 1.)).rgb) * .25;
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(.84, 1., l), 1.);
}`;
S.blurFrag = `
uniform sampler2D tIn; uniform vec2 uDir; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tIn, vUv).rgb * .227;
  c += (texture2D(tIn, vUv + uDir * 1.385).rgb + texture2D(tIn, vUv - uDir * 1.385).rgb) * .316;
  c += (texture2D(tIn, vUv + uDir * 3.231).rgb + texture2D(tIn, vUv - uDir * 3.231).rgb) * .070;
  gl_FragColor = vec4(c, 1.);
}`;
S.compFrag = `
uniform sampler2D tScene; uniform sampler2D tB1; uniform sampler2D tB2;
uniform float uTime; uniform float uBurn; uniform float uBloom; uniform float uFocus;
varying vec2 vUv;
void main(){
  vec2 q = vUv - .5;
  vec3 c = texture2D(tScene, vUv).rgb;
  if (uFocus > .01) {                                                          // focus time: colours pull apart towards the frame edge, like a lens under strain
    vec2 ab = q * dot(q, q) * .035 * uFocus;
    c.r = texture2D(tScene, vUv + ab).r; c.b = texture2D(tScene, vUv - ab).b;
  }
  if (uBurn > .01) {                                                           // a little radial smear when the thruster is lit
    c = (c + texture2D(tScene, vUv - q * .014 * uBurn).rgb + texture2D(tScene, vUv - q * .028 * uBurn).rgb) / 3.;
  }
  c += (texture2D(tB1, vUv).rgb * .7 + texture2D(tB2, vUv).rgb * .95) * uBloom;
  c = min(c / (1. + c * .16) * 1.1, vec3(1.));                                 // soft shoulder so highlights roll off
  float l = dot(c, vec3(.299, .587, .114));
  c = mix(vec3(l), c, .84);                                                    // drain a little colour
  c += vec3(-.012, .010, .018) * (1. - smoothstep(0., .5, l));                 // teal in the shadows
  if (uFocus > .01) {                                                          // focus time: colour drains from everything but the bright markers and threats, the frame edge glows
    float hi = smoothstep(.5, .9, max(c.r, max(c.g, c.b)));
    c = mix(c, mix(vec3(l) * vec3(.80, .95, 1.06), c, hi), uFocus * .72);
    c *= 1. - .13 * uFocus * (1. - hi) * smoothstep(.2, .65, length(q));          // the surroundings step back a little further
    c += vec3(.04, .30, .38) * uFocus * pow(length(q) * 1.4, 4.) * .55;
  }
  c *= vec3(.965, 1.01, 1.015);
  c = mix(c, c * c * (3. - 2. * c), .3);
  c *= 1. - dot(q, q) * 1.15;
  float g = fract(sin(dot(vUv * vec2(1280., 720.) + uTime * 61., vec2(12.9898, 78.233))) * 43758.5453);
  c += (g - .5) * .022;
  gl_FragColor = vec4(c, 1.);
}`;

/* A soft vertical fade used for the downlink beam. */
S.beamVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
S.beamFrag = `
uniform vec3 uColor; uniform float uAlpha; varying vec2 vUv;
void main(){ gl_FragColor = vec4(uColor * uAlpha * (.25 + .75 * vUv.y * vUv.y), 1.); }`;
})();
