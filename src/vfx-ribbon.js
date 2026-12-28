// Ленты: хвосты снарядов, молнии, лучи. Все сразу одной сеткой, которая собирается заново каждый кадр; к камере поворачивает видеокарта
//   strip(точки [x,y,z,...], n, ширина, цвет, вид, прозрачность)   вид: 0 мягкий хвост, 1 молния, 2 рваное пламя, 3 тонкий росчерк, 4 луч света
//   new Trail(n)  хвост: push(x,y,z) каждый кадр, draw(...) каждый кадр, fade() когда хозяин исчез
//   bolt(a, b, цвет, время, w)  молния с ветвями; сама меняет форму, пока горит
import { THREE, G, U, rand } from './core.js';
import { noiseTex } from './terrain.js';
import { BLEND, lin, WARM } from './vfx-sprites.js';

const P = 900, F = 16, A = new Float32Array(P * 2 * F); let mesh, buf, n = 0; // P: точек на все ленты
const VS = `attribute vec4 r0,r1,r2,r3;varying vec3 vT;varying vec4 vC;varying float vK;uniform vec2 uFogR;
void main(){ vec4 mv=viewMatrix*vec4(r0.xyz,1.); vec3 t=mat3(viewMatrix)*r1.xyz; vec2 d=vec2(-t.y,t.x); float l=length(d); d=l>1e-4?d/l:vec2(1.,0.); mv.xy+=d*r0.w; vec4 c=projectionMatrix*mv,q=projectionMatrix*vec4(mv.xy,min(mv.z+.25,-.35),1.); c.z=q.z/q.w*c.w; gl_Position=c;
  vT=vec3(r1.w,r3.x,r3.y); vC=r2; vC.a*=smoothstep(.4,1.4,-mv.z)*(1.-smoothstep(uFogR.x,uFogR.y,-mv.z)); vK=r3.z; }`;
const FS = `uniform sampler2D uN;uniform float uTime;varying vec3 vT;varying vec4 vC;varying float vK;
void main(){ float y=abs(vT.x),u=vT.y,a,h,add=.75; // u: 0 голова, 1 конец хвоста
  if(vK<.5){a=(1.-y);a=a*a*(3.-2.*a)*(1.-u)*(1.-u*.4);h=clamp((1.-y*2.2)*(1.-u*1.5),0.,1.);}
  else if(vK<1.5){h=smoothstep(.2,.07,y);a=max(h,exp(-y*5.2)*.62*(1.-y));add=.55;}
  else if(vK<2.5){float n=texture2D(uN,vec2(u*vT.z*.16-uTime*.9,vT.x*.2+vT.z*.01)).r*.6+texture2D(uN,vec2(u*vT.z*.4-uTime*1.7,vT.x*.45)).r*.4;float e=(1.-y)*(1.35-u*1.15)+(n-.5)*2.1*(.2+u)-smoothstep(.75,1.,u)*.7;a=smoothstep(.12,.3,e);h=smoothstep(.6,1.05,e);add=.35;}
  else if(vK<3.5){a=smoothstep(1.,.35,y)*pow(1.-u,1.4);h=smoothstep(.55,.1,y)*(1.-u);add=.6;}
  else {a=(1.-y);a=a*a*sin(clamp(u,0.,1.)*3.1416);h=a*.6;add=.9;}
  vec3 c=mix(vC.rgb,vK>1.5&&vK<2.5?vec3(1.9,1.25,.34):mix(vC.rgb,vec3(1.),.72)*1.6,h); a=clamp(a,0.,1.)*vC.a; gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-add)); }`;
export function initRibbons() {
  const g = new THREE.BufferGeometry(), I = []; buf = new THREE.InterleavedBuffer(A, F).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', new THREE.InterleavedBufferAttribute(buf, 3, 0)); for (let i = 0; i < 4; i++) g.setAttribute('r' + i, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)); for (let i = 0; i < P - 1; i++) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } g.setIndex(I);
  mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, side: THREE.DoubleSide, uniforms: { ...U, uN: { value: noiseTex() } }, vertexShader: VS, fragmentShader: FS })); mesh.frustumCulled = false; mesh.renderOrder = 5.5; G.scene.add(mesh);
}
const vert = (x, y, z, w, tx, ty, tz, u, c, al, kind, len) => { if (n >= P) return; for (let s = -1; s < 2; s += 2) { const k = (n * 2 + (s > 0 ? 1 : 0)) * F; A[k] = x; A[k + 1] = y; A[k + 2] = z; A[k + 3] = w * s; A[k + 4] = tx; A[k + 5] = ty; A[k + 6] = tz; A[k + 7] = s; A[k + 8] = c[0]; A[k + 9] = c[1]; A[k + 10] = c[2]; A[k + 11] = al; A[k + 12] = u; A[k + 13] = len; A[k + 14] = kind; } n++; };
// taper: во сколько раз уже к концу; u0, u1: доли вдоль ленты
export function strip(p, m, w, color, kind = 0, al = 1, { taper = 0, k = 1, u0 = 0, u1 = 1 } = {}) {
  if (m < 2 || n + m + 2 > P) return; const c = lin(color, k); let len = 0; for (let i = 1; i < m; i++) len += Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2], p[i * 3 + 2] - p[i * 3 - 1]);
  for (let i = 0; i < m; i++) { const j = i * 3, a = Math.max(0, i - 1) * 3, b = Math.min(m - 1, i + 1) * 3, tx = p[b] - p[a], ty = p[b + 1] - p[a + 1], tz = p[b + 2] - p[a + 2], t = i / (m - 1), W = w * (1 - taper * t); if (!i) vert(p[0], p[1], p[2], 0, tx, ty, tz, u0, c, al, kind, len); vert(p[j], p[j + 1], p[j + 2], W, tx, ty, tz, u0 + (u1 - u0) * t, c, al, kind, len); if (i === m - 1) vert(p[j], p[j + 1], p[j + 2], 0, tx, ty, tz, u1, c, al, kind, len); }
}
const trails = [], bolts = [];
export class Trail {
  constructor(m = 14, step = .16) { this.p = new Float32Array(m * 3); this.m = m; this.step = step; this.n = 0; this.al = 1; trails.push(this); }
  push(x, y, z) { const p = this.p; if (!this.n) { p[0] = p[3] = x; p[1] = p[4] = y; p[2] = p[5] = z; this.n = 2; return; } p[0] = x; p[1] = y; p[2] = z; if (Math.hypot(x - p[3], y - p[4], z - p[5]) > this.step) { p.copyWithin(3, 0, (this.m - 1) * 3); if (this.n < this.m) this.n++; } }
  style(w, color, kind = 0, o) { this.w = w; this.c = color; this.k = kind; this.o = o; return this; }
  fade(t = .22) { this.dead = t; this.T = t; }
}
// Излом от a к b: середина каждого отрезка сдвигается всё меньше
function jag(a, b, amp, d) { let p = [a[0], a[1], a[2], b[0], b[1], b[2]]; while (d--) { const q = []; for (let i = 0; i + 5 < p.length; i += 3) q.push(p[i], p[i + 1], p[i + 2], (p[i] + p[i + 3]) / 2 + rand(-amp, amp), (p[i + 1] + p[i + 4]) / 2 + rand(-amp, amp), (p[i + 2] + p[i + 5]) / 2 + rand(-amp, amp)); q.push(...p.slice(-3)); p = q; amp *= .52; } return p; }
function shape(b) {
  const l = Math.hypot(b.a[0] - b.b[0], b.a[1] - b.b[1], b.a[2] - b.b[2]); b.L = [[jag(b.a, b.b, Math.min(1.5, l * .13), l > 7 ? 5 : 4), 1]]; const m = b.L[0][0], N = m.length / 3, br = Math.min(5, 1 + l * .28 | 0) * (G.low ? .5 : 1);
  for (let i = 0; i < br; i++) { const s = 3 * (1 + Math.random() * (N - 3) | 0), t = l * rand(.12, .3), e = [m[s] + rand(-t, t), m[s + 1] - rand(-.2, 1) * t * (l > 7 ? 1 : .4), m[s + 2] + rand(-t, t)]; b.L.push([jag([m[s], m[s + 1], m[s + 2]], e, t * .2, 3), .5]); }
}
export function bolt(a, b, color, t, w = 1) { if (bolts.length > 11) bolts.shift(); const q = { a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], c: color, t: 0, T: t, w, next: 0 }; shape(q); bolts.push(q); return q; }
export function updateRibbons(dt) {
  n = 0; for (let i = trails.length - 1; i >= 0; i--) { const t = trails[i]; if (t.dead !== undefined && (t.dead -= dt) <= 0) { trails.splice(i, 1); continue; } if (t.c) strip(t.p, t.n, t.w, t.c, t.k, t.al * (t.dead !== undefined ? t.dead / t.T : 1), t.o); }
  for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.t += dt; b.next += dt; const k = b.t / b.T; if (k >= 1) { bolts.splice(i, 1); continue; } if (b.next > .045) { b.next = 0; shape(b); } const al = (1 - k * k) * (Math.sin(b.t * 95) * .18 + .92); for (const [p, q] of b.L) strip(p, p.length / 3, .3 * b.w * (q < 1 ? .55 : 1), b.c, 1, al * (q < 1 ? .75 : 1), { taper: q < 1 ? .8 : .15, k: 1.5 }); }
}
export function flushRibbons() { mesh.visible = n > 0 || WARM.n > 0; mesh.geometry.setDrawRange(0, Math.max(0, n - 1) * 6); if (n) { buf.addUpdateRange(0, n * 2 * F); buf.needsUpdate = true; } }
export function clearRibbons() { trails.length = bolts.length = 0; }
