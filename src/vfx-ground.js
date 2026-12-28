// Всё, что лежит на земле: пятна, ударные волны, круги рун, свечение, предупреждения. Один инстансный слой, сетка каждого пятна ложится по рельефу.
//   mark(вид, x, z, {r | sx, sz, a, t, f(m, k), ...}) → m   m живёт t секунд; f меняет его каждый кадр; m.kill() гасит раньше
// Поля m: p ход 0..1, al прозрачность, c, c2 цвета, rot поворот, add сколько прибавлять света, lit зависит от освещения, q числа для своего вида
import { THREE, G, U, clamp } from './core.js';
import { heightAt } from './zone.js';
import { atlas, MARK } from './vfx-atlas.js';
import { BLEND, lin, spriteUniforms, WARM } from './vfx-sprites.js';

export const KIND = { ...MARK, ring: 8, cone: 9, strip: 10, wave: 11, glow: 12, own: 13 }; // ring, cone, strip: угрозы; own: круг своего удара
const M = 44, S = 10, V = S + 1, F = 24, list = [], free = []; let mesh, far, buf, a, hT, H;

const VS = `attribute float vi,slot;attribute vec4 g0,g1,g2,g3,g4,g5;uniform highp sampler2D uH;uniform vec3 uAmb;uniform vec2 uFogR;uniform float uFar;varying vec2 vP;varying vec4 vC,vD;varying vec4 vQ;varying vec4 vS;
void main(){ if(g2.w<=0.||uFar>.5&&g0.w>10.5||uFar>.5&&g0.w<7.5){gl_Position=vec4(0.,0.,-9.,1.);return;}
  vec2 p=position.xz*g1.xy; float s=sin(g0.z),c=cos(g0.z); vec3 w=vec3(g0.x+p.x*c+p.y*s,texelFetch(uH,ivec2(int(vi),int(slot)),0).r+.05,g0.y-p.x*s+p.y*c);
  vec4 mv=viewMatrix*vec4(w,1.),q=projectionMatrix*mv,n=projectionMatrix*vec4(mv.xy,min(mv.z+.3,-.35),1.); q.z=n.z/n.w*q.w; gl_Position=q; vec3 am=mix(vec3(1.),uAmb,g4.w);
  vP=p; vC=vec4(g2.rgb*am,g2.w*(1.-smoothstep(uFogR.x,uFogR.y,length(w-cameraPosition)))*(uFar>.5?.36:1.)); vD=vec4(g3.rgb*am,g3.w); vQ=vec4(g1.xy,g1.z,g0.w); vS=vec4(g4.xyz,g5.x); }`;
const FS = `uniform sampler2D uMap;uniform float uTime;varying vec2 vP;varying vec4 vC,vD;varying vec4 vQ;varying vec4 vS; // vQ.w: вид пятна. По дороге 4 превращается в 3.9999, поэтому округляем
float th(float x){return clamp(x,0.,1.);}
void main(){ float k=floor(vQ.w+.5),p=vQ.z,add=vD.w,a=0.; vec2 u=vP/vQ.xy; vec3 c=vC.rgb; float al=vC.a;
  if(k<7.5){ // пятно из атласа. vS.x: насколько проявилось от середины, vS.y: сколько жара в прожилках
    float s=sin(vS.z),q=cos(vS.z); vec2 r=mat2(q,-s,s,q)*u; float d=length(r); if(d>1.)discard; vec4 t=texture2D(uMap,vec2(mod(k,4.)*.25,.5+floor(k/4.)*.25)+(r*.49+.5)*.25); float v=th((vS.x*1.35-d-t.b*.3)*5.);
    a=t.r*v; c=mix(vC.rgb,vD.rgb,th(t.g*vS.y)); add=mix(0.,vD.w,k>3.5&&k<5.5?1.:th(t.g*vS.y)); }
  else if(k>11.5&&k<12.5){ float d=length(u); a=th(1.-d); a*=a; }
  else if(k>10.5&&k<11.5){ // ударная волна: резкая кромка, мягкий хвост внутрь
    float d=length(u),e=1.-(1.-p)*(1.-p),n=texture2D(uMap,vec2(.5,.75)+(u*.45+.5)*.25).b,w=.07+.3*e*(1.-p)+.04; float f=e*.97+(n-.5)*.05; a=smoothstep(f-w,f,d)*smoothstep(f+.025,f,d); a=a*a*(1.-p*p)*(.75+n*.5); c=mix(vD.rgb,vC.rgb,smoothstep(.55,1.,a)); a*=smoothstep(1.,.96,d); }
  else { // предупреждения: m метров до края, z сколько уже заполнено
    float m,z,R=vQ.x,l,bar=0.,ph=uTime; vec2 P=vP;
    if(k<8.5||k>12.5){ float d=length(P); R=vQ.x/1.07; m=R-d; l=d; z=p*R; float g=abs(fract((atan(P.x,P.y)+ph*.5)/6.2832*(R>3.?16.:12.))-.5); bar=smoothstep(.02,-.02,g-.3*(1.-(m-.16)/.42))*step(.16,m); }
    else if(k<9.5){ P.y+=vS.x; float h=vS.y,d=length(P),g=abs(atan(P.x,P.y)); R=vS.z; m=min(R-d,g<h?(h-g>1.57?d:d*sin(h-g)):-d*sin(min(g-h,1.57))); l=d; z=p*R; bar=smoothstep(.06,0.,abs(fract((d-ph*1.6)/1.3)-.5)-.07)*.45; }
    else { P.y+=vS.x; R=vS.z; float w=vS.y; m=min(w-abs(P.x),min(P.y,R-P.y)); l=P.y; z=p*R; bar=smoothstep(.05,0.,abs(fract((P.y+abs(P.x)*.75-ph*2.6)/1.5)-.5)-.09)*.5; }
    float x=max(fwidth(m),.004),W=max(.075,x*1.4); if(m<-W*1.6)discard; float own=k>12.5?1.:0.,in_=smoothstep(-x,x,m),line=in_*smoothstep(W+x,W,m),dark=smoothstep(-W*1.5,-W*.6,m)*(1.-in_)*.75,fil=smoothstep(z+x*2.,z-x*2.,l),rim=exp(-abs(l-z)/.16)*fil*step(.02,p)*step(p,.99),hot=smoothstep(.84,1.,p),glow=exp(-max(m,0.)/.42)*.3;
    float fa=mix(.34,.06,own)+fil*mix(.24,.08,own)+rim*mix(.4,.2,own)+glow*mix(.8,.6,own)+hot*mix(.22,.08,own)*(.6+.4*sin(ph*42.)); fa=max(fa*in_,line*mix(.96,.6,own)); fa=max(fa,bar*in_*mix(.62,.2,own)); a=max(fa,dark*mix(1.,.4,own));
    vec3 lt=mix(vC.rgb,vec3(1.7,1.15,.8),mix(.34,.5,own)),dp=vC.rgb*mix(vec3(.8,.35,.5),vec3(1.),own); c=mix(dp,lt,th(line*.95+rim*.7+bar*.3+hot*.3)); c=mix(c,vC.rgb*.06,dark*(1.-in_)); add=mix(.04,.35,own)*in_; }
  a*=al; if(a<.004)discard; gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-add)); }`;

export function initGround() {
  const g = new THREE.InstancedBufferGeometry(), P = [], I = [], vi = []; for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { P.push(i / S * 2 - 1, 0, j / S * 2 - 1); vi.push(j * V + i); if (i < S && j < S) { const k = j * V + i; if ((i + j) % 2) I.push(k, k + V, k + 1, k + 1, k + V, k + V + 1); else I.push(k, k + V, k + V + 1, k, k + V + 1, k + 1); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('vi', new THREE.Float32BufferAttribute(vi, 1)); g.setIndex(I); g.setAttribute('slot', new THREE.InstancedBufferAttribute(Float32Array.from({ length: M }, (_, i) => i), 1));
  a = new Float32Array(M * F); buf = new THREE.InstancedInterleavedBuffer(a, F, 1).setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 6; i++) g.setAttribute('g' + i, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)); g.instanceCount = M;
  H = new Float32Array(V * V * M); hT = new THREE.DataTexture(H, V * V, M, THREE.RedFormat, THREE.FloatType); hT.needsUpdate = true; for (let i = M - 1; i >= 0; i--) free.push(i);
  const mk = (f, o) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, side: THREE.DoubleSide, uniforms: { ...U, uMap: { value: atlas() }, uAmb: spriteUniforms.uAmb, uH: { value: hT }, uFar: { value: f } }, vertexShader: VS, fragmentShader: FS, ...o })); m.frustumCulled = false; G.scene.add(m); return m; };
  mesh = mk(0, {}); mesh.renderOrder = 2.5; far = mk(1, { depthFunc: THREE.GreaterDepth }); far.renderOrder = 2.6; // far: та же угроза, но бледнее, там, где её закрыли трава, камень или враг
}
const DEF = { a: 0, t: 1, p: 0, al: 1, rot: 0, add: 0, lit: 0, show: 1, heat: 1, q: [0, 0, 0] };
export function mark(kind, x, z, o = {}) {
  if (!free.length) kill(list.find(m => m.kind < 8) || list[0]); const m = { ...DEF, kind, x, z, age: 0, slot: free.pop(), ...o }; m.sx = o.sx ?? o.r ?? 1; m.sz = o.sz ?? o.r ?? 1; m.c = lin(o.c ?? '#fff', o.k ?? 1); m.c2 = lin(o.c2 ?? o.c ?? '#fff', o.k2 ?? 1);
  const s = Math.sin(m.a), c = Math.cos(m.a), b = m.slot * V * V; for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const u = (i / S * 2 - 1) * m.sx, v = (j / S * 2 - 1) * m.sz, y = heightAt(x + u * c + v * s, z - u * s + v * c); H[b + j * V + i] = y; }
  const y0 = heightAt(x, z), lim = Math.max(1.6, Math.max(m.sx, m.sz) * .5); for (let i = 0; i < V * V; i++) H[b + i] = clamp(H[b + i], y0 - lim, y0 + lim); hT.needsUpdate = true; m.y = y0; m.kill = () => kill(m); list.push(m); return m; // у обрыва пятно не стекает вниз
}
function kill(m) { const i = list.indexOf(m); if (i < 0) return; list.splice(i, 1); a[m.slot * F + 11] = 0; free.push(m.slot); m.dead = true; }
export function updateGround(dt) {
  let threat = false; for (let i = list.length - 1; i >= 0; i--) { const m = list[i]; m.age += dt; const k = clamp(m.age / m.t); m.f?.(m, k, dt); if (m.dead) continue; if (k >= 1) { kill(m); m.done?.(); continue; } if (m.kind > 7 && m.kind < 11) threat = true; const j = m.slot * F, q = m.q; a[j] = m.x; a[j + 1] = m.z; a[j + 2] = m.a; a[j + 3] = m.kind; a[j + 4] = m.sx; a[j + 5] = m.sz; a[j + 6] = m.p; a[j + 7] = 0; a[j + 8] = m.c[0]; a[j + 9] = m.c[1]; a[j + 10] = m.c[2]; a[j + 11] = m.al; a[j + 12] = m.c2[0]; a[j + 13] = m.c2[1]; a[j + 14] = m.c2[2]; a[j + 15] = m.add; if (m.kind < 8) { a[j + 16] = m.show; a[j + 17] = m.heat; a[j + 18] = m.rot; } else { a[j + 16] = q[0]; a[j + 17] = q[1]; a[j + 18] = q[2]; } a[j + 19] = m.lit; }
  mesh.visible = list.length > 0 || WARM.n > 0; far.visible = threat || WARM.n > 0; if (mesh.visible) buf.needsUpdate = true;
}
export function clearGround() { while (list.length) kill(list[0]); }
