// Эффекты: осколки, искры, числа урона, круги-предупреждения, лут, тряска
import { THREE, G, clamp, rand, damp, dist2, mat } from './core.js';
import { Z, heightAt } from './zone.js';
import { itemMesh } from './models.js';
import { S, perk } from './data.js';
import { sfx } from './audio.js';

const NC = 220, NP = 700; let chunks, ci = 0, C = [], pts, P = [], pi = 0;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), col = new THREE.Color();
export let shakeAmt = 0; export const quake = v => { shakeAmt = Math.min(1.2, Math.max(shakeAmt, v)); };
export const buzz = ms => { try { if (G.started) navigator.vibrate?.(ms); } catch { /* вибрации нет */ } };
const rings = [], loot = [], texts = [], falls = [];

export function initFx() {
  chunks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ flatShading: true }), NC); chunks.frustumCulled = false; chunks.castShadow = false;
  for (let i = 0; i < NC; i++) { C.push({ l: 0 }); chunks.setMatrixAt(i, _m.makeScale(0, 0, 0)); chunks.setColorAt(i, col.set('#fff')); } G.scene.add(chunks);
  const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['c', 3], ['s', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(NP * n), n).setUsage(THREE.DynamicDrawUsage));
  for (let i = 0; i < NP; i++) P.push({ l: 0 });
  pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH: { value: 800 } }, vertexShader: 'attribute vec3 c;attribute float s;varying vec3 vc;uniform float uH;void main(){vc=c;vec4 q=modelViewMatrix*vec4(position,1.);gl_PointSize=s*uH/-q.z;gl_Position=projectionMatrix*q;if(s<=0.)gl_Position=vec4(9.,9.,9.,1.);}', fragmentShader: 'varying vec3 vc;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),2.)+smoothstep(.35,.1,d)*.9;gl_FragColor=vec4(vc*a,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  pts.frustumCulled = false; pts.renderOrder = 5; G.scene.add(pts);
}
export function burst(x, y, z, color, n = 8, pow = 3.5, size = .1) {
  if (G.low) n = Math.ceil(n * .6);
  for (let i = 0; i < n; i++) { const c = C[ci]; c.x = x; c.y = y; c.z = z; const a = rand(6.28), v = rand(.3, 1) * pow; c.vx = Math.cos(a) * v; c.vz = Math.sin(a) * v; c.vy = rand(.5, 1.3) * pow; c.l = c.L = rand(.45, .9); c.s = size * rand(.5, 1.4); c.r = rand(6); chunks.setColorAt(ci, col.set(color).multiplyScalar(rand(.75, 1.25))); ci = (ci + 1) % NC; }
  chunks.instanceColor.needsUpdate = true;
}
export function spark(x, y, z, color, { n = 1, v = 1, up = 1, s = .25, l = .8, g = 0, spread = .2 } = {}) {
  for (let i = 0; i < n; i++) { const p = P[pi]; pi = (pi + 1) % NP; const a = rand(6.28), q = rand(v); col.set(color); Object.assign(p, { x: x + rand(-spread, spread), y: y + rand(-spread, spread), z: z + rand(-spread, spread), vx: Math.cos(a) * q, vz: Math.sin(a) * q, vy: up * rand(.6, 1.2), g, s: s * rand(.6, 1.2), l: l * rand(.7, 1.2), r: col.r, gr: col.g, b: col.b }); p.L = p.l; }
}
export function text(x, y, z, t, cls = '') {
  if (texts.length > 18) { texts.shift().el.remove(); }
  const el = document.createElement('b'); el.className = 'dmg ' + cls; el.textContent = t; document.getElementById('floats').append(el); texts.push({ el, x: x + rand(-.3, .3), y, z, l: .9, vy: 2.4 });
}
// круг-предупреждение, заполняется к моменту удара
const ringG = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
// quiet: свой удар, а не угроза (тоньше и бледнее)
export function ring(x, z, r, time, color = '#ff3b30', done, quiet) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { t: { value: 0 }, c: { value: new THREE.Color(color) } }, vertexShader: 'varying vec2 u;void main(){u=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', defines: { K: quiet ? '.45' : '1.' }, fragmentShader: 'varying vec2 u;uniform float t;uniform vec3 c;void main(){float d=length(u);if(d>1.)discard;float a=(.16+smoothstep(.9,.97,d)*.7+step(d,t)*.3)*K;gl_FragColor=vec4(c,a);\n#include <colorspace_fragment>\n}' });
  const o = new THREE.Mesh(ringG, m); o.position.set(x, heightAt(x, z) + .12, z); o.scale.setScalar(r); o.renderOrder = 3; G.scene.add(o); rings.push({ o, t: 0, T: time, done });
}
export function drop(item, n, x, z, y0 = .8) {
  if (loot.length > 70) { const l = loot.shift(); gain(l.item, l.n); G.scene.remove(l.o); }
  const o = itemMesh(item); o.scale.setScalar(.62); o.receiveShadow = false; G.scene.add(o); const a = rand(6.28), v = rand(1, 2.4);
  loot.push({ item, n, o, x, y: heightAt(x, z) + y0, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rand(3.4, 5), t: 0 });
}
export function treeFall(n, geo, material, dir) { const o = new THREE.Mesh(geo, material); o.castShadow = true; o.position.set(n.x, n.y - .05, n.z); o.scale.setScalar(n.s); G.scene.add(o); falls.push({ o, t: 0, dir, n }); }
export function gain(item, n) { S.inv[item] = (S.inv[item] || 0) + n; if (item === 'wood') S.stats.wood += n; G.ui.gain(item, n); G.onGain?.(item, n); }
export function clearFx() { for (const l of loot) G.scene.remove(l.o); loot.length = 0; for (const r of rings) G.scene.remove(r.o); rings.length = 0; }

export function updateFx(dt) {
  shakeAmt = Math.max(0, shakeAmt - dt * 2.4); const pl = G.player;
  for (let i = 0; i < NC; i++) { const c = C[i]; if (c.l <= 0) continue; c.l -= dt; c.vy -= 15 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; const h = heightAt(c.x, c.z) + .04; if (c.y < h) { c.y = h; c.vy *= -.35; c.vx *= .6; c.vz *= .6; } c.r += dt * 8; _e.set(c.r, c.r * 1.3, 0); chunks.setMatrixAt(i, _m.compose(_v.set(c.x, c.y, c.z), _q.setFromEuler(_e), _s.setScalar(c.l > 0 ? c.s * Math.min(1, c.l / c.L * 2) : 0))); chunks.instanceMatrix.needsUpdate = true; }
  const A = pts.geometry.attributes; for (let i = 0; i < NP; i++) { const p = P[i]; if (p.l <= 0) { A.s.array[i] = 0; continue; } p.l -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = clamp(p.l / p.L), f = Math.min(1, k * 2, (1 - k) * 6); A.position.array.set([p.x, p.y, p.z], i * 3); A.c.array.set([p.r * f, p.gr * f, p.b * f], i * 3); A.s.array[i] = p.s; }
  for (const k in A) A[k].needsUpdate = true;
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; r.o.material.uniforms.t.value = r.t / r.T; if (r.t >= r.T) { G.scene.remove(r.o); r.o.material.dispose(); rings.splice(i, 1); r.done?.(r.o.position.x, r.o.position.z, r.o.scale.x); } }
  for (let i = loot.length - 1; i >= 0; i--) {
    const l = loot[i]; l.t += dt; const gy = Math.max(Z.outdoor ? -.1 : -99, heightAt(l.x, l.z)) + .15, d = dist2(l.x, l.z, pl.x, pl.z);
    if (l.t > .55 && d < 5 + l.t * .3 && !pl.dead) { const k = (7 + l.t * 9) * dt / (d || 1); l.x += (pl.x - l.x) * Math.min(1, k); l.z += (pl.z - l.z) * Math.min(1, k); l.y = damp(l.y, pl.y + .9, 9, dt); if (d < .6) { gain(l.item, l.n); sfx.loot(); spark(pl.x, pl.y + 1, pl.z, '#ffe9a0', { n: 3, v: 1.4, s: .16, l: .4 }); G.scene.remove(l.o); loot.splice(i, 1); continue; } }
    else { l.vy -= 14 * dt; l.y += l.vy * dt; l.x += l.vx * dt; l.z += l.vz * dt; if (l.y < gy) { l.y = gy; l.vy *= -.35; l.vx *= .5; l.vz *= .5; } }
    l.o.position.set(l.x, l.y + Math.sin(l.t * 3) * .05, l.z); l.o.rotation.y += dt * 2.4; if (l.t > 150) { G.scene.remove(l.o); loot.splice(i, 1); }
  }
  for (let i = falls.length - 1; i >= 0; i--) { const f = falls[i]; f.t += dt; const a = Math.min(1.5, f.t * f.t * 1.9); f.o.rotation.set(0, 0, 0); f.o.rotateOnWorldAxis(_v.set(Math.cos(f.dir), 0, -Math.sin(f.dir)), a); if (a >= 1.5 && !f.hit) { f.hit = 1; quake(.3); sfx.fall(); buzz(30); for (let k = 1; k < 5; k++) burst(f.n.x + Math.sin(f.dir) * k, f.n.y + .3, f.n.z + Math.cos(f.dir) * k, k > 2 ? '#7cc443' : '#8a5a34', 6, 3, .12); } if (f.t > 1.25) { G.scene.remove(f.o); falls.splice(i, 1); } }
  const w = innerWidth, h = innerHeight; for (let i = texts.length - 1; i >= 0; i--) { const t = texts[i]; t.l -= dt; t.y += t.vy * dt; t.vy *= .95; if (t.l <= 0) { t.el.remove(); texts.splice(i, 1); continue; } _v.set(t.x, t.y, t.z).project(G.camera); t.el.style.transform = `translate(${(_v.x * .5 + .5) * w}px,${(-_v.y * .5 + .5) * h}px) translate(-50%,-50%) scale(${1 + Math.max(0, t.l - .75) * 4})`; t.el.style.opacity = Math.min(1, t.l * 3); }
}
