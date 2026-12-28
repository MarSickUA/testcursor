// Трава целиком на видеокарте: квадраты по 3 м, рисуются только те, что видит камера. Вблизи травинка из трёх треугольников, подальше из одного, вдали ещё и реже
import { THREE, G, U, FOG, rng } from './core.js';
import { G_CLOUD, G_WIND, G_SHV, G_LIT, OUT, litUniforms, initNatureTex } from './nature-mat.js';
import { view, seen, onView } from './nature-view.js';

const CS = 3, N0 = 400, FAR = .3, R0 = 9.5, R1 = 15, R2 = 50, MAX = [60, 90, 640], NB = [N0, N0, N0 * FAR | 0]; let near, mid, far, gu, T = null, busy = null, den = 1;
// Травинки отсортированы по «живучести»: чем дальше от камеры, тем меньше их остаётся, поэтому границ между подробностями не видно
function patch(lod, B) {
  const g = new THREE.InstancedBufferGeometry(), S = lod ? [[-1, 0], [1, 0], [0, 1]] : [[-1, 0], [1, 0], [-.72, .5], [.72, .5], [0, 1]], n = NB[lod], P = [], A = [], I = [];
  for (let i = 0; i < n; i++) { const k = i * S.length; for (const [s, t] of S) { P.push(s, t, 0); A.push(...B[i]); } if (lod) I.push(k, k + 1, k + 2); else I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k + 2, k + 3, k + 4); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('bl', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); const c = new THREE.InstancedBufferAttribute(new Float32Array(MAX[lod] * 2), 2); c.setUsage(THREE.DynamicDrawUsage); g.setAttribute('pc', c); g.instanceCount = 0; g.per = lod ? 3 : 9; g.n = n; return g;
}
export function initGrass() {
  initNatureTex(); const r = rng(3), B = [...Array(N0)].map((_, i) => [r(), r(), (i + .5) / N0, r()]);
  gu = { uPl: { value: new THREE.Vector3() }, uHt: { value: null }, uMap: { value: null }, uW: { value: null }, uSz: { value: 280 }, uNc: { value: 200 }, uK: { value: 1 }, uDen: { value: 1 } };
  const m = new THREE.ShaderMaterial({ lights: true, side: THREE.DoubleSide, uniforms: { ...litUniforms(), ...gu }, vertexShader: `#include <common>
    attribute vec4 bl;attribute vec2 pc;uniform vec3 uPl;uniform sampler2D uHt,uMap,uW;uniform float uSz,uNc,uK,uDen,uWet;varying vec3 vC,vP;
    ${G_WIND}${G_CLOUD}${G_SHV}${G_LIT}
    vec4 hx(vec2 w){return texture2D(uHt,((w/uSz+.5)*uNc+.5)/(uNc+1.));}
    void main(){ float hs=fract(sin(dot(pc,vec2(12.9898,78.233)))*43758.5453); vec2 b=bl.xy-.5; if(hs>.5) b=b.yx; if(fract(hs*2.)>.5) b.x=-b.x; if(fract(hs*4.)>.5) b.y=-b.y;
      vec2 w=(pc+.5+b)*${CS.toFixed(1)},uv=w/uSz+.5; vec4 hm=hx(w); vec3 rt=vec3(w.x,hm.r,w.y); float d=distance(rt,cameraPosition),t=position.y;
      float dn=d<${R1.toFixed(1)}?mix(1.,${FAR.toFixed(2)},smoothstep(5.,${R1.toFixed(1)},d)):${FAR.toFixed(2)}*(1.-.72*smoothstep(${R1.toFixed(1)},${(R2 - 8).toFixed(1)},d)); dn*=uDen; float live=smoothstep(0.,.14,dn*1.14-bl.z)*(1.-smoothstep(${(R2 - 14).toFixed(1)},${(R2 - 1).toFixed(1)},d));
      float r1=fract(bl.w*17.3),r2=fract(bl.w*5.7+hs); vec4 nz=texture2D(uNz,w*.021+.2); vec4 ww=texture2D(uW,uv); float k=live*max(smoothstep(.06+bl.w*.34,.42+bl.w*.34,hm.g),smoothstep(.55,.95,ww.r+(r1-.5)*.3)*.42)*uK*(1.-smoothstep(.10,.34,ww.a+(r1-.5)*.2)); if(k<.03){gl_Position=vec4(2.,2.,2.,1.);return;}
      float H=k*(.24+.34*r2)*(.62+1.05*smoothstep(.36,.68,nz.r)),W=.040*(.75+r1*.6)*(1.+1.9*smoothstep(7.,46.,d))*(.4+.6*k)*mix(1.35,1.,uDen);
      float a=bl.w*41.; vec3 rg=vec3(viewMatrix[0][0],0.,viewMatrix[2][0]); vec2 sd=normalize(vec2(cos(a),sin(a))*(dot(vec2(cos(a),sin(a)),rg.xz)<0.?-.55:.55)+rg.xz*.8),ln=vec2(cos(a*1.7),sin(a*1.7));
      vec3 wi=windAt(w); vec2 bd=ln*(.16+.22*r1)+wi.xy*(.13+.05*sin(uTime*2.7+a))+vec2(.05,-.03)*uWind*sin(uTime*3.4+a+w.x*.7);
      vec2 aw=w-uPl.xz; float pd=length(aw),ps=(1.-smoothstep(.25,1.05,pd))*step(abs(hm.r-uPl.y),1.2); bd+=aw/(pd+.05)*ps*1.1; H*=1.-ps*.45;
      vec3 p=rt; p.xz+=sd*position.x*W+bd*H*t*t; p.y+=H*(t-dot(bd,bd)*t*t*.28)-.02;
      vec3 N=normalize(vec3(hm.r-hx(w+vec2(1.4,0.)).r,1.4,hm.r-hx(w+vec2(0.,1.4)).r)); float cs=cloudSh(w),sh=cs*sunSh(rt+vec3(0.,.12,0.),1.6);
      vec3 c=texture2D(uMap,uv).rgb,lo=c*vec3(.56,.72,.76)*.95,hi=c*mix(vec3(1.24,1.17,.88),vec3(1.42,1.22,.80),r2*nz.g*1.4)*(.92+r1*.22)+vec3(.012,.014,0.),md=c*vec3(.93,.96,.86); float fd=smoothstep(20.,50.,d);
      c=mix(mix(lo,hi,t*(.45+.55*t)),mix(md,hi,t*.45),fd); c*=1.+wi.z*.24*t; c*=1.-hm.b*vec3(.50,.42,.34)*(1.-t*.3); c*=1.-uWet*.24;
      vec3 L=litAt(rt,N,.12,sh); vC=c*L;
      #if NUM_DIR_LIGHTS > 0
      { vec3 v=normalize((viewMatrix*vec4(p,1.)).xyz); float s=max(dot(v,directionalLights[0].direction),0.); vC+=c*vec3(.75,1.,.35)*directionalLights[0].color*RECIPROCAL_PI*sh*t*(s*s*s*.9+.05); }
      #endif
      vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec3 vC,vP;${FOG}\nvoid main(){gl_FragColor=vec4(applyFog(vC,vP-cameraPosition,cameraPosition.y),1.);${OUT}}` });
  const mk = lod => { const x = new THREE.Mesh(patch(lod, B), m); x.name = 'трава:' + ['вблизи', 'рядом', 'вдали'][lod]; x.frustumCulled = false; x.receiveShadow = true; x.visible = false; G.scene.add(x); return x; }; near = mk(0); mid = mk(1); far = mk(2); G.grass = near; onView(cull);
}
// Квадраты в кадре: ближние подробные, дальние простые
function cull() {
  if (!T) return; const r = Math.ceil(R2 / CS), x0 = Math.floor(view.x / CS), z0 = Math.floor(view.z / CS), L = [near, mid, far], A = L.map(m => m.geometry.attributes.pc), N = [0, 0, 0], h = T.size / CS / 2 | 0, w = h * 2 + 1;
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const cx = x0 + i, cz = z0 + j; if (cx < -h || cz < -h || cx >= h || cz >= h) continue; const k = (cz + h) * w + cx + h; if (!busy[k * 2]) continue; const X = (cx + .5) * CS, Z = (cz + .5) * CS, Y = busy[k * 2 + 1], d = Math.hypot(X - view.x, Y - view.y, Z - view.z); if (d > R2 || !seen(X, Y, Z, 2.8)) continue;
    const l = d < R0 && N[0] < MAX[0] ? 0 : d < R1 + 1.5 && N[1] < MAX[1] ? 1 : 2; if (N[l] < MAX[l]) A[l].setXY(N[l]++, cx, cz); }
  L.forEach((m, i) => { const c = N[i], at = A[i]; m.visible = c > 0; m.geometry.instanceCount = c; at.clearUpdateRanges(); at.addUpdateRange(0, c * 2); at.needsUpdate = true; });
}
// k: высота травы, 1 = обычная. null прячет
export function setGrass(terrain, k = 1) {
  T = terrain || null; near.visible = mid.visible = far.visible = false; if (!T) return; gu.uHt.value = T.hTex; gu.uMap.value = T.map; gu.uW.value = T.wmap; gu.uSz.value = T.size; gu.uNc.value = T.n; gu.uK.value = k;
  busy = T.busy; if (!busy) { const h = T.size / CS / 2 | 0, w = h * 2 + 1; busy = T.busy = new Float32Array(w * w * 2); for (let j = -h; j < h; j++) for (let i = -h; i < h; i++) { const o = ((j + h) * w + i + h) * 2; let m = 0; if (T.mask) for (const a of [0, .33, .67, 1]) for (const b of [0, .33, .67, 1]) { const x = (i + a) * CS, z = (j + b) * CS; m = Math.max(m, T.mask(x, z, T.heightAt(x, z), T.slopeAt(x, z)), T.wp[(Math.min(T.ts - 1, (z + T.half) / T.size * T.ts | 0) * T.ts + Math.min(T.ts - 1, (x + T.half) / T.size * T.ts | 0)) * 4] / 255 - .5); } busy[o] = m > .05 ? 1 : 0; busy[o + 1] = T.heightAt((i + .5) * CS, (j + .5) * CS); } }
}
export function updateGrass(px, py, pz) { gu.uPl.value.set(px, py, pz); }
export const grassAmount = f => { if (!near) return; den = f < 1 ? .62 : 1; gu.uDen.value = den; [near, mid, far].forEach((m, i) => m.geometry.setDrawRange(0, Math.ceil(NB[i] * Math.min(1, den * 1.14)) * m.geometry.per)); };
