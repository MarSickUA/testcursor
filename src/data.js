// Баланс, предметы, рецепты, задания и сохранение
export const ITEMS = {
  wood: 'Древесина', stone: 'Камень', fiber: 'Волокно', berry: 'Ягоды', meat: 'Сырое мясо', cooked: 'Жаркое',
  hide: 'Шкура', ore: 'Железная руда', ingot: 'Слиток', crystal: 'Кристалл', essence: 'Эссенция тьмы', bandage: 'Бинт',
  arrow: 'Стрелы', potion: 'Зелье лечения', mpotion: 'Зелье маны', coin: 'Монеты', bone: 'Кость', fang: 'Клык вожака',
  shroom: 'Светогриб', fish: 'Рыба', soup: 'Уха', obsidian: 'Обсидиан', ember: 'Пламенная руда', soul: 'Камень души', scale: 'Драконья чешуя',
};
export const FOOD = { berry: [10, 2], cooked: [45, 12], meat: [12, -6], shroom: [14, 4, 25], fish: [14, 2], soup: [70, 45, 30] }; // [сытость, здоровье, мана]
// Что съесть по кнопке еды: голодному сытное, иначе перекус
export const foodPick = () => (S.food < 45 ? ['soup', 'cooked', 'shroom', 'fish', 'berry', 'meat'] : ['cooked', 'shroom', 'berry', 'fish', 'soup', 'meat']).find(k => S.inv[k]);
// Модель предмета из assets/items.glb или weapons.glb. Чего здесь нет, рисует ITEM_MODEL в models.js
export const ITEM_LOOK = { wood: ['wood-log-stack', .75], stone: ['stone-chunks-large', .95], ore: ['copper-nuggets', 2], ingot: ['iron-bars', 1.1], hide: ['textiles-a', 1.3], cooked: ['plate-food-a', 1.2], coin: ['money-single', 1.9], arrow: ['arrow-bow-bundle', 1], potion: ['potion-medium-red', 1.7], mpotion: ['potion-medium-blue', 1.7], bone: ['bone-A', 1.5] };

// Снаряжение: максимальный уровень в каждом слоте надевается сам. m: модель в руке, d: урон, r: сколько урона гасит
export const GEAR = {
  axe: [{ n: 'Голые руки' }, { n: 'Каменный топор', m: 'axe-1handed' }, { n: 'Железный топор', m: 'axe-b' }],
  pick: [{ n: 'Голые руки' }, { n: 'Каменная кирка', m: 'pickaxe' }, { n: 'Железная кирка', m: 'pickaxe-gold' }],
  sword: [{ n: 'Кулаки', d: 7 }, { n: 'Каменный клинок', d: 15, m: 'sword-1handed' }, { n: 'Железный меч', d: 27, m: 'sword-b' }, { n: 'Клинок маяка', d: 44, m: 'sword-g', el: 'ice' }, { n: 'Пламенный клинок', d: 68, m: 'sword-f', el: 'fire' }],
  bow: [{ n: 'Нет лука' }, { n: 'Простой лук', d: 17, m: 'bow-with-string' }, { n: 'Охотничий лук', d: 30, m: 'bow-a-with-string' }, { n: 'Костяной лук', d: 48, m: 'bow-c-with-string' }],
  staff: [{ n: 'Нет посоха' }, { n: 'Посох ученика', d: 16, m: 'staff-a' }, { n: 'Посох чародея', d: 30, m: 'staff-b' }, { n: 'Посох солнца', d: 46, m: 'staff-d' }],
  shield: [{ n: 'Нет щита', r: 0 }, { n: 'Деревянный щит', r: .1, m: 'shield-round' }, { n: 'Железный щит', r: .18, m: 'shield-b' }],
  armor: [{ n: 'Дорожная одежда', r: 0 }, { n: 'Кожаный доспех', r: .25 }, { n: 'Железный доспех', r: .45 }, { n: 'Обсидиановый доспех', r: .58 }],
};
export const WEAPONS = ['sword', 'bow', 'staff']; // порядок смены оружия
// Герои отличаются внешностью и одним преимуществом. b: прибавки, start: что есть в начале
export const HEROES = {
  ranger: { n: 'Рейнджер', d: 'Луки бьют на 20% сильнее', b: { bow: .2 }, start: { bow: 1, arrow: 30 } },
  knight: { n: 'Рыцарь', d: '+30 к здоровью, щит с начала', b: { hp: 30 }, start: { shield: 1 } },
  mage: { n: 'Чародейка', d: '+40 маны, посох с начала', b: { mana: 40 }, start: { staff: 1 } },
  barbarian: { n: 'Варвар', d: 'Удары мечом на 20% сильнее', b: { sword: .2 }, start: { axe: 1 } },
  rogue: { n: 'Плут', d: 'Быстрее на 8%, чаще критический удар', b: { speed: .08, crit: .12 }, start: { bandage: 3 } },
  druid: { n: 'Друид', d: 'Лечится вдвое быстрее', b: { regen: 1 }, start: { berry: 12, potion: 2 } },
  engineer: { n: 'Инженер', d: 'Больше ресурсов с каждой добычи', b: { luck: 1 }, start: { pick: 1 } },
};
// Стихии посоха: обычный снаряд и сильное заклинание. own: открыта с самого начала. Логика в combat.js
export const SPELLS = {
  fire: { n: 'Огонь', d: 'Взрыв и поджог', c: '#ff7a2a', mana: 7, own: true, big: 'Метеор', bigMana: 34, cd: 9 },
  ice: { n: 'Лёд', d: 'Замедляет, трижды попал: заморозил', c: '#7fdcff', mana: 5, big: 'Ледяная звезда', bigMana: 30, cd: 8 },
  storm: { n: 'Буря', d: 'Молния прыгает по врагам', c: '#ffe45a', mana: 7, big: 'Гнев бури', bigMana: 38, cd: 10 },
  light: { n: 'Свет', d: 'Бьёт нежить вдвое, лечит тебя', c: '#fff0b0', mana: 6, big: 'Круг исцеления', bigMana: 40, cd: 16 },
};
export const SKILLS = { sword: { n: 'Вихрь', st: 32, cd: 6 }, bow: { n: 'Град стрел', arrows: 3, cd: 8 }, staff: {} }; // сильный приём каждого оружия
// near: какая постройка нужна рядом; out: сколько штук выходит
export const RECIPES = [
  { gear: 'axe', lvl: 1, cost: { wood: 4, stone: 3, fiber: 2 }, d: 'Рубит деревья вдвое быстрее' },
  { gear: 'pick', lvl: 1, cost: { wood: 4, stone: 4, fiber: 2 }, d: 'Открывает железную руду' },
  { gear: 'sword', lvl: 1, cost: { wood: 3, stone: 5, fiber: 2 }, d: 'Урон 15' },
  { gear: 'bow', lvl: 1, cost: { wood: 6, fiber: 5 }, d: 'Урон 17, бьёт издалека' },
  { item: 'arrow', out: 10, cost: { wood: 2, stone: 1, fiber: 1 }, d: '10 стрел' },
  { gear: 'shield', lvl: 1, cost: { wood: 8, hide: 2 }, d: 'Гасит 10% урона' },
  { gear: 'staff', lvl: 1, cost: { wood: 6, essence: 3 }, d: 'Огненная магия' },
  { gear: 'armor', lvl: 1, cost: { hide: 5, fiber: 6 }, d: 'Урон по тебе меньше на 25%' },
  { item: 'bandage', cost: { fiber: 4, berry: 2 }, d: 'Лечит 45 здоровья' },
  { item: 'cooked', cost: { meat: 1 }, near: 'fire', d: 'Сытость +45, здоровье +12' },
  { item: 'cooked', cost: { fish: 1 }, near: 'fire', d: 'Рыба на углях. Рыбачат с причала' },
  { item: 'soup', cost: { fish: 2, shroom: 1 }, near: 'fire', d: 'Сытость +70, здоровье +45, мана +30' },
  { item: 'potion', cost: { berry: 5, essence: 1 }, near: 'fire', d: 'Лечит 90 здоровья' },
  { item: 'mpotion', cost: { fiber: 4, essence: 1 }, near: 'fire', d: 'Возвращает 70 маны' },
  { item: 'ingot', cost: { ore: 2, wood: 1 }, near: 'furnace', d: 'Основа железных вещей' },
  { gear: 'axe', lvl: 2, cost: { ingot: 4, wood: 5 }, near: 'bench', d: 'Валит дерево в два удара' },
  { gear: 'pick', lvl: 2, cost: { ingot: 5, wood: 5 }, near: 'bench', d: 'Открывает кристаллы и обсидиан' },
  { gear: 'sword', lvl: 2, cost: { ingot: 6, wood: 3, hide: 2 }, near: 'bench', d: 'Урон 27' },
  { gear: 'bow', lvl: 2, cost: { ingot: 3, wood: 8, hide: 3 }, near: 'bench', d: 'Урон 30' },
  { gear: 'staff', lvl: 2, cost: { crystal: 6, ingot: 3, essence: 5 }, near: 'bench', d: 'Урон 30' },
  { gear: 'shield', lvl: 2, cost: { ingot: 6, wood: 4 }, near: 'bench', d: 'Гасит 18% урона' },
  { gear: 'armor', lvl: 2, cost: { ingot: 8, hide: 4 }, near: 'bench', d: 'Урон по тебе меньше на 45%' },
  { gear: 'sword', lvl: 3, cost: { crystal: 8, ingot: 4, essence: 5 }, near: 'bench', d: 'Урон 44, замедляет врагов' },
  { gear: 'bow', lvl: 3, cost: { bone: 12, ingot: 5, essence: 4 }, near: 'bench', d: 'Урон 48, пробивает насквозь' },
  { gear: 'staff', lvl: 3, cost: { ember: 8, crystal: 8, soul: 1 }, near: 'bench', d: 'Урон 50' },
  { gear: 'armor', lvl: 3, cost: { obsidian: 14, ingot: 8, hide: 6 }, near: 'bench', d: 'Урон по тебе меньше на 58%' },
  { gear: 'sword', lvl: 4, cost: { ember: 12, obsidian: 8, ingot: 6 }, near: 'bench', d: 'Урон 68, поджигает' },
];
// box: полуразмеры коллизии вдоль/поперёк, r: круг
export const BUILD = {
  fire: { n: 'Костёр', cost: { wood: 6, stone: 5 }, hp: 80, r: .6, d: 'Свет, жаркое, лечение рядом' },
  bench: { n: 'Верстак', cost: { wood: 12, stone: 6 }, hp: 120, box: [.9, .45], d: 'Нужен для железных вещей' },
  furnace: { n: 'Печь', cost: { stone: 20, wood: 6 }, hp: 200, r: .85, d: 'Плавит руду в слитки' },
  bed: { n: 'Шалаш', cost: { wood: 14, fiber: 8, hide: 3 }, hp: 150, box: [.9, 1.2], d: 'Сон до утра и точка возрождения' },
  wall: { n: 'Частокол', cost: { wood: 5 }, hp: 160, box: [1, .25], d: 'Держит врагов снаружи' },
  gate: { n: 'Ворота', cost: { wood: 7 }, hp: 160, box: [1, .22], d: 'Пропускают только тебя' },
  swall: { n: 'Каменная стена', cost: { stone: 8 }, hp: 420, box: [1, .32], d: 'Втрое крепче частокола' },
  spikes: { n: 'Шипы', cost: { wood: 6, fiber: 2 }, hp: 90, r: 0, d: 'Ранят всех, кто наступит' },
  torch: { n: 'Факел', cost: { wood: 2, fiber: 1 }, hp: 40, r: .15, d: 'Освещает базу ночью' },
};
export const STAGES = [
  { n: 'Укрепить башню', cost: { wood: 30, stone: 30 } },
  { n: 'Собрать механизм', cost: { ingot: 12, fiber: 15 } },
  { n: 'Зажечь кристальную линзу', cost: { crystal: 15, essence: 8 } },
];
export const PERKS = {
  hp: ['Живучесть', '+20 к здоровью'], dmg: ['Сила', '+15% урона'], speed: ['Лёгкий шаг', '+7% к скорости'],
  luck: ['Собиратель', '+25% добычи'], leech: ['Жажда боя', 'Удары лечат на 5% урона'], hunger: ['Аскет', 'Голод на 20% медленнее'],
  crit: ['Меткость', '+10% шанс двойного урона'], roll: ['Уклонист', 'Кувырок тратит на 25% меньше сил'],
  mana: ['Источник', '+25 маны, быстрее восстановление'], cd: ['Хладнокровие', 'Сильные приёмы на 15% чаще'],
};
export const fresh = () => ({
  v: 1, wv: 2, hero: 'ranger', inv: { wood: 0, stone: 0, fiber: 0, berry: 3 }, gear: { axe: 0, pick: 0, sword: 0, armor: 0, bow: 0, staff: 0, shield: 0 }, perks: {}, weapon: 'sword', spell: 'fire', spells: { fire: 1 },
  hp: 100, food: 90, st: 100, mp: 60, lvl: 1, xp: 0, day: 1, tod: .08, zone: 'isle', pos: null, home: null, stage: 0, boss: false, won: false,
  gone: {}, goneZ: {}, builds: [], chests: {}, quest: 0, side: {}, flags: {}, stats: { wood: 0, kills: 0, nights: 0, built: {}, k: {} }, seenLight: false,
}); // wv: версия мира (меняется, если переставлены деревья); chests: ключи '0'..'7' у первого острова, дальше 'crypt:имя'; flags: события сюжета; side: побочные задания; stats.k: убито по видам
export let S = fresh();
const KEY = 'lighthouse-save-v1';
export const setState = s => { S = s; };
export function load() {
  let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* хранилище недоступно */ }
  return adopt(d);
}
export function adopt(d) {
  if (!d || d.v !== 1) return false; const f = fresh(); S = { ...f, ...d, gear: { ...f.gear, ...d.gear }, stats: { ...f.stats, ...d.stats } };
  if (d.wv !== f.wv) { S.wv = f.wv; S.gone = {}; S.quest = 0; } return true; // старое сохранение: остров вырос заново, задания пролистаются сами
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch { return false; } }
export function wipe() { try { localStorage.removeItem(KEY); } catch { /* нет хранилища */ } S = fresh(); }
const num = (k) => S.inv[k] || 0;
export const have = cost => Object.entries(cost).every(([k, n]) => num(k) >= n);
export const pay = cost => { for (const k in cost) S.inv[k] -= cost[k]; };
export const perk = k => S.perks[k] || 0;
export const bonus = k => HEROES[S.hero]?.b[k] || 0;
// Трофеи с боссов работают всегда. f: какой флаг их даёт
export const TROPHIES = [
  { f: 'alpha', n: 'Клык вожака', d: '+10% урона' }, { f: 'queen', n: 'Сердце грота', d: '+20 к здоровью' }, { f: 'necro', n: 'Корона Короля костей', d: '+30 к мане' },
  { f: 'won', n: 'Искра маяка', d: 'Силы возвращаются на 30% быстрее' }, { f: 'dragon', n: 'Чешуя дракона', d: 'Урон по тебе меньше на 10%' },
];
export const trophy = f => f === 'won' ? S.won : !!S.flags[f];
// Благословение круга камней действует до следующего рассвета
export const BLESS = { dmg: { n: 'Сила', d: '+20% урона', c: '#ff9a5a' }, speed: { n: 'Ветер', d: 'бег быстрее на 15%', c: '#9df0c0' }, heal: { n: 'Жизнь', d: 'раны затягиваются сами', c: '#ff9ac0' } };
export const bless = k => S.bless?.day === S.day && S.bless.k === k;
export const maxHp = () => 100 + perk('hp') * 20 + bonus('hp') + (trophy('queen') ? 20 : 0);
export const maxMp = () => 60 + perk('mana') * 25 + bonus('mana') + S.gear.staff * 15 + (trophy('necro') ? 30 : 0);
export const give = (k, n = 1) => { S.inv[k] = (S.inv[k] || 0) + n; };
export const xpNeed = () => 40 + S.lvl * 30;

// Цепочка заданий ведёт от первого дерева до дракона. at: куда ведёт метка [локация, x, z] или функция
const F = k => +!!S.flags[k];
export const QUESTS = [
  { t: 'Собери древесину', n: 5, v: () => S.stats.wood, h: 'Подойди к дереву и держи кнопку удара' },
  { t: 'Сделай каменный топор', n: 1, v: () => S.gear.axe, h: 'Камень и волокно есть на лугу. Крафт открывается кнопкой рюкзака' },
  { t: 'Сделай каменный клинок', n: 1, v: () => S.gear.sword, h: 'Ночью он спасёт жизнь' },
  { t: 'Поговори с выжившими', n: 1, v: () => F('camp'), h: 'Лагерь стоит у пляжа, над ним вьётся дым', at: 'camp' },
  { t: 'Поставь костёр', n: 1, v: () => S.stats.built.fire || 0, h: 'Рюкзак, вкладка «Стройка»' },
  { t: 'Сделай лук', n: 1, v: () => S.gear.bow, h: '6 древесины и 5 волокна. Стрелы тоже в крафте' },
  { t: 'Переживи ночь', n: 1, v: () => S.stats.nights, h: 'Держись у огня и уклоняйся кувырком' },
  { t: 'Сделай каменную кирку', n: 1, v: () => S.gear.pick, h: 'Без неё не добыть железо' },
  { t: 'Поднимись к маяку', n: 1, v: () => +S.seenLight, h: 'Тропа ведёт от пляжа прямо к нему', at: 'light' },
  { t: 'Построй печь', n: 1, v: () => S.stats.built.furnace || 0, h: 'Рыжая руда лежит у подножия горы' },
  { t: 'Укрепи башню маяка', n: 1, v: () => S.stage, h: '30 древесины и 30 камня', at: 'light' },
  { t: 'Спустись в склеп', n: 1, v: () => F('crypt'), h: 'Вход у старых руин. Возьми бинты и щит', at: 'crypt' },
  { t: 'Победи Короля костей', n: 1, v: () => F('necro'), h: 'Он ждёт в самом низу склепа', at: 'crypt' },
  { t: 'Построй верстак и сделай железную кирку', n: 2, v: () => S.gear.pick, h: 'Печь плавит руду в слитки' },
  { t: 'Спустись в хрустальный грот', n: 1, v: () => F('cave'), h: 'Старая шахта у подножия горы. Кристаллы и алтарь льда там', at: 'cave' },
  { t: 'Победи Матку жиж', n: 1, v: () => F('queen'), h: 'Она в глубине грота. Не стой в слизи', at: 'cave' },
  { t: 'Собери механизм маяка', n: 2, v: () => S.stage, h: '12 слитков и 15 волокна', at: 'light' },
  { t: 'Зажги линзу', n: 3, v: () => S.stage, h: 'Кристаллы растут в лиловой роще, эссенция падает с нежити', at: 'light' },
  { t: 'Победи Стража', n: 1, v: () => +S.won, h: 'Он встаёт у маяка. Уходи из красных кругов', at: 'light' },
  { t: 'Почини лодку', n: 1, v: () => F('boat'), h: 'Она привязана к причалу у лагеря', at: 'boat' },
  { t: 'Доплыви до Пепельного острова', n: 1, v: () => F('ash'), h: 'Возьми еду, стрелы и зелья', at: 'boat' },
  { t: 'Скуй пламенный клинок', n: 4, v: () => S.gear.sword, h: 'Пламенная руда и обсидиан есть только на пепле' },
  { t: 'Победи дракона', n: 1, v: () => F('dragon'), h: 'Он спит в жерле вулкана', at: 'dragon' },
];
