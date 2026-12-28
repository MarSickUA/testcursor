// План склепа: клетки 2.8 м, высота пола, стены и проёмы, коллайдеры, скала вокруг, запечённый свет, карта
import { THREE, clamp, smooth, lerp, noise } from '../core.js';

export const C = 2.8, N = 35, HALF = N * C / 2, TOP = 4.6; // клетка, клеток в стороне, полразмера мира, высота стены со вторым ярусом
// Буква: комната, маленькая буква: коридор. 1 2 3 4: клетка со срезанным углом (северо-запад, северо-восток, юго-запад, юго-восток). Точка: скала
const PLAN = `...................................
...............1MMM2...............
..............1MMMMM2..............
..............MMMMMMM.....JJJJJJ...
..............MMMMMMM.....JJJJJJ...
..............MMMMMMM.....JJJJJJ...
..............3MMMMM4.....JJJJJJ...
...............3MMM4......JJJJJJ...
................KKK..........j.....
................KKK..........j.....
.....1III2......KKK.....HHHHHHHH...
.....IIIII......KKK.....HHHHHHHH...
.....IIIII......KKK.....HHHHHHHH...
.....IIIII......KKK.....HHHHHHHH...
.....3III4......KKK.....HHHHHHHH...
.......e........KKK........h.......
....EEEEEEE....1DDD2...FFFFFFF.....
....EEEEEEE....DDDDD...FFFFFFF.....
....EEEEEEEccccDDDDDbbbFFFFFFF.....
....EEEEEEE....DDDDD...FFFFFFF.....
....EEEEEEE....3DDD4...FFFFFFF.....
.....SS.........CCC........g.......
.....SS.........CCC.....GGGGG......
................CCC.....GGGGG......
................CCC.....GGGGG......
................CCC.....GGGGG......
..............BBBBBBB..............
..............BBBBBBB..............
..............BBBBBBB..............
..............BBBBBBB..............
..............BBBBBBB..............
................AAA................
................AAA................
................AAA................
................AAA................`.split('\n');
// Проёмы: клетка, куда ведёт (n e s w), вид. arch: арка, door: дверной косяк, open: без стены, gate: решётка с замком, crack: трещина в тайник
const DOORS = [[17, 31, 'n', 'arch'], [17, 26, 'n', 'arch'], [17, 21, 'n', 'arch'], [17, 16, 'n', 'gate'], [17, 8, 'n', 'arch'], [15, 18, 'w', 'door'], [11, 18, 'w', 'door'], [7, 16, 'n', 'arch'], [7, 15, 'n', 'open'], [19, 18, 'e', 'door'], [22, 18, 'e', 'door'], [27, 16, 'n', 'arch'], [27, 15, 'n', 'open'], [29, 10, 'n', 'open'], [29, 8, 'n', 'arch'], [27, 20, 's', 'door'], [27, 21, 's', 'open'], [5, 20, 's', 'crack']];

export const RM = new Array(N * N).fill(''), DG = new Uint8Array(N * N), HT = new Float32Array(N * N), SZ = new Float32Array(N * N), ROOMS = {};
for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) { const ch = PLAN[k][i], c = k * N + i; if (ch === '.') continue; if (ch > '0' && ch < '5') { DG[c] = +ch; RM[c] = PLAN[k][ch === '1' || ch === '3' ? i + 1 : i - 1]; if (RM[c] > '0' && RM[c] < '5') RM[c] = 'M'; } else RM[c] = ch; }
for (let c = 0; c < N * N; c++) if (RM[c]) { const i = c % N, k = c / N | 0, r = ROOMS[RM[c]] ??= { id: RM[c], i0: i, i1: i, k0: k, k1: k, cells: [] }; r.cells.push(c); r.i0 = Math.min(r.i0, i); r.i1 = Math.max(r.i1, i); r.k0 = Math.min(r.k0, k); r.k1 = Math.max(r.k1, k); }
export const cx = i => (i + .5) * C - HALF; // центр клетки по x или z
for (const r of Object.values(ROOMS)) { r.x = (r.i0 + r.i1 + 1) / 2 * C - HALF; r.z = (r.k0 + r.k1 + 1) / 2 * C - HALF; r.hx = (r.i1 - r.i0 + 1) / 2 * C; r.hz = (r.k1 - r.k0 + 1) / 2 * C; }
// Высоты: тронный зал на этаж ниже, вход на этаж выше, затопленный зал в низине, между ними лестницы (наклон вдоль z)
for (const r of Object.values(ROOMS)) for (const c of r.cells) { const k = c / N | 0; let h = 0, s = 0; if (r.id === 'M') h = -C; else if (r.id === 'H') h = -.7; else if (r.id === 'A') { h = k > 33 ? C : k > 31 ? (k - 31.5) * 1.4 : 0; s = k === 32 || k === 33 ? .5 : 0; } else if (r.id === 'K' && k < 10) { h = (k - 9.5) * 1.4; s = .5; } else if (r.id === 'h') { h = -.35; s = .25; } else if (r.id === 'j') { h = k === 8 ? -.175 : -.525; s = -.125; } HT[c] = h; SZ[c] = s; }
const at = (i, k) => i < 0 || k < 0 || i >= N || k >= N ? '' : RM[k * N + i];
{ const F = HT.slice(); for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) if (!at(i, k)) { let h = -9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (at(i + a, k + b)) h = Math.max(h, HT[(k + b) * N + i + a]); F[k * N + i] = h < -8 ? 0 : h; } HT.set(F); } // скала помнит высоту соседнего пола: по ней считается верх коллайдеров

// Помосты: круги [x, z, r, высота] и прямоугольник; клетки с ними помечены, остальные не проверяются
const UP = new Uint8Array(N * N), step = (c, x, z) => { if (UP[c] === 1) { const d = Math.hypot(x, z + 43.3); return d < 2.75 ? .33 : d < 3.6 ? .16 : 0; } return Math.abs(x - 19.9) < 1.35 && Math.abs(z - 18.2) < 1.85 ? .24 : 0; }; for (const [r, n, x0, x1, z0, z1] of [['M', 1, -3.8, 3.8, -47, -39.6], ['G', 2, 18.3, 21.3, 16.3, 20.1]]) for (const c of ROOMS[r].cells) { const x = cx(c % N), z = cx(c / N | 0); if (x + C / 2 > x0 && x - C / 2 < x1 && z + C / 2 > z0 && z - C / 2 < z1) UP[c] = n; }
// Ровный ли пол вокруг точки: на ступенях и у стен наклейки не лежат
export const floorIn = (x, z, r) => { const f = (a, b) => { const i = Math.floor((a + HALF) / C), k = Math.floor((b + HALF) / C), c = k * N + i; return RM[c] && !SZ[c] ? HT[c] : null; }, h = f(x, z); return h !== null && [[r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => f(x + a, z + b) === h); };
export function heightAt(x, z) { const i = Math.floor((x + HALF) / C), k = Math.floor((z + HALF) / C); if (i < 0 || k < 0 || i >= N || k >= N) return 0; const c = k * N + i, s = SZ[c], h = s ? HT[c] + s * (z - (k + .5) * C + HALF) : HT[c]; return UP[c] ? h + step(c, x, z) : h; }
export const floorAt = (x, z) => { const h = heightAt(x, z), i = Math.floor((x + HALF) / C), k = Math.floor((z + HALF) / C), c = k * N + i; return UP[c] ? h - step(c, x, z) : h; }; // пол без помостов: от него считается обстановка
export function roomAt(x, z) { const i = Math.floor((x + HALF) / C), k = Math.floor((z + HALF) / C); return i < 0 || k < 0 || i >= N || k >= N ? '' : RM[k * N + i]; }
export const roomDist = (r, x, z) => Math.hypot(Math.max(0, Math.abs(x - r.x) - r.hx), Math.max(0, Math.abs(z - r.z) - r.hz));
// Нижняя кромка пола клетки: от неё растут стены
const base = c => HT[c] - Math.abs(SZ[c]) * C / 2;
// Этаж числом 0..15 (шаг 0.7 м от -2.8), нужен шейдеру
export const floorIx = y => clamp(Math.round((y + 2.8) / .7), 0, 15);

// ---------- стены. t: half (за ней скала), full (видна с двух сторон), diag, arch, door, gate, crack; a: лицом в комнату
export const walls = [], posts = [];
const DIR = { n: [0, -1, 0], e: [1, 0, -Math.PI / 2], s: [0, 1, Math.PI], w: [-1, 0, Math.PI / 2] }, CUT = { 1: 'nw', 2: 'ne', 3: 'sw', 4: 'se' }, back = { n: 's', s: 'n', e: 'w', w: 'e' };
{
  const op = {}; for (const [i, k, d, t] of DOORS) { op[i + ',' + k + d] = t; op[i + DIR[d][0] + ',' + (k + DIR[d][1]) + back[d]] = t; } const V = new Map(), touch = (x, z, dx, dz, w) => { const q = x + ',' + z; if (!V.has(q)) V.set(q, { x, z, L: [] }); V.get(q).L.push([dx, dz, w]); };
  for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
    const c = k * N + i, r = RM[c]; if (!r) continue; for (const d in DIR) {
      if (DG[c] && CUT[DG[c]].includes(d)) continue; const [dx, dz, a] = DIR[d], nb = at(i + dx, k + dz), t = op[i + ',' + k + d]; if (nb === r && !t) continue; if (nb && (d === 'n' || d === 'w')) continue; // общую стену строим один раз
      const w = { x: cx(i) + dx * C / 2, z: cx(k) + dz * C / 2, a, i, k, d, r, nb, t: t || (nb ? 'full' : 'half'), y: nb ? Math.min(base(c), base((k + dz) * N + i + dx)) : base(c), len: C }; walls.push(w); if (w.t === 'open') { const o = [dz, dx]; for (const s of [-1, 1]) touch(2 * i + 1 + dx + o[0] * s, 2 * k + 1 + dz + o[1] * s, 0, 0, w); continue; }
      const e = [Math.abs(dz), Math.abs(dx)]; for (const s of [-1, 1]) touch(2 * i + 1 + dx + e[0] * s, 2 * k + 1 + dz + e[1] * s, -e[0] * s, -e[1] * s, w);
    }
    if (DG[c]) { const q = DG[c], a = { 1: Math.PI / 4, 2: -Math.PI / 4, 3: Math.PI * .75, 4: -Math.PI * .75 }[q], w = { x: cx(i), z: cx(k), a, i, k, d: 'x', r, nb: '', t: 'diag', y: base(c), len: C * Math.SQRT2 }; walls.push(w); const s = q === 1 || q === 4 ? 1 : -1; touch(2 * i + 1 + s, 2 * k, 1, 2, w); touch(2 * i + 1 - s, 2 * k + 2, 1, 2, w); }
  }
  // Столб там, где стена кончается, поворачивает наружу или срезается угол
  for (const { x, z, L } of V.values()) { const X = x / 2 | 0, Q = z / 2 | 0; let n = 0, y = 9; for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (at(X + a, Q + b)) { n++; y = Math.min(y, base((Q + b) * N + X + a)); } const line = L.length === 2 && L[0][0] === -L[1][0] && L[0][1] === -L[1][1], dg = L.some(l => l[1] === 2), dd = dg && L.length === 2 && L.every(l => l[1] === 2); if (line || dd || L.length === 2 && !dg && n === 1 && L[0][2].t !== 'open') continue; const w = L[0][2]; posts.push({ x: x * C / 2 - HALF, z: z * C / 2 - HALF, y, r: w.r, nb: w.nb }); }
}
// Стена комнаты r на клетке (i, k) со стороны d: точка на внутренней грани, поворот лицом в комнату
export function wallAt(i, k, d, off = .2) { const [dx, dz, a] = DIR[d]; return { x: cx(i) + dx * (C / 2 - off), z: cx(k) + dz * (C / 2 - off), a, y: base(k * N + i), wx: cx(i) + dx * C / 2, wz: cx(k) + dz * C / 2 }; }

export const wallOf = (i, k, d) => { const q = wallAt(i, k, d); return walls.find(w => Math.abs(w.x - q.wx) < .1 && Math.abs(w.z - q.wz) < .1); }; // проём или стена по клетке и стороне

export function wallColliders(cols) {
  const box = (w, u, v, hx, hz, o = {}) => cols.add({ x: w.x + u * Math.cos(w.a) + v * Math.sin(w.a), z: w.z - u * Math.sin(w.a) + v * Math.cos(w.a), hx, hz, a: w.a, wall: true, h: TOP, ...o }); // u вдоль стены, v внутрь комнаты
  for (const w of walls) {
    if (w.t === 'half') box(w, 0, -.55, C / 2 + .02, .85); else if (w.t === 'diag') box(w, 0, -.45, w.len / 2, .75); else if (w.t === 'full') box(w, 0, 0, C / 2 + .02, .3);
    else if (w.t === 'arch' || w.t === 'gate') { for (const s of [-1, 1]) box(w, s * 1.27, 0, .2, .3); if (w.t === 'gate') w.col = box(w, 0, 0, C / 2, .22); } else if (w.t === 'door') for (const s of [-1, 1]) box(w, s * 1.13, 0, .29, .28); else if (w.t === 'crack') w.col = box(w, 0, 0, C / 2 + .02, .3);
  }
  for (const p of posts) cols.add({ x: p.x, z: p.z, hx: .42, hz: .42, a: 0, wall: true, h: TOP });
}

// ---------- скала: тёмный верх за стенами. push(x, y, z, d): вершина и её удаление от комнат в клетках
export function rockQuads(quad) {
  const S = 2, M = N * S, near = new Float32Array((M + 9) * (M + 9)).fill(99), top = new Float32Array((M + 9) * (M + 9)).fill(-9), W = M + 9, id = (a, b) => (b + 4) * W + a + 4; // вершины через 1.4 м с запасом в две клетки по краям
  for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) if (at(i, k)) { const y = base(k * N + i) + TOP; for (let b = -5; b <= S + 5; b++) for (let a = -5; a <= S + 5; a++) { const A = i * S + a, B = k * S + b; if (A < -4 || B < -4 || A > M + 4 || B > M + 4) continue; const d = Math.max(-a, a - S, -b, b - S, 0), q = id(A, B); if (d < near[q]) { near[q] = d; if (!d) top[q] = y; } if (d < 3 && (!d || near[q])) top[q] = Math.max(top[q], y); } }
  const V = (A, B) => { const q = id(A, B), x = A * C / S - HALF, z = B * C / S - HALF, d = near[q], n = noise(x * .55 + 60, z * .55 + 60), y = top[q] > -8 ? top[q] : TOP; return [x + (d ? (n - .5) * .7 : 0), y - .06 + (d ? smooth(0, 3, d) * (.5 + n * 1.9) : 0), z + (d ? (noise(x * .6 + 9, z * .6 + 30) - .5) * .7 : 0), d]; };
  for (let B = -4; B < M + 4; B++) for (let A = -4; A < M + 4; A++) { const i = Math.floor(A / S), k = Math.floor(B / S), c = k * N + i, r = at(i, k), a = A - i * S, b = B - k * S, q = [[A, B], [A, B + 1], [A + 1, B + 1], [A + 1, B]]; if (Math.min(...q.map(([u, v]) => near[id(u, v)])) > 4) continue; if (r && !DG[c]) continue;
    const P = q.map(([u, v]) => V(u, v)); if (!r) { quad(P, i, k); continue; } const g = DG[c], u = g === 2 || g === 4 ? 1 - a : a, v = g > 2 ? 1 - b : b; if (u + v === 0) quad(P, i, k); else if (u + v === 1) quad(g === 1 ? [P[0], P[1], P[3]] : g === 2 ? [P[0], P[2], P[3]] : g === 3 ? [P[0], P[1], P[2]] : [P[1], P[2], P[3]], i, k); }
}
const beyond = (g, u, v) => g === 1 ? u + v < 1 : g === 2 ? 1 - u + v < 1 : g === 3 ? u + 1 - v < 1 : 2 - u - v < 1; // u, v: 0..1 внутри клетки; за срезом скала

// ---------- запечённый свет: вид сверху, rgb: корень из света, a: затенение у стен и мебели
export const LK = 3.2;
export async function bakeLight(lamps, solids, soft, tick = () => {}) {
  const M = 490, s = 2 * HALF / M, n = M * M, occ = new Uint8Array(n), fur = new Uint8Array(n), L = new Float32Array(n * 3), ix = v => Math.floor((v + HALF) / s), P = v => (v + .5) * s - HALF;
  for (let b = 0; b < M; b++) for (let a = 0; a < M; a++) { const u = P(a) + HALF, v = P(b) + HALF, i = u / C | 0, k = v / C | 0, c = k * N + i; if (!RM[c] || DG[c] && beyond(DG[c], u / C - i, v / C - k)) occ[b * M + a] = 1; }
  const fill = (arr, o, grow = 0) => { const R = o.r ?? Math.hypot(o.hx, o.hz), ca = Math.cos(o.a || 0), sa = Math.sin(o.a || 0); for (let b = Math.max(0, ix(o.z - R - grow)); b <= Math.min(M - 1, ix(o.z + R + grow)); b++) for (let a = Math.max(0, ix(o.x - R - grow)); a <= Math.min(M - 1, ix(o.x + R + grow)); a++) { const dx = P(a) - o.x, dz = P(b) - o.z; if (o.r !== undefined ? dx * dx + dz * dz < (o.r + grow) ** 2 : Math.abs(dx * ca - dz * sa) < o.hx + grow && Math.abs(dx * sa + dz * ca) < o.hz + grow) arr[b * M + a] = 1; } };
  for (const o of solids) fill(occ, o); for (const o of soft) fill(fur, o); await tick(.2);
  for (let q = 0; q < lamps.length; q++) {
    const o = lamps[q], c = new THREE.Color(o.c), r = o.br || 8, p = o.b ?? 1.4, A = (o.x + HALF) / s, B = (o.z + HALF) / s, R = r / s; for (let b = Math.max(0, Math.floor(B - R)); b <= Math.min(M - 1, B + R); b++) for (let a = Math.max(0, Math.floor(A - R)); a <= Math.min(M - 1, A + R); a++) {
      const w = b * M + a; if (occ[w]) continue; const dx = A - a - .5, dz = B - b - .5, d2 = (dx * dx + dz * dz) * s * s, k = 1 - d2 / (r * r); if (k <= 0) continue; const m = Math.max(Math.abs(dx), Math.abs(dz)) - 2 | 0; let v = 1; for (let t = 2; t < m; t += 1.5) { const g = t / (m + 2), X = a + .5 + dx * g | 0, Y = b + .5 + dz * g | 0; if (occ[Y * M + X]) { v = 0; break; } if (fur[Y * M + X]) v *= .93; }
      const I = p * k * k / (1 + d2 * (o.f ?? .16)) * (v ? .25 + v * .75 : .05); L[w * 3] += c.r * I; L[w * 3 + 1] += c.g * I; L[w * 3 + 2] += c.b * I; }
    if (q % 24 === 23) await tick(.2 + q / lamps.length * .5);
  }
  // мягкие края теней
  const T = new Float32Array(n * 3); for (let pass = 0; pass < 2; pass++) for (const o of [1, M]) { for (let w = M; w < n - M; w++) { if (occ[w]) continue; const l = occ[w - o] ? w : w - o, g = occ[w + o] ? w : w + o; for (let h = 0; h < 3; h++) T[w * 3 + h] = (L[l * 3 + h] + L[w * 3 + h] * 2 + L[g * 3 + h]) * .25; } L.set(T); } await tick(.8);
  const dist = src => { const D = new Float32Array(n); for (let w = 0; w < n; w++) D[w] = src[w] ? 0 : 99; for (let b = 1; b < M - 1; b++) for (let a = 1; a < M - 1; a++) { const w = b * M + a; D[w] = Math.min(D[w], D[w - 1] + 1, D[w - M] + 1, D[w - M - 1] + 1.41, D[w - M + 1] + 1.41); } for (let b = M - 2; b > 0; b--) for (let a = M - 2; a > 0; a--) { const w = b * M + a; D[w] = Math.min(D[w], D[w + 1] + 1, D[w + M] + 1, D[w + M + 1] + 1.41, D[w + M - 1] + 1.41); } return D; };
  const D1 = dist(occ), D2 = dist(fur), O = new Uint8Array(n * 4), ao = new Float32Array(n); for (let w = 0; w < n; w++) ao[w] = lerp(.42, 1, smooth(0, 1.5, D1[w] * s + .1)) * lerp(.5, 1, smooth(0, .7, D2[w] * s));
  for (let pass = 0; pass < 4; pass++) { const add = []; for (let w = M; w < n - M; w++) if (occ[w]) { let k = 0, r = 0, g = 0, b = 0, q = 0; for (const o of [-1, 1, -M, M]) if (!occ[w + o]) { k++; r += L[(w + o) * 3]; g += L[(w + o) * 3 + 1]; b += L[(w + o) * 3 + 2]; q += ao[w + o]; } if (k) add.push([w, r / k, g / k, b / k, q / k]); } for (const [w, r, g, b, q] of add) { L[w * 3] = r; L[w * 3 + 1] = g; L[w * 3 + 2] = b; ao[w] = q; occ[w] = 0; } } // свет чуть заходит под стены, чтобы у плинтуса не было чёрной каймы
  for (let w = 0; w < n; w++) { for (let h = 0; h < 3; h++) O[w * 4 + h] = Math.min(255, Math.sqrt(L[w * 3 + h] / LK) * 255); O[w * 4 + 3] = ao[w] * 255; }
  const t = new THREE.DataTexture(O, M, M); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// ---------- карта комнат для интерфейса
export function drawPlan() {
  const cv = document.createElement('canvas'), S = 28; cv.width = cv.height = N * S; const x = cv.getContext('2d'), col = { A: '#7d8aa6', B: '#6d6a80', C: '#7d4a44', D: '#5b7d80', E: '#7a6048', F: '#8a5f40', G: '#a5843a', H: '#2f7385', I: '#a89a5c', J: '#547a52', K: '#74404a', M: '#8e3440', S: '#6d5f42' };
  x.fillStyle = '#10131f'; x.fillRect(0, 0, cv.width, cv.height); const path = (i, k, g) => { const a = i * S, b = k * S, P = [[a, b], [a + S, b], [a + S, b + S], [a, b + S]]; if (g) P.splice({ 1: 0, 2: 1, 3: 3, 4: 2 }[g], 1); x.beginPath(); P.forEach((p, q) => q ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); };
  for (let pass = 0; pass < 2; pass++) for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) { const r = at(i, k); if (!r || r === 'S') continue; path(i, k, DG[k * N + i]); if (!pass) { x.lineWidth = 9; x.strokeStyle = '#e8d9b0'; x.stroke(); } else { x.fillStyle = col[r] || '#5a5f73'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = x.fillStyle; x.stroke(); if (SZ[k * N + i] > .3) { x.strokeStyle = '#ffffff44'; x.lineWidth = 2; for (let q = 0; q < 4; q++) { x.beginPath(); x.moveTo(i * S, k * S + 3 + q * 7); x.lineTo(i * S + S, k * S + 3 + q * 7); x.stroke(); } } } }
  x.lineWidth = 5; for (const w of walls) if (w.nb && w.t !== 'open' && w.nb !== 'S' && w.r !== 'S') { const X = (w.x + HALF) / C * S, Y = (w.z + HALF) / C * S, h = S / 2, v = w.d === 'e' || w.d === 'w'; x.strokeStyle = w.t === 'full' ? '#e8d9b0' : w.t === 'gate' ? '#ff6a50' : '#8d7f66'; x.lineWidth = w.t === 'full' ? 5 : 3; x.beginPath(); x.moveTo(X - (v ? 0 : h), Y - (v ? h : 0)); x.lineTo(X + (v ? 0 : h), Y + (v ? h : 0)); x.stroke(); }
  return cv;
}
