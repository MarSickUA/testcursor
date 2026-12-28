// Эффекты: осколки, искры, числа урона, предупреждения об ударе, лут, тряска
//   burst(x,y,z, цвет, сколько, сила, размер, {dir: курс, k: 0..1 насколько кучно})   осколки. Летят туда, куда отбросило врага; у земли поднимают пыль; зелёные в кроне падают листьями
//   spark(x,y,z, цвет, {n, v, up, s, l, g, spread})   искры и светлячки. Крупные рыжие по одной рисуются языками пламени, тёмные дымом
//   text(x,y,z, текст, классы)   классы: crit fire ice storm light dot heal food hurt dodge block (вид в fx.css)
//   ring(x,z, r, время, цвет, done, quiet)   круг      cone(x,z, угол, раствор, r, время, цвет, done)   сектор от точки      strip(x,z, угол, длина, ширина, время, цвет, done)   полоса от точки
//     красное = угроза, quiet = свой удар. done(x, z, r|длина, угол) зовётся в момент удара
//   drop(предмет, сколько, x, z, y)   лут: редкое светится, подбирается дугой
import { THREE, G, clamp, rand, damp, dist2, mat, angDiff } from './core.js';
import { Z, heightAt } from './zone.js';
import { itemMesh } from './models.js';
import { S, perk } from './data.js';
import { mobs } from './mobs.js';
import { sfx, hint } from './audio.js';
import { initSprites, SOFT, GLOW, put, live, lin, few, any, side, CELL, WARM } from './vfx-sprites.js';
import { initGround, updateGround, clearGround, mark, KIND } from './vfx-ground.js';

const NC = 200, C = []; let chunks, ci = 0, top = 0;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), col = new THREE.Color();
export let shakeAmt = 0; export const quake = v => { shakeAmt = Math.min(1.2, Math.max(shakeAmt, v)); };
export const buzz = ms => { try { if (G.started && G.opt?.buzz !== false) navigator.vibrate?.(ms); } catch { /* вибрации нет */ } };
const loot = [], falls = [];

export function initFx() {
  if (![...document.querySelectorAll('link')].some(l => l.href.includes('fx.css'))) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'fx.css'; document.head.append(l); }
  initSprites(); initGround(); const g = new THREE.IcosahedronGeometry(1, 0), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = .78 + .44 * Math.abs(Math.sin(x * 7.1 + y * 3.7 + z * 5.3)); a.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(a.count * 4).fill(1), 4));
  chunks = new THREE.InstancedMesh(g, mat({ rim: 1.6 }), NC); chunks.frustumCulled = false; for (let i = 0; i < NC; i++) { C.push({ l: 0 }); chunks.setMatrixAt(i, _m.makeScale(0, 0, 0)); chunks.setColorAt(i, col.set('#fff')); } chunks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); G.scene.add(chunks);
  pile('wood'); pile('crystal'); // по пустой стопке на каждый материал добычи: шейдеры соберутся при загрузке, а не на первом трофее
}
const DUST = { al: .5, lit: 1, dr: 2.6, g: -.25, fi: .06, fo: .35, er: .75, so: .5, rv: .5 }, LEAF = { lit: 1, dr: 1.6, g: 2.1, tb: .5, rv: 2.4, fo: .8, so: .4 }, dir0 = { a: 0, k: 0 };
// Куда отбросило врага, из которого летят осколки
function away(x, z) { for (const m of mobs) if (m.x === x && m.z === z) { hint(m); const l = Math.hypot(m.kx, m.kz); if (l > .8) { dir0.a = Math.atan2(m.kx, m.kz); dir0.k = Math.min(.8, .35 + l * .06); return dir0; } } return null; }
export function puff(x, y, z, color, { n = 3, s = .4, v = 1, up = .5, l = .7, al = .5, a, gy } = {}) { const c = lin(color), A = [c[0] * 1.7, c[1] * 1.7, c[2] * 1.7], B = [c[0] * .92, c[1] * .88, c[2] * .92], o = { ...DUST, al, gy: gy ?? heightAt(x, z), sg: s * .55 }; for (let i = few(n); i--;) { const q = a === undefined ? rand(6.28) : a + rand(-.7, .7), w = rand(.4, 1) * v; o.rot = rand(6.28); put(SOFT, side(any(CELL.smoke)), x + Math.sin(q) * s * .3, y, z + Math.cos(q) * s * .3, Math.sin(q) * w, up * rand(.5, 1.2), Math.cos(q) * w, l * rand(.75, 1.25), s * rand(.3, .5), s * rand(.8, 1.25), A, B, o); } }
export function burst(x, y, z, color, n = 8, pow = 3.5, size = .1, o) {
  const gy = heightAt(x, z), low = y - gy < .45, c = lin(color);
  if (size <= .07) { puff(x, y, z, color, { n: Math.max(1, n >> 1), s: .3, v: pow * .4, up: .5, l: .55, al: .42, gy }); return; } // шаги: только пыль
  if (y - gy > 1.7 && c[1] > c[0] * 1.2 && c[1] > c[2] * 1.3) { LEAF.gy = gy; for (let i = few(n + 3); i--;) { const a = rand(6.28), v = rand(.3, 1) * pow, k = rand(.75, 1.4), A = [c[0] * 1.5 * k, c[1] * 1.4 * k, c[2] * k], B = [c[0] * .6 * k, c[1] * .65 * k, c[2] * .5 * k]; LEAF.rot = rand(6.28); LEAF.rv = rand(-3, 3); put(SOFT, CELL.leaf, x + Math.sin(a) * .7, y + rand(-.5, .5), z + Math.cos(a) * .7, Math.sin(a) * v, rand(1.5), Math.cos(a) * v, rand(1.6, 2.8), rand(.13, .22), .15, A, B, LEAF); } return; }
  if (G.low) n = Math.ceil(n * .6); const w = o?.dir !== undefined ? { a: o.dir, k: o.k ?? .6 } : away(x, z);
  for (let i = 0; i < n; i++) { const c = C[ci]; c.x = x + rand(-.1, .1); c.y = y + rand(-.1, .1); c.z = z + rand(-.1, .1); const a = w && Math.random() < w.k + .25 ? w.a + rand(-1, 1) * (1.15 - w.k) : rand(6.28), v = rand(.35, 1) * pow * (w ? 1.25 : 1); c.vx = Math.sin(a) * v; c.vz = Math.cos(a) * v; c.vy = rand(.45, 1.25) * pow * (w ? .8 : 1); c.l = c.L = rand(.5, 1); const q = size * rand(.5, 1.35), t = rand(.6, 1.7); c.sx = q * t; c.sy = q / Math.sqrt(t); c.r = rand(6); c.w = rand(5, 15) * (Math.random() < .5 ? -1 : 1); chunks.setColorAt(ci, col.set(color).multiplyScalar(rand(.7, 1.3))); if (ci >= top) top = ci + 1; ci = (ci + 1) % NC; }
  chunks.instanceColor.needsUpdate = true; if (low && n > 4) puff(x, gy + .15, z, color, { n: Math.min(6, n * .4 | 0), s: .35 + size * 3.4, v: pow * .55, up: .7, gy });
}
const FLAME = { st: -1.25, al: .95, add: .12, ha: 2.1, hb: 1.35, cool: 1, er: 1, so: .2, fi: .1, fo: .85, tb: .1 }, GLINT = { al: 1, add: .75, ha: 2.6, hb: 1.7, fi: .12, fo: .45 }, HOT = lin('#ffe28a'), HOTB = lin('#ff5a10'), WHITE = [1, 1, 1];
export function spark(x, y, z, color, { n = 1, v = 1, up = 1, s = .25, l = .8, g = 0, spread = .2 } = {}) {
  const c = lin(color), mx = Math.max(c[0], c[1], c[2]);
  if (mx < .16) { puff(x, y, z, color, { n: Math.ceil(n * .5), s: s * .75, v, up, l, al: .4, gy: -99 }); return; }
  if (n === 1 && s >= .3 && up >= .55 && c[0] > .8 && c[1] < c[0] * .62 && c[2] < c[1] * .6 && !g) { const q = s * rand(.55, .85); FLAME.rot = rand(-.22, .22); put(GLOW, side(any(CELL.flame)), x + rand(-spread, spread) * .7, y - .12, z + rand(-spread, spread) * .7, rand(-v, v) * .4, up * .7, rand(-v, v) * .4, l * rand(.8, 1.15), q * .55, q, HOT, HOTB, FLAME); if (Math.random() < .3) { GLINT.g = 0; GLINT.tb = .4; GLINT.dr = .6; GLINT.st = 0; put(GLOW, CELL.dot, x, y + .2, z, rand(-.4, .4), up * rand(1, 1.6), rand(-.4, .4), rand(.6, 1.3), .07, .02, HOT, HOTB, GLINT); } return; }
  if (n > 2) n = few(n); const fast = v >= 2 || g > 3, big = s > .8, A = [c[0] * .4 + .6, c[1] * .4 + .6, c[2] * .4 + .6]; Object.assign(GLINT, { g, tb: g ? 0 : Math.min(.35, l * .15), dr: fast ? 2.2 : .5, st: fast ? .16 : 0, al: big ? .55 : 1, gy: g ? heightAt(x, z) : -99 });
  for (let i = 0; i < n; i++) { const a = rand(6.28), q = rand(v), k = rand(.6, 1.2) * s, star = !fast && Math.random() < .34, cell = fast ? CELL.spark : star ? CELL.star : CELL.dot; GLINT.rot = star ? rand(-.3, .3) : 0; GLINT.rv = star ? rand(-1, 1) : 0; put(GLOW, cell, x + rand(-spread, spread), y + rand(-spread, spread), z + rand(-spread, spread), Math.cos(a) * q * (fast ? 1.4 : 1), up * rand(.6, 1.2), Math.sin(a) * q * (fast ? 1.4 : 1), l * rand(.7, 1.25), fast ? k * .3 : k * (star ? .75 : .72), fast ? k * .08 : k * (big ? .9 : .3), A, c, GLINT); }
}

// ---------- числа: набор готовых элементов, всплывают с хлопком и раздвигаются, чтобы не слипаться
const texts = [], pool = [], SIZE = { crit: 36, hurt: 29, dot: 17, dodge: 27, block: 20, heal: 25, food: 25 }; // высота строк, как в fx.css
export function text(x, y, z, t, cls = '') {
  if (texts.length > 15) freeText(texts.shift()); const box = document.getElementById('floats'); if (!box) return; let el = pool.pop(); if (!el) { el = document.createElement('b'); box.append(el); } else if (!el.isConnected) box.append(el); el.style.display = ''; el.className = 'dmg ' + cls; el.textContent = t;
  let h = 23; for (const k in SIZE) if (cls.includes(k)) { h = SIZE[k]; break; } const crit = cls.includes('crit'), dot = cls.includes('dot'); texts.push({ el, x: x + rand(-.18, .18), y, z, t: 0, T: crit ? 1.15 : dot ? .7 : .95, h, w: String(t).length * h * .62 + 6, ox: rand(-1, 1) * (dot ? 20 : 10), oy: 0, vx: rand(-26, 26), crit, sx: 0, sy: 0 });
}
const freeText = t => { t.el.style.display = 'none'; pool.push(t.el); };
function updateTexts(dt) {
  if (!texts.length) return; const w = innerWidth, h = innerHeight; for (let i = texts.length - 1; i >= 0; i--) { const t = texts[i]; t.t += dt; if (t.t >= t.T) { freeText(t); texts.splice(i, 1); continue; } _v.set(t.x, t.y, t.z).project(G.camera); t.bh = _v.z > 1; t.ox += t.vx * dt; t.vx *= .94; t.px = (_v.x * .5 + .5) * w + t.ox; t.py = (-_v.y * .5 + .5) * h - (1 - (1 - t.t / t.T) ** 2.4) * (t.crit ? 74 : 56); }
  for (let i = texts.length - 1; i > 0; i--) for (let j = i - 1; j >= 0; j--) { const a = texts[i], b = texts[j], ov = (a.h + b.h) * .46 - Math.abs(a.py + a.oy - b.py - b.oy); if (ov > 0 && Math.abs(a.px - b.px) < (a.w + b.w) * .5) b.oy -= Math.min(ov, 420 * dt + ov * .35); } // старые уступают место новым и уходят выше
  for (const t of texts) { const k = t.t / t.T, a = t.t, pop = a < .07 ? .5 + a / .07 * (t.crit ? 1.1 : .75) : a < .2 ? 1 + (t.crit ? .6 : .25) * (1 - (a - .07) / .13) : 1; t.el.style.transform = `translate(${t.px.toFixed(1)}px,${(t.py + t.oy).toFixed(1)}px) translate(-50%,-50%) scale(${pop.toFixed(3)}) rotate(${t.crit && a < .24 ? (Math.sin(a * 70) * 5).toFixed(1) : 0}deg)`; t.el.style.opacity = t.bh ? 0 : clamp((1 - k) * 3.2).toFixed(2); }
}

// ---------- предупреждения: форма видна сразу, заливка доходит до края ровно в момент удара
const threat = (kind, x, z, o, time, color, done) => mark(kind, x, z, { t: time, c: color, k: 1.15, f(m, k) { m.p = k; m.al = Math.min(1, m.age * 11); }, done, ...o });
export function ring(x, z, r, time, color = '#ff3b30', done, quiet) { return threat(quiet ? KIND.own : KIND.ring, x, z, { r: r * 1.07 }, time, color, () => done?.(x, z, r)); }
export function cone(x, z, angle, spread, r, time, color = '#ff3b30', done) { const h = Math.min(spread / 2, 3.1), wide = h > 1.5, off = wide ? 0 : r / 2, sz = (wide ? r : r / 2) + .25, sx = (wide ? r : r * Math.sin(h)) + .25; return threat(KIND.cone, x + Math.sin(angle) * off, z + Math.cos(angle) * off, { a: angle, sx, sz, q: [off, h, r] }, time, color, () => done?.(x, z, r, angle)); }
export function strip(x, z, angle, len, width, time, color = '#ff3b30', done) { return threat(KIND.strip, x + Math.sin(angle) * len / 2, z + Math.cos(angle) * len / 2, { a: angle, sx: width / 2 + .25, sz: len / 2 + .25, q: [len / 2, width / 2, len] }, time, color, () => done?.(x, z, len, angle)); }

// ---------- лут: одинаковые предметы рисуются одним вызовом
const RARE = { soul: '#5ff0ff', scale: '#6fffa0', crystal: '#b98bff', ember: '#ff7a2a', ingot: '#cfe4ff', fang: '#ffd9a0', obsidian: '#9a7cff' }, BEAM = { soul: 1, scale: 1, ember: 1, crystal: 1, ingot: .7 }, im = {}, CAP = 28;
const pile = k => im[k] ??= (() => { const q = itemMesh(k), o = new THREE.InstancedMesh(q.geometry, q.material, CAP); o.frustumCulled = false; o.castShadow = !G.low; o.count = 0; o.visible = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); G.scene.add(o); return o; })();
export function drop(item, n, x, z, y0 = .8) {
  if (loot.length > 70) { const l = loot.shift(); gain(l.item, l.n); } pile(item); const same = loot.filter(l => l.item === item); if (same.length >= CAP - 1) { same[0].n += n; return; }
  const a = rand(6.28), v = rand(1, 2.4); loot.push({ item, n, x, y: heightAt(x, z) + y0, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rand(3.6, 5.2), t: 0, r: rand(6.28), s: 0, c: RARE[item] && lin(RARE[item]), b: 0 });
}
export function treeFall(n, geo, material, dir) { const o = new THREE.Mesh(geo, material); o.castShadow = true; o.position.set(n.x, n.y - .05, n.z); o.scale.setScalar(n.s); G.scene.add(o); falls.push({ o, t: 0, dir, n }); }
export function gain(item, n) { S.inv[item] = (S.inv[item] || 0) + n; if (item === 'wood') S.stats.wood += n; G.ui.gain(item, n); G.onGain?.(item, n); }
export function clearFx() { for (const l of loot) gain(l.item, l.n); loot.length = 0; // что не успел подобрать, забирает с собой
  for (const k in im) { im[k].count = 0; im[k].visible = false; } clearGround(); while (texts.length) freeText(texts.pop()); for (const c of C) c.l = 0; }
const HALO = { add: .92, rot: 0 }, PILLAR = { add: .9, rot: 0, st: -3.4 }, TWINK = { add: .8, ha: 2.4, hb: 1.4, fi: .3, fo: .5, rv: .6 }, CROSS = { add: .8, ha: 2.2, hb: 1.3, fo: .3 };
function updateLoot(dt) {
  const pl = G.player, cnt = {}; for (let i = loot.length - 1; i >= 0; i--) {
    const l = loot[i]; l.t += dt; l.s = Math.min(1, l.s + dt * 5); const gy = Math.max(Z.outdoor ? -.1 : -99, heightAt(l.x, l.z)) + .16;
    if (l.f !== undefined) { // летит к герою по дуге
      if (pl.dead) { l.f = undefined; l.vy = l.vx = l.vz = 0; } else { l.f += dt / l.T; const k = clamp(l.f), e = k * k * (2.2 - 1.2 * k), h = Math.sin(k * Math.PI) * l.h, X = pl.x, Q = pl.z, w = Math.sin(k * Math.PI) * l.w; l.x = l.ax + (X - l.ax) * e + l.nx * w; l.z = l.az + (Q - l.az) * e + l.nz * w; l.y = l.ay + (pl.y + .95 - l.ay) * e + h; if ((l.b -= dt) < 0) { l.b = .035; const c = l.c || GOLD; put(GLOW, CELL.dot, l.x, l.y + .15, l.z, 0, -.2, 0, .34, .13, .03, WHITE, c, TWINK); }
        if (k >= 1) { gain(l.item, l.n); sfx.loot(l.x, l.z); const c = l.c || GOLD; CROSS.rot = 0; put(GLOW, CELL.star, pl.x, pl.y + 1.05, pl.z, 0, .4, 0, .3, .2, l.c ? .95 : .55, WHITE, c, CROSS); for (let q = few(l.c ? 6 : 3); q--;) put(GLOW, CELL.dot, pl.x, pl.y + 1, pl.z, rand(-1.4, 1.4), rand(.6, 2), rand(-1.4, 1.4), rand(.25, .5), .1, .02, WHITE, c, TWINK); loot.splice(i, 1); continue; } }
    } else {
      const d = dist2(l.x, l.z, pl.x, pl.z); if (l.t > .55 && d < 4.4 + l.t * .3 && !pl.dead) { l.f = 0; l.ax = l.x; l.ay = l.y; l.az = l.z; l.T = .3 + Math.min(d, 9) * .05; l.h = .5 + d * .16; l.w = rand(-.5, .5) * Math.min(2, d * .45); l.nx = (pl.z - l.z) / (d || 1); l.nz = -(pl.x - l.x) / (d || 1); }
      else { l.vy -= 14 * dt; l.y += l.vy * dt; l.x += l.vx * dt; l.z += l.vz * dt; if (l.y < gy) { l.y = gy; if (l.vy < -2.5) puff(l.x, gy, l.z, Z.dust?.(l) || '#a9a08c', { n: 1, s: .26, v: .5, up: .3, l: .45, al: .35 }); l.vy *= -.35; l.vx *= .5; l.vz *= .5; } }
    }
    const bob = l.f === undefined ? .07 + Math.sin(l.t * 2.6 + l.r) * .06 : 0; l.r += dt * (l.f === undefined ? 1.9 : 9);
    if (l.f === undefined && l.t > .5) { const c = l.c, far = dist2(l.x, l.z, pl.x, pl.z); if (c && far < 34) { const pu = .82 + Math.sin(l.t * 3.1) * .18; live(GLOW, CELL.dot, l.x, l.y + .28, l.z, .95, c, c, .55 * pu, HALO); if (BEAM[l.item]) live(GLOW, CELL.beam, l.x, l.y - .05, l.z, .42 * BEAM[l.item], c, c, .62 * pu * l.s, PILLAR); if (Math.random() < dt * 5) { TWINK.rot = rand(-.3, .3); put(GLOW, CELL.star, l.x + rand(-.35, .35), l.y + rand(.1, .8), l.z + rand(-.35, .35), 0, .35, 0, rand(.4, .8), .05, .2, WHITE, c, TWINK); } } else if (far < 16 && Math.random() < dt * .8) { TWINK.rot = 0; put(GLOW, CELL.star, l.x + rand(-.15, .15), l.y + rand(.2, .4), l.z + rand(-.15, .15), 0, .1, 0, .5, .05, .2, WHITE, GOLD, TWINK); } }
    if (l.t > 150) { loot.splice(i, 1); continue; } const o = pile(l.item), k = cnt[l.item] = (cnt[l.item] ?? -1) + 1, s = (l.c ? .74 : .64) * l.s * (l.f === undefined ? 1 : 1 - clamp(l.f) * .45); o.setMatrixAt(k, _m.compose(_v.set(l.x, l.y + bob, l.z), _q.setFromEuler(_e.set(0, l.r, 0)), _s.setScalar(s)));
  }
  for (const k in im) { const o = im[k], n = (cnt[k] ?? -1) + 1; o.count = n; o.visible = n > 0; if (n) o.instanceMatrix.needsUpdate = true; }
}
const GOLD = lin('#ffd76a');

export function updateFx(dt) {
  shakeAmt = Math.max(0, shakeAmt - dt * 2.4); let hi = 0;
  for (let i = 0; i < top; i++) { const c = C[i]; if (c.l <= 0) { if (c.on) { c.on = false; chunks.setMatrixAt(i, _m.makeScale(0, 0, 0)); } continue; } c.on = true; hi = i + 1; c.l -= dt; c.vy -= 15 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; const h = heightAt(c.x, c.z) + c.sy * .6; if (c.y < h) { c.y = h; c.vy *= -.38; c.vx *= .55; c.vz *= .55; c.w *= .5; } c.r += dt * c.w; const k = Math.min(1, c.l / c.L * 2.6); _e.set(c.r, c.r * 1.3, i); chunks.setMatrixAt(i, _m.compose(_v.set(c.x, c.y, c.z), _q.setFromEuler(_e), _s.set(c.sx * k, c.sy * k, c.sy * k))); }
  if (top) { chunks.instanceMatrix.addUpdateRange(0, top * 16); chunks.instanceMatrix.needsUpdate = true; } top = hi; chunks.count = hi; chunks.visible = hi > 0 || WARM.n > 0;
  updateGround(dt); updateLoot(dt); updateTexts(dt);
  for (let i = falls.length - 1; i >= 0; i--) { const f = falls[i]; f.t += dt; const a = Math.min(1.5, f.t * f.t * 1.9); f.o.rotation.set(0, 0, 0); f.o.rotateOnWorldAxis(_v.set(Math.cos(f.dir), 0, -Math.sin(f.dir)), a); if (a >= 1.5 && !f.hit) { f.hit = 1; quake(.3); sfx.fall(f.n.x, f.n.z); buzz(30); for (let k = 1; k < 5; k++) { const X = f.n.x + Math.sin(f.dir) * k, Q = f.n.z + Math.cos(f.dir) * k; burst(X, f.n.y + .3, Q, k > 2 ? '#7cc443' : '#8a5a34', 6, 3, .12); if (k > 1) burst(X, heightAt(X, Q) + 1.75, Q, '#7cc443', 5, 2.6); } } if (f.t > 1.25) { G.scene.remove(f.o); falls.splice(i, 1); } }
}
