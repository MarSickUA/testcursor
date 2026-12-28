// Рыбалка: заброс, поклёвка, тап вовремя. Мир вокруг живёт, герой стоит на месте
import { THREE, G, clamp, damp, angDiff, rand, geo, p as pr, merge, mat } from './core.js';
import { S } from './data.js';
import { spark, burst, buzz } from './fx.js';
import { vfx } from './vfx.js';
import { itemMesh } from './models.js';
import { sfx } from './audio.js';
import { $, set } from './ui-kit.js';

const PI = Math.PI, { cyl, sph, tor } = geo; let m, rodG, st = '', t = 0, T = 0, box, dial, rod, bob, line, prey, at, o = {}, ang = 0, dir = 1, spd = 0, a0 = 0, a1 = 0, pips = 0, miss = 0, hp0 = 0, nib = 0, hot = false; const tip = new THREE.Vector3(), fly = new THREE.Vector3(), land = new THREE.Vector3(), v = new THREE.Vector3();
// Удочка общая: такая же у рыбака на причале (camp.js). Держат за нижний конец, леса идёт с верхнего
export const ROD = 2.05; export const rodGeo = () => rodG ??= merge([pr(cyl(.012, .03, ROD, 7), '#7a4a24', [0, ROD / 2 - .15, 0], [0, 0, 0], [1, 1, 1], { top: '#e8c48a' }), pr(cyl(.04, .045, .34, 8), '#3f2a1c', [0, -.02, 0]), pr(cyl(.07, .07, .07, 12), '#d9a441', [.07, .16, 0], [0, 0, PI / 2]), pr(cyl(.012, .012, .12, 6), '#8f8a90', [.13, .2, 0]), ...[.6, 1.1, 1.6].map(y => pr(tor(.028, .008), '#d9a441', [0, y, .03]))]);
export const bobGeo = () => merge([pr(sph(.09, 12, 8), '#fff6e0', [0, 0, 0], [0, 0, 0], [1, .9, 1], { top: '#ff4a34' }), pr(cyl(.012, .012, .16, 5), '#3f2a1c', [0, .13, 0])]);
export function lineMesh() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(13 * 3), 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#eef6ff', transparent: true, opacity: .75 })); l.frustumCulled = false; return l; }
export function sag(l, a, b, k) { const P = l.geometry.attributes.position; for (let i = 0; i < 13; i++) { const q = i / 12; P.setXYZ(i, a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q - Math.sin(q * PI) * k, a.z + (b.z - a.z) * q); } P.needsUpdate = true; }

const say = s => set($('.tip', box), s), go = s => { st = s; t = 0; box.classList.toggle('bite', s === 'bite'); dial.hidden = s !== 'reel'; $('.pips', box).hidden = s !== 'reel'; };
const zone = () => { a1 = clamp(82 - pips * 16, 40, 90); a0 = (ang + dir * rand(110, 230) + 720) % 360; dial.style.setProperty('--a0', a0 + 'deg'); dial.style.setProperty('--a1', a1 + 'deg'); };
const clip = (n, q = {}) => G.player.rig.shot(n, { fade: .15, ...q });

export const fish = {
  on: false,
  // q: {x, z: где стоять, a: куда смотреть, d: дальность заброса, got(предмет, штук): поймал, sure: только рыба}
  start(q) {
    const p = G.player; if (this.on) return; this.on = true; o = q; at = { x: q.x, z: q.z, a: q.a }; hp0 = S.hp; box = $('#fish'); box.hidden = false; box.innerHTML = '<div class="tip"></div><div class="pips" hidden><i></i><i></i><i></i></div><div class="dial" hidden><i></i><b>Тяни!</b></div><button class="act">Хватит</button>'; dial = $('.dial', box); box.onpointerdown = e => { if (e.target.closest('.act')) return; this.tap(); }; $('.act', box).onclick = () => { sfx.ui(); this.stop(); };
    document.body.classList.add('fishing'); G.releaseInput(); m ??= mat(); p.drawing = false; p.held = 'удочка'; p.rig.hold('l', null); rod = p.rig.hold('r', new THREE.Mesh(rodGeo(), m), { rot: [.5, 0, 0] }); bob ??= new THREE.Mesh(bobGeo(), m); line ??= lineMesh(); G.scene.add(bob, line); bob.visible = line.visible = false; this.cast();
  },
  stop() { if (!this.on) return; this.on = false; st = ''; box.hidden = true; box.innerHTML = ''; document.body.classList.remove('fishing'); bob.removeFromParent(); line.removeFromParent(); prey?.removeFromParent(); prey = null; const p = G.player; p.rig.stopShot(.2); p.held = ''; p.at = p.rollT = 9; p.atEnd = .4; p.equip(); G.ui.refresh(); o.end?.(); },
  cast() { go('cast'); hot = false; say('Заброс'); clip('Fishing_Cast', { speed: 1.25 }); const d = (o.d || 5.5) + rand(-.6, 1); land.set(at.x + Math.sin(at.a) * d, .02, at.z + Math.cos(at.a) * d); },
  tap() {
    if (st === 'wait') { if (t < .5) return; say('Рано! Спугнёшь'); T = t + rand(1.6, 3); nib = 0; sfx.no(); }
    else if (st === 'bite') { sfx.splash(); buzz(30); pips = miss = 0; ang = 0; dir = 1; spd = 190; go('reel'); for (const i of box.querySelectorAll('.pips i')) i.className = ''; zone(); say('Жми, когда стрелка на зелёном'); clip('Fishing_Reeling', { loop: true }); }
    else if (st === 'reel') { const q = ((ang - a0) % 360 + 360) % 360, ok = q < a1 + 6 || q > 354; dial.classList.remove('ok', 'bad'); void dial.offsetWidth; dial.classList.add(ok ? 'ok' : 'bad'); if (ok) { box.querySelectorAll('.pips i')[pips].className = 'f'; pips++; spd += 34; dir *= -1; buzz(20); sfx.pick(); spark(bob.position.x, .1, bob.position.z, '#e8fbff', { n: 8, v: 1.6, up: 2, s: .16, l: .5, g: 6 }); if (pips > 2) this.catch(); else zone(); } else { miss++; sfx.no(); buzz(60); if (miss > 1) { say('Сорвалась!'); go('lost'); clip('Fishing_Idle', { loop: true }); } else say('Мимо. Ещё раз, спокойно'); } }
  },
  catch() { go('catch'); const r = Math.random(), q = o.sure || r < .78 ? ['fish', 1] : r < .88 ? ['fish', 3] : r < .96 ? ['coin', 4] : ['bone', 2]; say(q[0] === 'fish' ? q[1] > 1 ? 'Целая стайка!' : 'Есть рыба!' : q[0] === 'coin' ? 'Кошелёк? В море?' : 'Кто-то уже поел'); clip('Fishing_Catch', { speed: 1.15 }); prey = itemMesh(q[0]); prey.castShadow = false; G.scene.add(prey); prey.scale.setScalar(.8); this.got = q; burst(bob.position.x, .1, bob.position.z, '#e8fbff', 16, 3.4, .08); sfx.splash(); },
  frame(dt) {
    const p = G.player; if (p.dead || S.hp < hp0 - 1.5) { G.ui.toast('Тут не до рыбы!'); this.stop(); return; } hp0 = Math.max(hp0, S.hp); t += dt; p.x = at.x; p.z = at.z; p.rot += angDiff(p.rot, at.a) * Math.min(1, dt * 8); p.v = 0; p.at = 0; p.atEnd = 9; p.did = true; p.rollT = .5; p.idle = 0;
    const c = G.cam, port = innerWidth < innerHeight; c.yaw += angDiff(c.yaw, at.a + PI - (port ? .42 : .7)) * Math.min(1, dt * 2.4); c.pitch = damp(c.pitch, .36, 2.4, dt); c.dist = damp(c.dist, port ? 9.5 : 8, 2.4, dt);
    rod.updateWorldMatrix(true, false); rod.localToWorld(tip.set(0, ROD - .17, 0)); const B = bob.position; let k = .5;
    if (st === 'cast') { if (t < .95) { bob.visible = line.visible = t > .3; B.copy(tip); B.y -= .35; fly.copy(B); k = .02; } else { const q = clamp((t - .95) / .6); B.lerpVectors(fly, land, q); B.y += Math.sin(q * PI) * 1.7; if (q >= 1) { go('wait'); T = rand(2, 4.6); nib = rand(.6, 1.4); say('Жди. Поплавок скажет сам'); sfx.splash(); vfx.wave(land.x, land.z, .9, '#dff6ff', .6); spark(land.x, .1, land.z, '#e8fbff', { n: 10, v: 1.2, up: 2.4, s: .14, l: .5, g: 7 }); clip('Fishing_Idle', { loop: true, fade: .25 }); } } }
    else if (st === 'wait') { B.copy(land); B.y = .03 + Math.sin(t * 2.2) * .03; if (nib && t > nib && t < nib + .28) B.y -= .06; if (nib && t > nib + .3) nib = t + rand(.7, 1.6); if (t > T) { go('bite'); say('Клюёт!'); sfx.fishbite(); buzz(80); vfx.wave(land.x, land.z, .7, '#fff', .4); clip('Fishing_Bite', { loop: true, speed: 1.3 }); } }
    else if (st === 'bite') { B.copy(land); B.y = -.1 + Math.sin(t * 26) * .06; B.x += Math.sin(t * 17) * .05; if (Math.random() < dt * 24) spark(land.x, .05, land.z, '#e8fbff', { n: 2, v: 1, up: 1.6, s: .13, l: .4, g: 6 }); k = .15; if (t > 1.15) { say('Ушла. Подсекай сразу, как клюнет'); go('lost'); clip('Fishing_Idle', { loop: true }); } }
    else if (st === 'reel') { ang = (ang + dir * spd * dt + 360) % 360; const n = $('.dial i', box); n.style.transform = `rotate(${ang.toFixed(1)}deg)`; const q = pips / 3.4; B.lerpVectors(land, v.set(at.x + Math.sin(at.a) * 1.6, 0, at.z + Math.cos(at.a) * 1.6), q); B.x += Math.sin(t * 5) * .3 * Math.cos(at.a); B.z -= Math.sin(t * 5) * .3 * Math.sin(at.a); B.y = -.02 + Math.sin(t * 19) * .05; if (Math.random() < dt * 14) spark(B.x, .05, B.z, '#e8fbff', { v: .8, up: 1.4, s: .13, l: .4, g: 6 }); k = .04; }
    else if (st === 'catch') { const q = clamp((t - .25) / .8); if (prey) { v.set(p.x + Math.sin(at.a) * .55, p.y + 1.35, p.z + Math.cos(at.a) * .55); prey.position.lerpVectors(B, v, q); prey.position.y += Math.sin(q * PI) * 1.1; prey.rotation.set(Math.sin(t * 22) * .3, t * 5, 1.2); } line.visible = bob.visible = false; if (t > 1.7 && this.got) { const [i, n] = this.got; this.got = null; S.inv[i] = (S.inv[i] || 0) + n; G.ui.gain(i, n); sfx.loot(); prey?.removeFromParent(); prey = null; G.onGain?.(i, n); G.addXp(4); o.got?.(i, n); if (!this.on) return; } if (t > 2.6) this.cast(); }
    else if (st === 'lost') { line.visible = bob.visible = t < .4; if (t > 1.7) this.cast(); }
    if (line.visible) sag(line, tip, B, k);
  },
  get state() { return { st, ang, a0, a1, pips }; },
};
