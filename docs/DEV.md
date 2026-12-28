# Как устроен «Последний маяк»

Мобильная 3D-игра в браузере: Three.js r170 (`vendor/`), обычные ES-модули, без сборщика. Открыл папку любым статическим сервером, и она работает.

## Правила

- Цель: дешёвый телефон на 30 кадрах, хороший на 60. В кадре не больше **150 вызовов отрисовки и 300 тысяч треугольников** (тени считаются тоже). Одинаковое рисуем инстансами или клеим в `Batch`.
- Не создавать объекты Three.js каждый кадр. Геометрии и материалы общие, лишнее освобождать (`dispose`).
- `G.low` = слабое устройство: меньше частиц и травы, без пост-обработки. Картинка обязана оставаться нормальной и там.
- Тексты для игрока на русском, коротко, без эмодзи. Комментарии в коде тоже на русском. Код плотный: одна мысль, одна строка.
- Старые сохранения должны загружаться всегда. Новое поле получает значение по умолчанию в `fresh()` (`data.js`) или живёт в `S.flags` / `S.side`.
- Игра открывается и как артефакт claude.ai: чужие адреса закрыты, `alert`, `confirm` и скачивания не работают, `localStorage` может бросить исключение. Всё грузится из своей папки по относительным путям.
- Файлы моделей `.glb` читает свой загрузчик (`assets.js`), стандартный GLTFLoader не нужен.

## Кто за что отвечает

| Файл | Что внутри |
|---|---|
| `src/main.js` | загрузка, ввод, камера, переходы между локациями, порядок обновления кадра |
| `src/core.js` | `G` (общий контекст), математика, шум, материал `mat()`, геометрия из примитивов `p()` + `merge()`, туман и тон |
| `src/assets.js` | загрузка наборов `need('town')`, предметы `prop()`, `propMesh()`, детали `part()`, склейка `Batch` |
| `src/rig.js` | персонажи со скелетом: `needRig()`, класс `Rig` |
| `src/zone.js` | описание локации, препятствия `Cols`, `heightAt`, `blocked` |
| `src/zones/*.js` | сами локации: `isle`, `crypt`, `ash` |
| `src/mobs.js` | враги, поведение `AI`, урон врагу `hitMob` |
| `src/bosses/*.js` | боссы, каждый через `defMob` |
| `src/combat.js` | снаряды `shoot`, стихии, заклинания, удары по площади `area`, `G.blast` |
| `src/player.js` | герой |
| `src/fx.js` | осколки `burst`, искры `spark`, цифры `text`, круги-предупреждения `ring`, лут `drop`, тряска `quake` |
| `src/vfx.js` | вид боя и магии, список вызовов в шапке файла |
| `src/lamps.js` | точечный свет: `zone.lamps`, `lamp()`, `flash()` |
| `src/sky.js`, `water.js`, `terrain.js`, `grass.js`, `flora.js`, `nodes.js` | природа |
| `src/builds.js`, `src/props.js`, `src/camp.js` | постройки игрока, сундуки, лагерь |
| `src/ui.js`, `index.html`, `style.css` | интерфейс |
| `src/weather.js`, `src/life.js` | погода и мелкая живность |
| `src/side.js` | побочные задания |
| `src/audio.js` | звук, целиком синтезируется |
| `src/data.js` | предметы, баланс, рецепты, задания, сохранение |

## Локация

```js
import { defZone } from '../zone.js';
defZone({
  id: 'crypt', name: 'Склеп', sub: 'Подпись при входе', outdoor: false, sky: 'crypt', far: 46,
  cam: { pitch: .82, dist: 9 },              // камера при входе, необязательно
  spawns: { start: [0, 6, Math.PI] },        // точки входа [x, z, угол]
  places: { crypt: [0, -7], exit: [0, 8] },  // куда показывает метка задания (ключ at в QUESTS); exit = если цель в другой локации
  heightAt: (x, z) => 0,                     // высота пола, зовётся тысячи раз за кадр
  async build(progress) {                    // один раз, при первом входе. Долгую работу дробить: await new Promise(r => setTimeout(r))
    await Promise.all([need('dungeon'), needRig('minion')]); progress(.5);
    // this.group      сюда всё, что видно
    // this.colliders.add({x, z, r}) или {x, z, hx, hz, a}; h: высота, wall: true = держит снаряды и взгляд, off: true = временно нет
    // this.lamps.push({x, y, z, c: '#ffa050', p: яркость 10..40, r: радиус, fl: мерцание 0..1})
    // addChest(this, {id: 'crypt:имя', x, z, a, kind: 'chest-gold', loot: {coin: 10}, lock: 'флаг', need: 'Нужен ключ', f() {}})
  },
  enter(at) {}, leave() {}, update(dt, time) {}, // update зовётся каждый кадр
  spawner(dt) {},                            // появление врагов, каждый кадр
  interact(p) {},                            // вернуть {t: 'Подпись кнопки', f() {}} или undefined
  canBuild: (x, z) => false,
});
```

- Перейти: `G.travel('ash', 'boat')`. Врагов и снаряды при этом убирает сам движок, поэтому живые враги заново ставятся в `enter()`. Что уже убито навсегда, помнить в `S.flags`.
- Уличная локация создаёт `this.terrain = new Terrain({size, height, paint, mask})`, `await terrain.build(this.group, progress)`, `this.map = {size, px: T.px, ts: T.ts}` и `this.field = new Field(this)` для ресурсов (`field.add(kind, x, z, размер, поворот)`, в конце `field.build()`). Свои виды ресурсов: дописать в `KIND` и `NODE_GEO` из своего файла.
- `water`: три цвета моря, `grass: 0` убирает траву, `dust(p)`: цвет пыли из-под ног, `rest(p)`: можно ли присесть.
- `look: { bloom, thr, vig, sat, rays, tint }`: пост-обработка этой локации.
- Палитра неба: `defSky('ash', [...])` из `sky.js`.
- Угол поворота: 0 смотрит в +z, вперёд это `(sin a, cos a)`. Модели и сундуки «лицом» к +z.

## Враг и босс

```js
defMob('necro', {
  n: 'Король костей', boss: true, rig: 'necromancer', k: 1.4, c: HUM, hp: 1800, dmg: 22, spd: 3, r: .8, h: 3, see: 99, range: 12, wind: .8, cd: 1.6, xp: 300, und: true, fx: '#8affc8',
  shot: { kind: 'bone', v: 13, y: 2 }, loot: [['soul', 1, 1]],
  init(m) {}, onWake(m) {}, die(m) {}, end(m) {},
  ai(m, d, dt, time) {},   // d: расстояние до героя
});
const m = spawnMob('necro', x, z, { sleep: 7, home: [x, z], far: 200, stay: true, elite: false, hp: 1, dmg: 1, rise: true });
```

Полезное: `move(m, x, z, скорость, dt)`, `face(m, x, z, 6, dt)`, `windup(m, {c: 'клип', i: секунда удара в клипе}, замах)`, `fireShot(m, {a, mul, home, kind})`, `sees(m, d)`, `m.R.shot('клип', {speed, from, to, hold, upper, loop})`, `m.R.loop()`, `m.immune = true`, `m.st = 'chase' | 'wind' | 'hit' | 'stun' | ...`, `m.t` = время в состоянии, `m.cd` = пауза до атаки. Удар по герою: `G.hurt(урон, откудаX, откудаZ, m)`, по площади: `ring(x, z, r, время, цвет, (x, z) => G.blast(x, z, r, урон, 'slam'))`. Каждая атака босса сначала показывает предупреждение не короче 0,7 секунды.

Пример целиком: `src/bosses/guardian.js`. Показать босса: `await G.cine({x, z, y, dist, pitch, yaw, t})`. Название крупно: `G.ui.title('Имя', 'подпись')`.

Кто есть кто среди скелетов: `MODELS` в `rig.js`. Список клипов и костей: `docs/clips.txt`. Предметы с размерами: `docs/props.txt`.

## Интерфейс из кода игры

`G.ui.toast(текст)`, `G.ui.title(имя, подпись)`, `G.ui.dialog(кто, [реплики], [{t, f}], done)`, `G.ui.spend(заголовок, текст, {wood: 5}, f)`, `G.ui.shop(кто, [[предмет, сколько, цена]])`, `G.ui.modal(html, (dataset, кнопка) => false чтобы не закрывать)`.

## Звук

`sfx.имя()`. Незнакомое имя просто молчит, поэтому имя можно вписать раньше, чем появится звук.

## Проверка

```sh
python3 -m http.server 8101 &                          # из папки игры, порт свой
OUT=/куда/картинки node tools/shot.js tools/play/story.js 8101 400 800
```

`tools/shot.js` открывает игру с `?dev` в Chromium без экрана, останавливает настоящее время и отдаёт сценарию `{ p: страница Playwright, snap(имя): снимок, sim(сек): прожить столько секунд, travel(id, at) }`. В режиме `?dev` в окне лежат `G, D (данные, D.S = сохранение), mobs, spawnMob, enter, zones, zone(), vfx, env, look, B, W, MOBS`. Готовые сценарии: `tools/play/story.js` (сюжет от выбора героя до загрузки сохранения) и `tools/play/fights.js` (каждый враг против каждого оружия). Помощники бота: `tools/play/lib.js`.
