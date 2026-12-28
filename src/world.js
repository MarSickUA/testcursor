// Остров: рельеф, раскраска, вода, небо, трава, ресурсы, освещение
import { THREE, G, U, clamp, lerp, smooth, fbm, noise, rng, mat, dist2 } from './core.js';
import { NODE_GEO, makeLighthouse, makeWreck, makeRuin } from './models.js';
import { S } from './data.js';

export const SIZE = 280, HALF = 140, N = 200, ST = SIZE / N, NV = N + 1;
export const LH = { x: 84, z: -34, h: 9 }, GROVE = { x: -72, z: 30 }, MOUNT = { x: -28, z: -58 };
const H = new Float32Array(NV * NV), MASK = new Float32Array(NV * NV);
const PATH = [[6, 92], [14, 66], [34, 44], [44, 18], [60, -8], [76, -26], [84, -34]];
const pathD = (x, z) => { let m = 1e9; for (let i = 0; i < PATH.length - 1; i++) { const [ax, az] = PATH[i], [bx, bz] = PATH[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); m = Math.min(m, dist2(x, z, ax + dx * t, az + dz * t)); } return m; };

function rawH(x, z) {
  const d = Math.hypot(x, z) / HALF + (fbm(x * .016 + 60, z * .016 + 60, 3) - .5) * .42;
  const land = smooth(.95, .66, d);
  let h = -5.5 + land * 7 + smooth(.84, .5, d) * (fbm(x * .022 + 9, z * .022 + 31) * 5.2 - .8);
  const m = dist2(x, z, MOUNT.x, MOUNT.z) + (fbm(x * .05, z * .05 + 70, 3) - .5) * 26, mk = smooth(46, 4, m);
  h += mk * mk * 15 + mk * (1 - Math.abs(fbm(x * .06 + 3, z * .06 + 3) * 2 - 1)) * 9;
  const g = dist2(x, z, GROVE.x, GROVE.z); h = lerp(h, 2.6 + noise(x * .1 + 50, z * .1 + 50) * .8, smooth(30, 14, g));
  const l = dist2(x, z, LH.x, LH.z) + (noise(x * .15 + 80, z * .15 + 80) - .5) * 5; h = lerp(h, LH.h, smooth(30, 15, l));
  return h;
}
export function heightAt(x, z) {
  const u = clamp((x + HALF) / ST, 0, N - .001), v = clamp((z + HALF) / ST, 0, N - .001), i = u | 0, j = v | 0, fx = u - i, fz = v - j, k = j * NV + i;
  return fx + fz < 1 ? H[k] + fx * (H[k + 1] - H[k]) + fz * (H[k + NV] - H[k]) : H[k + NV + 1] + (1 - fx) * (H[k + NV] - H[k + NV + 1]) + (1 - fz) * (H[k + 1] - H[k + NV + 1]);
}
const slopeAt = (x, z) => Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;
const forestAt = (x, z) => fbm(x * .028 + 120, z * .028 + 44, 3);

// Узлы ресурсов
export const KIND = {
  oak: { n: 'Дерево', tool: 'axe', hp: 6, r: .55, give: 'wood', bonus: 3, fx: '#8a5a34', cap: 420 },
  pine: { n: 'Сосна', tool: 'axe', hp: 6, r: .5, give: 'wood', bonus: 3, fx: '#6f4a2e', cap: 420 },
  palm: { n: 'Пальма', tool: 'axe', hp: 5, r: .4, give: 'wood', bonus: 2, fx: '#a67c4e', cap: 120 },
  rock: { n: 'Валун', tool: 'pick', hp: 6, r: .95, give: 'stone', bonus: 2, fx: '#9a948c', cap: 200 },
  ore: { n: 'Железная жила', tool: 'pick', need: 1, hp: 8, r: 1, give: 'ore', bonus: 2, fx: '#c9713a', cap: 90 },
  crystal: { n: 'Кристалл', tool: 'pick', need: 2, hp: 9, r: .8, give: 'crystal', bonus: 1, fx: '#b98bff', cap: 80 },
  bush: { n: 'Ягодный куст', hp: 1, r: 0, give: 'berry', bonus: 2, fx: '#e0425a', cap: 120 },
  fiber: { n: 'Волокно', hp: 1, r: 0, give: 'fiber', bonus: 1, fx: '#cfd878', cap: 200 },
  deco: { n: '', deco: true, hp: 1, r: 0, cap: 320 },
};
export const nodes = []; const hash = new Map(), hk = (x, z) => (x + 200 >> 3) * 1000 + (z + 200 >> 3);
export function near(x, z, r, f) { for (let a = x - r; a < x + r + 8; a += 8) for (let b = z - r; b < z + r + 8; b += 8) { const l = hash.get(hk(a, b)); if (l) for (const n of l) if (n.alive) f(n); } }
export const CHESTS = [], colliders = []; // руины и маяк: {x,z,r}

const wait = () => new Promise(r => setTimeout(r));
export async function buildWorld(progress) {
  const { scene } = G;
  for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) H[j * NV + i] = rawH(i * ST - HALF, j * ST - HALF);
  progress(.15); await wait();
  // --- раскраска земли
  const TS = 512, px = new Uint8Array(TS * TS * 4), C = h => { const c = new THREE.Color(h).convertLinearToSRGB(); return [c.r * 255, c.g * 255, c.b * 255]; };
  const c = { sand: C('#f3d9a2'), wet: C('#c9a878'), bed: C('#8fc7a8'), g1: C('#8cc63f'), g2: C('#5fa83a'), g3: C('#3f7f38'), rock: C('#8d857f'), rock2: C('#6d6769'), snow: C('#f4f8ff'), dirt: C('#cfa56a'), cr1: C('#7a62b0'), cr2: C('#4b5fa0') };
  const mix = (a, b, t) => { a[0] += (b[0] - a[0]) * t; a[1] += (b[1] - a[1]) * t; a[2] += (b[2] - a[2]) * t; };
  for (let j = 0; j < TS; j++) {
    for (let i = 0; i < TS; i++) {
      const x = (i + .5) / TS * SIZE - HALF, z = (j + .5) / TS * SIZE - HALF, h = heightAt(x, z), k = (j * TS + i) * 4, w = noise(x * .45 + 70, z * .45 + 70) - .5;
      const col = [...c.bed];
      if (h > -2.5) {
        mix(col, c.wet, smooth(-1.6, -.2, h)); mix(col, c.sand, smooth(.05, .4, h + w * .3));
        const land = smooth(1.15, 1.6, h + w * .9);
        if (land) {
          const g = [...c.g1]; mix(g, c.g2, smooth(.38, .6, fbm(x * .07 + 5, z * .07 + 5, 2) + w * .1)); mix(g, c.g3, smooth(.5, .62, forestAt(x, z) + w * .08) * .75);
          mix(g, w > 0 ? c.cr1 : c.cr2, smooth(27, 18, dist2(x, z, GROVE.x, GROVE.z) + w * 8) * .85); mix(col, g, land);
          const sl = slopeAt(x, z), rk = [...(w > .05 ? c.rock : c.rock2)]; mix(col, rk, smooth(.62, .85, sl + w * .25)); mix(col, rk, smooth(9.8, 11.5, h + w * 3) * .8 * smooth(24, 34, dist2(x, z, LH.x, LH.z)));
          mix(col, c.snow, smooth(15, 16.5, h + w * 4) * smooth(1.5, .8, sl));
          mix(col, c.dirt, smooth(2, 1.2, pathD(x, z) + w * 1.8) * .9);
        }
      }
      const v = 1 + w * .1; px[k] = clamp(col[0] * v, 0, 255); px[k + 1] = clamp(col[1] * v, 0, 255); px[k + 2] = clamp(col[2] * v, 0, 255); px[k + 3] = 255;
    }
    if (j % 128 === 127) { progress(.15 + j / TS * .35); await wait(); }
  }
  const tex = new THREE.DataTexture(px, TS, TS); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  G.mapPx = { px, TS };
  // --- карта высот и травы для шейдеров
  const hd = new Uint16Array(NV * NV * 4), hf = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) {
    const k = j * NV + i, x = i * ST - HALF, z = j * ST - HALF, h = H[k];
    MASK[k] = smooth(1.5, 2, h) * smooth(.7, .45, slopeAt(x, z)) * smooth(1.6, 3, pathD(x, z)) * smooth(12, 9.5, h + smooth(30, 20, dist2(x, z, LH.x, LH.z)) * -3) * smooth(.12, .4, noise(x * .13 + 7, z * .13 + 3) + .12);
    hd[k * 4] = hf(h); hd[k * 4 + 1] = hf(MASK[k]);
  }
  const hTex = new THREE.DataTexture(hd, NV, NV, THREE.RGBAFormat, THREE.HalfFloatType); hTex.magFilter = hTex.minFilter = THREE.LinearFilter; hTex.needsUpdate = true;
  const nz = new Uint8Array(128 * 128 * 4); { const r = rng(5), g = Float32Array.from({ length: 4096 }, () => r()); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { let v = 0, a = .5; for (const s of [8, 16, 32, 64]) { const x = i / 128 * s, y = j / 128 * s, xi = x | 0, yi = y | 0, f = t => t * t * (3 - 2 * t), u = f(x - xi), w = f(y - yi), at = (p, q) => g[(q % s) * 64 + p % s & 4095]; v += a * lerp(lerp(at(xi, yi), at(xi + 1, yi), u), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), u), w); a *= .5; } const k = (j * 128 + i) * 4; nz[k] = nz[k + 1] = nz[k + 2] = v / .94 * 255; nz[k + 3] = 255; } }
  const nTex = new THREE.DataTexture(nz, 128, 128); nTex.wrapS = nTex.wrapT = THREE.RepeatWrapping; nTex.magFilter = THREE.LinearFilter; nTex.minFilter = THREE.LinearMipmapLinearFilter; nTex.generateMipmaps = true; nTex.needsUpdate = true;
  // --- меши рельефа кусками, чтобы отсекались камерой
  const gm = new THREE.MeshLambertMaterial({ map: tex }); gm.onBeforeCompile = s => {
    s.uniforms.uN = { value: nTex }; s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform sampler2D uN;uniform float uTime;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      float dn=texture2D(uN,vW.xz*.22).r*.6+texture2D(uN,vW.xz*.05).r*.4; diffuseColor.rgb*=.72+dn*.56;
      float cl=texture2D(uN,vW.xz*.0045+uTime*.0022).r; diffuseColor.rgb*=mix(.74,1.06,smoothstep(.4,.6,cl));
      float ca=texture2D(uN,vW.xz*.16+uTime*.03).r+texture2D(uN,vW.xz*.13-uTime*.025).r; diffuseColor.rgb+=smoothstep(.09,.0,abs(ca-1.))*smoothstep(0.,-.6,vW.y)*.22;`);
  };
  const CH = 5, CN = N / CH;
  for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CH; ci++) {
    const n = CN + 1, P = new Float32Array(n * n * 3), NN = new Float32Array(n * n * 3), UV = new Float32Array(n * n * 2), I = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = ci * CN + i, b = cj * CN + j, k = j * n + i, at = (q, w) => H[clamp(w, 0, N) * NV + clamp(q, 0, N)];
      P.set([a * ST - HALF, at(a, b), b * ST - HALF], k * 3); const v = new THREE.Vector3(at(a - 1, b) - at(a + 1, b), 2 * ST, at(a, b - 1) - at(a, b + 1)).normalize(); NN.set([v.x, v.y, v.z], k * 3); UV.set([a / N, b / N], k * 2);
      if (i < CN && j < CN) I.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(NN, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setIndex(I);
    const m = new THREE.Mesh(g, gm); m.receiveShadow = true; scene.add(m);
  }
  makeWater(hTex, nTex); makeSky(nTex); makeGrass(hTex, tex);
  progress(.6); await wait();
  // --- размещение ресурсов
  const r = rng(777), CELL = 4.4, add = (kind, x, z, s) => { const n = { id: nodes.length, kind, x, z, y: heightAt(x, z), s, rot: r() * 6.28, hp: KIND[kind].hp, alive: true, sh: 0, slot: -1 }; nodes.push(n); const k = hk(x, z); if (!hash.has(k)) hash.set(k, []); hash.get(k).push(n); };
  spawnPt.x = 6; for (let z = 135; z > 40; z -= .5) if (heightAt(6, z) > 1) { spawnPt.z = z - 1; break; }
  const poi = [[LH.x, LH.z, 13], [spawnPt.x, spawnPt.z, 6]]; for (const [x, z] of RUINS) poi.push([x, z, 5]);
  for (let gz = -HALF; gz < HALF; gz += CELL) for (let gx = -HALF; gx < HALF; gx += CELL) {
    const x = gx + r() * CELL * .85, z = gz + r() * CELL * .85, h = heightAt(x, z), q = r(), s = .8 + r() * .45, q2 = r();
    if (h < .5 || slopeAt(x, z) > .8 || poi.some(o => dist2(x, z, o[0], o[1]) < o[2]) || pathD(x, z) < 2.6) continue;
    if (h < 1.7) { if (q < .24) add('palm', x, z, s); else if (q < .27) add('rock', x, z, s * .8); else if (q < .4) add('deco', x, z, s); continue; }
    if (dist2(x, z, GROVE.x, GROVE.z) < 23) { if (q < .2) add('crystal', x, z, s); else if (q < .3) add('rock', x, z, s); else if (q < .36) add('fiber', x, z, s); continue; }
    if (h > 9 || dist2(x, z, MOUNT.x, MOUNT.z) < 34) { if (q < .19) add('ore', x, z, s); else if (q < .28) add('rock', x, z, s * 1.15); else if (q < .48 && h < 14) add('pine', x, z, s); continue; }
    const f = forestAt(x, z);
    if (f > .52) { if (q < .62) add(noise(x * .04 + 9, z * .04) > .5 ? 'pine' : 'oak', x, z, s * 1.05); else if (q < .7) add('bush', x, z, s); else if (q < .76) add('rock', x, z, s * .8); else if (q < .82) add('fiber', x, z, s); else if (q < .92) add('deco', x, z, s); }
    else { if (q < .07) add('oak', x, z, s); else if (q < .12) add('bush', x, z, s); else if (q < .28) add('fiber', x, z, s); else if (q < .35) add('rock', x, z, s * .9); else if (q < .5) add('deco', x, z, s * (q2 + .6)); }
  }
  const M = mat({ wind: true, fade: true }), MC = mat({ emissive: '#7a48e0', emissiveIntensity: .55 }), MR = mat({ fade: true });
  for (const k in KIND) {
    const im = new THREE.InstancedMesh(NODE_GEO[k](), k === 'crystal' ? MC : k === 'rock' || k === 'ore' ? MR : M, KIND[k].cap);
    im.castShadow = k !== 'deco' && k !== 'fiber'; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; scene.add(im); KIND[k].im = im;
  }
  progress(.8); await wait();
  // --- достопримечательности
  G.lh = makeLighthouse(); G.lh.position.set(LH.x, heightAt(LH.x, LH.z), LH.z); scene.add(G.lh); colliders.push({ x: LH.x, z: LH.z, r: 3.2 });
  const wr = makeWreck(); let wz = spawnPt.z + 7; wr.position.set(spawnPt.x - 10, heightAt(spawnPt.x - 10, wz) + .3, wz); wr.rotation.set(.12, .8, .16); scene.add(wr); colliders.push({ x: spawnPt.x - 10, z: wz, r: 2.4 });
  RUINS.forEach(([x, z], i) => { const o = makeRuin(i); o.position.set(x, heightAt(x, z), z); o.rotation.y = i * 1.3; scene.add(o); const a = i * 1.3; for (const [px, pz] of o.userData.col) colliders.push({ x: x + px * Math.cos(a) + pz * Math.sin(a), z: z - px * Math.sin(a) + pz * Math.cos(a), r: .6 }); CHESTS.push({ id: i, x, z, lid: o.userData.lid }); });
  lights();
}
export const RUINS = [[-14, 62], [52, 62], [-58, 74], [-96, -14], [18, -84], [36, -44], [4, 8], [-52, -20]];
export const spawnPt = { x: 6, z: 90 };

// --- обновление инстансов вокруг игрока
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
let lx = 1e9, lz = 1e9; export let shaking = []; export const markDirty = () => { lx = 1e9; };
function matrix(n) { _e.set(Math.sin(n.sh * 40) * n.sh * .12, n.rot, Math.cos(n.sh * 34) * n.sh * .12); return _m.compose(_v.set(n.x, n.y - .05, n.z), _q.setFromEuler(_e), _s.setScalar(n.s * (n.grow ?? 1))); }
export function shake(n) { n.sh = .35; if (!shaking.includes(n)) shaking.push(n); }
export function updateNodes(dt, x, z) {
  if (dist2(x, z, lx, lz) > 5) {
    lx = x; lz = z; const cnt = {}, R = G.low ? 75 : 120; for (const k in KIND) cnt[k] = 0;
    for (const n of nodes) { n.slot = -1; if (!n.alive) continue; const d = dist2(n.x, n.z, x, z), K = KIND[n.kind]; if (d > (K.r ? R : 48) || cnt[n.kind] >= K.cap) continue; n.slot = cnt[n.kind]++; K.im.setMatrixAt(n.slot, matrix(n)); }
    for (const k in KIND) { KIND[k].im.count = cnt[k]; KIND[k].im.instanceMatrix.needsUpdate = true; }
  }
  if (shaking.length) shaking = shaking.filter(n => { n.sh = Math.max(0, n.sh - dt); if (n.grow < 1) n.grow = Math.min(1, n.grow + dt); if (n.slot >= 0 && n.alive) { KIND[n.kind].im.setMatrixAt(n.slot, matrix(n)); KIND[n.kind].im.instanceMatrix.needsUpdate = true; } return n.sh > 0 || n.grow < 1; });
}
export function kill(n, clock) { n.alive = false; n.slot = -1; S.gone[n.id] = clock + (n.kind === 'crystal' || n.kind === 'ore' ? 960 : 640); markDirty(); }
export function applyGone() { for (const n of nodes) { n.alive = !(n.id in S.gone); n.hp = KIND[n.kind].hp; } markDirty(); }
export function regrow(clock, px, pz) { for (const id in S.gone) if (S.gone[id] < clock) { const n = nodes[id]; if (n && (dist2(n.x, n.z, px, pz) < 14 || S.builds.some(b => dist2(b.x, b.z, n.x, n.z) < 5))) continue; delete S.gone[id]; if (n) { n.alive = true; n.hp = KIND[n.kind].hp; markDirty(); } } }

// --- вода
const fogU = { uFog: { value: new THREE.Color() }, uFr: { value: new THREE.Vector2(50, 160) } };
export const env = { night: 0, sun: new THREE.Vector3(0, 1, 0), light: 1 };
function makeWater(hTex, nTex) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uH: { value: hTex }, uN: { value: nTex }, uTime: U.uTime, uSun: { value: env.sun }, uSc: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, ...fogU },
    vertexShader: 'varying vec3 w;varying float vd;void main(){w=(modelMatrix*vec4(position,1.)).xyz;vec4 v=viewMatrix*vec4(w,1.);vd=-v.z;gl_Position=projectionMatrix*v;}',
    fragmentShader: `varying vec3 w;varying float vd;uniform sampler2D uH,uN;uniform float uTime;uniform vec3 uSun,uSc,uAmb,uFog;uniform vec2 uFr;
    void main(){ vec2 uv=(w.xz+${HALF.toFixed(1)})/${SIZE.toFixed(1)}; float h=-5.5; if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.) h=texture2D(uH,(uv*${N}.+.5)/${NV}.).r;
      float n1=texture2D(uN,w.xz*.045+uTime*.012).r,n2=texture2D(uN,w.xz*.083-uTime*.017).r,n=n1+n2-1.;
      float d=max(0.,-h+n*.25+sin(uTime*.8)*.07);
      vec3 c=mix(vec3(.16,.78,.72),vec3(.02,.36,.58),smoothstep(.1,3.2,d)); c=mix(c,vec3(.01,.17,.38),smoothstep(3.,5.5,d));
      c*=uAmb; vec3 V=normalize(cameraPosition-w); vec3 nn=normalize(vec3((n1-.5)*.55,1.,(n2-.5)*.55));
      float fr=pow(1.-max(dot(V,nn),0.),4.); c=mix(c,uFog*1.05,fr*.65);
      float sp=pow(max(dot(reflect(-uSun,nn),V),0.),120.); c+=uSc*sp*1.4;
      c+=uSc*smoothstep(.2,.24,n)*.09;
      float band=sin(d*7.-uTime*1.1+n*5.); float foam=smoothstep(.55,.8,band)*smoothstep(1.15,.2,d)*.7+smoothstep(.2,.06,d);
      c=mix(c,uAmb*1.05,clamp(foam,0.,1.)*.85);
      float a=max(smoothstep(0.,.05,d)*mix(.5,.94,smoothstep(.1,2.4,d)),clamp(foam,0.,1.)*.8*step(.005,d));
      float f=smoothstep(uFr.x,uFr.y,vd); c=mix(c,uFog,f); a=mix(a,1.,f);
      gl_FragColor=vec4(c,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const w = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), m); w.renderOrder = 2; G.scene.add(w); G.water = w;
}
// --- небо
function makeSky(nTex) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uTop: { value: new THREE.Color() }, uSun: { value: env.sun }, uSc: { value: new THREE.Color() }, uNi: { value: 0 }, uTime: U.uTime, uN: { value: nTex }, ...fogU },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 q=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=q.xyww;}',
    fragmentShader: `varying vec3 d;uniform vec3 uTop,uFog,uSun,uSc;uniform float uNi,uTime;uniform sampler2D uN;
    void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec3 c=mix(uFog,uTop,smoothstep(0.,.45,y));
      float s=max(dot(v,uSun),0.); c+=uSc*(pow(s,900.)*4.+pow(s,24.)*.22+pow(s,5.)*.09);
      if(v.y>.02){ vec2 q=v.xz/(v.y+.18); float n=texture2D(uN,q*.13+uTime*.0012).r*.65+texture2D(uN,q*.37+uTime*.002).r*.35; float cl=smoothstep(.5,.64,n)*smoothstep(.02,.18,v.y);
        c=mix(c,mix(uFog*1.12+uSc*.07,uTop*.5,uNi*.6),cl*.8);
        vec2 g=floor(v.xz/(v.y+.4)*90.); float r=fract(sin(dot(g,vec2(12.98,78.23)))*43758.5); c+=uNi*step(.991,r)*(1.-cl)*smoothstep(.03,.3,v.y)*(.6+.4*sin(uTime*2.+r*900.))*1.2; }
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), m); s.frustumCulled = false; s.renderOrder = -1; G.scene.add(s); G.sky = s;
}
// --- трава целиком на GPU: поле «едет» за игроком
function makeGrass(hTex, tex) {
  const R0 = 52, C = 15000, r = rng(3), g = new THREE.InstancedBufferGeometry(), P = [], B = [];
  for (let b = 0; b < 4; b++) { const a = b * 1.7 + .3, o = b * .13 - .2, cx = Math.cos(a), cz = Math.sin(a), w = .055, h = .75 + (b % 2) * .25; for (const [s, t] of [[-1, 0], [1, 0], [.7, .55], [-1, 0], [.7, .55], [-.7, .55], [-.7, .55], [.7, .55], [0, 1]]) { P.push(cx * w * s + o * cz + t * t * .22 * cz, t * h, cz * w * s + o * cx - t * t * .22 * cx); B.push(t); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('tip', new THREE.Float32BufferAttribute(B, 1));
  g.setAttribute('off', new THREE.InstancedBufferAttribute(Float32Array.from({ length: C * 3 }, () => r()), 3)); g.instanceCount = C;
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), gu = { uC: { value: new THREE.Vector2() }, uPl: { value: new THREE.Vector3() }, uH: { value: hTex }, uT: { value: tex }, uTime: U.uTime }; G.grassU = gu;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, gu);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float tip;attribute vec3 off;uniform vec2 uC;uniform vec3 uPl;uniform sampler2D uH,uT;uniform float uTime;varying vec3 vG;`)
      .replace('#include <begin_vertex>', `float R=${R0.toFixed(1)}; vec2 w=mod(off.xy*R-uC,R)-R*.5+uC; vec2 guv=(w+${HALF.toFixed(1)})/${SIZE.toFixed(1)};
        vec4 hm=texture2D(uH,(guv*${N}.+.5)/${NV}.); float k=smoothstep(.12+off.z*.35,.55+off.z*.35,hm.g)*smoothstep(R*.5,R*.36,length(w-uC))*(.42+off.z*.42);
        float an=off.z*40.; mat2 ro=mat2(cos(an),sin(an),-sin(an),cos(an)); vec3 transformed=position*k; transformed.xz=ro*transformed.xz*1.5;
        float gu=sin(uTime*1.6+w.x*.22+w.y*.16)+.5*sin(uTime*3.7+w.x*.8); transformed.xz+=vec2(.13,.08)*gu*tip*tip*k;
        vec2 aw=w-uPl.xz; float pd=length(aw); transformed.xz+=normalize(aw+.001)*smoothstep(1.1,.2,pd)*tip*.45*k; transformed.y*=1.-smoothstep(1.,.2,pd)*.55;
        transformed+=vec3(w.x,hm.r-.03,w.y); if(k<.05) transformed=vec3(0.,-90.,0.);
        vec3 gc=texture2D(uT,guv).rgb; vG=gc*mix(.72,1.38,tip)+vec3(.05,.045,0.)*tip*off.z;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);vec3 nonPerturbedNormal=normal;');
  };
  const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.receiveShadow = true; G.scene.add(x); G.grass = x;
}
// --- свет и время суток
const KF = [ // t, зенит, горизонт, цвет солнца, сила, небо-свет, земля-свет, сила
  [0, '#5b8fd0', '#ffc59a', '#ffb070', 1.7, '#cfd8ff', '#8a7a60', 1.35], [.07, '#3f93e0', '#d3ecf5', '#ffe6bd', 2.7, '#d5ecff', '#93a070', 1.45], [.3, '#2b83df', '#bfe6f7', '#fff3d9', 3.1, '#d8f0ff', '#9aa66e', 1.5],
  [.5, '#3f7fd0', '#ffdca6', '#ffd08a', 2.8, '#d9e2ff', '#a08c68', 1.4], [.58, '#46549f', '#ff9a68', '#ff8648', 1.9, '#bdb4e8', '#7a6070', 1.25], [.64, '#1f2a63', '#6f5a9a', '#8fa0ff', .55, '#8f98e0', '#4a4a78', 1.15],
  [.7, '#0c1540', '#2a3f78', '#93b4ff', 1.05, '#7d92e0', '#38406c', 1.1], [.93, '#0c1540', '#2a3f78', '#93b4ff', 1.05, '#7d92e0', '#38406c', 1.1], [.97, '#2f4d98', '#c58a9c', '#ffa98a', .7, '#a9a8e4', '#5f587c', 1.2], [1, '#5b8fd0', '#ffc59a', '#ffb070', 1.7, '#cfd8ff', '#8a7a60', 1.35],
].map(k => k.map(v => typeof v === 'string' ? new THREE.Color(v) : v));
let sun, hemi; const cA = new THREE.Color();
function lights() {
  const { scene } = G; hemi = new THREE.HemisphereLight(); scene.add(hemi); sun = new THREE.DirectionalLight(); sun.castShadow = true;
  sun.shadow.mapSize.set(G.low ? 1024 : 2048, G.low ? 1024 : 2048); const c = sun.shadow.camera; c.left = c.bottom = -30; c.right = c.top = 30; c.near = 1; c.far = 130; sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; scene.add(sun, sun.target);
  scene.fog = new THREE.Fog(0xffffff, 45, 170); G.sun = sun;
}
export function updateSky(tod, fx, fy, fz, far = 170) {
  let i = 0; while (i < KF.length - 2 && KF[i + 1][0] <= tod) i++; const a = KF[i], b = KF[i + 1], t = clamp((tod - a[0]) / (b[0] - a[0])), L = (o, k) => o.copy(a[k]).lerp(b[k], t);
  env.night = tod > .8 ? 1 - smooth(.92, .99, tod) : smooth(.58, .68, tod);
  const day = tod < .64; const an = day ? lerp(.22, Math.PI - .2, tod / .64) : lerp(.5, 2.4, (tod - .64) / .36); env.sun.set(Math.cos(an) * .85, Math.max(.28, Math.sin(an)), .5).normalize();
  L(sun.color, 3); sun.intensity = lerp(a[4], b[4], t); L(hemi.color, 5); L(hemi.groundColor, 6); hemi.intensity = lerp(a[7], b[7], t);
  L(G.sky.material.uniforms.uTop.value, 1); L(fogU.uFog.value, 2); G.scene.fog.color.copy(fogU.uFog.value); G.scene.fog.near = far * .28; G.scene.fog.far = far; fogU.uFr.value.set(far * .28, far);
  const W = G.water.material.uniforms, li = clamp(sun.intensity / 2.8, .2, 1); W.uSc.value.copy(sun.color).multiplyScalar(li); W.uAmb.value.copy(hemi.color).multiplyScalar(.35 + li * .7); cA.copy(sun.color).multiplyScalar(li); G.sky.material.uniforms.uSc.value.copy(cA); G.sky.material.uniforms.uNi.value = env.night;
  U.uRim.value.copy(sun.color).lerp(hemi.color, .4).multiplyScalar(.35 + li * .55);
  const tx = 60 / sun.shadow.mapSize.x, sx = Math.round(fx / tx) * tx, sz = Math.round(fz / tx) * tx; sun.target.position.set(sx, fy, sz); sun.position.copy(env.sun).multiplyScalar(60).add(sun.target.position);
  const s = G.camera.far * .05; G.sky.scale.setScalar(s); G.water.position.set(G.camera.position.x, 0, G.camera.position.z);
}
