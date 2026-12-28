// Все модели игры собраны из примитивов
import { THREE, geo, p, merge, mesh, mat, rng } from './core.js';
const { box, sph, ico, cyl, cone, oct, tor, cap } = geo, PI = Math.PI;

// ---------- Природа
const blob = (r, c, top, pos, scl, seed, sway = 1) => p(ico(r, 2), c, pos, [0, seed, 0], scl, { top, jit: .38, seed, sway });
export const NODE_GEO = {
  oak: () => merge([
    p(cyl(.17, .36, 2.3, 8), '#6b4226', [0, 1.1, 0], [0, 0, .05], [1, 1, 1], { top: '#96653c' }), p(cyl(.07, .13, 1.2, 6), '#7d5230', [.45, 2.1, .1], [0, 0, -.9]),
    ...[0, 1, 2, 3].map(i => p(cone(.17, .8, 5), '#6b4226', [Math.cos(i * 1.6) * .32, .15, Math.sin(i * 1.6) * .32], [Math.sin(i * 1.6) * -.9, 0, Math.cos(i * 1.6) * .9])),
    blob(1.35, '#2f7a35', '#8fd048', [0, 3.3, 0], [1.1, .85, 1.1], 1), blob(.95, '#2c7033', '#7cc443', [1.05, 2.75, .3], [1, .8, 1], 2), blob(.9, '#2a6c33', '#78bf42', [-.95, 2.9, -.35], [1, .8, 1], 3), blob(.8, '#358038', '#a5dd55', [.1, 4.15, -.1], [1.1, .8, 1.1], 4), blob(.75, '#2a6c33', '#78bf42', [-.1, 2.7, 1], [1, .75, 1], 5)]),
  pine: () => merge([p(cyl(.13, .3, 2, 7), '#54351f', [0, .9, 0], [0, 0, 0], [1, 1, 1], { top: '#7a5133' }),
    ...[0, 1, 2, 3].map(i => p(cone(1.5 - i * .33, 1.75 - i * .15, 9), '#17513f', [0, 1.95 + i * .98, 0], [.04 * (i % 2 ? 1 : -1), i, 0], [1, 1, 1], { top: i === 3 ? '#78c08a' : '#3c9463', jit: .2, seed: i, sway: .5 + i * .3 }))]),
  palm: () => { const L = []; let x = 0, y = 0; for (let i = 0; i < 7; i++) { L.push(p(cyl(.13 - i * .007, .17 - i * .007, .62, 7), i % 2 ? '#a87f50' : '#94693f', [x, y + .3, 0], [0, 0, -.07 * i], [1, 1, 1], { sway: i * .1 })); x += Math.sin(.07 * i) * .55; y += .54; }
    for (let i = 0; i < 9; i++) { // лист: цепочка сегментов, каждый начинается там, где кончился прошлый
      const a = i / 9 * PI * 2 + (i % 2) * .15; let d = 0, h = y + .12; for (let k = 0; k < 5; k++) { const t = .45 - k * .38 - (i % 2) * .12, l = .52, cd = d + Math.cos(t) * l / 2, ch = h + Math.sin(t) * l / 2; for (const q of [-1, 1]) { const w = [.2, .34, .36, .28, .14][k]; L.push(p(box(l * 1.14, .035, w, .015), k % 2 ? '#3f9638' : '#4aa53f', [x + Math.cos(a) * cd - Math.sin(a) * w * .45 * q, ch - .04, Math.sin(a) * cd + Math.cos(a) * w * .45 * q], [q * .35, -a, t], [1, 1, 1], { sway: 1 + k * .3, top: '#a5d957' })); } d += Math.cos(t) * l; h += Math.sin(t) * l; } }
    for (let i = 0; i < 3; i++) L.push(p(sph(.16, 8, 6), '#6d4326', [x + Math.cos(i * 2.1) * .2, y - .1, Math.sin(i * 2.1) * .2])); return merge(L); },
  rock: () => merge([p(ico(1, 2), '#645f66', [0, .45, 0], [0, 0, 0], [1.05, .85, .95], { top: '#c3bcae', jit: .75, flat: true }), p(ico(.5, 1), '#5c5860', [.85, .15, .35], [0, 1, 0], [1, .8, 1], { top: '#aaa398', jit: .6, flat: true, seed: 5 }), p(sph(.35, 8, 5), '#5b9a3a', [-.2, 1.12, -.1], [0, 0, 0], [1.6, .32, 1.3], { top: '#93c94a' })]),
  ore: () => merge([p(ico(1, 2), '#4d474f', [0, .5, 0], [0, 0, 0], [1, .95, 1], { top: '#8c8380', jit: .8, flat: true, seed: 9 }), ...[0, 1, 2, 3, 4, 5, 6].map(i => { const a = i * 2.4, y = .3 + (i % 4) * .24, r = .92 - Math.abs(y - .5) * .5; return p(oct(.22), '#b04e20', [Math.cos(a) * r, y, Math.sin(a) * r], [a, i, 0], [1, 1.2, 1], { top: '#ff9a4d', flat: true }); })]),
  crystal: () => merge([...[[0, 0, 0, 1.9, .34], [.45, .1, -.45, 1.2, .24], [-.4, .25, .42, 1.35, .25], [.1, .5, -.1, .9, .2], [-.15, -.45, .2, 1, .2]].map(([x, z, t, h, r], i) => { const a = [x, h * .42, z]; return p(cyl(r * .72, r, h * .75, 6), '#5a35c4', a, [z * .7, i, -x * .9 + t * .1], [1, 1, 1], { top: '#b48cff', flat: true }); }),
    ...[[0, 0, 0, 1.9, .34], [.45, .1, 0, 1.2, .24], [-.4, .25, 0, 1.35, .25], [.1, .5, 0, .9, .2], [-.15, -.45, 0, 1, .2]].map(([x, z, , h, r], i) => p(cone(r * .73, h * .28, 6), '#b48cff', [x * (1 + h * .32), h * .87, z * (1 + h * .3)], [z * .7, i, -x * .9], [1, 1, 1], { top: '#f3e6ff', flat: true })), p(ico(.6, 1), '#3d3556', [0, 0, 0], [0, 0, 0], [1.3, .4, 1.3], { flat: true, jit: .5 })]),
  bush: () => merge([blob(.6, '#2a6b34', '#6fbd48', [0, .45, 0], [1.15, .85, 1.15], 11, .6), blob(.42, '#2a6b34', '#7fc94c', [.5, .32, .2], [1, .85, 1], 12, .6), ...[...Array(11)].map((_, i) => p(sph(.09, 7, 5), '#c21f45', [Math.cos(i * 2.4) * (.35 + i % 3 * .14), .5 + (i % 4) * .13, Math.sin(i * 2.4) * (.35 + i % 3 * .14)], [0, 0, 0], [1, 1, 1], { top: '#ff6d7f', sway: .6 }))]),
  fiber: () => merge([...Array(13)].map((_, i) => { const a = i * 2.4, r = .08 + i * .018; return p(cone(.05, 1.15 - (i % 3) * .2, 4), '#8d9a3c', [Math.cos(a) * r * 1.6, .5, Math.sin(a) * r * 1.6], [Math.sin(a) * .32, 0, -Math.cos(a) * .32], [1, 1, 1], { top: '#f2eb9a', sway: 1.6 }); })),
  deco: () => merge([[0, 0, '#ffd84d'], [.35, .2, '#ff8fb0'], [-.25, .32, '#ffffff'], [.12, -.36, '#8fb4ff']].flatMap(([x, z, c]) => [p(cyl(.015, .02, .4, 4), '#4f9438', [x, .2, z], [0, 0, 0], [1, 1, 1], { sway: 1 }), ...[0, 1, 2, 3, 4].map(k => p(sph(.06, 6, 4), c, [x + Math.cos(k * 1.257) * .075, .42, z + Math.sin(k * 1.257) * .075], [0, 0, 0], [1, .5, 1], { sway: 1 })), p(sph(.045, 6, 4), '#f2a41f', [x, .44, z], [0, 0, 0], [1, 1, 1], { sway: 1 })])),
};

// ---------- Достопримечательности
const M = mat(), MF = mat({ fade: true });
export function makeLighthouse() {
  const g = new THREE.Group(), L = [], r = y => 2.3 - y * .085;
  L.push(p(cyl(3.2, 3.8, 1.2, 14), '#6e6a72', [0, .3, 0], [0, 0, 0], [1, 1, 1], { top: '#aaa49b' }));
  for (let i = 0; i < 6; i++) L.push(p(cyl(r(i * 2 + 2), r(i * 2), 2, 18), i % 2 ? '#c8432f' : '#e9e0cf', [0, 1.9 + i * 2, 0], [0, 0, 0], [1, 1, 1], { top: i % 2 ? '#e2573c' : '#fbf4e4' }));
  L.push(p(box(1.3, 2.1, .4, .1), '#4b2f1d', [0, 1.9, 2.15], [-.06, 0, 0], [1, 1, 1], { top: '#7d5231' }), p(tor(.75, .14, PI), '#8c857e', [0, 2.75, 2.22], [-.06, 0, 0]));
  for (const [y, a] of [[5, .5], [8, 2.4], [10.5, -.6]]) L.push(p(box(.6, .9, .3, .06), '#2c3a55', [Math.sin(a) * r(y), y, Math.cos(a) * r(y)], [0, a, 0], [1, 1, 1], { top: '#6e8fc0' }));
  L.push(p(cyl(2.05, 1.6, .5, 18), '#4c4650', [0, 13.1, 0], [0, 0, 0], [1, 1, 1], { top: '#7c747a' }), p(tor(1.9, .06), '#3c3740', [0, 14.1, 0], [PI / 2, 0, 0]));
  for (let i = 0; i < 12; i++) L.push(p(cyl(.04, .04, .9, 5), '#3c3740', [Math.cos(i * .5236) * 1.9, 13.7, Math.sin(i * .5236) * 1.9]));
  for (let i = 0; i < 6; i++) L.push(p(cyl(.07, .07, 2, 5), '#3c3740', [Math.cos(i * 1.047) * 1.15, 14.3, Math.sin(i * 1.047) * 1.15]));
  L.push(p(cone(1.6, 1.4, 14), '#a93425', [0, 15.95, 0], [0, 0, 0], [1, 1, 1], { top: '#e7684a' }), p(sph(.2, 8, 6), '#f0c04a', [0, 16.75, 0]));
  mesh(L, MF, g);
  const sc = []; for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .4; sc.push(p(cyl(.09, .1, 9, 6), '#9a7043', [Math.cos(a) * 2.8, 4.8, Math.sin(a) * 2.8])); for (const y of [3, 6, 9]) sc.push(p(box(4, .1, .5, .03), '#b88a55', [Math.cos(a + .785) * 2.35, y, Math.sin(a + .785) * 2.35], [0, -a - .785 + PI / 2, 0])); }
  const scaf = mesh(sc, M, g); scaf.name = 'scaf';
  const gear = mesh([p(tor(.55, .12), '#c79a45', [0, 0, 0], [PI / 2, 0, 0]), ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => p(box(.2, .16, .2, .02), '#e2b85a', [Math.cos(i * .785) * .72, 0, Math.sin(i * .785) * .72]))], M, g, [0, 13.55, 0]); gear.name = 'gear';
  const lm = new THREE.MeshBasicMaterial({ color: '#3a3a4a' }), lamp = new THREE.Mesh(oct(.7), lm); lamp.position.y = 14.5; lamp.name = 'lamp'; g.add(lamp);
  const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 } }, vertexShader: 'varying float t;varying vec3 n,v;void main(){t=uv.y;vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*q;}', fragmentShader: 'varying float t;varying vec3 n,v;uniform float uA;void main(){float e=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(vec3(1.,.86,.5)*pow(t,2.2)*e*e*uA,1.);}' });
  const beam = new THREE.Group(); beam.position.y = 14.5; beam.name = 'beam'; for (const s of [0, PI]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.4, 7, 55, 20, 1, true).translate(0, -27.5, 0).rotateX(-PI / 2 + .06), bm); c.rotation.y = s; beam.add(c); } g.add(beam);
  g.userData = { scaf, gear, lamp, beam, bm }; return g;
}
export function makeWreck() {
  const g = new THREE.Group(), L = [p(box(.35, .35, 8, .1), '#4d3120', [0, 0, 0])];
  for (let i = 0; i < 6; i++) { const z = -3 + i * 1.15, s = 1 - Math.abs(i - 2) * .11; for (const k of [-1, 1]) L.push(p(tor(1.7 * s, .11, PI * .42), i % 2 ? '#6a4529' : '#7b5434', [0, 1.7 * s, z], [0, k > 0 ? 0 : PI, -PI / 2])); }
  for (let i = 0; i < 4; i++) L.push(p(box(.1, .42, 5.4 - i * .7, .03), ['#8a5f3a', '#744c2d', '#94683f', '#6d4729'][i], [-1.05 - i * .2, .55 + i * .45, -.4 - i * .25], [0, 0, .35 - i * .12]));
  L.push(p(cyl(.1, .16, 5, 7), '#8a5f3a', [.7, 1.8, 1], [.3, 0, -.9]), p(box(1.9, 1.5, .05, .02), '#e8dcc2', [2.2, 1.9, 1.6], [.4, .3, -.9], [1, 1, 1], { top: '#c9543c' }), p(cyl(.42, .42, .9, 12), '#8a5f3a', [2.4, .1, -1.6], [0, 0, PI / 2]), p(tor(.43, .04), '#3f3a40', [2.15, .1, -1.6], [0, PI / 2, 0]), p(tor(.43, .04), '#3f3a40', [2.65, .1, -1.6], [0, PI / 2, 0]), p(box(.8, .8, .8, .05), '#a5774a', [2.8, .1, .1], [0, .5, .1]));
  mesh(L, M, g); return g;
}
export function makeRuin(i) {
  const g = new THREE.Group(), r = rng(i + 40), L = [], col = [];
  for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2 + .5, x = Math.cos(a) * 3.3, z = Math.sin(a) * 3.3, h = 1 + r() * 2.4; if (k === 1) continue; col.push([x, z]); L.push(p(box(1, .35, 1, .08), '#77727a', [x, .15, z], [0, a, 0]), p(cyl(.33, .38, h, 9), '#8d8890', [x, h / 2 + .3, z], [r() * .1, 0, r() * .1], [1, 1, 1], { top: '#cfc8bb', jit: .1 })); if (h > 2.2) L.push(p(box(.95, .3, .95, .06), '#b9b2a8', [x, h + .4, z], [.05, a, .06])); }
  for (let k = 0; k < 12; k++) { const a = r() * 6.3, d = r() * 2.7; L.push(p(box(.9, .14, .7, .05), k % 2 ? '#8c8789' : '#a39d99', [Math.cos(a) * d, .03, Math.sin(a) * d], [0, r() * 3, 0])); }
  L.push(p(cyl(.32, .34, 1.9, 9), '#9b959a', [2, .3, -1.4], [PI / 2, .3, .8], [1, 1, 1], { jit: .1 }));
  L.push(p(box(1.2, .6, .8, .06), '#6e4526', [0, .42, 0], [0, 0, 0], [1, 1, 1], { top: '#9a6537' }), p(box(.14, .66, .84, .03), '#d9a441', [-.38, .42, 0]), p(box(.14, .66, .84, .03), '#d9a441', [.38, .42, 0]));
  mesh(L, M, g); const lid = new THREE.Group(); lid.position.set(0, .72, -.4); g.add(lid);
  mesh([p(cyl(.4, .4, 1.2, 12), '#83532d', [0, 0, .4], [0, 0, PI / 2], [.75, 1, 1], { top: '#b87a43' }), p(cyl(.42, .42, .14, 12), '#d9a441', [-.38, 0, .4], [0, 0, PI / 2], [.75, 1, 1]), p(cyl(.42, .42, .14, 12), '#d9a441', [.38, 0, .4], [0, 0, PI / 2], [.75, 1, 1]), p(box(.2, .26, .08, .03), '#ffd870', [0, -.05, .82])], M, lid);
  g.userData = { lid, col }; return g;
}

// ---------- Инструменты
const handle = (l = 1, c = '#8a5c34') => p(cyl(.035, .045, l, 7), c, [0, l * .3, 0]);
export const TOOLS = {
  axe: [null, () => [handle(), p(box(.42, .28, .1, .04), '#7b7881', [.16, .72, 0], [0, 0, .1], [1, 1, 1], { top: '#c4c0bd' }), p(tor(.07, .03), '#e6d9a8', [0, .7, 0], [PI / 2, 0, 0])], () => [handle(1.05, '#6b4226'), p(box(.3, .24, .1, .03), '#6d7a8c', [.12, .76, 0]), p(cyl(.27, .27, .07, 14), '#c9d6e4', [.24, .76, 0], [PI / 2, 0, 0], [1, 1, 1.2])]],
  pick: [null, () => [handle(), p(cone(.09, .5, 5), '#8b8791', [.27, .72, 0], [0, 0, -PI / 2 - .25]), p(cone(.09, .5, 5), '#8b8791', [-.27, .72, 0], [0, 0, PI / 2 + .25])], () => [handle(1.05, '#6b4226'), p(cone(.08, .6, 6), '#b9c8d8', [.32, .76, 0], [0, 0, -PI / 2 - .25]), p(cone(.08, .6, 6), '#b9c8d8', [-.32, .76, 0], [0, 0, PI / 2 + .25]), p(box(.18, .18, .15, .04), '#6d7a8c', [0, .8, 0])]],
  sword: [null, () => [handle(.5), p(box(.3, .08, .1, .03), '#6b4226', [0, .4, 0]), p(cone(.13, 1, 4), '#77747d', [0, .92, 0], [0, .785, 0], [1, 1, .4], { top: '#d0ccc6', flat: true })], () => [handle(.45, '#4d2f1f'), p(box(.42, .08, .12, .03), '#d9a441', [0, .37, 0]), p(box(.14, .95, .045, .02), '#9fb1c4', [0, .86, 0], [0, 0, 0], [1, 1, 1], { top: '#eef5fc' }), p(cone(.085, .2, 4), '#eef5fc', [0, 1.42, 0], [0, .785, 0], [1, 1, .4])], () => [handle(.45, '#3a2b52'), p(box(.46, .1, .13, .03), '#ffd870', [0, .37, 0]), p(cone(.15, 1.25, 4), '#8c5cff', [0, 1.02, 0], [0, .785, 0], [1, 1, .45], { top: '#f6ecff', flat: true }), p(oct(.09), '#fff2c0', [0, .37, .08])]],
};
export const M_GLOW = mat({ emissive: '#8a5cff', emissiveIntensity: .6 });
export const toolMesh = (k, l) => { const f = TOOLS[k][l]; return f ? mesh(f(), k === 'sword' && l === 3 ? M_GLOW : M) : null; };

// ---------- Герой
export function makePlayer() {
  const g = new THREE.Group(), m = mat({ rim: 1.5 }), b = new THREE.Group(); b.position.y = .78; g.add(b);
  const torso = mesh([p(cap(.27, .3), '#2d6f8f', [0, .28, 0], [0, 0, 0], [1.05, 1, .85], { top: '#46a3bd' }), p(box(.6, .1, .5, .04), '#5e3b22', [0, .04, 0]), p(box(.14, .13, .06, .02), '#e0ae4a', [0, .04, .25]),
    p(box(.46, .52, .26, .1), '#7e5230', [0, .34, -.34], [0, 0, 0], [1, 1, 1], { top: '#ab7644' }), p(box(.4, .2, .08, .04), '#94643a', [0, .22, -.49]), p(cyl(.11, .11, .6, 9), '#c9b48a', [0, .68, -.34], [0, 0, PI / 2]),
    p(tor(.21, .1), '#e34b35', [0, .6, 0], [PI / 2, 0, 0], [1.1, 1, 1], { top: '#ff7550' })], m, b);
  const scarf = mesh([p(box(.2, .55, .07, .03), '#c93a28', [0, -.25, 0], [0, 0, 0], [1, 1, 1], { top: '#ff7550' })], m, b, [-.16, .6, -.48]);
  const armor = [null, mesh([p(box(.62, .42, .5, .14), '#7a4a28', [0, .3, .03], [0, 0, 0], [1, 1, 1], { top: '#a86c3d' }), p(sph(.17, 9, 7), '#8e5a32', [.36, .5, 0]), p(sph(.17, 9, 7), '#8e5a32', [-.36, .5, 0])], m, b), mesh([p(box(.64, .46, .52, .14), '#74869a', [0, .3, .03], [0, 0, 0], [1, 1, 1], { top: '#dbe7f2' }), p(sph(.2, 9, 7), '#9db0c4', [.37, .52, 0], [0, 0, 0], [1, 1, 1], { top: '#eef5fc' }), p(sph(.2, 9, 7), '#9db0c4', [-.37, .52, 0], [0, 0, 0], [1, 1, 1], { top: '#eef5fc' }), p(oct(.09), '#ffd870', [0, .38, .3])], m, b)];
  const head = new THREE.Group(); head.position.set(0, .72, 0); b.add(head);
  mesh([p(sph(.31, 18, 14), '#eeb184', [0, .24, 0], [0, 0, 0], [1, .98, .95], { top: '#ffd0a4' }), p(sph(.07, 8, 6), '#eeb184', [.31, .22, 0]), p(sph(.07, 8, 6), '#eeb184', [-.31, .22, 0]), p(sph(.045, 8, 6), '#e79a70', [0, .2, .3]),
    p(sph(.055, 9, 7), '#241d2b', [.12, .27, .265], [0, 0, 0], [.8, 1.25, .5]), p(sph(.055, 9, 7), '#241d2b', [-.12, .27, .265], [0, 0, 0], [.8, 1.25, .5]), p(sph(.018, 6, 5), '#ffffff', [.135, .3, .293]), p(sph(.018, 6, 5), '#ffffff', [-.105, .3, .293]), p(box(.12, .03, .04, .01), '#6b3a1e', [.12, .39, .27], [0, 0, -.12]), p(box(.12, .03, .04, .01), '#6b3a1e', [-.12, .39, .27], [0, 0, .12]),
    p(ico(.33, 2), '#7a3d1c', [0, .34, -.05], [0, 0, 0], [1.02, .82, 1], { top: '#c4692f', jit: .25 }), ...[0, 1, 2, 3, 4].map(i => p(cone(.11, .32, 6), '#a85526', [-.2 + i * .1, .5 + Math.sin(i * 1.3) * .03, .16 - Math.abs(i - 2) * .03], [1.15, 0, (i - 2) * -.28], [1, 1, 1], { top: '#d97a38' })), p(cone(.1, .3, 6), '#a85526', [0, .66, -.1], [-.4, 0, 0], [1, 1, 1], { top: '#d97a38' })], m, head);
  const limb = (x, y, l) => { const o = new THREE.Group(); o.position.set(x, y, 0); mesh(l, m, o); b.add(o); return o; };
  const arm = s => limb(s * .36, .5, [p(cap(.085, .24), '#3b8fae', [s * .02, -.15, 0]), p(cap(.075, .14), '#eeb184', [s * .02, -.38, 0]), p(sph(.1, 9, 7), '#8a5a34', [s * .02, -.5, 0])]);
  const leg = s => limb(s * .15, 0, [p(cap(.115, .28), '#4a4157', [0, -.25, 0], [0, 0, 0], [1, 1, 1], { top: '#6a5f78' }), p(box(.21, .24, .32, .07), '#5e3b22', [0, -.62, .04], [0, 0, 0], [1, 1, 1], { top: '#8a5a34' })]);
  const aL = arm(1), aR = arm(-1), lL = leg(1), lR = leg(-1), hand = new THREE.Group(); hand.position.set(-.02, -.5, 0); hand.rotation.x = PI / 2; aR.add(hand);
  armor[1].visible = armor[2].visible = false;
  return { g, b, torso, scarf, head, aL, aR, lL, lR, hand, armor, m };
}

// ---------- Враги и звери
const eye = (x, y, z, c = '#1c1524', s = .09) => p(sph(s, 9, 7), c, [x, y, z], [0, 0, 0], [.85, 1.2, .6]);
export const MOB_MODEL = {
  slime() { const g = new THREE.Group(), m = mat({ rim: 2.6 }), b = new THREE.Group(); g.add(b); mesh([p(sph(.62, 18, 12), '#1f9a78', [0, .45, 0], [0, 0, 0], [1, .8, 1], { top: '#8df5b8', jit: .1 }), eye(.2, .55, .5), eye(-.2, .55, .5), p(sph(.03, 6, 5), '#fff', [.23, .61, .56]), p(sph(.03, 6, 5), '#fff', [-.17, .61, .56]), p(box(.16, .05, .05, .02), '#14463c', [0, .36, .58]), p(sph(.1, 8, 6), '#d5ffe6', [-.28, .82, .12]), p(cone(.09, .35, 6), '#3cc492', [0, 1.02, 0], [.3, 0, .2], [1, 1, 1], { top: '#ecffd0' })], m, b); return { g, b, m }; },
  boar() { const g = new THREE.Group(), m = mat({ rim: 1.4 }), b = new THREE.Group(); g.add(b); mesh([p(ico(.6, 2), '#5c3a26', [0, .72, -.05], [0, 0, 0], [.82, .8, 1.2], { top: '#96643e', jit: .15 }), ...[0, 1, 2, 3, 4].map(i => p(cone(.1, .3, 5), '#2f1f18', [0, 1.2 - Math.abs(i - 1.5) * .05, .4 - i * .24], [-.6, 0, 0])), p(cyl(.03, .05, .3, 5), '#5c3a26', [0, .85, -.8], [-.9, 0, 0])], m, b);
    const h = new THREE.Group(); h.position.set(0, .78, .6); b.add(h); mesh([p(ico(.37, 2), '#6d4730', [0, 0, .08], [0, 0, 0], [.95, .95, 1.1], { top: '#a87148' }), p(cyl(.16, .2, .3, 9), '#c98a6c', [0, -.08, .5], [PI / 2, 0, 0]), p(cone(.05, .28, 6), '#fff3d8', [.19, -.05, .5], [-.4, 0, -.4]), p(cone(.05, .28, 6), '#fff3d8', [-.19, -.05, .5], [-.4, 0, .4]), eye(.2, .13, .36, '#1c1524', .06), eye(-.2, .13, .36, '#1c1524', .06), p(cone(.12, .25, 5), '#5c3a26', [.24, .33, -.02], [0, 0, -.5]), p(cone(.12, .25, 5), '#5c3a26', [-.24, .33, -.02], [0, 0, .5])], m, h);
    return { g, b, m, h, legs: legs(b, m, .27, .42, '#3b261b', .45, .1) }; },
  shade() { const g = new THREE.Group(), m = mat({ rim: 4 }), b = new THREE.Group(); g.add(b); mesh([p(ico(.55, 2), '#1b1430', [0, .95, .1], [0, 0, 0], [.75, .85, 1.35], { top: '#4b3a80', jit: .3 }), ...[...Array(8)].map((_, i) => p(cone(.12, .55 - i * .03, 5), '#2a1f4c', [(i % 2 ? 1 : -1) * .12, 1.38 - Math.abs(i - 2.5) * .05, .55 - i * .2], [-1, 0, (i % 2 ? -1 : 1) * .25], [1, 1, 1], { top: '#8a5cff' })), p(cone(.13, 1, 6), '#1b1430', [0, 1.05, -1], [-1.9, 0, 0], [1, 1, 1], { top: '#8a5cff' })], m, b);
    const h = new THREE.Group(); h.position.set(0, 1.18, .8); b.add(h); mesh([p(ico(.34, 2), '#241a42', [0, 0, .05], [0, 0, 0], [.9, .85, 1.1], { top: '#4b3a80' }), p(box(.3, .15, .42, .05), '#241a42', [0, -.04, .42]), ...[-1, 1].flatMap(s => [p(cone(.1, .48, 5), '#241a42', [s * .2, .36, -.08], [-.4, 0, s * -.25], [1, 1, 1], { top: '#8a5cff' }), p(cone(.03, .13, 4), '#f6f0ff', [s * .11, -.15, .55], [PI, 0, 0])])], m, h);
    const em = new THREE.MeshBasicMaterial({ color: '#ff5a7a' }); for (const s of [-1, 1]) { const e = new THREE.Mesh(sph(.07, 8, 6), em); e.position.set(s * .17, .1, .32); e.scale.set(1.2, .7, .6); h.add(e); }
    return { g, b, m, h, legs: legs(b, m, .26, .5, '#1b1430', .8, .09) }; },
  wisp() { const g = new THREE.Group(), m = mat({ rim: 2, emissive: '#5a35c4', emissiveIntensity: .5 }), b = new THREE.Group(); b.position.y = 1.3; g.add(b); mesh([p(oct(.42), '#6a3fe0', [0, 0, 0], [0, 0, 0], [1, 1.4, 1], { top: '#ecdcff', flat: true })], m, b); const h = new THREE.Group(); b.add(h); mesh([0, 1, 2, 3].map(i => p(oct(.16), '#8a5cff', [Math.cos(i * 1.57) * .85, Math.sin(i * 2) * .15, Math.sin(i * 1.57) * .85], [0, i, .3], [.7, 1.8, .7], { top: '#fff', flat: true })), m, h); const e = new THREE.Mesh(sph(.13, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff6c8' })); e.position.z = .3; b.add(e); return { g, b, m, spin: h }; },
  golem() { const g = new THREE.Group(), m = mat({ rim: 1.6 }), b = new THREE.Group(); b.position.y = 2; g.add(b); const st = (r, x, y, z, s, i) => p(ico(r, 2), '#4c4a58', [x, y, z], [0, i, 0], s, { top: '#a9a4a6', jit: .5, flat: true, seed: i });
    mesh([st(1.35, 0, 1.2, 0, [1.25, 1, .95], 1), st(.8, 0, .1, 0, [1.1, .8, .9], 2), p(sph(.7, 9, 6), '#4d8a3a', [-.5, 2.35, -.2], [0, 0, .2], [1.5, .35, 1.2], { top: '#8fc94c' }), p(sph(.5, 9, 6), '#4d8a3a', [.9, 2.1, -.1], [0, 0, -.3], [1.3, .35, 1.1], { top: '#8fc94c' })], m, b);
    const h = new THREE.Group(); h.position.set(0, 2.35, .55); b.add(h); mesh([st(.62, 0, .1, 0, [1.1, .9, 1], 3), p(box(.95, .2, .3, .06), '#6b6772', [0, .38, .45])], m, h);
    const em = new THREE.MeshBasicMaterial({ color: '#ffb340' }); for (const [x, y, z, r, q] of [[.24, .16, .58, .11, h], [-.24, .16, .58, .11, h], [0, 1.35, 1.2, .34, b]]) { const e = new THREE.Mesh(oct(r), em); e.position.set(x, y, z); q.add(e); }
    const lm = (x, y, l) => { const o = new THREE.Group(); o.position.set(x, y, 0); b.add(o); mesh(l, m, o); return o; };
    const arm = s => lm(s * 1.75, 1.8, [st(.55, 0, -.1, 0, [1, 1, 1], 4), st(.42, s * .15, -.95, .1, [.9, 1.3, .9], 5), st(.68, s * .2, -2, .2, [1, 1, 1], 6)]), leg = s => lm(s * .65, -.3, [st(.45, 0, -.45, 0, [1, 1.3, 1], 7), st(.6, 0, -1.35, .15, [1, .6, 1.25], 8)]);
    return { g, b, m, h, em, aL: arm(1), aR: arm(-1), lL: leg(1), lR: leg(-1) }; },
};
function legs(b, m, x, z, c, l, r) { return [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sz]) => { const o = new THREE.Group(); o.position.set(sx * x, l, sz * z); mesh([p(cap(r, l * .7), c, [0, -l * .42, 0]), p(box(r * 2.3, .1, r * 3, .03), c, [0, -l + .05, .04])], m, o); b.add(o); return o; }); }

// ---------- Постройки
export const BUILD_MODEL = {
  fire: () => [...[0, 1, 2, 3, 4, 5, 6, 7].map(i => p(ico(.2, 1), '#6b6670', [Math.cos(i * .785) * .55, .08, Math.sin(i * .785) * .55], [i, 0, 0], [1, .8, 1], { top: '#a9a3a3', flat: true, jit: .4 })), ...[0, 1, 2, 3].map(i => p(cyl(.07, .09, .85, 6), '#53331f', [Math.cos(i * 1.57) * .16, .3, Math.sin(i * 1.57) * .16], [Math.sin(i * 1.57) * -.6, 0, Math.cos(i * 1.57) * .6], [1, 1, 1], { top: '#8a5a34' }))],
  bench: () => [p(box(1.8, .14, .9, .04), '#8a5c34', [0, .85, 0], [0, 0, 0], [1, 1, 1], { top: '#c28a52' }), ...[[-.75, -.32], [.75, -.32], [-.75, .32], [.75, .32]].map(([x, z]) => p(box(.15, .85, .15, .03), '#6b4226', [x, .42, z])), p(box(1.5, .08, .6, .02), '#7a4f2d', [0, .28, 0]), p(box(.3, .22, .3, .04), '#6d7a8c', [.55, 1.03, 0], [0, .2, 0], [1, 1, 1], { top: '#b9c8d8' }), p(cyl(.03, .03, .5, 6), '#53331f', [-.3, .96, .1], [PI / 2, 0, .7]), p(box(.22, .13, .13, .03), '#8b8791', [-.46, .98, -.08], [0, .7, 0]), p(box(.5, .02, .36, .01), '#efe2bf', [-.1, .935, -.2], [0, .2, 0])],
  furnace: () => [p(cyl(.72, .95, 1.5, 9), '#5f5a62', [0, .75, 0], [0, 0, 0], [1, 1, 1], { top: '#a59e98', jit: .15, flat: true }), p(cyl(.35, .5, .9, 8), '#5f5a62', [0, 1.8, 0], [0, 0, 0], [1, 1, 1], { top: '#8b8584', jit: .1, flat: true }), p(tor(.36, .12, PI), '#c1b8ae', [0, .55, .82]), p(box(.6, .6, .3, .1), '#ff7a26', [0, .45, .74], [0, 0, 0], [1, 1, 1], { top: '#ffd05a' })],
  bed: () => [p(box(1.7, .16, 2.2, .06), '#7a5230', [0, .1, 0]), p(box(1.3, .2, 1.9, .08), '#c98f55', [0, .25, 0], [0, 0, 0], [1, 1, 1], { top: '#ecc58b' }), p(box(.9, .18, .4, .08), '#f3e8d0', [0, .4, -.7]), ...[-1, 1].flatMap(s => [p(box(.1, 2.2, 2.4, .03), '#5f8f3c', [s * .55, .98, 0], [0, 0, s * .52], [1, 1, 1], { top: '#a9d15a' }), p(cyl(.05, .06, 2.5, 6), '#6b4226', [s * .55, 1, 1.18], [0, 0, s * .52])]), p(cyl(.06, .06, 2.7, 6), '#8a5a34', [0, 1.95, 0], [PI / 2, 0, 0])],
  wall: () => [...[0, 1, 2, 3, 4].map(i => { const h = 1.75 + (i % 2) * .16, x = -.8 + i * .4; return p(cyl(.19, .21, h, 8), i % 2 ? '#7a4f2d' : '#8a5c34', [x, h / 2, 0], [0, 0, 0], [1, 1, 1], { top: '#bd8450' }); }), ...[0, 1, 2, 3, 4].map(i => p(cone(.19, .35, 8), '#bd8450', [-.8 + i * .4, 1.9 + (i % 2) * .16, 0], [0, 0, 0], [1, 1, 1], { top: '#ecc08a' })), p(box(2, .12, .1, .03), '#5e3b22', [0, .6, .2]), p(box(2, .12, .1, .03), '#5e3b22', [0, 1.35, .2])],
  gate: () => [p(box(.24, 2.4, .3, .05), '#6b4226', [-.9, 1.2, 0], [0, 0, 0], [1, 1, 1], { top: '#a8713f' }), p(box(.24, 2.4, .3, .05), '#6b4226', [.9, 1.2, 0], [0, 0, 0], [1, 1, 1], { top: '#a8713f' }), p(box(2.2, .22, .36, .06), '#8a5c34', [0, 2.4, 0])],
  swall: () => { const L = [], r = rng(9); for (let y = 0; y < 4; y++) for (let i = 0; i < 3; i++) L.push(p(box(.7, .5, .6, .1), ['#807a80', '#948d8f', '#a59e9a'][r() * 3 | 0], [-.68 + i * .68 + (y % 2 ? .12 : -.06), .24 + y * .48, 0], [0, (r() - .5) * .08, 0], [1, 1, 1], { top: '#bdb6ae' })); return L; },
  spikes: () => [...[...Array(9)].map((_, i) => p(cone(.09, .75, 6), '#8a5c34', [-.55 + (i % 3) * .55, .34, -.55 + (i / 3 | 0) * .55], [(i % 2 - .5) * .4, 0, (i % 3 - 1) * .2], [1, 1, 1], { top: '#ffe2b0' })), p(box(1.4, .1, .12, .03), '#5e3b22', [0, .06, .28]), p(box(1.4, .1, .12, .03), '#5e3b22', [0, .06, -.28])],
  torch: () => [p(cyl(.05, .08, 1.7, 7), '#6b4226', [0, .85, 0], [0, 0, 0], [1, 1, 1], { top: '#a8713f' }), p(cyl(.14, .09, .28, 8), '#3f3a40', [0, 1.72, 0]), p(sph(.12, 8, 6), '#ffb040', [0, 1.88, 0])],
};
export function makeBuild(k, material) {
  const g = new THREE.Group(), m = material || mat({ fade: true }); mesh(BUILD_MODEL[k](), m, g);
  if (k === 'gate') { const d = new THREE.Group(); d.position.x = -.78; g.add(d); mesh([0, 1, 2, 3].map(i => p(box(.36, 1.9, .12, .03), i % 2 ? '#8a5c34' : '#9c6b3e', [.2 + i * .385, 1.02, 0], [0, 0, 0], [1, 1, 1], { top: '#c28a52' })).concat(p(box(1.5, .12, .18, .03), '#3f3a40', [.78, .6, 0]), p(box(1.5, .12, .18, .03), '#3f3a40', [.78, 1.5, 0])), m, d); g.userData.door = d; }
  g.userData.m = m; return g;
}

// ---------- Предметы: лут на земле и иконки
export const ITEM_MODEL = {
  wood: () => [[-.16, .12], [.16, .12], [0, .38]].flatMap(([x, y]) => [p(cyl(.15, .15, .9, 9), '#7a4f2d', [x, y, 0], [PI / 2, 0, 0]), p(cyl(.115, .115, .92, 9), '#f0c98f', [x, y, 0], [PI / 2, 0, 0])]),
  stone: () => [p(ico(.36, 1), '#706b74', [0, .25, 0], [0, 0, 0], [1.1, .85, 1], { top: '#cfc8bb', jit: .6, flat: true }), p(ico(.2, 1), '#706b74', [.34, .13, .2], [0, 1, 0], [1, 1, 1], { top: '#b7b0a6', jit: .5, flat: true })],
  fiber: () => [...[...Array(9)].map((_, i) => p(cone(.055, .95, 5), '#93a03c', [(i - 4) * .05, .42, Math.sin(i * 2) * .06], [0, 0, (4 - i) * .1], [1, 1, 1], { top: '#f2eb9a' })), p(tor(.17, .05), '#c0683c', [0, .3, 0], [PI / 2, 0, 0])],
  berry: () => [...[[0, 0, 0], [.22, .02, .06], [-.2, .03, .08], [.04, .2, .05], [.1, .02, .24], [-.1, .02, -.18]].map(([x, y, z]) => p(sph(.15, 11, 8), '#b3163c', [x, y + .15, z], [0, 0, 0], [1, 1, 1], { top: '#ff7385' })), p(sph(.13, 8, 5), '#4f9a3c', [.06, .42, .04], [0, 0, .4], [1.7, .25, .8], { top: '#9adb58' })],
  meat: () => [p(sph(.32, 14, 10), '#b83a44', [.05, .3, 0], [0, 0, .5], [1.2, .85, .7], { top: '#ff8585' }), p(cyl(.05, .05, .5, 7), '#fff3dd', [-.34, .12, 0], [0, 0, -1.05]), p(sph(.085, 8, 6), '#fff3dd', [-.55, .06, .04]), p(sph(.085, 8, 6), '#fff3dd', [-.53, -.04, -.04]), p(sph(.13, 9, 6), '#ffd9cf', [.16, .36, .19], [0, 0, .5], [1.4, .7, .4])],
  cooked: () => [p(sph(.32, 14, 10), '#7a3a18', [.05, .3, 0], [0, 0, .5], [1.2, .85, .7], { top: '#dc8a3c' }), p(cyl(.05, .05, .5, 7), '#fff3dd', [-.34, .12, 0], [0, 0, -1.05]), p(sph(.085, 8, 6), '#fff3dd', [-.55, .06, .04]), p(sph(.085, 8, 6), '#fff3dd', [-.53, -.04, -.04]), ...[0, 1, 2].map(i => p(box(.3, .035, .04, .01), '#4a2110', [.02 + i * .1, .28 + i * .06, .23], [0, 0, -.9]))],
  hide: () => [p(box(.8, .1, .66, .05), '#8f5e38', [0, .1, 0], [.1, 0, 0], [1, 1, 1], { top: '#c48a56' }), p(box(.66, .1, .54, .05), '#a87044', [.03, .22, 0], [.1, .15, 0], [1, 1, 1], { top: '#dba56c' }), p(tor(.3, .035), '#efe2bf', [0, .17, 0], [0, PI / 2, 0], [1.1, .7, 1])],
  ore: () => [p(ico(.38, 1), '#4d474f', [0, .28, 0], [0, 0, 0], [1.1, .9, 1], { top: '#8c8380', jit: .6, flat: true }), ...[0, 1, 2, 3, 4].map(i => p(oct(.13), '#b04e20', [Math.cos(i * 1.4) * .3, .25 + (i % 3) * .13, Math.sin(i * 1.4) * .26 + .06], [i, i, 0], [1, 1, 1], { top: '#ffa55e', flat: true }))],
  ingot: () => [[-.2, .1, 0], [.2, .1, 0], [0, .31, 0]].map(([x, y, z]) => p(cyl(.13, .19, .2, 4), '#7c8ea3', [x, y, z], [0, PI / 4, 0], [1, 1, 1], { top: '#f0f7ff', flat: true })).map(g => g.scale(1, 1, 2)),
  crystal: () => [p(cyl(.15, .2, .6, 6), '#5a35c4', [0, .38, 0], [0, 0, .1], [1, 1, 1], { top: '#b48cff', flat: true }), p(cone(.15, .28, 6), '#b48cff', [-.045, .81, 0], [0, 0, .1], [1, 1, 1], { top: '#fff', flat: true }), p(cone(.12, .5, 6), '#6a45d4', [.24, .26, .08], [0, 0, -.45], [1, 1, 1], { top: '#e3d0ff', flat: true }), p(cone(.1, .42, 6), '#6a45d4', [-.24, .22, .1], [0, 0, .5], [1, 1, 1], { top: '#e3d0ff', flat: true })],
  essence: () => [p(ico(.3, 2), '#24153f', [0, .32, 0], [0, 0, 0], [1, 1.05, 1], { top: '#a56bff', jit: .3 }), p(cone(.14, .42, 7), '#8a5cff', [.03, .7, 0], [0, 0, -.2], [1, 1, 1], { top: '#ff9ad5' }), p(sph(.09, 8, 6), '#ffd0ef', [-.09, .38, .26])],
  bandage: () => [p(cyl(.28, .28, .42, 16), '#e6dcc8', [0, .28, 0], [PI / 2, 0, 0], [1, 1, 1], { top: '#ffffff' }), p(cyl(.1, .1, .43, 10), '#b9ab90', [0, .28, 0], [PI / 2, 0, 0]), p(box(.34, .05, .4, .02), '#fff8e8', [.3, .03, 0]), p(box(.07, .2, .03, .01), '#e03c3c', [0, .4, .22]), p(box(.2, .07, .03, .01), '#e03c3c', [0, .4, .22])],
};
export const itemMesh = k => mesh(ITEM_MODEL[k](), k === 'crystal' || k === 'essence' ? M_GLOW : M);

// Иконки интерфейса снимаются с настоящих моделей игры
export async function renderIcons(list, out) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(112, 112, false); r.toneMapping = THREE.NeutralToneMapping;
  const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 50), m = new THREE.MeshLambertMaterial({ vertexColors: true }); sc.add(new THREE.HemisphereLight('#eaf2ff', '#8a7a68', 2)); const d = new THREE.DirectionalLight('#fff0d0', 2.6); d.position.set(-2, 4, 3); sc.add(d);
  let i = 0; for (const [k, make] of list) {
    const o = make(m), bb = new THREE.Box3().setFromObject(o), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3()).length() * .5; sc.add(o);
    cam.position.set(c.x + 4, c.y + 3.4, c.z + 7); cam.lookAt(c); cam.left = cam.bottom = -s * .94; cam.right = cam.top = s * .94; cam.updateProjectionMatrix(); r.render(sc, cam); out[k] = r.domElement.toDataURL(); sc.remove(o); o.traverse(x => x.geometry?.dispose()); if (++i % 8 === 0) await new Promise(q => setTimeout(q));
  }
  r.dispose(); r.forceContextLoss();
}
export const iconList = () => [
  ...Object.keys(ITEM_MODEL).map(k => [k, m => mesh(ITEM_MODEL[k](), m)]),
  ...['axe', 'pick', 'sword'].flatMap(k => TOOLS[k].map((f, l) => f && [k + l, m => { const o = mesh(f(), m); o.rotation.z = -.6; o.rotation.y = .3; return o; }]).filter(Boolean)),
  ...[1, 2].map(l => ['armor' + l, m => mesh([p(box(.7, .75, .45, .16), l > 1 ? '#74869a' : '#7a4a28', [0, .4, 0], [0, 0, 0], [1, 1, 1], { top: l > 1 ? '#e4eef8' : '#b87a45' }), p(sph(.22, 10, 8), l > 1 ? '#9db0c4' : '#8e5a32', [.42, .66, 0]), p(sph(.22, 10, 8), l > 1 ? '#9db0c4' : '#8e5a32', [-.42, .66, 0]), p(box(.74, .1, .49, .03), '#e0ae4a', [0, .15, 0]), p(oct(.1), '#ffd870', [0, .5, .26])], m)]),
  ...Object.keys(BUILD_MODEL).map(k => ['b_' + k, m => makeBuild(k, m)]),
];
