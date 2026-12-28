// Бой: снаряды, стихии, заклинания, сильные приёмы, удары по площади
import { G, clamp, rand, pick, dist2, angDiff } from './core.js';
import { Z, heightAt, push } from './zone.js';
import { S, GEAR, SPELLS, SKILLS, perk, bonus, maxHp, trophy, bless } from './data.js';
import { KIND } from './nodes.js';
import { mobs, hitMob, mid } from './mobs.js';
import { builds, hurtBuild } from './builds.js';
import { burst, spark, quake, buzz, ring, text } from './fx.js';
import { vfx } from './vfx.js';
import { flash } from './lamps.js';
import { sfx } from './audio.js';

export const shots = [], fields = [];
// Урон героя данным видом оружия без учёта случайности
export const power = k => GEAR[k][S.gear[k]].d * (1 + perk('dmg') * .15) * (1 + bonus(k)) * (trophy('alpha') ? 1.1 : 1) * (bless('dmg') ? 1.2 : 1) * (G.buff?.dmg || 1);
export const critRoll = (add = 0) => Math.random() < .07 + perk('crit') * .1 + bonus('crit') + add;
const pl = () => G.player, COL = { arrow: '#ffe7b0', fire: '#ff8a3a', ice: '#8fe4ff', storm: '#ffe45a', light: '#fff0b0', orb: '#b98bff', bone: '#c9b8ff' };

// Снаряд. team: 'hero' | 'mob'; kind: вид (см. vfx.projectile); a: курс; tx,ty,tz: точка прицела (для наклона); v: скорость; r: радиус попадания
// g: тяжесть; pierce: сколько врагов пробьёт; home: доводка на цель (рад/с); hit(m, s): своя обработка; boom: радиус взрыва
export function shoot(o) {
  const s = { team: 'hero', kind: 'arrow', v: 20, r: .3, life: 2.2, g: 0, pierce: 0, dmg: 10, ...o }, d = o.tx === undefined ? 9 : Math.max(1, dist2(s.x, s.z, o.tx, o.tz)); s.vx = Math.sin(s.a) * s.v; s.vz = Math.cos(s.a) * s.v; s.vy = o.ty === undefined ? 0 : clamp((o.ty - s.y) / d, -1.2, 1.2) * s.v + s.g * d / s.v * .5; s.seen = new Set(); s.fx = vfx.projectile(s.kind, s); G.scene.add(s.fx.o); shots.push(s); return s;
}
function endShot(s, i, x = s.x, y = s.y, z = s.z) { s.fx.end?.(x, y, z); G.scene.remove(s.fx.o); shots.splice(i, 1); }
export function clearShots() { while (shots.length) endShot(shots[0], 0); for (const f of fields) f.end?.(); fields.length = 0; }
export function updateShots(dt, time) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]; s.life -= dt; const p = pl();
    if (s.home) { const t = s.team === 'mob' ? !p.dead && p : nearest(s.x, s.z, 9, s.seen); if (t) { const a = Math.atan2(t.x - s.x, t.z - s.z), c = Math.atan2(s.vx, s.vz), n = c + clamp(angDiff(c, a), -s.home * dt, s.home * dt), sp = Math.hypot(s.vx, s.vz); s.vx = Math.sin(n) * sp; s.vz = Math.cos(n) * sp; } }
    s.vy -= s.g * dt; const steps = Math.ceil(s.v * dt / .4) || 1; let dead = false;
    for (let k = 0; k < steps && !dead; k++) {
      s.x += s.vx * dt / steps; s.y += s.vy * dt / steps; s.z += s.vz * dt / steps;
      if (s.team === 'hero') { for (const m of [...mobs]) { if (m.hp <= 0 || s.seen.has(m)) continue; if (Math.hypot(m.x - s.x, m.z - s.z) > m.D.r + s.r + .15 || s.y < m.y + m.alt - .4 || s.y > m.y + m.alt + m.D.h * (m.elite ? 1.2 : 1) + .4) continue; s.seen.add(m); const l = Math.hypot(s.vx, s.vz) || 1; s.hit ? s.hit(m, s) : hitMob(m, s.dmg, s.vx / l, s.vz / l, s.crit, { el: s.el }); vfx.impact(s.kind, s.x, s.y, s.z); if (s.boom) area({ x: s.x, z: s.z, r: s.boom, dmg: s.dmg * .5, el: s.el, not: m }); if (s.pierce-- <= 0) { dead = true; break; } } }
      else if (!p.dead && Math.hypot(s.x - p.x, s.z - p.z) < s.r + .4 && s.y > p.y - .2 && s.y < p.y + 1.9 && !p.rolling) { G.hurt(s.dmg, s.x - s.vx, s.z - s.vz, s.src, s); vfx.impact(s.kind, s.x, s.y, s.z); dead = true; }
      if (!dead && (s.y < heightAt(s.x, s.z) || solid(s))) { vfx.impact(s.kind, s.x, s.y, s.z, .7); if (s.boom && s.team === 'hero') area({ x: s.x, z: s.z, r: s.boom, dmg: s.dmg * .5, el: s.el }); if (s.stick) s.stick(s); dead = true; }
    }
    if (dead || s.life <= 0) { endShot(s, shots.indexOf(s)); continue; } s.fx.o.position.set(s.x, s.y, s.z); s.fx.update?.(dt, s, time);
  }
  for (let i = fields.length - 1; i >= 0; i--) { const f = fields[i]; f.t -= dt; f.n = (f.n ?? 0) - dt; f.each?.(dt, f); if (f.n <= 0) { f.n = f.every; f.tick(f); } if (f.t <= 0) { f.end?.(f); fields.splice(i, 1); } }
}
const _e = { x: 0, z: 0 };
function solid(s) { let hit = false; _e.x = s.x; _e.z = s.z; Z.colliders.near(s.x, s.z, 1, o => { if (!hit && s.y < heightAt(o.x, o.z) + (o.h || 2.6) && push(_e, .06, o)) hit = true; }); if (!hit && s.team === 'mob') for (const b of builds) if (dist2(b.d.x, b.d.z, s.x, s.z) < 1 && s.y < b.o.position.y + 1.6 && b.d.k !== 'spikes' && b.d.k !== 'fire') { hurtBuild(b, s.dmg); hit = true; break; } if (!hit) Z.field?.near(s.x, s.z, 1.5, n => { if (n.kind !== 'bush' && dist2(n.x, n.z, s.x, s.z) < ({ oak: .4, pine: .35, palm: .3, rock: .85, ore: .9, crystal: .5 }[n.kind] ?? KIND[n.kind].r * .8) * n.s && s.y < n.y + 3) hit = true; }); return hit; }
export function nearest(x, z, r, not) { let b = null, bd = r; for (const m of mobs) { if (m.hp <= 0 || not?.has(m) || m.st === 'rise') continue; const d = dist2(m.x, m.z, x, z) - m.D.r; if (d < bd) { bd = d; b = m; } } return b; }

// Удар героя по площади
export function area({ x, z, r, dmg, el, not, kb = 1, crit = false, each }) { let n = 0; for (const m of [...mobs]) { if (m === not || m.hp <= 0) continue; const d = dist2(m.x, m.z, x, z); if (d > r + m.D.r) continue; hitMob(m, dmg * rand(.92, 1.08), (m.x - x) / (d || 1), (m.z - z) / (d || 1), crit, { el, kb }); if (el) afflict(m, el, dmg); each?.(m); n++; } return n; }
// Удар врага по площади: герой и постройки
G.blast = (x, z, r, dmg, kind = 'slam') => { const y = heightAt(x, z), p = pl(); sfx.slam(); quake(.6); buzz(50); vfx.boom(kind, x, y, z, r); if (!p.dead && dist2(p.x, p.z, x, z) < r) G.hurt(dmg, x, z); for (const b of [...builds]) if (dist2(b.d.x, b.d.z, x, z) < r) hurtBuild(b, dmg * 2); };
// Длящаяся область: {x,z,r,t: сколько живёт, every: период, tick(f), each(dt,f), end(f)}
export const field = f => { f.n = f.delay ?? 0; fields.push(f); return f; };

// ---------- стихии на врагах: fire горит, ice замедляет и замораживает, storm оглушает, light лечит героя
export function afflict(m, el, dmg) {
  if (m.hp <= 0) return; const D = m.D, big = D.boss || D.heavy; if (el === 'fire' && D.res?.fire !== 0) { m.stf.fire = 3; m.burn = Math.max(m.burn || 0, dmg * .16); } if (el === 'ice') { m.stf.ice = 3; m.chill = (m.chill || 0) + 1; if (m.chill >= (big ? 6 : 3)) { m.chill = 0; m.frozen = big ? .9 : 2; vfx.impact('ice', m.x, mid(m), m.z, 1.8); sfx.freeze(); } } if (el === 'storm' && !big && m.st !== 'rise' && m.st !== 'sleep') { m.st = 'stun'; m.t = 0; m.stunT = .35; } if (el === 'light') pl().heal(Math.min(6, dmg * .08));
}
// Вызывается каждый кадр; возвращает множитель скорости (0 = заморожен)
export function afflicted(m, dt) {
  const f = m.stf; if (f.fire > 0) { f.fire -= dt; m.bt = (m.bt || 0) - dt; if (Math.random() < dt * 16) vfx.flame(m.x + rand(-.3, .3), mid(m), m.z + rand(-.3, .3), .5); if (m.bt <= 0) { m.bt = .5; hitMob(m, m.burn, 0, 0, false, { quiet: true, kb: 0 }); if (m.hp <= 0) return 0; } } else m.burn = 0;
  if (m.frozen > 0) { m.frozen -= dt; return 0; } if (f.ice > 0) { f.ice -= dt; return m.D.boss ? .75 : .55; } m.chill = 0; return 1;
}

// ---------- магия. t: {x,y,z} цель, a: курс, y: высота посоха
const RNG = 20;
export const CAST = {
  fire(o) { shoot({ kind: 'fire', el: 'fire', ...o, v: 17, r: .4, boom: 2.3, dmg: power('staff') * rand(.92, 1.08), crit: critRoll(), hit(m, s) { const l = Math.hypot(s.vx, s.vz); hitMob(m, s.dmg * (s.crit ? 2 : 1), s.vx / l, s.vz / l, s.crit, { el: 'fire' }); afflict(m, 'fire', s.dmg); } }); sfx.fire(); },
  ice(o) { shoot({ kind: 'ice', ...o, v: 24, r: .35, pierce: 1, dmg: power('staff') * .85 * rand(.92, 1.08), crit: critRoll(), hit(m, s) { const l = Math.hypot(s.vx, s.vz); hitMob(m, s.dmg * (s.crit ? 2 : 1), s.vx / l, s.vz / l, s.crit, { el: 'ice' }); afflict(m, 'ice', s.dmg); } }); sfx.ice(); },
  storm(o) { let from = { x: o.x, y: o.y, z: o.z }, d = power('staff') * .8, seen = new Set(), t = o.mob && o.mob.hp > 0 ? o.mob : nearest(o.x + Math.sin(o.a) * 5, o.z + Math.cos(o.a) * 5, 5); sfx.zap(); if (!t) { const e = { x: o.x + Math.sin(o.a) * 9, y: o.y, z: o.z + Math.cos(o.a) * 9 }; vfx.beam(from, e, COL.storm); return; } for (let i = 0; i < 4 && t; i++) { const e = { x: t.x, y: mid(t), z: t.z }, c = critRoll(); vfx.beam(from, e, COL.storm); vfx.impact('storm', e.x, e.y, e.z); hitMob(t, d * (c ? 2 : 1) * rand(.92, 1.08), 0, 0, c, { el: 'storm', kb: .3 }); afflict(t, 'storm', d); seen.add(t); from = e; d *= .7; t = nearest(e.x, e.z, 6.5, seen); } flash(from.x, from.y, from.z, COL.storm, 40, 11, .2); },
  light(o) { shoot({ kind: 'light', ...o, v: 19, r: .4, home: 3.4, pierce: 1, dmg: power('staff') * .8 * rand(.92, 1.08), crit: critRoll(), hit(m, s) { const l = Math.hypot(s.vx, s.vz); hitMob(m, s.dmg * (s.crit ? 2 : 1), s.vx / l, s.vz / l, s.crit, { el: 'light' }); afflict(m, 'light', s.dmg); } }); sfx.holy(); },
};
export const BIG = {
  fire(o) { const { x, z } = o.t, d = power('staff') * 4.2; ring(x, z, 4.4, .95, '#ff9a2e', () => { vfx.boom('meteor', x, heightAt(x, z), z, 4.4); sfx.slam(); quake(1); buzz(90); flash(x, heightAt(x, z) + 2, z, '#ff8a3a', 160, 24, .6); area({ x, z, r: 4.4, dmg: d, el: 'fire', kb: 2 }); field({ x, z, r: 3.6, t: 3.2, every: .5, tick: f => area({ x: f.x, z: f.z, r: f.r, dmg: d * .05, el: 'fire', kb: 0 }), each: (dt, f) => { if (Math.random() < dt * 30) { const a = rand(6.28), q = rand(f.r); vfx.flame(x + Math.cos(a) * q, heightAt(x, z) + .1, z + Math.sin(a) * q, .8); } } }); }, true); vfx.meteor?.(x, z, .95); sfx.fire(); },
  ice(o) { const p = pl(), d = power('staff') * 2; sfx.ice(); vfx.boom('nova', p.x, p.y, p.z, 6.6); quake(.5); flash(p.x, p.y + 1, p.z, '#8fe4ff', 90, 18, .5); area({ x: p.x, z: p.z, r: 6.6, dmg: d, el: 'ice', kb: .4, each: m => { m.frozen = Math.max(m.frozen || 0, m.D.boss ? .8 : 2.2); } }); },
  storm(o) { const p = pl(); field({ x: p.x, z: p.z, r: 13, t: 3.3, every: .3, tick: f => { const L = mobs.filter(m => m.hp > 0 && m.st !== 'rise' && dist2(m.x, m.z, p.x, p.z) < f.r), m = pick(L), x = m ? m.x : p.x + rand(-7, 7), z = m ? m.z : p.z + rand(-7, 7), y = m ? mid(m) : heightAt(x, z); vfx.beam({ x: x + rand(-2, 2), y: y + 14, z: z + rand(-2, 2) }, { x, y, z }, COL.storm, .22, 1.8); vfx.impact('storm', x, y, z, 1.4); flash(x, y + 1, z, COL.storm, 80, 16, .18); quake(.22); sfx.zap(); if (m) { hitMob(m, power('staff') * 1.15, 0, 0, critRoll(), { el: 'storm', kb: .2 }); afflict(m, 'storm', 1); } } }); },
  light(o) { const p = pl(), x = p.x, z = p.z; sfx.holy(); vfx.circle?.(x, z, 5, '#ffe9a0', 6); field({ x, z, r: 5, t: 6, every: .5, tick: f => { if (dist2(p.x, p.z, f.x, f.z) < f.r) { p.heal(maxHp() * .06); spark(p.x, p.y + .6, p.z, '#ffe9a0', { n: 6, v: .7, up: 1.8, s: .22 }); } area({ x: f.x, z: f.z, r: f.r, dmg: power('staff') * .35, el: 'light', kb: 0 }); }, each: (dt, f) => { if (Math.random() < dt * 26) { const a = rand(6.28), q = rand(f.r); spark(f.x + Math.cos(a) * q, heightAt(f.x, f.z) + .1, f.z + Math.sin(a) * q, '#ffe9a0', { up: 2.2, v: .1, s: .16, l: 1 }); } } }); },
};
// Град стрел: много стрел падает на цель
export function arrowRain(x, z) { const d = power('bow') * .75; ring(x, z, 3.8, .45, '#ffd76a', null, true); field({ x, z, r: 3.8, t: 1.5, delay: .4, every: .09, tick: f => { const a = rand(6.28), q = Math.sqrt(Math.random()) * f.r, X = f.x + Math.cos(a) * q, Z0 = f.z + Math.sin(a) * q, y = heightAt(X, Z0); vfx.falling?.(X, y, Z0); for (const m of [...mobs]) if (m.hp > 0 && dist2(m.x, m.z, X, Z0) < m.D.r + .9) { hitMob(m, d * rand(.9, 1.1), 0, 0, critRoll(), { kb: .15 }); break; } } }); sfx.bow(); }
export { COL, RNG };
