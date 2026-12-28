// Пепельный остров: рельеф и раскраска, небо, ресурсы, враги, правила лавы и крутых склонов. Места лежат в ash-places.js, карта в ash-map.js
import { THREE, G, clamp, lerp, smooth, fbm, noise, rng, rand, pick, dist2, damp } from '../core.js';
import { defZone } from '../zone.js';
import { Terrain } from '../terrain.js';
import { Field } from '../nodes.js';
import { need } from '../assets.js';
import { needRig } from '../rig.js';
import { defSky, env } from '../sky.js';
import { S } from '../data.js';
import { mobs, spawnMob, boss, count } from '../mobs.js';
import { builds } from '../builds.js';
import { spark } from '../fx.js';
import { pet } from '../pet.js';
import { sfx } from '../audio.js';
import { SIZE, HALF, V, RING, POOL, FORT, ALTAR, CAMP, GEY, GLASS, NEST, ROADS } from './ash-map.js';
import { lavaD, lavaL, maskTex, ashGround, makeLava, makeSmoke, makeGlow, setCalm } from './ash-lava.js';
import { flame, flames, updateFire, clearFire, warmFire } from './ash-fire.js';
import { buildPlaces, placesInteract, updatePlaces, enterPlaces } from './ash-places.js';
import { dragonTick, flyby, endFly, warmDragon } from '../bosses/wyvern.js';
import './ash-mobs.js';

const PN = SIZE + 1, PD = new Float32Array(PN * PN).fill(9), PH = new Float32Array(PN * PN), pathD = (x, z) => { const u = clamp(x + HALF, 0, PN - 1.001), v = clamp(z + HALF, 0, PN - 1.001), i = u | 0, j = v | 0, fx = u - i, fz = v - j, k = j * PN + i; return (PD[k] * (1 - fx) + PD[k + 1] * fx) * (1 - fz) + (PD[k + PN] * (1 - fx) + PD[k + PN + 1] * fx) * fz; };
const smax = (a, b, k) => { const h = clamp(.5 + .5 * (a - b) / k); return lerp(b, a, h) + k * h * (1 - h); };
const flat = (h, x, z, o, r0, r1, wob = 4) => lerp(h, o.h, smooth(r1, r0, dist2(x, z, o.x, o.z) + (noise(x * .16 + 80, z * .16 + 80) - .5) * wob));

// Земля без троп и лавы: пологий остров, конус с зубчатой кромкой, площадки
function land(x, z) {
  const d = Math.hypot(x, z) / HALF + (fbm(x * .017 + 9, z * .017 + 90, 3) - .5) * .36; let h = -5.5 + smooth(.94, .7, d) * 8.3 + smooth(.82, .5, d) * (fbm(x * .028 + 3, z * .028 + 7, 4) * 5.4 - 1.6);
  const dx = x - V.x, dz = z - V.z, r = Math.hypot(dx, dz) || 1, c = dx / r, s = dz / r;
  if (r < 96) {
    const back = smooth(.3, -.6, s), q = r * (1 + .1 * smooth(.2, 1, -s)) + (fbm(x * .045 + 20, z * .045 + 3, 3) - .5) * 11 * smooth(28, 46, r), top = 26 + back * 9 + (noise(c * 2.7 + 9, s * 2.7 + 9) - .5) * 9, f = clamp((q - 34) / 44);
    const co = r < 34 ? lerp(14.1, top, smooth(22, 35, r) ** .9) : 2 + (top - 2) * (1 - f) ** 2.4 - Math.max(0, q - 76) * .55 + (Math.abs(noise(c * 9 + 30, s * 9 + 30 + r * .02) - .5) * -5 + 1.2) * smooth(34, 42, r) * smooth(72, 54, r); h = r < 34 ? co : smax(h, co, 1.6);
  }
  h = flat(h, x, z, NEST, 5, 8.5, 1); h = flat(h, x, z, FORT, 17, 26); h = flat(h, x, z, ALTAR, 8.5, 21, 6); h = flat(h, x, z, CAMP, 9, 17); h = flat(h, x, z, GEY, 14, 23); return flat(h, x, z, GLASS, 12, 22);
}
function rawH(x, z) {
  let h = land(x, z); const k = Math.round(z + HALF) * PN + Math.round(x + HALF), pd = pathD(x, z); if (pd < 6) h = lerp(h, PH[k], smooth(5.4, 1.9, pd));
  const d = lavaD(x, z); if (d < 8.5) { const L = lavaL(x, z), q = d > 0 ? clamp(h, L + .45 - Math.max(0, d - 2.4) * .5, L + .5 + d * (.85 + d * .06)) : L + .45 - smooth(0, -1.5, d) * 1.1; h = lerp(q, h, smooth(5.5, 8.5, d)); }
  const r = dist2(x, z, V.x, V.z); if (r < 16.6) h = lerp(h, V.h + (noise(x * .4, z * .4) - .5) * .16, smooth(16.6, 15.6, r)); return h;
}
const C = h => { const c = new THREE.Color(h).convertLinearToSRGB(); return [c.r * 255, c.g * 255, c.b * 255]; }, mix = (a, b, t) => { if (t > 0) { a[0] += (b[0] - a[0]) * t; a[1] += (b[1] - a[1]) * t; a[2] += (b[2] - a[2]) * t; } };
const c = { bed: C('#5a6a78'), wet: C('#34333f'), sand: C('#514c59'), ash: C('#8b8486'), ash2: C('#bdb4b2'), soil: C('#6f5d5a'), bas: C('#655f6a'), bas2: C('#47434f'), red: C('#7d5450'), path: C('#a39791'), sul: C('#c9b45e'), glass: C('#453d5c'), burnt: C('#38323b'), floor: C('#736c74') };
function paint(o, x, z, h, sl) {
  const col = o.c, w = noise(x * .45 + 70, z * .45 + 70) - .5, w2 = fbm(x * .06 + 5, z * .06 + 5, 3), ld = lavaD(x, z), r = dist2(x, z, V.x, V.z), pd = pathD(x, z); col[0] = c.bed[0]; col[1] = c.bed[1]; col[2] = c.bed[2]; if (h < -3) return;
  mix(col, c.wet, smooth(-2, -.3, h)); const sand = smooth(.05, .5, h + w * .3); mix(col, c.sand, sand); o.sand = sand; const land = smooth(1.5, 2.3, h + w * 1.2 + (w2 - .5) * 2);
  if (land) {
    const g = [...c.ash]; mix(g, c.soil, smooth(.5, .66, w2 + w * .12) * .8); mix(g, c.ash2, smooth(.47, .3, w2 + w * .1) * .85); mix(g, c.burnt, burnt(x, z) * .45); mix(g, c.sul, smooth(17, 6, dist2(x, z, GEY.x, GEY.z)) * smooth(.45, .7, noise(x * .3 + 3, z * .3 + 9)) * .75); mix(g, c.glass, smooth(17, 9, dist2(x, z, GLASS.x, GLASS.z) + w * 6) * .85);
    const vol = smooth(68, 46, r + w * 6), st = noise(h * .9 + w2 * 5, r * .05); mix(g, st > .5 ? c.bas : c.red, vol * (.55 + Math.abs(st - .5))); mix(col, g, land); o.sand *= 1 - land;
    const rk = Math.max(smooth(.55, .85, sl + w * .25), 0); mix(col, w > .04 ? c.bas : c.bas2, rk * .9); o.rock = rk;
  }
  if (r < 17) { mix(col, c.floor, smooth(17, 15.5, r)); mix(col, c.burnt, smooth(.42, .7, fbm(x * .14 + 40, z * .14, 3) + smooth(9, 16, r) * .18) * .7); mix(col, c.ash2, smooth(5.5, 3, r + w * 3) * .4); }
  mix(col, c.burnt, smooth(3.6, .3, ld + w * 1.6) * .8); const p = smooth(2, 1.1, pd + w * 1.7) * smooth(.4, 1.6, ld) * .92; mix(col, c.path, p); o.dirt = Math.max(o.dirt, p); o.rock *= 1 - p; const v = 1 + w * .12; col[0] *= v; col[1] *= v; col[2] *= v;
}
// Обугленный лес: густо на западе вокруг форта и у пристани, редко на востоке
const burnt = (x, z) => smooth(.47, .57, fbm(x * .03 + 210, z * .03 + 12, 3) + (x < -8 ? .05 : -.05)) * smooth(60, 72, dist2(x, z, V.x, V.z));
// Маски земли: светящиеся и сухие трещины
function cracks(o, x, z, ld) {
  const r = dist2(x, z, V.x, V.z), n = noise(x * .13 + 60, z * .13 + 20), pd = pathD(x, z), near = smooth(6, .5, ld) * smooth(.35, .75, n + .12), cone = smooth(56, 40, r) * smooth(24, 34, r) * smooth(.62, .8, noise(x * .09 + 3, z * .09 + 77));
  o[0] = Math.max(near * .85, cone * .8, r < 16.5 ? smooth(10.5, 16, r) * .55 : 0, smooth(16, 7, dist2(x, z, GEY.x, GEY.z)) * smooth(.6, .75, n) * .5, smooth(12, 4, dist2(x, z, GLASS.x, GLASS.z)) * smooth(.5, .7, n) * .6, smooth(.74, .86, n) * .7) * smooth(1, 2.6, pd + (r < 18 ? 5 : 0)); o[1] = Math.max(r < 17 ? 1 : 0, smooth(.27, .5, fbm(x * .05 + 11, z * .05 + 50, 2)) * .95, smooth(5, 1, ld)) * smooth(1.2, 2.4, pd + (r < 18 ? 5 : 0)); o[2] = 0;
}

// ---------- палитра: багровое марево днём, угли в темноте ночью. calm: небо после победы
const DAY = [
  [0, '#5a4a70', '#dc8a6a', '#ffbe90', 2.3, '#c8bcdc', '#80605a', 1.6, '#ffa870'], [.1, '#7c6684', '#dea88e', '#ffe0be', 3.1, '#d8d2ea', '#8a6e68', 1.75, '#ffd0a0'], [.5, '#735878', '#d88f74', '#ffcfa2', 2.9, '#d2c8e2', '#8a665c', 1.7, '#ffb880'],
  [.62, '#30203f', '#a04a42', '#ff9468', 1.5, '#a894c4', '#74403c', 1.45, '#ff7c48'], [.7, '#1a142e', '#542a3a', '#c8a8d8', 1.1, '#8c86c4', '#643238', 1.35, '#b04434'], [.93, '#1a142e', '#542a3a', '#c8a8d8', 1.1, '#8c86c4', '#643238', 1.35, '#b04434'], [1, '#5a4a70', '#dc8a6a', '#ffbe90', 2.3, '#c8bcdc', '#80605a', 1.6, '#ffa870'],
], CALM = [
  [0, '#6a86c0', '#ffd0a8', '#ffc088', 2.2, '#d6d8f0', '#94806c', 1.5, '#ffd0a0'], [.1, '#5a9ad8', '#e6e6e2', '#ffeac8', 3.1, '#e2ecf6', '#a08e78', 1.6, '#fff2d8'], [.5, '#5a8ccc', '#f6d8b4', '#ffdca4', 2.9, '#e0e2f0', '#a08870', 1.55, '#ffe4b0'],
  [.62, '#3a4080', '#e88a68', '#ffa070', 1.5, '#b8aed8', '#7a6070', 1.35, '#ffb070'], [.7, '#141c44', '#3e4470', '#a8bcff', 1.1, '#8c98d8', '#4a4664', 1.25, '#5a5a8a'], [.93, '#141c44', '#3e4470', '#a8bcff', 1.1, '#8c98d8', '#4a4664', 1.25, '#5a5a8a'], [1, '#6a86c0', '#ffd0a8', '#ffc088', 2.2, '#d6d8f0', '#94806c', 1.5, '#ffd0a0'],
];
const col = R => R.map(r => r.map(v => typeof v === 'string' ? new THREE.Color(v) : v)), SK = [col(DAY), col(CALM)]; let calm = 0;
const setSky = k => defSky('ash', SK[0].map((r, i) => r.map((v, j) => v.isColor ? v.clone().lerp(SK[1][i][j], k) : lerp(v, SK[1][i][j], k)))); setSky(0);

// ---------- мосты и камни: heightAt зовут тысячи раз за кадр, поэтому сначала дешёвая проверка по клетке 4×4 м
const SPN = SIZE / 4 + 1 | 0, SP = []; const deck = o => { const R = o.r ?? Math.hypot(o.hx, o.hz); for (let j = Math.floor((o.z - R + HALF) / 4); j <= (o.z + R + HALF) / 4; j++) for (let i = Math.floor((o.x - R + HALF) / 4); i <= (o.x + R + HALF) / 4; i++) (SP[j * SPN + i] ??= []).push(o); return o; };
const deckH = (o, x, z, h) => { const dx = x - o.x, dz = z - o.z; if (o.r) return dx * dx + dz * dz < o.r * o.r && o.y > h ? o.y : h; const c = Math.cos(o.a), s = Math.sin(o.a), lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) > o.hx || Math.abs(lz) > o.hz) return h; const y = o.y + (o.k || 0) * (1 - (lz / o.hz) ** 2); return y > h ? y : h; };

let T, F, smoke, glow, spawnT = 1, burnT = 0, hotT = 0, lavaS = 0; const clear = [];
// Постоянные стражи: появляются, когда герой рядом, и не возвращаются, пока он на острове
const POSTS = [
  { k: 'fortlord', x: FORT.x, z: FORT.z - 3.4, r: 9, rot: 0, flag: 'ashfort' }, { k: 'ashwar', x: FORT.x - 3.6, z: FORT.z + 5.4, r: 8, rot: 0 }, { k: 'ashrogue', x: FORT.x + 4.2, z: FORT.z + 3.6, r: 7, rot: .4 },
  { k: 'ashling', x: CAMP.x + 1.5, z: CAMP.z - 4.6, r: 6.5, rise: 1 }, { k: 'ashling', x: CAMP.x + 5, z: CAMP.z + 1.4, r: 6.5, rise: 1 }, { k: 'ashwar', x: -40.4, z: 60.6, r: 9, rot: 1.4 }, { k: 'magma', x: 36, z: 58.6, r: 10 }, { k: 'magma', x: 59, z: 28, r: 9 }, { k: 'magma', x: 69.5, z: 33, r: 9 }, { k: 'cinder', x: 74, z: 14, r: 13 },
  { k: 'cinder', x: ALTAR.x + 3.4, z: ALTAR.z - 5, r: 12 }, { k: 'cinder', x: ALTAR.x - 4.4, z: ALTAR.z - 4, r: 12 }, { k: 'cinder', x: GLASS.x - 4, z: GLASS.z - 4, r: 12, elite: 1 }, { k: 'ashrogue', x: GLASS.x + 4, z: GLASS.z + 2, r: 9 }, { k: 'ashrogue', x: GLASS.x - 5, z: GLASS.z + 5, r: 9 }, { k: 'ashwar', x: -29, z: 92, r: 8 }, { k: 'ashling', x: -20, z: 90, r: 8, rise: 1 },
  { k: 'ashwar', x: 37.6, z: -24, r: 10, elite: 1, rot: .2 }, { k: 'cinder', x: 24, z: 1.6, r: 12 }, { k: 'firebat', x: 36, z: -14, r: 12 }, { k: 'firebat', x: 41, z: 12, r: 12 },
];

export const ash = defZone({
  id: 'ash', name: 'Пепельный остров', sub: 'Гнездо дракона', outdoor: true, sky: 'ash', far: 230, water: ['#7a8a90', '#3a5664', '#1c303e'], grass: 0, look: { bloom: .7, thr: .92, vig: .3, sat: 1.04, rays: .5, tint: '#fff6ee' },
  get cam() { return { pitch: innerWidth < innerHeight ? .4 : .34, dist: 10.5 }; },
  spawns: { start: [2, 100, Math.PI], boat: [2, 100, Math.PI] }, places: { dragon: [V.x, V.z], exit: [2, 100], boat: [2, 100] },
  heightAt(x, z) { const h = T.heightAt(x, z), L = SP[(z + HALF >> 2) * SPN + (x + HALF >> 2)]; if (!L) return h; let y = h; for (const o of L) y = deckH(o, x, z, y); return y; },
  async build(progress) {
    await Promise.all([need('town', 'dungeon', 'grave', 'items'), needRig('minion', 'skelrogue', 'skelwar', 'bonegolem', 'bat', 'wyvern')]); progress(.15); const wait = () => new Promise(r => setTimeout(r));
    for (const R of ROADS) { for (const q of R) q[2] ??= Math.max(1.2, land(q[0], q[1])); for (let i = 0; i < R.length - 1; i++) { const [ax, az, ah] = R[i], [bx, bz, bh] = R[i + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; for (let z = Math.floor(Math.min(az, bz) - 9); z <= Math.max(az, bz) + 9; z++) for (let x = Math.floor(Math.min(ax, bx) - 9); x <= Math.max(ax, bx) + 9; x++) { if (Math.abs(x) > HALF || Math.abs(z) > HALF) continue; const t = clamp(((x - ax) * dx + (z - az) * dz) / l2), d = dist2(x, z, ax + dx * t, az + dz * t), k = (z + HALF) * PN + x + HALF; if (d < PD[k]) { PD[k] = d; PH[k] = lerp(ah, bh, t); } } } }
    T = this.terrain = new Terrain({ size: SIZE, height: rawH, paint, mask: () => 0 }); await T.build(this.group, v => progress(.15 + v * .6)); this.map = { size: SIZE, px: T.px, ts: T.ts }; maskTex(cracks); ashGround(T.mat); await wait();
    makeLava(this.group); glow = makeGlow(this.group, V.x, V.h + 15, V.z, [46, 27]); glow.material.uniforms.k.value = .3; const L = buildPlaces(this, T, deck, clear); progress(.86); await wait(); F = this.field = new Field(this); this.scatter(); F.build();
    smoke = makeSmoke(this.group, [{ x: V.x, y: V.h + 16, z: V.z - 4, sp: 22, s0: 11, s1: 34, up: 92, life: 34, a: .72, dx: 46, dz: -14, c: '#6d5a5e', g: 1, n: 26, far: 1 }, ...L]); progress(1);
  },
  // Ресурсы: лес, базальт, обсидиан на стеклянном поле и склонах, угли у лавы
  scatter() {
    const r = rng(4242), CELL = 4.6, add = (k, x, z, s) => F.add(k, x, z, s, r() * 6.28);
    for (let gz = -HALF; gz < HALF; gz += CELL) for (let gx = -HALF; gx < HALF; gx += CELL) {
      const x = gx + r() * CELL * .85, z = gz + r() * CELL * .85, h = T.heightAt(x, z), q = r(), s = .8 + r() * .45, ld = lavaD(x, z), rv = dist2(x, z, V.x, V.z), pd = pathD(x, z); if (h < .5 || T.slopeAt(x, z) > (rv < 60 ? .6 : .75) || rv < 48 && h > 15 || pd < 2.5 || ld < 1.6 || rv < 27 || clear.some(o => dist2(x, z, o[0], o[1]) < o[2] + .9) || dist2(x, z, FORT.x, FORT.z) < 15 || dist2(x, z, NEST.x, NEST.z) < 9) continue;
      const gl = dist2(x, z, GLASS.x, GLASS.z), ge = dist2(x, z, GEY.x, GEY.z);
      if (gl < 13) { if (q < .3) add('obsidian', x, z, s); else if (q < .4) add('basalt', x, z, s * .8); else if (q < .55) add('cinderdeco', x, z, s); continue; }
      if (ge < 15) { if (q < .1) add('basalt', x, z, s * .7); else if (q < .3) add('ashreed', x, z, s); else if (q < .4) add('cinderdeco', x, z, s); continue; }
      if (h < 1.7) { if (q < .08) add('basalt', x, z, s * .8); else if (q < .26) add('cinderdeco', x, z, s); else if (q < .3) add('ashreed', x, z, s); continue; }
      if (ld < 7 && q < .13) { add('emberore', x, z, s * .95); continue; } if (rv < 66) { if (q < .055) add('emberore', x, z, s); else if (q < .1) add('obsidian', x, z, s * .9); else if (q < .24) add('basalt', x, z, s * 1.1); else if (q < .4) add('cinderdeco', x, z, s); else if (q < .43) add('fireflower', x, z, s); continue; }
      const b = burnt(x, z); if (b > .35) { if (q < .4 * b) add(r() < .62 ? 'char' : 'charb', x, z, s * 1.05); else if (q < .47) add('ashreed', x, z, s); else if (q < .53) add('fireflower', x, z, s); else if (q < .57) add('basalt', x, z, s * .7); else if (q < .72) add('cinderdeco', x, z, s); }
      else { if (q < .035) add(r() < .5 ? 'char' : 'charb', x, z, s); else if (q < .075) add('basalt', x, z, s); else if (q < .09) add('obsidian', x, z, s * .8); else if (q < .15) add('ashreed', x, z, s); else if (q < .19) add('fireflower', x, z, s); else if (q < .4) add('cinderdeco', x, z, s); }
    }
    // у дороги к кратеру и алтарю руда стоит через каждые два десятка метров: за проход хватает на клинок и доспех
    let run = 8, odd = 0; for (const R of [ROADS[0], ROADS[4], ROADS[3]]) for (let i = 1; i < R.length; i++) { const [x0, z0] = R[i - 1], [x1, z1] = R[i], L = Math.hypot(x1 - x0, z1 - z0); for (let q = 0; q < L; q++) if (++run > 21) for (let k = 0; k < 10; k++) { const a = r() * 6.28, e = 4 + r() * 4, x = lerp(x0, x1, q / L) + Math.cos(a) * e, z = lerp(z0, z1, q / L) + Math.sin(a) * e; let ok = T.heightAt(x, z) > .8 && T.slopeAt(x, z) < .6 && pathD(x, z) > 2.8 && lavaD(x, z) > 2 && dist2(x, z, V.x, V.z) > 26 && !clear.some(o => dist2(x, z, o[0], o[1]) < o[2] + 1.2); if (ok) F.near(x, z, 2.6, n => { if (dist2(n.x, n.z, x, z) < 2.6) ok = false; }); if (ok) { add(odd++ % 2 ? 'obsidian' : 'emberore', x, z, .9 + r() * .2); run = 0; break; } } }
  },
  interact(p) { const q = placesInteract(p); if (q) return q; const [x, z] = this.places.exit; if (dist2(p.x, p.z, x, z) < 3 && !boss()) return { t: 'Вернуться на остров маяка', f: () => G.travel('isle', 'boat') }; },
  marks: () => [{ x: FORT.x, z: FORT.z, c: S.flags.ashfort ? '#9a8a86' : '#ffb04a', r: 5 }, { x: ALTAR.x, z: ALTAR.z, c: '#ffe45a', r: 5 }, { x: V.x, z: V.z, c: S.flags.dragon ? '#9be8ff' : '#ff4a2a', r: 6 }],
  canBuild: (x, z) => lavaD(x, z) > 2.4 && dist2(x, z, V.x, V.z) > 34 && dist2(x, z, FORT.x, FORT.z) > 18 && dist2(x, z, ALTAR.x, ALTAR.z) > 7 && dist2(x, z, GEY.x, GEY.z) > 13 && T.slopeAt(x, z) < .9,
  dust: p => lavaD(p.x, p.z) < 2 ? '#ff8a3a' : '#b0a4a0',
  enter(at) {
    S.flags.ash = 1; calm = S.flags.dragon ? 1 : 0; setSky(calm); setCalm(calm); enterPlaces(calm); spawnT = 2; burnT = hotT = 0; for (const g of POSTS) g.m = g.dead = null;
    if (at === 'boat' && !S.flags.ashSeen) { S.flags.ashSeen = 1; G.cine({ x: V.x, z: V.z + 6, y: 23, dist: innerWidth < innerHeight ? 118 : 104, pitch: .09, yaw: .04, t: 4.3 }); flyby(this.group); } warmUp(this.group);
  },
  leave() { coolDown(); clearFire(); endFly(); if (G.cam.pitch < .5) G.cam.pitch = .52; G.cam.dist = 10; },
  update(dt, time) {
    coolDown(true); const p = G.player, u = smoke.userData.u, inV = dist2(p.x, p.z, V.x, V.z) < 27; u.uL.value.copy(env.skyLight).multiplyScalar(.55 + env.light * .4).lerp(env.sunColor, .3); u.uK.value = damp(u.uK.value, inV ? .16 : 1, 1.5, dt); glow.material.uniforms.k.value = damp(glow.material.uniforms.k.value, (inV ? .06 : 1) * (.55 + env.night * .35) * (1 - calm * .8) * (G.low ? .55 : 1), 2, dt);
    if (S.flags.dragon && calm < 1) { calm = Math.min(1, calm + dt / 7); setSky(smooth(0, 1, calm)); setCalm(calm); } updateFire(dt); updatePlaces(this, dt, time, calm); dragonTick(dt); if (!p.dead) this.hazard(p, dt); this.guards(p);
    for (const m of mobs) if (m.hp > 0 && m.alt < 1 && m.k !== 'magma') { const d = lavaD(m.x, m.z); if (d < .5 && this.heightAt(m.x, m.z) < lavaL(m.x, m.z) + .6) { const [gx, gz] = grad(m.x, m.z); m.x += gx * (.6 - d) * Math.min(1, dt * 12); m.z += gz * (.6 - d) * Math.min(1, dt * 12); } }
    if (S.pet && lavaD(pet.x, pet.z) < 0) { const l = lavaL(pet.x, pet.z); if (this.heightAt(pet.x, pet.z) < l + .3) { pet.y = Math.max(pet.y, l + .7); if (dist2(pet.x, pet.z, p.x, p.z) > .9) { const k = Math.min(1, dt * 5); pet.x += (p.x - pet.x) * k; pet.z += (p.z - pet.z) * k; } flames(dt, 14, k => flame(pet.x, l + .1, pet.z, rand(-1, 1), 1, rand(-1, 1), .15, .45 * k, .4)); } } // волчонок перескакивает лаву к герою
    const x = p.x + rand(-12, 12), z = p.z + rand(-12, 12), d = lavaD(x, z); if (d < 0 && Math.random() < dt * 26) { const y = lavaL(x, z); Math.random() < .3 ? flame(x, y, z, 0, .8, 0, .2, .8, .7) : spark(x, y + .1, z, '#ff9a3a', { up: 1.9, v: .7, s: .17, l: 1.5 }); } if ((lavaS -= dt) < 0 && lavaD(p.x, p.z) < 5) { lavaS = rand(1.6, 3.4); sfx.lava(); }
  },
  // Лава жжёт и отбрасывает к берегу; по отвесным склонам герой съезжает, поэтому наверх ведёт тропа
  hazard(p, dt) {
    const d = lavaD(p.x, p.z); if (d < -.25 && p.y < lavaL(p.x, p.z) + .3) { hotT += dt; flames(dt, 30, k => flame(p.x + rand(-.3, .3), p.y + rand(.3, .9), p.z + rand(-.3, .3), 0, 1.2, 0, .2, .6 * k, .5)); if (hotT > .24 && !p.rolling && (burnT -= dt) <= 0) { burnT = .6; const [gx, gz] = grad(p.x, p.z); G.hurt(15, p.x - gx, p.z - gz); p.kx += gx * 5; p.kz += gz * 5; sfx.fire(); } } else { hotT = Math.max(0, hotT - dt * 2); burnT = Math.max(0, burnT - dt); }
    const e = .7, h = T.heightAt(p.x, p.z), hx = (T.heightAt(p.x + e, p.z) - T.heightAt(p.x - e, p.z)) / (2 * e), hz = (T.heightAt(p.x, p.z + e) - T.heightAt(p.x, p.z - e)) / (2 * e), s = Math.hypot(hx, hz); if (s > 1.05 && d > .6 && this.heightAt(p.x, p.z) < h + .1) { const k = 7.4 * smooth(1.05, 1.5, s) * dt; p.x -= hx / s * k; p.z -= hz / s * k; if (Math.random() < dt * 14) spark(p.x, p.y + .1, p.z, '#8a7f86', { n: 1, v: 1, up: .6, s: .3, l: .5 }); }
  },
  guards(p) { if (G.noSpawn || boss()) return; for (const g of POSTS) { if (g.m && !mobs.includes(g.m)) { if (g.m.hp <= 0) g.dead = 1; g.m = null; } if (g.m || g.dead || g.flag && S.flags[g.flag]) continue; const d = dist2(p.x, p.z, g.x, g.z); if (g.rise ? d < g.r : d < 44 && d > 14 || d < 14 && !g.seen) { g.seen = 1; g.m = spawnMob(g.k, g.x, g.z, { home: [g.x, g.z], far: 62, elite: !!g.elite, rot: g.rot ?? rand(6), ...(g.rise ? { rise: true } : { sleep: g.r }) }); } else if (d > 60) g.seen = 0; } },
  // Кто приходит сам: жижа вылезает из лавы, скелеты встают из пепла, огнекрылы кружат у склонов
  spawner(dt) {
    const p = G.player; spawnT -= dt; if (spawnT > 0 || boss() || dist2(p.x, p.z, V.x, V.z) < 30) return; spawnT = 1.5; const night = env.night > .8, all = mobs.filter(m => m.hp > 0 && !m.D.boss && dist2(m.x, m.z, p.x, p.z) < 40).length; if (all >= (night ? 7 : 5) + Math.min(2, S.day / 5 | 0) || dist2(p.x, p.z, this.places.boat[0], this.places.boat[1]) < 16) return;
    const spot = (a, b, f) => { for (let i = 0; i < 16; i++) { const an = rand(6.28), d = rand(a, b), x = p.x + Math.cos(an) * d, z = p.z + Math.sin(an) * d, h = T.heightAt(x, z); if (h > 1 && Math.abs(h - p.y) < 9 && dist2(x, z, V.x, V.z) > 31 && dist2(x, z, FORT.x, FORT.z) > 17 && T.slopeAt(x, z) < .9 && !builds.some(q => dist2(q.d.x, q.d.z, x, z) < 6) && f(x, z, h, lavaD(x, z))) return [x, z]; } };
    const put = (k, max, a, b, f, o) => { if (count(k) >= max) return; const s = spot(a, b, f); return s && spawnMob(k, ...s, o); };
    const m = put('magma', 4, 9, 20, (x, z, h, d) => d > -.4 && d < 1.2); if (m) { m.aggro = 8; spark(m.x, m.y + .4, m.z, '#ff8a3a', { n: 18, v: 3, up: 3.4, s: .4, l: .8, g: 7 }); sfx.splash(m.x, m.z); spawnT = 7; return; }
    if (Math.random() < .5) { const q = put(pick(night ? ['ashling', 'ashwar', 'ashrogue'] : ['ashling', 'ashling', 'ashrogue']), night ? 3 : 2, 9, 16, (x, z, h, d) => d > 5 && burnt(x, z) > .3, { rise: true }); if (q) { spawnT = night ? 6 : 10; return; } }
    if (put('firebat', 3, 24, 36, (x, z) => dist2(x, z, V.x, V.z) < 74)) spawnT = 8; else if (put('cinder', 2, 24, 36, (x, z, h, d) => d > 3 && dist2(x, z, V.x, V.z) < 82)) spawnT = 9;
  },
});
// Первый кадр после приезда рисуется под затемнением. Показываем в нём сразу весь остров, дракона и пустые слои огня: потом ничего не догружается и не собирается посреди боя
let W0 = -1, wide = [], dolly = null, ready = 0; const frames = () => G.renderer.info.render.frame, mode = () => G.low || G.noPost ? 2 : 1; // у слабого и сильного телефона шейдеры разные
function warmUp(g) { coolDown(); if (ready === mode()) return; W0 = frames(); warmFire(true); dolly = warmDragon(g); g.traverse(o => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; wide.push(o); } }); }
function coolDown(drawn) { if (W0 < 0 || drawn && frames() <= W0) return; if (frames() > W0) ready = mode(); W0 = -1; warmFire(false); for (const o of wide) o.frustumCulled = true; wide = []; if (dolly) dolly.visible = false; dolly = null; }
const grad = (x, z) => { const gx = lavaD(x + .8, z) - lavaD(x - .8, z), gz = lavaD(x, z + .8) - lavaD(x, z - .8), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; };
