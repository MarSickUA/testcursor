// Лагерь выживших: палатки, жители, разговоры, торговля, причал и лодка
import { THREE, G, clamp, damp, angDiff, rand, dist2 } from './core.js';
import { Batch, fadeMat, propMesh, propMat, prop } from './assets.js';
import { needRig, Rig } from './rig.js';
import { S, QUESTS, have, pay, give } from './data.js';
import { spark } from './fx.js';
import { sfx } from './audio.js';

export const CAMP = { x: 34, z: 78, h: 1.95 }, DOCK = { x: 0, z: 0, a: Math.PI / 2, hx: 4.15, hz: 1.02, y: .72, end: [0, 0] };
const BOAT = { wood: 40, ingot: 6, fiber: 20, hide: 6 }; let npcs = [], boat, fire = { x: CAMP.x, z: CAMP.z + .5 };

// say(): что житель скажет сейчас; shop: что продаёт
const WHO = [
  { id: 'cap', n: 'Капитан Бран', rig: 'giant', x: 2.6, z: -1.2, a: -.8, scale: .82, say: () => !S.flags.camp ? ['Живой! А мы уж решили, что море забрало всех.', 'Мачту снесло, когда погас маяк. Пока он тёмный, ни один корабль сюда не подойдёт.', 'Держись света. Ночью из леса выходят тенелапы, а на кладбище поднимаются мёртвые.'] : !S.flags.necro ? ['Мёртвых поднимает Король костей. Он сидит под старым кладбищем, к западу отсюда.', 'Возьми бинты и щит. И не стой в красных кругах.'] : !S.won ? ['Король пал? Тогда остался маяк. Свет разбудит Стража, так что готовься к драке.'] : !S.flags.boat ? ['На горизонте дым. Это Пепельный остров, там гнездо дракона.', 'Почини лодку у причала, и сможешь доплыть.'] : ['Попутного ветра. Возьми с собой еду и стрелы.'] },
  { id: 'eng', n: 'Мастер Гвин', rig: 'engineer', x: -5.2, z: -3.4, a: .9, say: () => [S.gear.pick < 2 ? 'Железо спрятано у горы: ищи рыжие жилы. Каменной кирки хватит.' : 'Хорошая кирка. Ей и обсидиан возьмёшь.'], shop: [['arrow', 10, 4], ['wood', 10, 5], ['stone', 10, 6], ['ingot', 1, 7]] },
  { id: 'her', n: 'Травница Яра', rig: 'druid', x: 4.4, z: 4, a: -2.2, say: () => ['Зелья варятся на костре: ягоды и капля эссенции. Или купи готовые.'], shop: [['potion', 1, 9], ['mpotion', 1, 8], ['bandage', 1, 4], ['berry', 5, 3]] },
];
export async function buildCamp(z) {
  const T = z.terrain, B = new Batch(30), put = (n, x, q, a = 0, s = 1, R, o) => { const X = CAMP.x + x, Q = CAMP.z + q; B.add(n, X, T.heightAt(X, Q), Q, a, s, o); if (R) z.colliders.add({ x: X, z: Q, r: R, h: 3 }); };
  await needRig('giant', 'engineer', 'druid');
  put('building-tent', -7.4, 3.6, 1.9, 1.05, 2.7); put('building-tent', 7.6, -5.4, -.7, 1, 2.6); put('cart-merchant', 8.4, 4.6, -2, .9, 1.5); put('building-blacksmith', -6.4, -7, .6, 1, 2.6); put('building-well', 1.4, -8.6, 0, .8, 1.1);
  for (const [n, x, q, a, r] of [['crate-a-big', 5.4, -8.2, .3, .5], ['crate-b-big', 6.5, -8.6, .9, .5], ['barrel', 5, -7.2, 0, .45], ['crate-long-a', 6.4, 7.2, .2, .6], ['crate-long-c', 4.6, 7.6, -.2, .6], ['resource-lumber', -10, -3, 1.4, .9], ['weaponrack', -3.6, -7.6, .2, .4], ['target', -11.4, 7.6, 2.2, .5], ['bucket-arrows', -9.8, 7.4, 0, .3], ['haybale', 10.6, -1, .4, .7], ['bench', 1.4, 2.4, .4, 0], ['bench', -2, -.8, 1.9, 0], ['resource-stone', -9.4, -9.4, .4, .9], ['flag', 0, -11.6, 0, .2], ['bucket-water', 2.9, -7.7, 0, .3]]) put(n, x, q, a, 1, r);
  const f = [0, 1, 2, 3, 4, 5, 6, 7].map(i => i * .785); for (const a of f) put('stone-chunks-small', Math.cos(a) * .6, .5 + Math.sin(a) * .6, a, .5); put('wood-log-stack', 0, .5, .6, .5); z.lamps.push({ x: fire.x, y: CAMP.h + 1.3, z: fire.z, c: '#ffa24a', p: 30, r: 16, fl: .12 }); z.colliders.add({ x: fire.x, z: fire.z, r: .7, h: .5 });
  // причал: от кромки воды в море
  let q = CAMP.z + 8; while (T.heightAt(CAMP.x + 2, q) > .55 && q < 135) q += .25; Object.assign(DOCK, { x: CAMP.x + 2, z: q + 3.3 }); DOCK.end = [DOCK.x, DOCK.z + 3]; B.add('building-docks', DOCK.x, DOCK.y - .02, DOCK.z, DOCK.a); B.build(z.group, fadeMat());
  boat = propMesh('boat'); boat.scale.setScalar(1.7); boat.position.set(DOCK.x + 2.3, .05, DOCK.z + 2.6); z.group.add(boat); z.spawns.boat = [DOCK.x, DOCK.z + 1.5, Math.PI]; z.spawns.camp = [CAMP.x - 1, CAMP.z + 5, Math.PI];
  for (const w of WHO) { const R = new Rig(w.rig, { scale: w.scale || 1 }), X = CAMP.x + w.x, Q = CAMP.z + w.z; R.obj.removeFromParent(); z.group.add(R.obj); R.obj.position.set(X, T.heightAt(X, Q), Q); R.loop('Idle_A'); z.colliders.add({ x: X, z: Q, r: .55, h: 2 }); npcs.push({ w, R, x: X, z: Q, rot: w.a, t: rand(5) }); }
}
export function enterCamp() { }
export function updateCamp(dt, time) {
  const p = G.player, near = p && !G.title ? dist2(p.x, p.z, CAMP.x, CAMP.z) : 0; if (Math.random() < dt * 30 && near < 45) spark(fire.x, CAMP.h + .4, fire.z, Math.random() < .5 ? '#ff7a1f' : '#ffb52e', { up: 1.7, v: .25, s: .62, l: .6 }); if (boat) { boat.position.y = Math.sin(time * 1.1) * .07 + .02; boat.rotation.set(Math.sin(time * .9) * .04, .25, Math.sin(time * 1.3) * .05); }
  if (near < 50) for (const n of npcs) { const d = p ? dist2(p.x, p.z, n.x, n.z) : 99, a = d < 5 && !G.title ? Math.atan2(p.x - n.x, p.z - n.z) : n.w.a; n.rot += angDiff(n.rot, a) * Math.min(1, dt * 4); n.R.obj.rotation.y = n.rot; n.R.update(dt); }
}
export function campInteract(p) {
  for (const n of npcs) if (dist2(n.x, n.z, p.x, p.z) < 2.6) return { t: 'Поговорить: ' + n.w.n, f: () => { if (n.R.has('Waving')) n.R.shot('Waving', { upper: true, speed: 1.3 }); G.ui.dialog(n.w.n, n.w.say(), n.w.shop ? [{ t: 'Торговать', f: () => G.ui.shop(n.w.n, n.w.shop) }] : [], () => { if (n.w.id === 'cap') S.flags.camp = 1; }); } };
  if (dist2(DOCK.end[0], DOCK.end[1], p.x, p.z) < 3.2) return S.flags.boat ? { t: 'Плыть на Пепельный остров', f: () => G.travel('ash', 'boat') } : { t: 'Починить лодку', f: () => G.ui.spend('Починить лодку', 'Дно пробито, но доски держат. С ней можно уплыть за горизонт.', BOAT, () => { S.flags.boat = 1; sfx.build(); G.addXp(60); G.save(); }) };
}
