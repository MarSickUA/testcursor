// Книга героя: вещи и снаряжение, крафт, стройка, журнал. Карта лежит в ui-map
import { G } from './core.js';
import { Z } from './zone.js';
import { S, ITEMS, GEAR, RECIPES, BUILD, PERKS, QUESTS, FOOD, HEROES, TROPHIES, BLESS, trophy, have, bonus, perk, maxHp, maxMp } from './data.js';
import { nearBuild, startPlace, builds } from './builds.js';
import { campFire } from './camp.js';
import { sfx } from './audio.js';
import { $, icons, img, svg, num, cost, rewards, plural, BICON } from './ui-kit.js';
import { heroShot } from './ui-snap.js';
import { bigMap } from './ui-map.js';
import { SIDE, side, sideState, follow } from './side.js';
import { petName, petLvl } from './pet.js';

const TABS = [['bag', 'Вещи', 't_bag'], ['craft', 'Крафт', 't_craft'], ['build', 'Стройка', 't_build'], ['log', 'Журнал', 't_log'], ['map', 'Карта', 't_map']];
let tab = 'bag', filt = 'all', sel = null, where = null; const top = {};
const NEED = { fire: 'Костёр', furnace: 'Печь', bench: 'Верстак' }, SLOT = { sword: 'Меч', bow: 'Лук', staff: 'Посох', shield: 'Щит', armor: 'Доспех', axe: 'Топор', pick: 'Кирка' };
// Предмет: зачем нужен и где взять
export const ABOUT = {
  wood: ['Основа почти всего: от топора до лодки.', 'Руби деревья. С топором вдвое быстрее.'], stone: ['Стены, печь и первые инструменты.', 'Валуны на лугу и у горы. Кирка ускоряет дело.'], fiber: ['Верёвки, бинты и тетива.', 'Высокие светлые пучки на лугу.'], berry: ['Немного сытости и капля здоровья.', 'Кусты с красными ягодами. Ещё продаёт Яра.'],
  meat: ['Сырым лучше не есть. Пожарь у костра.', 'Олени и волки в лесу.'], cooked: ['Сытный ужин: много сытости и немного здоровья.', 'Пожарь мясо или рыбу у костра.'], hide: ['Доспех, щит и крыша шалаша.', 'Волки, олени и лисы.'], ore: ['Сырьё для печи.', 'Рыжие жилы у подножия горы. Нужна каменная кирка.'], ingot: ['Железо для оружия и доспехов.', 'Печь: 2 руды и древесина. Ещё продаёт Гвин.'],
  crystal: ['Линза маяка, посохи и чары.', 'Лиловая роща на западе. Нужна железная кирка.'], essence: ['Сгусток ночи для зелий и магии.', 'Тенелапы, осколки и скелеты-чародеи.'], bandage: ['Лечит 45 здоровья.', 'Крафт: волокно и ягоды. Ещё продаёт Яра.'], arrow: ['Без них лук просто палка.', 'Крафт, по 10 за раз. Ещё продаёт Гвин.'],
  potion: ['Лечит 90 здоровья.', 'Свари у костра из ягод и эссенции или купи у Яры.'], mpotion: ['Возвращает 70 маны.', 'Свари у костра из волокна и эссенции или купи у Яры.'], coin: ['Жители лагеря любят этот звон.', 'Сундуки, скелеты и поручения.'], bone: ['Костяной лук и клей мастера Гвина.', 'Скелеты на кладбище и в склепе.'], fang: ['Трофей. Марта даст хорошую цену.', 'Остаётся от вожака волков.'],
  obsidian: ['Режет железо. Из него куют лучший доспех.', 'Пепельный остров. Нужна железная кирка.'], ember: ['Тёплая даже в снегу.', 'Пепельный остров, рядом с лавой.'], soul: ['Светится и тихо поёт.', 'Сильные боссы и редкие поручения.'], scale: ['Её не берут ни огонь, ни меч.', 'Дракон Пепельного острова.'], fish: ['Свежая, ещё бьёт хвостом. На углях вкуснее.', 'Рыбалка на причале лагеря.'], shroom: ['Светится и бодрит: немного сытости и маны.', 'Грибной сад в Хрустальном гроте.'], soup: ['Ставит на ноги: сытость, здоровье и мана разом.', 'Свари у костра: две рыбы и светогриб.'],
};
const TROPHY = { alpha: 'fang', queen: 'pk_hp', necro: 'bone', won: 't_main', dragon: 'scale' }, trophies = () => { const L = TROPHIES.filter(t => trophy(t.f)); return L.length ? `<h3>Трофеи</h3><div class="chips">${L.map(t => `<span class="chip tr">${img(TROPHY[t.f] || 'soul')}<span>${t.n}<small>${t.d}</small></span></span>`).join('')}</div>` : ''; };
const FILT = [['all', 'Всё', 't_craft'], ['arms', 'Оружие', 'k_sword'], ['armor', 'Броня', 'shield2'], ['tools', 'Инструменты', 'pick2'], ['goods', 'Припасы', 'potion']], kindOf = r => !r.gear ? 'goods' : ['sword', 'bow', 'staff'].includes(r.gear) ? 'arms' : ['shield', 'armor'].includes(r.gear) ? 'armor' : 'tools';
const next = r => !r.gear || S.gear[r.gear] === r.lvl - 1, campHeat = r => r.near === 'fire' && campFire(); export const station = r => !r.near || nearBuild(r.near) || campHeat(r);
export const craftable = () => RECIPES.filter(r => next(r) && have(r.cost) && station(r));
const times = r => Math.min(...Object.entries(r.cost).map(([k, n]) => num(k) / n | 0));
// Было и станет: одно число, по которому сравнивают вещь
const val = (k, l) => { const g = GEAR[k][l]; if (!g) return null; if (k === 'axe') return ['ударов на дерево', Math.ceil(6 / (1 + l)), 1]; if (k === 'pick') return ['ударов на валун', Math.ceil(6 / (1 + l)), 1]; return g.r !== undefined ? ['защита', Math.round(g.r * 100) + '%'] : ['урон', g.d || 0]; };
const cmp = (k, a, b, d) => { const x = val(k, a), y = val(k, b); return `<div class="cmp"><span>${x[0]} <i>${x[1]}</i> ${svg('right')} <u>${y[1]}</u></span>${d ? `<small>${d}</small>` : ''}</div>`; };
// Описание без чисел: они уже есть в сравнении
const about = d => /^(Урон \d+|Гасит \d+% урона)$/.test(d) ? '' : d.replace(/^Урон \d+, (.)/, (_, c) => c.toUpperCase());
const pips = k => `<em>${GEAR[k].slice(1).map((_, i) => `<i class="${i < S.gear[k] ? 'f' : ''}"></i>`).join('')}</em>`;

export const sheet = {
  init() {
    const s = $('#sheet'), b = $('#body'); s.addEventListener('click', e => { if (e.target === s || e.target.closest('.panel > .x')) { sfx.ui(); G.ui.close(); } });
    $('nav', s).addEventListener('click', e => { const t = e.target.closest('button')?.dataset.t; if (t && t !== tab) { sfx.page(); sfx.ui(); this.show(t); } });
    b.addEventListener('click', e => {
      const q = e.target.closest('button'); if (!q) return; const d = q.dataset;
      if (d.w) { where = where === d.w + d.wi ? null : d.w + (q.closest('.rec')?.dataset.i ?? ''); sfx.ui(); return this.draw(); }
      if (d.r) return G.ui.craft(RECIPES[d.r], +d.m || 1); if (d.b) { G.ui.close(); startPlace(d.b); G.ui.placeMode(true); return; }
      sfx.ui(); if (d.f) { filt = d.f; b.scrollTop = 0; } if (d.s) sel = sel === d.s ? null : d.s; if (d.go) return this.show(d.go); if (d.eat) G.player.eat(d.eat); if (d.use) G.player[d.use](); if (d.fol) follow(S.flags.follow === d.fol ? null : d.fol); if (d.map) { follow(d.map); return this.show('map'); } if (d.o) return G.ui.settings(); this.draw();
    });
  },
  show(t) { top[tab] = $('#body').scrollTop; tab = t; sel = where = null; if (t === 'craft' && !craftable().length) filt = 'all'; this.draw(); $('#body').scrollTop = t === 'bag' ? 0 : top[t] || 0; },
  hide() { bigMap.stop(); },
  draw() {
    const can = craftable().some(r => r.gear), ready = SIDE.some(q => sideState(q) === 'ready'), nav = TABS.map(([k, n, i]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}${k === 'craft' && can || k === 'log' && ready ? ' dot' : ''}">${img(i)}${n}</button>`).join(''), N = $('#sheet nav'); if (N._h !== nav) N.innerHTML = N._h = nav;
    const b = $('#body'), y = b.scrollTop; bigMap.stop(); if (tab === 'map') { bigMap.start(b); return; } b.innerHTML = ({ bag, craft, build, log })[tab](); b.scrollTop = y;
  },
};

// ---------- вещи
function bag() {
  const H = HEROES[S.hero], g = S.gear, w = S.weapon, dmg = Math.round((GEAR[w][g[w]].d || 7) * (1 + perk('dmg') * .15 + (bonus(w) || 0))), def = 1 - (1 - GEAR.armor[g.armor].r) * (1 - (w === 'sword' ? GEAR.shield[g.shield].r : 0)), slot = k => `<button class="slot ${g[k] ? '' : 'off'} ${sel === 'g_' + k ? 'on' : ''}" data-s="g_${k}" aria-label="${SLOT[k]}: ${GEAR[k][g[k]].n}">${img(k + (g[k] || 1))}${pips(k)}</button>`;
  const L = Object.keys(ITEMS).filter(num), P = Object.entries(S.perks);
  return `<div class="wide"><div><div class="doll"><div class="col">${['sword', 'bow', 'staff', 'axe'].map(slot).join('')}</div><div class="pic"><img src="${heroShot('full')}" alt=""><b>${H.n}<small>уровень ${S.lvl}</small></b></div><div class="col">${['armor', 'shield', 'pick'].map(slot).join('')}<button class="slot" data-o="1" aria-label="Настройки">${GEARW}</button></div></div>
<div class="nums">${[['здоровье', maxHp()], g.staff ? ['мана', maxMp()] : ['сытость', Math.round(S.food)], ['урон', dmg], ['защита', Math.round(def * 100) + '%']].map(([n, v]) => `<div class="card"><b>${v}</b>${n}</div>`).join('')}</div>
${near()}${sel?.startsWith('g_') ? gearInfo(sel.slice(2)) : ''}</div><div><h3>В рюкзаке</h3>${L.length ? `<div class="items">${L.map(k => `<button class="it ${sel === k ? 'on' : ''}" data-s="${k}" aria-label="${ITEMS[k]}">${img(k)}<em>${num(k)}</em></button>`).join('')}</div>` : '<p class="where">Пусто. Начни с деревьев и валунов.</p>'}${P.length ? `<h3>Умения</h3><div class="chips">${P.map(([k, n]) => `<span class="chip">${img('pk_' + k)}${PERKS[k][0]}${n > 1 ? ' ×' + n : ''}</span>`).join('')}</div>` : ''}${trophies()}${sel && !sel.startsWith('g_') && num(sel) ? itemInfo(sel) : ''}</div></div>`;
}
// Кто и что сейчас помогает герою: волчонок, благословение круга камней
const near = () => { const b = S.bless?.day === S.day && BLESS[S.bless.k], w = petName(); return b || w ? `<div class="chips">${b ? `<span class="chip tr">${img(BICON[S.bless.k])}<span>${b.n}<small>${b.d} до рассвета</small></span></span>` : ''}${w ? `<span class="chip tr">${img('pet')}<span>${w}<small>${plural(S.pet.k || 0, 'победа', 'победы', 'побед')} вместе</small></span><em>${[0, 1, 2, 3, 4].map(i => `<i class="${i <= petLvl() ? 'f' : ''}"></i>`).join('')}</em></span>` : ''}</div>` : ''; };
const GEARW = '<svg viewBox="0 0 24 24" width="30" height="30" stroke="#7b5836" stroke-width="2.4"><circle cx="12" cy="12" r="3.200"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100"/></svg>';
function itemInfo(k) {
  const [a, b] = ABOUT[k] || ['', ''], use = FOOD[k] ? `<button class="act go" data-eat="${k}">Съесть</button>` : k === 'bandage' || k === 'potion' ? '<button class="act go" data-use="bandage">Подлечиться</button>' : k === 'mpotion' ? '<button class="act go" data-use="drinkMana">Выпить</button>' : '';
  return `<div class="info">${img(k)}<b>${ITEMS[k]}, ${num(k)}</b><p>${a}${FOOD[k] ? ` Сытость +${FOOD[k][0]}.` : ''} ${b}</p>${use ? `<div class="row">${use}</div>` : ''}</div>`;
}
function gearInfo(k) {
  const l = S.gear[k], g = GEAR[k], n = g[l + 1], r = RECIPES.findIndex(r => r.gear === k && r.lvl === l + 1), v = val(k, l);
  return `<div class="info">${img(k + (l || 1))}<b>${g[l].n}</b><p>${l ? `${v[0][0].toUpperCase() + v[0].slice(1)}: ${v[1]}.` : `${SLOT[k]} ещё не сделан${k === 'pick' ? 'а' : ''}.`}${n ? ` Дальше: ${n.n.toLowerCase()}.` : ' Лучше уже не бывает.'}</p>${n ? cmp(k, l, l + 1) : ''}${r >= 0 ? `<div class="row"><button class="act" data-go="craft">Открыть крафт</button></div>` : ''}</div>`;
}

// ---------- крафт
const cost2 = (c, i, more = '') => { const w = where?.endsWith(i) && Object.keys(c).find(k => where === k + i); return cost(c).replace(/data-w="(\w+)"/g, `data-w="$1" data-wi="${i}"`).replace('class="cost">', '$&' + more) + (w ? `<p class="where"><b>${ITEMS[w]}.</b> ${ABOUT[w]?.[1] || ''}</p>` : ''); };
function craft() {
  const L = RECIPES.map((r, i) => ({ r, i, ok: have(r.cost), st: !!station(r) })).filter(o => next(o.r) && (filt === 'all' || kindOf(o.r) === filt)); const miss = o => Object.entries(o.r.cost).reduce((s, [k, n]) => s + Math.max(0, n - num(k)) / n, 0) / Object.keys(o.r.cost).length, rank = o => o.ok && o.st ? (o.r.gear ? 0 : 1) : 2 + (o.ok ? 0 : miss(o)) + (o.st ? 0 : .3); L.sort((a, b) => rank(a) - rank(b));
  return `<div class="filt">${FILT.map(([k, n, i]) => `<button data-f="${k}" class="${k === filt ? 'on' : ''}">${img(i)}${n}</button>`).join('')}</div><div class="recs">${L.map(({ r, i, ok, st }) => {
    const n = r.gear ? GEAR[r.gear][r.lvl].n : ITEMS[r.item] + (r.out > 1 ? ' ×' + r.out : ''), t = times(r), act = ok && st; const five = act && r.item && t >= 5; return `<div class="card rec ${act ? 'ok' : ''} ${five ? 'two' : ''}" data-i="${i}"><div class="big">${img(r.gear ? r.gear + r.lvl : r.item)}</div><div><b>${n}</b>${r.gear ? cmp(r.gear, r.lvl - 1, r.lvl, about(r.d)) : `<small>${r.d}. Есть: ${num(r.item)}</small>`}</div>${cost2(r.cost, i, r.near ? `<button class="need ${st ? 'y' : ''}" data-go="build" aria-label="${NEED[r.near]}">${img('b_' + r.near)}${st ? 'рядом' : NEED[r.near] + (builds.some(b => b.d.k === r.near) ? ': подойди' : ': построй')}</button>` : '')}${act ? `<div class="act2"><button class="act go" data-r="${i}">Сделать</button>${five ? `<button class="act" data-r="${i}" data-m="5">Сразу ×5</button>` : ''}</div>` : ''}</div>`;
  }).join('') || '<p class="where">Здесь ты уже собрал всё лучшее.</p>'}</div>`;
}
// ---------- стройка
function build() {
  if (!Z.outdoor || Z.noBuild) return '<p class="where">Под землёй не построишь: камень сверху, камень снизу. Выйди под открытое небо.</p>'; const L = Object.entries(BUILD).map(([k, b]) => ({ k, b, ok: have(b.cost) })); L.sort((a, b) => b.ok - a.ok);
  return `<div class="recs">${L.map(({ k, b, ok }) => { const n = builds.filter(q => q.d.k === k).length; return `<div class="card rec ${ok ? 'ok' : ''}" data-i="b${k}"><div class="big">${img('b_' + k)}</div>${n ? `<i class="cnt" title="Уже стоит">${n}</i>` : ''}<div><b>${b.n}</b><small>${b.d}</small></div>${cost2(b.cost, 'b' + k)}${ok ? `<div class="act2"><button class="act go" data-b="${k}">Строить</button></div>` : ''}</div>`; }).join('')}</div>`;
}
// ---------- журнал
function log() {
  const q = QUESTS[S.quest], L = SIDE.map(q => ({ q, s: sideState(q) })), act = L.filter(o => o.s === 'on' || o.s === 'ready').sort((a, b) => (b.s === 'ready') - (a.s === 'ready')), fresh = L.filter(o => o.s === 'new'), done = L.filter(o => o.s === 'done'), locked = L.filter(o => o.s === 'lock').length, f = S.flags.follow, bar = (v, n) => `<span class="ln"><i style="transform:scaleX(${Math.min(1, v / n)})"></i><em>${v} из ${n}</em></span>`;
  return `<div class="wide half"><div><h3>Главное</h3>${q ? `<div class="card qst main">${img('t_main')}<div><b>${q.t}</b><small>${q.h}</small>${q.n > 1 && q.v() < q.n ? bar(Math.min(q.v(), q.n), q.n) : ''}</div><div class="row"><button class="act fol ${f ? '' : 'on'}" data-fol="${f || ''}">${f ? 'Вести сюда' : 'Стрелка ведёт сюда'}</button></div></div><div class="path" aria-label="Пройдено ${S.quest} из ${QUESTS.length}">${QUESTS.map((_, i) => `<i class="${i < S.quest ? 'f' : i === S.quest ? 'n' : ''}"></i>`).join('')}</div><p class="where">Позади ${plural(S.quest, 'шаг', 'шага', 'шагов')} из ${QUESTS.length}. ${plural(S.day, 'день', 'дня', 'дней')} на острове, ${plural(S.stats.kills, 'враг повержен', 'врага повержено', 'врагов повержено')}.${S.stats.fish?.best ? ` Лучший улов: ${S.stats.fish.name.toLowerCase()}, ${String(S.stats.fish.best).replace('.', ',')} кг.` : ''}</p>${trophies()}` : '<div class="card qst main">' + img('t_main') + '<div><b>Острова спасены</b><small>Маяк горит, дракон спит вечным сном. Строй, рыбачь, помогай жителям.</small></div></div>'}
${fresh.length ? `<h3>Кому-то нужна помощь</h3>${fresh.map(({ q }) => `<div class="card qst fin">${who(q)}<div><b>${q.n}</b><small>${q.t}</small></div></div>`).join('')}` : ''}</div><div><h3>Поручения</h3>${act.map(({ q, s }) => `<div class="card qst ${s === 'ready' ? 'main' : ''}">${who(q)}<div><b>${q.t}</b><small>${s === 'ready' ? `Готово. Вернись: ${q.n}.` : q.h}</small>${s === 'on' && q.k > 1 ? bar(Math.min(side(q.id).n, q.k), q.k) : ''}${rewards(q.give)}</div><div class="row"><button class="act fol ${f === q.id ? 'on' : ''}" data-fol="${q.id}">${f === q.id ? 'Стрелка ведёт сюда' : 'Вести сюда'}</button><button class="act fol" data-map="${q.id}">На карте</button></div></div>`).join('') || `<p class="where">${fresh.length ? 'Пока ни одного. Поговори с жителями, у кого над головой знак.' : 'Поручений нет. Жители справляются сами.'}</p>`}${done.length ? `<h3>Сделано, ${done.length}</h3>${done.map(({ q }) => `<div class="card qst fin">${who(q)}<b>${q.t}</b>${svg('ok')}</div>`).join('')}` : ''}${locked ? `<p class="where">Ещё ${plural(locked, 'поручение появится', 'поручения появятся', 'поручений появятся')} позже: помогай жителям и иди за главным заданием.</p>` : ''}</div></div>`;
}
const who = q => { const u = G.ui.face(q.n); return u ? `<img src="${u}" alt="" style="object-fit:cover;background:#79bcc6">` : img(q.ic); };
