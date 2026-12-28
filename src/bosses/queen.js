// Матка жиж: скачет, прыгает на голову, плюётся слизью, катится. На половине здоровья отделяет дочерей
import { THREE, G, U, clamp, damp, lerp, smooth, rand, pick, dist2, angDiff, geo, p, merge, mesh, mat } from '../core.js';
import { heightAt, Z } from '../zone.js';
import { prop, propMat, hasProp } from '../assets.js';
import { defMob, spawnMob, mobs, hitMob, move, face, windup, count } from '../mobs.js';
import { shoot, field } from '../combat.js';
import { S, xpNeed } from '../data.js';
import * as FX from '../fx.js';
import { vfx } from '../vfx.js';
import { sfx } from '../audio.js';
import { crysGeo } from '../zones/cave-mobs.js';

const { ring, burst, spark, quake, buzz } = FX, GREEN = '#7dffb0', R = 1.85;
// Лужа слизи: жжёт и вязнет
const puddles = []; let pudG, pudM;
export function puddle(x, z, r = 1.5, t = 5) {
  if (lost(x, z)) return; pudG ??= new THREE.CircleGeometry(1, 26).rotateX(-Math.PI / 2); pudM ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime }, vertexShader: 'varying vec2 v;varying vec3 w;void main(){v=position.xz;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}', fragmentShader: 'varying vec2 v;varying vec3 w;uniform float uTime;void main(){float a=atan(v.y,v.x),d=length(v)+sin(a*3.+w.x)*.07+sin(a*7.+w.z*2.)*.04;if(d>.93)discard;float b=sin(w.x*5.+uTime*2.)*sin(w.z*5.-uTime*1.7);vec3 c=mix(vec3(.05,.36,.2),vec3(.16,.72,.38),smoothstep(.93,.2,d));c+=smoothstep(.75,.95,b)*vec3(.4,.8,.5)+smoothstep(.8,.92,d)*vec3(.2,.7,.4);gl_FragColor=vec4(c,.86);\n#include <colorspace_fragment>\n}' });
  const o = puddles.find(q => !q.visible) || (puddles.length < 14 ? (() => { const q = new THREE.Mesh(pudG, pudM); q.renderOrder = 2; q.visible = false; G.scene.add(q); puddles.push(q); return q; })() : null); if (!o) return; o.visible = true; o.position.set(x, heightAt(x, z) + .05 + puddles.indexOf(o) * .002, z); o.rotation.y = rand(6.28); o.scale.setScalar(.01);
  const f = field({ x, z, r, t, delay: .25, every: .6, T: t, tick: () => { const q = G.player; if (!q.dead && !q.rolling && dist2(q.x, q.z, x, z) < r) { q.slowT = .8; G.hurt(6, x, z); } }, each: () => { o.scale.setScalar(r * Math.min(1, (f.T - f.t) * 6, f.t * 2.5)); const q = G.player; if (dist2(q.x, q.z, x, z) < r) q.slowT = Math.max(q.slowT || 0, .15); }, end: () => { o.visible = false; } }); return f;
}
const lost = (x, z) => Z.inWall?.(x, z), splash = (m, n = 26, v = 6) => { burst(m.x, m.y + .5, m.z, '#4fd69a', n, v, .2); spark(m.x, m.y + .6, m.z, GREEN, { n: 12, v: 4, up: 3, g: 8, s: .3, l: .6 }); };
const next = (m, cd) => { m.st = 'chase'; m.t = 0; m.cd = cd; m.hop = 0; };

defMob('queen', {
  n: 'Матка жиж', boss: true, hp: 2600, dmg: 22, spd: 3.2, r: 1.75, h: 3, see: 99, range: 4, wind: .8, cd: 1.3, xp: 260, k: 1, fx: '#4fd69a', em: ['#0c4a34', .4], phases: [.5], weak: { ice: 1.25 }, zoom: 1.35, loot: [['crystal', 6, 8], ['coin', 25, 30], ['soul', 1, 1], ['essence', 3, 5]],
  make() {
    const g = new THREE.Group(), b = new THREE.Group(), m = mat({ transparent: true, opacity: .74, rim: 3.4, depthWrite: true }); g.add(b);
    const inn = new THREE.Group(); b.add(inn); mesh([p(geo.ico(.5, 2), '#c8ff5a', [0, 1.2, -.1], [0, 0, 0], [1, 1.1, 1], { top: '#f4ffc0', jit: .3, glow: .55 }), p(geo.ico(.3, 1), '#8fe04a', [.35, 1.55, .1], [0, 0, 0], [1, 1, 1], { glow: .4 })], mat({ glow: 1.5 }), inn).castShadow = false;
    for (const [n, x, y, z, s, rx, ry, rz] of [['skull', .75, 1.15, .75, 1.1, .3, .5, .2], ['pickaxe', -.95, 1, .35, 1.1, .5, .3, .9], ['ribcage', -.2, .8, -.95, .9, 1, 0, .4], ['skull', -.55, 1.75, .6, .9, -.4, -.5, .1], ['bone-A', .9, .7, -.4, 1.1, .8, .3, 1.2], ['gold-bar', .2, .55, 1, 1.2, .4, .8, .3], ['money-single', .5, 1.9, -.3, 1.6, 1, .4, 0], ['money-single', -.8, .5, .9, 1.6, .3, 1, .6]]) if (hasProp(n)) { const o = new THREE.Mesh(prop(n), propMat()); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.setScalar(s); inn.add(o); }
    const skin = mesh([p(geo.sph(R, 34, 22), '#0f7a58', [0, 1.28, 0], [0, 0, 0], [1, .8, 1], { top: '#8dffc0', jit: .13 }), ...[...Array(11)].map((_, i) => p(geo.sph(.42 + (i % 3) * .12, 12, 8), '#0f7a58', [Math.cos(i * .571) * 1.62, .22, Math.sin(i * .571) * 1.62], [0, 0, 0], [1, .62, 1], { top: '#4fd69a' }))], m, b); skin.renderOrder = 2;
    const face = new THREE.Group(); b.add(face); mesh([-1, 1].flatMap(s => [p(geo.sph(.27, 14, 10), '#12301f', [s * .55, 1.72, 1.4], [-.2, s * .34, 0], [1, 1.25, .5]), p(geo.sph(.085, 8, 6), '#ffffff', [s * .55 + .09, 1.85, 1.54], [0, 0, 0], [1, 1, .6], { glow: .8 }), p(geo.box(.5, .1, .12, .04), '#0a5a3e', [s * .55, 2.13, 1.3], [-.4, s * .3, s * .42])]).concat(p(geo.sph(.34, 14, 8), '#0c2418', [0, 1.12, 1.62], [.1, 0, 0], [1.5, .5, .4]), ...[-1, 0, 1].map(i => p(geo.cone(.075, .2, 5), '#f4ffe0', [i * .24, 1.2, 1.76], [3.3, 0, 0]))), mat({ rim: .6 }), face);
    const crown = new THREE.Mesh(crysGeo('v', 4, 8), mat({ glow: 2, rim: 1.8 })); crown.scale.setScalar(1.05); crown.position.set(0, 2.5, -.1); crown.castShadow = true; b.add(crown); return { g, b, m, inn, face, crown };
  },
  init(m) { m.st = 'grow'; m.immune = true; m.t = 0; m.hop = 0; m.sq = .05; m.big = 1; m.kind = 0; },
  // sq: сжатие по высоте; само тянется к нужному
  anim(m, dt, time) {
    const { M } = m, q = m.st, want = q === 'grow' ? smooth(.5, 1.7, m.t) * (1 + Math.sin(m.t * 9) * .12 * smooth(2.4, 1.2, m.t)) : q === 'wind' ? 1 - smooth(0, .7, m.t / m.w) * .34 + Math.sin(time * 40) * .02 : q === 'air' ? lerp(1.28, .95, clamp(m.t / m.T)) : q === 'flat' ? .5 + smooth(.2, 1.2, m.t) * .5 : q === 'dizzy' ? .72 + Math.sin(time * 7) * .05 : 1 + (m.alt > .02 ? .14 : -.07) + Math.sin(time * 3.4) * .03;
    m.sv = (m.sv || 0) + ((want - m.sq) * 190 - (m.sv || 0) * 15) * dt; m.sq = clamp(m.sq + m.sv * dt, .05, 1.7); const s = m.sq, w = Math.min(1.5, 1 / Math.sqrt(Math.max(s, .3))) * (q === 'grow' ? smooth(0, 1.2, m.t) : 1) * m.big; M.b.scale.set(w, s * m.big, w); M.b.position.y = m.alt; M.b.rotation.x = q === 'roll' ? M.b.rotation.x + dt * 9 : damp(M.b.rotation.x % 6.2832, 0, 12, dt); M.b.rotation.z = q === 'dizzy' ? Math.sin(time * 5) * .12 : damp(M.b.rotation.z, 0, 8, dt);
    M.inn.rotation.y = Math.sin(time * .7) * .5; M.inn.position.y = Math.sin(time * 1.9) * .08; M.face.visible = q !== 'roll'; if (q === 'dizzy' && Math.random() < dt * 12) spark(m.x + Math.cos(time * 5) * 1.1, m.y + 3.1, m.z + Math.sin(time * 5) * 1.1, '#ffe45a', { v: .2, up: .3, s: .28, l: .5 });
  },
  die(m) {
    S.flags.queen = 1; m.dieT = .5; splash(m, 60, 9); vfx.wave(m.x, m.z, 9, GREEN, .8); vfx.boom('nova', m.x, m.y, m.z, 5); quake(1.2); G.stop = .3; buzz(250); sfx.splat(); for (let i = 0; i < 5; i++) burst(m.x + rand(-2, 2), m.y + rand(.5, 2.4), m.z + rand(-2, 2), pick(['#8dffc0', '#4fd69a', '#a884ff']), 12, 7, .22);
    setTimeout(() => { for (const o of [...mobs]) if (/slime/.test(o.k) && o.hp > 0) { o.whole = true; hitMob(o, 9999, 0, 0); } }, 350); S.hp += 20; setTimeout(() => { sfx.level(); G.ui.title('Сердце грота', '+20 к здоровью навсегда'); G.save(); G.ui.refresh(); }, 2200);
  },
  ai(m, d, dt, time) {
    const pl = G.player, D = m.D, rage = m.hp < m.max * .5; m.v = 0;
    if (m.st === 'grow') { if (Math.random() < dt * 20) spark(m.x + rand(-1.6, 1.6), m.y + .2, m.z + rand(-1.6, 1.6), GREEN, { v: .4, up: 1.8, g: 3, s: .24, l: .8 }); if (m.t > 2.3) { m.immune = false; next(m, .7); } return; }
    if (pl.dead) { m.st = 'chase'; m.cd = 2; m.alt = damp(m.alt, 0, 8, dt); return; }
    if (m.st === 'chase' || m.st === 'idle') {
      if (rage && !m.kin && m.alt < .05) { m.kin = true; m.st = 'flat'; m.t = 0; m.big = .84; sfx.roar(); quake(.7); splash(m, 40, 8); G.ui.toast('Матка отделила дочерей'); for (const s of [-1, 1]) { const a = m.rot + s * 1.4, o = spawnMob('cslime', m.x + Math.sin(a) * 2.6, m.z + Math.cos(a) * 2.6, { stay: true, elite: true, hp: 1.1 }); if (o) { o.kx = Math.sin(a) * 9; o.kz = Math.cos(a) * 9; o.aggro = 60; } } return; }
      // идёт прыжками
      const P = rage ? .74 : .9; m.hop += dt; const q = m.hop / P, k = clamp((q - .3) / .55); if (q < .3) { face(m, pl.x, pl.z, 7, dt); m.alt = 0; } else if (q < .85) { if (d > 2.7) move(m, pl.x, pl.z, D.spd * (rage ? 2.5 : 2.1), dt); m.alt = Math.sin(k * Math.PI) * (d > 2.7 ? 1 : .4); } else if (m.alt > 0) { m.alt = 0; m.sv = -3.4; sfx.slime(); quake(.16); burst(m.x, m.y + .1, m.z, '#4fd69a', 7, 3.4, .13); if (d < 2.5 && !pl.rolling) G.hurt(m.dmg * .5, m.x, m.z, m); } if (q >= 1) m.hop = 0;
      if (m.cd < 0 && m.alt === 0) { const few = count('slime') + count('cslime') < 3, a = d > 7 ? pick(['leap', 'roll', 'spit']) : pick(['leap', 'spit', 'roll', few ? 'call' : 'leap', rage ? 'spiral' : 'spit']); m.a = a === m.a ? pick(['leap', 'spit']) : a; const T = { leap: .7, spit: .62, roll: .8, call: .7, spiral: .8 }[m.a] * (rage ? .85 : 1); windup(m, {}, T); if (m.a === 'leap') m.jumps = rage ? 2 : 1; if (m.a === 'roll') { m.rot = Math.atan2(pl.x - m.x, pl.z - m.z); FX.strip?.(m.x, m.z, m.rot, 13, 3.4, T, '#ff3b30'); if (!FX.strip) for (let i = 1; i < 5; i++) ring(m.x + Math.sin(m.rot) * i * 2.7, m.z + Math.cos(m.rot) * i * 2.7, 1.6, T, '#ff3b30'); } }
    } else if (m.st === 'wind') {
      if (m.a === 'leap' || m.a === 'spit') face(m, pl.x, pl.z, 8, dt); if (m.t < m.w) return; m.t = 0; m.n = 0;
      if (m.a === 'leap') jump(m, pl); else if (m.a === 'spit') m.st = 'spit'; else if (m.a === 'roll') { m.st = 'roll'; m.did = false; m.pud = 0; sfx.slime(); } else if (m.a === 'spiral') m.st = 'spiral';
      else { for (let i = 0; i < (rage ? 3 : 2); i++) { const a = m.rot + rand(-2.4, 2.4), o = spawnMob('slime', m.x + Math.sin(a) * 2.3, m.z + Math.cos(a) * 2.3, { stay: true, hp: 1.3 }); if (o) { o.kx = Math.sin(a) * 8; o.kz = Math.cos(a) * 8; o.aggro = 60; } } sfx.splat(); splash(m, 20); m.st = 'flat'; m.t = .5; }
    } else if (m.st === 'air') { const k = clamp(m.t / m.T); m.x = lerp(m.x0, m.tx, k); m.z = lerp(m.z0, m.tz, k); m.alt = Math.sin(Math.PI * k ** .85) * 6.4; if (k >= 1) { m.alt = 0; m.sv = -7; G.blast(m.x, m.z, 3.3, m.dmg * 1.25); vfx.wave(m.x, m.z, 5.4, GREEN, .5); splash(m); sfx.splat(); puddle(m.x, m.z, 2.5, rage ? 6 : 4.5); if (--m.jumps > 0) jump(m, pl); else { m.st = 'flat'; m.t = 0; } } }
    else if (m.st === 'flat') { if (m.t > (rage ? 1.1 : 1.5)) next(m, rage ? .5 : D.cd); }
    else if (m.st === 'spit') { face(m, pl.x, pl.z, 6, dt); const n = rage ? 8 : 5; if (m.t > m.n * .15) { const T = 1, a = rand(6.28), q = m.n ? rand(1, 3.6) : 0, x = pl.x + Math.cos(a) * q + Math.sin(pl.mA ?? 0) * pl.v * .5, z = pl.z + Math.sin(a) * q + Math.cos(pl.mA ?? 0) * pl.v * .5; m.n++; m.sv = -2; if (!lost(x, z)) { const l = Math.max(.5, dist2(x, z, m.x, m.z)); ring(x, z, 1.5, T, '#ff7a1f'); shoot({ team: 'mob', src: m, kind: 'slime', x: m.x, y: m.y + 2.6, z: m.z, a: Math.atan2(x - m.x, z - m.z), v: l / T, g: 17, tx: x, tz: z, ty: heightAt(x, z), dmg: m.dmg * .7, r: .5, life: 1.6, stick: s => { puddle(s.x, s.z, 1.5, 4.5); sfx.splat(); burst(s.x, s.y + .1, s.z, '#4fd69a', 8, 3, .12); } }); sfx.slime(); } if (m.n >= n) { m.st = 'flat'; m.t = rage ? .4 : .5; } } }
    else if (m.st === 'roll') { const sp = rage ? 16 : 13.5, x = m.x, z = m.z; m.x += Math.sin(m.rot) * sp * dt; m.z += Math.cos(m.rot) * sp * dt; const o = { x: m.x, z: m.z }; Z.push?.(m, D.r); const wall = dist2(o.x, o.z, m.x, m.z) > .06; if ((m.pud -= dt) < 0) { m.pud = .24; puddle(m.x, m.z, 1.3, 3.6); } if (!m.did && d < 2.6) { m.did = true; G.hurt(m.dmg * 1.1, m.x - Math.sin(m.rot) * 2, m.z - Math.cos(m.rot) * 2, m); } if (wall && m.t > .15) { m.st = 'dizzy'; m.t = 0; quake(.9); sfx.slam(); m.sv = -8; splash(m, 30); } else if (m.t > 1.05) { m.st = 'flat'; m.t = .3; } }
    else if (m.st === 'dizzy') { if (m.t > 2.3) next(m, .5); }
    else if (m.st === 'spiral') { if (m.t > m.n * .12) { m.n++; const a = m.n * .33; for (let i = 0; i < 3; i++) { const q = a + i * 2.094; shoot({ team: 'mob', src: m, kind: 'slime', x: m.x + Math.sin(q) * 1.7, y: m.y + 1, z: m.z + Math.cos(q) * 1.7, a: q, v: 7.5, dmg: m.dmg * .55, r: .35, life: 2.4 }); } if (m.n % 3 === 0) sfx.slime(); m.sv = -1.5; } if (m.t > 2.6) { m.st = 'flat'; m.t = 0; } }
  },
});
function jump(m, pl) { m.st = 'air'; m.t = 0; m.T = .95; m.x0 = m.x; m.z0 = m.z; let x = pl.x + Math.sin(pl.mA ?? 0) * pl.v * .35, z = pl.z + Math.cos(pl.mA ?? 0) * pl.v * .35; const e = { x, z }; Z.push?.(e, m.D.r); m.tx = e.x; m.tz = e.z; m.rot = Math.atan2(e.x - m.x, e.z - m.z); ring(e.x, e.z, 3.3, m.T, '#ff3b30'); sfx.slime(); burst(m.x, m.y + .1, m.z, '#4fd69a', 12, 4, .15); }
