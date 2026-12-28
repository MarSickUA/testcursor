// Пост-обработка: сцена → HDR-текстура со сглаживанием → свечение → лучи солнца → цвет и виньетка
import { THREE, G, U, TONE, clamp } from './core.js';
import { env } from './sky.js';

const V = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(); let R, rt, mips = [], quad, M = {}, ok = false, w = 0, h = 0;
// Настройки можно менять на ходу (локация, бой, урон). bloom: сила, thr: порог яркости, vig: виньетка, sat: насыщенность, tint: общий оттенок
export const look = { bloom: .55, thr: .95, vig: .32, sat: 1, tint: new THREE.Color('#ffffff'), rays: .5, hurt: 0, low: 0, flash: 0 };
const sm = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: 'varying vec2 v;' + fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });
export function initPost(renderer) {
  R = renderer; ok = !!(R.extensions.get('EXT_color_buffer_float') || R.extensions.get('EXT_color_buffer_half_float')); if (!ok) return;
  quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; sc.add(quad);
  M.bright = sm(`uniform sampler2D t;uniform vec2 px;uniform float thr;void main(){vec3 c=vec3(0.);float W=0.;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);vec3 s=min(texture2D(t,v+o*px).rgb,vec3(24.));float l=max(s.r,max(s.g,s.b));float k=1./(1.+l);c+=s*k;W+=k;}c/=W;float l=max(c.r,max(c.g,c.b));float q=clamp(l-thr+.35,0.,.7);q=q*q/1.4;gl_FragColor=vec4(c*max(q,l-thr)/max(l,1e-4),1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, thr: { value: 1 } });
  M.down = sm('uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/8.,1.);}', { t: { value: null }, px: { value: new THREE.Vector2() } });
  M.up = sm('uniform sampler2D t;uniform vec2 px;uniform float k;void main(){vec3 c=texture2D(t,v+vec2(-px.x*2.,0.)).rgb+texture2D(t,v+vec2(px.x*2.,0.)).rgb+texture2D(t,v+vec2(0.,px.y*2.)).rgb+texture2D(t,v+vec2(0.,-px.y*2.)).rgb;c+=2.*(texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v+vec2(-px.x,px.y)).rgb);gl_FragColor=vec4(c/12.*k,1.);}', { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
  M.rays = sm('uniform sampler2D t;uniform vec2 s;uniform float k;uniform vec3 c;void main(){vec2 d=(s-v)*.055;vec2 q=v;vec3 a=vec3(0.);float w=1.;for(int i=0;i<14;i++){q+=d;vec3 b=texture2D(t,clamp(q,0.,1.)).rgb;a+=b*w;w*=.9;}float f=smoothstep(1.3,.1,length((s-v)));gl_FragColor=vec4(a*.075*k*f*c,1.);}', { t: { value: null }, s: { value: new THREE.Vector2() }, k: { value: 0 }, c: { value: new THREE.Color() } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
  M.out = sm(`uniform sampler2D t,b;uniform float bl,vig,sat,hurt,lowk,time,fl,toneMappingExposure;uniform vec3 tint;uniform vec2 as;${TONE}
    void main(){ vec2 q=(v-.5)*as; float r=dot(q,q); vec3 c; float ca=hurt*.012; if(ca>.0005){vec2 d=(v-.5)*ca;c=vec3(texture2D(t,v+d).r,texture2D(t,v).g,texture2D(t,v-d).b);} else c=texture2D(t,v).rgb;
      c+=texture2D(b,v).rgb*bl; c*=tint; c=CustomToneMapping(c); float g=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(g),c,sat*(1.-lowk*.45));
      c*=1.-vig*smoothstep(.25,1.35,r*1.9); c=mix(c,vec3(.75,.05,.07),clamp((hurt*.55+lowk*(.22+.1*sin(time*5.)))*smoothstep(.2,1.2,r*1.9),0.,.85)); c+=fl; 
      c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; gl_FragColor=vec4(c,1.); }`,
    { t: { value: null }, b: { value: null }, bl: { value: 1 }, vig: { value: .3 }, sat: { value: 1 }, hurt: { value: 0 }, lowk: { value: 0 }, fl: { value: 0 }, time: U.uTime, toneMappingExposure: { value: 1 }, tint: { value: look.tint }, as: { value: new THREE.Vector2(1, 1) } });
}
const tgt = (a, b, o) => new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, ...o });
export function sizePost(W, H) {
  if (!ok || W === w && H === h) return; w = W; h = H; rt?.dispose(); for (const m of mips) m.dispose(); rt = tgt(W, H, { depthBuffer: true, samples: 4 }); mips = []; let a = W >> 1, b = H >> 1; for (let i = 0; i < 5 && Math.min(a, b) > 6; i++) { mips.push(tgt(a, b)); a >>= 1; b >>= 1; }
}
const pass = (m, to) => { quad.material = m; R.setRenderTarget(to); R.render(sc, cam); };
const _s = new THREE.Vector3(), _d = new THREE.Vector3();
export function render() {
  const on = ok && !G.low && !G.noPost; if (!on) { R.setRenderTarget(null); R.render(G.scene, G.camera); return; }
  R.getDrawingBufferSize(_s); sizePost(_s.x, _s.y); R.setRenderTarget(rt); R.render(G.scene, G.camera); const ac = R.autoClear, sh = R.shadowMap.autoUpdate, info = R.info.autoReset; R.info.autoReset = false; R.shadowMap.autoUpdate = false; R.autoClear = false;
  M.bright.uniforms.t.value = rt.texture; M.bright.uniforms.px.value.set(1 / w, 1 / h); M.bright.uniforms.thr.value = look.thr; pass(M.bright, mips[0]);
  for (let i = 1; i < mips.length; i++) { M.down.uniforms.t.value = mips[i - 1].texture; M.down.uniforms.px.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height); pass(M.down, mips[i]); }
  for (let i = mips.length - 1; i > 0; i--) { M.up.uniforms.t.value = mips[i].texture; M.up.uniforms.px.value.set(.5 / mips[i].width, .5 / mips[i].height); M.up.uniforms.k.value = .9; pass(M.up, mips[i - 1]); }
  // лучи: только когда солнце перед камерой
  _d.set(0, 0, -1).applyQuaternion(G.camera.quaternion); const f = _d.dot(env.sun); if (look.rays > 0 && f > .1) { _s.copy(env.sun).multiplyScalar(100).add(G.camera.position).project(G.camera); const u = M.rays.uniforms; u.t.value = mips[1].texture; u.s.value.set(_s.x * .5 + .5, _s.y * .5 + .5); u.k.value = look.rays * clamp((f - .1) * 2.2) * env.light; u.c.value.copy(env.sunColor); pass(M.rays, mips[0]); }
  const o = M.out.uniforms; o.t.value = rt.texture; o.b.value = mips[0].texture; o.bl.value = look.bloom; o.vig.value = look.vig; o.sat.value = look.sat; o.hurt.value = look.hurt; o.lowk.value = look.low; o.fl.value = look.flash; o.toneMappingExposure.value = R.toneMappingExposure; const m = Math.max(w, h); o.as.value.set(w / m * 1.35, h / m * 1.15); pass(M.out, null);
  R.autoClear = ac; R.shadowMap.autoUpdate = sh; R.info.autoReset = info;
}
