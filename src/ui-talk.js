// Разговоры и торговля. Портрет говорящего снимается с живой модели один раз
import { G } from './core.js';
import { ITEMS, pay, give } from './data.js';
import { rigReady } from './rig.js';
import { sfx } from './audio.js';
import { $, img, num, plural } from './ui-kit.js';
import { shotRig } from './ui-snap.js';

// Кто как выглядит: имя → {rig, tex, hide, r, l}. Заполняет camp.js; чужой код может добавить своих: ui.face.who['Имя'] = {...}
const pics = {};
export const face = n => { const w = face.who[n]; if (!w) return ''; if (typeof w === 'string') return w; if (!rigReady(w.rig)) return ''; return pics[n + w.rig + w.tex] ??= shotRig(w, 'face'); }; face.who = {};

// Реплики по одной, текст бежит по буквам: первое нажатие показывает всё, второе ведёт дальше. В конце варианты [{t, f, icon, go}]
// bye: подпись кнопки «уйти»; extra: html под последней репликой (награда, цена); done: зовётся один раз, чем бы разговор ни кончился
let timer; export function dialog(name, lines, choices = [], done, { bye, extra = '' } = {}) {
  let i = 0, n = 0, full = false; const u = face(name), stop = () => clearInterval(timer); const over = () => { stop(); done?.(); };
  const show = () => {
    stop(); const end = i >= lines.length - 1, T = lines[i]; n = 0; full = false; let said = 0;
    const p = G.ui.modal(`${u ? `<div class="face"><img src="${u}" alt=""></div>` : ''}<h2></h2><p class="say"><span></span><i></i></p>${end ? extra : ''}<div class="row">${end ? choices.map((c, k) => `<button class="act opt ${c.go ? 'go' : ''}" data-c="${k}">${c.icon ? img(c.icon) : ''}${c.t}</button>`).join('') : ''}<button class="act ${end && choices.some(c => c.go) ? '' : 'go'}" data-n="1">${end ? bye || 'Понятно' : 'Дальше'}</button></div>`, d => { if (!full && !d.c) { fill(); return false; } if (d.c) { over(); choices[d.c].f(); return; } if (end) { over(); return; } i++; show(); return false; }, 'talk' + (u ? '' : ' plain'));
    $('#modal').className = 'tk'; $('h2', p).textContent = name; const a = $('.say span', p), b = $('.say i', p), put = () => { a.textContent = T.slice(0, n); b.textContent = T.slice(n); }, fill = () => { n = T.length; full = true; stop(); put(); }; put();
    timer = setInterval(() => { n += 2; if (++said % 3 === 1) sfx.talk(name); if (n >= T.length) fill(); else put(); }, 30); $('#modal').onclick = e => { if (e.target.closest('button')) return; if (!full) fill(); else if (!end) { sfx.ui(); i++; show(); } };
  }; show();
}

// ---------- торговля. list: что продаёт [[предмет, штук, цена]]; buys: что купит у героя ('all' или список); line: фраза; off: скидка 0..1
export const PRICE = { wood: [5, 1], stone: [5, 1], fiber: [5, 1], berry: [5, 1], meat: [1, 1], fish: [1, 2], cooked: [1, 2], hide: [1, 2], ore: [2, 1], ingot: [1, 3], crystal: [1, 4], essence: [1, 3], bone: [2, 1], fang: [1, 15], obsidian: [1, 3], ember: [1, 4], arrow: [10, 1], bandage: [1, 1], potion: [1, 3], mpotion: [1, 3], scale: [1, 60] };
export function shop(name, list, { buys, line, off = 0 } = {}, tab = 'buy') {
  const u = face(name), cash = num('coin'), pr = p => Math.max(1, Math.round(p * (1 - off))), L = tab === 'buy' ? list.map(([k, n, p]) => [k, n, pr(p)]) : Object.keys(PRICE).filter(k => num(k) >= PRICE[k][0] && (buys === 'all' || buys?.includes(k))).map(k => [k, ...PRICE[k]]);
  const p = G.ui.modal(`<header>${u ? `<img src="${u}" alt="">` : img('coin')}<div><h2></h2><small></small></div><div class="purse" aria-label="Монет: ${cash}">${img('coin')}${cash}</div></header>${buys ? `<div class="tabs"><button class="act ${tab === 'buy' ? 'on' : ''}" data-t="buy">Купить</button><button class="act ${tab === 'sell' ? 'on' : ''}" data-t="sell">Продать</button></div>` : ''}<div class="goods">${L.map(([k, n, q], i) => `<button class="card ${tab === 'buy' && cash < q ? 'poor' : ''}" data-i="${i}" aria-label="${ITEMS[k]}, ${n} за ${plural(q, 'монету', 'монеты', 'монет')}"><u>${tab === 'buy' ? '×' + n : num(k)}</u>${img(k)}<b>${ITEMS[k]}${tab === 'sell' && n > 1 ? ' ×' + n : ''}</b><em>${img('coin')}${q}</em></button>`).join('') || '<p class="where">Нечего продать. Приходи с добычей.</p>'}</div><button class="act" data-x="1">Закрыть</button>`, (d, b) => {
    if (d.x) return; if (d.t) { shop(name, list, { buys, line, off }, d.t); return false; } const [k, n, q] = L[d.i]; if (tab === 'buy') { if (num('coin') < q) { sfx.no(); $('.purse', p).animate?.([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], 160); return false; } pay({ coin: q }); give(k, n); } else { pay({ [k]: n }); give('coin', q); } sfx.coin(); sfx.loot(); G.ui.refresh(); const y = $('.goods', p).scrollTop; shop(name, list, { buys, line, off }, tab); $('#modal .goods').scrollTop = y; return false;
  }, 'shop'); $('h2', p).textContent = name; $('small', p).textContent = tab === 'sell' ? 'Коснись того, что готов отдать.' : line || 'Коснись товара, чтобы купить.';
}
