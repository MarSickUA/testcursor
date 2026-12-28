// Текущая локация. Остальной код спрашивает здесь высоту, препятствия и ресурсы и не знает, где сейчас герой.
//
// Описание локации (defZone):
//   id, name, sub            подпись при входе
//   outdoor                  true: небо, погода, сутки; false: подземелье со своим светом
//   async build(progress)    один раз, лениво: строит всё в this.group, заполняет colliders/chests/lamps/field
//   heightAt(x,z)            высота пола
//   spawns: {start:[x,z,угол], ...}   точки входа
//   enter(key), leave()      при переходе; update(dt,time) каждый кадр; spawner(dt) появление врагов
//   interact(player)         {t:'подпись', f(){}} для большой кнопки действия или undefined
//   push(e, r), inWall(x,z)  стены без отдельных препятствий (пещера): вытолкнуть круг, есть ли тут порода
//   sky                      ключ набора неба из sky.js; far: дальность тумана
//   canBuild(x,z), noFight   ограничения; map: {size, canvas} для карты; marks(): [{x,z,c,r}] метки карты
import { THREE, G } from './core.js';

export const zones = {};
export let Z = null; // текущая локация
export function defZone(z) { return zones[z.id] = Object.assign(z, { group: new THREE.Group(), colliders: new Cols(), chests: [], lamps: [], built: false }); }
export const setZone = z => { Z = z; };
export const heightAt = (x, z) => Z.heightAt(x, z);
export const near = (x, z, r, f) => { Z.field?.near(x, z, r, f); };
export async function buildZone(z, progress = () => {}) { if (z.built) return z; z.group.visible = false; G.scene.add(z.group); await z.build(progress); z.built = true; return z; }

// Препятствия: круг {x,z,r} или прямоугольник {x,z,hx,hz,a}; wall: true останавливает снаряды и взгляд; off: временно выключено
export class Cols {
  constructor(cell = 6) { this.c = cell; this.h = new Map(); this.all = []; }
  add(o) { this.all.push(o); const R = o.r ?? Math.hypot(o.hx, o.hz), c = this.c; o.cells = []; for (let i = Math.floor((o.x - R) / c); i <= Math.floor((o.x + R) / c); i++) for (let j = Math.floor((o.z - R) / c); j <= Math.floor((o.z + R) / c); j++) { const k = i * 4096 + j; if (!this.h.has(k)) this.h.set(k, []); this.h.get(k).push(o); o.cells.push(k); } return o; }
  remove(o) { for (const k of o.cells) { const l = this.h.get(k), i = l.indexOf(o); if (i >= 0) l.splice(i, 1); } const i = this.all.indexOf(o); if (i >= 0) this.all.splice(i, 1); }
  near(x, z, r, f) { const c = this.c, seen = this._s = (this._s || 0) + 1; for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) { const l = this.h.get(i * 4096 + j); if (l) for (const o of l) if (o._s !== seen) { o._s = seen; if (!o.off) f(o); } } }
}
// Вытолкнуть круг e радиуса r из препятствия o. Возвращает true, если задел
export function push(e, r, o) {
  if (o.r !== undefined) { const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz), m = o.r + r; if (d >= m || d < 1e-4) return false; e.x = o.x + dx / d * m; e.z = o.z + dz / d * m; return true; }
  const c = Math.cos(o.a || 0), s = Math.sin(o.a || 0), dx = e.x - o.x, dz = e.z - o.z, lx = dx * c - dz * s, lz = dx * s + dz * c, { hx, hz } = o, qx = lx < -hx ? -hx : lx > hx ? hx : lx, qz = lz < -hz ? -hz : lz > hz ? hz : lz; let ox = lx - qx, oz = lz - qz, d = Math.hypot(ox, oz); if (d >= r) return false;
  if (d < 1e-4) { if (hx - Math.abs(lx) < hz - Math.abs(lz)) { ox = Math.sign(lx) || 1; oz = 0; d = Math.abs(lx) - hx; } else { oz = Math.sign(lz) || 1; ox = 0; d = Math.abs(lz) - hz; } } else { ox /= d; oz /= d; }
  const px = ox * (r - d), pz = oz * (r - d); e.x += px * c + pz * s; e.z += -px * s + pz * c; return true;
}
// Есть ли стена между точками (для взгляда врагов и прицела)
export function blocked(ax, az, bx, bz) { const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / .7), e = { x: 0, z: 0 }; let hit = false; for (let i = 1; i < n && !hit; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (Z.inWall?.(x, z)) { hit = true; break; } Z.colliders.near(x, z, .5, o => { if (o.wall && !hit) { e.x = x; e.z = z; if (push(e, .05, o)) hit = true; } }); } return hit; }
