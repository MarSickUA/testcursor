// Обитатели грота: кристальная жижа, гриб-прыгун, скелет-шахтёр. Здесь же геометрия светящихся грибов
import { THREE, G, clamp, damp, angDiff, rand, dist2, rng, geo, p, merge, mesh, mat } from '../core.js';
import { MOBS, defMob, spawnMob, move, face, windup, sees } from '../mobs.js';
import { propMat } from '../assets.js';
import { heightAt } from '../zone.js';
import { field } from '../combat.js';
import { burst, spark } from '../fx.js';
import { vfx } from '../vfx.js';
import { sfx } from '../audio.js';

const CAP = { c: ['#157f9c', '#86f2ff'], m: ['#9a2794', '#ff9cf0'], g: ['#5c8f22', '#d6ff74'], r: ['#a8283a', '#ff8a7a'] };
// k: цвет c m g r; lo: простая для мелких. Рост 1.2 м при размере 1
export const shroomGeo = (k, seed = 0, lo = false) => {
  const [a, b] = CAP[k], r = rng(seed * 31 + 7), w = lo ? 9 : 18, L = [p(geo.cyl(.1, .17, .96, lo ? 6 : 9), '#a89cc0', [0, .46, 0], [0, 0, 0], [1, 1, 1], { top: '#f0e4ff', glow: .12 }), p(new THREE.SphereGeometry(.56, w, lo ? 5 : 9, 0, 6.2832, 0, 1.72), a, [0, .86, 0], [.07, 0, .09], [1, .7, 1], { top: b, glow: .3 }), p(geo.cyl(.52, .12, .1, w), b, [0, .81, 0], [.07, 0, .09], [1, 1, 1], { glow: .85 })];
  for (let i = 0, n = lo ? 4 : 9; i < n; i++) { const t = .25 + r() * .95, q = i * 2.4 + r(); L.push(p(new THREE.SphereGeometry(.05 + r() * .055, 6, 4), '#fff6ff', [Math.sin(t) * Math.cos(q) * .555, .86 + Math.cos(t) * .39, Math.sin(t) * Math.sin(q) * .555], [0, 0, 0], [1, .6, 1], { glow: .9 })); } return merge(L);
};
// Друза кристаллов. k: v лиловый, c голубой, p розовый; n: сколько граней
export const CR = { v: ['#4a2fb8', '#c9a8ff'], c: ['#1a6fb4', '#a6f2ff'], p: ['#a0308a', '#ffb4ec'] };
export const crysGeo = (k, seed, n = 6) => { const [a, b] = CR[k], r = rng(seed * 77 + 5); return merge([...Array(n)].flatMap((_, i) => { const h = i ? .45 + r() * .75 : 1.5, q = i ? .1 + r() * .1 : .23, an = i * 2.4 + r(), t = i ? .3 + r() * .45 : .1, d = i ? .16 + r() * .2 : 0, u = [Math.sin(an) * Math.sin(t), Math.cos(t), Math.cos(an) * Math.sin(t)], R = [Math.cos(an) * t, 0, -Math.sin(an) * t], at = k => [Math.sin(an) * d + u[0] * k, u[1] * k - .08, Math.cos(an) * d + u[2] * k]; return [p(geo.cyl(q * .8, q, h, 6), a, at(h / 2), R, [1, 1, 1], { top: b, flat: true, glow: .34 }), p(geo.cone(q * .8, q * 1.9, 6), b, at(h + q * .95), R, [1, 1, 1], { top: '#ffffff', flat: true, glow: .5 })]; })); };
const eye = (x, y, z, s = 1) => [p(geo.sph(.075 * s, 9, 7), '#1a1024', [x, y, z], [0, 0, 0], [1, 1.25, .6]), p(geo.sph(.026 * s, 6, 5), '#ffffff', [x + .025 * s, y + .035 * s, z + .045 * s], [0, 0, 0], [1, 1, 1], { glow: .6 })];

// Жижа, проглотившая кристаллы. Раскалывается на двух обычных
defMob('cslime', {
  ...MOBS.slime, n: 'Кристальная жижа', hp: 74, dmg: 15, spd: 3, r: .75, h: 1.2, see: 12, range: 1.8, lunge: 8, xp: 24, k: 1.3, fx: '#9a8aff', em: ['#2a1c80', .3], res: { ice: .5 }, loot: [['crystal', 0, 1], ['essence', 0, 1], ['coin', 0, 2]],
  make() { const g = new THREE.Group(), m = mat({ rim: 2.8, glow: 1.6 }), b = new THREE.Group(); g.add(b); mesh([p(geo.sph(.62, 18, 12), '#4a3cc0', [0, .45, 0], [0, 0, 0], [1, .8, 1], { top: '#b8b0ff', jit: .1 }), ...eye(.2, .55, .5, 1.1), ...eye(-.2, .55, .5, 1.1), p(geo.box(.18, .05, .05, .02), '#1a1040', [0, .37, .58]), ...[[0, .92, -.1, .16, .6, .1], [.24, .82, -.2, .11, .42, -.5], [-.24, .84, -.16, .12, .46, .5], [.05, .78, -.42, .1, .4, 0]].flatMap(([x, y, z, q, h, t], i) => [p(geo.cyl(q * .7, q, h, 6), '#1a6fb4', [x, y + h * .3, z], [-.3, i, t], [1, 1, 1], { top: '#a6f2ff', flat: true, glow: .4 }), p(geo.cone(q * .7, q * 1.6, 6), '#a6f2ff', [x - Math.sin(t) * h * .75, y + h * .3 + Math.cos(t) * h * .72, z - .1], [-.3, i, t], [1, 1, 1], { top: '#ffffff', flat: true, glow: .6 })])], m, b); return { g, b, m }; },
  die(m) { sfx.crystal(); burst(m.x, m.y + .7, m.z, '#a6f2ff', 12, 5, .13); if (!m.whole) for (const s of [-1, 1]) { const o = spawnMob('slime', m.x + s * .7, m.z + rand(-.4, .4), { stay: true }); if (o) { o.kx = s * 5; o.aggro = 12; o.st = 'chase'; o.cd = 1; } } },
});

// Спорыш: притворяется грибом, вблизи надувается и выпускает облако
defMob('spore', {
  n: 'Спорыш', hp: 58, dmg: 13, spd: 3.6, r: .5, h: 1.25, see: 11, range: 2.3, wind: .75, cd: 2.2, xp: 22, k: 1.15, fx: '#ff9cf0', em: ['#000', 0], weak: { fire: 1.5 }, loot: [['shroom', 1, 2], ['essence', 0, 1]],
  make() { const g = new THREE.Group(), m = mat({ rim: 1.8, glow: 1.5 }), b = new THREE.Group(); g.add(b); mesh([p(geo.cyl(.22, .32, .62, 12), '#cdbfe0', [0, .42, 0], [0, 0, 0], [1, 1, 1], { top: '#fff4ff' }), ...eye(.12, .5, .25, 1.15), ...eye(-.12, .5, .25, 1.15), p(geo.box(.09, .05, .04, .02), '#5a1a4a', [0, .34, .29]), ...[-1, 1].map(s => p(geo.sph(.13, 9, 6), '#8a7aa8', [s * .17, .08, .05], [0, 0, 0], [1, .7, 1.4]))], m, b); const cap = new THREE.Group(); cap.position.y = .72; b.add(cap); mesh([shroomGeo('m', 5).clone().translate(0, -.86, 0).scale(1.05, 1.05, 1.05)].map(q => { const c = q.attributes, keep = []; for (let i = 0; i < c.position.count; i += 3) if (c.position.getY(i) > -.12 && c.position.getY(i + 1) > -.12 && c.position.getY(i + 2) > -.12) keep.push(i, i + 1, i + 2); const o = new THREE.BufferGeometry(); for (const k in c) { const n = c[k].itemSize, a = new Float32Array(keep.length * n); keep.forEach((v, i) => { for (let j = 0; j < n; j++) a[i * n + j] = c[k].array[v * n + j]; }); o.setAttribute(k, new THREE.BufferAttribute(a, n)); } return o; }), m, cap); return { g, b, m, cap }; },
  anim(m, dt, time, w, h) { const { M } = m, zz = m.st === 'sleep', hop = m.v ? Math.abs(Math.sin(m.ph * .9)) : 0; M.b.position.y = damp(M.b.position.y, zz ? -.5 : hop * .4, zz ? 6 : 16, dt); const s = 1 + Math.sin(time * 2 + m.ph) * .03 + hop * .1 - h * .25; M.b.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); M.cap.scale.setScalar(1 + w * .5 - h * .3); M.cap.rotation.set(Math.sin(m.ph * .9) * .1 * (m.v ? 1 : .3), 0, Math.cos(m.ph * .7) * .08); if (w) M.b.rotation.z = Math.sin(time * 50) * .05 * w; else M.b.rotation.z = 0; },
  onWake(m) { sfx.pick(); burst(m.x, m.y + .1, m.z, '#6a5a44', 8, 2.6, .1); },
  ai(m, d, dt) {
    const pl = G.player, D = m.D; if (m.st === 'wind') { face(m, pl.x, pl.z, 5, dt); if (m.t > m.w) { m.st = 'hit'; m.t = 0; sfx.splat(); spores(m.x, m.z, m.dmg); } }
    else if (m.st === 'hit') { if (m.t > .5) { m.st = 'chase'; m.cd = D.cd * rand(.8, 1.2); } }
    else if (sees(m, d)) { m.st = 'chase'; if (m.cd > .9) { if (d < 6) move(m, m.x * 2 - pl.x, m.z * 2 - pl.z, D.spd * .8, dt); else face(m, pl.x, pl.z, 6, dt); } else if (d > D.range * .7) move(m, pl.x, pl.z, D.spd, dt); else face(m, pl.x, pl.z, 6, dt); if (d < D.range && m.cd < 0) windup(m, {}); }
    else m.st = 'idle';
  },
});
// Облако спор: ранит, пока стоишь внутри
export function spores(x, z, dmg, r = 2.2) { const y = heightAt(x, z); vfx.wave(x, z, r, '#ff9cf0', .4); vfx.smoke(x, y + .6, z, { n: 10, s: 1.7, color: '#c060b8', l: 2.2, up: .25, v: 1.6 }); field({ x, z, r, t: 2.6, delay: .12, every: .6, tick: f => { const q = G.player; if (!q.dead && dist2(q.x, q.z, f.x, f.z) < f.r) G.hurt(dmg * .75, f.x, f.z); }, each: (dt, f) => { if (Math.random() < dt * 34) { const a = rand(6.28), k = Math.sqrt(Math.random()) * r; spark(f.x + Math.cos(a) * k, y + rand(.1, 1.3), f.z + Math.sin(a) * k, '#ff9cf0', { v: .3, up: .4, s: .2, l: .9 }); } } }); }

// Шахтёр не заметил, что смена кончилась
export const helmetMesh = () => { const o = new THREE.Mesh(helmetGeo(), propMat()); o.castShadow = true; return o; };
let hg; const helmetGeo = () => hg ??= merge([p(new THREE.SphereGeometry(.44, 16, 8, 0, 6.2832, 0, 1.6), '#d9a12a', [0, 0, 0], [0, 0, 0], [1, .82, 1.06], { top: '#ffe08a' }), p(geo.cyl(.58, .58, .05, 18), '#c98f20', [0, 0, .04]), p(geo.cyl(.11, .13, .12, 10), '#fff6c8', [0, .16, .43], [1.35, 0, 0], [1, 1, 1], { glow: 1 })]);
defMob('miner', { ...MOBS.minion, n: 'Скелет-шахтёр', arm: { r: 'pickaxe' }, look: { tint: '#e8d4ac', dis: '#8ff4ff' }, hp: 66, dmg: 16, spd: 3.3, h: 1.7, range: 2.2, wind: .6, xp: 26, loot: [['bone', 0, 2], ['ore', 0, 2], ['coin', 1, 3]], init(m) { const b = m.R.bones.head; if (b) m.R.attachTo(b, helmetMesh(), [0, .5, .02]); } });
