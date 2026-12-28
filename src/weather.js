// Погода уличных локаций: ясно, облачно, дождь, утренний туман, гроза. На Пепельном острове вместо дождя пепел с искрами, на вершине горы снег
import { THREE, G, U, FOG, clamp, damp, lerp, smooth, rng, rand } from './core.js';
import { OUT } from './nature-mat.js';
import { env } from './sky.js';
import { view } from './nature-view.js';
import { sfx } from './audio.js';

// rain, cloud, fog, wet: 0..1, читают небо, земля, вода, живность и звук; wind: сила ветра, 1 = обычный. force: 'clear' | 'cloudy' | 'rain' | 'fog' | 'storm' | null (для проверок)
Object.assign(env, { rain: 0, cloud: 0, fog: 0, wet: 0, wind: 1, flash: 0, bow: 0, force: null, kind: 'clear' });
const KIND = { clear: { cloud: .06, rain: 0, fog: 0, wind: 1 }, cloudy: { cloud: .72, rain: 0, fog: 0, wind: 1.25 }, rain: { cloud: .92, rain: .72, fog: 0, wind: 1.55 }, storm: { cloud: 1, rain: 1, fog: 0, wind: 2.3 }, fog: { cloud: .22, rain: 0, fog: .85, wind: .45 } };
// Расписание по игровым часам: первый день ясный до самой ночи, утром второго дождь и радуга, дальше как выпадет
const PART = 115, FIRST = ['clear', 'clear', 'clear', 'clear', 'rain', 'clear', 'cloudy'], h1 = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
function plan(clock, tod) { const n = Math.floor(clock / PART), h = h1(n), day = Math.floor(clock / 460 + .5), dawn = smooth(.945, .97, tod) + 1 - smooth(.05, .095, tod); if (clock > 300 && dawn > .5 && (tod > .9 || tod < .1) && h1(day + 71) < .45) return 'fog'; if (tod > .62 && tod < .94 && h1(n + 31) < .55) return 'clear'; return FIRST[n] || (h < .5 ? 'clear' : h < .7 ? 'cloudy' : h < .91 ? 'rain' : 'storm'); }

let rain, ru, bolt, last = null, strike = 6, seq = [], thunder = [];
export function initWeather() {
  // Капли и брызги одним вызовом: k.w < .75 капля, иначе всплеск на земле. Высоту земли берут из карты локации
  const N = 2600, r = rng(17), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('k', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N * 4 }, () => r()), 4)); g.instanceCount = N; g.n = N;
  ru = { uHt: { value: null }, uSz: { value: 280 }, uNc: { value: 200 }, uAmt: { value: 0 }, uMode: { value: 0 }, uVel: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uFw: { value: new THREE.Vector2() }, uDr: { value: new THREE.Vector3() } };
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, ...ru }, vertexShader: `attribute vec4 k;uniform sampler2D uHt;uniform float uTime,uSz,uNc,uAmt,uMode;uniform vec3 uVel,uDr;uniform vec2 uFw;varying vec2 vU;varying vec3 vP;varying vec2 vA;
    float gnd(vec2 q){return max(texture2D(uHt,((q/uSz+.5)*uNc+.5)/(uNc+1.)).r,0.);}
    void main(){ vU=vec2(position.x,position.y*2.-1.); vA=vec2(1.,0.); float on=step(fract(k.x*7.31+k.z*3.7),uAmt); vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),p;
      if(uMode<.5&&k.w>.80){ float t=uTime*2.3+k.y*9.,c=floor(t),f=t-c; vec2 h=fract(sin(vec2(dot(vec3(k.xy,c),vec3(12.98,78.2,37.7)),dot(vec3(k.yx,c),vec3(39.3,11.1,83.1))))*43758.5)-.5; vec2 q=cameraPosition.xz+uFw*8.+h*20.; p=vec3(q.x,gnd(q)+.02,q.y); float s=.045+.075*f; p+=X*position.x*s+vec3(0.,1.,0.)*position.y*s*1.5; vA=vec2((1.-f)*.6,1.+f); }
      else if(uMode<.5){ vec3 B=vec3(22.,14.,22.); vec3 o=k.xyz*B+uVel*uTime*(.85+k.w*.4); vec3 c=cameraPosition+vec3(uFw.x*8.5,-1.5,uFw.y*8.5); p=mod(o-c+B*.5,B)-B*.5+c; vec3 d=normalize(uVel),v=normalize(p-cameraPosition),s=normalize(cross(d,v)); float gy=gnd(p.xz),l=.42+k.w*.55; if(p.y<gy) on=0.; float q=distance(p,cameraPosition); p+=s*position.x*(.0060+.0013*q)-d*position.y*l; vA.x=mix(.26,.46,k.y)*smoothstep(1.2,4.,q); }
      else { vec3 B=vec3(24.,13.,24.); float e=step(.80,k.w)*step(uMode,1.5); vec3 o=k.xyz*B+uDr*mix(1.,-.8,e)+vec3(sin(uTime*(.5+k.y)+k.x*40.),0.,cos(uTime*(.4+k.x)+k.z*40.))*(.5+e*.4); vec3 c=cameraPosition+vec3(uFw.x*8.,.5,uFw.y*8.); p=mod(o-c+B*.5,B)-B*.5+c; if(p.y<gnd(p.xz)-.05) on=0.; float s=mix(.022+k.w*.030,.020,e)*(1.+.05*distance(p,cameraPosition)),a=uTime*(1.+k.y*2.)+k.z*30.; vec2 q=vec2(position.x,position.y*2.-1.)*s; q.x*=mix(.35+.65*abs(cos(a)),1.,e); p+=X*q.x+Y*q.y; vA=vec2(mix(.85,1.,e)*smoothstep(.6,1.6,distance(p,cameraPosition)),e>.5?-1.-abs(sin(a*2.)):0.); }
      vP=p; gl_Position=on>.5?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.); }`,
    fragmentShader: `varying vec2 vU;varying vec3 vP;varying vec2 vA;uniform vec3 uCol;uniform float uMode;${FOG}
    void main(){ float a; vec3 c=uCol; if(uMode<.5&&vA.y>.5){ float y=vU.y*.5+.5,x=abs(vU.x),f=vA.y-1.; a=smoothstep(.22,.05,abs(x-(.25+.55*f*y))-.02)*smoothstep(1.,.2,y+f*.4)+smoothstep(.16,.02,abs(length(vec2(vU.x,(y-.05)*2.6))-.35-f*.6))*.6; } else if(uMode<.5) a=smoothstep(1.,.2,abs(vU.x))*smoothstep(-1.,.4,vU.y)*smoothstep(1.,.7,vU.y); else { a=smoothstep(1.,.35,length(vU)); if(vA.y<-.5) c=vec3(3.4,1.05,.18)*(-vA.y); }
      a*=vA.x; if(a<.01) discard; gl_FragColor=vec4(vA.y<-.5?c:applyFog(c,vP-cameraPosition,cameraPosition.y),a);${OUT}}` });
  rain = new THREE.Mesh(g, m); rain.name = 'осадки'; rain.frustumCulled = false; rain.visible = false; rain.renderOrder = 6; G.scene.add(rain);
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(40 * 3 * 2), 3)); const I = []; for (let i = 0; i < 39; i++) if (i !== 23) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); bg.setIndex(I); bolt = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 6, 9), side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false })); bolt.name = 'молния'; bolt.frustumCulled = false; bolt.visible = false; bolt.renderOrder = 5; G.scene.add(bolt);
}
// Ломаная молния вдали и одна ветка
function shape() {
  const c = G.camera, yaw = Math.atan2(-c.matrixWorld.elements[8], -c.matrixWorld.elements[10]) + rand(-.5, .5) * Math.min(1, c.aspect), d = rand(90, 170), P = bolt.geometry.attributes.position, rx = Math.cos(yaw), rz = -Math.sin(yaw), X = c.position.x + Math.sin(yaw) * d, Z = c.position.z + Math.cos(yaw) * d; let o = 0, y = 78, w = 1.1; const at = []; const put = (i) => { P.setXYZ(i * 2, X + rx * (o - w), y, Z + rz * (o - w)); P.setXYZ(i * 2 + 1, X + rx * (o + w), y, Z + rz * (o + w)); };
  for (let i = 0; i < 24; i++) { put(i); at.push([o, y]); o += rand(-3.4, 3.4); y -= 78 / 23; w *= .955; } [o, y] = at[9]; w = .5; const k = rand() < .5 ? 1 : -1; for (let i = 24; i < 40; i++) { put(i); o += k * rand(.4, 2.8); y -= 2.6; w *= .88; } P.needsUpdate = true;
}
const tgt = {};
// Каждый кадр, до updateSky. zone.outdoor === false: под крышей погоды нет
export function updateWeather(dt, time, zone, tod) {
  view.zone = zone; const out = !!zone.outdoor, ash = zone.id === 'ash', snap = last !== zone.id || G.title && time < 1; last = zone.id; const k = env.kind = !out ? 'none' : env.force || (G.title || ash ? 'clear' : plan(G.clock, tod)), K = KIND[k] || KIND.clear; Object.assign(tgt, K); if (!out) Object.assign(tgt, { cloud: 0, rain: 0, fog: 0, wind: 0 }); else if (ash) Object.assign(tgt, { cloud: .25, rain: 0, fog: K.fog, wind: 1.2 });
  const sp = env.force ? 1.1 : .16, was = env.rain, to = (n, v, q = sp) => { env[n] = snap ? v : Math.abs(env[n] - v) < .003 ? v : damp(env[n], v, q, dt); }; to('cloud', tgt.cloud); to('fog', tgt.fog, sp * .8); to('rain', env.cloud > .5 || !tgt.rain ? tgt.rain : 0); to('wind', tgt.wind + (out ? Math.sin(time * .13) * .12 + Math.sin(time * .31 + 2) * .08 : 0), 1);
  env.wet = !out || ash ? 0 : snap ? (tgt.rain > .3 ? 1 : 0) : clamp(env.wet + dt * (env.rain > .1 ? env.rain * (env.force ? 1 : .1) : env.force ? -.6 : -.016)); U.uWet.value = env.wet; U.uRain.value = env.rain; U.uWind.value = out ? env.wind : .4; const cs = U.uCs.value; cs.x -= dt * 2.6 * env.wind; cs.y -= dt * 1.3 * env.wind;
  // радуга: дождь только что кончился, а солнце уже светит
  env.bow = out && !ash ? damp(env.bow, env.wet > .35 && env.rain < .25 && env.cloud < .6 && env.night < .3 ? 1 : 0, .35, dt) : 0;
  // гроза: двойная вспышка, гром приходит позже
  if (k === 'storm' && env.rain > .5 && (strike -= dt) < 0) { strike = rand(5, 13); shape(); seq = [[0, 1], [.09, .15], [.16, .8], [.34, 0]]; seq.t = 0; thunder.push(rand(.35, 2.2)); if (G.look && !G.title) G.look.flash = Math.max(G.look.flash || 0, .05); }
  if (seq.length) { seq.t += dt; let v = 0; for (let i = 0; i < seq.length - 1; i++) if (seq.t >= seq[i][0] && seq.t < seq[i + 1][0]) v = lerp(seq[i][1], seq[i + 1][1], (seq.t - seq[i][0]) / (seq[i + 1][0] - seq[i][0])); env.flash = v; bolt.visible = v > .08; bolt.material.opacity = Math.min(1, v * 1.4); if (seq.t > seq.at(-1)[0]) { seq = []; env.flash = 0; bolt.visible = false; } }
  if (thunder.length) thunder = thunder.filter(t => { t -= dt; if (t > 0) return true; sfx.thunder?.(); return false; }).map(t => t - dt);
  // осадки вокруг камеры
  const T = zone.terrain, top = zone.id === 'isle' ? smooth(11.5, 14, G.camera.position.y - 2) * (G.title ? 0 : 1) : 0, mode = ash ? 1 : top > .3 ? 2 : 0, amt = ash ? .8 : mode === 2 ? Math.max(.35 * top, env.rain) : env.rain; rain.visible = out && !!T && amt > .02; if (!rain.visible) return;
  ru.uHt.value = T.hTex; ru.uSz.value = T.size; ru.uNc.value = T.n; ru.uAmt.value = amt; ru.uMode.value = mode; ru.uVel.value.set(3.2 * env.wind * .8, -17, 2.2 * env.wind * .8); const s = mode === 1 ? .55 : 1; ru.uDr.value.add(_d.set(.8 * env.wind * s * dt, -(mode === 1 ? .75 : 1.25) * dt, .5 * env.wind * s * dt)); rain.geometry.instanceCount = rain.geometry.n * (G.low ? .5 : 1);
  const e = G.camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; ru.uFw.value.set(-e[8] / l, -e[10] / l); const L = .30 + env.light * .75; if (mode === 1) ru.uCol.value.set('#6d6468').multiplyScalar(L); else ru.uCol.value.copy(env.skyLight).multiplyScalar(mode === 2 ? L * 1.15 : L * 1.05); if (env.flash) ru.uCol.value.addScalar(env.flash);
}
const _d = new THREE.Vector3();
