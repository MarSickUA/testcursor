// Рыбалка: заброс, поклёвка, вываживание, показ улова. Мир вокруг живёт, герой стоит на месте
import { THREE, G, clamp, damp, lerp, angDiff, rand, geo, p as pr, merge, mat } from './core.js';
import { S, give } from './data.js';
import { fishParts } from './models.js';
import { spark, burst, buzz } from './fx.js';
import { vfx } from './vfx.js';
import { env } from './sky.js';
import { sfx } from './audio.js';
import { $, set } from './ui-kit.js';

// w: вес от и до, кг; k: резвость (скорость стрелки); zone: ширина зелёного; hits: сколько раз попасть; odds: частота; c: спина и брюхо; fish: сколько рыбы в рюкзак
const FISH = [
  { n: 'Плотва', w: [.2, .7], k: .5, zone: .3, odds: 30, c: ['#5d7f8f', '#dfeef2'], fish: 1 }, { n: 'Окунь', w: [.4, 1.6], k: .72, zone: .26, odds: 26, c: ['#4d7a35', '#f2e2a8'], fish: 1 },
  { n: 'Камбала', w: [.8, 3.4], k: .62, zone: .23, odds: 16, c: ['#8a6a45', '#f0dcc0'], fish: 2 }, { n: 'Тунец', w: [6, 21], k: 1.12, zone: .19, hits: 4, odds: 8, c: ['#24477e', '#cfe0f2'], fish: 4, big: 1.5 },
  { n: 'Лунная рыба', w: [1, 4], k: .95, zone: .21, odds: 14, c: ['#6b52d8', '#c9f4ff'], fish: 1, night: true, glow: true, loot: { essence: 2, crystal: 1 } },
  { n: 'Старый сапог', w: [.6, .9], k: .2, zone: .4, hits: 1, odds: 6, boot: true, loot: { hide: 1 } }, { n: 'Сундучок с монетами', w: [3, 6], k: .45, zone: .27, odds: 5, chest: true, loot: { coin: 14, potion: 1 } },
];
const PI = Math.PI, { cyl, sph, tor, box: bx } = geo; let m, rodG, st = '', t = 0, T = 0, box, dial, rod, bob, line, prey, at, o = {}, cur = FISH[0], ang = 0, dir = 1, spd = 0, a0 = 0, a1 = 0, pips = 0, miss = 0, hp0 = 0, nib = 0; const tip = new THREE.Vector3(), fly = new THREE.Vector3(), land = new THREE.Vector3(), v = new THREE.Vector3(), v2 = new THREE.Vector3();
// Удочка общая: такая же у рыбака на причале (camp.js). Держат за нижний конец, леса идёт с верхнего
export const ROD = 2.05; export const rodGeo = () => rodG ??= merge([pr(cyl(.012, .03, ROD, 7), '#7a4a24', [0, ROD / 2 - .15, 0], [0, 0, 0], [1, 1, 1], { top: '#e8c48a' }), pr(cyl(.04, .045, .34, 8), '#3f2a1c', [0, -.02, 0]), pr(cyl(.07, .07, .07, 12), '#d9a441', [.07, .16, 0], [0, 0, PI / 2]), pr(cyl(.012, .012, .12, 6), '#8f8a90', [.13, .2, 0]), ...[.6, 1.1, 1.6].map(y => pr(tor(.028, .008), '#d9a441', [0, y, .03]))]);
export const bobGeo = () => merge([pr(sph(.1, 12, 8), '#fff6e0', [0, 0, 0], [0, 0, 0], [1, .9, 1], { top: '#ff4a34' }), pr(cyl(.014, .014, .18, 5), '#3f2a1c', [0, .14, 0])]);
export function lineMesh(n = 13) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#eef6ff', transparent: true, opacity: .75 })); l.frustumCulled = false; return l; }
export function sag(l, a, b, k) { const P = l.geometry.attributes.position, N = P.count - 1; for (let i = 0; i <= N; i++) { const q = i / N; P.setXYZ(i, a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q - Math.sin(q * PI) * k, a.z + (b.z - a.z) * q); } P.needsUpdate = true; }

const say = s => set($('.tip', box), s), go = s => { st = s; t = 0; box.classList.toggle('bite', s === 'bite'); dial.hidden = $('.pips', box).hidden = s !== 'reel'; }, clip = (n, q = {}) => G.player.rig.shot(n, { fade: .15, ...q });
const zone = () => { a1 = clamp(cur.zone * 360 - pips * 12, 38, 144); a0 = (ang + dir * rand(110, 230) + 720) % 360; dial.style.setProperty('--a0', a0 + 'deg'); dial.style.setProperty('--a1', a1 + 'deg'); };
const splash = (n = 10) => { spark(bob.position.x, .12, bob.position.z, '#e8fbff', { n, v: 1.3, up: 2.4, s: .16, l: .5, g: 8 }); sfx.splash(); }, drop3 = () => { prey?.removeFromParent(); prey?.geometry.dispose(); prey = null; };
function choose() { const L = FISH.filter(f => (!f.night || env.night > .5) && (!o.sure || f.fish)); let r = rand(L.reduce((s, f) => s + f.odds, 0)); return L.find(f => (r -= f.odds) <= 0) || L[0]; }

export const fish = {
  on: false,
  // q: {x, z: где стоять, a: куда смотреть, d: дальность заброса, sure: только рыба, end(): после рыбалки}
  start(q) {
    const p = G.player; if (this.on) return; this.on = true; o = q; at = { x: q.x, z: q.z, a: q.a }; hp0 = S.hp; box = $('#fish'); box.hidden = false; box.innerHTML = '<div class="tip"></div><div class="pips" hidden></div><div class="dial" hidden><i></i><b>Тяни!</b></div><button class="act">Хватит</button>'; dial = $('.dial', box); box.onpointerdown = e => { if (e.target.closest('.act')) return; this.tap(); }; $('.act', box).onclick = () => { sfx.ui(); this.stop(); };
    document.body.classList.add('fishing'); G.releaseInput(); m ??= mat({ rim: 1.4, glow: 1.4 }); p.drawing = false; p.held = 'удочка'; for (const b of p.back || []) b.visible = false; p.rig.hold('l', null); rod = p.rig.hold('r', new THREE.Mesh(rodGeo(), m), { rot: [.5, 0, 0] }); bob ??= new THREE.Mesh(bobGeo(), m); line ??= lineMesh(); G.scene.add(bob, line); bob.visible = line.visible = false; this.cast();
  },
  stop() { if (!this.on) return; this.on = false; st = ''; box.hidden = true; box.innerHTML = ''; document.body.classList.remove('fishing'); bob.removeFromParent(); line.removeFromParent(); drop3(); const p = G.player, c = G.cam; p.rig.stopShot(.2); p.held = ''; p.at = p.rollT = 9; p.atEnd = .4; p.equip(); c.pitch = .52; c.dist = 10; G.ui.refresh(); G.save(); o.end?.(); },
  cast() { drop3(); go('cast'); say('Заброс'); clip('Fishing_Cast', { speed: 1.25 }); const d = (o.d || 5.5) + rand(-.6, 1); land.set(at.x + Math.sin(at.a) * d + rand(-.6, .6) * Math.cos(at.a), .02, at.z + Math.cos(at.a) * d + rand(-.6, .6) * Math.sin(at.a)); },
  tap() {
    if (st === 'wait') { if (t < .5) return; say('Рано! Спугнёшь'); T = t + rand(1.6, 3); nib = 0; sfx.no(); }
    else if (st === 'bite') { splash(16); buzz(30); pips = miss = 0; ang = 0; dir = 1; spd = 130 + cur.k * 130; $('.pips', box).innerHTML = '<i></i>'.repeat(cur.hits || 3); go('reel'); zone(); say(cur.big ? 'Ого, какая! Жми на зелёном' : 'Жми, когда стрелка на зелёном'); clip('Fishing_Reeling', { loop: true }); }
    else if (st === 'reel') { const q = ((ang - a0) % 360 + 360) % 360, ok = q < a1 + 6 || q > 354; dial.classList.remove('ok', 'bad'); void dial.offsetWidth; dial.classList.add(ok ? 'ok' : 'bad'); if (ok) { box.querySelectorAll('.pips i')[pips].className = 'f'; pips++; spd *= 1.12; dir *= -1; buzz(20); sfx.pick(); splash(8); if (pips >= (cur.hits || 3)) this.catch(); else zone(); } else { miss++; sfx.no(); buzz(60); if (miss > 1) { say('Сорвалась!'); go('lost'); clip('Fishing_Idle', { loop: true }); } else say('Мимо. Ещё раз, спокойно'); } }
    else if (st === 'show' && t > 1.1 || st === 'lost' && t > .5) this.cast();
  },
  catch() {
    const f = cur, w = +(f.w[0] + (f.w[1] - f.w[0]) * Math.random() ** 1.7).toFixed(1), F = S.stats.fish ??= { n: 0, best: 0, name: '' }, rec = !!f.fish && w > F.best; if (f.fish) F.n++; if (rec) { F.best = w; F.name = f.n; } if (f.fish) { give('fish', f.fish); G.ui.gain('fish', f.fish); G.onGain?.('fish', f.fish); } for (const k in f.loot || {}) { give(k, f.loot[k]); G.ui.gain(k, f.loot[k]); } G.addXp(6 + (f.big ? 20 : 0) + (f.night ? 12 : 0));
    go('show'); clip('Fishing_Catch', { fade: .1, hold: true }); burst(bob.position.x, .1, bob.position.z, '#e8fbff', 18, 3.6, .08); splash(20); sfx.level(); buzz(80); bob.visible = line.visible = false; say('Нажми, чтобы забросить ещё'); G.ui.title(f.n, `${String(w).replace('.', ',')} кг${rec ? '. Новый рекорд' : ''}`);
    prey = new THREE.Mesh(merge(f.boot ? [pr(cyl(.13, .15, .42, 9), '#5a3a26', [0, .1, 0], [0, 0, 0], [1, 1, 1], { top: '#8a5c3a' }), pr(sph(.17, 10, 7), '#5a3a26', [.14, -.12, 0], [0, 0, 0], [1.5, .7, .95], { top: '#8a5c3a' })] : f.chest ? [pr(bx(.6, .36, .4, .05), '#7a4a26', [0, 0, 0], [0, 0, 0], [1, 1, 1], { top: '#c98a48' }), pr(bx(.14, .4, .44, .03), '#d8a83e', [0, .01, 0])] : fishParts(...f.c, f.glow)), m); prey.castShadow = true; prey.scale.setScalar(f.big || lerp(.85, 1.25, (w - f.w[0]) / (f.w[1] - f.w[0]))); prey.position.copy(bob.position); G.scene.add(prey);
  },
  frame(dt) {
    const p = G.player; if (p.dead || S.hp < hp0 - 1.5) { if (!p.dead) G.ui.toast('Тут не до рыбы!'); this.stop(); return; } hp0 = Math.max(hp0, S.hp); t += dt; const c = G.cam, port = innerWidth < innerHeight, show = st === 'show'; if (G.move.l) G.releaseInput(); p.x = at.x; p.z = at.z; p.rot += angDiff(p.rot, show ? c.yaw - .3 : at.a) * Math.min(1, dt * 8); p.v = 0; p.at = 0; p.atEnd = 9; p.did = true; p.rollT = .5; p.idle = 0;
    c.yaw += angDiff(c.yaw, at.a + PI - (port ? .42 : .7)) * Math.min(1, dt * 2.4); c.pitch = damp(c.pitch, show ? .2 : .36, 2.4, dt); c.dist = damp(c.dist, show ? port ? 7 : 6 : port ? 9.5 : 8, 2.4, dt);
    rod.visible = !show; rod.updateWorldMatrix(true, false); rod.localToWorld(tip.set(0, ROD - .17, 0)); const B = bob.position; let k = .5;
    if (st === 'cast') { if (t < .95) { bob.visible = line.visible = t > .3; B.copy(tip); B.y -= .35; fly.copy(B); k = .02; } else { const q = clamp((t - .95) / .6); B.lerpVectors(fly, land, q); B.y += Math.sin(q * PI) * 1.7; if (q >= 1) { go('wait'); T = rand(2, 4.8); nib = rand(.6, 1.4); say('Жди. Поплавок скажет сам'); vfx.wave(land.x, land.z, .9, '#dff6ff', .6); splash(10); clip('Fishing_Idle', { loop: true, fade: .25 }); } } }
    else if (st === 'wait') { B.copy(land); B.y = .03 + Math.sin(t * 2.2) * .03; if (nib && t > nib && t < nib + .28) B.y -= .06; if (nib && t > nib + .3) nib = t + rand(.7, 1.6); if (t > T) { cur = choose(); go('bite'); say('Клюёт!'); sfx.fishbite(); buzz(80); vfx.wave(land.x, land.z, .7, cur.glow ? '#b9a8ff' : '#fff', .4); clip('Fishing_Bite', { loop: true, speed: 1.3 }); } }
    else if (st === 'bite') { B.copy(land); B.y = -.1 + Math.sin(t * 26) * .06; B.x += Math.sin(t * 17) * .05; if (Math.random() < dt * 24) spark(land.x, .05, land.z, cur.glow ? '#b9a8ff' : '#e8fbff', { n: 2, v: 1, up: 1.6, s: .13, l: .4, g: 6 }); k = .15; if (t > 1.15) { say('Ушла. Подсекай сразу, как клюнет'); go('lost'); clip('Fishing_Idle', { loop: true }); } }
    else if (st === 'reel') { ang = (ang + dir * spd * dt + 360) % 360; $('.dial i', box).style.transform = `rotate(${ang.toFixed(1)}deg)`; const q = pips / (cur.hits || 3) * .85; B.lerpVectors(land, v.set(at.x + Math.sin(at.a) * 1.6, 0, at.z + Math.cos(at.a) * 1.6), q); const w = Math.sin(t * (3 + cur.k * 3)) * (.2 + cur.k * .25); B.x += w * Math.cos(at.a); B.z -= w * Math.sin(at.a); B.y = -.02 + Math.sin(t * 19) * .05; if (Math.random() < dt * 14) spark(B.x, .05, B.z, '#e8fbff', { v: .8, up: 1.4, s: .13, l: .4, g: 6 }); k = .04; }
    else if (show && prey) { const b = p.rig.bones; b.handslotl.getWorldPosition(v); b.handslotr.getWorldPosition(v2); v.lerp(v2, .5); v.y += .18 + .75 * clamp(t * 2 - .6); prey.position.lerp(v, clamp(t * 2.2 - .15)); prey.rotation.set(0, c.yaw + Math.sin(t * 1.6) * .5, Math.sin(t * 16) * .14 * Math.max(0, 1 - t / 2)); if (Math.random() < dt * 12) spark(prey.position.x + rand(-.4, .4), prey.position.y + rand(-.3, .4), prey.position.z + rand(-.4, .4), cur.glow ? '#b9a8ff' : '#fff0b0', { v: .2, up: .5, s: .2, l: .6 }); }
    else if (st === 'lost') { line.visible = bob.visible = t < .4; if (t > 1.9) this.cast(); }
    if (line.visible) sag(line, tip, B, k);
  },
  get state() { return { st, ang, a0, a1, pips, cur: cur.n }; },
};
