// Загрузка моделей: свой разбор GLB (только то, что кладёт tools/build-assets.mjs), предметы, скелеты, клипы
import { THREE, mat } from './core.js';

const TY = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NM = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const clean = n => (n || '').replace(/[\s.[\]:/]/g, ''), lin = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }

function parse(buf) {
  const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('не GLB'); const jl = dv.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), bo = 28 + jl, memo = {};
  // float=true: значения приведены к обычным числам
  const acc = (i, float = true) => memo[i + '' + float] ??= (() => {
    const a = j.accessors[i], n = TY[a.type], A = CT[a.componentType], bv = j.bufferViews[a.bufferView], es = A.BYTES_PER_ELEMENT, st = bv.byteStride || es * n, off = bo + (bv.byteOffset || 0) + (a.byteOffset || 0), d = a.normalized && float ? NM[a.componentType] : 1, out = new (float ? Float32Array : A)(a.count * n);
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = dv[get](off + k * st + c * es, true) / d; return out;
  })();
  return { j, acc, geo: {} };
}
const files = {}, raw = {};
// Модель лежит как x.glb или, в артефакте claude.ai, как x.glb.json: строка base64, внутри gzip. Там .glb не отдают по публичной ссылке, а сжатые ещё и втрое легче.
// Такие файлы делает tools/build-artifact.mjs. Первым пробуем вид, который тут ожидаем, потом другой
const ENDS = window.claude ? ['.json', ''] : ['', '.json'];
async function bytes(path) {
  for (const end of ENDS) {
    const r = await fetch(path + end).catch(() => null); if (!r?.ok) continue; if (!end) return r.arrayBuffer();
    const s = atob(await r.json()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u[0] === 31 && u[1] === 139 ? new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : u.buffer;
  }
  throw new Error('Нет файла ' + path);
}
export const loadGlb = path => files[path] ??= bytes(path).then(b => raw[path] = parse(b)).catch(e => { delete files[path]; throw e; });

const local = n => new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1])));
// ---------- геометрия: position, normal, color(rgb линейный, a=0 светится), sway либо uv + кости
function primGeo(g, p, skin) {
  const key = [p.attributes.POSITION, p.indices, p.attributes.COLOR_0, skin].join('_'); if (g.geo[key]) return g.geo[key]; const a = p.attributes, o = new THREE.BufferGeometry(), set = (k, arr, n) => o.setAttribute(k, new THREE.BufferAttribute(arr, n)), n = g.j.accessors[a.POSITION].count;
  set('position', g.acc(a.POSITION), 3); set('normal', g.acc(a.NORMAL), 3);
  if (a.COLOR_0 !== undefined) { const c = g.acc(a.COLOR_0, false), f = new Float32Array(n * 4); for (let i = 0; i < n; i++) { f[i * 4] = lin[c[i * 4]]; f[i * 4 + 1] = lin[c[i * 4 + 1]]; f[i * 4 + 2] = lin[c[i * 4 + 2]]; f[i * 4 + 3] = c[i * 4 + 3] / 255; } set('color', f, 4); }
  if (a.TEXCOORD_0 !== undefined) set('uv', g.acc(a.TEXCOORD_0), 2);
  if (skin) { set('skinIndex', Uint16Array.from(g.acc(a.JOINTS_0, false)), 4); const w = g.acc(a.WEIGHTS_0).slice(); for (let i = 0; i < w.length; i += 4) { const s = w[i] + w[i + 1] + w[i + 2] + w[i + 3] || 1; for (let k = 0; k < 4; k++) w[i + k] /= s; } set('skinWeight', w, 4); } else set('sway', new Float32Array(n), 1);
  if (p.indices !== undefined) { const ix = g.acc(p.indices, false); o.setIndex(new THREE.BufferAttribute(ix instanceof Uint8Array ? Uint16Array.from(ix) : ix, 1)); }
  o.computeBoundingSphere(); return g.geo[key] = o;
}
// Весь персонаж одной сеткой (глаза отдельно, они светятся): меньше вызовов отрисовки. Шапки и рога, висящие на кости, становятся частью тела. hide: какие детали не брать
function fused(g, hide) {
  const memo = g.fused ??= {}, key = String(hide || ''); if (memo[key]) return memo[key]; const { j } = g, sk = j.skins[0], up = {}, ibm = g.acc(sk.inverseBindMatrices), sets = {}; j.nodes.forEach((n, i) => { for (const c of n.children || []) up[c] = i; });
  j.nodes.forEach((n, i) => { if (n.mesh === undefined || hide?.test(clean(n.name))) return; for (const p of j.meshes[n.mesh].primitives) {
    let ge; if (n.skin !== undefined) ge = primGeo(g, p, true); else { let k = i, w = local(n); while (up[k] !== undefined && !sk.joints.includes(k = up[k])) w = local(j.nodes[k]).multiply(w); const q = Math.max(0, sk.joints.indexOf(k)); ge = primGeo(g, p).clone().applyMatrix4(new THREE.Matrix4().fromArray(ibm, q * 16).invert().multiply(w)); const c = ge.attributes.position.count, I = new Uint16Array(c * 4), W = new Float32Array(c * 4); for (let v = 0; v < c; v++) { I[v * 4] = q; W[v * 4] = 1; } ge.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); ge.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); }
    const mn = j.materials?.[p.material]?.name || ''; (sets[/glow/i.test(mn) ? 'Glow' : mn] ??= []).push(ge);
  } });
  return memo[key] = Object.entries(sets).map(([mn, L]) => [mn, L.length === 1 ? L[0] : joinSkinned(L)]);
}
function joinSkinned(L) { const o = new THREE.BufferGeometry(); let ni = 0, b = 0, q = 0; for (const k of ['position', 'normal', 'uv', 'color', 'skinIndex', 'skinWeight']) { if (!L.every(g => g.attributes[k])) continue; const A = L.map(g => g.attributes[k]), a = new A[0].array.constructor(A.reduce((n, x) => n + x.array.length, 0)); let i = 0; for (const x of A) { a.set(x.array, i); i += x.array.length; } o.setAttribute(k, new THREE.BufferAttribute(a, A[0].itemSize)); } for (const g of L) ni += g.index.count; const I = new Uint16Array(ni); for (const g of L) { for (const v of g.index.array) I[q++] = v + b; b += g.attributes.position.count; } o.setIndex(new THREE.BufferAttribute(I, 1)); return o; }
// Скелет заново при каждом вызове: геометрия общая, кости свои
export function instance(g, material, hide) {
  const { j } = g, joints = new Set(j.skins[0].joints), N = j.nodes.map((n, i) => { const o = joints.has(i) ? new THREE.Bone() : new THREE.Object3D(); o.name = clean(n.name); if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale); return o; });
  j.nodes.forEach((n, i) => { for (const c of n.children || []) N[i].add(N[c]); }); const root = new THREE.Object3D(); for (const r of j.scenes[0].nodes) root.add(N[r]); root.updateMatrixWorld(true);
  const m = g.acc(j.skins[0].inverseBindMatrices), J = j.skins[0].joints, skel = new THREE.Skeleton(J.map(i => N[i]), J.map((_, k) => new THREE.Matrix4().fromArray(m, k * 16))), box = new THREE.Box3(), v = new THREE.Vector3(); for (const i of J) box.expandByPoint(v.setFromMatrixPosition(N[i].matrixWorld)); const ball = box.getBoundingSphere(new THREE.Sphere()); ball.radius *= 1.9; // с запасом на выпады и прыжки
  const meshes = fused(g, hide).map(([mn, ge]) => { const glow = mn === 'Glow', o = new THREE.SkinnedMesh(ge, material(mn)); o.name = mn; o.castShadow = o.receiveShadow = !glow; o.boundingSphere = ball.clone(); o.bind(skel, new THREE.Matrix4()); root.add(o); return o; }); return { root, meshes, nodes: N };
}
// Клипы: Map имя → AnimationClip. Лишние дорожки (масштаб 1, неподвижные позиции) выброшены
export function clips(g) {
  if (g.clips) return g.clips; const { j } = g, out = new Map(), P = { translation: 'position', rotation: 'quaternion', scale: 'scale' };
  for (const a of j.animations || []) {
    const tr = []; for (const c of a.channels) {
      const s = a.samplers[c.sampler], n = j.nodes[c.target.node], path = P[c.target.path]; if (!path) continue; const v = g.acc(s.output), t = g.acc(s.input), k = path === 'quaternion' ? 4 : 3, rest = path === 'scale' ? n.scale || [1, 1, 1] : path === 'position' ? n.translation || [0, 0, 0] : null;
      if (rest && v.every((x, i) => Math.abs(x - rest[i % k]) < 1e-3)) continue; tr.push(new (k === 4 ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack)(clean(n.name) + '.' + path, t, v, s.interpolation === 'STEP' ? THREE.InterpolateDiscrete : THREE.InterpolateLinear));
    }
    out.set(a.name, new THREE.AnimationClip(a.name, -1, tr));
  }
  return g.clips = out;
}

// ---------- наборы предметов: weapons, items, town, dungeon, grave
const items = {}, cache = {};
export const need = (...packs) => Promise.all(packs.map(async k => { const g = await loadGlb(`assets/${k}.glb`); for (const i of g.j.scenes[0].nodes) { const n = g.j.nodes[i].name; items[n] ??= [g, i]; items[k + '/' + n] = [g, i]; } }));
export const hasProp = n => !!items[n];
function walk(g, i, f, m = new THREE.Matrix4(), skip) { const n = g.j.nodes[i], w = m.clone().multiply(local(n)); if (skip?.(n)) return; f(n, w); for (const c of n.children || []) walk(g, c, f, w, skip); }
// Готовая геометрия предмета в метрах, цвет в вершинах. without: имя вложенной детали, которую не брать (крышка, дверь)
export function prop(name, without) {
  const key = name + '|' + (without || ''); if (cache[key]) return cache[key]; const it = items[name]; if (!it) throw new Error('Нет модели ' + name); const [g, i] = it, L = [];
  walk(g, i, (n, w) => { if (n.mesh !== undefined) for (const p of g.j.meshes[n.mesh].primitives) L.push(primGeo(g, p).clone().applyMatrix4(w)); }, undefined, without && (n => n.name === without)); return cache[key] = join(L);
}
// Подвижная деталь (крышка, дверь, крылья мельницы): { geo вокруг петли, pos }. hinge: где петля, в долях габарита; [.5,0,0] = низ у задней стенки
export function part(name, child, hinge = [.5, .5, .5]) {
  const key = name + '>' + child + hinge; if (cache[key]) return cache[key]; const [g, i] = items[name], L = []; const sub = (k, m) => walk(g, k, (n, w) => { if (n.mesh !== undefined) for (const p of g.j.meshes[n.mesh].primitives) L.push(primGeo(g, p).clone().applyMatrix4(w)); }, m);
  const find = (k, m) => { const n = g.j.nodes[k]; if (n.name === child) { sub(k, m); return; } const w = m.clone().multiply(local(n)); for (const c of n.children || []) find(c, w); }; find(i, new THREE.Matrix4()); if (!L.length) throw new Error(`Нет детали ${child} в ${name}`);
  const geo = join(L).clone(); geo.computeBoundingBox(); const b = geo.boundingBox, pos = new THREE.Vector3(b.min.x + (b.max.x - b.min.x) * hinge[0], b.min.y + (b.max.y - b.min.y) * hinge[1], b.min.z + (b.max.z - b.min.z) * hinge[2]); geo.translate(-pos.x, -pos.y, -pos.z); geo.computeBoundingSphere(); return cache[key] = { geo, pos };
}
export function join(L) { // склейка геометрий одного вида
  if (L.length === 1) return L[0]; let nv = 0, ni = 0; for (const g of L) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; } const o = new THREE.BufferGeometry(), I = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
  for (const [k, n] of [['position', 3], ['normal', 3], ['color', 4], ['sway', 1]]) { const a = new Float32Array(nv * n); let q = 0; for (const g of L) { a.set(g.attributes[k].array, q); q += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(a, n)); }
  let b = 0, q = 0; for (const g of L) { const c = g.attributes.position.count; if (g.index) for (let i = 0; i < g.index.count; i++) I[q++] = g.index.array[i] + b; else for (let i = 0; i < c; i++) I[q++] = i + b; b += c; } o.setIndex(new THREE.BufferAttribute(I, 1)); o.computeBoundingSphere(); return o;
}
let shared, faded; export const propMat = () => shared ??= mat({}); // общий материал предметов
export const fadeMat = () => faded ??= mat({ fade: true }); // для стен и домов: дырявится, когда заслоняет героя
export function propMesh(name, m = propMat(), without) { const o = new THREE.Mesh(prop(name, without), m); o.castShadow = o.receiveShadow = true; o.name = name; return o; }

// ---------- Batch: сотни неподвижных предметов несколькими вызовами отрисовки (по клеткам, чтобы отсекались камерой)
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();
export class Batch {
  constructor(cell = 20) { this.cell = cell; this.map = new Map(); }
  // what: имя предмета или геометрия (в формате prop/merge); s: число или [x,y,z]; tint: домножает цвет
  add(what, x, y, z, ry = 0, s = 1, { rx = 0, rz = 0, tint, without } = {}) {
    const g = (typeof what === 'string' ? prop(what, without) : what).clone(), S = Array.isArray(s) ? s : [s, s, s]; g.applyMatrix4(_m.compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(...S)));
    if (tint) { _c.set(tint); const a = g.attributes.color.array; for (let i = 0; i < a.length; i += 4) { a[i] *= _c.r; a[i + 1] *= _c.g; a[i + 2] *= _c.b; } }
    const k = Math.floor(x / this.cell) + ',' + Math.floor(z / this.cell); if (!this.map.has(k)) this.map.set(k, []); this.map.get(k).push(g); return this;
  }
  build(parent, m = propMat(), { cast = true, receive = true } = {}) { const out = []; for (const L of this.map.values()) { const o = new THREE.Mesh(join(L), m); o.castShadow = cast; o.receiveShadow = receive; parent.add(o); out.push(o); } this.map.clear(); return out; }
}

// ---------- текстуры
const tx = {}, TL = new THREE.TextureLoader();
export const texture = path => tx[path] ??= (() => { const t = TL.load(path); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; })();
export const loadTexture = path => new Promise(r => { if (tx[path]?.image?.complete) return r(tx[path]); const t = texture(path); if (t.image?.complete) r(t); else { const L = new Image(); L.onload = L.onerror = () => r(t); L.src = path; } });
