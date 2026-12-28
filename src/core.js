// Общее ядро: математика, шум, материалы, сборка геометрии
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';

export const G = {};                       // контекст игры: сцена, камера, мир, игрок...
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.random() * a.length | 0];
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

export function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const R = rng(90210), T = new Float32Array(65536); for (let i = 0; i < 65536; i++) T[i] = R();
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = (xi & 255), b = (xi + 1 & 255), c = (yi & 255) << 8, d = (yi + 1 & 255) << 8;
  return (T[a | c] * (1 - u) + T[b | c] * u) * (1 - v) + (T[a | d] * (1 - u) + T[b | d] * u) * v;
}
export const fbm = (x, y, o = 4) => { let s = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / n; };

// ---- Общие величины для всех шейдеров: время, ветер, туман, контровой свет, положение героя на экране
export const U = {
  uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uP: { value: new THREE.Vector2(.5, .5) }, uPd: { value: 10 },
  uRim: { value: new THREE.Color(.5, .5, .5) }, uWind: { value: 1 },
  uFogC: { value: new THREE.Color('#bfe6f7') }, uFogS: { value: new THREE.Color('#ffd9a0') }, uFogR: { value: new THREE.Vector2(45, 170) }, // цвет, цвет к солнцу, начало и конец
  uFogH: { value: new THREE.Vector4(.0055, 0, .13, .38) }, // дымка у земли: плотность, верхняя граница, спад с высотой, предел
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
};
// Туман считается до тонмаппинга и одинаков у всех материалов, включая свои шейдеры (см. FOG)
export const FOG = `uniform vec3 uFogC,uFogS,uSunDir;uniform vec2 uFogR;uniform vec4 uFogH;
vec3 applyFog(vec3 c,vec3 d,float camY){float l=length(d);float f=smoothstep(uFogR.x,uFogR.y,l);float y=max(camY+d.y-uFogH.y,0.);
f=max(f,min(1.-exp(-l*uFogH.x),uFogH.w)*exp(-y*uFogH.z));vec3 fc=mix(uFogC,uFogS,pow(max(dot(d/l,uSunDir),0.),6.)*.65);return mix(c,fc,f);}`;
const SC = THREE.ShaderChunk;
SC.lights_pars_begin = SC.lights_pars_begin.replace('max( pow( lightDistance, decayExponent ), 0.01 )', 'pow( max( lightDistance, 1.3 ), decayExponent )'); // лампа вплотную к стволу или стене не выжигает их добела
SC.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogV;\n#endif'; SC.fog_vertex = '#ifdef USE_FOG\nvFogV=mvPosition.xyz;\n#endif';
SC.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vFogV;${FOG}\n#endif`; SC.fog_fragment = '';
SC.opaque_fragment += '\n#ifdef USE_FOG\ngl_FragColor.rgb=applyFog(gl_FragColor.rgb,vFogV*mat3(viewMatrix),cameraPosition.y);\n#endif';
// Мягкий переход света в тень для листвы и персонажей: #define WRAP
SC.lights_lambert_pars_fragment = SC.lights_lambert_pars_fragment.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', `#ifdef WRAP
float dotNL=saturate((dot(geometryNormal,directLight.direction)+WRAP)/(1.+WRAP));
#else
float dotNL=saturate(dot(geometryNormal,directLight.direction));
#endif`);
// Плёночная кривая и лёгкая цветокоррекция. Одна и та же в прямом рендере и в post.js
export const TONE = `vec3 CustomToneMapping(vec3 x){ x*=toneMappingExposure; const float P=1.,a=1.02,m=.2,l=.36,c=1.28; float l0=((P-m)*l)/a,S0=m+l0,S1=m+a*l0,C2=(a*P)/(P-S1),CP=-C2/P;
vec3 w0=1.-smoothstep(vec3(0.),vec3(m),x),w2=step(vec3(m+l0),x),w1=1.-w0-w2; vec3 T=m*pow(x/m,vec3(c)),S=P-(P-S1)*exp(CP*(x-S0)),L=m+a*(x-m); vec3 y=T*w0+L*w1+S*w2;
float g=dot(y,vec3(.2126,.7152,.0722)); y=mix(vec3(g),y,1.1); y+=vec3(-.006,.002,.012)*(1.-smoothstep(0.,.35,g)); y*=mix(vec3(1.),vec3(1.025,1.,.965),smoothstep(.3,.9,g)); return clamp(y,0.,1.); }`;
SC.tonemapping_pars_fragment = SC.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', TONE);
THREE.Material.prototype.onBeforeCompile = function (s) { Object.assign(s.uniforms, U); };

// ---- Материал: Lambert + цвет в вершинах (альфа 0 = светится), контровой свет, ветер, растворение, «прозрачность» перед героем
// wind: качается (атрибут sway); fade: дырявится между камерой и героем; soft: мягкий свет; dis: рассыпается в угли через m.dis(0..1); glow: сила свечения
export function mat(o = {}) {
  const { wind, fade, rim = 1, soft, dis, glow = 2.2, disK = 7, ...p } = o;
  const m = new THREE.MeshLambertMaterial({ vertexColors: !p.map, ...p }), own = dis ? { uDis: { value: 0 }, uGl: { value: 1 }, uEdge: { value: new THREE.Color(dis === true ? '#ff8a3a' : dis) } } : {};
  if (dis) { m.dis = v => { own.uDis.value = v; }; m.lit = v => { own.uGl.value = v; }; } // lit: притушить или разжечь светящиеся части
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, own);
    if (soft) s.fragmentShader = `#define WRAP ${(+soft).toFixed(2)}\n` + s.fragmentShader;
    if (wind) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway;uniform float uTime,uWind;')
      .replace('#include <begin_vertex>', `vec3 transformed=vec3(position);
        #ifdef USE_INSTANCING
        vec3 ip=instanceMatrix[3].xyz;
        #else
        vec3 ip=modelMatrix[3].xyz;
        #endif
        {float ph=ip.x*.35+ip.z*.27; transformed.x+=sway*uWind*(sin(uTime*1.3+ph)*.09+sin(uTime*3.1+ph*2.+position.y*2.)*.025); transformed.z+=sway*uWind*cos(uTime*1.1+ph)*.06;}`);
    if (dis) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvOb=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec2 uRes,uP;uniform float uPd;uniform vec3 uRim;${dis ? 'uniform float uDis,uGl;uniform vec3 uEdge;varying vec3 vOb;float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}' : ''}`)
      .replace('#include <color_fragment>', '#ifdef USE_COLOR_ALPHA\ndiffuseColor.rgb*=vColor.rgb;\n#elif defined(USE_COLOR)\ndiffuseColor.rgb*=vColor;\n#endif')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef USE_COLOR_ALPHA
        totalEmissiveRadiance+=diffuseColor.rgb*(1.-vColor.a)*${glow.toFixed(2)}${dis ? '*uGl' : ''};
        #endif
        ${dis ? 'if(uDis>0.){float q=n3(vOb*DISK)*.7+n3(vOb*DISK*2.7)*.3;if(q<uDis*1.05)discard;totalEmissiveRadiance+=uEdge*smoothstep(uDis*1.05+.13,uDis*1.05,q)*5.;}' : ''}`)
      .replace('#include <opaque_fragment>', `float rimF=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);
        outgoingLight+=rimF*uRim*(diffuseColor.rgb*.8+.08)*${rim.toFixed(2)};\n#include <opaque_fragment>`);
    if (dis) s.fragmentShader = `#define DISK ${disK.toFixed(1)}\n` + s.fragmentShader;
    if (fade) s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `
        {vec2 q=gl_FragCoord.xy/uRes-uP; q.x*=uRes.x/uRes.y;
        if(vViewPosition.z<uPd-.9){float n=smoothstep(.45,.95,vViewPosition.z/uPd),r=mix(.62,.25,n),k=smoothstep(r*.5,r,length(q))*smoothstep(2.,4.5,vViewPosition.z); // чем ближе к камере, тем шире дыра
          float b=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
          if(b>k+mix(.03,.12,n)) discard;}}`);
  };
  m.customProgramCacheKey = () => `m${wind ? 1 : 0}${fade ? 1 : 0}${rim}_${soft || 0}${dis ? 'd' + disK : ''}${glow}`;
  return m;
}

// ---- Геометрия из примитивов с цветом в вершинах
const _c = new THREE.Color(), _c2 = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
export const geo = {
  box: (w, h, d, r = .06) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)),
  sph: (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h),
  ico: (r, d = 1) => new THREE.IcosahedronGeometry(r, d),
  cyl: (a, b, h, s = 10) => new THREE.CylinderGeometry(a, b, h, s),
  cone: (r, h, s = 10) => new THREE.ConeGeometry(r, h, s),
  oct: (r) => new THREE.OctahedronGeometry(r, 0),
  tor: (r, t, a = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, 20, a),
  cap: (r, l) => new THREE.CapsuleGeometry(r, l, 5, 12),
};
// p(geo,color,[x,y,z],[rx,ry,rz],[sx,sy,sz],{top,jit,sway,flat,glow})  glow:1 = деталь светится
export function p(g, color, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1], o = {}) {
  g = g.index ? g.toNonIndexed() : g;
  if (o.jit) { // шевелим вершины согласованно по позиции
    const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); const k = 1 + (noise(x * 2.7 + 40 + (o.seed || 0), y * 2.7 + z * 3.3 + 40) - .5) * o.jit; a.setXYZ(i, x * k, y * k, z * k); }
    g.computeVertexNormals();
    if (!o.flat) smoothNormals(g);
  }
  if (o.flat) g.computeVertexNormals();
  g.applyMatrix4(_m.compose(new THREE.Vector3(...pos), _q.setFromEuler(_e.set(...rot)), new THREE.Vector3(...scl)));
  g.computeBoundingBox(); const { min, max } = g.boundingBox, n = g.attributes.position.count;
  const col = new Float32Array(n * 4), sw = new Float32Array(n); _c.set(color); _c2.set(o.top ?? color);
  for (let i = 0; i < n; i++) {
    const t = (g.attributes.position.getY(i) - min.y) / (max.y - min.y || 1);
    col[i * 4] = lerp(_c.r, _c2.r, t); col[i * 4 + 1] = lerp(_c.g, _c2.g, t); col[i * 4 + 2] = lerp(_c.b, _c2.b, t); col[i * 4 + 3] = 1 - (o.glow || 0); sw[i] = o.sway ? o.sway * (.3 + t * .7) : 0;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setAttribute('sway', new THREE.BufferAttribute(sw, 1));
  return g;
}
function smoothNormals(g) {
  const P = g.attributes.position, N = g.attributes.normal, map = new Map(), key = i => `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`;
  for (let i = 0; i < P.count; i++) { const k = key(i), v = map.get(k) || [0, 0, 0]; v[0] += N.getX(i); v[1] += N.getY(i); v[2] += N.getZ(i); map.set(k, v); }
  for (let i = 0; i < P.count; i++) { const v = map.get(key(i)), l = Math.hypot(...v) || 1; N.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); }
}
export function merge(list) {
  list = list.map(g => g.index ? g.toNonIndexed() : g); let n = 0; for (const g of list) n += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const [k, s] of [['position', 3], ['normal', 3], ['color', 4], ['sway', 1]]) {
    const a = new Float32Array(n * s); let o = 0; for (const g of list) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
    out.setAttribute(k, new THREE.BufferAttribute(a, s));
  }
  out.computeBoundingSphere(); return out;
}
export function mesh(list, m, parent, pos) {
  const x = new THREE.Mesh(merge(list), m); x.castShadow = true; x.receiveShadow = true;
  if (pos) x.position.set(...pos); parent?.add(x); return x;
}
export { THREE };
