// Точечный свет: источников может быть сколько угодно, видеокарта считает только ближайшие к герою
// Яркость можно просить любую: сильные вспышки прижимает soft(), чтобы земля рядом не выгорала добела
import { THREE, G, damp } from './core.js';
import { Z } from './zone.js';

const N = 5, pool = [], dyn = [], soft = p => p < 18 ? p : 18 + (p - 18) * .34 / (1 + (p - 18) * .008), fade = o => { const k = Math.max(0, o.t / o.T); return k * (.35 + .65 * k); };
export function initLamps() { for (let i = 0; i < N; i++) { const l = new THREE.PointLight('#ffb060', 0, 12, 1.6); G.scene.add(l); pool.push({ l, src: null, k: 0 }); } }
// Постоянный источник: {x,y,z,c,p(яркость),r(радиус),fl(мерцание 0..1),off}. Добавь в zone.lamps или вызови lamp()
export function lamp(o) { const L = Object.assign({ c: '#ffb060', p: 20, r: 13, fl: .1 }, o); (o.zone?.lamps || dyn).push(L); return L; }
// Вспышка: гаснет за t секунд
export function flash(x, y, z, c = '#ffd9a0', p = 40, r = 10, t = .35) { const L = { x, y, z, c, p, r, fl: 0, t, T: t, k: 1 }; dyn.push(L); return L; }
export const dropLamp = L => { for (const a of [dyn, Z?.lamps || []]) { const i = a.indexOf(L); if (i >= 0) a.splice(i, 1); } };
export function updateLamps(dt, time, extra = []) {
  const p = G.player, L = []; for (let i = dyn.length - 1; i >= 0; i--) if (dyn[i].T !== undefined && (dyn[i].t -= dt) <= 0) dyn.splice(i, 1);
  const cx = p ? p.x : 0, cz = p ? p.z : 0; for (const a of [Z?.lamps || [], dyn, extra]) for (const o of a) { if (o.off || o.p <= 0) continue; const d = Math.hypot(o.x - cx, o.z - cz); if (d > o.r + 26) continue; o._s = soft(o.p) * (o.T ? fade(o) : 1) / (6 + d * d * .12) * (o.T ? 3 : 1); L.push(o); }
  L.sort((a, b) => b._s - a._s); L.length = Math.min(L.length, N);
  for (const q of pool) if (q.src && !L.includes(q.src)) { q.k = damp(q.k, 0, 14, dt); if (q.k < .04 || !L.length) { q.src = null; q.k = 0; } }
  for (const o of L) if (!pool.some(q => q.src === o)) { const q = pool.find(q => !q.src); if (q) { q.src = o; q.k = o.T ? 1 : 0; } }
  for (const q of pool) { const o = q.src; if (!o) { q.l.intensity = 0; continue; } if (L.includes(o)) q.k = damp(q.k, 1, 8, dt); q.l.position.set(o.x, o.y + (o.T ? .7 : 0), o.z); q.l.color.set(o.c); q.l.distance = o.r; const a = time + o.x * 1.7 + o.z; q.l.intensity = soft(o.p) * q.k * (o.T ? fade(o) : 1) * (1 + (o.fl || 0) * (Math.sin(a * 9.1) * .45 + Math.sin(a * 21.7 + 1) * .3 + Math.sin(a * 4.3 + 2) * .35)); } // огонь дышит неровно, три волны не совпадают
}
