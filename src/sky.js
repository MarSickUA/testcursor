// Небо, солнце, туман и время суток. У каждой локации свой набор красок (SKY)
import { THREE, G, U, FOG, clamp, lerp, smooth } from './core.js';
import { noiseTex } from './terrain.js';

export const env = { night: 0, sun: U.uSunDir.value, sunColor: new THREE.Color(), skyLight: new THREE.Color(), light: 1 };
// Строка: время 0..1, зенит, горизонт, солнце, сила солнца, свет неба, свет от земли, сила рассеянного, цвет дымки у солнца
export const SKY = {
  isle: [
    [0, '#5b8fd0', '#ffc59a', '#ffb070', 1.7, '#cfd8ff', '#8a7a60', 1.35, '#ffb070'], [.07, '#3f93e0', '#d3ecf5', '#ffe6bd', 2.7, '#d5ecff', '#93a070', 1.45, '#fff0cf'], [.3, '#2b83df', '#bfe6f7', '#fff3d9', 3.1, '#d8f0ff', '#9aa66e', 1.5, '#f4fbff'],
    [.5, '#3f7fd0', '#ffdca6', '#ffd08a', 2.8, '#d9e2ff', '#a08c68', 1.4, '#ffe3a8'], [.58, '#46549f', '#ff9a68', '#ff8648', 1.9, '#bdb4e8', '#7a6070', 1.25, '#ffb060'], [.64, '#1f2a63', '#6f5a9a', '#8fa0ff', .55, '#8f98e0', '#4a4a78', 1.15, '#b06a90'],
    [.7, '#0c1540', '#2a3f78', '#93b4ff', 1.05, '#7d92e0', '#38406c', 1.1, '#3f5a9a'], [.93, '#0c1540', '#2a3f78', '#93b4ff', 1.05, '#7d92e0', '#38406c', 1.1, '#3f5a9a'], [.97, '#2f4d98', '#c58a9c', '#ffa98a', .7, '#a9a8e4', '#5f587c', 1.2, '#ffa080'], [1, '#5b8fd0', '#ffc59a', '#ffb070', 1.7, '#cfd8ff', '#8a7a60', 1.35, '#ffb070'],
  ],
  ash: [
    [0, '#3a2c3c', '#c06a48', '#ff9a60', 1.5, '#c9a7a0', '#5a3a34', 1.15, '#ff8a4a'], [.1, '#5a4a52', '#c99a7c', '#ffc890', 2.2, '#d8bfb0', '#6a4a3e', 1.2, '#ffb878'], [.5, '#54404a', '#d08a60', '#ffb070', 2.1, '#d0b0a4', '#6a4438', 1.15, '#ffa860'],
    [.62, '#241a2c', '#8a3a34', '#ff7a50', 1, '#a07a90', '#5a2c2a', 1.05, '#ff6a3a'], [.7, '#150f1e', '#4a1f28', '#ff9a80', .75, '#8a6a96', '#5a2622', 1, '#a8382a'], [.93, '#150f1e', '#4a1f28', '#ff9a80', .75, '#8a6a96', '#5a2622', 1, '#a8382a'], [1, '#3a2c3c', '#c06a48', '#ff9a60', 1.5, '#c9a7a0', '#5a3a34', 1.15, '#ff8a4a'],
  ],
  crypt: [[0, '#05060c', '#0b0d18', '#8fa8ff', .55, '#55608f', '#2a2434', .8, '#141a30'], [1, '#05060c', '#0b0d18', '#8fa8ff', .55, '#55608f', '#2a2434', .8, '#141a30']],
};
// Своя палитра локации: defSky('ash', [[время, зенит, горизонт, солнце, сила, свет неба, свет от земли, сила рассеянного, дымка у солнца], ...])
export const defSky = (k, rows) => { SKY[k] = rows.map(r => r.map(v => typeof v === 'string' ? new THREE.Color(v) : v)); }; for (const k in SKY) defSky(k, SKY[k]);

let sun, hemi, sky, u;
export function initSky() {
  const { scene } = G; hemi = new THREE.HemisphereLight(); sun = new THREE.DirectionalLight(); sun.castShadow = true; const s = G.low ? 1024 : 2048; sun.shadow.mapSize.set(s, s); const c = sun.shadow.camera; c.left = c.bottom = -30; c.right = c.top = 30; c.near = 1; c.far = 130; sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; scene.add(hemi, sun, sun.target); scene.fog = new THREE.Fog(0xffffff, 1, 2); G.sun = sun; G.hemi = hemi;
  u = { uTop: { value: new THREE.Color() }, uSc: { value: new THREE.Color() }, uNi: { value: 0 }, uCl: { value: 1 }, uN: { value: noiseTex() }, ...U };
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 d;void main(){d=position;vec4 q=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=q.xyww;}',
    fragmentShader: `varying vec3 d;uniform vec3 uTop,uSc;uniform float uNi,uTime,uCl;uniform sampler2D uN;${FOG}
    void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec3 c=mix(mix(uFogC,uFogS,pow(max(dot(v,uSunDir),0.),6.)*.65),uTop,smoothstep(0.,.45,y));
      float s=max(dot(v,uSunDir),0.); c+=uSc*(pow(s,900.)*4.+pow(s,24.)*.22+pow(s,5.)*.09);
      if(v.y>.02){ vec2 q=v.xz/(v.y+.18); float n=texture2D(uN,q*.13+uTime*.0012).r*.65+texture2D(uN,q*.37+uTime*.002).r*.35; float cl=smoothstep(.5,.64,n)*smoothstep(.02,.18,v.y)*uCl;
        c=mix(c,mix(uFogC*1.12+uSc*.07,uTop*.5,uNi*.6),cl*.8);
        vec2 g=floor(v.xz/(v.y+.4)*90.); float r=fract(sin(dot(g,vec2(12.98,78.23)))*43758.5); c+=uNi*step(.991,r)*(1.-cl)*smoothstep(.03,.3,v.y)*(.6+.4*sin(uTime*2.+r*900.))*1.2; }
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  sky = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), m); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky); G.sky = sky;
}
// key: набор красок; tod: время суток 0..1; (x,y,z): куда смотрит тень; far: дальность видимости
export function updateSky(key, tod, x, y, z, far = 170, outdoor = true) {
  const KF = SKY[key]; let i = 0; while (i < KF.length - 2 && KF[i + 1][0] <= tod) i++; const a = KF[i], b = KF[i + 1], t = clamp((tod - a[0]) / (b[0] - a[0])), L = (o, k) => o.copy(a[k]).lerp(b[k], t);
  env.night = !outdoor ? 1 : tod > .8 ? 1 - smooth(.92, .99, tod) : smooth(.58, .68, tod); const day = tod < .64, an = day ? lerp(.22, Math.PI - .2, tod / .64) : lerp(.5, 2.4, (tod - .64) / .36); if (outdoor) env.sun.set(Math.cos(an) * .85, Math.max(.28, Math.sin(an)), .5).normalize(); else env.sun.set(.35, .9, .3).normalize();
  L(sun.color, 3); sun.intensity = lerp(a[4], b[4], t); L(hemi.color, 5); L(hemi.groundColor, 6); hemi.intensity = lerp(a[7], b[7], t); env.sunColor.copy(sun.color); env.skyLight.copy(hemi.color); env.light = clamp(sun.intensity / 2.8, .2, 1);
  L(u.uTop.value, 1); L(U.uFogC.value, 2); L(U.uFogS.value, 8); U.uFogR.value.set(far * .28, far); u.uSc.value.copy(sun.color).multiplyScalar(env.light); u.uNi.value = outdoor ? env.night : 0; u.uCl.value = outdoor ? 1 : 0;
  U.uRim.value.copy(sun.color).lerp(hemi.color, .4).multiplyScalar(.35 + env.light * .55);
  const tx = 60 / sun.shadow.mapSize.x, sx = Math.round(x / tx) * tx, sz = Math.round(z / tx) * tx; sun.target.position.set(sx, y, sz); sun.position.copy(env.sun).multiplyScalar(60).add(sun.target.position); sky.scale.setScalar(G.camera.far * .05); sky.position.copy(G.camera.position);
}
