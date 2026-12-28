// Рельеф острова: сетка высот, раскраска, текстуры для воды и травы. Один класс на все острова
import { THREE, U, G, clamp, smooth } from './core.js';
import { noiseTex, groundTex } from './nature-tex.js';
import { G_CLOUD, G_RAIN, initNatureTex, sunBy } from './nature-mat.js';

const wait = () => new Promise(r => setTimeout(r));
export { noiseTex };

// Сетка земли едет за камерой: вблизи клетка в 1 шаг сетки высот, дальше кольцами по 2, 4 и 8. Весь остров за один вызов отрисовки
let ringG; const RING = 24, SNAP = 8;
function rings() {
  if (ringG) return ringG; const P = [], E = [], I = []; for (let l = 0; l < 4; l++) { const s = 1 << l, id = new Map(), v = (i, j) => { const k = i * 100 + j; if (id.has(k)) return id.get(k); P.push(i * s, 0, j * s); const ex = l < 3 && Math.abs(i) === RING && j & 1, ez = l < 3 && Math.abs(j) === RING && i & 1; E.push(ez ? s : 0, ex ? s : 0); id.set(k, P.length / 3 - 1); return P.length / 3 - 1; };
    for (let j = -RING; j < RING; j++) for (let i = -RING; i < RING; i++) { if (l && i >= -RING / 2 && i < RING / 2 && j >= -RING / 2 && j < RING / 2) continue; const a = v(i, j), b = v(i, j + 1), c = v(i + 1, j), d = v(i + 1, j + 1); I.push(a, b, c, c, b, d); } }
  const g = ringG = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(E, 2)); g.setIndex(I); return g;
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
  // Расстояние до берега в метрах: на суше больше нуля, в море меньше
  shoreAt(x, z) { const { half, st, n, nv, D } = this, u = clamp((x + half) / st, 0, n - .001), v = clamp((z + half) / st, 0, n - .001), i = u | 0, j = v | 0, fx = u - i, fz = v - j, k = j * nv + i; return (D[k] * (1 - fx) + D[k + 1] * fx) * (1 - fz) + (D[k + nv] * (1 - fx) + D[k + nv + 1] * fx) * fz; }
  async build(group, progress = () => {}) {
    const { size, half, st, n, nv, ts, H } = this;
    for (let j = 0; j < nv; j++) { for (let i = 0; i < nv; i++) H[j * nv + i] = this.height(i * st - half, j * st - half); if (j % 64 === 63) { progress(j / nv * .3); await wait(); } }
    const px = this.px = new Uint8Array(ts * ts * 4), wp = this.wp = new Uint8Array(ts * ts * 4), o = { c: [0, 0, 0], grass: 0, sand: 0, rock: 0, dirt: 0 };
    for (let j = 0; j < ts; j++) {
      for (let i = 0; i < ts; i++) { const x = (i + .5) / ts * size - half, z = (j + .5) / ts * size - half, k = (j * ts + i) * 4; o.grass = o.sand = o.rock = o.dirt = 0; this.paint(o, x, z, this.heightAt(x, z), this.slopeAt(x, z)); for (let q = 0; q < 3; q++) px[k + q] = clamp(o.c[q], 0, 255); px[k + 3] = 255; wp[k] = o.grass * 255; wp[k + 1] = o.sand * 255; wp[k + 2] = o.rock * 255; wp[k + 3] = o.dirt * 255; }
      if (j % 96 === 95) { progress(.3 + j / ts * .6); await wait(); }
    }
    const tex = (a, srgb) => { const t = new THREE.DataTexture(a, ts, ts); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
    this.map = tex(this.undirt(px, wp), true); this.wmap = tex(wp); this.coast();
    // r: высота, g: трава, b: тень от крон, a: расстояние до берега
    const hd = this.hd = new Uint16Array(nv * nv * 4), hf = THREE.DataUtils.toHalfFloat; for (let j = 0; j < nv; j++) for (let i = 0; i < nv; i++) { const k = j * nv + i, x = i * st - half, z = j * st - half; hd[k * 4] = hf(H[k]); hd[k * 4 + 1] = hf(this.mask ? this.mask(x, z, H[k], this.slopeAt(x, z)) : 0); hd[k * 4 + 3] = hf(this.D[k]); }
    this.hTex = new THREE.DataTexture(hd, nv, nv, THREE.RGBAFormat, THREE.HalfFloatType); this.hTex.magFilter = this.hTex.minFilter = THREE.LinearFilter; this.hTex.needsUpdate = true;
    this.mat = this.material(); const m = this.mesh = new THREE.Mesh(rings(), this.mat), to = this.mat.to; m.name = 'земля'; m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 1; group.add(m);
    m.onBeforeRender = (r, s, cam) => { const e = cam.matrixWorld.elements, f = 14 / (Math.hypot(e[8], e[10]) || 1), q = (v, d) => Math.round((v - d * f + half) / st / SNAP) * SNAP; to.set(q(e[12], e[8]), q(e[14], e[10]), n, st); };
    progress(1); return this;
  }
  // Раскраска без тропы: землю под ногами рисует шейдер с резким живым краем, а под ней нужен чистый цвет травы
  undirt(px, wp) {
    const { ts } = this, o = new Uint8Array(px), D = [0, 0, 0], bad = new Uint8Array(ts * ts); let c = 0, L = []; this.dirtC = new THREE.Color('#cfa56a');
    // одинокие песчаные крапины посреди травы: сквозь траву они видны белёсыми пятнами
    const ring = [4, 7].flatMap(r => [...Array(8)].map((_, i) => Math.round(Math.sin(i * .785) * r) * ts + Math.round(Math.cos(i * .785) * r))); for (let j = 8; j < ts - 8; j++) for (let i = 8; i < ts - 8; i++) { const q = j * ts + i; if (wp[q * 4 + 1] < 14) continue; let g = 0; for (const d of ring) g += wp[(q + d) * 4] + wp[(q + d) * 4 + 3]; if (g > 2500) L.push(q); } for (const q of L) { bad[q] = 1; wp[q * 4 + 1] = 0; wp[q * 4] = 255; }
 for (let i = 0; i < wp.length; i += 4) if (wp[i + 3] > 215) { D[0] += px[i]; D[1] += px[i + 1]; D[2] += px[i + 2]; c++; } if (c >= 30) { D.forEach((v, i) => D[i] = v / c); this.dirtC.setRGB(D[0] / 255, D[1] / 255, D[2] / 255, THREE.SRGBColorSpace); }
    for (let i = 0; i < ts * ts && c >= 30; i++) { const d = wp[i * 4 + 3] / 255; if (d < .012 || bad[i]) continue; if (d < .4) for (let q = 0; q < 3; q++) o[i * 4 + q] = clamp((px[i * 4 + q] - D[q] * d) / (1 - d), 0, 255); else { bad[i] = 1; L.push(i); } }
    for (let g = 0; g < 24 && L.length; g++) { const N = [], F = []; for (const i of L) { let r = 0, a = 0, b = 0, k = 0; for (const d of [1, -1, ts, -ts, ts + 1, ts - 1, 1 - ts, -1 - ts]) { const j = i + d; if (j >= 0 && j < ts * ts && !bad[j]) { r += o[j * 4]; a += o[j * 4 + 1]; b += o[j * 4 + 2]; k++; } } if (k) F.push(i, r / k, a / k, b / k); else N.push(i); } for (let q = 0; q < F.length; q += 4) { const i = F[q]; bad[i] = 0; o[i * 4] = F[q + 1]; o[i * 4 + 1] = F[q + 2]; o[i * 4 + 2] = F[q + 3]; } L = N; } this.calm(px, wp, o); return o;
  }
  // Крутые склоны: крапины раскраски сверху растягиваются по стене полосами, поэтому там средний цвет скалы вокруг (снег и трава не подмешиваются)
  calm(px, wp, o) {
    const { ts, size, half } = this; for (let j = 7; j < ts - 7; j++) for (let i = 7; i < ts - 7; i++) { const q = (j * ts + i) * 4; if (wp[q + 2] < 90) continue; const k = smooth(.35, .8, this.slopeAt((i + .5) / ts * size - half, (j + .5) / ts * size - half)); if (!k) continue;
      let r = 0, g = 0, b = 0, n = 0; for (let v = -6; v <= 6; v += 2) for (let u = -6; u <= 6; u += 2) { const p = q + (v * ts + u) * 4; if (wp[p + 2] < 90 || Math.abs(px[p + 1] - px[q + 1]) > 70) continue; r += px[p]; g += px[p + 1]; b += px[p + 2]; n++; } for (const [d, c] of [[0, r], [1, g], [2, b]]) o[q + d] = px[q + d] + (c / n - px[q + d]) * k; }
  }
  // Поле расстояний до линии воды: каждый узел помнит ближайшую точку берега, два прохода туда и обратно
  coast() {
    const { nv, H, st } = this, N = nv * nv, X = new Float32Array(N).fill(1e4), Z = new Float32Array(N).fill(1e4), D = this.D = new Float32Array(N).fill(1e8), put = (k, i, j, x, z) => { const d = (x - i) ** 2 + (z - j) ** 2; if (d < D[k]) { D[k] = d; X[k] = x; Z[k] = z; } };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nv; i++) { const k = j * nv + i, h = H[k]; for (const [a, b] of [[1, 0], [0, 1]]) { if (i + a >= nv || j + b >= nv) continue; const q = k + a + b * nv, g = H[q]; if (h > 0 === g > 0) continue; const t = h / (h - g); put(k, i, j, i + a * t, j + b * t); put(q, i + a, j + b, i + a * t, j + b * t); } }
    for (let g = 0; g < 2; g++) for (const s of [1, -1]) for (let y = 0; y < nv; y++) for (let x = 0; x < nv; x++) { const j = s > 0 ? y : nv - 1 - y, i = s > 0 ? x : nv - 1 - x, k = j * nv + i; for (const [a, b] of [[-s, 0], [0, -s], [-s, -s], [s, -s]]) { const p = i + a, q = j + b; if (p >= 0 && q >= 0 && p < nv && q < nv && X[q * nv + p] < 9e3) put(k, i, j, X[q * nv + p], Z[q * nv + p]); } }
    for (let k = 0; k < N; k++) D[k] = Math.min(60, Math.sqrt(D[k]) * st) * (H[k] > 0 ? 1 : -1);
  }
  // Мягкая тень под кронами и у подножия камней: list узлы Field
  canopy(list) {
    const { hd, nv, n, st, half } = this, A = new Float32Array(nv * nv); if (!hd) return; for (const q of list) { const t = q.kind === 'oak' ? [2.7, .8] : q.kind === 'pine' ? [2.2, .85] : q.kind === 'palm' ? [1.9, .45] : [1.7, .5], R = t[0] * q.s, i0 = Math.max(0, Math.ceil((q.x - R + half) / st)), i1 = Math.min(n, Math.floor((q.x + R + half) / st)), j0 = Math.max(0, Math.ceil((q.z - R + half) / st)), j1 = Math.min(n, Math.floor((q.z + R + half) / st)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(i * st - half - q.x, j * st - half - q.z) / R, a = t[1] * (1 - smooth(.25, 1, d)), k = j * nv + i; A[k] = 1 - (1 - A[k]) * (1 - a); } }
    for (let k = 0; k < A.length; k++) hd[k * 4 + 2] = THREE.DataUtils.toHalfFloat(A[k]); this.hTex.needsUpdate = true;
  }
  material() {
    // Строки #include остаются на месте, а position ниже значит точку рельефа: локации дописывают сюда своё (лава Пепельного острова)
    initNatureTex(); const m = new THREE.MeshLambertMaterial(), to = m.to = new THREE.Vector4(0, 0, this.n, this.st), own = { uHt: { value: this.hTex }, uTo: { value: to }, uMap: { value: this.map }, uW: { value: this.wmap }, uGr: { value: groundTex() }, uDirt: { value: this.dirtC }, uSz: { value: this.size } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, own);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec2 edge;uniform sampler2D uHt;uniform vec4 uTo;varying vec3 vW,vNw;varying vec2 vAo;${G_CLOUD}
        float hA(ivec2 p){return texelFetch(uHt,clamp(p,ivec2(0),ivec2(int(uTo.z))),0).r;}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          ivec2 gi=clamp(ivec2(floor(position.xz+uTo.xy+.5)),ivec2(0),ivec2(int(uTo.z))),ge=ivec2(edge); vec4 h0=texelFetch(uHt,gi,0);
          objectNormal=normalize(vec3(hA(gi-ivec2(1,0))-hA(gi+ivec2(1,0)),2.*uTo.w,hA(gi-ivec2(0,1))-hA(gi+ivec2(0,1))));
          vec3 tp=vec3(float(gi.x)*uTo.w-uTo.z*uTo.w*.5,(ge.x+ge.y)>0?.5*(hA(gi-ge)+hA(gi+ge)):h0.r,float(gi.y)*uTo.w-uTo.z*uTo.w*.5);`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed=tp;vW=tp;vNw=objectNormal;vAo=vec2(h0.b,cloudSh(tp.xz));
          #define position tp`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW,vNw;varying vec2 vAo;uniform sampler2D uMap,uW,uNz,uGr;uniform vec3 uDirt;uniform float uSz,uTime,uWet;${G_RAIN}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 q=vW.xz,tv=q/uSz+.5; vec3 nn=normalize(vNw); vec4 n1=texture2D(uNz,q*.13),n2=texture2D(uNz,q*.47+.31),g1=texture2D(uGr,q*.3),g2=texture2D(uGr,mat2(.8,.6,-.6,.8)*q*.071);
        vec2 wp=((n1.rg-.5)*1.5+(n2.rg-.5)*.9)/uSz; vec3 c=texture2D(uMap,tv+wp).rgb; vec4 w=texture2D(uW,tv+wp*.8); float gs=smoothstep(.22,.8,g1.r);
        // трава: штрихи, куртины, тёплые кончики
        vec3 gc=c*mix(vec3(.68,.82,.82),vec3(1.16,1.10,.90),gs)*(.86+g2.r*.30);
        // песок и пыль: рябь, песчинки
        vec3 sc=c*(.80+g1.b*.42)*(.93+n1.b*.14); float land=clamp(w.r+w.g+w.b+w.a,0.,1.),sa=clamp(w.g+(1.-land),0.,1.); sa=smoothstep(.3,.7,sa+(n2.g-.5)*.4+(g1.r-.5)*-.3);
        vec3 col=mix(gc,sc,sa);
        // тропа: рваный край, под травой тень, местами камешки
        float dw=smoothstep(.34,.58,w.a*1.08+(n2.b-.5)*.75-(gs-.5)*.28),pb=smoothstep(.22,.5,g1.g)*smoothstep(.52,.66,n1.a+(n2.a-.5)*.3); vec3 dc=uDirt*(.76+g2.b*.18+(n1.a-.5)*.45+(n2.b-.5)*.30)*mix(1.,.86,smoothstep(.75,.4,w.a)); dc=mix(dc,vec3(.44,.40,.38)*(.42+g1.g*.85),pb*.85);
        col=mix(col*(1.-.28*smoothstep(.02,.36,w.a)),dc,dw);
        // скала: пологие уступы по высоте, крупные сколы с трёх сторон, поэтому ничего не тянется; снег и мох ложатся гладко
        float rk=smoothstep(.22,.62,w.b+(n2.r-.5)*.5+(n1.g-.5)*.3); if(rk>.01){ vec3 b=nn*nn;b*=b;b/=b.x+b.y+b.z; vec2 ks=vec2(.075,.13); float ra=texture2D(uGr,q*.11).a*b.y+texture2D(uGr,vW.zy*ks).a*b.x+texture2D(uGr,vW.xy*ks+.4).a*b.z; ra=max(ra,.30+n1.b*.16);
          float steep=smoothstep(.95,.78,nn.y),ly=vW.y*.62+(texture2D(uNz,q*.023+vW.y*.006).r-.5)*2.6+(ra-.6)*.55+(n1.r-.5)*.22,L=fract(ly),e=fwidth(ly)*1.2,hs=fract(sin(floor(ly)*12.9898)*43758.5),lip=smoothstep(.72,1.,L)*(1.-smoothstep(1.-e,1.,L)),und=1.-smoothstep(0.,.42,L);
          float soft=max(smoothstep(.42,.62,min(c.r,min(c.g,c.b))),smoothstep(.0,.07,c.g-max(c.r,c.b)*1.04)); vec3 rc=c*(.56+ra*.82)*mix(1.,(.90+hs*.20)*(1.-.40*und)*(1.+.30*lip),steep)*mix(vec3(.84,.88,1.05),vec3(1.12,1.03,.92),clamp(ra*1.3-.25,0.,1.));
          rc=mix(rc,c*mix(vec3(.80,.88,1.02),vec3(1.05,1.05,1.03),smoothstep(.3,.7,n1.a*.6+n2.b*.4)),soft*(1.-steep*.75)); col=mix(col,rc,rk); }
        col*=1.-vAo.x*vec3(.50,.42,.34);
        // мокрый песок у воды и сырая земля в дождь
        float hw=vW.y+(n1.r-.5)*.22,ws=smoothstep(.40,.13,hw)*sa,rain=uWet*(1.-smoothstep(-.1,-.3,vW.y)); col*=1.-.36*ws; col*=1.-rain*mix(.26,.50,clamp(dw+sa+rk,0.,1.));
        // блики света на дне
        if(vW.y<.05){ vec2 k1=texture2D(uNz,q*.21+uTime*vec2(.017,.011)).rg,k2=texture2D(uNz,q*.17-uTime*vec2(.013,.019)).ba; float ca=1.-abs(k1.x+k2.x-1.)*3.4,cb=1.-abs(k1.y+k2.y-1.)*3.4; col*=1.+smoothstep(.45,1.,max(ca,cb))*smoothstep(.0,-.35,vW.y)*smoothstep(-5.,-1.2,vW.y)*.75; }
        diffuseColor.rgb=col;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if(rain>.02||ws>.02){ vec3 V=normalize(cameraPosition-vW); float pu=rain*smoothstep(.50,.62,n1.r*.5+n1.b*.5+dw*.10-w.b*.3)*smoothstep(.93,.985,nn.y)*mix(.10,1.,clamp(dw+sa,0.,1.)),fr=pow(1.-max(V.y,0.),3.),rr=pu>.05?ripples(q,uTime)*uRain:0.; float k=max(pu,ws*.42);
          vec3 rf=mix(uFogC*.62,uFogS*.9,pow(max(dot(reflect(-V,vec3(0.,1.,0.)),uSunDir),0.),8.)*.6); diffuseColor.rgb*=1.-pu*.35; totalEmissiveRadiance+=rf*k*(.10+fr*.75)+uFogC*rr*pu*.30; }`)
        .replace('#include <lights_fragment_begin>', sunBy('vAo.y'));
    }; return m;
  }
}
