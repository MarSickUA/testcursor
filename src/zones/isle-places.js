// Места для прогулок на первом острове: круг камней с благословением, старая мельница, вышка с видом на остров
import { THREE, G, clamp, damp, rng, rand, dist2, noise, geo, p, merge, mesh, mat } from '../core.js';
import { Batch, fadeMat, part, prop } from '../assets.js';
import { addChest } from '../props.js';
import { S, BLESS, bless } from '../data.js';
import { spark, quake, buzz } from '../fx.js';
import { flash } from '../lamps.js';
import { vfx } from '../vfx.js';
import { sfx } from '../audio.js';
import { env } from '../sky.js';

export const STONES = { x: 88, z: 16, h: 3.6 }, MILL = { x: 9, z: -39, h: 4 }, TOWER = { x: 52, z: -72, h: 4.4 };
export const PLACES = [STONES, MILL, TOWER]; let runes, crys, blades, fallen, H;
const RN = 7, say = (n, t, c = [], bye) => G.ui.dialog(n, t, c, null, { bye });

export function buildPlaces(z) {
  H = (x, q) => z.terrain.heightAt(x, q); const B = new Batch(30), put = (n, x, q, a = 0, s = 1, R, y = 0, o) => { B.add(n, x, H(x, q) + y, q, a, s, o); if (R) z.colliders.add({ x, z: q, r: R, h: 2.5 }); };
  // круг камней: семь менгиров с рунами, в середине плита с кристаллом
  { const { x: X, z: Q } = STONES, L = [], RU = [], y0 = H(X, Q); for (let i = 0; i < RN; i++) { const a = i / RN * 6.283 + .3, x = Math.sin(a) * 5.4, q = Math.cos(a) * 5.4, y = H(X + x, Q + q) - y0, h = 1.25 + noise(i * 3.7, 9) * .55; L.push(p(geo.ico(1, 2), '#5c5a68', [x, y + h * .95, q], [.06 * (i % 3 - 1), a, .05 * (i % 2)], [.72, h * 1.25, .42], { top: '#c4c0bc', jit: .32, flat: true, seed: i * 5 }), p(geo.sph(.5, 8, 5), '#4f8a3c', [x, y + h * 2.02, q], [0, a, 0], [1.05, .3, .75], { top: '#8dc650' }), p(geo.ico(.6, 1), '#5c5a68', [x * 1.08, y + .1, q * 1.08], [0, i, 0], [1.4, .5, 1], { top: '#a8a49e', jit: .4, flat: true, seed: i })); const nx = -Math.sin(a), nz = -Math.cos(a); for (let k = 0; k < 4; k++) RU.push(p(geo.box(.07 + (k % 2) * .16, k % 2 ? .06 : .2, .05, .02), '#6fe8ff', [x + nx * .44 + Math.cos(a) * ((k % 3) - 1) * .11, y + h * (.75 + k * .24), q + nz * .44 - Math.sin(a) * ((k % 3) - 1) * .11], [0, a, (k * 1.7 + i) % 1.2 - .6], [1, 1, 1], { glow: 1 })); z.colliders.add({ x: X + x, z: Q + q, r: .8, h: 3 }); }
    L.push(p(geo.cyl(1.3, 1.5, .4, 9), '#5c5a68', [0, .14, 0], [0, .3, 0], [1, 1, 1], { top: '#bdb8b2', jit: .1, flat: true }), p(geo.cyl(.62, .8, .55, 8), '#5c5a68', [0, .5, 0], [0, 0, 0], [1, 1, 1], { top: '#cfcac4', jit: .16, flat: true })); const o = mesh(L, mat({ fade: true, rim: .9 }), z.group); o.position.set(X, y0, Q); runes = mesh(RU, mat({ rim: .2, glow: 2.4, dis: true }), z.group); runes.position.copy(o.position); runes.castShadow = false;
    crys = mesh([p(geo.oct(.34), '#5fd8ff', [0, 0, 0], [0, 0, 0], [.75, 1.4, .75], { glow: .8, top: '#e8fbff' })], mat({ glow: 1.6 }), z.group); crys.position.set(X, y0 + 1.5, Q); z.colliders.add({ x: X, z: Q, r: .9, h: 1 }); z.lamps.push(crys.lamp = { x: X, y: y0 + 1.6, z: Q, c: '#6fe8ff', p: 10, r: 9, fl: .06 }); }
  // мельница: крылья крутятся, рядом поле, тюки и забор
  { const { x: X, z: Q } = MILL, r = rng(91), s = 1.5, fan = part('building-windmill', FAN); put('building-windmill', X, Q, .5, s, 2.6, 0, { without: FAN }); blades = new THREE.Group(); const f = new THREE.Mesh(fan.geo, fadeMat()); f.castShadow = true; blades.add(f); blades.f = f; blades.rotation.y = .5; f.scale.setScalar(s); blades.position.set(X + (fan.pos.x * Math.cos(.5) + fan.pos.z * Math.sin(.5)) * s, H(X, Q) + fan.pos.y * s, Q + (-fan.pos.x * Math.sin(.5) + fan.pos.z * Math.cos(.5)) * s); z.group.add(blades);
    // пока Марта не получила доски (задание mill), крылья лежат у стены
    fallen = new THREE.Mesh(fan.geo, fadeMat()); fallen.castShadow = fallen.receiveShadow = true; fallen.scale.setScalar(s); fallen.position.set(X - 3.6, H(X - 3.6, Q - 1.2) + 1.9, Q - 1.2); fallen.rotation.set(-.32, -1.05, .5, 'YXZ'); z.group.add(fallen);
    const stalk = merge([...Array(5)].flatMap((_, i) => { const a = i * 1.26, x = Math.sin(a) * .13, q = Math.cos(a) * .13; return [p(geo.cyl(.014, .02, .75, 4), '#a08a3a', [x, .37, q], [q * .5, 0, -x * .5], [1, 1, 1], { sway: .4 }), p(geo.sph(.05, 5, 4), '#d8a83e', [x * 1.4, .8, q * 1.4], [q * .5, 0, -x * .5], [1, 2.6, 1], { top: '#ffe08a', sway: .6 })]; }));
    const W = new Batch(30); for (let i = 0; i < 9; i++) for (let k = 0; k < 6; k++) if (r() > .1) { const x = X + 6 + i * .85 + (r() - .5) * .2, q = Q - 1 + k * .95 + (r() - .5) * .2; W.add(stalk, x, H(x, q) - .03, q, r() * 6, .95 + r() * .35); } W.build(z.group, mat({ wind: true, soft: .3 }), { cast: false });
    for (const [n, x, q, a, sc, R] of [['haybale', 4.4, 4.8, .4, 1, .7], ['haybale', 5.6, 5.6, 1.3, 1, .7], ['haybale', 5, 5.2, .9, .9, 0], ['sack', 1.8, 4, .4, 1.4], ['sack', 2.5, 4.3, 1.9, 1.4], ['cart', -5.2, 3.6, 2.3, .85, 1.5], ['barrel', -1.6, 4.1, 0, 1, .45], ['crate-a-big', -2.6, 3.9, .3, 1, .5], ['wheelbarrow', 4.6, -4.4, 2, 1, .6]]) put(n, X + x, Q + q, a, sc, R, n === 'haybale' && !R ? .72 : 0);
    addChest(z, { id: 'mill', x: X - .4, z: Q + 5.4, a: .3, loot: { cooked: 3, arrow: 15, coin: 12, ingot: 3 } }); }
  // вышка на северном берегу
  { const { x: X, z: Q } = TOWER; put('building-watchtower', X, Q, .4, 1.7, 2.7); for (const [n, x, q, a, s, R] of [['crate-long-a', 4, 2.2, .5, 1, .6], ['barrel', 4.6, .6, 0, 1, .45], ['bucket-arrows', 3.4, -2, 0, 1.1, .3], ['flag', -3.6, 3, 0, 1.3, .2], ['weaponrack', -4, .4, 1.4, 1.1, .4]]) put(n, X + x, Q + q, a, s, R); addChest(z, { id: 'tower', x: X - 2.6, z: Q - 4, a: 2.6, loot: { arrow: 20, bandage: 2, coin: 10, hide: 3 } }); }
  B.build(z.group, fadeMat());
}
const FAN = 'building_windmill_top_fan_blue';
export function placesInteract(q) {
  if (dist2(q.x, q.z, STONES.x, STONES.z) < 2.6) return { t: 'Коснуться камня', f: () => { const on = S.bless?.day === S.day && BLESS[S.bless.k]; if (on) return say('Круг камней', [`Камни уже ответили: ${on.n.toLowerCase()}, ${on.d}. Приходи на рассвете.`]); say('Круг камней', [`Руны теплеют под ладонью. Камни дадут одно до рассвета. ${Object.values(BLESS).map(b => `${b.n}: ${b.d}`).join('. ')}.`], Object.entries(BLESS).map(([k, b]) => ({ t: b.n, f: () => pray(k) })), 'Уйти'); } };
  if (dist2(q.x, q.z, TOWER.x, TOWER.z) < 4.6) return { t: 'Подняться на вышку', f: look };
  if (dist2(q.x, q.z, MILL.x + 2.2, MILL.z + 4) < 2.2) return { t: 'Прочитать записку', f: () => say('Записка мельника', ['«Опять волки. Третью овцу за неделю утащили в глухой лес к западу, к старым валунам.»', '«Видел их вожака: белый, ростом с телёнка. Воет, и вся стая сбегается. Пока он жив, муку никто не повезёт.»']) };
}
function pray(k) { S.bless = { k, day: S.day }; const y = crys.position.y, c = BLESS[k].c; sfx.altar(); sfx.level(); quake(.4); buzz(60); flash(STONES.x, y + 1, STONES.z, c, 110, 20, .9); vfx.wave(STONES.x, STONES.z, 8, c, .8); for (let i = 0; i < 46; i++) { const a = rand(6.28); spark(STONES.x + Math.sin(a) * 5, y - .8 + rand(0, 1.6), STONES.z + Math.cos(a) * 5, c, { v: .4, up: 2.2, s: .3, l: 1.5 }); } G.player.rig.shot('Ranged_Magic_Raise', { speed: 1.4 }); G.ui.title(BLESS[k].n, BLESS[k].d + ' до рассвета'); G.save(); G.ui.refresh(); }
function look() { const first = !S.flags.tower; S.flags.tower = 1; if (first) G.addXp(40); G.cine({ x: TOWER.x - 14, z: TOWER.z + 22, y: TOWER.h + 9, dist: 34, pitch: .3, yaw: 2.7, spin: .32, t: 6.5, far: true }).then(() => { const n = Object.keys(S.chests).filter(k => /^(\d+|mill|tower)$/.test(k)).length; G.ui.toast(`С вышки видно весь остров. Сундуков найдено: ${n} из 10`); }); }
export function updatePlaces(dt, time) {
  blades.visible = !!S.side.mill?.done; fallen.visible = !blades.visible; blades.f.rotation.z -= dt * (.5 + env.wind * .5 || .7); const on = S.bless?.day === S.day, n = env.night; crys.rotation.y += dt * (on ? 2 : .6); crys.position.y += (H(STONES.x, STONES.z) + 1.5 + Math.sin(time * 1.3) * .1 - crys.position.y) * .1; runes.material.lit(.35 + n * .7 + (on ? .5 : 0) + Math.sin(time * 1.7) * .12); crys.lamp.p = 6 + n * 14; const q = G.player; if (!q || G.title) return; if (dist2(q.x, q.z, STONES.x, STONES.z) < 24 && Math.random() < dt * 7) spark(STONES.x + rand(-5, 5), crys.position.y + rand(-1.2, 1), STONES.z + rand(-5, 5), '#8ff0ff', { v: .1, up: .5, s: .16, l: 1.8 });
  if (on && Math.random() < dt * 4) spark(q.x + rand(-.4, .4), q.y + rand(.1, 1.2), q.z + rand(-.4, .4), BLESS[S.bless.k].c, { v: .1, up: .8, s: .15, l: .8 });
}
