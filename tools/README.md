# Инструменты

Игре для работы не нужны. Нужны, чтобы проверить её или поменять набор моделей.

## Проверка в браузере без экрана

```sh
python3 -m http.server 8099 &
OUT=/tmp/shots node tools/shot.js tools/play/story.js 8099 400 800
```

Нужен установленный Playwright с Chromium. `tools/play/story.js` проходит сюжет от выбора героя до загрузки сохранения, `tools/play/fights.js` ставит каждого врага против каждого оружия. Как писать свои сценарии: `docs/DEV.md`.

## Модели

Папка `assets/` уже готова. Полный набор собирается так:

1. В отдельной папке: `npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp` и копия `build-assets.mjs`.
2. Исходники (все CC0): `npm pack @nice2dev/assets-3d-games@1.1.0 @netforge/asset-library-files@0.2.0`, распаковать; KayKit Halloween Bits 1.0 с GitHub автора.
3. `node build-assets.mjs <nice2dev/package> <netforge/package> <halloween bits>/Assets/gltf <куда сложить>`
4. `node tools/prune-assets.mjs` покажет, какие модели и движения код не зовёт; с `--write` уберёт их. Если понадобилась убранная модель, пройти шаги 1-3 заново.

Имена предметов с размерами: `docs/props.txt`. Клипы и кости: `docs/clips.txt`.
