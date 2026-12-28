// Пост-обработка: сцена → HDR-текстура со сглаживанием → свечение → лучи солнца → резкость, цвет и виньетка
// compile() собирает шейдеры заранее: звать при загрузке локации вместо renderer.compile
// Свечение: порог с мягким коленом и пределом (cap), поэтому костёр ночью светится, а не выжигает кадр; на уже ярких местах оно слабеет
import { THREE, G, U, TONE, clamp } from './core.js';
import { env } from './sky.js';
import { WARM } from './vfx-sprites.js';

const V = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(); let R, rt, mips = [], quad, M = {}, ok = false, w = 0, h = 0;
// Настройки можно менять на ходу (локация, бой, урон). bloom: сила, thr: порог яркости, vig: виньетка, sat: насыщенность, tint: общий оттенок, rays: лучи солнца
// sharp: резкость 0..1 (спасает, когда телефон снизил разрешение), vib: оживить блёклые цвета, warm: холодные тени и тёплый свет, cap: предел свечения одной точки
export const look = { bloom: .55, thr: .95, vig: .32, sat: 1, tint: new THREE.Color('#ffffff'), rays: .5, hurt: 0, low: 0, flash: 0, sharp: .55, vib: .16, warm: .5, cap: 2.6 };
const sm = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: 'varying vec2 v;' + fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });
export function initPost(renderer) {
  R = renderer; ok = !!(R.extensions.get('EXT_color_buffer_float') || R.extensions.get('EXT_color_buffer_half_float')); if (!ok) return;
  quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; sc.add(quad);
  M.bright = sm(`uniform sampler2D t;uniform vec2 px;uniform float thr,cap;void main(){vec3 c=vec3(0.);float W=0.;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);vec3 s=min(texture2D(t,v+o*px).rgb,vec3(24.));float l=max(s.r,max(s.g,s.b));float k=1./(1.+l);c+=s*k;W+=k;}c/=W;float l=max(c.r,max(c.g,c.b));float q=clamp(l-thr+.4,0.,.8);q=q*q/1.6;float b=max(q,l-thr);b=b/(1.+b/cap);gl_FragColor=vec4(c*b/max(l,1e-4),1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, thr: { value: 1 }, cap: { value: 3 } });
  M.down = sm('uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/8.,1.);}', { t: { value: null }, px: { value: new THREE.Vector2() } });
  M.up = sm('uniform sampler2D t;uniform vec2 px;uniform float k;void main(){vec3 c=texture2D(t,v+vec2(-px.x*2.,0.)).rgb+texture2D(t,v+vec2(px.x*2.,0.)).rgb+texture2D(t,v+vec2(0.,px.y*2.)).rgb+texture2D(t,v+vec2(0.,-px.y*2.)).rgb;c+=2.*(texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v+vec2(-px.x,px.y)).rgb);gl_FragColor=vec4(c/12.*k,1.);}', { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
  M.rays = sm('uniform sampler2D t;uniform vec2 s;uniform float k;uniform vec3 c;void main(){vec2 d=(s-v)*.058;vec2 q=v+d*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 a=vec3(0.);float w=1.;for(int i=0;i<14;i++){vec2 e=clamp(q,0.,1.);vec3 b=texture2D(t,e).rgb;a+=b/(1.+max(b.r,max(b.g,b.b))*.6)*w*step(abs(e.x-q.x)+abs(e.y-q.y),.0001);q+=d;w*=.9;}float f=smoothstep(1.35,.05,length(s-v));gl_FragColor=vec4(a*.085*k*f*f*c,1.);}', { t: { value: null }, s: { value: new THREE.Vector2() }, k: { value: 0 }, c: { value: new THREE.Color() } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
  M.out = sm(`uniform sampler2D t,b;uniform float bl,vig,sat,hurt,lowk,time,fl,sharp,vib,warm,toneMappingExposure;uniform vec3 tint;uniform vec2 as,px;${TONE}
    float m3(vec3 a){return max(a.r,max(a.g,a.b));} vec3 sq(vec3 a){return a/(1.+m3(a));}
    void main(){ vec2 q=(v-.5)*as; float r=dot(q,q); vec3 c; float ca=hurt*.012; if(ca>.0005){vec2 d=(v-.5)*ca;c=vec3(texture2D(t,v+d).r,texture2D(t,v).g,texture2D(t,v-d).b);}
      else { c=texture2D(t,v).rgb; if(sharp>0.){ // резкость с оглядкой на соседей: не светлее самого светлого и не темнее самого тёмного, поэтому без ореолов
        vec3 e=sq(c),n1=sq(texture2D(t,v+vec2(0.,px.y)).rgb),n2=sq(texture2D(t,v-vec2(0.,px.y)).rgb),n3=sq(texture2D(t,v+vec2(px.x,0.)).rgb),n4=sq(texture2D(t,v-vec2(px.x,0.)).rgb); vec3 lo=min(e,min(min(n1,n2),min(n3,n4))),hi=max(e,max(max(n1,n2),max(n3,n4)));
        vec3 k=e+(e*4.-n1-n2-n3-n4)*sharp*.32; k=clamp(k,lo-(hi-lo)*.1,hi+(hi-lo)*.1); k=clamp(k,0.,.995); c=k/(1.-m3(k)); } }
      vec3 g3=texture2D(b,v).rgb*bl; c+=g3*(1.-.6*smoothstep(.7,2.6,m3(c))); c*=tint; c=CustomToneMapping(c); float g=dot(c,vec3(.2126,.7152,.0722)),mx=m3(c),mn=min(c.r,min(c.g,c.b)); c=mix(vec3(g),c,sat*(1.-lowk*.45)*(1.+vib*(1.-smoothstep(.1,.75,mx-mn))));
      c+=warm*(vec3(-.012,.001,.02)*(1.-smoothstep(0.,.42,g))+vec3(.022,.006,-.02)*smoothstep(.45,1.,g)); c=max(c,0.);
      c*=1.-vig*smoothstep(.25,1.35,r*1.9); c=mix(c,vec3(.75,.05,.07),clamp((hurt*.55+lowk*(.22+.1*sin(time*5.)))*smoothstep(.2,1.2,r*1.9),0.,.85)); c+=fl; 
      c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; gl_FragColor=vec4(c,1.); }`,
    { t: { value: null }, b: { value: null }, bl: { value: 1 }, vig: { value: .3 }, sat: { value: 1 }, hurt: { value: 0 }, lowk: { value: 0 }, fl: { value: 0 }, sharp: { value: .5 }, vib: { value: .1 }, warm: { value: .5 }, time: U.uTime, toneMappingExposure: { value: 1 }, tint: { value: look.tint }, as: { value: new THREE.Vector2(1, 1) }, px: { value: new THREE.Vector2() } });
}
const tgt = (a, b, o) => new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, ...o });
export function sizePost(W, H) {
  if (!ok || W === w && H === h) return; w = W; h = H; rt?.dispose(); for (const m of mips) m.dispose(); rt = tgt(W, H, { depthBuffer: true, samples: 4 }); mips = []; let a = W >> 1, b = H >> 1; for (let i = 0; i < 5 && Math.min(a, b) > 6; i++) { mips.push(tgt(a, b)); a >>= 1; b >>= 1; }
}
const pass = (m, to) => { quad.material = m; R.setRenderTarget(to); R.render(sc, cam); };
const _s = new THREE.Vector3(), _d = new THREE.Vector3();
const live = () => ok && !G.low && !G.noPost; // рисуем через текстуру; иначе сразу на холст
// Собрать шейдеры сцены заранее и под тот вывод, которым рисует render(): для холста и для текстуры они разные. Ждёт видеокарту, экран загрузки при этом живой
export async function compile() {
  if (live()) { R.getDrawingBufferSize(_s); sizePost(_s.x, _s.y); for (const m of Object.values(M)) { quad.material = m; R.setRenderTarget(m === M.out ? null : mips[0]); R.compile(sc, cam); } R.setRenderTarget(rt); }
  R.compile(G.scene, G.camera); R.setRenderTarget(null); for (let i = 0; i < 500 && R.info.programs.some(q => !q.isReady()); i++) await new Promise(r => setTimeout(r, 12));
}
export function render() {
  if (WARM.n > 0) WARM.n--; if (!live()) { R.setRenderTarget(null); R.render(G.scene, G.camera); return; }
  R.getDrawingBufferSize(_s); sizePost(_s.x, _s.y); R.setRenderTarget(rt); R.render(G.scene, G.camera); const ac = R.autoClear, sh = R.shadowMap.autoUpdate, info = R.info.autoReset; R.info.autoReset = false; R.shadowMap.autoUpdate = false; R.autoClear = false;
  M.bright.uniforms.t.value = rt.texture; M.bright.uniforms.px.value.set(1 / w, 1 / h); M.bright.uniforms.thr.value = look.thr; M.bright.uniforms.cap.value = look.cap; pass(M.bright, mips[0]);
  for (let i = 1; i < mips.length; i++) { M.down.uniforms.t.value = mips[i - 1].texture; M.down.uniforms.px.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height); pass(M.down, mips[i]); }
  for (let i = mips.length - 1; i > 0; i--) { M.up.uniforms.t.value = mips[i].texture; M.up.uniforms.px.value.set(.5 / mips[i].width, .5 / mips[i].height); M.up.uniforms.k.value = .9; pass(M.up, mips[i - 1]); }
  // лучи: только когда солнце перед камерой
  _d.set(0, 0, -1).applyQuaternion(G.camera.quaternion); const f = _d.dot(env.sun); if (look.rays > 0 && f > .1) { _s.copy(env.sun).multiplyScalar(100).add(G.camera.position).project(G.camera); const u = M.rays.uniforms; u.t.value = mips[1].texture; u.s.value.set(_s.x * .5 + .5, _s.y * .5 + .5); u.k.value = look.rays * clamp((f - .1) * 2.2) * env.light; u.c.value.copy(env.sunColor); pass(M.rays, mips[0]); }
  const o = M.out.uniforms; o.t.value = rt.texture; o.b.value = mips[0].texture; o.bl.value = look.bloom; o.vig.value = look.vig; o.sat.value = look.sat; o.hurt.value = look.hurt; o.lowk.value = look.low; o.fl.value = look.flash; o.sharp.value = look.sharp; o.vib.value = look.vib; o.warm.value = look.warm; o.px.value.set(1 / w, 1 / h); o.toneMappingExposure.value = R.toneMappingExposure; const m = Math.max(w, h); o.as.value.set(w / m * 1.35, h / m * 1.15); pass(M.out, null);
  R.autoClear = ac; R.shadowMap.autoUpdate = sh; R.info.autoReset = info;
}
