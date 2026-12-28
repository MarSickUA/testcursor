// Видимая часть боя и магии. Вызовы одинаковы для всего кода, внутренности можно менять свободно
//   slash(rig|{x,y,z}, {rot, r, arc, tilt, color, t, flip})   след клинка дугой
//   projectile(kind, s) → {o, update(dt,s), end(x,y,z)}       kind: arrow fire ice storm light orb bone ember web
//   impact(kind, x,y,z, size)   попадание        boom(kind, x,y,z, r)   взрыв: slam fire meteor nova bone
//   beam(a, b, color, t, w)     молния           wave(x, z, r, color, t) кольцо по земле
//   smoke(x,y,z, {n,s,color,l,up,v})  дым        flame(x,y,z, s)         язык огня (звать каждый кадр с вероятностью)
//   circle(x, z, r, color, t)   светящийся круг  decal(x, z, r, kind, t) пятно: scorch frost crack
//   meteor(x, z, t), falling(x,y,z)
import { THREE, G, clamp, rand } from './core.js';
import { heightAt } from './zone.js';
import { prop, propMat } from './assets.js';
import { burst, spark } from './fx.js';
import { flash } from './lamps.js';

const live = []; // {t, T, o, f(k, dt)}
const add = (o, T, f) => { G.scene.add(o); live.push({ o, t: 0, T, f }); f(0, 0); return o; };
const COL = { arrow: '#ffe7b0', fire: '#ff8a3a', ice: '#8fe4ff', storm: '#ffe45a', light: '#fff0b0', orb: '#b98bff', bone: '#c9b8ff', hit: '#fff4d8', crit: '#ffd23e', slam: '#d8b27a', meteor: '#ff7a2a', nova: '#9be8ff', ember: '#ff6a2a' };
const addMat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(o), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const orbG = new THREE.IcosahedronGeometry(1, 2), ringG = new THREE.RingGeometry(.82, 1, 48).rotateX(-Math.PI / 2), planeG = new THREE.PlaneGeometry(1, 1);
const slashM = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, c: { value: new THREE.Color() } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform float k;uniform vec3 c;void main(){float h=k*1.5;float a=smoothstep(h-.55,h,v.x)*step(v.x,h)*(1.-smoothstep(.55,1.,k));a*=smoothstep(0.,.75,v.y)*smoothstep(1.,.93,v.y);gl_FragColor=vec4(c*a*1.6,a);\n#include <colorspace_fragment>\n}' });
function arcGeo(arc, r0 = .45) { const n = 24, P = [], UV = [], I = []; for (let i = 0; i <= n; i++) { const a = (i / n - .5) * arc; for (const [r, v] of [[r0, 0], [1, 1]]) { P.push(Math.sin(a) * r, 0, Math.cos(a) * r); UV.push(i / n, v); } if (i < n) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); return g; }
const arcs = {};

export const vfx = {
  init() { }, clear() { while (live.length) G.scene.remove(live.pop().o); },
  update(dt) { for (let i = live.length - 1; i >= 0; i--) { const e = live[i]; e.t += dt; const k = clamp(e.t / e.T); e.f(k, dt); if (k >= 1) { G.scene.remove(e.o); e.o.material?.dispose?.(); live.splice(i, 1); } } },
  slash(p, { rot = 0, r = 2, arc = 2.6, tilt = 0, color = '#fff2cc', t = .26, flip = false, y = 1 } = {}) { const m = new THREE.Mesh(arcs[arc] ??= arcGeo(arc), slashM()), q = new THREE.Group(); m.material.uniforms.c.value.set(color); m.scale.set(flip ? -r : r, r, r); m.rotation.z = tilt; q.add(m); q.position.set(p.x, (p.y || 0) + y, p.z); q.rotation.y = rot; add(q, t, k => { m.material.uniforms.k.value = k; }); },
  projectile(kind) {
    if (kind === 'arrow') { const m = new THREE.Mesh(prop('arrow-a'), propMat()), g = new THREE.Group(); m.rotation.y = -Math.PI / 2; g.add(m); const aim = s => { g.rotation.set(-Math.atan2(s.vy, Math.hypot(s.vx, s.vz)), Math.atan2(s.vx, s.vz), 0, 'YXZ'); }; return { o: g, update: (dt, s) => { aim(s); spark(s.x, s.y, s.z, '#fff0c8', { up: 0, v: .05, s: .09, l: .22, spread: .02 }); } }; }
    const c = COL[kind] || '#fff', o = new THREE.Mesh(orbG, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.4), fog: false })); o.scale.setScalar(kind === 'ice' ? .16 : .24); return { o, update: (dt, s) => { o.rotation.y += dt * 9; if (Math.random() < dt * 60) spark(s.x, s.y, s.z, c, { up: .2, v: .3, s: .34, l: .4, spread: .08 }); }, end: () => o.material.dispose() };
  },
  impact(kind, x, y, z, size = 1) { const c = COL[kind] || '#fff'; spark(x, y, z, c, { n: 9 * size | 0, v: 3 * size, up: 1.6, s: .24 * size, l: .4, g: 5 }); if (kind !== 'arrow' && kind !== 'hit') flash(x, y + .3, z, c, 26 * size, 8, .2); },
  boom(kind, x, y, z, r) { const c = COL[kind] || '#d8b27a'; burst(x, y + .2, z, kind === 'nova' ? '#cdf4ff' : '#9a8a70', 20, 6, .18); spark(x, y + .3, z, c, { n: 26, v: r * 1.7, up: 2.6, s: .42, l: .7, g: 3 }); this.wave(x, z, r, c, .45); flash(x, y + 1, z, c, 70, r * 3.5, .4); if (kind === 'slam' || kind === 'bone') this.smoke(x, y, z, { n: 8, s: r * .4, color: '#8d7a62', v: r * .8 }); },
  wave(x, z, r, color = '#fff', t = .5) { const o = new THREE.Mesh(ringG, addMat(color, 1.6)); o.position.set(x, heightAt(x, z) + .16, z); add(o, t, k => { o.scale.setScalar(.2 + r * (1 - (1 - k) ** 2)); o.material.opacity = 1 - k; }); },
  beam(a, b, color = '#ffe45a', t = .18, w = 1) { const n = 9, A = new THREE.Vector3(a.x, a.y, a.z), B = new THREE.Vector3(b.x, b.y, b.z), P = []; for (let i = 0; i <= n; i++) { const q = A.clone().lerp(B, i / n); if (i && i < n) q.add(new THREE.Vector3(rand(-.35, .35), rand(-.35, .35), rand(-.35, .35))); P.push(q); } const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, false, 'catmullrom', 0), 18, .05 * w, 4), addMat(color, 3)); add(o, t, k => { o.material.opacity = 1 - k; }); },
  smoke(x, y, z, { n = 6, s = .8, color = '#8a7c6c', l = .9, up = .7, v = 1.2 } = {}) { for (let i = 0; i < n; i++) { const o = new THREE.Mesh(orbG, new THREE.MeshLambertMaterial({ color, transparent: true, opacity: .5, depthWrite: false })), a = rand(6.28), q = rand(.3, 1) * v, X = x + rand(-.2, .2), Z0 = z + rand(-.2, .2), S0 = s * rand(.5, 1); add(o, l * rand(.7, 1.2), k => { o.position.set(X + Math.cos(a) * q * k, y + .2 + up * k, Z0 + Math.sin(a) * q * k); o.scale.setScalar(S0 * (.3 + k * .8)); o.material.opacity = .42 * (1 - k); }); } },
  flame(x, y, z, s = .6) { spark(x, y, z, Math.random() < .5 ? '#ff7a1f' : '#ffb52e', { up: 1.6, v: .3, s, l: .5 }); },
  circle(x, z, r, color = '#ffe9a0', t = 5) { const o = new THREE.Mesh(ringG, addMat(color, 1.2)); o.position.set(x, heightAt(x, z) + .14, z); add(o, t, k => { o.scale.setScalar(r * Math.min(1, k * 14)); o.material.opacity = Math.min(1, (1 - k) * 5) * .8; }); },
  decal() { },
  meteor(x, z, t) { const y = heightAt(x, z), o = new THREE.Mesh(orbG, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff8a3a').multiplyScalar(3), fog: false })); add(o, t, k => { o.position.set(x + 7 * (1 - k), y + 17 * (1 - k), z - 4 * (1 - k)); o.scale.setScalar(.9); spark(o.position.x, o.position.y, o.position.z, '#ff9a3a', { n: 2, v: .8, up: .8, s: .8, l: .5 }); }); },
  falling(x, y, z) { const o = new THREE.Mesh(prop('arrow-a'), propMat()); o.rotation.z = -Math.PI / 2; add(o, .5, k => { o.position.set(x, y + Math.max(.35, 11 * (1 - k * 3.2)), z); }); },
};
