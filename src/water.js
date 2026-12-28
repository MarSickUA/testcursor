// Море вокруг острова. Плоскость едет за камерой, глубина и пена берутся из карты высот текущей локации
import { THREE, G, U, FOG } from './core.js';
import { noiseTex } from './terrain.js';
import { env } from './sky.js';

let w, u;
export function initWater() {
  u = { uH: { value: null }, uHalf: { value: 140 }, uNc: { value: 200 }, uN: { value: noiseTex() }, uSc: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() }, c3: { value: new THREE.Color() }, ...U };
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `varying vec3 w;uniform sampler2D uH,uN;uniform float uTime,uHalf,uNc;uniform vec3 uSc,uAmb,c1,c2,c3;${FOG}
    void main(){ vec2 uv=(w.xz+uHalf)/(uHalf*2.); float h=-5.5; if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.) h=texture2D(uH,(uv*uNc+.5)/(uNc+1.)).r;
      float n1=texture2D(uN,w.xz*.045+uTime*.012).r,n2=texture2D(uN,w.xz*.083-uTime*.017).r,n=n1+n2-1.;
      float d=max(0.,-h+n*.25+sin(uTime*.8)*.07);
      vec3 c=mix(c1,c2,smoothstep(.1,3.2,d)); c=mix(c,c3,smoothstep(3.,5.5,d));
      c*=uAmb; vec3 V=normalize(cameraPosition-w); vec3 nn=normalize(vec3((n1-.5)*.55,1.,(n2-.5)*.55));
      float fr=pow(1.-max(dot(V,nn),0.),4.); c=mix(c,uFogC*1.05,fr*.65);
      float sp=pow(max(dot(reflect(-uSunDir,nn),V),0.),120.); c+=uSc*sp*1.4;
      c+=uSc*smoothstep(.2,.24,n)*.09;
      float band=sin(d*7.-uTime*1.1+n*5.); float foam=smoothstep(.55,.8,band)*smoothstep(1.15,.2,d)*.7+smoothstep(.2,.06,d);
      c=mix(c,uAmb*1.05,clamp(foam,0.,1.)*.85);
      float a=max(smoothstep(0.,.05,d)*mix(.5,.94,smoothstep(.1,2.4,d)),clamp(foam,0.,1.)*.8*step(.005,d));
      vec3 dv=w-cameraPosition; float f=smoothstep(uFogR.x,uFogR.y,length(dv)); a=mix(a,1.,f);
      gl_FragColor=vec4(applyFog(c,dv,cameraPosition.y),a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  w = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), m); w.renderOrder = 2; w.frustumCulled = false; w.visible = false; G.scene.add(w); G.water = w;
}
// terrain: чей берег; colors: мелко, средне, глубоко. null прячет море
export function setWater(terrain, colors = ['#70e4dd', '#26a2c8', '#1a73a6']) { w.visible = !!terrain; if (!terrain) return; u.uH.value = terrain.hTex; u.uHalf.value = terrain.half; u.uNc.value = terrain.n; u.c1.value.set(colors[0]); u.c2.value.set(colors[1]); u.c3.value.set(colors[2]); }
export function updateWater() { if (!w.visible) return; w.position.set(G.camera.position.x, 0, G.camera.position.z); u.uSc.value.copy(env.sunColor).multiplyScalar(env.light); u.uAmb.value.copy(env.skyLight).multiplyScalar(.35 + env.light * .7); }
