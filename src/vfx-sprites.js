// Слой спрайтов: все частицы игры за два вызова (дым и пыль, поверх них огонь и искры).
// Движение, рост, вращение и растворение считает видеокарта по моменту рождения, процессор только записывает новых. Старые вытесняются новыми
//   put(L, клетка, x,y,z, vx,vy,vz, жизнь, размер в начале, в конце, A, B, стиль)   L: SOFT обычное смешивание, GLOW светящееся
//   live(L, клетка, x,y,z, размер, A, B, прозрачность, стиль)                      спрайт на один кадр: звать каждый кадр, пока нужен
// Стиль (числа, всё необязательно): al прозрачность, add 0..1 сколько прибавлять света, rot, rv поворот и вращение, st >0 вытянуть по скорости, <0 стоит на земле с такой вытянутостью,
//   dr сопротивление воздуха, g тяжесть, gy высота земли (мягкое касание), tb болтанка, lit 0..1 зависит от освещения, fi/fo доли жизни на появление и начало угасания, er растворение, so мягкость края, cool 1 остывает от A к B, de родиться позже на столько секунд, ha/hb яркость A и B
import { THREE, G, U, FOG, rand } from './core.js';
import { env } from './sky.js';
import { Z } from './zone.js';
import { atlas, CELL } from './vfx-atlas.js';

export { CELL };
const N = 32, uni = { uT: { value: 0 }, uAmb: { value: new THREE.Color(1, 1, 1) }, uMap: { value: null } }; let T = 0;
// Цвет строкой в линейные числа, с памятью. k: во сколько раз ярче
const memo = new Map(); export function lin(c, k = 1) { if (Array.isArray(c)) return k === 1 ? c : [c[0] * k, c[1] * k, c[2] * k]; const id = c + k; let v = memo.get(id); if (!v) { const q = new THREE.Color(c); memo.set(id, v = [q.r * k, q.g * k, q.b * k]); } return v; }

const VS = `attribute vec4 a0,a1,a2,a3,a4,a5,a6,a7;uniform float uT;uniform vec3 uAmb;varying vec2 vU;varying vec4 vA,vB;varying vec3 vK;varying vec2 vF;uniform vec2 uFogR;
void main(){ float t=uT-a0.w,L=a1.w,k=L>0.?t/L:0.; vU=vec2(0.);vA=vB=vec4(0.);vK=vec3(0.);vF=vec2(0.); if(a5.w<=0.||k>=1.||t<0.&&L>0.){gl_Position=vec4(0.,0.,-9.,1.);return;} if(L<=0.)t=0.;
  float dr=a3.z,g=a3.w,e=exp(-dr*t),f=dr>.01?(1.-e)/dr:t; vec3 V=a1.xyz*e; V.y-=g*f; vec3 P=a0.xyz+a1.xyz*f; P.y-=dr>.01?g*(t-f)/dr:.5*g*t*t; P.xz+=a6.z*min(t,1.)*vec2(sin(t*3.3+a2.z*9.),cos(t*2.6+a2.z*7.));
  if(P.y<a6.x+.03){P.y=a6.x+.03;V*=.12;}
  float s=mix(a2.x,a2.y,a2.y<a2.x?k*k:1.-(1.-k)*(1.-k)),an=a2.z+a2.w*f,ln=1.; vec2 q=position.xy,ax=vec2(sin(an),cos(an)); vec4 mv=viewMatrix*vec4(P,1.);
  if(a3.y>0.){vec2 v=(mat3(viewMatrix)*V).xy;float sp=length(v);if(sp>.05)ax=v/sp;ln=1.+min(sp*a3.y,7.);q.y-=.5;} else if(a3.y<0.){ln=-a3.y;q.y+=.84;}
  vec2 o=ax*(q.y*s*ln)+vec2(ax.y,-ax.x)*(q.x*s); mv.xy+=o; vec4 c=projectionMatrix*mv,n=projectionMatrix*vec4(mv.xy,min(mv.z+min(s*.7,1.4),-.35),1.); c.z=n.z/n.w*c.w; gl_Position=c;
  vF.y=(P.y+o.x*viewMatrix[1][0]+o.y*viewMatrix[1][1]-a6.x)/max(.08,abs(a6.y)); vF.x=smoothstep(uFogR.x,uFogR.y,length(P-cameraPosition));
  float cl=abs(a3.x),id=floor(cl),cool=step(.25,fract(cl)); vec2 uv=position.xy*vec2(a3.x<0.?-1.:1.,1.)*.492+.5; vU=(vec2(mod(id,8.),floor(id/8.))+uv)*.125;
  vec3 am=mix(vec3(1.),uAmb,a6.w); vA=vec4(mix(a4.rgb,a5.rgb,cool*k*.85)*am,a4.w); vB=vec4(a5.rgb*(1.-cool*k*.45)*am,a5.w*(L>0.?min(1.,k/max(a7.x,.001))*(1.-smoothstep(min(a7.y,.98),1.,k)):1.)*smoothstep(.5,1.8,-mv.z));
  vK=vec3(a7.z*max(0.,(k-.12)/.88),max(a7.w,.02),0.); }`;
const FS = `uniform sampler2D uMap;uniform vec3 uFogC;varying vec2 vU;varying vec4 vA,vB;varying vec3 vK;varying vec2 vF;
void main(){ vec4 t=texture2D(uMap,vU); float a=clamp((t.r-vK.x*(.55+t.b*.9))/vK.y,0.,1.)*vB.a*clamp(vF.y,0.,1.); vec3 c=mix(vB.rgb,vA.rgb,clamp(t.g-vK.x*.8,0.,1.)); c=mix(c,uFogC,vF.x*(1.-vA.w)); a*=1.-vF.x*vA.w;
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-vA.w)); }`;
// Премноженная прозрачность: один материал умеет и дым, и сияние
export const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

class Layer {
  constructor(live, ring, order) {
    this.nl = live; this.nr = ring; this.i = 0; this.l = 0; this.was = 0; this.end = 0; this.lo = 1e9; this.hi = -1; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new Float32Array((live + ring) * N); this.b = new THREE.InstancedInterleavedBuffer(this.a, N, 1).setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 8; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.b, 4, i * 4)); g.instanceCount = live + ring;
    this.o = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...U, ...uni }, vertexShader: VS, fragmentShader: FS })); this.o.frustumCulled = false; this.o.renderOrder = order; G.scene.add(this.o);
  }
  write(k, cell, x, y, z, vx, vy, vz, life, s0, s1, A, B, o) {
    const a = this.a, r = o.rot; k *= N; a[k] = x; a[k + 1] = y; a[k + 2] = z; a[k + 3] = T + (o.de || 0); a[k + 4] = vx; a[k + 5] = vy; a[k + 6] = vz; a[k + 7] = life; a[k + 8] = s0; a[k + 9] = s1; a[k + 10] = r === undefined ? Math.random() * 6.28 : r; a[k + 11] = o.rv || 0;
    a[k + 12] = cell + (o.cool ? cell < 0 ? -.5 : .5 : 0); a[k + 13] = o.st || 0; a[k + 14] = o.dr || 0; a[k + 15] = o.g || 0; const ha = o.ha ?? 1, hb = o.hb ?? ha; a[k + 16] = A[0] * ha; a[k + 17] = A[1] * ha; a[k + 18] = A[2] * ha; a[k + 19] = o.add ?? 0; a[k + 20] = B[0] * hb; a[k + 21] = B[1] * hb; a[k + 22] = B[2] * hb; a[k + 23] = o.al ?? 1;
    a[k + 24] = o.gy ?? -99; a[k + 25] = o.sg ?? Math.max(s0, s1) * .5; a[k + 26] = o.tb || 0; a[k + 27] = o.lit || 0; a[k + 28] = o.fi || 0; a[k + 29] = o.fo ?? .5; a[k + 30] = o.er || 0; a[k + 31] = o.so ?? 1;
  }
  flush() {
    const v = this.end > T || this.l > 0; this.o.visible = v || WARM.n > 0; if (this.hi >= 0) { this.b.addUpdateRange(this.lo * N, (this.hi - this.lo + 1) * N); this.b.needsUpdate = true; this.lo = 1e9; this.hi = -1; }
    const n = Math.max(this.l, this.was); if (n) { for (let i = this.l; i < n; i++) this.a[i * N + 23] = 0; this.b.addUpdateRange(0, n * N); this.b.needsUpdate = true; } this.was = this.l; this.l = 0;
  }
  clear() { this.a.fill(0); this.b.clearUpdateRanges(); this.b.addUpdateRange(0, this.a.length); this.b.needsUpdate = true; this.end = this.l = this.was = this.i = 0; this.lo = 1e9; this.hi = -1; }
}
export let SOFT, GLOW; export const WARM = { n: 4 }; // пока n > 0, все слои эффектов «видимы» пустыми, чтобы шейдеры собрались до боя. Считает нарисованные кадры render() в post.js, vfx.update взводит снова при смене качества
export function initSprites() { uni.uMap.value = atlas(); SOFT = new Layer(72, 420, 4); GLOW = new Layer(200, 900, 5); }
export function put(L, cell, x, y, z, vx, vy, vz, life, s0, s1, A, B, o) { const k = L.nl + L.i; L.i = (L.i + 1) % L.nr; L.write(k, cell, x, y, z, vx, vy, vz, life, s0, s1, A, B, o); if (k < L.lo) L.lo = k; if (k > L.hi) L.hi = k; const e = T + life + (o.de || 0); if (e > L.end) L.end = e; }
export function live(L, cell, x, y, z, s, A, B, al, o) { if (L.l >= L.nl) return; const k = L.l++; L.write(k, cell, x, y, z, 0, 0, 0, 0, s, s, A, B, o); L.a[k * N + 23] = al; }
const amb = uni.uAmb.value;
// Раз в кадр после всех эффектов
export function updateSprites(dt) { T += dt; uni.uT.value = T; const l = env.light, n = env.night; amb.copy(env.skyLight).multiplyScalar(.34 + l * .3).lerp(env.sunColor, .28 * l); amb.multiplyScalar(Z.outdoor ? 1.05 - n * .28 : 2); SOFT.flush(); GLOW.flush(); }
export function clearSprites() { SOFT.clear(); GLOW.clear(); T = 0; }
export const clock = () => T, few = n => Math.ceil(G.low ? n * .5 : n); // на слабом телефоне частиц вдвое меньше
export const any = c => c + (Math.random() * 4 | 0); // случайный из четырёх видов: пламя, дым, руна
export const side = c => Math.random() < .5 && c ? -c : c; // иногда зеркально
export { rand, uni as spriteUniforms };
