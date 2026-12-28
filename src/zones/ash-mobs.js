// Враги Пепельного острова: магмовая жижа, огненный осколок, пепельные скелеты, огнекрыл, кованый страж форта
import { THREE, G, clamp, damp, rand, pick, dist2, geo, p, merge, mat } from '../core.js';
import { defMob, MOBS, LARGE, move, face, windup, fireShot, sees } from '../mobs.js';
import { S } from '../data.js';
import { ring, spark, quake } from '../fx.js';
import { vfx } from '../vfx.js';
import { sfx } from '../audio.js';
import { crackTex } from './ash-lava.js';
import { flame, flames, puddle } from './ash-fire.js';
import { limb } from './ash-flora.js';
const { ico, oct, sph, cone } = geo, PI = Math.PI;

// Раскалённые трещины поверх обычного материала: рисунок плит ложится по координатам модели. k: частота, w: ширина шва; m.vein.value = яркость
export function veins(m, k = .5, w = .12, power = 1) {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey(), u = m.vein = { value: power }; m.customProgramCacheKey = () => `${key}v${k}_${w}`;
  m.onBeforeCompile = s => { prev(s); Object.assign(s.uniforms, { uAC: { value: crackTex() }, uVein: u }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAP,vAN;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvAP=position;vAN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAP,vAN;uniform sampler2D uAC;uniform float uVein,uTime;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 an=abs(vAN); vec2 q=an.y>max(an.x,an.z)?vAP.xz:an.x>an.z?vAP.zy:vAP.xy; float ln=1.-smoothstep(${(w * .15).toFixed(3)},${w.toFixed(3)},texture2D(uAC,q*${k.toFixed(3)}).r),pu=.78+.22*sin(uTime*2.4+vAP.y*4.); diffuseColor.rgb*=1.-ln*.5*min(1.,uVein); totalEmissiveRadiance+=mix(vec3(1.1,.1,.01),vec3(2.9,.8,.12),ln)*ln*pu*uVein; }`); }; return m;
}

// ---------- магмовая жижа: корка с трещинами, при смерти лужа огня
const magmaG = () => { const b = p(ico(.66, 4), '#ff5a14', [0, .46, 0], [0, 0, 0], [1.05, .82, 1], { top: '#40343a', jit: .16 }), c = b.attributes.color, q = b.attributes.position; for (let i = 0; i < c.count; i++) { const k = clamp(1 - (q.getY(i) - .02) / .3); c.setXYZW(i, .035 + k * .9, .026 + k * .1, .03 + k * .005, 1 - k * .9); } return merge([b, ...[[0, .92, -.1, .24], [.32, .74, -.22, .2], [-.34, .72, -.16, .21], [.1, .7, -.46, .18]].map(([x, y, z, r], i) => p(cone(r, r * 2.4, 5), '#2a242c', [x, y, z], [-.5 + z, i, -x * 1.4], [1, 1, 1], { top: '#7c707c', flat: true })), ...[1, -1].map(s => p(sph(.095, 8, 6), '#ffe07a', [s * .23, .58, .56], [0, 0, s * .5], [1.25, .8, .6], { glow: 1, top: '#fff6c8' })), p(sph(.1, 8, 5), '#ffb02a', [0, .34, .62], [0, 0, 0], [1.7, .55, .5], { glow: 1 })]); };
let mG; defMob('magma', {
  n: 'Магмовая жижа', hp: 74, dmg: 16, spd: 3, r: .62, h: 1.1, see: 11, range: 1.7, wind: .6, cd: 1.6, lunge: 9, xp: 24, fx: '#ff7a2a', em: ['#401004', .5], weak: { ice: 1.6 }, res: { fire: .25 }, loot: [['ember', 0, 1], ['coin', 0, 2]],
  make() { const g = new THREE.Group(), b = new THREE.Group(), m = veins(mat({ rim: 1.8, glow: 2 }), .62, .16); const x = new THREE.Mesh(mG ??= magmaG(), m); x.castShadow = true; b.add(x); g.add(b); return { g, b, m }; },
  anim(m, dt, time, w, h) { const hop = m.v ? Math.abs(Math.sin(m.ph * .8)) : 0, s = 1 + Math.sin(m.ph * 1.2) * .05 - w * .34 + h * .3 + hop * .18, B = m.M.b; B.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); B.position.y = hop * .4 + h * .6; m.M.m.vein.value = 1 + w * 2; flames(dt, 5 + w * 26, k => flame(m.x + rand(-.4, .4), m.y + .4 + B.position.y, m.z + rand(-.4, .4), 0, .8, 0, .14, .42 * k, .5)); },
  die(m) { puddle(m.x, m.z, 1.6, 3.6, m.dmg * .4, m); sfx.lava(); },
});

// ---------- огненный осколок: обсидиановые лезвия вокруг ядра, стреляет углями
let cG, cH; defMob('cinder', {
  n: 'Огненный осколок', ai: 'shoot', hp: 66, dmg: 18, spd: 3.2, r: .6, h: 2, see: 15, range: 11, wind: .75, cd: 2.1, xp: 32, fx: '#ff8a3a', em: ['#5a1604', .5], weak: { ice: 1.5 }, res: { fire: .25 }, shot: { kind: 'ember', v: 12.5, y: 1.4 }, loot: [['ember', 1, 1], ['obsidian', 0, 1]],
  make() { cG ??= merge([p(ico(.27, 2), '#ff7a1a', [0, 0, 0], [0, 0, 0], [1, 1.25, 1], { glow: 1, top: '#ffd050' }), ...[0, 1, 2, 3, 4].map(i => { const a = i * 1.257; return p(oct(.24), '#231c2c', [Math.cos(a) * .3, i % 2 * .3 - .12, Math.sin(a) * .3], [Math.sin(a) * .5, a, -Math.cos(a) * .5], [.8, 2, .8], { top: '#7a6a86', flat: true }); })]); cH ??= merge([0, 1, 2, 3, 4, 5].map(i => { const a = i * PI / 3; return p(oct(.15), '#2a2130', [Math.cos(a) * .92, Math.sin(i * 2) * .2, Math.sin(a) * .92], [.2, -a, .9], [.7, 2.3, .5], { top: i % 2 ? '#ff8a3a' : '#8a7a96', flat: true }); }));
    const g = new THREE.Group(), b = new THREE.Group(), m = mat({ rim: 2, glow: 2.6 }), h = new THREE.Mesh(cH, m), c = new THREE.Mesh(cG, m); c.castShadow = h.castShadow = true; b.add(c, h); b.position.y = 1.35; g.add(b); return { g, b, m, spin: h }; },
  anim(m, dt, time, w, h) { const { b, spin } = m.M; b.position.y = 1.35 + Math.sin(time * 2.2 + m.ph * .1) * .16; b.rotation.y += dt * 1.2; spin.rotation.y -= dt * (2.4 + w * 16); spin.scale.setScalar(1 + w * .35 - h * .3); b.scale.setScalar(1 + w * .18); flames(dt, 9 + w * 40, k => flame(m.x + rand(-.15, .15), m.y + b.position.y, m.z + rand(-.15, .15), 0, .9, 0, .16, .5 * k, .5)); },
  die(m) { vfx.impact('ember', m.x, m.y + 1.3, m.z, 2); },
});

// ---------- пепельные скелеты: тёмные кости, жар в трещинах
const ash = (base, o) => { const B = MOBS[base]; defMob(o.k, { ...B, res: { fire: .3 }, weak: { ice: 1.4 }, fx: '#c8b8ae', look: { tint: '#7d7076', emissive: '#260802', glowColor: '#ff7a1a', rim: 1.5, dis: '#ff6a1a' }, init(m) { veins(m.R.m, .42, .15, m.elite ? 1.8 : 1.1); }, ...o }); };
ash('minion', { k: 'ashling', n: 'Пепельный скелет', hp: 72, dmg: 17, spd: 3.7, xp: 28, loot: [['bone', 0, 2], ['coin', 1, 3], ['ember', 0, 1]] });
ash('skelrogue', { k: 'ashrogue', n: 'Пепельный лазутчик', hp: 80, dmg: 18, spd: 5.2, xp: 36, loot: [['bone', 0, 2], ['coin', 1, 4], ['obsidian', 0, 1]] });
ash('skelwar', { k: 'ashwar', n: 'Пепельный воин', hp: 116, dmg: 22, spd: 3.3, xp: 48, loot: [['bone', 1, 2], ['coin', 2, 5], ['obsidian', 0, 1], ['ingot', 0, 1]] });
defMob('firebat', { ...MOBS.bat, n: 'Огнекрыл', k: .74, hp: 52, dmg: 16, spd: 5.8, alt: 1.8, see: 16, xp: 22, fx: '#ff7a3a', res: { fire: .3 }, weak: { ice: 1.5 }, look: { tint: new THREE.Color(5, 1.7, 1.1), emissive: '#300a04', dis: '#ff6a1a', rim: 2 }, init(m) { veins(m.R.m, .5, .13, 1.2); }, loot: [['ember', 0, 1]] });

// ---------- кованый страж: мини-босс форта. Удар перед собой, круговой размах, дорожка огня, залп углей
const near = (m, r, mul, kind) => (x, z) => { if (m.hp > 0) G.blast(x, z, r, m.dmg * mul, kind); };
defMob('fortlord', {
  ...MOBS.bonegolem, n: 'Кованый страж', k: 1.18, hp: 780, dmg: 27, spd: 3, r: 1.15, h: 3.3, see: 15, xp: 190, res: { fire: .3 }, weak: { ice: 1.3 }, fx: '#ff9a4a', shot: { kind: 'ember', v: 13, y: 2 }, look: { tint: '#8a7a7c', emissive: '#2a0a02', glowColor: '#ffb02a', rim: 1.7, dis: '#ff7a1a' }, loot: [['obsidian', 3, 4], ['ember', 3, 4], ['coin', 14, 20], ['ingot', 2, 3]],
  init(m) { veins(m.R.m, .34, .17, 1.4); const b = m.R.bones.chest, M = mat({ glow: 2.4 }); if (b) m.R.attachTo(b, new THREE.Mesh(merge([1, -1].flatMap(s => [limb([[s * .5, .25, -.1], [s * .95, .75, -.2], [s * 1, 1.35, -.05]], [.2, .15, 0], { s: 5, c: '#2c2630', top: '#8a7f8c', flat: true, tip: ['#ff7a1a', .6] }), limb([[s * .35, .45, -.3], [s * .55, 1.05, -.55], [s * .45, 1.55, -.6]], [.17, .12, 0], { s: 5, c: '#2c2630', top: '#8a7f8c', flat: true, tip: ['#ff7a1a', .6] })])), M)); },
  onWake(m) { sfx.roar(); quake(.7); vfx.wave(m.x, m.z, 7, '#ff8a3a', .6); G.ui.title('Кованый страж', 'Последний приказ форта'); },
  die(m) { S.flags.ashfort = 1; quake(.8); puddle(m.x, m.z, 2.6, 3); G.ui.toast('Страж пал. Золотой сундук открыт'); G.save(); },
  ai(m, d, dt) {
    const pl = G.player, D = m.D, rage = m.hp < m.max * .45; m.R.m.vein.value = damp(m.R.m.vein.value, m.st === 'wind' ? 3.4 : rage ? 2.2 : 1.4, 6, dt); if (rage && !m.rg) { m.rg = 1; sfx.roar(); quake(.5); vfx.wave(m.x, m.z, 6, '#ff5a1a', .5); }
    if (m.st === 'wind') { if (m.a !== 'slam' && m.t < m.w * .7) face(m, pl.x, pl.z, 6, dt); if (m.t > m.w) { m.st = 'hit'; m.t = 0; if (m.a === 'volley') for (let i = -1; i < 2; i++) fireShot(m, { a: m.rot + i * .24, mul: .6 }); } return; }
    if (m.st === 'hit') { if (m.t > .5) { m.st = 'chase'; m.cd = D.cd * rand(.7, 1.1) * (rage ? .7 : 1); } return; }
    if (dist2(pl.x, pl.z, m.hx, m.hz) > 22 || !sees(m, d)) { m.st = 'idle'; m.aggro = 0; if (dist2(m.x, m.z, m.hx, m.hz) > 1.2) move(m, m.hx, m.hz, D.spd, dt); m.hp = Math.min(m.max, m.hp + dt * 60); return; }
    m.st = 'chase'; m.aggro = Math.max(m.aggro, 3); if (d > 3.2) move(m, pl.x, pl.z, D.spd * (d > 8 ? 1.5 : 1) * (rage ? 1.2 : 1), dt); else face(m, pl.x, pl.z, 5, dt); if (m.cd > 0) return;
    const a = m.a = d < 5 ? pick(['slam', 'slam', 'spin', 'trail']) : pick(['trail', 'volley']), T = rage ? .8 : 1; windup(m, { slam: { c: 'Melee_2H_Slam', i: .92 }, spin: { c: 'Melee_2H_Attack', i: .47 }, trail: { c: 'Melee_2H_Slam', i: .92 }, volley: { c: 'Melee_Unarmed_Punch', i: .5 } }[a], T); const A = m.rot = Math.atan2(pl.x - m.x, pl.z - m.z), sn = Math.sin(A), cs = Math.cos(A);
    if (a === 'slam') ring(m.x + sn * 2.7, m.z + cs * 2.7, 3.5, T, '#ff3b30', near(m, 3.5, 1, 'slam')); if (a === 'spin') ring(m.x, m.z, 4.3, T, '#ff3b30', near(m, 4.3, .8, 'slam')); if (a === 'trail') for (let i = 0; i < 5; i++) { const x = m.x + sn * (2.4 + i * 2.5), z = m.z + cs * (2.4 + i * 2.5); ring(x, z, 1.7, T + i * .14, '#ff7a1f', (x, z) => { if (m.hp <= 0) return; G.blast(x, z, 1.7, m.dmg * .7, 'fire'); puddle(x, z, 1.3, 2.4, m.dmg * .25, m); }); }
  },
});
