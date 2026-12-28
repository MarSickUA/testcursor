// Ресурсы на земле: деревья, камни, руда, кусты. Рисуются инстансами: только то, что видит камера, вблизи подробно, вдали просто
import { THREE, G, dist2, clamp, damp, smooth, rng } from './core.js';
import { S } from './data.js';
import { NODE_GEO, LOOKS, SHADE } from './flora.js';
import { floraMat, floraDepth, rockMat, crystalMat } from './nature-mat.js';
import { lookOf, decorate } from './nature-deco.js';
import { seen, onView, view } from './nature-view.js';

// tool: чем добывать; need: минимальный уровень инструмента; give/bonus: что падает; fx: цвет осколков; cap: сколько рисовать разом
// m: ключ материала (см. MATS); deco: просто украшение; re: через сколько секунд вырастает снова
export const KIND = {
  oak: { n: 'Дерево', tool: 'axe', hp: 6, r: .55, give: 'wood', bonus: 3, fx: '#8a5a34', leaf: '#6fbd48', cap: 420, m: 'tree' },
  pine: { n: 'Сосна', tool: 'axe', hp: 6, r: .5, give: 'wood', bonus: 3, fx: '#6f4a2e', leaf: '#3f8f4a', cap: 420, m: 'tree' },
  palm: { n: 'Пальма', tool: 'axe', hp: 5, r: .4, give: 'wood', bonus: 2, fx: '#a67c4e', cap: 120, m: 'tree' },
  rock: { n: 'Валун', tool: 'pick', hp: 6, r: .95, give: 'stone', bonus: 2, fx: '#9a948c', cap: 200, m: 'rock' },
  ore: { n: 'Железная жила', tool: 'pick', need: 1, hp: 8, r: 1, give: 'ore', bonus: 2, fx: '#c9713a', cap: 90, m: 'rock', re: 960 },
  crystal: { n: 'Кристалл', tool: 'pick', need: 2, hp: 9, r: .8, give: 'crystal', bonus: 1, fx: '#b98bff', cap: 80, m: 'crystal', re: 960 },
  bush: { n: 'Ягодный куст', hp: 1, r: 0, give: 'berry', bonus: 2, fx: '#e0425a', cap: 120, m: 'tree', cast: true },
  fiber: { n: 'Волокно', hp: 1, r: 0, give: 'fiber', bonus: 1, fx: '#cfd878', cap: 200, m: 'tree', cast: false },
  deco: { n: '', deco: true, hp: 1, r: 0, cap: 320, m: 'tree', cast: false },
};
// Локации могут добавить свои виды: Object.assign(KIND, {...}) и геометрию в NODE_GEO или geo: () => BufferGeometry
// tree: всё, что качается на ветру и целиком исчезает перед камерой (геометрия merge() подходит); herb: мелочь в тени деревьев; rock, cliff: камень со слоями и мхом
export const MATS = { tree: () => floraMat(), herb: () => floraMat({ herb: true, see: .6 }), rock: () => rockMat(), ore: () => rockMat({ moss: .3 }), cliff: () => rockMat({ layer: 1.5 }), pebble: () => rockMat({ moss: .5 }), crystal: () => crystalMat() };
const mats = {}, geos = {}, getMat = m => mats[m] ??= MATS[m](), depth = () => mats.depth ??= floraDepth(); let felled = null;
// Геометрия и материал вида. Сразу после kill() отдаёт точную копию срубленного дерева: облик, оттенок и поворот (для падения в fx.js)
export const kindGeo = k => { if (felled?.kind === k) { const n = felled; felled = null; if (LOOKS[n.look]) return fallGeo(n); } return geos[k] ??= (KIND[k].geo || NODE_GEO[k])(); };
export const kindMat = k => getMat(KIND[k].m);
const falls = []; function fallGeo(n) { const g = lookGeo(n.look, 0).clone(), c = g.attributes.color, k = g.attributes.card, t = n.tint, T = [16, 8, 0].map(b => t ? (t >> b & 255) / 127.5 : 1); if (k && t) for (let i = 0; i < c.count; i++) { const f = k.getW(i); if (f < .5 || f > 2.5) continue; const a = [c.getX(i), c.getY(i), c.getZ(i)], l = .05 + (a[0] * .45 + a[1] * .93 + a[2] * .12) * .92; for (let q = 0; q < 3; q++) c.array[i * 4 + q] = n.w ? a[q] * T[q] : T[q] * l; } g.applyMatrix4(_m.compose(_v.set(0, 0, 0), _q.setFromEuler(_e.set(0, n.rot, 0)), _s.set(n.vx || 1, n.vy || 1, n.vx || 1))); falls.push(g); if (falls.length > 5) falls.shift().dispose(); return g; }
const sg = {}, lg = {}, lookGeo = (k, lod) => lg[k + lod] ??= LOOKS[k].geo(lod);

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _v = new THREE.Vector3(), _s = new THREE.Vector3(), hk = (x, z) => (x + 400 >> 3) * 1000 + (z + 400 >> 3), CS = 16;
// матрица экземпляра с поправкой k = [имя, ширина, высота, сдвиг вверх]: чужая модель вдали и тень-заготовка
const setM = (A, o, m, k) => { if (!k) { for (let q = 0; q < 16; q++) A[o + q] = m[q]; return; } const [, a, b, y = 0] = k; for (let q = 0; q < 4; q++) { A[o + q] = m[q] * a; A[o + 4 + q] = m[4 + q] * b; A[o + 8 + q] = m[8 + q] * a; A[o + 12 + q] = m[12 + q] + m[4 + q] * y; } };
const active = [], cullAll = cam => { for (const f of active) if (f.zone.group.visible) f.cull(cam); };

export class Field {
  // key: где в сохранении лежат срубленные ('' у первого острова)
  constructor(zone) { this.zone = zone; this.list = []; this.hash = new Map(); this.vh = new Map(); this.shaking = []; this.cells = new Map(); this.bk = {}; this.sb = {}; this.fades = new Set(); this.need = true; this.last = [0, 0, 0, 0, 0, 0, 0, 0, 0]; this.ready = this.dec = false; }
  get gone() { return this.zone.id === 'isle' ? S.gone : (S.goneZ[this.zone.id] ??= {}); }
  add(kind, x, z, s = 1, rot = 0) { const n = { id: this.list.length, kind, x, z, y: this.zone.heightAt(x, z), s, rot, hp: KIND[kind].hp, alive: true, sh: 0, cut: 0 }; this.list.push(n); const k = hk(x, z); if (!this.hash.has(k)) this.hash.set(k, []); this.hash.get(k).push(n); if (this.ready) this.dress(n); return n; }
  near(x, z, r, f, H = this.hash) { for (let a = x - r; a < x + r + 8; a += 8) for (let b = z - r; b < z + r + 8; b += 8) { const l = H.get(hk(a, b)); if (l) for (const n of l) if (n.alive) f(n); } }
  build() { for (const n of this.list) this.dress(n); this.ready = true; if (!active.includes(this)) active.push(this); onView(cullAll); this.shade(); }
  // Облик узла: свой из LOOKS или геометрия и материал вида, если вид добавила локация
  dress(n) {
    const own = lookOf(n, this); n.look = own || '@' + n.kind; const L = LOOKS[n.look] ??= (() => { const K = KIND[n.kind], g = kindGeo(n.kind), b = g.boundingSphere || (g.computeBoundingSphere(), g.boundingSphere); return { m: K.m, alien: () => g, sh: (K.cast ?? !!K.r) ? [n.look, 1, 1] : 0, lod: 1e3, d: K.r ? 150 : 55, cy: b.center.y, cr: b.radius + Math.hypot(b.center.x, b.center.z), veil: [b.center.y - b.radius * .5, b.center.y + b.radius, b.radius * .55] }; })();
    if (!own) { n.vx = n.vy = 1; n.tint = n.vr = 0; n.w = 1; n.seed = n.id * .37 % 1; } this.place(n, L);
  }
  // Украшение: рисуется, но в list не попадает, игра о нём не знает
  deco1(o) { o.alive = o.deco = true; o.cut = o.sh = 0; o.vx = o.vy = 1; this.place(o, LOOKS[o.look]); }
  place(n, L) {
    if (L.veil) { const k = hk(n.x, n.z), l = this.vh.get(k); if (l) l.push(n); else this.vh.set(k, [n]); }
    n.L = L; n.m = this.matrix(n).toArray(); const b = n.b = this.bucket(n.look); b.cap++; if (L.as) this.bucket(L.as[0]).cap++;
    const k = Math.floor(n.x / CS) * 4096 + Math.floor(n.z / CS); let c = this.cells.get(k); if (!c) this.cells.set(k, c = { x: (Math.floor(n.x / CS) + .5) * CS, z: (Math.floor(n.z / CS) + .5) * CS, y: n.y, r: 0, d: 0, sh: 0, L: [] }); c.L.push(n); c.r = Math.max(c.r, Math.hypot(n.x - c.x, n.y - c.y + L.cy * n.s, n.z - c.z) + L.cr * n.s); c.d = Math.max(c.d, L.d); if (L.sh) c.sh = 1; this.need = true;
  }
  bucket(k) { return this.bk[k] ??= { k, L: LOOKS[k], cap: 0, near: null, far: null, n0: 0, n1: 0 }; }
  // Сетка инстансов: b.near, b.far или b.sh (только для карты теней: тень есть и у дерева за кадром). Мала: заменяется большей
  mesh(b, w, need = 0) {
    const L = b.L, old = b[w], shd = w === 'sh', src = L?.alien ? L.alien() : shd ? sg[b.k] ??= SHADE[b.k]() : lookGeo(b.k, w === 'near' ? 0 : 1), g = new THREE.BufferGeometry(); for (const a in src.attributes) g.setAttribute(a, src.attributes[a]); g.setIndex(src.index); g.boundingSphere = src.boundingSphere;
    const cap = Math.ceil(Math.max(need * 1.4, shd ? 60 : Math.min(b.cap, 260)) + 4), fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); fx.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iB', fx); const im = new THREE.InstancedMesh(g, getMat(L ? L.m : b.k === 'stone' ? 'rock' : 'tree'), cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.count = 0; im.receiveShadow = true; im.name = `природа:${b.k}:${w}`; Object.assign(im, { cap, fx, who: old?.who || [] });
    if (old) { im.instanceMatrix.array.set(old.instanceMatrix.array); fx.array.set(old.fx.array); for (const n of old.who) if (n.im === old) n.im = im; old.removeFromParent(); old.dispose(); }
    if (shd) { im.castShadow = true; if (!L && b.k !== 'stone' || L?.m === 'tree' || L?.m === 'herb') im.customDepthMaterial = depth(); im.ns = 0; im.onBeforeShadow = () => { im.count = im.ns; }; im.onAfterShadow = () => { im.count = 0; }; } this.zone.group.add(im); im.updateMatrixWorld(true); return b[w] = im;
  }
  matrix(n) { const g = n.s * (n.grow ?? 1), a = Math.sin(n.sh * 40) * n.sh * .12 + (n.tx || 0), c = Math.cos(n.sh * 34) * n.sh * .12 + (n.tz || 0); _e.set(a, n.rot, c); return _m.compose(_v.set(n.x, n.y - (n.deco ? .01 : .05), n.z), _q.setFromEuler(_e), _s.set(g * n.vx, g * n.vy, g * n.vx)); }
  shake(n) { n.sh = .35; if (!this.shaking.includes(n)) this.shaking.push(n); }
  put(b, w, i, n, k) { let im = b[w]; if (!im || i >= im.cap) im = this.mesh(b, w, i + 1); setM(im.instanceMatrix.array, i * 16, n.m, k); const a = im.fx.array, o = i * 4; a[o] = n.tint; a[o + 1] = n.cut; a[o + 2] = n.seed + (n.vr || 0); a[o + 3] = n.w; return im; }
  // Что видно: клетки по 16 м от ближних к дальним, потом каждый узел. Тени только от тех, чья тень падает в кадр
  cull(cam) {
    const E = cam.matrixWorld.elements, st = G.sun.target.position, sd = G.sun.position, A = this.last, px = E[12], py = E[13], pz = E[14], q = G.low ? .66 : 1, qs = q * view.k; // на экране боком всё мельче: подробные модели и мелочь нужны ближе
    const a2c = !G.low; for (const k of ['tree', 'herb']) if (mats[k] && mats[k].alphaToCoverage !== a2c) { mats[k].alphaToCoverage = a2c; mats[k].needsUpdate = true; } // без сглаживания (слабое устройство) край листа режется по середине
    if (!this.dec && this.zone.built) { this.dec = true; decorate(this); }
    if (!this.need && Math.abs(px - A[0]) + Math.abs(py - A[1]) + Math.abs(pz - A[2]) < .8 && E[8] * A[3] + E[9] * A[4] + E[10] * A[5] > .9994 && Math.abs(st.x - A[6]) + Math.abs(st.z - A[7]) < 1.5 && A[8] === cam.projectionMatrix.elements[0] * q) return;
    A[0] = px; A[1] = py; A[2] = pz; A[3] = E[8]; A[4] = E[9]; A[5] = E[10]; A[6] = st.x; A[7] = st.z; A[8] = cam.projectionMatrix.elements[0] * q; this.need = false;
    const act = [], { bk, sb } = this; for (const k in bk) bk[k].n0 = bk[k].n1 = 0; for (const k in sb) sb[k].n = 0;
    // направление на солнце и границы карты теней
    let lx = sd.x - st.x, ly = sd.y - st.y, lz = sd.z - st.z; const ll = Math.hypot(lx, ly, lz) || 1; lx /= ll; ly /= ll; lz /= ll; const half = (G.sun.shadow.camera.right || 30) + 1.5, rl = Math.hypot(lx, lz) || 1, rx = lz / rl, rz = -lx / rl, ux = -ly * lx / rl, uy = rl, uz = -ly * lz / rl, cast = G.sun.castShadow && G.sun.intensity > .05;
    const box = (x, y, z, r) => { x -= st.x; y -= st.y; z -= st.z; return Math.abs(x * rx + z * rz) < half + r && Math.abs(x * ux + y * uy + z * uz) < half + r; };
    for (const c of this.cells.values()) { const d = Math.hypot(c.x - px, c.y - py, c.z - pz) - c.r; if (d > c.d * q) continue; c.vis = seen(c.x, c.y, c.z, c.r + 1 + Math.max(0, d) * .035); c.shd = cast && c.sh && box(c.x, c.y, c.z, c.r); if (c.vis || c.shd) { c.dist = d; act.push(c); } } act.sort((a, b) => a.dist - b.dist);
    for (const c of act) for (const n of c.L) { if (!n.alive) continue; const L = n.L, s = n.s, X = n.x, Y = n.y + L.cy * s, Z = n.z, R = L.cr * s, d = Math.hypot(X - px, Y - py, Z - pz); n.im = null;
      if (c.vis && d < L.d * (L.d < 60 ? qs : q) + R && seen(X, Y, Z, R + .6 + d * .035)) { const far = d > L.lod * qs, k = n.k = far && L.as || null, b = k ? this.bucket(k[0]) : n.b, i = far ? b.n1++ : b.n0++, im = this.put(b, far ? 'far' : 'near', i, n, k); n.im = im; n.slot = i; im.who[i] = n; }
      if (c.shd && L.sh && box(X, Y, Z, R)) { const k = (Y - n.y + R * .5) / Math.max(.2, ly); if (seen(X, Y, Z, R + 1.2) || seen(X - lx * k, n.y, Z - lz * k, R + 1.2) || seen(X - lx * k * .5, (Y + n.y) * .5, Z - lz * k * .5, R + 1.2)) { const b = sb[L.sh[0]] ??= { k: L.sh[0], L: L.alien && L, n: 0 }; this.put(b, 'sh', b.n++, n, L.sh); } } }
    const done = (im, n) => { im.visible = n > 0; if (!n) return; im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, n * 16); im.instanceMatrix.needsUpdate = true; im.fx.clearUpdateRanges(); im.fx.addUpdateRange(0, n * 4); im.fx.needsUpdate = true; };
    for (const k in bk) for (const [im, n] of [[bk[k].near, bk[k].n0], [bk[k].far, bk[k].n1]]) if (im) { im.count = im.who.length = n; done(im, n); } for (const k in sb) if (sb[k].sh) { sb[k].sh.ns = sb[k].n; done(sb[k].sh, sb[k].n); }
  }
  update(dt, x, z) {
    felled = null; if (this.shaking.length) this.shaking = this.shaking.filter(n => { n.sh = Math.max(0, n.sh - dt); if (n.grow < 1) n.grow = Math.min(1, n.grow + dt); n.m = this.matrix(n).toArray(); if (n.im && n.alive) { const a = n.im.instanceMatrix; setM(a.array, n.slot * 16, n.m, n.k); a.addUpdateRange(n.slot * 16, 16); a.needsUpdate = true; } return n.sh > 0 || n.grow < 1; });
    if (dt > 0) this.clearView(dt, x, z);
  }
  // Крона или скала между камерой и героем растворяется целиком и плавно, тень и низ ствола остаются. На заставке вместо героя маяк: просвет шире, дерево уходит со стволом
  clearView(dt, x, z) {
    const T = G.title, c = G.camera.position, q = G.player, y = T ? this.zone.heightAt(x, z) : q && dist2(q.x, q.z, x, z) < 3 ? q.y + 1 : this.zone.heightAt(x, z) + 1.5, dx = x - c.x, dy = y - c.y, dz = z - c.z, l2 = dx * dx + dy * dy + dz * dz || 1; this.near((x + c.x) / 2, (z + c.z) / 2, Math.sqrt(l2) * .5 + 3.5, n => {
      const L = n.L, s = n.s * n.vx, [lo, hi, R, cone] = L.veil; let X = n.x - c.x, Z = n.z - c.z; const t = clamp((X * dx + Z * dz) / (dx * dx + dz * dz || 1)), h = (c.y + dy * t - n.y) / (n.s * n.vy); if (L.lean) { const q = L.lean * clamp(h / 4) ** 2 * s; X += Math.cos(n.rot) * q; Z -= Math.sin(n.rot) * q; } const d = Math.hypot(X - dx * t, Z - dz * t);
      let r = (cone ? R * clamp(1.08 - (h - lo) / (hi - lo)) : R) * s, own = Math.hypot(X, Z, c.y - clamp(c.y, n.y + lo * n.s, n.y + hi * n.s * n.vy)); n.want = T ? t < .97 && lo > .5 && h < hi ? 1 - smooth(r = R * s + 3 * t, r + 1, d) : 0 : Math.max(t < .985 && h > lo - .5 && h < hi ? 1 - smooth(r + .1, r + .7, d) : t < .95 && lo > 1 && h > .4 && h < lo ? 1 - smooth(.3, .6, d) : 0, 1 - smooth(1.7, 2.6, own - (cone ? .4 : R * .6) * s)); if (n.want > .01) this.fades.add(n); }, this.vh);
    for (const n of this.fades) { const w = n.want || 0; n.off = w > .45 ? 1 : w < .15 ? 0 : n.off || 0; const M = n.off * (T ? 2 : 1); n.cut = damp(n.cut, M, T ? 2.5 : 9, dt); n.want = 0; if (n.cut < .03 && !n.off) { n.cut = 0; this.fades.delete(n); } else if (Math.abs(n.cut - M) < .03) n.cut = M; if (n.im && n.alive) { const f = n.im.fx; f.array[n.slot * 4 + 1] = n.cut; f.addUpdateRange(n.slot * 4, 4); f.needsUpdate = true; } }
  }
  dirty() { this.need = true; }
  kill(n, clock) { n.alive = false; this.gone[n.id] = clock + (KIND[n.kind].re || 640); felled = n; this.dirty(); if (KIND[n.kind].r) this.shade(); }
  // Мягкая тень под деревьями и камнями в карте земли
  shade() { this.zone.terrain?.canopy?.(this.list.filter(n => n.alive && KIND[n.kind].r)); }
  applyGone() { const g = this.gone; for (const n of this.list) { n.alive = !(n.id in g); n.hp = KIND[n.kind].hp; } this.dirty(); this.shade(); }
  regrow(clock, px, pz) { const g = this.gone; for (const id in g) if (g[id] < clock) { const n = this.list[id]; if (n && (dist2(n.x, n.z, px, pz) < 14 || S.builds.some(b => (b.zone || 'isle') === this.zone.id && dist2(b.x, b.z, n.x, n.z) < 5))) continue; delete g[id]; if (n) { n.alive = true; n.hp = KIND[n.kind].hp; n.grow = .05; this.shake(n); this.dirty(); this.shade(); } } }
}
