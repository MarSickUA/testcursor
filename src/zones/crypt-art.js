// Обстановка склепа: сборщик деталей и убранство комнат
import { THREE, G, rng, lerp, clamp, noise, geo, p, merge } from '../core.js';
import { prop } from '../assets.js';
import { C, N, TOP, HT, RM, DG, SZ, cx, floorAt as heightAt, walls, posts, wallAt, rockQuads } from './crypt-map.js';
import { code, sticker, joinStickers, TILE } from './crypt-mat.js';

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _n3 = new THREE.Matrix3(), PI = Math.PI;
// Геометрия без лишних треугольников. keep(x, y, z, nx, ny, nz): середина и нормаль треугольника
let rodG; const trimmed = {}; export function trim(key, g, keep) {
  if (trimmed[key]) return trimmed[key]; const P = g.attributes.position.array, I = g.index?.array, n = I ? I.length : P.length / 3, out = [], a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0]; for (let i = 0; i < n; i += 3) {
    const q = [0, 1, 2].map(k => I ? I[i + k] : i + k); q.forEach((v, k) => { const t = [a, b, c][k]; for (let h = 0; h < 3; h++) t[h] = P[v * 3 + h]; }); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; if (keep((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3, nx / l, ny / l, nz / l)) out.push(...q); }
  const map = new Map(), idx = new Uint32Array(out.length); out.forEach((v, i) => { if (!map.has(v)) map.set(v, map.size); idx[i] = map.get(v); }); const o = new THREE.BufferGeometry(); for (const [k, w] of [['position', 3], ['normal', 3], ['color', 4], ['sway', 1]]) { const s = g.attributes[k].array, t = new Float32Array(map.size * w); for (const [v, j] of map) for (let h = 0; h < w; h++) t[j * w + h] = s[v * w + h]; o.setAttribute(k, new THREE.BufferAttribute(t, w)); } o.setIndex(new THREE.BufferAttribute(idx, 1)); return trimmed[key] = o;
}
export const floorG = n => trim('f:' + n, prop('dungeon/' + n), (x, y, z, nx, ny) => ny > .12 || y > .01), frontG = n => trim('w:' + n, prop('dungeon/' + n), (x, y, z, nx, ny, nz) => ny > .5 && y > 1 || z > -.16 && nz > -.5 && ny > -.8);

const wkey = (x, z) => Math.round(x * 10) + ',' + Math.round(z * 10); // стена по её середине: на занятых стенах нет случайных пятен
// Сборщик: детали копятся по участкам и склеиваются в одну сетку на участок
export class Kit {
  constructor(cell = 11.2, dcell = 22.4) { Object.assign(this, { cell, dcell, map: new Map(), dec: new Map(), fl: [], lamps: [], lm: [], solid: [], soft: [], cols: [], hung: new Set(), tris: 0 }); }
  key(x, z, c = this.cell) { return Math.floor(x / c) + ',' + Math.floor(z / c); }
  // mode: 0 обычное, 1 сжимается перед камерой, 2 прячется вместе со стеной, 3 влажный пол; mx, mz: центр модуля; fy: высота пола под ним
  put(what, x, y, z, ry = 0, s = 1, { rx = 0, rz = 0, tint, without, mode = 0, mx = x, mz = z, fy = y, dim } = {}) {
    const g = typeof what === 'string' ? prop(what, without) : what, S = Array.isArray(s) ? s : [s, s, s], m = new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(...S)), k = this.key(x, z); if (!this.map.has(k)) this.map.set(k, []); this.map.get(k).push({ g, m, t: tint, c: code(mode, fy, mx, mz), dim, fy }); return this;
  }
  // Предмет на полу. col: радиус или [hx, hz] препятствия; tall: высокий (заслоняет свет и взгляд); y: приподнять
  on(what, x, z, ry = 0, s = 1, o = {}) {
    const f = heightAt(x, z), { col, y = 0, tall, soft = true, h = 1, ...q } = o; this.put(what, x, f + y, z, ry, s, { fy: f, ...(tall ? { mode: 1 } : {}), ...q }); if (col) { const b = Array.isArray(col) ? { x, z, hx: col[0], hz: col[1], a: ry } : { x, z, r: col }; this.cols.push({ ...b, ...(tall ? { wall: true, h: TOP } : { h }) }); if (tall) this.solid.push(b); else if (soft) this.soft.push(b); } else if (o.ao) this.soft.push({ x, z, r: o.ao }); return this;
  }
  // Лежит на стене комнаты: клетка i, k, сторона d; u: сдвиг вдоль стены, off: от оси стены внутрь
  hang(what, i, k, d, { u = 0, y = 0, off = 0, s = 1, tint, ry = 0, rz = 0 } = {}) { const w = wallAt(i, k, d, off), x = w.x + u * Math.cos(w.a), z = w.z - u * Math.sin(w.a); this.hung.add(wkey(w.wx, w.wz)); this.put(what, x, w.y + y, z, w.a + ry, s, { mode: 2, mx: w.wx, mz: w.wz, fy: w.y, tint, rz }); return { x, z, y: w.y + y, a: w.a }; }
  flame(x, y, z, s, c, wall) { this.fl.push({ x, y, z, s, c, wall }); return this; }
  // Свет: b, br: сила и радиус запечённого, p, r: живой источник рядом с героем
  light(x, y, z, c, { p = 9, r = 8, b = 1.5, br = 8, f, fl = .12 } = {}) { const o = { x, y, z, c, p, r, fl }; if (p) this.lamps.push(o); if (b) this.lm.push({ x, z, c, b, br, f }); return o; }
  torch(i, k, d, c = '#ff9a45', { u = 0, y = 1.62, fc, ...o } = {}) { const t = this.hang('dungeon/torch-mounted', i, k, d, { u, y, off: .22 }), X = t.x + Math.sin(t.a) * .32, Z = t.z + Math.cos(t.a) * .32; this.flame(X, t.y + .42, Z, .62, fc || c, true); this.light(X + Math.sin(t.a) * .5, t.y + .7, Z + Math.cos(t.a) * .5, c, o); return this; }
  // Наклейка на полу или стене
  mark(tile, x, z, w, ry = 0, o = {}) { const y = (o.fy ?? heightAt(x, z)) + (o.y ?? .045), s = Array.isArray(w) ? w : [w, w], m = new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, ry, o.rz || 0, 'YXZ')), _s.set(s[0], 1, s[1])), k = this.key(x, z, this.dcell); if (!this.dec.has(k)) this.dec.set(k, []); const g = sticker(typeof tile === 'string' ? TILE[tile] : tile, m, { ...o, code: code(o.mode || 0, o.fy ?? heightAt(x, z), o.mx ?? x, o.mz ?? z) }); g.fy = o.fy ?? heightAt(x, z); g.wall = o.wall; this.dec.get(k).push(g); return this; }
  // Знамя на стене: ткань, перекладина и знак (sun, skull, rune)
  cloth(i, k, d, c, sign, { u = 0, w = 1.15, h = 2.2, sc = '#ffd97a', y = 1.32, off = .3 } = {}) { rodG ??= p(geo.cyl(.035, .035, 1, 6), '#6a4a30', [0, 0, 0], [0, 0, PI / 2], [1, 1, 1], { top: '#a87a4a' }); const v = wallAt(i, k, d, off); this.hung.add(wkey(v.wx, v.wz)); const x = v.x + u * Math.cos(v.a), z = v.z - u * Math.sin(v.a), o = { rx: PI / 2, fy: v.y, mode: 2, mx: v.wx, mz: v.wz }, q = f => [x + Math.sin(v.a) * f, z + Math.cos(v.a) * f]; this.put(rodG, ...((a, b) => [a, v.y + y + h * .49, b])(...q(.03)), v.a, [w * 1.18, 1, 1], { mode: 2, mx: v.wx, mz: v.wz, fy: v.y }); this.mark('fringe', ...q(0), [w, h], v.a, { ...o, y, c }); if (sign) this.mark(sign, ...q(.02), [w * .62, w * .62], v.a, { ...o, y: y + h * .2, c: sc }); return this; }
  build(parent, m, md) {
    const out = []; for (const L of this.map.values()) { let nv = 0, ni = 0; for (const { g } of L) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; } const P = new Float32Array(nv * 3), NN = new Float32Array(nv * 3), K = new Float32Array(nv * 4), W = new Float32Array(nv), I = new (nv > 65535 ? Uint32Array : Uint16Array)(ni); let v = 0, q = 0;
      for (const { g, m: M, t, c, dim } of L) { const a = g.attributes.position.array, b = g.attributes.normal.array, k = g.attributes.color.array, e = M.elements, n = _n3.getNormalMatrix(M).elements, cnt = a.length / 3; if (t) _c.set(t); else _c.setRGB(1, 1, 1); const r = _c.r * (dim ?? 1), gg = _c.g * (dim ?? 1), bb = _c.b * (dim ?? 1);
        for (let i = 0; i < cnt; i++) { const x = a[i * 3], y = a[i * 3 + 1], z = a[i * 3 + 2], j = v + i; P[j * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[j * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[j * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; const X = b[i * 3], Y = b[i * 3 + 1], Z = b[i * 3 + 2], nx = n[0] * X + n[3] * Y + n[6] * Z, ny = n[1] * X + n[4] * Y + n[7] * Z, nz = n[2] * X + n[5] * Y + n[8] * Z, l = Math.hypot(nx, ny, nz) || 1; NN[j * 3] = nx / l; NN[j * 3 + 1] = ny / l; NN[j * 3 + 2] = nz / l; K[j * 4] = k[i * 4] * r; K[j * 4 + 1] = k[i * 4 + 1] * gg; K[j * 4 + 2] = k[i * 4 + 2] * bb; K[j * 4 + 3] = k[i * 4 + 3]; W[j] = c; }
        if (g.index) { const x = g.index.array; for (let i = 0; i < x.length; i++) I[q++] = x[i] + v; } else for (let i = 0; i < cnt; i++) I[q++] = v + i; v += cnt; }
      const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.BufferAttribute(NN, 3)); o.setAttribute('color', new THREE.BufferAttribute(K, 4)); o.setAttribute('sway', new THREE.BufferAttribute(W, 1)); o.setIndex(new THREE.BufferAttribute(I, 1)); const h = new THREE.Mesh(o, m); h.receiveShadow = true; h.frustumCulled = false; o.computeBoundingBox(); h.box = o.boundingBox; h.fy = Math.max(...L.map(q => q.fy)); parent.add(h); out.push(h); this.tris += ni / 3; }
    for (const all of this.dec.values()) { const L = all.filter(g => !this.hung.has(g.wall)); if (!L.length) continue; const h = new THREE.Mesh(joinStickers(L), md); h.receiveShadow = true; h.renderOrder = 1; h.frustumCulled = false; h.geometry.computeBoundingBox(); h.box = h.geometry.boundingBox; h.fy = Math.max(...L.map(q => q.fy)); parent.add(h); out.push(h); this.tris += L.length * 2; } this.map.clear(); this.dec.clear(); return out;
  }
}

// ---------- оттенки комнат: пол, стены
const LOOKS = {
  A: ['#b9c4d6', '#aab6cc'], B: ['#c9bda9', '#b4b0b8'], C: ['#a89a98', '#a08f96'], D: ['#a9bccb', '#9fb0c4'], E: ['#b09078', '#b39a86'], F: ['#c0a488', '#b8a18e'], G: ['#d8bf86', '#b8a88c'], H: ['#7fa4b4', '#88a8b8'], I: ['#e4dcc4', '#d8d0bc'], J: ['#a3ac92', '#98a48e'], K: ['#a4888c', '#a07a82'], M: ['#92808c', '#94788a'], S: ['#b8a684', '#a89a86'], c: ['#a89a90', '#a89c9c'], b: ['#ac9c90', '#a89c9c'], e: ['#b8a898', '#b0a49c'], g: ['#c0a880', '#b4a48c'], h: ['#8ca0a8', '#90a4ae'], j: ['#9aa690', '#94a092'],
};
export const lookOf = r => LOOKS[r] || LOOKS.B;
const box = (w, h, d, c, o) => p(new THREE.BoxGeometry(w, h, d), c, [0, 0, 0], [0, 0, 0], [1, 1, 1], o);
let tierG, tierDG, postG;
const edge = (i, k) => { let n = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!RM[(k + b) * N + i + a]) n++; return n > 1; }; // угол комнаты
// Полы, стены, столбы, тёмный второй ярус и скала
export async function shell(kit, tick) {
  const r = rng(31), rot = () => (r() * 4 | 0) * PI / 2, H2 = TOP - 2.8, tier = (k, w, d) => trim(k, merge([box(w, H2, d, '#34313e', { top: '#1a1822' }), p(new THREE.PlaneGeometry(w + .12, d + .14).rotateX(-PI / 2), '#4b4a50', [0, H2 / 2 + .02, 0])]), (x, y, z, nx, ny) => ny > -.5 && (ny < .5 || y > H2 / 2 + .01)); tierG = tier('tier', C, .56); tierDG = tier('tierD', C * Math.SQRT2, .56); postG = tier('postT', .96, .96);
  for (let c = 0; c < N * N; c++) {
    const id = RM[c]; if (!id) continue; const i = c % N, k = c / N | 0, x = cx(i), z = cx(k), y = HT[c], [ft] = lookOf(id), v = .9 + noise(i * 1.7 + 3, k * 1.7 + 8) * .2, o = { tint: ft, dim: v, fy: y, mode: 'ABDIKM'.includes(id) ? 3 : 0 };
    if (SZ[c]) { stairs(kit, i, k, c, ft, i === 17 && { A: .82, K: .56 }[id]); continue; } if (id === 'C' && k > 21 && k < 25) continue; // клетки с шипами кладёт ловушка
    if (id === 'E') { kit.put(floorG('floor-wood-large-dark'), x, y, z, (i + k) % 2 * PI / 2, 1, { ...o, tint: '#a8b0a4' }); continue; } if (id === 'F' && k < 19) { kit.put(floorG('floor-wood-large'), x, y, z, PI / 2, 1, { ...o, tint: '#a8b0a0' }); continue; }
    if (id === 'G') { for (let q = 0; q < 4; q++) kit.put(floorG('floor-tile-small'), x + (q % 2 - .5) * 1.4, y, z + ((q / 2 | 0) - .5) * 1.4, 0, 1, { ...o, mode: 3, tint: (q + (q / 2 | 0)) % 2 ? '#cdb98e' : '#857a7c' }); continue; }
    if (id === 'J' && r() < .62 || id === 'S' || id === 'H' && r() < .5) { kit.put(floorG(r() < .3 ? 'floor-dirt-large-rocky' : 'floor-dirt-large'), x, y - .01, z, rot(), 1, o); continue; }
    const q = r(); if (q < .13 && !DG[c]) for (let a = 0; a < 4; a++) kit.put(floorG(r() < .55 ? 'floor-tile-small' : r() < .5 ? 'floor-tile-small-broken-a' : 'floor-tile-small-broken-b'), x + (a % 2 - .5) * 1.4, y, z + ((a / 2 | 0) - .5) * 1.4, rot(), 1, { ...o, dim: v * (.9 + r() * .2) }); else kit.put(floorG(q > .86 && edge(i, k) && !DG[c] ? 'floor-tile-large-rocks' : 'floor-tile-large'), x, y, z, rot(), 1, o);
  }
  await tick(.1);
  for (const w of walls) {
    const [, wt] = lookOf(w.r), o = { tint: wt, mode: 1, mx: w.x, mz: w.z, fy: w.y, dim: .94 + r() * .12 }, tint2 = { ...o, tint: '#ffffff', dim: 1 }; if (w.t === 'open') continue; const n = w.t === 'half' && !'AKM'.includes(w.r) || w.t === 'half' && r() < .5 ? r() : 1;
    if (w.t === 'arch' || w.t === 'gate') { kit.put('grave/arch', w.x, w.y, w.z, w.a, [1, 1, 1.35], { ...o, tint: '#b9b3bd' }); kit.put(tierG, w.x, w.y + 3.7, w.z, w.a, [1, .9, 1.2], tint2); continue; }
    if (w.t === 'crack') { kit.put(tierG, w.x, w.y + 3.7, w.z, w.a, 1, tint2); continue; }
    const kind = w.kind || (w.t === 'door' ? 'wall-doorway' : n < .07 ? 'wall-arched' : n < .15 ? 'wall-inset' : n < .19 ? 'wall-broken' : n < .27 ? 'wall-pillar' : 'wall'), s = w.t === 'diag' ? [Math.SQRT2, 1, 1] : 1; if (kind === 'wall-doorway') kit.put('dungeon/wall-doorway', w.x, w.y, w.z, w.a, 1, { ...o, without: 'wall_doorway_door' }); else kit.put(w.t === 'half' || w.t === 'diag' ? frontG(kind) : 'dungeon/' + kind, w.x, w.y, w.z, w.a, s, o);
    kit.put(w.t === 'diag' ? tierDG : tierG, w.x, w.y + 3.7, w.z, w.a, 1, tint2); if (w.t === 'half' && r() < .3) kit.mark(r() < .5 ? 'stain' : 'crack', w.x + Math.sin(w.a) * .26, w.z + Math.cos(w.a) * .26, [1.5 + r(), 1.3 + r() * .8], w.a, { rx: PI / 2, y: 1.2 + r() * .5, fy: w.y, mode: 2, mx: w.x, mz: w.z, a: .7, wall: wkey(w.x, w.z) });
  }
  for (const q of posts) { kit.put('dungeon/pillar', q.x, q.y, q.z, 0, [.97, 1, .97], { mode: 1, fy: q.y, tint: lookOf(q.r)[1] }); kit.put(postG, q.x, q.y + 3.7, q.z, 0, 1, { mode: 1, fy: q.y }); }
  // Скала: каждая клетка опускается целиком, когда мешает камере
  const cells = new Map(), dark = new THREE.Color('#1a1922'), lite = new THREE.Color('#3a3644'); rockQuads((P, i, k) => { const id = i + ',' + k; if (!cells.has(id)) cells.set(id, { i, k, T: [] }); const T = cells.get(id).T; for (let q = 2; q < P.length; q++) T.push(P[0], P[q - 1], P[q]); });
  for (const { i, k, T } of cells.values()) { const n = T.length, P = new Float32Array(n * 3), K = new Float32Array(n * 4), g = new THREE.BufferGeometry(); T.forEach((v, q) => { P.set([v[0] - cx(i), v[1], v[2] - cx(k)], q * 3); const t = clamp(noise(v[0] * .9 + 30, v[2] * .9 + 30) * 1.3 - .25) * clamp(v[3] / 2); K.set([lerp(dark.r, lite.r, t), lerp(dark.g, lite.g, t), lerp(dark.b, lite.b, t), 1], q * 4); }); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 4)); g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(n), 1)); g.computeVertexNormals(); const c = clamp(k, 0, N - 1) * N + clamp(i, 0, N - 1); kit.put(g, cx(i), 0, cx(k), 0, 1, { mode: 1, fy: HT[c] }); }
  await tick(.25);
}
// Лестница: ступени по 0.2 м на наклонной клетке. Внутренний угол темнее, край светлее, иначе сверху ступеней не видно. carpet: яркость дорожки
const treadG = {}, tread = (key, up, g) => treadG[key + up] ??= (() => { const o = trim(key + up, g(), (x, y, z, nx, ny) => ny > -.5 && Math.abs(nx) < .9), P = o.attributes.position.array, K = o.attributes.color.array; for (let i = 0; i < P.length / 3; i++) { const f = lerp(1.14, .5, clamp(P[i * 3 + 2] * up / .52 + .5) ** 1.5); for (let h = 0; h < 3; h++) K[i * 4 + h] *= f; } return o; })();
function stairs(kit, i, k, c, tint, carpet) {
  const s = SZ[c], up = Math.sign(s), n = Math.max(1, Math.round(Math.abs(s) * C / .2)), d = C / n, x = cx(i), z0 = k * C - N * C / 2, step = tread('step', up, () => p(geo.box(C + .04, .5, .52, .05), '#8d8791', [0, 0, 0], [0, 0, 0], [1, 1, 1], { top: '#a9a2a8' })), run = tread('run', up, () => merge([p(geo.box(2.1, .5, .54, .03), '#7a1822', [0, 0, 0], undefined, [1, 1, 1], { top: '#a42832' }), ...[-1, 1].map(q => p(geo.box(.1, .5, .55, .02), '#a87828', [q * .92, .012, 0], undefined, [1, 1, 1], { top: '#e0ae48' }))]));
  for (let q = 0; q < n; q++) { const z = z0 + (q + .5) * d, y = HT[c] + s * (z - cx(k)); kit.put(step, x, y - .22, z, 0, [1, 1, d / .5], { tint, fy: y, dim: .96 + noise(i * 3 + q, k * 5) * .12 }); if (carpet) kit.put(run, x, y - .19, z, 0, [1, 1, d / .5], { fy: y, dim: carpet * (.95 + noise(q * 3, k * 5) * .1) }); }
}
export { wallAt, sticker };
