// Подвижные части склепа: двери, решётка с замком, падающие прутья, шипы, пилы, находки, круги перехода
import { THREE, G, clamp, damp, rand, dist2, smooth, geo, p, merge } from '../core.js';
import { Z } from '../zone.js';
import { prop, part } from '../assets.js';
import { spark, burst, quake, buzz } from '../fx.js';
import { vfx } from '../vfx.js';
import { sfx } from '../audio.js';
import { heightAt, TOP } from './crypt-map.js';
import { stoneMat, sticker, TILE, decalMat } from './crypt-mat.js';
import { GEO } from './crypt-rooms.js';

const PI = Math.PI; let M; export const liveMat = () => M ??= stoneMat();
// Отдельный предмет с камнем склепа. mode: 1 опускается перед камерой, 2 прячется
export function thing(g, x, y, z, a = 0, { mode = 0, cast = false, m = liveMat() } = {}) { if (mode) { g = g.clone(); g.attributes.sway = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(mode), 1); } const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; o.position.set(x, y, z); o.rotation.y = a; Z0.add(o); return o; }
let Z0; export const bind = g => { Z0 = g; };
const off = (w, lx, lz) => [w.x + lx * Math.cos(w.a) + lz * Math.sin(w.a), w.z - lx * Math.sin(w.a) + lz * Math.cos(w.a)];

// Дверь: сама распахивается, когда герой рядом, и остаётся открытой
export class Door {
  constructor(z, w) { const L = part('dungeon/wall-doorway', 'wall_doorway_door', [0, 0, .5]), [x, y] = off(w, L.pos.x, L.pos.z); this.w = w; this.o = thing(L.geo, x, w.y, y, w.a, { mode: 1 }); this.k = 0; this.c = z.colliders.add({ x: w.x, z: w.z, hx: .8, hz: .14, a: w.a, wall: true, h: TOP }); }
  reset() { this.open = false; this.k = 0; this.c.off = false; this.o.rotation.y = this.w.a; }
  update(dt, q) { const w = this.w; if (!this.open) { if (dist2(q.x, q.z, w.x, w.z) > 2.3) return; const lz = (q.x - w.x) * Math.sin(w.a) + (q.z - w.z) * Math.cos(w.a); this.s = lz > 0 ? 1 : -1; this.open = this.c.off = true; this.v = 0; sfx.door(); for (let i = 0; i < 5; i++) spark(w.x + rand(-.5, .5), w.y + rand(.2, 1.8), w.z + rand(-.5, .5), '#8a7a66', { v: .5, up: .2, s: .2, l: .9 }); } if (this.k < 1) { this.k = Math.min(1, this.k + dt * 2.4); const k = this.k; this.o.rotation.y = w.a + this.s * 1.85 * (1 - (1 - k) ** 3 * Math.cos(k * 5)); } }
}
// Решётка к боссу: две створки, замок светится
export class Gate {
  constructor(z, w) { this.w = w; this.L = [['arch_gate_left', 1, 1], ['arch_gate_right', 0, -1]].map(([n, h, s]) => { const q = part('grave/arch-gate', n, [h, 0, .5]), [x, y] = off(w, q.pos.x, q.pos.z); return { o: thing(q.geo, x, w.y, y, w.a, { mode: 1 }), s }; }); this.lock = thing(merge([p(geo.box(.42, .46, .16, .06), '#7a5a2a', [0, 0, 0], undefined, [1, 1, 1], { top: '#d8a848' }), p(geo.tor(.15, .04), '#5a5866', [0, .26, 0], undefined, [1, 1.2, 1], { top: '#a8a6b8' }), p(geo.cyl(.05, .05, .02, 8), '#ff3a2a', [0, .02, .085], [PI / 2, 0, 0], [1, 1, 1], { glow: 1 }), p(new THREE.BoxGeometry(.04, .14, .02), '#ff3a2a', [0, -.07, .085], undefined, undefined, { glow: 1 })]), ...((a) => [a[0], w.y + 1.15, a[1]])(off(w, 0, -.16)), w.a + PI); this.k = 0; }
  set(open, now) { this.open = open; this.w.col.off = open; this.lock.visible = !open; if (now) { this.k = open ? 1 : 0; this.pose(); } }
  pose() { const k = this.k, e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2; for (const { o, s } of this.L) o.rotation.y = this.w.a + s * e * 1.75; }
  unlock() { const w = this.w; sfx.key(); sfx.gate(); this.set(true); quake(.5); buzz(60); burst(w.x, w.y + 1.2, w.z, '#d8a848', 16, 4, .12); spark(w.x, w.y + 1.2, w.z, '#ffd870', { n: 30, v: 3, up: 2, s: .3, l: .9 }); }
  update(dt) { if (this.open && this.k < 1) { this.k = Math.min(1, this.k + dt * .75); this.pose(); if (Math.random() < dt * 20) spark(this.w.x + rand(-1, 1), this.w.y + .1, this.w.z, '#ffb35e', { v: .8, up: .8, s: .14, l: .4 }); } }
}
// Прутья, что вылетают из пола и запирают проход на время боя
let barG; const bars = () => barG ??= merge([...[-1.05, -.7, -.35, 0, .35, .7, 1.05].flatMap(x => [p(geo.cyl(.055, .065, 2.5, 6), '#3a3844', [x, 1.25, 0], undefined, [1, 1, 1], { top: '#6a6878' }), p(geo.cone(.1, .3, 6), '#8a8898', [x, 2.6, 0], undefined, [1, 1, 1], { top: '#d8d6e8' })]), ...[.55, 1.75].map(y => p(geo.box(2.4, .12, .12, .03), '#3a3844', [0, y, 0], undefined, [1, 1, 1], { top: '#6a6878' }))]);
export class Bars {
  constructor(z, w) { this.w = w; this.o = thing(bars(), w.x, w.y - 3, w.z, w.a); this.o.visible = false; this.k = 0; this.c = z.colliders.add({ x: w.x, z: w.z, hx: 1.4, hz: .2, a: w.a, wall: true, h: TOP, off: true }); }
  set(on, now) { if (this.on === on && !now) return; this.on = on; this.c.off = !on; if (now) { this.k = on ? 1 : 0; this.pose(); } else { on ? sfx.gate() : sfx.door(); if (on) { quake(.55); buzz(50); const { x, y, z } = { x: this.w.x, y: this.w.y, z: this.w.z }; vfx.smoke(x, y, z, { n: 6, s: .7, color: '#6d6474' }); burst(x, y + .2, z, '#8a8290', 14, 4, .13); } } }
  pose() { this.o.visible = this.k > .01; this.o.position.y = this.w.y - 2.9 * (1 - (this.on ? 1 - (1 - this.k) ** 3 : this.k)); }
  update(dt) { const t = this.on ? 1 : 0; if (this.k !== t) { this.k = clamp(this.k + (this.on ? dt * 4 : -dt * 1.6)); this.pose(); } }
}
// Шипы: волна по рядам. Сначала кончики и дрожь (0.65 с), потом удар
export class Spikes {
  constructor(cells) { this.L = cells; this.im = new THREE.InstancedMesh(GEO.spikes(), liveMat(), cells.length); this.im.castShadow = true; this.im.receiveShadow = true; this.im.frustumCulled = false; Z0.add(this.im); this.m = new THREE.Matrix4(); this.T = 3; }
  update(dt, time, q) {
    const near = Math.abs(q.x - this.L[4].x) < 14 && Math.abs(q.z - this.L[4].z) < 16; this.im.visible = near; if (!near) return; const T = this.T; let ch = false;
    this.L.forEach((c, i) => { const t = ((time + c.o * T) % T) / T, y = t < .5 ? -1.42 : t < .72 ? -1.1 + Math.sin(time * 60 + i) * .025 : t < .75 ? -1.1 + (t - .72) / .03 * 1.1 : t < .92 ? 0 : -1.42 * smooth(.92, 1, t), up = t > .73 && t < .93; if (c.y !== y) { c.y = y; this.im.setMatrixAt(i, this.m.makeTranslation(c.x, c.f + y, c.z)); ch = true; }
      if (t > .5 && !c.w && t < .72) { c.w = 1; if (dist2(c.x, c.z, q.x, q.z) < 9) for (let k = 0; k < 4; k++) spark(c.x + rand(-1, 1), c.f + .1, c.z + rand(-1, 1), '#ff5a3a', { v: .2, up: .9, s: .2, l: .5 }); } if (up && !c.h) { c.h = 1; if (dist2(c.x, c.z, q.x, q.z) < 10) { if (i % 3 === 0) sfx.spikes(); spark(c.x, c.f + .3, c.z, '#d8e4ff', { n: 5, v: 1.6, up: 1.6, s: .16, l: .3, spread: .9 }); } } if (t < .5) c.w = c.h = 0;
      if (up && Math.abs(q.x - c.x) < 1.32 && Math.abs(q.z - c.z) < 1.32 && q.y < c.f + 1) G.hurt(18, c.x, c.z + (q.z > c.z ? -.6 : .6)); }); if (ch) this.im.instanceMatrix.needsUpdate = true;
  }
}
// Пила бегает по прорези поперёк галереи
export class Saw {
  constructor(x, z, r, sp, ph) { const f = heightAt(x, z); Object.assign(this, { x0: x, z, r, sp, ph, f }); this.o = thing(GEO.saw(), x, f + .42, z, 0, { cast: true }); }
  update(dt, time, q) {
    const o = this.o; o.visible = Math.abs(q.z - this.z) < 18 && Math.abs(q.x) < 14; if (!o.visible) return; const a = time * this.sp + this.ph, x = this.x0 + Math.sin(a) * this.r, v = Math.cos(a) * this.r * this.sp; o.position.x = x; o.rotation.z -= dt * (7 + Math.abs(v) * 1.4) * Math.sign(v || 1); if (Math.random() < dt * 26) spark(x - Math.sign(v) * .9, this.f + .1, this.z, '#ffc06a', { v: 1.6, up: 2.2, s: .15, l: .35, g: 8 }); const near = dist2(q.x, q.z, x, this.z); if (near < 7 && (this.t = (this.t || 0) - dt) < 0) { this.t = .5; sfx.saw(); }
    if (Math.abs(q.z - this.z) < .55 && Math.abs(q.x - x) < 1.15) G.hurt(20, x, this.z + (q.z > this.z ? -.5 : .5));
  }
}
// Находка: крутится в луче, берётся касанием
export class Pickup {
  constructor(g, x, z, c, f, s = 1) { const y = heightAt(x, z); Object.assign(this, { x, z, y, f, c, t: 0 }); this.o = thing(g, x, y + 1, z, 0, { cast: true }); this.o.scale.setScalar(s); }
  update(dt, time, q) { if (this.done) return; this.t += dt; const o = this.o; o.position.y = this.y + 1.05 + Math.sin(time * 2.4) * .12; o.rotation.y += dt * 2; if (Math.random() < dt * 14) spark(this.x + rand(-.4, .4), this.y + rand(.2, 1.4), this.z + rand(-.4, .4), this.c, { v: .1, up: 1.2, s: .16, l: .9 }); if (this.t > .6 && dist2(q.x, q.z, this.x, this.z) < 1.3) { this.done = true; o.removeFromParent(); this.f(); } }
  drop() { this.done = true; this.o.removeFromParent(); }
}
// Светящийся рисунок на полу, который крутится: круги перехода, портал
export function sigil(tile, x, z, r, c, glow = .8) { const g = sticker(TILE[tile], new THREE.Matrix4(), { c, glow }), o = new THREE.Mesh(g, decalMat()); o.position.set(x, heightAt(x, z) + .07, z); o.scale.set(r * 2, 1, r * 2); o.renderOrder = 1; Z0.add(o); return o; }

// Скелет из нескольких кусков → одна сетка на материал: вдвое меньше вызовов. Склейка общая для всех врагов этого вида
const fused = {};
export function fuse(R) {
  const by = new Map(); for (const o of R.meshes) { if (!o.isSkinnedMesh || !o.visible) continue; const k = o.material === R.m ? 'тело' : 'глаза'; if (!by.has(k)) by.set(k, []); by.get(k).push(o); }
  for (const [k, L] of by) { if (k === 'глаза') for (const o of L) o.castShadow = false; if (L.length < 2) continue; const id = R.id + k + L.length, a = L[0]; const g = fused[id] ??= (() => { const names = Object.keys(a.geometry.attributes).filter(n => L.every(o => o.geometry.attributes[n])), out = new THREE.BufferGeometry(); let nv = 0, ni = 0; for (const o of L) { nv += o.geometry.attributes.position.count; ni += o.geometry.index.count; } for (const n of names) { const q = a.geometry.attributes[n], w = q.itemSize, arr = new q.array.constructor(nv * w); let h = 0; for (const o of L) { arr.set(o.geometry.attributes[n].array, h); h += o.geometry.attributes[n].array.length; } out.setAttribute(n, new THREE.BufferAttribute(arr, w, q.normalized)); } const I = new (nv > 65535 ? Uint32Array : Uint16Array)(ni); let v = 0, h = 0; for (const o of L) { const x = o.geometry.index.array; for (let i = 0; i < x.length; i++) I[h++] = x[i] + v; v += o.geometry.attributes.position.count; } out.setIndex(new THREE.BufferAttribute(I, 1)); return out; })();
    const o = new THREE.SkinnedMesh(g, a.material); o.castShadow = k === 'тело'; o.receiveShadow = true; o.frustumCulled = false; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); a.parent.add(o); o.bind(a.skeleton, new THREE.Matrix4()); for (const q of L) q.visible = false; }
}
