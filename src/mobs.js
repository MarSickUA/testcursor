// Враги и звери: виды, поведение, появление, анимация. Боссы лежат в src/bosses/ и добавляются через defMob
import { THREE, G, U, clamp, damp, angDiff, rand, pick, dist2, smooth } from './core.js';
import { Z, heightAt, blocked } from './zone.js';
import { MOB_MODEL } from './models.js';
import { Rig, rigReady } from './rig.js';
import { S, perk, bonus, maxMp } from './data.js';
import { collide, hurtBuild, builds } from './builds.js';
import { burst, spark, text, drop, buzz, quake, ring } from './fx.js';
import { vfx } from './vfx.js';
import { shoot, afflicted } from './combat.js';
import { sfx } from './audio.js';

// Наборы движений. walk/run: [клип, скорость м/с, при которой ноги не скользят]; atk: {c: клип, i: секунда удара в клипе}
export const HUM = { idle: 'Idle_A', walk: ['Walking_A', 1], run: ['Running_A', 2.6], hit: ['Hit_A', 'Hit_B'], die: ['Death_A', 'Death_B'] };
export const SKEL = { ...HUM, idle: 'Skeletons_Idle', walk: ['Skeletons_Walking', .75], die: ['Skeletons_Death', 'Death_A'], rise: 'Skeletons_Spawn_Ground' };
export const LARGE = { idle: 'Idle_A', walk: ['Walking_A', 1.7], run: ['Running_A', 3.6], hit: ['Hit_A'], die: ['Death_A'] };
export const BEAST = { idle: 'Idle', walk: ['Walk', 1.1], run: ['Gallop', 4.2], hit: ['Idle_HitReact_Left', 'Idle_HitReact_Right'], die: ['Death'], eat: 'Eating' };
export const FLY = { idle: 'Flying', walk: ['Flying', 3], run: ['Flying', 5], hit: ['Hit'], die: ['Death'] };
const A = (c, i, o) => ({ c, i, ...o });

// hp, dmg, spd: очевидно; r: радиус тела; h: рост; see: с какого расстояния замечает; range: откуда бьёт; wind: замах, с; cd: пауза; lunge: рывок при ударе, м/с
// proc: своя модель из MOB_MODEL или make(m) → {g: группа, b: тело, m: материал}; anim(m, dt, time, w: замах 0..1, h: удар 0..1): своё движение такой модели; pose(m, dt): довернуть кости rig после клипа
// ai: ключ из AI или функция (m, d, dt); c: движения; atk: удары; und: нежить; weak/res: множители урона по стихиям; loot: [предмет, от, до]
export const MOBS = {
  slime: { n: 'Жижа', proc: 'slime', hp: 26, dmg: 9, spd: 2.6, r: .55, h: .9, see: 9, range: 1.5, wind: .5, cd: 1.5, lunge: 7, xp: 9, fx: '#5fe0a0', loot: [['fiber', 1, 2], ['berry', 0, 2]] },
  wisp: { n: 'Осколок', proc: 'wisp', ai: 'shoot', hp: 52, dmg: 13, spd: 3, r: .6, h: 1.9, see: 13, range: 9, wind: .7, cd: 2.2, xp: 24, fx: '#cbb0ff', shot: { kind: 'orb', v: 11, y: 1.3 }, loot: [['essence', 1, 2], ['crystal', 0, 1]] },
  wolf: { n: 'Волк', rig: 'wolf', k: .74, c: BEAST, atk: [A('Attack', .42)], hp: 40, dmg: 11, spd: 6, r: .55, h: 1, see: 11, range: 2.1, wind: .42, cd: 1.5, lunge: 9, xp: 15, pack: true, fx: '#8d8f98', loot: [['hide', 1, 2], ['meat', 0, 1]] },
  shade: { n: 'Тенелап', rig: 'wolf', k: .86, look: { tint: '#2a2140', emissive: '#1d0a3c', dis: '#a06bff', rim: 2.6 }, c: BEAST, atk: [A('Attack', .42)], hp: 46, dmg: 14, spd: 5.6, r: .6, h: 1.1, see: 40, range: 2.2, wind: .42, cd: 1.3, lunge: 9, xp: 20, night: true, und: true, fx: '#8a5cff', loot: [['essence', 0, 1], ['hide', 0, 1]] },
  deer: { n: 'Олениха', rig: 'deer', c: BEAST, ai: 'prey', hp: 26, dmg: 0, spd: 7, r: .5, h: 1.6, see: 9, xp: 8, fx: '#b07a4a', loot: [['meat', 1, 3], ['hide', 1, 2]] },
  stag: { n: 'Олень', rig: 'stag', c: BEAST, ai: 'melee', calm: true, atk: [A('Attack_Headbutt', .5), A('Attack_Kick', .5)], hp: 70, dmg: 15, spd: 6.4, r: .6, h: 2, see: 0, range: 2.4, wind: .5, cd: 1.7, lunge: 8, xp: 18, fx: '#a8764a', loot: [['meat', 2, 3], ['hide', 2, 3]] },
  fox: { n: 'Лиса', rig: 'fox', k: .8, c: BEAST, ai: 'prey', hp: 14, dmg: 0, spd: 7.6, r: .35, h: .7, see: 8, xp: 5, fx: '#e07a32', loot: [['hide', 1, 1]] },
  bat: { n: 'Нетопырь', rig: 'bat', k: .62, look: { tint: new THREE.Color(3.4, 2.5, 4), emissive: '#1c1036', rim: 2.6 }, c: FLY, ai: 'fly', atk: [A('Attack', .4)], hp: 24, dmg: 9, spd: 5.4, r: .5, h: 1, alt: 1.7, see: 14, range: 1.9, wind: .38, cd: 1.6, xp: 11, fx: '#6b5a90', loot: [['essence', 0, 1]] },
  minion: { n: 'Скелет', rig: 'minion', c: SKEL, atk: [A('Melee_1H_Attack_Chop', .6), A('Melee_1H_Attack_Slice_Diagonal', .42)], arm: { r: 'skeleton-blade' }, hp: 38, dmg: 11, spd: 3.4, r: .45, h: 1.5, see: 16, range: 2, wind: .55, cd: 1.4, lunge: 5, xp: 16, und: true, fx: '#e8e4d4', loot: [['bone', 0, 2], ['coin', 0, 2]] },
  skelrogue: { n: 'Скелет-лазутчик', rig: 'skelrogue', c: { ...SKEL, idle: 'Idle_B', walk: HUM.walk }, atk: [A('Melee_Dualwield_Attack_Slice', .55), A('Melee_1H_Attack_Stab', .4)], arm: { r: 'skeleton-dagger', l: 'skeleton-dagger' }, hp: 44, dmg: 13, spd: 5, r: .45, h: 1.6, see: 17, range: 2.1, wind: .38, cd: 1.1, lunge: 9, xp: 22, und: true, fx: '#d8d4e4', loot: [['bone', 1, 2], ['coin', 1, 3]] },
  skelwar: { n: 'Скелет-воин', rig: 'skelwar', c: { ...SKEL, idle: 'Idle_A', walk: HUM.walk }, atk: [A('Melee_1H_Attack_Chop', .6), A('Melee_1H_Attack_Slice_Horizontal', .28)], arm: { r: 'skeleton-axe', l: 'skeleton-shield-large-a' }, guard: .35, hp: 88, dmg: 17, spd: 3.2, r: .55, h: 1.8, see: 17, range: 2.3, wind: .62, cd: 1.6, lunge: 6, xp: 34, und: true, fx: '#d8d4cc', loot: [['bone', 1, 3], ['coin', 1, 4], ['ingot', 0, 1]] },
  skelmage: { n: 'Скелет-чародей', rig: 'skelmage', c: { ...SKEL, idle: 'Idle_B', walk: HUM.walk }, ai: 'shoot', atk: [A('Ranged_Magic_Shoot', .28)], arm: { r: 'skeleton-staff' }, hp: 50, dmg: 14, spd: 3, r: .45, h: 1.8, see: 19, range: 12, wind: .7, cd: 2, xp: 32, und: true, fx: '#b9a8e8', shot: { kind: 'bone', v: 12, y: 1.2 }, loot: [['bone', 0, 2], ['essence', 1, 2], ['coin', 1, 3]] },
  bonegolem: { n: 'Костяной громила', rig: 'bonegolem', c: LARGE, atk: [A('Melee_2H_Attack', .47), A('Melee_2H_Slam', .92, { slam: 3 })], arm: { r: 'skeleton-golem-axe' }, hp: 320, dmg: 26, spd: 2.8, r: 1, h: 2.8, see: 16, range: 3.4, wind: .95, cd: 1.8, lunge: 4, heavy: true, xp: 120, und: true, fx: '#c9c4b8', loot: [['bone', 4, 7], ['coin', 6, 12], ['ingot', 1, 3], ['essence', 2, 4]] },
};
export const defMob = (k, d) => { MOBS[k] = d; };
export const mobs = []; let bars;
export const boss = () => mobs.find(m => m.D.boss);
export const count = k => mobs.reduce((n, m) => n + (m.k === k && m.hp > 0), 0);

// Особые враги с третьего дня: одно свойство, свой цвет, вдвое больше добычи
export const ELITE = {
  fury: { n: 'Ярость', c: '#ff5a3a', spd: 1.35, cd: .6 },
  stone: { n: 'Каменная шкура', c: '#d8cfc0', spd: .85, hp: 1.7, heavy: true },
  flame: { n: 'Пламя', c: '#ff9a2e', die(m) { const { x, z } = m; ring(x, z, 2.9, 1, '#ff3b30', () => { G.blast(x, z, 2.9, m.dmg * 1.5, 'meteor'); }); } },
  frost: { n: 'Стужа', c: '#8fe4ff', hit() { G.player.slowT = 1.7; burst(G.player.x, G.player.y + 1, G.player.z, '#cdf4ff', 12, 3, .12); sfx.freeze(); } },
  leech: { n: 'Жажда крови', c: '#ff4a7a', hit(m) { const n = Math.min(m.max - m.hp, m.max * .22); if (n > 1) { m.hp += n; text(m.x, mid(m) + 1, m.z, '+' + Math.round(n), 'heal'); spark(m.x, mid(m), m.z, '#ff4a7a', { n: 14, v: 1, up: 1.6, s: .24 }); } } },
};
// o: {elite: true или имя из ELITE, rise: вылезает из земли, sleep: лежит, пока не подойдёшь, hp, dmg: множители, rot, home:[x,z]}
export function spawnMob(k, x, z, o = {}) {
  let D = MOBS[k]; if (D.rig && !rigReady(D.rig)) return null; const day = Math.min(S.day - 1, 12), e = o.elite || o.elite === undefined && !D.boss && D.dmg && !D.calm && S.day > 2 && Math.random() < Math.min(.15, (S.day - 2) * .03 + (Z.outdoor ? 0 : .04)) ? 1 : 0, mod = e ? ELITE[o.elite] || pick(Object.values(ELITE)) : null; if (mod) D = { ...D, spd: D.spd * (mod.spd || 1), cd: D.cd * (mod.cd || 1), heavy: D.heavy || mod.heavy };
  // первый остров крепчает вместе с оружием героя: иначе после склепа волки падают от одного удара
  const gl = Z.id === 'isle' && !D.boss && D.dmg ? Math.max(0, Math.max(S.gear.sword, S.gear.bow, S.gear.staff) - 1) : 0, hp = D.hp * (1 + gl * .32 + gl * gl * .05) * (D.boss ? 1 : 1 + day * .07) * (1 + e * 1.3) * (mod?.hp || 1) * (o.hp || 1);
  const m = { k, D, x, z, y: heightAt(x, z), alt: D.alt || 0, rot: o.rot ?? rand(6.28), hp, max: hp, dmg: D.dmg * (1 + gl * .12) * (D.boss ? 1 : 1 + day * .05) * (1 + e * .3) * (o.dmg || 1), st: o.rise ? 'rise' : o.sleep ? 'sleep' : 'idle', t: rand(2), cd: rand(.3, 1.2), ph: rand(6), hx: o.home?.[0] ?? x, hz: o.home?.[1] ?? z, flash: 0, kx: 0, kz: 0, grow: o.rise || D.boss ? 1 : 0, tx: x, tz: z, stuck: 0, v: 0, elite: !!e, mod, sc: (D.k || 1) * (1 + e * .22), stf: {}, o };
  if (D.rig) { const L = D.look || {}; m.R = new Rig(D.rig, { ...L, ...(o.look || {}), scale: m.sc, ...(e ? { emissive: '#' + new THREE.Color(mod.c).multiplyScalar(.2).getHexString(), rim: 2.6 } : {}) }); m.g = m.R.obj; const c = D.c; for (const s in D.arm || {}) m.R.hold(s, D.arm[s]); if (o.rise && c.rise && m.R.has(c.rise)) { m.R.loop(c.idle); m.t = 0; m.riseT = m.R.shot(c.rise, { fade: 0, speed: 1.25 }); vfx.smoke(x, m.y + .1, z, { n: 7, s: 1.1, color: '#6d5a44', up: .8 }); burst(x, m.y + .1, z, '#7a6248', 14, 3.4, .13); } else { m.R.loop(D.sleep && o.sleep ? D.sleep : c.idle); if (o.rise) m.st = 'idle'; } D.init?.(m); }
  else { m.M = (D.make || MOB_MODEL[D.proc])(m); m.g = m.M.g; m.st = o.sleep ? 'sleep' : 'idle'; D.init?.(m); }
  m.g.position.set(x, m.y + m.alt, z); m.g.rotation.y = m.rot; G.scene.add(m.g); mobs.push(m); return m;
}
export function removeMob(m) { const i = mobs.indexOf(m); if (i >= 0) mobs.splice(i, 1); m.D.end?.(m); if (m.R) m.R.dispose(); else { G.scene.remove(m.g); m.g.traverse(o => o.geometry?.dispose()); } }
export function clearMobs() { while (mobs.length) removeMob(mobs[0]); }
export const mid = m => m.y + m.alt + m.D.h * (m.elite ? .6 : .5);

// Урон врагу. el: стихия, kb: сила отбрасывания, quiet: без звука и замедления (поджог)
export function hitMob(m, dmg, dx = 0, dz = 0, crit = false, { el, kb = 1, quiet } = {}) {
  if (m.hp <= 0 || m.st === 'rise' && m.t < .35 || m.immune) return 0; const D = m.D; let mul = (el && D.weak?.[el]) || 1; if (el && D.res?.[el]) mul *= D.res[el]; if (el === 'light' && D.und) mul *= 2; dmg *= mul;
  if (D.guard && !quiet && m.st !== 'wind' && m.st !== 'stun' && !el && Math.random() < D.guard && Math.abs(angDiff(m.rot, Math.atan2(-dx, -dz))) < 1.1) { m.R.shot('Melee_Block_Hit', { speed: 1.4 }); text(m.x, mid(m) + .8, m.z, 'Блок', 'block'); sfx.mine(); spark(m.x - dx * .5, mid(m), m.z - dz * .5, '#ffe9b0', { n: 8, v: 3, s: .16, l: .3 }); m.kx += dx * 3; m.kz += dz * 3; wake(m); return 0; }
  m.hp -= dmg; m.shown = 5; wake(m); if (m.R) m.R.hit(quiet ? '#ff9a4a' : '#fff', quiet ? .05 : .1, D.boss ? .26 : .55); else m.flash = .12; const k = (D.boss ? .25 : D.heavy ? .8 : m.elite ? 2.5 : 5.5) * kb; m.kx += dx * k; m.kz += dz * k;
  text(m.x, mid(m) + D.h * .45 + .2, m.z, Math.max(1, Math.round(dmg)), quiet ? 'dot' : (crit ? 'crit' : '') + (el ? ' ' + el : '')); if (!quiet) { burst(m.x, mid(m), m.z, D.fx, crit ? 12 : 7, 4); crit ? sfx.crit() : sfx.hit(); if (!D.boss && !D.heavy && m.st !== 'stun') { if (m.st === 'wind' && Math.random() < (crit ? .9 : .45)) { m.st = 'chase'; m.cd = Math.max(m.cd, .5); } if (m.R && m.st !== 'wind' && m.st !== 'hit') m.R.shot(pick(D.c.hit), { speed: 1.5, fade: .04, upper: !!D.c.hit[0].startsWith('Hit_') && m.R.M.lib === 'anim' }); } }
  if (m.hp <= 0) die(m, dx, dz); return dmg;
}
function wake(m) { if (m.mod && !m.told) { m.told = true; text(m.x, mid(m) + 1.4, m.z, m.mod.n, 'elite'); } m.aggro = 14; if (m.st === 'sleep') { m.st = 'chase'; m.R?.stopShot(); } if (m.D.pack) for (const o of mobs) if (o.k === m.k && o !== m && dist2(o.x, o.z, m.x, m.z) < 14) o.aggro = Math.max(o.aggro || 0, 10); }
function die(m) {
  const D = m.D; m.hp = 0; m.st = 'dead'; m.t = 0; S.stats.kills++; S.stats.k[m.k] = (S.stats.k[m.k] || 0) + 1; D.boss ? sfx.roar() : sfx.die(); buzz(D.boss ? 300 : 20); if (m.R) m.dieT = m.R.shot(pick(D.c.die), { hold: true, fade: .06, speed: D.boss ? .8 : 1.3 }); else m.dieT = .1; m.M && burst(m.x, mid(m), m.z, D.fx, 16, 5, .13);
  for (const [i, a, b] of D.loot || []) { let n = Math.round(rand(a - .49, b + .49) * (m.elite ? 2 : 1)) + (Math.random() < (perk('luck') + bonus('luck')) * .25 ? 1 : 0); while (n > 0) { const q = i === 'coin' ? Math.min(n, 3) : 1; drop(i, q, m.x, m.z); n -= q; } }
  if (m.mod) { drop('coin', 3, m.x, m.z); m.mod.die?.(m); } S.mp = Math.min(maxMp(), S.mp + 4); G.onKill?.(m); G.addXp(D.xp * (m.elite ? 2.5 : 1)); D.die?.(m); G.onKill?.(m);
}

// ---------- движение
export function face(m, x, z, k, dt) { m.rot += angDiff(m.rot, Math.atan2(x - m.x, z - m.z)) * Math.min(1, dt * k); }
export function move(m, tx, tz, sp, dt, back) {
  sp *= m.slow ?? 1; const a = Math.atan2(tx - m.x, tz - m.z) + (m.avoid || 0); if (!back) m.rot += angDiff(m.rot, a) * Math.min(1, dt * 9); const dir = back ? a : m.rot, px = m.x, pz = m.z;
  m.x += Math.sin(dir) * sp * dt; m.z += Math.cos(dir) * sp * dt; if (Z.outdoor && heightAt(m.x, m.z) < .1 && !m.D.alt) { m.x = px; m.z = pz; }
  const b = m.alt > 2.5 ? null : collide(m, m.D.r, true); m.v = sp * (back ? -1 : 1); const got = dist2(px, pz, m.x, m.z); m.stuck = got < sp * dt * .45 ? m.stuck + dt : Math.max(0, m.stuck - dt * 2);
  if (m.stuck > .35) { m.stuck = 0; m.avoid = pick([-1.1, 1.1]); m.avT = .7; } if (m.avT > 0 && (m.avT -= dt) <= 0) m.avoid = 0; return b;
}
// Начать замах: клип подгоняется так, чтобы удар пришёлся ровно на конец wind
export function windup(m, atk = pick(m.D.atk || [{}]), wind = m.D.wind) { m.st = 'wind'; m.t = 0; m.w = wind; m.atk = atk; m.did = false; if (m.R && atk.c) m.R.shot(atk.c, { speed: atk.i / wind, fade: .1, out: .22 }); }
export function fireShot(m, o = {}) { const q = { ...m.D.shot, ...o }, pl = G.player, a = o.a ?? Math.atan2(pl.x - m.x, pl.z - m.z), y = m.y + m.alt + (q.y || 1); shoot({ team: 'mob', src: m, kind: q.kind, x: m.x + Math.sin(a) * (m.D.r + .3), y, z: m.z + Math.cos(a) * (m.D.r + .3), a, v: q.v, ty: q.flat ? undefined : pl.y + .8, tx: pl.x, tz: pl.z, dmg: m.dmg * (q.mul || 1), r: q.r, home: q.home, life: q.life }); sfx.shoot(); }
const wander = (m, dt) => { m.st = 'idle'; if (m.t > 3) { m.t = rand(-3, 0); const a = rand(6.28), r = rand(2, 7); m.tx = m.hx + Math.cos(a) * r; m.tz = m.hz + Math.sin(a) * r; m.eat = Math.random() < .5; } if (dist2(m.x, m.z, m.tx, m.tz) > .7) move(m, m.tx, m.tz, Math.min(1.5, m.D.spd * .32), dt); };
export const sees = (m, d) => !G.player.dead && !G.title && (m.aggro > 0 || d < (m.D.calm ? 0 : m.D.see) * (m.st === 'chase' ? 1.6 : 1) && (Z.outdoor || !blocked(m.x, m.z, G.player.x, G.player.z)));

export const AI = {
  // ближний бой: догнать, замахнуться, рвануть
  melee(m, d, dt) {
    const D = m.D, pl = G.player;
    if (m.st === 'wind') { if (m.t < m.w * .75) face(m, pl.x, pl.z, 6, dt); if (m.t > m.w) { m.st = 'hit'; m.t = 0; if (m.atk.slam) { const f = D.r + 1.2; G.blast(m.x + Math.sin(m.rot) * f, m.z + Math.cos(m.rot) * f, m.atk.slam, m.dmg); m.did = true; } } }
    else if (m.st === 'hit') { const sp = D.lunge || 7; if (m.t < .2) { m.x += Math.sin(m.rot) * sp * dt; m.z += Math.cos(m.rot) * sp * dt; const b = collide(m, D.r, true); if (!m.did && b) { m.did = true; hurtBuild(b, m.dmg * 1.4); } else if (!m.did && d < D.range + .35 && Math.abs(angDiff(m.rot, Math.atan2(pl.x - m.x, pl.z - m.z))) < 1.1) { m.did = true; G.hurt(m.dmg, m.x, m.z, m); } } if (m.t > .45) { m.st = 'chase'; m.cd = D.cd * rand(.8, 1.2); } }
    else if (sees(m, d)) {
      m.st = 'chase'; const mate = !D.boss && mobs.some(o => o !== m && o.hp > 0 && (o.st === 'wind' || o.st === 'hit') && dist2(o.x, o.z, pl.x, pl.z) < 4), keep = D.range * (mate && m.cd < .6 ? 1.5 : .85);
      if (d > keep) { const b = move(m, pl.x, pl.z, D.spd * (d > 10 ? 1.15 : 1), dt); if (b && m.cd < 0) windup(m); } else { face(m, pl.x, pl.z, 7, dt); if (mate && d < D.range * 1.2) { const s = m.ph % 2 > 1 ? 1 : -1, a = Math.atan2(m.x - pl.x, m.z - pl.z) + s * .5; move(m, pl.x + Math.sin(a) * D.range * 1.4, pl.z + Math.cos(a) * D.range * 1.4, D.spd * .4, dt, true); m.rot = Math.atan2(pl.x - m.x, pl.z - m.z); } }
      if (d < D.range && m.cd < 0 && !(mate && Math.random() < .97)) windup(m);
    } else wander(m, dt);
  },
  // стрелок: держит расстояние
  shoot(m, d, dt) {
    const D = m.D, pl = G.player;
    if (m.st === 'wind') { if (m.t < m.w * .85) face(m, pl.x, pl.z, 8, dt); if (m.t > m.w) { m.st = 'hit'; m.t = 0; fireShot(m); } }
    else if (m.st === 'hit') { if (m.t > .45) { m.st = 'chase'; m.cd = D.cd * rand(.8, 1.2); } }
    else if (sees(m, d)) { m.st = 'chase'; if (d < 4.6) move(m, m.x * 2 - pl.x, m.z * 2 - pl.z, D.spd, dt); else if (d > D.range * .85 || !Z.outdoor && blocked(m.x, m.z, pl.x, pl.z)) move(m, pl.x, pl.z, D.spd, dt); else face(m, pl.x, pl.z, 7, dt); if (d < D.range && m.cd < 0 && (Z.outdoor || !blocked(m.x, m.z, pl.x, pl.z))) windup(m); }
    else wander(m, dt);
  },
  // дичь: пасётся, убегает
  prey(m, d, dt) { const pl = G.player; if (!pl.dead && (d < m.D.see || m.aggro > 0)) { if (m.st !== 'flee') { m.st = 'flee'; m.t = 0; m.fa = Math.atan2(m.x - pl.x, m.z - pl.z) + rand(-.6, .6); } } if (m.st === 'flee') { if (m.stuck > .2) m.fa += 1; move(m, m.x + Math.sin(m.fa) * 5, m.z + Math.cos(m.fa) * 5, m.D.spd, dt); if (m.t > 2.4 && d > m.D.see * 1.7) { m.st = 'idle'; m.hx = m.tx = m.x; m.hz = m.tz = m.z; } else if (m.t > 2.4) { m.t = 0; m.fa = Math.atan2(m.x - pl.x, m.z - pl.z) + rand(-.6, .6); } } else wander(m, dt); },
  // летун: кружит и пикирует
  fly(m, d, dt) {
    const D = m.D, pl = G.player, base = D.alt; if (m.st === 'wind') { face(m, pl.x, pl.z, 8, dt); if (m.t > m.w) { m.st = 'hit'; m.t = 0; } } else if (m.st === 'hit') { m.alt = damp(m.alt, .5, 9, dt); m.x += Math.sin(m.rot) * 9 * dt; m.z += Math.cos(m.rot) * 9 * dt; collide(m, D.r, true); if (!m.did && d < D.r + 1) { m.did = true; G.hurt(m.dmg, m.x, m.z, m); } if (m.t > .5) { m.st = 'chase'; m.cd = D.cd * rand(.8, 1.3); } return; }
    else if (sees(m, d)) { m.st = 'chase'; const a = Math.atan2(m.x - pl.x, m.z - pl.z) + (m.ph % 2 > 1 ? .7 : -.7), R = m.cd > .3 ? 5 : 2.6; move(m, pl.x + Math.sin(a) * R, pl.z + Math.cos(a) * R, D.spd, dt); if (d < 5.5 && m.cd < 0) windup(m); } else wander(m, dt); m.alt = damp(m.alt, base + Math.sin(m.ph) * .25, 3, dt);
  },
};

// ---------- кадр
export function updateMobs(dt, time) {
  if (!G.noSpawn) Z.spawner?.(dt); const pl = G.player;
  for (let i = mobs.length - 1; i >= 0; i--) {
    const m = mobs[i]; if (!m) continue; const D = m.D, d = dist2(m.x, m.z, pl.x, pl.z); m.v = 0; m.t += dt; m.cd -= dt; m.flash -= dt; m.shown = (m.shown || 0) - dt; m.aggro = (m.aggro || 0) - dt; m.ph += dt;
    if (m.st === 'dead') { if (!D.keep && m.alt > 0) m.alt = Math.max(0, m.alt - dt * 5); const T = m.dieT + .35, E = D.boss ? 1.8 : .8, k = clamp((m.t - T) / E); if (m.R) { m.R.update(dt); m.R.dissolve(k); if (k > 0 && Math.random() < dt * 40) spark(m.x + rand(-.4, .4) * D.r * 2, m.y + rand(.1, .5) * D.h, m.z + rand(-.4, .4) * D.r * 2, D.look?.dis || '#ff9a4a', { up: 1.6, v: .4, s: .16, l: .9 }); } else m.g.scale.setScalar(Math.max(.001, 1 - m.t / .45)); m.g.position.set(m.x, m.y + m.alt, m.z); if (k >= 1 || m.M && m.t > .45) removeMob(m); continue; }
    if (d > (m.o.far || 78) && !D.boss && !m.o.stay) { removeMob(m); continue; }
    if (D.night && env() < .25 && Z.outdoor) { die2(m); continue; } // рассвет сжигает тварей
    m.x += m.kx * dt; m.z += m.kz * dt; if (Math.abs(m.kx) + Math.abs(m.kz) > .3) collide(m, D.r, true); m.kx = damp(m.kx, 0, 9, dt); m.kz = damp(m.kz, 0, 9, dt); m.grow = Math.min(1, m.grow + dt * 2.5);
    m.slow = afflicted(m, dt); if (m.hp <= 0) continue;
    if (m.st === 'rise') { if (m.t > m.riseT * .92) { m.st = 'chase'; m.aggro = 12; } } else if (m.st === 'sleep') { if (d < (m.o.sleep || 6) && !pl.dead) { m.st = 'chase'; m.aggro = 12; m.R?.stopShot(.3); D.onWake?.(m); } } else if (m.st === 'stun') { if (m.t > m.stunT) { m.st = 'chase'; m.t = 0; } } else if (m.slow > 0) (typeof D.ai === 'function' ? D.ai : AI[D.ai || 'melee'])(m, d, dt, time);
    if (!mobs.includes(m)) continue;
    if (m.alt < 2.5) for (const o of mobs) if (o !== m && o.hp > 0 && o.alt < 2.5) { const q = dist2(o.x, o.z, m.x, m.z), r = o.D.r + D.r; if (q < r && q > .01) { const w = D.boss || D.heavy && !o.D.heavy ? .05 : .3; m.x += (m.x - o.x) / q * (r - q) * w; m.z += (m.z - o.z) / q * (r - q) * w; } }
    for (const b of builds) if (b.d.k === 'spikes' && m.alt < .5 && dist2(b.d.x, b.d.z, m.x, m.z) < 1 + D.r * .3 && (m.sp = (m.sp || 0) - dt) < 0) { m.sp = .7; hitMob(m, 13, 0, 0); b.d.hp -= 5; if (b.d.hp <= 0) { hurtBuild(b, 1); break; } }
    if (m.mod && d < 30 && Math.random() < dt * 9) spark(m.x + rand(-.5, .5) * D.r * 2, m.y + m.alt + rand(.2, 1) * D.h, m.z + rand(-.5, .5) * D.r * 2, m.mod.c, { v: .2, up: .9, s: .2, l: .7 });
    if (m.R) animRig(m, dt, d); else animProc(m, dt, time);
  }
  drawBars();
}
const env = () => G.env.night;
function die2(m) { m.hp = 0; m.st = 'dead'; m.t = 9; m.dieT = 8.6; spark(m.x, m.y + .8, m.z, '#ffb35e', { n: 18, v: 1.5, up: 2.5, s: .4, l: 1 }); }
function animRig(m, dt, d) {
  const R = m.R, c = m.D.c, sp = Math.abs(m.v); m.y = damp(m.y, heightAt(m.x, m.z), 14, dt); m.g.position.set(m.x, m.y + m.alt, m.z); m.g.rotation.y = m.rot; if (m.grow < 1) m.g.scale.setScalar(m.grow); else m.g.scale.setScalar(1);
  if (m.st !== 'sleep' && m.st !== 'rise') { if (sp > .2) { const w = sp > (m.D.runAt || 2.4) ? c.run : c.walk; R.loop(w[0], { speed: clamp(sp / w[1] / Math.max(.7, m.sc) * (m.v < 0 ? -1 : 1), -2.2, 2.4), fade: .16, sync: true }); } else R.loop(m.eat && c.eat && m.st === 'idle' ? c.eat : c.idle, { fade: .22 }); }
  if (m.st === 'wind') { const k = clamp(m.t / m.w); R.fc.set('#ff3a20'); R.flash = 0; R.m.emissive.set('#ff3a20').multiplyScalar(smooth(.3, 1, k) * .5); }
  const far = d > 34; if (far && (m.sk = !m.sk)) { m.lag = (m.lag || 0) + dt; return; } const e = m.st === 'wind' ? R.m.emissive.clone() : null; R.update((dt + (m.lag || 0)) * (m.frozen > 0 ? .02 : Math.max(.35, m.slow ?? 1))); m.D.pose?.(m, dt); m.lag = 0; if (e && R.flash <= 0) R.m.emissive.copy(e); if (m.frozen > 0) R.m.emissive.set('#3aa0e0').multiplyScalar(.7); else if (m.stf.ice > 0 && R.flash <= 0) R.m.emissive.set('#2a7ac0').multiplyScalar(.35);
}
function animProc(m, dt, time) {
  const { M, D } = m, g = M.g; m.y = damp(m.y, heightAt(m.x, m.z), 14, dt); g.position.set(m.x, m.y, m.z); g.rotation.y = m.rot; g.scale.setScalar(m.grow * m.sc); m.ph += dt * (2 + m.v * 2.2); const w = m.st === 'wind' ? clamp(m.t / (m.w || D.wind)) : 0, h = m.st === 'hit' ? Math.sin(clamp(m.t / .3) * Math.PI) : 0;
  const base = D.em || (m.k === 'wisp' ? ['#5a35c4', .5] : ['#000', 0]); if (m.flash > 0) { M.m.emissive.set('#fff'); M.m.emissiveIntensity = (D.boss ? .24 : .5) * clamp(m.flash / .06); } else if (w > 0) { M.m.emissive.set('#ff2a1a'); M.m.emissiveIntensity = w * .55; } else if (m.frozen > 0 || m.stf.ice > 0) { M.m.emissive.set('#3aa0e0'); M.m.emissiveIntensity = .5; } else { M.m.emissive.set(base[0]); M.m.emissiveIntensity = base[1]; }
  if (D.anim) D.anim(m, dt, time, w, h); else if (D.proc === 'wisp') { M.b.position.y = 1.3 + Math.sin(time * 2 + m.ph * .1) * .18; M.spin.rotation.y += dt * (2 + w * 14); M.b.scale.setScalar(1 + w * .25); } else { const hop = m.v ? Math.abs(Math.sin(m.ph * .8)) : 0, s = 1 + Math.sin(m.ph * 1.2) * .05 - w * .3 + h * .25 + hop * .16; M.b.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); M.b.position.y = hop * .45 + h * .5; }
}
// ---------- полоски здоровья одним вызовом
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
function drawBars() {
  if (!bars) { const g = new THREE.PlaneGeometry(1, 1), a = new THREE.InstancedBufferAttribute(new Float32Array(40 * 2), 2); g.setAttribute('hp', a); bars = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, vertexShader: 'attribute vec2 hp;varying vec2 v,q;void main(){v=uv;q=hp;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v,q;void main(){float e=step(.14,v.y)*step(v.y,.86)*step(.018,v.x)*step(v.x,.982);vec3 c=v.x<q.x?mix(vec3(.75,.08,.06),vec3(1.,.36,.2),v.y):vec3(.06,.03,.05);if(q.y>.5&&v.x<q.x)c=mix(vec3(.7,.3,.02),vec3(1.,.76,.2),v.y);gl_FragColor=vec4(mix(vec3(.02,.03,.06),c,e),.92);\n#include <colorspace_fragment>\n}' }), 40); bars.frustumCulled = false; bars.renderOrder = 6; G.scene.add(bars); }
  let n = 0; const a = bars.geometry.attributes.hp; for (const m of mobs) { if (m.hp <= 0 || m.D.boss || m.shown <= 0 || n >= 40) continue; const w = .9 + m.D.r * .5 + (m.elite ? .3 : 0); bars.setMatrixAt(n, _m.compose(_v.set(m.x, m.y + m.alt + m.D.h * m.g.scale.x * (m.elite ? 1.2 : 1) + .35, m.z), _q.copy(G.camera.quaternion), _s.set(w, .13, 1))); a.setXY(n++, m.hp / m.max, m.elite ? 1 : 0); } bars.count = n; bars.instanceMatrix.needsUpdate = a.needsUpdate = true;
}
