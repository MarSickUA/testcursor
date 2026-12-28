// Побочные задания жителей. Ход лежит в S.side = {id: {on: взято, n: сколько сделано, done: 1}}, старые сохранения без него работают
import { THREE, G, rand, dist2, clamp, merge, mat } from './core.js';
import { S, ITEMS, have, pay } from './data.js';
import { Z, zones, heightAt } from './zone.js';
import { mobs, spawnMob, removeMob } from './mobs.js';
import { env } from './sky.js';
import { spark, burst, buzz, quake } from './fx.js';
import { flash } from './lamps.js';
import { vfx } from './vfx.js';
import { Batch, propMat } from './assets.js';
import { sfx } from './audio.js';
import { G3 } from './ui-snap.js';
import { MILL } from './zones/isle-places.js';
import { num, rewards, cost } from './ui-kit.js';

// Показать, что изменилось: камера уходит туда, потом надпись
const show = (o, n, s) => setTimeout(() => G.cine(o)?.then?.(() => G.ui.title(n, s)), 600);
export const folk = {}; // имя жителя → {x, z}: где он сейчас. Заполняет camp.js
const raw = id => S.side[id] || {}, isle = () => zones.isle, helped = () => SIDE.reduce((n, q) => n + !!raw(q.id).done, 0), F = k => !!S.flags[k];
const YARD = { x: -40, z: 4 }, CANDLE = [[-3.2, 7.6], [9.4, 7.6], [-11.2, -.6], [11.2, -4.8], [-4.4, -9]].map(([x, z]) => [YARD.x + x, YARD.z + z]); let shore = null;

// id; n: кто даёт; t: название; h: что делать; k: сколько; give: награда; ic: иконка; open(): пора ли появиться; zone: где это делают; at(): куда вести
// Чем считаем: kill (виды врагов), count (добыть предмет), cost (принести и отдать), v() (своё условие), иначе st.n растёт из кода
// ask, wait, thanks: реплики до, во время и после; after: как житель вспоминает об этом потом; got(): что меняется в мире
export const SIDE = [
  { id: 'slime', n: 'Травница Яра', t: 'Пропажа в огороде', h: 'Жижа прыгает по лугам. Уйми пятерых', k: 5, kill: ['slime'], ic: 'fiber', give: { potion: 2, coin: 6 },
    ask: ['Жижа сожрала мою мяту. И ромашку. И левый сапог.', 'Уймёшь её? Пятерых хватит, остальные сами поймут.'], wait: ['Жижу ищи на лугу. Она зелёная, трава зелёная, зато трава не прыгает.'], thanks: ['Как тихо! Слышно, как растёт мята.', 'Держи зелья. Сапог можешь не возвращать, я уже привыкла.'], after: 'Мята пошла в рост. Сапог так и не вырос.' },
  { id: 'fish', n: 'Дед Ёрш', t: 'Ужин на крючке', h: 'Удочка стоит на причале. Поймай три рыбы', k: 3, count: 'fish', ic: 'fish', at: () => folk.spot && [folk.spot.x, folk.spot.z], give: { cooked: 3, coin: 8 },
    ask: ['Сорок лет рыбачу, а сегодня спину прихватило. Рыба узнала и дразнится.', 'Поймай мне трёх. Удочка на причале, червяки свои.'], wait: ['Закинул и жди. Поплавок нырнул, сразу подсекай. Рыба ждать не любит.'], thanks: ['Знакомая морда! В том году от меня ушла. Или это её бабушка.', 'Держи жаркое и монеты. А удочка теперь общая.'], after: 'Ночью тут ходит лунная рыба. Светится, как совесть у младенца.' },
  { id: 'fox', n: 'Юнга Ника', t: 'Рыжая воровка', h: 'Найди лису у ближних руин и угости мясом или рыбой', k: 1, ic: 'meat', at: () => folk.fox && [folk.fox.x, folk.fox.z], give: { mpotion: 2, coin: 8 },
    ask: ['Лиса стащила подзорную трубу! Капитан ещё не знает. И знать ему незачем.', 'Она прячется у ближних руин. Угости её мясом: с полным ртом трубу не удержишь.'], wait: ['Мясо взял? Лисы берут только взятки.'], thanks: ['Труба! И почти без следов зубов.', 'Ой, лиса пришла за тобой. Всё, теперь она наша!'], after: 'Лису зовут Бублик. Она не против, я спрашивала.' },
  { id: 'wolf', n: 'Стражник Орм', t: 'Хор под стеной', h: 'Волки живут в лесу и дерутся стаей. Сними четверых', k: 4, kill: ['wolf'], ic: 'hide', open: () => S.gear.sword > 0 || S.lvl > 1, give: { coin: 10, arrow: 15 },
    ask: ['Волки воют каждую ночь. Я бы потерпел, но они фальшивят.', 'Сними четырёх солистов. Без них хор разбежится.'], wait: ['Ищи их в лесу. Прижмись спиной к дереву, и сзади не зайдут.'], thanks: ['Выспался. Впервые за месяц. Стою вот и не знаю, что с собой делать.', 'Возьми стрелы и монеты. От чистого сердца и свежей головы.'], after: 'Вчера выл всего один волк. И почти попал в ноты.' },
  { id: 'pie', n: 'Торговка Марта', t: 'Пирог без ягод', h: 'Красные ягоды растут на кустах. Нужна дюжина', k: 12, cost: { berry: 12 }, ic: 'berry', at: () => near(isle().field.list.filter(n => n.alive && n.kind === 'bush').map(n => [n.x, n.z])), open: () => helped() > 0, give: { cooked: 2, coin: 5 },
    ask: ['Пирог без ягод называется хлеб. А я обещала пирог.', 'Принеси дюжину, и всё для тебя станет дешевле. Слово торговки.'], wait: ['Двенадцать штук. И по дороге не ешь, я пересчитаю.'], thanks: ['Ровно дюжина! Ты ешь медленнее, чем я думала.', 'С этого дня для тебя всё на четверть дешевле. Другим не говори.'], after: 'Пирог съели за минуту. Капитан ещё и тарелку облизал.' },
  { id: 'letters', n: 'Капитан Бран', t: 'Бутылочная почта', h: 'По берегу разбросано пять бутылок с письмами', k: 5, ic: 'bottle', open: () => helped() > 1, at: () => near(bottles()), spots: () => bottles(), give: { crystal: 3, coin: 15 },
    ask: ['Прежний смотритель доверял письма морю. Почта медленная, зато без очереди.', 'По берегу валяется пять бутылок. Собери их, хочу знать, что здесь случилось.'], wait: ['Ищи у самой воды. Стекло блестит издалека.'], thanks: ['Значит, старик держал свет до последнего. А мы ругали его за мигание.', 'Маяк надо зажечь. Теперь уже ради него.'], after: 'Письма я сложил в сундук. Читаю, когда никто не видит.' },
  { id: 'bones', n: 'Мастер Гвин', t: 'Клей на совесть', h: 'Кости остаются от скелетов. Нужно восемь', k: 8, cost: { bone: 8 }, ic: 'bone', at: () => [YARD.x, YARD.z], open: () => F('crypt') || S.day > 1, give: { ingot: 4, coin: 6 },
    ask: ['Лучший клей варят из костей. Желательно из чужих.', 'Принеси восемь. Скелетам они всё равно ни к чему.'], wait: ['Кости лежат на старом кладбище. Иногда ходят.'], thanks: ['Отменные! Судя по хрусту, при жизни это был танцор.', 'Держи слитки. Дружба на клею, а мечи на железе.'], after: 'Клей вышел крепкий. Я до сих пор держусь за верстак.' },
  { id: 'guard', n: 'Стражник Орм', t: 'Ночной дозор', h: 'Дождись темноты и поговори с Ормом у ворот', k: 1, ic: 'k_sword', open: () => raw('wolf').done, at: () => folk['Стражник Орм'] && [folk['Стражник Орм'].x, folk['Стражник Орм'].z], give: { ingot: 3, coin: 20, potion: 1 },
    ask: ['Сегодня они полезут толпой. Одному не успеть: руки две, врагов больше.', 'Постой со мной в дозоре. Три волны, и можно завтракать.'], wait: ['Жду темноты. Отдохни пока, ночь будет длинная.'], thanks: ['Стена цела, я цел. Обидно даже, что никто не видел. Ну, кроме тебя.', 'Железо и монеты твои. Зелье тоже, ты какой-то бледный.'], after: 'После той ночи меня зовут на вы. Иногда.',
    acts: () => watch ? [] : dark() ? [{ t: 'Начать дозор', go: true, f: startWatch }] : [{ t: 'Дождаться темноты', go: true, f: () => G.fade(() => { S.tod = .665; }) }] },
  // откроет Король костей
  { id: 'mill', n: 'Торговка Марта', t: 'Крылья для мельницы', h: '20 древесины, 20 камня и 4 слитка', k: 1, cost: { wood: 20, stone: 20, ingot: 4 }, ic: 't_build', open: () => F('necro'), give: { coin: 14, cooked: 3 },
    ask: ['Видел мельницу под горой? Сама стоит, а крылья на земле валяются. Без муки не будет ни хлеба, ни пирогов, ни меня в духе.', 'Нужны доски, камень под жёрнов и немного железа. Остальное сделаю криком.'], wait: ['Двадцать досок, двадцать камней, четыре слитка. Я всё записала, я торговка.'], thanks: ['Давай сюда. Парни уже на крыше, я их туда загнала с утра.', 'Заходи раз в день: обед за мной.'], after: 'Мука такая белая, что жалко месить. Но я справляюсь.', at: () => [MILL.x, MILL.z], got: () => show({ x: MILL.x, z: MILL.z + 4, y: MILL.h + 6, dist: 20, pitch: .25, yaw: .3, t: 4, far: true }, 'Мельница крутится', 'Марта ждёт на обед') },
  { id: 'candle', n: 'Травница Яра', t: 'Пять свечей', h: 'Зажги пять свечей на старом кладбище', k: 5, ic: 's_light', open: () => F('necro'), at: () => near(dead()), spots: () => dead(), give: { soul: 1, mpotion: 1 },
    ask: ['Король пал, а мёртвым не спится. Темно им.', 'Зажги пять свечей на старом кладбище. Только не чихай, они обидчивые.'], wait: ['Свечи стоят между могил. Огонь у тебя найдётся.'], thanks: ['Слышишь? Ничего. Они наконец спят.', 'Этот камень принёс светлячок. По-моему, он для тебя.'], after: 'На кладбище теперь поют сверчки. Говорят, публика благодарная.' },
  { id: 'war', n: 'Следопыт Тин', t: 'Последний караул', h: 'Воины и чародеи всё ещё стоят на посту в склепе', k: 5, kill: ['skelwar', 'skelmage'], zone: 'crypt', ic: 'bone', open: () => F('necro'), give: { mpotion: 2, coin: 25, arrow: 20 },
    ask: ['Король пал, а его караул стоит. Приказ отменить некому.', 'Отпусти пятерых. Им давно пора домой.'], wait: ['Они в склепе. Воин прячется за щитом, чародей за воином. Начинай с чародея.'], thanks: ['Пятеро. Я слышал, как стало тише.', 'Стрелы мои, сам строгал. Летят туда, куда смотришь.'], after: 'В склепе остались одни пауки. Они вежливые.' },
  // откроет маяк
  { id: 'feast', n: 'Капитан Бран', t: 'Салют для кораблей', h: 'Принеси капитану 5 кристаллов и 5 эссенций', k: 1, cost: { crystal: 5, essence: 5 }, ic: 's_storm', open: () => S.won, give: { coin: 40, soul: 1 },
    ask: ['Маяк горит, а корабли боятся подойти. Думают, ловушка.', 'Надо позвать их громко и красиво. Кристаллы дадут цвет, эссенция дым.'], wait: ['Пять кристаллов и пять капель эссенции. Порох свой, не спрашивай откуда.'], thanks: ['Отойди от бочки. Ещё дальше. Поджигаю!'], after: 'Два корабля ответили огнями. Третий ответил песней, лучше бы огнями.', got: () => { S.flags.feast = 1; const [x, z] = isle().places.boat; fireworks(16); show({ x: x + 2, z: z + 9, y: 11, dist: 25, pitch: -.1, yaw: Math.PI + .2, t: 6.5 }, 'Салют!', 'Корабли отвечают огнями'); } },
  { id: 'star', n: 'Мастер Гвин', t: 'Звезда для мачты', h: '6 обсидиана и 4 пламенной руды с Пепельного острова', k: 1, cost: { obsidian: 6, ember: 4 }, zone: 'ash', ic: 'ember', open: () => S.won, give: { soul: 1, ingot: 6, coin: 20 },
    ask: ['Видел гору, что горит за морем? Там лежит то, из чего делают звёзды.', 'Шесть кусков обсидиана и четыре пламенной руды. Соберу такую, что погаснуть не сумеет.'], wait: ['Всё это на Пепельном острове. И кирку возьми железную, каменная там плачет.'], thanks: ['Готово. Висит, светит, не жужжит. Лучшая моя работа.'], after: 'Звезда горит. Днём её не видно, но я-то знаю.', got: () => { S.flags.star = 1; const { x, y, z } = folk.mast; show({ x, z, y: y - .6, dist: 11, pitch: -.12, yaw: .5, t: 3.4 }, 'Звезда горит', 'Её видно даже с Пепельного острова'); } },
  // Хрустальный грот
  { id: 'helmet', n: 'Мастер Гвин', t: 'Дядина каска', h: 'Поищи каску в закутке за грибным садом, в Хрустальном гроте', k: 1, v: () => +F('helmet'), zone: 'cave', ic: 'helmet', open: () => zones.cave && (F('cave') || F('necro')), give: { coin: 15, crystal: 4 },
    ask: ['Мой дядя ушёл в старую шахту за кристаллами. Двадцать лет назад. Начинаю беспокоиться.', 'Найдёшь его каску, принеси. Жёлтая, с лампой, ни с чем не спутать.'], wait: ['Дядя любил закуток за грибным садом. Говорил, там тихо и никто не просит в долг.'], thanks: ['Она самая! Погоди, внутри записка: «Ушёл к морю. Каска жмёт».', 'Вот старый жук. Держи, это из его заначки.'], after: 'Дядина каска висит над горном. Мне она тоже жмёт.' },
  { id: 'spore', n: 'Травница Яра', t: 'Прыгучая приправа', h: 'Спорыши прыгают в грибном саду под горой. Уйми шестерых', k: 6, kill: ['spore'], zone: 'cave', ic: 'shroom', open: () => zones.cave && F('cave'), give: { mpotion: 3, coin: 12 },
    ask: ['В гроте завелись спорыши. Прыгают, пылят, а в супе чудо как хороши.', 'Уйми шестерых. Шляпки я сама потом соберу.'], wait: ['Когда раздуются, отойди. Чихать будешь до весны.'], thanks: ['Я чихала всё утро. Отличный урожай!', 'Вот зелья. Пахнут грибами, но действуют.'], after: 'Хочешь супу? Он почти не прыгает.' },
];
const by = Object.fromEntries(SIDE.map(q => [q.id, q])), key = q => Object.keys(q.cost)[0];
const prog = q => q.v ? q.v() : q.cost ? q.k > 1 ? num(key(q)) : +have(q.cost) : raw(q.id).n || 0;
export const side = id => ({ ...raw(id), n: prog(by[id]) });
// lock: рано; new: можно взять; on: делаем; ready: пора сдавать; done
export const sideState = q => { const s = raw(q.id); return s.done ? 'done' : s.on ? prog(q) >= q.k ? 'ready' : 'on' : S.flags.camp && (!q.open || q.open()) ? 'new' : 'lock'; };
export const follow = id => { if (id) S.flags.follow = id; else delete S.flags.follow; };
export const mark = n => { let m = ''; if (!S.flags.camp) return n === 'Капитан Бран' ? 'new' : ''; for (const q of SIDE) if (q.n === n) { const s = sideState(q); if (s === 'ready') return s; if (s === 'new') m = s; } return m; }; // значок над головой

// ---------- ход
const near = L => { const p = G.player; let b = null, bd = 1e9; for (const [x, z] of L) { const d = dist2(x, z, p.x, p.z); if (d < bd) { bd = d; b = [x, z]; } } return b; };
const way = z => Z.id === z ? null : z === 'ash' && Z.id === 'isle' ? Z.places?.boat : z === 'isle' ? Z.places?.exit || Z.places?.boat || null : Z.id === 'isle' ? Z.places?.[z] || null : Z.places?.exit || null; // из какой двери туда попасть
export function sideGoal(q) {
  const s = sideState(q), f = folk[q.n]; if (s === 'ready' || s === 'new') return way('isle') || (Z.id === 'isle' && f ? [f.x, f.z] : null); const z = q.zone || 'isle', w = way(z); if (w || Z.id !== z) return w; const a = q.at?.(); if (a) return a;
  return q.kill ? near(mobs.filter(m => q.kill.includes(m.k) && m.hp > 0).map(m => [m.x, m.z])) : null;
}
// Что показать на карте: у кого есть дело и где искать
export function sideSpots() { const L = []; if (Z.id === 'isle') for (const n in folk) { const s = mark(n); if (s) L.push({ x: folk[n].x, z: folk[n].z, s }); } for (const q of SIDE) if (q.spots && Z.id === (q.zone || 'isle') && sideState(q) === 'on') for (const [x, z] of q.spots()) L.push({ x, z, s: 'spot' }); return L; }
const step = (q, n = 1) => { const s = S.side[q.id]; if (!s?.on || s.done) return; const o = prog(q); s.n = (s.n || 0) + n; if (o < q.k && prog(q) < q.k && S.flags.follow !== q.id) G.ui.toast(`${q.t}: ${prog(q)} из ${q.k}`); };
export function onKill(m) { if (m.tallied) return; m.tallied = true; for (const q of SIDE) if (q.kill?.includes(m.k)) step(q); }
export function onGain(item, n) { for (const q of SIDE) if (q.count === item) step(q, n); }
const take = q => { S.side[q.id] = { on: 1, n: 0 }; follow(q.id); sfx.quest(); G.ui.done('Новое поручение', q.t, q.ic); G.save(); };
function finish(q) { if (q.cost) { if (!have(q.cost)) return; pay(q.cost); } S.side[q.id] = { ...raw(q.id), on: 0, done: 1 }; if (S.flags.follow === q.id) follow(null); for (const k in q.give) { S.inv[k] = (S.inv[k] || 0) + q.give[k]; G.ui.gain(k, q.give[k]); } sfx.coin(); sfx.quest(); G.ui.done('Поручение выполнено', q.t, q.ic); const f = folk[q.n]; if (f) spark(f.x, heightAt(f.x, f.z) + 1.6, f.z, '#ffe08a', { n: 30, v: 1.6, up: 2.6, s: .3, l: 1 }); q.got?.(); G.addXp(30 + 10 * Math.min(4, helped())); G.save(); }

// Разговор с жителем: сдать дело, взять новое, спросить про текущее, поболтать. more: свои кнопки (торговля), say: о чём болтает, done: после разговора
let last = ''; export function talk(n, { say, more = [], done } = {}) {
  const L = SIDE.filter(q => q.n === n), at = s => L.find(q => sideState(q) === s), r = at('ready'), a = at('new'), on = L.filter(q => sideState(q) === 'on'), D = G.ui.dialog;
  if (r) return D(n, r.thanks, [{ t: r.cost ? 'Отдать' : 'Забрать награду', go: true, f: () => finish(r) }, ...more], done, { bye: 'Потом', extra: (r.cost ? cost(r.cost) : '') + rewards(r.give) });
  if (a) return D(n, a.ask, [{ t: 'Берусь', go: true, f: () => take(a) }, ...more], done, { bye: 'Не сейчас', extra: rewards(a.give) });
  if (on.length && last !== n) { last = n; const q = on.find(q => q.id === S.flags.follow) || on.find(q => q.acts) || on[0]; return D(n, q.id === 'guard' && dark() ? ['Они уже близко. Слышишь? Готов?'] : q.wait, [...(q.acts?.() || []), ...more], done, { extra: q.cost ? cost(q.cost) : '' }); }
  last = ''; const old = L.filter(q => raw(q.id).done && q.after).map(q => [q.after]), T = [say, ...old], i = S.flags['say_' + n] = ((S.flags['say_' + n] ?? -1) + 1) % T.length; D(n, T[i], [...on.flatMap(q => q.acts?.() || []), ...more], done);
}

// ---------- доска: заказ на день и объявления
const WANT = [['wood', 12, 6], ['stone', 12, 6], ['fiber', 10, 5], ['berry', 8, 5], ['meat', 4, 6], ['hide', 3, 7], ['fish', 3, 8], ['ore', 6, 6], ['bone', 5, 6], ['essence', 3, 9], ['crystal', 3, 12]];
const NOTES = ['Пропал кот. Особые приметы: хвост, наглость.', 'Меняю шторм на штиль. Доплачу.', 'Кто взял лестницу, верните. Сижу на крыше.', 'Уроки плавания. Первые три бесплатно, четвёртый не понадобится.', 'Продам лодку. Дно почти целое.', 'Ищу попутчика до рассвета.', 'Тенелапов просят не кормить. Они и так находят, что поесть.', 'Куплю тишину. Орм, стражник.', 'Нашёл ложку. Она не моя. Но моя.'];
export function board() {
  const L = WANT.slice(0, F('necro') ? 11 : F('crypt') ? 9 : 7), [k, n, c] = L[S.day * 5 % L.length], did = S.flags.order === S.day, note = NOTES[S.day * 4 % NOTES.length], ok = have({ [k]: n });
  G.ui.dialog('Доска объявлений', [`«${note}»`, did ? 'Сегодняшний заказ выполнен. Новый повесят завтра.' : `Заказ на сегодня: ${ITEMS[k].toLowerCase()}, ${n} штук. Платят ${c} монет.`], [...(did ? [] : [{ t: ok ? 'Сдать заказ' : `Есть ${num(k)} из ${n}`, icon: k, go: ok, f: () => { if (!have({ [k]: n })) return G.ui.toast('Пока не хватает'); pay({ [k]: n }); S.inv.coin = (S.inv.coin || 0) + c; G.ui.gain('coin', c); S.flags.order = S.day; sfx.coin(); G.addXp(12); G.save(); } }]), { t: 'Поручения', icon: 't_log', f: () => G.ui.open('log') }], null, { bye: 'Уйти' });
}

// ---------- бутылки с письмами
const LETTER = ['День первый. Меня взяли смотрителем маяка. Сказали, работа тихая и соседи спокойные. Соседи и правда спокойные: ближайшие лежат на кладбище.', 'Соседи встали. Один постучал и попросил погасить свет: мешает спать. Я сказал, что в его годы пора спать и при свете. Он обиделся и пожаловался королю.', 'Собрал каменного Стража, чтобы берёг лампу. Слушается отлично, но своих от чужих не отличает. Обедаю теперь на пляже.', 'За морем проснулся дракон. Три дня летел пепел, и лампа погасла. Утром нашёл под дверью записку: «Спасибо за темноту. Король».', 'Ухожу за помощью на лодке. Если ты это читаешь, лодка была так себе. Зажги маяк. И покорми лису, она тут главная.'];
function coast() { if (shore) return shore; const z = isle(), T = z.terrain; shore = []; for (const a of [.62, 1.98, 2.75, -2.35, -.85]) for (let r = 138; r > 40; r -= .5) { const x = Math.cos(a) * r, q = Math.sin(a) * r, h = T.heightAt(x, q); if (h > .55) { shore.push([x, q]); break; } } return shore; }
const bottles = () => coast().filter((_, i) => !raw('letters').got?.includes(i)), dead = () => CANDLE.filter((_, i) => !raw('candle').got?.includes(i));
const mark1 = (id, i) => { const s = S.side[id]; s.got = [...(s.got || []), i]; step(by[id]); return s.got.length; };
export function sideInteract(p) {
  if (watch) return; if (sideState(by.letters) === 'on') { const i = coast().findIndex(([x, z], i) => !raw('letters').got?.includes(i) && dist2(x, z, p.x, p.z) < 2.2); if (i >= 0) return { t: 'Открыть бутылку', f: () => { const [x, z] = coast()[i]; p.rot = Math.atan2(x - p.x, z - p.z); p.rig.shot('PickUp', { speed: 1.4 }); const n = mark1('letters', i); sfx.page(); burst(x, heightAt(x, z) + .3, z, '#b8f0d0', 10, 2.6, .07); G.ui.dialog(`Письмо ${n} из 5`, [LETTER[n - 1]], [], null, { bye: n < 5 ? 'Спрятать' : 'Отнести капитану' }); } }; }
  if (['on', 'ready', 'done'].includes(sideState(by.candle)) && raw('candle').on) { const i = CANDLE.findIndex(([x, z], i) => !raw('candle').got?.includes(i) && dist2(x, z, p.x, p.z) < 1.9); if (i >= 0) return { t: 'Зажечь свечу', f: () => { const [x, z] = CANDLE[i]; p.rot = Math.atan2(x - p.x, z - p.z); p.rig.shot('Interact', { upper: true, speed: 1.4 }); mark1('candle', i); sfx.fire(); flash(x, heightAt(x, z) + .9, z, '#ffc070', 26, 7, .7); spark(x, heightAt(x, z) + .8, z, '#ffd890', { n: 24, v: .8, up: 1.8, s: .22, l: 1 }); candles = null; } }; }
}

// ---------- что видно в мире: бутылки у воды и свечи на кладбище
let glass = [], candles = null, candleN = '', bt = 0;
function scene(dt, time) {
  const g = isle().group, p = G.player, on = raw('letters').on && !raw('letters').done; if (on && !glass.length) { const ge = merge(G3.bottle()), m = mat({ rim: 1.4 }); glass = coast().map(([x, z]) => { const o = new THREE.Mesh(ge, m); o.castShadow = true; o.scale.setScalar(.62); o.position.set(x, 0, z); o.rotation.y = x; g.add(o); return o; }); }
  if (glass.length) { const got = raw('letters').got || []; glass.forEach((o, i) => { const v = o.visible = on && !got.includes(i); if (v && dist2(o.position.x, o.position.z, p.x, p.z) < 60) { o.position.y = heightAt(o.position.x, o.position.z) + .2 + Math.sin(time * 1.7 + i) * .04; o.rotation.z = Math.sin(time * 1.3 + i) * .16; if (Math.random() < dt * 2.2) spark(o.position.x, o.position.y + .3, o.position.z, '#d8fff0', { v: .2, up: .8, s: .3, l: .7 }); } }); }
  const c = raw('candle'), k = c.on || c.done ? (c.got || []).join() + (c.done ? 'д' : '') : ''; if (k !== candleN || !candles && (c.on || c.done)) { candleN = k; candles?.forEach(o => { o.removeFromParent(); o.geometry.dispose(); }); candles = []; for (const l of isle().lamps.filter(l => l.candle)) isle().lamps.splice(isle().lamps.indexOf(l), 1); if (c.on || c.done) { const B = new Batch(60); CANDLE.forEach(([x, z], i) => { const lit = c.done || c.got?.includes(i), y = heightAt(x, z); B.add(lit ? 'candle-lit' : 'candle', x, y, z, i, 1.5); B.add('candle-melted', x + .34, y, z + .1, i * 2, 1.1); if (lit) isle().lamps.push({ x, y: y + 1.2, z, c: '#ffb560', p: 9, r: 6, fl: .14, candle: 1 }); }); candles = B.build(g, propMat()); } }
  if (candles?.length && dist2(p.x, p.z, YARD.x, YARD.z) < 34) for (let i = 0; i < 5; i++) { const lit = c.done || c.got?.includes(i), [x, z] = CANDLE[i]; if (lit ? Math.random() < dt * 9 : Math.random() < dt * 1.4) spark(x, heightAt(x, z) + (lit ? 1.12 : .8), z, lit ? '#ffb040' : '#bfe0ff', { v: .08, up: lit ? .5 : .7, s: lit ? .34 : .16, l: lit ? .45 : .9, spread: .03 }); }
}

// ---------- ночной дозор: три волны идут на лагерь
export let watch = null; const dark = () => env.night > .55, WAVE = [['shade', 'shade', 'shade'], ['minion', 'shade', 'minion', 'shade'], ['shade', 'minion', 'shade', 'minion', 'shade!']];
function startWatch() { if (watch) return; watch = { w: -1, L: [], t: 2.5, all: WAVE.flat().length, dead: 0 }; S.tod = Math.min(S.tod, .9); sfx.night(); G.ui.title('Ночной дозор', 'Не уходи далеко от лагеря'); }
const wave = () => { const C = isle().places.camp, H = isle().terrain; for (const k of WAVE[watch.w]) for (let i = 0; i < 30; i++) { const a = rand(-3.6, .5), r = rand(19, 25), x = C[0] + Math.cos(a) * r, z = C[1] + Math.sin(a) * r, h = H.heightAt(x, z); if (h < 1.1 || h > 9) continue; const e = k.endsWith('!'), m = spawnMob(e ? k.slice(0, -1) : k, x, z, { stay: true, home: C, elite: e, rise: k === 'minion' }); if (!m) break; m.aggro = 99; watch.L.push(m); spark(x, h + 1, z, '#8a5cff', { n: 16, v: 2, s: .5 }); break; } sfx.howl(); quake(.25); };
export function stopWatch(ok) {
  const W = watch; if (!W) return; watch = null; G.ui.ev = null; for (const m of W.L) if (m.hp > 0 && mobs.includes(m)) { spark(m.x, m.y + .8, m.z, '#ffb35e', { n: 14, v: 1.5, up: 2.5, s: .4, l: 1 }); removeMob(m); } if (!ok) { G.ui.toast('Дозор сорвался. Орм ждёт тебя у ворот'); return; }
  sfx.level(); buzz(80); G.ui.title('Лагерь выстоял', 'Орм уже хвастается'); const s = S.side.guard; if (s) s.n = 1;
}
function tickWatch(dt) {
  const W = watch, p = G.player, C = isle().places.camp; if (p.dead || dist2(p.x, p.z, C[0], C[1]) > 48) return stopWatch(false); S.tod = Math.min(S.tod, .955); const live = W.L.filter(m => m.hp > 0 && mobs.includes(m)); W.dead = W.L.length - live.length; for (const m of live) m.aggro = Math.max(m.aggro, 9);
  if (!live.length && (W.t -= dt) < 0) { if (W.w === WAVE.length - 1) return stopWatch(true); W.w++; W.t = 3; wave(); if (W.w) G.ui.toast(['', 'Вторая волна идёт', 'Последняя, самая злая'][W.w]); }
  G.ui.ev = Object.assign(W.ev ??= { n: 'Ночной дозор' }, { v: clamp(1 - W.dead / W.all), s: W.w < 0 ? 'Они близко' : live.length ? `Волна ${W.w + 1} из 3, врагов: ${live.length}` : 'Передышка' });
}

// ---------- салют над морем
let fire = 0, rk = []; export const fireworks = t => { fire = Math.max(fire, t); }; const COL = ['#ff5a4a', '#ffcf4a', '#6affa0', '#6ac8ff', '#c98aff', '#ff8ad0'];
function tickFire(dt) {
  const C = isle().places.boat; if (fire > 0) { fire -= dt; if (Math.random() < dt * 2.6) { rk.push({ x: C[0] + rand(-13, 13), z: C[1] + rand(4, 14), y: .5, v: rand(15, 19), t: 0, T: rand(.85, 1.15), c: COL[Math.random() * COL.length | 0] }); sfx.shoot(); } }
  for (let i = rk.length - 1; i >= 0; i--) { const r = rk[i]; r.t += dt; r.y += r.v * dt; r.v -= 9 * dt; spark(r.x, r.y, r.z, '#ffe2a0', { v: .3, up: -1, s: .5, l: .5, spread: .05 }); if (r.t > r.T) { rk.splice(i, 1); for (const [n, up, v] of [[14, 5, 2.6], [22, 2.6, 5], [22, -.6, 5.4], [14, -3.4, 2.6]]) spark(r.x, r.y, r.z, r.c, { n, v, up, s: .95, l: 1.5, g: 2.2, spread: .3 }); flash(r.x, r.y, r.z, r.c, 160, 40, .6); sfx.boom(); buzz(15); vfx.wave(r.x, r.z, 5, r.c, .5); } }
}
// Каждый кадр на первом острове, пока идёт игра
export function updateSide(dt, time) { scene(dt, time); if (watch) tickWatch(dt); if (fire > 0 || rk.length) tickFire(dt); if ((bt -= dt) > 0) return; bt = .4; for (const q of SIDE) { const s = S.side[q.id]; if (s?.on && !s.told && !q.quiet && prog(q) >= q.k) { s.told = 1; G.ui.done('Можно сдавать', q.t, q.ic); sfx.quest(); } else if (s?.told && prog(q) < q.k) s.told = 0; } if (S.flags.feast && dark() && Math.random() < .004) fireworks(5); }
