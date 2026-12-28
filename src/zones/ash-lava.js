// Лава Пепельного острова: русла и озёра, шейдер лавы, свечение земли, дым и пар, столбы гейзеров
import { THREE, U, FOG, clamp, lerp, smooth, noise, rng, dist2 } from '../core.js';
import { SIZE, HALF, V, POOL, ISLET, RING, RIVERS } from './ash-map.js';

const cr = (P, i, t, k) => { const a = P[Math.max(0, i - 1)][k], b = P[i][k], c = P[i + 1][k], d = P[Math.min(P.length - 1, i + 2)][k]; return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); };
const run = P => { const L = []; for (let i = 0; i < P.length - 1; i++) { const n = Math.ceil(dist2(P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]) / 1.7); for (let k = 0; k < n; k++) { const t = k / n; L.push([cr(P, i, t, 0), cr(P, i, t, 1), lerp(P[i][2], P[i + 1][2], t), lerp(P[i][3], P[i + 1][3], smooth(0, 1, t))]); } } L.push(P.at(-1)); return L; };

// Карта лавы с шагом в метр: D = расстояние до края (внутри меньше нуля), L = уровень
const N = SIZE + 1, D = new Float32Array(N * N).fill(9), L = new Float32Array(N * N), runs = RIVERS.map(run);
const stamp = (x0, x1, z0, z1, f) => { for (let j = Math.max(0, Math.floor(z0 + HALF)); j <= Math.min(N - 1, z1 + HALF); j++) for (let i = Math.max(0, Math.floor(x0 + HALF)); i <= Math.min(N - 1, x1 + HALF); i++) { const k = j * N + i, q = f(i - HALF, j - HALF); if (q[0] < D[k]) { D[k] = q[0]; L[k] = q[1]; } } };
for (const R of runs) for (let i = 0; i < R.length - 1; i++) { const [ax, az, aw, al] = R[i], [bx, bz, bw, bl] = R[i + 1], dx = bx - ax, dz = bz - az, m = 14; stamp(Math.min(ax, bx) - m, Math.max(ax, bx) + m, Math.min(az, bz) - m, Math.max(az, bz) + m, (x, z) => { const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); return [dist2(x, z, ax + dx * t, az + dz * t) - lerp(aw, bw, t), lerp(al, bl, t)]; }); }
stamp(POOL.x - 20, POOL.x + 20, POOL.z - 20, POOL.z + 20, (x, z) => [dist2(x, z, POOL.x, POOL.z) - POOL.r, POOL.y]);
stamp(V.x - 33, V.x + 33, V.z - 33, V.z + 33, (x, z) => [Math.abs(dist2(x, z, V.x, V.z) - RING.r) - RING.w, RING.y]);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = i - HALF, z = j - HALF; if (D[k] >= 9) { D[k] = 9; continue; } if (dist2(x, z, V.x, V.z) > 24) D[k] += (noise(x * .33 + 5, z * .33 + 11) - .5) * 1.7; D[k] = Math.max(D[k], ISLET.r - dist2(x, z, ISLET.x, ISLET.z)); }
const at = (A, x, z) => { const u = clamp(x + HALF, 0, N - 1.001), v = clamp(z + HALF, 0, N - 1.001), i = u | 0, j = v | 0, fx = u - i, fz = v - j, k = j * N + i; return (A[k] * (1 - fx) + A[k + 1] * fx) * (1 - fz) + (A[k + N] * (1 - fx) + A[k + N + 1] * fx) * fz; };
export const lavaD = (x, z) => at(D, x, z), lavaL = (x, z) => L[Math.round(clamp(z + HALF, 0, N - 1)) * N + Math.round(clamp(x + HALF, 0, N - 1))];

// ---------- бесшовная текстура трещин: r,g = расстояние до шва плит (мелких и крупных), b = шум, a = номер плиты
let cT; export function crackTex() {
  if (cT) return cT; const S = 256, A = new Uint8Array(S * S * 4), r = rng(77), g = Float32Array.from({ length: 4096 }, () => r()), w = (p, s) => (p % s + s) % s, f = t => t * t * (3 - 2 * t);
  const vn = (x, y, s, o) => { x *= s; y *= s; const i = Math.floor(x), j = Math.floor(y), u = f(x - i), v = f(y - j), q = (a, b) => g[w(b, s) * 61 + w(a, s) + o & 4095]; return lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), v); };
  const cell = (x, y, s, o) => { x *= s; y *= s; const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = (w(j + q, s) * s + w(i + p, s)) * 2 + o, d = Math.hypot(i + p + .12 + g[k & 4095] * .76 - x, j + q + .12 + g[k + 1 & 4095] * .76 - y); if (d < a) { b = a; a = d; id = g[k + 900 & 4095]; } else if (d < b) b = d; } return [b - a, id]; };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = i / S, y = j / S, k = (j * S + i) * 4, wx = x + (vn(x, y, 9, 7) - .5) * .07, wy = y + (vn(x, y, 9, 300) - .5) * .07, a = cell(wx, wy, 8, 0), b = cell(wx, wy, 4, 500); A[k] = clamp(a[0] * 1.6) * 255; A[k + 1] = clamp(b[0] * 1.4) * 255; A[k + 2] = (vn(x, y, 4, 11) * .5 + vn(x, y, 9, 23) * .3 + vn(x, y, 21, 37) * .2) * 255; A[k + 3] = a[1] * 255; }
  cT = new THREE.DataTexture(A, S, S); cT.wrapS = cT.wrapT = THREE.RepeatWrapping; cT.magFilter = THREE.LinearFilter; cT.minFilter = THREE.LinearMipmapLinearFilter; cT.generateMipmaps = true; cT.anisotropy = 4; cT.needsUpdate = true; return cT;
}
// Маска земли: r = расстояние до лавы, g = светящиеся трещины, b = сухие трещины, a = жёлтая сера
let mT; export function maskTex(f) { const A = new Uint8Array(N * N * 4), o = [0, 0, 0]; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; f(o, i - HALF, j - HALF, D[k]); A[k * 4] = clamp((D[k] + 4) / 13) * 255; for (let q = 0; q < 3; q++) A[k * 4 + 1 + q] = clamp(o[q]) * 255; } mT = new THREE.DataTexture(A, N, N); mT.magFilter = mT.minFilter = THREE.LinearFilter; mT.needsUpdate = true; return mT; }
const uCalm = { value: 0 }; export const setCalm = v => { uCalm.value = v; }; // 0: вулкан бушует, 1: дракон свободен, лава остывает
const LDG = 'uniform sampler2D uAM,uAC;uniform float uCalm;', LDF = `texture2D(uAM,(q+${HALF}.5)/${N}.)`;

// ---------- земля: поверх общего материала рельефа ложатся плиты, швы, тлеющие трещины и отсвет лавы на берегу
export function ashGround(m) {
  const prev = m.onBeforeCompile; m.customProgramCacheKey = () => 'ash-ground'; m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r); Object.assign(s.uniforms, U, { uAM: { value: mT }, uAC: { value: crackTex() }, uCalm });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAW;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvAW=transformed;');
    const T = /uniform float[^;]*\buTime\b/.test(s.fragmentShader) ? '' : 'uniform float uTime;';
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAW;${T}${LDG}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec2 q=vAW.xz; vec4 am=${LDF},c1=texture2D(uAC,q*.085),c2=texture2D(uAC,q.yx*.21+.37); float ld=am.r*13.-4.;
        float sea=smoothstep(.1,.8,vAW.y),dry=am.b*sea,e=min(c1.r,c2.r*1.5);
        diffuseColor.rgb*=1.+(c1.a-.5)*.3*dry; diffuseColor.rgb*=1.-dry*.62*(1.-smoothstep(.02,.13,e)); diffuseColor.rgb*=1.+dry*.16*smoothstep(.13,.2,e)*(1.-smoothstep(.2,.34,e));
        diffuseColor.rgb*=.9+c2.b*.24;
        float hot=am.g*(1.-uCalm*.85),w1=1.-smoothstep(.0,.05+hot*.1,c1.r),w2=1.-smoothstep(.0,.04+hot*.1,c2.r); float ln=max(w1,w2*.8*step(.35,hot))*smoothstep(.02,.3,hot),pu=.72+.28*sin(uTime*1.6+q.x*.5+q.y*.37);
        diffuseColor.rgb*=1.-smoothstep(.04,.4,hot)*.35*smoothstep(.3,.05,e);
        totalEmissiveRadiance+=mix(vec3(.9,.09,.01),vec3(2.7,.72,.1),ln*ln)*ln*pu;
        float bk=exp(-max(ld,0.)*.95)*sea*(1.-uCalm*.6); totalEmissiveRadiance+=diffuseColor.rgb*vec3(2.3,.55,.12)*bk*(.8+.2*sin(uTime*1.1+q.x*.3)); totalEmissiveRadiance+=vec3(.12,.016,.002)*bk; }`)
      // верх конуса просвечивает сквозь дымку: вулкан виден с любого берега
      .replace('#include <opaque_fragment>', 'vec3 aRaw=outgoingLight;\n#include <opaque_fragment>\n gl_FragColor.rgb=mix(gl_FragColor.rgb,aRaw*.55+uFogC*.12,smoothstep(9.,26.,vAW.y)*.42);');
  }; m.needsUpdate = true;
}

// ---------- лава одним мешем: ленты рек, озеро и кольцо вокруг арены. flow: куда и как быстро течёт
let lavaM;
export function lavaMat() {
  return lavaM ??= new THREE.ShaderMaterial({ uniforms: { ...U, uAM: { value: mT }, uAC: { value: crackTex() }, uCalm },
    vertexShader: 'attribute vec3 flow;varying vec3 w,vF;void main(){vF=flow;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 w,vF;uniform float uTime;${LDG}${FOG}
    void main(){ vec2 q=w.xz; float ld=${LDF}.r*13.-4.,T=3.2,n0=texture2D(uAC,q*.021).b,ph=fract(uTime/T+n0*.7),p2=fract(ph+.5),k=abs(2.*ph-1.);
      vec2 f=vF.xy*T; vec4 a=texture2D(uAC,(q-f*ph)*.115),b=texture2D(uAC,(q-f*p2)*.115+.43),c=mix(a,b,k),d=texture2D(uAC,(q-f*mix(ph,p2,k))*.31);
      float mid=smoothstep(-.2,-2.8,ld),heat=clamp(mid*.12+vF.z*.6+(n0-.5)*.8-.06-uCalm*.25,-.2,.8);
      float e=c.r+(d.r-.5)*.16+(c.b-.5)*.34,crust=smoothstep(.10+heat*.34,.26+heat*.42,e); crust=max(crust,smoothstep(-.75,-.28,ld)*.93);
      float hot=1.-crust; vec3 col=mix(vec3(.62,.045,.004),vec3(2.5,.52,.04),smoothstep(.1,.8,hot)); col+=vec3(2.,1.35,.35)*smoothstep(.72,1.,hot)*(.35+heat*.8+.25*sin(uTime*2.+c.b*20.));
      vec3 rock=vec3(.05,.034,.036)*(.55+c.b*1.1)+vec3(.4,.045,.006)*smoothstep(.55,.2,e)*(.6+.4*sin(uTime*1.3+c.a*30.)); col=mix(col,rock,crust);
      col+=vec3(2.2,.5,.05)*smoothstep(.22,.0,abs(ld+.95+(d.b-.5)*.5))*.55*(1.-uCalm*.5); col*=1.-uCalm*.35;
      vec3 dv=w-cameraPosition; float l=length(dv); vec3 fg=applyFog(col,dv,cameraPosition.y); gl_FragColor=vec4(mix(fg,col,.35+.3*smoothstep(6.,13.,w.y)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
}
export function makeLava(group) {
  const P = [], F = [], I = [], add = (x, y, z, fx, fz, h) => { P.push(x, y, z); F.push(fx, fz, h); return P.length / 3 - 1; };
  for (const R of runs) { let prev = null; R.forEach(([x, z, w, y], i) => { const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, sl = clamp((a[3] - b[3]) / l * 2.2), sp = .55 + sl * 1.5, row = [-1, -.5, 0, .5, 1].map(u => add(x + dz / l * u * (w + 1.5), y, z - dx / l * u * (w + 1.5), dx / l * sp, dz / l * sp, sl)); if (prev) for (let k = 0; k < 4; k++) I.push(prev[k], prev[k + 1], row[k], prev[k + 1], row[k + 1], row[k]); prev = row; }); }
  const disc = (X, Z, y, rs, n, fl) => { let prev = null; for (const r of rs) { const row = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), [fx, fz, h] = fl(c, s, r); row.push(add(X + c * r, y, Z + s * r, fx, fz, h)); } if (prev) for (let i = 0; i < n; i++) I.push(prev[i], prev[i + 1], row[i], prev[i + 1], row[i + 1], row[i]); prev = row; } };
  disc(POOL.x, POOL.z, POOL.y - .02, [0, 4, 8, 12], 26, (c, s, r) => [c * r * .05, .35 - s * r * .03, .1]); disc(V.x, V.z, RING.y - .02, [15.4, 18, 21, 24], 52, (c, s) => [-s * .8, c * .8, .12]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('flow', new THREE.Float32BufferAttribute(F, 3)); g.setIndex(I); g.computeBoundingSphere(); lavaMat().side = THREE.DoubleSide; const m = new THREE.Mesh(g, lavaMat()); m.name = 'lava'; group.add(m); return m;
}

// ---------- дым и пар: одна сетка, всё движение считает видеокарта
// o: {x,y,z, s0,s1: размер в начале и конце, up: на сколько поднимется, life, a: плотность, dx,dz: снос, c: цвет, g: подсветка снизу, n: сколько клубов}
export function makeSmoke(group, list) {
  const g = new THREE.InstancedBufferGeometry(), q = [], A = [], B = [], C = [], r = rng(5); for (const o of list) for (let i = 0; i < (o.n || 1); i++) { const c = new THREE.Color(o.c || '#6a5a5c').multiplyScalar(.85 + r() * .3); q.push(o.x + (r() - .5) * (o.sp || 0), o.y, o.z + (r() - .5) * (o.sp || 0), o.life); A.push(o.s0, o.s1, o.up, (i + r() * .6) / (o.n || 1)); B.push(o.dx || 0, o.dz || 0, o.a ?? .5, o.far || 0); C.push(c.r, c.g, c.b, o.g || 0); }
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const [k, v] of [['iP', q], ['iA', A], ['iB', B], ['iC', C]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), 4)); g.instanceCount = q.length / 4;
  const u = { ...U, uAC: { value: crackTex() }, uK: { value: 1 }, uL: { value: new THREE.Color() }, uCalm }, m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u,
    vertexShader: `attribute vec4 iP,iA,iB,iC;uniform float uTime,uK,uCalm;varying vec2 v;varying vec4 c;varying vec3 w,vN;void main(){ float t=fract(uTime/iP.w+iA.w),r=iA.w*40.+uTime*.05*(fract(iA.w*7.)-.5)*6.; vec3 p=iP.xyz+vec3(iB.x*t*t,iA.z*pow(t,.8),iB.y*t*t); float s=mix(iA.x,iA.y,pow(t,.7));
      vec4 e=viewMatrix*vec4(p,1.); vec2 o=mat2(cos(r),sin(r),-sin(r),cos(r))*position.xy; e.xy+=position.xy*s; v=o; w=p+vec3(0.,position.y*s,0.); float a=smoothstep(0.,.14,t)*smoothstep(1.,.45,t)*iB.z*smoothstep(2.,9.,-e.z); if(iB.w>0.)a*=uK*(1.-uCalm*.75); c=vec4(iC.rgb,a); vN=vec3(position.y,iC.a*(1.-smoothstep(0.,.42,t)),t); gl_Position=a<.004?vec4(9.,9.,9.,1.):projectionMatrix*e; }`,
    fragmentShader: `varying vec2 v;varying vec4 c;varying vec3 w,vN;uniform sampler2D uAC;uniform vec3 uL;${FOG}
    void main(){ float d=length(v); if(d>1.)discard; float n=texture2D(uAC,v*.16+w.xz*.004+vN.z*.12).b,a=smoothstep(1.,.25,d+(n-.5)*1.1)*c.a; vec3 l=c.rgb*uL*(.72+.42*vN.x+(n-.5)*.5)+vec3(1.9,.42,.06)*vN.y*(.75-.55*vN.x); vec3 dv=w-cameraPosition; gl_FragColor=vec4(mix(applyFog(l,dv,cameraPosition.y),l,.45),a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 4; o.userData.u = u; group.add(o); return o;
}
// Зарево над кратером: мягкое пятно света, видно сквозь дымку
export function makeGlow(group, x, y, z, s, c = '#ff5a1a') {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, c: { value: new THREE.Color(c) }, k: { value: 1 } }, vertexShader: `varying vec2 v;void main(){v=position.xy;vec4 e=viewMatrix*vec4(modelMatrix[3].xyz,1.);e.xy+=position.xy*vec2(${(s[0]).toFixed(1)},${(s[1]).toFixed(1)});gl_Position=projectionMatrix*e;}`, fragmentShader: 'varying vec2 v;uniform vec3 c;uniform float k,uTime;void main(){float a=pow(max(0.,1.-length(v)),2.2)*k*(.9+.1*sin(uTime*1.7)+.05*sin(uTime*5.3));gl_FragColor=vec4(c*a,1.);\n#include <colorspace_fragment>\n}' });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); o.position.set(x, y, z); o.frustumCulled = false; o.renderOrder = 3; group.add(o); return o;
}

// ---------- столбы гейзеров: по одному экземпляру на гейзер, высота задаётся матрицей
export function makeSpouts(group, n) {
  const g = new THREE.CylinderGeometry(1, .55, 1, 12, 4, true).translate(0, .5, 0), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, uAC: { value: crackTex() }, uL: { value: new THREE.Color('#fff') } }, vertexShader: 'varying vec2 v;varying vec3 w,nn;void main(){v=uv;vec4 p=instanceMatrix*vec4(position,1.);float s=1.+uv.y*uv.y*.9;p.xz=mix(instanceMatrix[3].xz,p.xz,s);w=p.xyz;nn=normalMatrix*normal;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `varying vec2 v;varying vec3 w,nn;uniform sampler2D uAC;uniform float uTime;uniform vec3 uL;${FOG}void main(){float a=texture2D(uAC,vec2(v.x*.5,v.y*.35-uTime*1.5)).b,b=texture2D(uAC,vec2(v.x,v.y*.7-uTime*2.4)).b,k=smoothstep(.3,.62,a*.6+b*.5-v.y*.28);k*=smoothstep(1.,.65,v.y)*(.45+.55*abs(normalize(nn).z));vec3 c=mix(vec3(.72,.86,.9),vec3(1.05),b)*uL;gl_FragColor=vec4(applyFog(c,w-cameraPosition,cameraPosition.y),k*.9);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.renderOrder = 4; o.count = 0; group.add(o); return o;
}

// Раскалённые трещины поверх обычного материала: рисунок плит ложится по координатам модели. k: частота, w: ширина шва; m.vein.value = яркость
// eye: вершины с альфой -1 это глаза без трещин, m.eye.value закрывает их веком (0) или открывает (1)
export function veins(m, k = .5, w = .12, power = 1, eye) {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey(), u = m.vein = { value: power }, ue = m.eye = { value: 1 }; m.customProgramCacheKey = () => `${key}v${k}_${w}${eye ? 'e' : ''}`;
  m.onBeforeCompile = s => { prev(s); Object.assign(s.uniforms, { uAC: { value: crackTex() }, uVein: u, uEye: ue }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAP,vAN;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvAP=position;vAN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAP,vAN;uniform sampler2D uAC;uniform float uVein,uTime,uEye;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 an=abs(vAN); vec2 q=an.y>max(an.x,an.z)?vAP.xz:an.x>an.z?vAP.zy:vAP.xy; float ln=1.-smoothstep(${(w * .15).toFixed(3)},${w.toFixed(3)},texture2D(uAC,q*${k.toFixed(3)}).r),pu=.78+.22*sin(uTime*2.4+vAP.y*4.); ${eye ? 'if(vColor.a<-.5){ln=0.;diffuseColor.rgb=mix(vec3(.06,.01,.014),diffuseColor.rgb,uEye);}' : ''} diffuseColor.rgb*=1.-ln*.5*min(1.,uVein); totalEmissiveRadiance+=mix(vec3(1.1,.1,.01),vec3(2.9,.8,.12),ln)*ln*pu*uVein; }`); }; return m;
}
