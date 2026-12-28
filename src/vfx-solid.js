// Объёмная часть эффектов: ледяные кристаллы, стрелы, кости, раскалённые камни, живое пламя и след клинка. Каждый вид одним вызовом
//   crystals|arrows|bones|rocks.put(x,y,z, rx,ry,rz, sx,sy,sz, [r,g,b])   рисовать в этом кадре
//   burn(x,y,z, размер, {c, a, lean})   пламя на один кадр; cut({...})   след клинка, живёт сам
import { THREE, G, U, geo, p, merge, mat, clamp } from './core.js';
import { prop, hasProp } from './assets.js';
import { noiseTex } from './terrain.js';
import { BLEND, lin, WARM } from './vfx-sprites.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _v = new THREE.Vector3(), _s = new THREE.Vector3(), HID = new THREE.Matrix4().makeScale(0, 0, 0);
class Inst {
  constructor(g, m, max) { const o = this.o = new THREE.InstancedMesh(g, m, max); this.max = max; this.n = 0; this.c = new Float32Array(max * 3).fill(1); o.instanceColor = new THREE.InstancedBufferAttribute(this.c, 3); for (const a of [o.instanceMatrix, o.instanceColor]) a.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < max; i++) o.setMatrixAt(i, HID); o.frustumCulled = false; G.scene.add(o); }
  put(x, y, z, rx, ry, rz, sx, sy, sz, c) { if (this.n >= this.max) return; const i = this.n++; this.o.setMatrixAt(i, _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz))); const k = i * 3; if (c) { this.c[k] = c[0]; this.c[k + 1] = c[1]; this.c[k + 2] = c[2]; } else this.c[k] = this.c[k + 1] = this.c[k + 2] = 1; }
  flush() { const o = this.o, n = this.n; o.visible = n > 0 || WARM.n > 0; o.count = n; if (n) { o.instanceMatrix.addUpdateRange(0, n * 16); o.instanceColor.addUpdateRange(0, n * 3); o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true; } this.n = 0; }
}
export let crystals, arrows, bones, rocks;
const crystalGeo = () => { const L = []; for (const [x, z, h, r, tx, tz] of [[0, 0, 1, .17, 0, 0]]) L.push(p(geo.cyl(r * .8, r, h * .7, 6), '#2f86dc', [x, h * .35, z], [tz, 0, tx], [1, 1, 1], { top: '#a6ecff', flat: true, glow: .3 }), p(geo.cone(r * .8, h * .34, 6), '#a6ecff', [x + .012, h * .87, z], [tz, 0, tx], [1, 1, 1], { top: '#ffffff', flat: true, glow: .55 })); return merge(L); };
const boneGeo = () => hasProp('bone-A') ? prop('bone-A') : merge([p(geo.cyl(.05, .05, .4, 6), '#efe8d2', [0, 0, 0], [0, 0, Math.PI / 2])]);
const rockGeo = () => merge([p(geo.ico(.5, 1), '#241715', [0, 0, 0], [0, 0, 0], [1, .9, 1.08], { top: '#4a2c24', jit: .7, flat: true }), ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => { const a = i * 2.4, y = 1 - (i + .5) / 4.5, r = Math.sqrt(1 - y * y); return p(geo.oct(.2), '#ff4d0a', [Math.cos(a) * r * .38, y * .36, Math.sin(a) * r * .38], [i, i, 0], [1, 1, 1], { top: '#ffc24a', flat: true, glow: 1 }); })]);

// ---------- пламя: контур и три слоя жара из шума, снизу вверх
const FN = 40, FA = new Float32Array(FN * 8); let fm, fb, fn = 0;
const FV = `attribute vec4 f0,f1;varying vec2 vU;varying vec4 vF;varying float vG;uniform vec2 uFogR;
void main(){ vec4 mv=viewMatrix*vec4(f0.xyz,1.); mv.xy+=vec2(position.x*.66,position.y*1.42-.1)*f0.w; vec4 c=projectionMatrix*mv,n=projectionMatrix*vec4(mv.xy,min(mv.z+f0.w*.45,-.35),1.); c.z=n.z/n.w*c.w; gl_Position=c; vU=position.xy; vF=f1; vG=1.-smoothstep(uFogR.x,uFogR.y,-mv.z); }`;
const FF = `uniform sampler2D uN;uniform float uTime;varying vec2 vU;varying vec4 vF;varying float vG;
vec3 ramp(float k,float i){ vec3 a=vec3(.86,.1,.015),b=vec3(1.,.42,.035),c=vec3(1.,.86,.36); if(k>.5){a=vec3(.02,.34,.2);b=vec3(.1,.86,.5);c=vec3(.75,1.,.86);} if(k>1.5){a=vec3(.05,.16,.7);b=vec3(.16,.55,1.);c=vec3(.8,.96,1.);} if(k>2.5){a=vec3(.2,.04,.6);b=vec3(.5,.22,1.);c=vec3(.93,.84,1.);} return i<.5?a:i<1.5?b:c; }
void main(){ float t=uTime*1.15+vF.x*17.,y=vU.y,n1=texture2D(uN,vec2(vU.x*.13+vF.x,y*.2-t*.31)).r-.5,n2=texture2D(uN,vec2(vU.x*.33-vF.x*.7,y*.42-t*.66)).r-.5,n3=texture2D(uN,vec2(vU.x*.7+vF.x*.3,y*.8-t*1.05)).r-.5;
  float x=vU.x+n1*1.5*y+sin(t*2.7)*.07*y-vF.w*y*y, w=.88*sqrt(smoothstep(-.02,.24,y))*(1.-pow(y,1.35)*.8), f=1.-abs(x)/w-y*y*.62+(n2*1.7+n3*.9)*(.16+y*1.05);
  float a=smoothstep(.0,.09,f),m=smoothstep(.27,.38,f-y*.1),h=smoothstep(.6,.76,f-y*.55); vec3 c=mix(mix(ramp(vF.z,0.)*1.35,ramp(vF.z,1.)*1.75,m),ramp(vF.z,2.)*2.1,h); a*=smoothstep(0.,.05,y)*smoothstep(1.,.86,y)*vF.y*vG; gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor=vec4(gl_FragColor.rgb*a,a*mix(.86,.7,h)); }`;
export const HUE = { fire: 0, ghost: 1, blue: 2, violet: 3 };
export function burn(x, y, z, s, { c = 'fire', a = 1, lean = 0, seed } = {}) { if (fn >= FN) return; const k = fn++ * 8; FA[k] = x; FA[k + 1] = y; FA[k + 2] = z; FA[k + 3] = s; FA[k + 4] = seed ?? Math.abs(Math.sin(x * 12.9 + z * 78.2) * 43.7) % 1; FA[k + 5] = a; FA[k + 6] = HUE[c] ?? 0; FA[k + 7] = lean; }

// ---------- след клинка: полумесяц, утолщается к лезвию, рвётся штрихами к хвосту
const CN = 10, CA = new Float32Array(CN * 16), cuts = []; let cm, cb;
const CV = `attribute vec4 c0,c1,c2,c3;varying vec2 vU;varying vec4 vK;varying vec3 vC,vE;
void main(){ vU=vec2(position.x,position.y); float a=(position.x-.5)*c1.y,r=c1.x*mix(.4,1.,position.y); vec3 q=vec3(sin(a)*r*c2.w,0.,cos(a)*r); q.y+=(1.-position.y)*c1.x*.05; float s=sin(c1.z),c=cos(c1.z); q=vec3(q.x*c-q.y*s,q.x*s+q.y*c,q.z); s=sin(c0.w);c=cos(c0.w); q=vec3(q.x*c+q.z*s,q.y,-q.x*s+q.z*c)+c0.xyz;
  vec4 mv=viewMatrix*vec4(q,1.),p=projectionMatrix*mv,n=projectionMatrix*vec4(mv.xy,min(mv.z+.35,-.35),1.); p.z=n.z/n.w*p.w; gl_Position=c1.w<=0.?vec4(0.,0.,-9.,1.):p; vK=vec4(c1.w,c3.w,c1.y,0.); vC=c2.rgb; vE=c3.rgb; }`;
const CF = `uniform sampler2D uN;varying vec2 vU;varying vec4 vK;varying vec3 vC,vE;
void main(){ float u=vU.x,v=vU.y,k=vK.x,hd=1.-pow(1.-min(k/.42,1.),2.4),tl=smoothstep(.3,1.,k)*1.05-.02; if(u>hd+.004||u<tl)discard; float s=clamp((u-tl)/max(hd-tl,.001),0.,1.),th=.97*pow(s,.6)*(1.-.42*smoothstep(.86,1.,s))+.03,q=(v-(1.-th))/th; if(q<0.)discard;
  float n=texture2D(uN,vec2(u*vK.z*.045+vK.y,v*.7+vK.y*3.)).r*.6+texture2D(uN,vec2(u*vK.z*.1-vK.y,v*1.9)).r*.4,rag=(n-.5)*2.6*(1.15-s*.75);
  float body=smoothstep(.1,.34,q+rag*.5),mid=smoothstep(.42,.6,q+rag*.34),edge=smoothstep(.83,.9,q)*smoothstep(1.,.99,v); float a=max(body*.5,mid*.86); a=max(a,edge)*smoothstep(0.,.05,hd-u+.03)*smoothstep(1.,.985,v); a*=1.-smoothstep(.7,1.,k);
  vec3 c=mix(vE,vC,mid); c=mix(c,vec3(1.75,1.7,1.6),max(edge,smoothstep(.93,1.,s)*mid*.8)); gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor=vec4(gl_FragColor.rgb*a,a*mix(.72,.45,edge)); }`;
export function cut(o) { if (cuts.length >= CN) cuts.shift(); cuts.push({ t: 0, seed: Math.random(), ...o }); }

export function initSolids() {
  const m = mat({ rim: 1.5, glow: 1.9 }); crystals = new Inst(crystalGeo(), mat({ rim: 2.8, glow: 1.5, soft: .4 }), 110); arrows = new Inst(prop('arrow-a'), m, 56); bones = new Inst(boneGeo(), m, 30); rocks = new Inst(rockGeo(), m, 14);
  const inst = (P, I, arr, names, n) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const b = new THREE.InstancedInterleavedBuffer(arr, names.length * 4, 1).setUsage(THREE.DynamicDrawUsage); names.forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4))); g.instanceCount = n; return [g, b]; };
  const mk = (g, vs, fs, order) => { const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, side: THREE.DoubleSide, uniforms: { ...U, uN: { value: noiseTex() } }, vertexShader: vs, fragmentShader: fs })); o.frustumCulled = false; o.renderOrder = order; G.scene.add(o); return o; };
  let g; [g, fb] = inst([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3], FA, ['f0', 'f1'], FN); fm = mk(g, FV, FF, 4.6);
  const P = [], I = [], W = 34; for (let i = 0; i <= W; i++) for (let j = 0; j < 2; j++) { P.push(i / W, j, 0); if (i < W && !j) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } [g, cb] = inst(P, I, CA, ['c0', 'c1', 'c2', 'c3'], CN); cm = mk(g, CV, CF, 5.2);
}
export function updateCuts(dt) {
  for (let i = cuts.length - 1; i >= 0; i--) if ((cuts[i].t += dt) >= cuts[i].T) cuts.splice(i, 1);
  for (let i = 0; i < CN; i++) { const c = cuts[i], k = i * 16; if (!c) { CA[k + 7] = 0; continue; } const f = c.follow; CA[k] = f ? f.x : c.x; CA[k + 1] = (f ? f.y : c.y) + c.h; CA[k + 2] = f ? f.z : c.z; CA[k + 3] = c.rot; CA[k + 4] = c.r; CA[k + 5] = c.arc; CA[k + 6] = c.tilt; CA[k + 7] = clamp(c.t / c.T, .02, 1); CA[k + 8] = c.c[0]; CA[k + 9] = c.c[1]; CA[k + 10] = c.c[2]; CA[k + 11] = c.flip ? -1 : 1; CA[k + 12] = c.e[0]; CA[k + 13] = c.e[1]; CA[k + 14] = c.e[2]; CA[k + 15] = c.seed; }
  cm.visible = cuts.length > 0 || WARM.n > 0; if (cuts.length) cb.needsUpdate = true;
}
export function flushSolids() { crystals.flush(); arrows.flush(); bones.flush(); rocks.flush(); fm.visible = fn > 0 || WARM.n > 0; fm.geometry.instanceCount = fn; if (fn) { fb.addUpdateRange(0, fn * 8); fb.needsUpdate = true; } fn = 0; }
export function clearSolids() { cuts.length = 0; FA.fill(0); }
export { lin };
