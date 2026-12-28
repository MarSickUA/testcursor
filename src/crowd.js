// Толпа: много персонажей со скелетом одной сеткой. Один вызов отрисовки на всех и ещё один на тени.
// Скелеты у каждого свои (Rig двигает кости как обычно), общие только сетка, материал и текстура со всеми палитрами.
// Подробность у каждого своя: вблизи полная модель, дальше упрощённая. Меняется перестановкой индексов, без новых сеток
import { THREE, mat } from './core.js';
import { texture } from './assets.js';

const GRID = 4, W = 256, _v = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), U16 = (a, n) => new THREE.BufferAttribute(a, n, true);
// Палитры в одну картинку 4×4. Последняя клетка белая: для вещей, у которых цвет в вершинах
function atlas(paths) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = GRID * W; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); paths.forEach((p, i) => { const im = texture(`assets/${p}.png`).image; if (im) x.drawImage(im, i % GRID * W, (i / GRID | 0) * W, W, W); });
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
}
// Место под ещё k вершин: сколько их даст упрощение, заранее не угадать, а запись мимо массива рвёт сетку
const VERT = { pos: 3, nor: 3, uv: 2, col: 4, si: 4, sw: 4 };
function room(A, k) { if (A.n + k <= A.cap) return; A.cap = Math.ceil((A.n + k) * 1.3); for (const q in VERT) { const a = new A[q].constructor(A.cap * VERT[q]); a.set(A[q]); A[q] = a; } }
// Выбросить вершины, на которые никто не ссылается (исходники упрощённых моделей)
function pack(A, lists) {
  const to = new Int32Array(A.n).fill(-1); let n = 0; for (const L of lists) for (let i = 0; i < L.length; i++) { const v = L[i]; if (to[v] < 0) to[v] = n++; L[i] = to[v]; }
  for (const q in VERT) { const k = VERT[q], a = new A[q].constructor(n * k); for (let v = 0; v < A.n; v++) if (to[v] >= 0) for (let c = 0; c < k; c++) a[to[v] * k + c] = A[q][v * k + c]; A[q] = a; } return n;
}
// Упрощение: вершины одной клетки пространства сходятся в точку, схлопнувшиеся треугольники выпадают. Цвет и излом граней сохраняются
// head: номер кости головы, fine: во сколько раз там мельче клетка, чтобы не поплыли глаза и брови
function simplify(A, from, to, I, size, head, fine = 1) {
  room(A, to - from); const key = new Map(), clus = new Uint32Array(to - from), rep = [], sum = [], at = new Map(), out = [], map = new Uint32Array(to - from), base = A.n; let nc = 0;
  for (let i = from; i < to; i++) { let b = 0; for (let k = 1; k < 4; k++) if (A.sw[i * 4 + k] > A.sw[i * 4 + b]) b = k; const cell = A.si[i * 4 + b] === head ? size * fine : size, k = (Math.floor(A.pos[i * 3] / cell) + 256) + (Math.floor(A.pos[i * 3 + 1] / cell) + 256) * 512 + (Math.floor(A.pos[i * 3 + 2] / cell) + 256) * 262144 + A.si[i * 4 + b] * 134217728; let c = key.get(k); if (c === undefined) { key.set(k, c = nc++); rep.push(i); sum.push(0, 0, 0, 0); } clus[i - from] = c; sum[c * 4] += A.pos[i * 3]; sum[c * 4 + 1] += A.pos[i * 3 + 1]; sum[c * 4 + 2] += A.pos[i * 3 + 2]; sum[c * 4 + 3]++; }
  for (let i = from; i < to; i++) {
    const c = clus[i - from], x = A.nor[i * 3], y = A.nor[i * 3 + 1], z = A.nor[i * 3 + 2], ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z), d = ax > ay && ax > az ? x > 0 ? 0 : 1 : ay > az ? y > 0 ? 2 : 3 : z > 0 ? 4 : 5, k = (c * 6 + d) * 4096 + Math.floor(A.uv[i * 2] * 64) * 64 + Math.floor(A.uv[i * 2 + 1] * 64); let v = at.get(k);
    if (v === undefined) { v = A.n++; at.set(k, v); const r = rep[c], s = sum[c * 4 + 3]; for (let q = 0; q < 3; q++) { A.pos[v * 3 + q] = sum[c * 4 + q] / s; A.nor[v * 3 + q] = 0; } A.uv[v * 2] = A.uv[i * 2]; A.uv[v * 2 + 1] = A.uv[i * 2 + 1]; for (let q = 0; q < 4; q++) { A.col[v * 4 + q] = A.col[i * 4 + q]; A.si[v * 4 + q] = A.si[r * 4 + q]; A.sw[v * 4 + q] = A.sw[r * 4 + q]; } } A.nor[v * 3] += x; A.nor[v * 3 + 1] += y; A.nor[v * 3 + 2] += z; map[i - from] = v;
  }
  for (let v = base; v < A.n; v++) { const l = Math.hypot(A.nor[v * 3], A.nor[v * 3 + 1], A.nor[v * 3 + 2]) || 1; for (let q = 0; q < 3; q++) A.nor[v * 3 + q] /= l; }
  for (let i = 0; i < I.length; i += 3) { const a = I[i] - from, b = I[i + 1] - from, c = I[i + 2] - from; if (clus[a] !== clus[b] && clus[b] !== clus[c] && clus[a] !== clus[c]) out.push(map[a], map[b], map[c]); } return new Uint32Array(out);
}

// list: [{R: Rig, tex: палитра, hold: {r|l: [геометрия, поворот, сдвиг, размер]}}]. Сетки самих Rig убираются, остаются кости
export class Crowd {
  constructor(parent, list, ball) {
    const pals = [...new Set(list.map(q => q.tex))], bones = [], inv = [], all = list.map(q => { const o = q.R.meshes[0], L = [{ g: o.geometry, off: bones.length, pal: pals.indexOf(q.tex), head: bones.length + o.skeleton.bones.indexOf(q.R.bones.head) }]; bones.push(...o.skeleton.bones); inv.push(...o.skeleton.boneInverses); for (const s in q.hold || {}) { const [g, r = [0, 0, 0], p = [0, 0, 0], k = 1] = q.hold[s], u = q.R.unit * k; L.push({ g, slot: bones.length, m: new THREE.Matrix4().compose(new THREE.Vector3(...p).multiplyScalar(q.R.unit), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(u, u, u)) }); bones.push(q.R.bones['handslot' + s]); inv.push(new THREE.Matrix4()); } for (const m of q.R.meshes) m.removeFromParent(); return L; });
    let n = 0; for (const L of all) for (const q of L) n += q.g.attributes.position.count; n = Math.ceil(n * 2.8); const A = { n: 0, cap: n, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(n * 2), col: new Uint16Array(n * 4), si: new Uint16Array(n * 4), sw: new Uint16Array(n * 4) }, wu = (GRID * GRID - 1) % GRID, wv = GRID - 1;
    this.parts = all.map(L => { // у каждого: body и item, по три уровня подробности и четвёртый для тени
      const P = { body: [], item: [], lod: -1, item0: true }; for (const q of L) {
        const { position: a, normal: b, uv, color: c, skinIndex: si, skinWeight: sw } = q.g.attributes, from = A.n, cnt = a.count; if (q.m) _q.setFromRotationMatrix(new THREE.Matrix4().extractRotation(q.m)); let lo = 1e9, hi = -1e9;
        for (let i = 0; i < cnt; i++) { const v = from + i; _v.fromBufferAttribute(a, i); _n.fromBufferAttribute(b, i); if (q.m) { _v.applyMatrix4(q.m); _n.applyQuaternion(_q); } _v.toArray(A.pos, v * 3); _n.toArray(A.nor, v * 3); lo = Math.min(lo, _v.y); hi = Math.max(hi, _v.y); if (q.m) { A.uv[v * 2] = (wu + .5) / GRID; A.uv[v * 2 + 1] = (wv + .5) / GRID; for (let k = 0; k < 4; k++) A.col[v * 4 + k] = Math.min(1, c.getComponent(i, k)) * 65535; A.si[v * 4] = q.slot; A.sw[v * 4] = 65535; } else { const e = .5 / W; A.uv[v * 2] = (q.pal % GRID + Math.min(1 - e, Math.max(e, uv.getX(i)))) / GRID; A.uv[v * 2 + 1] = ((q.pal / GRID | 0) + Math.min(1 - e, Math.max(e, uv.getY(i)))) / GRID; for (let k = 0; k < 4; k++) { A.col[v * 4 + k] = 65535; A.si[v * 4 + k] = si.getComponent(i, k) + q.off; A.sw[v * 4 + k] = sw.getComponent(i, k) * 65535; } } }
        A.n += cnt; const I = q.g.index ? Uint32Array.from(q.g.index.array, i => i + from) : Uint32Array.from({ length: cnt }, (_, i) => i + from), H = hi - lo, s = (k, f) => q.m ? I : simplify(A, from, from + cnt, I, H / k, q.head, f); P[q.m ? 'item' : 'body'].push([I.length > 15000 ? s(44, .3) : I, s(19, .62), s(11.5, .85), s(8.5)]);
      } return P;
    });
    const N = pack(A, new Set(this.parts.flatMap(P => [...P.body, ...P.item].flat()))), g = this.g = new THREE.BufferGeometry(), max = this.parts.reduce((s, P) => s + [...P.body, ...P.item].reduce((s, q) => s + Math.max(q[0].length, q[1].length) + q[3].length, 0), 0); g.setAttribute('position', new THREE.BufferAttribute(A.pos.slice(0, N * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(A.nor.slice(0, N * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(A.uv.slice(0, N * 2), 2)); g.setAttribute('color', U16(A.col.slice(0, N * 4), 4)); g.setAttribute('skinIndex', new THREE.BufferAttribute(A.si.slice(0, N * 4), 4)); g.setAttribute('skinWeight', U16(A.sw.slice(0, N * 4), 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(max), 1).setUsage(THREE.DynamicDrawUsage)); g.boundingSphere = ball;
    this.map = atlas(pals); this.m = mat({ map: this.map, vertexColors: true, soft: .35, rim: 1.15 }); const o = this.mesh = new THREE.SkinnedMesh(g, this.m); o.name = 'Жители'; o.castShadow = o.receiveShadow = true; o.boundingSphere = ball; o.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4()); parent.add(o);
    o.onBeforeShadow = () => g.setDrawRange(this.sa, this.sn); o.onAfterShadow = () => g.setDrawRange(0, this.sa); this.sa = this.sn = 0; g.setDrawRange(0, 0); this.dirty = true;
  }
  // l: 0 полная модель, 1 проще, 2 совсем просто, -1 не рисовать; item: рисовать ли вещи в руках
  lod(i, l, item) { const P = this.parts[i]; if (P.lod !== l || P.item0 !== item) { P.lod = l; P.item0 = item; this.dirty = true; } }
  flush() {
    if (!this.dirty) return; this.dirty = false; const X = this.g.index, a = X.array; let n = 0; const put = q => { a.set(q, n); n += q.length; }; for (const P of this.parts) if (P.lod >= 0) { for (const q of P.body) put(q[P.lod]); if (P.item0) for (const q of P.item) put(q[P.lod]); } this.sa = n; for (const P of this.parts) if (P.lod >= 0) { for (const q of P.body) put(q[3]); if (P.item0) for (const q of P.item) put(q[3]); } this.sn = n - this.sa; X.clearUpdateRanges(); X.addUpdateRange(0, n); X.needsUpdate = true; this.g.setDrawRange(0, this.sa); this.mesh.visible = n > 0;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.skeleton.dispose(); this.g.dispose(); this.m.dispose(); this.map.dispose(); }
}
