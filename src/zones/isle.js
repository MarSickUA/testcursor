// Первый остров: рельеф, лес, маяк, руины, кладбище со склепом, лагерь и причал
import { THREE, G, clamp, lerp, smooth, fbm, noise, rng, rand, pick, dist2, damp, mat } from '../core.js';
import { defZone, Z, heightAt } from '../zone.js';
import { Terrain } from '../terrain.js';
import { Field, KIND } from '../nodes.js';
import { need, Batch, fadeMat, propMat, propMesh } from '../assets.js';
import { needRig } from '../rig.js';
import { addChest } from '../props.js';
import { makeLighthouse, makeWreck, makeRuin } from '../models.js';
import { S, STAGES, QUESTS } from '../data.js';
import { mobs, spawnMob, boss, count } from '../mobs.js';
import { builds } from '../builds.js';
import { env } from '../sky.js';
import { bloody, bloodSpawn, updateBlood } from '../blood.js';
import { spark, quake, buzz } from '../fx.js';
import { sfx } from '../audio.js';
import { CAMP, DOCK, buildCamp, campInteract, updateCamp, enterCamp } from '../camp.js';
import { initLife, updateLife } from '../life.js';
import '../bosses/guardian.js';
import { DEN, buildDen, updateDen } from '../bosses/alpha.js';
import { PLACES, STONES, MILL, TOWER, buildPlaces, placesInteract, updatePlaces } from './isle-places.js';

export const SIZE = 280, HALF = 140, LH = { x: 84, z: -34, h: 9 }, GROVE = { x: -72, z: 30 }, MOUNT = { x: -28, z: -58 }, YARD = { x: -40, z: 4, h: 3.3 }, MINE = { x: -16, z: -26, h: 3.6 };
const PATH = [[6, 92], [14, 66], [34, 44], [44, 18], [60, -8], [76, -26], [84, -34]], PATH2 = [[14, 66], [24, 74], [32, 80]], PATH3 = [[14, 66], [-4, 44], [-22, 22], [-34, 10]], PATH4 = [[-4, 44], [-9, 26], [-15, 6], [-16, -19]];
const segD = (P, x, z) => { let m = 1e9; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); m = Math.min(m, dist2(x, z, ax + dx * t, az + dz * t)); } return m; };
export const pathD = (x, z) => Math.min(segD(PATH, x, z), segD(PATH2, x, z), segD(PATH3, x, z) + .5, segD(PATH4, x, z) + .4);
export const RUINS = [[-14, 62], [56, 58], [-58, 74], [-96, -14], [18, -84], [36, -44], [4, 8], [-52, -24]];
const LOOT = [{ wood: 10, fiber: 6, arrow: 10 }, { stone: 12, bandage: 2, coin: 8 }, { crystal: 3, essence: 2, coin: 6 }, { hide: 5, cooked: 3, arrow: 12 }, { ingot: 4, bandage: 2, coin: 10 }, { ore: 8, potion: 1, coin: 6 }, { fiber: 8, bandage: 2, mpotion: 1 }, { ingot: 5, essence: 2, potion: 1 }];
export const forestAt = (x, z) => fbm(x * .028 + 120, z * .028 + 44, 3);

function rawH(x, z) {
  const d = Math.hypot(x, z) / HALF + (fbm(x * .016 + 60, z * .016 + 60, 3) - .5) * .42, land = smooth(.95, .66, d); let h = -5.5 + land * 7 + smooth(.84, .5, d) * (fbm(x * .022 + 9, z * .022 + 31) * 5.2 - .8);
  const m = dist2(x, z, MOUNT.x, MOUNT.z) + (fbm(x * .05, z * .05 + 70, 3) - .5) * 26, mk = smooth(46, 4, m); h += mk * mk * 15 + mk * (1 - Math.abs(fbm(x * .06 + 3, z * .06 + 3) * 2 - 1)) * 9;
  h = lerp(h, 2.6 + noise(x * .1 + 50, z * .1 + 50) * .8, smooth(30, 14, dist2(x, z, GROVE.x, GROVE.z))); h = lerp(h, LH.h, smooth(30, 15, dist2(x, z, LH.x, LH.z) + (noise(x * .15 + 80, z * .15 + 80) - .5) * 5));
  h = lerp(h, YARD.h, smooth(26, 14, dist2(x, z, YARD.x, YARD.z))); h = lerp(h, MINE.h, smooth(17, 8, dist2(x, z, MINE.x, MINE.z))); for (const q of PLACES) h = lerp(h, q.h, smooth(20, 9, dist2(x, z, q.x, q.z))); return lerp(h, CAMP.h, smooth(24, 14, dist2(x, z, CAMP.x, CAMP.z)));
}
const C = h => { const c = new THREE.Color(h).convertLinearToSRGB(); return [c.r * 255, c.g * 255, c.b * 255]; }, mix = (a, b, t) => { a[0] += (b[0] - a[0]) * t; a[1] += (b[1] - a[1]) * t; a[2] += (b[2] - a[2]) * t; };
const c = { sand: C('#f3d9a2'), wet: C('#c9a878'), bed: C('#8fc7a8'), g1: C('#8cc63f'), g2: C('#5fa83a'), g3: C('#3f7f38'), rock: C('#8d857f'), rock2: C('#6d6769'), snow: C('#f4f8ff'), dirt: C('#cfa56a'), cr1: C('#7a62b0'), cr2: C('#4b5fa0'), dead: C('#6f7a4a') };
function paint(o, x, z, h, sl) {
  const col = o.c, w = noise(x * .45 + 70, z * .45 + 70) - .5; col[0] = c.bed[0]; col[1] = c.bed[1]; col[2] = c.bed[2]; if (h < -2.5) return;
  mix(col, c.wet, smooth(-1.6, -.2, h)); const sand = smooth(.05, .4, h + w * .3); mix(col, c.sand, sand); o.sand = sand; const land = smooth(1.15, 1.6, h + w * .9);
  if (land) {
    const g = [...c.g1]; mix(g, c.g2, smooth(.38, .6, fbm(x * .07 + 5, z * .07 + 5, 2) + w * .1)); mix(g, c.g3, smooth(.5, .62, forestAt(x, z) + w * .08) * .75); mix(g, w > 0 ? c.cr1 : c.cr2, smooth(27, 18, dist2(x, z, GROVE.x, GROVE.z) + w * 8) * .85); mix(g, c.dead, smooth(19, 9, dist2(x, z, YARD.x, YARD.z) + w * 6) * .8); mix(col, g, land); o.grass = land; o.sand *= 1 - land;
    const rk = w > .05 ? c.rock : c.rock2, r = Math.max(smooth(.62, .85, sl + w * .25), smooth(9.8, 11.5, h + w * 3) * .8 * smooth(24, 34, dist2(x, z, LH.x, LH.z))); mix(col, rk, r); o.rock = r; o.grass *= 1 - r; const sn = smooth(15, 16.5, h + w * 4) * smooth(1.5, .8, sl); mix(col, c.snow, sn);
    const dr = Math.max(smooth(2, 1.2, pathD(x, z) + w * 1.8), smooth(10, 6.5, dist2(x, z, CAMP.x, CAMP.z) + w * 5)) * .9; mix(col, c.dirt, dr); o.dirt = dr; o.grass *= 1 - dr;
  }
  const v = 1 + w * .1; col[0] *= v; col[1] *= v; col[2] *= v;
}
const mask = (x, z, h, sl) => smooth(1.5, 2, h) * smooth(.7, .45, sl) * smooth(1.6, 3, pathD(x, z)) * smooth(8, 13, dist2(x, z, CAMP.x, CAMP.z)) * smooth(12, 9.5, h + smooth(30, 20, dist2(x, z, LH.x, LH.z)) * -3) * smooth(.12, .4, noise(x * .13 + 7, z * .13 + 3) + .12);

let T, F, lh, spawnT = 0, nightN = 0; const spawnPt = { x: 6, z: 90 };
export const isle = defZone({
  id: 'isle', name: 'Остров маяка', sub: 'Дом, который надо вернуть', outdoor: true, get sky() { return bloody() ? 'blood' : 'isle'; }, far: 150, spawns: { start: [6, 90, Math.PI] }, places: {},
  heightAt(x, z) { const h = T.heightAt(x, z), k = DOCK; const c = Math.cos(k.a), s = Math.sin(k.a), dx = x - k.x, dz = z - k.z, lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) < k.hx && Math.abs(lz) < k.hz && h < k.y ? k.y : h; },
  async build(progress) {
    await Promise.all([need('grave'), needRig('wolf', 'deer', 'stag', 'fox', 'minion', 'skelrogue', 'bonegolem')]); progress(.1);
    T = this.terrain = new Terrain({ size: SIZE, height: rawH, paint, mask }); await T.build(this.group, v => progress(.1 + v * .5)); this.map = { size: SIZE, px: T.px, ts: T.ts };
    for (let z = 135; z > 40; z -= .5) if (T.heightAt(6, z) > 1) { spawnPt.z = z - 1; break; } this.spawns.start = [spawnPt.x, spawnPt.z, Math.PI]; this.spawns.crypt = [YARD.x, YARD.z + 5.5, 0]; this.spawns.cave = [MINE.x, MINE.z + 6.6, 0]; this.spawns.light = [LH.x - 4, LH.z + 7, 2.5]; F = this.field = new Field(this); this.scatter(); F.build(); progress(.7); await new Promise(r => setTimeout(r));
    const { group, colliders } = this; lh = G.lh = makeLighthouse(); lh.position.set(LH.x, T.heightAt(LH.x, LH.z), LH.z); group.add(lh); colliders.add({ x: LH.x, z: LH.z, r: 3.2, h: 16, wall: true });
    const wr = makeWreck(), wz = spawnPt.z + 7; wr.position.set(spawnPt.x - 10, T.heightAt(spawnPt.x - 10, wz) + .3, wz); wr.rotation.set(.12, .8, .16); group.add(wr); colliders.add({ x: spawnPt.x - 10, z: wz, r: 2.4 });
    { const B = new Batch(30); for (const [n, x, z, a, s, y = 0] of [['crate-a-big', -3.4, 2.6, .5, 1], ['crate-open', -5.6, -.6, 2.2, 1], ['barrel', -2.1, 4.2, .4, 1], ['barrel', -7.4, 1.9, 1.9, 1], ['anchor', -4.6, 4.6, .8, 1.2, .1], ['sack', -2.9, 1.3, 2, 1.2], ['crate-long-a', 3.4, 4.4, .9, 1], ['barrel', 4.6, 2.4, 0, 1]]) { const X = spawnPt.x + x, q = spawnPt.z + z; B.add(n, X, T.heightAt(X, q) - .08 + y, q, a, s); if (n !== 'sack' && n !== 'anchor') colliders.add({ x: X, z: q, r: .5, h: 1 }); } B.build(group, fadeMat()); } // что вынесло на берег
    RUINS.forEach(([x, z], i) => { const o = makeRuin(i), a = i * 1.3; o.position.set(x, T.heightAt(x, z), z); o.rotation.y = a; group.add(o); for (const [px, pz] of o.userData.col) colliders.add({ x: x + px * Math.cos(a) + pz * Math.sin(a), z: z - px * Math.sin(a) + pz * Math.cos(a), r: .5 }); addChest(this, { id: i, x, z, a, loot: LOOT[i], kind: i === 4 || i === 7 ? 'chest-gold' : 'chest' }); });
    this.yard(); this.mine(); buildDen(this); buildPlaces(this); await buildCamp(this); Object.assign(this.places, { light: [LH.x, LH.z], crypt: [YARD.x, YARD.z], cave: [MINE.x, MINE.z + 3], den: [DEN.x, DEN.z], stones: [STONES.x, STONES.z], mill: [MILL.x, MILL.z], tower: [TOWER.x, TOWER.z], camp: [CAMP.x, CAMP.z], boat: DOCK.end, dragon: DOCK.end }); initLife(this); progress(1);
  },
  // Деревья, камни, кусты
  scatter() {
    const r = rng(777), CELL = 4.4, H = (x, z) => T.heightAt(x, z), poi = [[LH.x, LH.z, 13], [spawnPt.x, spawnPt.z, 6], [CAMP.x, CAMP.z, 14], [YARD.x, YARD.z, 13], [MINE.x, MINE.z, 8], [DEN.x, DEN.z + 1, 10], [STONES.x, STONES.z, 9], [MILL.x + 3, MILL.z + 1, 12], [TOWER.x, TOWER.z, 8], ...RUINS.map(([x, z]) => [x, z, 5])], add = (k, x, z, s) => F.add(k, x, z, s, r() * 6.28);
    for (let gz = -HALF; gz < HALF; gz += CELL) for (let gx = -HALF; gx < HALF; gx += CELL) {
      const x = gx + r() * CELL * .85, z = gz + r() * CELL * .85, h = H(x, z), q = r(), s = .8 + r() * .45, q2 = r(); if (h < .5 || T.slopeAt(x, z) > .8 || poi.some(o => dist2(x, z, o[0], o[1]) < o[2]) || pathD(x, z) < 2.6) continue;
      if (h < 1.7) { if (q < .24) add('palm', x, z, s); else if (q < .27) add('rock', x, z, s * .8); else if (q < .4) add('deco', x, z, s); continue; }
      if (dist2(x, z, GROVE.x, GROVE.z) < 23) { if (q < .2) add('crystal', x, z, s); else if (q < .3) add('rock', x, z, s); else if (q < .36) add('fiber', x, z, s); continue; }
      if (h > 9 || dist2(x, z, MOUNT.x, MOUNT.z) < 34) { if (q < .19) add('ore', x, z, s); else if (q < .28) add('rock', x, z, s * 1.15); else if (q < .48 && h < 14) add('pine', x, z, s); continue; }
      if (forestAt(x, z) > .52) { if (q < .62) add(noise(x * .04 + 9, z * .04) > .5 ? 'pine' : 'oak', x, z, s * 1.05); else if (q < .7) add('bush', x, z, s); else if (q < .76) add('rock', x, z, s * .8); else if (q < .82) add('fiber', x, z, s); else if (q < .92) add('deco', x, z, s); }
      else { if (q < .07) add('oak', x, z, s); else if (q < .12) add('bush', x, z, s); else if (q < .28) add('fiber', x, z, s); else if (q < .35) add('rock', x, z, s * .9); else if (q < .5) add('deco', x, z, s * (q2 + .6)); }
    }
  },
  // Старое кладбище и вход в склеп
  yard() {
    const B = new Batch(30), r = rng(31), H = (x, z) => T.heightAt(x, z), { x: X, z: Q } = YARD, put = (n, x, z, a = 0, s = 1, R) => { B.add(n, x, H(x, z), z, a, s); if (R) this.colliders.add({ x, z, r: R }); };
    put('crypt', X, Q - 3, 0, 1.15); this.colliders.add({ x: X, z: Q - 3.4, hx: 2.4, hz: 2.9, a: 0, wall: true, h: 6 }); for (const s of [-1, 1]) { put('shrine-candles', X + s * 3, Q + 1.4, 0, 1, .4); put('tree-dead-large', X + s * 9.4, Q - 6, r() * 6, 1.5, .5); this.lamps.push({ x: X + s * 3, y: H(X, Q) + 1.6, z: Q + 1.4, c: '#8affc8', p: 16, r: 10, fl: .16 }); }
    for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1, x = X + s * (5 + (i % 3) * 2.1), z = Q - 7 + (i >> 1) * 2.3; put(['gravestone', 'gravemarker-A', 'grave-A', 'gravemarker-B', 'grave-B', 'gravestone', 'grave-A-destroyed'][i % 7], x, z, (r() - .5) * .5, 1, .35); }
    for (let k = -4; k <= 4; k++) { if (Math.abs(k) > 0) put(r() < .3 ? 'fence-broken' : 'fence', X + k * 2.8, Q + 9.5, 0); put('fence', X + k * 2.8, Q - 10.5, 0); } for (let k = -3; k <= 3; k++) for (const s of [-1, 1]) put(r() < .25 ? 'fence-broken' : 'fence', X + s * 12.6, Q - .5 + k * 2.8, Math.PI / 2); for (const s of [-1, 1]) { put('post-lantern', X + s * 1.8, Q + 9.6, s > 0 ? 1.57 : -1.57, 1.15, .2); this.lamps.push({ x: X + s * 2.6, y: H(X, Q) + 2.2, z: Q + 9.6, c: '#ffb060', p: 13, r: 9 }); }
    for (const [x, z, hx, hz] of [[X, Q - 10.5, 12.6, .2], [X - 7, Q + 9.5, 5.4, .2], [X + 7, Q + 9.5, 5.4, .2], [X - 12.6, Q, .2, 10], [X + 12.6, Q, .2, 10]]) this.colliders.add({ x, z, hx, hz, a: 0 }); B.build(this.group, fadeMat());
  },
  // Старая шахта: вход в Хрустальный грот
  mine() {
    const B = new Batch(30), H = (x, z) => T.heightAt(x, z), { x: X, z: Q } = MINE, put = (n, x, z, a = 0, s = 1, R) => { B.add(n, x, H(x, z), z, a, s); if (R) this.colliders.add({ x, z, r: R, h: 2 }); };
    put('building-mine', X, Q - 1, 0, 1.05); this.colliders.add({ x: X, z: Q - 2, hx: 3.2, hz: 3.6, a: 0, wall: true, h: 5 });
    B.build(this.group, fadeMat());
  },
  interact(p) {
    const q = campInteract(p) || placesInteract(p); if (q) return q; if (dist2(LH.x, LH.z, p.x, p.z) < 6.5) { if (S.stage < 3) return { t: 'Маяк: ' + STAGES[S.stage].n.toLowerCase(), f: () => G.ui.lighthouse() }; if (!S.won && !boss()) return { t: 'Вызвать Стража', f: () => G.summon() }; }
    if (dist2(YARD.x, YARD.z + .3, p.x, p.z) < 2.6) return { t: 'Спуститься в склеп', f: () => G.travel('crypt') }; if (dist2(MINE.x, MINE.z + 3.4, p.x, p.z) < 2.6) return { t: 'Войти в шахту', f: () => G.travel('cave') };
  },
  enter() { spawnT = 1; enterCamp(); }, // Страж сам не приходит: после гибели и загрузки его зовут у маяка, иначе он поднимался бы за сотню метров от героя
  update(dt, time) {
    const u = lh.userData, lit = G.title || S.stage >= 3, p = G.player, n = env.night; u.scaf.visible = !G.title && S.stage < 1; u.gear.visible = G.title || S.stage >= 2; u.gear.rotation.y += dt * .8; u.lamp.material.color.set(lit ? '#fff0b8' : '#3a3a4a').multiplyScalar(lit ? 3 : 1); u.lamp.rotation.y += dt; u.beam.visible = lit; u.beam.rotation.y += dt * .45; u.bm.uniforms.uA.value = .1 + n * .4; if (lit && Math.random() < dt * 14) spark(LH.x, lh.position.y + 14.5, LH.z, '#ffdf90', { v: .5, up: .3, s: 2.6, l: .6 }); updateCamp(dt, time); updateLife(dt, time, p); updatePlaces(dt, time); if (G.title) return; updateDen(); updateBlood();
    if (dist2(p.x, p.z, LH.x, LH.z) < 22) S.seenLight = true;
    const near = (R, y0, y1) => { const x = p.x + rand(-R, R), z = p.z + rand(-R, R), h = T.heightAt(x, z); return [x, h + rand(y0, y1), z, h]; };
    if (dist2(p.x, p.z, GROVE.x, GROVE.z) < 36 && Math.random() < dt * 14) { const [x, y, z] = near(10, .3, 2); spark(x, y, z, '#b48cff', { v: .3, up: .4, s: .2, l: 2.2 }); } else if (Math.random() < dt * (n > .5 ? 9 : 3)) { const [x, y, z, h] = near(11, .4, 1.8); if (h > 1) spark(x, y, z, n > .5 ? '#d8ff7a' : '#fff3c0', { v: .5, up: .2, s: n > .5 ? .2 : .1, l: 2.6 }); }
  },
  canBuild: (x, z) => dist2(x, z, LH.x, LH.z) > 6 && dist2(x, z, YARD.x, YARD.z) > 13 && dist2(x, z, MINE.x, MINE.z) > 9 && dist2(x, z, DEN.x, DEN.z) > 12 && PLACES.every(q => dist2(x, z, q.x, q.z) > 10) && dist2(x, z, CAMP.x, CAMP.z) > 13,
  dust: p => T.heightAt(p.x, p.z) < 1.5 ? '#ecd9a8' : '#a9b878',
  // Кто где водится
  spawner(dt) {
    const pl = G.player; spawnT -= dt; if (spawnT > 0 || boss()) return; spawnT = 1.4; const night = env.night > .8, safe = dist2(pl.x, pl.z, CAMP.x, CAMP.z) < 20;
    const spot = (a, b, f) => { for (let i = 0; i < 14; i++) { const an = rand(6.28), d = rand(a, b), x = pl.x + Math.cos(an) * d, z = pl.z + Math.sin(an) * d, h = T.heightAt(x, z); if (h > 1 && h < 14 && dist2(x, z, LH.x, LH.z) > 14 && dist2(x, z, CAMP.x, CAMP.z) > 22 && !builds.some(q => dist2(q.d.x, q.d.z, x, z) < 5) && (!f || f(x, z, h))) return [x, z]; } };
    const put = (k, max, a, b, f, o) => { if (count(k) >= max) return; const s = spot(a, b, f); return s && spawnMob(k, ...s, o); }, yard = (x, z) => dist2(x, z, YARD.x, YARD.z) < 26, wood = (x, z) => forestAt(x, z) > .5;
    if (night && bloody()) { spawnT = bloodSpawn(put); return; }
    if (night) { const quota = 3 + S.day * 2; if (!safe && nightN < quota && count('shade') + count('minion') < Math.min(6, 1 + S.day)) { const sk = S.day > 1 && Math.random() < .4, m = sk ? put('minion', 4, 9, 16, null, { rise: true }) : put('shade', 6, 17, 25); if (m) { nightN++; spawnT = Math.max(3, 9 - S.day); if (!sk) spark(m.x, m.y + 1, m.z, '#8a5cff', { n: 16, v: 2, s: .5 }); } } } else nightN = 0;
    if (dist2(pl.x, pl.z, YARD.x, YARD.z) < 20) { const m = put(Math.random() < .25 && S.day > 1 ? 'skelrogue' : 'minion', night ? 4 : 2, 7, 13, yard, { rise: true }); if (m) spawnT = 4; }
    put('slime', 4, 26, 42, (x, z, h) => h < 6); if (!night) { put('deer', 3, 28, 46, wood); put('stag', 1, 30, 46, wood); put('fox', 1, 28, 44); } if (S.day > 1 || S.gear.sword) put('wolf', S.day > 3 ? 4 : 2, 30, 46, wood, { elite: S.day > 3 && Math.random() < .12 });
    if (dist2(pl.x, pl.z, GROVE.x, GROVE.z) < 45 && count('wisp') < 4) { const a = rand(6.28), d = rand(4, 19), x = GROVE.x + Math.cos(a) * d, z = GROVE.z + Math.sin(a) * d; if (dist2(x, z, pl.x, pl.z) > 14) spawnMob('wisp', x, z); }
  },
});

G.advance = () => { S.stage++; sfx.level(); quake(.4); buzz(80); G.addXp(50); const y = lh.position.y; for (let i = 0; i < 40; i++) spark(LH.x + rand(-3, 3), y + rand(0, 14), LH.z + rand(-3, 3), '#ffd870', { v: 1, up: 1.5, s: .5, l: 1.4 }); G.ui.toast(['', 'Башня стоит крепко', 'Механизм собран', 'Маяк горит. Что-то проснулось'][S.stage]); if (S.stage === 3) setTimeout(G.summon, 2600); G.save(); };
G.summon = () => { if (boss() || S.won || Z !== isle) return; const a = Math.atan2(G.player.x - LH.x, G.player.z - LH.z) + 1.2, m = spawnMob('guardian', LH.x + Math.sin(a) * 9.5, LH.z + Math.cos(a) * 9.5); if (!m) return void setTimeout(G.summon, 400); m.rot = Math.atan2(G.player.x - m.x, G.player.z - m.z); quake(.7); buzz(120); G.cine({ x: m.x, z: m.z, y: heightAt(m.x, m.z) + 2.5, dist: 12.5, pitch: .16, yaw: m.rot + .3, t: 3.6 }); setTimeout(() => boss()?.k === 'guardian' && G.ui.title('Страж маяка', 'Камни помнят, кто погасил огонь'), 2300); };
