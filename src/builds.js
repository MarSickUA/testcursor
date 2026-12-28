// Постройки: размещение по сетке, коллизии, огонь, ворота
import { THREE, G, clamp, damp, rand, dist2, mat } from './core.js';
import { heightAt, near, colliders, LH } from './world.js';
import { makeBuild } from './models.js';
import { BUILD, S, have, pay } from './data.js';
import { burst, spark, quake, buzz } from './fx.js';
import { sfx } from './audio.js';

export const builds = []; let ghost = null, gm;
export function spawnBuild(d, fresh) { const o = makeBuild(d.k); o.position.set(d.x, heightAt(d.x, d.z) - .04, d.z); o.rotation.y = d.r; G.scene.add(o); const b = { d, o, D: BUILD[d.k], open: 0, pop: fresh ? 0 : 1, sh: 0 }; builds.push(b); return b; }
export function loadBuilds() { for (const b of builds) G.scene.remove(b.o); builds.length = 0; for (const d of S.builds) spawnBuild(d); }
export const nearBuild = (k, r = 4.5) => builds.find(b => b.d.k === k && dist2(b.d.x, b.d.z, G.player.x, G.player.z) < r);
export function hurtBuild(b, n) { b.d.hp -= n; b.sh = .3; burst(b.d.x, b.o.position.y + .9, b.d.z, b.d.k === 'swall' || b.d.k === 'furnace' ? '#a59e9a' : '#a8713f', 5, 3); sfx.chop(); if (b.d.hp <= 0) { burst(b.d.x, b.o.position.y + .6, b.d.z, '#8a5c34', 18, 4.5, .14); sfx.fall(); removeBuild(b); } }
export function removeBuild(b) { G.scene.remove(b.o); builds.splice(builds.indexOf(b), 1); S.builds.splice(S.builds.indexOf(b.d), 1); if (S.home && dist2(b.d.x, b.d.z, S.home[0], S.home[1]) < .5) S.home = null; }

// Выталкивание круга из препятствий. mob=true: ворота закрыты. Возвращает постройку, в которую упёрлись
export function collide(e, r, mob) {
  let hit = null;
  const circ = (x, z, R) => { const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz), m = R + r; if (d < m && d > .0001) { e.x = x + dx / d * m; e.z = z + dz / d * m; return true; } };
  near(e.x, e.z, 3, n => { const k = NR[n.kind]; if (k) circ(n.x, n.z, k * n.s); });
  for (const c of colliders) circ(c.x, c.z, c.r);
  for (const b of builds) {
    const { x, z, k, r: a } = b.d; if (Math.abs(e.x - x) > 4 || Math.abs(e.z - z) > 4 || (k === 'gate' && !mob)) continue; const D = b.D;
    if (D.box) { const c = Math.cos(a), s = Math.sin(a), dx = e.x - x, dz = e.z - z, lx = dx * c - dz * s, lz = dx * s + dz * c, [hx, hz] = D.box, qx = clamp(lx, -hx, hx), qz = clamp(lz, -hz, hz); let ox = lx - qx, oz = lz - qz, d = Math.hypot(ox, oz); if (d >= r) continue; hit = b;
      if (d < .0001) { if (hx - Math.abs(lx) < hz - Math.abs(lz)) { ox = Math.sign(lx) || 1; oz = 0; d = Math.abs(lx) - hx; } else { oz = Math.sign(lz) || 1; ox = 0; d = Math.abs(lz) - hz; } } else { ox /= d; oz /= d; }
      const px = ox * (r - d), pz = oz * (r - d); e.x += px * c + pz * s; e.z += -px * s + pz * c; }
    else if (D.r && circ(x, z, D.r)) hit = b;
  }
  return hit;
}
const NR = { oak: .5, pine: .45, palm: .35, rock: .95, ore: 1, crystal: .75 };

// ---------- режим строительства
export const placing = { k: null, rot: 0, ok: false };
export function startPlace(k) { stopPlace(); placing.k = k; gm = mat({ transparent: true, opacity: .62, emissive: '#2fd37a', emissiveIntensity: .5 }); ghost = makeBuild(k, gm); ghost.traverse(o => { o.castShadow = false; }); G.scene.add(ghost); }
export function stopPlace() { if (ghost) G.scene.remove(ghost); ghost = null; placing.k = null; }
export function rotatePlace() { placing.rot = (placing.rot + 1) % 4; sfx.ui(); }
export function confirmPlace() {
  const k = placing.k; if (!k) return; if (!placing.ok) { sfx.no(); G.ui.toast(have(BUILD[k].cost) ? 'Здесь нельзя: мешает препятствие или вода' : 'Не хватает материалов'); return; }
  pay(BUILD[k].cost); const d = { k, x: ghost.position.x, z: ghost.position.z, r: placing.rot * Math.PI / 2, hp: BUILD[k].hp }; S.builds.push(d); spawnBuild(d, true); S.stats.built[k] = (S.stats.built[k] || 0) + 1; if (k === 'bed') { S.home = [d.x, d.z]; G.ui.toast('Теперь ты возрождаешься здесь'); }
  sfx.build(); buzz(25); burst(d.x, ghost.position.y + .2, d.z, '#d9c090', 14, 3, .12); G.addXp(4); if (!have(BUILD[k].cost)) { stopPlace(); G.ui.placeMode(false); } G.ui.refresh();
}
export function updateBuilds(dt, time) {
  const pl = G.player;
  if (ghost) {
    const x = Math.round(pl.x + Math.sin(pl.rot) * 2.4), z = Math.round(pl.z + Math.cos(pl.rot) * 2.4); ghost.position.set(x, heightAt(x, z), z); ghost.rotation.y = placing.rot * Math.PI / 2;
    const line = ['wall', 'gate', 'swall'].includes(placing.k); let ok = have(BUILD[placing.k].cost) && heightAt(x, z) > .35 && dist2(x, z, LH.x, LH.z) > 5; near(x, z, 3, n => { if (NR[n.kind] && dist2(n.x, n.z, x, z) < NR[n.kind] * n.s + .5) ok = false; }); for (const c of colliders) if (dist2(c.x, c.z, x, z) < c.r + 1) ok = false;
    for (const b of builds) { const bl = ['wall', 'gate', 'swall'].includes(b.d.k); if (dist2(b.d.x, b.d.z, x, z) < (line && bl ? (Math.abs(Math.sin(b.d.r - ghost.rotation.y)) > .5 ? .9 : 1.5) : line || bl ? 1.1 : 1.7)) ok = false; }
    placing.ok = ok; gm.emissive.set(ok ? '#2fd37a' : '#ff3b30');
  }
  for (const b of builds) {
    if (b.pop < 1) { b.pop = Math.min(1, b.pop + dt * 3.5); const q = b.pop; b.o.scale.setScalar(1 + Math.sin(q * Math.PI * 2.2) * .22 * (1 - q)); }
    if (b.sh > 0) { b.sh -= dt; b.o.rotation.z = Math.sin(b.sh * 50) * b.sh * .12; }
    const d = dist2(b.d.x, b.d.z, pl.x, pl.z); if (d > 40) continue; const y = b.o.position.y;
    if (b.d.k === 'fire') { if (Math.random() < dt * 34) spark(b.d.x, y + .35, b.d.z, Math.random() < .5 ? '#ff7a1f' : '#ffb52e', { up: 1.7, v: .25, s: .62, l: .6 }); if (Math.random() < dt * 5) spark(b.d.x, y + .8, b.d.z, '#ffd27a', { up: 2.4, v: .7, s: .1, l: 1.5 }); }
    if (b.d.k === 'torch' && Math.random() < dt * 16) spark(b.d.x, y + 1.95, b.d.z, '#ff9a2e', { up: .9, v: .12, s: .34, l: .45, spread: .06 });
    if (b.d.k === 'furnace') { if (Math.random() < dt * 9) spark(b.d.x + Math.sin(b.d.r) * .95, y + .5, b.d.z + Math.cos(b.d.r) * .95, '#ff7a1f', { up: .6, v: .3, s: .34, l: .5 }); if (Math.random() < dt * 3) spark(b.d.x, y + 2.3, b.d.z, '#4a4450', { up: 1.2, v: .2, s: .9, l: 1.6 }); }
    if (b.o.userData.door) { b.open = damp(b.open, d < 2.4 && !pl.dead ? 1 : 0, 9, dt); b.o.userData.door.rotation.y = b.open * 1.7; }
  }
}
export const lightsOf = () => builds.filter(b => b.d.k === 'fire' || b.d.k === 'torch' || b.d.k === 'furnace');
