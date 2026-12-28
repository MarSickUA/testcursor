// Огонь Пепельного острова: языки пламени, горящие лужи, фигуры-предупреждения на земле
import { THREE, G, U, rand, dist2, geo, p as part, merge, mat } from '../core.js';
import { heightAt } from '../zone.js';
import { field } from '../combat.js';
import { crackTex, veins } from './ash-lava.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _n = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3(), _s = new THREE.Vector3();

// ---------- языки пламени: до 340 разом одним вызовом, всё движение считает видеокарта
const MAXF = 340; let fm, fi = 0, fA;
function initFlames() {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); fA = ['aP', 'aV', 'aS'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAXF * 4).fill(k === 'aP' ? -99 : 1), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); g.instanceCount = MAXF;
  fm = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uAC: { value: crackTex() } },
    vertexShader: `attribute vec4 aP,aV,aS;uniform float uTime;varying vec2 v;varying vec4 k;void main(){ float age=uTime-aP.w,t=age/aV.w; if(t<0.||t>=1.){gl_Position=vec4(9.,9.,9.,1.);return;}
      vec3 p=aP.xyz+aV.xyz*age*(1.-.3*t)+vec3(0.,t*t*aS.y*.6,0.); float s=mix(aS.x,aS.y,pow(t,.6)),r=aS.z*6.28+age*(aS.z-.5)*3.; vec4 e=viewMatrix*vec4(p,1.); v=mat2(cos(r),sin(r),-sin(r),cos(r))*position.xy; e.xy+=position.xy*s*vec2(1.,1.2); k=vec4(t,aS.z,aS.w,smoothstep(1.5,6.,-e.z)); gl_Position=projectionMatrix*e; }`,
    fragmentShader: `varying vec2 v;varying vec4 k;uniform sampler2D uAC;void main(){ float t=k.x,n=texture2D(uAC,v*.17+vec2(k.y,k.y*3.7-t*.35)).b,m=texture2D(uAC,v*.42+k.y*5.-t*.2).b,b=1.-length(v)+(n-.5)*1.2+(m-.5)*.6-t*.5,a=smoothstep(.02,.26,b); if(a<.02)discard;
      float h=clamp(b*1.45-t*.3,0.,1.); vec3 c=mix(vec3(.8,.07,.01),vec3(1.9,.42,.04),smoothstep(.1,.6,h)); c=mix(c,vec3(2.6,1.45,.34),smoothstep(.62,1.1,h)*(1.-t*.8)); float sm=smoothstep(.5,1.,t)*k.z; c=mix(c,vec3(.07,.04,.04),sm); a*=smoothstep(1.,.72,t)*mix(1.,.55,sm)*k.w; gl_FragColor=vec4(c,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); fm.frustumCulled = false; fm.renderOrder = 5; G.scene.add(fm);
}
// Язык огня из точки со скоростью v: размер s0 → s1, живёт l секунд, smoke: сколько копоти в конце
export function flame(x, y, z, vx = 0, vy = .6, vz = 0, s0 = .25, s1 = .7, l = .55, smoke = .5) { if (!fm) initFlames(); fm.visible = true; const i = fi * 4; fA[0].array.set([x, y, z, U.uTime.value], i); fA[1].array.set([vx, vy, vz, l * rand(.8, 1.2)], i); fA[2].array.set([s0, s1 * rand(.8, 1.2), Math.random(), smoke], i); for (const a of fA) a.needsUpdate = true; fi = (fi + 1) % MAXF; }
// Столько языков в секунду, сколько просят: на слабом телефоне вдвое меньше, но крупнее
export function flames(dt, perSec, f) { let n = dt * perSec * (G.low ? .5 : 1); n = Math.floor(n) + (Math.random() < n % 1); while (n-- > 0) f(G.low ? 1.35 : 1); }

// ---------- раскалённые камни: снаряды дракона и метеоры, все одним вызовом. Хозяин двигает {x, y, z, s}, dead: пора убрать
const MAXR = 40, rocks = [], falling = []; let rm, warming = false; const _e = new THREE.Euler();
function initRocks() { rm = new THREE.InstancedMesh(merge([part(geo.ico(1, 2), '#2b171a', [0, 0, 0], [0, 0, 0], [1, .9, 1.1], { top: '#5e3a34', jit: .55, flat: true, seed: 5 })]), veins(mat({ rim: 2.2 }), .34, .2, 2.2), MAXR); rm.frustumCulled = false; rm.count = 0; G.scene.add(rm); }
export function rock(s) {
  if (!rm) initRocks(); if (rocks.length >= MAXR) rocks.shift(); const o = { x: 0, y: -99, z: 0, s, r: rand(6), dead: false }; rocks.push(o); return o;
}
// Вид огненного шара для снаряда из shoot(): камень с хвостом пламени, при ударе вспышка
export function fireball(s, size = .34) {
  G.scene.remove(s.fx.o); s.fx.end?.(); const q = rock(size); s.fx = { o: new THREE.Object3D(), update(dt) { q.x = s.x; q.y = s.y; q.z = s.z; flames(dt, 34, k => flame(s.x + rand(-.1, .1), s.y + rand(-.1, .1), s.z + rand(-.1, .1), s.vx * .12, .5 + s.vy * .1, s.vz * .12, size * 1.6 * k, .22, .3, .6)); }, end(x, y, z) { q.dead = true; if (x !== undefined) for (let i = 0; i < 7; i++) flame(x, y + .1, z, rand(-2.4, 2.4), rand(.6, 2.6), rand(-2.4, 2.4), .35, rand(.7, 1.2), rand(.3, .55), .6); } }; s.fx.update(0); return s;
}
// Метеор падает в точку ровно через T секунд
export function meteor(x, z, T, size = .85) { falling.push({ x, z, y: heightAt(x, z), t: 0, T, q: rock(size), a: rand(-.5, .5) }); }
function updateRocks(dt) {
  for (let i = falling.length - 1; i >= 0; i--) { const f = falling[i], k = 1 - Math.min(1, (f.t += dt) / f.T), q = f.q; q.x = f.x + (9 + f.a * 6) * k; q.y = f.y + 26 * k; q.z = f.z - (7 - f.a * 6) * k; flames(dt, 60, m => flame(q.x + rand(-.3, .3), q.y + rand(-.3, .3), q.z + rand(-.3, .3), 1.5, 3, -1.2, q.s * 1.5 * m, .5, .5, .85)); if (!k) { q.dead = true; falling.splice(i, 1); } }
  if (!rm) return; let n = 0; for (let i = rocks.length - 1; i >= 0; i--) if (rocks[i].dead) rocks.splice(i, 1); for (const o of rocks) { o.r += dt * 7; rm.setMatrixAt(n++, _m.compose(_p.set(o.x, o.y, o.z), _q.setFromEuler(_e.set(o.r, o.r * .7, 0)), _s.setScalar(o.s))); } rm.count = n; rm.visible = n > 0 || warming; if (n) rm.instanceMatrix.needsUpdate = true;
}

// ---------- лужи огня: до 48 разом одним вызовом. dmg > 0 обжигает героя
const MAXP = 48, pud = []; let pm; 
function initPuddles() {
  const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); g.setAttribute('k', new THREE.InstancedBufferAttribute(new Float32Array(MAXP), 1));
  pm = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { uTime: U.uTime, uAC: { value: crackTex() } }, vertexShader: 'attribute float k;varying vec2 v,p;varying float q;void main(){v=position.xz;q=k;vec4 w=instanceMatrix*vec4(position,1.);p=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec2 v,p;varying float q;uniform float uTime;uniform sampler2D uAC;void main(){vec4 a=texture2D(uAC,p*.17+uTime*.03),b=texture2D(uAC,p*.4-uTime*.05);float d=length(v)+(a.b-.5)*.75,on=smoothstep(0.,.08,q)*smoothstep(1.,.72,q),m=smoothstep(.92,.7,d)*on;if(m<.02)discard;float h=smoothstep(.5,.05,a.r*.7+b.r*.3)*(1.2-q*.7);vec3 c=mix(vec3(.05,.025,.025),vec3(1.7,.3,.03),smoothstep(.1,.7,h));c+=vec3(1.8,1.1,.3)*smoothstep(.6,1.,h);c+=vec3(1.7,.35,.04)*smoothstep(.72,.86,d)*on;gl_FragColor=vec4(c,m);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }), MAXP); pm.frustumCulled = false; pm.renderOrder = 2; pm.count = 0; G.scene.add(pm);
}
export function puddle(x, z, r = 1.5, t = 3, dmg = 0, src) {
  if (!pm) initPuddles(); if (pud.length >= MAXP) pud.shift(); const e = .5, h = heightAt(x, z); _n.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); const o = { t: 0, T: t, m: new THREE.Matrix4().compose(_p.set(x, h + .05, z), _q.setFromUnitVectors(_up, _n), _s.set(r * 1.2, 1, r * 1.2)) }; pud.push(o);
  field({ x, z, r, t, every: .3, delay: .25, tick: f => { const p = G.player; if (dmg && !p.dead && !p.rolling && dist2(p.x, p.z, f.x, f.z) < f.r && p.y < h + 1) G.hurt(dmg, f.x, f.z, src); }, each: dt => { if (o.t < o.T * .8) flames(dt, 3 + r * 4, k => { const a = rand(6.28), q = Math.sqrt(Math.random()) * r * .85; flame(x + Math.cos(a) * q, h + .1, z + Math.sin(a) * q, 0, .7, 0, .2, rand(.4, .75) * k, .55); }); }, end: () => { o.t = o.T; } }); return o;
}

// ---------- предупреждения на земле: 'cone' (направление a, половина раствора w рад, длина r), 'strip' (полоса длиной r, полуширина w), 'ring' (кольцо от w до r)
// Образец каждого вида живёт всю игру: материал с него копируется, поэтому шейдер собирается один раз, а не при каждом приёме
const KINDS = ['cone', 'strip', 'ring'], signs = [], signG = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), proto = {};
const signMat = kind => proto[kind] ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, defines: { K: KINDS.indexOf(kind) }, uniforms: { t: { value: 0 }, w: { value: .5 }, r: { value: 8 }, c: { value: new THREE.Color() } }, vertexShader: 'varying vec2 u;uniform float r;void main(){u=position.xz*r;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 u;uniform float t,w,r;uniform vec3 c;void main(){ float d=length(u),f,e;
      #if K==0
      float an=abs(atan(u.x,u.y)); if(an>w||d>r)discard; e=min(r-d,sin(w-an)*d); f=d/r;
      #elif K==1
      if(u.y<0.||u.y>r||abs(u.x)>w)discard; e=min(min(w-abs(u.x),r-u.y),u.y+.2); f=u.y/r;
      #else
      if(d<w||d>r)discard; e=min(r-d,w>.1?d-w:9.); f=(d-w)/(r-w);
      #endif
      float s=.14*step(.5,fract(f*r*.4-t*3.)); gl_FragColor=vec4(c,.15+s+smoothstep(.32,.12,e)*.6+step(f,t)*.26);
      #include <colorspace_fragment>
    }` });
export function sign(kind, x, z, { a = 0, w = .5, r = 8, t = 1, c = '#ff3b30', y } = {}) {
  const m = signMat(kind).clone(), u = m.uniforms; u.w.value = w; u.r.value = r; u.c.value.set(c);
  const o = new THREE.Mesh(signG, m); o.position.set(x, (y ?? heightAt(x, z)) + .14, z); o.rotation.y = a; o.scale.setScalar(r); o.renderOrder = 3; G.scene.add(o); const q = { o, t: 0, T: t, turn(a) { o.rotation.y = a; }, stop() { q.t = 1e9; } }; signs.push(q); return q;
}

export function updateFire(dt) {
  updateRocks(dt);
  for (let i = signs.length - 1; i >= 0; i--) { const s = signs[i]; s.t += dt; s.o.material.uniforms.t.value = Math.min(1, s.t / s.T); if (s.t >= s.T) { G.scene.remove(s.o); s.o.material.dispose(); signs.splice(i, 1); } }
  if (!pm) return; const a = pm.geometry.attributes.k; let n = 0; for (let i = pud.length - 1; i >= 0; i--) if ((pud[i].t += dt) >= pud[i].T) pud.splice(i, 1); for (const o of pud) { pm.setMatrixAt(n, o.m); a.setX(n++, o.t / o.T); } pm.count = n; pm.visible = n > 0 || warming; if (n) pm.instanceMatrix.needsUpdate = a.needsUpdate = true;
}
// Прогрев: на один кадр под затемнением все слои огня «видимы» пустыми, чтобы шейдеры собрались не посреди боя
let W = null; export function warmFire(on) {
  warming = on; if (on) { if (!fm) initFlames(); if (!pm) initPuddles(); if (!rm) initRocks(); W ??= KINDS.map(k => { const o = new THREE.Mesh(signG, signMat(k)); o.position.y = -99; o.frustumCulled = false; G.scene.add(o); return o; }); }
  for (const o of W || []) o.visible = on; if (fm) fm.visible = pm.visible = rm.visible = on;
}
export const clearSigns = () => { for (const s of signs) s.stop(); };
export function clearFire() { pud.length = 0; if (pm) pm.visible = false; clearSigns(); rocks.length = falling.length = 0; updateFire(0); if (fA) { fA[0].array.fill(-99); fA[0].needsUpdate = true; fm.visible = false; } }
