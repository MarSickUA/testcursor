// Точка входа: загрузка, ввод, камера, переходы между локациями, игровой цикл
import { THREE, G, U, clamp, damp, lerp, rand, dist2, angDiff } from './core.js';
import { zones, Z, setZone, heightAt, buildZone } from './zone.js';
import { need, propMat, fadeMat, loadTexture } from './assets.js';
import { needRig } from './rig.js';
import { initSky, updateSky, env } from './sky.js';
import { initWater, setWater, updateWater } from './water.js';
import { initGrass, setGrass, updateGrass, grassAmount } from './grass.js';
import { initLamps, updateLamps } from './lamps.js';
import { initPost, render, compile, look } from './post.js';
import { renderIcons, iconList } from './models.js';
import * as D from './data.js';
import { initFx, updateFx, shakeAmt, quake, spark, clearFx, buzz } from './fx.js';
import { vfx } from './vfx.js';
import { loadBuilds, updateBuilds, buildLamps, nearBuild, startPlace, stopPlace, confirmPlace, placing } from './builds.js';
import { updateMobs, clearMobs, spawnMob, removeMob, boss, mobs, MOBS } from './mobs.js';
import { updateShots, clearShots } from './combat.js';
import { updateChests } from './props.js';
import { Player, heroTex } from './player.js';
import { ui, icons, opt } from './ui.js';
import { initAudio, sfx, ambience, setSound, suspend } from './audio.js';
import { initWeather, updateWeather } from './weather.js';
import { onKill, onGain } from './side.js';
import { LH } from './zones/isle.js';
import './zones/crypt.js';
import './zones/ash.js';
import './zones/cave.js';
import { petArrive, updatePet, petKill } from './pet.js';
import { intro, finale } from './story.js';

const $ = s => document.querySelector(s), cv = $('#c'), DAY = 460; // секунд в сутках
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.CustomToneMapping; R.toneMappingExposure = 1;
Object.assign(G, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(50, 1, .3, 600), ui, env, renderer: R, render, look, move: { l: 0, a: 0 }, aim: null, cam: { yaw: 0, pitch: .52, dist: 10, x: 0, y: 0, z: 0 }, stop: 0, slowmo: 0, clock: 0, title: true, save: () => persist() });
let ratio = 1, time = 0, slow = 0, fps = 60, saveT = 0, tick = 0, wasNight = false, sleeping = false;
const apple = /iP(hone|ad|od)|Mac/.test(navigator.userAgent); // у Apple браузер скрывает число ядер, а видеокарты сильные
G.low = opt.quality === 'low' || (opt.quality === 'auto' && !apple && (navigator.hardwareConcurrency || 8) <= 4);

// ---------- размер и качество
const maxRatio = () => Math.min(devicePixelRatio, opt.quality === 'high' ? 2 : G.low ? 1.3 : 1.6);
G.applyQuality = keep => { if (opt.quality !== 'auto') G.low = opt.quality === 'low'; ratio = keep || maxRatio(); const s = G.low ? 1024 : 2048; if (G.sun.shadow.mapSize.x !== s) { G.sun.shadow.mapSize.set(s, s); G.sun.shadow.map?.dispose(); G.sun.shadow.map = null; } grassAmount(G.low ? .4 : 1); resize(); };
function resize() { const w = innerWidth, h = innerHeight; R.setPixelRatio(ratio); R.setSize(w, h, false); G.camera.aspect = w / h; G.camera.fov = w < h ? 60 : 46; G.camera.updateProjectionMatrix(); R.getDrawingBufferSize(U.uRes.value); }
addEventListener('resize', resize);
// Плавность важнее чёткости: если кадров мало, снижаем разрешение, потом выключаем эффекты. Если это не помогло, значит частоту держит сам телефон (экономия заряда): возвращаем чёткость
let capped = 0, before = null;
function adapt(dt) {
  fps = lerp(fps, 1 / Math.max(dt, .001), .03); slow += dt; if (slow < 3 || opt.quality === 'high') return; slow = 0; const max = maxRatio();
  if (before) { if (fps < before.fps * 1.07) { if (++capped >= 2) { ratio = before.top; G.low = before.low; before = null; G.applyQuality(ratio); return; } } else capped = 0; }
  if (capped >= 2) { if (fps < 24) { capped = 0; before = null; } return; }
  if (fps < 42 && (ratio > .7 || !G.low)) { before = { fps, top: before?.top ?? ratio, low: before?.low ?? G.low }; if (ratio > .95 || G.low) { ratio = Math.max(.7, ratio * .87); resize(); } else if (opt.quality === 'auto') { G.low = true; G.applyQuality(ratio); } }
  else if (fps > 57 && ratio < max) { before = null; ratio = Math.min(max, ratio * 1.05); resize(); }
}

// ---------- ввод: левый палец ходит, правый вращает камеру, кнопка удара целится, если потянуть
const joy = $('#joy'), knob = $('#joy i'), keys = {}, ptr = new Map(), mouse = { x: 0, y: 0 }; let jid = null, hitHeld = false, hitFrom = null;
const letGo = () => { if (hitHeld) { hitHeld = false; G.player?.release(); } hitFrom = null; G.aim = null; };
G.releaseInput = () => { jid = null; hitHeld = false; hitFrom = null; G.aim = null; if (G.player) G.player.drawing = false; ptr.clear(); for (const k in keys) keys[k] = false; knob.style.transform = ''; joy.style.cssText = ''; };
cv.addEventListener('pointerdown', e => { if (G.title) return; initAudio(); cv.setPointerCapture?.(e.pointerId); if (e.pointerType === 'mouse') { if (e.button === 0) hitHeld = true; mouse.x = e.clientX; mouse.y = e.clientY; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, m: e.button === 2 }); return; }
  if (jid === null && (opt.left ? e.clientX > innerWidth * .5 : e.clientX < innerWidth * .5)) { jid = e.pointerId; const x = clamp(e.clientX, 74, innerWidth - 74), y = clamp(e.clientY, 74, innerHeight - 74); joy.style.cssText = `left:${x - 64}px;right:auto;top:${y - 64}px;bottom:auto`; joy._x = x; joy._y = y; ptr.set(jid, { j: 1, x: e.clientX, y: e.clientY }); } else ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
cv.addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; if (!p.j && (e.pointerType !== 'mouse' || p.m)) { const L = [...ptr.values()].filter(q => !q.j); if (L.length > 1) { const o = L.find(q => q !== p), a = Math.hypot(p.x - o.x, p.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y); G.cam.dist = clamp(G.cam.dist * a / (b || 1), 5, 16); } else { G.cam.yaw -= dx * .0065 * (opt.sens || 1); G.cam.pitch = clamp(G.cam.pitch + dy * .004 * (opt.sens || 1), .18, 1.2); } } p.x = e.clientX; p.y = e.clientY; });
const up = e => { ptr.delete(e.pointerId); if (e.pointerType === 'mouse') letGo(); if (e.pointerId === jid) { jid = null; knob.style.transform = ''; joy.style.cssText = ''; } }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { G.cam.dist = clamp(G.cam.dist * (1 + Math.sign(e.deltaY) * .08), 5, 16); }, { passive: true }); addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('dblclick', e => e.preventDefault());
const hb = $('#hit'); hb.addEventListener('pointerdown', e => { hb.setPointerCapture?.(e.pointerId); hitHeld = true; hitFrom = { x: e.clientX, y: e.clientY }; G.player.attack(); });
hb.addEventListener('pointermove', e => { if (!hitFrom) return; const dx = e.clientX - hitFrom.x, dy = e.clientY - hitFrom.y; if (Math.hypot(dx, dy) > 18) hitFrom.a = Math.atan2(dx, dy); if (hitFrom.a !== undefined) G.aim = hitFrom.a + G.cam.yaw; });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) hb.addEventListener(t, letGo);
for (const [s, f] of [['#roll', 'roll'], ['#eat', 'eat'], ['#heal', 'bandage'], ['#swap', 'swap'], ['#skill', 'skill'], ['#mana', 'drinkMana']]) $(s)?.addEventListener('pointerdown', () => { if (!ui.paused) G.player[f](); });
addEventListener('keydown', e => { if (e.repeat || G.title) return; keys[e.code] = true; if (e.code === 'Escape' || e.code === 'Tab') { e.preventDefault(); if (document.body.classList.contains('placing')) $('[data-p=x]').click(); else if (!$('#sheet').hidden) ui.close(); else if ($('#modal').hidden) ui.open('bag'); return; } if (ui.paused || G.busy) return; const p = G.player; ({ Space: () => { e.preventDefault(); p.roll(); }, KeyE: () => ui.useF?.(), KeyQ: () => p.eat(), KeyH: () => p.bandage(), KeyG: () => p.drinkMana(), KeyC: () => ui.open('craft'), KeyB: () => ui.open('build'), KeyM: () => ui.map(), KeyR: () => document.body.classList.contains('placing') ? $('[data-p=r]').click() : p.skill(), KeyX: () => p.swap(), Digit1: () => p.setWeapon('sword'), Digit2: () => p.setWeapon('bow'), Digit3: () => p.setWeapon('staff'), KeyT: () => ui.nextSpell?.(), Enter: () => $('[data-p=ok]').click() })[e.code]?.(); });
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyF' || e.code === 'KeyJ') G.player?.release(); }); addEventListener('blur', () => G.releaseInput());
const _p = new THREE.Vector3();
function input() {
  if (cine) { G.move.l = G.turn = 0; G.player.inv = Math.max(G.player.inv, .3); return; } let x = 0, y = 0; if (jid !== null) { const p = ptr.get(jid); if (p) { x = (p.x - joy._x) / 52; y = (p.y - joy._y) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } knob.style.transform = `translate(${x * 42}px,${y * 42}px)`; } }
  x += (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0); y += (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  const l = Math.min(1, Math.hypot(x, y)); G.move.l = l < .12 ? 0 : l > .7 ? 1 : l / .7; if (G.move.l) { G.move.a = Math.atan2(x, y) + G.cam.yaw; G.turn = x * l; } else G.turn = 0;
  if (hitHeld && !hitFrom && D.S.weapon !== 'sword') { const p = G.player; _p.set(p.x, p.y + 1, p.z).project(G.camera); G.aim = Math.atan2(mouse.x - (_p.x * .5 + .5) * innerWidth, mouse.y - (-_p.y * .5 + .5) * innerHeight) + G.cam.yaw; }
}

// ---------- события игры
G.onKill = m => { onKill(m); petKill(m); }; G.onGain = onGain;
G.addXp = n => { D.S.xp += n; G.checkLevel(); };
G.checkLevel = () => { if (D.S.xp >= D.xpNeed() && !ui.paused && !G.player.dead && !G.busy) { D.S.xp -= D.xpNeed(); D.S.lvl++; sfx.level(); buzz(50); D.S.hp = Math.min(D.maxHp(), D.S.hp + 30); spark(G.player.x, G.player.y + .5, G.player.z, '#c9b8ff', { n: 34, v: 1.6, up: 3.5, s: .35, l: 1.1 }); ui.levelUp(); } };
G.hurt = (d, x, z, src) => G.player.hurt(d, x, z, src);
G.onDeath = () => { setTimeout(() => ui.death(() => { const S = D.S, h = S.home, z = h ? h[2] || 'isle' : 'isle'; for (const k of ['wood', 'stone', 'fiber', 'berry', 'meat', 'ore', 'hide']) S.inv[k] = Math.floor((S.inv[k] || 0) * .6); S.hp = D.maxHp() * .7; S.mp = D.maxMp(); S.food = Math.max(S.food, 45); S.st = 100; G.travel(z, h ? [h[0], h[1] + 2.2, 0] : 'start', { quiet: true, then: () => G.player.revive() }); }), 1500); };
let fd; const fadeTo = (on, ms = 620) => new Promise(r => { if (!fd) { fd = document.createElement('div'); fd.id = 'fade'; document.body.append(fd); void fd.offsetWidth; } if (!on && !document.hidden) { step(1 / 60); render(); last = performance.now(); } fd.classList.toggle('on', on); setTimeout(r, on ? ms : 250); }); // первый кадр локации рисуем ещё в темноте: он самый долгий
G.fade = async f => { G.busy = true; await fadeTo(true); await f(); G.busy = false; await fadeTo(false); };
G.sleep = () => { if (sleeping || boss()) return; if (Z.sky === 'blood') { ui.toast('Под багровой луной не уснуть'); return; } if (mobs.some(m => m.aggro > 0 && m.D.dmg || (m.D.night && dist2(m.x, m.z, G.player.x, G.player.z) < 12))) { ui.toast('Рядом враги, не уснуть'); return; } sleeping = true; G.fade(() => { G.clock += (1 - D.S.tod) * DAY; D.S.tod = .999; D.S.food = Math.max(5, D.S.food - 18); D.S.hp = D.maxHp(); D.S.mp = D.maxMp(); clearMobs(); sleeping = false; }); };

// ---------- локации
const dev = /[?&]dev/.test(location.search); // для прогонов ботом: наружу всё внутреннее, без заставки
const LOOK = { bloom: .55, thr: .95, vig: .32, sat: 1, rays: .5 }; // картинка по умолчанию; локация меняет её полем look: {bloom, vig, tint...}
function show(z) { if (Z && Z !== z) { Z.leave?.(); Z.group.visible = false; } setZone(z); z.group.visible = true; setWater(z.outdoor ? z.terrain : null, z.water); setGrass(z.grass === 0 ? null : z.terrain || null, z.grass || 1); Object.assign(look, LOOK, z.look, { tint: look.tint.set(z.look?.tint || '#fff') }); if (z.cam) Object.assign(G.cam, z.cam); else if (G.cam.pitch > .8) { G.cam.pitch = .52; G.cam.dist = 10; } }
function arrive(z, at) { if (cine) endCine(); clearMobs(); clearShots(); clearFx(); vfx.clear(); show(z); D.S.zone = z.id; z.field?.applyGone(); loadBuilds(); const s = Array.isArray(at) ? at : z.spawns[at] || z.spawns.start, p = G.player; p.place(s[0], s[1], s[2] ?? Math.PI); G.cam.yaw = (s[2] ?? Math.PI) + Math.PI; snapCam(); z.enter?.(at); petArrive(); ui.zone(z); ui.refresh(); }
// Перейти в локацию: id, точка появления (имя из spawns или [x,z,угол]). quiet: без заставки с названием
G.travel = async (id, at = 'start', { quiet, then } = {}) => { if (G.busy) return; G.busy = true; G.releaseInput(); const z = zones[id]; await fadeTo(true); if (!z.built) { ui.loading(z.name); try { await buildZone(z, v => ui.loading(z.name, v)); await warm(z); } catch (e) { console.error(e); ui.loading(); G.busy = false; await fadeTo(false); ui.toast('Не загрузилось. Проверь связь и попробуй снова'); return; } ui.loading(); } arrive(z, at); then?.(); G.busy = false; persist(); await fadeTo(false); if (!quiet) ui.title(z.name, z.sub); };
// Шейдеры готовим под заставкой и держим до конца игры. Иначе телефон собирает их посреди боя, да ещё заново при каждом появлении того же врага, и картинка дёргается.
// Для этого на миг ставим по одному обычному врагу локации; звёздочка: особый враг, у него своё свечение
const CAST = { isle: 'slime minion shade wolf* wisp deer', cave: 'cslime spore miner bat', crypt: 'minion skelrogue skelwar skelmage bonegolem minion*', ash: 'magma cinder ashling ashrogue ashwar firebat ashwar*' };
const keep = () => { for (const q of R.info.programs) if (!q.kept) { q.kept = true; q.usedTimes++; } };
const warm = async z => {
  const v = z.group.visible, L = []; z.group.visible = true; for (const k of (CAST[z.id] || '').split(' ')) { const id = k.replace('*', ''); if (MOBS[id]) try { const m = spawnMob(id, G.player.x, G.player.z, { elite: k !== id && 'fury' }); if (m) L.push(m); } catch (e) { console.warn('warm', id, e); } }
  const done = compile(); keep(); L.forEach(removeMob); z.group.visible = v; await done; // compile() из post.js: шейдеры для холста и для пост-обработки разные
};

// ---------- камера
const cp = new THREE.Vector3(); let cine = null;
// Показать место или босса: камера уходит туда, герой ждёт и неуязвим, потом всё возвращается. o: {x, z, y: высота точки, dist, pitch, yaw, t: сколько секунд держать,
// cut: сразу, без перелёта; hold: остаться в кадре до следующего; far: место далеко от героя (подгрузить там лес и тени); spin, dv: поворот и отъезд в секунду}
G.cine = o => new Promise(done => { const old = cine; cine = { dist: 9, pitch: .3, yaw: G.cam.yaw, t: 2.4, ...o, k: o.cut ? 1 : old?.k || 0, done }; old?.done?.(); cine.y ??= heightAt(o.x, o.z) + 1.5; document.body.classList.add('cine'); G.releaseInput(); });
G.cutCine = () => { if (cine) endCine(); };
const endCine = () => { const c = cine; cine = null; document.body.classList.remove('cine'); c?.done?.(); };
function snapCam() { const p = G.player, c = G.cam; c.x = p.x; c.y = p.y; c.z = p.z; Z.field?.update(0, p.x, p.z); }
G.snapCam = snapCam;
function camera(dt) {
  const C = G.camera, c = G.cam, p = G.player;
  if (G.title) { if (G.titleCam) { G.titleCam(dt, time); return; } const a = time * .035 + 2.2, port = innerWidth < innerHeight, r = port ? 34 : 30; const x = LH.x + Math.sin(a) * r, z = LH.z + Math.cos(a) * r; C.position.set(x, Math.max(heightAt(x, z) + 4, LH.h + 5), z); const s = port ? 0 : 9; C.lookAt(LH.x - Math.cos(a) * s, LH.h + (port ? 8 : 7), LH.z + Math.sin(a) * s); return; }
  c.yaw -= (G.turn || 0) * .75 * dt; if (keys.KeyZ) c.yaw += dt * 2; if (keys.KeyV) c.yaw -= dt * 2; const b = boss(), k = b ? (b.D.zoom || 1.35) * (c.fit ??= 1) : p.drawing ? 1.12 : 1; c.zoom = damp(c.zoom ?? 1, k, 2, dt); let tx = p.x + Math.sin(p.rot) * p.v * .16, tz = p.z + Math.cos(p.rot) * p.v * .16; if (p.drawing) { tx += Math.sin(p.rot) * 2.2; tz += Math.cos(p.rot) * 2.2; } if (b) { const q = clamp(1.4 - dist2(b.x, b.z, p.x, p.z) / 40) * (innerWidth < innerHeight ? .42 : .34); tx = lerp(tx, b.x, q); tz = lerp(tz, b.z, q); }
  c.x = damp(c.x, tx, 7, dt); c.z = damp(c.z, tz, 7, dt); c.y = damp(c.y, p.y, 6, dt); let d = c.dist * c.zoom, X = c.x, Y = c.y + 1.2, Q = c.z, yaw = c.yaw, pitch = c.pitch;
  if (cine) { cine.t -= dt; cine.yaw += (cine.spin || 0) * dt; cine.dist += (cine.dv || 0) * dt; if (cine.t <= 0 && cine.hold && cine.done) { const f = cine.done; cine.done = null; f(); } cine.k = damp(cine.k, cine.t > 0 || cine.hold ? 1 : 0, 4.5, dt); const k = cine.k; X = lerp(X, cine.x, k); Y = lerp(Y, cine.y, k); Q = lerp(Q, cine.z, k); d = lerp(d, cine.dist, k); pitch = lerp(pitch, cine.pitch, k); yaw += angDiff(yaw, cine.yaw) * k; if (cine.t < -.2 && k < .03 && !cine.hold || cine.t < -4) endCine(); }
  if (!b) c.fit = 1; const h = Math.cos(pitch) * d; cp.set(X + Math.sin(yaw) * h, Y + Math.sin(pitch) * d, Q + Math.cos(yaw) * h); if (Z.outdoor) cp.y = Math.max(cp.y, heightAt(cp.x, cp.z) + 1.1, .8); const s = shakeAmt * shakeAmt * .5; C.position.set(cp.x + Math.sin(time * 71) * s, cp.y + Math.sin(time * 83 + 1) * s, cp.z + Math.sin(time * 67 + 2) * s); C.lookAt(X, Y, Q);
  if (b && !cine) { const lim = innerWidth < innerHeight ? .56 : .66; cp.set(b.x, heightAt(b.x, b.z) + b.D.h, b.z).project(C); const e = dist2(b.x, b.z, p.x, p.z) > 17 ? -.5 : cp.y - lim; if (e > 0 || e < -.14) c.fit = clamp(c.fit + clamp(e * 3, -.35, 1.4) * dt, .9, innerWidth < innerHeight ? 1.45 : 1.75); } // отъезжаем, пока босс не влезет в кадр под полоску здоровья
  const ck = cine?.k || 0, dh = C.position.distanceTo(cp.set(p.x, p.y + 1, p.z)); cp.project(C); U.uP.value.set(lerp(cp.x * .5 + .5, .5, ck), lerp(cp.y * .5 + .5, .5, ck)); U.uPd.value = cine ? lerp(Math.min(dh, c.dist * c.zoom * 1.2), d * .55, ck) : dh; // просвет в том, что заслоняет героя; в сценах только в том, что у самой камеры
}
function clockwork(dt) {
  const S = D.S; G.clock += dt; S.clock = G.clock; if (!boss()) S.tod += dt / DAY; if (S.tod >= 1) { S.tod -= 1; S.day++; S.stats.nights++; sfx.dawn(); ui.toast(`День ${S.day}. Ты пережил ночь`); G.addXp(25); persist(); } const n = S.tod > .61; if (n && !wasNight && Z.outdoor && Z.sky !== 'blood') { sfx.night(); ui.toast('Темнеет. Тенелапы выходят на охоту'); } wasNight = n;
  const q = D.QUESTS[S.quest]; if (q && q.v() >= q.n) { S.quest++; sfx.craft(); G.addXp(12); ui.quest?.(q); }
}

// ---------- цикл
let last = performance.now();
function frame(now) { requestAnimationFrame(frame); const real = Math.min(.1, (now - last) / 1000); last = now; if (document.hidden) return; adapt(real); step(Math.min(real, .05)); render(); }
const lampIdle = { x: 0, y: 0, z: 0, c: '#ffc07a', p: 0, r: 9, fl: 0 };
function step(dt) {
  const S = D.S, p = G.player; tick++; if (G.title) { time += dt; U.uTime.value = time; updateWeather(dt, time, Z, .55); updateSky('isle', .55, LH.x, LH.h, LH.z, 240); Z.field.update(dt, LH.x, LH.z); updateGrass(LH.x, 0, LH.z); camera(dt); updateWater(); Z.update?.(dt, time); updateLamps(dt, time); updateFx(dt); vfx.update(dt); ui.titleFrame?.(dt, time); return; }
  const eye = cine?.far ? cine : p, sun = cine?.far ? cine : G.cam;
  if (!ui.paused && !G.busy) {
    if (G.stop > 0) { G.stop -= dt; dt *= .06; } else if (G.slowmo > 0) { G.slowmo -= dt; dt *= .35; } time += dt; U.uTime.value = time; input(); if (!cine && (hitHeld || keys.KeyF || keys.KeyJ) && !document.body.classList.contains('placing')) p.attack();
    p.update(dt, time); updateMobs(dt, time); updatePet(dt, time); updateShots(dt, time); updateBuilds(dt, time); clockwork(dt); Z.field?.update(dt, eye.x, eye.z); updateChests(dt); Z.update?.(dt, time); updateFx(dt); vfx.update(dt); if (Z.terrain) updateGrass(eye.x, eye.y, eye.z); if (tick % 120 === 0) Z.field?.regrow(G.clock, p.x, p.z);
    if ((saveT += dt) > 12) { saveT = 0; persist(); }
  }
  camera(dt); updateWeather(dt, time, Z, S.tod); updateSky(Z.sky, S.tod, sun.x, sun.y, sun.z, G.low ? Math.min(Z.far, Math.max(105, Z.far * .65)) : Z.far, Z.outdoor); updateWater(); const n = env.night; Object.assign(lampIdle, { x: p.x + Math.sin(p.rot) * .7, y: p.y + 2, z: p.z + Math.cos(p.rot) * .7, p: n * 7 }); updateLamps(dt, time, Z.outdoor || n ? [lampIdle, ...buildLamps(n)] : [lampIdle]); ui.frame(); if (tick % 4 === 0) ui.mini();
  if (tick % 60 === 7) keep(); if (tick % 12 === 0) ambience({ zone: Z.id, sea: Z.outdoor ? clamp(1 - p.y / 7) : 0, wind: Z.outdoor ? clamp(p.y / 14) : 0, night: Z.outdoor ? n : 0, fire: nearBuild('fire', 8) ? 1 : 0, boss: boss()?.k, fight: mobs.some(m => m.aggro > 0 && m.D.dmg && m.hp > 0) });
}
G.step = step;
function persist() { const p = G.player; if (G.title || !p || p.dead || G.busy) return; D.S.pos = [p.x, p.z]; D.S.zone = Z.id; D.save(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); suspend(document.hidden); last = performance.now(); }); addEventListener('pagehide', persist);
async function enter() {
  const S = D.S, p = G.player, first = !S.pos; G.clock = S.clock || 0; p.dead = false; if (S.hp <= 0) S.hp = 50; await Promise.all([needRig(S.hero), loadTexture(heroTex())]); if (p.rig.id !== S.hero) p.setHero(S.hero); let z = zones[S.zone] || zones.isle; if (!z.built) { ui.loading(z.name); try { await buildZone(z, v => ui.loading(z.name, v)); await warm(z); } catch (e) { console.error(e); z = zones.isle; } ui.loading(); }
  wasNight = S.tod > .61; G.title = false; G.started = true; document.body.classList.remove('title'); arrive(z, first ? 'start' : S.zone === z.id ? [...S.pos, Math.PI] : 'start'); if (first && !dev) intro(LH);
}
G.enter = enter;

async function boot() {
  const bar = $('#load i'), prog = v => { bar.style.transform = `scaleX(${v})`; }; prog(.05); setSound(opt.sound);
  const hot = await new Promise(r => { const h = window.claude?.hot; if (h?.ready) { const t = setTimeout(() => r({}), 1500); h.ready(d => { clearTimeout(t); r(d || {}); }); } else r(h?.data || {}); });
  const saved = D.adopt(hot.save) || D.load(); window.claude?.hot?.snapshot?.(() => { persist(); return { save: D.S, play: !G.title }; });
  let k = 0; const step1 = p => p.then(v => { prog(.05 + ++k * .06); return v; }); await Promise.all([step1(need('weapons')), step1(need('items')), step1(need('town')), step1(needRig(D.S.hero))]);
  initSky(); initWeather(); initWater(); initGrass(); initLamps(); initFx(); vfx.init(); initPost(R); setZone(zones.isle); G.player = new Player(); G.player.rig.obj.visible = false; await buildZone(zones.isle, v => prog(.3 + v * .5)); show(zones.isle); await renderIcons(iconList(), icons); prog(.95);
  ui.init(); G.applyQuality(); await warm(zones.isle); step(1 / 60); prog(1); const play = $('#play'), cont = !!(saved && D.S.pos); play.textContent = cont ? `Продолжить, день\u00a0${D.S.day}` : 'Играть'; $('#anew').hidden = !cont; $('#load').hidden = true; $('#menu').hidden = false;
  play.onclick = () => { initAudio(); sfx.craft(); cont ? G.fade(enter) : ui.heroes(() => G.fade(enter)); }; $('#anew').onclick = () => ui.confirmNew(() => { D.wipe(); initAudio(); ui.heroes(() => G.fade(enter)); }); $('#opts').onclick = () => ui.settings(); if (hot.play) await enter(); last = performance.now(); requestAnimationFrame(frame); G.ready = true;
}
if (dev) Object.assign(window, { intro, finale, G, D, MOBS, mobs, spawnMob, enter, THREE, zones, W: { heightAt, LH }, B: { startPlace, stopPlace, confirmPlace, placing }, vfx, env, look, zone: () => Z });
boot().catch(e => { console.error(e); G.failed = true; $('#start p').textContent = 'Игра не запустилась: ' + e.message + '. Обнови страницу или открой её в свежем Chrome или Safari.'; $('#load').hidden = true; });
if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.claude) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => setTimeout(() => r.active?.postMessage('rest'), 2e4)).catch(() => {}); // через 20 секунд игры докачать остальные локации
