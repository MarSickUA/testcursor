// Общее для всех экранов: иконки, настройки, мелкие помощники, бумага
import { G, clamp, rng } from './core.js';
import { S, ITEMS } from './data.js';

export const $ = (s, o = document) => o.querySelector(s), icons = {};
export const opt = { sound: true, quality: 'auto', sfx: 1, music: .8, sens: 1, left: false, buzz: true, ...(() => { try { return JSON.parse(localStorage.getItem('lighthouse-opt')) || {}; } catch { return {}; } })() }; G.opt = opt;
export const saveOpt = () => { try { localStorage.setItem('lighthouse-opt', JSON.stringify(opt)); } catch { /* нет хранилища */ } };
export const num = k => S.inv[k] || 0, img = k => `<img src="${icons[k] || ''}" alt="">`, svg = k => `<svg><use href="#i-${k}"/></svg>`;
// Меняют страницу, только если значение другое: зовутся каждый кадр
export const scale = (el, v) => { const t = `scaleX(${clamp(v).toFixed(3)})`; if (el._t !== t) el.style.transform = el._t = t; };
export const set = (el, t) => { if (el._x !== t) el.textContent = el._x = t; };
export const tog = (el, c, on) => { const k = '_' + c; on = !!on; if (el[k] !== on) { el[k] = on; el.classList.toggle(c, on); } };
export const src = (el, u) => { u ||= ''; if (el._s !== u) { el._s = u; u ? el.src = u : el.removeAttribute('src'); } };
export const BICON = { dmg: 'pk_dmg', speed: 'pk_speed', heal: 'pk_hp' }; // значок благословения круга камней
export const plural = (n, a, b, c) => { const d = n % 100, e = n % 10; return `${n} ${d > 10 && d < 20 || e > 4 || !e ? c : e === 1 ? a : b}`; };
export const rewards = r => `<span class="rew">${Object.entries(r).map(([k, n]) => `<span>${img(k)}${n}</span>`).join('')}</span>`;
export const restart = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
export const cost = c => `<div class="cost">${Object.entries(c).map(([k, n]) => `<button type="button" data-w="${k}" class="${num(k) < n ? 'no' : ''}" aria-label="${ITEMS[k]}: ${num(k)} из ${n}">${img(k)}${num(k)}/${n}</button>`).join('')}</div>`;

// Бумага рисуется один раз при запуске: волокна, крапинки, пятна. Плитка бесшовная
export function paper() {
  const N = 256, c = document.createElement('canvas'), x = c.getContext('2d'), r = rng(11); c.width = c.height = N; x.fillStyle = '#f1dfb8'; x.fillRect(0, 0, N, N);
  const wrap = (R, f) => { const a = r() * N, b = r() * N; for (const i of [-N, 0, N]) for (const j of [-N, 0, N]) if (a + i > -R && a + i < N + R && b + j > -R && b + j < N + R) f(a + i, b + j); };
  for (let i = 0; i < 9; i++) { const R = 40 + r() * 60, d = i % 2; wrap(R, (a, b) => { const g = x.createRadialGradient(a, b, 0, a, b, R); g.addColorStop(0, d ? '#fff4d255' : '#c9a05a2e'); g.addColorStop(1, d ? '#fff4d200' : '#c9a05a00'); x.fillStyle = g; x.fillRect(a - R, b - R, R * 2, R * 2); }); }
  for (let i = 0; i < 260; i++) { const w = 3 + r() * 12, q = r() * 6.3, k = r() * 4 - 2, d = r() < .5; wrap(14, (a, b) => { x.strokeStyle = d ? '#8a5f2c1c' : '#fffbe640'; x.lineWidth = .8; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + Math.cos(q) * w * .5 + k, b + Math.sin(q) * w * .5 - k, a + Math.cos(q) * w, b + Math.sin(q) * w); x.stroke(); }); }
  for (let i = 0; i < 700; i++) { x.fillStyle = r() < .6 ? '#7a4f221a' : '#fff8dc3a'; const s = .6 + r() * 1.1; x.fillRect(r() * N, r() * N, s, s); }
  document.documentElement.style.setProperty('--paper-t', `url(${c.toDataURL('image/jpeg', .85)})`);
}
