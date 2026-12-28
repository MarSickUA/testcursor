// Море вокруг острова. Сетка едет за камерой, глубина и расстояние до берега берутся из карты высот текущей локации
import { THREE, G, U, FOG } from './core.js';
import { G_CLOUD, G_RAIN, OUT, initNatureTex } from './nature-mat.js';
import { env } from './sky.js';

let w, u, T = null;
// Круглая сетка: у камеры клетки по полметра, к горизонту всё крупнее
function disc() {
  const P = [0, 0, 0], I = [], S = 80, R = []; let r = .5; while (r < 60) { R.push(r); r += Math.max(.55, r * .075); } R.push(75, 110, 180, 330, 660); R.forEach((q, j) => { for (let i = 0; i < S; i++) { const a = (i + (j % 2) * .5) / S * Math.PI * 2; P.push(Math.cos(a) * q, 0, Math.sin(a) * q); } });
  for (let i = 0; i < S; i++) I.push(0, 1 + (i + 1) % S, 1 + i); for (let j = 1; j < R.length; j++) for (let i = 0; i < S; i++) { const o = j % 2, a = 1 + (j - 1) * S + i, b = 1 + (j - 1) * S + (i + 1) % S, c = 1 + j * S + i, d = 1 + j * S + (i + 1) % S; if (o) I.push(a, b, c, b, d, c); else I.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
}
// Уровень воды: общее дыхание прибоя и мелкая волна. s: сколько метров до берега
const G_SEA = `float swash(vec2 p,float n){return .055*sin(uTime*.85+n*7.)+.035*sin(uTime*.47+n*13.+p.x*.05);}
float hills(vec2 p){return sin(dot(p,vec2(.55,.32))+uTime*1.15)*.045+sin(dot(p,vec2(-.34,.71))+uTime*1.4)*.035+sin(dot(p,vec2(1.25,-.62))+uTime*1.9)*.018;}`;
export function initWater() {
  initNatureTex(); u = { uH: { value: null }, uFo: { value: null }, uHalf: { value: 140 }, uNc: { value: 200 }, uSc: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uTop: G.sky.material.uniforms.uTop, uMe: { value: new THREE.Vector4(0, 0, 0, 0) }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() }, c3: { value: new THREE.Color() }, ...U };
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u,
    vertexShader: `varying vec3 w;varying vec4 vH;uniform sampler2D uH,uNz;uniform float uTime,uHalf,uNc,uWind;${G_SEA}
    void main(){ w=(modelMatrix*vec4(position,1.)).xyz; vec2 uv=(w.xz+uHalf)/(uHalf*2.); float in1=step(abs(uv.x-.5),.5)*step(abs(uv.y-.5),.5); vec4 h=texture2D(uH,(uv*uNc+.5)/(uNc+1.)); float n=texture2D(uNz,w.xz*.013).g,s=mix(40.,-h.a,in1),dc=distance(w.xz,cameraPosition.xz);
      float lv=swash(w.xz,n)*(1.-smoothstep(14.,26.,s)); float hl=hills(w.xz)*smoothstep(.5,9.,s)*(.7+uWind*.5)*(1.-smoothstep(28.,60.,dc)); w.y+=lv+hl; vH=vec4(lv,hl,n,s); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `varying vec3 w;varying vec4 vH;uniform sampler2D uH,uNz,uFo;uniform float uTime,uHalf,uNc,uWet,uWind;uniform vec3 uSc,uAmb,uTop,c1,c2,c3;uniform vec4 uMe;${FOG}${G_CLOUD.replace('uniform sampler2D uNz;', '')}${G_RAIN}
    void main(){ vec2 q=w.xz,uv=(q+uHalf)/(uHalf*2.); float in1=step(abs(uv.x-.5),.5)*step(abs(uv.y-.5),.5); vec4 H=texture2D(uH,(uv*uNc+.5)/(uNc+1.)); float h=mix(-5.5,H.r,in1),s=mix(40.,-H.a,in1),d=max(vH.x-h,0.); vec3 dv=w-cameraPosition; float l=length(dv); vec3 V=-dv/l;
      vec4 a=texture2D(uNz,q*.047+uTime*vec2(.011,.007)),b=texture2D(uNz,q*.121+uTime*vec2(-.017,.013)),e=texture2D(uNz,q*.33+uTime*vec2(.023,-.029)); float fine=1./(1.+l*.045);
      vec2 g=((a.rg-.5)*.55+(b.gb-.5)*.62+(e.rb-.5)*.50*fine)*(.55+.25*uWind); if(uRain>.01&&l<34.){ float rp=ripples(q,uTime); g+=vec2(dFdx(rp),dFdy(rp))*.35*uRain; } vec3 N=normalize(vec3(g.x,1.55,g.y));
      // цвет: чем глубже, тем синее; на мели видно дно
      float dd=d+(b.r-.5)*.35; vec3 c=mix(c1,c2,smoothstep(.15,2.5,dd)); c=mix(c,c3,smoothstep(2.2,5.4,dd)); c*=.90+a.r*.22; float cs=cloudSh(q); vec3 lt=uAmb*mix(.72,1.,cs); c*=lt; c+=c1*uSc*(.05+max(vH.y,0.)*1.6)*cs*smoothstep(.2,1.6,d);
      // отражение неба: у горизонта почти зеркало
      float nv=max(dot(N,V),0.); vec3 R=reflect(-V,N); float sun=max(dot(R,uSunDir),0.); vec3 hz=mix(uFogC,uFogS,pow(max(dot(-V,uSunDir),0.),6.)*.65),sk=mix(mix(uFogC,uFogS,pow(sun,4.)*.7),uTop,smoothstep(.02,.55,R.y)); float fr=.03+.80*pow(1.-nv,3.6); c=mix(c,sk,fr);
      // дорожка солнца и луны, искры на гребнях
      float sp=pow(sun,mix(260.,90.,smoothstep(20.,200.,l)))*3.2+pow(sun,22.)*.20; float gl=smoothstep(.62,.80,e.a*.6+b.a*.5)*pow(sun,9.)*2.2; vec3 shine=uSc*(sp+gl)*mix(.35,1.,cs);
      // пена: кайма у берега, набегающие валы, кольца вокруг камней и свай
      float lace=e.r*.55+b.b*.45,s1=s+(a.g-.5)*2.6+(b.r-.5)*1.1; float edge=smoothstep(.085+lace*.07,.015,d)*step(.0,d);
      float ph=fract(s1*.155+uTime*.105+vH.z*1.4),near=smoothstep(8.5,1.2,s1)*smoothstep(-.6,.4,s1); float roll=(smoothstep(.80,.965,ph)*smoothstep(1.,.985,ph)+smoothstep(.35,.86,ph)*step(ph,.965)*.34)*near; float foam=max(edge,smoothstep(.36,.60,roll*(.55+lace*.95)));
      float trail=smoothstep(.50,.62,lace)*near*smoothstep(.1,.85,ph)*.42; foam=max(foam,trail);
      float fo=texture2D(uFo,uv).r*in1; if(fo>.01){ float k=fo+(lace-.5)*.34+.05*sin(uTime*1.7+q.x*2.+q.y*1.3); foam=max(foam,smoothstep(.70,.82,k)); foam=max(foam,smoothstep(.09,.0,abs(fract(fo*1.55-uTime*.22)-.5)-.02)*smoothstep(.15,.5,fo)*step(.44,lace)*.55); }
      float me=length(q-uMe.xy)-.42; if(uMe.z>.01&&me<1.5){ float k=fract(me*1.1-uTime*.75); foam=max(foam,(smoothstep(.16,.02,abs(me)+(.5-lace)*.2)+smoothstep(.12,.0,abs(k-.5))*smoothstep(1.3,.1,me)*.6)*uMe.z); }
      foam=max(foam,smoothstep(.70,.80,b.g*.55+a.b*.5)*smoothstep(1.1,1.7,uWind)*.5*smoothstep(3.,14.,s)); foam=clamp(foam,0.,1.);
      vec3 fc=(uAmb*.80+uSc*.34*mix(.5,1.,cs))*(.90+lace*.2); c=mix(c,fc,foam*.92)+shine*(1.-foam*.8);
      float al=max(smoothstep(0.,.05,d)*mix(.34,.965,smoothstep(.05,2.3,d)),foam*.95*smoothstep(.0,.012,d)); al=mix(al,1.,clamp(fr*.9+dot(shine,vec3(.2)),0.,1.)*smoothstep(0.,.2,d));
      float f=smoothstep(uFogR.x*1.5,max(uFogR.y*2.4,120.),l); al=mix(al,1.,smoothstep(0.,.5,f)); c=mix(c,hz,f*f*(3.-2.*f)); vec3 hs=applyFog(c,dv,cameraPosition.y); c=mix(c,hs,.35+.65*smoothstep(.05,.032,1./(1.+uFogR.y*.12)));
      gl_FragColor=vec4(c,al);${OUT}}` });
  w = new THREE.Mesh(disc(), m); w.name = 'море'; w.renderOrder = 2; w.frustumCulled = false; w.visible = false; G.scene.add(w); G.water = w;
}
// Карта пены 512×512: где над водой торчат сваи, лодка, обломки и камни. Режем сетки локации плоскостью воды и рисуем расстояние до среза
function foamMap(T) {
  const N = 512, D = new Uint8Array(N * N), { half, size } = T, L = [], a = new THREE.Vector3(), M = new THREE.Matrix4(), V = [], REACH = 1.5; let sum = 0;
  const cut = (g, mw) => { const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count; if (sum > 160000) return; sum += n; V.length = 0; for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i).applyMatrix4(mw); V.push(a.x, a.y, a.z); } for (let i = 0; i < n; i += 3) { const q = []; for (let k = 0; k < 3; k++) { const s = (ix ? ix.getX(i + k) : i + k) * 3, e = (ix ? ix.getX(i + (k + 1) % 3) : i + (k + 1) % 3) * 3, y0 = V[s + 1], y1 = V[e + 1]; if (y0 > 0 === y1 > 0) continue; const t = y0 / (y0 - y1); q.push(V[s] + (V[e] - V[s]) * t, V[s + 2] + (V[e + 2] - V[s + 2]) * t); } if (q.length === 4) L.push(q); } };
  T.mesh.parent?.updateMatrixWorld(true); T.mesh.parent?.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || o.isBatchedMesh || o === T.mesh || o.name.startsWith('природа') || !o.geometry.attributes.position) return; const g = o.geometry, inst = o.isInstancedMesh ? o.count : 1; if (!g.boundingSphere) g.computeBoundingSphere(); for (let i = 0; i < inst; i++) { M.copy(o.matrixWorld); if (o.isInstancedMesh) { const q = new THREE.Matrix4(); o.getMatrixAt(i, q); M.multiply(q); } const s = g.boundingSphere, r = s.radius * M.getMaxScaleOnAxis(); a.copy(s.center).applyMatrix4(M); if (Math.abs(a.y) < r && Math.abs(a.x) < half + r && Math.abs(a.z) < half + r) cut(g, M); } });
  for (const [x, z, r] of T.stones || []) for (let i = 0; i < 10; i++) { const p = i * .6283, q = p + .6283; L.push([x + Math.cos(p) * r, z + Math.sin(p) * r, x + Math.cos(q) * r, z + Math.sin(q) * r]); }
  const k = N / size; for (const [x0, z0, x1, z1] of L) { if (T.heightAt((x0 + x1) / 2, (z0 + z1) / 2) > .12) continue; const dx = x1 - x0, dz = z1 - z0, l = dx * dx + dz * dz || 1e-6; for (let j = Math.max(0, (Math.min(z0, z1) - REACH + half) * k | 0); j <= Math.min(N - 1, (Math.max(z0, z1) + REACH + half) * k); j++) for (let i = Math.max(0, (Math.min(x0, x1) - REACH + half) * k | 0); i <= Math.min(N - 1, (Math.max(x0, x1) + REACH + half) * k); i++) { const x = (i + .5) / k - half, z = (j + .5) / k - half, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l)), d = Math.hypot(x - x0 - dx * t, z - z0 - dz * t), v = 255 * (1 - d / REACH); if (v > D[j * N + i]) D[j * N + i] = v; } }
  const t = new THREE.DataTexture(D, N, N, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
// terrain: чей берег; colors: мелко, средне, глубоко. null прячет море
export function setWater(terrain, colors = ['#74ecdf', '#1fa4d2', '#0f5da0']) { w.visible = !!terrain; T = terrain; if (!terrain) return; terrain.foam ??= foamMap(terrain); u.uFo.value = terrain.foam; u.uH.value = terrain.hTex; u.uHalf.value = terrain.half; u.uNc.value = terrain.n; u.c1.value.set(colors[0]); u.c2.value.set(colors[1]); u.c3.value.set(colors[2]); }
export function updateWater() {
  if (!w.visible) return; w.position.set(G.camera.position.x, 0, G.camera.position.z); u.uSc.value.copy(env.sunColor).multiplyScalar(env.light * (1 - env.cloud * .8)); u.uAmb.value.copy(env.skyLight).multiplyScalar(.35 + env.light * .7);
  const p = G.player; if (p && !G.title && T) { const h = T.heightAt(p.x, p.z); u.uMe.value.set(p.x, p.z, h < .02 && p.y < .3 ? Math.min(1, (.02 - h) * 8) : 0, 0); } else u.uMe.value.z = 0;
}
