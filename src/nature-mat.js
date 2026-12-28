// Материалы природы. Листва считает свет в вершинах: пиксель стоит одну выборку, поэтому крона может быть густой даже на телефоне
import { THREE, U, FOG, mat } from './core.js';
import { noiseTex, floraTex, groundTex } from './nature-tex.js';

// Общие величины природы: их ставят sky.js и weather.js. Лежат в U, поэтому доступны любому материалу игры
Object.assign(U, {
  uNz: { value: null },                                      // шум 128×128 (r, g, b, a независимы)
  uCs: { value: new THREE.Vector4(0, 0, .45, .5) },          // тени облаков: сдвиг x и z, сила, порог
  uWet: { value: 0 }, uRain: { value: 0 },                   // мокрая земля и идущий дождь, 0..1
  uSnowY: { value: 1e4 },                                    // выше этой высоты на хвою ложится снег
  uSee: { value: new THREE.Vector3(.5, 1.2, 2.2) },          // просвет солнца сквозь листья: цвет-множитель
});
export const initNatureTex = () => { U.uNz.value ??= noiseTex(); };

// Функции, общие для земли, травы и листвы (вставляются после <common>)
export const G_CLOUD = `uniform sampler2D uNz;uniform vec4 uCs;
float cloudSh(vec2 p){float n=texture2D(uNz,(p+uCs.xy)*.0031).r*.68+texture2D(uNz,(p+uCs.xy*1.25)*.0113).g*.32;return 1.-uCs.z*smoothstep(uCs.w,uCs.w+.13,n);}`;
// Круги от капель: в каждой клетке расходится кольцо
export const G_RAIN = `uniform float uRain;
float ring(vec2 p,float t){vec2 i=floor(p),f=fract(p)-.5;float h=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5),k=fract(t+h);f+=(vec2(h,fract(h*7.31))-.5)*.5;float d=length(f)-k*.40;return smoothstep(.055,.0,abs(d))*(1.-k)*(1.-k);}
float ripples(vec2 q,float t){return ring(q*2.1,t*1.3)+ring(q*3.1+7.3,t*1.7+.4);}`;
// Порыв ветра в точке: x, z сдвиг, z гребень волны 0..1
export const G_WIND = `uniform float uTime,uWind;
vec3 windAt(vec2 p){float a=dot(p,vec2(.8,.6)),b=dot(p,vec2(-.6,.8));float g=sin(a*.16-uTime*1.25+sin(b*.11+uTime*.21)*1.6)*.5+.5;g*=.55+.45*sin(a*.043-uTime*.37+b*.031);g*=g;return vec3(vec2(.8,.6)*uWind*(.35+g*1.3),g*min(uWind,1.6));}`;
// Тень солнца в вершине: четыре выборки, к краю карты теней сходит на нет
export const G_SHV = `
#include <packing>
#if NUM_DIR_LIGHT_SHADOWS > 0
uniform sampler2D directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
struct DirectionalLightShadow{float shadowIntensity;float shadowBias;float shadowNormalBias;float shadowRadius;vec2 shadowMapSize;};uniform DirectionalLightShadow directionalLightShadows[NUM_DIR_LIGHT_SHADOWS];
#endif
float sunSh(vec3 w,float soft){
#if NUM_DIR_LIGHT_SHADOWS > 0
vec4 q=directionalShadowMatrix[0]*vec4(w,1.);vec3 c=q.xyz/q.w;vec2 e=abs(c.xy-.5)*2.;float ed=max(e.x,e.y);if(ed>1.||c.z>1.)return 1.;vec2 t=soft/directionalLightShadows[0].shadowMapSize;float s=0.,z=c.z-.0015;
s+=step(z,unpackRGBAToDepth(texture2D(directionalShadowMap[0],c.xy+vec2(-.7,-.3)*t)));s+=step(z,unpackRGBAToDepth(texture2D(directionalShadowMap[0],c.xy+vec2(.3,-.7)*t)));s+=step(z,unpackRGBAToDepth(texture2D(directionalShadowMap[0],c.xy+vec2(.7,.3)*t)));s+=step(z,unpackRGBAToDepth(texture2D(directionalShadowMap[0],c.xy+vec2(-.3,.7)*t)));
return mix(1.,s*.25,directionalLightShadows[0].shadowIntensity*(1.-smoothstep(.82,1.,ed)));
#else
return 1.;
#endif
}`;
// Свет в точке: w место, n нормаль (мир), wrap мягкость, sh доля солнца. Возвращает множитель цвета
export const G_LIT = `
#include <lights_pars_begin>
vec3 litAt(vec3 w,vec3 n,float wrap,float sh){vec3 v=(viewMatrix*vec4(n,0.)).xyz,L=vec3(0.);
#if NUM_DIR_LIGHTS > 0
L+=directionalLights[0].color*saturate((dot(v,directionalLights[0].direction)+wrap)/(1.+wrap))*sh;
#endif
#if NUM_HEMI_LIGHTS > 0
L+=getHemisphereLightIrradiance(hemisphereLights[0],v);
#endif
#if NUM_POINT_LIGHTS > 0
vec3 p=(viewMatrix*vec4(w,1.)).xyz;
#pragma unroll_loop_start
for(int i=0;i<NUM_POINT_LIGHTS;i++){{vec3 l=pointLights[i].position-p;float d=length(l);L+=pointLights[i].color*getDistanceAttenuation(d,pointLights[i].distance,pointLights[i].decay)*saturate((dot(v,l/d)+.5)/1.5);}}
#pragma unroll_loop_end
#endif
return L*RECIPROCAL_PI;}`;
export const litUniforms = () => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...U });
export const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
// Умножить прямой свет солнца на выражение k, не трогая саму строку #include: её ищут и другие дополнения
export const sunBy = k => `#define getDirectionalLightInfo(a,b) getDirectionalLightInfo(a,b);b.color*=${k}
#include <lights_fragment_begin>
#undef getDirectionalLightInfo`;
export const DITHER = 'float dith(){return fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));}';

// Оттенок экземпляра одним числом: множители r, g, b от 0 до 2
export const packTint = (r, g, b) => { const q = v => Math.max(0, Math.min(255, Math.round(v * 127.5))); return q(r) * 65536 + q(g) * 256 + q(b); };

// Общая часть вершин: место, ветер, карточки лицом к камере. card: угол карточки (м), фаза, вид: 0 кора, 1 лист-карточка с оттенком, 2 сплошная листва с оттенком, 3 карточка без оттенка
// iB: оттенок (packTint, 0 = нет), пропадание 0..1, случайное + номер варианта (с 3 светится), 1 = оттенок умножает цвет, 0 = заменяет (осень)
const V_BODY = `attribute vec4 card,iB;attribute float sway;
// вид детали и вариант: в одной геометрии несколько видов мелочи, чужие прячутся
float flagOf(){return mod(card.w+.01,10.);} bool hid(){float q=floor(card.w*.1+.01);return q>.5&&abs(q-1.-floor(iB.z))>.5;}
vec3 unTint(float v){return v<.5?vec3(1.):mod(floor(vec3(v)/vec3(65536.,256.,1.)),256.)/127.5;}
void place(out vec3 w,out vec3 N,out vec3 o,out float sc,out float ph){mat4 M=modelMatrix;
#ifdef USE_INSTANCING
M=modelMatrix*instanceMatrix;
#endif
o=M[3].xyz;sc=length(M[1].xyz);w=(M*vec4(position,1.)).xyz;N=normalize(mat3(M)*normal);ph=o.x*.37+o.z*.29;
vec3 wi=windAt(o.xz);w.xz+=sway*sc*(wi.xy*(.05+.055*sin(uTime*1.7+ph)+.02*sin(uTime*4.1+ph*2.+position.y*1.7))+vec2(.012,-.016)*uWind*sin(uTime*2.3+ph*3.+position.x*2.));}`;
export function floraMat({ herb, see = 1, wrap = .38 } = {}) {
  initNatureTex(); const u = { ...litUniforms(), uAt: { value: floraTex() } };
  const m = new THREE.ShaderMaterial({ uniforms: u, lights: true, vertexColors: true, side: THREE.DoubleSide, alphaToCoverage: true, defines: herb ? { HERB: 1 } : {},
    vertexShader: `#include <common>
      ${G_WIND}${G_CLOUD}${G_SHV}${G_LIT}${V_BODY}
      uniform float uSnowY,uWet;varying vec2 vU;varying vec3 vC,vL,vP,vS;varying vec3 vK;
      void main(){ vec3 w,N,o;float sc,ph;place(w,N,o,sc,ph); if(hid()){gl_Position=vec4(2.,2.,2.,1.);return;} float cut=iB.y,f=flagOf(); vU=(f<.5&&uv.x+uv.y<.0001)?vec2(.97):uv; vec3 vd=normalize(cameraPosition-w);
        vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
        float thin=0.; if(abs(card.x)+abs(card.y)>.0001){ float fc=dot(N,vd),r=card.z+sin(uTime*(1.9+fract(card.z*3.7)*1.6)+card.z*11.+ph)*.085*uWind; vec2 q=card.xy; vec3 off=X*q.x+Y*q.y; float q1=length(q);
          q=mat2(cos(r),sin(r),-sin(r),cos(r))*q*sc*(1.-min(cut,1.)*.85)*smoothstep(-.62,-.25,fc); w+=X*q.x+Y*q.y; N=normalize(N+off/q1*.24); thin=1.-abs(fc)*.75; }
        else if(f>1.5) thin=.25;
        float sh=cloudSh(o.xz);
        #ifdef HERB
        sh*=sunSh(o+vec3(0.,.25,0.),2.); thin=.4;
        #endif
        vL=litAt(w,N,${wrap.toFixed(2)},sh); vC=color.rgb; if(f>.5&&f<2.5&&iB.x>.5){ vec3 tn=unTint(iB.x); vC=iB.w<.5?tn*(.05+dot(vC,vec3(.45,.93,.12))*.92):vC*tn; }
        float sn=smoothstep(uSnowY,uSnowY+4.,o.y)*smoothstep(.12,.5,N.y+(uv.y>.5&&uv.y<.75?.25:0.)); vC=mix(vC,vec3(.86,.93,1.)*1.1,sn*.85); vC*=1.-uWet*.22;
        // просвет: солнце за кроной зажигает листья
        vS=vec3(0.);
        #if NUM_DIR_LIGHTS > 0
        if(f>.5){ vec3 v=normalize((viewMatrix*vec4(w,1.)).xyz); float b=max(dot(v,directionalLights[0].direction),0.); vS=directionalLights[0].color*RECIPROCAL_PI*sh*thin*(b*b*.95+.07)*${see.toFixed(2)}; }
        #endif
        vS+=vec3((1.-color.a)*2.2); if(iB.z>=3.&&f>1.5&&f<2.5) vS+=vec3(1.3); vK=vec3(cut,position.y,f); vP=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `#include <common>
      uniform sampler2D uAt;uniform vec3 uSee;varying vec2 vU;varying vec3 vC,vL,vP,vS;varying vec3 vK;${FOG}${DITHER}
      void main(){ vec4 t=texture2D(uAt,vU); float a=t.a;
        #ifdef ALPHA_TO_COVERAGE
        a=clamp((a-.4)/max(fwidth(a),.0001)+.5,0.,1.); if(a<.02) discard;
        #else
        if(a<.4) discard;
        #endif
        if(vK.x>.004){ float hc=max(vK.x-1.,0.)*1.4,c=min(vK.x,1.)*(vK.z<.5?smoothstep(.95-hc,1.15-hc,vK.y):1.); // от 1 до 2 уходит и пень
        #ifdef ALPHA_TO_COVERAGE
        a*=clamp(1.-c*1.12+(dith()-.5)*.24,0.,1.); if(a<.12) discard;
        #else
        if(dith()<c*1.02) discard;
        #endif
        }
        vec3 c=vC*(.22+t.r*1.12); c*=vK.z>.5?mix(vec3(.8,.95,1.1),vec3(1.24,1.05,.72),t.g):vec3(1.); c=mix(c,vec3(1.,.62,.08)*(.4+t.r*.7),t.b);
        c=c*vL+c*vS*uSee; gl_FragColor=vec4(applyFog(c,vP-cameraPosition,cameraPosition.y),a);${OUT}}` });
  m.defaultAttributeValues = { color: [1, 1, 1, 1], uv: [0, 0], uv1: [0, 0], iB: [0, 0, 0, 1], card: [0, 0, 0, 0] }; return m;
}
// Тени от растений: простые объёмы с дырками, чтобы на земле лежали пятна света, а не сплошной круг
export function floraDepth() {
  initNatureTex(); const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: `#include <common>
    ${G_WIND}${V_BODY}varying vec2 vZ;varying vec4 vO;void main(){if(hid()){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 w,N,o;float sc,ph;place(w,N,o,sc,ph);vO=vec4((viewMatrix*vec4(w-o,0.)).xy+iB.z*vec2(7.,3.),0.,flagOf());gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);vZ=gl_Position.zw;}`,
    fragmentShader: `#include <common>
    #include <packing>
    uniform sampler2D uNz;varying vec2 vZ;varying vec4 vO;void main(){if(vO.w>.5){float n=texture2D(uNz,vO.xy*.17).r*.62+texture2D(uNz,vO.xy*.41).g*.38;if(n<.445)discard;}gl_FragColor=packDepthToRGBA(.5*vZ.x/vZ.y+.5);}` });
  m.defaultAttributeValues = { iB: [0, 0, 0, 1], card: [0, 0, 0, 0] }; return m;
}

// ---------- Камень: материал игры с тенями и поверх него слои, трещины, мох и мокрый блеск. Всё по мировым координатам
const chain = (m, key, f) => { const a = m.onBeforeCompile, k = m.customProgramCacheKey; m.onBeforeCompile = (s, r) => { a.call(m, s, r); f(s); }; m.customProgramCacheKey = () => k.call(m) + key; return m; };
// Камень между камерой и героем пропадает целиком, как и крона: величину даёт Field через iB
const CUT_V = 'attribute vec4 iB;varying float vCut;', CUT_F = `varying float vCut;${DITHER}`, CUT = 'if(vCut>.004&&dith()<vCut*1.04) discard;';
// moss: сколько зелени сверху (0 убирает); layer: сила слоёв
export function rockMat({ moss = 1, layer = 1, ...o } = {}) {
  initNatureTex(); const mu = { value: moss }, m = mat({ rim: .8, ...o }); m.defaultAttributeValues = { iB: [0, 0, 0, 1] };
  return chain(m, 'rock' + layer, s => {
    Object.assign(s.uniforms, { uGr: { value: groundTex() }, uMoss: mu });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRw,vRn;' + CUT_V).replace('#include <fog_vertex>', `#include <fog_vertex>
      vCut=iB.y;
      #ifdef USE_INSTANCING
      vRw=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;vRn=mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal;
      #else
      vRw=(modelMatrix*vec4(transformed,1.)).xyz;vRn=mat3(modelMatrix)*objectNormal;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRw,vRn;uniform sampler2D uGr;uniform float uMoss,uWet,uSnowY;${G_CLOUD}${CUT_F}`)
      .replace('diffuseColor.rgb*=vColor.rgb;', `${CUT} diffuseColor.rgb*=vColor.rgb; vec3 rN=normalize(vRn),rA=abs(rN); vec2 rU=rA.x>rA.z?vRw.zy:vRw.xy; vec4 g1=texture2D(uGr,rU*vec2(.17,.26)),g2=texture2D(uGr,vRw.xz*.20),nz=texture2D(uNz,vRw.xz*.09+vRw.y*.05);
        float cr=max(mix(g1.a,g2.a,smoothstep(.55,.8,rA.y)),.34+nz.b*.12),ly=sin(vRw.y*4.2+nz.r*6.+rU.x*.4); diffuseColor.rgb*=.72+cr*.46+smoothstep(.55,.95,ly)*.12*${layer.toFixed(2)}-smoothstep(-.5,-.95,ly)*.16*${layer.toFixed(2)};
        float ms=smoothstep(.52,.78,rN.y+(nz.g-.5)*.9+(texture2D(uGr,vRw.xz*.42).r-.5)*.25)*uMoss*smoothstep(.9,2.,vRw.y); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.10,.26,.05),vec3(.33,.55,.09),g2.r*1.1),ms*.92);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.92,1.),smoothstep(uSnowY-1.,uSnowY+4.,vRw.y)*smoothstep(.25,.6,rN.y)); diffuseColor.rgb*=1.-uWet*.3;`);
    if (!o.noCloud) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', sunBy('cloudSh(vRw.xz)'));
  });
}
// Кристалл: светится изнутри, грани переливаются, пульсирует волной
export function crystalMat() {
  initNatureTex(); const m = mat({ rim: 1.6, glow: .7 }); m.defaultAttributeValues = { iB: [0, 0, 0, 1] }; return chain(m, 'cry', s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRw,vOb2;' + CUT_V).replace('#include <fog_vertex>', `#include <fog_vertex>\nvOb2=position;vCut=iB.y;
      #ifdef USE_INSTANCING
      vRw=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      #else
      vRw=(modelMatrix*vec4(transformed,1.)).xyz;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRw,vOb2;uniform sampler2D uNz;uniform float uTime;' + CUT_F)
      .replace('#include <opaque_fragment>', `${CUT}{ vec3 V=normalize(vViewPosition); float fr=pow(1.-saturate(dot(normal,V)),2.2),k=1.-vColor.a; vec3 R=reflect(-V,normal);
        float in1=texture2D(uNz,vRw.xy*.55+R.xy*.22+uTime*.01).r,in2=texture2D(uNz,vRw.zy*.8-R.yx*.3).g; float vein=smoothstep(.56,.72,in1*.6+in2*.5);
        float pu=.75+.25*sin(uTime*1.4+vRw.x*.6+vRw.z*.4-vOb2.y*2.);
        outgoingLight+=diffuseColor.rgb*k*(.35*pu+vein*.9)+vec3(.5,.7,1.)*fr*k*.5; outgoingLight+=vec3(1.)*pow(saturate(dot(R,normalize(vec3(.3,.8,.5)))),24.)*k*1.2; }
        #include <opaque_fragment>`);
  });
}
