// Мелкая живность острова: чайки, стайки птиц, бабочки, светлячки, рыбы, крабы. Игру не трогает, только украшает.
// Каждый вид рисуется одним вызовом: место и курс считает процессор (их несколько десятков), крылья, лапки и хвосты качает шейдер
import { THREE, G, U, FOG, clamp, damp, smooth, rng, rand, pick, dist2, geo, p, merge } from './core.js';
import { G_CLOUD, G_SHV, G_LIT, OUT, litUniforms, initNatureTex } from './nature-mat.js';
import { view, seen } from './nature-view.js';
import { spark } from './fx.js';
import { env } from './sky.js';

const PI = Math.PI, TAU = PI * 2, W = '#ffffff';
// Детали с метками: [[p(...), ...], (x, y, z) => [a, b, c]]: по a и b шейдер знает, что двигать, c = доля оттенка экземпляра
const body = L => { const g = merge(L.flatMap(q => q[0])), P = g.attributes.position, A = new Float32Array(P.count * 3); let i = 0; for (const [Q, f] of L) for (const k of Q) for (let n = k.attributes.position.count; n--; i++) { const [a, b, c = 1] = f ? f(P.getX(i), P.getY(i), P.getZ(i)) : [0, 0]; A.set([a, b, c], i * 3); } g.setAttribute('tag', new THREE.BufferAttribute(A, 3)); g.deleteAttribute('sway'); return g; };
// Плоская деталь из ряда точек [x, y, z] веером, c: цвет каждой точки
const fan = (P, C) => { const g = new THREE.BufferGeometry(), a = [], c = [], q = new THREE.Color(); for (let i = 1; i < P.length - 1; i++) for (const k of [0, i, i + 1]) { a.push(...P[k]); q.set(Array.isArray(C) ? C[k] : C); c.push(q.r, q.g, q.b, 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); g.setAttribute('sway', new THREE.Float32BufferAttribute(new Float32Array(a.length / 3), 1)); return g; };
const GEO = [
  // птица клювом по +z, размах 1.4 м; метка крыла: доля размаха со знаком
  () => { const ws = s => { const K = [[0, .12, -.14], [.36, .15, -.13], [.72, .06, -.14], [1, -.13, -.17]], L = []; for (let i = 0; i < 3; i++) { const [k0, a0, b0] = K[i], [k1, a1, b1] = K[i + 1], c = i < 2 ? '#c2ccd6' : '#59616b', e = i < 1 ? '#c2ccd6' : i < 2 ? '#8a939e' : '#1c2026'; L.push(fan([[k0 * s, 0, a0], [k0 * s, 0, b0], [k1 * s, 0, b1], [k1 * s, 0, a1]], [c, '#e8edf2', i > 1 ? '#1c2026' : '#d5dce4', e])); } return L; };
    return body([[[p(geo.sph(.5, 6, 5), W, [0, 0, 0], [0, 0, 0], [.21, .21, .56])], (x, y) => [0, 0, y > -.012 ? 1 : .12]], [[p(geo.sph(.092, 6, 4), W, [0, .066, .28])], (x, y) => [0, 1, y > .04 ? 1 : .3]], [[p(geo.cone(.03, .13, 4), '#ff9a2a', [0, .045, .40], [PI / 2, 0, 0]), ...[-1, 1].map(s => p(geo.oct(.02), '#14161c', [s * .064, .086, .325]))], () => [0, 1, 0]], [[fan([[0, .03, -.18], [-.10, .02, -.45], [0, .035, -.49], [.10, .02, -.45]], ['#cfd6dd', '#cfd6dd', '#9aa4ae', '#cfd6dd'])], () => [0, 0, 1]], [[...ws(1), ...ws(-1)], x => [x, 0, 1]]]); },
  // бабочка: крыло складывается вокруг оси z
  () => body([[[...[1, -1].flatMap(s => [fan([[0, 0, 0], [s * .10, 0, .115], [s * .135, 0, .06], [s * .085, 0, -.01]], [W, '#2a2024', '#2a2024', W]), fan([[0, 0, 0], [s * .085, 0, -.01], [s * .09, 0, -.07], [s * .04, 0, -.10]], [W, W, '#2a2024', '#fff2c8'])]), p(geo.cone(.012, .14, 3), '#2a2024', [0, 0, 0], [PI / 2, 0, 0])]]]),
  // рыба: метка растёт к хвосту
  () => body([[[p(geo.sph(.5, 7, 6), '#8fa0b0', [0, 0, 0], [0, 0, 0], [.16, .26, .72], { top: W }), fan([[0, .0, -.30], [0, .15, -.52], [0, .02, -.46], [0, -.13, -.52]], [W, '#ffd9a0', W, '#ffd9a0']), fan([[0, .10, .12], [0, .20, -.10], [0, .09, -.18]], '#ffd9a0'), ...[-1, 1].map(s => p(geo.oct(.02), '#10141c', [s * .058, .03, .25]))], (x, y, z) => [clamp(.3 - z) / .8, 0]]]),
  // краб: лапки с номером, кончик лапки шагает; клешни с отрицательной меткой
  () => body([
    [[p(geo.sph(.5, 9, 6), '#b83418', [0, .15, 0], [0, 0, 0], [.46, .22, .33], { top: '#ff7a45' }), ...[-1, 1].flatMap(s => [p(geo.cyl(.012, .014, .09, 4), '#d8502c', [s * .06, .27, .12]), p(geo.sph(.028, 5, 4), '#15131a', [s * .06, .32, .125])])]],
    [[-1, 1].flatMap(s => [p(geo.cyl(.03, .035, .16, 5), '#c23e20', [s * .22, .13, .13], [.6, 0, -s]), p(geo.sph(.5, 6, 5), '#c8401f', [s * .27, .17, .25], [0, s * -.35, 0], [.13, .12, .2], { top: '#ff8a55' }), p(geo.cone(.035, .13, 4), '#ffd9b8', [s * .235, .19, .355], [PI / 2, 0, 0])]), () => [-1, 0]],
    ...[-1, 1].flatMap(s => [-.1, 0, .1].map((z, i) => [[fan([[s * .19, .15, z - .02], [s * .19, .15, z + .03], [s * .34, .17, z * 1.7 + .015], [s * .34, .17, z * 1.7 - .015]], '#d04a28'), fan([[s * .34, .17, z * 1.7 - .018], [s * .34, .17, z * 1.7 + .018], [s * .43, 0, z * 2.2]], '#9c2f16')], x => [i * 2 + (s > 0 ? 1 : 2), Math.abs(x) > .3 ? 1 : .3]])),
  ]),
];
// ip: место и размер; ir: курс, наклон носа, крен, фаза; ic: цвет и состояние (птица: размах взмаха, −1 крылья сложены; краб: бежит)
const POSE = `attribute vec4 ip,ir,ic;attribute vec3 tag;uniform float uK,uTime;
void pose(out vec3 w,out vec3 n){ vec3 p=position;n=normal; float k=abs(tag.x),sd=sign(tag.x);
  if(uK<.5){ float sm=1.-step(.58,ip.w); vec3 fat=vec3(1.+.3*sm,1.+.3*sm,1.-.3*sm); if(k<=.0005) p*=fat; else { float fo=max(-ic.a,0.),am=max(ic.a,0.),an=sin(ir.w-k*.9)*am*.95*(.35+.65*k)+.14+.10*k; vec3 q=vec3(sd*(.06+k*.64*cos(an)),.02+k*.64*sin(an),p.z),f=vec3(sd*(.112-.05*k),.075-.045*k+p.z*.25*(1.-k),.10-k*.48+p.z*.46*(1.-k*.7))*fat; p=mix(q,f,fo); n=normalize(mix(vec3(-sd*sin(an),cos(an),0.),vec3(sd,.5,0.),fo)); } }
  else if(uK<1.5){ float an=abs(sin(ir.w))*1.45-.12; k=abs(p.x);sd=sign(p.x); p.x=sd*k*cos(an);p.y+=k*sin(an); n=vec3(-sd*sin(an),cos(an),0.); }
  else if(uK<2.5) p.x+=sin(ir.w+p.z*5.5)*(.015+.11*tag.x*tag.x);
  else if(tag.x>.5){ float t=ir.w+tag.x*2.6; p.y+=max(0.,sin(t))*.10*tag.y*ic.a; p.x+=cos(t)*.07*tag.y*ic.a; } else if(tag.x<-.5) p.y+=(sin(uTime*2.2+ir.w*.1+sign(p.x)*1.4)*.03+.04)*(1.+ic.a);
  float c=cos(ir.z),s=sin(ir.z); mat2 m=mat2(c,s,-s,c); p.xy=m*p.xy;n.xy=m*n.xy; c=cos(ir.y);s=sin(ir.y);m=mat2(c,-s,s,c); p.yz=m*p.yz;n.yz=m*n.yz; c=cos(ir.x);s=sin(ir.x);m=mat2(c,-s,s,c); p.xz=m*p.xz;n.xz=m*n.xz; w=ip.xyz+p*ip.w; }`;
class Swarm {
  constructor(name, k, max, cast) {
    const src = GEO[k](), g = new THREE.InstancedBufferGeometry(); for (const a in src.attributes) g.setAttribute(a, src.attributes[a]); for (const a of ['ip', 'ir', 'ic']) { const q = this[a] = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(a, q); } g.instanceCount = 0;
    const o = this.o = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...litUniforms(), uK: { value: k } }, lights: true, vertexColors: true, side: THREE.DoubleSide, vertexShader: `#include <common>
      ${POSE}${G_CLOUD}${G_SHV}${G_LIT}varying vec3 vC,vP;
      void main(){ vec3 w,N;pose(w,N); vec3 V=normalize(cameraPosition-w); if(dot(N,V)<0.) N=-N; float sh=cloudSh(ip.xz)*sunSh(ip.xyz+vec3(0.,.25,0.),1.5); vC=color.rgb*mix(vec3(1.),ic.rgb,tag.z)*litAt(w,N,.45,sh)*(uK>.5&&uK<1.5?1.35:1.); vP=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `varying vec3 vC,vP;${FOG}\nvoid main(){gl_FragColor=vec4(applyFog(vC,vP-cameraPosition,cameraPosition.y),1.);${OUT}}` }));
    o.name = 'живность:' + name; o.frustumCulled = false; o.receiveShadow = true; o.visible = false; this.max = max; this.n = 0; zone.group.add(o);
    if (cast) { o.castShadow = true; o.customDepthMaterial = new THREE.ShaderMaterial({ uniforms: { uK: { value: k }, uTime: U.uTime }, side: THREE.DoubleSide, vertexShader: `#include <common>\n${POSE}varying vec2 z;void main(){vec3 w,N;pose(w,N);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);z=gl_Position.zw;}`, fragmentShader: '#include <common>\n#include <packing>\nvarying vec2 z;void main(){gl_FragColor=packDepthToRGBA(.5*z.x/z.y+.5);}' }); }
  }
  add(x, y, z, s, yaw, pitch, roll, ph, c, st) { const i = this.n * 4; if (this.n >= this.max || s < .01) return; this.n++; const { ip: { array: a }, ir: { array: b }, ic: { array: d } } = this; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = s; b[i] = yaw; b[i + 1] = pitch; b[i + 2] = roll; b[i + 3] = ph; d[i] = c.r; d[i + 1] = c.g; d[i + 2] = c.b; d[i + 3] = st; }
  end() { const { o, n } = this; o.visible = n > 0; o.geometry.instanceCount = n; if (n) for (const k of ['ip', 'ir', 'ic']) { const a = this[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } this.n = 0; }
}

let zone = null, T, birds, flies, fish, crabs, glow, gu, coast, flocks, shoals, holes, gulls, jump = { t: 6 }; const C = (...a) => a.map(c => new THREE.Color(c));
const GULL = C('#ffffff', '#f2f6fa', '#e6ebf0'), SMALL = [C('#5aa0e8', '#6fb2f0', '#4a8ad8'), C('#ff9a5a', '#e87a42', '#d8a070'), C('#ffd84a', '#f2c23a', '#c9d85a'), C('#c89a6a', '#b0855a', '#dab48a')], WING = C('#ff9a2a', '#ffd23a', '#6ab8ff', '#ff6a8a', '#ffffff', '#b48cff'), SCALE = C('#ff8a3a', '#ffb03a', '#5ab8ff', '#e8f0f8', '#ff6a5a');
// Зовёт isle.build() в самом конце: ищем берег, поляны, мелководье
export function initLife(z) {
  zone = z; T = z.terrain; const r = rng(55), H = T.half, apart = (L, x, q, d) => L.every(o => dist2(o.x, o.z, x, q) > d), pois = [...Object.values(z.places), ...Object.values(z.spawns)], free = (x, q, d) => { let ok = pois.every(o => dist2(o[0], o[1], x, q) > d + 5); if (ok) z.colliders.near(x, q, d, o => { if (dist2(o.x, o.z, x, q) < d + (o.r ?? 2)) ok = false; }); if (ok) z.field.near(x, q, d + 1, n => { if (n.alive && dist2(n.x, n.z, x, q) < d) ok = false; }); return ok; };
  coast = []; flocks = []; shoals = []; holes = [];
  for (let i = 0; i < 9000; i++) { const x = (r() * 2 - 1) * (H - 8), q = (r() * 2 - 1) * (H - 8), h = T.heightAt(x, q), s = T.shoreAt(x, q); if (s < -14) continue;
    if (s < 0) { if (s > -11 && s < -3 && h < -.65 && h > -2.4 && apart(shoals, x, q, 13)) shoals.push({ x, z: q, r: 1.6 + r() * 1.4, F: Array.from({ length: 7 }, () => ({ a: r() * TAU, k: r(), v: .5 + r() * .5, c: pick(SCALE), ph: r() * 9 })) }); continue; }
    if (s < 2.5 && apart(coast, x, q, 15)) coast.push({ x, z: q }); if (h > .16 && h < .8 && s < 8 && apart(holes, x, q, 4.5)) holes.push({ x, z: q });
    const beach = h > .45 && h < 1.25; if (!beach && (h < 2 || h > 9 || T.slopeAt(x, q) > .4 || T.mask(x, q, h, .1) > .4) || !apart(flocks, x, q, 19) || !free(x, q, 2.6)) continue; const set = beach ? GULL : pick(SMALL); flocks.push({ x, z: q, beach, set, st: 0, t: 0, s: beach ? .72 : .46, B: Array.from({ length: 4 + r() * 4 | 0 }, () => ({ k: r(), c: pick(set) })) }); }
  for (const f of flocks) settle(f); birds = new Swarm('птицы', 0, 90, true); flies = new Swarm('бабочки', 1, 16); fish = new Swarm('рыбы', 2, 24); crabs = new Swarm('крабы', 3, 8, true);
  gulls = [[3.6, 13, 6, .5], [10.5, 19, 7, .36]].map(([h, R, n, w], j) => ({ h, R, w, x: 1e3, z: 0, t: 0, j, B: Array.from({ length: n }, () => ({ a: r() * TAU, k: r(), v: .8 + r() * .4, d: r() < .75 ? 1 : -1, c: pick(GULL) })) }));
  flies.L = Array.from({ length: 14 }, (_, i) => ({ x: 1e3, y: 0, z: 0, t: 0, ph: r() * 9, k: r(), c: WING[i % WING.length], a: 0 })); crabs.L = Array.from({ length: 7 }, () => ({ x: 1e3, z: 0, yaw: r() * 6, t: 0, ph: r() * 9, up: 0, run: 0, s: .8 + r() * .45, d: 1 })); glowInit(); z.life = { coast, flocks, shoals, holes };
}
const settle = f => { f.st = 0; f.t = 0; for (const b of f.B) { const a = rand(TAU), d = Math.sqrt(Math.random()) * 2; b.x = f.x + Math.sin(a) * d; b.z = f.z + Math.cos(a) * d; b.y = T.heightAt(b.x, b.z); b.yaw = rand(TAU); b.t = rand(2); b.act = 0; b.ph = rand(9); } };

// Светлячки ночью, пух и пыльца днём: огоньки вокруг камеры, только над травой
function glowInit() {
  const N = 120, r = rng(9), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('k', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N * 4 }, () => r()), 4)); g.instanceCount = N;
  gu = { uHt: { value: T.hTex }, uSz: { value: T.size }, uNc: { value: T.n }, uN: { value: 0 }, uA: { value: 0 }, uF: { value: new THREE.Vector2() }, uCol: { value: new THREE.Color() } };
  glow = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, ...gu }, vertexShader: `attribute vec4 k;uniform sampler2D uHt;uniform float uTime,uSz,uNc,uN,uA;uniform vec2 uF;varying vec2 v;varying float a;
    void main(){ v=position.xy; const float B=30.; float t=uTime*(.25+k.z*.3)+k.w*40.; vec2 o=k.xy*B+vec2(sin(t)+sin(t*.43+2.)*1.6,cos(t*.8)+sin(t*.37)*1.6)*mix(.9,1.2,uN)+uTime*vec2(.35,.2)*(1.-uN); vec2 q=mod(o-uF+B*.5,B)-B*.5+uF; vec4 h=texture2D(uHt,((q/uSz+.5)*uNc+.5)/(uNc+1.));
      float y=h.r+mix(.4+k.z*2.6,.35+k.z*1.5+sin(t*1.7)*.3,uN); vec3 w=vec3(q.x,y,q.y); float bl=mix(.35+.4*sin(t*2.)*k.w,pow(max(sin(uTime*(.7+k.z*.9)+k.x*50.),0.),2.),uN); float e=distance(q,uF)/(B*.5);
      a=bl*uA*smoothstep(1.,.7,e)*smoothstep(1.3,1.8,h.r)*step(k.w,mix(.45,.42+h.b*.9+h.g*.25,uN)); if(a<.01){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec4 m=viewMatrix*vec4(w,1.); m.xy+=position.xy*mix(.028+k.z*.025,.24,uN); gl_Position=projectionMatrix*m; }`,
    fragmentShader: `varying vec2 v;varying float a;uniform vec3 uCol;uniform float uN;void main(){ float r=length(v); if(r>1.) discard; float g=mix(smoothstep(1.,.3,r),exp(-r*r*70.)*3.2+pow(1.-r,2.6)*.42,uN); gl_FragColor=vec4(uCol*g*a,1.);${OUT}}` }));
  glow.name = 'живность:огоньки'; glow.frustumCulled = false; glow.renderOrder = 6; glow.visible = false; zone.group.add(glow);
}

const flower = (x, z) => { for (let i = 0; i < 9; i++) { const a = rand(TAU), d = rand(3, 15), c = zone.field.cells.get(Math.floor((x + Math.sin(a) * d) / 16) * 4096 + Math.floor((z + Math.cos(a) * d) / 16)); if (!c) continue; for (let k = 0; k < 6; k++) { const n = c.L[Math.random() * c.L.length | 0]; if (n.look === 'flower' && dist2(n.x, n.z, x, z) < 17) return n; } } };
export function updateLife(dt, time, P) {
  if (!birds || !(dt > 0)) return; P ||= view; const fx = view.x + view.fx * 9, fz = view.z + view.fz * 9, day = 1 - env.night, dry = 1 - clamp(env.rain * 1.4), hv = P.v || 0, few = G.low ? .6 : 1, flying = smooth(.25, .7, day);
  // чайки: одна стая низко над водой, другая высоко
  if (flying > .01) for (const g of gulls) {
    if ((g.t -= dt) < 0) { g.t = 1.5; let b, m = 1e9; for (const c of coast) { if (g.j && dist2(c.x, c.z, gulls[0].tx ?? 1e3, gulls[0].tz) < 26) continue; const d = dist2(c.x, c.z, fx, fz); if (d < m) { m = d; b = c; } } g.on = m < 80; if (b) { g.tx = b.x; g.tz = b.z; if (dist2(g.x, g.z, fx, fz) > 100) { g.x = b.x; g.z = b.z; } } }
    if (!g.on) continue; const d = dist2(g.x, g.z, g.tx, g.tz), k = Math.min(1, dt * 6 / (d || 1)); g.x += (g.tx - g.x) * k; g.z += (g.tz - g.z) * k;
    for (let i = 0; i < g.B.length * few; i++) { const b = g.B[i]; b.a += dt * g.w * b.v * b.d; const R = g.R * (.5 + b.k * .6), x = g.x + Math.cos(b.a) * R * 1.35, z = g.z + Math.sin(b.a) * R, am = smooth(-.2, .6, Math.sin(time * .5 + b.k * 30)); b.y = damp(b.y ?? g.h, Math.max(g.h + Math.sin(time * .4 + b.k * 9) * 1.2, T.heightAt(x, z) + 2.6 + b.k), 1.2, dt); birds.add(x, b.y, z, (.85 + b.k * .3) * flying, Math.atan2(-Math.sin(b.a) * 1.35 * b.d, Math.cos(b.a) * b.d), .05, .42 * b.d, time * (6.5 + b.k * 2) + b.k * 20, b.c, .12 + am * .75); }
  }
  // стайки на земле: клюют, прыгают, а от бегущего героя взлетают
  if (flying > .01) for (const f of flocks) {
    const d = dist2(f.x, f.z, fx, fz); if (f.st === 2) { if (d > 40 || (f.t -= dt) < 0 && d > 24 && !seen(f.x, 2, f.z, 5)) settle(f); continue; } if (d > 46) { if (f.st) f.st = 2; continue; }
    if (!f.st && !seen(f.x, f.B[0].y, f.z, 3.5)) continue;
    if (!f.st && !G.title && dist2(f.x, f.z, P.x, P.z) < 4.2 + Math.min(4.5, hv * .6)) { f.st = 1; f.t = 0; for (const b of f.B) { const a = Math.atan2(b.x - P.x, b.z - P.z) + rand(-.55, .55), v = rand(4.5, 7); b.vx = Math.sin(a) * v; b.vz = Math.cos(a) * v; b.vy = rand(2.8, 4.4); b.dl = rand(.3); } for (let i = 0; i < 5; i++) spark(f.x + rand(-1, 1), T.heightAt(f.x, f.z) + .3, f.z + rand(-1, 1), f.beach ? '#fff7e0' : '#dfe8b0', { v: 1, up: 1, s: .13, l: .8 }); }
    if (f.st && (f.t += dt) > 4.6) { f.st = 2; f.t = 30; continue; }
    for (let i = 0; i < f.B.length * few; i++) { const b = f.B[i], S = f.s * (.85 + b.k * .3) * flying;
      if (f.st && f.t > b.dl) { b.vy = damp(b.vy, 1.1, .9, dt); b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; const w = f.beach ? 17 : 34; if (seen(b.x, b.y, b.z, 1.2)) birds.add(b.x, b.y, b.z, S * smooth(4.6, 3.6, f.t), Math.atan2(b.vx, b.vz) + Math.sin(time * 1.7 + b.k * 9) * .2, .3, Math.sin(time * 2.3 + b.k * 7) * .3, time * w + b.k * 9, b.c, smooth(0, .15, f.t - b.dl)); continue; }
      if ((b.t -= dt) < 0) { b.act = Math.random() < .55 ? 1 : 2; b.t = b.act === 1 ? rand(.5, 1.6) : .28; if (b.act === 2) { b.yaw += rand(-1.3, 1.3); if (dist2(b.x, b.z, f.x, f.z) > 2.2) b.yaw = Math.atan2(f.x - b.x, f.z - b.z); } } let y = 0, pt = -.08; if (b.act === 1) pt = -.55 * Math.max(0, Math.sin(b.t * 9)) - .05; else if (b.act === 2) { y = Math.sin(b.t / .28 * PI) * .16; b.x += Math.sin(b.yaw) * dt * 1.6; b.z += Math.cos(b.yaw) * dt * 1.6; if (b.t < dt * 1.5) { b.act = 0; b.t = rand(.4, 2.5); } }
      b.y = T.heightAt(b.x, b.z); birds.add(b.x, b.y + S * .13 + y, b.z, S, b.yaw, pt, 0, 0, b.c, -1); } }
  birds.end();
  // бабочки перелетают с цветка на цветок
  const fl = smooth(.55, .9, day) * dry; if (fl > .02) for (let i = 0; i < flies.L.length * few; i++) { const b = flies.L[i]; if (dist2(b.x, b.z, fx, fz) > 19) { const n = flower(fx, fz); if (!n) continue; b.x = n.x; b.z = n.z; b.y = n.y + .8; b.hx = n.x; b.hz = n.z; b.t = rand(3); b.a = 0; }
    if ((b.t -= dt) < 0) { b.t = rand(1.5, 5); const c = zone.field.cells.get(Math.floor(b.x / 16) * 4096 + Math.floor(b.z / 16)); for (let k = 0; c && k < 8; k++) { const n = c.L[Math.random() * c.L.length | 0]; if (n.look === 'flower' && dist2(n.x, n.z, b.x, b.z) < 7) { b.hx = n.x; b.hz = n.z; break; } } }
    b.a = Math.min(1, b.a + dt); const s1 = time * 1.3 + b.ph, tx = b.hx + Math.sin(s1) * .7 + Math.sin(s1 * 2.3) * .35, tz = b.hz + Math.cos(s1 * 1.2) * .7 + Math.sin(s1 * 1.9) * .35, near = dist2(b.x, b.z, P.x, P.z), sc = clamp(1.5 - near) * 2.4, dx = tx - b.x + (b.x - P.x) * sc, dz = tz - b.z + (b.z - P.z) * sc, l = Math.hypot(dx, dz) || 1, v = Math.min(l * 1.6, 1.7 + sc); b.x += dx / l * v * dt; b.z += dz / l * v * dt; b.y = damp(b.y, T.heightAt(b.x, b.z) + .55 + b.k * .5 + Math.sin(time * 3.1 + b.ph) * .16 + sc * .4, 4, dt); b.yaw = Math.atan2(dx, dz);
    flies.add(b.x, b.y + Math.sin(time * 11 + b.ph) * .035, b.z, (1.05 + b.k * .55) * fl * b.a, b.yaw, .25, 0, time * (11 + b.k * 5) + b.ph, b.c, 0); }
  flies.end();
  // рыбы ходят стайками на мелководье, от героя прячутся глубже; иногда одна выпрыгивает
  { let c = 0, J = null; for (const s of shoals) { if (c >= 3 * few || dist2(s.x, s.z, fx, fz) > 30) continue; c++; const scare = smooth(5, 2, dist2(s.x, s.z, P.x, P.z)) * (hv > .5 ? 1 : .4); s.b = damp(s.b || 0, scare, scare > (s.b || 0) ? 6 : .7, dt); J ||= s;
      for (const f of s.F) { f.a += dt * f.v * (1 + s.b * 3.5); const R = s.r * (.55 + f.k * .7) * (1 + s.b * .7), wob = Math.sin(f.a * 2.7 + f.ph) * .3, x = s.x + Math.cos(f.a) * R * 1.3 + wob, z = s.z + Math.sin(f.a) * R + wob, h = T.heightAt(x, z), y = Math.max(h + .12, -.20 - f.k * .30 - s.b * .25); if (h > -.32) continue; fish.add(x, y, z, .62 + f.k * .35, Math.atan2(-Math.sin(f.a) * 1.3 * R + Math.cos(f.a * 2.7 + f.ph) * .8, Math.cos(f.a) * R + Math.cos(f.a * 2.7 + f.ph) * .8), 0, 0, time * (6 + s.b * 14) + f.ph, f.c, 0); } }
    if (!jump.on) { if ((jump.t -= dt) < 0 && J && !G.title) { const a = rand(TAU); jump = { on: 1, u: 0, a, x: J.x + rand(-1, 1), z: J.z + rand(-1, 1), c: pick(SCALE) }; spray(jump.x, jump.z); } } else { const j = jump; j.u += dt / .85; const u = Math.min(1, j.u); fish.add(j.x + Math.sin(j.a) * u * 1.5, -.1 + 4 * u * (1 - u) * .85, j.z + Math.cos(j.a) * u * 1.5, .95, j.a, (.5 - u) * 2.3, 0, time * 26, j.c, 0); if (u >= 1) { spray(j.x + Math.sin(j.a) * 1.5, j.z + Math.cos(j.a) * 1.5); jump = { t: rand(6, 14) }; } } }
  fish.end();
  // крабы бегают боком и зарываются в песок
  for (let i = 0; i < crabs.L.length * few; i++) { const c = crabs.L[i], d = dist2(c.x, c.z, fx, fz); if (d > 24) { const o = holes[Math.random() * holes.length | 0], e = o && dist2(o.x, o.z, fx, fz); if (o && e < 21 && e > 3 && !crabs.L.some(q => dist2(q.x, q.z, o.x, o.z) < 3) && dist2(o.x, o.z, P.x, P.z) > 5) { c.x = o.x; c.z = o.z; c.up = 0; c.run = 0; c.t = rand(.5, 2); } else continue; }
    const hd = dist2(c.x, c.z, P.x, P.z), h = T.heightAt(c.x, c.z); let v = 0; if (hd < 3.4 && c.up > .5 && !c.run) { c.run = 1; c.t = rand(1, 1.7); c.dir = Math.atan2(c.x - P.x, c.z - P.z) + rand(-.5, .5); c.d = Math.random() < .5 ? 1 : -1; }
    c.t -= dt; if (c.run === 1) { v = 3.6; if (h > 1.15 || h < -.15) { c.t = Math.min(c.t, .15); if (h > 1.15) c.dir += dt * 9; } if (c.t < 0) { c.run = hd < 7 ? 2 : 0; c.t = rand(5, 9); } } else if (c.run === 2) { if (c.t < 0 && hd > 6) { c.run = 0; c.t = 1; } } else { if (c.t < 0) { c.t = rand(1.2, 4); c.step = c.step ? 0 : .7; c.d = Math.random() < .5 ? 1 : -1; c.dir = (c.dir ?? 0) + rand(-1.2, 1.2); if (h > .9 || h < .1) c.dir += PI; } v = c.step || 0; }
    c.up = damp(c.up, c.run === 2 ? 0 : 1, c.run === 2 ? 6 : 3, dt); if (c.run === 2 && c.up > .3 && Math.random() < dt * 20) spark(c.x, h + .1, c.z, '#f2dca8', { v: .8, up: 1.2, s: .12, l: .4, g: 5 }); c.x += Math.sin(c.dir || 0) * v * dt; c.z += Math.cos(c.dir || 0) * v * dt; const want = (c.dir || 0) + c.d * PI / 2; let q = (want - c.yaw) % TAU; if (q > PI) q -= TAU; if (q < -PI) q += TAU; c.yaw += q * Math.min(1, dt * 12); c.ph += v * dt * 13;
    if (c.up > .04) crabs.add(c.x, h - (1 - c.up) * .3 * c.s, c.z, c.s, c.yaw, 0, 0, c.ph, WHITE, clamp(v)); }
  crabs.end();
  // огоньки
  const night = smooth(.5, .9, env.night), A = Math.max(night, smooth(.75, 1, day) * .55) * dry * (1 - env.fog * .5); glow.visible = A > .02; if (glow.visible) { gu.uA.value = A; gu.uN.value = night > .01 ? 1 : 0; gu.uF.value.set(fx, fz); glow.geometry.instanceCount = 120 * few; if (night > .01) gu.uCol.value.set('#c8ff5a'); else gu.uCol.value.copy(env.sunColor).multiplyScalar(.5 * env.light); }
}
const WHITE = new THREE.Color(1, 1, 1), spray = (x, z) => { for (let i = 0; i < 9; i++) spark(x, .05, z, '#e8fbff', { v: 1.3, up: 2.4, s: .15, l: .5, g: 9 }); };
