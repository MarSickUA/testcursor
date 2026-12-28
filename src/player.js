// Герой: движение, бой, добыча, анимация
import { THREE, G, clamp, damp, angDiff, rand, dist2 } from './core.js';
import { heightAt, near, KIND, kill, shake, spawnPt, CHESTS, LH } from './world.js';
import { NODE_GEO, makePlayer, toolMesh } from './models.js';
import { S, GEAR, FOOD, STAGES, perk, maxHp, have, pay } from './data.js';
import { collide, nearBuild, builds } from './builds.js';
import { mobs, hitMob } from './mobs.js';
import { burst, spark, text, drop, quake, buzz, treeFall } from './fx.js';
import { sfx } from './audio.js';

const geoCache = {}, chestLoot = [{ fiber: 6, stone: 8, bandage: 1 }, { bandage: 2, hide: 2, wood: 10 }, { ore: 4, bandage: 1, cooked: 1 }, { hide: 4, fiber: 6, cooked: 2 }, { ingot: 3, bandage: 2 }, { ore: 6, cooked: 2 }, { berry: 6, fiber: 8, stone: 6 }, { ingot: 3, essence: 2, bandage: 1 }];
export class Player {
  constructor() { this.M = makePlayer(); G.scene.add(this.M.g); this.x = spawnPt.x; this.z = spawnPt.z; this.y = heightAt(this.x, this.z); this.rot = Math.PI; this.v = 0; this.ph = 0; this.at = 9; this.rollT = 9; this.inv = 0; this.combo = 0; this.tools = {}; this.kx = this.kz = 0; this.hurtT = 9; this.deadT = 0; this.held = ''; }
  hold(k, l) { const id = k + l; if (this.held === id) return; this.held = id; const h = this.M.hand; h.clear(); if (!l) return; this.tools[id] ??= toolMesh(k, l); h.add(this.tools[id]); }
  place(x, z) { this.x = x; this.z = z; this.y = heightAt(x, z); this.v = 0; }
  // Что под рукой: сначала враг, потом ближайший ресурс перед героем
  target() {
    let best = null, bd = 4.6; for (const m of mobs) { if (m.hp <= 0) continue; const d = dist2(m.x, m.z, this.x, this.z) - m.D.r; if (m.k === 'boar' && m.aggro <= 0 && d > 2.2) continue; if (d < bd) { bd = d; best = m; } }
    if (best) return { mob: best, d: bd };
    let n = null, nd = 1e9; near(this.x, this.z, 4, q => { const K = KIND[q.kind]; if (K.deco) return; const d = dist2(q.x, q.z, this.x, this.z) - K.r * q.s; if (d > 1.75) return; const f = Math.abs(angDiff(this.rot, Math.atan2(q.x - this.x, q.z - this.z))); if (d + f * .5 < nd) { nd = d + f * .5; n = q; } });
    return n ? { node: n } : null;
  }
  interact() {
    for (const c of CHESTS) if (!S.chests[c.id] && dist2(c.x, c.z, this.x, this.z) < 2.2) return { t: 'Открыть сундук', f: () => this.open(c) };
    if (dist2(LH.x, LH.z, this.x, this.z) < 6.5) { if (S.stage < 3) return { t: 'Маяк: ' + STAGES[S.stage].n.toLowerCase(), f: () => G.ui.lighthouse() }; if (!S.won && !mobs.some(m => m.D.boss)) return { t: 'Вызвать Стража', f: () => G.summon() }; }
    if (nearBuild('bed', 2.6) && S.tod > .6) return { t: 'Спать до утра', f: () => G.sleep() };
    if (nearBuild('fire', 2.4) && S.inv.meat) return { t: 'Пожарить мясо', f: () => { S.inv.meat--; drop('cooked', 1, this.x, this.z, 1); sfx.eat(); G.ui.refresh(); } };
    if (nearBuild('furnace', 2.6) && S.inv.ore >= 2 && S.inv.wood >= 1) return { t: 'Выплавить слиток', f: () => { pay({ ore: 2, wood: 1 }); drop('ingot', 1, this.x, this.z, 1); sfx.mine(); G.ui.refresh(); } };
    if (nearBuild('bench', 2.4)) return { t: 'Верстак', f: () => G.ui.open('craft') };
  }
  open(c) { S.chests[c.id] = 1; sfx.craft(); buzz(40); spark(c.x, heightAt(c.x, c.z) + 1, c.z, '#ffd870', { n: 26, v: 2, up: 3, s: .35, l: 1 }); const L = chestLoot[c.id % 8]; for (const k in L) for (let i = 0; i < L[k]; i++) drop(k, 1, c.x, c.z + .8); G.addXp(20); }
  attack() {
    if (this.dead || this.at < .4 || this.rollT < .4) return; const t = this.target(); this.tg = t; this.combo = this.at < .85 ? (this.combo + 1) % 3 : 0; this.at = 0; this.did = false;
    if (t?.node) { const K = KIND[t.node.kind]; this.hold(K.tool || 'sword', K.tool ? S.gear[K.tool] : 0); this.rot = Math.atan2(t.node.x - this.x, t.node.z - this.z); }
    else { this.hold('sword', S.gear.sword); if (t) { this.rot = Math.atan2(t.mob.x - this.x, t.mob.z - this.z); if (t.d > 1.2) { this.kx += Math.sin(this.rot) * Math.min(12, t.d * 5); this.kz += Math.cos(this.rot) * Math.min(12, t.d * 5); } } }
    sfx.swing();
  }
  strike() {
    this.did = true; const t = this.tg;
    if (t?.node?.alive) return this.harvest(t.node);
    const base = GEAR.sword[S.gear.sword].d * (1 + perk('dmg') * .15) * (this.combo === 2 ? 1.5 : 1); let hit = 0;
    for (const m of mobs) { if (m.hp <= 0) continue; const dx = m.x - this.x, dz = m.z - this.z, d = Math.hypot(dx, dz); if (d > 2.5 + m.D.r || Math.abs(angDiff(this.rot, Math.atan2(dx, dz))) > 1.15 && d > m.D.r + .8) continue; const crit = Math.random() < .08 + perk('crit') * .1; const dmg = base * rand(.9, 1.1) * (crit ? 2 : 1); hitMob(m, dmg, dx / (d || 1), dz / (d || 1), crit || this.combo === 2); hit++; if (perk('leech')) this.heal(dmg * .05 * perk('leech')); }
    if (hit) { G.stop = this.combo === 2 ? .09 : .05; quake(this.combo === 2 ? .35 : .18); buzz(15); }
  }
  harvest(n) {
    const K = KIND[n.kind], tier = K.tool ? S.gear[K.tool] : 0, hx = n.x + (this.x - n.x) * .4, hz = n.z + (this.z - n.z) * .4;
    if (K.need && tier < K.need) { shake(n); sfx.no(); spark(hx, n.y + .8, hz, '#fff0c0', { n: 5, v: 2, s: .15, l: .3, g: 8 }); G.ui.toast(K.need === 1 ? 'Нужна каменная кирка' : 'Нужна железная кирка'); return; }
    n.hp -= K.tool ? 1 + tier : 1; shake(n); quake(.12); buzz(10); burst(hx, n.y + .9, hz, K.fx, 7, 3); if (n.kind === 'oak' || n.kind === 'pine') burst(n.x, n.y + 2.6, n.z, '#6fbd48', 4, 2); K.tool === 'axe' ? sfx.chop() : K.tool ? sfx.mine() : sfx.pick();
    const luck = Math.random() < perk('luck') * .25 ? 1 : 0;
    if (n.hp > 0) { drop(K.give, 1, hx, hz, 1.1); return; }
    for (let i = 0; i < 1 + K.bonus + luck; i++) drop(K.give, 1, n.x, n.z, 1); if (K.r) S.stats.felled = (S.stats.felled || 0) + 1; G.addXp(K.tool ? 3 + (K.need || 0) * 3 : 1); kill(n, G.clock);
    if (K.tool === 'axe') treeFall(n, geoCache[n.kind] ??= NODE_GEO[n.kind](), K.im.material, this.rot); else burst(n.x, n.y + .6, n.z, K.fx, 14, 4, .16);
  }
  roll() { const c = 26 * (1 - Math.min(.7, perk('roll') * .25)); if (this.dead || this.rollT < .55) return; if (S.st < c) { G.ui.lowStamina(); sfx.no(); return; } S.st -= c; this.rollT = 0; this.rollA = G.move.l > .1 ? G.move.a : this.rot; this.at = 9; sfx.roll(); burst(this.x, this.y + .1, this.z, '#d9c9a0', 7, 2.4, .09); }
  heal(n) { S.hp = Math.min(maxHp(), S.hp + n); }
  eat(k) {
    k ??= ['cooked', 'berry', 'meat'].find(q => S.inv[q]); if (!k || !S.inv[k]) { G.ui.toast('Еды нет: ягоды растут на кустах, мясо у кабанов'); sfx.no(); return; } if (S.food > 97 && S.hp >= maxHp() - 1) { G.ui.toast('Ты сыт'); return; }
    S.inv[k]--; S.food = Math.min(100, S.food + FOOD[k][0]); S.hp = clamp(S.hp + FOOD[k][1], 1, maxHp()); sfx.eat(); text(this.x, this.y + 2, this.z, `+${FOOD[k][0]}`, 'food'); G.ui.refresh();
  }
  bandage() { if (!S.inv.bandage) { G.ui.toast('Бинтов нет: 4 волокна и 2 ягоды в крафте'); sfx.no(); return; } if (S.hp >= maxHp() - 1) return; S.inv.bandage--; this.heal(45); sfx.craft(); text(this.x, this.y + 2, this.z, '+45', 'heal'); spark(this.x, this.y + .8, this.z, '#7dffab', { n: 14, v: .8, up: 2, s: .25 }); G.ui.refresh(); }
  hurt(d, fx, fz) {
    if (this.dead || this.rollT < .42 || this.inv > 0) return; d *= 1 - GEAR.armor[S.gear.armor].r; S.hp -= d; this.inv = .55; this.hurtT = 0; const l = dist2(this.x, this.z, fx, fz) || 1; this.kx += (this.x - fx) / l * 8; this.kz += (this.z - fz) / l * 8;
    text(this.x, this.y + 2, this.z, '-' + Math.round(d), 'hurt'); burst(this.x, this.y + 1, this.z, '#e0425a', 8, 3.4); sfx.hurt(); quake(.45); buzz(60); G.ui.hurt(); if (S.hp <= 0) this.die();
  }
  die() { S.hp = 0; this.dead = true; this.deadT = 0; sfx.die(); G.onDeath(); }
  update(dt, time) {
    const M = this.M, mv = G.move, roll = this.rollT < .42; this.at += dt; this.rollT += dt; this.inv -= dt; this.hurtT += dt; let sp = 0;
    if (this.dead) { this.deadT += dt; } else {
      const atk = this.at < .32, water = heightAt(this.x, this.z) < -.15;
      if (roll) { sp = 11.5; this.rot = this.rollA; } else if (mv.l > .1) { if (!atk) this.rot += angDiff(this.rot, mv.a) * Math.min(1, dt * 13); sp = 5.4 * mv.l * (1 + perk('speed') * .07) * (atk ? .4 : 1) * (water ? .55 : 1) * (S.food <= 0 ? .75 : 1); }
      const a = roll ? this.rollA : mv.a; this.v = damp(this.v, sp, 14, dt); const ox = this.x, oz = this.z; this.x += (Math.sin(roll || sp ? a : this.rot) * this.v + this.kx) * dt; this.z += (Math.cos(roll || sp ? a : this.rot) * this.v + this.kz) * dt; this.kx = damp(this.kx, 0, 9, dt); this.kz = damp(this.kz, 0, 9, dt);
      collide(this, .38, false); for (const m of mobs) if (m.hp > 0 && !roll) { const d = dist2(m.x, m.z, this.x, this.z), r = m.D.r * .8 + .3; if (d < r && d > .01) { this.x += (this.x - m.x) / d * (r - d); this.z += (this.z - m.z) / d * (r - d); } }
      if (heightAt(this.x, this.z) < -.85) { if (heightAt(this.x, oz) > -.85) this.z = oz; else if (heightAt(ox, this.z) > -.85) this.x = ox; else { this.x = ox; this.z = oz; } }
      if (this.at > .13 && !this.did) this.strike();
      S.st = Math.min(100, S.st + dt * (S.food > 0 ? 21 : 9)); S.food = Math.max(0, S.food - dt * .16 * .8 ** perk('hunger')); if (S.food <= 0) { S.hp -= dt * 1.1; if (S.hp <= 0) this.die(); } else if (this.hurtT > 6) this.heal(dt * (S.food > 50 ? .9 : .3)); if (nearBuild('fire', 4)) this.heal(dt * 2.2);
    }
    const gy = Math.max(heightAt(this.x, this.z), -.9); this.y = damp(this.y, gy, 18, dt); const g = M.g; g.position.set(this.x, this.y, this.z); g.rotation.y = this.rot;
    // --- процедурная анимация
    const run = clamp(this.v / 5.4), op = this.ph; this.ph += dt * (2 + this.v * 2.1); const s = Math.sin(this.ph) * run; if (run > .4 && !roll && Math.floor(op / Math.PI) !== Math.floor(this.ph / Math.PI)) { sfx.step(); const w = this.y < .1; if (w) spark(this.x, .15, this.z, '#bff4ff', { n: 5, v: 1.4, up: 1.4, s: .2, g: 6, l: .5 }); else burst(this.x, this.y + .05, this.z, this.y < 1.6 ? '#ecd6a4' : '#a9b878', 2, 1.1, .06); }
    M.lL.rotation.x = s * .95; M.lR.rotation.x = -s * .95; M.b.position.y = .78 + Math.abs(Math.cos(this.ph)) * .07 * run + Math.sin(time * 2.2) * .012; M.b.rotation.set(run * .16, 0, 0); M.b.scale.setScalar(1); M.head.rotation.set(-run * .1, Math.sin(time * .7) * .12 * (1 - run), 0); M.aL.rotation.set(-s * .85, 0, .14); M.aR.rotation.set(s * .85, 0, -.14); M.scarf.rotation.x = .25 + run * 1 + Math.sin(time * 9) * .1 * (run + .25); M.scarf.rotation.z = Math.sin(time * 6) * .1;
    if (this.at < .4) { const t = this.at / .4, e = t < .28 ? t / .28 : 1 - (t - .28) / .72, side = this.combo === 1 ? -1 : 1; if (this.tg?.node) { M.aR.rotation.set(t < .28 ? -2.9 * e : -2.9 + (1 - e) * 2.6, 0, -.1); M.b.rotation.x += t < .28 ? -.2 * e : .38 * e; } else if (this.combo === 2) { M.aR.rotation.set(-3 + t * 3.1, 0, -.1); M.b.rotation.x += .45 * e; M.b.position.y += Math.sin(t * Math.PI) * .35; } else { M.aR.rotation.set(-1.5, side * (1.5 - t * 3.2), -.2); M.b.rotation.y = side * (.8 - t * 1.7); } }
    if (roll) { const t = this.rollT / .42; M.b.rotation.x = t * Math.PI * 2; M.b.position.y = .62; M.b.scale.setScalar(.88); M.lL.rotation.x = M.lR.rotation.x = -1.7; M.aL.rotation.x = M.aR.rotation.x = -1.6; }
    if (this.dead) { const t = clamp(this.deadT * 2.2); g.rotation.x = 0; M.b.rotation.x = -t * 1.5; M.b.position.y = .78 - t * .5; }
    M.m.emissive.set(this.hurtT < .12 ? '#ff5050' : '#000'); M.g.visible = !(this.inv > 0 && this.hurtT > .12 && Math.sin(time * 45) > .5); M.armor[1].visible = S.gear.armor === 1; M.armor[2].visible = S.gear.armor === 2;
  }
}
