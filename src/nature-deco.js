// Кто как выглядит и что растёт само: выбор облика и оттенка для ресурсов, россыпь цветов, папоротников, ракушек и скал
import { rng, noise, clamp, smooth, dist2 } from './core.js';
import { packTint } from './nature-mat.js';

const h1 = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, near = (f, x, z, r, ok) => { let c = 0; f.near(x, z, r, n => { if (ok(n) && dist2(n.x, n.z, x, z) < r) c++; }); return c; };
export const isTree = n => n.kind === 'oak' || n.kind === 'pine' || n.kind === 'palm';
// Осенние и цветущие кроны: перекраска целиком (w = 0), остальные зелёные чуть разные (w = 1)
const AUTUMN = [[1.75, .72, .1], [1.8, 1.05, .16], [1.65, .42, .14], [1.5, .9, .12]], PETAL = [[.74, .74, .76], [.86, .56, .05], [.86, .20, .36], [.42, .26, .86], [.88, .15, .08], [.24, .40, .90]]; // приглушены: на полуденном солнце светлые лепестки выгорают в белое
const CAP = [packTint(1.5, .13, .06), packTint(.95, .5, .2), packTint(.12, .95, 1.35)], green = (a, b, k = 1) => { const w = (a - .5) * .5, v = (.88 + b * .26) * k; return packTint(v * (1 + w * .9), v, v * (1 - w * .8)); };
export function lookOf(n, f) {
  const a = h1(n.x, n.z), b = h1(n.z + 7, n.x), c = h1(n.x * 3 + 1, n.z); n.seed = a; n.w = 1; n.tint = green(b, c); n.vy = .9 + b * .24; n.vx = .94 + c * .16; n.vr = 0;
  switch (n.kind) {
    case 'oak': { const isle = f.zone.id === 'isle', aut = isle && (noise(n.x * .031 + 200, n.z * .031 + 90) > .7 ? a < .8 : a < .045); if (aut) { n.w = 0; n.tint = packTint(...AUTUMN[b * 4 | 0].map(v => v * (.85 + c * .3))); } if (isle && noise(n.x * .036 + 40, n.z * .036 + 7) > .57 && a > .2) return 'birch'; return c < .55 ? 'oakA' : 'oakB'; }
    case 'pine': if (c > .5) { n.vx *= .84; n.vy *= 1.24; } return 'fir'; case 'palm': if (c > .6) n.vy *= .78; return 'palm'; case 'rock': n.vx = .9 + c * .3; n.vy = .75 + b * .4; return 'rock';
    case 'ore': case 'crystal': case 'bush': case 'fiber': return n.kind;
    case 'deco': { n.vx = n.vy = 1; if (n.y < 1.3) { n.tint = 0; return 'beach'; } if (near(f, n.x, n.z, 6, isTree) > 1) { if (a < .7) return 'fern'; n.tint = CAP[0]; return 'mush'; } n.tint = petal(n.x, n.z, b); n.vr = c * 3 | 0; return 'flower'; }
  }
}
// Цвет лепестков: рядом чаще одинаковые, получаются куртины
const petal = (x, z, r) => packTint(...PETAL[(noise(x * .09 + 5, z * .09 + 50) * 5.2 + r * 1.6 | 0) % 6]);

// Россыпь украшений: зовётся один раз, когда локация уже построена, поэтому обходит дома, сундуки и дорожки
export function decorate(f) {
  const z = f.zone, T = z.terrain; if (!T?.wp) return; T.stones = []; const wet = n => { if (n.y < .75 && n.y > -2 && n.L.m !== 'tree' && n.L.m !== 'herb' && n.L.cr > .5) T.stones.push([n.x, n.z, n.L.cr * n.s * .7]); }; f.list.forEach(wet); if (z.id !== 'isle') return; const r = rng(4321), S = T.size, H = T.half, W = T.wp, ts = T.ts, put = (look, x, q, s = 1, o = {}) => f.deco1({ look, x, z: q, y: T.heightAt(x, q) + (o.dy || 0), s, rot: o.rot ?? r() * 6.28, tint: o.tint ?? 0, w: o.w ?? 1, seed: r(), vr: o.vr || 0, tx: o.tx || 0, tz: o.tz || 0 });
  const free = (x, q, d) => { let ok = true; z.colliders.near(x, q, d, o => { if (ok && (o.r !== undefined ? dist2(o.x, o.z, x, q) < o.r + d : Math.max(Math.abs(o.x - x) - Math.max(o.hx, o.hz), Math.abs(o.z - q) - Math.max(o.hx, o.hz)) < d)) ok = false; }); if (ok) f.near(x, q, d + 1.2, n => { if (dist2(n.x, n.z, x, q) < d + .5) ok = false; }); return ok && !z.chests.some(c => dist2(c.x, c.z, x, q) < d + 1.6); };
  const away = (x, q, d) => !Object.values(z.spawns).some(s => dist2(s[0], s[1], x, q) < d), site = (x, q, d) => Object.entries(z.places).some(([k, s]) => dist2(s[0], s[1], x, q) < d + (k === 'boat' || k === 'dragon' ? 3 : 8));
  // тропа ближе d метров? Ячейка мельницы с пшеницей тоже занята
  const dirtAt = (x, q) => W[(clamp((q + H) / S * ts | 0, 0, ts - 1) * ts + clamp((x + H) / S * ts | 0, 0, ts - 1)) * 4 + 3], road = (x, q, d) => { for (let i = 0; i < 8; i++) { const a = i * .785, c = Math.cos(a), s = Math.sin(a); if (dirtAt(x + c * d, q + s * d) > 60 || dirtAt(x + c * d * .5, q + s * d * .5) > 60) return true; } return dirtAt(x, q) > 60; }, M = z.places.mill, crop = (x, q) => M && x > M[0] + 4.6 && x < M[0] + 14.4 && q > M[1] - 2.4 && q < M[1] + 5.4;
  // скалы на крутых склонах, лицом под гору
  for (let gz = -H + 3; gz < H; gz += 5.5) for (let gx = -H + 3; gx < H; gx += 5.5) { const x = gx + r() * 4, q = gz + r() * 4, h = T.heightAt(x, q), sl = T.slopeAt(x, q), k = r(); if (h < 1.6 || sl < .72 || k > .62) continue; const s = .75 + r() * .75; if (!free(x, q, 2.1 * s) || !away(x, q, 8) || site(x, q, 2.2 * s) || road(x, q, 2.2 * s + 1.1)) continue; const ax = T.heightAt(x + 1, q) - T.heightAt(x - 1, q), az = T.heightAt(x, q + 1) - T.heightAt(x, q - 1); put('cliff', x, q, s, { dy: -.45 * s, rot: Math.atan2(-ax, -az) + (r() - .5) * .6 }); z.colliders.add({ x, z: q, r: 1.25 * s, h: 2.4 * s }); }
  for (let i = 0; i < 15000; i++) {
    const x = r() * S - H, q = r() * S - H, k = r(), k2 = r(), h = T.heightAt(x, q); if (h < -2.6) continue; const j = Math.min(ts - 1, (q + H) / S * ts | 0) * ts + Math.min(ts - 1, (x + H) / S * ts | 0), dirt = W[j * 4 + 3] / 255, rock = W[j * 4 + 2] / 255, s = .8 + r() * .5, sl = T.slopeAt(x, q); if (crop(x, q)) continue;
    if (h < -.4 && h > -1.7 && k > .93 && noise(x * .07 + 31, q * .07 + 8) > .47 && free(x, q, 2) && !site(x, q, 3) && away(x, q, 9)) { const c = 1.2 + k2 * 1.1, Q = c * (1.05 + h * .22); put('rock', x, q, c, { dy: .15 }); z.colliders.add({ x, z: q, r: Q * .9, h: 1.5 }); T.stones.push([x, q, Q]); continue; } // валуны в прибое
    if (h < -.7) { if (k < .28 && noise(x * .11 + 3, q * .11 + 60) > .5) put('kelp', x, q, s * 1.1); continue; }
    if (h < .22) { if (noise(x * .05 + 90, q * .05 + 14) > .63 && k < .6 && h > -.45 && away(x, q, 9) && free(x, q, 1)) put('reed', x, q, s); continue; }
    if (h < 1.25) { if (k < .4 && !free(x, q, .35)) continue; if (k < .10) put('beach', x, q, s * .9); else if (k < .3 && h < .75) put('beach', x, q, s, { vr: 1 }); else if (k < .4) put('pebble', x, q, s); else if (k < .418 && h < .9 && free(x, q, 1.2)) put('beach', x, q, s * 1.1, { vr: 2 }); continue; }
    if (dirt > .12) { if (dirt < .62 && k < .5) put('pebble', x, q, s * .9); continue; } if (h > 13.5) continue;
    if (rock > .35 || sl > .62) { if (k < .2) put('pebble', x, q, s * 1.4); continue; }
    if (near(f, x, q, 8, n => n.kind === 'crystal')) { if (k < .2 && free(x, q, .4)) put('mush', x, q, s * 1.1, { vr: 3, tint: CAP[2] }); else if (k < .42) put('shard', x, q, s * 1.2); else if (k < .6) put('fern', x, q, s, { tint: packTint(.8, 1, 1.9) }); continue; }
    const fo = near(f, x, q, 6.5, isTree); if (!z.canBuild(x, q)) { if (k < .1 && free(x, q, .3)) put('flower', x, q, s * .9, { tint: petal(x, q, k2) }); continue; }
    if (fo > 2) { if (k < .34) put('fern', x, q, s * 1.15, { tint: green(k2, h1(x)) }); else if (k < .41) put('mush', x, q, s, { tint: CAP[1], vr: 1 }); else if (k < .45) put('mush', x, q, s * 1.1, { tint: CAP[0] }); else if (k < .56 && free(x, q, .7)) put('bush', x, q, s * .85, { tint: green(k2, .1, .85), vr: 1 }); else if (k < .575 && free(x, q, 1.8)) put('wood', x, q, s, { vr: 1 }); else if (k < .592 && free(x, q, 1)) put('wood', x, q, s); continue; }
    const m = noise(x * .06 + 12, q * .06 + 33); if (m > .5 && k < .5) { const v = noise(x * .045 + 70, q * .045); put('flower', x, q, s, { tint: petal(x, q, k2), vr: v < .42 ? 2 : v < .56 ? 0 : 1 }); } else if (k < .06) put('flower', x, q, s * .9, { tint: petal(x, q, k2) }); else if (k < .075 && free(x, q, .7)) put('bush', x, q, s * .8, { tint: green(k2, .6), vr: 1 }); else if (k < .1) put('pebble', x, q, s * .8);
  }
}
