// Карта: иллюминатор в углу, большая карта в книге, стрелка к цели
import { G, clamp, dist2 } from './core.js';
import { Z, near } from './zone.js';
import { S, QUESTS } from './data.js';
import { builds } from './builds.js';
import { mobs } from './mobs.js';
import { $, set, tog } from './ui-kit.js';
import { SIDE, side, sideState, sideGoal, sideSpots } from './side.js';

let base = null, seek = 0, seekAt = null, seekK = ''; const INK = '#2a160b';
// Чем занять стрелку, если у задания нет места: ближайший нужный ресурс. По названию задания
const NEAREST = { 'Собери древесину': ['oak', 'pine', 'palm'], 'Сделай каменный топор': ['rock', 'fiber'], 'Построй печь': ['ore', 'rock'], 'Сделай каменную кирку': ['rock'] };
const NAMES = { isle: { light: 'Маяк', camp: 'Лагерь', crypt: 'Старое кладбище', boat: 'Причал', cave: 'Старая шахта', den: 'Логово вожака', stones: 'Круг камней', mill: 'Мельница', tower: 'Вышка' }, ash: { dragon: 'Логово дракона', boat: 'Лодка' }, cave: { exit: 'Выход', queen: 'Логово Матки' }, crypt: { exit: 'Выход' } }, EXTRA = { isle: [[-72, 30, 'Лиловая роща'], [-28, -60, 'Гора'], [-12, 95, 'Место крушения']] };

// Картинка местности: берём раскраску рельефа, кладём тени от склонов, глубину моря и линию прибоя
export function bakeMap(z) {
  base = null; if (!z.map) return; if (z.map.canvas) { base = z.map.canvas; return; }
  const T = z.map.ts, s = z.map.size, N = Math.min(T, 512), c = base = z.map.canvas = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = N; const d = x.createImageData(N, N), D = d.data, h = new Float32Array(N * N), t = z.terrain, sea = z.water !== null, st = s / N; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = t.heightAt((i + .5) * st - s / 2, (j + .5) * st - s / 2);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, o = k * 4, H = h[k], q = ((j * T / N | 0) * T + (i * T / N | 0)) * 4; let r = z.map.px[q], g = z.map.px[q + 1], b = z.map.px[q + 2]; const l = clamp(1 + ((h[k - (i > 0)] - h[k + (i < N - 1)]) + (h[k - (j > 0) * N] - h[k + (j < N - 1) * N])) * .16 / st, .62, 1.3); r *= l; g *= l; b *= l;
    if (sea && H < .1) { const e = clamp(-H / 5), w = H > -.35 ? 1 : H < -1.1 && H > -1.35 || H < -2.4 && H > -2.6 ? .35 : 0; r = 74 - e * 50 + w * 120; g = 178 - e * 88 + w * 60; b = 190 - e * 66 + w * 50; if (H > 0) { r = 88; g = 62; b = 40; } } D[o] = r; D[o + 1] = g; D[o + 2] = b; D[o + 3] = 255;
  } x.putImageData(d, 0, 0);
}

// ---------- куда идти
function nearest(L) { const p = G.player, now = G.clock, k = L.join(); if (k === seekK && now < seek) return seekAt; seek = now + .7; seekK = k; let bd = 45; seekAt = null; near(p.x, p.z, 45, n => { if (!L.includes(n.kind)) return; const d = dist2(n.x, n.z, p.x, p.z); if (d < bd) { bd = d; seekAt = [n.x, n.z]; } }); return seekAt; }
const main = () => { const q = QUESTS[S.quest]; if (!q) return null; if (q.at) return (typeof q.at === 'function' ? q.at(Z) : Z.places?.[q.at]) || Z.places?.exit || null; return Z.outdoor && NEAREST[q.t] ? nearest(NEAREST[q.t]) : null; };
// За чем следит игрок: поручение, если выбрано, иначе главное задание. {k: ключ, t, h, v, n, at, ready}
export function track() {
  const id = S.flags.follow, s = id && SIDE.find(q => q.id === id), st = s && sideState(s); if (st === 'on' || st === 'ready') { const v = Math.min(side(id).n, s.k), many = s.k > 1 && st === 'on'; return { k: id + st, t: s.t + (many ? `: ${v}/${s.k}` : ''), h: st === 'ready' ? `Готово. Вернись: ${s.n}` : s.h, v, n: many ? s.k : 1, at: sideGoal(s), ready: st === 'ready' }; }
  const q = QUESTS[S.quest]; if (!q) return { k: 'end', t: 'Острова спасены', h: 'Строй, рыбачь и помогай жителям', v: 0, n: 1, at: null }; const v = Math.min(q.v(), q.n), c = q.n > 4; return { k: 'm' + S.quest, t: c ? `${q.t}: ${v}/${q.n}` : q.t, h: q.h, v, n: c ? q.n : 1, at: main() };
}
export function compass(E, at) { const p = G.player, d = dist2(at[0], at[1], p.x, p.z), a = Math.round((180 - (Math.atan2(at[0] - p.x, at[1] - p.z) - G.cam.yaw) * 57.296) / 4) * 4; if (E.qar._a !== a) E.qar.style.transform = `rotate(${E.qar._a = a}deg)`; set(E.qm, (d < 20 ? Math.round(d) : Math.round(d / 5) * 5) + ' м'); tog(E.qa, 'here', d < 5); }

// ---------- значки. f: точка мира → точка холста, s: размер; x._up: на сколько повёрнут холст, чтобы значки стояли прямо
function pin(x, u, v, s, c, sym) { x.save(); x.translate(u, v); x.rotate(-x._up || 0); x.scale(s, s); x.beginPath(); x.arc(0, 0, 8, 0, 7); x.fillStyle = c; x.fill(); x.lineWidth = 2; x.strokeStyle = INK; x.stroke(); x.fillStyle = INK; x.strokeStyle = INK; x.lineWidth = 1.8; x.beginPath(); SYM[sym]?.(x); x.restore(); }
const SYM = {
  home: x => { x.moveTo(-5, 0); x.lineTo(0, -5); x.lineTo(5, 0); x.lineTo(3.4, 0); x.lineTo(3.4, 4); x.lineTo(-3.4, 4); x.lineTo(-3.4, 0); x.fill(); }, camp: x => { x.moveTo(0, -5); x.lineTo(5.500, 4); x.lineTo(1.400, 4); x.lineTo(0, 1); x.lineTo(-1.400, 4); x.lineTo(-5.500, 4); x.fill(); },
  chest: x => { x.fillRect(-4.500, -3, 9, 2.400); x.fillRect(-4.500, .2, 9, 3.400); }, light: x => { x.moveTo(-3, 5); x.lineTo(-1.600, -2.500); x.lineTo(1.600, -2.500); x.lineTo(3, 5); x.fill(); x.fillRect(-2, -5.500, 4, 2.200); }, skull: x => { x.arc(0, -1, 4.200, 0, 7); x.rect(-2.200, 1.500, 4.400, 3); x.fill(); x.fillStyle = '#fff6e0'; x.beginPath(); x.arc(-1.700, -1, 1.200, 0, 7); x.arc(1.700, -1, 1.200, 0, 7); x.fill(); },
  gem: x => { x.moveTo(0, -5); x.lineTo(4, -1); x.lineTo(0, 5); x.lineTo(-4, -1); x.fill(); }, boat: x => { x.moveTo(-5, 1); x.lineTo(5, 1); x.lineTo(3, 4.500); x.lineTo(-3, 4.500); x.fill(); x.beginPath(); x.moveTo(.5, 0); x.lineTo(.5, -5.500); x.lineTo(4.500, 0); x.fill(); }, new: x => { x.font = '900 13px Rubik'; x.textAlign = 'center'; x.fillText('!', 0, 4.700); }, ready: x => { x.font = '900 13px Rubik'; x.textAlign = 'center'; x.fillText('?', 0, 4.700); }, door: x => { x.moveTo(-4, 5); x.lineTo(-4, -1); x.arc(0, -1, 4, Math.PI, 0); x.lineTo(4, 5); x.fill(); }, spot: x => { x.arc(0, 0, 3, 0, 7); x.fill(); }, ring: x => { for (let i = 0; i < 5; i++) { x.rect(Math.sin(i * 1.257) * 4 - 1.100, -Math.cos(i * 1.257) * 4 - 1.500, 2.200, 3); } x.fill(); }, mill: x => { x.fillRect(-1.200, 0, 2.400, 5); for (const s of [-1, 1]) { x.moveTo(-4 * s, -5); x.lineTo(4 * s, 2.200); } x.stroke(); }, tower: x => { x.fillRect(-3.200, -5, 6.400, 3); x.moveTo(-2, -2); x.lineTo(-3.500, 5); x.moveTo(2, -2); x.lineTo(3.500, 5); x.moveTo(-3, 2); x.lineTo(3, 2); x.stroke(); },
};
const PLACE = { exit: ['#fff6e0', 'door'], light: ['#ff9a7a', 'light'], camp: ['#fff6e0', 'camp'], crypt: ['#b9c9b0', 'skull'], boat: ['#9fd8ff', 'boat'], cave: ['#c8b0ff', 'gem'], den: ['#ffb8a0', 'skull'], stones: ['#a8f0e0', 'ring'], mill: ['#f4e2b0', 'mill'], tower: ['#f4e2b0', 'tower'], dragon: ['#ff9a5a', 'skull'] };
function marks(x, f, s, small) {
  const p = G.player, nr = (a, b, d = 50) => !small || dist2(a, b, p.x, p.z) < d, at = (a, b, c, y, k = 1) => { const [u, v] = f(a, b); pin(x, u, v, s * k, c, y); };
  for (const m of Z.marks?.() || []) { const [u, v] = f(m.x, m.z); x.beginPath(); x.arc(u, v, (m.r || 4) * s, 0, 7); x.fillStyle = m.c || '#fff'; x.fill(); x.lineWidth = 1.5 * s; x.strokeStyle = INK; x.stroke(); }
  for (const c of Z.chests) if (!S.chests[c.id] && nr(c.x, c.z)) at(c.x, c.z, '#ffcf55', 'chest', .82); const seen = new Set; for (const k in PLACE) { const q = Z.places?.[k]; if (!q || k === 'dragon' && Z.places.boat === q || seen.has(q) || k !== 'exit' && Z.marks) continue; seen.add(q); if (nr(...q, k === 'light' ? 999 : 60)) at(...q, ...PLACE[k]); }
  if (S.home && (S.home[2] || 'isle') === Z.id) at(S.home[0], S.home[1], '#a8e07a', 'home'); else { const b = builds.find(b => b.d.k === 'fire'); if (b) at(b.d.x, b.d.z, '#a8e07a', 'home'); }
  for (const q of sideSpots()) if (nr(q.x, q.z)) at(q.x, q.z, q.s === 'spot' ? '#7fdcff' : '#ffd23e', q.s, q.s === 'spot' ? .8 : .9);
  if (small) for (const m of mobs) if (m.hp > 0 && m.D.dmg && !m.D.calm && nr(m.x, m.z)) { const [u, v] = f(m.x, m.z); x.beginPath(); x.arc(u, v, (m.D.boss ? 6 : 3.400) * s, 0, 7); x.fillStyle = '#ff4a3a'; x.fill(); x.lineWidth = 1.5 * s; x.strokeStyle = '#3a0806'; x.stroke(); }
  const g = track().at; if (g) { const [u, v] = f(...g), k = 1 + Math.sin(performance.now() / 260) * .12; x.save(); x.translate(u, v); x.rotate(-x._up || 0); if (!small) x.translate(0, -6 * s); x.scale(s * k, s * k); x.beginPath(); x.moveTo(0, 9); x.bezierCurveTo(-3, 3, -8, 0, -8, -4.500); x.arc(0, -4.500, 8, Math.PI, 0); x.bezierCurveTo(8, 0, 3, 3, 0, 9); x.fillStyle = '#ff5a3a'; x.fill(); x.lineWidth = 2; x.strokeStyle = INK; x.stroke(); x.beginPath(); x.arc(0, -4.500, 3.200, 0, 7); x.fillStyle = '#fff6e0'; x.fill(); x.restore(); }
  const [u, v] = f(p.x, p.z); x.save(); x.translate(u, v); x.rotate(Math.PI - p.rot); x.scale(s, s); x.beginPath(); x.moveTo(0, -11); x.lineTo(8, 8); x.lineTo(0, 4); x.lineTo(-8, 8); x.closePath(); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 2.400; x.strokeStyle = '#0b2135'; x.stroke(); x.restore();
}
// Маленькая карта: крутится вместе с камерой
let mc, mx, north; export function mini() {
  mc ??= $('#mini'); mx ??= mc.getContext('2d'); north ??= $('#north'); const W = mc.width, R = W / 2, x = mx, p = G.player, K = (Z.outdoor ? 1.35 : 3) * W / 132, y = G.cam.yaw; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = Z.outdoor ? Z.water === null ? '#3a2a2a' : '#18649a' : '#141826'; x.fillRect(0, 0, W, W); x.translate(R, R); x.rotate(y);
  if (base) { const s = Z.map.size, T = base.width / s, w = W / K * 1.5; x.drawImage(base, (p.x + s / 2 - w / 2) * T, (p.z + s / 2 - w / 2) * T, w * T, w * T, -w / 2 * K, -w / 2 * K, w * K, w * K); }
  const M = R * .8; x._up = y; marks(x, (a, b) => { let dx = (a - p.x) * K, dz = (b - p.z) * K; const l = Math.hypot(dx, dz); if (l > M) { dx *= M / l; dz *= M / l; } return [dx, dz]; }, W / 132 * .86, true); const a = Math.round(y * 57.3 / 3) * 3; if (north._a !== a) north.style.transform = `rotate(${north._a = a}deg)`;
}

// ---------- большая карта: палец двигает, два пальца или кнопки приближают
export const bigMap = {
  on: false, k: 1, d: 1, side: 1, cx: 0, cz: 0,
  start(box) {
    if (!Z.map || !base) { box.innerHTML = '<p class="where">Карты этого места ни у кого нет. Запоминай повороты.</p>'; return; }
    box.innerHTML = `<div class="mapw"><div id="mapbox"><canvas id="big"></canvas><button class="rnd" style="top:8px" data-z="1.500" aria-label="Приблизить">+</button><button class="rnd" style="top:62px" data-z=".667" aria-label="Отдалить">−</button></div><div class="leg">${[['#ffcf55', 'сундук'], ['#a8e07a', 'твоя база'], ['#ff5a3a', 'цель'], ['#ffd23e', 'поручение'], ['#7fdcff', 'искать здесь']].map(([c, n]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}<span class="all">${Z.name}. Сундуков найдено: ${Z.chests.filter(c => S.chests[c.id]).length} из ${Z.chests.length}</span></div></div>`;
    const c = $('#big'), M = $('#mapbox'), r = M.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), p = G.player, s = Z.map.size, ptr = new Map(), side = Math.min(r.width, r.height) || 340; c.width = Math.round(d * (r.width || 340)); c.height = Math.round(d * (r.height || 340)); Object.assign(this, { on: true, c, x: c.getContext('2d'), d, side: side * d, k: Z.outdoor ? clamp(r.height / (r.width || 1) * 1.08, 1.6, 2.4) : 1.15, cx: p.x, cz: p.z });
    M.onclick = e => { const b = e.target.closest('[data-z]'); if (b) { e.stopPropagation(); this.k = clamp(this.k * b.dataset.z, 1, 6); this.draw(); } }; const pos = e => [e.clientX, e.clientY], u = () => s / side / this.k;
    c.onpointerdown = e => { c.setPointerCapture?.(e.pointerId); ptr.set(e.pointerId, pos(e)); }; c.onpointerup = c.onpointercancel = e => ptr.delete(e.pointerId); c.onpointermove = e => { const a = ptr.get(e.pointerId); if (!a) return; const b = pos(e); if (ptr.size > 1) { const o = [...ptr.entries()].find(q => q[0] !== e.pointerId)[1], d0 = Math.hypot(a[0] - o[0], a[1] - o[1]) || 1; this.k = clamp(this.k * Math.hypot(b[0] - o[0], b[1] - o[1]) / d0, 1, 6); } else { this.cx -= (b[0] - a[0]) * u(); this.cz -= (b[1] - a[1]) * u(); } ptr.set(e.pointerId, b); this.draw(); }; c.onwheel = e => { e.preventDefault(); this.k = clamp(this.k * (e.deltaY < 0 ? 1.15 : .87), 1, 6); this.draw(); };
    this.draw(); const loop = () => { if (!this.on || !c.isConnected) return; this.draw(); this.t = setTimeout(loop, 90); }; loop();
  },
  stop() { this.on = false; clearTimeout(this.t); },
  draw() {
    const { x, k, d } = this, W = this.c.width, H = this.c.height, s = Z.map.size, q = this.side / s * k, vw = W / q, vh = H / q, hx = Math.max(0, (s - vw) / 2), hz = Math.max(0, (s - vh) / 2); this.cx = clamp(this.cx, -hx, hx); this.cz = clamp(this.cz, -hz, hz); const { cx, cz } = this, f = (a, b) => [(a - cx) * q + W / 2, (b - cz) * q + H / 2], S1 = d * .92;
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = Z.outdoor ? Z.water === null ? '#3a2a2a' : '#185a7c' : '#141826'; x.fillRect(0, 0, W, H); x.imageSmoothingEnabled = true; x.drawImage(base, ...f(-s / 2, -s / 2), s * q, s * q); x._up = 0;
    // сетка, как на морской карте
    x.strokeStyle = '#fff3cf22'; x.lineWidth = S1; const g = 40; for (let i = Math.ceil((cx - vw / 2) / g) * g; i < cx + vw / 2; i += g) { const [u] = f(i, 0); x.beginPath(); x.moveTo(u, 0); x.lineTo(u, H); x.stroke(); } for (let i = Math.ceil((cz - vh / 2) / g) * g; i < cz + vh / 2; i += g) { const [, u] = f(0, i); x.beginPath(); x.moveTo(0, u); x.lineTo(W, u); x.stroke(); }
    marks(x, f, S1 * 1.15); x.textAlign = 'center'; x.lineJoin = 'round'; const L = [...(EXTRA[Z.id] || []).filter(e => e[2] !== 'Место крушения' || k > 1.3), ...Object.entries(NAMES[Z.id] || {}).map(([k, n]) => Z.places?.[k] && [...Z.places[k], n]).filter(Boolean)]; for (const [a, b, n] of L) { const [u, w] = f(a, b); if (u < -40 || u > W + 40 || w < 0 || w > H + 20) continue; x.font = `800 ${13.500 * S1}px Rubik`; x.lineWidth = 4 * S1; x.strokeStyle = '#2a160bdd'; x.strokeText(n, u, w + 23 * S1); x.fillStyle = '#fff3cf'; x.fillText(n, u, w + 23 * S1); }
  },
};
