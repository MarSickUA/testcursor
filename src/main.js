// Точка входа: загрузка, ввод, камера, игровой цикл
import { THREE, G, U, clamp, damp, lerp, rand, dist2, angDiff } from './core.js';
import { buildWorld, updateNodes, updateSky, heightAt, spawnPt, LH, env, applyGone, regrow, CHESTS, GROVE, nodes } from './world.js';
import { renderIcons, iconList } from './models.js';
import * as D from './data.js';
import { initFx, updateFx, shakeAmt, quake, spark, clearFx, drop, buzz } from './fx.js';
import { loadBuilds, updateBuilds, lightsOf, nearBuild, startPlace, stopPlace, confirmPlace, placing } from './builds.js';
import { updateMobs, clearMobs, spawnMob, boss, mobs } from './mobs.js';
import { Player } from './player.js';
import { ui, icons, opt } from './ui.js';
import { initAudio, sfx, ambience, setSound, suspend } from './audio.js';

const $ = s => document.querySelector(s), cv = $('#c'), DAY = 460; // секунд в сутках
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: devicePixelRatio < 2.5, powerPreference: 'high-performance' });
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
G.scene = new THREE.Scene(); G.camera = new THREE.PerspectiveCamera(50, 1, .3, 600); G.ui = ui; G.heightAt = heightAt; G.move = { l: 0, a: 0 }; G.cam = { yaw: 0, pitch: .66, dist: 12.5, x: 0, y: 0, z: 0 }; G.stop = 0; G.clock = 0; G.title = true; G.renderer = R;
let ratio = 1, time = 0, slow = 0, fps = 60, saveT = 0, tick = 0, lights = [], wasNight = false, sleeping = false;
G.low = opt.quality === 'low' || (opt.quality === 'auto' && (navigator.hardwareConcurrency || 8) <= 4);

// ---------- размер и качество
G.applyQuality = () => { G.low = opt.quality === 'low' || (opt.quality === 'auto' && G.low); if (opt.quality === 'high') G.low = false; ratio = Math.min(devicePixelRatio, opt.quality === 'high' ? 2 : G.low ? 1.1 : 1.6); if (G.sun) { const s = G.low ? 1024 : 2048; if (G.sun.shadow.mapSize.x !== s) { G.sun.shadow.mapSize.set(s, s); G.sun.shadow.map?.dispose(); G.sun.shadow.map = null; } } if (G.grass) G.grass.geometry.instanceCount = G.low ? 6000 : 15000; resize(); };
function resize() { const w = innerWidth, h = innerHeight; R.setPixelRatio(ratio); R.setSize(w, h, false); G.camera.aspect = w / h; G.camera.fov = w < h ? 60 : 46; G.camera.updateProjectionMatrix(); R.getDrawingBufferSize(U.uRes.value); }
addEventListener('resize', resize);
function adapt(dt) { fps = lerp(fps, 1 / Math.max(dt, .001), .03); slow += dt; if (slow < 3 || opt.quality === 'high') return; slow = 0; const max = Math.min(devicePixelRatio, G.low ? 1.1 : 1.6); if (fps < 42 && ratio > .7) { ratio = Math.max(.7, ratio * .87); resize(); if (ratio < .95 && !G.low && opt.quality === 'auto') { G.low = true; G.applyQuality(); } } else if (fps > 57 && ratio < max) { ratio = Math.min(max, ratio * 1.05); resize(); } }

// ---------- ввод: левый палец ходит, правый вращает камеру
const joy = $('#joy'), knob = $('#joy i'), keys = {}, ptr = new Map(); let jid = null, hitHeld = false;
G.releaseInput = () => { jid = null; hitHeld = false; ptr.clear(); for (const k in keys) keys[k] = false; knob.style.transform = ''; joy.style.cssText = ''; };
cv.addEventListener('pointerdown', e => { if (G.title) return; initAudio(); cv.setPointerCapture?.(e.pointerId); if (e.pointerType === 'mouse') { if (e.button === 0) { hitHeld = true; } ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, m: e.button === 2 }); return; }
  if (jid === null && e.clientX < innerWidth * .5) { jid = e.pointerId; const x = clamp(e.clientX, 74, innerWidth), y = clamp(e.clientY, 74, innerHeight - 74); joy.style.cssText = `left:${x - 64}px;top:${y - 64}px;bottom:auto`; joy._x = x; joy._y = y; ptr.set(jid, { j: 1, x: e.clientX, y: e.clientY }); } else ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
cv.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; if (!p.j && (e.pointerType !== 'mouse' || p.m)) { const L = [...ptr.values()].filter(q => !q.j); if (L.length > 1) { const o = L.find(q => q !== p), a = Math.hypot(p.x - o.x, p.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y); G.cam.dist = clamp(G.cam.dist * a / (b || 1), 6, 17); } else { G.cam.yaw -= dx * .0065; G.cam.pitch = clamp(G.cam.pitch + dy * .004, .22, 1.15); } } p.x = e.clientX; p.y = e.clientY; });
const up = e => { ptr.delete(e.pointerId); if (e.pointerType === 'mouse') hitHeld = false; if (e.pointerId === jid) { jid = null; knob.style.transform = ''; joy.style.cssText = ''; } }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { G.cam.dist = clamp(G.cam.dist * (1 + Math.sign(e.deltaY) * .08), 6, 17); }, { passive: true }); addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('dblclick', e => e.preventDefault());
const hb = $('#hit'); hb.addEventListener('pointerdown', e => { hb.setPointerCapture?.(e.pointerId); hitHeld = true; G.player.attack(); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) hb.addEventListener(t, () => { hitHeld = false; });
for (const [s, f] of [['#roll', 'roll'], ['#eat', 'eat'], ['#heal', 'bandage']]) $(s).addEventListener('pointerdown', () => G.player[f]());
addEventListener('keydown', e => { if (e.repeat || G.title) return; keys[e.code] = true; if (e.code === 'Escape' || e.code === 'Tab') { e.preventDefault(); if (document.body.classList.contains('placing')) $('[data-p=x]').click(); else if (!$('#sheet').hidden) ui.close(); else if ($('#modal').hidden) ui.open('bag'); return; } if (ui.paused) return; const p = G.player; ({ Space: () => { e.preventDefault(); p.roll(); }, KeyE: () => ui.useF?.(), KeyQ: () => p.eat(), KeyH: () => p.bandage(), KeyC: () => ui.open('craft'), KeyB: () => ui.open('build'), KeyM: () => ui.map(), KeyR: () => $('[data-p=r]').click(), Enter: () => $('[data-p=ok]').click() })[e.code]?.(); });
addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => G.releaseInput());
function input() {
  let x = 0, y = 0; if (jid !== null) { const p = ptr.get(jid); if (p) { x = (p.x - joy._x) / 52; y = (p.y - joy._y) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } knob.style.transform = `translate(${x * 42}px,${y * 42}px)`; } }
  x += (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0); y += (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  const l = Math.min(1, Math.hypot(x, y)); G.move.l = l < .12 ? 0 : l > .7 ? 1 : l / .7; if (G.move.l) { G.move.a = Math.atan2(x, y) + G.cam.yaw; G.turn = x * l; } else G.turn = 0;
}

// ---------- события игры
G.addXp = n => { D.S.xp += n; G.checkLevel(); };
G.checkLevel = () => { if (D.S.xp >= D.xpNeed() && !ui.paused && !G.player.dead) { D.S.xp -= D.xpNeed(); D.S.lvl++; sfx.level(); buzz(50); D.S.hp = Math.min(D.maxHp(), D.S.hp + 30); spark(G.player.x, G.player.y + .5, G.player.z, '#c9b8ff', { n: 34, v: 1.6, up: 3.5, s: .35, l: 1.1 }); ui.levelUp(); } };
G.hurt = (d, x, z) => G.player.hurt(d, x, z);
G.onDeath = () => { setTimeout(() => ui.death(() => { fade(() => { const S = D.S; for (const k of ['wood', 'stone', 'fiber', 'berry', 'meat', 'ore', 'hide']) S.inv[k] = Math.floor((S.inv[k] || 0) * .6); S.hp = D.maxHp() * .7; S.food = Math.max(S.food, 45); S.st = 100; clearMobs(); const h = S.home; G.player.dead = false; G.player.inv = 2; G.player.hurtT = 9; G.player.kx = G.player.kz = 0; if (h) G.player.place(h[0], h[1] + 2.2); else G.player.place(spawnPt.x, spawnPt.z); snapCam(); D.save(); }); }), 1300); };
const fade = f => { let e = $('#fade'); if (!e) { e = document.createElement('div'); e.id = 'fade'; document.body.append(e); void e.offsetWidth; } e.classList.add('on'); setTimeout(() => { f(); setTimeout(() => e.classList.remove('on'), 250); }, 650); };
G.sleep = () => { if (sleeping || boss()) return; if (mobs.some(m => m.aggro > 0 && m.k !== 'boar' || (m.k === 'shade' && dist2(m.x, m.z, G.player.x, G.player.z) < 12))) { ui.toast('Рядом враги, не уснуть'); return; } sleeping = true; fade(() => { G.clock += (1 - D.S.tod) * DAY; D.S.tod = .999; D.S.food = Math.max(5, D.S.food - 18); D.S.hp = D.maxHp(); clearMobs(); sleeping = false; }); };
G.advance = () => { const S = D.S; S.stage++; sfx.level(); quake(.4); buzz(80); G.addXp(50); const y = G.lh.position.y; for (let i = 0; i < 40; i++) spark(LH.x + rand(-3, 3), y + rand(0, 14), LH.z + rand(-3, 3), '#ffd870', { v: 1, up: 1.5, s: .5, l: 1.4 }); ui.toast(['', 'Башня стоит крепко', 'Механизм собран', 'Маяк горит. Что-то проснулось'][S.stage]); if (S.stage === 3) setTimeout(G.summon, 2600); D.save(); };
G.summon = () => { if (boss() || D.S.won) return; const a = Math.atan2(G.player.x - LH.x, G.player.z - LH.z); const x = LH.x + Math.sin(a + 1.2) * 9.5, z = LH.z + Math.cos(a + 1.2) * 9.5; const m = spawnMob('golem', x, z); m.grow = .05; sfx.roar(); quake(1.1); buzz(200); };
G.win = () => { D.S.won = true; quake(1.2); G.stop = .35; setTimeout(() => { sfx.level(); ui.victory(); D.save(); }, 3200); };

// ---------- камера
const cp = new THREE.Vector3();
function snapCam() { const p = G.player, c = G.cam; c.x = p.x; c.y = p.y; c.z = p.z; updateNodes(0, p.x, p.z); }
function camera(dt) {
  const C = G.camera, c = G.cam, p = G.player;
  if (G.title) { const a = time * .035 + 2.2, port = innerWidth < innerHeight, r = port ? 34 : 30; const x = LH.x + Math.sin(a) * r, z = LH.z + Math.cos(a) * r; C.position.set(x, Math.max(heightAt(x, z) + 4, LH.h + 5), z); const s = port ? 0 : 9; C.lookAt(LH.x - Math.cos(a) * s, LH.h + (port ? 8 : 7), LH.z + Math.sin(a) * s); return; }
  c.yaw -= (G.turn || 0) * .75 * dt; if (keys.KeyZ) c.yaw += dt * 2; if (keys.KeyX) c.yaw -= dt * 2; const b = boss(), k = b ? 1.35 : 1; c.zoom = damp(c.zoom ?? 1, k, 2, dt); let tx = p.x + Math.sin(p.rot) * p.v * .16, tz = p.z + Math.cos(p.rot) * p.v * .16; if (b) { tx = lerp(tx, b.x, .22); tz = lerp(tz, b.z, .22); }
  c.x = damp(c.x, tx, 7, dt); c.z = damp(c.z, tz, 7, dt); c.y = damp(c.y, p.y, 6, dt); const d = c.dist * c.zoom, h = Math.cos(c.pitch) * d; cp.set(c.x + Math.sin(c.yaw) * h, c.y + 1.2 + Math.sin(c.pitch) * d, c.z + Math.cos(c.yaw) * h); cp.y = Math.max(cp.y, heightAt(cp.x, cp.z) + 1.1, .8); const s = shakeAmt * shakeAmt * .5; C.position.set(cp.x + Math.sin(time * 71) * s, cp.y + Math.sin(time * 83 + 1) * s, cp.z + Math.sin(time * 67 + 2) * s); C.lookAt(c.x, c.y + 1.2, c.z);
  cp.set(p.x, p.y + 1, p.z).project(C); U.uP.value.set(cp.x * .5 + .5, cp.y * .5 + .5); U.uPd.value = C.position.distanceTo(new THREE.Vector3(p.x, p.y + 1, p.z));
}

// ---------- маяк и точечный свет
function props(dt) {
  const S = D.S, u = G.lh.userData, lit = G.title || S.stage >= 3; u.scaf.visible = !G.title && S.stage < 1; u.gear.visible = G.title || S.stage >= 2; u.gear.rotation.y += dt * .8; u.lamp.material.color.set(lit ? '#fff0b8' : '#3a3a4a'); u.lamp.rotation.y += dt; u.beam.visible = lit; u.beam.rotation.y += dt * .45; u.bm.uniforms.uA.value = .1 + env.night * .4; if (lit && Math.random() < dt * 14) spark(LH.x, G.lh.position.y + 14.5, LH.z, '#ffdf90', { v: .5, up: .3, s: 2.6, l: .6 });
  for (const c of CHESTS) c.lid.rotation.x = damp(c.lid.rotation.x, S.chests[c.id] ? -1.9 : 0, 6, dt);
  const p = G.player, L = lightsOf().filter(b => dist2(b.d.x, b.d.z, p.x, p.z) < 32).sort((a, b) => dist2(a.d.x, a.d.z, p.x, p.z) - dist2(b.d.x, b.d.z, p.x, p.z)), n = env.night;
  lights[0].position.set(p.x + Math.sin(p.rot) * .7, p.y + 2, p.z + Math.cos(p.rot) * .7); lights[0].intensity = G.title ? 0 : n * 7; for (let i = 1; i < 4; i++) { const b = L[i - 1], l = lights[i]; if (b) { l.position.set(b.d.x, b.o.position.y + (b.d.k === 'torch' ? 2.1 : 1.3), b.d.z); l.color.set(b.d.k === 'furnace' ? '#ff7a30' : '#ffa24a'); l.intensity = (b.d.k === 'fire' ? 34 : 20) * (.25 + n * .75) * (.9 + Math.sin(time * 11 + i) * .06 + Math.sin(time * 23) * .04); } else l.intensity = 0; }
  if (dist2(p.x, p.z, GROVE.x, GROVE.z) < 36 && Math.random() < dt * 14) { const x = p.x + rand(-10, 10), z = p.z + rand(-10, 10); spark(x, heightAt(x, z) + rand(.3, 2), z, '#b48cff', { v: .3, up: .4, s: .2, l: 2.2 }); }
  else if (Math.random() < dt * (n > .5 ? 9 : 3)) { const x = p.x + rand(-11, 11), z = p.z + rand(-11, 11), h = heightAt(x, z); if (h > 1) spark(x, h + rand(.4, 1.8), z, n > .5 ? '#d8ff7a' : '#fff3c0', { v: .5, up: .2, s: n > .5 ? .2 : .1, l: 2.6 }); }
}
function clockwork(dt) {
  const S = D.S; G.clock += dt; S.clock = G.clock; if (!boss()) S.tod += dt / DAY; if (S.tod >= 1) { S.tod -= 1; S.day++; S.stats.nights++; sfx.dawn(); ui.toast(`День ${S.day}. Ты пережил ночь`); G.addXp(25); D.save(); } const n = S.tod > .61; if (n && !wasNight) { sfx.night(); ui.toast('Темнеет. Тенелапы выходят на охоту'); } wasNight = n;
  if (dist2(G.player.x, G.player.z, LH.x, LH.z) < 22) S.seenLight = true; const q = D.QUESTS[S.quest]; if (q && q.v() >= q.n) { S.quest++; sfx.craft(); G.addXp(12); }
}

// ---------- цикл
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const real = Math.min(.1, (now - last) / 1000); last = now; if (document.hidden) return; adapt(real); step(Math.min(real, .05)); R.render(G.scene, G.camera);
}
function step(dt) {
  const S = D.S, p = G.player; tick++; if (G.title) { time += dt; U.uTime.value = time; updateSky(.55, LH.x, LH.h, LH.z, 240); updateNodes(dt, LH.x, LH.z); G.grassU.uC.value.set(LH.x, LH.z); camera(dt); props(dt); updateFx(dt); return; }
  if (!ui.paused) {
    if (G.stop > 0) { G.stop -= dt; dt *= .06; } time += dt; U.uTime.value = time; input(); if ((hitHeld || keys.KeyF || keys.KeyJ) && !document.body.classList.contains('placing')) p.attack();
    p.update(dt, time); updateMobs(dt, time); updateBuilds(dt, time); clockwork(dt); updateNodes(dt, p.x, p.z); updateFx(dt); props(dt); G.grassU.uC.value.set(p.x, p.z); G.grassU.uPl.value.set(p.x, p.y, p.z); if (tick % 120 === 0) regrow(G.clock, p.x, p.z);
    if ((saveT += dt) > 12) { saveT = 0; persist(); }
  }
  camera(dt); updateSky(S.tod, G.cam.x, G.cam.y, G.cam.z, G.low ? 105 : 150); ui.frame(); if (tick % 4 === 0) ui.mini();
  if (tick % 12 === 0) ambience({ sea: clamp(1 - p.y / 7), wind: clamp(p.y / 14), night: env.night, fire: nearBuild('fire', 8) ? 1 : 0, boss: !!boss() });
}
G.step = step;
function persist() { const p = G.player; if (G.title || p.dead) return; D.S.pos = [p.x, p.z]; D.save(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); suspend(document.hidden); last = performance.now(); }); addEventListener('pagehide', persist);
function enter() { const S = D.S, p = G.player; clearFx(); clearMobs(); applyGone(); loadBuilds(); G.clock = S.clock || 0; p.dead = false; p.rot = Math.PI; if (S.hp <= 0) S.hp = 50; p.place(...(S.pos || [spawnPt.x, spawnPt.z])); G.cam.yaw = 0; snapCam(); wasNight = S.tod > .61; G.title = false; G.started = true; document.body.classList.remove('title'); ui.refresh(); if (S.stage === 3 && !S.won) setTimeout(G.summon, 4000); if (!S.pos) setTimeout(() => ui.toast('Корабль разбит. Маяк на холме погас'), 900); }

async function boot() {
  const bar = $('#load i'), prog = v => { bar.style.transform = `scaleX(${v})`; }; prog(.05); setSound(opt.sound);
  const hot = await new Promise(r => { const h = window.claude?.hot; if (h?.ready) { const t = setTimeout(() => r({}), 1500); h.ready(d => { clearTimeout(t); r(d || {}); }); } else r(h?.data || {}); });
  const saved = D.adopt(hot.save) || D.load(); window.claude?.hot?.snapshot?.(() => { persist(); return { save: D.S, play: !G.title }; });
  await new Promise(r => setTimeout(r, 30)); await buildWorld(prog); await renderIcons(iconList(), icons); prog(.92);
  for (let i = 0; i < 4; i++) { const l = new THREE.PointLight('#ffc07a', 0, i ? 15 : 9, 1.6); G.scene.add(l); lights.push(l); }
  initFx(); G.player = new Player(); ui.init(); G.applyQuality(); prog(1); const play = $('#play'); play.textContent = saved && D.S.pos ? `Продолжить, день ${D.S.day}` : 'Играть'; $('#anew').hidden = !(saved && D.S.pos); $('#load').hidden = true; $('#menu').hidden = false;
  play.onclick = () => { initAudio(); sfx.craft(); fade(enter); }; $('#anew').onclick = () => ui.confirmNew(() => { D.wipe(); initAudio(); fade(enter); }); $('#opts').onclick = () => ui.settings(); if (hot.play) enter(); last = performance.now(); requestAnimationFrame(frame); G.ready = true;
}
if (/[?&]dev/.test(location.search)) Object.assign(window, { G, D, mobs, spawnMob, enter, THREE, W: { heightAt, LH, GROVE }, N: { nodes }, B: { startPlace, stopPlace, confirmPlace, placing } });
boot().catch(e => { console.error(e); $('#start p').textContent = 'Игра не запустилась: ' + e.message + '. Обнови страницу или открой её в свежем Chrome или Safari.'; $('#load').hidden = true; });
if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.claude) navigator.serviceWorker.register('sw.js').catch(() => {});
