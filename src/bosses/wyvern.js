// Дракон Пепельного острова. Модель из набора перекрашена, рога, шипы и железный ошейник приварены к той же сетке; позы (сон, пике, взмах) накладываются поверх клипов
import { THREE, G, clamp, lerp, damp, smooth, angDiff, rand, pick, dist2, noise, geo, p as part, merge } from '../core.js';
import { heightAt } from '../zone.js';
import { defMob, MOBS, FLY, mobs, spawnMob, windup } from '../mobs.js';
import { shoot } from '../combat.js';
import { S } from '../data.js';
import { ring, burst, spark, quake, buzz, text } from '../fx.js';
import { vfx } from '../vfx.js';
import { flash } from '../lamps.js';
import { sfx } from '../audio.js';
import { V, NEST } from '../zones/ash-map.js';
import { limb } from '../zones/ash-flora.js';
import { veins } from '../zones/ash-mobs.js';
import { flame, flames, puddle, sign } from '../zones/ash-fire.js';
const PI = Math.PI, up = new THREE.Vector3(0, 1, 0);

// ---------- внешность. Координаты деталей даны в позе крепления, метры при размере модели 1.5
const horn = (P, R, o) => limb(P, R, { s: 6, c: '#3b2a2c', top: '#f2dfbe', flat: true, ...o }), both = f => [1, -1].flatMap(s => f(s)), spike = (a, b, r) => limb([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + .03, (a[2] + b[2]) / 2], b], [r, r * .66, 0], { s: 4, c: '#3b2a2c', top: '#e2c79c', flat: true });
const link = (pos, rot, r = .2) => part(new THREE.TorusGeometry(r, .055, 5, 8), '#4a4654', pos, rot, [1, 1.35, 1], { top: '#a7a2b4', flat: true });
const PARTS = () => ({
  Face: [...both(s => [horn([[s * .4, 5.12, 1.2], [s * .66, 5.6, .72], [s * .82, 5.95, .05], [s * .7, 6.12, -.72]], [.2, .17, .11, 0]), horn([[s * .64, 4.7, 1.2], [s * .98, 4.72, .78], [s * 1.2, 4.9, .3]], [.13, .1, 0]), horn([[s * .6, 4.2, 1.4], [s * .84, 3.98, 1.06], [s * .92, 3.86, .72]], [.1, .075, 0]), limb([[s * .8, 5.13, 1.56], [s * .7, 5.02, 1.92], [s * .4, 4.82, 2.2]], [.09, .13, .03], { s: 5, c: '#2c0810', top: '#7c1a1e', flat: true }), part(geo.sph(.13, 8, 6), '#160307', [s * .672, 4.76, 1.93], [0, s * .86, 0], [.3, 1.3, .36]), part(geo.sph(.07, 6, 5), '#ff9a3a', [s * .2, 4.43, 2.65], [0, s * .3, s * .5], [1.3, .8, .7], { glow: 1 }),
    limb([[s * .73, 4.36, 1.42], [s * .7, 4.2, 1.7], [s * .4, 4.12, 2.62], [0, 4.13, 2.71]], [.02, .04, .04, .03], { s: 4, c: '#1a0307', top: '#1a0307' }), ...[[.68, 1.82, .15], [.6, 2.1, .12], [.52, 2.34, .12], [.4, 2.62, .19], [.16, 2.71, .11]].map(([x, z, h], i) => part(geo.cone(.05, h, 4), '#e8d4b0', [s * x, 4.12 - h * .3, z], [PI, 0, s * -.12], [1, 1, 1], { top: '#fff4dc', flat: true }))]), horn([[0, 5.3, 1.35], [0, 5.62, 1.08], [0, 5.82, .7]], [.13, .1, 0]), horn([[0, 5.12, 1.72], [0, 5.34, 1.62], [0, 5.5, 1.42]], [.09, .07, 0])],
  Nose: [horn([[0, 4.5, 2.48], [0, 4.78, 2.56], [0, 5, 2.44]], [.1, .075, 0])],
  Neck: [spike([0, 4.1, .46], [0, 4.5, .02], .14), part(new THREE.TorusGeometry(.66, .11, 6, 14), '#3d3a48', [0, 3.9, .84], [PI / 2 - .5, 0, 0], [1, 1, 1], { top: '#9c97aa', flat: true }), ...[-2, -1, 0, 1, 2].map(i => part(new THREE.BoxGeometry(.13, .15, .1), '#6fe6ff', [Math.sin(i * .6) * .73, 3.9 - Math.cos(i * .6) * .34, .84 + Math.cos(i * .6) * .63], [.5, i * .6, 0], [1, 1, 1], { glow: 1 }))],
  Body: [spike([0, 3.62, -.02], [0, 4.02, -.5], .16), spike([0, 3.2, -.34], [0, 3.5, -.92], .17), spike([0, 2.72, -.5], [0, 2.92, -1.08], .15), link([0, 3.2, 1.36], [0, 0, 0]), link([0, 2.86, 1.4], [0, PI / 2, .1]), link([.03, 2.54, 1.36], [0, .2, .2])],
  Tail2: [spike([0, 3.02, -.92], [0, 3.4, -1.32], .14)], Tail3: [spike([0, 2.2, -1.62], [0, 2.42, -2.16], .12)], Tail4: [spike([0, 1.42, -1.66], [0, 1.42, -2.2], .1), part(geo.oct(.5), '#e2c79c', [0, .12, -.98], [-.5, 0, 0], [.95, 1.35, .2], { top: '#3b2a2c', flat: true })],
});
let dragonG; function dragonGeo(o, sc) {
  const B = o.skeleton.bones, R0 = B[0].matrixWorld.clone().multiply(o.skeleton.boneInverses[0]).premultiply(new THREE.Matrix4().makeScale(1 / sc, 1 / sc, 1 / sc)), inv = R0.clone().invert(), g0 = o.geometry, v = new THREE.Vector3(), w = new THREE.Vector3(), c0 = g0.attributes.color, q0 = g0.attributes.position, n0 = q0.count, C = {}; for (const [k, h] of Object.entries({ lo: '#4a0a16', hi: '#b0241c', arm: '#6e1320', memA: '#b8371a', memB: '#ff9a3c', bel: '#ffb44a', claw: '#2a1a1e', clawT: '#e8d4b0', back: '#33070f', chin: '#d86a2a' })) C[k] = new THREE.Color(h);
  const extra = Object.entries(PARTS()).map(([b, L]) => [B.findIndex(x => x.name === b), merge(L).applyMatrix4(inv)]), n = n0 + extra.reduce((s, e) => s + e[1].attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), Q = new Float32Array(n * 4), J = new Uint16Array(n * 4), W = new Float32Array(n * 4), I = [...g0.index.array], c = new THREE.Color();
  P.set(q0.array); N.set(g0.attributes.normal.array); J.set(g0.attributes.skinIndex.array); W.set(g0.attributes.skinWeight.array);
  for (let i = 0; i < n0; i++) { v.fromBufferAttribute(q0, i).applyMatrix4(R0); const r = c0.getX(i), x = Math.abs(v.x); let a = 1; if (r > .2) { c.copy(C.bel); a = .55; } else if (r > .03) { c.copy(C.lo).lerp(C.hi, clamp((v.y - 1.4) / 3.4) * .75 + smooth(.8, 2.4, v.z) * .35 + (noise(v.x * 3 + 9, v.y * 3 + v.z * 2 + 9) - .5) * .5); w.fromBufferAttribute(g0.attributes.normal, i).transformDirection(R0); c.lerp(C.back, smooth(.35, .95, w.y) * .8 * smooth(.9, .3, x)).lerp(C.chin, smooth(-.3, -.95, w.y) * (v.y > 3.6 && x < .8 ? .75 : .35)); if (x > .95 && v.y > 3.3) c.lerp(C.arm, .7); } else if (r > .009) { const k = smooth(3.2, 5.6, v.y) * .55 + smooth(.8, 2.5, x) * .45; c.copy(C.memA).lerp(C.memB, k); a = .8 - k * .2; } else c.copy(C.claw).lerp(C.clawT, v.y < .45 || v.z > 1.2 ? .8 : .15); Q.set([c.r, c.g, c.b, a], i * 4); }
  let k = n0; for (const [b, g] of extra) { const m = g.attributes.position.count; P.set(g.attributes.position.array, k * 3); N.set(g.attributes.normal.array, k * 3); Q.set(g.attributes.color.array, k * 4); for (let i = 0; i < m; i++) { J[(k + i) * 4] = b; W[(k + i) * 4] = 1; I.push(k + i); } k += m; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(Q, 4)); g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); g.setIndex(I); return g;
}

// ---------- позы: направления костей в осях дракона для левой стороны (правая зеркальна), наклон тела, голова
const WING = {
  fold: [[.4, .45, -.8], [.2, .1, -.97], [0, -.25, -.97], [-.1, -.5, -.86]], dive: [[.85, .15, -.5], [.7, 0, -.7], [.5, -.05, -.86], [.35, -.05, -.93]], up: [[.55, .83, -.1], [.45, .88, -.1], [.35, .9, -.25], [.45, .75, -.5]],
  down: [[.9, -.15, .4], [.8, -.45, .4], [.65, -.7, .3], [.5, -.85, .1]], wide: [[.9, .35, -.25], [.92, .35, -.15], [.88, .1, -.45], [.7, -.35, -.6]], droop: [[.8, .1, -.55], [.85, -.3, -.4], [.6, -.45, -.65], [.4, -.35, -.85]],
}, LEGS = [[.5, -.25, .82], [.1, -.35, -.93], [0, -.45, .9]], CURL = [[0, -.12, -1], [.45, -.08, -.88], [.92, -.02, -.3], [.8, 0, .6]];
const _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _t = new THREE.Quaternion(), _g = new THREE.Quaternion(), _v = new THREE.Vector3(), _e = new THREE.Euler();
const local = (b, q, k) => { b.parent.getWorldQuaternion(_p); _q.copy(_p).invert().multiply(_g).multiply(q); b.quaternion.slerp(_q, k); }; // q: поворот кости в осях дракона
const aim = (b, d, s, k) => { if (b && k > .003) local(b, _t.setFromUnitVectors(b.dir, _v.set(d[0] * s, d[1], d[2]).normalize()).multiply(b.rest), k); };
const turn = (b, x, y, z, k = 1) => { b.getWorldQuaternion(_t); _q.copy(_g).invert().multiply(_t); _t.setFromEuler(_e.set(x * k, y * k, z * k, 'YXZ')).multiply(_q); local(b, _t, 1); };
function pose(m, dt) {
  const B = m.R.bones, P = m.ps, T = m.want; for (const k in P) P[k] = damp(P[k], T[k] || 0, k === 'up' || k === 'down' ? 9 : k === 'lean' || k === 'dive' ? 5 : 4, dt); m.g.getWorldQuaternion(_g);
  m.R.body.position.y = -1.3 * m.sc * P.lie; if (Math.abs(P.lean) > .01) turn(B.BodyRoot, P.lean, 0, P.bank); if (P.coil > .01) turn(B.Body, 0, P.coil * .95, 0); for (const [k, W] of Object.entries(WING)) if (P[k] > .01) for (const [n, s] of [['L', 1], ['R', -1]]) W.forEach((d, i) => aim(B[`Wing${i + 1}${n}`], d, s, P[k]));
  if (P.lie > .01) for (const [n, s] of [['L', 1], ['R', -1]]) LEGS.forEach((d, i) => aim(B[['UpperLeg', 'LowerLeg', 'Feet'][i] + n], d, s, P.lie)); if (P.curl > .01) CURL.forEach((d, i) => aim(B['Tail' + (i + 1)], d, 1, P.curl)); if (P.rear) turn(B.Neck, -P.rear * .5, 0, 0);
  if (P.neck > .01) aim(B.Neck, [Math.sin(m.hy) * .35, m.nk ?? -.1, .95], 1, P.neck); if (P.head > .01) local(B.Head, _t.setFromEuler(_e.set(m.hx, m.hy, m.hz || 0, 'YXZ')).multiply(B.Head.rest), P.head);
}
function dress(m) {
  const R = m.R, o = R.meshes.find(q => q.isSkinnedMesh), e = R.meshes.find(q => !q.isSkinnedMesh); R.obj.updateMatrixWorld(true); for (const n in R.bones) { const b = R.bones[n]; b.rest = b.getWorldQuaternion(new THREE.Quaternion()); b.dir = up.clone().applyQuaternion(b.rest); } o.geometry = dragonG ??= dragonGeo(o, m.sc); veins(R.m, .5, .1, .8); m.eyes = e; e.castShadow = false; const ec = e.geometry.attributes.color; if (!e.geometry.dragon) { const a = new Float32Array(ec.count * 3); for (let i = 0; i < ec.count; i++) a.set(ec.getY(i) > .01 ? [1.5, .72, .08] : [.07, .012, .018], i * 3); e.geometry.setAttribute('color', new THREE.BufferAttribute(a, 3)); e.geometry.dragon = 1; } e.material = m.eyeM = new THREE.MeshBasicMaterial({ vertexColors: true });
  Object.assign(m, { ps: { fold: 0, dive: 0, up: 0, down: 0, wide: 0, droop: 0, lean: .4, bank: 0, lie: 0, curl: 0, neck: 0, head: 0, rear: 0, coil: 0 }, want: {}, hx: 0, hy: 0, vx: 0, vz: 0 }); const u = R.update.bind(R), L = Object.values(R.bones); for (const b of L) b.q0 = b.quaternion.clone(); R.update = dt => { for (const b of L) b.quaternion.copy(b.q0); u(dt); for (const b of L) b.q0.copy(b.quaternion); pose(m, dt); }; // клип пишет только свои кости, поэтому его поза хранится отдельно от наложенной
}
export const dev = { pose, dress, WING };

const A = { x: V.x, z: V.z, r: 13.4, h: V.h };
defMob('wyvern', {
  n: 'Пепельный дракон', boss: true, zoom: 1.2, rig: 'wyvern', k: 1.12, look: { rim: 1.9, dis: '#ffb04a' }, c: FLY, hp: 4200, dmg: 34, spd: 7, r: 2, h: 5.2, alt: 3.4, see: 99, xp: 600, fx: '#ff8a3a', res: { fire: .35 }, weak: { ice: 1.25, storm: 1.1 }, loot: [['scale', 5, 5], ['ember', 10, 10], ['coin', 80, 80], ['soul', 1, 1]],
  init: dress, ai(m, d, dt) { },
});
export function spawnDragon() { }
