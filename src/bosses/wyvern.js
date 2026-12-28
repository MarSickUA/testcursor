// Дракон Пепельного острова. Модель из набора перекрашена, рога, шипы и железный ошейник приварены к той же сетке; позы (сон, пике, взмах) накладываются поверх клипов
import { THREE, G, clamp, lerp, damp, smooth, angDiff, rand, pick, dist2, noise, geo, p as part, merge } from '../core.js';
import { defMob, MOBS, FLY, mobs, spawnMob, face } from '../mobs.js';
import { shoot, field } from '../combat.js';
import { Rig } from '../rig.js';
import { S } from '../data.js';
import { ring, burst, spark, quake, buzz } from '../fx.js';
import { vfx } from '../vfx.js';
import { flash } from '../lamps.js';
import { sfx } from '../audio.js';
import { V, NEST } from '../zones/ash-map.js';
import { limb } from '../zones/ash-flora.js';
import { veins } from '../zones/ash-lava.js';
import { flame, flames, puddle, sign, clearSigns, fireball, meteor } from '../zones/ash-fire.js';
const PI = Math.PI, up = new THREE.Vector3(0, 1, 0);

// ---------- внешность. Координаты деталей даны в позе крепления, метры при размере модели 1.5
const horn = (P, R, o) => limb(P, R, { s: 6, c: '#3b2a2c', top: '#f2dfbe', flat: true, ...o }), both = f => [1, -1].flatMap(s => f(s)), spike = (a, b, r) => limb([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + .03, (a[2] + b[2]) / 2], b], [r, r * .66, 0], { s: 4, c: '#3b2a2c', top: '#e2c79c', flat: true });
const link = (pos, rot, r = .2) => part(new THREE.TorusGeometry(r, .055, 5, 8), '#4a4654', pos, rot, [1, 1.35, 1], { top: '#a7a2b4', flat: true });
const PARTS = () => ({
  Face: [...both(s => [horn([[s * .4, 5.12, 1.2], [s * .66, 5.6, .72], [s * .82, 5.95, .05], [s * .7, 6.12, -.72]], [.2, .17, .11, 0]), horn([[s * .64, 4.7, 1.2], [s * .98, 4.72, .78], [s * 1.2, 4.9, .3]], [.13, .1, 0]), horn([[s * .6, 4.2, 1.4], [s * .84, 3.98, 1.06], [s * .92, 3.86, .72]], [.1, .075, 0]), limb([[s * .8, 5.13, 1.56], [s * .7, 5.02, 1.92], [s * .4, 4.82, 2.2]], [.09, .13, .03], { s: 5, c: '#2c0810', top: '#7c1a1e', flat: true }), part(geo.sph(.13, 8, 6), '#160307', [s * .672, 4.76, 1.93], [0, s * .86, 0], [.3, 1.3, .36]), part(geo.sph(.055, 6, 5), '#c83c0c', [s * .19, 4.44, 2.655], [0, s * .3, s * .6], [1.25, .7, .7], { glow: .7 }),
    limb([[s * .73, 4.36, 1.42], [s * .7, 4.2, 1.7], [s * .4, 4.12, 2.62], [0, 4.13, 2.71]], [.02, .04, .04, .03], { s: 4, c: '#1a0307', top: '#1a0307' }), ...[[.68, 1.82, .15], [.6, 2.1, .12], [.52, 2.34, .12], [.4, 2.62, .19], [.16, 2.71, .11]].map(([x, z, h], i) => part(geo.cone(.05, h, 4), '#e8d4b0', [s * x, 4.12 - h * .3, z], [PI, 0, s * -.12], [1, 1, 1], { top: '#fff4dc', flat: true }))]), horn([[0, 5.3, 1.35], [0, 5.62, 1.08], [0, 5.82, .7]], [.13, .1, 0]), horn([[0, 5.12, 1.72], [0, 5.34, 1.62], [0, 5.5, 1.42]], [.09, .07, 0])],
  Nose: [horn([[0, 4.5, 2.48], [0, 4.78, 2.56], [0, 5, 2.44]], [.1, .075, 0])],
  Neck: [spike([0, 4.1, .46], [0, 4.5, .02], .14), part(new THREE.TorusGeometry(.66, .11, 6, 14), '#3d3a48', [0, 3.9, .84], [PI / 2 - .5, 0, 0], [1, 1, 1], { top: '#9c97aa', flat: true }), ...[-2, -1, 0, 1, 2].map(i => part(new THREE.BoxGeometry(.13, .15, .1), '#6fe6ff', [Math.sin(i * .6) * .73, 3.9 - Math.cos(i * .6) * .34, .84 + Math.cos(i * .6) * .63], [.5, i * .6, 0], [1, 1, 1], { glow: 1 }))],
  Body: [spike([0, 3.62, -.02], [0, 4.02, -.5], .16), spike([0, 3.2, -.34], [0, 3.5, -.92], .17), spike([0, 2.72, -.5], [0, 2.92, -1.08], .15), link([0, 3.2, 1.36], [0, 0, 0]), link([0, 2.86, 1.4], [0, PI / 2, .1]), link([.03, 2.54, 1.36], [0, .2, .2])],
  Tail2: [spike([0, 3.02, -.92], [0, 3.4, -1.32], .14)], Tail3: [spike([0, 2.2, -1.62], [0, 2.42, -2.16], .12)], Tail4: [spike([0, 1.42, -1.66], [0, 1.42, -2.2], .1), part(geo.oct(.5), '#e2c79c', [0, .12, -.98], [-.5, 0, 0], [.95, 1.35, .2], { top: '#3b2a2c', flat: true })],
});
let dragonG; function dragonGeo(o, sc) {
  const B = o.skeleton.bones, R0 = B[0].matrixWorld.clone().multiply(o.skeleton.boneInverses[0]).premultiply(new THREE.Matrix4().makeScale(1 / sc, 1 / sc, 1 / sc)), inv = R0.clone().invert(), g0 = o.geometry, v = new THREE.Vector3(), w = new THREE.Vector3(), c0 = g0.attributes.color, q0 = g0.attributes.position, n0 = q0.count, C = {}; const face = B.findIndex(b => b.name === 'Face'); for (const [k, h] of Object.entries({ lo: '#4a0a16', hi: '#b0241c', arm: '#6e1320', memA: '#b8371a', memB: '#ff9a3c', bel: '#ffb44a', claw: '#2a1a1e', clawT: '#e8d4b0', back: '#33070f', chin: '#d86a2a' })) C[k] = new THREE.Color(h);
  const extra = Object.entries(PARTS()).map(([b, L]) => [B.findIndex(x => x.name === b), merge(L).applyMatrix4(inv)]), n = n0 + extra.reduce((s, e) => s + e[1].attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), Q = new Float32Array(n * 4), J = new Uint16Array(n * 4), W = new Float32Array(n * 4), I = [...g0.index.array], c = new THREE.Color();
  P.set(q0.array); N.set(g0.attributes.normal.array); J.set(g0.attributes.skinIndex.array); W.set(g0.attributes.skinWeight.array);
  for (let i = 0; i < n0; i++) { v.fromBufferAttribute(q0, i).applyMatrix4(R0); const r = c0.getX(i), x = Math.abs(v.x); let a = 1; if (g0.attributes.skinIndex.getX(i) === face && (x - .526) ** 2 + (v.y - 4.77) ** 2 + (v.z - 1.806) ** 2 < .053) { if (c0.getY(i) > .0095) { a = -1; c.setRGB(.8, .36, .03); } else c.setRGB(.06, .01, .014); } else if (r > .2) { c.copy(C.bel); a = .55; } else if (r > .03) { c.copy(C.lo).lerp(C.hi, clamp((v.y - 1.4) / 3.4) * .75 + smooth(.8, 2.4, v.z) * .35 + (noise(v.x * 3 + 9, v.y * 3 + v.z * 2 + 9) - .5) * .5); w.fromBufferAttribute(g0.attributes.normal, i).transformDirection(R0); c.lerp(C.back, smooth(.35, .95, w.y) * .8 * smooth(.9, .3, x)).lerp(C.chin, smooth(-.3, -.95, w.y) * (v.y > 3.6 && x < .8 ? .75 : .35)); if (x > .95 && v.y > 3.3) c.lerp(C.arm, .7); } else if (r > .009) { const k = smooth(3.2, 5.6, v.y) * .55 + smooth(.8, 2.5, x) * .45; c.copy(C.memA).lerp(C.memB, k); a = .8 - k * .2; } else c.copy(C.claw).lerp(C.clawT, v.y < .45 || v.z > 1.2 ? .8 : .15); Q.set([c.r, c.g, c.b, a], i * 4); }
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
  if (m.gaze && !G.player.dead) { const p = G.player, d = dist2(p.x, p.z, m.x, m.z); m.hyT = clamp(angDiff(m.rot, Math.atan2(p.x - m.x, p.z - m.z)), -1.1, 1.1); m.hxT = clamp(Math.atan2(m.y + m.alt + 4.6 - p.y - 1, Math.max(2.4, d - 1.4)), -.2, .62); } m.hx = damp(m.hx, m.hxT ?? 0, 6, dt); m.hy = damp(m.hy, m.hyT ?? 0, 6, dt);
  m.R.body.position.y = -1.3 * m.sc * P.lie; if (Math.abs(P.lean) > .01) turn(B.BodyRoot, P.lean, 0, P.bank); if (P.coil > .01) turn(B.Body, 0, P.coil * .95, 0); for (const [k, W] of Object.entries(WING)) if (P[k] > .01) for (const [n, s] of [['L', 1], ['R', -1]]) W.forEach((d, i) => aim(B[`Wing${i + 1}${n}`], d, s, P[k]));
  if (P.lie > .01) for (const [n, s] of [['L', 1], ['R', -1]]) LEGS.forEach((d, i) => aim(B[['UpperLeg', 'LowerLeg', 'Feet'][i] + n], d, s, P.lie)); if (P.curl > .01) CURL.forEach((d, i) => aim(B['Tail' + (i + 1)], d, 1, P.curl)); if (P.rear) turn(B.Neck, -P.rear * .5, 0, 0);
  if (P.neck > .01) aim(B.Neck, [Math.sin(m.hy) * .35, m.nk ?? -.1, .95], 1, P.neck); if (P.head > .01) local(B.Head, _t.setFromEuler(_e.set(m.hx, m.hy, m.hz || 0, 'YXZ')).multiply(B.Head.rest), P.head);
}
function dress(m) {
  const R = m.R, o = R.meshes.find(q => q.isSkinnedMesh); R.obj.updateMatrixWorld(true); for (const n in R.bones) { const b = R.bones[n]; b.rest = b.getWorldQuaternion(new THREE.Quaternion()); b.dir = up.clone().applyQuaternion(b.rest); b.q0 = b.quaternion.clone(); } o.geometry = dragonG ??= dragonGeo(o, m.sc); veins(R.m, .5, .1, .8, true);
  Object.assign(m, { ps: { fold: 0, dive: 0, up: 0, down: 0, wide: 0, droop: 0, lean: .4, bank: 0, lie: 0, curl: 0, neck: 0, head: 0, rear: 0, coil: 0 }, want: {}, hx: 0, hy: 0, vx: 0, vz: 0 }); const u = R.update.bind(R), L = Object.values(R.bones); R.update = dt => { for (const b of L) b.quaternion.copy(b.q0); u(dt); for (const b of L) b.q0.copy(b.quaternion); pose(m, dt); }; // клип пишет только свои кости, поэтому его поза хранится отдельно от наложенной
}

// ---------- бой. Приём = сценарий: yield ждёт кадр и возвращает dt. ph1: 1, ниже половины здоровья 2, ниже четверти 3
const A = { x: V.x, z: V.z, r: 12.6, h: V.h }, BED = [V.x - .5, V.z - 5.5, .95], sn = Math.sin, cs = Math.cos, UP = 3.35, hero = () => G.player, toHero = m => Math.atan2(hero().x - m.x, hero().z - m.z), port = () => innerWidth < innerHeight, FIRE = '#ff7a1f', RED = '#ff3b30', nose = new THREE.Vector3();
function* hold(T, f) { for (let t = 0; t < T;) { const dt = yield; t += dt; f?.(dt, Math.min(1, t / T), t); } }
const wind = (m, T) => { m.st = 'wind'; m.t = 0; m.w = T; }, calm = m => { m.st = 'fly'; m.t = 0; }, inside = (x, z, r = A.r) => { const d = dist2(x, z, A.x, A.z); return d > r ? [A.x + (x - A.x) / d * r, A.z + (z - A.z) / d * r] : [x, z]; };
// Полёт к точке с разгоном и креном; m.v управляет частотой взмахов
function fly(m, x, z, alt, sp, dt, k = 2.8) {
  [x, z] = inside(x, z); const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz) || 1, v = Math.min(sp, d * 2.6) * (m.slow ?? 1); m.vx = damp(m.vx, dx / d * v, k, dt); m.vz = damp(m.vz, dz / d * v, k, dt); m.x += m.vx * dt; m.z += m.vz * dt; m.alt = damp(m.alt, alt + Math.sin(m.ph0 * 1.7) * .16, 2.8, dt);
  const f = m.vx * sn(m.rot) + m.vz * cs(m.rot), l = m.vx * cs(m.rot) - m.vz * sn(m.rot); m.v = 2.9 + Math.abs(f) * .3 + Math.max(0, alt - m.alt) * .9; m.want = { lean: .26 + f * .045, bank: clamp(-l * .06, -.4, .4), head: 1, neck: .35 }; m.nk = 0;
}
const still = (m, alt, dt) => fly(m, m.x, m.z, alt, 0, dt), look = (m, k, dt) => face(m, hero().x, hero().z, k, dt);
function* hover(m, T) { // кружит вокруг героя, держится в стороне от стен
  calm(m); m.side = Math.random() < .3 ? -m.side : m.side; yield* hold(T, dt => { const p = hero(), a = Math.atan2(m.x - p.x, m.z - p.z) + m.side * .7, R = 7.4; let [x, z] = inside(p.x + sn(a) * R, p.z + cs(a) * R, 11); if (dist2(x, z, p.x, p.z) < 5) { x = A.x - (p.x - A.x) * .3; z = A.z - (p.z - A.z) * .3; } fly(m, x, z, UP, 6.5, dt); look(m, 4, dt); });
}
const roar = (m, r = 11) => { sfx.roar(); quake(.9); buzz(120); vfx.wave(m.x, m.z, r, '#ff9a4a', .8); vfx.wave(m.x, m.z, r * .6, '#ffd08a', .5); m.R.bonePos('Nose', nose); flash(nose.x, nose.y, nose.z, '#ff8a3a', 130, 20, .6); for (let i = 0; i < 26; i++) { const a = m.rot + rand(-.5, .5), v = rand(3, 8); flame(nose.x, nose.y, nose.z, sn(a) * v, rand(1, 4), cs(a) * v, .3, rand(.9, 1.6), rand(.5, .9)); } };
// Струя огня из пасти к земле
function jet(m, a, dt, R) {
  m.R.bonePos('Nose', nose); const H = nose.y - A.h - .2, v = R * 1.55, t = .6; flames(dt, 120, k => { const w = rand(-.16, .16), q = v * rand(.55, 1.05); flame(nose.x, nose.y - .1, nose.z, sn(a + w) * q, -H / t * rand(.75, 1.25) - .4, cs(a + w) * q, .32, rand(1.3, 2.1) * k, t * 1.25, .3); });
  flames(dt, 46, k => { const w = rand(-.3, .3), q = rand(3.5, R); flame(m.x + sn(a + w) * q, A.h + .15, m.z + cs(a + w) * q, sn(a) * 2, 1, cs(a) * 2, .3, rand(.9, 1.5) * k, .55, .7); }); if ((m.fl = (m.fl || 0) - dt) < 0) { m.fl = .13; flash(m.x + sn(a) * R * .45, A.h + 1.6, m.z + cs(a) * R * .45, '#ff8a3a', 90, 17, .22); }
}

const ATK = {
  // Залп: шары идут по лучам на земле, следующий веер ложится в промежутки
  *volley(m) {
    const n = m.ph1 > 1 ? 7 : 5, sets = m.ph1 > 2 ? 3 : m.ph1 > 1 ? 2 : 1, gap = .21; for (let s = 0; s < sets; s++) {
      const p = hero(), a = m.rot + angDiff(m.rot, toHero(m)), x = m.x + sn(a) * 2.4, z = m.z + cs(a) * 2.4, D = clamp(dist2(x, z, p.x, p.z), 4, 22), T = s ? .72 : 1, L = Array.from({ length: n }, (_, i) => a + (i - (n - 1) / 2 + (s % 2) * .5) * gap); for (const q of L) sign('strip', x, z, { a: q, w: .5, r: D + 3, t: T, c: FIRE, y: A.h }); wind(m, T); sfx.breath();
      yield* hold(T, (dt, k) => { still(m, UP, dt); m.rot += angDiff(m.rot, a) * Math.min(1, dt * 9); m.want.lean = .26 - k * .42; m.want.neck = 1; m.nk = .1 + k * .75; m.gaze = false; m.R.bonePos('Nose', nose); flames(dt, 24 + k * 50, q => flame(nose.x + rand(-.3, .3), nose.y + rand(-.3, .2), nose.z + rand(-.3, .3), 0, 1.4, 0, .16, (.4 + k * .5) * q, .4)); });
      m.R.bonePos('Nose', nose); sfx.fire(); quake(.35); flash(nose.x, nose.y, nose.z, '#ff8a3a', 90, 16, .3); for (const q of L) fireball(shoot({ team: 'mob', src: m, kind: 'fire', x, y: nose.y, z, a: q, v: 13.5, tx: x + sn(q) * D, tz: z + cs(q) * D, ty: A.h + .7, dmg: m.dmg * .52, r: .45, stick: q => { if (m.ph1 > 1 && Math.random() < .5) puddle(q.x, q.z, 1, 1.8, m.dmg * .2, m); } }));
      calm(m); yield* hold(.32, (dt, k) => { still(m, UP, dt); m.want = { lean: .75 - k * .4, head: 1, neck: 1 }; m.nk = -.25; });
    }
  },
  // Струя: снижается, метит конус, потом ведёт огонь за героем. Сбоку его достаёт меч
  *breath(m) {
    yield* hold(.55, dt => { still(m, 1.1, dt); look(m, 7, dt); }); const w = .36, R = 13.5, T = 1; let a = toHero(m); sign('cone', m.x, m.z, { a, w, r: R, t: T, c: RED, y: A.h }); wind(m, T); sfx.breath();
    yield* hold(T, (dt, k) => { m.v = 2; m.alt = damp(m.alt, .9, 4, dt); m.rot += angDiff(m.rot, a) * Math.min(1, dt * 10); m.gaze = false; m.want = { wide: 1, lean: .3 + k * .1, head: 1, neck: 1, rear: k * .8 }; m.nk = .5; m.hyT = 0; m.hxT = .1; m.R.bonePos('Nose', nose); if (Math.random() < dt * 90) { const q = rand(6.28), r = rand(1.5, 3); spark(nose.x + cs(q) * r, nose.y + rand(-1, 1), nose.z + sn(q) * r, '#ffb04a', { v: .1, up: 0, s: .22, l: .3 }); } flames(dt, 20 + k * 60, q => flame(nose.x, nose.y, nose.z, 0, .8, 0, .15, (.3 + k * .6) * q, .35)); });
    calm(m); sfx.fire(); quake(.5); const S0 = m.ph1 > 2 ? .95 : m.ph1 > 1 ? .8 : .62; let n = 0; yield* hold(m.ph1 > 1 ? 2.1 : 1.6, (dt, k, t) => {
      a += clamp(angDiff(a, toHero(m)), -S0 * dt, S0 * dt); m.rot = a; m.v = 2; m.alt = damp(m.alt, .8, 4, dt); m.gaze = false; m.hyT = Math.sin(t * 9) * .06; m.hxT = .3; m.want = { wide: 1, lean: .72, head: 1, neck: 1 }; m.nk = -.3; if (t > .12) jet(m, a, dt, R); quake(.16); const p = hero(), d = dist2(p.x, p.z, m.x, m.z);
      if ((n -= dt) < 0 && t > .22 && !p.dead && !p.rolling && d < R && (d < 1.6 || Math.abs(angDiff(a, toHero(m))) < w * .92)) { n = .3; G.hurt(m.dmg * .45, m.x, m.z, m); } if (Math.random() < dt * 3.4) puddle(m.x + sn(a) * rand(5, R - 1), m.z + cs(a) * rand(5, R - 1), 1.15, 2.6, m.dmg * .2, m);
    }); yield* hold(.45, dt => { still(m, 1.6, dt); look(m, 3, dt); });
  },
  // Пике: полоса через всю арену, в конце врезается в землю и лежит оглушённый
  *dive(m) {
    for (let i = m.ph1 > 2 ? 1 : 0; i >= 0; i--) {
      const p = hero(); let a = Math.atan2(m.x - p.x, m.z - p.z); const [X, Z] = inside(p.x + sn(a) * 30, p.z + cs(a) * 30, 12.4); yield* hold(.75, dt => { fly(m, X, Z, 4.4, 17, dt, 5); look(m, 6, dt); }); const x0 = m.x, z0 = m.z; a = toHero(m); const bx = x0 - A.x, bz = z0 - A.z, b = bx * sn(a) + bz * cs(a), L = Math.max(5, -b + Math.sqrt(Math.max(0, b * b - bx * bx - bz * bz + 12.4 ** 2))), T = i || m.ph1 > 2 ? .85 : 1;
      sign('strip', x0, z0, { a, w: 2.3, r: L + 1.5, t: T, c: RED, y: A.h }); wind(m, T); sfx.wing(); yield* hold(T, (dt, k) => { m.x = damp(m.x, x0 - sn(a) * k * 1.2, 5, dt); m.z = damp(m.z, z0 - cs(a) * k * 1.2, 5, dt); m.alt = damp(m.alt, 4.5 + k * .9, 4, dt); m.rot += angDiff(m.rot, a) * Math.min(1, dt * 10); m.v = 5; m.gaze = false; m.hxT = .5; m.hyT = 0; m.want = { up: smooth(.35, .8, k), lean: -.25, head: 1, neck: 1 }; m.nk = .2; if (Math.random() < dt * 30) spark(m.x + rand(-1.5, 1.5), m.y + m.alt + rand(1, 5), m.z + rand(-1.5, 1.5), '#ff8a3a', { v: 1, up: 1.4, s: .24, l: .6 }); });
      calm(m); sfx.wing(); let hit = false; const sp = 25, D = L + 1.2, h0 = m.alt; yield* hold(D / sp, (dt, k) => {
        m.x = x0 + sn(a) * D * k; m.z = z0 + cs(a) * D * k; m.vx = sn(a) * 8; m.vz = cs(a) * 8; m.rot = a; m.alt = lerp(h0, i ? .9 : .15, smooth(0, .4, k)) + (i ? smooth(.75, 1, k) * 3 : 0); m.gaze = false; m.hxT = 0; m.hyT = 0; m.want = { dive: 1, lean: 1.15, head: 1, neck: 1 }; for (const q of ['dive', 'lean', 'neck']) m.ps[q] = damp(m.ps[q], m.want[q], 14, dt); m.nk = .05;
        flames(dt, 90, q => flame(m.x - sn(a) * 1.6 + rand(-2, 2), m.y + m.alt + rand(.6, 2.4), m.z - cs(a) * 1.6 + rand(-2, 2), sn(a) * 5, .6, cs(a) * 5, .35, rand(.9, 1.5) * q, .5)); if (m.alt < 1.6 && Math.random() < dt * 40) burst(m.x + rand(-1.6, 1.6), m.y + .2, m.z + rand(-1.6, 1.6), '#8a7a7c', 3, 4, .16);
        const p = hero(); if (!hit && m.alt < 2.6 && !p.dead && dist2(p.x, p.z, m.x, m.z) < 2.7) { hit = true; if (!p.rolling && p.inv <= 0) { p.kx += sn(a) * 9; p.kz += cs(a) * 9; } G.hurt(m.dmg * 1.15, m.x - sn(a), m.z - cs(a), m); quake(.7); }
      });
      if (i) { yield* hold(.35, dt => { still(m, 3.6, dt); look(m, 5, dt); }); continue; }
      m.alt = 0; m.vx = m.vz = 0; for (const q of ['lie', 'droop']) m.ps[q] = .45; sfx.slam(); quake(1.2); buzz(150); G.stop = .06; vfx.boom('slam', m.x, m.y, m.z, 5); vfx.wave(m.x, m.z, 7, '#ff9a4a', .5); yield* ATK.fall(m, m.ph1 > 2 ? 2.8 : 3.3);
    }
  },
  // Лежит оглушённый: лучшее время для меча
  *fall(m, T) {
    m.st = 'down'; m.t = 0; const a = m.rot; let n = 0; yield* hold(T, (dt, k, t) => { const s = Math.max(0, 1 - t * 3.2) * 5 * dt; m.x += sn(a) * s; m.z += cs(a) * s; [m.x, m.z] = inside(m.x, m.z, 13.8); m.alt = 0; m.v = .6; m.gaze = false; m.hxT = .15 + Math.sin(t * 2.6) * .05; m.hyT = Math.sin(t * 3.4) * .3; m.hz = Math.sin(t * 2.9) * .2; m.want = { lie: 1, droop: 1, lean: .95, head: 1, neck: 1, curl: .5 }; m.nk = -.5; if ((n -= dt) < 0) { n = .09; m.R.bonePos('Head', nose); const q = t * 5; for (const o of [0, 2.1, 4.2]) spark(nose.x + cs(q + o) * 1.2, nose.y + 1.5, nose.z + sn(q + o) * 1.2, '#ffe28a', { v: 0, up: 0, s: .34, l: .22, spread: 0 }); } });
    calm(m); m.hz = 0; sfx.wing(); yield* hold(.35, dt => { m.alt = damp(m.alt, .3, 5, dt); m.want = { up: 1, lean: .1, head: 1, neck: .6 }; m.nk = .2; }); shove(m, 6.5, 9, 0); yield* hold(.7, dt => { still(m, UP, dt); look(m, 3, dt); });
  },
  // Взмах крыльев: волна ветра толкает к лаве, перекат проходит сквозь неё
  *gust(m) {
    const p = hero(), a = Math.atan2(p.x - A.x, p.z - A.z), X = p.x - sn(a) * 5.5, Z = p.z - cs(a) * 5.5; yield* hold(.75, dt => { fly(m, X, Z, 1.5, 11, dt, 4); look(m, 7, dt); }); const T = .95, x = m.x, z = m.z, n = m.ph1 > 1 ? 3 : 2; sign('ring', x, z, { w: 0, r: 10, t: T, c: FIRE, y: A.h }); wind(m, T); sfx.wing();
    yield* hold(T, (dt, k) => { m.alt = damp(m.alt, 1.5, 4, dt); look(m, 5, dt); m.v = 1; m.want = { up: 1, lean: -.12 - k * .15, head: 1, neck: 1 }; m.nk = .4; if (Math.random() < dt * 40) { const q = rand(6.28), r = rand(3, 8); spark(x + cs(q) * r, A.h + .3, z + sn(q) * r, '#ffcf9a', { v: .3, up: 1.2, s: .16, l: .4 }); } }); calm(m);
    for (let i = 0; i < n; i++) { sfx.wing(); shove(m, 12, 13, .5); yield* hold(.3, dt => { m.alt = damp(m.alt, 1.8, 5, dt); m.want = { down: 1, lean: .3, head: 1, neck: 1 }; m.nk = 0; }); yield* hold(.32, dt => { m.alt = damp(m.alt, 1.4, 5, dt); look(m, 4, dt); m.want = { up: 1, lean: 0, head: 1, neck: 1 }; m.nk = .3; }); }
  },
  // Метеоритный дождь: круги по всей арене, часть падает туда, куда бежит герой
  *meteors(m) {
    yield* hold(.8, dt => { fly(m, A.x, A.z - 3, 4.2, 10, dt); look(m, 4, dt); }); roar(m, 9); const n = m.ph1 > 2 ? 18 : 13, T = m.ph1 > 2 ? 4 : 3.6; let c = 0; yield* hold(T, (dt, k) => {
      still(m, 4.2, dt); look(m, 3, dt); m.want.lean = -.05; m.want.neck = 1; m.nk = .7; m.v = 5; for (; c < n * k; c++) { const p = hero(), me = c % 3 === 0, q = rand(6.28), r = Math.sqrt(Math.random()) * 13.5, vx = p.v > 1 ? sn(p.rot) * p.v * .7 : 0, vz = p.v > 1 ? cs(p.rot) * p.v * .7 : 0, far = dist2(p.x, p.z, A.x, A.z) > 15, [x, z] = me && far ? [p.x + vx, p.z + vz] : inside(me ? p.x + vx : A.x + cs(q) * r, me ? p.z + vz : A.z + sn(q) * r, 14.4), D = 1.15; meteor(x, z, D); ring(x, z, 2.5, D, RED, () => { if (!mobs.includes(m) || m.hp <= 0) return; G.blast(x, z, 2.5, m.dmg * .8, 'meteor'); puddle(x, z, 1.5, 2.6, m.dmg * .22, m); }); }
    }); yield* hold(1.3, dt => { still(m, 3.6, dt); look(m, 4, dt); });
  },
  // Кольца огня: горят через одно, безопасная полоса меняется. В середине висит сам дракон, там его достаёт меч
  *rings(m) {
    yield* hold(.9, dt => { fly(m, A.x, A.z, 2.3, 12, dt, 4); look(m, 4, dt); }); roar(m, 8); const B = [[0, 5.2], [5.2, 10.4], [10.4, 16]]; for (let i = 0; i < 4; i++) {
      const L = i % 2 ? [B[1]] : [B[0], B[2]], T = i ? .95 : 1.2; for (const [w, r] of L) sign('ring', A.x, A.z, { w, r, t: T, c: RED, y: A.h }); wind(m, T); yield* hold(T, (dt, k) => { m.x = damp(m.x, A.x, 3, dt); m.z = damp(m.z, A.z, 3, dt); m.alt = damp(m.alt, 2.3, 4, dt); m.rot += dt * 1.1; m.v = 5; m.want = { up: smooth(.4, .9, k), lean: 0, head: 1, neck: .6 }; m.nk = .3; }); calm(m); sfx.fire(); quake(.6); buzz(40); let n = 0; for (const [w, r] of L) { vfx.wave(A.x, A.z, r, '#ff8a3a', .35); sign('ring', A.x, A.z, { w, r, t: .75, c: '#ff9a1a', y: A.h }); }
      flash(A.x, A.h + 2, A.z, '#ff8a3a', 130, 26, .4); yield* hold(.75, dt => { m.rot += dt * 1.1; m.alt = damp(m.alt, 2.3, 4, dt); m.want = { down: 1, lean: .2, head: 1, neck: .6 }; for (const [w, r] of L) flames(dt, (r * r - w * w) * 1.5, k => { const q = rand(6.28), e = Math.sqrt(rand(w * w, r * r)); flame(A.x + cs(q) * e, A.h + .1, A.z + sn(q) * e, 0, rand(1.6, 3.4), 0, .4, rand(1.1, 1.8) * k, .55, .5); }); const p = hero(), d = dist2(p.x, p.z, A.x, A.z); if ((n -= dt) < 0 && !p.dead && !p.rolling && L.some(([w, r]) => d > w + .25 && d < r - .25)) { n = .4; G.hurt(m.dmg * .6, p.x + rand(-1, 1), p.z + rand(-1, 1), m); } });
    } yield* hold(.6, dt => { still(m, 3.2, dt); look(m, 4, dt); });
  },
};
// Волна от крыльев: бежит наружу и толкает героя, dmg: доля урона
function shove(m, R, pow, dmg) {
  const x = m.x, z = m.z; let hit = false, on = false; vfx.wave(x, z, R, '#ffc890', .55); vfx.smoke(x, A.h + .3, z, { n: 9, s: 1.5, color: '#9a8a88', v: 7 }); quake(.4); field({ x, z, r: R, t: .55, every: 9, tick() { }, each(dt, f) {
    const k = 1 - f.t / .55, r = R * (1 - (1 - k) ** 2), p = hero(), d = dist2(p.x, p.z, x, z) || 1; flames(dt, dmg ? 70 : 20, q => { const a = rand(6.28); flame(x + cs(a) * r, A.h + .2, z + sn(a) * r, cs(a) * 5, .8, sn(a) * 5, .25, .9 * q, .35); }); if (p.dead || d > R || d > r + 1.4 || k > .95) return;
    if (!hit && d > r - 2.2) { hit = true; on = !p.rolling; if (dmg) G.hurt(m.dmg * dmg, x, z, m); } if (on && !p.rolling) { p.x += (p.x - x) / d * pow * dt; p.z += (p.z - z) / d * pow * dt; } } });
}
// Очередь приёмов: перемешивается каждый круг, пике выпадает чаще остального
const DECK = [0, ['volley', 'breath', 'dive', 'gust'], ['volley', 'dive', 'meteors', 'breath', 'dive', 'gust'], ['rings', 'dive', 'volley', 'breath', 'dive', 'meteors', 'gust']];
function* turnOf(m) {
  const h = m.hp / m.max, ph = h < .25 ? 3 : h < .5 ? 2 : 1, p = hero(); if (ph > m.ph1) { m.ph1 = ph; m.deck = ph > 2 ? ['rings', 'dive', 'volley', 'breath'] : ['meteors', 'dive', 'volley']; calm(m); G.ui.toast(ph > 2 ? 'Дракон заливает кратер огнём' : 'Дракон призывает огонь с неба'); yield* hold(.6, dt => { still(m, 3.7, dt); m.want = { up: 1, lean: -.2, head: 1, neck: 1 }; m.nk = .9; }); roar(m, 14); yield* hold(1.1, dt => { still(m, 3.7, dt); m.want = { wide: 1, lean: -.25, head: 1, neck: 1 }; m.nk = 1; }); }
  yield* hover(m, m.first ? .9 : [0, 1.35, 1, .75][m.ph1]); m.first = false; if (dist2(p.x, p.z, A.x, A.z) > 16.8) { yield* ATK[m.ph1 > 1 && Math.random() < .5 ? 'meteors' : 'volley'](m); return; } // герой ушёл с арены: огонь достанет и там
  if (!m.deck.length) { const L = [...DECK[m.ph1]].sort(() => Math.random() - .5); if (L[0] === m.last) L.push(L.shift()); for (let i = 1; i < L.length; i++) if (L[i] === L[i - 1]) { const j = (i + 2) % L.length; [L[i], L[j]] = [L[j], L[i]]; } m.deck = L; } yield* ATK[m.last = m.deck.shift()](m);
}

// ---------- сон, пробуждение, уход
const SLEEP = { fold: 1, lie: 1, curl: 1, lean: .95, neck: 1, head: 1, coil: 1 }, asleep = m => { m.st = 'sleep'; m.D = NAP; m.alt = 0; m.v = 0; m.gaze = false; m.hxT = .2; m.hyT = 1.5; m.hz = 0; m.nk = -.45; m.want = SLEEP; };
function* intro(m) {
  const a = toHero(m); m.immune = true; m.st = 'fly'; m.t = 0; G.cine({ x: m.x, z: m.z, y: A.h + (port() ? 3 : 2.8), dist: port() ? 16 : 13, pitch: .1, yaw: a + .55, t: 4.1 }); sfx.breath();
  yield* hold(.55, () => { m.gaze = false; }); yield* hold(.85, (dt, k) => { m.rot += angDiff(m.rot, a) * Math.min(1, dt * 2); m.want = { ...SLEEP, coil: 1 - k, lean: .95 - k * .3 }; m.nk = -.45 + k * .9; });
  yield* hold(.45, () => { m.gaze = false; m.hxT = -.15; m.hyT = 0; m.want = { up: 1, lean: .1, neck: 1, head: 1 }; m.nk = .9; }); roar(m, 15); G.ui.title('Пепельный дракон', 'Хранитель погасшего огня'); yield* hold(1.25, (dt, k, t) => { m.gaze = false; m.rot += angDiff(m.rot, a) * Math.min(1, dt * 4); quake(.35); m.hyT = Math.sin(t * 8) * .12; m.want = { wide: 1, lean: -.2, neck: 1, head: 1 }; m.nk = 1; });
  yield* hold(.3, () => { m.want = { up: 1, lean: 0, neck: 1, head: 1 }; m.nk = .4; }); shove(m, 9, 4, 0); sfx.wing(); yield* hold(.9, dt => { still(m, UP, dt); look(m, 3, dt); }); m.immune = false;
}
function* goHome(m) { // герой погиб: рёв и обратно на лежанку
  calm(m); roar(m); yield* hold(1.4, dt => { still(m, 3.7, dt); m.want = { wide: 1, lean: -.2, head: 1, neck: 1 }; m.nk = 1; }); yield* hold(2.2, dt => { fly(m, BED[0], BED[1], 1, 8, dt); face(m, BED[0] + sn(BED[2]) * 50, BED[1] + cs(BED[2]) * 50, 3, dt); }); reset(m);
}
const reset = (m, snap) => { m.hp = m.max; Object.assign(m, { ph1: 1, ph0: 0, deck: ['volley', 'breath', 'dive', 'gust'], first: true, last: '', run: null, awake: false, gone: false, immune: false, side: 1, vx: 0, vz: 0, aggro: 0 }); [m.x, m.z, m.rot] = BED; asleep(m); if (snap) { for (const k in m.ps) m.ps[k] = SLEEP[k] || 0; m.hx = m.hxT; m.hy = m.hyT; } };

defMob('wyvern', {
  n: 'Пепельный дракон', boss: true, zoom: 1.2, rig: 'wyvern', k: 1.12, look: { rim: 1.9, dis: '#ffb04a' }, c: FLY, hp: 4700, dmg: 34, spd: 7, r: 2, h: 5.2, alt: 0, see: 99, xp: 0, fx: '#ff8a3a', res: { fire: .35 }, weak: { ice: 1.1 }, loot: [['scale', 5, 5], ['ember', 10, 10], ['coin', 80, 80], ['soul', 1, 1]],
  init: dress,
  ai(m, d, dt) {
    m.ph0 += dt; m.gaze = true; if (!m.awake) { m.awake = true; m.D = MOBS.wyvern; m.run = intro(m); } if (hero().dead && !m.gone) { m.gone = true; m.immune = false; clearSigns(); m.run = goHome(m); }
    m.run ??= turnOf(m); const r = m.run; if (r.next(dt).done && m.run === r) m.run = null; if (m.alt > 1 && (m.wt = (m.wt || 0) - dt * Math.max(.7, m.v / 4)) < 0) { m.wt = .95; sfx.wing(); }
  },
  die(m) {
    S.flags.dragon = 1; const x = m.x, z = m.z; m.R.stopShot(.02); clearSigns(); quake(1.2); G.slowmo = 1.1; m.gaze = false; m.hyT = .25; m.hxT = .15; m.hz = 0; m.nk = -.5; m.want = { lie: 1, droop: .6, fold: .4, lean: .95, head: 1, neck: 1, curl: .8 }; G.save();
    G.cine({ x, z, y: A.h + 2.2, dist: port() ? 17 : 13, pitch: .24, yaw: G.cam.yaw + .4, t: 4.4 }); m.R.bonePos('Neck', nose); spark(nose.x, nose.y, nose.z, '#8ff0ff', { n: 34, v: 6, up: 3, s: .4, l: 1.1, g: 6 }); flash(nose.x, nose.y, nose.z, '#8ff0ff', 150, 22, .7);
    let t = 0, lit = 0; field({ x, z, r: 0, t: 7.5, every: 99, tick() { }, each(dt) { t += dt; if (Math.random() < dt * (t < 1.4 ? 20 : t < 3.8 ? 70 : 0)) for (let i = 0; i < 2; i++) { const a = rand(6.28), q = Math.sqrt(Math.random()) * 3; spark(x + cs(a) * q, A.h + rand(.2, 1.6), z + sn(a) * q, Math.random() < .3 ? '#8ff0ff' : '#ffd76a', { v: .5, up: rand(3, 7), s: rand(.22, .44), l: rand(1, 1.9) }); } if (t > 1.7 && !lit) { lit = 1; sfx.holy(); vfx.wave(x, z, 14, '#ffe28a', 1.1); flash(x, A.h + 3, z, '#ffe28a', 200, 30, 1.4); } if (t > 3.6 && lit < 2) { lit = 2; sfx.level(); G.ui.title('Пепел осел', 'Дракон свободен'); G.save(); } }, end() { if (t > 7) G.addXp(600); } }); // опыт в самом конце: окно нового уровня не должно закрыть сцену
  },
});
const NAP = { ...MOBS.wyvern, boss: false }; // спящий дракон не считается боссом: часы идут, полосы здоровья нет

// Кадр боя: герой всегда выше кнопок и не у края, дракон по возможности целиком. Поправки к камере из main.js
let lift = 0;
function frame(m, dt) {
  const p = hero(), c = G.cam, P = port(), b = Math.min(1, camT / 3), sy = sn(c.yaw), cy = cs(c.yaw), q = clamp(1.4 - dist2(m.x, m.z, p.x, p.z) / 40) * (P ? .42 : .34), X = (m.x - p.x) * q, Z = (m.z - p.z) * q, side = X * cy - Z * sy, fwd = -(X * sy + Z * cy), lim = P ? 1.1 : 4, o = (clamp(side, -lim, lim) - side) * (1 - Math.exp(-7 * dt)); c.x += o * cy; c.z -= o * sy;
  c.fit = lerp(1, P ? 1 + clamp(m.alt - 3, 0, 2.5) * .14 : 1.16 + clamp(m.alt - 2, 0, 3) * .1, b); const d = c.dist * c.zoom, n = P ? .24 : .26, sp = sn(c.pitch), cp = cs(c.pitch), top = (n * (d - fwd * cp) - fwd * sp) / (cp - n * sp) - 1.2; // выше поднимать взгляд нельзя: герой уйдёт под кнопки
  lift = damp(lift, clamp(m.alt * .5 + .3, 0, Math.max(0, top)), 4, dt); c.y += lift * b * (1 - Math.exp(-6 * dt));
}
// ---------- первый приезд: дракон вырывается из кратера, рычит и проносится над камерой и пристанью к морю. Кукла, не враг. Точки пути: [секунда, x, y, z]
let FB = null; const WAY = [[0, 4, 9, -51], [.7, 4, 17, -51], [1.3, 4, 38, -49], [1.75, 4, 41, -47], [2.6, 4, 40, -45], [3.25, 4.5, 36.5, -14], [4.15, 8, 33, 62], [4.75, 9, 29, 116], [5.7, 14, 40, 210]];
let spare = null; const doll = group => { const R = new Rig('wyvern', { ...MOBS.wyvern.look, scale: 1.75 }), m = { R, g: R.obj, sc: 1.75, ft: 0, rot: 0, fl: 0, say: 0 }; dress(m); group.add(m.g); return m; }, drop = () => { spare?.R.dispose(); spare = null; };
export const endFly = () => { drop(); FB?.R.dispose(); FB = null; };
// Запасная кукла рисуется один кадр под затемнением и ждёт невидимой до встречи с настоящим драконом: его модель и шейдеры к бою уже готовы
export function warmDragon(group) { if (S.flags.dragon || FB || spare) return; spare = doll(group); spare.g.position.set(V.x, -90, V.z); return spare.g; }
export function flyby(group) {
  if (S.flags.dragon) return; endFly(); const { R, g } = FB = doll(group); R.loop('Flying', { speed: 1.7 }); R.m.vein.value = 2.2; R.m.lit(1); g.position.set(4, 9, -51);
}
function flyTick(dt) {
  const m = FB, o = m.g.position, t = m.ft += dt; if (t > 5.6) return endFly(); let i = 0; while (t > WAY[i + 1][0]) i++; const a = WAY[Math.max(0, i - 1)], b = WAY[i], c = WAY[i + 1], d = WAY[Math.min(WAY.length - 1, i + 2)], h = c[0] - b[0], k = (t - b[0]) / h, q = k * k, w = q * k, z0 = o.z, y0 = o.y, P = j => (2 * w - 3 * q + 1) * b[j] + (w - 2 * q + k) * h * (c[j] - a[j]) / (c[0] - a[0]) + (3 * q - 2 * w) * c[j] + (w - q) * h * (d[j] - b[j]) / (d[0] - b[0]);
  o.set(P(1), P(2) - (port() ? 0 : 5.5 * smooth(1.4, 3.6, t)), P(3)); const dash = t > 2.6; m.nk = dash ? .05 : .6; m.hxT = dash ? .1 : .35; m.hyT = !dash && t > 1.5 ? .25 + Math.sin(t * 9) * .14 : 0; m.rot = damp(m.rot, !dash && t > 1.2 ? .62 : .04, 7, dt); m.g.rotation.y = m.rot; m.want = dash ? { dive: smooth(2.6, 3, t) * smooth(5.4, 4.7, t), lean: 1.3, head: 1, neck: 1 } : t > 1.35 ? { wide: 1, lean: -.15, head: 1, neck: 1 } : { up: Math.sin(t * 15) * .5 + .5, down: .5 - Math.sin(t * 15) * .5, lean: -.35, head: 1, neck: 1 }; if (dash) for (const q of ['dive', 'lean']) m.ps[q] = damp(m.ps[q], m.want[q], 9, dt); m.R.update(dt);
  if (t > .45 && t < 1.7) flames(dt, 130, q => flame(4 + rand(-5, 5), 21, -49 + rand(-4, 4), rand(-9, 9), rand(14, 34), rand(-3, 6), 2, rand(4.5, 8.5) * q, rand(.7, 1.2), .8)); if (t > .5 && !m.say) { m.say = 1; quake(.9); buzz(120); sfx.slam(); flash(4, 30, -40, '#ff7a2a', 900, 80, 1.2); spark(4, 26, -46, '#ffb04a', { n: 60, v: 22, up: 26, s: 1.1, l: 1.7, g: 16, spread: 3 }); }
  if (t > 1.6 && m.say < 2) { m.say = 2; sfx.roar(); quake(1); buzz(160); flash(4, 44, -36, '#ffa04a', 900, 80, 1); } if (t > 1.6 && t < 2.45) { m.R.bonePos('Nose', nose); flames(dt, 130, q => { const u = 1.15 + rand(-.16, .16), v = rand(16, 40); flame(nose.x, nose.y, nose.z, sn(u) * v, rand(-1, 7), cs(u) * v, .6, rand(2.6, 5) * q, rand(.4, .7), .3); }); }
  if (dash) { flames(dt, 70, q => flame(o.x + rand(-5, 5), o.y + rand(4, 8), o.z - rand(6, 11), rand(-2, 2), 1, (o.z - z0) / dt * .35, .6, rand(1.4, 2.6) * q, .45)); if (m.say < 3) { m.say = 3; sfx.wing(); } if (t > 4.45 && m.say < 4) { m.say = 4; sfx.wing(); quake(1); const p = hero(); vfx.wave(p.x, p.z, 9, '#cbb7ac', .8); vfx.smoke(p.x, p.y + .2, p.z, { n: 10, s: 1.3, color: '#b0a4a0', v: 6 }); } }
}
// Зовётся каждый кадр островом: кладёт дракона спать, следит за уходом героя, держит камеру на драконе
let cur = null, camT = 0, back = 0;
export function dragonTick(dt) {
  if (FB && dt > 0) flyTick(dt);
  const p = G.player, d = dist2(p.x, p.z, V.x, V.z), c = G.cam; if (cur && !mobs.includes(cur)) cur = null; const m = cur, on = m && m.awake && m.hp > 0; if (camT && !on && m?.st !== 'dead') { camT = lift = 0; back = 2; } if (back > 0) { back -= dt; c.pitch = damp(c.pitch, port() ? .4 : .34, 2.5, dt); c.dist = damp(c.dist, 10.5, 2.5, dt); }
  if (!m) { if (S.flags.dragon || p.dead || d > 60) return; cur = spawnMob('wyvern', BED[0], BED[1], { sleep: 13.5, far: 78 }); drop(); if (cur) reset(cur, true); return; }
  const nap = m.st === 'sleep', M = m.R.m; M.eye.value = damp(M.eye.value, nap || m.st === 'dead' ? 0 : m.st === 'down' ? .5 : 1, 5, dt); M.lit(m.lt = damp(m.lt ?? .3, nap ? .28 : m.st === 'dead' ? .1 : m.st === 'down' ? .5 : [0, 1, 1.25, 1.5][m.ph1], 5, dt)); M.vein.value = damp(M.vein.value, nap ? .3 + Math.sin(m.ph * 1.4) * .12 : m.st === 'dead' ? .1 : [0, .85, 1.5, 2.3][m.ph1] * (m.st === 'wind' ? 1.7 : m.st === 'down' ? .45 : 1), 4, dt);
  if (m.st === 'sleep' && d < 45 && Math.random() < dt * 2.2) { m.R.bonePos('Nose', nose); vfx.smoke(nose.x, nose.y + .1, nose.z, { n: 1, s: .5, color: '#6a5c60', up: .7 }); if (Math.random() < .5) spark(nose.x, nose.y, nose.z, '#ff9a3a', { v: .4, up: 1, s: .15, l: .9 }); }
  if (!on) return; if (d > 38 && !p.dead) { G.ui.toast('Дракон вернулся на лежанку'); clearSigns(); reset(m, true); return; }
  camT += dt; frame(m, dt); if (camT < 6) { const k = Math.min(1, camT / 3) * 2; c.pitch = damp(c.pitch, .2, k, dt); c.dist = damp(c.dist, port() ? 12 : 11, k, dt); } const o = angDiff(c.yaw + PI, toHero(m) + PI), ad = Math.abs(o); if (dist2(p.x, p.z, m.x, m.z) > 3.5 && ad > .38) c.yaw += Math.sign(o) * Math.min(1.6, (ad - .38) * 1.8) * dt; // камера мягко доворачивает, чтобы дракон не уходил из кадра
}
