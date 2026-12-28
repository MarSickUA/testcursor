// Собирает папку игры для артефакта claude.ai: node tools/build-artifact.mjs [куда, по умолчанию dist]
// Всё копируется как есть, кроме моделей: x.glb становится x.glb.json (строка base64, внутри gzip), потому что .glb артефакт отдаёт не всем.
// Служебный работник (sw.js) в артефакте не запускается, его там нет.
import fs from 'fs'; import path from 'path'; import zlib from 'zlib';
const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.resolve(process.argv[2] || path.join(ROOT, 'dist'));
const walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = ['index.html', 'style.css', 'fx.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', ...['src', 'vendor', 'assets'].flatMap(walk)];
if (OUT === ROOT) throw new Error('Нужна отдельная папка, не сама игра');
for (const d of ['src', 'vendor', 'assets']) fs.rmSync(path.join(OUT, d), { recursive: true, force: true }); // только то, что сами и кладём
let was = 0, now = 0;
for (const f of files) {
  let b = fs.readFileSync(path.join(ROOT, f)), to = f; was += b.length; if (f.endsWith('.glb')) { b = Buffer.from(JSON.stringify(zlib.gzipSync(b, { level: 9 }).toString('base64'))); to += '.json'; }
  now += b.length; fs.mkdirSync(path.dirname(path.join(OUT, to)), { recursive: true }); fs.writeFileSync(path.join(OUT, to), b);
}
console.log(`${files.length} файлов, ${(was / 1048576).toFixed(1)} → ${(now / 1048576).toFixed(1)} МБ, папка ${path.relative(process.cwd(), OUT) || OUT}`);
