// Заставка: советы во время загрузки и выбор героя. Герой живой: стоит на тропе к маяку, его можно листать пальцем
import { THREE, G, U, geo, p, mesh, mat, clamp, damp, rand } from './core.js';
import { heightAt } from './zone.js';
import { S, HEROES, GEAR, ITEMS, give, maxHp, maxMp } from './data.js';
import { Rig, needRig, rigReady } from './rig.js';
import { propMat, prop } from './assets.js';
import { updateSky } from './sky.js';
import { updateGrass } from './grass.js';
import { lamp, dropLamp } from './lamps.js';
import { spark } from './fx.js';
import { sfx, initAudio } from './audio.js';
import { $, icons, svg, src, set } from './ui-kit.js';
import { arm, faceReady } from './ui-snap.js';

export const TIPS = [
  'Кувырок в последний миг замедляет время, а следующий удар выходит двойным.', 'Враг краснеет перед ударом. Самое время уйти в сторону.', 'У костра раны затягиваются быстрее.', 'Потяни кнопку удара в сторону, чтобы прицелиться самому.', 'Лёд замораживает с трёх попаданий, а молния прыгает по соседям.', 'Нежить боится света: он бьёт её вдвое больнее.',
  'В шалаше можно проспать ночь. А ещё в нём просыпаются после смерти.', 'Шипы у ворот берегут бинты.', 'Сырое мясо едят только с отчаяния. Пожарь его у костра.', 'Два пальца на экране приближают и отдаляют камеру.', 'Жители лагеря платят за помощь монетами и зельями.', 'Стрела попала, но не сломалась? Подбери её.', 'Рыба клюёт у причала. Главное, не спугнуть.',
];
// Пока идёт загрузка, вместо подзаголовка мелькают советы. Если запуск сорвался, main.js пишет сюда причину: не трогаем
{ const p = $('#start p'), old = p.textContent; let i = Math.random() * TIPS.length | 0; const next = () => { if (G.failed || !$('#menu').hidden) { if (!G.failed) p.textContent = old; return; } p.textContent = TIPS[i++ % TIPS.length]; setTimeout(next, 3600); }, watch = () => { if (G.failed) return; if (!$('#menu').hidden) p.textContent = old; else setTimeout(watch, 200); }; setTimeout(next, 1100); watch(); }

const PI = Math.PI, IDS = Object.keys(HEROES), AT = { x: 61.4, z: -9.6, a: 0 }, TOD = .562;
// Что в руках на смотринах, каким движением здоровается, пара слов о себе
const ARMS = { ranger: ['bow', 'bow-with-string'], knight: ['sword', 'sword-1handed', 'shield-round'], mage: ['staff', 'staff-a'], barbarian: ['axe', 'axe-2handed'], rogue: ['sword', 'dagger', 'dagger'], druid: ['staff', 'druid-staff'], engineer: ['axe', 'engineer-wrench'] };
const HELLO = { ranger: ['Ranged_Bow_Draw', { to: 1.2 }], knight: ['Melee_1H_Attack_Slice_Diagonal'], mage: ['Ranged_Magic_Raise'], barbarian: ['Cheering'], rogue: ['Melee_Dualwield_Attack_Slice'], druid: ['Ranged_Magic_Spellcasting_Long'], engineer: ['Waving'] };
const BIO = {
  ranger: 'Вырос в лесу и до сих пор здоровается с деревьями. Деревья молчат, но ему хватает.', knight: 'Поклялся защищать маяк. Маяк погас, клятва осталась.', mage: 'Искала тишину для опытов. Нашла остров, где ночью кто-то воет.', barbarian: 'Не проиграл ни одной драки. Одну переспорил.', rogue: 'Говорит, что на остров попал случайно. Карта в кармане говорит другое.', druid: 'Знает сорок трав от простуды и одну от скуки.', engineer: 'Починит всё, что горит, шумит или тонет. Обычно сам же и ломает.',
};
let on = false, cur = 0, rig = null, turn = 0, spin = 0, tok = 0, light = null, base = null, cb = null, dx0 = null, size = '', back = 0; const cam = new THREE.Vector3(), look = new THREE.Vector3();

export function heroes(f) {
  if (on) return; on = true; cb = f; cur = Math.max(0, IDS.indexOf(S.hero)); document.body.classList.add('pick'); back = { x: G.player.x, z: G.player.z }; G.player.place(AT.x, AT.z); AT.y = heightAt(AT.x, AT.z);
  const h = $('#heroes'); h.innerHTML = `<h2>Кто ты?</h2><button class="x back" data-back="1" aria-label="Назад">${svg('left')}</button><button class="rnd ar p" data-d="-1" aria-label="Предыдущий герой">${svg('left')}</button><button class="rnd ar n" data-d="1" aria-label="Следующий герой">${svg('right')}</button><div class="panel" id="hcard"><div id="faces">${IDS.map((k, i) => `<button data-k="${k}" data-i="${i}" aria-label="${HEROES[k].n}"><img alt=""></button>`).join('')}</div><h3></h3><p class="trait"></p><p class="bio"></p><div class="chips"></div><button class="act go" data-go="1">В путь</button></div>`; h.hidden = false;
  h.onclick = e => { const b = e.target.closest('button'); if (!b) return; initAudio(); const d = b.dataset; if (d.go) return start(); if (d.back) return leave(); sfx.ui(); if (d.d) pickHero(cur + +d.d, +d.d); if (d.i) pickHero(+d.i, Math.sign(d.i - cur)); };
  h.onpointerdown = e => { if (!e.target.closest('button,#hcard')) { dx0 = e.clientX; h.setPointerCapture?.(e.pointerId); } }; h.onpointermove = e => { if (dx0 === null) return; spin = (e.clientX - dx0) * .012; }; h.onpointerup = h.onpointercancel = e => { if (dx0 === null) return; const d = e.clientX - dx0; dx0 = null; if (Math.abs(d) > innerWidth * .2) pickHero(cur + (d < 0 ? 1 : -1), d < 0 ? 1 : -1); };
  stage(); G.titleCam = view; pickHero(cur, 1); (async () => { for (const k of IDS) { try { const u = await faceReady(k); if (on) src($(`#faces [data-k=${k}] img`), u); } catch { /* без портрета */ } } })();
}
// Немного обстановки вокруг: каменный круг с латунной розой ветров под ногами, фонарь, поклажа
function stage() {
  if (!base) { base = new THREE.Group(); const { cyl, tor, oct } = geo; base.add(mesh([p(cyl(1.3, 1.42, .3, 26), '#6f6c78', [0, -.02, 0], [0, 0, 0], [1, 1, 1], { top: '#b9b2b6' }), p(tor(1.1, .03), '#e6b04c', [0, .13, 0], [PI / 2, 0, 0]), ...[0, 1, 2, 3].map(i => p(oct(1), i % 2 ? '#c98f35' : '#ffd77a', [0, .13 - (i % 2) * .004, 0], [0, i * PI / 4, 0], [i % 2 ? .1 : .15, .016, i % 2 ? .62 : .98]))], mat({ rim: .6 }))); const put = (n, x, z, a, s = 1) => { try { const o = new THREE.Mesh(prop(n), propMat()); o.position.set(x, heightAt(AT.x + x, AT.z + z) - AT.y, z); o.rotation.y = a; o.scale.setScalar(s); o.castShadow = o.receiveShadow = true; base.add(o); } catch { /* набора нет */ } }; put('post-lantern', 2, -.9, -2.4); put('barrel', 2.5, .2, .4); put('crate-a-big', 2.9, -1.2, .7); put('sack', 2.1, .9, 1.2); put('anchor', -2.2, -.9, .5, 1.1); }
  base.position.set(AT.x, AT.y, AT.z); G.scene.add(base); light = lamp({ x: AT.x + 1.6, y: AT.y + 1.9, z: AT.z + .1, c: '#ffb566', p: 9, r: 9, fl: .08 });
}
async function pickHero(i, dir = 1) {
  cur = (i + IDS.length) % IDS.length; const k = IDS[cur], H = HEROES[k], t = ++tok; for (const b of document.querySelectorAll('#faces button')) b.classList.toggle('on', +b.dataset.i === cur); set($('#hcard h3'), H.n); set($('#hcard .trait'), H.d); set($('#hcard .bio'), BIO[k] || '');
  $('#hcard .chips').innerHTML = Object.entries(H.start).map(([q, n]) => `<span class="chip"><img src="${icons[GEAR[q] ? q + n : q] || ''}" alt="">${GEAR[q] ? GEAR[q][n].n : `${ITEMS[q]} ×${n}`}</span>`).join(''); if (!rigReady(k)) try { await needRig(k); } catch { return; } if (t !== tok || !on) return;
  rig?.dispose(); rig = new Rig(k, { rim: 1.3 }); if (ARMS[k]) arm(rig, ...ARMS[k]); G.scene.add(rig.obj); rig.obj.position.set(AT.x, AT.y + .13, AT.z); size = ''; rig.loop('Idle_A'); turn = dir * 1.5; spin = 0; const [c, o] = HELLO[k] || ['Waving']; if (rig.has(c)) rig.shot(c, { fade: .12, out: .3, speed: 1.15, ...o }); spark(AT.x, AT.y + .5, AT.z, '#ffe2a0', { n: 22, v: 1.6, up: 2.2, s: .22, l: .8, spread: .5 }); sfx.pick();
}
function start() { const k = IDS[cur], H = HEROES[k]; S.hero = k; for (const q in H.start) if (GEAR[q]) S.gear[q] = Math.max(S.gear[q], H.start[q]); else give(q, H.start[q]); if (H.start.bow || H.start.staff) S.weapon = H.start.bow ? 'bow' : 'staff'; S.hp = maxHp(); S.mp = maxMp(); sfx.craft(); if (rig?.has('Cheering')) rig.shot('Cheering', { fade: .12 }); $('#heroes').hidden = true; cb?.(); }
function leave() { sfx.ui(); endTitle(); document.body.classList.remove('pick'); }
// Убрать всё, что стояло на заставке. Зовётся и при входе в игру
export function endTitle() { if (!on) return; on = false; tok++; rig?.dispose(); rig = null; base?.removeFromParent(); if (light) dropLamp(light); light = null; G.titleCam = null; $('#heroes').hidden = true; $('#heroes').innerHTML = ''; document.body.classList.remove('pick'); G.camera.clearViewOffset(); size = ''; U.uPd.value = 10; if (G.title) G.player.place(back.x, back.z); dispatchEvent(new Event('resize')); }

// Камера смотрит на героя так, чтобы он целиком стоял на свободном от карточки месте, а за плечом был маяк
let F = { d: 5, ox: 0, oy: 0 }; function view(dt) {
  const C = G.camera, w = innerWidth, h = innerHeight, port = w < h, L = G.lh ? G.lh.position : { x: 84, z: -34 }, k = w + 'x' + h, H = 2.75;
  if (size !== k) { const r = $('#hcard').getBoundingClientRect(); if (r.height) { size = k; const fov = port ? 46 : 40, top = port ? 58 : 16, bot = port ? r.top - 26 : h - 12, room = Math.max(120, bot - top); C.fov = fov; F.d = clamp(H * h / room / 2 / Math.tan(fov / 114.6), 4.4, 8.4); F.oy = h / 2 - (top + bot) / 2; F.ox = port ? 0 : w / 2 - r.left / 2; C.setViewOffset(w, h, F.ox, F.oy, w, h); C.updateProjectionMatrix(); } }
  const a = Math.atan2(AT.x - L.x, AT.z - L.z) + (port ? .15 : .3); cam.set(AT.x + Math.sin(a) * F.d, AT.y + 1.5, AT.z + Math.cos(a) * F.d); cam.y = Math.max(cam.y, heightAt(cam.x, cam.z) + .6); C.position.copy(cam); look.set(AT.x, AT.y + H / 2, AT.z); C.lookAt(look); AT.a = a; U.uPd.value = 0;
}
export function titleFrame(dt, time) {
  if (!on) return; updateSky('isle', TOD, AT.x, AT.y, AT.z, 240); updateGrass(AT.x, AT.y, AT.z); if (!rig) return; turn = damp(turn, 0, 6, dt); if (dx0 === null) spin = damp(spin, 0, 3, dt); rig.obj.rotation.y = AT.a - .12 + turn + spin; rig.obj.scale.setScalar(clamp(1 - Math.abs(turn) * .12, .6, 1)); rig.update(dt); if (Math.random() < dt * 5) spark(AT.x + rand(-3, 3), AT.y + rand(.3, 2.4), AT.z + rand(-3, 3), '#ffe9a8', { v: .3, up: .3, s: .09, l: 2.4 });
}
