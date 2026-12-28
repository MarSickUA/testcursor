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

// ---- Материалы: Lambert + контровой свет, ветер и «прозрачность» перед героем
export const U = {
  uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uP: { value: new THREE.Vector2(.5, .5) }, uPd: { value: 10 },
  uRim: { value: new THREE.Color(.5, .5, .5) },
};
export function mat(o = {}) {
  const { wind, fade, rim = 1, ...p } = o;
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...p });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    if (wind) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway;uniform float uTime;')
        .replace('#include <begin_vertex>', `vec3 transformed=vec3(position);
        #ifdef USE_INSTANCING
        vec3 ip=instanceMatrix[3].xyz; float ph=ip.x*.35+ip.z*.27;
        transformed.x+=sway*(sin(uTime*1.3+ph)*.09+sin(uTime*3.1+ph*2.+position.y*2.)*.025);
        transformed.z+=sway*cos(uTime*1.1+ph)*.06;
        #endif`);
    }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uRes,uP;uniform float uPd;uniform vec3 uRim;')
      .replace('#include <opaque_fragment>', `float rimF=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);
        outgoingLight+=rimF*uRim*(diffuseColor.rgb*.8+.08)*${rim.toFixed(2)};\n#include <opaque_fragment>`);
    if (fade) s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `
        {vec2 q=gl_FragCoord.xy/uRes-uP; q.x*=uRes.x/uRes.y;
        if(vViewPosition.z<uPd-.9){float k=smoothstep(.13,.27,length(q))*smoothstep(2.5,6.,vViewPosition.z);
          float b=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
          if(b>k+.12) discard;}}`);
  };
  m.customProgramCacheKey = () => `m${wind ? 1 : 0}${fade ? 1 : 0}${rim}`;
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
// p(geo,color,[x,y,z],[rx,ry,rz],[sx,sy,sz],{top,jit,sway,flat})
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
  const col = new Float32Array(n * 3), sw = new Float32Array(n); _c.set(color); _c2.set(o.top ?? color);
  for (let i = 0; i < n; i++) {
    const t = (g.attributes.position.getY(i) - min.y) / (max.y - min.y || 1);
    col[i * 3] = lerp(_c.r, _c2.r, t); col[i * 3 + 1] = lerp(_c.g, _c2.g, t); col[i * 3 + 2] = lerp(_c.b, _c2.b, t); sw[i] = o.sway ? o.sway * (.3 + t * .7) : 0;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('sway', new THREE.BufferAttribute(sw, 1));
  return g;
}
function smoothNormals(g) {
  const P = g.attributes.position, N = g.attributes.normal, map = new Map(), key = i => `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`;
  for (let i = 0; i < P.count; i++) { const k = key(i), v = map.get(k) || [0, 0, 0]; v[0] += N.getX(i); v[1] += N.getY(i); v[2] += N.getZ(i); map.set(k, v); }
  for (let i = 0; i < P.count; i++) { const v = map.get(key(i)), l = Math.hypot(...v) || 1; N.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); }
}
export function merge(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const [k, s] of [['position', 3], ['normal', 3], ['color', 3], ['sway', 1]]) {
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
