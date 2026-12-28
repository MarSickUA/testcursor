// Хрустальный грот под горой: старая шахта, грибной сад, подземное озеро, кристальный зал и логово Матки жиж.
// Форма пещеры задана комнатами и ходами, стены получаются сами: чем дальше от прохода, тем выше скала
import { THREE, G, U, FOG, clamp, lerp, damp, smooth, fbm, noise, rng, rand, pick, dist2, geo, p, merge, mat } from '../core.js';
import { defZone } from '../zone.js';
import { need, Batch, fadeMat, propMesh, prop, propMat } from '../assets.js';
import { needRig } from '../rig.js';
import { Field, KIND } from '../nodes.js';
import { NODE_GEO } from '../flora.js';
import { noiseTex } from '../terrain.js';
import { defSky } from '../sky.js';
import { addChest } from '../props.js';
import { S, SPELLS } from '../data.js';
import { mobs, spawnMob, boss } from '../mobs.js';
import { ring, spark, burst, quake, buzz } from '../fx.js';
import { vfx } from '../vfx.js';
import { flash } from '../lamps.js';
import { sfx } from '../audio.js';
import { shroomGeo, crysGeo, CR, helmetMesh } from './cave-mobs.js';
import '../bosses/queen.js';

const SIZE = 124, HALF = 62, N = 186, ST = SIZE / N, NV = N + 1, WATER = -.32;
// Комнаты [x, z, радиус], ходы [x1, z1, x2, z2, полуширина], столбы породы [x, z, радиус]
const ROOM = { mine: [0, 47, 7.5], garden: [-13, 20, 11], lake: [21, 13, 12.5], hall: [-20, -20, 11], ante: [7, -20, 6.2], lair: [5, -43, 14], nook: [-37, 14, 4.4] };
const WAY = [[0, 47, -9, 28, 2.5], [-13, 20, 21, 15, 2.3], [-16, 14, -19, -12, 2.2], [21, 4, 9, -18, 2.4], [-20, -20, 7, -20, 2.5], [7, -20, 5, -32, 2.6], [-20, 17, -37, 14, 1.6]], ROCKS = [[-10, 24, 1.5], [-26, -25, 1.4], [-14, -14, 1.2], [28, 4, 1.3], [-19, 13, 1.1]];
const LAKE = { x: 21, z: 13 }, BRIDGE = { x: 14.6, z: 13, hx: 3.5, hz: .85, y: .14 }, ALTAR = { x: -20, z: -23 }, LAIR = { x: 5, z: -43 }, GATE = { x: 5.4, z: -29.6 }, EXIT = { x: 1, z: 52.6 };
const seg = (x, z, w) => { const dx = w[2] - w[0], dz = w[3] - w[1], t = clamp(((x - w[0]) * dx + (z - w[1]) * dz) / (dx * dx + dz * dz)); return dist2(x, z, w[0] + dx * t, w[1] + dz * t) - w[4]; };
const smin = (a, b, k) => { const h = clamp(.5 + .5 * (b - a) / k); return lerp(b, a, h) - k * h * (1 - h); };
// Меньше нуля: внутри пещеры, число = сколько метров до стены
function hollow(x, z) { let d = 99; for (const k in ROOM) { const q = ROOM[k]; d = smin(d, dist2(x, z, q[0], q[1]) - q[2], 2.4); } for (const w of WAY) d = smin(d, seg(x, z, w), 1.6); d += (fbm(x * .15 + 20, z * .15 + 8, 3) - .5) * 3.2; for (const [a, b, r] of ROCKS) d = Math.max(d, r + (noise(x + 5, z) - .5) * .6 - dist2(x, z, a, b)); return d; }
const lakeR = (x, z) => dist2(x, z, LAKE.x, LAKE.z) + (noise(x * .35 + 3, z * .35 + 9) - .5) * 1.6;
function rawH(x, z, d) { const L = lakeR(x, z), h = noise(x * .14 + 4, z * .14 + 4) * .34 + noise(x * .7, z * .7) * .06 - smooth(9.2, 7, L) * smooth(1.9, 3.2, L) * 1.6; return h + smooth(-.15, 1.3, d) * (3.6 + noise(x * .33 + 9, z * .33) * 1.8) + Math.max(0, d - 1) * .5; }

const DF = new Float32Array(NV * NV), HF = new Float32Array(NV * NV), WF = new Float32Array(NV * NV); // стены, высота, где нельзя ходить (стены и глубокая вода)
const lerpGrid = (A, x, z) => { const u = clamp((x + HALF) / ST, 0, N - .001), v = clamp((z + HALF) / ST, 0, N - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * NV + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + NV] * (1 - a) + A[k + NV + 1] * a) * b; };
const onBridge = (x, z, m = 0) => Math.abs(x - BRIDGE.x) < BRIDGE.hx + m && Math.abs(z - BRIDGE.z) < BRIDGE.hz + m;

// ---------- украшения
const spikeGeo = s => p(geo.cone(.34, 1.5, 7), '#4b4663', [0, .7, 0], [0, 0, 0], [1, 1, 1], { top: '#8d84ac', jit: .5, flat: true, seed: s });
const pebbleGeo = s => p(geo.ico(.3, 1), '#4f4a66', [0, .08, 0], [0, s, 0], [1.2, .6, 1], { top: '#7e769a', jit: .6, flat: true, seed: s });
// Камень с зерном, трещинами и слоями: рисунок по мировым координатам, чтобы не тянулся
const stone = (o, wall) => { const m = mat(o), f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.uniforms.uN = { value: noiseTex() }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform sampler2D uN;').replace('#include <map_fragment>', `#include <map_fragment>
  { vec2 q=${wall ? 'vec2((vW.x+vW.z)*.7,vW.y*1.5+vW.x*.1)' : 'vW.xz'}; float a=texture2D(uN,q*.21).r,b=texture2D(uN,q*.052+.37).r,c=texture2D(uN,q*.11+a*.06).r; diffuseColor.rgb*=.62+a*.42+b*.38; diffuseColor.rgb*=1.-.42*smoothstep(.035,.0,abs(c-.5))*smoothstep(.3,.6,b); diffuseColor.rgb+=.05*smoothstep(.62,.8,a); }`); }; m.customProgramCacheKey = () => 'грот' + !!wall + !!o.fade; return m; };
// Столб света из трещины в своде
function shaft(x, y, z, r, h, c, a = .5) { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(c) }, a: { value: a }, uTime: U.uTime }, vertexShader: 'varying vec2 v;varying vec3 n,w;void main(){v=uv;vec4 q=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);w=normalize(-q.xyz);gl_Position=projectionMatrix*q;}', fragmentShader: 'varying vec2 v;varying vec3 n,w;uniform vec3 c;uniform float a,uTime;void main(){float f=pow(abs(dot(normalize(n),normalize(w))),1.6),s=.75+.25*sin(v.x*44.+uTime*.35)*sin(v.x*17.-uTime*.2);gl_FragColor=vec4(c*a*f*s*smoothstep(0.,.35,v.y)*smoothstep(1.,.75,v.y),1.);\n#include <colorspace_fragment>\n}' }), o = new THREE.Mesh(new THREE.CylinderGeometry(r * .45, r, h, 28, 1, true), m); o.position.set(x, y + h / 2 - .1, z); o.renderOrder = 4; o.onBeforeRender = () => { m.uniforms.a.value = a * (G.low ? .4 : 1); }; return o; } // без пост-обработки сложение света идёт ярче
// Вода озера: глубина зашита в вершинах
function lakeMesh() {
  const g = new THREE.RingGeometry(1.2, 10.4, 56, 14).rotateX(-Math.PI / 2), P = g.attributes.position, d = new Float32Array(P.count); for (let i = 0; i < P.count; i++) d[i] = WATER - lerpGrid(HF, P.getX(i) + LAKE.x, P.getZ(i) + LAKE.z); g.setAttribute('dep', new THREE.BufferAttribute(d, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uN: { value: noiseTex() } }, vertexShader: 'attribute float dep;varying float d;varying vec3 w,e;void main(){d=dep;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;e=q.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: `varying float d;varying vec3 w,e;uniform sampler2D uN;uniform float uTime;${FOG}
    void main(){ if(d<-.02)discard; vec2 q=w.xz; float a=texture2D(uN,q*.13+uTime*.018).r,b=texture2D(uN,q*.17-uTime*.015+a*.05).r,ca=smoothstep(.12,0.,abs(a+b-1.)); float dp=smoothstep(0.,1.1,d);
      vec3 c=mix(vec3(.03,.5,.52),vec3(.0,.1,.24),dp); c+=vec3(.12,.75,.8)*ca*(.35+.5*(1.-dp)); float f=pow(1.-max(normalize(-e).y,0.),3.); c+=vec3(.12,.26,.42)*f; float edge=smoothstep(.14,.02,d+(a-.5)*.14); c=mix(c,vec3(.75,1.,.98),edge*.75);
      gl_FragColor=vec4(applyFog(c,e,cameraPosition.y),mix(.62,.93,dp)+edge*.2);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }), o = new THREE.Mesh(g, m); o.position.set(LAKE.x, WATER, LAKE.z); o.renderOrder = 1; return o;
}

Object.assign(KIND, {
  crack: { n: 'Треснувшая стена', tool: 'pick', hp: 7, r: 1.5, give: 'stone', bonus: 3, fx: '#8d84ac', cap: 2, m: 'rock', re: 1e9 },
  glowcap: { n: 'Светогриб', hp: 1, r: 0, give: 'shroom', bonus: 1, fx: '#8ff4ff', cap: 60, m: 'rock', cast: false, re: 700 },
});
Object.assign(NODE_GEO, {
  crack: () => merge([p(geo.ico(1.5, 2), '#565070', [0, 1, 0], [0, 0, 0], [1.05, 1.25, .8], { top: '#8d84ac', jit: .7, flat: true, seed: 4 }), ...[[-.5, 1.4, .3], [.3, .9, -.5], [.1, 1.9, .7], [.6, 1.5, -.2]].map(([x, y, a]) => p(geo.box(.07, .9, .1, .02), '#ffd27a', [x, y, 1.12 - Math.abs(y - 1) * .3], [0, 0, a], [1, 1, 1], { glow: .8 })), ...[[-.5, 1.4, .3], [.3, .9, -.5], [.1, 1.9, .7]].map(([x, y, a]) => p(geo.box(.07, .9, .1, .02), '#ffd27a', [x, y, -1.12 + Math.abs(y - 1) * .3], [0, 0, a], [1, 1, 1], { glow: .8 }))]),
  glowcap: () => merge([[0, 0, .62], [.24, .12, .42], [-.2, .16, .36]].map(([x, z, s], i) => shroomGeo('c', i, true).scale(s, s, s).translate(x, 0, z))),
});
{ const row = ['#060a14', '#0e2030', '#b9d2ff', 1.25, '#86a4d8', '#4a4470', 1.5, '#1a4256']; defSky('cave', [[0, ...row], [1, ...row]]); }

let F, altar, helmet, gate, rocks = [], rockT = 2, dripT = 1, started = false, glows;
export const cave = defZone({
  id: 'cave', name: 'Хрустальный грот', sub: 'Шахтёры копали слишком глубоко', outdoor: false, sky: 'cave', far: 44, cam: { pitch: .8, dist: 9.6 }, look: { bloom: .7, vig: .42 },
  spawns: { start: [0, 48, Math.PI] }, places: { cave: [LAIR.x, LAIR.z + 8], queen: [LAIR.x, LAIR.z], exit: [EXIT.x, EXIT.z] },
  heightAt(x, z) { return onBridge(x, z) ? BRIDGE.y : lerpGrid(HF, x, z); },
  // Стены без отдельных препятствий: выталкиваем по самому полю
  push(e, r) { for (let i = 0; i < 2; i++) { const d = lerpGrid(WF, e.x, e.z) + r; if (d <= 0) return; const q = .35, gx = lerpGrid(WF, e.x + q, e.z) - lerpGrid(WF, e.x - q, e.z), gz = lerpGrid(WF, e.x, e.z + q) - lerpGrid(WF, e.x, e.z - q), l = Math.hypot(gx, gz) || 1; e.x -= gx / l * d; e.z -= gz / l * d; } },
  inWall: (x, z) => lerpGrid(DF, x, z) > .1,
  async build(progress) {
    await Promise.all([need('dungeon', 'grave'), needRig('bat', 'minion')]); progress(.3); const wait = () => new Promise(r => setTimeout(r)), r = rng(515);
    for (let j = 0; j < NV; j++) { for (let i = 0; i < NV; i++) { const x = i * ST - HALF, z = j * ST - HALF, k = j * NV + i, d = DF[k] = hollow(x, z), L = lakeR(x, z), br = Math.max(Math.abs(x - BRIDGE.x) - BRIDGE.hx - .5, Math.abs(z - BRIDGE.z) - BRIDGE.hz); HF[k] = rawH(x, z, d); WF[k] = Math.max(d, Math.min(8.3 - L, L - 2.7, br)); } if (j % 40 === 39) { progress(.3 + j / NV * .2); await wait(); } }
    // что где стоит: сначала расставить светящееся, потом по нему раскрасить камень
    const D = (x, z) => lerpGrid(DF, x, z), H = (x, z) => lerpGrid(HF, x, z), at = (k, x, z) => dist2(x, z, ROOM[k][0], ROOM[k][1]) - ROOM[k][2], B = new Batch(24), used = []; glows = [];
    const free = (x, z, q) => !used.some(o => dist2(o[0], o[1], x, z) < q + o[2]) && dist2(x, z, ALTAR.x, ALTAR.z) > 3 && seg(x, z, [LAIR.x, LAIR.z + 6, 5.4, -28, 0]) > 2.4 && !onBridge(x, z, 1.4) && dist2(x, z, EXIT.x, EXIT.z) > 2.6, take = (x, z, q) => used.push([x, z, q]);
    const scatter = (n, lo, hi, q, ok, f) => { for (let i = 0, c = 0; i < n * 60 && c < n; i++) { const x = r() * SIZE - HALF, z = r() * SIZE - HALF, d = D(x, z); if (d < lo || d > hi || !ok(x, z) || !free(x, z, q) || lakeR(x, z) < 9.4 && lakeR(x, z) > 2.4) continue; take(x, z, q); f(x, z, d); c++; } };
    const M = { c: '#5fe8ff', m: '#ff7ae0', g: '#c8ff6a' }, K = { v: '#a884ff', c: '#7fe4ff', p: '#ff9ae4' }, solid = (x, z, R) => this.colliders.add({ x, z, r: R, h: 2.4, wall: true });
    scatter(11, -2.6, -1.1, 1.3, (x, z) => at('garden', x, z) < 1, (x, z) => { const k = pick(['c', 'c', 'm', 'g']), s = 2.6 + r() * 2; B.add(shroomGeo(k, r() * 9 | 0), x, H(x, z) - .1, z, r() * 6.3, s); solid(x, z, .16 * s); glows.push([x, z, 5.5, M[k], .8]); if (r() < .55) this.lamps.push({ x, y: H(x, z) + s * .7, z, c: M[k], p: 17, r: 11, fl: .02 }); });
    scatter(80, -4.5, -.35, .35, (x, z) => at('garden', x, z) < 3 || at('nook', x, z) < 1 || r() < .1, (x, z) => { const k = pick(['c', 'c', 'm', 'g']), s = .4 + r() * .75; B.add(shroomGeo(k, r() * 9 | 0, true), x, H(x, z) - .04, z, r() * 6.3, s); glows.push([x, z, 1.8, M[k], .4]); });
    scatter(26, -2.3, -.9, 1.1, (x, z) => at('hall', x, z) < 1 || at('lair', x, z) < 1, (x, z) => { const k = at('lair', x, z) < 1 ? pick(['c', 'g', 'v']) : pick(['v', 'v', 'c', 'p']), q = CR[k] ? k : 'c', s = 1.5 + r() * 1.7; B.add(crysGeo(q, r() * 7 | 0), x, H(x, z) - .15, z, r() * 6.3, s); solid(x, z, .3 * s); glows.push([x, z, 5, K[q], .75]); if (r() < .5) this.lamps.push({ x, y: H(x, z) + s, z, c: K[q], p: 17, r: 11, fl: .02 }); });
    scatter(44, -1.6, -.2, .4, (x, z) => at('garden', x, z) > 1 && at('mine', x, z) > 3, (x, z) => { const q = pick(['v', 'c', 'c', 'p']), s = .4 + r() * .6; B.add(crysGeo(q, r() * 7 | 0, 4), x, H(x, z) - .05, z, r() * 6.3, s); glows.push([x, z, 2.2, K[q], .5]); });
    scatter(70, -1.3, .1, .5, () => true, (x, z) => { const s = .5 + r() * 1.1; B.add(spikeGeo(r() * 40 | 0), x, H(x, z) - .1, z, r() * 6.3, [s, s * (.8 + r() * .8), s]); if (s > 1) solid(x, z, .28 * s); }); scatter(120, -5, -.2, .3, () => true, (x, z) => B.add(pebbleGeo(r() * 40 | 0), x, H(x, z), z, r() * 6.3, .4 + r() * .9)); progress(.6); await wait();
    // старая шахта
    const put = (n, x, z, a = 0, s = 1, R = 0) => { B.add(n, x, H(x, z), z, a, s); if (R) this.colliders.add({ x, z, r: R, h: 1.4 }); }, lamp = (x, z, y = .5) => { put('lantern-standing', x, z, r() * 6); this.lamps.push({ x, y: H(x, z) + y + .3, z, c: '#ffb45a', p: 20, r: 12, fl: .08 }); glows.push([x, z, 4.5, '#ffb45a', .6]); };
    for (const [x, z, a] of [[-2.9, 39, .42], [-6.4, 32.4, .4], [7.8, -14.6, -.3]]) { B.add('scaffold-frame-small', x, H(x, z), z, a, [1.7, 1.15, 1]); for (const s of [-1, 1]) this.colliders.add({ x: x + Math.cos(a) * 1.7 * s, z: z - Math.sin(a) * 1.7 * s, r: .28, h: 3, wall: true }); }
    for (const q of [['crates-stacked', 5, 49.4, .4, 1, .9], ['barrel-small-stack', 5.4, 46.6, 1.2, 1, .7], ['wheelbarrow', -3.6, 44.4, 2.2, 1.1, .6], ['bucket-pickaxes', -4.8, 48.6, .5, 1.1, .45], ['crate-a-big', -5.4, 46.6, .2, 1, .5], ['rocks-gold', 4.4, 43.6, 1, .8, .7], ['ladder', EXIT.x, 54.2, Math.PI, 1.25, 0], ['trunk-large-b', -4.2, 50.8, 1, 1, .6], ['rubble-half', 23, -4.5, .4, .7, 0], ['bucket-pickaxes', 9.6, -23.6, 1, 1, .4]]) put(...q); lamp(3.6, 48.6, .4); lamp(-4, 45.6); lamp(-10.4, 29.6); lamp(4.4, -17.4); lamp(24.4, 23.4); lamp(LAKE.x - 1.2, LAKE.z - 1); 
    { const C = []; for (let i = 0; i < 9; i++) C.push(p(geo.box(.7, .1, BRIDGE.hz * 2 + (i % 3) * .12, .03), i % 2 ? '#6d4a30' : '#7d5838', [i * .78 - 3.1, Math.sin(i * 7) * .015, 0], [0, (i % 2 - .5) * .06, 0], [1, 1, 1], { top: '#a57a4e' })); for (const s of [-1, 1]) for (const x of [-3.2, 0, 3.2]) C.push(p(geo.cyl(.07, .09, 1.7, 6), '#5a3d28', [x, -.1, s * .92], [0, 0, 0], [1, 1, 1], { top: '#9a7048' })); B.add(merge(C), BRIDGE.x, BRIDGE.y - .05, BRIDGE.z); }
    B.build(this.group, mat({ fade: true, glow: 1.5, rim: 1.4 })); progress(.7); await wait(); this.rock(); progress(.88); await wait();
    this.group.add(lakeMesh(), shaft(.6, H(0, 47), 47, 3.2, 13, '#cfe6ff', .26), shaft(ALTAR.x, H(ALTAR.x, ALTAR.z), ALTAR.z, 2.4, 13, '#8fdcff', .4), shaft(-14.6, H(-14, 19), 18.6, 2.6, 12, '#a8ffd8', .24)); this.lamps.push({ x: 0, y: 5, z: 47, c: '#cfe0ff', p: 46, r: 17, fl: 0 }, { x: LAKE.x + 2, y: 1.4, z: LAKE.z + 5, c: '#3fe0e8', p: 22, r: 14, fl: .02 }, { x: LAKE.x + 1, y: 1.4, z: LAKE.z - 6, c: '#3fe0e8', p: 18, r: 13, fl: .02 }, { x: LAIR.x, y: 5, z: LAIR.z, c: '#8affb8', p: 34, r: 20, fl: .03 });
    // алтарь льда
    { const g = new THREE.Group(), y = H(ALTAR.x, ALTAR.z); g.position.set(ALTAR.x, y, ALTAR.z); g.add(new THREE.Mesh(merge([p(geo.cyl(1.5, 1.75, .3, 8), '#5a5478', [0, .12, 0], [0, 0, 0], [1, 1, 1], { top: '#9a92bc', flat: true }), p(geo.cyl(.5, .85, .95, 8), '#5a5478', [0, .72, 0], [0, 0, 0], [1, 1, 1], { top: '#a79fc8', flat: true }), p(geo.tor(1.25, .05), '#8fe8ff', [0, .3, 0], [Math.PI / 2, 0, 0], [1, 1, 1], { glow: 1 })]), propMat())); const c = new THREE.Mesh(crysGeo('c', 3, 7), mat({ glow: 2.2, rim: 2 })); c.scale.setScalar(.62); c.position.y = 1.7; g.add(c); g.children[0].castShadow = c.castShadow = true; this.group.add(g); altar = { g, c, L: { x: ALTAR.x, y: y + 2.6, z: ALTAR.z, c: '#8fe4ff', p: 40, r: 14, fl: .04 } }; this.lamps.push(altar.L); this.colliders.add({ x: ALTAR.x, z: ALTAR.z, r: 1, h: 2, wall: true }); }
    // решётка кристаллов: закрывает логово на время боя
    gate = new THREE.Group(); for (let i = -2; i <= 2; i++) { const c = new THREE.Mesh(crysGeo('v', i + 9, 5), mat({ glow: 1.8, rim: 1.6, fade: true })); c.position.set(i * 1.15, 0, Math.abs(i) * .25); c.rotation.y = i * 2; c.scale.setScalar(1.7); c.castShadow = true; gate.add(c); } gate.position.set(GATE.x, -4, GATE.z); this.group.add(gate); gate.col = this.colliders.add({ x: GATE.x, z: GATE.z, hx: 3.2, hz: .5, a: 0, wall: true, off: true, h: 4 });
    helmet = helmetMesh(); helmet.scale.setScalar(.7); helmet.position.set(-37.6, H(-37.6, 12) + .02, 12); helmet.rotation.set(.1, .7, .16); this.group.add(helmet);
    for (let i = 0; i < 5; i++) { const o = new THREE.Mesh(spikeGeo(i).clone().rotateX(Math.PI), fadeMat()); o.visible = false; o.castShadow = true; o.scale.set(1.5, 1.7, 1.5); this.group.add(o); rocks.push({ o, t: 9 }); }
    F = this.field = new Field(this); const node = (k, n, lo, hi, ok, s0 = .85) => scatter(n, lo, hi, 1.2, ok, (x, z) => F.add(k, x, z, s0 + r() * .3, r() * 6.3)); F.add('crack', -28.6, 15.6, 1.25, 1.35); node('crystal', 10, -2.6, -1.2, (x, z) => at('hall', x, z) < 2 || at('ante', x, z) < 0 || at('nook', x, z) < 0); node('ore', 8, -2.2, -1.1, (x, z) => at('ante', x, z) < 6 || at('mine', x, z) < 3 || seg(x, z, WAY[3]) < 1, .75); node('glowcap', 16, -4, -.7, (x, z) => at('garden', x, z) < 1 || at('nook', x, z) < 0); F.build();
    for (const c of [{ id: 'cave:mine', x: 5.4, z: 44.6, a: -1.2, loot: { ingot: 2, arrow: 12, bandage: 1 } }, { id: 'cave:garden', x: -21, z: 24.4, a: 2, loot: { shroom: 5, coin: 8, essence: 2 } }, { id: 'cave:lake', x: LAKE.x + .6, z: LAKE.z + .4, a: -Math.PI / 2, kind: 'chest-gold', loot: { crystal: 4, coin: 15, mpotion: 1 } }, { id: 'cave:hall', x: -28.4, z: -18, a: 1.4, loot: { crystal: 3, essence: 3, mpotion: 1 } }, { id: 'cave:nook', x: -39.6, z: 14.6, a: Math.PI / 2, kind: 'chest-large-gold', loot: { crystal: 6, ingot: 6, coin: 25, potion: 1 } }, { id: 'cave:queen', x: LAIR.x, z: LAIR.z - 11.4, a: 0, kind: 'chest-large-gold', lock: 'queen', need: 'Сундук залит слизью. Сначала Матка', loot: { crystal: 8, essence: 5, coin: 30, potion: 1, mpotion: 1 } }]) addChest(this, c); this.drawMap(); progress(1);
  },
  // Камень: пол и стены одной сеткой, свет грибов и кристаллов запечён в цвет
  rock() {
    const X = new Float32Array(NV * NV), Q = new Float32Array(NV * NV), C = new Float32Array(NV * NV * 4), c = new THREE.Color(), c2 = new THREE.Color(), col = h => new THREE.Color(h), P = { a: col('#5a5678'), b: col('#7a7298'), dirt: col('#7a6248'), moss: col('#2f7a68'), sand: col('#5f7f8c'), w1: col('#4c4566'), w2: col('#756a96'), top: col('#05050a') }, GL = glows.map(([x, z, r, h, k]) => [x, z, r, col(h), k]);
    for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) {
      const k = j * NV + i, x = X[k] = i * ST - HALF + (noise(i * 1.7 + 3, j * 1.3) - .5) * ST * .55, z = Q[k] = j * ST - HALF + (noise(i * 1.3, j * 1.7 + 9) - .5) * ST * .55, d = DF[k]; if (d > 3.2) continue; const n = fbm(x * .2 + 9, z * .2, 2), y = HF[k];
      c.copy(P.a).lerp(P.b, smooth(.35, .65, n + (noise(x * 1.9, z * 1.9) - .5) * .3)); c.lerp(P.dirt, smooth(3, -2, dist2(x, z, 0, 47) - 7 + (n - .5) * 5) * .8); c.lerp(P.dirt, smooth(.6, -1, seg(x, z, WAY[0]) + 1.4) * .6); c.lerp(P.moss, smooth(.48, .62, n + smooth(4, -6, dist2(x, z, -13, 20) - 11) * .24) * .75); c.lerp(P.sand, smooth(11, 9, lakeR(x, z)) * .7); c.multiplyScalar(lerp(.5, 1, smooth(.1, -2, d)));
      if (d > -.3) { const s = Math.sin(y * 3.1 + noise(x * .4, z * .4) * 5) * .5 + .5; c2.copy(P.w1).lerp(P.w2, s * .6 + smooth(.5, 3.6, y) * .5); c.lerp(c2, smooth(-.3, .35, d)); c.lerp(P.top, smooth(.9, 2.1, d)); }
      let g = 0; for (const [gx, gz, r, h, a] of GL) { const q = dist2(x, z, gx, gz); if (q < r) { const w = (1 - q / r) ** 2 * a * smooth(2, .6, d); g = Math.min(1, g + w * .5); c.lerp(h, w * .3); } } C.set([c.r, c.g, c.b, 1 - g * .34], k * 4);
    }
    const CH = 4, cs = Math.ceil(N / CH), fm = stone({ rim: .35, glow: 1.7 }), wm = stone({ fade: true, rim: .6, glow: 1.7 }, true), nv = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CH; ci++) for (const wall of [0, 1]) {
      const T = []; for (let j = cj * cs; j < Math.min(N, cj * cs + cs); j++) for (let i = ci * cs; i < Math.min(N, ci * cs + cs); i++) { const k = j * NV + i, q = [k, k + 1, k + NV, k + NV + 1], lo = Math.min(...q.map(v => DF[v])); if (lo > 2.3) continue; if ((Math.max(...q.map(v => DF[v])) > -.1) !== !!wall) continue; (i + j) % 2 ? T.push(q[0], q[2], q[1], q[1], q[2], q[3]) : T.push(q[0], q[2], q[3], q[0], q[3], q[1]); } if (!T.length) continue;
      const n = T.length, a = new Float32Array(n * 3), b = new Float32Array(n * 3), f = new Float32Array(n * 4); for (let t = 0; t < n; t++) { const k = T[t]; a.set([X[k], HF[k], Q[k]], t * 3); f.set(C.subarray(k * 4, k * 4 + 4), t * 4); if (!wall) { const l = Math.max(0, k - 1), r = k + 1, u = Math.max(0, k - NV), w = k + NV; nv.set(HF[l] - HF[r], 2 * ST, HF[u] - HF[w]).normalize(); b.set([nv.x, nv.y, nv.z], t * 3); } }
      if (wall) for (let t = 0; t < n; t += 3) { e1.fromArray(a, t * 3 + 3).sub(nv.fromArray(a, t * 3)); e2.fromArray(a, t * 3 + 6).sub(nv); e1.cross(e2).normalize(); for (let q = 0; q < 3; q++) b.set([e1.x, e1.y, e1.z], (t + q) * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('normal', new THREE.BufferAttribute(b, 3)); g.setAttribute('color', new THREE.BufferAttribute(f, 4)); const o = new THREE.Mesh(g, wall ? wm : fm); o.receiveShadow = true; o.castShadow = !!wall; this.group.add(o);
    }
  },
  drawMap() { const s = N, v = document.createElement('canvas'); v.width = v.height = s; const x = v.getContext('2d'), I = x.createImageData(s, s); for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const k = j * NV + i, d = DF[k], w = WF[k] > 0 && d < 0, c = d > .8 ? [18, 20, 34, 255] : d > 0 ? [120, 108, 150, 255] : w ? [46, 170, 182, 255] : [66, 62, 92, 255]; I.data.set(c, (j * s + i) * 4); } x.putImageData(I, 0, 0); this.map = { size: SIZE, canvas: v }; },
  marks: () => [{ ...ALTAR, c: S.spells.ice ? '#5a6a80' : '#8fe4ff', r: 1 }, { ...LAIR, c: S.flags.queen ? '#5a6a80' : '#ff6a5a', r: 1.4 }],

  enter() {
    S.flags.cave = 1; started = false; gate.position.y = -4; gate.col.off = true; helmet.visible = !S.flags.helmet; const put = (k, x, z, o) => spawnMob(k, x, z, { stay: true, ...o });
    for (const [k, x, z, o] of [['miner', -6, 33, { sleep: 5 }], ['spore', -12, 15, { sleep: 4 }], ['spore', -20, 21, { sleep: 4 }], ['spore', -8, 18, { sleep: 3.4 }], ['cslime', -16, 25], ['cslime', 16, 21], ['cslime', 28, 14], ['bat', 14, 6], ['bat', 24, 20], ['bat', 26, 8], ['miner', 14, -8, { sleep: 5 }], ['miner', -17, 2, { sleep: 5 }], ['wisp', -26, -16], ['wisp', -14, -24], ['cslime', -22, -13], ['miner', 9, -22, { elite: true }], ['miner', 4, -21, { sleep: 6 }], ['bat', 7, -16], ['cslime', -4, -20], ['spore', -36, 17, { sleep: 5 }]]) put(k, x, z, o);
  },
  interact(q) {
    if (dist2(q.x, q.z, EXIT.x, EXIT.z) < 2.6) return { t: 'Выйти на остров', f: () => G.travel('isle', 'cave') };
    if (!S.spells.ice && dist2(q.x, q.z, ALTAR.x, ALTAR.z) < 2.8) return { t: 'Коснуться алтаря', f: () => this.touch?.() ?? touch() };
    if (helmet.visible && dist2(q.x, q.z, helmet.position.x, helmet.position.z) < 1.8) return { t: 'Поднять каску', f: () => { S.flags.helmet = 1; helmet.visible = false; sfx.loot(); G.ui.toast('Каска с инициалами «Т. Г.» Кто-то её ищет'); G.save(); } };
    if (dist2(q.x, q.z, 3.6, 48.6) < 1.7) return { t: 'Прочитать записку', f: () => G.ui.dialog('Записка на фонаре', ['«Смена третья. Стены стали светиться сами, фонари больше не нужны».', '«Гриб в саду моргнул. Томас смеётся, а я больше туда не хожу».', '«Внизу что-то дышит. Мы закрываем шахту. Лёд на алтаре холоднее любого льда, не трогай без рукавиц»']) };
  },
  update(dt, time) {
    const q = G.player, y = altar.g.position.y; altar.c.rotation.y += dt * .7; altar.c.position.y = 1.7 + Math.sin(time * 1.4) * .1; altar.c.visible = !S.spells.ice; altar.L.p = S.spells.ice ? 14 : 40; if (!S.spells.ice && Math.random() < dt * 12) spark(ALTAR.x + rand(-1, 1), y + rand(.4, 2.4), ALTAR.z + rand(-1, 1), '#bff4ff', { v: .2, up: .5, s: .16, l: 1.6 }); if (helmet.visible && dist2(q.x, q.z, helmet.position.x, helmet.position.z) < 14 && Math.random() < dt * 3) spark(helmet.position.x, helmet.position.y + .4, helmet.position.z, '#ffe08a', { v: .3, up: .8, s: .14, l: 1 });
    if (Math.random() < dt * (dist2(q.x, q.z, -13, 20) < 16 ? 16 : 6)) { const x = q.x + rand(-9, 9), z = q.z + rand(-9, 9); if (lerpGrid(DF, x, z) < -.3) spark(x, this.heightAt(x, z) + rand(.1, 2), z, pick(['#8ff4ff', '#8ff4ff', '#d8a0ff', '#c8ff9a']), { v: .16, up: .32, s: .13, l: 3 }); }
    if ((dripT -= dt) < 0) { dripT = rand(.5, 2.4); const x = q.x + rand(-8, 8), z = q.z + rand(-8, 8); if (lerpGrid(DF, x, z) < -.5) { const h = this.heightAt(x, z); spark(x, h + .1, z, '#bff4ff', { n: 5, v: .9, up: 1.4, g: 6, s: .1, l: .4 }); sfx.drip(); } }
    // обвал в северном ходу
    const inWay = seg(q.x, q.z, WAY[2]) < 0 && q.z < 9 && q.z > -10; if (inWay && !q.dead && (rockT -= dt) < 0) { rockT = rand(.7, 1.3); const o = rocks.find(o => o.t > 2); if (o) { const x = q.x + (Math.random() < .5 ? Math.sin(q.rot) * q.v * .8 : rand(-2, 2)), z = q.z + (Math.random() < .5 ? Math.cos(q.rot) * q.v * .8 : rand(-3, 3)); if (lerpGrid(DF, x, z) < -.4) { o.t = 0; o.x = x; o.z = z; o.y = this.heightAt(x, z); spark(x, o.y + 6, z, '#a89cc8', { n: 8, v: .5, up: -1, g: 5, s: .12 }); ring(x, z, 1.35, .95, '#ff3b30', () => { G.blast(x, z, 1.35, 16); burst(x, o.y + .3, z, '#8d84ac', 14, 4, .14); sfx.rockfall(); }); } } }
    for (const o of rocks) { o.t += dt; o.o.visible = o.t < 1.7; if (o.o.visible) o.o.position.set(o.x, o.y + (o.t < .95 ? Math.max(1.2, 1.2 + 34 * (.95 - o.t) * .55) : 1.2 - Math.max(0, o.t - 1.3) * 4), o.z); }
    // бой с Маткой: логово запирается
    if (!S.flags.queen && !started && !q.dead && !G.busy && dist2(q.x, q.z, LAIR.x, LAIR.z) < 11.6) { started = true; const m = spawnMob('queen', LAIR.x, LAIR.z - 2.5, { stay: true, home: [LAIR.x, LAIR.z] }); m.rot = Math.atan2(q.x - m.x, q.z - m.z); sfx.roar(); quake(.9); G.cine({ x: m.x, z: m.z, y: 1.8, dist: 10.5, pitch: .34, yaw: m.rot, t: 2.9 }); G.ui.title('Матка жиж', 'Она съела целую смену шахтёров'); }
    const shut = started && !!boss(); gate.col.off = !shut; gate.position.y = damp(gate.position.y, shut ? -.2 : -4.4, 5, dt); gate.visible = gate.position.y > -4;
  },
  leave() { if (started && boss()) started = false; },
  dust: () => '#8d84ac',
});
function touch() { const q = G.player; S.spells.ice = 1; S.spell = 'ice'; q.rig.shot('Ranged_Magic_Raise', { speed: 1.4 }); sfx.altar(); sfx.freeze(); quake(.6); buzz(80); vfx.boom('nova', ALTAR.x, altar.g.position.y, ALTAR.z, 7); vfx.wave(ALTAR.x, ALTAR.z, 9, '#8fe4ff', .8); flash(ALTAR.x, altar.g.position.y + 2, ALTAR.z, '#8fe4ff', 130, 22, .9); for (let i = 0; i < 40; i++) spark(ALTAR.x + rand(-1, 1), altar.g.position.y + rand(1, 3), ALTAR.z + rand(-1, 1), '#d8f8ff', { v: 3, up: 2.4, s: .3, l: 1.4 }); G.addXp(60); G.save(); G.ui.refresh(); setTimeout(() => G.ui.title('Лёд', S.gear.staff ? 'Новая стихия посоха' : 'Стихия ждёт: сделай посох'), 700); }
