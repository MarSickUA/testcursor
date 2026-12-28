// Волчонок из логова вожака. Бегает рядом, кусает врагов, выкапывает находки и растёт вместе с победами
import { THREE, G, clamp, damp, angDiff, rand, pick, dist2, geo, p, mesh, mat } from './core.js';
import { S } from './data.js';
import { Z, heightAt } from './zone.js';
import { Rig, needRig, rigReady } from './rig.js';
import { mobs, hitMob, mid } from './mobs.js';
import { power } from './combat.js';
import { collide } from './builds.js';
import { burst, spark, text, drop, buzz } from './fx.js';
import { sfx } from './audio.js';
import { DEN } from './bosses/alpha.js';

// S.pet: { k: побед вместе, love: сколько раз гладили }. Рост: сколько побед до следующего размера
const GROW = [0, 12, 35, 80, 160], SIZE = [.44, .52, .6, .7, .82], BITE = [.3, .36, .43, .5, .6], AGE = ['Волчонок', 'Резвый волчонок', 'Молодой волк', 'Волк', 'Белый волк'];
export const petLvl = () => { let l = 0; while (l < 4 && (S.pet?.k || 0) >= GROW[l + 1]) l++; return l; };
export const petName = () => S.pet && AGE[petLvl()];
let R, g, lvl = -1, loading, at = { x: DEN.x + .5, z: DEN.z + 4.3 }, q = { x: 0, y: 0, z: 0, v: 0, rot: 0, st: 'idle', t: 0, cd: 0, dig: 60, side: 1, foe: null, stuck: 0 };
const wild = () => !S.pet && S.flags.alpha && Z.id === 'isle';
function body() {
  const l = S.pet ? petLvl() : 0; if (R && lvl === l) return true; if (!rigReady('wolf')) { loading ??= needRig('wolf').catch(() => {}).then(() => { loading = null; }); return false; }
  if (R) { R.dispose(); g = null; } lvl = l; R = new Rig('wolf', { scale: SIZE[l], tint: new THREE.Color(3, 3.15, 3.5), rim: 2 }); g = R.obj; const H = R.bones.Head; if (H) for (const s of [-1, 1]) R.attachTo(H, mesh([p(geo.sph(.05, 8, 6), '#9fe8ff', [0, 0, 0], [0, 0, 0], [1, 1, 1], { glow: 1 })], mat({ glow: 2 })), [s * .105, .2, .13]); G.scene.add(g); R.loop('Idle'); return true;
}
const bob = (t, c = 'crit') => text(q.x, q.y + SIZE[lvl] * 2 + .5, q.z, t, c), go = s => { q.st = s; q.t = 0; };
// Рядом с героем при входе в локацию
export function petArrive() { const h = G.player; if (g) g.visible = false; q.foe = null; go('idle'); if (S.pet) { q.x = h.x - Math.sin(h.rot) * 1.6; q.z = h.z - Math.cos(h.rot) * 1.6; collide(q, .3, true); q.rot = h.rot; } else { q.x = at.x; q.z = at.z; q.rot = .3; } q.y = heightAt(q.x, q.z); }
function walk(x, z, sp, dt) { const a = Math.atan2(x - q.x, z - q.z); q.rot += angDiff(q.rot, a) * Math.min(1, dt * 10); q.v = damp(q.v, sp, 8, dt); const ox = q.x, oz = q.z; q.x += Math.sin(q.rot) * q.v * dt; q.z += Math.cos(q.rot) * q.v * dt; collide(q, .28, true); q.stuck = dist2(ox, oz, q.x, q.z) < q.v * dt * .4 ? q.stuck + dt : 0; }
export function updatePet(dt, time) {
  const h = G.player; if (!S.pet && !wild()) { if (g) g.visible = false; return; } if (!body()) return; g.visible = true; q.t += dt; q.cd -= dt; const d = dist2(q.x, q.z, h.x, h.z), l = lvl, sp = 5.6 + l * .3; let target = 0;
  if (!S.pet) { if (d < 7) q.rot += angDiff(q.rot, Math.atan2(h.x - q.x, h.z - q.z)) * Math.min(1, dt * 4); if (d < 9 && q.cd < 0) { q.cd = rand(3, 6); sfx.bark?.(); R.shot('Idle_2_HeadLow', { to: 1.6, speed: 1.4 }); } }
  else if (h.dead) R.loop('Idle_2');
  else {
    if (d > 24 || q.stuck > 1.6 && d > 6) { q.x = h.x - Math.sin(G.cam.yaw + 3.14) * -2.5; q.z = h.z - Math.cos(G.cam.yaw + 3.14) * -2.5; q.stuck = 0; collide(q, .3, true); q.y = heightAt(q.x, q.z); go('idle'); spark(q.x, q.y + .5, q.z, '#cfeaff', { n: 10, v: 1.4, s: .22 }); }
    if (q.st !== 'pet' && q.st !== 'bite' && (!q.foe || q.foe.hp <= 0 || dist2(q.foe.x, q.foe.z, h.x, h.z) > 12)) { q.foe = null; let b = 9; for (const m of mobs) if (m.hp > 0 && m.aggro > 0 && !m.immune && (m.alt || 0) < 1.7 && m.st !== 'rise' && m.st !== 'sleep') { const k = dist2(m.x, m.z, h.x, h.z); if (k < b) { b = k; q.foe = m; } } if (q.foe && q.st !== 'run') { sfx.bark?.(); go('run'); } }
    if (q.st === 'pet') { q.rot += angDiff(q.rot, Math.atan2(h.x - q.x, h.z - q.z)) * Math.min(1, dt * 6); if (Math.random() < dt * 5) spark(q.x + rand(-.3, .3), q.y + SIZE[l] * 1.6, q.z + rand(-.3, .3), '#ff8fb0', { v: .2, up: 1.1, s: .22, l: 1 }); if (q.t > 1.5) go('idle'); }
    else if (q.st === 'bite') { const m = q.foe; if (q.t < .34) { q.x += Math.sin(q.rot) * dt * 5; q.z += Math.cos(q.rot) * dt * 5; } if (!q.did && q.t > .2) { q.did = true; if (m?.hp > 0 && dist2(m.x, m.z, q.x, q.z) < m.D.r + 1.9) { hitMob(m, power(best()) * BITE[l] * rand(.9, 1.1), Math.sin(q.rot), Math.cos(q.rot), false, { kb: .4 }); burst(m.x, mid(m), m.z, '#fff', 3, 2, .06); } } if (q.t > .55) go('idle'); collide(q, .28, true); }
    else if (q.foe) { const m = q.foe, k = dist2(m.x, m.z, q.x, q.z), r = m.D.r + 1.1; if (k > r) { target = sp + 2; walk(m.x, m.z, target, dt); } else { q.rot += angDiff(q.rot, Math.atan2(m.x - q.x, m.z - q.z)) * Math.min(1, dt * 12); if (q.cd < 0) { q.cd = rand(1.1, 1.6); q.did = false; go('bite'); R.shot('Attack', { from: .2, speed: 1.5, to: 1 }); } } }
    else if (q.st === 'dig') { if (Math.random() < dt * 16) burst(q.x + Math.sin(q.rot) * .7, q.y + .1, q.z + Math.cos(q.rot) * .7, '#8a6238', 2, 2.4, .09); if (q.t % .5 < dt) sfx.dig?.(); if (q.t > 1.9) { const f = pick(Z.outdoor ? ['berry', 'fiber', 'arrow', 'coin', 'bone', 'coin', 'shroom', l > 1 ? 'crystal' : 'coin', l > 2 ? 'ingot' : 'berry'] : ['bone', 'coin', 'arrow', 'coin', l > 1 ? 'crystal' : 'coin']); drop(f, f === 'arrow' ? 3 : f === 'coin' ? 2 + l : 1, q.x + Math.sin(q.rot), q.z + Math.cos(q.rot), .6); sfx.bark?.(); q.dig = rand(75, 130); go('idle'); } }
    else {
      const busy = mobs.some(m => m.aggro > 0 && dist2(m.x, m.z, h.x, h.z) < 16); if (!busy && !G.fishing) q.dig -= dt; if (h.v > 1.5 && Math.random() < dt * .15) q.side = -q.side;
      const a = h.rot + q.side * 2.3, tx = h.x + Math.sin(a) * 1.7, tz = h.z + Math.cos(a) * 1.7, k = dist2(tx, tz, q.x, q.z); if (q.move ? k > .5 : k > 1.7) { q.move = true; target = clamp(k * 2.6, 1.6, Math.max(sp, h.v * 1.18)); walk(tx, tz, target, dt); } else { q.move = false; if (d < 4) q.rot += angDiff(q.rot, h.v > .5 ? h.rot : Math.atan2(h.x - q.x, h.z - q.z)) * Math.min(1, dt * 3); if (q.dig < 0 && !busy) { q.dig = 9e9; go('dig'); bob('!', 'crit'); sfx.bark?.(); R.shot('Eating', { speed: 1.7, to: 2.3 }); } }
    }
  }
  if (!target) q.v = damp(q.v, 0, 9, dt); q.y = damp(q.y, heightAt(q.x, q.z), 14, dt); g.position.set(q.x, q.y, q.z); g.rotation.y = q.rot;
  if (q.v > .3) R.loop(q.v > 3 ? 'Gallop' : 'Walk', { speed: q.v > 3 ? clamp(q.v / 4.2 / SIZE[l] * .62, .9, 2.1) : clamp(q.v / 1.1 / SIZE[l] * .7, .8, 2.4), fade: .14, sync: true }); else if (!h.dead) R.loop('Idle', { fade: .2 });
  R.update(dt); const big = [1.32, 1.22, 1.12, 1.05, 1][l]; if (R.bones.Head) R.bones.Head.scale.setScalar(big); const w = q.st === 'pet' ? 16 : q.v > .3 ? 7 : 9; R.bones.Tail2?.rotateY(Math.sin(time * w) * (q.st === 'pet' ? .55 : .3)); R.bones.Tail4?.rotateY(Math.sin(time * w - .8) * .3);
}
const best = () => ['sword', 'bow', 'staff'].reduce((a, k) => S.gear[k] && power(k) > power(a) ? k : a, 'sword');
// Победы, в которых волчонок был рядом
export function grow(n = 1) { if (!S.pet) return; const a = petLvl(); S.pet.k = (S.pet.k || 0) + n; const b = petLvl(); if (b > a) { sfx.level(); bob('Подрос!', 'heal'); spark(q.x, q.y + .7, q.z, '#cfeaff', { n: 30, v: 2.2, up: 2, s: .32, l: 1 }); G.ui.toast(`${AGE[b]}: кусает сильнее`); } }
export function petInteract(h) {
  const d = dist2(q.x, q.z, h.x, h.z); if (!R || !g.visible) return; if (!S.pet) return d < 2.4 ? { t: 'Погладить волчонка', f: tame } : undefined;
  if (d > 1.9 || h.v > .6 || q.foe || q.st !== 'idle' || mobs.some(m => m.aggro > 0 && dist2(m.x, m.z, h.x, h.z) < 14)) return; return { t: 'Погладить', f: () => { S.pet.love = (S.pet.love || 0) + 1; go('pet'); h.rot = Math.atan2(q.x - h.x, q.z - h.z); h.rig.shot('Interact', { speed: 1.1 }); sfx.bark?.(); buzz(20); R.shot('Idle_2_HeadLow', { to: 1.4 }); if (S.pet.love % 10 === 0) grow(2); } };
}
function tame() { const h = G.player; h.rot = Math.atan2(q.x - h.x, q.z - h.z); G.ui.dialog('Волчонок', ['Он остался один. Рычит для порядка, а сам прячет нос в твою ладонь.'], [{ t: 'Взять с собой', f: () => { S.pet = { k: 0, love: 1 }; go('pet'); h.rig.shot('Interact', { speed: 1 }); sfx.level(); sfx.bark?.(); buzz(60); G.ui.title('Волчонок теперь с тобой', 'Растёт, когда вы побеждаете вместе'); G.addXp(30); G.save(); G.ui.refresh(); } }], null, { bye: 'Пока нет' }); }
// Любая победа рядом с волчонком засчитывается обоим (зовёт mobs.js)
export const petKill = m => { if (S.pet && m.D.dmg && dist2(q.x, q.z, m.x, m.z) < 16) grow(m.D.boss ? 10 : m.elite ? 2 : 1); };
export const pet = q;
