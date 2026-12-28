// Картинки для природы, нарисованные кодом: листва и цветы (атлас), узор земли, облака, шум
import { THREE, rng, lerp, clamp } from './core.js';

const cvs = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
const tex = (a, w, h, { rep = true, near } = {}) => { const t = new THREE.DataTexture(a, w, h); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = near ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.generateMipmaps = !near; t.needsUpdate = true; return t; };

// ---------- Общий шум 128×128: четыре независимых поля в каналах r, g, b, a. Бесшовный
let nT; export function noiseTex() {
  if (nT) return nT; const N = 128, nz = new Uint8Array(N * N * 4), f = t => t * t * (3 - 2 * t);
  for (let c = 0; c < 4; c++) { const r = rng(5 + c * 31), g = Float32Array.from({ length: 4096 }, () => r());
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let v = 0, a = .5; for (const s of [8, 16, 32, 64]) { const x = i / N * s, y = j / N * s, xi = x | 0, yi = y | 0, u = f(x - xi), w = f(y - yi), x1 = (xi + 1) % s, y1 = (yi + 1) % s * 64, y0 = yi * 64; v += a * lerp(lerp(g[y0 + xi], g[y0 + x1], u), lerp(g[y1 + xi], g[y1 + x1], u), w); a *= .5; } nz[(j * N + i) * 4 + c] = v / .94 * 255; } }
  return nT = tex(nz, N, N);
}

// ---------- Атлас растений 512×512. r: яркость, g: оттенок листа (случайный), b: сердцевина цветка, a: вырез
// Куски (в долях): ATLAS.имя = [u0, v0, ширина, высота], v растёт вниз картинки
export const ATLAS = { broad: [0, 0, .5, .5], fine: [.5, 0, .5, .5], fir: [0, .5, .5, .25], palm: [.5, .5, .5, .25], fern: [0, .75, .25, .125], ear: [0, .875, .25, .125], daisy: [.25, .75, .125, .125], bloom: [.375, .75, .125, .125], bell: [.25, .875, .125, .125], cluster: [.375, .875, .125, .125], oakBark: [.5, .75, .125, .25], birchBark: [.625, .75, .125, .25], needle: [.75, .75, .25, .1875], solid: [.96, .96, .02, .02] };
let fT; export function floraTex() {
  if (fT) return fT; const N = 512, g = cvs(N), r = rng(41), R = (a = 1, b) => b === undefined ? r() * a : a + r() * (b - a), col = (l, h = .5, m = 0) => `rgb(${clamp(l) * 255 | 0},${clamp(h) * 255 | 0},${m * 255 | 0})`, PI = Math.PI;
  const box = (x, y, w, h, f) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(); g.restore(); };
  // лист: две половины разной яркости и светлая жилка
  const leaf = (x, y, len, w, a, l, h, vein = .1, bend = 0) => { const c = Math.cos(a), s = Math.sin(a), P = (u, v) => [x + c * u - s * v, y + s * u + c * v];
    for (const k of [1, -1]) { g.beginPath(); g.moveTo(...P(0, 0)); g.quadraticCurveTo(...P(len * .38, w * k + bend), ...P(len, bend)); g.quadraticCurveTo(...P(len * .5, bend * .4), ...P(0, 0)); g.fillStyle = g.strokeStyle = col(l * (k > 0 ? .84 : 1), h); g.fill(); g.lineWidth = .7; g.stroke(); }
    if (vein) { g.strokeStyle = col(l + vein, h); g.lineWidth = Math.max(.8, w * .09); g.beginPath(); g.moveTo(...P(len * .06, 0)); g.quadraticCurveTo(...P(len * .5, bend * .4), ...P(len * .86, bend * .8)); g.stroke(); } };
  // пучок: листья смотрят наружу, ближние к зрителю (середина) светлее
  const tuft = (S, n, len, w, rad) => { const L = []; for (let i = 0; i < n; i++) { const t = i / n, q = Math.sqrt(1 - t * .96) * rad, a = i * 2.39996 + R(-.3, .3); L.push([S / 2 + Math.cos(a) * q, S / 2 + Math.sin(a) * q, Math.atan2(Math.sin(a) + .45, Math.cos(a)) + R(-.8, .8), t]); } for (const [x, y, a, t] of L) { const k = R(.82, 1.12), l = len * k; leaf(x - Math.cos(a) * l * .5, y - Math.sin(a) * l * .5, l, w * k, a, .56 + t * .13 + R(.24), r(), .09, R(-3, 3)); } };
  box(0, 0, 256, 256, () => tuft(256, 150, 47, 20, 95)); box(256, 0, 256, 256, () => tuft(256, 210, 32, 12.5, 100));
  // юбка ели: сверху сплошная хвоя, снизу зубцы веток со светлыми кончиками; края стыкуются зеркально
  box(0, 256, 256, 128, () => { g.fillStyle = col(.34, .3); g.fillRect(0, 0, 256, 58);
    for (let row = 0; row < 6; row++) for (let i = 0; i < 9 + row; i++) { const n = 8 + row, bx = (i + (row % 2) * .5) / n * 256 + R(-6, 6), y0 = row * 11 - 16, len = 52 + row * 4 + R(-8, 9), lean = (bx - 128) / 128 * 9; for (let k = 0; k <= 17; k++) { const t = k / 17, x = bx + lean * t, y = y0 + len * t, w = (1 - t * .8) * 19 + 2, l = .36 + row * .055 + t * .33; for (const s of [-1, 1]) { g.strokeStyle = col(l + R(-.07, .1), .2 + R(.6)); g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * w * .62, y + w * .72); g.stroke(); } } g.strokeStyle = col(.86, .8); g.lineWidth = 2.2; g.beginPath(); g.moveTo(bx + lean * .7, y0 + len * .74); g.lineTo(bx + lean, y0 + len + 5); g.stroke(); } });
  // лист пальмы: жилка вдоль, узкие листочки в обе стороны
  const frond = (W, H, n, wd, env, up = .62) => { for (let i = 0; i < n; i++) { const t = (i + .3) / n, x = 4 + t * (W - 14); for (const s of [1, -1]) { const len = H * .5 * env(t) / Math.sin(up + .35 * (1 - t)); if (len > 2) leaf(x, H / 2, len, wd * (.6 + env(t) * .5), s * (up + .35 * (1 - t)), .6 + t * .25 + R(-.06, .1), r(), .06); } } g.strokeStyle = col(.98, .9); g.lineWidth = H * .026; g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W * .97, H / 2); g.stroke(); };
  box(256, 256, 256, 128, () => frond(256, 128, 27, 7.5, t => Math.sin(PI * Math.min(1, .16 + t * .8)) ** .6 * .98)); box(0, 384, 128, 64, () => frond(128, 64, 17, 4.6, t => (1 - t) ** .75 * .96 + .04, .95));
  // колос
  box(0, 448, 128, 64, () => { g.strokeStyle = col(.8); g.lineWidth = 3; g.beginPath(); g.moveTo(0, 32); g.lineTo(70, 32); g.stroke(); for (let i = 0; i < 15; i++) for (const s of [1, -1]) leaf(22 + i * 5.6, 32, 24 - i * .6, 6.5, s * (.42 + (i % 2) * .12), .72 + R(.28), r(), 0); });
  // цветы вид сверху: ромашка, пять лепестков, колокольчик сбоку, гроздь мелких
  const petals = (n, len, w, x = 32, y = 32, c = 6, a0 = 0) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * PI * 2; g.save(); g.translate(x, y); g.rotate(a); const q = g.createLinearGradient(0, 0, len, 0); q.addColorStop(0, col(.62, .5)); q.addColorStop(.5, col(.92, .5)); q.addColorStop(1, col(1, .5)); g.fillStyle = q; g.beginPath(); g.ellipse(len * .56, 0, len * .46, w, 0, 0, 7); g.fill(); g.restore(); } if (c) { g.fillStyle = col(.75, .5, 1); g.beginPath(); g.arc(x, y, c, 0, 7); g.fill(); g.fillStyle = col(1, .5, 1); g.beginPath(); g.arc(x - c * .2, y - c * .25, c * .62, 0, 7); g.fill(); } };
  box(128, 384, 64, 64, () => petals(11, 30, 5.2, 32, 32, 8)); box(192, 384, 64, 64, () => petals(5, 30, 13.5, 32, 32, 6));
  box(128, 448, 64, 64, () => { for (const [x, y, s, a] of [[32, 4, 1, 0]]) { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); for (const k of [-1, 0, 1]) { const q = g.createLinearGradient(0, 0, 0, 56); q.addColorStop(0, col(.6 + (k ? 0 : .1))); q.addColorStop(1, col(k ? .86 : 1)); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(k * 16 - 14, 8, k * 15 - 13, 40, k * 17 - 6, 56); g.quadraticCurveTo(k * 17, 46, k * 17 + 6, 56); g.bezierCurveTo(k * 15 + 13, 40, k * 16 + 14, 8, 0, 0); g.fill(); } g.restore(); } });
  box(192, 448, 64, 64, () => { for (let i = 0; i < 9; i++) { const a = i * 2.4, q = Math.sqrt(i / 9) * 23; petals(5, 10.5, 4.8, 32 + Math.cos(a) * q, 32 + Math.sin(a) * q, 2.4, i); } });
  // кора: дуб с бороздами, берёза белая с чёрточками
  box(256, 384, 64, 128, () => { g.fillStyle = col(.62); g.fillRect(0, 0, 64, 128); for (let i = 0; i < 130; i++) { const x = R(-4, 68), y = R(-20, 128), h = R(14, 44); g.strokeStyle = col(i % 3 ? R(.3, .5) : R(.8, 1)); g.lineWidth = R(1, i % 3 ? 3.4 : 2.4); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + R(-6, 6), y + h * .5, x + R(-3, 3), y + h); g.stroke(); } });
  box(320, 384, 64, 128, () => { g.fillStyle = col(.94); g.fillRect(0, 0, 64, 128); for (let i = 0; i < 46; i++) { g.fillStyle = col(R(.72, .85)); g.fillRect(R(-10, 64), R(128), R(8, 30), R(1, 2.4)); } for (let i = 0; i < 26; i++) { const x = R(-8, 60), y = R(128), w = R(6, 24); g.fillStyle = col(R(.1, .24)); g.beginPath(); g.ellipse(x, y, w * .5, R(1, 3.4), R(-.1, .1), 0, 7); g.fill(); } });
  // хвойный пучок (кусты, молодая хвоя)
  box(384, 384, 128, 96, () => { for (let i = 0; i < 150; i++) { const a = R(-PI, 0) * 1.1 + .15, l = R(28, 56); g.strokeStyle = col(.45 + i / 150 * .5, r()); g.lineWidth = 3; g.beginPath(); g.moveTo(64, 70); g.lineTo(64 + Math.cos(a) * l * 1.05, 70 + Math.sin(a) * l); g.stroke(); } });
  g.fillStyle = col(1, .5); g.fillRect(484, 484, 28, 28);
  const d = g.getImageData(0, 0, N, N).data, o = new Uint8Array(d.length); for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a < 8) { o[i] = 150; o[i + 1] = 128; o[i + 3] = 0; } else { o[i] = d[i]; o[i + 1] = d[i + 1]; o[i + 2] = d[i + 2]; o[i + 3] = a; } }
  fT = tex(o, N, N, { rep: false }); fT.anisotropy = 4; return fT;
}

// ---------- Узор земли 512×512, бесшовный. r: травинки, g: камешки (выпуклость), b: песчинки и рябь, a: сколы и трещины скалы
let gT; export function groundTex() {
  if (gT) return gT; const N = 512, r = rng(77), R = (a, b) => a + r() * (b - a), gray = l => { const v = clamp(l) * 255 | 0; return `rgb(${v},${v},${v})`; }, out = new Uint8Array(N * N * 4), PI = Math.PI;
  const wrap = (x, y, m, f) => { for (const dx of [0, N, -N]) for (const dy of [0, N, -N]) if (x + dx > -m && x + dx < N + m && y + dy > -m && y + dy < N + m) f(x + dx, y + dy); };
  const put = (g, c) => { const d = g.getImageData(0, 0, N, N).data; for (let i = 0; i < N * N; i++) out[i * 4 + c] = d[i * 4]; };
  let g = cvs(N); g.fillStyle = gray(.36); g.fillRect(0, 0, N, N); g.lineCap = 'round';
  for (let i = 0; i < 2600; i++) { const x = R(0, N), y = R(0, N), a = R(-.8, .8) + (i % 7 ? 0 : 3.1), h = R(10, 27), k = .28 + i / 2600 * .5 + R(-.12, .2); wrap(x, y, 30, (X, Y) => { g.strokeStyle = gray(k); g.lineWidth = R(1.6, 3.6); g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.sin(a) * h * .35, Y - h * .6, X + Math.sin(a) * h, Y - Math.cos(a) * h); g.stroke(); }); } put(g, 0);
  g = cvs(N); g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 330; i++) { const x = R(0, N), y = R(0, N), s = i < 60 ? R(11, 21) : R(3.5, 10), e = R(.62, .95), a = R(0, PI); wrap(x, y, 26, (X, Y) => { g.save(); g.translate(X, Y); g.rotate(a); g.scale(1, e); const q = g.createRadialGradient(-s * .2, -s * .2, s * .1, 0, 0, s); q.addColorStop(0, '#fff'); q.addColorStop(.62, gray(.82)); q.addColorStop(.93, gray(.4)); q.addColorStop(1, '#000'); g.fillStyle = '#000'; g.beginPath(); g.arc(0, 0, s + 2, 0, 7); g.fill(); g.fillStyle = q; g.beginPath(); g.arc(0, 0, s, 0, 7); g.fill(); g.restore(); }); } put(g, 1);
  g = cvs(N); g.fillStyle = gray(.5); g.fillRect(0, 0, N, N);
  for (let i = 0; i < 15; i++) for (const [w, l, o] of [[15, .66, 0], [9, .4, 13]]) { g.strokeStyle = gray(l); g.lineWidth = w; g.globalAlpha = .5; g.beginPath(); for (let x = -16; x <= N + 16; x += 16) { const y = (i + .5) * N / 15 + o + Math.sin(x / N * PI * 4 + i) * 7 + Math.sin(x / N * PI * 10 + i * 2.1) * 3; x < 0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); } g.globalAlpha = 1;
  for (let i = 0; i < 5200; i++) { g.fillStyle = gray(i % 2 ? R(.7, 1) : R(.1, .36)); const s = R(1, 2.6); g.fillRect(R(0, N - 2), R(0, N - 2), s, s); } put(g, 2);
  // сколы: ячейки Вороного, грани разной яркости и тёмные швы
  const M = 256, C = 7, pt = []; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) pt.push([(i + R(.1, .9)) / C, (j + R(.1, .9)) / C, R(.42, .86), R(-1, 1), R(-1, 1)]); const V = new Uint8Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = i / M, y = j / M, ci = x * C | 0, cj = y * C | 0; let d1 = 9, d2 = 9, b = null, bx = 0, by = 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const a = (ci + p + C) % C, c = (cj + q + C) % C, P = pt[c * C + a], dx = x - P[0] - (ci + p - a) / C, dy = (y - P[1] - (cj + q - c) / C) * 1.35, d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; b = P; bx = dx; by = dy; } else if (d < d2) d2 = d; } const e = clamp((d2 - d1) * C * 3.2); V[j * M + i] = clamp((b[2] + (bx * b[3] + by * b[4]) * C * .42) * (.35 + .65 * e) + (e > .3 && e < .55 ? .1 : 0)) * 255; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / 2 | 0, y = j / 2 | 0, x1 = x + 1 & 255, y1 = y + 1 & 255, fx = (i & 1) * .5, fy = (j & 1) * .5; out[(j * N + i) * 4 + 3] = (V[y * M + x] * (1 - fx) + V[y * M + x1] * fx) * (1 - fy) + (V[y1 * M + x] * (1 - fx) + V[y1 * M + x1] * fx) * fy; }
  gT = tex(out, N, N); gT.anisotropy = 4; return gT;
}

// ---------- Кучевые облака 512×256 из множества шаров. r, g: наклон поверхности (вправо, вверх), b: затенение в складках, a: до .5 вырез, выше насколько глубоко от края. По ширине бесшовно, v = 0 это низ
let cT; export function cloudTex() {
  if (cT) return cT; const W = 512, H = 256, r = rng(1207), R = (a, b) => a + r() * (b - a), z = new Float32Array(W * H).fill(-1e3), nx = new Float32Array(W * H), ny = new Float32Array(W * H), al = new Float32Array(W * H);
  const ball = (cx, cy, cz, q) => { const q2 = q * q, qi = (q - 1.25) ** 2; for (let y = Math.max(0, Math.ceil(cy - q)), ye = Math.min(H - 1, cy + q); y <= ye; y++) { const dy = y - cy, w = Math.sqrt(q2 - dy * dy); for (let x = Math.ceil(cx - w), xe = cx + w; x <= xe; x++) { const dx = x - cx, d = dx * dx + dy * dy, k = y * W + (x & 511), h = cz + Math.sqrt(q2 - d); if (h > z[k]) { z[k] = h; nx[k] = dx / q; ny[k] = dy / q; } if (al[k] < 1) al[k] = d < qi ? 1 : Math.max(al[k], (q - Math.sqrt(d)) * .8); } } };
  const puff = (x, y, zz, q, l) => { ball(x, y, zz, q); if (l > 1 || q < 7) return; const n = l ? 6 : 10; for (let i = 0; i < n; i++) { const a = R(-.35, Math.PI + .35), t = R(-.5, 1), c = Math.sqrt(1 - t * t * .8), s = q * R(.38, .60); puff(x + Math.cos(a) * c * q * .86, Math.max(9 + s * .3, y + Math.sin(a) * c * q * .86), zz + t * q * .8, s, l + 1); }
    if (!l) for (let i = 0; i < 9; i++) { const a = R(-Math.PI, .4), t = R(.45, .95), c = Math.sqrt(1 - t * t * .9), s = q * R(.24, .42); puff(x + Math.cos(a) * c * q * .9, Math.max(8 + s * .3, y + Math.sin(a) * c * q * .8), zz + t * q * .82, s, 2); } }; // мелкие клубы спереди и снизу, иначе видны гладкие шары
  for (const [x, w, h] of [[50, 50, 96], [146, 30, 40], [252, 78, 150], [366, 26, 46], [440, 42, 76]]) { const n = 5 + (w / 18 | 0); for (let i = 0; i < n; i++) { const t = (i + .5) / n * 2 - 1, q = h * (.16 + .26 * (1 - t * t)) * R(.85, 1.15); puff(x + t * w, 10 + q * .55 + (1 - t * t) * h * .30 * R(.6, 1.1), R(-8, 8), q, 0); } }
  // кудри: мелкие клубы по всей поверхности, без них видны гладкие шары
  for (const [n, a, b] of [[240, 9, 15], [1300, 4, 8]]) for (let i = 0; i < n; i++) { const x = R(0, W) | 0, y = R(12, H - 1) | 0, k = y * W + x, q = R(a, b) * Math.min(1, .55 + y / 160); if (al[k] > .5) ball(x, y, z[k] - q * .42, q); }
  // пустоты внутри облака: небо видно только там, куда можно дойти сверху
  { const out = new Uint8Array(W * H), st = new Int32Array(W * H); let n = 0; const go = k => { if (!out[k] && al[k] <= .5) { out[k] = 1; st[n++] = k; } }; for (let x = 0; x < W; x++) go((H - 1) * W + x); while (n) { const k = st[--n], x = k & 511; go(x < 511 ? k + 1 : k - 511); go(x ? k - 1 : k + 511); if (k >= W) go(k - W); if (k < W * H - W) go(k + W); } for (let k = 0; k < W * H; k++) if (!out[k]) al[k] = 1; }
  // складки: насколько точка ниже соседей
  const B = new Float32Array(W * H), row = new Float32Array(W * H), box = 7; for (let k = 0; k < W * H; k++) if (z[k] < -900) z[k] = -30;
  for (let y = 0; y < H; y++) { let s = 0; for (let x = -box; x <= box; x++) s += z[y * W + (x + W) % W]; for (let x = 0; x < W; x++) { row[y * W + x] = s / (box * 2 + 1); s += z[y * W + (x + box + 1) % W] - z[y * W + (x - box + W) % W]; } }
  for (let x = 0; x < W; x++) { let s = 0; for (let y = -box; y <= box; y++) s += row[clamp(y, 0, H - 1) * W + x]; for (let y = 0; y < H; y++) { B[y * W + x] = s / (box * 2 + 1); s += row[Math.min(H - 1, y + box + 1) * W + x] - row[Math.max(0, y - box) * W + x]; } }
  const wide = (a, R2 = 5) => { const t = new Float32Array(W * H), S2 = (R2 * 2 + 1) ** 2; for (let y = 0; y < H; y++) { let s = 0; for (let x = -R2; x <= R2; x++) s += a[y * W + (x + W) % W]; for (let x = 0; x < W; x++) { row[y * W + x] = s; s += a[y * W + (x + R2 + 1) % W] - a[y * W + (x - R2 + W) % W]; } } for (let x = 0; x < W; x++) { let s = 0; for (let y = -R2; y <= R2; y++) s += row[clamp(y, 0, H - 1) * W + x]; for (let y = 0; y < H; y++) { t[y * W + x] = s / S2; s += row[Math.min(H - 1, y + R2 + 1) * W + x] - row[Math.max(0, y - R2) * W + x]; } } return t; }, wx = wide(nx), wy = wide(ny), wa = wide(wide(al, 9), 9);
  const o = new Uint8Array(W * H * 4), top = W * (H - 1); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = y * W, k = q + x, a1 = q + (x + 1 & 511), a2 = q + (x + 2 & 511), a3 = q + (x + 511 & 511), a4 = q + (x + 510 & 511), b1 = Math.min(k + W, top + x), b2 = Math.min(b1 + W, top + x), b3 = Math.max(k - W, x), b4 = Math.max(b3 - W, x), f = a => (a[k] * 2 + a[a1] + a[a2] + a[a3] + a[a4] + a[b1] + a[b2] + a[b3] + a[b4]) / 10; o[k * 4] = (f(nx) * .26 + wx[k] * .34 + .5) * 255; o[k * 4 + 1] = (f(ny) * .26 + wy[k] * .34 + .5) * 255; o[k * 4 + 2] = clamp(.62 + clamp(z[k] - B[k], -9, 5) * .022) * 255; const e = f(al); o[k * 4 + 3] = (e < .99 ? e * .5 : .5 + clamp(wa[k] * 2 - 1) * .5) * clamp((y - 5) / 16) * 255; }
  cT = tex(o, W, H); cT.wrapT = THREE.ClampToEdgeWrapping; return cT;
}

// Сетка пузырей 256×256: r крупные ячейки, g мелкие: 0 на нити, 1 в середине ячейки. b, a: то же, но нити мягче (отсветы под водой)
let web; export function webTex() {
  if (web) return web; const S = 256, D = new Uint8Array(S * S * 4), r = rng(501);
  const cells = (n, o, k, amp) => { const X = Float32Array.from({ length: n * n }, () => .08 + r() * .84), Y = Float32Array.from({ length: n * n }, () => .08 + r() * .84), P = Array.from({ length: 6 }, () => r() * 6.28), c = S / n; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * 6.2832, v = y / S * 6.2832, gx = (x + (Math.sin(v * 3 + P[0]) + Math.sin(u * 2 + v * 5 + P[1]) * .6) * amp) / c + n, gy = (y + (Math.sin(u * 3 + P[2]) + Math.sin(v * 2 - u * 4 + P[3]) * .6) * amp) / c + n, i = Math.floor(gx), j = Math.floor(gy); let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const m = (j + q) % n * n + (i + p) % n, dx = i + p + X[m] - gx, dy = j + q + Y[m] - gy, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } const e = Math.sqrt(b) - Math.sqrt(a), t = (y * S + x) * 4; D[t + o] = clamp(e * k) * 255; D[t + o + 2] = clamp(1 - e * 2.4) ** 2 * 255; } };
  cells(9, 0, 1.35, 5); cells(17, 1, 1.25, 3); web = new THREE.DataTexture(D, S, S); web.wrapS = web.wrapT = THREE.RepeatWrapping; web.magFilter = THREE.LinearFilter; web.minFilter = THREE.LinearMipmapLinearFilter; web.generateMipmaps = true; web.anisotropy = 4; web.needsUpdate = true; return web;
}
