// Убирает из assets/*.glb предметы и движения, которые код игры не зовёт. Зависимостей нет.
//   node tools/prune-assets.mjs          посмотреть, что лишнее
//   node tools/prune-assets.mjs --write  переписать файлы
// Имена ищутся в строках src/**/*.js. Строка на «-» или «_» в конце считается началом имени: 'bone-' + x оставит все bone-*.
import fs from 'fs'; import path from 'path';
const ROOT = path.resolve(import.meta.dirname, '..'), WRITE = process.argv.includes('--write'), A = path.join(ROOT, 'assets');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const names = new Set(), pre = new Set();
for (const f of walk(path.join(ROOT, 'src')).filter(f => f.endsWith('.js'))) for (const m of fs.readFileSync(f, 'utf8').matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) {
  const s = m[1] ?? m[2] ?? m[3]; for (const w of s.split(/[\s,|:]+/)) { const t = w.split('/').pop(); if (t.includes('${')) { const p = t.slice(0, t.indexOf('${')); if (p.length > 2) pre.add(p); } else if (/[-_]$/.test(t) && t.length > 2) pre.add(t); else names.add(t); }
}
const used = n => names.has(n) || [...pre].some(p => n.startsWith(p));
const SZ = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, BY = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
function read(f) { const b = fs.readFileSync(f), l = b.readUInt32LE(12); return { j: JSON.parse(b.subarray(20, 20 + l).toString('utf8')), bin: b.subarray(28 + l) }; }
// Собрать файл заново только из того, на что ещё есть ссылки
function pack({ j, bin }) {
  const map = (L, keep) => { const m = new Map(); const out = (L || []).filter((x, i) => keep.has(i) && (m.set(i, m.size), true)); return [out, m]; };
  const kn = new Set(), go = i => { if (kn.has(i)) return; kn.add(i); for (const c of j.nodes[i].children || []) go(c); }; for (const s of j.scenes) s.nodes.forEach(go); for (const s of j.skins || []) s.joints.forEach(q => kn.add(q));
  const km = new Set([...kn].map(i => j.nodes[i].mesh).filter(m => m !== undefined)), [nodes, N] = map(j.nodes, kn), [meshes, M] = map(j.meshes, km), ka = new Set();
  for (const m of meshes) for (const p of m.primitives) { Object.values(p.attributes).forEach(a => ka.add(a)); if (p.indices !== undefined) ka.add(p.indices); } for (const s of j.skins || []) if (s.inverseBindMatrices !== undefined) ka.add(s.inverseBindMatrices);
  for (const a of j.animations || []) { const ks = new Set(a.channels.map(c => c.sampler)), [S, sm] = map(a.samplers, ks); a.samplers = S; a.channels = a.channels.map(c => ({ ...c, sampler: sm.get(c.sampler), target: { ...c.target, node: N.get(c.target.node) } })); for (const s of S) { ka.add(s.input); ka.add(s.output); } }
  const [acc, C] = map(j.accessors, ka), bufs = [], views = []; let off = 0;
  const vert = new Set(meshes.flatMap(m => m.primitives.flatMap(p => Object.values(p.attributes))));
  j.accessors.forEach((a, i) => { if (!ka.has(i)) return; const v = j.bufferViews[a.bufferView], es = SZ[a.type] * BY[a.componentType], st = v.byteStride || es, o = (v.byteOffset || 0) + (a.byteOffset || 0), ns = vert.has(i) ? (es + 3) & ~3 : es, b = Buffer.alloc((ns * a.count + 3) & ~3); for (let k = 0; k < a.count; k++) bin.copy(b, k * ns, o + k * st, o + k * st + es); views.push({ buffer: 0, byteOffset: off, byteLength: ns * a.count, ...(ns !== es ? { byteStride: ns } : {}) }); a.bufferView = views.length - 1; delete a.byteOffset; bufs.push(b); off += b.length; });
  for (const n of nodes) { if (n.children) n.children = n.children.map(c => N.get(c)); if (n.mesh !== undefined) n.mesh = M.get(n.mesh); } for (const s of j.scenes) s.nodes = s.nodes.map(i => N.get(i)); for (const s of j.skins || []) { s.joints = s.joints.map(i => N.get(i)); if (s.skeleton !== undefined) s.skeleton = N.get(s.skeleton); if (s.inverseBindMatrices !== undefined) s.inverseBindMatrices = C.get(s.inverseBindMatrices); }
  for (const m of meshes) for (const p of m.primitives) { for (const k in p.attributes) p.attributes[k] = C.get(p.attributes[k]); if (p.indices !== undefined) p.indices = C.get(p.indices); } for (const a of j.animations || []) for (const s of a.samplers) { s.input = C.get(s.input); s.output = C.get(s.output); }
  Object.assign(j, { nodes, accessors: acc, bufferViews: views, buffers: [{ byteLength: off }] }); if (meshes.length) j.meshes = meshes; else delete j.meshes; let t = Buffer.from(JSON.stringify(j)); t = Buffer.concat([t, Buffer.alloc((4 - t.length % 4) % 4, 32)]); const body = Buffer.concat(bufs), h = Buffer.alloc(20), h2 = Buffer.alloc(8);
  h.writeUInt32LE(0x46546C67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + t.length + body.length, 8); h.writeUInt32LE(t.length, 12); h.writeUInt32LE(0x4E4F534A, 16); h2.writeUInt32LE(body.length, 0); h2.writeUInt32LE(0x004E4942, 4); return Buffer.concat([h, t, h2, body]);
}
let was = 0, now = 0;
for (const f of walk(A).filter(f => f.endsWith('.glb'))) {
  const g = read(f), { j } = g, size = fs.statSync(f).size, drop = []; if (!j.skins) { const L = j.scenes[0].nodes, prop = !j.animations; if (prop) j.scenes[0].nodes = L.filter(i => used(j.nodes[i].name) || (drop.push(j.nodes[i].name), false)); }
  if (j.animations) j.animations = j.animations.filter(a => used(a.name) || (drop.push(a.name), false)); const o = pack(g); was += size; now += o.length; console.log(path.relative(A, f).padEnd(26), (size / 1024).toFixed(0).padStart(5), '→', (o.length / 1024).toFixed(0).padStart(5), 'КБ', drop.length ? '  лишнее ' + drop.length + ': ' + drop.join(' ').slice(0, 150) : ''); if (WRITE) fs.writeFileSync(f, o);
}
console.log('всего', (was / 1048576).toFixed(1), '→', (now / 1048576).toFixed(1), 'МБ', WRITE ? 'записано' : '(проба, файлы не тронуты)');
