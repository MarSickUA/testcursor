// Небо, солнце, туман и время суток. У каждой локации свой набор красок (SKY)
import { THREE, G, U, FOG, clamp, lerp, smooth } from './core.js';
import { cloudTex } from './nature-tex.js';
import { shadowSeen } from './nature-view.js';
import { initNatureTex, OUT } from './nature-mat.js';

// night: 0 день, 1 ночь; sun: где солнце (или луна) на небе; light: сила прямого света 0..1; flash: вспышка молнии (ставит weather.js)
export const env = { night: 0, sun: U.uSunDir.value, sunColor: new THREE.Color(), skyLight: new THREE.Color(), light: 1, rain: 0, cloud: 0, fog: 0, wet: 0, wind: 1, flash: 0, bow: 0 };
// Строка: время 0..1, зенит, горизонт, солнце, сила солнца, свет неба, свет от земли, сила рассеянного, цвет дымки у солнца
export const SKY = {
  isle: [
    [0, '#5a86cf', '#ffc3a0', '#ffab6a', 1.9, '#cdd2ff', '#8a7a60', 1.3, '#ffb46a'], [.07, '#3b8ce2', '#cfeaf6', '#ffe2b4', 2.8, '#d2eaff', '#93a070', 1.4, '#fff0cf'], [.3, '#1f74dc', '#b4e2f8', '#fff3d9', 3.2, '#d3edff', '#9aa66e', 1.45, '#f4fbff'],
    [.48, '#3478d2', '#ffe0ae', '#ffd693', 3, '#d6e0ff', '#a08c68', 1.4, '#ffe3a0'], [.56, '#4a5cb4', '#ffac72', '#ff9a50', 2.5, '#c9bdf0', '#8a6a70', 1.3, '#ffb850'], [.605, '#3a3f8f', '#f58468', '#ff7340', 1.5, '#a99fe6', '#6a5478', 1.25, '#ff9048'], [.645, '#1c2a68', '#7a5f9e', '#8fa0ff', .35, '#8593ea', '#454a80', 1.3, '#c06a86'],
    [.7, '#0d1b52', '#2f4f92', '#a6c0ff', 1.35, '#7f9af0', '#39457c', 1.38, '#5474b8'], [.9, '#0d1b52', '#2f4f92', '#a6c0ff', 1.35, '#7f9af0', '#39457c', 1.38, '#5474b8'], [.955, '#2c4a9a', '#b88aa4', '#ffa98a', .3, '#a2a6ea', '#5a587e', 1.35, '#ff9c84'], [1, '#5a86cf', '#ffc3a0', '#ffab6a', 1.9, '#cdd2ff', '#8a7a60', 1.3, '#ffb46a'],
  ],
  ash: [
    [0, '#3a2c3c', '#c06a48', '#ff9a60', 1.5, '#c9a7a0', '#5a3a34', 1.15, '#ff8a4a'], [.1, '#5a4a52', '#c99a7c', '#ffc890', 2.2, '#d8bfb0', '#6a4a3e', 1.2, '#ffb878'], [.5, '#54404a', '#d08a60', '#ffb070', 2.1, '#d0b0a4', '#6a4438', 1.15, '#ffa860'],
    [.62, '#241a2c', '#8a3a34', '#ff7a50', 1, '#a07a90', '#5a2c2a', 1.05, '#ff6a3a'], [.7, '#150f1e', '#4a1f28', '#ff9a80', .75, '#8a6a96', '#5a2622', 1, '#a8382a'], [.93, '#150f1e', '#4a1f28', '#ff9a80', .75, '#8a6a96', '#5a2622', 1, '#a8382a'], [1, '#3a2c3c', '#c06a48', '#ff9a60', 1.5, '#c9a7a0', '#5a3a34', 1.15, '#ff8a4a'],
  ],
  crypt: [[0, '#05060c', '#0b0d18', '#8fa8ff', .55, '#55608f', '#2a2434', .8, '#141a30'], [1, '#05060c', '#0b0d18', '#8fa8ff', .55, '#55608f', '#2a2434', .8, '#141a30']],
};
// Своя палитра локации: defSky('ash', [[время, зенит, горизонт, солнце, сила, свет неба, свет от земли, сила рассеянного, дымка у солнца], ...])
export const defSky = (k, rows) => { SKY[k] = rows.map(r => r.map(v => typeof v === 'string' ? new THREE.Color(v) : v)); }; for (const k in SKY) defSky(k, SKY[k]);

// Тени: к краю карты теней сходят на нет, а на слабых устройствах (radius < .75) вместо 16 выборок четыре
const SC = THREE.ShaderChunk, SP = 'shadowmap_pars_fragment'; SC[SP] = SC[SP].replace('return mix( 1.0, shadow, shadowIntensity );', '{vec2 sE=abs(shadowCoord.xy-.5)*2.;return mix(1.,shadow,shadowIntensity*(1.-smoothstep(.84,1.,max(sE.x,sE.y))));}')
  .replace('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', `#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
    if(shadowRadius<.75){ vec2 sP=shadowCoord.xy*shadowMapSize-.5,sF=fract(sP),sT=1./shadowMapSize,sB=(floor(sP)+.5)*sT; shadow=mix(mix(texture2DCompare(shadowMap,sB,shadowCoord.z),texture2DCompare(shadowMap,sB+vec2(sT.x,0.),shadowCoord.z),sF.x),mix(texture2DCompare(shadowMap,sB+vec2(0.,sT.y),shadowCoord.z),texture2DCompare(shadowMap,sB+sT,shadowCoord.z),sF.x),sF.y); } else {`)
  .replace(/\) \* \( 1\.0 \/ 9\.0 \);(\s*)#elif defined\( SHADOWMAP_TYPE_VSM \)/, ') * ( 1.0 / 9.0 ); }$1#elif defined( SHADOWMAP_TYPE_VSM )');

// Цвет неба у горизонта: его же берут туман и вода вдали, поэтому линии стыка нет
let sun, hemi, sky, u; const BOX = 34;
export function initSky() {
  initNatureTex(); const { scene } = G; hemi = new THREE.HemisphereLight(); sun = new THREE.DirectionalLight(); sun.castShadow = true; const s = G.low ? 1024 : 2048; sun.shadow.mapSize.set(s, s); const c = sun.shadow.camera; c.left = c.bottom = -BOX; c.right = c.top = BOX; c.near = 1; c.far = 150; sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; scene.add(hemi, sun, sun.target);
  // в карту теней идут только предметы, чья тень попадает в кадр: тяжёлые постройки и жители за спиной камеры не рисуются
  { const fr = sun.shadow.getFrustum(), sp = new THREE.Sphere(); fr.intersectsObject = o => { const g = o.boundingSphere !== undefined ? o : o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); sp.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); return fr.intersectsSphere(sp) && shadowSeen(sp.center, sp.radius, env.sun); }; }
  scene.fog = new THREE.Fog(0xffffff, 1, 2); G.sun = sun; G.hemi = hemi;
  u = { uTop: { value: new THREE.Color() }, uSc: { value: new THREE.Color() }, uNi: { value: 0 }, uMoon: { value: 0 }, uVis: { value: 1 }, uCl: { value: 1 }, uOv: { value: 0 }, uFl: { value: 0 }, uBow: { value: 0 }, uCt: { value: cloudTex() }, ...U };
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 d;void main(){d=position;vec4 q=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=q.xyww;}',
    fragmentShader: `varying vec3 d;uniform vec3 uTop,uSc;uniform float uNi,uTime,uCl,uOv,uMoon,uVis,uFl,uBow;uniform sampler2D uNz,uCt;${FOG}
    // кучевые облака у горизонта: свет по наклону картинки, край против солнца горит
    vec4 cum(vec4 t,float v,float az,vec3 lit,vec3 shd,float back){ float lo=smoothstep(.04,.26,v); vec2 n=t.rg*2.-1.; float nz=sqrt(max(0.,1.-dot(n,n))),e=max(uSunDir.y,.12); float l=.10+n.x*-sin(az)*.62+n.y*(.62+e*.3)+nz*-cos(az)*.26-.9*(1.-lo); float k=smoothstep(-.42,.72,l+(t.b-.62)*1.1);
      vec3 c=mix(shd,lit,k)*(.86+t.b*.24); float thin=1.-smoothstep(.50,.94,t.a); c+=lit*back*lo*(pow(1.-nz,2.)*(.12+thin)+thin*thin*.45); return vec4(c,smoothstep(.12,.38,t.a)*smoothstep(.03,.17,v)); }
    void main(){ vec3 v=normalize(d); float y=v.y,yy=max(y,0.),s=max(dot(v,uSunDir),0.),day=1.-uMoon; vec3 hz=mix(uFogC,uFogS,pow(s,6.)*.65),md=mix(hz,uTop,.5)*1.04;
      vec3 c=mix(mix(hz,md,smoothstep(0.,.20,yy)),uTop,smoothstep(.06,.66,yy)); vec3 gl=uSc*uVis*(pow(s,24.)*.22+pow(s,5.)*.09); c+=gl;
      if(y>-.02){ float cl=0.; vec3 up=vec3(0.,1.,0.),hor=normalize(vec3(uSunDir.x,.0001,uSunDir.z)); float az=atan(v.x,v.z),da=az-atan(uSunDir.x,uSunDir.z),back=pow(s,3.)*uVis;
        vec3 lit=mix(uFogC*.30+uSc*(.45+.42*uVis),uFogC*1.0,uOv*.8)+uFl*.42,shd=mix(uTop*.26+uFogC*.60,uFogC*.60,uOv)+uFl*.16; lit=mix(lit,uFogC*1.05+uTop*.6+uSc*.10*uVis,uNi*.85); shd=mix(shd,mix(uTop,uFogC,.35)*.9,uNi);
        // высокие облака: плоский слой из шума, свет сдвигом в сторону солнца
        if(y>.02){ vec2 q=v.xz/(y+.26)*1.35; vec2 o=vec2(uTime*.0016,uTime*.0007); float a=texture2D(uNz,q*.055+o).r,b=texture2D(uNz,q*.17+o*1.7).g,e=texture2D(uNz,q*.43+o*2.6).b; float dn=a*.60+(1.-abs(b*2.-1.))*.28+(1.-abs(e*2.-1.))*.12;
          vec2 L=normalize(uSunDir.xz+.001)*.55; float a2=texture2D(uNz,(q+L)*.055+o).r,b2=texture2D(uNz,(q+L)*.17+o*1.7).g; float d2=a2*.60+(1.-abs(b2*2.-1.))*.28+.075; float cov=mix(.60,.40,uOv); cl=smoothstep(cov,cov+.15,dn)*smoothstep(.05,.30,y)*uCl; float k=clamp(.62+(dn-d2)*3.2-(dn-cov)*.55*uOv,0.,1.);
          vec3 cc=mix(shd,lit,k)+uSc*back*(1.-cl)*.9; c=mix(c,cc,cl*mix(.90,1.,uOv)); }
        // звёзды и млечный путь
        if(uNi>.01&&y>.0){ vec2 g=v.xz/(y+.42)*34.,i=floor(g),f=fract(g)-.5; float h=fract(sin(dot(i,vec2(12.98,78.23)))*43758.5); vec2 h2=vec2(fract(h*91.7),fract(h*37.1))-.5; float r=length(f-h2*.7),sz=.035+.09*pow(fract(h*13.3),6.); float st=step(.62,h)*smoothstep(sz,sz*.2,r)*(.55+.45*sin(uTime*(1.2+h*2.5)+h*900.));
          float mw=dot(v,normalize(vec3(.55,.35,-.62))); mw=exp(-mw*mw*22.)*(.4+texture2D(uNz,v.xz*.7+v.y*.4).r); vec3 stc=mix(vec3(1.,.86,.72),vec3(.75,.86,1.),fract(h*7.7)); c+=uNi*(1.-cl)*smoothstep(.0,.22,y)*(stc*st*1.7+vec3(.16,.20,.38)*mw*.55); }
        // солнце или луна
        if(uMoon<.5){ float vs=uVis*(1.-cl*.8); c+=uSc*vs*pow(s,420.)*.55; c=mix(c,mix(uSc/max(max(uSc.r,uSc.g),.05),vec3(1.),.10)*1.75,smoothstep(.99900,.99955,s)*vs); }
        else { vec3 R=normalize(cross(uSunDir,up)),T=cross(R,uSunDir); vec2 m=vec2(dot(v,R),dot(v,T))/.050; float r=length(m),red=smoothstep(.02,.22,uSc.r-uSc.b); if(s>0.){ float ds=smoothstep(1.,.95,r); if(r<1.){ vec3 n=vec3(m,sqrt(1.-r*r)); float cr=texture2D(uNz,m*.10+.37).r*.65+texture2D(uNz,m*.27+.1).g*.35,ph=smoothstep(-.25,.45,dot(n,normalize(vec3(-.55,.35,.75)))); vec3 mc=mix(vec3(.62,.72,.95),vec3(1.,.98,.92),smoothstep(.38,.60,cr))*(.16+ph*1.25)*mix(vec3(1.),vec3(1.5,.30,.20),red); c=mix(c,mc*uVis+c*(1.-uVis),ds*(1.-cl*.8)); } c+=mix(vec3(.40,.55,1.),vec3(1.3,.20,.10),red)*uVis*(exp(-max(r-1.,0.)*.75)*.22+exp(-max(r-1.,0.)*.16)*.07)*(1.-ds)*(1.-cl*.5); } }
        // два ряда кучевых облаков: дальний мельче и бледнее
        float hv=uCl*(1.-uOv*.75); if(y<.40&&hv>.01){ float U1=az/6.2832; vec2 q1=vec2(U1*17.+uTime*.0012+.13,(y+.004)/.150),q2=vec2(U1*7.+uTime*.0008+.55,(y+.014)/.36); float r1=fract(sin(floor(q1.x)*47.3)*917.),r2=fract(sin(floor(q2.x)*31.7+2.)*533.);
          vec4 A=cum(texture2D(uCt,q1),q1.y,da,lit,shd,back),B=cum(texture2D(uCt,q2),q2.y,da,lit,shd,back); A.a*=step(q1.y,.99)*.85*hv; B.a*=step(q2.y,.99)*hv; float hzf=smoothstep(.0,.10,y); c=mix(c,mix(hz,A.rgb,.40+.40*hzf),A.a); c=mix(c,mix(hz,B.rgb,.50+.48*smoothstep(0.,.12,y)),B.a); }
        if(uBow>.01){ float an=degrees(acos(clamp(dot(v,normalize(vec3(-uSunDir.x,-.30*length(uSunDir.xz),-uSunDir.z))),-1.,1.))),t=(an-30.5)/4.5; if(t>0.&&t<1.) c+=uBow*sin(t*3.1416)*clamp(vec3(1.6-abs(t-.86)*5.,1.4-abs(t-.52)*4.4,1.4-abs(t-.18)*4.6),0.,1.)*.30*smoothstep(-.02,.10,y); }
      } else c=hz+gl*.6;
      c+=uFl*.10; gl_FragColor=vec4(c,1.);${OUT}}` });
  sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); sky.name = 'небо'; sky.frustumCulled = false; sky.renderOrder = 4; scene.add(sky); G.sky = sky;
}
const V = () => new THREE.Vector3(), lt = V(), rt = V(), up = V(), Y = new THREE.Vector3(0, 1, 0), c0 = V(), gr = new THREE.Color(), lum = c => c.r * .3 + c.g * .6 + c.b * .1;
// key: набор красок; tod: время суток 0..1; (x,y,z): куда смотрит тень; far: дальность видимости
export function updateSky(key, tod, x, y, z, far = 170, outdoor = true) {
  const KF = SKY[key]; let i = 0; while (i < KF.length - 2 && KF[i + 1][0] <= tod) i++; const a = KF[i], b = KF[i + 1], t = clamp((tod - a[0]) / (b[0] - a[0])), L = (o, k) => o.copy(a[k]).lerp(b[k], t), { sun: S } = env;
  env.night = !outdoor ? 1 : tod > .8 ? 1 - smooth(.92, .99, tod) : smooth(.58, .68, tod); let vis = 1, moon = 0, el;
  // солнце и луна ходят по своим дугам; пока одно сменяет другое, прямой свет гаснет, поэтому тени не прыгают
  if (outdoor) { const T = tod > .95 ? tod - 1 : tod; if (T < .645) { const k = (T + .05) / .695, an = lerp(.02, Math.PI - .02, k); el = Math.sin(an) * 1.12 - .10; S.set(Math.cos(an) * .92, el, .42); vis = smooth(-.10, .02, el); } else { const k = (T - .645) / .305, an = lerp(.35, 2.6, k); moon = 1; S.set(Math.cos(an) * .85, Math.sin(an) * .27 + .02, .72); vis = smooth(0, .07, k) * smooth(1, .93, k); } S.normalize(); } else S.set(.35, .9, .3).normalize();
  const { cloud: cl, rain, fog: fg, flash } = env, dim = outdoor ? 1 - cl * .86 : 1; L(sun.color, 3); sun.intensity = lerp(a[4], b[4], t) * (outdoor ? smooth(0, .5, vis) : 1) * dim + flash * 1.5; L(hemi.color, 5); L(hemi.groundColor, 6); hemi.intensity = lerp(a[7], b[7], t) * (1 + cl * .12) + (1 - smooth(0, .5, vis)) * .3 + flash * .9; if (cl) { gr.setScalar(lum(hemi.color)); hemi.color.lerp(gr, cl * .4); }
  env.sunColor.copy(sun.color); env.skyLight.copy(hemi.color); env.light = clamp(sun.intensity / 2.8, .2, 1);
  L(u.uTop.value, 1); L(U.uFogC.value, 2); L(U.uFogS.value, 8); if (cl) { const F = U.uFogC.value, l = lum(F); gr.setRGB(l * .78, l * .89, l * 1.03).multiplyScalar(lerp(1, .54, rain)); F.lerp(gr, cl * .85); U.uFogS.value.lerp(F, cl * .9); u.uTop.value.lerp(gr.multiplyScalar(lerp(.62, .5, rain)), cl * .85); } if (fg) { const F = U.uFogC.value, l = lum(F); F.lerp(gr.setRGB(l * .97, l * 1.04, l * 1.12), fg * .7); }
  // дальше края локации всё тает в дымке, в туман и дождь видно хуже
  const R1 = outdoor ? lerp(far * 1.5, 62, fg) * (1 - rain * .28) : far, R0 = outdoor ? lerp(far * .30, 11, fg) : far * .28; U.uFogR.value.set(R0, R1); U.uFogH.value.set(lerp(.0048, .017, fg) + rain * .003, 0, lerp(.13, .10, fg), lerp(.34, .90, fg));
  u.uSc.value.copy(sun.color).multiplyScalar(clamp(lerp(a[4], b[4], t) / 2.8, .2, 1)); u.uNi.value = outdoor ? env.night : 0; u.uCl.value = outdoor ? 1 : 0; u.uOv.value = cl; u.uMoon.value = moon; u.uVis.value = vis * (1 - cl * .9); u.uFl.value = flash; u.uBow.value = env.bow * vis * (1 - moon);
  U.uRim.value.copy(sun.color).lerp(hemi.color, .4).multiplyScalar(.35 + env.light * .55); U.uCs.value.z = outdoor ? lerp(.46, .15, env.night) * (1 - cl) : 0; U.uCs.value.w = .5; U.uSnowY.value = key === 'isle' || key === 'blood' ? 11 : 1e4;
  // тень: коробка сдвинута туда, куда смотрит камера, и встаёт ровно по точкам карты теней, поэтому края не дрожат
  lt.set(S.x, 0, S.z).normalize(); const e = moon ? .52 : Math.max(.32, S.y), h = Math.sqrt(1 - e * e); lt.set(lt.x * h, e, lt.z * h); if (!outdoor) lt.copy(S); rt.crossVectors(Y, lt).normalize(); up.crossVectors(lt, rt);
  const f = outdoor ? 13 : 0, tx = BOX * 2 / sun.shadow.mapSize.x; c0.set(0, 0, -1).applyQuaternion(G.camera.quaternion); c0.y = 0; c0.normalize().multiplyScalar(f); c0.x += x; c0.y = y; c0.z += z; const p = c0.dot(rt), q = c0.dot(up); c0.addScaledVector(rt, Math.round(p / tx) * tx - p).addScaledVector(up, Math.round(q / tx) * tx - q); sun.shadow.radius = G.low ? .5 : 1;
  sun.target.position.copy(c0); sun.position.copy(lt).multiplyScalar(70).add(c0); sky.scale.setScalar(G.camera.far * .05); sky.position.copy(G.camera.position);
}
