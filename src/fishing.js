// Рыбалка с причала: заброс, поклёвка, вываживание. Рыбу держат в зоне, прижимая палец к экрану
import { THREE, G, clamp, damp, angDiff, lerp, rand, dist2, geo, p, mesh, merge, mat } from './core.js';
import { S, give } from './data.js';
import { fishParts } from './models.js';
import { spark, buzz, text } from './fx.js';
import { sfx } from './audio.js';
import { env } from './sky.js';
import { DOCK } from './camp.js';

// w: вес от и до, кг; k: резвость; zone: ширина зоны; odds: частота; c: цвета спины и брюха
const FISH = [
  { n: 'Плотва', w: [.2, .7], k: .55, zone: .34, odds: 30, c: ['#5d7f8f', '#dfeef2'], fish: 1 }, { n: 'Окунь', w: [.4, 1.6], k: .8, zone: .3, odds: 26, c: ['#4d7a35', '#f2e2a8'], fish: 1 },
  { n: 'Камбала', w: [.8, 3.4], k: .65, zone: .27, odds: 16, c: ['#8a6a45', '#f0dcc0'], fish: 2 }, { n: 'Тунец', w: [6, 21], k: 1.25, zone: .24, odds: 8, c: ['#24477e', '#cfe0f2'], fish: 4, big: 1.5 },
  { n: 'Лунная рыба', w: [1, 4], k: 1.05, zone: .25, odds: 14, c: ['#6b52d8', '#c9f4ff'], fish: 1, night: true, glow: true, loot: { essence: 2, crystal: 1 } },
  { n: 'Старый сапог', w: [.6, .9], k: .2, zone: .4, odds: 6, boot: true, loot: { hide: 1 } }, { n: 'Сундучок с монетами', w: [3, 6], k: .45, zone: .3, odds: 5, chest: true, loot: { coin: 14, potion: 1 } },
];
let st = '', t = 0, T = 0, hold = false, cur = null, pos = .5, vel = 0, fx = .5, ft = .5, fv = 0, got = 0, ui, rod, tip, float, line, trophyM, nib = 0, X = 0, Z0 = 0;
const wx = () => DOCK.x - 6.4, spot = () => [DOCK.x - .55, DOCK.z - 1.1], v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), pl = () => G.player, set = s => { st = s; t = 0; };

export function fishingInteract(q) { const [x, z] = spot(); if (!G.fishing && dist2(q.x, q.z, x, z) < 1.7) return { t: 'Порыбачить', f: start }; }
function build() {
  rod = new THREE.Group(); mesh([p(geo.cyl(.012, .034, 2.1, 7), '#6b4226', [0, 1.05, 0], [0, 0, 0], [1, 1, 1], { top: '#d8a05c' }), p(geo.cyl(.045, .045, .34, 8), '#2f3a48', [0, .06, 0]), p(geo.cyl(.075, .075, .07, 12), '#8d97a6', [0, .3, .07], [1.57, 0, 0], [1, 1, 1], { top: '#e6edf6' })], mat({}), rod); tip = new THREE.Object3D(); tip.position.y = 2.1; rod.add(tip);
  float = new THREE.Group(); mesh([p(geo.sph(.13, 12, 8), '#e23c2c', [0, .05, 0], [0, 0, 0], [1, 1, 1], { top: '#ff7a62' }), p(geo.sph(.126, 12, 8), '#fff4e0', [0, .02, 0], [0, 0, 0], [1, .8, 1]), p(geo.cyl(.018, .018, .26, 6), '#2f3a48', [0, .24, 0])], mat({}), float); float.scale.setScalar(1.5);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 3), 3)); line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#f4f8ff', transparent: true, opacity: .75 })); line.frustumCulled = false; G.scene.add(float, line);
  const css = document.createElement('style'); css.textContent = '.fishing #hud>*{visibility:hidden}#fish{position:fixed;inset:0;z-index:6;touch-action:none}#fish p{position:absolute;left:50%;bottom:calc(20vh + var(--b));transform:translateX(-50%);width:min(88vw,420px);margin:0;text-align:center;font-weight:700;font-size:17px;text-shadow:0 2px 6px #000b}#fish .tr{position:absolute;left:50%;bottom:calc(29vh + var(--b));transform:translateX(-50%);width:min(82vw,380px);height:42px;border-radius:21px;background:#0b1d2dd8;border:3px solid #f0e2c0;overflow:hidden}#fish .zo{position:absolute;top:0;bottom:0;border-radius:18px;background:linear-gradient(#8dff9a,#2fb35c);opacity:.85}#fish .zo.off{background:linear-gradient(#ffb0a0,#d8553c)}#fish .fi{position:absolute;top:50%;width:38px;height:24px;margin:-12px 0 0 -19px}#fish .pr{position:absolute;left:50%;bottom:calc(29vh + 52px + var(--b));transform:translateX(-50%);width:min(60vw,260px);height:10px;border-radius:6px;background:#0b1d2dcc;overflow:hidden}#fish .pr i{display:block;height:100%;background:linear-gradient(#ffe08a,#ff9a1f);transform-origin:left}#fish button{position:absolute;right:var(--r);top:calc(16px + var(--t))}@media(orientation:landscape){#fish p{bottom:calc(9vh + var(--b))}#fish .tr{bottom:calc(20vh + var(--b))}#fish .pr{bottom:calc(20vh + 52px + var(--b))}}'; document.head.append(css);
  ui = document.createElement('div'); ui.id = 'fish'; ui.hidden = true; ui.innerHTML = '<div class="pr"><i></i></div><div class="tr"><div class="zo"></div><svg class="fi" viewBox="0 0 38 24"><path d="M3 12c6-9 17-10 24-3l8-6-2 9 2 9-8-6C20 22 9 21 3 12Z" fill="#fff6dd" stroke="#10283d" stroke-width="2"/><circle cx="10" cy="11" r="1.8" fill="#10283d" stroke="none"/></svg></div><p></p><button class="act">Хватит</button>'; document.body.append(ui);
  ui.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; e.preventDefault(); hold = true; tap(); }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { hold = false; }); ui.querySelector('button').addEventListener('click', stop);
  addEventListener('keydown', e => { if (!G.fishing || e.repeat) return; if (e.code === 'Escape') { e.stopPropagation(); stop(); } else if (['Space', 'KeyF', 'KeyJ', 'KeyE'].includes(e.code)) { e.stopPropagation(); e.preventDefault(); hold = true; tap(); } }, true); addEventListener('keyup', () => { hold = false; });
}
const say = s => { ui.querySelector('p').textContent = s; }, track = on => { ui.querySelector('.tr').hidden = ui.querySelector('.pr').hidden = !on; };
function start() {
  if (!ui) build(); const q = pl(), [x, z] = spot(); q.place(x, z, -Math.PI / 2); q.drawing = false; q.rig.stopShot(.05); q.rig.hold('l', null); q.rig.hold('r', rod, { rot: [.35, 0, 0] }); q.held = 'rod'; G.fishing = true; G.releaseInput(); document.body.classList.add('fishing'); ui.hidden = false; float.visible = line.visible = false; Object.assign(G.cam, { yaw: 2.02, pitch: .36, dist: 7.6 }); cast();
}
function stop() { if (!G.fishing) return; G.fishing = false; const q = pl(); q.held = ''; q.rig.hold('r', null); q.rig.stopShot(.1); q.equip(); drop3d(); float.visible = line.visible = false; ui.hidden = true; document.body.classList.remove('fishing'); G.cam.pitch = .52; G.cam.dist = 10; st = ''; G.save(); G.ui.refresh(); }
function cast() { drop3d(); track(false); set('cast'); X = wx() + rand(-1.4, .4); Z0 = DOCK.z + 1.6 + rand(-1, 1.6); say('Заброс'); pl().rig.shot('Fishing_Cast', { fade: .1, speed: 1.15 }); sfx.swing(); }
const drop3d = () => { trophyM?.removeFromParent(); trophyM?.geometry?.dispose(); trophyM = null; };
function tap() {
  if (st === 'bite') { set('reel'); track(true); pos = .35; vel = 0; fx = ft = .5; got = .3; say('Держи палец, чтобы вести зону за рыбой'); pl().rig.shot('Fishing_Struggling', { loop: true, fade: .1 }); sfx.draw(); buzz(40); }
  else if (st === 'wait' && t > .6) { say('Рано. Дождись, пока поплавок уйдёт под воду'); splash(3); set('early'); } else if (st === 'show' && t > 1 || st === 'lost' && t > .5) cast();
}
function splash(n = 10) { spark(X, .15, Z0, '#d8f6ff', { n, v: 1.3, up: 2.6, g: 9, s: .18, l: .5 }); sfx.splash(); }
function choose() { const L = FISH.filter(f => !f.night || env.night > .5); let r = rand(L.reduce((s, f) => s + f.odds, 0)); return L.find(f => (r -= f.odds) <= 0) || L[0]; }
function land() {
  const f = cur, w = +(f.w[0] + (f.w[1] - f.w[0]) * Math.random() ** 1.7).toFixed(1), F = S.stats.fish ??= { n: 0, best: 0, name: '' }, rec = !f.boot && !f.chest && w > F.best; F.n++; if (rec) { F.best = w; F.name = f.n; } if (f.fish) give('fish', f.fish); G.onGain?.('fish', f.fish || 0); for (const k in f.loot || {}) give(k, f.loot[k]); G.addXp(6 + (f.big ? 20 : 0) + (f.night ? 12 : 0));
  set('show'); track(false); splash(26); float.visible = line.visible = false; const q = pl(); q.rig.shot('Fishing_Catch', { fade: .1, hold: true }); sfx.level(); buzz(80);
  trophyM = new THREE.Mesh(merge(f.boot ? [p(geo.cyl(.13, .15, .42, 9), '#5a3a26', [0, .1, 0], [0, 0, 0], [1, 1, 1], { top: '#8a5c3a' }), p(geo.sph(.17, 10, 7), '#5a3a26', [.14, -.12, 0], [0, 0, 0], [1.5, .7, .95], { top: '#8a5c3a' })] : f.chest ? [p(geo.box(.6, .36, .4, .05), '#7a4a26', [0, 0, 0], [0, 0, 0], [1, 1, 1], { top: '#c98a48' }), p(geo.box(.14, .4, .44, .03), '#d8a83e', [0, .01, 0])] : fishParts(f.c[0], f.c[1], f.glow)), mat({ rim: 1.4, glow: 1.4 })); trophyM.castShadow = true; const s = f.big || lerp(.8, 1.25, (w - f.w[0]) / (f.w[1] - f.w[0])); trophyM.scale.setScalar(s); G.scene.add(trophyM);
  G.ui.title(f.n, `${String(w).replace('.', ',')} кг${rec ? '. Новый рекорд' : ''}`); say('Нажми, чтобы забросить ещё раз');
}
export function updateFishing(dt, time) {
  if (!G.fishing) return; const q = pl(); t += dt; if (q.dead || q.hurtT < .1) { stop(); return; } q.rot += angDiff(q.rot, st === 'show' ? G.cam.yaw - .25 : Math.atan2(X - q.x, Z0 - q.z)) * Math.min(1, dt * 9); rod.visible = st !== 'show'; let sink = 0;
  if (st === 'cast') { if (t > 1.05) { const k = clamp((t - 1.05) / .5); float.visible = line.visible = true; tip.getWorldPosition(a); if (k < 1) float.position.set(lerp(a.x, X, k), lerp(a.y, 0, k) + Math.sin(k * Math.PI) * 1.6, lerp(a.z, Z0, k)); else { splash(8); set('wait'); T = rand(2.2, 6.5); nib = rand(.8, 1.6); say('Жди поклёвки'); q.rig.shot('Fishing_Idle', { loop: true, fade: .25 }); } } }
  else if (st === 'wait' || st === 'early') { if (st === 'early') { if (t > 1.2) { say('Жди поклёвки'); set('wait'); T = rand(2, 5); nib = 1; } } else { if ((nib -= dt) < 0) { nib = rand(.9, 2); spark(X, .1, Z0, '#d8f6ff', { n: 3, v: .6, up: .8, g: 5, s: .1, l: .4 }); } sink = nib < .12 ? .07 : 0; if (t > T) { cur = choose(); set('bite'); say('Подсекай!'); text(q.x, q.y + 2.3, q.z, 'Клюёт!', 'crit'); splash(14); buzz(70); q.rig.shot('Fishing_Bite', { fade: .06 }); } } }
  else if (st === 'bite') { sink = .3; if (Math.random() < dt * 14) splash(2); if (t > 1.15) { set('lost'); say('Сорвалась. Нажми, чтобы забросить снова'); q.rig.shot('Fishing_Idle', { loop: true }); } }
  else if (st === 'reel') {
    if ((fv -= dt) < 0) { fv = rand(.35, 1.1) / cur.k; ft = clamp(ft + rand(-.55, .55) * Math.min(1, cur.k + .2), .06, .94); } fx = damp(fx, ft, 2.2 * cur.k + .8, dt); vel += (hold ? 2.5 : -2.1) * dt; vel *= 1 - Math.min(1, 1.6 * dt); pos += vel * dt; const h = cur.zone / 2; if (pos < h) { pos = h; vel = Math.max(0, -vel * .3); } if (pos > 1 - h) { pos = 1 - h; vel = Math.min(0, -vel * .3); }
    const inn = Math.abs(fx - pos) < h + .02; got = clamp(got + (inn ? .2 : -.17) * dt); const z = ui.querySelector('.zo'); z.style.left = (pos - h) * 100 + '%'; z.style.width = cur.zone * 100 + '%'; z.classList.toggle('off', !inn); ui.querySelector('.fi').style.left = fx * 100 + '%'; ui.querySelector('.fi').style.transform = `rotate(${Math.sin(time * 14) * 8}deg)`; ui.querySelector('.pr i').style.transform = `scaleX(${got})`;
    sink = .12; Z0 += Math.sin(time * 3) * dt * cur.k; const near = lerp(wx(), DOCK.x - 2.2, clamp(got * 1.05 - .05)); X = damp(X, near, 1.5, dt); Z0 = damp(Z0, lerp(DOCK.z + 1.6, DOCK.z - .6, got), 1, dt); if (Math.random() < dt * 9 * cur.k) splash(2); if (got >= 1) { land(); return; } if (got <= 0) { set('lost'); track(false); splash(12); say('Ушла. Нажми, чтобы забросить снова'); q.rig.shot('Fishing_Idle', { loop: true }); sfx.no(); }
  } else if (st === 'show' && trophyM) { const B = q.rig.bones; B.handslotl.getWorldPosition(a); B.handslotr.getWorldPosition(b); trophyM.position.copy(a).lerp(b, .5); trophyM.position.y += .16 + .85 * clamp(t * 2 - .6); trophyM.rotation.set(0, G.cam.yaw + Math.sin(time * 1.6) * .5, Math.sin(time * 16) * .12 * Math.max(0, 1 - t / 2)); if (Math.random() < dt * 12) spark(trophyM.position.x + rand(-.4, .4), trophyM.position.y + rand(-.3, .4), trophyM.position.z + rand(-.4, .4), cur.glow ? '#b9a8ff' : '#fff0b0', { v: .2, up: .5, s: .2, l: .6 }); }
  if (float.visible && st !== 'cast') float.position.set(X, .02 + Math.sin(time * 2.3) * .04 - sink, Z0);
  if (line.visible) { tip.getWorldPosition(a); b.copy(float.position); b.y += .3; const P = line.geometry.attributes.position, sag = st === 'reel' || st === 'bite' ? .05 : .55; for (let i = 0; i < 14; i++) { const k = i / 13; v.copy(a).lerp(b, k); v.y -= Math.sin(k * Math.PI) * sag; P.setXYZ(i, v.x, v.y, v.z); } P.needsUpdate = true; }
}
