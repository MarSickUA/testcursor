// Пишет в sw.js список файлов игры и версию (отпечаток содержимого). Запускать перед выкладкой: node tools/build-sw.mjs
import fs from 'fs'; import path from 'path'; import { createHash } from 'crypto';
const ROOT = path.resolve(import.meta.dirname, '..'), walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
const hash = L => { const h = createHash('sha256'); for (const f of L) h.update(f).update(fs.readFileSync(path.join(ROOT, f))); return h.digest('hex').slice(0, 10); };
const top = fs.readdirSync(ROOT).filter(f => /^(index\.html|manifest\.webmanifest|icon-.*\.png|.*\.css)$/.test(f)), code = [...top, ...walk('src').filter(f => f.endsWith('.js'))].sort(), heavy = [...walk('vendor'), ...walk('assets')].filter(f => !/\.txt$/.test(f)).sort();
// Что нужно, чтобы открылся первый остров; остальное докачается, когда игра уже идёт
const FIRST = /^vendor\/|^assets\/((weapons|items|town|anim)\.glb|hero\/ranger)/, first = heavy.filter(f => FIRST.test(f)), rest = heavy.filter(f => !FIRST.test(f)), f = path.join(ROOT, 'sw.js'), s = fs.readFileSync(f, 'utf8');
const out = s.replace(/^const CODE = .*$/m, `const CODE = 'маяк-код-${hash(code)}', HEAVY = 'маяк-модели-${hash(heavy)}';`).replace(/^const LIST = .*$/m, `const LIST = ${JSON.stringify(['./', ...code])};`).replace(/^const FIRST = .*$/m, `const FIRST = ${JSON.stringify(first)};`).replace(/^const REST = .*$/m, `const REST = ${JSON.stringify(rest)};`);
fs.writeFileSync(f, out); const mb = L => (L.reduce((n, x) => n + fs.statSync(path.join(ROOT, x)).size, 0) / 1048576).toFixed(1); console.log(`код ${code.length} файлов, ${mb(code)} МБ; сразу ${first.length}, ${mb(first)} МБ; потом ${rest.length}, ${mb(rest)} МБ`);
