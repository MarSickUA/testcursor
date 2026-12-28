// Лагерь выживших: жители с делами и распорядком дня, лавки, причал, чучело для тренировок, лиса.
// Растёт по сюжету: 0 палатки, 1 (пал Король костей) дома, таверна и рынок, 2 (горит маяк) флаги, фонари, корабль и моряки.
// Задания и реплики о них лежат в side.js, жителей рисует одной сеткой crowd.js, поделки и вечерний свет в camp-kit.js
import { THREE, G, clamp, damp, angDiff, rand, pick, dist2, merge, mat } from './core.js';
import { Batch, fadeMat, propMat, propMesh, prop, loadTexture, texture } from './assets.js';
import { needRig, Rig } from './rig.js';
import { S, pay } from './data.js';
import { spark, burst, buzz, text } from './fx.js';
import { env } from './sky.js';
import { heightAt, push } from './zone.js';
import { MOBS, mobs, spawnMob } from './mobs.js';
import { sfx } from './audio.js';
import { Crowd } from './crowd.js';
import { folk, talk, mark, board, sideInteract, updateSide } from './side.js';
import { fish, lineMesh, bobGeo, sag, ROD } from './ui-fish.js';
import { num } from './ui-kit.js';
import { made, rope, flag, pole, clothMat, airMesh, markMesh, FLAGS, WARM } from './camp-kit.js';

export const CAMP = { x: 34, z: 78, h: 1.95 }, DOCK = { x: 0, z: 0, a: Math.PI / 2, hx: 4.15, hz: 1.02, y: .72, end: [0, 0] };
const PI = Math.PI, BOAT = { wood: 40, ingot: 6, fiber: 20, hide: 6 }, FIRE = [0, .5], ANVIL = [-3.7, -4.3], POT = [5.9, 7.4], MAST = [.7, -5.7], FOXHOLE = [58.4, 60.3], _v = new THREE.Vector3(), now = () => S.won ? 2 : S.flags.necro ? 1 : 0;

// ---------- обстановка. Строка: [модель (* = своя поделка), x, z от центра, поворот, размер, препятствие: радиус или [полуширина, полуглубина], {y, rx, rz}]
const BASE = [
  ['*fire', ...FIRE, 0, 1, .8], ['building-blacksmith', -6.6, -7.4, .6, 1, 2.5], ['*anvil', ...ANVIL, .45, 1, .36], ['resource-lumber', -10.2, -9.4, 1, 1, .9], ['resource-stone', -9.6, -6.6, .4, .8, .7], ['weaponrack', -3.3, -7.7, .3, 1, .4], ['bucket-water', -2.7, -5.2, 0, 1, .3], ['*sign', -8.6, -4.6, .75], ['*hammer', -8.2, -4.98, .75, 1.15, 0, { y: 1.78, rz: -.7 }],
  ['building-well', -1, -9.2, .1, .8, 1.1], ['*mast', ...MAST, 0, 1, .3], ['*board', 2.9, -7.6, .04, 1, [.95, .2]], ['*table', 2.7, -2.2, -.12, 1, [.85, .5]], ['*mug', 3.25, -2.4, 2, 1.1, 0, { y: .82 }], ['*seat', -2, -1.7, .85, 1, .45], ['*seat', -3.2, 1.9, 1.95, 1, .45], ['crate-a-big', 4.7, -5, .5, .85, .45],
  ['*pot', ...POT, 0, 1, .55], ['*herbs', 7.9, 6.2, -.75, 1, .3], ['table-medium', 7.4, 8.4, -.9, .95, .7], ['potion-large-blue', 7.2, 8.15, 0, 1.2, 0, { y: .66 }], ['potion-large-red', 7.62, 8.62, 1, 1.2, 0, { y: .66 }], ['potion-medium-green', 7.5, 8.1, 2, 1.2, 0, { y: .66 }], ['pumpkin-orange-small', 6.6, 9.6, 1, 1.1], ['trough-long', 5.1, 10.4, .15, 1.1, .6], ['waterplant-a', 4.75, 10.35, 0, .8, 0, { y: .3 }], ['waterplant-a', 5.18, 10.45, 1, .95, 0, { y: .3 }], ['waterplant-a', 5.6, 10.45, 2, .75, 0, { y: .3 }],
  ['target', -6.8, 11.2, PI / 2, 1.15, .5], ['haybale', -7.7, 11, PI / 2, 1, .6], ['haybale', -7.6, 12.1, 1.4, .9, .6], ['bucket-arrows', -.7, 12, 0, 1, .3], ['arrow-bow', -6.62, 11.24, PI / 2, .9, 0, { y: .86, rx: PI / 2 }], ['arrow-bow', -6.6, 11.05, PI / 2, .9, 0, { y: .72, rx: PI / 2 }], ['*gate', -9.6, -3.7, 2.21, 1], ['barrel', -11.7, -1.5, 0, 1, .45],
];
const SETS = [[
  ['building-tent', 7.4, -7.2, -.75, 1, 2.7], ['building-tent', -8.4, 5, 1.9, 1.05, 2.7], ['cart-merchant', 9.6, 1.2, .1, .9, [1.35, 2.2]], ['crate-long-a', 6.1, 2.3, PI / 2 + .1, 1, [.84, .42]], ['crate-long-c', 6.1, .4, PI / 2 - .06, 1, [.84, .42]], ['barrel', 7.4, -1.6, 1, 1, .45], ['sack', 7.9, 3.6, .7, 1.3], ['crate-b-big', 9.8, -5.6, .9, 1, .5],
], [
  ['building-tavern', 7.6, -7.4, -.7, 1.05, 2.5], ['building-home-b', -8.9, 5.6, 2.05, 1.05, [2, 2.3]], ['building-home-a', -11.9, .9, 1.45, 1.1, [1.8, 1.9]], ['building-market', 10.4, 1.3, -PI / 2, .95, [3.3, 1.8]], ['building-home-a', 3.2, -12.9, .06, 1.15, [1.9, 2]], ['wheelbarrow', -5.4, 7.7, 1, 1, .5], ['pumpkin-orange-small', -6.1, 3.2, 0, 1.2], ['*sign', 4.7, -9.3, -.35], ['*mug', 5.2, -9.4, -.35, 2.4, 0, { y: 1.72 }], ['barrel', 9.6, -3.4, 1, 1, .45], ['resource-lumber', 6.6, -12.4, .3, .8, .8],
], [
  ['*lamp', 3.4, 12.4, -1.2, 1.1, .2], ['*lamp', -.6, 17.4, 1.3, 1.1, .2], ['table-long', -4.6, 4.9, .75, 1, [.7, 1.4]], ['stool', -5.7, 4.2, 0, 1], ['stool', -3.6, 5.7, 0, 1], ['*mug', -4.8, 4.7, 1, 1, 0, { y: .74 }], ['*mug', -4.3, 5.4, 3, 1, 0, { y: .74 }], ['food-cheese', -4.7, 5.2, 1, 1, 0, { y: .7 }], ['barrel', -6.6, 6.5, .8, 1, .45], ['banner-blue', 6.1, -5, -.7, 1, 0, { y: .6 }],
]];
// Гирлянды: [откуда x, z, высота, куда x, z, высота, лампочки]. Первый список есть всегда, дальше по стадиям
const ROPES = [[[...MAST, 5.4, -5, -6.6, 3.1], [...MAST, 5.4, 6.1, -6, 3.1]], [], [[...MAST, 5.2, 7.6, .2, 3.6], [...MAST, 5.2, -7.9, 4.6, 4.2], [...MAST, 5.2, 3.2, -11.8, 3.3]], [[...MAST, 6.6, -9.6, -3.7, 3.4, 1], [...MAST, 6.6, 3.4, 12.4, 3, 1], [6.9, 5.2, 3.3, 3.4, 12.4, 3, 1], [-.6, 17.4, 2.9, 3.4, 12.4, 3, 1]]];
// Ореолы света по вечерам и дым из труб: [x, z, высота, размер, цвет, дым: на сколько поднимается]
const GLOW = [[[-5.2, -6.1, 1.1, 3, '#ff7a2a'], [-6.05, -7.55, 4.2, .9, '#9aa0ac', 3.4], [...FIRE, .9, 4.2, '#ff9a3a'], [...POT, .4, 2, '#ff8a3a'], [...POT, 1, 1.2, '#4affa0'], [...POT, 1.1, .6, '#a8ffcf', 1.3], [-10.8, -2.2, 2.3, 1.8, WARM], [-8.4, -5.2, 2.3, 1.8, WARM]],
  [[5.8, -5.7, 1.1, 2.2, WARM], [-6, 4.1, 1.1, 2.2, WARM], [8.1, 1.4, 1.7, 2, WARM]],
  [[5.9, -5.4, 3.1, 3.2, WARM], [5.6, -5.7, 1.2, 1.6, WARM], [-10.3, 1.1, 1.75, 1.3, WARM], [-10.3, 1.1, .9, 1.4, WARM], [-7.6, 3.9, 1.9, 1.3, WARM], [-6.7, 4.7, 1.8, 1.2, WARM], [-7.7, 4.9, 3.4, 1.1, WARM], [7.9, .2, 1.9, 2.2, WARM], [7.9, 2.6, 1.9, 2.2, WARM], [3.3, -11.2, 1.8, 1.4, WARM], [3.3, -11.2, .9, 1.4, WARM], [-13.1, .8, 4.3, .7, '#a8adb8', 3.2], [-10, 6.6, 5.6, .7, '#a8adb8', 3.2]],
  [[3.8, 12.1, 2.1, 2.6, WARM], [-1, 17.1, 2.1, 2.6, WARM]]];
const LIGHT = [[[...FIRE, 1.4, '#ffa24a', 30, 16, .12, 1], [-5, -5.8, 1.6, '#ff7a30', 14, 8, .2, 1], [-9.6, -3.7, 2.4, WARM, 14, 10, .05]], [[7.6, 1.4, 2, WARM, 9, 8, .05]], [[5.2, -5, 2.2, WARM, 14, 10, .05], [-7, 3.8, 2, WARM, 11, 9, .04], [7.2, 1.4, 2.2, WARM, 12, 9, .04], [3.2, -10.6, 1.8, WARM, 8, 8, .04]], [[3.6, 12.2, 2.2, WARM, 14, 10, .05], [-.8, 17.2, 2.2, WARM, 14, 10, .05]]];

let isle, stage = -1, star, crowd, npcs = [], castKey = '', making = 0, boat, ship, air, cloth, marks, solid = [], cols = [], lamps = [], line, bob, fox, dummy, t1 = 0, t2 = 0, chat = 6, bub, bubN = null, bubT = 0;
// Построить лагерь нужного вида заново: всё неподвижное уходит в одну сетку
function raise(s) {
  stage = s; const z = isle, T = z.terrain, B = new Batch(400), B2 = new Batch(400), y = (x, q) => T.heightAt(CAMP.x + x, CAMP.z + q), use = L => L.filter((_, i) => i === 0 || (s ? i === 2 || i === 3 && s > 1 : i === 1)).flat(); for (const o of [...solid, cloth, air]) if (o) { o.removeFromParent(); o.geometry.dispose(); } for (const c of cols) z.colliders.remove(c); for (const l of lamps) z.lamps.splice(z.lamps.indexOf(l), 1);
  cols = []; lamps = []; for (const [n, x, q, a = 0, k = 1, r = 0, o = {}] of [...BASE, ...(s ? [...SETS[1], ...(s > 1 ? SETS[2] : [])] : SETS[0])]) { (o.y ? B2 : B).add(n[0] === '*' ? made(n.slice(1)) : n, CAMP.x + x, y(x, q) + (o.y || -.03), CAMP.z + q, a, k, o); if (r) cols.push(z.colliders.add({ x: CAMP.x + x, z: CAMP.z + q, h: 2.4, ...(Array.isArray(r) ? { hx: r[0], hz: r[1], a } : { r }) })); }
  const P = (n, x, q, a, k = 1, h = 0) => B.add(n, DOCK.x + x, DOCK.y + h, DOCK.z + q, a, k), Q = (n, x, q, a, k = 1) => B.add(n, DOCK.x + x, T.heightAt(DOCK.x + x, DOCK.z + q), DOCK.z + q, a, k); B.add('building-docks', DOCK.x, DOCK.y - .02, DOCK.z, DOCK.a); P('barrel', .62, .9, 1, .8); P('bucket-water', -.72, 1.2, 0); Q(made('rack'), -3.4, -4.2, .5); Q(made('lamp'), -1.6, -4.6, 2.2, 1.05); Q('crate-long-b', 2.2, -5, .6); if (s > 1) { P('crate-a-big', -.55, 3.4, .3, .8); P('crate-b-big', -.6, 3.35, 1.1, .6, .7); }
  solid = [...B.build(z.group, fadeMat()), ...B2.build(z.group, fadeMat(), { cast: false })]; const F = [], bulbs = [], at = (x, q, h) => [CAMP.x + x, CAMP.h + h, CAMP.z + q]; for (const [ax, az, ay, cx, cz, cy, lit] of use(ROPES)) F.push(...rope(at(ax, az, ay), at(cx, cz, cy), lit && bulbs)); F.push(flag(at(...MAST, 6.95), 1.7, 1, FLAGS[0], FLAGS[3])); if (s > 1) for (const [x, q, h, c] of [[7.6, -7.4, 6.7, 1], [-8.9, 5.6, 6.3, 0], [10.4, 1.3, 4.7, 2], [3.2, -12.9, 5, 1]]) F.push(pole(at(x, q, h - .5)), flag(at(x, q, h), .95, .55, FLAGS[c], FLAGS[3])); cloth = new THREE.Mesh(merge(F), clothMat()); z.group.add(cloth);
  air = airMesh([...use(GLOW).map(([x, q, h, size, c, smoke]) => [...at(x, q, h), size, c, smoke]), ...bulbs.map(b => [...b, .75, '#ffcf7a', 0, .9]), [DOCK.x - 1.9, T.heightAt(DOCK.x - 1.6, DOCK.z - 4.6) + 2, DOCK.z - 4.9, 2.4, WARM]], air?.material); z.group.add(air);
  for (const [x, q, h, c, p, r, fl, on] of use(LIGHT)) lamps.push({ x: CAMP.x + x, y: CAMP.h + h, z: CAMP.z + q, c, p, r, fl, on, off: !on }); lamps.push({ x: DOCK.x - 1.7, y: 2.9, z: DOCK.z - 4.3, c: WARM, p: 13, r: 11, fl: .06, off: true }); z.lamps.push(...lamps); ship.visible = s > 1; castKey = '';
}
export async function buildCamp(z) {
  isle = z; const T = z.terrain; let q = CAMP.z + 8; while (T.heightAt(CAMP.x + 2, q) > .55 && q < 135) q += .25; Object.assign(DOCK, { x: CAMP.x + 2, z: q + 3.3 }); DOCK.end = [DOCK.x, DOCK.z + 3]; z.spawns.boat = [DOCK.x, DOCK.z + 1.5, PI]; z.spawns.camp = [CAMP.x - 1, CAMP.z + 5, PI];
  boat = propMesh('boat'); boat.scale.setScalar(1.7); boat.position.set(DOCK.x + 2.3, .05, DOCK.z + 2.6); ship = propMesh('ship'); ship.castShadow = false; ship.position.set(DOCK.x + 15, -.6, DOCK.z + 13); z.group.add(boat, ship); folk.spot = { x: DOCK.x + .5, z: DOCK.z - 1.7 }; folk.fox = { x: FOXHOLE[0], z: FOXHOLE[1] }; folk.mast = { x: CAMP.x + MAST[0], y: CAMP.h + 8.45, z: CAMP.z + MAST[1] }; raise(now()); // дома на месте сразу, жители подойдут, когда начнётся игра
}

// ---------- жители. rig, tex: кто и в какой палитре; alt: подмена, если таким же ходит сам герой; st: с какой стадии живёт в лагере
// at: дневное место [x, z, угол, движение]; path: обход [[x, z, угол, движение, секунд]]; eve: вечернее место у костра; via: точки по дороге к костру; r, l: что в руках
const WHO = [
  { n: 'Капитан Бран', rig: 'giant', tex: 'hero/barbarian-a', scale: .8, h: 2.35, at: [3, -3.5, -.15, 'Idle_A'], idle: ['Ветер сменился. Чую бородой.', 'Карту держу вверх ногами. Так интереснее.', 'Был бы маяк, были бы корабли.'],
    say: () => S.flags.dragon ? ['Дракон всё? Серьёзно? Мне нужно присесть.', 'Про тебя сложат песню. Петь буду я, так что заранее прости.'] : S.flags.boat ? ['Попутного ветра. Возьми с собой еду и стрелы.'] : S.won ? ['На горизонте дым. Это Пепельный остров, там гнездо дракона.', 'Почини лодку у причала, и сможешь доплыть.'] : S.flags.necro ? ['Король пал? Тогда остался маяк. Свет разбудит Стража, так что готовься к драке.'] : ['Мёртвых поднимает Король костей. Он сидит под старым кладбищем, к западу отсюда.', 'Возьми бинты и щит. И не стой в красных кругах.'] },
  { n: 'Мастер Гвин', rig: 'engineer', tex: 'hero/engineer-b', alt: { rig: 'barbarian', tex: 'hero/barbarian', hide: /BearHat/ }, at: [-4.1, -5, .52, 'Hammering'], r: ['hammer'], work: 'hammer', idle: ['Криво. Зато крепко.', 'Ещё разок. И ещё разок.', 'Кто взял мой гвоздь? У меня их два.'],
    say: () => [S.gear.pick < 2 ? 'Железо спрятано у горы: ищи рыжие жилы. Каменной кирки хватит.' : S.gear.sword < 3 && S.gear.bow < 3 && S.gear.staff < 3 ? 'Слитков побольше, и оружие запоёт. Пока оно только бурчит.' : 'Хорошее у тебя железо. Прямо завидно, хотя делал я.'], shop: [['arrow', 10, 4], ['wood', 10, 5], ['stone', 10, 6], ['ingot', 1, 7]], buys: ['ore', 'ingot', 'bone', 'obsidian', 'ember', 'crystal', 'scale'], line: 'Железо лжи не терпит. Цены тоже.' },
  { n: 'Травница Яра', rig: 'druid', tex: 'hero/druid-b', alt: { rig: 'mage', tex: 'hero/mage-b' }, at: [5.35, 6.35, .5, 'Working_A'], r: ['ladle'], work: 'brew', idle: ['Не кипи. Я сказала, не кипи.', 'Щепотку мха. Нет, две.', 'Пахнет победой. Или носками.'],
    say: () => [S.day < 3 ? 'Зелья варятся на костре: ягоды и капля эссенции. Или купи готовые.' : 'Две рыбы и светогриб в котёл, и выйдет уха. С неё даже покойники встают. Шучу. Почти.'], shop: [['potion', 1, 9], ['mpotion', 1, 8], ['bandage', 1, 4], ['berry', 5, 3]], buys: ['fiber', 'berry', 'essence', 'shroom', 'fish', 'fang'], line: 'Красное лечит, синее бодрит. Не перепутай с супом.' },
  { n: 'Торговка Марта', rig: 'mage', tex: 'hero/mage-c', alt: { rig: 'rogue', tex: 'hero/rogue-c' }, at: [7.15, 1.35, -PI / 2, 'Idle_B'], eve: [2.25, 1.2], via: [[6.9, 4.3]], idle: ['Свежее! Почти всё!', 'Не трогай, оно спит.', 'Бери два, третий я уже съела.'],
    say: () => lunch() ? ['Мельница крутится, печь горит. Садись, обед с меня.'] : ['Покупаю всё, что не кусается. Что кусается, тоже, но дешевле.'], shop: [['cooked', 2, 4], ['arrow', 15, 6], ['bandage', 2, 7], ['fiber', 10, 4], ['hide', 2, 6], ['essence', 1, 6], ['crystal', 1, 9]], buys: 'all', off: () => S.side.pie?.done ? .25 : 0, line: 'Смотри, трогай, плати.' },
  { n: 'Дед Ёрш', rig: 'ranger', tex: 'hero/ranger-c', alt: { rig: 'barbarian', tex: 'hero/barbarian-c' }, dock: [-.5, .35, -1.2, 'Fishing_Idle'], r: ['rod', [.5, 0, 0]], work: 'fish', eve: [.95, 2.7], via: [[2, 20], [1.6, 8]], idle: ['Тише. Рыба думает.', 'Клюёт. Нет. Показалось.', 'Червяк сегодня с характером.'],
    say: () => S.stats.fish?.best ? [S.stats.fish.best > 12 ? `${kg(S.stats.fish.best)}? Я такую только во сне видел. И то проспал.` : `Твоя лучшая потянула на ${kg(S.stats.fish.best)}. Моя лучшая сорвалась, поэтому она больше.`] : ['Удочка у края причала общая. Бери, забрасывай, помалкивай.'] },
  { n: 'Юнга Ника', rig: 'rogue', tex: 'hero/rogue-a', scale: .8, h: 1.65, alt: { rig: 'mage', tex: 'hero/mage-a', hide: /Hat/ }, run: true, path: [[-2.1, 1.3, 2, 'Sit_Floor_Idle', 14], [1.7, 9.4, .2, 'Waving', 4], [4.2, 4.2, 1.2, 'Idle_B', 6], [-4.4, 8.6, -.6, 'Cheering', 3], [.9, -7, 2.6, 'Idle_A', 4]], eve: [-2.1, 1.3], idle: ['А ты правда дрался с волком?', 'Я считаю крабов. Их семь. Или один быстрый.', 'Когда вырасту, буду маяком.'],
    say: () => pick2(['В руинах стоят сундуки. Я насчитала восемь, а потом стало страшно.', S.flags.tower ? 'Ты поднимался на вышку? Я тоже хочу. Капитан сказал, когда дорасту до перил.' : 'На севере стоит вышка. Оттуда видно весь остров и половину моря!', S.pet ? 'Какой волчонок! А можно он будет немножко моим?' : 'Если светит луна, камни в круге поют. Честное слово.']) },
  { n: 'Стражник Орм', rig: 'knight', tex: 'hero/knight-b', alt: { rig: 'barbarian', tex: 'hero/barbarian-b' }, path: [[-12.4, -5.6, -2.3, 'Idle_A', 9], [-7, -1.7, .7, 'Idle_B', 6]], night: [-11.2, -4.8, -2.2, 'Idle_A'], r: ['spear'], l: ['shield'], idle: ['Стой, кто идёт? А, это ты.', 'Всё спокойно. Подозрительно спокойно.', 'Стена на месте. Я проверил дважды.'],
    say: () => env.night > .5 ? ['Ночью держись света. Или меня. Лучше света.'] : ['Волк сперва рычит, скелет сперва замахивается. Жди, уходи вбок, бей.'] },
  { n: 'Следопыт Тин', st: 1, rig: 'ranger', tex: 'hero/ranger-b', alt: { rig: 'rogue', tex: 'hero/rogue-b' }, at: [-1.2, 11.1, -PI / 2, 'Ranged_Bow_Idle'], l: ['bow'], work: 'shoot', eve: [-.8, 2.75], idle: ['Стрела сама знает дорогу. Я только показываю.', 'Ветер слева. Мишень справа.', 'Попал. В следующий раз попаду куда хотел.'],
    say: () => [S.flags.alpha ? 'Белый вожак пал, и лес выдохнул. Я тоже.' : 'В глухом лесу у старых валунов ходит белый волк. Не ходи туда без щита. И со щитом подумай.'] },
  { n: 'Матрос Лёха', st: 2, rig: 'barbarian', tex: 'hero/barbarian-c', alt: { rig: 'knight', tex: 'hero/knight-c' }, at: [-5.5, 6.4, 2.4, 'Idle_B'], r: ['mug'], eve: [-1.9, -.7], idle: ['За маяк!', 'Земля не качается. Непривычно.', 'Плыл на свет, как мотылёк. Только мокрый.'], say: () => ['Шли мимо, видим: горит! Капитан наш заплакал. Сказал, соль в глаз попала.'] },
  { n: 'Боцман Рита', st: 2, rig: 'rogue', tex: 'hero/rogue-c', alt: { rig: 'mage', tex: 'hero/mage-b', hide: /Hat/ }, at: [3.4, 16.6, -1, 'Idle_A'], eve: [2, -.6], via: [[2, 9]], idle: ['Шевелись, черепахи!', 'Ящик налево. Другое налево.', 'Корабль чистый. Команда нет.'], say: () => ['Корабль встал на якорь. Якорь встал на крабов. Крабы возмущены.', 'Груз твой, если доживём до разгрузки.'] },
];
const kg = v => String(v).replace('.', ',') + ' кг', pick2 = L => [L[(S.day + (S.stats.kills >> 2)) % L.length]], lunch = () => S.side.mill?.done && S.flags.lunch !== S.day; const LOOKS = {}; for (const w of WHO) LOOKS[w.n] = w;

// Собрать жителей под стадию лагеря и выбранного героя. Модели грузятся, когда игра уже идёт, запуск не ждёт
async function cast() {
  const key = S.hero + stage; if (castKey === key) return; castKey = key; const id = ++making, L = WHO.filter(w => (w.st || 0) <= stage).map(w => ({ w, q: w.alt && w.rig === S.hero ? w.alt : w }));
  try { await needRig(...new Set(L.map(l => l.q.rig)), 'fox'); await Promise.all(L.map(l => loadTexture(`assets/${l.q.tex}.png`))); for (let i = 0; i < 40 && !L.every(l => texture(`assets/${l.q.tex}.png`).image?.complete); i++) await new Promise(r => setTimeout(r, 50)); } catch { if (id === making) castKey = ''; return; } if (id !== making) return;
  const old = new Map(npcs.map(n => [n.w.n, n])); crowd?.dispose(); for (const n of npcs) n.R.dispose(); npcs = L.map(({ w, q }) => {
    const R = new Rig(q.rig, { tex: q.tex, hide: q.hide, scale: w.scale || 1 }), A = g => g && { x: CAMP.x + g[0], z: CAMP.z + g[1], a: g[2], c: g[3], t: g[4] }, F = w.eve && { ...A(w.eve), a: Math.atan2(FIRE[0] - w.eve[0], FIRE[1] - w.eve[1]), c: 'Sit_Floor_Idle' }, day = w.dock ? { x: DOCK.x + w.dock[0], z: DOCK.z + w.dock[1], a: w.dock[2], c: w.dock[3] } : A(w.at);
    const n = { w, R, tex: q.tex, day, path: w.path?.map(A), eve: F, night: A(w.night), via: (w.via || []).map(A), h: w.h || 1.9, pi: 0, wait: 0, hit: 0, t: rand(5), lag: 0, route: [], goal: null }, o = old.get(w.n), g = goal(n); Object.assign(n, o ? { x: o.x, z: o.z, rot: o.rot, pi: o.pi } : { x: g.x, z: g.z, rot: g.a }); n.goal = o ? null : g; R.obj.removeFromParent(); isle.group.add(R.obj); R.loop(g.c); folk[w.n] = n; if (G.ui.face) G.ui.face.who[w.n] = { rig: q.rig, tex: q.tex, hide: q.hide }; return n;
  }); for (const k in folk) if (folk[k].R && !npcs.includes(folk[k])) delete folk[k];
  const hold = h => h && [h[0] === 'bow' ? prop('bow-with-string') : made(h[0]), h[1] || (h[0] === 'bow' ? [0, PI, 0] : undefined)]; crowd = new Crowd(isle.group, npcs.map(n => ({ R: n.R, tex: n.tex, hold: { ...(n.w.r ? { r: hold(n.w.r) } : {}), ...(n.w.l ? { l: hold(n.w.l) } : {}) } })), new THREE.Sphere(new THREE.Vector3(CAMP.x + 1, 2, CAMP.z + 8), 26));
  if (!marks) { marks = markMesh(); isle.group.add(marks); const m = mat({ rim: 1.2 }); line = lineMesh(); bob = new THREE.Mesh(bobGeo(), m); isle.group.add(line, bob); const R = new Rig('fox'); R.obj.removeFromParent(); isle.group.add(R.obj); R.loop('Idle'); fox = { R, x: FOXHOLE[0], z: FOXHOLE[1], rot: 0, v: 0, t: 0, st: 'wait', tx: 0, tz: 0 }; fox.scope = R.attachTo(R.bones.Head, new THREE.Mesh(made('scope'), m), [0, .1, .34], [0, 0, 0], .8); if (S.flags.fox) Object.assign(fox, { st: 'home', x: CAMP.x - 1, z: CAMP.z + 3 }); }
}
export function enterCamp() { if (now() !== stage) raise(now()); t1 = 0; bubN = null; }

// Куда жителю сейчас надо: вечером к костру, стражнику ночью к воротам, днём за работу или в обход
const goal = n => { const dark = env.night > .3; return dark && n.eve ? n.eve : dark && n.night ? n.night : n.path ? n.path[n.pi % n.path.length] : n.day; };
function live(n, dt, p, d) {
  const w = n.w, R = n.R, g = goal(n); if (n.goal !== g) { const far = n.goal && n.via.length; n.route = far ? g === n.eve ? [...n.via, g] : [...[...n.via].reverse(), g] : [g]; n.goal = g; n.wait = g.t || 0; } const q = n.route[0], talk = d < 2.7 && !p.dead && !fish.on; let clip = 'Idle_A', sp = 1, a = n.rot;
  if (q && !(talk && w.run)) { const dx = q.x - n.x, dz = q.z - n.z, l = Math.hypot(dx, dz), v = (w.run ? 3 : 1.35) * dt; if (l < Math.max(.1, v)) { n.x = q.x; n.z = q.z; n.route.shift(); } else { a = Math.atan2(dx, dz); const k = Math.max(0, Math.cos(angDiff(n.rot, a))); n.x += dx / l * v * k; n.z += dz / l * v * k; isle.colliders.near(n.x, n.z, .8, o => { push(n, .3, o); }); clip = w.run ? 'Running_A' : 'Walking_A'; sp = w.run ? 1.05 : 1.2 / (w.scale || 1); } n.on = false; }
  else { const sit = g.c === 'Sit_Floor_Idle'; n.on = !q && g !== n.eve && g !== n.night; if (talk && !sit && w.work !== 'fish') { a = Math.atan2(p.x - n.x, p.z - n.z); n.on = false; } else { a = g.a; clip = q ? 'Idle_A' : g.c; if (n.path && !q && g !== n.night && (n.wait -= dt) < 0) n.pi++; } }
  n.rot += angDiff(n.rot, a) * Math.min(1, dt * (w.run ? 9 : 5)); if (R.cur !== clip) R.loop(clip, { fade: .28, speed: sp }); n.y = heightAt(n.x, n.z); R.obj.position.set(n.x, n.y, n.z); R.obj.rotation.y = n.rot;
}
// Что происходит от работы: искры под молотом, пар над котлом, стрелы в мишень
function work(n, dt, time, d) {
  const w = n.w.work, t = n.R.L[0]?.a.time || 0; if (!n.on) return; if (w === 'hammer') { if (t < n.lt) n.lt = 0; for (const [h, k] of HITS) if (n.lt < h && t >= h) { const x = CAMP.x + ANVIL[0], z = CAMP.z + ANVIL[1]; spark(x, 2.86, z, '#ffc04a', { n: k, v: 2.2, up: 2.4, s: .13, l: .4, g: 8 }); if (d < 15) sfx.hammer(k > 5 ? 1 : .5); } n.lt = t; }
  else if (w === 'brew') { if (Math.random() < dt * 7) spark(CAMP.x + POT[0] + rand(-.25, .25), 2.95, CAMP.z + POT[1] + rand(-.25, .25), '#8affb8', { v: .08, up: .7, s: .14, l: .9 }); } else if (w === 'shoot' && (n.t -= dt) < 0) { if (n.sh) { n.sh = 0; n.t = rand(2.6, 5); n.R.shot('Ranged_Bow_Release', { fade: .05, to: .7 }); if (d < 22) { sfx.shoot(); const x = CAMP.x - 6.6, z = CAMP.z + 11.2; for (let i = 0; i < 9; i++) spark(n.x + (x - n.x) * i / 9, n.y + 1.35 - i * .05, n.z + (z - n.z) * i / 9, '#fff0c0', { v: .05, up: 0, s: .12, l: .1 + i * .02 }); burst(x, 2.8, z, '#e8c46a', 4, 1.6, .05); } } else { n.sh = 1; n.t = .95; n.R.shot('Ranged_Bow_Draw', { hold: true, fade: .15 }); } }
}
const HITS = [[.22, 9], [.88, 4], [1.56, 9], [2.2, 4]]; // секунды ударов в клипе и сколько искр: сильный, потом слабый

// ---------- лиса: ждёт у руин с украденной трубой, за угощение идёт следом и остаётся жить в лагере
function foxy(dt, p) {
  const f = fox, R = f.R, on = !!(S.flags.fox || S.side.fox?.on); R.obj.visible = on; if (!on) return; const d = dist2(p.x, p.z, f.x, f.z), home = dist2(f.x, f.z, CAMP.x, CAMP.z); f.scope.visible = f.st === 'wait' && !S.flags.fox; let to = null, v = 0, clip = 'Idle', a = f.rot; f.t -= dt;
  if (f.st === 'wait') { if (S.flags.fox) f.st = 'home'; if (d < 9) a = Math.atan2(p.x - f.x, p.z - f.z); if (d < 5) clip = 'Idle_2_HeadLow'; } else if (f.st === 'eat') { clip = 'Eating'; if (f.t < 0) f.st = 'follow'; }
  else if (f.st === 'follow') { if (home < 8 || d > 45) { f.st = 'home'; f.t = 0; if (d > 45) { f.x = CAMP.x - 1; f.z = CAMP.z + 3; } } else if (d > 2.4) { to = p; v = clamp(d * 1.6, 1.6, 6.6); } } else if (d < 2.2 && f.t < 6) a = Math.atan2(p.x - f.x, p.z - f.z); else if (env.night > .3) { to = { x: CAMP.x + .2, z: CAMP.z - 1.9 }; v = 1.5; clip = 'Idle_2'; } else { if (f.t < 0) { f.t = rand(5, 12); const q = rand(6.28), r = rand(2.5, 8); f.tx = CAMP.x + Math.cos(q) * r; f.tz = CAMP.z + Math.sin(q) * r; f.eat = Math.random() < .4; } to = { x: f.tx, z: f.tz }; v = 1.6; clip = f.eat ? 'Eating' : 'Idle_2'; }
  if (to && dist2(to.x, to.z, f.x, f.z) > .5) { a = Math.atan2(to.x - f.x, to.z - f.z); f.v = damp(f.v, v, 6, dt); f.rot += angDiff(f.rot, a) * Math.min(1, dt * 8); const ox = f.x, oz = f.z; f.x += Math.sin(f.rot) * f.v * dt; f.z += Math.cos(f.rot) * f.v * dt; isle.colliders.near(f.x, f.z, .8, o => { push(f, .25, o); }); if (dist2(ox, oz, f.x, f.z) < f.v * dt * .3 && f.st === 'home') f.t = 0; R.loop(f.v > 2.6 ? 'Gallop' : 'Walk', { speed: f.v > 2.6 ? f.v / 5 : f.v / 1.3, fade: .15 }); } else { f.v = 0; f.rot += angDiff(f.rot, a) * Math.min(1, dt * 4); R.loop(clip, { fade: .25 }); }
  R.obj.position.set(f.x, heightAt(f.x, f.z), f.z); R.obj.rotation.y = f.rot; folk.fox.x = f.x; folk.fox.z = f.z; if (d < 40) R.update(dt);
}
function foxUse(p) {
  const f = fox; p.rot = Math.atan2(f.x - p.x, f.z - p.z); if (f.st === 'home' || f.st === 'follow') { sfx.pick(); buzz(20); f.t = 4; f.R.shot('Jump_ToIdle', { fade: .12, speed: 1.2 }); p.rig.shot('PickUp', { speed: 1.2 }); return spark(f.x, heightAt(f.x, f.z) + .9, f.z, '#ff9ac0', { n: 10, v: .5, up: 1.3, s: .24, l: 1.1 }); }
  const k = ['meat', 'fish', 'cooked'].find(k => num(k)); if (!k) return G.ui.toast('Лиса смотрит на рюкзак. Нужно мясо или рыба'); pay({ [k]: 1 }); p.rig.shot('PickUp', { speed: 1.2 }); f.st = 'eat'; f.t = 4.5; S.flags.fox = 1; S.side.fox.n = 1; sfx.eat(); buzz(30); spark(f.x, heightAt(f.x, f.z) + .8, f.z, '#ffe08a', { n: 16, v: .8, up: 1.6, s: .25, l: 1 }); G.ui.title('Труба найдена', 'Лиса решила пойти с тобой'); G.save();
}

// ---------- чучело: бей сколько влезет, опыта не даёт, зато считает урон
const DOLL = { x: -4.1, z: 8.9 }, DUMMY = {
  n: 'Чучело', hp: 1e6, dmg: 0, xp: 0, spd: 0, r: .45, h: 1.9, see: 0, calm: true, heavy: true, fx: '#e8c46a', make: () => { const g = new THREE.Group(), m = mat({ rim: 1.1 }), b = new THREE.Mesh(made('dummy'), m); b.castShadow = b.receiveShadow = true; g.add(b); return { g, b, m }; },
  ai(m, d, dt) { const h = m.max - m.hp; if (h > 0) { m.sum = (m.sum || 0) + h; m.hits = (m.hits || 0) + 1; m.calmT = 0; m.sw = 1; m.sx = clamp(m.kz * .05, -.5, .5); m.sz = clamp(-m.kx * .05, -.5, .5); } m.hp = m.max; m.kx = m.kz = m.aggro = m.shown = 0; m.x = m.hx; m.z = m.hz; m.calmT = (m.calmT || 0) + dt; if (m.sum && m.calmT > 2.2) { if (m.hits > 1) text(m.x, m.y + 2.5, m.z, `Итого ${Math.round(m.sum)}`, 'elite'); m.sum = m.hits = 0; } },
  anim(m, dt, time) { m.sw = damp(m.sw || 0, 0, 2.6, dt); const s = m.sw * Math.cos(time * 17); m.M.b.rotation.set((m.sx || 0) * s, 0, (m.sz || 0) * s); },
};
function doll() { if (mobs.some(m => m.k === 'dummy')) return; MOBS.dummy = DUMMY; spawnMob('dummy', CAMP.x + DOLL.x, CAMP.z + DOLL.z, { stay: true, elite: false, rot: .3 }); delete MOBS.dummy; }

// ---------- реплики над головой: по одной, когда герой рядом
function bubble(dt, p) {
  if (!bub) { bub = document.createElement('div'); bub.className = 'bub'; document.getElementById('floats').append(bub); } if (bubN) { bubT -= dt; const n = bubN; _v.set(n.x, n.y + n.h + .1, n.z).project(G.camera); if (bubT < 0 || _v.z > 1 || dist2(n.x, n.z, p.x, p.z) > 13 || fish.on) { bub.classList.remove('on'); bubN = null; chat = rand(5, 11); return; } bub.style.transform = `translate(${((_v.x + 1) * innerWidth / 2).toFixed(1)}px,${((1 - _v.y) * innerHeight / 2).toFixed(1)}px) translate(-50%,-100%)`; return; }
  if ((chat -= dt) > 0 || fish.on || mobs.some(m => m.aggro > 0 && m.D.dmg)) return; const L = npcs.filter(n => { const d = dist2(n.x, n.z, p.x, p.z); return d > 2.8 && d < 10 && n.w.idle; }); chat = 2; if (!L.length) return; bubN = pick(L); bub.textContent = pick(bubN.w.idle); bub.classList.add('on'); bubT = 1.6 + bub.textContent.length * .055; sfx.talk(bubN.w.n);
}

// Звезда, которую Гвин собирает для мачты
function starry(dt, time, n) {
  if (!S.flags.star) { if (star) star.visible = star.lamp.p = 0; return; } const { x, y, z } = folk.mast; if (!star) { star = new THREE.Mesh(made('star'), mat({ rim: 1.4, glow: 1.5 })); star.position.set(x, y, z); star.lamp = { x, y: y - .8, z, c: '#ffd98a', p: 0, r: 17, fl: .04 }; isle.group.add(star); isle.lamps.push(star.lamp); }
  star.visible = true; star.lamp.p = 34 * n; star.rotation.y = Math.atan2(G.camera.position.x - x, G.camera.position.z - z) + Math.sin(time * .7) * .55; star.scale.setScalar(1.35 + Math.sin(time * 2.1) * .06); // всегда лицом к смотрящему, чуть покачивается
  if (Math.random() < dt * (2 + n * 7)) spark(x + rand(-.5, .5), y + rand(-.5, .5), z + rand(-.3, .3), '#ffe9a0', { v: .15, up: -.25, s: .3, l: 1.1 });
}

let tick = 0; export const campParts = () => [...solid, cloth, air, boat, ship, star, crowd?.mesh, marks, line, bob, fox?.R.obj].filter(Boolean); // всё, что лагерь рисует (для замеров)
export const campCrowd = () => crowd;
export function updateCamp(dt, time) {
  const p = G.player, title = G.title || !p, d = title ? 999 : dist2(p.x, p.z, CAMP.x, CAMP.z), n = env.night, near = d < 50; tick++; air.material.uniforms.uN.value = clamp((n - .12) / .4); if (tick % 12 === 0) for (const l of lamps) if (!l.on) l.off = n < .22;
  boat.position.y = Math.sin(time * 1.1) * .07 + .02; boat.rotation.set(Math.sin(time * .9) * .04, .25, Math.sin(time * 1.3) * .05); if (ship.visible) { ship.position.y = -.62 + Math.sin(time * .7) * .09; ship.rotation.set(Math.sin(time * .6) * .015, -.75, Math.sin(time * .8) * .03); } if (near && Math.random() < dt * 30) spark(CAMP.x + FIRE[0], CAMP.h + .4, CAMP.z + FIRE[1], Math.random() < .5 ? '#ff7a1f' : '#ffb52e', { up: 1.7, v: .25, s: .62, l: .6 });
  if (crowd) { crowd.mesh.visible = near; marks.visible = near; line.visible = bob.visible = false; } if (title) { if (fox) fox.R.obj.visible = false; return; } updateSide(dt, time); if ((t1 -= dt) < 0) { t1 = .4; if (now() !== stage && d > 42) raise(now()); cast(); for (const q of npcs) q.mk = ['', 'new', 'ready'].indexOf(mark(q.w.n)); if (d < 42) doll(); } if (near) starry(dt, time, n); if (!crowd) return; foxy(dt, p); if (!near) { if (bubN) { bub.classList.remove('on'); bubN = null; } return; }
  const c = G.camera.position, M = marks.geometry, mp = M.attributes.position, mk = M.attributes.k; let k = 0, full = 0; npcs.forEach((q, i) => {
    const w = q.w, h = dist2(q.x, q.z, p.x, p.z), e = Math.hypot(c.x - q.x, c.y - (q.y || 2) - 1, c.z - q.z), l = e < (q.l === 0 ? 10 : 8.7) && full < 2 ? (full++, 0) : e < (q.l === 1 ? 20 : 17.5) ? 1 : 2; q.l = l; live(q, dt, p, h); q.lag += dt; if (l < 2 || (tick + i) % 3 === 0) { q.R.update(q.lag); q.lag = 0; } if (w.work) work(q, dt, time, h); crowd.lod(i, l, w.work !== 'fish' || q.on);
    if (h < .62 && h > .01 && !p.dead && !fish.on) { p.x += (p.x - q.x) / h * (.62 - h); p.z += (p.z - q.z) / h * (.62 - h); } if (q.mk > 0) { mp.setXYZ(k, q.x, q.y + q.h + .48, q.z); mk.setX(k++, q.mk); }
    if (w.work === 'fish' && q.on) { const b = bob.position; line.visible = bob.visible = true; b.set(DOCK.x - 4.7, .03 + Math.sin(time * 2.1) * .035, DOCK.z + 2); q.R.bones.handslotr.localToWorld(_v.set(0, ROD - .17, 0).applyEuler(ROT).multiplyScalar(q.R.unit)); sag(line, _v, b, .5); }
  }); crowd.flush(); M.setDrawRange(0, k); mp.needsUpdate = mk.needsUpdate = true; bubble(dt, p);
}
const ROT = new THREE.Euler(.5, 0, 0);

// ---------- разговоры и всё, что можно нажать
const HELLO = ['Живой! А мы уж решили, что море забрало всех.', 'Мачту снесло, когда погас маяк. Пока он тёмный, ни один корабль сюда не подойдёт.', 'Держись света. Ночью из леса выходят тенелапы, а на кладбище поднимаются мёртвые.', 'Осмотрись. У людей тут дел больше, чем рук. Помоги, и в долгу никто не останется.'];
function meet(n) {
  const p = G.player, w = n.w; p.rot = Math.atan2(n.x - p.x, n.z - p.z); if (bubN) { bub.classList.remove('on'); bubN = null; chat = 8; } if (w.n === 'Капитан Бран' && !S.flags.camp) return G.ui.dialog(w.n, HELLO, [], () => { S.flags.camp = 1; t1 = 0; G.save(); });
  const more = w.shop ? [{ t: 'Торговать', icon: 'coin', f: () => G.ui.shop(w.n, w.shop, { buys: w.buys, line: w.line, off: w.off?.() || 0 }) }] : []; if (w.n === 'Торговка Марта' && lunch()) more.unshift({ t: 'Пообедать', icon: 'soup', f: () => { S.flags.lunch = S.day; S.inv.soup = (S.inv.soup || 0) + 1; G.ui.gain('soup', 1); sfx.pick(); G.save(); } }); talk(w.n, { say: w.say(), more });
}
const sail = () => S.flags.boat ? { t: 'Плыть на Пепельный остров', f: () => G.travel('ash', 'boat') } : { t: 'Починить лодку', f: () => G.ui.spend('Починить лодку', 'Дно пробито, но доски держат. С ней можно уплыть за горизонт.', BOAT, () => { S.flags.boat = 1; sfx.build(); G.addXp(60); G.save(); }, 't_build') };
export function campInteract(p) {
  if (fish.on) return; const q = sideInteract(p); if (q) return q; const e = dist2(...DOCK.end, p.x, p.z); if (e < 1.3) return sail(); let b = null, bd = 1; const near = (x, z, r, o) => { const d = dist2(x, z, p.x, p.z) / r; if (d < bd) { bd = d; b = o; } };
  for (const n of npcs) near(n.x, n.z, 2.5, n); near(folk.spot.x, folk.spot.z, 1.5, 1); near(CAMP.x + 2.9, CAMP.z - 6.7, 1.9, 2); if (fox?.R.obj.visible && fox.st !== 'eat') near(fox.x, fox.z, fox.st === 'wait' ? 2.6 : 1.7, 3); if (!b) return e < 3.2 ? sail() : undefined;
  if (b === 1) return { t: 'Порыбачить', f: () => { const F = S.stats.fish; fish.start({ x: folk.spot.x, z: folk.spot.z, a: 1.35, d: 5.4, sure: !F?.n }); } }; if (b === 2) return { t: 'Доска объявлений', f: board }; if (b === 3) return { t: fox.st === 'wait' ? 'Угостить лису' : 'Погладить лису', f: () => foxUse(p) }; return { t: 'Поговорить: ' + b.w.n, f: () => meet(b) };
}
// На костре лагеря тоже можно готовить: 'fire' рядом, если герой у огня или у котла Яры
export const campFire = () => { const p = G.player; return !!isle && isle.group.visible && (dist2(p.x, p.z, CAMP.x + FIRE[0], CAMP.z + FIRE[1]) < 4 || dist2(p.x, p.z, CAMP.x + POT[0], CAMP.z + POT[1]) < 3); };
