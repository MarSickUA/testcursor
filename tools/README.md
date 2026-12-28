# Инструменты

Игре для работы не нужны. Нужны, чтобы проверить её или поменять набор моделей.

## Проверка в браузере без экрана

```sh
python3 -m http.server 8099 &
OUT=/tmp/shots node tools/shot.js tools/play/story.js 8099 400 800
```

Нужен установленный Playwright с Chromium. Как писать свои сценарии: `docs/DEV.md`.

| Сценарий | Что проверяет |
|---|---|
| `tools/play/story.js` | путь от выбора героя до загрузки сохранения |
| `tools/play/quests.js` | все главные задания по очереди вместе с боями с боссами. `FROM=12 TO=17` пройдёт только часть |
| `tools/play/sides.js` | все поручения жителей: взять, выполнить, сдать. `ONLY=fox,letters` возьмёт только эти |
| `tools/play/fights.js` | враги локации против каждого оружия. `ZONE=isle`, `cave`, `crypt` или `ash`; `BOSS=alpha`, `queen`, `necro`, `guardian` или `wyvern` устроит бой с боссом |
| `node tools/play/touch.js 8099 390 844` | пальцы: ходьба, камера, кувырок, удар, вкладки рюкзака. Запускается сам, без `shot.js` |

`LOW=1` перед командой покажет картинку такой, какой её увидит слабый телефон.

## Артефакт claude.ai

`node tools/build-artifact.mjs` кладёт в `dist/` всё, что нужно артефакту. Модели там сжаты в `x.glb.json`: обычные `.glb` артефакт не отдаёт тем, кто открыл его по публичной ссылке, а сжатые ещё и втрое легче. Загрузчик (`src/assets.js`) понимает оба вида. Проверить папку: раздать её сервером и пустить любой сценарий с `CLAUDE=1`.

## Модели

Папка `assets/` уже готова. Полный набор собирается так:

1. В отдельной папке: `npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp` и копия `build-assets.mjs`.
2. Исходники (все CC0): `npm pack @nice2dev/assets-3d-games@1.1.0 @netforge/asset-library-files@0.2.0`, распаковать; KayKit Halloween Bits 1.0 с GitHub автора.
3. `node build-assets.mjs <nice2dev/package> <netforge/package> <halloween bits>/Assets/gltf <куда сложить>`
4. `node tools/prune-assets.mjs` покажет, какие модели и движения код не зовёт; с `--write` уберёт их. Полные наборы лежат в истории: `git checkout 64aca32 -- assets` вернёт их, потом снова шаг 4. Списки `docs/props.txt` и `docs/clips.txt` описывают полные наборы.

Имена предметов с размерами: `docs/props.txt`. Клипы и кости: `docs/clips.txt`.
