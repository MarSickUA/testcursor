// Ресурсы на земле: деревья, камни, руда, кусты. Рисуются инстансами вокруг героя
import { THREE, G, dist2, mat } from './core.js';
import { S } from './data.js';
import { NODE_GEO } from './flora.js';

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
export const MATS = { tree: () => mat({ wind: true, fade: true, soft: .3 }), rock: () => mat({ fade: true }), crystal: () => mat({ emissive: '#7a48e0', emissiveIntensity: .55 }) };
const mats = {}, geos = {}; export const kindGeo = k => geos[k] ??= (KIND[k].geo || NODE_GEO[k])(); export const kindMat = k => mats[KIND[k].m] ??= MATS[KIND[k].m]();

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), hk = (x, z) => (x + 400 >> 3) * 1000 + (z + 400 >> 3);
export class Field {
  // key: где в сохранении лежат срубленные ('' у первого острова)
  constructor(zone) { this.zone = zone; this.list = []; this.hash = new Map(); this.im = {}; this.lx = 1e9; this.lz = 1e9; this.shaking = []; }
  get gone() { return this.zone.id === 'isle' ? S.gone : (S.goneZ[this.zone.id] ??= {}); }
  add(kind, x, z, s = 1, rot = 0) { const n = { id: this.list.length, kind, x, z, y: this.zone.heightAt(x, z), s, rot, hp: KIND[kind].hp, alive: true, sh: 0, slot: -1 }; this.list.push(n); const k = hk(x, z); if (!this.hash.has(k)) this.hash.set(k, []); this.hash.get(k).push(n); return n; }
  near(x, z, r, f) { for (let a = x - r; a < x + r + 8; a += 8) for (let b = z - r; b < z + r + 8; b += 8) { const l = this.hash.get(hk(a, b)); if (l) for (const n of l) if (n.alive) f(n); } }
  build() { for (const k of new Set(this.list.map(n => n.kind))) { const K = KIND[k], im = new THREE.InstancedMesh(kindGeo(k), kindMat(k), K.cap); im.castShadow = K.cast ?? !!K.r; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; this.zone.group.add(im); this.im[k] = im; } }
  matrix(n) { _e.set(Math.sin(n.sh * 40) * n.sh * .12, n.rot, Math.cos(n.sh * 34) * n.sh * .12); return _m.compose(_v.set(n.x, n.y - .05, n.z), _q.setFromEuler(_e), _s.setScalar(n.s * (n.grow ?? 1))); }
  shake(n) { n.sh = .35; if (!this.shaking.includes(n)) this.shaking.push(n); }
  update(dt, x, z) {
    if (dist2(x, z, this.lx, this.lz) > 5) {
      this.lx = x; this.lz = z; const cnt = {}, R = G.low ? 75 : 120; for (const k in this.im) cnt[k] = 0;
      for (const n of this.list) { n.slot = -1; if (!n.alive) continue; const d = dist2(n.x, n.z, x, z), K = KIND[n.kind]; if (d > (K.r ? R : 48) || cnt[n.kind] >= K.cap) continue; n.slot = cnt[n.kind]++; this.im[n.kind].setMatrixAt(n.slot, this.matrix(n)); }
      for (const k in this.im) { this.im[k].count = cnt[k]; this.im[k].instanceMatrix.needsUpdate = true; }
    }
    if (this.shaking.length) this.shaking = this.shaking.filter(n => { n.sh = Math.max(0, n.sh - dt); if (n.grow < 1) n.grow = Math.min(1, n.grow + dt); if (n.slot >= 0 && n.alive) { this.im[n.kind].setMatrixAt(n.slot, this.matrix(n)); this.im[n.kind].instanceMatrix.needsUpdate = true; } return n.sh > 0 || n.grow < 1; });
  }
  dirty() { this.lx = 1e9; }
  kill(n, clock) { n.alive = false; n.slot = -1; this.gone[n.id] = clock + (KIND[n.kind].re || 640); this.dirty(); }
  applyGone() { const g = this.gone; for (const n of this.list) { n.alive = !(n.id in g); n.hp = KIND[n.kind].hp; } this.dirty(); }
  regrow(clock, px, pz) { const g = this.gone; for (const id in g) if (g[id] < clock) { const n = this.list[id]; if (n && (dist2(n.x, n.z, px, pz) < 14 || S.builds.some(b => (b.zone || 'isle') === this.zone.id && dist2(b.x, b.z, n.x, n.z) < 5))) continue; delete g[id]; if (n) { n.alive = true; n.hp = KIND[n.kind].hp; n.grow = .05; this.shake(n); this.dirty(); } } }
}
