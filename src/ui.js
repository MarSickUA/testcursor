// Интерфейс: HUD, рюкзак, крафт, стройка, карта, окна
import { G, clamp, pick } from './core.js';
import { S, ITEMS, GEAR, RECIPES, BUILD, STAGES, PERKS, QUESTS, FOOD, have, pay, maxHp, xpNeed, save } from './data.js';
import { SIZE, HALF, LH, CHESTS, KIND } from './world.js';
import { nearBuild, startPlace, stopPlace, confirmPlace, rotatePlace, builds } from './builds.js';
import { boss, mobs } from './mobs.js';
import { sfx, setSound } from './audio.js';

const $ = s => document.querySelector(s), icons = {}; let tab = 'bag', gains = {}, toastT, mapCv, cur = '';
export { icons };
const img = k => `<img src="${icons[k] || ''}" alt="">`, scale = (el, v) => { const t = `scaleX(${clamp(v).toFixed(3)})`; if (el._t !== t) el.style.transform = el._t = t; }, set = (el, t) => { if (el._x !== t) el.textContent = el._x = t; };
const cost = c => `<div class="cost">${Object.entries(c).map(([k, n]) => `<span class="${(S.inv[k] || 0) < n ? 'no' : ''}" title="${ITEMS[k]}">${img(k)}${S.inv[k] || 0}/${n}</span>`).join('')}</div>`;
const NEED = { fire: 'Нужен костёр рядом', furnace: 'Нужна печь рядом', bench: 'Нужен верстак рядом' };
const E = {}; export const opt = { sound: true, quality: 'auto', ...(() => { try { return JSON.parse(localStorage.getItem('lighthouse-opt')) || {}; } catch { return {}; } })() };
const saveOpt = () => { try { localStorage.setItem('lighthouse-opt', JSON.stringify(opt)); } catch { /* нет хранилища */ } };

export const ui = {
  get paused() { return !$('#sheet').hidden || !$('#modal').hidden; },
  init() {
    for (const [k, s] of Object.entries({ hp: '.hp i', hpt: '.hp span', food: '.food i', st: '.st i', stb: '.st', lvl: '#lvl', xp: '#xp i', day: '#day', qb: '#quest b', qs: '#quest span', qi: '#quest i', boss: '#boss', bi: '#boss i', use: '#use', hit: '#hit img', eat: '#eat span', eati: '#eat img', heal: '#heal span', bag: '#bag', vig: '#vig' })) E[k] = $(s);
    $('#heal img').src = icons.bandage; $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet' || e.target.closest('.x')) ui.close(); });
    $('.panel nav').addEventListener('click', e => { const t = e.target.closest('button')?.dataset.t; if (t) { tab = t; sfx.ui(); ui.draw(); $('#body').scrollTop = 0; } });
    $('#body').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const { r, b: k, eat } = b.dataset; if (r) ui.craft(RECIPES[r]); if (k) { ui.close(); startPlace(k); ui.placeMode(true); } if (eat) { G.player.eat(eat); ui.draw(); } if (b.dataset.o) ui.settings(); });
    $('#bag').onclick = () => { sfx.ui(); ui.open(ui.canCraft() ? 'craft' : 'bag'); }; $('#mapb').onclick = () => { sfx.ui(); ui.map(); };
    $('#place').onclick = e => { const p = e.target.dataset.p; if (p === 'x') { stopPlace(); ui.placeMode(false); } if (p === 'r') rotatePlace(); if (p === 'ok') confirmPlace(); };
    E.use.addEventListener('click', () => ui.useF?.());
    mapCv = document.createElement('canvas'); mapCv.width = mapCv.height = G.mapPx.TS; const x = mapCv.getContext('2d'), d = x.createImageData(G.mapPx.TS, G.mapPx.TS), H = G.heightAt; d.data.set(G.mapPx.px); for (let i = 0; i < G.mapPx.TS ** 2; i++) { const T = G.mapPx.TS, h = H((i % T) / T * SIZE - HALF, (i / T | 0) / T * SIZE - HALF); if (h < 0) { const k = clamp(-h / 4); d.data.set([70 - k * 50, 190 - k * 90, 200 - k * 60], i * 4); } } x.putImageData(d, 0, 0);
  },
  placeMode(on) { document.body.classList.toggle('placing', on); },
  canCraft: () => RECIPES.some(r => r.gear && S.gear[r.gear] === r.lvl - 1 && have(r.cost) && (!r.near || nearBuild(r.near))),
  open(t) { tab = t; if (document.body.classList.contains('placing')) { stopPlace(); ui.placeMode(false); } $('#sheet').hidden = false; $('#toast').classList.remove('on'); ui.draw(); $('#body').scrollTop = 0; G.releaseInput(); },
  close() { $('#sheet').hidden = true; },
  refresh() { cur = ''; if (!$('#sheet').hidden) ui.draw(); },
  draw() {
    $('.panel nav').innerHTML = [['bag', 'Рюкзак'], ['craft', 'Крафт'], ['build', 'Стройка']].map(([k, n]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('');
    let h = ''; if (tab === 'bag') {
      const L = Object.keys(ITEMS).filter(k => S.inv[k]); h = `<div class="items">${L.map(k => FOOD[k] ? `<button data-eat="${k}">${img(k)}<em>${S.inv[k]}</em>Съесть: ${ITEMS[k].toLowerCase()}</button>` : `<div>${img(k)}<em>${S.inv[k]}</em>${ITEMS[k]}</div>`).join('') || '<div>Пока пусто</div>'}</div><h3>Снаряжение</h3><div class="items">${Object.keys(GEAR).map(k => { const l = S.gear[k]; return `<div>${l ? img(k + l) : `<img style="opacity:.25;filter:brightness(0) invert(1)" src="${icons[k + 1]}" alt="">`}${GEAR[k][l].n}</div>`; }).join('')}</div>${Object.keys(S.perks).length ? `<h3>Умения</h3><div class="items">${Object.entries(S.perks).map(([k, n]) => `<div><b>${PERKS[k][0]}</b> ×${n}<br>${PERKS[k][1]}</div>`).join('')}</div>` : ''}<button class="act" data-o="1">Настройки</button>`;
    } else if (tab === 'craft') h = RECIPES.map((r, i) => { if (r.gear && S.gear[r.gear] !== r.lvl - 1) return ''; const n = r.gear ? GEAR[r.gear][r.lvl].n : ITEMS[r.item], nr = !r.near || nearBuild(r.near); return `<div class="rec">${img(r.gear ? r.gear + r.lvl : r.item)}<div><b>${n}</b><small>${nr ? r.d : NEED[r.near]}</small>${cost(r.cost)}</div><button class="act go" data-r="${i}" ${have(r.cost) && nr ? '' : 'disabled'}>Сделать</button></div>`; }).join('');
    else h = Object.entries(BUILD).map(([k, b]) => `<div class="rec">${img('b_' + k)}<div><b>${b.n}</b><small>${b.d}</small>${cost(b.cost)}</div><button class="act go" data-b="${k}" ${have(b.cost) ? '' : 'disabled'}>Строить</button></div>`).join('');
    $('#body').innerHTML = h;
  },
  craft(r) { if (!have(r.cost) || (r.near && !nearBuild(r.near))) return; pay(r.cost); if (r.gear) { S.gear[r.gear] = r.lvl; ui.toast('Готово: ' + GEAR[r.gear][r.lvl].n.toLowerCase()); G.addXp(15 * r.lvl); } else { S.inv[r.item] = (S.inv[r.item] || 0) + 1; } sfx.craft(); cur = ''; ui.draw(); },
  toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2300); },
  gain(k, n) { let g = gains[k]; if (!g) { const el = document.createElement('div'); el.innerHTML = img(k) + '<span></span>'; $('#gains').append(el); g = gains[k] = { n: 0, el }; } g.n += n; g.el.lastChild.textContent = `+${g.n}`; clearTimeout(g.t); g.t = setTimeout(() => { g.el.remove(); delete gains[k]; }, 2200); cur = ''; },
  hurt() { E.vig.classList.add('hurt'); setTimeout(() => E.vig.classList.remove('hurt'), 130); }, lowStamina() { E.stb.classList.remove('no'); void E.stb.offsetWidth; E.stb.classList.add('no'); },
  modal(html, on) { const m = $('#modal'); m.hidden = false; const p = m.firstElementChild; p.innerHTML = html; p.onclick = e => { const b = e.target.closest('button'); if (!b) return; sfx.ui(); if (on?.(b.dataset, b) !== false) { if (p.innerHTML && m._k === k) m.hidden = true; } }; const k = m._k = {}; G.releaseInput(); },
  levelUp() { const L = Object.keys(PERKS), c = []; while (c.length < 3) { const k = pick(L); if (!c.includes(k)) c.push(k); } ui.modal(`<h2>Уровень ${S.lvl}</h2><p>Выбери умение</p>${c.map(k => `<button class="perk" data-k="${k}">${PERKS[k][0]}<span>${PERKS[k][1]}</span></button>`).join('')}`, d => { S.perks[d.k] = (S.perks[d.k] || 0) + 1; if (d.k === 'hp') S.hp += 20; save(); setTimeout(G.checkLevel); }); },
  lighthouse() { const s = STAGES[S.stage]; ui.modal(`<h2>${s.n}</h2><p>Этап ${S.stage + 1} из 3.${S.stage === 2 ? ' Свет разбудит Стража: подлечись и возьми бинты.' : ''}</p><div class="cost" style="justify-content:center">${cost(s.cost)}</div><div class="row"><button class="act">Позже</button><button class="act go" data-k="1" ${have(s.cost) ? '' : 'disabled'}>Вложить</button></div>`, d => { if (d.k) { pay(s.cost); G.advance(); } }); },
  death(f) { ui.modal(`<h2>Тьма взяла верх</h2><p>День ${S.day}. Часть ресурсов потеряна, постройки и снаряжение целы.</p><button class="act go">Очнуться ${S.home ? 'в шалаше' : 'на пляже'}</button>`, f); },
  victory() { ui.modal(`<h2>Маяк горит</h2><p>Страж повержен, корабли снова видят остров. Дней: ${S.day}. Побеждено врагов: ${S.stats.kills}.</p><p>Остров остаётся твоим: строй дальше.</p><button class="act go">Продолжить</button>`); },
  settings() { const q = [['auto', 'Авто'], ['low', 'Быстро'], ['high', 'Красиво']]; ui.modal(`<h2>Настройки</h2><div class="row lab"><span>Звук</span><button class="act ${opt.sound ? 'on' : ''}" data-s="1">${opt.sound ? 'Включён' : 'Выключен'}</button></div><p>Графика</p><div class="row">${q.map(([k, n]) => `<button class="act ${opt.quality === k ? 'on' : ''}" data-q="${k}">${n}</button>`).join('')}</div><button class="act go" data-x="1">Закрыть</button>`, d => { if (d.x) return; if (d.s) { opt.sound = !opt.sound; setSound(opt.sound); } if (d.q) { opt.quality = d.q; G.applyQuality(); } saveOpt(); ui.settings(); return false; }); },
  confirmNew(f) { ui.modal('<h2>Начать заново?</h2><p>Текущий остров и весь прогресс будут стёрты.</p><div class="row"><button class="act">Отмена</button><button class="act go" data-k="1">Стереть и начать</button></div>', d => { if (d.k) f(); }); },
  map() { ui.modal('<canvas id="big" width="720" height="720"></canvas><p>Красный: маяк. Золотой: сундук. Белый: база.</p><button class="act go">Закрыть</button>'); const c = $('#big'), x = c.getContext('2d'); x.drawImage(mapCv, 0, 0, 720, 720); marks(x, (a, b) => [(a + HALF) / SIZE * 720, (b + HALF) / SIZE * 720], 1.7); },
  frame() {
    const p = G.player, mh = maxHp(); scale(E.hp, S.hp / mh); set(E.hpt, `${Math.ceil(S.hp)} / ${mh}`); scale(E.food, S.food / 100); scale(E.st, S.st / 100); set(E.lvl, S.lvl); scale(E.xp, S.xp / xpNeed()); set(E.day, `День ${S.day}${S.tod > .6 ? ', ночь' : ''}`); E.vig.classList.toggle('low', S.hp < mh * .25 && !p.dead);
    const q = QUESTS[S.quest]; if (q) { const v = Math.min(q.v(), q.n); set(E.qb, q.n > 1 && S.quest === 0 ? `${q.t}: ${v}/${q.n}` : q.t); set(E.qs, q.h); scale(E.qi, v / q.n); } else { set(E.qb, 'Остров спасён'); set(E.qs, 'Строй и исследуй дальше'); scale(E.qi, 1); }
    const b = boss(); document.body.classList.toggle('fight', !!b); E.boss.classList.toggle('on', !!b); if (b) scale(E.bi, b.hp / b.max);
    const it = !p.dead && p.interact(); ui.useF = it && it.f; E.use.classList.toggle('on', !!it); if (it) set(E.use, it.t);
    const t = p.target(), k = t?.node ? (KIND[t.node.kind].tool ? KIND[t.node.kind].tool + (S.gear[KIND[t.node.kind].tool] || 1) : KIND[t.node.kind].give) : 'sword' + (S.gear.sword || 1); if (cur !== k) { cur = k; E.hit.src = icons[k]; const f = ['cooked', 'berry', 'meat'].find(q => S.inv[q]) || 'berry'; E.eati.src = icons[f]; E.eat.textContent = ['cooked', 'berry', 'meat'].reduce((n, q) => n + (S.inv[q] || 0), 0); E.heal.textContent = S.inv.bandage || 0; E.bag.classList.toggle('new', ui.canCraft()); }
  },
  mini() { const c = $('#mini'), x = c.getContext('2d'), p = G.player, Z = 1.15, T = G.mapPx.TS / SIZE; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#1480a0'; x.fillRect(0, 0, 132, 132); x.translate(66, 66); x.rotate(G.cam.yaw); const w = 132 / Z * 1.5; x.drawImage(mapCv, (p.x + HALF - w / 2) * T, (p.z + HALF - w / 2) * T, w * T, w * T, -w / 2 * Z, -w / 2 * Z, w * Z, w * Z); marks(x, (a, b) => { let dx = (a - p.x) * Z, dz = (b - p.z) * Z; const l = Math.hypot(dx, dz), m = 56; if (l > m) { dx *= m / l; dz *= m / l; } return [dx, dz]; }, 1, true); },
};
function marks(x, f, s, mini) {
  const dot = (a, b, r, c) => { const [u, v] = f(a, b); x.beginPath(); x.arc(u, v, r * s, 0, 7); x.fillStyle = c; x.fill(); x.lineWidth = 2 * s; x.strokeStyle = '#0b1d2d'; x.stroke(); };
  const p = G.player, nr = (a, b) => !mini || Math.hypot(a - p.x, b - p.z) < 50; for (const c of CHESTS) if (!S.chests[c.id] && nr(c.x, c.z)) dot(c.x, c.z, 5, '#ffc93e'); if (S.home) dot(...S.home, 5, '#fff'); else { const b = builds.find(b => b.d.k === 'fire'); if (b) dot(b.d.x, b.d.z, 5, '#fff'); }
  if (mini) for (const m of mobs) if (m.hp > 0 && nr(m.x, m.z) && (m.k !== 'boar')) dot(m.x, m.z, 3, '#ff4a3a'); dot(LH.x, LH.z, 7, '#f0503c');
  const [u, v] = f(p.x, p.z); x.save(); x.translate(u, v); x.rotate(Math.PI - p.rot); x.scale(s, s); x.beginPath(); x.moveTo(0, -9); x.lineTo(6.5, 7); x.lineTo(0, 3); x.lineTo(-6.5, 7); x.closePath(); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#0b1d2d'; x.stroke(); x.restore();
}
