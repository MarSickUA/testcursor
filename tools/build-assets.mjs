// Собирает assets/ из свободных паков (CC0). Нужен только при смене набора моделей, самой игре не требуется.
// Как запустить: см. tools/README.md
//   node build-assets.mjs <папка пакета nice2dev> <папка пакета netforge> <папка kaykit-halloween-bits> <куда>
import fs from 'fs'; import path from 'path'; import sharp from 'sharp';
import { NodeIO, Document } from '@gltf-transform/core'; import { ALL_EXTENSIONS, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer'; import { dequantize, dedup, prune, weld, resample, quantize, unpartition } from '@gltf-transform/functions';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const [N2D, NET, HAL, OUT] = process.argv.slice(2), F = path.join(N2D, 'files'), Q = path.join(NET, 'library/lowpoly');
fs.mkdirSync(OUT, { recursive: true });
const kb = f => (fs.statSync(f).size / 1024).toFixed(0) + ' КБ';
const s2l = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, l2s = c => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055;

// ---------- картинки-палитры: цвет берём прямо в вершины
const texCache = {};
async function tex(file) { if (!texCache[file]) { const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true }); texCache[file] = { data, w: info.width, h: info.height }; } return texCache[file]; }
function sample(t, u, v) { // билинейно, в sRGB, как видит глаз
  u = (u - Math.floor(u)) * t.w - .5; v = (v - Math.floor(v)) * t.h - .5; const x = Math.floor(u), y = Math.floor(v), fx = u - x, fy = v - y, o = [0, 0, 0], X = q => Math.min(t.w - 1, Math.max(0, q)), Y = q => Math.min(t.h - 1, Math.max(0, q));
  for (const [a, b, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) { const i = (Y(y + b) * t.w + X(x + a)) * 3; for (let k = 0; k < 3; k++) o[k] += t.data[i + k] * w; } return o;
}
// COLOR_0: rgb в sRGB 0..255, альфа 255 = обычная поверхность, 0 = светится. Обратно в линейный цвет переводит src/assets.js
async function bake(prim, dir, doc) {
  const m = prim.getMaterial(), pos = prim.getAttribute('POSITION'), uv = prim.getAttribute('TEXCOORD_0'), n = pos.getCount(), out = new Uint8Array(n * 4), f = m ? m.getBaseColorFactor() : [1, 1, 1, 1], t = m?.getBaseColorTexture(), em = m ? m.getEmissiveFactor() : [0, 0, 0];
  const glow = Math.max(...em) > .05 || /glow|emiss/i.test(m?.getName() || ''), img = t ? await tex(path.join(dir, t.getURI())) : null, uvs = [0, 0];
  for (let i = 0; i < n; i++) { let c; if (img && uv) { uv.getElement(i, uvs); c = sample(img, uvs[0], uvs[1]).map((v, k) => l2s(s2l(v / 255) * f[k]) * 255); } else c = (glow && !t ? em : f).slice(0, 3).map(v => l2s(v) * 255); out.set(c.map(v => Math.max(0, Math.min(255, Math.round(v)))), i * 4); out[i * 4 + 3] = glow ? 0 : 255; }
  prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(out).setNormalized(true).setBuffer(doc.getRoot().listBuffers()[0]));
  for (const s of prim.listSemantics()) if (/TEXCOORD|TANGENT/.test(s)) prim.setAttribute(s, null);
}
const joinPrims = (doc, mesh, material) => { // все примитивы сетки в один: один вызов отрисовки
  const ps = mesh.listPrimitives(); if (ps.length > 1) { const sem = ps[0].listSemantics(); let nv = 0, ni = 0; for (const p of ps) { nv += p.getAttribute('POSITION').getCount(); ni += p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount(); }
    const buf = doc.getRoot().listBuffers()[0], np = doc.createPrimitive(), idx = new Uint32Array(ni); for (const s of sem) { const a0 = ps[0].getAttribute(s), sz = a0.getElementSize(), T = a0.getArray().constructor, arr = new T(nv * sz); let o = 0; for (const p of ps) { arr.set(p.getAttribute(s).getArray(), o); o += p.getAttribute(s).getArray().length; } np.setAttribute(s, doc.createAccessor().setType(a0.getType()).setArray(arr).setNormalized(a0.getNormalized()).setBuffer(buf)); }
    let o = 0, b = 0; for (const p of ps) { const c = p.getAttribute('POSITION').getCount(), ia = p.getIndices()?.getArray(); const k = ia ? ia.length : c; for (let i = 0; i < k; i++) idx[o + i] = b + (ia ? ia[i] : i); o += k; b += c; }
    np.setIndices(doc.createAccessor().setType('SCALAR').setArray(nv < 65535 ? new Uint16Array(idx) : idx).setBuffer(buf)); for (const p of ps) p.dispose(); mesh.addPrimitive(np); }
  for (const p of mesh.listPrimitives()) p.setMaterial(material);
};
// ---------- пачка статичных предметов в один файл: узел верхнего уровня = имя предмета
async function props(out, list) {
  const doc = new Document(); doc.createBuffer(); const scene = doc.createScene(), mat = doc.createMaterial('props'); let tris = 0;
  for (const [name, file, k = 1] of list) {
    const src = await io.read(file); await src.transform(dequantize()); const map = new Map();
    for (const me of src.getRoot().listMeshes()) for (const p of me.listPrimitives()) await bake(p, path.dirname(file), src);
    for (const me of src.getRoot().listMeshes()) joinPrims(src, me, null);
    const copyAcc = a => doc.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setNormalized(a.getNormalized()).setBuffer(doc.getRoot().listBuffers()[0]);
    const walk = n => { const o = doc.createNode(n.getName()).setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale()), me = n.getMesh(); if (me) { if (!map.has(me)) { const dm = doc.createMesh(me.getName()); for (const p of me.listPrimitives()) { const q = doc.createPrimitive().setMaterial(mat); for (const s of p.listSemantics()) q.setAttribute(s, copyAcc(p.getAttribute(s))); if (p.getIndices()) { q.setIndices(copyAcc(p.getIndices())); tris += p.getIndices().getCount() / 3; } dm.addPrimitive(q); } map.set(me, dm); } o.setMesh(map.get(me)); } for (const c of n.listChildren()) o.addChild(walk(c)); return o; };
    const root = doc.createNode(name); for (const n of src.getRoot().listScenes()[0].listChildren()) root.addChild(walk(n)); if (k !== 1) root.setScale([k, k, k]); scene.addChild(root);
  }
  await doc.transform(weld(), dedup(), prune({ keepLeaves: false, keepAttributes: true }), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8, pattern: /^(POSITION|NORMAL)$/ }), unpartition());
  const f = path.join(OUT, out); await io.write(f, doc); console.log(out, list.length, 'предметов', Math.round(tris), 'тр.', kb(f));
}
// ---------- скелетные персонажи: текстура меняется в игре, поэтому из файла её убираем
async function hero(out, file) {
  const doc = await io.read(file); for (const m of doc.getRoot().listMaterials()) { m.setBaseColorTexture(null).setEmissiveTexture(null); } for (const t of doc.getRoot().listTextures()) t.dispose(); await doc.transform(prune({ keepAttributes: true }), unpartition()); const f = path.join(OUT, out); fs.mkdirSync(path.dirname(f), { recursive: true }); await io.write(f, doc); console.log(out, kb(f));
}
// ---------- библиотека анимаций: общий скелет, выбранные клипы
async function anims(out, files, want) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(), nodes = new Map(); let got = [];
  for (const file of files) {
    const src = await io.read(file); await src.transform(dequantize());
    const walk = (n, parent) => { let o = nodes.get(n.getName()); if (!o) { o = doc.createNode(n.getName()).setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale()); nodes.set(n.getName(), o); parent.addChild(o); } for (const c of n.listChildren()) walk(c, o); };
    for (const n of src.getRoot().listScenes()[0].listChildren()) walk(n.getName().startsWith('rig') ? n.listChildren()[0] || n : n, scene);
    for (const a of src.getRoot().listAnimations()) { if (!want.includes(a.getName())) continue; got.push(a.getName()); const A = doc.createAnimation(a.getName());
      for (const ch of a.listChannels()) { const s = ch.getSampler(), T = nodes.get(ch.getTargetNode().getName()), cp = x => { const y = doc.createAccessor().setType(x.getType()).setBuffer(buf); const arr = new Float32Array(x.getCount() * x.getElementSize()), e = []; for (let i = 0; i < x.getCount(); i++) { x.getElement(i, e); arr.set(e, i * x.getElementSize()); } return y.setArray(arr); }; const S = doc.createAnimationSampler().setInput(cp(s.getInput())).setOutput(cp(s.getOutput())).setInterpolation(s.getInterpolation()); A.addSampler(S).addChannel(doc.createAnimationChannel().setSampler(S).setTargetNode(T).setTargetPath(ch.getTargetPath())); } }
  }
  const miss = want.filter(w => !got.includes(w)); if (miss.length) console.log('  нет клипов:', miss.join(', '));
  await doc.transform(resample({ tolerance: 4e-4 }), dedup()); shortQuats(doc); await doc.transform(prune({ keepLeaves: true }), unpartition()); const f = path.join(OUT, out); await io.write(f, doc); console.log(out, got.length, 'клипов', kb(f));
}
const shortQuats = doc => { doc.createExtension(KHRMeshQuantization); for (const a of doc.getRoot().listAnimations()) for (const s of a.listSamplers()) { const o = s.getOutput(); if (o.getType() !== 'VEC4' || o.getNormalized()) continue; const src = o.getArray(), d = new Int16Array(src.length); for (let i = 0; i < d.length; i++) d[i] = Math.round(Math.max(-1, Math.min(1, src[i])) * 32767); o.setArray(d).setNormalized(true); } };
// ---------- звери: плоские цвета материалов уходят в вершины, повторные клипы выбрасываем
async function beast(out, file, keep) {
  const doc = await io.read(file); await doc.transform(dequantize()); const root = doc.getRoot(); for (const e of root.listExtensionsUsed()) if (/meshopt/.test(e.extensionName)) e.dispose();
  for (const me of root.listMeshes()) for (const p of me.listPrimitives()) await bake(p, path.dirname(file), doc); const mat = doc.createMaterial('beast'); for (const me of root.listMeshes()) joinPrims(doc, me, mat);
  const seen = new Set(); for (const a of root.listAnimations()) { const n = a.getName().split('|').pop().replace(/^(Bat|Dragon)_/, ''); if (seen.has(n) || (keep && !keep.includes(n))) { a.dispose(); continue; } seen.add(n); a.setName(n); }
  for (const s of root.listTextures()) s.dispose(); await doc.transform(resample({ tolerance: 6e-4 }), weld(), dedup()); shortQuats(doc); await doc.transform(prune({ keepAttributes: true }), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeWeight: 8, pattern: /^(POSITION|NORMAL|WEIGHTS_0)$/ }), unpartition());
  const f = path.join(OUT, out); fs.mkdirSync(path.dirname(f), { recursive: true }); await io.write(f, doc); console.log(out, [...seen].join(' '), kb(f));
}

const W = n => [n, `${F}/kaykit-weapons/${n}.glb`], R = (n, k) => [n, `${F}/kaykit-resources/${n}.glb`, k], D = n => [n, `${F}/kaykit-dungeon/${n}.glb`], X = (n, k, as) => [as || n, `${F}/kaykit-hexagon/${n}.glb`, k], H = n => [n.replaceAll('_', '-'), `${HAL}/${n}.gltf`, .7];
const split = s => s.trim().split(/\s+/);
await props('weapons.glb', split(`sword-a sword-b sword-c sword-d sword-e sword-f sword-g sword-1handed sword-2handed sword-2handed-color axe-a axe-b axe-c axe-d axe-1handed axe-2handed hammer-a hammer-b hammer-c hammer-d spear-a spear-b halberd scythe dagger dagger-a dagger-b dagger-c
  bow-with-string bow-a-with-string bow-b-with-string bow-c-with-string arrow-bow arrow-a arrow-b arrow-c arrow-bow-bundle quiver staff staff-a staff-b staff-c staff-d druid-staff wand wand-a wand-b shield-a shield-b shield-c shield-d shield-round shield-round-color shield-badge-color shield-spikes-color shield-square-color
  spellbook-open spellbook-closed potion-medium-red potion-medium-blue potion-medium-green potion-medium-orange potion-large-red potion-large-blue potion-huge-red smokebomb engineer-wrench mug-full skeleton-axe skeleton-blade skeleton-crossbow skeleton-arrow skeleton-dagger skeleton-golem-axe skeleton-mace skeleton-scythe skeleton-shield-large-a skeleton-shield-large-b skeleton-shield-small-a skeleton-staff`).map(W));
await props('items.glb', [...split(`copper-nuggets copper-nugget-large iron-bar iron-bars iron-nuggets gold-bar gold-bars gold-nuggets stone-chunks-small stone-chunks-large stone-bricks-stack-small wood-log-a wood-log-b wood-log-stack wood-planks-stack-small wood-planks-stack-medium textiles-a textiles-b textiles-c textiles-stack-small
  food-apple-red food-berry-blue food-berry-orange food-basket-a-berries food-basket-b-berries food-cheese food-flour food-barrel-fish food-pile-small gem-large gem-medium gem-small gems-pile-small gems-chest gems-sack parts-cog parts-pile-small parts-pile-medium money-coins-stack-small money-single pallet-wood pallet-wood-covered-a`).map(n => R(n)),
  ...split('pickaxe pickaxe-gold coin coin-stack-small coin-stack-medium coin-stack-large key key-gold plate-food-a plate-food-b bucket chest chest-gold chest-large chest-large-gold barrel-large barrel-small barrel-small-stack keg box-large box-small box-stacked crates-stacked torch-lit torch-mounted bed-floor bed-frame table-medium table-long stool bench chair candle-lit candle-triple banner-red banner-blue banner-shield-red banner-shield-blue').map(D), ...split('bone_A bone_B skull').map(H)]);
await props('town.glb', [...split('building-docks building-tent building-blacksmith building-home-a building-home-b building-tavern building-market building-well building-windmill building-watchtower building-shipyard building-mine building-shrine building-workshop building-destroyed building-church building-archeryrange').map(n => X(n, 4.2)),
  ...split('ship boat boatrack anchor cart cart-merchant crate-a-big crate-b-big crate-long-a crate-long-b crate-long-c crate-open barrel sack haybale weaponrack target wheelbarrow flag fence-wood-straight fence-wood-straight-gate fence-stone-straight fence-stone-straight-gate trough trough-long ladder pallet bucket-water bucket-arrows cannon cannonball-pallet waterlily-a waterlily-b waterplant-a waterplant-b waterplant-c resource-lumber resource-stone tent').map(n => X(n, 4.2, n === 'tent' ? 'table-camp' : n))]);
await props('dungeon.glb', split(`wall wall-cracked wall-broken wall-arched wall-gated wall-archedwindow-gated wall-doorway wall-corner wall-corner-small wall-crossing wall-tsplit wall-endcap wall-half wall-half-endcap wall-pillar wall-shelves wall-inset wall-inset-candles wall-inset-shelves wall-window-open
  floor-tile-large floor-tile-large-rocks floor-tile-small floor-tile-small-broken-a floor-tile-small-broken-b floor-tile-small-weeds-a floor-tile-small-weeds-b floor-dirt-large floor-dirt-large-rocky floor-dirt-small-a floor-dirt-small-b floor-tile-big-grate floor-tile-big-grate-open floor-tile-big-spikes floor-tile-extralarge-grates floor-wood-large floor-wood-large-dark
  stairs stairs-wide stairs-walled pillar column barrier barrier-half barrier-column barrier-corner banner-red banner-blue banner-green banner-yellow banner-triple-red banner-triple-blue banner-shield-red banner-shield-yellow banner-thin-red banner-thin-blue
  barrel-large barrel-small barrel-small-stack keg box-large box-small box-stacked crates-stacked crate-small chest chest-gold chest-large chest-large-gold chest-mimic coin-stack-small coin-stack-medium coin-stack-large key key-gold candle-lit candle-thin-lit candle-triple torch-lit torch-mounted table-long table-long-broken table-medium table-medium-broken table-long-tablecloth table-round-medium chair stool bench bed-floor bed-frame
  bookcase-double bookcase-single shelf-large shelf-small-books shelf-small-candles book-brown book-tan bottle-a-green bottle-b-brown bottle-c-green plate-food-b plate-stack rubble-large rubble-half rocks rocks-small rocks-gold scaffold-frame-small scaffold-pillars-connected sword-shield sword-shield-gold sword-shield-broken trunk-large-b trunk-medium-a bucket-pickaxes`).map(n => [n, `${F}/kaykit-dungeon/${n}.glb`]).filter(([n, f]) => fs.existsSync(f) || console.log('  нет', n)));
await props('grave.glb', split('arch arch_gate bone_A bone_B bone_C candle candle_melted candle_triple coffin coffin_decorated crypt fence fence_broken fence_gate fence_pillar fence_pillar_broken floor_dirt_grave grave_A grave_A_destroyed grave_B gravemarker_A gravemarker_B gravestone lantern_hanging lantern_standing pillar plaque_candles post_lantern post_skull pumpkin_orange_jackolantern pumpkin_orange_small ribcage shrine_candles skull skull_candle tree_dead_large tree_dead_large_decorated tree_dead_medium tree_dead_small').map(H));

// Палитра 8×4 клетки. 256 точек хватает: это плавные переходы. face: откуда взять кожу, волосы и глаза (первые три клетки), чтобы доспех не менял лицо
async function palette(src, out, face) { let im = sharp(src).removeAlpha().resize(256, 256, { kernel: 'nearest' }); if (face) im = im.composite([{ input: await sharp(face).removeAlpha().resize(256, 256, { kernel: 'nearest' }).extract({ left: 0, top: 0, width: 96, height: 64 }).png().toBuffer(), left: 0, top: 0 }]); await im.png({ compressionLevel: 9, palette: false }).toFile(out); }
for (const h of ['ranger', 'rogue', 'knight', 'mage', 'barbarian', 'druid', 'engineer']) { await hero(`hero/${h}.glb`, `${F}/kaykit-adventurers/${h}.glb`); for (const s of ['', '_alt_A', '_alt_B', '_alt_C']) await palette(`${F}/kaykit-adventurers/${h}_texture${s}.png`, `${OUT}/hero/${h}${s.replace('_alt_', '-').toLowerCase()}.png`, s && `${F}/kaykit-adventurers/${h}_texture.png`); }
fs.mkdirSync(`${OUT}/mob`, { recursive: true }); for (const m of ['necromancer', 'skeleton-golem', 'skeleton-mage', 'skeleton-minion', 'skeleton-rogue', 'skeleton-warrior']) await hero(`mob/${m}.glb`, `${F}/kaykit-skeletons/${m}.glb`); for (const s of ['A', 'B']) await palette(`${F}/kaykit-skeletons/skeleton_texture_${s}.png`, `${OUT}/mob/skeleton-${s.toLowerCase()}.png`);
await hero('mob/barbarian-large.glb', `${F}/kaykit-adventurers/barbarian-large.glb`);
const am = s => split(s).map(x => `${F}/kaykit-animations/rig-${x}.glb`);
await anims('anim.glb', am('medium-general medium-movement-basic medium-movement-advanced medium-combat-melee medium-combat-ranged medium-simulation medium-tools medium-special'), split(`Idle_A Idle_B Hit_A Hit_B Death_A Death_B Interact PickUp Throw Use_Item Spawn_Ground Spawn_Air Running_A Running_B Walking_A Walking_C Jump_Full_Short Dodge_Forward Dodge_Backward Dodge_Left Dodge_Right Running_HoldingBow Running_Strafe_Left Running_Strafe_Right Walking_Backwards Sneaking
  Melee_1H_Attack_Chop Melee_1H_Attack_Jump_Chop Melee_1H_Attack_Slice_Diagonal Melee_1H_Attack_Slice_Horizontal Melee_1H_Attack_Stab Melee_2H_Attack_Chop Melee_2H_Attack_Slice Melee_2H_Attack_Spin Melee_2H_Attack_Spinning Melee_2H_Attack_Stab Melee_2H_Idle Melee_Blocking Melee_Block_Hit Melee_Dualwield_Attack_Chop Melee_Dualwield_Attack_Slice Melee_Unarmed_Attack_Kick Melee_Unarmed_Attack_Punch_A Melee_Unarmed_Idle
  Ranged_Bow_Aiming_Idle Ranged_Bow_Draw Ranged_Bow_Release Ranged_Bow_Idle Ranged_2H_Aiming Ranged_2H_Shoot Ranged_Magic_Raise Ranged_Magic_Shoot Ranged_Magic_Spellcasting Ranged_Magic_Spellcasting_Long Ranged_Magic_Summon Cheering Waving Sit_Floor_Idle Sit_Chair_Idle Lie_Idle Lie_StandUp Chop Chopping Pickaxe Pickaxing Hammer Hammering Dig Digging Work_A Working_A Fishing_Cast Fishing_Idle Fishing_Bite Fishing_Struggling Fishing_Reeling Fishing_Catch
  Skeletons_Awaken_Floor Skeletons_Awaken_Standing Skeletons_Death Skeletons_Death_Resurrect Skeletons_Idle Skeletons_Inactive_Floor_Pose Skeletons_Inactive_Standing_Pose Skeletons_Spawn_Ground Skeletons_Taunt Skeletons_Taunt_Longer Skeletons_Walking`));
await anims('anim-large.glb', am('large-general large-movement-basic large-movement-advanced large-combat-melee'), split('Idle_A Idle_B Hit_A Death_A Running_A Walking_A Dodge_Forward Dodge_Backwards Melee_1H_Slash Melee_1H_Stab Melee_2H_Attack Melee_2H_Idle Melee_2H_Slam Melee_Block_Attack Melee_Dualwield_Slash Melee_Dualwield_SlashCombo Melee_Unarmed_Idle Melee_Unarmed_Punch Melee_Unarmed_Smash'));
for (const b of ['wolf', 'fox', 'stag', 'deer']) await beast(`beast/${b}.glb`, `${Q}/${b}.glb`); for (const b of ['bat', 'wyvern']) await beast(`beast/${b}.glb`, `${Q}/${b}.glb`);
