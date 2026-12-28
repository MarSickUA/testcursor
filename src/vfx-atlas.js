// Атлас для эффектов, рисуется кодом один раз при загрузке. Верх: 32 спрайта по 128 точек, низ: 8 пятен на землю по 256.
// Каналы: R плотность формы (по ней спрайт растворяется), G где горячо или освещено (там цвет A, иначе B), B шум
import { THREE, clamp, smooth, noise, rng } from './core.js';

export const CELL = { dot: 0, spark: 1, star: 2, burst: 3, ring: 4, drop: 5, leaf: 6, shard: 7, flame: 8, smoke: 12, feather: 16, flake: 17, arc: 18, wisp: 20, web: 21, rune: 22, moon: 26, flare: 27, crown: 28, bubble: 29, beam: 30, plus: 31 }; // flame, smoke и rune: по 4 вида подряд, arc: 2
export const MARK = { scorch: 0, frost: 1, crack: 2, slime: 3, rune: 4, storm: 5, dust: 6, web: 7 };
const W = 1024, PI = Math.PI, TAU = PI * 2, hyp = Math.hypot, abs = Math.abs, sin = Math.sin, cos = Math.cos;
const fb = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 9, y * 2.1 + 3) * .3 + noise(x * 4.3 + 5, y * 4.3 + 7) * .15;
// Ломаные: [ax, ay, bx, by, толщина]. dist: расстояние до ближайшей в долях её толщины
const dist = (S, x, y) => { let m = 99; for (const s of S) { const dx = s[2] - s[0], dy = s[3] - s[1], px = x - s[0], py = y - s[1], t = clamp((px * dx + py * dy) / (dx * dx + dy * dy || 1)), a = px - dx * t, b = py - dy * t, d = Math.sqrt(a * a + b * b) / s[4]; if (d < m) m = d; } return m; };
const line = (d, soft = .6) => clamp((1 - d) / soft + .5) , halo = (d, k) => Math.exp(-d * k);

// Молния или трещина: от точки по курсу, с изломами и ветвями. out: куда складывать отрезки
function jag(out, r, x, y, a, len, w, { n = 7, bend = .8, br = .5, depth = 0 } = {}) {
  const st = len / n; for (let i = 0; i < n; i++) { const b = a + (r() - .5) * bend * 2, x2 = x + cos(b) * st, y2 = y + sin(b) * st, q = w * (1 - i / n * .75); out.push([x, y, x2, y2, q]); if (depth < 2 && i > 0 && r() < br) jag(out, r, x2, y2, b + (r() < .5 ? -1 : 1) * (.5 + r() * .7), len * (1 - i / n) * (.35 + r() * .35), q * .65, { n: Math.max(2, n >> 1), bend, br: br * .5, depth: depth + 1 }); x = x2; y = y2; } return out;
}
const mk = (seed, f) => { const r = rng(seed), L = []; f(L, r); return L; };
const edge = p => clamp((1 - p) / .1); // к краю клетки всё гаснет, чтобы соседи не подмешивались

// ---------- спрайты: (x, y, o) в квадрате -1..1, y вверх
const S = [];
S[CELL.dot] = (x, y, o) => { const q = x * x + y * y; o[0] = clamp((1 / (1 + 11 * q) - 1 / 12) * 1.091); o[1] = Math.exp(-q * 26); };
S[CELL.spark] = (x, y, o) => { const t = (y + 1) / 2, w = .2 * Math.pow(clamp(t), .8) * Math.sqrt(clamp((1 - t) * 6)) + 1e-3, d = abs(x) / w; o[0] = clamp(1.25 - d) * clamp(t * 1.6) + Math.exp(-(x * x * 20 + (y - .5) * (y - .5) * 7)) * .3; o[1] = clamp(1 - d * 1.7) * clamp(t * 1.8 - .5); };
S[CELL.star] = (x, y, o) => { const a = Math.pow(abs(x), .52) + Math.pow(abs(y), .52), q = hyp(x, y); o[0] = clamp((1 - a) * 3.4) + Math.exp(-q * q * 9) * .34 * edge(q); o[1] = clamp((1 - a) * 5.5 - 1.2) + Math.exp(-q * q * 60); };
const SP = mk(11, (L, r) => { for (let i = 0; i < 11; i++) L.push([(i + (r() - .5) * .55) / 11 * TAU, .5 + (i % 2 ? .1 : .34) + r() * .14, .17 + r() * .07]); });
S[CELL.burst] = (x, y, o) => { const q = hyp(x, y), a = Math.atan2(y, x); let v = 0, h = 0; for (const [b, l, w] of SP) { let d = abs(a - b) % TAU; if (d > PI) d = TAU - d; if (d > 1.2) continue; const k = 1 - q / l, p = q * sin(d); v = Math.max(v, (w * k - p) / .05); h = Math.max(h, (w * k * .62 - p) / .05); } o[0] = Math.max(clamp(v), Math.exp(-q * q * 8) * .5 * edge(q)); o[1] = clamp(Math.max(h, (.3 - q) * 7)); };
S[CELL.ring] = (x, y, o) => { const q = hyp(x, y), d = (q - .78) / .075; o[0] = Math.exp(-d * d) + smooth(.78, .3, q) * 0 + smooth(.25, .78, q) * (q < .78 ? .22 : 0); o[1] = Math.exp(-d * d * 3); };
S[CELL.drop] = (x, y, o) => { const t = (y + .75) / 1.6, w = t < 0 ? 0 : .5 * Math.sqrt(clamp(t * 3.2)) * Math.pow(clamp(1 - t), 1.05) * 1.35, d = abs(x) / (w + 1e-3); o[0] = clamp((1 - d) * 5) * (t > 0 && t < 1 ? 1 : 0); o[1] = clamp(.35 + (x * -.9 + y * .5) * .8) * .7 + Math.exp(-((x + .13) ** 2 * 60 + (y + .3) ** 2 * 40)); };
S[CELL.leaf] = (x, y, o) => { const c = x + sin(y * 2.2) * .1, w = .44 * Math.pow(clamp(1 - y * y * 1.12), .8) * (1 - y * .25), d = abs(c) / (w + 1e-3), v = abs(sin((abs(c) * 1.1 - y) * 11)); o[0] = clamp((1 - d) * 7) + (abs(c) < .03 && y < -.75 && y > -.97 ? 1 : 0); o[1] = clamp((c < 0 ? .82 : .42) - smooth(.045, 0, abs(c)) * .5 - smooth(.25, 0, v) * .16); };
S[CELL.shard] = (x, y, o) => { const T = [[-.1, .92], [.5, -.45], [-.42, -.72]], P = [.02, -.12]; let m = 9; const E = i => { const a = T[i], b = T[(i + 1) % 3]; return ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / hyp(b[0] - a[0], b[1] - a[1]); }; for (let i = 0; i < 3; i++) m = Math.min(m, -E(i)); o[0] = clamp(m * 14); const a = Math.atan2(y - P[1], x - P[0]), f = a > 1.7 || a < -2.3 ? .95 : a > -.6 ? .6 : .22; o[1] = clamp(f + smooth(.09, .02, m) * .4); };
// Язык пламени: круглое брюшко, вытянутый кончик, сбоку языки поменьше. o[1]: такой же язык внутри, но ниже и уже
const FT = [[[0, 1, .4, .1, .16]], [[.05, 1, .36, -.12, .12], [-.3, .56, .2, -.12, .05]], [[-.06, .98, .36, .14, -.12], [.3, .62, .21, .1, -.06]], [[-.12, .96, .31, -.1, .14], [.2, .74, .27, .14, -.08], [-.38, .42, .14, -.1, 0]]];
const tongue = (x, yy, [bx, ht, w, c, sw], kh, kw) => { const t = yy / (ht * kh); if (t <= 0 || t >= 1) return 0; const pr = t < .26 ? Math.sqrt(1 - ((.26 - t) / .26) ** 2) : Math.pow(1 - (t - .26) / .74, 1.12) * (1 + .1 * sin(t * 8)); return clamp(1 - abs(x - bx * (1 - t * .3) - c * t * t * 1.6 - sw * sin(t * 4.4)) / (w * kw * pr + 1e-3)); };
FT.forEach((T, k) => { S[CELL.flame + k] = (x, y, o) => { const yy = (y + .93) / 1.86, wob = (fb(yy * 3.2 + k * 7, x * 1.3 + 3) - .5) * .34 * yy; let v = 0, h = 0; for (const f of T) { const a = tongue(x + wob, yy, f, 1, 1), b = tongue(x + wob * .8, yy, f, .64, .6); v = v + a - v * a * (v > a ? a : v); h = Math.max(h, b); } o[0] = clamp(v * 1.7); o[1] = clamp(h * 1.8); o[2] = fb(x * 3.2 + k * 5 + 30, y * 1.7 + 11); }; });
// Клуб дыма: слепленные шары со светом слева сверху
for (let k = 0; k < 4; k++) {
  const B = mk(140 + k * 17, (L, r) => { L.push([0, 0, .56]); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + r() * .5, d = .36 + r() * .16; L.push([cos(a) * d, sin(a) * d * .92, .27 + r() * .13]); } });
  const H = (x, y) => { let h = 0; for (const [cx, cy, r] of B) { const q = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / (r * r); if (q > 0) h = Math.max(h, Math.sqrt(q) * r); } return h; };
  S[CELL.smoke + k] = (x, y, o) => { const wx = (noise(x * 4 + k * 9, y * 4 + 20) - .5) * .16, wy = (noise(x * 4 + 60, y * 4 + k * 9) - .5) * .16; x += wx; y += wy; const h = H(x, y), e = .05, gx = H(x + e, y) - H(x - e, y), gy = H(x, y + e) - H(x, y - e), l = (-gx * .55 + gy * .85) / hyp(gx, gy, e * 1.7); o[0] = smooth(.0, .3, h) * .96; o[1] = clamp(.42 - l * .55 + h * .3); o[2] = fb(x * 2.6 + k * 4, y * 2.6 + 50); };
}
S[CELL.feather] = (x, y, o) => { const c = x - y * y * .22 + .1, w = .34 * Math.pow(clamp(1 - Math.pow(abs(y * 1.02 - .06), 2.4)), .9) * (y < -.62 ? .25 : 1), d = abs(c) / (w + 1e-3), cut = smooth(.86, 1, sin((abs(c) * 1.8 - y) * 15) * .5 + .5) * smooth(.3, .9, d); o[0] = clamp((1 - d) * 5 - cut * 2.2) + (abs(c) < .022 && y < -.5 && y > -.95 ? 1 : 0); o[1] = clamp(.55 + (c < 0 ? .3 : 0) + smooth(.035, 0, abs(c)) * .5 - d * .2); };
const six = (x, y) => { let a = Math.atan2(y, x), q = hyp(x, y); a = abs(((a + TAU) % (PI / 3)) - PI / 6); return [q * cos(PI / 6 - a), q * sin(PI / 6 - a), q]; };
const FL = [[0, 0, .9, 0, .042], [.3, 0, .46, .22, .03], [.52, 0, .7, .22, .028], [.72, 0, .82, .11, .024], [.16, 0, .2, .12, .034]];
S[CELL.flake] = (x, y, o) => { const [u, v, q] = six(x, y), d = dist(FL, u, v); o[0] = Math.max(line(d), halo(d, .55) * .5 * edge(q), Math.exp(-q * q * 30) * .8); o[1] = line(d * 1.7); };
for (let k = 0; k < 2; k++) { const L = mk(31 + k * 8, (L, r) => { for (let i = 0; i < 3; i++) jag(L, r, 0, 0, i * 2.1 + r() + k, .86, .034, { n: 6, bend: .75, br: .35 }); }); S[CELL.arc + k] = (x, y, o) => { const d = dist(L, x, y), q = hyp(x, y); o[0] = Math.max(line(d), halo(d, .42) * .55) * edge(q); o[1] = line(d * 1.4) * edge(q); }; }
S[CELL.wisp] = (x, y, o) => { const q = hyp(x, y), a = Math.atan2(y, x), s = sin(a * 2 + q * 6.5), d = smooth(-.2, .95, s) * smooth(.95, .35, q) * smooth(0, .16, q); o[0] = clamp(d * .9 + Math.exp(-q * q * 14) * .9); o[1] = clamp(smooth(.75, 1, s) * smooth(.8, .3, q) + Math.exp(-q * q * 40)); };
const webAt = (x, y, n, R) => { const q = hyp(x, y), a = Math.atan2(y, x), st = TAU / n; let k = ((a % st) + st) % st - st / 2; const u = abs(k), sp = q * sin(st / 2 - u); let d = q < R ? sp / .021 : 9; for (const c of [.24, .42, .6, .78, .93]) { const rr = c * R * (1 - .16 * cos(u * PI / st) ** 2 * 1.2); d = Math.min(d, abs(q - rr) / .021); } return [d, q]; };
S[CELL.web] = (x, y, o) => { const [d, q] = webAt(x, y, 8, .92); o[0] = Math.max(line(d, .9), halo(d, .7) * .3, Math.exp(-q * q * 40)) * edge(q * 1.02); o[1] = line(d * 1.5, .9); };
const G4 = [[[0, -.7, 0, .7], [0, .7, .42, .3], [0, .2, .42, -.2]], [[-.35, -.7, -.35, .7], [-.35, .7, .35, 0], [.35, 0, -.35, -.1], [-.1, -.1, .4, -.7]], [[-.4, .7, .4, .7], [-.4, .7, .4, -.7], [.4, .7, -.4, -.7], [-.4, -.7, .4, -.7]], [[-.4, 0, 0, .7], [0, .7, .4, 0], [.4, 0, 0, -.7], [0, -.7, -.4, 0], [0, -.2, 0, .2]]];
for (let k = 0; k < 4; k++) { const L = G4[k].map(s => [...s, .062]); S[CELL.rune + k] = (x, y, o) => { const d = dist(L, x, y); o[0] = Math.max(line(d), halo(d, .8) * .55) * edge(hyp(x, y)); o[1] = line(d * 1.6); }; }
S[CELL.moon] = (x, y, o) => { const a = hyp(x, y + .28), b = hyp(x, y + .62), v = Math.min((1 - a) / .07, (b - 1.02) / .1); o[0] = clamp(v) * smooth(.98, .6, abs(x)); o[1] = clamp(v * .5 - .35); };
S[CELL.flare] = (x, y, o) => { const t = 1 - abs(x), d = abs(y) / (.1 * t * t + .004); o[0] = clamp(1.2 - d) * clamp(t * 1.5) + Math.exp(-(x * x * 16 + y * y * 30)) * .7 * edge(hyp(x, y)); o[1] = clamp(1 - d * 2) * clamp(t * 1.4) + Math.exp(-(x * x + y * y) * 60); };
const CR = mk(9, (L, r) => { for (let i = 0; i < 9; i++) { const a = PI * (i + .5) / 9, d = .5 + r() * .2; L.push([cos(a) * d * 1.05, -.78 + sin(a) * d * 1.45, .2 + r() * .09]); } for (let i = 0; i < 6; i++) L.push([-.62 + i * .25, -.74, .25]); L.push([0, -.42, .36], [-.3, -.48, .28], [.32, -.5, .28], [0, -.12, .24]); });
S[CELL.crown] = (x, y, o) => { x += (noise(x * 5 + 8, y * 5) - .5) * .14; let h = 0, sx = 0; for (const [cx, cy, r] of CR) { const q = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / (r * r); if (q > 0 && Math.sqrt(q) * r > h) { h = Math.sqrt(q) * r; sx = (-(x - cx) * .5 + (y - cy) * .9) / r; } } o[0] = smooth(0, .16, h) * smooth(-.99, -.7, y); o[1] = clamp(.45 + sx * .55); o[2] = fb(x * 3, y * 3 + 80); };
S[CELL.bubble] = (x, y, o) => { const q = hyp(x, y), d = (q - .72) / .06; o[0] = Math.max(Math.exp(-d * d), q < .72 ? .16 + q * q * .34 : 0, Math.exp(-((x + .28) ** 2 + (y - .3) ** 2) * 60)); o[1] = Math.max(Math.exp(-((x + .28) ** 2 + (y - .3) ** 2) * 60), smooth(.4, 1, (y - x) * .7) * Math.exp(-d * d)); };
S[CELL.beam] = (x, y, o) => { const t = (y + 1) / 2, v = smooth(0, .06, t) * Math.pow(1 - t, 1.25); o[0] = Math.exp(-x * x * 9) * v * edge(abs(x)); o[1] = Math.exp(-x * x * 90) * v; };
S[CELL.plus] = (x, y, o) => { const b = (w, h) => Math.max(abs(x) - w, abs(y) - h), d = Math.min(b(.2, .62), b(.62, .2)); o[0] = Math.max(clamp(.5 - d * 14), Math.exp(-Math.max(d, 0) * 7) * .4 * edge(hyp(x, y) * .92)); o[1] = clamp(.4 - (d + .07) * 14); };

// ---------- пятна на земле
const M = [], sector = (L, n) => { const B = Array.from({ length: n }, () => []); for (const s of L) { const mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2, k = Math.floor((Math.atan2(my, mx) + PI) / TAU * n); for (const d of hyp(mx, my) < .12 ? [...B.keys()] : [-1, 0, 1]) { const b = B[hyp(mx, my) < .12 ? d : (k + d + n) % n]; if (!b.includes(s)) b.push(s); } } return (x, y) => dist(B[Math.min(n - 1, Math.floor((Math.atan2(y, x) + PI) / TAU * n))], x, y); };
M[MARK.scorch] = (x, y, o) => { const q = hyp(x, y), a = Math.atan2(y, x), ray = noise(a * 5.1 + 40, q * .8 + 3) * .5 + noise(a * 13 + 60, q * 1.4) * .3, n = fb(x * 2.4 + 20, y * 2.4 + 20), v = abs(fb(x * 3.1 + 70, y * 3.1 + 70) - .5) * 2; o[0] = smooth(.98, .28, q + (ray - .38) * .55 + (n - .5) * .35); o[1] = Math.pow(clamp(1 - v * 3.2), 2) * smooth(.8, .15, q); o[2] = n; };
const FR = (() => { const L = mk(55, (L, r) => { for (let i = 0; i < 9; i++) { const a = (i + (r() - .5) * .4) / 9 * TAU, len = .62 + r() * .3; L.push([0, 0, cos(a) * len, sin(a) * len, .013]); for (let k = 1; k < 7; k++) { const d = len * k / 7.4, l = (len - d) * (.28 + r() * .16); for (const s of [-1, 1]) L.push([cos(a) * d, sin(a) * d, cos(a) * d + cos(a + s * .95) * l, sin(a) * d + sin(a + s * .95) * l, .009]); } } }); return sector(L, 18); })();
M[MARK.frost] = (x, y, o) => { const q = hyp(x, y), d = FR(x, y), n = fb(x * 3 + 5, y * 3 + 90), pl = smooth(.96, .4, q + (n - .5) * .5); o[0] = clamp(pl * .55 + line(d) * .75 * edge(q) + halo(d, .3) * .25 * edge(q)); o[1] = clamp(line(d) + smooth(.62, .75, n) * .4 * pl); o[2] = n; };
const CK = (() => { const L = mk(23, (L, r) => { for (let i = 0; i < 9; i++) jag(L, r, 0, 0, (i + (r() - .5) * .5) / 9 * TAU, .6 + r() * .34, .034, { n: 7, bend: .55, br: .5 }); }); return sector(L, 16); })();
M[MARK.crack] = (x, y, o) => { const q = hyp(x, y), d = CK(x, y), n = fb(x * 3 + 41, y * 3 + 12); o[0] = clamp(line(d, .9) + smooth(.55, .1, q + (n - .5) * .5) * .5) * edge(q); o[1] = clamp(halo(abs(d - 1.7), 1.6) * .8 * (n * .8 + .3)); o[2] = n; };
const SL = mk(77, (L, r) => { L.push([0, 0, .56]); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + r() * .5, d = .42 + r() * .16; L.push([cos(a) * d, sin(a) * d, .17 + r() * .12]); } for (let i = 0; i < 7; i++) { const a = r() * TAU, d = .78 + r() * .1; L.push([cos(a) * d, sin(a) * d, .045 + r() * .055]); } });
const BL = [[-.2, .24, .13, .06], [.24, .3, .06, .04], [-.36, -.12, .05, .035], [.3, -.26, .07, .03]]; // блики
M[MARK.slime] = (x, y, o) => { const X = x + (noise(x * 3 + 2, y * 3) - .5) * .12, Y = y + (noise(x * 3 + 30, y * 3 + 9) - .5) * .12; let f = 0, gx = 0, gy = 0; for (const [cx, cy, r] of SL) { const dx = X - cx, dy = Y - cy, l = hyp(dx, dy) + 1e-4, R = r * 1.35, q = 1 - l / R, k = r < .1 ? 3.4 : 1.7; if (q > 0) { f += q * q * k; gx -= 2 * q * k * dx / l / R; gy -= 2 * q * k * dy / l / R; } } const rim = smooth(.17, .24, f) * smooth(.55, .3, f), lit = (gx * .6 - gy * .8) / (hyp(gx, gy) + 1.2); let sp = 0; for (const [bx, by, bw, bh] of BL) sp = Math.max(sp, smooth(1, .6, hyp((x - bx + (y - by) * .4) / bw, (y - by) / bh))); o[0] = smooth(.16, .22, f); o[1] = clamp(rim * clamp(.35 + lit * .9) + sp * smooth(.3, .4, f) + .12); o[2] = fb(x * 3, y * 3); };
M[MARK.rune] = (x, y, o) => {
  const q = hyp(x, y), a = Math.atan2(y, x), rg = (R, w) => abs(q - R) / w; let d = Math.min(rg(.955, .016), rg(.885, .007), rg(.62, .009), rg(.3, .008));
  const n = 12, st = TAU / n, i = Math.floor((a + PI) / st), b = (a + PI) - (i + .5) * st, u = b * q / .115, v = (q - .753) / .105; if (abs(v) < 1 && abs(u) < 1) d = Math.min(d, dist(G4[(i * 7 + (i >> 2)) % 4].map(s => [...s, .11]), u, v));
  // внутри солнце: диск и двенадцать отдельных лучей, длинные через один
  let fill = 0; { const i = Math.floor((a + PI) / st), b = (a + PI) - (i + .5) * st, u = abs(q * sin(b)), r = q * cos(b), t = (r - .345) / (i % 2 ? .15 : .245), w = .068 * (1 - t); if (t > -.04 && t < 1.03) { d = Math.min(d, abs(u - w) / .008, u < w ? abs(t) * .2 / .008 : 9); if (u < w && t > 0) fill = .34 + .4 * (1 - t); } if (q < .3) fill = .16 + .5 * smooth(.3, .0, q); }
  const tk = ((a + PI) % (TAU / 48)) - TAU / 96; if (q > .885 && q < .955) d = Math.min(d, abs(tk * q) / .005);
  o[0] = Math.max(line(d, .8), halo(d, .35) * .34 * (q < 1 ? 1 : 0), q < .955 ? .1 + .12 * smooth(.3, .95, q) : 0, fill) * clamp((1 - q) / .02); o[1] = Math.max(line(d, 1), fill * .5); o[2] = fb(x * 4, y * 4);
};
const ST = (() => { const L = mk(88, (L, r) => { for (let i = 0; i < 7; i++) jag(L, r, 0, 0, (i + (r() - .5) * .6) / 7 * TAU, .72 + r() * .22, .021, { n: 9, bend: .7, br: .7 }); }); return sector(L, 16); })();
M[MARK.storm] = (x, y, o) => { const q = hyp(x, y), d = ST(x, y); o[0] = clamp(line(d, .9) + halo(d, .3) * .4 + smooth(.4, 0, q) * .7) * edge(q); o[1] = line(d, 1) * edge(q); o[2] = fb(x * 3, y * 3); };
M[MARK.dust] = (x, y, o) => { const q = hyp(x, y), a = Math.atan2(y, x), n = noise(cos(a) * 4 + 9, sin(a) * 4 + 9) * .5 + noise(x * 7 + 3, y * 7 + 8) * .5; o[0] = smooth(.99, .8, q + (n - .5) * .25) * smooth(.45, .8, q + (n - .5) * .3) * (.55 + n * .6); o[1] = n; o[2] = n; };
M[MARK.web] = (x, y, o) => { const [d, q] = webAt(x + (noise(x * 3, y * 3) - .5) * .08, y + (noise(x * 3 + 20, y * 3) - .5) * .08, 11, .95); o[0] = clamp(line(d * 1.7, .9) + smooth(.95, .2, q) * .16) * edge(q); o[1] = line(d * 2, 1); };

// Рисует по одной клетке: список готовых шагов, чтобы загрузка не замирала
function* paint(px) {
  const o = [0, 0, 0], put = (x0, y0, n, f) => { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { o[0] = o[1] = 0; o[2] = .5; f((i + .5) / n * 2 - 1, (j + .5) / n * 2 - 1, o); const k = ((y0 + j) * W + x0 + i) * 4; for (let q = 0; q < 3; q++) px[k + q] = clamp(o[q]) * 255; px[k + 3] = 255; } };
  for (let i = 0; i < 32; i++) { put(i % 8 * 128, (i >> 3) * 128, 128, S[i]); yield; }
  for (let i = 0; i < 8; i++) { put(i % 4 * 256, 512 + (i >> 2) * 256, 256, M[i]); yield; }
}
let tex; export const steps = []; // steps: сколько мс заняла каждая клетка, для проверки
export function atlas() {
  if (tex) return tex; const px = new Uint8Array(W * W * 4), it = paint(px); tex = new THREE.DataTexture(px, W, W); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 2;
  const go = () => { const t = performance.now(); let d; do { const a = performance.now(); d = it.next().done; if (!d) steps.push(performance.now() - a); } while (!d && performance.now() - t < 10); if (d) { tex.needsUpdate = true; tex.ready = true; } else setTimeout(go); }; go(); return tex;
}
