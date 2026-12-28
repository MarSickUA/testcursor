// Рельеф острова: сетка высот, раскраска, текстуры для воды и травы. Один класс на все острова
import { THREE, U, clamp, lerp, rng } from './core.js';

const wait = () => new Promise(r => setTimeout(r));
// Общая бесшовная шумовая текстура 128×128 (вода, земля, небо)
let nT; export function noiseTex() {
  if (nT) return nT; const nz = new Uint8Array(128 * 128 * 4), r = rng(5), g = Float32Array.from({ length: 4096 }, () => r()), f = t => t * t * (3 - 2 * t);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { let v = 0, a = .5; for (const s of [8, 16, 32, 64]) { const x = i / 128 * s, y = j / 128 * s, xi = x | 0, yi = y | 0, u = f(x - xi), w = f(y - yi), at = (p, q) => g[(q % s) * 64 + p % s & 4095]; v += a * lerp(lerp(at(xi, yi), at(xi + 1, yi), u), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), u), w); a *= .5; } const k = (j * 128 + i) * 4; nz[k] = nz[k + 1] = nz[k + 2] = v / .94 * 255; nz[k + 3] = 255; }
  nT = new THREE.DataTexture(nz, 128, 128); nT.wrapS = nT.wrapT = THREE.RepeatWrapping; nT.magFilter = THREE.LinearFilter; nT.minFilter = THREE.LinearMipmapLinearFilter; nT.generateMipmaps = true; nT.needsUpdate = true; return nT;
}

export class Terrain {
  // size: сторона в метрах; n: клеток на сторону; ts: точек в текстуре раскраски
  // height(x,z) → метры; paint(o,x,z,h,slope): записать o.c=[r,g,b] 0..255 и веса o.grass, o.sand, o.rock, o.dirt 0..1; mask(x,z,h,slope) → 0..1 густота травы
  constructor({ size, n = 200, ts = 512, height, paint, mask }) { Object.assign(this, { size, n, ts, half: size / 2, st: size / n, nv: n + 1, height, paint, mask }); this.H = new Float32Array(this.nv * this.nv); }
  heightAt(x, z) {
    const { half, st, n, nv, H } = this, u = clamp((x + half) / st, 0, n - .001), v = clamp((z + half) / st, 0, n - .001), i = u | 0, j = v | 0, fx = u - i, fz = v - j, k = j * nv + i;
    return fx + fz < 1 ? H[k] + fx * (H[k + 1] - H[k]) + fz * (H[k + nv] - H[k]) : H[k + nv + 1] + (1 - fx) * (H[k + nv] - H[k + nv + 1]) + (1 - fz) * (H[k + 1] - H[k + nv + 1]);
  }
  slopeAt(x, z) { return Math.hypot(this.heightAt(x + 1, z) - this.heightAt(x - 1, z), this.heightAt(x, z + 1) - this.heightAt(x, z - 1)) / 2; }
  async build(group, progress = () => {}) {
    const { size, half, st, n, nv, ts, H } = this;
    for (let j = 0; j < nv; j++) { for (let i = 0; i < nv; i++) H[j * nv + i] = this.height(i * st - half, j * st - half); if (j % 64 === 63) { progress(j / nv * .3); await wait(); } }
    const px = this.px = new Uint8Array(ts * ts * 4), wp = new Uint8Array(ts * ts * 4), o = { c: [0, 0, 0], grass: 0, sand: 0, rock: 0, dirt: 0 };
    for (let j = 0; j < ts; j++) {
      for (let i = 0; i < ts; i++) { const x = (i + .5) / ts * size - half, z = (j + .5) / ts * size - half, k = (j * ts + i) * 4; o.grass = o.sand = o.rock = o.dirt = 0; this.paint(o, x, z, this.heightAt(x, z), this.slopeAt(x, z)); for (let q = 0; q < 3; q++) px[k + q] = clamp(o.c[q], 0, 255); px[k + 3] = 255; wp[k] = o.grass * 255; wp[k + 1] = o.sand * 255; wp[k + 2] = o.rock * 255; wp[k + 3] = o.dirt * 255; }
      if (j % 96 === 95) { progress(.3 + j / ts * .6); await wait(); }
    }
    const tex = (a, srgb) => { const t = new THREE.DataTexture(a, ts, ts); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
    this.map = tex(px, true); this.wmap = tex(wp);
    const hd = new Uint16Array(nv * nv * 4), hf = THREE.DataUtils.toHalfFloat; for (let j = 0; j < nv; j++) for (let i = 0; i < nv; i++) { const k = j * nv + i, x = i * st - half, z = j * st - half; hd[k * 4] = hf(H[k]); hd[k * 4 + 1] = hf(this.mask ? this.mask(x, z, H[k], this.slopeAt(x, z)) : 0); }
    this.hTex = new THREE.DataTexture(hd, nv, nv, THREE.RGBAFormat, THREE.HalfFloatType); this.hTex.magFilter = this.hTex.minFilter = THREE.LinearFilter; this.hTex.needsUpdate = true; // r: высота, g: трава
    this.mat = this.material(); const CH = Math.ceil(n / 40), CN = n / CH;
    for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CH; ci++) {
      const m1 = CN + 1, P = new Float32Array(m1 * m1 * 3), NN = new Float32Array(m1 * m1 * 3), UV = new Float32Array(m1 * m1 * 2), I = [], v = new THREE.Vector3(), at = (q, w) => H[clamp(w, 0, n) * nv + clamp(q, 0, n)];
      for (let j = 0; j < m1; j++) for (let i = 0; i < m1; i++) { const a = ci * CN + i, b = cj * CN + j, k = j * m1 + i; P.set([a * st - half, at(a, b), b * st - half], k * 3); v.set(at(a - 1, b) - at(a + 1, b), 2 * st, at(a, b - 1) - at(a, b + 1)).normalize(); NN.set([v.x, v.y, v.z], k * 3); UV.set([a / n, b / n], k * 2); if (i < CN && j < CN) I.push(k, k + m1, k + 1, k + 1, k + m1, k + m1 + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(NN, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setIndex(I); const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; group.add(m);
    }
    progress(1); return this;
  }
  material() {
    const m = new THREE.MeshLambertMaterial({ map: this.map }), W = this.wmap; m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, { uN: { value: noiseTex() }, uW: { value: W } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform sampler2D uN,uW;uniform float uTime;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        float dn=texture2D(uN,vW.xz*.22).r*.6+texture2D(uN,vW.xz*.05).r*.4; diffuseColor.rgb*=.72+dn*.56;
        float cl=texture2D(uN,vW.xz*.0045+uTime*.0022).r; diffuseColor.rgb*=mix(.74,1.06,smoothstep(.4,.6,cl));
        float ca=texture2D(uN,vW.xz*.16+uTime*.03).r+texture2D(uN,vW.xz*.13-uTime*.025).r; diffuseColor.rgb+=smoothstep(.09,.0,abs(ca-1.))*smoothstep(0.,-.6,vW.y)*.22;`);
    }; return m;
  }
}
