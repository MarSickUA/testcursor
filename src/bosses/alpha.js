// Белый вожак: хозяин логова в глухом лесу. Кружит, бросается, прыгает и воет, созывая стаю
import { THREE, G, clamp, lerp, damp, smooth, rand, pick, dist2, angDiff, geo, p, merge, mesh, mat } from '../core.js';
import { heightAt, Z } from '../zone.js';
import { Batch, fadeMat } from '../assets.js';
import { defMob, spawnMob, removeMob, mobs, BEAST, windup, move, face, count } from '../mobs.js';
import { S } from '../data.js';
import { ring, burst, spark, quake, buzz } from '../fx.js';
import { vfx } from '../vfx.js';
import { collide } from '../builds.js';
import { sfx } from '../audio.js';

export const DEN = { x: -40, z: 41 }; const TOP = 3.1, ICE = '#cfeaff';
const back = (m, cd) => { m.st = 'chase'; m.t = 0; m.cd = cd; m.side = pick([-1, 1]); };
// Прыжок в точку: дуга, круг на земле, удар при касании
function leap(m, x, z, T, h, r) { m.st = 'air'; m.t = 0; m.T = T; m.jh = h; m.jr = r; m.x0 = m.x; m.z0 = m.z; m.a0 = m.alt; m.tx = x; m.tz = z; m.rot = Math.atan2(x - m.x, z - m.z); m.R.shot('Gallop_Jump', { from: .16, speed: .62 / T, fade: .05 }); burst(m.x, m.y + .1, m.z, '#c9b68e', 8, 3, .13); }
function howl(m) { sfx.howl(); quake(.35); m.waves = 0; m.R.loop('Idle_2'); }

defMob('alpha', {
  n: 'Белый вожак', boss: true, rig: 'wolf', k: 1.36, look: { tint: new THREE.Color(3, 3.15, 3.5), rim: 2.4, dis: '#bfe4ff' }, c: BEAST, hp: 900, dmg: 17, spd: 6.6, r: .8, h: 1.7, see: 99, range: 2.6, wind: .45, cd: 1, xp: 130, fx: '#e6edf8', zoom: 1.18, phases: [.66, .33], weak: { fire: 1.2 }, loot: [['hide', 5, 7], ['meat', 3, 4], ['coin', 12, 16], ['essence', 1, 2]],
  init(m) {
    m.st = 'perch'; m.t = 0; m.alt = TOP; m.immune = true; m.side = 1; m.calls = 0; m.nk = 0; m.grow = 1; const H = m.R.bones.Head; if (H) { m.eyes = [-1, 1].map(s => m.R.attachTo(H, mesh([p(geo.sph(.045, 8, 6), '#9fe8ff', [0, 0, 0], [0, 0, 0], [1, 1, 1], { glow: 1 })], mat({ glow: 3 })), [s * .105, .2, .13])); }
  },
  // Шея вверх, когда воет. Клипа воя в наборе нет, поэтому поворачиваем кости поверх стойки
  pose(m, dt) {
    const up = m.st === 'howl' || m.st === 'perch' && m.t > .5 && m.t < 2.1; m.nk = damp(m.nk, up ? 1 : 0, up ? 7 : 9, dt); if (m.nk > .01) { const b = m.R.bones, k = m.nk, w = Math.sin(m.t * 26) * .03 * k; for (const [n, a] of [['Neck1', .34], ['Neck2', .3], ['Neck3', .26], ['Head', .34]]) b[n]?.rotateX(a * k + w); }
  },
  die(m) {
    const first = !S.flags.alpha; S.flags.alpha = 1; G.stop = .25; quake(.8); buzz(220); vfx.wave(m.x, m.z, 7, ICE, .7); for (const o of mobs) if (o.k === 'wolf' && o.hp > 0) { o.st = 'flee'; o.t = 0; o.D = { ...o.D, ai: 'prey', see: 30, pack: false }; }
    if (first) setTimeout(() => { sfx.level(); G.ui.title('Клык вожака', '+10% к урону навсегда'); G.save(); G.ui.refresh(); }, 2000);
  },
  ai(m, d, dt) {
    const pl = G.player, D = m.D, ph = m.hp < m.max * .33 ? 2 : m.hp < m.max * .66 ? 1 : 0, fast = [1, 1.12, 1.28][ph];
    if (m.st === 'perch') { m.alt = TOP; if (m.t < .5) face(m, pl.x, pl.z, 9, dt); if (m.t > .55 && !m.cried) { m.cried = true; howl(m); } wail(m, dt); if (m.t > 2.5) { m.immune = false; const a = Math.atan2(pl.x - DEN.x, pl.z - DEN.z), l = Math.min(dist2(pl.x, pl.z, DEN.x, DEN.z) - 1, 7.5); leap(m, DEN.x + Math.sin(a) * l, DEN.z + Math.cos(a) * l, .72, 1.6, 2.5); ring(m.tx, m.tz, 2.5, .72, '#ff3b30'); sfx.roar(); } return; }
    if (pl.dead || dist2(m.x, m.z, DEN.x, DEN.z) > 46) { spark(m.x, m.y + 1, m.z, ICE, { n: 24, v: 2, s: .4 }); removeMob(m); return; }
    if (m.st === 'chase' || m.st === 'idle') {
      if (ph > m.calls && d > 2) { m.calls = ph; m.st = 'howl'; m.t = 0; m.summon = 2; m.R.stopShot(.1); howl(m); G.ui.toast(ph > 1 ? 'Вожак рассвирепел' : 'Вожак зовёт стаю'); return; }
      // кружит боком к герою, иногда меняет сторону
      const R = 5.4, a = Math.atan2(m.x - pl.x, m.z - pl.z); if (Math.random() < dt * .35 || m.stuck > .2) m.side = -m.side; if (d > R + 2.4) move(m, pl.x, pl.z, D.spd * fast * 1.1, dt); else { const b = a + m.side * (.62 + clamp(R - d, -1, 2) * .1), q = R + (m.cd < .3 ? -1 : 0); move(m, pl.x + Math.sin(b) * q, pl.z + Math.cos(b) * q, D.spd * fast * .82, dt); }
      if (m.cd < 0 && d < 10) { const T = 1 / fast; m.a = d > 6.4 ? 'pounce' : pick(ph ? ['bite', 'bite', 'pounce', 'combo'] : ['bite', 'bite', 'pounce']); if (m.a === m.last && Math.random() < .6) m.a = m.a === 'bite' ? 'pounce' : 'bite'; m.last = m.a; m.n = m.a === 'combo' ? 3 : 1; bite(m, pl, m.a === 'pounce' ? .56 * T : D.wind * T); }
    } else if (m.st === 'wind') { if (m.t < m.w * .8) face(m, pl.x, pl.z, 9, dt); if (m.t > m.w) { m.did = false; if (m.a === 'pounce') { const l = Math.min(d, 9.5), a = Math.atan2(pl.x - m.x, pl.z - m.z) + (pl.v > 2 ? angDiff(Math.atan2(pl.x - m.x, pl.z - m.z), pl.mA ?? 0) * .08 : 0); const x = m.x + Math.sin(a) * l, z = m.z + Math.cos(a) * l; leap(m, x, z, .6, 2.1, 2.3); ring(x, z, 2.3, .6, '#ff3b30'); } else { m.st = 'dash'; m.t = 0; sfx.swing(); } } }
    else if (m.st === 'dash') { const sp = 15.5 * fast, ox = m.x, oz = m.z; m.v = 9; m.x += Math.sin(m.rot) * sp * dt; m.z += Math.cos(m.rot) * sp * dt; const ex = m.x, ez = m.z; collide(m, D.r, true); const hit = dist2(ex, ez, m.x, m.z) > sp * dt * .5; if (Math.random() < dt * 40) burst(m.x, m.y + .1, m.z, '#c9b68e', 2, 2, .1); if (!m.did && d < 2 && Math.abs(angDiff(m.rot, Math.atan2(pl.x - m.x, pl.z - m.z))) < 1.4) { m.did = true; G.hurt(m.dmg, m.x, m.z, m); } if (hit && m.t > .08 && !m.did) { m.st = 'dizzy'; m.t = 0; quake(.5); sfx.slam(); m.x = ox; m.z = oz; m.kx = -Math.sin(m.rot) * 5; m.kz = -Math.cos(m.rot) * 5; m.R.shot('Idle_HitReact_Left', { speed: .7 }); } else if (m.t > .34) { if (--m.n > 0) bite(m, pl, .3 / fast); else back(m, D.cd * rand(.9, 1.4) / fast); } }
    else if (m.st === 'air') { const k = clamp(m.t / m.T); m.x = lerp(m.x0, m.tx, k); m.z = lerp(m.z0, m.tz, k); m.alt = lerp(m.a0, 0, k) + Math.sin(Math.PI * k) * m.jh; if (k >= 1) { m.alt = 0; collide(m, D.r, true); G.blast(m.x, m.z, m.jr, m.dmg * 1.15); burst(m.x, m.y + .1, m.z, '#c9b68e', 14, 4.4, .15); m.st = 'land'; m.t = 0; } }
    else if (m.st === 'land') { if (m.t > .55 / fast) back(m, rand(.5, 1)); }
    else if (m.st === 'howl') {
      face(m, pl.x, pl.z, 3, dt); wail(m, dt); if (m.t > .9 && m.summon) { const n = m.summon + (ph > 1 ? 1 : 0); m.summon = 0; for (let i = 0; i < n && count('wolf') < 4; i++) for (let q = 0; q < 12; q++) { const a = rand(6.28), x = pl.x + Math.sin(a) * rand(10, 14), z = pl.z + Math.cos(a) * rand(10, 14); if (heightAt(x, z) < 1.2) continue; const o = spawnMob('wolf', x, z, { stay: true, hp: .8 }); if (o) { o.aggro = 60; spark(x, o.y + .6, z, ICE, { n: 10, v: 1.4, s: .3 }); } break; } } if (m.t > 1.7) back(m, .6);
    }
    else if (m.st === 'dizzy') { if (Math.random() < dt * 14) spark(m.x + rand(-.4, .4) + Math.sin(m.rot) * 1.2, m.y + 1.9, m.z + rand(-.4, .4) + Math.cos(m.rot) * 1.2, '#ffe45a', { v: .3, up: .4, s: .22, l: .5 }); if (m.t > 1.9) back(m, .4); }
  },
});
function bite(m, pl, T) { m.rot += clamp(angDiff(m.rot, Math.atan2(pl.x - m.x, pl.z - m.z)), -1.2, 1.2) * .6; windup(m, { c: m.a === 'pounce' ? 'Idle_2_HeadLow' : 'Attack', i: m.a === 'pounce' ? .9 : .42 }, T); }
function wail(m, dt) { const t = m.st === 'perch' ? m.t - .55 : m.t; if (t > 0 && t < 1.4 && t > m.waves * .42) { m.waves++; vfx.wave(m.x, m.z, 6 + m.waves * 2, ICE, .8); } if (t > 0 && t < 1.4 && Math.random() < dt * 26) spark(m.x + Math.sin(m.rot) * .9, m.y + m.alt + 2, m.z + Math.cos(m.rot) * .9, ICE, { v: .7, up: 1.6, s: .22, l: .9 }); }

// Логово: подкова валунов, кости, мёртвые деревья
export function buildDen(zone) {
  const { x: X, z: Q } = DEN, H = (x, z) => zone.terrain.heightAt(x, z), B = new Batch(30), put = (n, x, z, a = 0, s = 1, y = 0, R) => { B.add(n, X + x, H(X + x, Q + z) + y, Q + z, a, s); if (R) zone.colliders.add({ x: X + x, z: Q + z, r: R, h: 2 }); };
  const L = [], y0 = H(X, Q), rock = (x, y, z, s, i, t = '#c8c4bc') => L.push(p(geo.ico(1, 2), '#575560', [x, y, z], [i * .3, i * 1.7, 0], s, { top: t, jit: .75, flat: true, seed: i }), p(geo.sph(.6, 9, 6), '#4f8a3c', [x - .1 * s[0], y + s[1] * .86, z - .1], [0, i, .1], [s[0] * 1.05, .22, s[2] * .95], { top: '#8dc650' }));
  rock(0, 1.35, 0, [1.9, 1.75, 1.7], 1); rock(-2.3, .9, .5, [1.5, 1.5, 1.5], 2); rock(2.3, .85, .4, [1.5, 1.35, 1.5], 3); rock(-3.7, .5, 2.1, [1.1, 1.1, 1.2], 4); rock(3.8, .45, 2, [1.1, .95, 1.2], 5); rock(-1.1, .6, -1.7, [1.5, 1.2, 1.2], 6); rock(1.5, .5, -1.8, [1.4, 1.1, 1.1], 7); L.push(p(geo.sph(1, 14, 10), '#0b0d16', [0, .35, 1.25], [0, 0, 0], [1.05, 1, .65]));
  const o = mesh(L, mat({ fade: true, rim: .8 })); o.position.set(X, y0 - .1, Q); zone.group.add(o); for (const [x, z, r] of [[0, -.2, 2], [-2.3, .4, 1.5], [2.3, .4, 1.5], [-3.7, 2.1, 1.05], [3.8, 2, 1.05], [0, -1.9, 1.7]]) zone.colliders.add({ x: X + x, z: Q + z, r, h: 2.6 });
  put('ribcage', 1.3, 3.1, .7, 1.5, .3); put('skull', -.9, 3.5, .4, 1); put('skull', 2.4, 4.4, -.7, .8); put('bone-A', .2, 4.3, 1.1, 1.5, .1); put('bone-C', -2, 4.6, 2.2, 1.4, .1); put('bone-B', 1.1, 5.4, .3, 1.5, .06); put('bone-A', -3.1, 3.6, 2.7, 1.3, .1); put('ribcage', -3.4, 5.6, 2.2, 1.2, .25); put('tree-dead-large', -6.6, -.6, .6, 1.6, 0, .5); put('tree-dead-medium', 6.4, .4, 2.6, 1.7, 0, .4); put('tree-dead-small', 5.4, 5, 1.1, 1.4, 0, .3); put('post-skull', -5.4, 6.4, .5, 1, 0, .25); put('post-skull', 4.4, 7.4, -.6, 1, 0, .25); B.build(zone.group, fadeMat());
}
// Просыпается, когда герой подходит. Первый раз со второго дня; после победы возвращается раз в четыре дня
export function updateDen() { const q = G.player; if (S.day < 2 || G.busy || q.dead || G.title || Z.id !== 'isle' || (S.flags.alpha && S.day < (S.flags.alphaDay || 0) + 4) || mobs.some(m => m.D.boss) || dist2(q.x, q.z, DEN.x, DEN.z) > 9.5) return; S.flags.alphaDay = S.day; const m = spawnMob('alpha', DEN.x, DEN.z, { stay: true, hp: 1 + Math.max(0, Math.max(S.gear.sword, S.gear.bow, S.gear.staff) - 1) * .5 }); // крепнет вместе с оружием героя, он ведь возвращается
  if (!m) return; m.rot = Math.atan2(q.x - m.x, q.z - m.z); G.cine({ x: m.x, z: m.z, y: heightAt(m.x, m.z) + TOP + .9, dist: 8.5, pitch: .1, yaw: m.rot + .35, t: 2.2 }); G.ui.title('Белый вожак', 'Старый лес принадлежит ему'); }
