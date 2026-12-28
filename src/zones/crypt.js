// Склеп под старым кладбищем: зал предков, шипы, перекрёсток, библиотека, часовня Света, казарма, сокровищница, затопленный зал, могила громилы, галерея пил, тронный зал
import { THREE, G, U, clamp, damp, rand, dist2, smooth, geo, p as P } from '../core.js';
import { defZone } from '../zone.js';
import { need, prop, part } from '../assets.js';
import { needRig } from '../rig.js';
import { S, maxHp, maxMp } from '../data.js';
import { SKY, defSky } from '../sky.js';
import { noiseTex } from '../terrain.js';
import { addChest } from '../props.js';
import { KIND, MATS, Field } from '../nodes.js';
import { defMob, spawnMob, mobs } from '../mobs.js';
import { burst, spark, quake, buzz, drop } from '../fx.js';
import { vfx } from '../vfx.js';
import { flash } from '../lamps.js';
import { sfx } from '../audio.js';
import { look } from '../post.js';
import { heightAt, roomAt, roomDist, wallColliders, wallOf, walls, bakeLight, drawPlan, cx, C, HALF, ROOMS } from './crypt-map.js';
import { X, stoneMat, decalMat, aimCut, flames, motes, mist, water, beam } from './crypt-mat.js';
import { Kit, shell, trim } from './crypt-art.js';
import { dress, GEO } from './crypt-rooms.js';
import { King } from '../bosses/necro.js';
import { pet } from '../pet.js';
import { bind, thing, liveMat, Door, Gate, Bars, Spikes, Saw, Pickup, sigil } from './crypt-live.js';

const PI = Math.PI, H = PI / 2, D = n => 'dungeon/' + n, wait = () => new Promise(r => setTimeout(r));
let Zc; const FR = new THREE.Frustum(), MX = new THREE.Matrix4(), SP = new THREE.Sphere(); // сама локация

// Виден ли участок: сначала по следу кадра на полу, потом по пирамиде. Если он весь перед камерой, стены в нём опущены, и считать его надо низким
const BX = new THREE.Box3(), RAY = [0, 1, 2, 3].map(() => new THREE.Vector3()); function seen({ box: b, fy }) {
  const e = G.camera.position; let x0 = e.x, x1 = e.x, z0 = e.z, z1 = e.z; for (const v of RAY) { const t = v.y < -.05 ? Math.min(60, (b.min.y - e.y) / v.y) : 60, x = e.x + v.x * t, z = e.z + v.z * t; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } if (b.max.x < x0 || b.min.x > x1 || b.max.z < z0 || b.min.z > z1) return false;
  const c = X.uCutP.value, d = X.uCutD.value; if (Math.max(d.x * b.min.x, d.x * b.max.x) + Math.max(d.y * b.min.z, d.y * b.max.z) - c.x * d.x - c.z * d.y < -1) { BX.copy(b).max.y = Math.min(b.max.y, Math.max(c.y, fy) + 1.9); return FR.intersectsBox(BX); } return FR.intersectsBox(b);
}
// ---------- настроение комнат: туман вдали, свет сверху, свет от пола, общий оттенок
const MOOD = { A: ['#17203a', '#c8d6ff', '#6a7090', 1.9, '#f4f8ff'], B: ['#14131f', '#b8b4d0', '#7a6458', 1.75, '#fffaf4'], C: ['#1c0f14', '#c0a4b4', '#7a4a44', 1.7, '#fff2ee'], D: ['#0e1a30', '#a8bcec', '#5a6a90', 1.8, '#f2f7ff'], E: ['#160f26', '#c0b0e0', '#7a5a58', 1.8, '#fbf5ff'], F: ['#1c1210', '#d0b8a8', '#86604a', 1.8, '#fff7ee'], G: ['#1e1708', '#e0cca0', '#8a7040', 1.7, '#fff8e8'], H: ['#07182a', '#94c0ec', '#3a6a80', 1.8, '#ecf8ff'], I: ['#221c0c', '#f0e2c0', '#9a8658', 1.9, '#fffaf0'], J: ['#0b1c12', '#a8d0ac', '#4a6a48', 1.75, '#f2fff2'], K: ['#1c0a10', '#d0a0a8', '#7a4048', 1.7, '#fff0f0'], M: ['#160a1a', '#c4b0dc', '#6a4a66', 1.95, '#fff4fa'], S: ['#1a1408', '#d8c49a', '#7a6440', 1.7, '#fff9ee'], M2: ['#1a0a2c', '#c49cf0', '#6a3a86', 1.95, '#fbf0ff'], M3: ['#26080f', '#f0a0a8', '#86303c', 1.95, '#fff0ee'] };
for (const [a, b] of Object.entries({ c: 'D', b: 'D', e: 'E', g: 'G', h: 'F', j: 'H' })) MOOD[a] = MOOD[b]; for (const k in MOOD) if (!MOOD[k].c) MOOD[k] = { c: MOOD[k].filter(v => typeof v === 'string').map(v => new THREE.Color(v)), p: MOOD[k][3] };
defSky('crypt', [0, 1].map(t => [t, '#0a0c16', '#14131f', '#cdd6ff', 1.3, '#b8b4d0', '#7a6458', 1.75, '#14131f']));

// ---------- бьющаяся утварь. Разбивается ударом меча или кувырком. Имена с c_, чтобы не спорить с другими локациями
const box = (n, s = 1) => () => { const g = prop(D(n)).clone(); if (s !== 1) g.scale(s, s, s); return g; }; MATS.crypt = () => liveMat();
Object.assign(KIND, {
  c_crate: { n: 'Ящик', tool: 'sword', hp: 1, r: .46, give: 'coin', bonus: 0, fx: '#a8713f', cap: 40, cast: false, m: 'crypt', geo: box('box-small', 1.12) }, c_crateb: { n: 'Большой ящик', tool: 'sword', hp: 1, r: .62, give: 'coin', bonus: 1, fx: '#a8713f', cap: 30, cast: false, m: 'crypt', geo: box('box-large', .92) }, c_cask: { n: 'Бочонок', tool: 'sword', hp: 1, r: .42, give: 'coin', bonus: 0, fx: '#94603a', cap: 40, cast: false, m: 'crypt', geo: box('barrel-small', 1.15) }, c_urn: { n: 'Урна', tool: 'sword', hp: 1, r: .4, give: 'coin', bonus: 0, fx: '#c07a50', cap: 50, cast: false, m: 'crypt', geo: () => GEO.urn() },
  c_crack: { n: 'Треснувшая стена', tool: 'sword', hp: 3, r: .9, give: 'stone', bonus: 1, fx: '#8f9aa0', cap: 2, cast: false, m: 'crypt', geo: () => { const g = trim('crk', prop(D('wall-cracked')), () => true).clone(); g.attributes.sway.array.fill(1); const k = g.attributes.color.array; for (let i = 0; i < k.length; i += 4) { k[i] *= .86; k[i + 1] *= .74; k[i + 2] *= .62; } return g; } },
});
class Crates extends Field {
  update(dt, x, z) { // рисуем только то, что рядом
    if (dist2(x, z, this.lx, this.lz) > 2) { this.lx = x; this.lz = z; const n = {}; for (const k in this.im) n[k] = 0; for (const o of this.list) { o.slot = -1; if (!o.alive || dist2(o.x, o.z, x, z) > 21) continue; o.slot = n[o.kind]++; this.im[o.kind].setMatrixAt(o.slot, this.matrix(o)); } for (const k in this.im) { this.im[k].count = n[k]; this.im[k].visible = n[k] > 0; this.im[k].instanceMatrix.needsUpdate = true; } }
    if (this.shaking.length) this.shaking = this.shaking.filter(n => { n.sh = Math.max(0, n.sh - dt); if (n.grow < 1) n.grow = Math.min(1, n.grow + dt); if (n.slot >= 0 && n.alive) { this.im[n.kind].setMatrixAt(n.slot, this.matrix(n)); this.im[n.kind].instanceMatrix.needsUpdate = true; } return n.sh > 0 || n.grow < 1; });
  }
  matrix(n) { return super.matrix(Object.assign(Object.create(n), { y: n.y + .05 })); }
  kill(n, clock) {
    super.kill(n, clock); const K = KIND[n.kind], y = n.y + .5; burst(n.x, y, n.z, K.fx, 16, 4.4, .15); burst(n.x, y, n.z, '#5a4636', 6, 3, .1); vfx.smoke(n.x, n.y, n.z, { n: 3, s: .5, color: '#8a7c6c', l: .6 }); buzz(12);
    if (n.kind === 'c_crack') { Zc.crackCol.off = true; sfx.fall(); quake(.6); this.gone[n.id] = 1e9; vfx.smoke(n.x, n.y + .6, n.z, { n: 9, s: 1.1, color: '#8a8490', v: 2 }); G.ui.toast('За стеной тайник'); return; } if (K.n === 'Урна') sfx.bones(); else sfx.chop();
    const q = Math.random(); if (q < .16) drop('bone', 1, n.x, n.z); else if (q < .24) drop('bandage', 1, n.x, n.z); else if (q < .28) drop('mpotion', 1, n.x, n.z); else if (q < .3) drop('potion', 1, n.x, n.z);
  }
  smash(n) { drop('coin', 1 + (Math.random() < .4), n.x, n.z, .8); this.kill(n, G.clock); }
  regrow(clock) { if (roomDist(ROOMS.A, G.player.x, G.player.z) > 0) return; super.regrow(clock, G.player.x, G.player.z); } // снова полны, только когда герой у выхода
}
const JUNK = { // комната: вид, x, z, размер
  A: 'urn -3.5 39.9 1 urn -2.8 40.3 .8 cask 3.4 48.2 1', B: 'urn -9.1 37 1 urn -8.4 37.3 .85 urn 9.1 37 1 crate 8.9 33 1 crate 9.1 28.6 1 urn -9.1 33 1 cask 4.9 24.6 1 cask -5.2 24.6 1', D: 'urn -6.4 .4 1 urn 6.4 .6 1 cask -6.3 6 1 crate 6.2 5.4 1', c: 'crate -15.8 1.9 1 cask -8 3.6 1', b: 'cask 9 1.9 1 crate 13.8 3.7 1', E: 'crateb -36.7 -2.6 .9 crate -19 -3.1 1 urn -30 9 1 cask -27.6 9.1 1 urn -36.9 4.2 1 crate -18.9 5.6 1',
  I: 'urn -33.8 -9 1 urn -33.2 -8.4 .85 urn -22.6 -8.6 1 urn -34.2 -16.6 1 urn -21.8 -16.4 1', S: 'urn -30.1 13 1 urn -34.4 12.4 1 crate -29.9 12.2 .8', F: 'cask 18.2 8.9 1 cask 18.9 9.2 .9 crateb 16.3 .2 1 crate 16.4 -1 1 crate 34.3 9 1 cask 25.8 9.2 1 crateb 23.8 9 1 crate 33.9 -.2 1', G: 'urn 29.9 13.6 1 urn 30.7 14.2 .85 urn 31.4 13.4 1 cask 28.6 23.1 1', h: 'cask 28.9 -5 1', g: 'urn 27.1 11.6 1', H: 'crate 25.2 -8 1 crateb 23.8 -8.1 1 cask 40 -17 1 urn 32.9 -20.4 1 crate 18.9 -16 1 cask 39.9 -10.8 1', j: 'urn 32.7 -22.4 1', J: 'urn 24.6 -27.4 1 urn 40 -27.4 1 urn 35.6 -40 1 urn 30 -27.3 1 crate 39.9 -40 1', K: 'urn -3.6 -8.3 1 urn 3.6 -8.4 1 cask -3.7 -19.8 1 cask 3.7 -13.2 1', M: '',
};

// ---------- сундук-мимик: свои крышка и туловище
const mimicG = {}; function mimicMake(m) {
  mimicG.b ??= prop(D('chest-mimic'), 'chest_mimic_lid'); mimicG.l ??= part(D('chest-mimic'), 'chest_mimic_lid', [.5, 0, 0]); const g = new THREE.Group(), b = new THREE.Group(), M = MIM ??= stoneMat({ fade: false }), A = new THREE.Mesh(mimicG.b, M), L = new THREE.Mesh(mimicG.l.geo, M), e = new THREE.Mesh(eyeG ??= new THREE.SphereGeometry(.07, 8, 6), eyeM ??= new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc23a').multiplyScalar(2.6), fog: false })), e2 = e.clone(), tg = new THREE.Mesh(tonG ??= P(new THREE.CapsuleGeometry(.13, .7, 4, 8), '#8a1a2e', [0, 0, .38], [H, 0, 0], [1.5, 1, .5], { top: '#e0506a' }), M);
  L.position.copy(mimicG.l.pos); e.position.set(-.24, .5, .82); e2.position.set(.24, .5, .82); L.add(e, e2); tg.position.set(0, .42, .1); for (const o of [A, L, tg]) o.castShadow = o.receiveShadow = true; b.add(A, L, tg); g.add(b); return { g, b, m: M, L, tg, e: [e, e2] };
}
let MIM, eyeG, eyeM, tonG;
defMob('mimic', {
  n: 'Мимик', make: mimicMake, hp: 250, dmg: 19, spd: 4.6, r: .7, h: 1.1, k: 1.12, see: 15, range: 2.4, wind: .55, cd: 1.15, lunge: 12, heavy: true, xp: 70, fx: '#a8713f', em: ['#000', 0], loot: [['coin', 14, 20], ['crystal', 1, 2]],
  init(m) { m.grow = 1; if (m.st === 'sleep') { m.hid = true; m.D = Object.create(m.D, { dmg: { value: 0, writable: true } }); } }, onWake(m) { bite(m); }, die(m) { Zc.boxKey(m.x, m.z); burst(m.x, m.y + .6, m.z, '#ffd24a', 24, 5, .12); },
  anim(m, dt, time, w, h) { const { b, L, tg, e } = m.M, aw = m.st !== 'sleep', hop = m.v ? Math.abs(Math.sin(m.ph * 1.1)) : 0, gape = !aw ? 0 : w > 0 ? .5 + w * .85 : h > 0 ? 1.35 * (1 - h) : .28 + Math.sin(time * 9) * .1 + hop * .5; m.lid = damp(m.lid || 0, gape, 22, dt); L.rotation.x = -m.lid; b.position.y = hop * .5 + h * .55; b.rotation.x = -w * .35 + h * .5; b.rotation.z = m.v ? Math.sin(m.ph * 1.1) * .16 : 0; const s = 1 - hop * .1; b.scale.set(1 / s, s, 1 / s); tg.visible = aw; tg.scale.z = .5 + m.lid; tg.rotation.x = Math.sin(time * 7) * .12 - m.lid * .15; for (const q of e) q.visible = aw; },
});
const bite = m => { if (!m.hid) return; m.hid = false; m.D.dmg = 19; m.st = 'chase'; m.aggro = 30; m.cd = .5; sfx.mimic(); quake(.6); buzz(80); burst(m.x, m.y + .7, m.z, '#a8713f', 18, 5, .13); vfx.wave(m.x, m.z, 3, '#ffb84a', .4); G.ui.toast('Это мимик!'); };

// ---------- позы спящих: [клип, как просыпается, ускорение, высота]
const POSE = { floor: ['Skeletons_Inactive_Floor_Pose', 'Skeletons_Awaken_Floor', 1.7, 0], stand: ['Skeletons_Inactive_Standing_Pose', 'Skeletons_Awaken_Standing', 1.1, 0], sit: ['Sit_Chair_Idle', 'Skeletons_Taunt', 1.4, 0], bed: ['Lie_Idle', 'Lie_StandUp', 1.7, .42], cast: ['Ranged_Magic_Spellcasting_Long', 'Skeletons_Taunt', 1.4, 0], gol: ['Melee_2H_Slam', 'Melee_2H_Slam', 1, 0] };
function asleep(k, x, z, rot, pose, sleep, o = {}) {
  const m = spawnMob(k, x, z, { rot, sleep, stay: true, ...o }), q = POSE[pose]; if (!m) return null; m.alt = q[3]; m.pose = pose; if (pose === 'gol') m.R.shot(q[0], { from: 1.02, to: 1.04, hold: true, fade: 0 }); else if (pose === 'floor' || pose === 'stand') m.R.shot(q[0], { hold: true, fade: 0 }); else { m.R.loop(q[0], { fade: 0, speed: rand(.85, 1.1) }); m.R.L[0].a.time = rand(2); }
  m.D = Object.create(m.D, { onWake: { value: arise } }); return m;
}
function arise(m) { if (m.woke || m.hp <= 0) return; m.woke = true; const q = POSE[m.pose]; m.st = 'rise'; m.t = 0; m.aggro = 16; m.riseT = m.pose === 'gol' ? m.R.shot(q[1], { from: 1.02, speed: 1, fade: 0 }) : m.R.shot(q[1], { fade: m.pose === 'floor' || m.pose === 'stand' ? 0 : .15, speed: q[2] }); if (m.pose === 'floor' || m.pose === 'stand') { sfx.bones(); spark(m.x, m.y + .6, m.z, '#8ff4ff', { n: 8, v: .8, up: 1.4, s: .2 }); } }
// Отряд: near(p) решает, когда расставить; go(p): когда поднять засаду; back(): всё зачищено
class Squad {
  constructor(o) { Object.assign(this, o); this.reset(); }
  reset() { this.m = []; this.g = null; this.st = 0; this.t = 0; this.w = 0; this.up = false; }
  add(...a) { for (const m of a) if (m) this.m.push(m); }
  rise(k, x, z, o) { const m = spawnMob(k, x, z, { rise: true, stay: true, ...o }); if (m) { m.rot = Math.atan2(G.player.x - x, G.player.z - z); sfx.bones(); this.add(m); } }
  get alive() { let n = 0; for (const m of this.m) if (m.hp > 0) n++; return n; }
  update(dt, p) {
    if (this.st === 2) return; if (!this.st) { if (!this.near(p)) return; this.st = 1; this.set?.(this); if (this.waves) this.w = 0; return; } this.t += dt;
    if (this.waves && this.w < this.waves.length && (this.w === 0 ? !this.go || this.go(p) : this.alive === 0 || this.t > (this.gap || 16))) { this.t = 0; this.q = this.waves[this.w++].map((a, i) => ({ t: i * .3, a })); }
    if (this.q) { this.q = this.q.filter(e => { if ((e.t -= dt) > 0) return true; this.rise(...e.a); return false; }); if (!this.q.length) this.q = null; }
    if (!this.up && this.m.some(m => m.st !== 'sleep' && m.hp > 0 && (m.woke || m.aggro > 0))) { this.up = true; this.m.forEach((m, i) => { m.wk = rand(.15, .5) + i * .12; }); } if (this.up) for (const m of this.m) if (m.st === 'sleep' && !m.hid && (m.wk = (m.wk ?? .3) - dt) < 0) arise(m); for (const m of this.m) if (m.alt > 0 && !m.D.alt && m.st !== 'sleep' && m.hp > 0) m.alt = Math.max(0, m.alt - dt * .6);
    if (!this.q && !this.alive && (!this.waves || this.w >= this.waves.length) && (this.m.length || this.waves)) { this.st = 2; this.back?.(); }
  }
}
const inR = (id, k = 0) => p => { const r = ROOMS[id]; return Math.abs(p.x - r.x) < r.hx - k && Math.abs(p.z - r.z) < r.hz - k; }, by = (id, d) => p => roomDist(ROOMS[id], p.x, p.z) < d;
const SQ = {
  B: new Squad({ near: by('B', 3), go: p => p.z < 35.4 && inR('B')(p), waves: [[['minion', -4.8, 32.6], ['minion', 5, 31.6], ['minion', -.4, 27.6]], [['skelrogue', 5.4, 34], ['minion', -5.4, 29.4]]], gap: 14 }),
  C: new Squad({ near: p => p.z < 25.5 && by('C', 2)(p), set(q) { q.add(spawnMob('bat', -2, 12.4, { stay: true }), spawnMob('bat', 2.2, 11.2, { stay: true })); } }),
  D: new Squad({ near: by('D', 5), set(q) { q.add(asleep('skelwar', 0, -2.5, 0, 'stand', 6.5), asleep('skelrogue', -5.3, 1.2, H, 'stand', 4.5), asleep('skelrogue', 5.3, 1.4, -H, 'stand', 4.5), spawnMob('bat', -2.4, -.6, { stay: true }), spawnMob('bat', 2.6, -.4, { stay: true })); } }),
  E: new Squad({ near: by('E', 5), set(q) { q.add(asleep('skelmage', -30.4, 2.8, H, 'cast', 6), asleep('skelmage', -25.8, 1.4, -1.1, 'cast', 6), asleep('minion', -31.4, 5.9, 2.2, 'floor', 3), asleep('minion', -25.4, -1, .4, 'floor', 3), asleep('minion', -28.2, 6.6, 3, 'floor', 3), asleep('skelrogue', -35, -.6, 1.2, 'stand', 4)); } }),
  F: new Squad({ near: by('F', 5), set(q) { q.add(asleep('skelwar', 19.7, 2.66, 0, 'sit', 5.5), asleep('skelwar', 23.9, 5.14, PI, 'sit', 5.5), asleep('minion', 21.8, 2.66, 0, 'sit', 5.5), asleep('minion', 19.7, -2.7, PI, 'bed', 4), asleep('minion', 31.4, -2.7, 0, 'bed', 4), asleep('skelwar', 31.6, 1.2, H + .4, 'sit', 5, { elite: 'fury' })); } }),
  G: new Squad({ near: by('G', 5), set(q) { q.add(spawnMob('mimic', 27.6, 22.6, { rot: PI, sleep: .9, stay: true, elite: false })); } }),
  H: new Squad({ near: by('H', 4), go: p => inR('H', 3.4)(p), set(q) { q.add(spawnMob('bat', 22, -17, { stay: true }), spawnMob('bat', 27, -12, { stay: true }), spawnMob('bat', 35, -18, { stay: true }), spawnMob('bat', 37, -11, { stay: true }), asleep('skelrogue', 25.6, -15.6, .3, 'stand', 5), asleep('skelrogue', 35.7, -14.4, -2.4, 'stand', 5, { elite: 'frost' })); }, waves: [[['minion', 28.6, -12.2], ['minion', 31.6, -16]]] }),
  I: new Squad({ near: () => S.flags.light && Zc.dawn > 0, go: () => Zc.dawn > 2.2, waves: [[['minion', -31.8, -15.4], ['minion', -24.2, -15.2], ['minion', -31.4, -10.4], ['minion', -24.6, -10.2]], [['skelwar', -28, -9.4]]], gap: 9 }),
  J: new Squad({ near: by('J', 9), set(q) { if (S.flags.cryptKey) { q.add(asleep('skelwar', 32.2, -36.4, 0, 'stand', 7, { elite: 'stone' })); return; } const g = q.g = asleep('bonegolem', 32.2, -35.6, 0, 'gol', .01, { hp: 1.35, elite: false }); g.D = Object.create(g.D, { die: { value: m => Zc.keyDrop(m.x, m.z) } }); q.add(g); }, back() { Zc.barsJ.set(false); } }),
  K: new Squad({ near: by('K', 4), set(q) { q.add(asleep('skelwar', -3.1, -19.3, H, 'stand', 6, { elite: 'flame' }), asleep('skelwar', 3.1, -18.6, -H, 'stand', 6, { elite: 'leech' }), asleep('skelmage', 1.6, -24.4, 0, 'stand', 11)); } }),
};
// Надписи, которые можно прочитать: x, z, заголовок, строки
const LORE = [[-9, 25, 'Плита предков', ['Здесь спят смотрители маяка. Двести лет они носили огонь на башню.', 'Последний король велел погасить маяк. Смотрители отказались, и он похоронил их живыми.']], [-31.2, 7.2, 'Дневник чародея', ['День девятый. Король носит посох из костей смотрителей. Пока они стоят рядом, его не берёт ни сталь, ни огонь.', 'Разбей слуг, и щит погаснет. Я бы проверил сам, но дверь заперта снаружи.']], [-30.4, 11.5, 'Записка в костлявой руке', ['Я нашёл его клад и не смог унести. Нежить боится Света: алтарь за библиотекой ещё тёплый.']], [-1.6, 22.2, 'Царапины на полу', ['Три ряда. Сначала дрожат кончики, потом бьют. Не беги. Считай.']]];

defZone({
  id: 'crypt', name: 'Склеп', sub: 'Здесь давно никто не молится', outdoor: false, sky: 'crypt', far: 40, cam: { pitch: .84, dist: 11 }, spawns: { start: [0, 46.4, PI] }, look: { bloom: .6, thr: .95, vig: .3, rays: 0 },
  dust: p => roomAt(p.x, p.z) === 'H' ? '#5aa8d0' : '#8a83a0',
  places: { get crypt() { return S.flags.necro ? [0, -40] : S.flags.cryptKey || S.flags.cryptGate ? [0, S.flags.cryptGate ? -36 : -3.4] : [32.2, -34]; }, exit: [0, 47.6] },
  marks() { const L = []; if (!S.flags.light) L.push({ x: -28, z: -18, c: '#fff0b0', r: 6 }); if (!S.flags.cryptKey) L.push({ x: 32.2, z: -35, c: '#7dff8a', r: 6 }); if (!S.flags.necro) L.push({ x: 0, z: -40, c: '#ff4a5a', r: 7 }); return L; },
  heightAt,
  async build(progress) {
    Zc = this; const tick = async v => { progress(v); await wait(); }; await Promise.all([need('dungeon', 'grave'), needRig('minion', 'skelwar', 'skelmage', 'skelrogue', 'bonegolem', 'bat', 'necromancer')]); await tick(.35); const g = this.group, cols = this.colliders;
    X.uN.value = noiseTex(); const m = stoneMat(), md = decalMat(), kit = new Kit(); bind(g); await shell(kit, () => tick(.45)); wallColliders(cols); dress(kit); for (const c of kit.cols) cols.add(c); const cells = []; for (let k = 22; k < 25; k++) for (let i = 16; i < 19; i++) { cells.push({ x: cx(i), z: cx(k), f: 0, o: ((k - 22) / 3 + (i - 16) * .11) % 1 }); kit.put(GEO.spikeFloor(), cx(i), 0, cx(k), 0, 1, { tint: '#c0b0b0' }); }
    this.saws = [[-9.6, 1.15, 0], [-13.4, 1.35, 2], [-17, 1.5, 4]].map(([z, sp, ph]) => { kit.on(P(new THREE.BoxGeometry(7.4, .05, .3), '#08060a', [0, 0, 0]), 0, z, 0, 1, { y: .055, soft: false }); for (const s of [-1, 1]) kit.on(P(geo.box(7.5, .09, .13, .03), '#4a4350', [0, 0, 0], undefined, undefined, { top: '#8a7f90' }), 0, z + s * .21, 0, 1, { y: .05, soft: false }); return [z, sp, ph]; }); await tick(.55);
    // бьющиеся ящики и урны
    const F = this.field = new Crates(this); for (const L of Object.values(JUNK)) { const a = L.split(' '); for (let i = 0; i + 3 < a.length; i += 4) F.add('c_' + a[i], +a[i + 1], +a[i + 2], +a[i + 3], (i * 1.7) % 6); } const cw = wallOf(5, 20, 's'); this.crack = F.add('c_crack', cw.x, cw.z, 1, cw.a); this.crackCol = cw.col; F.build(); for (const n of F.list) if (n.kind !== 'c_crack') kit.soft.push({ x: n.x, z: n.z, r: KIND[n.kind].r * n.s });
    for (const [x, z, w] of [[8.4, 25, .7], [-36.3, 8.5, .7], [-32.2, 14.4, .7], [34, 6.3, .7], [19.7, 18.2, .9], [38.4, -19.3, .7], [32.2, -39.4, .9]]) kit.soft.push({ x, z, r: w }); this.parts = kit.build(g, m, md); g.add(flames(kit.fl)); this.lamps.push(...kit.lamps); this.tris = kit.tris; await tick(.68); X.uLM.value = await bakeLight(kit.lm, kit.solid, kit.soft, v => tick(.68 + v * .25)); await tick(.94);
    // подвижное
    this.doors = walls.filter(w => w.t === 'door').map(w => new Door(this, w)); this.gate = new Gate(this, wallOf(17, 16, 'n')); this.barsJ = new Bars(this, wallOf(29, 8, 'n')); this.barsM = new Bars(this, wallOf(17, 8, 'n')); this.spikes = new Spikes(cells); this.saws = this.saws.map(([z, sp, ph]) => new Saw(0, z, 2.75, sp, ph));
    this.book = thing(prop('spellbook-open'), -28, 1.7, 2.8); this.book.scale.setScalar(1.7); this.orb = new THREE.Group(); this.orb.position.set(-28, 2.05, -18.7); const om = this.orbM = new THREE.MeshBasicMaterial({ color: '#ffe9a0', fog: false }); this.orbC = new THREE.Mesh(new THREE.OctahedronGeometry(.24, 0), om); this.orbR = [0, 1].map(i => new THREE.Mesh(new THREE.TorusGeometry(.42 + i * .13, .018, 6, 30), om)); this.orb.add(this.orbC, ...this.orbR); g.add(this.orb);
    this.fog = [[ROOMS.B, .55, '#6a7090', .3], [ROOMS.C, .4, '#8a3a34', .34], [ROOMS.H, .1, '#4a90b8', .3], [ROOMS.J, .5, '#4a9a58', .42], [ROOMS.M, -2.3, '#7a5a9a', .34]].map(([r, y, c, k]) => { const o = mist(r, y, c, k); o.r = r; g.add(o); return o; }); this.pool = { uHero: { value: new THREE.Vector4() } }; const wt = water(ROOMS.H, -.3, this.pool); wt.r = ROOMS.H; g.add(wt); this.fog.push(wt);
    for (const [r, ...a] of [[ROOMS.A, 0, 2.8, 47, 1.9, 1, 5.5, '#bcd4ff', .5, [.5, .8]], [ROOMS.I, -28, 0, -17.4, 2.1, .8, 5.4, '#ffd88a', .3, [0, -2.2]], [ROOMS.S, -31.4, 0, 12.8, 1.2, .5, 4.6, '#ffd88a', .22, [.4, 0]]]) { const o = beam(...a); o.r = r; g.add(o); this.fog.push(o); }
    this.motes = motes(); g.add(this.motes); this.sig = [sigil('rune', 2.4, 39.7, 1.05, '#58c8ff'), sigil('rune', -3.4, -1.4, 1.05, '#58c8ff')]; this.portal = sigil('sun', 0, -36.4, 1.7, '#bfe4ff', .9);
    // сундуки
    const boxM = stoneMat({ color: '#b8b0a8' }), chest = (id, x, z, a, kind, loot, o = {}) => { const c = addChest(this, { id: 'crypt:' + id, x, z, a, kind, loot, ...o }); if (o.up) c.g.position.y += o.up; c.g.traverse(q => { if (q.isMesh) { q.material = boxM; q.castShadow = false; } }); return c; };
    chest('hall', 8.4, 25, -.35, 'chest', { coin: 10, bandage: 2, arrow: 8 }); chest('lib', -36.3, 8.5, H + .5, 'chest', { mpotion: 2, essence: 4, coin: 8 }); chest('secret', -32.2, 14.4, PI, 'chest-gold', { coin: 20, crystal: 3, potion: 1 }); chest('bar', 34, 6.3, -H, 'chest', { ingot: 4, coin: 10, bandage: 2 }); chest('gold', 19.7, 18.2, H, 'chest-large-gold', { coin: 45, crystal: 4, ingot: 4, potion: 1 }, { lock: 'cryptBox', need: 'Нужен ключ. Кто-то в этой комнате его проглотил' }); chest('pool', 38.4, -19.3, -.3, 'chest', { crystal: 3, mpotion: 1, coin: 12 }, { up: .36 }); chest('golem', 32.2, -39.4, 0, 'chest-large', { ingot: 5, coin: 18, potion: 1, bone: 6 });
    this.prize = chest('king', 0, -39.7, 0, 'chest-large-gold', { coin: 40, crystal: 5, essence: 8, ingot: 6, potion: 2 }); this.prizeCol = cols.all[cols.all.length - 1]; this.chests.splice(this.chests.indexOf(this.prize), 1);
    const w = mimicMake().g; w.visible = false; g.add(w); // шейдеры мимика тоже готовятся под заставкой
    this.boss = new King(this); this.map = { size: HALF * 2, canvas: drawPlan() }; this.last = [0, 46.4]; progress(1);
  },
  enter(at) {
    S.flags.crypt = 1; for (const k in SQ) SQ[k].reset(); for (const d of this.doors) d.reset(); this.gate.set(!!S.flags.cryptGate, true); this.barsJ.set(false, true); this.barsM.set(false, true); this.key?.drop(); this.box?.drop(); this.key = this.box = null; this.dawn = S.flags.light ? 9 : 0; if (S.flags.light) { SQ.I.st = 2; } this.crackCol.off = !this.crack.alive; this.victory(!!S.flags.necro, true); this.room = roomAt(G.player.x, G.player.z) || 'A'; this.mood(1); aimCut(G.player.y); this.boss?.reset();
  },
  leave() { this.boss?.reset(); },
  // ---------- события
  keyDrop(x, z) { if (S.flags.cryptKey) return; this.key = new Pickup(prop('key-gold'), x, clamp(z, -39, -28), '#ffd870', () => { this.key = null; S.flags.cryptKey = 1; sfx.key(); G.save(); buzz(60); flash(x, 1.5, z, '#ffd870', 60, 12, .6); vfx.wave(x, z, 4, '#ffd870', .6); G.ui.title('Костяной ключ', 'Он открывает решётку в зале с синим огнём'); }, 1.5); },
  boxKey(x, z) { if (S.flags.cryptBox) return; this.box = new Pickup(prop('key'), x, z, '#ffe0a0', () => { this.box = null; S.flags.cryptBox = 1; sfx.key(); G.save(); G.ui.toast('Маленький ключ от золотого сундука'); }, 1.2); },
  altar() { const x = -28, z = -18.7; S.flags.light = 1; S.spells.light = 1; S.spell = 'light'; this.dawn = .01; G.player.rot = PI; G.player.rig.shot('Ranged_Magic_Raise', { speed: 1.2 }); sfx.altar(); sfx.holy(); buzz(120); quake(.5); look.flash = .5; flash(x, 3, z + 1.6, '#fff0b0', 200, 26, 1.4); vfx.wave(x, z + 1.8, 7, '#ffe9a0', .9); spark(x, 1.9, z, '#fff0b0', { n: 90, v: 4, up: 4, s: .45, l: 1.6 }); G.player.heal(60); G.save(); G.ui.refresh(); G.ui.title('Свет', 'Новая стихия посоха'); setTimeout(() => { if (G.player.dead) return; G.ui.toast(S.gear.staff ? 'Нежить боится Света: урон по ней вдвое больше' : 'Свет слушается посоха. Сделай его у верстака'); }, 3200); },
  unlock() { S.flags.cryptGate = 1; this.gate.unlock(); G.player.rot = PI; G.player.rig.shot('Interact', { speed: 1.4 }); G.save(); G.cine({ x: 0, z: -4.4, y: 1.4, dist: 7, pitch: .32, yaw: 0, t: 1.6 }); },
  warp(q) { const [x, z, a] = q; sfx.teleport(); spark(G.player.x, G.player.y + .8, G.player.z, '#58c8ff', { n: 30, v: 1.5, up: 3, s: .35, l: .8 }); G.fade(() => { G.player.place(x, z, a); G.cam.yaw = a + PI; G.snapCam(); aimCut(G.player.y); }); },
  victory(on, now) { this.won = on; this.portal.visible = on; this.prize.g.visible = on; this.prizeCol.off = !on; const i = this.chests.indexOf(this.prize); if (on && i < 0) this.chests.push(this.prize); if (!on && i >= 0) this.chests.splice(i, 1); if (on && !now) { this.barsM.set(false); spark(0, -2, -39.7, '#ffe9a0', { n: 40, v: 2, up: 3, s: .4, l: 1.2 }); } },
  interact(p) {
    const d = (x, z, r) => dist2(p.x, p.z, x, z) < r, F = S.flags; if (d(0, 47.6, 2.1)) return { t: 'Подняться наверх', f: () => G.travel('isle', 'crypt') }; if (!F.light && d(-28, -17.4, 2.2)) return { t: 'Коснуться алтаря', f: () => this.altar() }; if (F.light && d(-28, -17.4, 2) && this.dawn > 6 && (S.hp < maxHp() - 5 || S.gear.staff && S.mp < maxMp() - 20) && !(this.prayT > G.clock - 60)) return { t: 'Помолиться', f: () => { this.prayT = G.clock; G.player.heal(999); S.mp = maxMp(); sfx.holy(); flash(-28, 2.5, -17, '#fff0b0', 80, 16, .8); spark(p.x, p.y + .6, p.z, '#ffe9a0', { n: 34, v: 1, up: 2.6, s: .3, l: 1 }); G.ui.refresh(); } };
    if (!F.cryptGate && d(0, -4.2, 2.6) && p.z > -4.2) return { t: F.cryptKey ? 'Открыть решётку' : 'Осмотреть решётку', f: () => { if (F.cryptKey) this.unlock(); else { sfx.no(); G.ui.toast('Заперто. Костяной ключ у громилы в дальней могиле'); } } }; if (F.cryptGate) { if (d(2.4, 39.7, 1.2)) return { t: 'К решётке короля', f: () => this.warp([-2.2, 0, PI]) }; if (d(-3.4, -1.4, 1.3)) return { t: 'К выходу', f: () => this.warp([0, 39.8, 0]) }; }
    if (this.won && d(0, -36.4, 1.3)) return { t: 'Вернуться на остров', f: () => G.travel('isle', 'crypt') }; const m = SQ.G.m[0]; if (m?.hid && m.st === 'sleep' && d(m.x, m.z, 2.2)) return { t: 'Открыть сундук', f: () => bite(m) }; for (const [x, z, n, L] of LORE) if (d(x, z, 1.5)) return { t: 'Прочитать', f: () => { sfx.ui(); G.ui.dialog(n, L); } };
  },
  mood(k) { const M = MOOD[this.room] || MOOD.B; for (const r of SKY.crypt) { r[2].lerp(M.c[0], k); r[8].copy(r[2]); r[5].lerp(M.c[1], k); r[6].lerp(M.c[2], k); r[7] += (M.p - r[7]) * k; } look.tint.lerp(M.c[3], k); this.motes.u.uK.value.copy(M.c[1]).lerp(M.c[2], .3); },
  update(dt, time) {
    const p = G.player, q = roomAt(p.x, p.z); if (q) { this.last[0] = p.x; this.last[1] = p.z; this.room = q === 'M' && this.boss.on && this.boss.f > 1 ? 'M' + this.boss.f : MOOD[q] ? q : this.room; } else { p.x = this.last[0]; p.z = this.last[1]; } this.mood(1 - Math.exp(-dt * 2.2)); aimCut(damp(X.uCutP.value.y, p.y, 8, dt)); this.motes.u.uH.value = U.uRes.value.y; if (S.pet) this.leash(dt, p);
    for (const d of this.doors) d.update(dt, p); this.gate.update(dt); this.barsJ.update(dt); this.barsM.update(dt); this.spikes.update(dt, time, p); for (const s of this.saws) s.update(dt, time, p); this.key?.update(dt, time, p); this.box?.update(dt, time, p); for (const o of this.fog) o.visible = roomDist(o.r, p.x, p.z) < 13; for (const k in SQ) SQ[k].update(dt, p);
    if (p.rolling) this.field.near(p.x, p.z, 2, n => { if (n.kind !== 'c_crack' && dist2(n.x, n.z, p.x, p.z) < KIND[n.kind].r + .75) this.field.smash(n); }); this.cull(p);
    // громила: дверь захлопывается, когда герой вошёл
    const J = SQ.J; if (!J.st) J.go1 = J.half = 0; if (J.g?.hp > 0 && !J.go1 && inR('J', 1.6)(p)) { J.go1 = 1; this.barsJ.set(true); sfx.roar(); G.ui.title('Костяной громила', 'Хранитель ключа'); if (J.g.st === 'sleep') { G.cine({ x: J.g.x, z: J.g.z, y: 1.4, dist: 8.5, pitch: .3, yaw: G.cam.yaw, t: 2 }); arise(J.g); } } if (J.g?.hp > 0 && J.g.hp < J.g.max * .5 && !J.half) { J.half = 1; sfx.roar(); J.rise('minion', 28, -31); J.rise('minion', 36.4, -31); }
    const mm = SQ.G.m[0]; if (mm?.hid && mm.st !== 'sleep') bite(mm);
    // алтарь и книга
    this.orb.visible = !S.flags.light || this.dawn < .35; if (this.dawn && this.dawn < 9) this.dawn += dt; if (roomDist(ROOMS.I, p.x, p.z) < 14) { const o = this.orb; o.position.y = 2.05 + Math.sin(time * 1.6) * .08 + smooth(0, .35, this.dawn) * 1.6; this.orbC.rotation.y += dt * 1.4; this.orbR[0].rotation.set(time * .9, time * .6, 0); this.orbR[1].rotation.set(-time * .7, 0, time * 1.1); this.orbM.color.set('#ffdf8a').multiplyScalar(2 + Math.sin(time * 3) * .3); if (!S.flags.light && Math.random() < dt * 12) spark(-28 + rand(-.5, .5), 1.4, -18.7 + rand(-.3, .4), '#ffe9a0', { v: .2, up: .9, s: .16, l: 1.2 }); }
    if (roomDist(ROOMS.E, p.x, p.z) < 12) { const b = this.book; b.position.y = 1.7 + Math.sin(time * 1.3) * .14; b.rotation.set(.35, time * .5, 0); if (Math.random() < dt * 16) { const a = rand(6.28); spark(-28 + Math.cos(a) * 1.6, .2, 2.8 + Math.sin(a) * 1.6, '#b07aff', { v: .1, up: 1.5, s: .18, l: 1.1 }); } }
    // вода: круги и брызги
    const h = this.pool.uHero.value, wet = q === 'H'; h.x = p.x; h.y = p.z; h.z = damp(h.z, wet ? .35 + p.v * .13 : 0, 6, dt); if (wet && p.v > 2 && Math.random() < dt * 22) spark(p.x + rand(-.3, .3), -.25, p.z + rand(-.3, .3), '#a8dcff', { v: 1.6, up: 2.4, s: .14, l: .4, g: 9 });
    const sg = S.flags.cryptGate; for (const o of this.sig) { o.visible = !!sg; o.rotation.y += dt * .5; } if (sg && Math.random() < dt * 8) { const o = this.sig[p.z > 20 ? 0 : 1]; if (dist2(o.position.x, o.position.z, p.x, p.z) < 14) spark(o.position.x + rand(-.8, .8), o.position.y + .1, o.position.z + rand(-.8, .8), '#58c8ff', { v: .05, up: 1.3, s: .14, l: 1 }); } if (this.won) { this.portal.rotation.y += dt * .7; if (q === 'M' && Math.random() < dt * 26) { const a = rand(6.28); spark(Math.cos(a) * 1.5, -2.7, -36.4 + Math.sin(a) * 1.5, '#cfeaff', { v: .05, up: 2.6, s: .2, l: 1.1 }); } }
    this.live(dt, p); this.boss?.update(dt, time);
  },
  // Волчонок: не бегает в толще скалы и не цепляется за косяки, его чуть сдвигает к середине проёма
  leash(dt, p) {
    if (!roomAt(pet.x, pet.z)) { pet.x = p.x; pet.z = p.z; } if (pet.stuck > .06) this.snag = .45; if (!((this.snag -= dt) > 0)) return; let w, b = 2.7; for (const o of walls) if ('arch gate door open'.includes(o.t)) { const d = dist2(o.x, o.z, pet.x, pet.z); if (d < b) { b = d; w = o; } }
    if (w) { const c = Math.cos(w.a), n = Math.sin(w.a), k = clamp((pet.z - w.z) * n - (pet.x - w.x) * c, -4 * dt, 4 * dt); pet.x += c * k; pet.z -= n * k; }
  },
  // Рисуем только участки и врагов в кадре
  cull(p) {
    const c = G.camera; FR.setFromProjectionMatrix(MX.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); RAY.forEach((v, i) => v.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, .5).unproject(c).sub(c.position).normalize()); for (const o of this.parts) o.visible = seen(o);
    for (const m of mobs) { SP.center.set(m.x, m.y + m.alt + 1, m.z); SP.radius = 1.6 + m.D.r; m.g.visible = m.D.boss || FR.intersectsSphere(SP); }
  },
  // искры факелов и чаш рядом с героем
  live(dt, p) { for (const l of this.lamps) if (Math.abs(l.x - p.x) < 9 && Math.abs(l.z - p.z) < 9 && l.fl > .05 && Math.random() < dt * 2.2) spark(l.x + rand(-.15, .15), l.y - .1, l.z + rand(-.15, .15), l.c, { v: .25, up: 1.5, s: .09, l: 1.1 }); },
});
export { Zc, SQ, arise };
