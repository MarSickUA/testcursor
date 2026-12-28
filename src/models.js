// Свои модели из примитивов: маяк, постройки, предметы, слизь и огонёк. Готовые модели из паков грузит assets.js
import { THREE, geo, p, merge, mesh, mat, rng } from './core.js';
import { prop, hasProp } from './assets.js';
import { ITEMS, ITEM_LOOK, GEAR } from './data.js';
const { box, sph, ico, cyl, cone, oct, tor, cap } = geo, PI = Math.PI;

// ---------- Достопримечательности
const M = mat(), MF = mat({ fade: true }), M_GLOW = mat({ emissive: '#8a5cff', emissiveIntensity: .6 });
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

// ---------- Враги и звери
const eye = (x, y, z, c = '#1c1524', s = .09) => p(sph(s, 9, 7), c, [x, y, z], [0, 0, 0], [.85, 1.2, .6]);
export const MOB_MODEL = {
  slime() { const g = new THREE.Group(), m = mat({ rim: 2.6 }), b = new THREE.Group(); g.add(b); mesh([p(sph(.62, 18, 12), '#1f9a78', [0, .45, 0], [0, 0, 0], [1, .8, 1], { top: '#8df5b8', jit: .1 }), eye(.2, .55, .5), eye(-.2, .55, .5), p(sph(.03, 6, 5), '#fff', [.23, .61, .56]), p(sph(.03, 6, 5), '#fff', [-.17, .61, .56]), p(box(.16, .05, .05, .02), '#14463c', [0, .36, .58]), p(sph(.1, 8, 6), '#d5ffe6', [-.28, .82, .12]), p(cone(.09, .35, 6), '#3cc492', [0, 1.02, 0], [.3, 0, .2], [1, 1, 1], { top: '#ecffd0' })], m, b); return { g, b, m }; },
  wisp() { const g = new THREE.Group(), m = mat({ rim: 2, emissive: '#5a35c4', emissiveIntensity: .5 }), b = new THREE.Group(); b.position.y = 1.3; g.add(b); mesh([p(oct(.42), '#6a3fe0', [0, 0, 0], [0, 0, 0], [1, 1.4, 1], { top: '#ecdcff', flat: true })], m, b); const h = new THREE.Group(); b.add(h); mesh([0, 1, 2, 3].map(i => p(oct(.16), '#8a5cff', [Math.cos(i * 1.57) * .85, Math.sin(i * 2) * .15, Math.sin(i * 1.57) * .85], [0, i, .3], [.7, 1.8, .7], { top: '#fff', flat: true })), m, h); const e = new THREE.Mesh(sph(.13, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff6c8' })); e.position.z = .3; b.add(e); return { g, b, m, spin: h }; },
};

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
// Рыба боком: спина и брюхо своего цвета
export const fishParts = (c1, c2, gl) => [p(sph(.3, 16, 12), c1, [0, 0, 0], [0, 0, 0], [1.5, .8, .5], { top: c1, ...(gl ? { glow: .35 } : {}) }), p(sph(.28, 14, 10), c2, [.02, -.05, 0], [0, 0, 0], [1.42, .7, .5]), p(cone(.2, .32, 4), c1, [-.52, 0, 0], [0, 0, -1.57], [1, 1, .25], { top: c2 }), p(cone(.13, .26, 4), c1, [-.02, .27, 0], [0, 0, .35], [1.3, 1, .22], { top: c2 }), p(cone(.08, .2, 4), c2, [.1, -.08, .15], [.9, 0, -.6], [1, 1, .3]), p(cone(.08, .2, 4), c2, [.1, -.08, -.15], [-.9, 0, -.6], [1, 1, .3]), ...[1, -1].flatMap(s => [p(sph(.055, 8, 6), '#ffffff', [.3, .05, .1 * s]), p(sph(.03, 6, 5), '#10141c', [.33, .055, .138 * s])])];
export const ITEM_MODEL = {
  fish: () => fishParts('#3f7fa8', '#e4f2f6'),
  soup: () => [p(cyl(.42, .26, .3, 16), '#7a4a2a', [0, .16, 0], [0, 0, 0], [1, 1, 1], { top: '#c98a52' }), p(cyl(.37, .37, .04, 16), '#e08a2a', [0, .3, 0], [0, 0, 0], [1, 1, 1], { top: '#ffc45a' }), p(sph(.1, 8, 6), '#e4f2f6', [.12, .34, .06], [0, 0, 0], [1.5, .5, 1]), p(sph(.07, 7, 5), '#157f9c', [-.14, .34, .08], [0, 0, 0], [1, .6, 1], { top: '#a6f7ff' }), p(sph(.05, 6, 5), '#5fae3a', [-.02, .34, -.14]), p(sph(.05, 6, 5), '#5fae3a', [.16, .34, -.12])],
  fiber: () => [...[...Array(9)].map((_, i) => p(cone(.055, .95, 5), '#93a03c', [(i - 4) * .05, .42, Math.sin(i * 2) * .06], [0, 0, (4 - i) * .1], [1, 1, 1], { top: '#f2eb9a' })), p(tor(.17, .05), '#c0683c', [0, .3, 0], [PI / 2, 0, 0])],
  berry: () => [...[[0, 0, 0], [.22, .02, .06], [-.2, .03, .08], [.04, .2, .05], [.1, .02, .24], [-.1, .02, -.18]].map(([x, y, z]) => p(sph(.15, 11, 8), '#b3163c', [x, y + .15, z], [0, 0, 0], [1, 1, 1], { top: '#ff7385' })), p(sph(.13, 8, 5), '#4f9a3c', [.06, .42, .04], [0, 0, .4], [1.7, .25, .8], { top: '#9adb58' })],
  shroom: () => [p(cyl(.11, .16, .5, 9), '#a89cc0', [0, .25, 0], [0, 0, .08], [1, 1, 1], { top: '#f0e4ff' }), p(new THREE.SphereGeometry(.42, 16, 8, 0, 6.2832, 0, 1.7), '#157f9c', [-.02, .48, 0], [.1, 0, .12], [1, .75, 1], { top: '#a6f7ff', glow: .25 }), p(cyl(.07, .09, .3, 7), '#c8bcdc', [.32, .14, .08], [0, 0, -.2]), p(new THREE.SphereGeometry(.2, 12, 6, 0, 6.2832, 0, 1.7), '#157f9c', [.35, .28, .08], [0, 0, -.2], [1, .75, 1], { top: '#a6f7ff', glow: .25 }), ...[[-.12, .76, .2], [.16, .72, .22], [.02, .8, -.05]].map(([x, y, z]) => p(sph(.055, 7, 5), '#ffffff', [x, y, z], [0, 0, 0], [1, .7, 1], { glow: .5 }))],
  meat: () => [p(sph(.32, 14, 10), '#b83a44', [.05, .3, 0], [0, 0, .5], [1.2, .85, .7], { top: '#ff8585' }), p(cyl(.05, .05, .5, 7), '#fff3dd', [-.34, .12, 0], [0, 0, -1.05]), p(sph(.085, 8, 6), '#fff3dd', [-.55, .06, .04]), p(sph(.085, 8, 6), '#fff3dd', [-.53, -.04, -.04]), p(sph(.13, 9, 6), '#ffd9cf', [.16, .36, .19], [0, 0, .5], [1.4, .7, .4])],
  crystal: () => [p(cyl(.15, .2, .6, 6), '#5a35c4', [0, .38, 0], [0, 0, .1], [1, 1, 1], { top: '#b48cff', flat: true }), p(cone(.15, .28, 6), '#b48cff', [-.045, .81, 0], [0, 0, .1], [1, 1, 1], { top: '#fff', flat: true }), p(cone(.12, .5, 6), '#6a45d4', [.24, .26, .08], [0, 0, -.45], [1, 1, 1], { top: '#e3d0ff', flat: true }), p(cone(.1, .42, 6), '#6a45d4', [-.24, .22, .1], [0, 0, .5], [1, 1, 1], { top: '#e3d0ff', flat: true })],
  essence: () => [p(ico(.3, 2), '#24153f', [0, .32, 0], [0, 0, 0], [1, 1.05, 1], { top: '#a56bff', jit: .3 }), p(cone(.14, .42, 7), '#8a5cff', [.03, .7, 0], [0, 0, -.2], [1, 1, 1], { top: '#ff9ad5' }), p(sph(.09, 8, 6), '#ffd0ef', [-.09, .38, .26])],
  bandage: () => [p(cyl(.28, .28, .42, 16), '#e6dcc8', [0, .28, 0], [PI / 2, 0, 0], [1, 1, 1], { top: '#ffffff' }), p(cyl(.1, .1, .43, 10), '#b9ab90', [0, .28, 0], [PI / 2, 0, 0]), p(box(.34, .05, .4, .02), '#fff8e8', [.3, .03, 0]), p(box(.07, .2, .03, .01), '#e03c3c', [0, .4, .22]), p(box(.2, .07, .03, .01), '#e03c3c', [0, .4, .22])],
  fang: () => [p(cone(.13, .7, 7), '#e8dcc0', [0, .34, 0], [.2, 0, -.25], [1, 1, .8], { top: '#fffdf2' }), p(cyl(.15, .17, .16, 8), '#7a2f2a', [-.09, .06, 0], [0, 0, -.2], [1, 1, .9], { top: '#b8564a' }), p(cone(.09, .45, 7), '#e8dcc0', [.24, .22, .1], [0, 0, -.5], [1, 1, .8], { top: '#fffdf2' })],
  obsidian: () => [p(cone(.24, .8, 5), '#0e0b16', [0, .38, 0], [0, 0, .08], [1, 1, .8], { top: '#5b4a86', flat: true }), p(cone(.17, .55, 5), '#120e1c', [.24, .26, .06], [0, .6, -.35], [1, 1, .8], { top: '#7a62b0', flat: true }), p(cone(.15, .42, 5), '#120e1c', [-.22, .2, .1], [0, .3, .4], [1, 1, .8], { top: '#6a55a0', flat: true })],
  ember: () => [p(ico(.36, 1), '#2a1a1a', [0, .28, 0], [0, 0, 0], [1.1, .9, 1], { top: '#5a3630', jit: .6, flat: true }), ...[0, 1, 2, 3, 4, 5].map(i => p(oct(.13), '#ff4a0a', [Math.cos(i * 1.2) * .28, .24 + (i % 3) * .14, Math.sin(i * 1.2) * .26 + .05], [i, i, 0], [1, 1, 1], { top: '#ffc04a', flat: true, glow: .8 }))],
  soul: () => [p(oct(.3), '#1fa8b8', [0, .42, 0], [0, .4, 0], [.85, 1.35, .85], { top: '#c8fff4', flat: true, glow: .75 }), p(tor(.3, .045), '#d9a441', [0, .42, 0], [PI / 2, 0, 0]), p(tor(.3, .03), '#d9a441', [0, .42, 0], [0, .4, 0], [1, 1.3, 1])],
  scale: () => [[0, .3, 0, 1], [.2, .18, .1, .75], [-.2, .16, .08, .7]].map(([x, y, z, q], i) => p(ico(.3 * q, 1), '#0f5a3c', [x, y, z], [.5, i, i * .4 - .3], [1, 1.25, .28], { top: '#6fe08a', flat: true })),
};
// Модель предмета: из пака, если для него указан вид в ITEM_LOOK, иначе своя
const itemGeo = {}, propM = mat(); export const itemGeometry = k => itemGeo[k] ??= (() => { const L = ITEM_LOOK[k]; if (L && hasProp(L[0])) { const g = prop(L[0]).clone().scale(L[1], L[1], L[1]); g.computeBoundingBox(); const b = g.boundingBox; g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.computeBoundingSphere(); return g; } return merge((ITEM_MODEL[k] || ITEM_MODEL.berry)()); })();
export const itemMesh = k => { const o = new THREE.Mesh(itemGeometry(k), k === 'crystal' || k === 'essence' ? M_GLOW : propM); o.castShadow = true; return o; };

// Иконки интерфейса снимаются с настоящих моделей игры
export async function renderIcons(list, out) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(112, 112, false); r.toneMapping = THREE.NeutralToneMapping;
  const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 50), m = new THREE.MeshLambertMaterial({ vertexColors: true }); sc.add(new THREE.HemisphereLight('#eaf2ff', '#8a7a68', 2)); const d = new THREE.DirectionalLight('#fff0d0', 2.6); d.position.set(-2, 4, 3); sc.add(d);
  let i = 0; for (const [k, make] of list) {
    const o = make(m), bb = new THREE.Box3().setFromObject(o), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3()).length() * .5; sc.add(o);
    cam.position.set(c.x + 4, c.y + 3.4, c.z + 7); cam.lookAt(c); cam.left = cam.bottom = -s * .94; cam.right = cam.top = s * .94; cam.updateProjectionMatrix(); r.render(sc, cam); out[k] = r.domElement.toDataURL(); sc.remove(o); if (++i % 8 === 0) await new Promise(q => setTimeout(q));
  }
  r.dispose(); r.forceContextLoss();
}
const tilt = (g, m, rz = -.6, ry = .3) => { const o = new THREE.Mesh(g, m); o.rotation.set(0, ry, rz); return o; };
const ARMOR = [null, ['#7a4a28', '#b87a45', '#8e5a32'], ['#74869a', '#e4eef8', '#9db0c4'], ['#241c36', '#8a72c8', '#4a3a70']];
export const iconList = () => [
  ...Object.keys(ITEMS).map(k => [k, m => new THREE.Mesh(itemGeometry(k), m)]),
  ...['axe', 'pick', 'sword', 'bow', 'staff', 'shield'].flatMap(k => GEAR[k].map((q, l) => q.m && [k + l, m => k === 'bow' ? tilt(prop(q.m), m, .8, 0) : k === 'shield' ? tilt(prop(q.m), m, 0, .35) : tilt(prop(q.m), m)]).filter(Boolean)),
  ...[1, 2, 3].map(l => ['armor' + l, m => mesh([p(box(.7, .75, .45, .16), ARMOR[l][0], [0, .4, 0], [0, 0, 0], [1, 1, 1], { top: ARMOR[l][1] }), p(sph(.22, 10, 8), ARMOR[l][2], [.42, .66, 0]), p(sph(.22, 10, 8), ARMOR[l][2], [-.42, .66, 0]), p(box(.74, .1, .49, .03), '#e0ae4a', [0, .15, 0]), p(oct(.1), '#ffd870', [0, .5, .26])], m)]),
  ...Object.keys(BUILD_MODEL).map(k => ['b_' + k, m => makeBuild(k, m)]),
];
