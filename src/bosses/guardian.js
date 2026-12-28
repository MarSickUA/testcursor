// Страж маяка: каменный великан на скелете из пака, тело из глыб
import { THREE, G, clamp, angDiff, rand, pick, dist2, geo, p, merge, mat } from '../core.js';
import { heightAt } from '../zone.js';
import { defMob, LARGE, windup, move, face, fireShot } from '../mobs.js';
import { S } from '../data.js';
import { ring, burst, spark, quake, text } from '../fx.js';
import { vfx } from '../vfx.js';
import { collide, hurtBuild } from '../builds.js';
import { sfx } from '../audio.js';

const st = (r, s, i, top = '#a9a4a6', y = 0) => p(geo.ico(r, 2), '#4c4a58', [0, y, 0], [0, i, 0], s, { top, jit: .5, flat: true, seed: i }), moss = (r, pos, s) => p(geo.sph(r, 9, 6), '#4d8a3a', pos, [0, 0, .2], s, { top: '#8fc94c' }), core = (r, pos, c = '#ff9a2e') => p(geo.oct(r), c, pos, [0, 0, 0], [1, 1, 1], { glow: 1, top: '#ffd76a' });
// Глыбы по костям: [кость, геометрия]. Размеры в метрах, в осях кости
const PARTS = () => [
  ['hips', [st(.42, [1.25, .8, 1], 2)]], ['chest', [st(.72, [1.25, 1, .95], 1, '#a9a4a6', .2), moss(.38, [-.35, .82, -.1], [1.5, .4, 1.2]), moss(.3, [.5, .74, 0], [1.3, .4, 1.1]), core(.2, [0, .3, .68])]], ['head', [st(.36, [1.05, .9, 1], 3, '#a9a4a6', .22), p(geo.box(.55, .12, .2, .04), '#6b6772', [0, .4, .28]), core(.075, [.15, .26, .36]), core(.075, [-.15, .26, .36])]],
  ...['l', 'r'].flatMap((s, k) => [['upperarm' + s, [st(.32, [1, 1.15, 1], 4 + k, '#a9a4a6', .12)]], ['lowerarm' + s, [st(.28, [1, 1.25, 1], 6 + k, '#a9a4a6', .12)]], ['hand' + s, [st(.36, [1, 1, 1], 8 + k, '#a9a4a6', .1)]], ['upperleg' + s, [st(.3, [1, 1.2, 1], 10 + k, '#8f8a90', .15)]], ['lowerleg' + s, [st(.29, [1, 1.15, 1], 12 + k, '#8f8a90', .15)]], ['foot' + s, [st(.3, [1, .6, 1.3], 14 + k, '#8f8a90', .06)]]]),
];
const blast = (r, k) => (x, z) => G.blast(x, z, r, G.guard?.dmg * k || 0);
defMob('guardian', {
  n: 'Страж маяка', boss: true, rig: 'bonegolem', k: 1.75, look: { hide: /./, dis: '#ffb340' }, c: LARGE, hp: 2400, dmg: 30, spd: 2.5, r: 1.7, h: 4.6, see: 99, range: 3.6, wind: 1, cd: 1.5, xp: 400, fx: '#ffb340', shot: { kind: 'orb', v: 12, y: 2 }, weak: { ice: 1.2 }, loot: [['crystal', 6, 8], ['essence', 5, 7], ['coin', 25, 35], ['soul', 1, 1]],
  init(m) { G.guard = m; const M = m.stone = mat({ rim: 1.6, dis: '#ffb340', glow: 3 }); m.R.m = M; m.R.baseEm = M.emissive.clone(); for (const [b, L] of PARTS()) { const o = m.R.bones[b]; if (!o) continue; const x = new THREE.Mesh(merge(L), M); m.R.attachTo(o, x); x.receiveShadow = true; } m.st = 'wake'; m.t = 0; m.R.shot('Melee_2H_Slam', { from: 0, speed: .8 }); },
  onWake() { }, die() { S.won = true; quake(1.2); G.stop = .35; setTimeout(() => { sfx.level(); G.ui.victory(); G.save(); }, 3600); },
  ai(m, d, dt) {
    const pl = G.player, D = m.D, rage = m.hp < m.max * .5; if (pl.dead) { m.st = 'chase'; m.cd = 2; return; }
    if (m.st === 'wake') { if (m.t > 1.7) { m.st = 'chase'; m.cd = .6; } return; } if (rage && !m.roared) { m.roared = true; sfx.roar(); quake(.8); G.ui.toast('Страж в ярости'); vfx.wave(m.x, m.z, 9, '#ff7a3a', .7); }
    if (m.st === 'chase' || m.st === 'idle') {
      if (d > 3.4) move(m, pl.x, pl.z, D.spd * (rage ? 1.5 : 1), dt); else face(m, pl.x, pl.z, 4, dt);
      if (m.cd < 0) { const T = rage ? .8 : 1.05, f = 2.6, a = d < 5 ? pick(['slam', 'slam', 'rain']) : pick(['rain', 'dash', 'dash', 'fan']); windup(m, { slam: { c: 'Melee_2H_Slam', i: .92 }, rain: { c: 'Melee_Unarmed_Smash', i: .92 }, dash: { c: 'Melee_Unarmed_Punch', i: .5 }, fan: { c: 'Melee_1H_Slash', i: .57 } }[a], T); m.a = a;
        if (a === 'slam') { m.rot = Math.atan2(pl.x - m.x, pl.z - m.z); ring(m.x + Math.sin(m.rot) * f, m.z + Math.cos(m.rot) * f, 3.9, T, '#ff3b30', blast(3.9, 1)); } if (a === 'rain') for (let i = 0; i < (rage ? 7 : 4); i++) ring(pl.x + (i ? rand(-6, 6) : 0), pl.z + (i ? rand(-6, 6) : 0), 2.2, T + .2 + i * .22, '#ff7a1f', blast(2.2, .75)); }
    } else if (m.st === 'wind') { if (m.a !== 'slam' && m.t < m.w * .7) face(m, pl.x, pl.z, 6, dt); if (m.t > m.w) { m.st = m.a === 'dash' ? 'dash' : 'rec'; m.t = 0; m.did = false; if (m.a === 'fan') for (let i = -2; i <= 2; i++) fireShot(m, { a: m.rot + i * .28, mul: .6, flat: false }); } }
    else if (m.st === 'dash') { const sp = rage ? 17 : 14; m.v = 4; m.x += Math.sin(m.rot) * sp * dt; m.z += Math.cos(m.rot) * sp * dt; if (heightAt(m.x, m.z) < 1) m.t = 9; const b = collide(m, D.r, true); if (b) hurtBuild(b, 200 * dt + 6); if (Math.random() < dt * 40) burst(m.x, m.y + .2, m.z, '#9a8a70', 3, 3, .14); if (!m.did && d < 2.8) { m.did = true; G.hurt(m.dmg, m.x, m.z, m); quake(.6); } if (m.t > .75) { m.st = 'rec'; m.t = 0; } }
    else if (m.t > (rage ? .7 : 1.1)) { m.st = 'chase'; m.cd = rage ? .5 : D.cd; }
  },
});
