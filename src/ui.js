// Интерфейс: полоски и кнопки поверх игры, окна, строки. Большие экраны лежат рядом: ui-sheet (вещи, крафт, стройка, журнал), ui-map, ui-talk (разговоры, торговля), ui-title (заставка и выбор героя), ui-hints, ui-fish
import { G, U, clamp, pick } from './core.js';
import { Z } from './zone.js';
import { KIND } from './nodes.js';
import { S, GEAR, PERKS, STAGES, SPELLS, FOOD, WEAPONS, BLESS, foodPick, have, pay, give, maxHp, maxMp, xpNeed } from './data.js';
import { stopPlace, confirmPlace, rotatePlace } from './builds.js';
import { MOBS, boss } from './mobs.js';
import { sfx, setSound, setVolume } from './audio.js';
import { $, icons, opt, saveOpt, img, scale, set, tog, src, restart, cost, paper, BICON } from './ui-kit.js';
import { extraIcons, heroShot } from './ui-snap.js';
import { sheet, craftable, station, ABOUT } from './ui-sheet.js';
import { bakeMap, mini, compass, track } from './ui-map.js';
import { dialog, shop, face } from './ui-talk.js';
import { heroes, titleFrame, endTitle, TIPS } from './ui-title.js';
import { hints } from './ui-hints.js';
import { fish } from './ui-fish.js';

export { icons, opt };
const E = {}, gains = {}, B = document.body, cls = (c, on) => tog(B, c, on), wIcon = w => w + (S.gear[w] || 1);
let toastT, titleT, doneT, wait = '', doneAt = 0, cur = '', lt = 0, ghost = 1, lastHp = 1, hurtAt = 0, bossK = null, bGhost = 1, qk = '', qT = 0, ready = '', hudHero = '', doneQ = [], film = false;
const SKI = { sword: 'k_sword', bow: 'k_bow' };

export const ui = {
  ev: null, // событие с полосой вместо босса: {n: имя, v: 0..1, s: подпись}
  get paused() { return !$('#sheet').hidden || !$('#modal').hidden; },
  init() {
    for (const [k, s] of Object.entries({ hpb: '.hp', hpu: '.hp u', hp: '.hp i', hpt: '.hp span', mpb: '.mp', mp: '.mp i', fob: '.food', food: '.food i', stb: '.st', st: '.st i', me: '#me', mei: '#me > img', bl: '#bless', bli: '#bless img', lvl: '#lvl', day: '#day b', dayi: '#day use', q: '#quest', qa: '#quest .go2', qar: '#quest .go2 svg', qm: '#quest em', qb: '#quest b', qs: '#quest small', ql: '#quest .ln', qi: '#quest .ln i', boss: '#boss', bn: '#boss b', bu: '#boss u', bi: '#boss i', bs: '#boss small', use: '#use', uset: '#use span', hit: '#hit img', eat: '#eat', heal: '#heal', mana: '#mana', bag: '#bag', vig: '#vig', swap: '#swap', skill: '#skill', skilli: '#skill img', skillt: '#skill span', spell: '#spell', arrows: '#hit span' })) E[k] = $(s);
    paper(); src($('#mana img'), icons.mpotion); src($('#bag img'), icons.t_bag); extraIcons().then(() => { src($('#bag img'), icons.t_bag); src($('#mana img'), icons.mpotion); cur = ''; }); ui.apply(); sheet.init();
    const tap = (s, f) => { $(s).onclick = () => { sfx.ui(); f(); }; }; tap('#bag', () => ui.open(craftable().length ? 'craft' : 'bag')); tap('#me', () => ui.open('bag')); tap('#mapb', () => ui.map()); tap('#quest', () => { if (E.q._min) { qT = lt; tog(E.q, 'min', false); } else ui.open('log'); });
    $('#place').onclick = e => { const p = e.target.closest('button')?.dataset.p; if (p === 'x') { stopPlace(); ui.placeMode(false); } if (p === 'r') rotatePlace(); if (p === 'ok') confirmPlace(); };
    E.use.addEventListener('click', () => ui.useF?.()); E.spell.addEventListener('click', () => ui.nextSpell());
  },
  // Настройки, которые действуют сразу
  apply() { setVolume('sfx', opt.sfx); setVolume('music', opt.music); B.classList.toggle('left', !!opt.left); },
  // Вызывается при каждом входе в локацию
  zone(z) { endTitle(); fish.stop(); bakeMap(z); ui.ev = null; bossK = null; ghost = lastHp = S.hp / maxHp(); cur = hudHero = qk = ''; },
  placeMode(on) { B.classList.toggle('placing', on); },
  canCraft: () => craftable().some(r => r.gear),
  open(t) { if (fish.on) return fish.stop(); if (B.classList.contains('placing')) { stopPlace(); ui.placeMode(false); } hush(); unname(); cls('sheeted', true); $('#sheet').hidden = false; sheet.show(t); G.releaseInput(); },
  close() { $('#sheet').hidden = true; cls('sheeted', false); sheet.hide(); cur = ''; ui.later(); },
  later() { setTimeout(() => { if (!G.title && G.player && !ui.paused) G.checkLevel(); }); }, // уровень, набранный при открытом окне
  refresh() { cur = ''; if (!$('#sheet').hidden) sheet.draw(); },
  draw() { sheet.draw(); },
  craft(r, n = 1) {
    let k = 0; for (; k < n && have(r.cost) && station(r); k++) { pay(r.cost); if (r.gear) { S.gear[r.gear] = r.lvl; G.addXp(15 * r.lvl); if (WEAPONS.includes(r.gear)) S.weapon = r.gear; G.player.equip(); ui.done('Сделано', GEAR[r.gear][r.lvl].n, r.gear + r.lvl); k++; break; } give(r.item, r.out || 1); }
    if (k) { if (r.item) ui.gain(r.item, k * (r.out || 1)); sfx.craft(); cur = ''; ui.refresh(); }
  },
  // Надписи живут в одном месте экрана, поэтому по одной: название сразу, строка и плашка ждут своей очереди, подсказка гаснет.
  // Имя врага мельче и короче: оно висит посреди боя
  toast(t) {
    const age = doneAt && performance.now() - doneAt; if (B._named || film || doneAt && age < 1200) { wait = t; if (!B._named && !film) { clearTimeout(doneT); doneT = setTimeout(endDone, 1200 - age); } return; } if (doneAt) dropDone();
    const e = $('#toast'); e.textContent = t; e.classList.add('on'); cls('said', true); clearTimeout(toastT); toastT = setTimeout(() => { hush(); toastT = setTimeout(after, 260); }, 1500 + t.length * 26);
  },
  title(n, s) {
    const e = $('#ztitle'), foe = Object.values(MOBS).some(D => D.n === n); e.innerHTML = '<b></b><span></span>'; e.firstChild.textContent = n; e.lastChild.textContent = s || ''; e.classList.toggle('foe', foe); e.classList.add('on'); cls('named', true); hush(); dropDone();
    clearTimeout(titleT); titleT = setTimeout(() => { e.classList.remove('on'); titleT = setTimeout(() => { cls('named', false); after(); }, 380); }, foe ? 1600 : 2500);
  },
  loading(n, v = 0) { const e = $('#travel'); if (n && e.hidden) e.lastElementChild.textContent = pick(TIPS); e.hidden = !n; if (n) { e.firstElementChild.textContent = n; e.querySelector('i').style.transform = `scaleX(${v})`; } },
  // Плашка успеха: задание, новая вещь. Очередь, чтобы не затирали друг друга
  done(head, text, icon) { doneQ = doneQ.filter((q, i) => !i && doneAt || q[1] !== text); doneQ.push([head, text, icon]); after(); }, // о том же самом хватит последней новости
  quest(q) { ui.done('Задание выполнено', q.t, 't_main'); sfx.quest(); qT = lt; },
  gain(k, n) { let g = gains[k]; if (!g) { const el = document.createElement('div'); el.innerHTML = img(k) + '<span></span>'; $('#gains').append(el); g = gains[k] = { n: 0, el }; } g.n += n; g.el.lastChild.textContent = `+${g.n}`; clearTimeout(g.t); g.t = setTimeout(() => { g.el.remove(); delete gains[k]; }, 2400); cur = ''; },
  hurt() { E.vig.classList.add('hurt'); setTimeout(() => E.vig.classList.remove('hurt'), 130); }, lowStamina() { restart(E.stb, 'no'); }, lowMana() { restart(E.mpb, 'no'); },
  nextSpell() { const L = Object.keys(SPELLS).filter(k => S.spells[k]); G.player.setSpell(L[(L.indexOf(S.spell) + 1) % L.length]); if (L.length > 1) ui.toast(`${SPELLS[S.spell].n}: ${SPELLS[S.spell].d.toLowerCase()}`); },

  // ---------- окна. on(dataset, кнопка) → false, если окно не закрывать; c: вид окна
  modal(html, on, c = '') { unname(); dropDone(); const m = $('#modal'), p = m.firstElementChild; m.className = c === 'talk' ? 'tk' : ''; cls('talking', c.startsWith('talk')); p.className = 'panel ' + c; m.hidden = false; m.onclick = null; p.innerHTML = html; p.scrollTop = 0; const k = m._k = {}; p.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.w) { ui.toast(ABOUT[b.dataset.w]?.[1] || ''); return; } sfx.ui(); if (on?.(b.dataset, b) !== false && m._k === k) ui.shut(); }; G.releaseInput?.(); return p; },
  shut() { const m = $('#modal'); m.hidden = true; cls('talking', false); m._k = null; m.firstElementChild.innerHTML = ''; setTimeout(after, 200); ui.later(); },
  levelUp() {
    const L = Object.keys(PERKS), c = []; while (c.length < 3) { const k = pick(L); if (!c.includes(k)) c.push(k); }
    ui.modal(`<h2>Уровень <em>${S.lvl}</em></h2><p>Чему научила дорога?</p><div class="perks">${c.map(k => { const n = S.perks[k] || 0; return `<button class="perk" data-k="${k}"><img src="${icons['pk_' + k] || ''}" alt=""><b>${PERKS[k][0]}</b><span>${PERKS[k][1]}</span><em>${[...Array(Math.max(3, n + 1))].map((_, i) => `<i class="${i <= n ? 'f' : ''}"></i>`).join('')}</em></button>`; }).join('')}</div>`, d => { if (!d.k) return false; S.perks[d.k] = (S.perks[d.k] || 0) + 1; if (d.k === 'hp') S.hp += 20; G.save(); }, 'lvl');
  },
  // Вложить материалы во что-то: маяк, лодку, мельницу
  spend(t, text, c, f, icon) { const ok = have(c); ui.modal(`${icon ? `<img class="top" src="${icons[icon] || ''}" alt="">` : ''}<h2>${t}</h2><p>${text}</p><div class="sum">${cost(c)}</div><div class="row"><button class="act">${ok ? 'Позже' : 'Понятно'}</button><button class="act go" data-k="1" ${ok ? '' : 'disabled'}>${ok ? 'Вложить' : 'Не хватает'}</button></div>`, d => { if (d.k) { pay(c); f(); ui.refresh(); } }); },
  lighthouse() { const s = STAGES[S.stage]; ui.spend(s.n, `Этап ${S.stage + 1} из 3.${S.stage === 2 ? ' Свет разбудит Стража: подлечись и возьми бинты.' : ''}`, s.cost, G.advance, 't_main'); },
  dialog, shop, face, heroes, titleFrame,
  death(f) { ui.modal(`<div class="sunb"><img src="${heroShot('sit')}" alt=""></div><h2>Тьма взяла верх</h2><p>Часть ресурсов рассыпалась по дороге. Постройки, оружие и находки целы.</p><div class="nums tri">${facts([['День', S.day], ['Уровень', S.lvl], ['Врагов', S.stats.kills]])}</div><button class="act go">Очнуться ${S.home ? 'в шалаше' : 'на пляже'}</button>`, f, 'dark end'); },
  victory(t = 'Маяк горит', text = 'Страж повержен, и корабли снова видят остров. А на горизонте дымит Пепельный.') { sfx.quest(); ui.modal(`<div class="sunb"><img src="${heroShot('full')}" alt=""></div><h2>${t}</h2><p>${text}</p><div class="nums tri">${facts([['Дней', S.day], ['Врагов', S.stats.kills], ['Сундуков', Object.keys(S.chests).length], ['Поручений', Object.values(S.side).filter(q => q.done).length], ['Срублено', S.stats.felled || 0], ['Уровень', S.lvl]])}</div><button class="act go">Продолжить</button>`, null, 'end'); },
  settings() {
    const q = [['auto', 'Авто'], ['low', 'Быстро'], ['high', 'Красиво']], sl = (k, n, a, b) => `<label><span>${n}</span><input type="range" min="${a}" max="${b}" step="5" value="${Math.round(opt[k] * 100)}" data-r="${k}" style="--v:${(opt[k] * 100 - a) / (b - a) * 100}%"><output>${Math.round(opt[k] * 100)}</output></label>`, tg = (k, n) => `<div class="lab"><span>${n}</span><button class="tog ${opt[k] ? 'on' : ''}" data-t="${k}" role="switch" aria-checked="${!!opt[k]}" aria-label="${n}"></button></div>`;
    const p = ui.modal(`<h2>Настройки</h2><div class="set">${sl('sfx', 'Звуки', 0, 100)}${sl('music', 'Музыка', 0, 100)}${sl('sens', 'Камера', 40, 200)}<div class="row">${q.map(([k, n]) => `<button class="act ${opt.quality === k ? 'on' : ''}" data-q="${k}">${n}</button>`).join('')}</div>${tg('sound', 'Звук')}${tg('left', 'Кнопки слева')}${tg('buzz', 'Вибрация')}</div><button class="act go" data-x="1">Готово</button>`, (d, b) => { if (d.x) return; if (d.t) { opt[d.t] = !opt[d.t]; b.classList.toggle('on', opt[d.t]); b.setAttribute('aria-checked', opt[d.t]); if (d.t === 'sound') setSound(opt.sound); if (d.t === 'buzz' && opt.buzz) try { navigator.vibrate?.(30); } catch { /* вибрации нет */ } } if (d.q) { opt.quality = d.q; G.applyQuality(); for (const e of p.querySelectorAll('[data-q]')) e.classList.toggle('on', e === b); } ui.apply(); saveOpt(); return false; });
    p.oninput = e => { const r = e.target, k = r.dataset.r; if (!k) return; opt[k] = r.value / 100; r.style.setProperty('--v', (r.value - r.min) / (r.max - r.min) * 100 + '%'); r.nextElementSibling.textContent = r.value; ui.apply(); }; p.onchange = e => { if (e.target.dataset.r === 'sfx') sfx.loot(); saveOpt(); };
  },
  confirmNew(f) { ui.modal('<h2>Начать заново?</h2><p>Остров, постройки и весь прогресс исчезнут. Вернуть их будет нельзя.</p><div class="row"><button class="act">Отмена</button><button class="act go" data-k="1">Стереть и начать</button></div>', d => { if (d.k) f(); }); },
  map() { if (!Z.map) { ui.toast('Карты этого места ни у кого нет'); return; } ui.open('map'); },
  mini,

  // ---------- каждый кадр
  frame() {
    if (film !== B.classList.contains('cine')) { film = !film; if (film) { hush(); dropDone(); } else after(); } // в кино надписи ждут
    const p = G.player, mh = maxHp(), t = U.uTime.value, dt = clamp(t - lt, 0, .1), hp = S.hp / mh, night = S.tod > .6; lt = t; if (fish.on) fish.frame(dt);
    if (hp < lastHp - .002) hurtAt = t; lastHp = hp; ghost = hp >= ghost ? hp : t - hurtAt > .4 ? Math.max(hp, ghost - dt * .6) : ghost; scale(E.hp, hp); scale(E.hpu, ghost); set(E.hpt, `${Math.ceil(S.hp)} / ${mh}`); tog(E.hpb, 'lo', hp < .3); scale(E.mp, S.mp / maxMp()); scale(E.food, S.food / 100); tog(E.fob, 'lo', S.food < 20); scale(E.st, S.st / 100);
    const xp = (S.xp / xpNeed()).toFixed(2); if (E.me._xp !== xp) E.me.style.setProperty('--xp', E.me._xp = xp); set(E.lvl, S.lvl); set(E.day, `День ${S.day}`); if (E.day._n !== night) { E.day._n = night; E.dayi.setAttribute('href', night ? '#i-moon' : '#i-sun'); } tog(E.vig, 'low', G.low && hp < .25 && !p.dead); cls('magic', S.gear.staff > 0);
    if (hudHero !== S.hero + S.gear.armor) { const u = heroShot('head'); if (u) { src(E.mei, u); hudHero = S.hero + S.gear.armor; } }
    const bs = S.bless?.day === S.day && S.bless.k; if (E.bl._k !== bs) { E.bl._k = bs; E.bl.hidden = !bs; if (bs) { src(E.bli, icons[BICON[bs]]); E.bl.style.setProperty('--c', BLESS[bs].c); restart(E.bl, 'pop'); } }
    // задание
    const q = track(), key = q.k + q.v; if (qk !== key) { const fresh = qk && !qk.startsWith(q.k); qk = key; qT = t; set(E.qb, q.t); set(E.qs, q.h); E.ql.hidden = !(q.n > 1); scale(E.qi, q.v / q.n); tog(E.q, 'ready', q.ready); if (fresh) restart(E.q, 'pop'); } tog(E.q, 'min', t - qT > 9); tog(E.q, 'flat', !q.at); if (q.at) compass(E, q.at);
    // босс или событие
    const b = boss(), ev = b ? null : ui.ev, on = b || ev; cls('fight', on); tog(E.boss, 'on', on); tog(E.boss, 'ev', ev);
    if (on) { const v = b ? clamp(b.hp / b.max) : ev.v; if (bossK !== on) { bossK = on; bGhost = v; set(E.bn, b ? b.D.n : ev.n); for (const s of E.boss.querySelectorAll('s')) s.remove(); for (const f of b?.D.phases || []) { const s = document.createElement('s'); s.style.left = f * 100 + '%'; E.bi.parentNode.append(s); } } bGhost = v >= bGhost ? v : Math.max(v, bGhost - dt * .25); scale(E.bi, v); scale(E.bu, ev ? v : bGhost); if (ev) set(E.bs, ev.s); }
    // большая кнопка действия
    const it = !p.dead && !fish.on && p.interact(); ui.useF = fish.on ? fish.tap : it && it.f; tog(E.use, 'on', it); if (it) set(E.uset, it.t);
    // правая рука
    const g = p.target(), nk = g?.node && KIND[g.node.kind], k = nk ? nk.tool ? wIcon(nk.tool) : nk.give : S.weapon === 'sword' && !S.gear.sword ? 'fist' : wIcon(S.weapon), id = k + S.weapon + S.spell; if (cur !== id) { cur = id; pads(p, k); }
    if (S.weapon === 'bow') set(E.arrows, String(S.inv.arrow || 0)); const sk = p.skillInfo(), left = (sk.left / sk.cd).toFixed(2); if (E.skill._k !== left) E.skill.style.setProperty('--k', E.skill._k = left); set(E.skillt, sk.left > 0 ? String(Math.ceil(sk.left)) : ''); const rd = sk.k + (sk.left > 0); if (ready !== rd) { if (ready === sk.k + 'true') restart(E.skill, 'rdy'); ready = rd; }
    hints(dt);
  },
};
const hush = () => { clearTimeout(toastT); $('#toast').classList.remove('on'); cls('said', false); };
const unname = () => { if (!B._named) return; clearTimeout(titleT); $('#ztitle').classList.remove('on'); cls('named', false); }; // открылось окно: название больше не держим
// Плашку сбили: если её толком не успели прочесть, она вернётся позже
const dropDone = () => { if (!doneAt) return; clearTimeout(doneT); $('#done').classList.remove('on'); cls('noted', false); if (performance.now() - doneAt > 1100) doneQ.shift(); doneAt = 0; };
const endDone = () => { doneQ.shift(); $('#done').classList.remove('on'); doneT = setTimeout(() => { doneAt = 0; cls('noted', false); after(); }, 320); };
function after() {
  if (B._named || film || doneAt || B._said || !$('#modal').hidden) return; if (wait) { const t = wait; wait = ''; ui.toast(t); return; } const e = $('#done'), q = doneQ[0]; if (!q) return;
  doneAt = performance.now(); e.innerHTML = `${icons[q[2]] ? img(q[2]) : ''}<div><b></b><span></span></div>`; $('b', e).textContent = q[0]; $('span', e).textContent = q[1]; e.classList.add('on'); cls('noted', true); doneT = setTimeout(endDone, 2300);
}
const facts = L => L.map(([n, v]) => `<div class="card"><b>${v}</b>${n}</div>`).join('');
// Значки и счётчики кнопок: только когда что-то сменилось
function pads(p, k) {
  const cnt = (b, n) => { set($('span', b), String(n)); tog(b, 'zero', !n); }, I = S.inv, f = foodPick() || 'berry', hk = I.bandage || !I.potion ? 'bandage' : 'potion', L = p.owned();
  src(E.hit, icons[k] || icons.k_sword); src($('img', E.eat), icons[f]); cnt(E.eat, Object.keys(FOOD).reduce((n, q) => n + (I[q] || 0), 0)); src($('img', E.heal), icons[hk]); cnt(E.heal, (I.bandage || 0) + (I.potion || 0)); cnt(E.mana, I.mpotion || 0); tog(E.bag, 'new', craftable().some(r => r.gear)); E.swap.hidden = L.length < 2; if (L.length > 1) src($('img', E.swap), icons[wIcon(L[(L.indexOf(S.weapon) + 1) % L.length])]);
  E.spell.hidden = S.weapon !== 'staff' || Object.keys(S.spells).length < 2; E.spell.style.setProperty('--c', SPELLS[S.spell].c); src($('img', E.spell), icons['s_' + S.spell]); E.arrows.hidden = S.weapon !== 'bow'; src(E.skilli, icons[SKI[S.weapon] || 's_' + S.spell]);
}
