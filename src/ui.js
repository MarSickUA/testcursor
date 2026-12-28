// Интерфейс: HUD, рюкзак, крафт, стройка, карта, разговоры, торговля, выбор героя
import { G, clamp, pick } from './core.js';
import { Z } from './zone.js';
import { KIND } from './nodes.js';
import { S, ITEMS, GEAR, RECIPES, BUILD, STAGES, PERKS, QUESTS, FOOD, HEROES, SPELLS, WEAPONS, have, pay, give, maxHp, maxMp, xpNeed } from './data.js';
import { nearBuild, startPlace, stopPlace, confirmPlace, rotatePlace, builds } from './builds.js';
import { boss, mobs } from './mobs.js';
import { sfx, setSound } from './audio.js';

const $ = s => document.querySelector(s), icons = {}; let tab = 'bag', gains = {}, toastT, titleT, mapCv, cur = '';
export { icons };
const img = k => `<img src="${icons[k] || ''}" alt="">`, scale = (el, v) => { const t = `scaleX(${clamp(v).toFixed(3)})`; if (el._t !== t) el.style.transform = el._t = t; }, set = (el, t) => { if (el._x !== t) el.textContent = el._x = t; };
const cost = c => `<div class="cost">${Object.entries(c).map(([k, n]) => `<span class="${(S.inv[k] || 0) < n ? 'no' : ''}" title="${ITEMS[k]}">${img(k)}${S.inv[k] || 0}/${n}</span>`).join('')}</div>`;
const NEED = { fire: 'Нужен костёр рядом', furnace: 'Нужна печь рядом', bench: 'Нужен верстак рядом' }, wIcon = w => w + (S.gear[w] || 1);
const E = {}; export const opt = { sound: true, quality: 'auto', ...(() => { try { return JSON.parse(localStorage.getItem('lighthouse-opt')) || {}; } catch { return {}; } })() };
const saveOpt = () => { try { localStorage.setItem('lighthouse-opt', JSON.stringify(opt)); } catch { /* нет хранилища */ } };
const foods = () => ['cooked', 'berry', 'meat'];
// Куда ведёт текущее задание: точка в этой локации или выход из неё
const goal = () => { const q = QUESTS[S.quest]; return q?.at ? Z.places?.[q.at] || Z.places?.exit : null; };

export const ui = {
  get paused() { return !$('#sheet').hidden || !$('#modal').hidden; },
  init() {
    for (const [k, s] of Object.entries({ hp: '.hp i', hpt: '.hp span', mp: '.mp i', food: '.food i', st: '.st i', stb: '.st', mpb: '.mp', lvl: '#lvl', xp: '#xp i', day: '#day', quest: '#quest', qb: '#quest b', qs: '#quest span', qi: '#quest i', boss: '#boss', bn: '#boss b', bi: '#boss i', use: '#use', hit: '#hit img', hitb: '#hit', eat: '#eat span', eati: '#eat img', heal: '#heal span', heali: '#heal img', mana: '#mana', manas: '#mana span', bag: '#bag', vig: '#vig', swap: '#swap', swapi: '#swap img', skill: '#skill', skilli: '#skill i', skillt: '#skill span', spell: '#spell', arrows: '#hit span' })) E[k] = $(s);
    $('#mana img').src = icons.mpotion; $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet' || e.target.closest('.x')) ui.close(); });
    $('.panel nav').addEventListener('click', e => { const t = e.target.closest('button')?.dataset.t; if (t) { tab = t; sfx.ui(); ui.draw(); $('#body').scrollTop = 0; } });
    $('#body').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const { r, b: k, eat } = b.dataset; if (r) ui.craft(RECIPES[r]); if (k) { ui.close(); startPlace(k); ui.placeMode(true); } if (eat) { G.player.eat(eat); ui.draw(); } if (b.dataset.o) ui.settings(); });
    $('#bag').onclick = () => { sfx.ui(); ui.open(ui.canCraft() ? 'craft' : 'bag'); }; $('#mapb').onclick = () => { sfx.ui(); ui.map(); };
    $('#place').onclick = e => { const p = e.target.dataset.p; if (p === 'x') { stopPlace(); ui.placeMode(false); } if (p === 'r') rotatePlace(); if (p === 'ok') confirmPlace(); };
    E.use.addEventListener('click', () => ui.useF?.()); E.spell.addEventListener('click', () => ui.nextSpell());
  },
  // Вызывается при каждом входе в локацию: перерисовать карту
  zone(z) {
    mapCv = document.createElement('canvas'); if (!z.map) { mapCv = null; return; } if (z.map.canvas) { mapCv = z.map.canvas; return; } const T = z.map.ts, x = (mapCv = z.map.canvas = document.createElement('canvas')).getContext('2d'); mapCv.width = mapCv.height = T; const d = x.createImageData(T, T), H = z.terrain.heightAt.bind(z.terrain), s = z.map.size; d.data.set(z.map.px);
    if (z.water !== null) for (let i = 0; i < T * T; i++) { const h = H((i % T) / T * s - s / 2, (i / T | 0) / T * s - s / 2); if (h < 0) { const k = clamp(-h / 4); d.data.set([70 - k * 50, 190 - k * 90, 200 - k * 60], i * 4); } } x.putImageData(d, 0, 0);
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
    } else if (tab === 'craft') h = RECIPES.map((r, i) => { if (r.gear && S.gear[r.gear] !== r.lvl - 1) return ''; const n = r.gear ? GEAR[r.gear][r.lvl].n : ITEMS[r.item] + (r.out > 1 ? ' ×' + r.out : ''), nr = !r.near || nearBuild(r.near); return `<div class="rec">${img(r.gear ? r.gear + r.lvl : r.item)}<div><b>${n}</b><small>${nr ? r.d : NEED[r.near]}</small>${cost(r.cost)}</div><button class="act go" data-r="${i}" ${have(r.cost) && nr ? '' : 'disabled'}>Сделать</button></div>`; }).join('');
    else h = Z.outdoor ? Object.entries(BUILD).map(([k, b]) => `<div class="rec">${img('b_' + k)}<div><b>${b.n}</b><small>${b.d}</small>${cost(b.cost)}</div><button class="act go" data-b="${k}" ${have(b.cost) ? '' : 'disabled'}>Строить</button></div>`).join('') : '<p>Строить можно только под открытым небом.</p>';
    $('#body').innerHTML = h;
  },
  craft(r) { if (!have(r.cost) || (r.near && !nearBuild(r.near))) return; pay(r.cost); if (r.gear) { S.gear[r.gear] = r.lvl; ui.toast('Готово: ' + GEAR[r.gear][r.lvl].n.toLowerCase()); G.addXp(15 * r.lvl); if (WEAPONS.includes(r.gear)) S.weapon = r.gear; G.player.equip(); } else give(r.item, r.out || 1); sfx.craft(); cur = ''; ui.draw(); },
  toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2300); },
  title(n, s) { const e = $('#ztitle'); e.innerHTML = `<b></b><span></span>`; e.firstChild.textContent = n; e.lastChild.textContent = s || ''; e.classList.add('on'); clearTimeout(titleT); titleT = setTimeout(() => e.classList.remove('on'), 2600); },
  loading(n, v = 0) { const e = $('#travel'); e.hidden = !n; if (n) { e.firstElementChild.textContent = n; e.querySelector('i').style.transform = `scaleX(${v})`; } },
  gain(k, n) { let g = gains[k]; if (!g) { const el = document.createElement('div'); el.innerHTML = img(k) + '<span></span>'; $('#gains').append(el); g = gains[k] = { n: 0, el }; } g.n += n; g.el.lastChild.textContent = `+${g.n}`; clearTimeout(g.t); g.t = setTimeout(() => { g.el.remove(); delete gains[k]; }, 2200); cur = ''; },
  hurt() { E.vig.classList.add('hurt'); setTimeout(() => E.vig.classList.remove('hurt'), 130); }, lowStamina() { E.stb.classList.remove('no'); void E.stb.offsetWidth; E.stb.classList.add('no'); }, lowMana() { E.mpb.classList.remove('no'); void E.mpb.offsetWidth; E.mpb.classList.add('no'); },
  nextSpell() { const L = Object.keys(SPELLS).filter(k => S.spells[k]); G.player.setSpell(L[(L.indexOf(S.spell) + 1) % L.length]); if (L.length > 1) ui.toast(SPELLS[S.spell].n); },
  modal(html, on) { const m = $('#modal'); m.hidden = false; const p = m.firstElementChild; p.innerHTML = html; p.onclick = e => { const b = e.target.closest('button'); if (!b) return; sfx.ui(); if (on?.(b.dataset, b) !== false) { if (p.innerHTML && m._k === k) m.hidden = true; } }; const k = m._k = {}; G.releaseInput(); },
  levelUp() { const L = Object.keys(PERKS), c = []; while (c.length < 3) { const k = pick(L); if (!c.includes(k)) c.push(k); } ui.modal(`<h2>Уровень ${S.lvl}</h2><p>Выбери умение</p>${c.map(k => `<button class="perk" data-k="${k}">${PERKS[k][0]}<span>${PERKS[k][1]}</span></button>`).join('')}`, d => { S.perks[d.k] = (S.perks[d.k] || 0) + 1; if (d.k === 'hp') S.hp += 20; G.save(); setTimeout(G.checkLevel); }); },
  // Вложить материалы во что-то: маяк, лодку
  spend(t, text, c, f) { ui.modal(`<h2>${t}</h2><p>${text}</p><div style="display:grid;justify-content:center">${cost(c)}</div><div class="row"><button class="act">Позже</button><button class="act go" data-k="1" ${have(c) ? '' : 'disabled'}>Вложить</button></div>`, d => { if (d.k) { pay(c); f(); ui.refresh(); } }); },
  lighthouse() { const s = STAGES[S.stage]; ui.spend(s.n, `Этап ${S.stage + 1} из 3.${S.stage === 2 ? ' Свет разбудит Стража: подлечись и возьми бинты.' : ''}`, s.cost, G.advance); },
  // Разговор: реплики по одной, в конце варианты ответа
  dialog(name, lines, choices = [], done) { let i = 0; const show = () => { const end = i >= lines.length - 1; ui.modal(`<h2>${name}</h2><p>${lines[i]}</p><div class="row">${end ? choices.map((c, k) => `<button class="act" data-c="${k}">${c.t}</button>`).join('') : ''}<button class="act go" data-n="1">${end ? 'Понятно' : 'Дальше'}</button></div>`, d => { if (d.c) { done?.(); choices[d.c].f(); return; } if (end) { done?.(); return; } i++; show(); return false; }); }; show(); },
  shop(name, list) { ui.modal(`<h2>${name}</h2><p>Монет: ${S.inv.coin || 0}</p>${list.map(([k, n, p], i) => `<div class="rec">${img(k)}<div><b>${ITEMS[k]} ×${n}</b><small>${p} монет</small></div><button class="act go" data-i="${i}" ${(S.inv.coin || 0) >= p ? '' : 'disabled'}>Купить</button></div>`).join('')}<button class="act" data-x="1">Закрыть</button>`, d => { if (d.x) return; const [k, n, p] = list[d.i]; pay({ coin: p }); give(k, n); sfx.loot(); ui.shop(name, list); return false; }); },
  heroes(f) { ui.modal(`<h2>Кто ты?</h2>${Object.entries(HEROES).map(([k, h]) => `<button class="perk" data-k="${k}">${h.n}<span>${h.d}</span></button>`).join('')}`, d => { const H = HEROES[d.k]; S.hero = d.k; for (const k in H.start) if (GEAR[k]) S.gear[k] = Math.max(S.gear[k], H.start[k]); else give(k, H.start[k]); S.hp = maxHp(); S.mp = maxMp(); f(); }); },
  death(f) { ui.modal(`<h2>Тьма взяла верх</h2><p>День ${S.day}. Часть ресурсов потеряна, постройки и снаряжение целы.</p><button class="act go">Очнуться ${S.home ? 'в шалаше' : 'на пляже'}</button>`, f); },
  victory() { ui.modal(`<h2>Маяк горит</h2><p>Страж повержен, корабли снова видят остров. Дней: ${S.day}. Побеждено врагов: ${S.stats.kills}.</p><p>На горизонте дымит Пепельный остров.</p><button class="act go">Продолжить</button>`); },
  settings() { const q = [['auto', 'Авто'], ['low', 'Быстро'], ['high', 'Красиво']]; ui.modal(`<h2>Настройки</h2><div class="row lab"><span>Звук</span><button class="act ${opt.sound ? 'on' : ''}" data-s="1">${opt.sound ? 'Включён' : 'Выключен'}</button></div><p>Графика</p><div class="row">${q.map(([k, n]) => `<button class="act ${opt.quality === k ? 'on' : ''}" data-q="${k}">${n}</button>`).join('')}</div><button class="act go" data-x="1">Закрыть</button>`, d => { if (d.x) return; if (d.s) { opt.sound = !opt.sound; setSound(opt.sound); } if (d.q) { opt.quality = d.q; G.applyQuality(); } saveOpt(); ui.settings(); return false; }); },
  confirmNew(f) { ui.modal('<h2>Начать заново?</h2><p>Текущий остров и весь прогресс будут стёрты.</p><div class="row"><button class="act">Отмена</button><button class="act go" data-k="1">Стереть и начать</button></div>', d => { if (d.k) f(); }); },
  map() { if (!mapCv) { ui.toast('Здесь карты нет'); return; } ui.modal('<canvas id="big" width="720" height="720"></canvas><p>Золотой: сундук. Белый: база. Жёлтая метка: задание.</p><button class="act go">Закрыть</button>'); const c = $('#big'), x = c.getContext('2d'), s = Z.map.size; x.drawImage(mapCv, 0, 0, 720, 720); marks(x, (a, b) => [(a + s / 2) / s * 720, (b + s / 2) / s * 720], 1.7); },
  frame() {
    const p = G.player, mh = maxHp(); scale(E.hp, S.hp / mh); set(E.hpt, `${Math.ceil(S.hp)} / ${mh}`); scale(E.mp, S.mp / maxMp()); scale(E.food, S.food / 100); scale(E.st, S.st / 100); set(E.lvl, S.lvl); scale(E.xp, S.xp / xpNeed()); set(E.day, `День ${S.day}${S.tod > .6 ? ', ночь' : ''}`); E.vig.classList.toggle('low', G.low && S.hp < mh * .25 && !p.dead); document.body.classList.toggle('magic', S.gear.staff > 0);
    const q = QUESTS[S.quest]; if (q) { const v = Math.min(q.v(), q.n); set(E.qb, q.n > 1 && S.quest === 0 ? `${q.t}: ${v}/${q.n}` : q.t); set(E.qs, q.h); scale(E.qi, v / q.n); } else { set(E.qb, 'Острова спасены'); set(E.qs, 'Строй и исследуй дальше'); scale(E.qi, 1); }
    const b = boss(); document.body.classList.toggle('fight', !!b); E.boss.classList.toggle('on', !!b); if (b) { scale(E.bi, b.hp / b.max); set(E.bn, b.D.n); }
    const it = !p.dead && p.interact(); ui.useF = it && it.f; E.use.classList.toggle('on', !!it); if (it) set(E.use, it.t);
    const t = p.target(), nk = t?.node && KIND[t.node.kind], k = nk ? nk.tool ? wIcon(nk.tool) : nk.give : wIcon(S.weapon), key = k + S.weapon + S.spell; if (cur !== key) { cur = key; E.hit.src = icons[k] || ''; const f = foods().find(q => S.inv[q]) || 'berry'; E.eati.src = icons[f]; E.eat.textContent = foods().reduce((n, q) => n + (S.inv[q] || 0), 0); const hk = S.inv.bandage || !S.inv.potion ? 'bandage' : 'potion'; E.heali.src = icons[hk]; E.heal.textContent = (S.inv.bandage || 0) + (S.inv.potion || 0); E.manas.textContent = S.inv.mpotion || 0; E.bag.classList.toggle('new', ui.canCraft()); const L = p.owned(); E.swap.hidden = L.length < 2; if (L.length > 1) E.swapi.src = icons[wIcon(L[(L.indexOf(S.weapon) + 1) % L.length])]; E.spell.hidden = S.weapon !== 'staff'; E.spell.style.setProperty('--c', SPELLS[S.spell].c); E.arrows.hidden = S.weapon !== 'bow'; }
    if (!E.arrows.hidden) set(E.arrows, String(S.inv.arrow || 0)); const sk = p.skillInfo(); scale(E.skilli, 1); E.skill.style.setProperty('--k', (sk.left / sk.cd).toFixed(2)); set(E.skillt, sk.left > 0 ? String(Math.ceil(sk.left)) : sk.n);
  },
  mini() { const c = $('#mini'), x = c.getContext('2d'), p = G.player; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = Z.outdoor ? '#1480a0' : '#10131f'; x.fillRect(0, 0, 132, 132); x.translate(66, 66); x.rotate(G.cam.yaw); const K = Z.outdoor ? 1.15 : 2.4; if (mapCv) { const s = Z.map.size, T = mapCv.width / s, w = 132 / K * 1.5; x.drawImage(mapCv, (p.x + s / 2 - w / 2) * T, (p.z + s / 2 - w / 2) * T, w * T, w * T, -w / 2 * K, -w / 2 * K, w * K, w * K); } marks(x, (a, b) => { let dx = (a - p.x) * K, dz = (b - p.z) * K; const l = Math.hypot(dx, dz), m = 56; if (l > m) { dx *= m / l; dz *= m / l; } return [dx, dz]; }, 1, true); },
};
function marks(x, f, s, mini) {
  const dot = (a, b, r, c) => { const [u, v] = f(a, b); x.beginPath(); x.arc(u, v, r * s, 0, 7); x.fillStyle = c; x.fill(); x.lineWidth = 2 * s; x.strokeStyle = '#0b1d2d'; x.stroke(); };
  const p = G.player, nr = (a, b) => !mini || Math.hypot(a - p.x, b - p.z) < 50; for (const c of Z.chests) if (!S.chests[c.id] && nr(c.x, c.z)) dot(c.x, c.z, 5, '#ffc93e'); if (S.home && (S.home[2] || 'isle') === Z.id) dot(S.home[0], S.home[1], 5, '#fff'); else { const b = builds.find(b => b.d.k === 'fire'); if (b) dot(b.d.x, b.d.z, 5, '#fff'); }
  if (mini) for (const m of mobs) if (m.hp > 0 && nr(m.x, m.z) && m.D.dmg && !m.D.calm) dot(m.x, m.z, 3, '#ff4a3a'); if (Z.places?.light) dot(...Z.places.light, 6, '#f0503c'); const g = goal(); if (g) { const [u, v] = f(...g); x.save(); x.translate(u, v); x.rotate(Math.PI / 4 - (mini ? G.cam.yaw : 0)); x.fillStyle = '#ffd23e'; x.strokeStyle = '#0b1d2d'; x.lineWidth = 2 * s; x.fillRect(-5 * s, -5 * s, 10 * s, 10 * s); x.strokeRect(-5 * s, -5 * s, 10 * s, 10 * s); x.restore(); }
  const [u, v] = f(p.x, p.z); x.save(); x.translate(u, v); x.rotate(Math.PI - p.rot); x.scale(s, s); x.beginPath(); x.moveTo(0, -9); x.lineTo(6.5, 7); x.lineTo(0, 3); x.lineTo(-6.5, 7); x.closePath(); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#0b1d2d'; x.stroke(); x.restore();
}
