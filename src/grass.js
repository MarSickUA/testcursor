// Трава целиком на видеокарте: поле «едет» за героем, высота и густота берутся из карты локации
import { THREE, G, U, rng } from './core.js';

let x, gu; const MAX = 15000;
export function initGrass() {
  const R0 = 52, r = rng(3), g = new THREE.InstancedBufferGeometry(), P = [], B = [];
  for (let b = 0; b < 4; b++) { const a = b * 1.7 + .3, o = b * .13 - .2, cx = Math.cos(a), cz = Math.sin(a), w = .055, h = .75 + (b % 2) * .25; for (const [s, t] of [[-1, 0], [1, 0], [.7, .55], [-1, 0], [.7, .55], [-.7, .55], [-.7, .55], [.7, .55], [0, 1]]) { P.push(cx * w * s + o * cz + t * t * .22 * cz, t * h, cz * w * s + o * cx - t * t * .22 * cx); B.push(t); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('tip', new THREE.Float32BufferAttribute(B, 1));
  g.setAttribute('off', new THREE.InstancedBufferAttribute(Float32Array.from({ length: MAX * 3 }, () => r()), 3)); g.instanceCount = MAX;
  gu = { uC: { value: new THREE.Vector2() }, uPl: { value: new THREE.Vector3() }, uH: { value: null }, uT: { value: null }, uHalf: { value: 140 }, uNc: { value: 200 }, uK: { value: 1 } };
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, gu);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float tip;attribute vec3 off;uniform vec2 uC;uniform vec3 uPl;uniform sampler2D uH,uT;uniform float uTime,uHalf,uNc,uK,uWind;varying vec3 vG;')
      .replace('#include <begin_vertex>', `float R=${R0.toFixed(1)}; vec2 w=mod(off.xy*R-uC,R)-R*.5+uC; vec2 guv=(w+uHalf)/(uHalf*2.);
        vec4 hm=texture2D(uH,(guv*uNc+.5)/(uNc+1.)); float k=smoothstep(.12+off.z*.35,.55+off.z*.35,hm.g)*smoothstep(R*.5,R*.36,length(w-uC))*(.42+off.z*.42)*uK;
        float an=off.z*40.; mat2 ro=mat2(cos(an),sin(an),-sin(an),cos(an)); vec3 transformed=position*k; transformed.xz=ro*transformed.xz*1.5;
        float gu=(sin(uTime*1.6+w.x*.22+w.y*.16)+.5*sin(uTime*3.7+w.x*.8))*uWind; transformed.xz+=vec2(.13,.08)*gu*tip*tip*k;
        vec2 aw=w-uPl.xz; float pd=length(aw); transformed.xz+=normalize(aw+.001)*smoothstep(1.1,.2,pd)*tip*.45*k; transformed.y*=1.-smoothstep(1.,.2,pd)*.55;
        transformed+=vec3(w.x,hm.r-.03,w.y); if(k<.05) transformed=vec3(0.,-90.,0.);
        vec3 gc=texture2D(uT,guv).rgb; vG=gc*mix(.72,1.38,tip)+vec3(.05,.045,0.)*tip*off.z;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);vec3 nonPerturbedNormal=normal;');
  };
  x = new THREE.Mesh(g, m); x.frustumCulled = false; x.receiveShadow = true; x.visible = false; G.scene.add(x); G.grass = x;
}
// k: высота травы, 1 = обычная. null прячет
export function setGrass(terrain, k = 1) { x.visible = !!terrain; if (!terrain) return; gu.uH.value = terrain.hTex; gu.uT.value = terrain.map; gu.uHalf.value = terrain.half; gu.uNc.value = terrain.n; gu.uK.value = k; }
export function updateGrass(px, py, pz) { gu.uC.value.set(px, pz); gu.uPl.value.set(px, py, pz); }
export const grassAmount = f => { if (x) x.geometry.instanceCount = Math.round(MAX * f); };
