// Враги, звери и финальный Страж
import { THREE, G, clamp, damp, angDiff, rand, pick, dist2 } from './core.js';
import { heightAt, env, GROVE, LH, MOUNT } from './world.js';
import { MOB_MODEL } from './models.js';
import { S, perk } from './data.js';
import { collide, hurtBuild, builds } from './builds.js';
import { burst, spark, text, ring, drop, quake, buzz } from './fx.js';
import { sfx } from './audio.js';

export const MOBS = {
  slime: { n: 'Жижа', hp: 26, dmg: 9, spd: 2.6, r: .55, see: 9, range: 1.5, wind: .5, cd: 1.5, xp: 9, fx: '#5fe0a0', loot: [['fiber', 1, 2], ['berry', 0, 2]] },
  boar: { n: 'Кабан', hp: 42, dmg: 13, spd: 5.2, r: .6, see: 0, range: 1.9, wind: .55, cd: 1.6, xp: 14, fx: '#96643e', loot: [['meat', 1, 2], ['hide', 1, 2]] },
  shade: { n: 'Тенелап', hp: 46, dmg: 14, spd: 5, r: .6, see: 40, range: 2.1, wind: .45, cd: 1.3, xp: 20, fx: '#8a5cff', loot: [['essence', 0, 1], ['hide', 0, 1]] },
  wisp: { n: 'Осколок', hp: 52, dmg: 13, spd: 3, r: .6, see: 13, range: 9, wind: .7, cd: 2.2, xp: 24, fx: '#cbb0ff', shoot: true, loot: [['essence', 1, 2], ['crystal', 0, 1]] },
  golem: { n: 'Страж маяка', hp: 2400, dmg: 26, spd: 2.7, r: 1.7, see: 60, range: 4.4, wind: 1, cd: 1.5, xp: 300, fx: '#a9a4a6', boss: true, loot: [['crystal', 6, 6], ['essence', 6, 6], ['ingot', 6, 6]] },
};
export const mobs = []; const shots = []; let spawnT = 0, nightSpawned = 0;
const shotG = new THREE.OctahedronGeometry(.22, 0), shotM = new THREE.MeshBasicMaterial({ color: '#d9b8ff' });
export function spawnMob(k, x, z) { const M = MOB_MODEL[k](), D = MOBS[k], sc = D.boss ? 1 : 1 + (S.day - 1) * .09; const m = { k, D, M, x, z, y: heightAt(x, z), rot: rand(6.28), hp: D.hp * sc, max: D.hp * sc, dmg: D.dmg * (D.boss ? 1 : 1 + (S.day - 1) * .06), st: 'idle', t: rand(2), cd: 1, ph: rand(6), hx: x, hz: z, flash: 0, kx: 0, kz: 0, grow: 0, tx: x, tz: z, stuck: 0 }; m.M.g.position.set(x, m.y, z); G.scene.add(M.g); mobs.push(m); return m; }
export function clearMobs() { for (const m of mobs) G.scene.remove(m.M.g); for (const s of shots) G.scene.remove(s.o); mobs.length = shots.length = 0; }
export const boss = () => mobs.find(m => m.D.boss);

export function hitMob(m, dmg, dx, dz, crit) {
  if (m.hp <= 0) return; m.hp -= dmg; m.flash = .12; m.aggro = 14; m.shown = 4; const k = m.D.boss ? .3 : 5.5; m.kx += dx * k; m.kz += dz * k; if (!m.D.boss && m.st === 'wind' && Math.random() < .5) { m.st = 'chase'; m.cd = .5; }
  text(m.x, m.y + (m.D.boss ? 3.5 : 1.7), m.z, Math.round(dmg), crit ? 'crit' : ''); burst(m.x, m.y + (m.D.boss ? 1.8 : .8), m.z, m.D.fx, crit ? 12 : 7, 4); crit ? sfx.crit() : sfx.hit();
  if (m.hp <= 0) { m.st = 'dead'; m.t = 0; S.stats.kills++; sfx.die(); buzz(m.D.boss ? 300 : 20); burst(m.x, m.y + .8, m.z, m.D.fx, m.D.boss ? 60 : 16, m.D.boss ? 9 : 5, m.D.boss ? .3 : .13); spark(m.x, m.y + .8, m.z, m.D.fx, { n: 14, v: 3, up: 2, s: .35, l: .9 }); for (const [i, a, b] of m.D.loot) { let n = Math.round(rand(a - .49, b + .49)) + (Math.random() < perk('luck') * .25 ? 1 : 0); while (n-- > 0) drop(i, 1, m.x, m.z); } G.addXp(m.D.xp); if (m.D.boss) G.win(); }
}
const spotOk = (x, z) => { const h = heightAt(x, z); return h > 1 && h < 14; };
function ringSpot(a, b) { for (let i = 0; i < 14; i++) { const an = rand(6.28), d = rand(a, b), x = G.player.x + Math.cos(an) * d, z = G.player.z + Math.sin(an) * d; if (spotOk(x, z) && dist2(x, z, LH.x, LH.z) > 14 && !builds.some(q => dist2(q.d.x, q.d.z, x, z) < 5)) return [x, z]; } }
function spawner(dt) {
  const pl = G.player; spawnT -= dt; if (spawnT > 0 || boss()) return; spawnT = 1.6;
  const cnt = k => mobs.reduce((n, m) => n + (m.k === k), 0), night = env.night > .8;
  if (night) { const quota = 3 + S.day * 2; if (nightSpawned < quota && cnt('shade') < Math.min(6, 1 + S.day)) { const s = ringSpot(17, 25); if (s) { spawnMob('shade', ...s); nightSpawned++; spawnT = Math.max(3, 9 - S.day); spark(s[0], heightAt(...s) + 1, s[1], '#8a5cff', { n: 16, v: 2, s: .5 }); } } } else nightSpawned = 0;
  if (cnt('slime') < 4) { const s = ringSpot(26, 42); if (s) spawnMob('slime', ...s); }
  if (cnt('boar') < 3 && !night) { const s = ringSpot(28, 44); if (s) spawnMob('boar', ...s); }
  if (dist2(pl.x, pl.z, GROVE.x, GROVE.z) < 45 && cnt('wisp') < 4) { const a = rand(6.28), d = rand(4, 19), x = GROVE.x + Math.cos(a) * d, z = GROVE.z + Math.sin(a) * d; if (dist2(x, z, pl.x, pl.z) > 14) spawnMob('wisp', x, z); }
}
function move(m, tx, tz, sp, dt) {
  const a = Math.atan2(tx - m.x, tz - m.z) + (m.avoid || 0); m.rot += angDiff(m.rot, a) * Math.min(1, dt * 9); const px = m.x, pz = m.z;
  m.x += Math.sin(m.rot) * sp * dt; m.z += Math.cos(m.rot) * sp * dt; if (heightAt(m.x, m.z) < .1) { m.x = px; m.z = pz; }
  const b = collide(m, m.D.r, true); m.v = sp; const got = dist2(px, pz, m.x, m.z); m.stuck = got < sp * dt * .45 ? m.stuck + dt : Math.max(0, m.stuck - dt * 2);
  if (m.stuck > .35) { m.stuck = 0; m.avoid = pick([-1.1, 1.1]); m.avT = .7; } if (m.avT > 0 && (m.avT -= dt) <= 0) m.avoid = 0; return b;
}
export function updateMobs(dt, time) {
  spawner(dt); const pl = G.player;
  for (let i = mobs.length - 1; i >= 0; i--) {
    const m = mobs[i], D = m.D, d = dist2(m.x, m.z, pl.x, pl.z), g = m.M.g; m.v = 0; m.t += dt; m.cd -= dt; m.flash -= dt; m.shown = (m.shown || 0) - dt; m.aggro = (m.aggro || 0) - dt;
    if (m.st === 'dead') { const T = D.boss ? 2.2 : .45; g.scale.setScalar(Math.max(.001, 1 - m.t / T)); if (D.boss) { g.position.y -= dt; if (Math.random() < dt * 20) burst(m.x + rand(-1, 1), m.y + rand(1, 3), m.z + rand(-1, 1), '#a9a4a6', 4, 4, .2); } if (m.t > T) { G.scene.remove(g); g.traverse(o => o.geometry?.dispose()); mobs.splice(i, 1); } continue; }
    if (d > 75 && !D.boss) { G.scene.remove(g); mobs.splice(i, 1); continue; }
    if (m.k === 'shade' && env.night < .25) { m.hp = 0; m.st = 'dead'; m.t = 0; spark(m.x, m.y + .8, m.z, '#ffb35e', { n: 18, v: 1.5, up: 2.5, s: .4, l: 1 }); continue; } // рассвет сжигает тварей
    m.grow = Math.min(1, m.grow + dt * 2.5);
    m.x += m.kx * dt; m.z += m.kz * dt; m.kx = damp(m.kx, 0, 9, dt); m.kz = damp(m.kz, 0, 9, dt);
    const angry = !pl.dead && !G.title && (d < (D.see * (m.st === 'chase' ? 1.6 : 1)) || m.aggro > 0);
    if (D.boss) bossAI(m, d, dt); else if (m.st === 'wind') {
      if (!D.shoot || m.t < D.wind * .8) m.rot += angDiff(m.rot, Math.atan2(pl.x - m.x, pl.z - m.z)) * dt * 5;
      if (m.t > D.wind) { m.st = 'hit'; m.t = 0; m.did = false; if (D.shoot) shoot(m.x, m.y + 1.3, m.z, pl.x, pl.y + .8, pl.z, m.dmg); }
    } else if (m.st === 'hit') {
      if (!D.shoot) { const sp = m.k === 'slime' ? 7 : 9; if (m.t < .22) { m.x += Math.sin(m.rot) * sp * dt; m.z += Math.cos(m.rot) * sp * dt; const b = collide(m, D.r, true); if (!m.did && b) { m.did = true; hurtBuild(b, m.dmg * 1.4); } else if (!m.did && d < D.r + 1) { m.did = true; G.hurt(m.dmg, m.x, m.z); } } }
      if (m.t > .4) { m.st = 'chase'; m.cd = D.cd * rand(.8, 1.2); }
    } else if (angry) {
      m.st = 'chase'; if (D.shoot && d < 5) move(m, m.x * 2 - pl.x, m.z * 2 - pl.z, D.spd, dt); else if (d > D.range * .85) { const b = move(m, pl.x, pl.z, D.spd * (d > 10 ? 1.15 : 1), dt); if (b && m.cd < 0) { m.st = 'wind'; m.t = 0; } } else m.rot += angDiff(m.rot, Math.atan2(pl.x - m.x, pl.z - m.z)) * dt * 6;
      if (d < D.range && m.cd < 0) { m.st = 'wind'; m.t = 0; }
    } else { m.st = 'idle'; if (m.t > 3) { m.t = rand(-3, 0); const a = rand(6.28); m.tx = m.hx + Math.cos(a) * 6; m.tz = m.hz + Math.sin(a) * 6; } if (dist2(m.x, m.z, m.tx, m.tz) > .7) move(m, m.tx, m.tz, D.spd * .32, dt); }
    for (const o of mobs) if (o !== m && o.hp > 0) { const q = dist2(o.x, o.z, m.x, m.z), r = o.D.r + D.r; if (q < r && q > .01) { m.x += (m.x - o.x) / q * (r - q) * .3; m.z += (m.z - o.z) / q * (r - q) * .3; } }
    for (const b of builds) if (b.d.k === 'spikes' && dist2(b.d.x, b.d.z, m.x, m.z) < 1 + D.r * .3 && (m.sp = (m.sp || 0) - dt) < 0) { m.sp = .7; hitMob(m, 13, 0, 0); b.d.hp -= 5; if (b.d.hp <= 0) { hurtBuild(b, 1); break; } }
    anim(m, dt, time);
  }
  for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; s.l -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.o.position.set(s.x, s.y, s.z); s.o.rotation.y += dt * 9; if (Math.random() < dt * 40) spark(s.x, s.y, s.z, '#a56bff', { up: .2, v: .2, s: .35, l: .4, spread: .05 }); const hit = Math.hypot(s.x - pl.x, s.y - pl.y - .8, s.z - pl.z) < .75 && !pl.dead, w = { x: s.x, z: s.z }; if (hit) G.hurt(s.d, s.x - s.vx, s.z - s.vz); if (hit || s.l < 0 || s.y < heightAt(s.x, s.z) || collide(w, .1, true)) { burst(s.x, s.y, s.z, '#cbb0ff', 6, 3, .08); G.scene.remove(s.o); shots.splice(i, 1); } }
}
function shoot(x, y, z, tx, ty, tz, d, v = 11) { const l = Math.hypot(tx - x, ty - y, tz - z) || 1, o = new THREE.Mesh(shotG, shotM); G.scene.add(o); shots.push({ x, y, z, vx: (tx - x) / l * v, vy: (ty - y) / l * v, vz: (tz - z) / l * v, l: 3, d, o }); sfx.shoot(); }
const blast = (r, dmg) => (x, z) => { sfx.slam(); quake(.7); buzz(60); burst(x, heightAt(x, z) + .2, z, '#9a8a70', 20, 6, .18); spark(x, heightAt(x, z) + .3, z, '#ffb340', { n: 14, v: 5, up: 2, s: .4 }); const pl = G.player; if (dist2(pl.x, pl.z, x, z) < r) G.hurt(dmg, x, z); for (const b of [...builds]) if (dist2(b.d.x, b.d.z, x, z) < r) hurtBuild(b, dmg * 2); };
// Страж: удар, рывок, камнепад; ниже половины здоровья ускоряется
function bossAI(m, d, dt) {
  const pl = G.player, D = m.D, rage = m.hp < m.max * .5; m.M.em.color.set(rage ? '#ff4b2e' : '#ffb340'); if (pl.dead) { m.st = 'idle'; return; }
  if (m.st === 'idle') { if (m.t > 2) { m.st = 'chase'; m.cd = 1; } return; }
  if (rage && !m.roared) { m.roared = true; sfx.roar(); quake(.8); G.ui.toast('Страж в ярости'); }
  if (m.st === 'chase') {
    if (d > 3.2) move(m, pl.x, pl.z, D.spd * (rage ? 1.5 : 1), dt); else m.rot += angDiff(m.rot, Math.atan2(pl.x - m.x, pl.z - m.z)) * dt * 4;
    if (m.cd < 0) { m.t = 0; const T = rage ? .75 : 1; m.w = T; m.a = d < 5 ? pick(['slam', 'slam', 'rain']) : pick(['rain', 'dash', 'dash', 'fan']); m.st = 'wind'; const f = 2.4;
      if (m.a === 'slam') ring(m.x + Math.sin(m.rot) * f, m.z + Math.cos(m.rot) * f, 3.9, T, '#ff3b30', blast(3.9, m.dmg));
      if (m.a === 'rain') for (let i = 0; i < (rage ? 7 : 4); i++) ring(pl.x + (i ? rand(-6, 6) : 0), pl.z + (i ? rand(-6, 6) : 0), 2.2, T + .2 + i * .22, '#ff7a1f', blast(2.2, m.dmg * .75)); }
  } else if (m.st === 'wind') { if (m.a !== 'slam' && m.t < m.w * .7) m.rot += angDiff(m.rot, Math.atan2(pl.x - m.x, pl.z - m.z)) * dt * 6; if (m.t > m.w) { m.st = m.a === 'dash' ? 'dash' : 'rec'; m.t = 0; m.did = false; if (m.a === 'fan') for (let i = -2; i <= 2; i++) { const a = m.rot + i * .28; shoot(m.x + Math.sin(a) * 2, m.y + 1.6, m.z + Math.cos(a) * 2, m.x + Math.sin(a) * 14, m.y + .7, m.z + Math.cos(a) * 14, m.dmg * .6, 12); } } }
  else if (m.st === 'dash') { const sp = rage ? 17 : 14; m.x += Math.sin(m.rot) * sp * dt; m.z += Math.cos(m.rot) * sp * dt; if (heightAt(m.x, m.z) < 1) m.t = 9; const b = collide(m, D.r, true); if (b) hurtBuild(b, 200 * dt + 6); if (Math.random() < dt * 40) burst(m.x, m.y + .2, m.z, '#9a8a70', 3, 3, .14); if (!m.did && d < 2.7) { m.did = true; G.hurt(m.dmg, m.x, m.z); quake(.6); } if (m.t > .75) { m.st = 'rec'; m.t = 0; } }
  else if (m.t > (rage ? .7 : 1.1)) { m.st = 'chase'; m.cd = rage ? .5 : D.cd; }
}
function anim(m, dt, time) {
  const { M, D } = m, g = M.g; m.y = damp(m.y, heightAt(m.x, m.z), 14, dt); g.position.set(m.x, m.y, m.z); g.rotation.y = m.rot; g.scale.setScalar(m.grow); m.ph += dt * (3 + m.v * 2.2); const w = m.st === 'wind' ? clamp(m.t / (m.w || D.wind)) : 0, h = m.st === 'hit' ? Math.sin(clamp(m.t / .3) * Math.PI) : 0;
  const base = m.k === 'wisp' ? ['#5a35c4', .5] : ['#000', 0]; if (m.flash > 0) { M.m.emissive.set('#fff'); M.m.emissiveIntensity = .85; } else if (w > 0) { M.m.emissive.set('#ff2a1a'); M.m.emissiveIntensity = w * .55; } else { M.m.emissive.set(base[0]); M.m.emissiveIntensity = base[1]; }
  if (m.k === 'slime') { const hop = m.v ? Math.abs(Math.sin(m.ph * .8)) : 0, s = 1 + Math.sin(m.ph * 1.2) * .05 - w * .3 + h * .25 + hop * .16; M.b.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); M.b.position.y = hop * .45 + h * .5; }
  else if (m.k === 'wisp') { M.b.position.y = 1.3 + Math.sin(time * 2 + m.ph * .1) * .18; M.spin.rotation.y += dt * (2 + w * 14); M.b.scale.setScalar(1 + w * .25); }
  else if (D.boss) { const s = Math.sin(m.ph * .55) * (m.v ? 1 : 0), up = m.a === 'dash' ? .6 : 1; M.lL.rotation.x = s * .6; M.lR.rotation.x = -s * .6; const r = m.st === 'rec' ? Math.max(0, 1 - m.t * 2) : 0; M.aL.rotation.x = damp(M.aL.rotation.x, w ? -2.5 * w * up : r ? .5 : -s * .5, 12, dt); M.aR.rotation.x = damp(M.aR.rotation.x, w ? -2.5 * w * up : r ? .5 : s * .5, 12, dt); M.b.rotation.x = damp(M.b.rotation.x, w ? -.22 : r || m.st === 'dash' ? .4 : 0, 9, dt); M.b.position.y = 2 + Math.abs(s) * .15 + Math.sin(time * 1.6) * .05; }
  else { const s = m.v ? Math.sin(m.ph) * .75 : 0; M.legs.forEach((l, i) => { l.rotation.x = (i % 3 ? s : -s); }); M.b.position.y = m.v ? Math.abs(Math.sin(m.ph)) * .1 : Math.sin(time * 2 + m.hx) * .02; M.b.rotation.x = w * -.28 + h * .3; M.b.position.z = -w * .25; M.h.rotation.x = w * .5 - h * .4 + (m.st === 'idle' && !m.v && m.k === 'boar' ? .5 : 0); }
}
