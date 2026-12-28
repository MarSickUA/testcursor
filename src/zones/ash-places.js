// Места Пепельного острова: пристань, лагерь экспедиции, рёбра великана, форт, гейзеры, алтарь Бури, корабль, островок, гнездо
import { THREE, G, clamp, damp, rand, rng, dist2, mat } from '../core.js';
import { Batch, fadeMat, propMesh } from '../assets.js';
import { addChest } from '../props.js';
import { S } from '../data.js';
import { ring, spark, burst, quake, buzz } from '../fx.js';
import { vfx } from '../vfx.js';
import { flash } from '../lamps.js';
import { area } from '../combat.js';
import { sfx } from '../audio.js';
import { V, RING, POOL, ISLET, FORT, ALTAR, CAMP, GEYSERS, CAGE, NEST, BRIDGES, STONES, SLABS, RIVERS } from './ash-map.js';
import { lavaL, makeSpouts } from './ash-lava.js';
import { fang, ribs, skull, bridge, slab, altar, stormGem, nest, egg, geyser, vent, tablet, book } from './ash-flora.js';
import { veins } from './ash-lava.js';
const PI = Math.PI;

// Надписи: из них складывается история дракона
const NOTES = [
  { id: 'camp', n: 'Дневник экспедиции', x: CAMP.x - 1.9, z: CAMP.z + 1.7, t: ['«День двенадцатый. По ночам дракон садится на край кратера и смотрит на юг. Туда, где стоял свет маяка.»', '«День пятнадцатый. В старом форте нашли цепи толщиной с мачту. Смотрители маяка ковали их не для кораблей.»', '«День шестнадцатый. Скелеты вышли из пепла. Если читаешь это, не ходи к форту без железа.»'] },
  { id: 'fort', n: 'Приказ смотрителя', x: FORT.x + 4.7, z: FORT.z + 13, t: ['«Огонь маяка живой. Дракон дышит на линзу каждый вечер, и корабли находят дорогу домой.»', 'Ниже, другой рукой: «Король велел заковать зверя, чтобы свет горел и днём. Дракон порвал цепи в ту же ночь. Маяк погас.»'] },
  { id: 'altar', n: 'Руны на камне', x: ALTAR.x - 4.6, z: ALTAR.z + 5.2, t: ['«Молния расколола его цепь. С того дня это место зовут Бурей.»', '«Коснись чаши, если не боишься грома.»'] },
  { id: 'crater', n: 'Камень у кратера', x: 40.6, z: -23.4, t: ['«Он не злой. Он помнит каждое утро, когда его огонь будил море.»', '«Обрывок цепи до сих пор жжёт ему сердце. Сразись с ним и освободи, другого ключа нет.»'] },
];
let B, T, gem, eggs, slabs, spouts, gy = [], zap = 0, up = 0; const deckOff = [];

export function buildPlaces(z, terrain, deck, clear) {
  T = terrain; B = new Batch(40); const r = rng(404), H = (x, q) => z.heightAt(x, q), col = o => z.colliders.add(o), lamp = o => z.lamps.push({ fl: .08, r: 13, ...o }), smoke = [];
  const put = (n, x, q, a = 0, s = 1, o = {}) => { B.add(n, x, (o.y ?? H(x, q)) + (o.up || 0), q, a, s, o); if (o.r) col({ x, z: q, r: o.r, h: o.h || 2 }); if (o.r || o.c) clear.push([x, q, (o.r || 0) + (o.c ?? 1.4)]); };
  const stone = { tint: '#a294a4' }, burnt = { tint: '#6e5c58' };
  // мосты и камни через лаву
  BRIDGES.forEach(([x, q, a, L, W, y, k], i) => { B.add(bridge(L, W, k, i + 2), x, y, q, a); deck({ x, z: q, hx: W / 2, hz: L / 2, a, y, k }); for (const e of [1, -1]) for (const s of [1, -1]) { const X = x + Math.sin(a) * e * (L / 2 + .1) + Math.cos(a) * s * (W / 2 + .35), Z = q + Math.cos(a) * e * (L / 2 + .1) - Math.sin(a) * s * (W / 2 + .35); put(fang(i * 4 + e + s * 2 + 9, 1.7), X, Z, a + s, 1, { r: .4 }); } });
  STONES.forEach(([x, q], i) => { B.add(slab(1.2, i), x, POOL.y + .55, q); deck({ x, z: q, r: 1.25, y: POOL.y + .55 }); });
  // пристань: настил от кромки берега в море, лодка у края
  let q = 90; while (H(2, q) > .5 && q < 128) q += .25; const D = { x: 2, z: q + 3.1, a: PI / 2, hx: 4.15, hz: 1.02, y: .72 }; deck(D); B.add('building-docks', D.x, D.y - .02, D.z, D.a, 1, { tint: '#9a8478' }); z.spawns.start = z.spawns.boat = [D.x, D.z + 1.2, PI]; z.places.exit = z.places.boat = [D.x, D.z + 3]; const boat = z.boat = propMesh('boat'); boat.scale.setScalar(1.7); boat.position.set(D.x + 2.4, 0, D.z + 2); z.group.add(boat); clear.push([2, q - 4, 6]);
  put('post-lantern', 3.9, q - 1.6, 2.2, 1.15, { r: .25 }); lamp({ x: 3.6, y: 2.9, z: q - 2, c: '#ffb060', p: 16, r: 10 }); put('crate-a-big', -.9, q - 2.2, .4, 1, { r: .5, ...burnt }); put('barrel', -1.9, q - 1.4, 0, 1, { r: .42, ...burnt }); put('anchor', 5.6, q - .6, .7, 1.3, { rx: -.5, tint: '#7a7480' });
  // разбитый корабль на чёрном песке
  let sx = -24, sz = 84; while (H(sx, sz) > .35 && sz < 126) sz += .25; put('ship', sx, sz + .4, 2.35, 1.35, { y: -1.35, rz: .34, rx: .1, ...burnt }); for (const k of [-3, -.6, 1.9, 4.3]) col({ x: sx + Math.sin(2.35) * k, z: sz + .4 + Math.cos(2.35) * k, r: 2, h: 3 }); clear.push([sx, sz, 8]); for (const [n, x, w, a, s] of [['crate-open', 4.8, -3.6, .5, 1], ['barrel', 3.4, -4.8, 1, 1], ['pallet', 6.4, -1.6, .8, 1], ['wheelbarrow', 7.2, -5, 2, 1]]) put(n, sx + x, sz + w, a, s, { r: .45, ...burnt }); put('barrel', sx + 1.7, sz - 5.2, 0, 1, { rz: 1.57, up: .4, ...burnt });
  addChest(z, { id: 'ash:ship', x: sx + 5.2, z: sz - 5.8, a: .5, kind: 'chest', loot: { ingot: 5, hide: 6, arrow: 15, coin: 15, potion: 1 } });
  // лагерь погибшей экспедиции
  const cx = CAMP.x, cz = CAMP.z; put('building-tent', cx + 5.2, cz - 3.4, -.9, 1.05, { r: 2.6, tint: '#8a766c' }); put('table-camp', cx - 2.6, cz - 4.6, .4, 1, { r: .9, ...burnt }); for (const [n, x, w, a, s, R] of [['crate-a-big', -2.4, 1.3, .3, 1, .55], ['crate-open', 6.6, 1.6, 1.1, 1, .5], ['barrel', 7.6, .4, 0, 1, .45], ['resource-lumber', -6.2, -2.4, 1.2, 1, .8], ['lantern-standing', -3.2, 2.3, 0, 1.2, 0], ['weaponrack', 1.9, -5.8, 0, 1.2, .4]]) put(n, cx + x, cz + w, a, s, { r: R, ...burnt });
  for (const [n, x, w, a] of [['skull', 1.4, 2.2, .8], ['bone-A', 2, 2.9, 2], ['bone-B', .8, 3, .4], ['ribcage', 2.9, 1.7, 1.2], ['bone-C', -4.4, .6, 1]]) put(n, cx + x, cz + w, a, 1, { up: .1, c: .5 }); for (let i = 0; i < 8; i++) put('stone-chunks-small', cx + .6 + Math.cos(i * .785) * .7, cz - .6 + Math.sin(i * .785) * .7, i, .42, stone); B.add(vent(3), cx + .6, H(cx, cz) - .22, cz - .6, 0, .55); lamp({ x: cx + .6, y: CAMP.h + 1.1, z: cz - .6, c: '#ff8a3a', p: 13, r: 9 }); lamp({ x: cx - 3.2, y: CAMP.h + 1.1, z: cz + 2.3, c: '#ffc070', p: 9, r: 7 }); smoke.push({ x: cx + .6, y: CAMP.h + .4, z: cz - .6, s0: .25, s1: 1.7, up: 7, life: 7, a: .34, dx: 2.4, c: '#8a7c80', n: 4 });
  put(book(), cx - 2.4, cz + 1.3, 2.7, 1, { up: .89 }); addChest(z, { id: 'ash:camp', x: cx + 7.4, z: cz - 6.4, a: -.7, kind: 'chest', loot: { arrow: 20, bandage: 3, cooked: 3, coin: 12 } });
  // рёбра великана над тропой к форту и череп
  const ax = -13.6, az = 60.6, bx = -31.5, bz = 62.3, ra = Math.atan2(bx - ax, bz - az), nR = 7; for (let i = 0; i < nR; i++) { const k = i / (nR - 1), w = 2.7 + Math.sin(k * 2.7 + .3) * 1, h = 3.3 + Math.sin(k * 2.6 + .35) * 1.6, x = ax + (bx - ax) * k, w1 = az + (bz - az) * k; if (i !== 4) put(ribs(w, h, 1), x, w1, ra + (r() - .5) * .1, 1, { up: -.25 }); else put(ribs(w, h * .55, 1), x, w1, ra, 1, { up: -.25 }); for (const s of [1, -1]) { const X = x + Math.cos(ra) * s * w * .97, Z = w1 - Math.sin(ra) * s * w * .97; col({ x: X, z: Z, r: .42, h: 2 }); clear.push([X, Z, 1.6]); } } put(skull(), -37.2, 67, 2.1, 1.35, { r: 1.5, up: -.1, c: 1.5 }); col({ x: -35.6, z: 65.9, r: 1.1, h: 2 });
  fort(z, put, col, lamp, smoke, stone, burnt);
  // гейзеры и сундук между ними
  GEYSERS.forEach(([x, w], i) => { put(geyser(i), x, w, i, 1.1, { up: -.06, c: 3 }); gy.push({ x, z: w, y: H(x, w), t: i * 1.37, i, h: 0 }); smoke.push({ x, y: H(x, w) + .5, z: w, s0: .3, s1: 1.5, up: 3.4, life: 3.6, a: .3, c: '#e8f4f6', n: 2 }); }); spouts = makeSpouts(z.group, GEYSERS.length); lamp({ x: 66, y: 6.6, z: 29, c: '#7af0ff', p: 6, r: 14 });
  addChest(z, { id: 'ash:geyser', x: CAGE[0], z: CAGE[1], a: .8, kind: 'chest', loot: { crystal: 4, essence: 4, mpotion: 2, coin: 14 } }); clear.push([...CAGE, 2]);
  // алтарь Бури на скале
  B.add(altar(), ALTAR.x, ALTAR.h - .12, ALTAR.z); col({ x: ALTAR.x, z: ALTAR.z, r: .95, h: 2 }); for (let i = 0; i < 6; i++) col({ x: ALTAR.x + Math.cos(i * PI / 3) * 3.45, z: ALTAR.z + Math.sin(i * PI / 3) * 3.45, r: .55, h: 5 }); deck({ x: ALTAR.x, z: ALTAR.z, r: 3.6, y: ALTAR.h + .16 }); deck({ x: ALTAR.x, z: ALTAR.z, r: 2.45, y: ALTAR.h + .47 }); clear.push([ALTAR.x, ALTAR.z, 7]); gem = new THREE.Mesh(stormGem(), mat({ glow: 1.7, rim: 1.4 })); z.group.add(gem); lamp({ x: ALTAR.x, y: ALTAR.h + 3.4, z: ALTAR.z, c: '#ffe27a', p: 26, r: 14, fl: .25 });
  // тайный островок
  addChest(z, { id: 'ash:islet', x: ISLET.x, z: ISLET.z - 1, a: 0, kind: 'chest-gold', loot: { ember: 10, obsidian: 6, mpotion: 2, coin: 20 } }); put(fang(21, 2.6, 1), ISLET.x - 1.9, ISLET.z - 1.4, 1, 1, { r: .6 }); put(fang(22, 2, 1), ISLET.x + 1.9, ISLET.z - 1.5, 2, 1, { r: .5 });
  // гнездо: обугленные ветви, яйца, сундук; плиты к нему поднимутся, когда лава уснёт
  B.add(nest(), NEST.x - 1.4, NEST.h - .1, NEST.z - 1); clear.push([NEST.x, NEST.z, 8]); const em = veins(mat({ rim: 1.8, soft: .3 }), .7, .13); eggs = new THREE.InstancedMesh(egg(), em, 4); eggs.castShadow = true; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(); [[-1.2, -1.4, 1.25, .2], [-2.5, -.6, 1.05, -.25], [-.3, -.1, 1.1, .3], [-1.9, .5, .9, .15]].forEach(([x, w, s, t], i) => eggs.setMatrixAt(i, M.compose(new THREE.Vector3(NEST.x + x, NEST.h + .1, NEST.z + w), Q.setFromEuler(E.set(t, i, -t)), new THREE.Vector3(s, s, s)))); eggs.frustumCulled = false; z.group.add(eggs); z.eggs = em; lamp({ x: NEST.x - 1, y: NEST.h + 2, z: NEST.z - .5, c: '#ff8a4a', p: 18, r: 11 });
  addChest(z, { id: 'ash:nest', x: NEST.x + 3.6, z: NEST.z + 1.2, a: .35, kind: 'chest-large-gold', lock: 'dragon', need: 'Сундук под охраной дракона', loot: { scale: 3, ember: 12, obsidian: 8, soul: 1, coin: 60 } });
  slabs = new THREE.InstancedMesh(slab(1.35, 1), fadeMat(), SLABS.length); slabs.castShadow = slabs.receiveShadow = true; slabs.frustumCulled = false; z.group.add(slabs); for (const [x, w] of SLABS) deckOff.push(deck({ x, z: w, r: 1.42, y: -9 }));
  // камни с надписями
  for (const n of NOTES) if (n.id !== 'camp') { const a = { fort: .2, altar: -.4, crater: -1.1 }[n.id]; put(tablet(), n.x, n.z, a, 1.05, { r: .6, c: 1.5 }); } z.notes = NOTES;
  // клыки: корона на северной кромке, частокол вокруг кольца лавы, одиночки по острову
  for (let i = 0; i < 11; i++) { const a = -PI + .1 + i / 10 * (PI - .2) + (r() - .5) * .12, R = 36.5 + r() * 4, x = V.x + Math.cos(a) * R, w = V.z + Math.sin(a) * R; if (Math.abs(x - NEST.x) < 6) continue; put(fang(30 + i, 9 + r() * 7), x, w, -a - PI / 2 + r() * .5, 1, { up: -2, c: 3 }); }
  for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283, x = V.x + Math.cos(a) * 25.2, w = V.z + Math.sin(a) * 25.2, h = H(x, w); if (h < RING.y + .9 || Math.sin(a) < -.93 || dist2(x, w, 26, -35) < 5 || lavaL(x, w) > 0 && Math.sin(a) > .72 && Math.abs(Math.cos(a)) < .5) continue; put(fang(50 + i, 3.4 + r() * 2.6, 1), x, w, -a - PI / 2, 1, { up: -.4, r: .9 }); }
  for (const [x, w, h] of [[-9, 80, 5], [27, 88, 4.2], [-46, 72, 5.5], [-55, 66, 4], [47, 66, 5], [40, 78, 3.6], [30, 38, 5.6], [22, 33, 3.8], [-22, 33, 5.2], [-30, 22, 4.4], [-52, 44, 3.6], [-84, 40, 6], [-92, 14, 5], [-95, -8, 4.2], [-66, -36, 5.4], [-90, -34, 6.2], [-88, -16, 4.6], [-70, -14, 4], [54, 4, 5.4], [64, 4, 4.6], [78, 42, 5], [90, 34, 4.4], [92, 10, 5.6], [74, -4, 4.6], [70, -40, 6.2], [58, -78, 5.6], [-46, -84, 6], [-2, -106, 6.6], [30, -100, 5], [-34, 86, 3.8], [12, 20, 4.4], [-24, 6, 5], [52, 50, 3.4]]) { if (H(x, w) < .4) continue; put(fang(80 + x + w, h, r() < .3), x + (r() - .5) * 2, w + (r() - .5) * 2, r() * 6.28, 1, { up: -.3, r: h * .21, h, c: 1.2 }); }
  // дымящие трещины
  for (const [x, w] of [[14, 42], [-20, 38], [27, 18], [-19, 14], [-26, -4], [48, -4], [55, -30], [-40, -30], [-4, 66], [38, 70], [-70, 46], [80, 26]]) { put(vent(x), x, w, r() * 6, 1, { up: -.1, r: .7, c: 1 }); smoke.push({ x, y: H(x, w) + .4, z: w, s0: .4, s1: 2.6, up: 9, life: 8, a: .4, dx: 3, dz: -1, c: '#85767a', g: .5, n: 3 }); lamp({ x, y: H(x, w) + 1, z: w, c: '#ff7a2a', p: 10, r: 8 }); }
  for (const [x, w] of [[-93, 66], [82, 91]]) smoke.push({ x, y: .4, z: w, sp: 9, s0: 1.8, s1: 7, up: 15, life: 9, a: .5, dx: 6, dz: -2, c: '#e6dcda', n: 8 });
  for (const R of RIVERS) for (let i = 1; i < R.length - 1; i += 2) if (R[i][3] > 0) lamp({ x: R[i][0], y: R[i][3] + 2, z: R[i][1], c: '#ff7a2a', p: 26, r: 14 }); lamp({ x: POOL.x, y: POOL.y + 2.4, z: POOL.z + 3, c: '#ff8a34', p: 34, r: 18 }); for (let i = 0; i < 6; i++) lamp({ x: V.x + Math.cos(i * PI / 3 + .3) * RING.r, y: RING.y + 2.2, z: V.z + Math.sin(i * PI / 3 + .3) * RING.r, c: '#ff7a2a', p: 30, r: 15 });
  B.build(z.group, fadeMat()); return smoke;
}

// Форт смотрителей: двор 20×20 м, ворота на юг, пролом на север
function fort(z, put, col, lamp, smoke, stone, burnt) {
  const { x: X, z: Q, h } = FORT, W = 9.8, s = 1.4, wall = (n, x, q, a, o) => { put(n, X + x, Q + q, a, s, { ...stone, y: h, up: -.2, ...o }); col({ x: X + x, z: Q + q, hx: 1.96, hz: .5, a, wall: true, h: 3.7 }); };
  ['wall-cracked', 'wall', 0, 'wall', 'wall-broken'].forEach((n, i) => n && wall(n, (i - 2) * 3.92, W, 0)); ['wall', 0, 'wall', 'wall-window-open', 'wall-cracked'].forEach((n, i) => n && wall(n, (i - 2) * 3.92, -W, 0)); ['wall-broken', 'wall', 'wall-window-open', 'wall', 'wall-cracked'].forEach((n, i) => { wall(n, W, (i - 2) * 3.92, -PI / 2); wall(['wall', 'wall-cracked', 'wall', 'wall-broken', 'wall'][i], -W, (i - 2) * 3.92, PI / 2); });
  for (const k of [1, -1]) { put('dungeon/pillar', X + k * 2.5, Q + W, 0, [1.45, 1.75, 1.45], { ...stone, y: h, up: -.2 }); col({ x: X + k * 2.5, z: Q + W, r: .85, wall: true, h: 4.5 }); put('torch-lit', X + k * 2.5, Q + W, 0, 1.6, { y: h + 4.9 }); lamp({ x: X + k * 2.5, y: h + 5.6, z: Q + W + .4, c: '#ff9a3a', p: 20, r: 13, fl: .2 }); put('banner-red', X + k * 5.8, Q + W, 0, 1.35, { y: h, up: .2 }); }
  put('banner-shield-red', X, Q - W, 0, 1.4, { y: h }); put('building-watchtower', X + W + .6, Q + W + .6, -2.4, 1.3, { r: 2.9, h: 6, c: 2, ...stone }); put('building-watchtower', X - W - .6, Q - W - .6, .7, 1.3, { r: 2.9, h: 6, c: 2, ...stone }); put('building-destroyed', X - W + 1.5, Q + W + 4.2, .5, 1.15, { r: 2.8, c: 1.5, ...burnt }); put('scaffold-frame-small', X + W - 1.8, Q - W + 1.6, 0, 1.2, { r: .8, ...burnt }); put('rubble-large', X - 5.6, Q - W - 1.6, .4, 1.1, { r: 1, ...stone }); put('rubble-half', X - 2.4, Q - W - 1.2, 2, 1, { r: .7, ...stone });
  put('cannon', X - 6.4, Q + 6, PI - .3, .95, { r: 1.4, tint: '#8a8088' }); put('cannon', X + 6.2, Q + 5.6, PI + .4, .95, { r: 1.4, tint: '#8a8088' }); put('cannonball-pallet', X - 8, Q + 2.6, .2, 1, { r: .75, tint: '#8a8088' }); put('weaponrack', X + 8.6, Q - .5, -PI / 2, 1.3, { r: .5 }); put('table-long-broken', X - 6.8, Q - 3.6, .5, 1.1, { r: .8, ...burnt }); put('crates-stacked', X + 7.6, Q - 6.6, .3, 1, { r: 1.1, ...burnt }); put('barrel-large', X - 8, Q - 7.8, 0, 1, { r: .7, ...burnt }); put('trunk-large-b', X + 4.6, Q - 8.3, 0, 1, { r: .6, ...burnt }); put('sword-shield-broken', X + 2.6, Q + 1.6, 1, 1.2, {}); for (const [n, x, w, a] of [['skull', -3.4, 4.6, 1], ['bone-A', -2.6, 5, 2], ['ribcage', 4.4, -3.8, 2], ['bone-B', 3.6, -3.2, 1]]) put(n, X + x, Q + w, a, 1, { up: .1 });
  smoke.push({ x: X - W + 1.5, y: h + 2.4, z: Q + W + 4.2, s0: .6, s1: 3.6, up: 13, life: 9, a: .5, dx: 4, c: '#5a4c50', g: .6, n: 5 }); lamp({ x: X, y: h + 3, z: Q - 5.6, c: '#ffb050', p: 7, r: 12 });
  addChest(z, { id: 'ash:fort', x: X, z: Q - 7.9, a: 0, kind: 'chest-large-gold', lock: 'ashfort', need: 'Сундук прикован к стражу форта', loot: { ingot: 8, obsidian: 8, ember: 6, potion: 2, coin: 40 } });
}

// ---------- кнопки действий
export function placesInteract(p) {
  for (const n of NOTES) if (dist2(p.x, p.z, n.x, n.z) < 2.3) return { t: n.id === 'camp' ? 'Прочитать дневник' : 'Прочитать надпись', f: () => { S.flags['ash_' + n.id] = 1; G.ui.dialog(n.n, n.t); } };
  if (dist2(p.x, p.z, ALTAR.x, ALTAR.z) < 2.6 && !S.spells.storm && !zap) return { t: 'Коснуться алтаря', f: () => { zap = 2.6; p.rot = Math.atan2(ALTAR.x - p.x, ALTAR.z - p.z); p.rig.shot('Interact', { speed: .8 }); sfx.altar(); G.cine({ x: ALTAR.x, z: ALTAR.z, y: ALTAR.h + 3, dist: 13, pitch: .24, yaw: G.cam.yaw, t: 2.3 }); } };
}
function strike() { const { x, z, h } = ALTAR, a = rand(6.28), X = x + Math.cos(a) * rand(6), Z = z + Math.sin(a) * rand(6); vfx.beam({ x: X, y: h + 24, z: Z }, { x, y: h + 2.6, z }, '#ffe45a', .3, 2.6); flash(x, h + 4, z, '#fff2a8', 150, 26, .25); spark(x, h + 2.6, z, '#ffe98a', { n: 16, v: 5, up: 4, s: .5, l: .5, g: 6 }); sfx.zap(); quake(.45); }

export function updatePlaces(z, dt, time, calm) {
  const p = G.player; if (z.boat) { z.boat.position.y = Math.sin(time * 1.1) * .07; z.boat.rotation.set(Math.sin(time * .9) * .04, .2, Math.sin(time * 1.3) * .05); }
  // алтарь: камень парит, молнии при касании
  gem.position.set(ALTAR.x, ALTAR.h + 2.85 + Math.sin(time * 1.4) * .16, ALTAR.z); gem.rotation.y = time * (zap ? 9 : .8); if (dist2(p.x, p.z, ALTAR.x, ALTAR.z) < 34 && Math.random() < dt * (S.spells.storm ? .5 : 1.6)) { const a = Math.floor(rand(6)) * PI / 3, H = Math.round(a / (PI / 3)) % 2 ? 4.4 : 5.4; vfx.beam({ x: ALTAR.x + Math.cos(a) * 2.35, y: ALTAR.h + H - .1, z: ALTAR.z + Math.sin(a) * 2.35 }, gem.position, '#ffe45a', .16, .7); }
  if (zap > 0) { const b = Math.floor(zap / .3); zap -= dt; if (Math.floor(zap / .3) !== b && zap > .5) strike(); if (zap <= 0) { zap = 0; S.spells.storm = 1; S.spell = 'storm'; strike(); vfx.wave(ALTAR.x, ALTAR.z, 9, '#ffe45a', .8); spark(p.x, p.y + 1, p.z, '#ffe98a', { n: 40, v: 3, up: 3.5, s: .4, l: 1.1 }); quake(1); buzz(160); sfx.level(); G.ui.title('Буря', 'Новая стихия посоха'); if (!S.gear.staff) setTimeout(() => G.ui.toast('Чтобы звать молнии, нужен посох'), 2600); G.ui.refresh(); G.save(); } }
  // гейзеры: булькают, предупреждают кругом, бьют столбом кипятка
  const nearG = dist2(p.x, p.z, 66, 29) < 34; spouts.count = 0; if (nearG) for (const g of gy) {
    const t0 = g.t; g.t += dt; const P = 5.4, c = g.t % P, was = t0 % P; if (was < 3.1 && c >= 3.1) { ring(g.x, g.z, 2.5, 1, '#ff7a3a'); g.warn = 1; } if (c > 3.1 && c < 4.1 && Math.random() < dt * 30) spark(g.x + rand(-.7, .7), g.y + .5, g.z + rand(-.7, .7), '#c8fbff', { up: 2.4, v: .5, s: .22, l: .5, g: 4 });
    if (was < 4.1 && c >= 4.1) { sfx.geyser(g.x, g.z); if (dist2(p.x, p.z, g.x, g.z) < 16) quake(.3); area({ x: g.x, z: g.z, r: 2.2, dmg: 45, kb: 1.6 }); burst(g.x, g.y + .6, g.z, '#e8d9b4', 9, 6, .1); vfx.wave(g.x, g.z, 3, '#bff6ff', .4); }
    const on = c >= 4.1 ? Math.min(1, (c - 4.1) / .12) * clamp((P - c) / .35) : 0; if (on && !p.dead && !p.rolling && dist2(p.x, p.z, g.x, g.z) < 2.15) G.hurt(26, g.x, g.z); if (on && Math.random() < dt * 40) spark(g.x + rand(-1, 1), g.y + rand(3, 7), g.z + rand(-1, 1), '#d8fbff', { up: 1, v: 3, s: .3, l: .7, g: 9 }); if (on > .01) spouts.setMatrixAt(spouts.count++, _m.compose(_v.set(g.x, g.y + .2, g.z), _q.identity(), _s.set(1.15, 7.5 * on, 1.15)));
  } spouts.instanceMatrix.needsUpdate = true;
  // после победы лава у гнезда застывает плитами
  up = damp(up, calm > .5 ? 1 : 0, 2.6, dt); if (slabs.k !== up) { slabs.k = up; slabs.visible = up > .02; SLABS.forEach(([x, w], i) => { const y = RING.y - 1.3 + up * 2.05 + i * .06; slabs.setMatrixAt(i, _m.compose(_v.set(x, y, w), _q.identity(), _s.setScalar(1))); deckOff[i].y = y > RING.y + .35 ? y : -9; }); slabs.instanceMatrix.needsUpdate = true; }
  z.eggs.vein.value = .7 + Math.sin(time * 1.3) * .3 + calm * .5; for (const n of NOTES) if (!S.flags['ash_' + n.id] && dist2(p.x, p.z, n.x, n.z) < 20 && Math.random() < dt * 5) spark(n.x + rand(-.5, .5), z.heightAt(n.x, n.z) + rand(.6, 1.7), n.z + rand(-.5, .5), '#ffd27a', { up: .7, v: .15, s: .16, l: 1.4 });
}
export const enterPlaces = calm => { zap = 0; up = calm; slabs.k = -1; };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
