// Баланс, предметы, рецепты, задания и сохранение
export const ITEMS = {
  wood: 'Древесина', stone: 'Камень', fiber: 'Волокно', berry: 'Ягоды', meat: 'Сырое мясо', cooked: 'Жаркое',
  hide: 'Шкура', ore: 'Железная руда', ingot: 'Слиток', crystal: 'Кристалл', essence: 'Эссенция тьмы', bandage: 'Бинт',
};
export const FOOD = { berry: [10, 2], cooked: [45, 12], meat: [12, -6] }; // [сытость, здоровье]

// Снаряжение: максимальный уровень в каждом слоте надевается сам
export const GEAR = {
  axe: [{ n: 'Голые руки' }, { n: 'Каменный топор' }, { n: 'Железный топор' }],
  pick: [{ n: 'Голые руки' }, { n: 'Каменная кирка' }, { n: 'Железная кирка' }],
  sword: [{ n: 'Кулаки', d: 7 }, { n: 'Каменный клинок', d: 15 }, { n: 'Железный меч', d: 27 }, { n: 'Клинок маяка', d: 44 }],
  armor: [{ n: 'Лохмотья', r: 0 }, { n: 'Кожаный доспех', r: .25 }, { n: 'Железный доспех', r: .45 }],
};
// near: какая постройка нужна рядом
export const RECIPES = [
  { gear: 'axe', lvl: 1, cost: { wood: 4, stone: 3, fiber: 2 }, d: 'Рубит деревья вдвое быстрее' },
  { gear: 'pick', lvl: 1, cost: { wood: 4, stone: 4, fiber: 2 }, d: 'Открывает железную руду' },
  { gear: 'sword', lvl: 1, cost: { wood: 3, stone: 5, fiber: 2 }, d: 'Урон 15' },
  { gear: 'armor', lvl: 1, cost: { hide: 5, fiber: 6 }, d: 'Урон по тебе меньше на 25%' },
  { item: 'bandage', cost: { fiber: 4, berry: 2 }, d: 'Лечит 45 здоровья' },
  { item: 'cooked', cost: { meat: 1 }, near: 'fire', d: 'Сытость +45, здоровье +12' },
  { item: 'ingot', cost: { ore: 2, wood: 1 }, near: 'furnace', d: 'Основа железных вещей' },
  { gear: 'axe', lvl: 2, cost: { ingot: 4, wood: 5 }, near: 'bench', d: 'Валит дерево в два удара' },
  { gear: 'pick', lvl: 2, cost: { ingot: 5, wood: 5 }, near: 'bench', d: 'Открывает кристаллы' },
  { gear: 'sword', lvl: 2, cost: { ingot: 6, wood: 3, hide: 2 }, near: 'bench', d: 'Урон 27' },
  { gear: 'armor', lvl: 2, cost: { ingot: 8, hide: 4 }, near: 'bench', d: 'Урон по тебе меньше на 45%' },
  { gear: 'sword', lvl: 3, cost: { crystal: 8, ingot: 4, essence: 5 }, near: 'bench', d: 'Урон 44, светится' },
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
};
export const fresh = () => ({
  v: 1, inv: { wood: 0, stone: 0, fiber: 0, berry: 3 }, gear: { axe: 0, pick: 0, sword: 0, armor: 0 }, perks: {},
  hp: 100, food: 90, st: 100, lvl: 1, xp: 0, day: 1, tod: .08, pos: null, home: null, stage: 0, boss: false, won: false,
  gone: {}, builds: [], chests: {}, quest: 0, stats: { wood: 0, kills: 0, nights: 0, built: {} }, seenLight: false,
});
export let S = fresh();
const KEY = 'lighthouse-save-v1';
export const setState = s => { S = s; };
export function load() {
  let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* хранилище недоступно */ }
  return adopt(d);
}
export function adopt(d) { if (!d || d.v !== 1) return false; S = { ...fresh(), ...d, stats: { ...fresh().stats, ...d.stats } }; return true; }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch { return false; } }
export function wipe() { try { localStorage.removeItem(KEY); } catch { /* нет хранилища */ } S = fresh(); }
const num = (k) => S.inv[k] || 0;
export const have = cost => Object.entries(cost).every(([k, n]) => num(k) >= n);
export const pay = cost => { for (const k in cost) S.inv[k] -= cost[k]; };
export const perk = k => S.perks[k] || 0;
export const maxHp = () => 100 + perk('hp') * 20;
export const xpNeed = () => 40 + S.lvl * 30;

// Цепочка заданий ведёт от первого дерева до финального босса
export const QUESTS = [
  { t: 'Собери древесину', n: 5, v: () => S.stats.wood, h: 'Подойди к дереву и держи кнопку удара' },
  { t: 'Сделай каменный топор', n: 1, v: () => S.gear.axe, h: 'Камень и волокно есть на лугу. Крафт открывается кнопкой рюкзака' },
  { t: 'Сделай каменный клинок', n: 1, v: () => S.gear.sword, h: 'Ночью придут тенелапы' },
  { t: 'Поставь костёр', n: 1, v: () => S.stats.built.fire || 0, h: 'Рюкзак, вкладка «Стройка»' },
  { t: 'Переживи ночь', n: 1, v: () => S.stats.nights, h: 'Держись у огня и уклоняйся кувырком' },
  { t: 'Сделай каменную кирку', n: 1, v: () => S.gear.pick, h: 'Без неё не добыть железо' },
  { t: 'Поднимись к маяку', n: 1, v: () => +S.seenLight, h: 'Тропа ведёт от пляжа прямо к нему' },
  { t: 'Построй печь', n: 1, v: () => S.stats.built.furnace || 0, h: 'Рыжая руда лежит у подножия горы' },
  { t: 'Укрепи башню маяка', n: 1, v: () => S.stage, h: '30 древесины и 30 камня' },
  { t: 'Построй верстак и сделай железную кирку', n: 2, v: () => S.gear.pick, h: 'Печь плавит руду в слитки' },
  { t: 'Собери механизм маяка', n: 2, v: () => S.stage, h: '12 слитков и 15 волокна' },
  { t: 'Зажги линзу', n: 3, v: () => S.stage, h: 'Кристаллы растут в лиловой роще, эссенция падает с ночных тварей' },
  { t: 'Победи Стража', n: 1, v: () => +S.won, h: 'Уходи из красных кругов' },
];
