// Заставка новой игры и кадр с маяком после победы. Кадры ставит G.cine, подписи рисуются поверх
import { G, clamp, rand } from './core.js';
import { S } from './data.js';
import { heightAt } from './zone.js';
import { spark } from './fx.js';
import { sfx } from './audio.js';

const wait = ms => new Promise(r => setTimeout(r, ms)); let cap, hint;
function caption(t) {
  if (!cap) { cap = document.createElement('div'); cap.style.cssText = 'position:fixed;left:0;right:0;bottom:calc(9vh + 26px + env(safe-area-inset-bottom));z-index:5;text-align:center;padding:0 26px;font:700 clamp(17px,4.6vw,24px)/1.35 Rubik,system-ui,sans-serif;color:#fff6dd;text-shadow:0 2px 10px #000c,0 0 2px #000;opacity:0;transition:opacity .5s;pointer-events:none;text-wrap:balance'; document.body.append(cap); }
  if (t) cap.textContent = t; cap.style.opacity = t ? 1 : 0;
}
function skipHint(on) { if (!hint) { hint = document.createElement('div'); hint.textContent = 'Нажми, чтобы пропустить'; hint.style.cssText = 'position:fixed;right:18px;bottom:calc(3vh + env(safe-area-inset-bottom));z-index:5;font:500 12px Rubik,system-ui,sans-serif;color:#9fb0c4;pointer-events:none;transition:opacity .4s'; document.body.append(hint); } hint.style.opacity = on ? .9 : 0; }
// Кадры подряд; касание экрана пропускает остальные. true, если досмотрели до конца
async function reel(shots) {
  let skip = false; const tap = e => { e.stopPropagation(); e.preventDefault(); if (!skip) { skip = true; G.cutCine(); } }; await wait(60); addEventListener('pointerdown', tap, true); addEventListener('keydown', tap, true); skipHint(true);
  for (const s of shots) { if (skip) break; caption(s.say); s.go?.(); await G.cine(s); } removeEventListener('pointerdown', tap, true); removeEventListener('keydown', tap, true); skipHint(false); caption(); return !skip;
}
export async function intro(LH) {
  const p = G.player, R = p.rig, y = heightAt(p.x, p.z), ly = heightAt(LH.x, LH.z), port = innerWidth < innerHeight; p.rot = Math.PI; R.shot('Lie_Idle', { fade: 0, loop: true });
  const full = await reel([
    { say: 'Шторм разбил корабль о скалы', x: p.x - 1.1, z: p.z + .5, y: y + .8, dist: 7, dv: -.34, pitch: .22, yaw: 2.3, spin: -.06, t: 3.4, cut: true, hold: true },
    { say: 'Маяк на холме давно не горел', x: LH.x, z: LH.z, y: ly + (port ? 7.4 : 8.6), dist: port ? 25 : 32, dv: -1, pitch: .1, yaw: .5, spin: .06, t: 3.6, cut: true, hold: true, far: true },
    { say: 'Кто-то должен зажечь его снова', x: p.x, z: p.z, y: y + 1, dist: 4.6, dv: .5, pitch: .3, yaw: -2.75, spin: .16, t: 3.2, cut: true, go: () => R.shot('Lie_StandUp', { fade: .05, speed: .85 }) },
  ]); if (!full && R.over?.n !== 'Lie_StandUp') R.shot('Lie_StandUp', { fade: .05, from: .7, speed: 1.5 }); sfx.quest?.();
}
// Страж повержен: луч над морем
export async function finale(LH) { const y = heightAt(LH.x, LH.z), t = setInterval(() => { for (let i = 0; i < 3; i++) spark(LH.x + rand(-2, 2), y + 14 + rand(-1, 2), LH.z + rand(-2, 2), '#ffdf90', { v: 2.4, up: 1.4, s: .6, l: 1.6 }); }, 90); await reel([{ say: 'Остров снова видно с моря', x: LH.x, z: LH.z, y: y + 11, dist: 24, dv: .9, pitch: -.04, yaw: Math.atan2(G.player.x - LH.x, G.player.z - LH.z), spin: .12, t: 5, far: true }]); clearInterval(t); }
