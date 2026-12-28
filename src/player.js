// Герой: движение, оружие, добыча, анимации
import { THREE, G, clamp, damp, angDiff, rand, dist2, lerp } from './core.js';
import { Z, heightAt, near, blocked } from './zone.js';
import { KIND, kindGeo, kindMat } from './nodes.js';
import { petInteract } from './pet.js';
import { S, GEAR, FOOD, foodPick, WEAPONS, SPELLS, SKILLS, perk, bonus, maxHp, maxMp, pay, trophy, bless } from './data.js';
import { Rig } from './rig.js';
import { prop, propMat, loadTexture } from './assets.js';
import { collide, nearBuild } from './builds.js';
import { mobs, hitMob, mid } from './mobs.js';
import { shoot, power, critRoll, CAST, BIG, arrowRain, area, afflict, nearest } from './combat.js';
import { burst, spark, text, drop, quake, buzz, treeFall } from './fx.js';
import { vfx } from './vfx.js';
import { look } from './post.js';
import { sfx } from './audio.js';

// Удары мечом: клип, с какой секунды начинать, секунда удара, когда попадает и когда можно бить снова (с), наклон следа
const SW = [{ c: 'Melee_1H_Attack_Slice_Diagonal', from: .14, i: .42, hit: .17, end: .42, tilt: -.6, flip: false }, { c: 'Melee_1H_Attack_Slice_Horizontal', from: .02, i: .27, hit: .16, end: .42, tilt: .15, flip: true }, { c: 'Melee_1H_Attack_Chop', from: .2, i: .6, hit: .22, end: .56, tilt: 1.35, flip: false }];
const FIST = [{ c: 'Melee_Unarmed_Attack_Punch_A', from: .2, i: .45, hit: .15, end: .4 }, { c: 'Melee_Unarmed_Attack_Kick', from: .08, i: .33, hit: .17, end: .45 }, { c: 'Melee_Unarmed_Attack_Punch_A', from: .2, i: .45, hit: .15, end: .42 }];
const BACK = { sword: [[.1, .12, -.3], [0, 0, 2.55]], bow: [[-.02, .16, -.33], [0, 0, -.75]], staff: [[.05, .1, -.34], [0, 0, 2.4]], shield: [[0, .1, -.36], [0, Math.PI, 0]] };
// Как лежит в руке: у луков из разных наборов разные оси. Посох живёт в своей группе: на ходу стоит, при колдовстве смотрит на цель
const GRIP = { 'bow-with-string': [0, Math.PI, 0] }, BOWROT = [0, -Math.PI / 2, 0], STAFF = 1.28, _a = new THREE.Vector3(), _b = new THREE.Vector3();
export const heroTex = () => `assets/${palette()}.png`; // раскраска зависит от доспеха
const palette = () => `hero/${S.hero}${['', '-a', '-b', '-c'][S.gear.armor] || ''}`;

export class Player {
  constructor() { Object.assign(this, { x: 0, z: 0, y: 0, rot: Math.PI, v: 0, at: 9, rollT: 9, inv: 0, combo: 0, kx: 0, kz: 0, hurtT: 9, deadT: 0, draw: 0, skT: 0, cds: {}, idle: 0, stepT: 0, held: '', drawing: false, spin: 0, aimA: null }); this.setHero(S.hero); }
  setHero(id) { const o = this.rig; this.rig = new Rig(id, { tex: palette(), rim: 1.3 }); this.look = palette(); G.scene.add(this.rig.obj); this.rig.loop('Idle_A'); o?.dispose(); this.held = ''; this.equip(); }
  get rolling() { return this.rollT < .42; }
  place(x, z, rot) { this.x = x; this.z = z; this.y = heightAt(x, z); this.v = this.kx = this.kz = 0; if (rot !== undefined) this.rot = rot; }
  // Что в руках. tool: топор или кирка на время добычи. Остальное оружие висит за спиной
  equip(tool) {
    if (this.look !== palette()) { const p = this.look = palette(); loadTexture(`assets/${p}.png`).then(() => { if (palette() === p) this.setHero(S.hero); }); } const g = S.gear, w = tool ? tool : S.weapon, id = [w, g[w], g.shield, g.sword, g.bow, g.staff, S.hero].join(); if (this.held === id) return; this.held = id; const R = this.rig, L = GEAR[w]?.[g[w]]?.m;
    let r = w === 'bow' ? null : L || null; if (w === 'staff' && L) { r = new THREE.Group(); const s = new THREE.Mesh(prop(L), propMat()); s.position.y = .14; r.add(s); } this.staff = w === 'staff' ? r : null; R.hold('r', r, this.staff ? { rot: [0, 0, STAFF] } : {}); R.hold('l', w === 'bow' && L ? L : !tool && w === 'sword' && g.shield ? GEAR.shield[g.shield].m : null, w === 'bow' && L ? { rot: GRIP[L] || BOWROT } : {});
    for (const o of this.back || []) o.removeFromParent(); this.back = []; const chest = R.bones.chest; for (const k of ['sword', 'bow', 'staff', 'shield']) { const m = GEAR[k][g[k]]?.m; if (!m || k === w || k === 'shield' && w === 'sword' && !tool || k === 'staff' && g.bow && w !== 'bow') continue; const o = R.attachTo(chest, m, ...BACK[k]); this.back.push(o); }
  }
  // Что под рукой: сначала враг, потом ближайший ресурс перед героем
  reach() { return S.weapon === 'sword' ? 4.6 : S.weapon === 'bow' ? 24 : 19; }
  target() {
    const R = this.reach(); let best = null, bs = 1e9; for (const m of mobs) { if (m.hp <= 0 || m.st === 'rise' || m.immune) continue; const d = dist2(m.x, m.z, this.x, this.z) - m.D.r; if (d > R) continue; if ((m.D.calm || m.D.ai === 'prey') && !(m.aggro > 0) && d > (S.weapon === 'sword' ? 2.2 : 14)) continue; const f = Math.abs(angDiff(G.aim ?? this.rot, Math.atan2(m.x - this.x, m.z - this.z))), s = d * (S.weapon === 'sword' ? 1 : .5) + f * (S.weapon === 'sword' ? .5 : 5) + (m.st === 'sleep' ? 4 : 0); if (s < bs && (S.weapon === 'sword' || d < 3 || Z.outdoor || !blocked(this.x, this.z, m.x, m.z))) { bs = s; best = m; } }
    const n = this.node(), bd = best ? dist2(best.x, best.z, this.x, this.z) - best.D.r : 9, off = q => Math.abs(angDiff(this.rot, Math.atan2(q.x - this.x, q.z - this.z)));
    // У ресурса издали стреляем только в того, кто уже напал, подошёл вплотную или стоит прямо перед героем, пока ресурс сбоку. Иначе рядом с мирным зверем ничего не добыть
    if (best && (!n || S.weapon === 'sword' || bd < 2.5 || bd < 12 && (best.aggro > 0 || off(n) > 1.2 && off(best) < .6))) return { mob: best, d: bd }; return n ? { node: n } : null;
  }
  node() { let n = null, nd = 1e9; near(this.x, this.z, 4, q => { const K = KIND[q.kind]; if (K.deco) return; const d = dist2(q.x, q.z, this.x, this.z) - K.r * q.s; if (d > 1.75) return; const f = Math.abs(angDiff(this.rot, Math.atan2(q.x - this.x, q.z - this.z))); if (d + f * .5 < nd) { nd = d + f * .5; n = q; } }); return n; }
  interact() {
    const z = Z.interact?.(this); if (z) return z;
    for (const c of Z.chests) if (!S.chests[c.id] && dist2(c.x, c.z, this.x, this.z) < 2.2) return { t: c.lock && !S.flags[c.lock] ? 'Сундук заперт' : 'Открыть сундук', f: () => this.open(c) };
    if (!Z.outdoor) return petInteract(this);
    if (nearBuild('bed', 2.6) && S.tod > .6) return { t: 'Спать до утра', f: () => G.sleep() };
    if (nearBuild('fire', 2.4) && S.inv.meat) return { t: 'Пожарить мясо', f: () => { S.inv.meat--; drop('cooked', 1, this.x, this.z, 1); sfx.eat(); this.rig.shot('Interact', { upper: true, speed: 1.6 }); G.ui.refresh(); } };
    if (nearBuild('furnace', 2.6) && S.inv.ore >= 2 && S.inv.wood >= 1) return { t: 'Выплавить слиток', f: () => { pay({ ore: 2, wood: 1 }); drop('ingot', 1, this.x, this.z, 1); sfx.mine(); this.rig.shot('Interact', { upper: true, speed: 1.6 }); G.ui.refresh(); } };
    if (nearBuild('bench', 2.4)) return { t: 'Верстак', f: () => G.ui.open('craft') };
    return petInteract(this);
  }
  open(c) { if (c.lock && !S.flags[c.lock]) { sfx.no(); G.ui.toast(c.need || 'Нужен ключ'); return; } S.chests[c.id] = 1; this.rot = Math.atan2(c.x - this.x, c.z - this.z); this.rig.shot('Interact', { speed: 1.5 }); sfx.chest(); buzz(40); const y = heightAt(c.x, c.z); spark(c.x, y + 1, c.z, '#ffd870', { n: 26, v: 2, up: 3, s: .35, l: 1 }); vfx.wave(c.x, c.z, 2, '#ffd870', .5); for (const k in c.loot) for (let i = 0, n = c.loot[k]; n > 0; i++) { const q = n > 12 ? 5 : 1; drop(k, Math.min(q, n), c.x, c.z + .8); n -= q; } c.f?.(); G.addXp(20); }

  // ---------- оружие
  owned() { return WEAPONS.filter(w => w === 'sword' || S.gear[w]); }
  setWeapon(w) { if (S.weapon === w || !this.owned().includes(w)) return; S.weapon = w; this.drawing = false; this.draw = 0; this.rig.stopShot(.1); this.equip(); this.rig.shot('Interact', { upper: true, speed: 3, to: .6 }); sfx.ui(); G.ui.refresh(); }
  swap() { const L = this.owned(); this.setWeapon(L[(L.indexOf(S.weapon) + 1) % L.length]); }
  setSpell(k) { if (S.spells[k]) { S.spell = k; sfx.ui(); spark(this.x, this.y + 1.4, this.z, SPELLS[k].c, { n: 12, v: 1.2, up: 1.4, s: .25 }); G.ui.refresh(); } }
  aimAngle(t) { return G.aim ?? (t?.mob ? Math.atan2(t.mob.x - this.x, t.mob.z - this.z) : this.rot); }
  // Кнопка удара: attack() пока держат, release() когда отпустили
  attack() {
    if (this.dead || this.rolling || this.spin > 0) return; const w = S.weapon, fight = G.aim !== null && G.aim !== undefined;
    if (this.at < this.atEnd) return; const t = this.target();
    if (t?.node && !fight) return this.swingAt(t);
    if (w === 'bow') { if (!this.drawing) { if (!S.inv.arrow) { if (this.noT > this.time - 2) return; this.noT = this.time; G.ui.toast('Стрелы кончились. Сделай ещё в крафте'); sfx.no(); this.setWeapon('sword'); return; } this.drawing = true; this.draw = 0; this.quick = false; this.equip(); this.rig.shot('Ranged_Bow_Draw', { upper: true, speed: 2.1, hold: true, fade: .08 }); sfx.draw(); } this.tg = t; return; }
    if (w === 'staff') return this.cast(t);
    this.swingAt(t);
  }
  release() { if (this.drawing) this.quick = true; }
  swingAt(t) {
    this.tg = t; this.combo = this.at < this.atEnd + .4 && !t?.node ? (this.combo + 1) % 3 : 0; this.at = 0; this.did = false; const run = this.v > 2.2;
    if (t?.node) { const K = KIND[t.node.kind]; this.rot = Math.atan2(t.node.x - this.x, t.node.z - this.z); if (K.tool) { this.equip(K.tool); this.mode = { hit: .2, end: .46 }; this.rig.shot('Melee_1H_Attack_Chop', { from: .22, speed: 1.9, out: .14 }); } else { this.mode = { hit: .16, end: .4 }; this.rig.shot('PickUp', { from: .15, to: 1, speed: 2.4 }); } this.atEnd = this.mode.end; sfx.swing(); return; }
    this.equip(); const armed = S.gear.sword > 0, W = (armed ? SW : FIST)[this.combo]; this.mode = W; this.atEnd = W.end; this.rig.shot(W.c, { from: W.from, speed: (W.i - W.from) / W.hit, upper: run && this.combo < 2, fade: .05, out: .16, to: W.i + .38 });
    if (t?.mob) { this.rot = Math.atan2(t.mob.x - this.x, t.mob.z - this.z); if (t.d > 1.2) { this.kx += Math.sin(this.rot) * Math.min(12, t.d * 5); this.kz += Math.cos(this.rot) * Math.min(12, t.d * 5); } } else if (G.move.l > .2) this.rot = G.move.a; sfx.swing();
  }
  strike() {
    this.did = true; const t = this.tg; if (t?.node?.alive) return this.harvest(t.node); const W = this.mode, armed = S.gear.sword > 0, el = GEAR.sword[S.gear.sword].el, c3 = this.combo === 2;
    if (armed) vfx.slash(this, { rot: this.rot, r: c3 ? 2.9 : 2.5, tilt: W.tilt, flip: W.flip, color: el === 'ice' ? '#a8ecff' : el === 'fire' ? '#ffa24a' : '#fff2cc', t: .24, arc: c3 ? 2.2 : 2.8 });
    const base = power('sword') * (c3 ? 1.5 : 1); let hit = 0;
    for (const m of [...mobs]) { if (m.hp <= 0 || m.alt > 3) continue; const dx = m.x - this.x, dz = m.z - this.z, d = Math.hypot(dx, dz); if (d > 2.5 + m.D.r || Math.abs(angDiff(this.rot, Math.atan2(dx, dz))) > 1.2 && d > m.D.r + .8) continue; const crit = critRoll(this.pd > 0 ? 1 : 0), dmg = base * rand(.9, 1.1) * (crit ? 2 : 1); if (hitMob(m, dmg, dx / (d || 1), dz / (d || 1), crit || c3)) { vfx.impact(crit ? 'crit' : 'hit', m.x - dx / (d || 1) * m.D.r, mid(m), m.z - dz / (d || 1) * m.D.r); if (el && c3) afflict(m, el, dmg); if (perk('leech')) this.heal(dmg * .05 * perk('leech')); } hit++; }
    if (hit) { G.stop = c3 ? .1 : .055; quake(c3 ? .38 : .2); buzz(15); this.pd = 0; }
  }
  loose() { // выстрел из лука
    const k = clamp(this.draw / .5), t = this.target(), a = this.aimAngle(t?.mob ? t : null); this.drawing = false; this.at = 0; this.did = true; this.atEnd = .26; this.rot = a; S.inv.arrow--; this.rig.shot('Ranged_Bow_Release', { upper: true, speed: 1.7, to: .75, fade: .03 }); sfx.bow(); const crit = critRoll(k >= 1 ? .1 : 0) || this.pd > 0, m = t?.mob, lead = m ? dist2(m.x, m.z, this.x, this.z) / 34 : 0; this.pd = 0;
    shoot({ kind: 'arrow', x: this.x + Math.sin(a) * .5, y: this.y + 1.05, z: this.z + Math.cos(a) * .5, a: m && G.aim == null ? Math.atan2(m.x + Math.sin(m.rot) * m.v * lead * .8 - this.x, m.z + Math.cos(m.rot) * m.v * lead * .8 - this.z) : a, v: 34, tx: m?.x, tz: m?.z, ty: m && mid(m), r: .28, crit, pierce: S.gear.bow > 2 ? 2 : 0, dmg: power('bow') * lerp(.45, 1, k) * (crit ? 2 : 1) * rand(.93, 1.07), stick: s => { if (Math.random() < .4) drop('arrow', 1, s.x, s.z, .4); } }); G.ui.refresh?.();
  }
  cast(t) {
    const P = SPELLS[S.spell]; if (S.mp < P.mana) { if (this.noT > this.time - 1.5) return; this.noT = this.time; G.ui.lowMana?.(); G.ui.toast('Мана кончилась: подожди или выпей синее зелье'); sfx.no(); return; } S.mp -= P.mana; this.at = 0; this.did = false; this.atEnd = .52; this.equip(); this.mode = { hit: .19 }; this.rot = this.aimAngle(t?.mob ? t : null); this.tg = { spell: S.spell, mob: t?.mob }; this.rig.shot('Ranged_Magic_Shoot', { upper: true, speed: 1.55, fade: .05 });
  }
  // Стрела на тетиве: от правой руки к луку
  nockArrow() { const on = this.drawing && this.draw > .12 && !this.dead; if (!on) { if (this.nock) this.nock.visible = false; return; } if (!this.nock) { this.nock = new THREE.Group(); const m = new THREE.Mesh(prop('arrow-a'), propMat()); m.rotation.y = -Math.PI / 2; m.position.z = .3; this.nock.add(m); G.scene.add(this.nock); } this.rig.obj.updateMatrixWorld(true); const a = this.rig.bonePos('handslotr', _a), b = this.rig.bonePos('handslotl', _b); this.nock.visible = true; this.nock.position.copy(a); this.nock.lookAt(b); }
  castNow() { this.did = true; const m = this.tg.mob?.hp > 0 ? this.tg.mob : null, a = G.aim ?? (m ? Math.atan2(m.x - this.x, m.z - this.z) : this.rot); this.rot = a; CAST[this.tg.spell]({ x: this.x + Math.sin(a) * .8, y: this.y + 1.25, z: this.z + Math.cos(a) * .8, a, tx: m?.x, tz: m?.z, ty: m ? mid(m) : undefined, mob: m }); }
  // Сильный приём текущего оружия. Возвращает true, если сработал
  skillInfo() { const w = S.weapon, k = w === 'staff' ? 'm_' + S.spell : w, P = SPELLS[S.spell], cd = (w === 'staff' ? P.cd : SKILLS[w].cd) * .85 ** perk('cd'); return { k, cd, left: this.cds[k] || 0, n: w === 'staff' ? P.big : SKILLS[w].n }; }
  skill() {
    const q = this.skillInfo(), w = S.weapon; if (this.dead || this.rolling || q.left > 0 || this.spin > 0) return false; const t = this.target(), m = t?.mob;
    if (w === 'sword') { if (S.st < SKILLS.sword.st) { G.ui.lowStamina(); sfx.no(); return false; } S.st -= SKILLS.sword.st; this.spin = .95; this.spinT = 0; this.equip(); this.rig.shot('Melee_2H_Attack_Spinning', { loop: true, speed: 1.9, fade: .06 }); }
    else if (w === 'bow') { if ((S.inv.arrow || 0) < SKILLS.bow.arrows) { G.ui.toast('Нужно хотя бы 3 стрелы'); sfx.no(); return false; } S.inv.arrow -= SKILLS.bow.arrows; const a = this.aimAngle(t), x = m ? m.x : this.x + Math.sin(a) * 9, z = m ? m.z : this.z + Math.cos(a) * 9; this.rot = a; this.at = 0; this.did = true; this.atEnd = .5; this.equip(); this.rig.shot('Ranged_Bow_Release', { speed: 1.2 }); arrowRain(x, z); }
    else { const P = SPELLS[S.spell]; if (S.mp < P.bigMana) { G.ui.lowMana?.(); G.ui.toast(`Нужно ${P.bigMana} маны`); sfx.no(); return false; } S.mp -= P.bigMana; const a = this.aimAngle(t); this.rot = a; this.at = 0; this.did = true; this.atEnd = .7; this.equip(); this.rig.shot('Ranged_Magic_Raise', { speed: 2, to: 1.5 }); BIG[S.spell]({ t: m ? { x: m.x, z: m.z } : { x: this.x + Math.sin(a) * 7, z: this.z + Math.cos(a) * 7 } }); }
    this.cds[q.k] = q.cd; buzz(30); G.ui.refresh(); return true;
  }
  harvest(n) {
    const K = KIND[n.kind], F = Z.field, tier = K.tool ? S.gear[K.tool] : 0, hx = n.x + (this.x - n.x) * .4, hz = n.z + (this.z - n.z) * .4;
    if (K.need && tier < K.need) { F.shake(n); sfx.no(); spark(hx, n.y + .8, hz, '#fff0c0', { n: 5, v: 2, s: .15, l: .3, g: 8 }); G.ui.toast(K.need === 1 ? 'Нужна каменная кирка' : 'Нужна железная кирка'); return; }
    n.hp -= K.tool ? 1 + tier : 1; F.shake(n); quake(.12); buzz(10); burst(hx, n.y + .9, hz, K.fx, 7, 3); if (K.leaf) burst(n.x, n.y + 2.6, n.z, K.leaf, 4, 2); K.tool === 'axe' ? sfx.chop() : K.tool ? sfx.mine() : sfx.pick();
    const luck = Math.random() < (perk('luck') + bonus('luck')) * .25 ? 1 : 0;
    if (n.hp > 0) { drop(K.give, 1, hx, hz, 1.1); return; }
    for (let i = 0; i < 1 + K.bonus + luck; i++) drop(K.give, 1, n.x, n.z, 1); if (K.r) S.stats.felled = (S.stats.felled || 0) + 1; G.addXp(K.tool ? 3 + (K.need || 0) * 3 : 1); F.kill(n, G.clock);
    if (K.tool === 'axe') treeFall(n, kindGeo(n.kind), kindMat(n.kind), this.rot); else burst(n.x, n.y + .6, n.z, K.fx, 14, 4, .16);
  }
  roll() { const c = 26 * (1 - Math.min(.7, perk('roll') * .25)); if (this.dead || this.rollT < .55) return; if (S.st < c) { G.ui.lowStamina(); sfx.no(); return; } S.st -= c; this.rollT = 0; this.rollA = G.move.l > .1 ? G.move.a : this.rot; this.at = 9; this.drawing = false; this.spin = 0; this.rig.shot('Dodge_Forward', { fade: .04, out: .1, speed: this.rig.dur('Dodge_Forward') / .46 }); sfx.roll(); burst(this.x, this.y + .1, this.z, '#d9c9a0', 7, 2.4, .09); }
  // Уворот в последний миг: время замедляется, следующий удар критический
  perfect() { if (this.pdT > this.time - 1) return; this.pdT = this.time; this.pd = 2.5; G.slowmo = .55; text(this.x, this.y + 2.1, this.z, 'Уворот!', 'dodge'); sfx.dodge(); look.flash = .12; buzz(25); S.st = Math.min(100, S.st + 20); }
  heal(n) { S.hp = Math.min(maxHp(), S.hp + n * (1 + bonus('regen'))); }
  eat(k) {
    k ??= foodPick(); if (!k || !S.inv[k]) { G.ui.toast('Еды нет: ягоды растут на кустах, мясо у зверей'); sfx.no(); return; } if (S.food > 97 && S.hp >= maxHp() - 1) { G.ui.toast('Ты сыт'); return; }
    S.inv[k]--; S.food = Math.min(100, S.food + FOOD[k][0]); S.hp = clamp(S.hp + FOOD[k][1], 1, maxHp()); S.mp = Math.min(maxMp(), S.mp + (FOOD[k][2] || 0)); sfx.eat(); this.rig.shot('Use_Item', { upper: true, speed: 1.6 }); text(this.x, this.y + 2, this.z, `+${FOOD[k][0]}`, 'food'); G.ui.refresh();
  }
  // Лечение: сначала зелье, если здоровья мало, иначе бинт
  bandage() { const low = S.hp < maxHp() * .5, k = S.inv.potion && (low || !S.inv.bandage) ? 'potion' : S.inv.bandage ? 'bandage' : null; if (!k) { G.ui.toast('Лечиться нечем: бинт из 4 волокна и 2 ягод'); sfx.no(); return; } if (S.hp >= maxHp() - 1) return; S.inv[k]--; const n = k === 'potion' ? 90 : 45; this.heal(n); sfx.drink(); this.rig.shot('Use_Item', { upper: true, speed: 1.6 }); text(this.x, this.y + 2, this.z, '+' + n, 'heal'); spark(this.x, this.y + .8, this.z, '#7dffab', { n: 16, v: .8, up: 2, s: .25 }); G.ui.refresh(); }
  drinkMana() { if (!S.inv.mpotion) { G.ui.toast('Синего зелья нет'); sfx.no(); return; } if (S.mp >= maxMp() - 1) return; S.inv.mpotion--; S.mp = Math.min(maxMp(), S.mp + 70); sfx.drink(); this.rig.shot('Use_Item', { upper: true, speed: 1.6 }); spark(this.x, this.y + .8, this.z, '#6fb8ff', { n: 16, v: .8, up: 2, s: .25 }); G.ui.refresh(); }
  hurt(d, fx, fz, src) {
    if (this.dead || this.inv > 0 || G.god) return; if (this.rolling) { if (this.rollT < .3) this.perfect(); return; } const sh = S.gear.shield && S.weapon === 'sword' ? GEAR.shield[S.gear.shield].r : 0; d *= (1 - GEAR.armor[S.gear.armor].r) * (1 - sh) * (trophy('dragon') ? .9 : 1); S.hp -= d; src?.mod?.hit?.(src); this.inv = .55; this.hurtT = 0; this.idle = 0; const l = dist2(this.x, this.z, fx, fz) || 1; this.kx += (this.x - fx) / l * 8; this.kz += (this.z - fz) / l * 8; this.rig.hit('#ff4a3a', .12); if (!this.drawing && this.at > this.atEnd && this.spin <= 0) this.rig.shot('Hit_A', { upper: true, speed: 1.7, fade: .04 });
    text(this.x, this.y + 2, this.z, '-' + Math.round(d), 'hurt'); burst(this.x, this.y + 1, this.z, '#e0425a', 8, 3.4); sfx.hurt(); quake(.45); buzz(60); look.hurt = 1; G.ui.hurt(); if (S.hp <= 0) this.die();
  }
  die() { S.hp = 0; this.dead = true; this.deadT = 0; this.drawing = false; this.spin = 0; this.rig.shot('Death_A', { hold: true, fade: .08 }); sfx.die(); G.onDeath(); }
  revive() { this.dead = false; this.inv = 2; this.hurtT = 9; this.at = 9; this.rig.stopShot(.01); this.rig.shot('Lie_StandUp', { fade: 0, speed: 1.4 }); }

  update(dt, time) {
    this.time = time; const R = this.rig, mv = G.move; this.at += dt; this.rollT += dt; this.inv -= dt; this.hurtT += dt; this.pd -= dt; this.slowT = (this.slowT || 0) - dt; let sp = 0; for (const k in this.cds) this.cds[k] = Math.max(0, this.cds[k] - dt); const roll = this.rolling, wet = Z.outdoor && heightAt(this.x, this.z) < -.15;
    if (this.dead) this.deadT += dt; else {
      const atk = this.at < Math.min(.32, this.atEnd), aim = this.drawing || (S.weapon === 'staff' && this.at < .4), t = this.drawing ? this.target() : null;
      if (this.drawing) { this.draw += dt; const a = this.aimAngle(t?.mob ? t : null); this.rot += angDiff(this.rot, a) * Math.min(1, dt * 16); if (this.draw > .34 && !R.busy('Ranged_Bow_Aiming_Idle')) R.shot('Ranged_Bow_Aiming_Idle', { upper: true, loop: true, fade: .1 }); if (this.quick && this.draw > .26 || G.aim == null && t?.mob && this.draw > .62) this.loose(); }
      if (this.spin > 0) { this.spin -= dt; this.spinT -= dt; if (this.spinT <= 0) { this.spinT = .2; const el = GEAR.sword[S.gear.sword].el; vfx.slash(this, { rot: this.rot + rand(6), r: 3.1, arc: 5, color: el === 'fire' ? '#ffa24a' : el === 'ice' ? '#a8ecff' : '#fff2cc', t: .24, y: .9 }); sfx.swing(); const c = critRoll(); if (area({ x: this.x, z: this.z, r: 2.9, dmg: power('sword') * .8 * (c ? 2 : 1), el, crit: c, kb: .6 })) { quake(.22); buzz(12); G.stop = .03; } } if (this.spin <= 0) R.stopShot(.14); }
      if (roll) { sp = 11.5; this.rot = this.rollA; } else if (mv.l > .1) { if (!atk && !aim) this.rot += angDiff(this.rot, mv.a) * Math.min(1, dt * 13); sp = 5.4 * mv.l * (1 + perk('speed') * .07 + bonus('speed') + (bless('speed') ? .15 : 0)) * (atk && S.weapon === 'sword' ? .4 : 1) * (aim ? .62 : 1) * (wet ? .55 : 1) * (S.food <= 0 ? .75 : 1) * (this.spin > 0 ? .8 : 1) * (this.slowT > 0 ? .55 : 1); }
      const a = roll ? this.rollA : mv.a, go = roll || sp; this.v = damp(this.v, sp, 14, dt); const ox = this.x, oz = this.z; if (go) this.mA = a; this.x += (Math.sin(this.mA ?? this.rot) * this.v + this.kx) * dt; this.z += (Math.cos(this.mA ?? this.rot) * this.v + this.kz) * dt; this.kx = damp(this.kx, 0, 9, dt); this.kz = damp(this.kz, 0, 9, dt);
      collide(this, .38, false); for (const m of mobs) if (m.hp > 0 && !roll && m.alt < 1.5) { const d = dist2(m.x, m.z, this.x, this.z), r = m.D.r * .8 + .3; if (d < r && d > .01) { this.x += (this.x - m.x) / d * (r - d); this.z += (this.z - m.z) / d * (r - d); } }
      if (Z.outdoor && heightAt(this.x, this.z) < -.85) { if (heightAt(this.x, oz) > -.85) this.z = oz; else if (heightAt(ox, this.z) > -.85) this.x = ox; else { this.x = ox; this.z = oz; } }
      if (!this.did && this.mode && this.at > this.mode.hit) this.tg?.spell ? this.castNow() : this.strike(); if (this.at > this.atEnd + .9 && !this.drawing) this.equip();
      if (bless('heal')) this.heal(dt * 1.4); S.st = Math.min(100, S.st + dt * (S.food > 0 ? 21 : 9) * (trophy('won') ? 1.3 : 1)); S.mp = Math.min(maxMp(), S.mp + dt * (3.2 + perk('mana') * 1.2 + S.gear.staff)); S.food = Math.max(0, S.food - dt * .13 * .8 ** perk('hunger')); if (S.food <= 0) { S.hp -= dt * 1.1; if (S.hp <= 0) this.die(); } else if (this.hurtT > 6) this.heal(dt * (S.food > 50 ? .9 : .3)); if (Z.outdoor && nearBuild('fire', 4)) this.heal(dt * 2.2);
    }
    const gy = Math.max(heightAt(this.x, this.z), Z.outdoor ? -.9 : -99); this.y = damp(this.y, gy, 18, dt); R.obj.position.set(this.x, this.y, this.z); R.obj.rotation.y = this.rot;
    // --- движения ног
    if (!this.dead) {
      const v = this.v, rel = angDiff(this.rot, this.mA ?? this.rot); this.idle = v < .3 && this.at > 1 && !roll ? this.idle + dt : 0; let c = 'Idle_A', s = 1; if (v > .35 && !roll) { if (this.drawing || S.weapon === 'staff' && this.at < .4) { c = Math.abs(rel) < .9 ? 'Running_HoldingBow' : Math.abs(rel) > 2.3 ? 'Walking_Backwards' : rel > 0 ? 'Running_Strafe_Left' : 'Running_Strafe_Right'; s = v / (c === 'Walking_Backwards' ? 1.5 : 2.4); } else if (v < 2) { c = 'Walking_A'; s = clamp(v / 1.1, .7, 1.7); } else { c = 'Running_A'; s = clamp(v / 3.4, .9, 1.8); } } else if (this.idle > 7 && (Z.outdoor && nearBuild('fire', 3.6) || Z.rest?.(this))) c = 'Sit_Floor_Idle'; else if (this.idle > 14 && this.idle % 24 > 14) c = 'Idle_B';
      R.loop(c, { speed: s, fade: c.startsWith('Sit') ? .5 : .16, sync: c !== 'Idle_A' });
      if (v > 1.6 && !roll && (this.stepT -= dt * v) < 0) { this.stepT = 1.65; sfx.step(); if (wet) spark(this.x, .15, this.z, '#bff4ff', { n: 5, v: 1.4, up: 1.4, s: .2, g: 6, l: .5 }); else burst(this.x, this.y + .05, this.z, Z.dust?.(this) || '#a9b878', 2, 1.1, .06); }
    }
    if (this.staff) this.staff.rotation.z = damp(this.staff.rotation.z, this.at < .55 && !this.dead ? 0 : STAFF, this.at < .3 ? 26 : 7, dt);
    R.obj.visible = !(this.inv > 0 && this.hurtT > .12 && this.hurtT < 1 && Math.sin(time * 45) > .5); R.update(dt); this.nockArrow(); look.hurt = damp(look.hurt, 0, 7, dt); look.flash = damp(look.flash, 0, 9, dt); look.low = damp(look.low, !this.dead && S.hp < maxHp() * .28 ? 1 : 0, 3, dt);
  }
}
