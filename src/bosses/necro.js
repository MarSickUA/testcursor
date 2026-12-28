// Король костей: сидит на троне, просыпается, три фазы. Парит, пока опасен; опустился и поник, значит устал и его можно бить
//   1: веер осколков, шипы по следу героя      2: щит на слугах, стена костей с проходом, клетка      3: спираль, лучи, всё вместе
// Приёмы записаны генераторами: yield 0.5 = подождать полсекунды
import { THREE, G, U, clamp, damp, angDiff, rand, pick, dist2, geo, p as P, merge } from '../core.js';
import { heightAt } from '../zone.js';
import { defMob, SKEL, spawnMob, hitMob, mobs, move, face, mid } from '../mobs.js';
import { shots, power } from '../combat.js';
import { Rig } from '../rig.js';
import { S } from '../data.js';
import { ring, burst, spark, quake, buzz, text } from '../fx.js';
import { vfx } from '../vfx.js';
import { flash } from '../lamps.js';
import { look } from '../post.js';
import { noiseTex } from '../terrain.js';
import { sfx } from '../audio.js';
import { liveMat, sigil } from '../zones/crypt-live.js';
import { END, ADD } from '../zones/crypt-mat.js';

const PI = Math.PI, X0 = 0, Z0 = -36.4, R = 9.2, Y = -2.8, COL = ['', '#9a86ff', '#d860ff', '#ff4a78'], EYE = ['', '#8ff4ff', '#e08aff', '#ff4a5a'], RED = '#ff3b4a'; // центр, радиус и пол зала, цвета магии и глаз по фазам
let K; // бой идёт один на всю игру
const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), M4 = new THREE.Matrix4(), CC = new THREE.Color(), phase = m => m.hp > m.max * .66 ? 1 : m.hp > m.max * .33 ? 2 : 3, sm = k => k * k * (3 - 2 * k);
const glowM = (vs, fs, u, o) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uN: { value: noiseTex() }, ...u }, vertexShader: vs, fragmentShader: fs + (o?.blending ? END : ADD), ...o });

defMob('necro', {
  n: 'Король костей', boss: true, rig: 'necromancer', k: 1.55, look: { dis: '#ffe3a0', rim: 2.6, emissive: '#160a24', glowColor: EYE[1] }, c: { ...SKEL, idle: 'Idle_B', walk: ['Idle_B', 1], run: ['Idle_B', 1], hit: ['Hit_A'], die: ['Death_B'] }, hp: 1800, dmg: 20, spd: 2.7, r: .85, h: 2.6, see: 99, range: 4, wind: .8, cd: 1, xp: 0, und: true, heavy: true, fx: '#e8e4d4', zoom: 1.35, res: { ice: .8 },
  loot: [['soul', 1, 1], ['coin', 40, 40], ['crystal', 4, 4], ['potion', 2, 2]], init(m) { K.staff(m.R); }, ai(m, d, dt, time) { K.ai(m, d, dt, time); }, die(m) { K.fall(m); },
});

// Чем сильнее оружие героя, тем король крепче: бой держится 45-75 секунд и на втором, и на третьем мече
const tough = () => { const k = Math.max(...['sword', 'bow', 'staff'].map(k => S.gear[k] ? power(k) : 0)) / 27; return clamp(k < 1 ? .4 + .6 * k : 1 + (k - 1) * 1.2, .78, 3); };

export class King {
  constructor(zone) { // всё, что рисует бой: осколки, кости, лучи, щит и рисунки на полу, по одному вызову
    K = this; this.zone = zone; const g = this.g = new THREE.Group(); zone.group.add(g); this.B = []; this.L = []; this.sv = []; this.wv = []; this.f = this.eye = 1; this.obst = zone.colliders.all.filter(o => !o.wall && o !== zone.prizeCol && dist2(o.x, o.z, X0, Z0) < R - .3).map(o => ({ x: o.x, z: o.z, r: (o.r ?? Math.min(o.hx, o.hz)) + .12 }));
    // осколок со шлейфом
    const sh = new THREE.OctahedronGeometry(1, 0).scale(.13, .13, .42), q = new THREE.PlaneGeometry(1, 1).toNonIndexed().rotateX(-PI / 2).scale(.95, 1, 2.3).translate(0, 0, -.72), n0 = sh.attributes.position.count, n = n0 + 6, gb = new THREE.BufferGeometry(), po = new Float32Array(n * 3), uv = new Float32Array(n * 3); po.set(sh.attributes.position.array); po.set(q.attributes.position.array, n0 * 3); for (let j = 0; j < 6; j++) uv.set([q.attributes.uv.getX(j), q.attributes.uv.getY(j), 1], (n0 + j) * 3); gb.setAttribute('position', new THREE.BufferAttribute(po, 3)); gb.setAttribute('w', new THREE.BufferAttribute(uv, 3));
    this.bm = new THREE.InstancedMesh(gb, glowM('attribute vec3 w;varying vec3 v;varying float y;void main(){v=w;y=position.y;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}', 'varying vec3 v;varying float y;uniform vec3 c;void main(){float x=abs(v.x-.5)*2.,h=length((v.xy-vec2(.5,.19))*vec2(1.,2.4));vec3 o=v.z<.5?mix(c,vec3(1.),.62+y*2.)*2.6:c*(pow(max(0.,1.-x),2.4)*smoothstep(1.,.16,v.y)*smoothstep(0.,.2,v.y)*1.25+pow(max(0.,1.-h*2.),2.)*1.5);gl_FragColor=vec4(o,1.);', { c: { value: new THREE.Color(COL[1]) } }), 200); this.bm.renderOrder = 4;
    // кость из земли: шипы, стены, клетка
    const bn = merge([P(geo.cyl(.2, .3, .95, 6), '#a89a80', [0, .4, 0], undefined, [1, 1, 1], { top: '#e8dcc0', flat: true }), P(geo.cyl(.12, .2, .8, 6), '#c8bba0', [.05, 1.22, 0], [0, 0, -.13], [1, 1, 1], { top: '#f4ead2', flat: true }), P(geo.cone(.12, .85, 6), '#e0d4b8', [.2, 1.98, 0], [0, 0, -.3], [1, 1, 1], { top: '#fffaf0', flat: true }), P(geo.sph(.2, 6, 4), '#c0b296', [-.13, .74, .1], undefined, [1, .7, 1], { top: '#f0e6cc' })]);
    this.pm = new THREE.InstancedMesh(bn, liveMat(), 90); this.pm.castShadow = this.pm.receiveShadow = true;
    // лучи и нити к слугам: два скрещённых листа от 0 до 1 вдоль z
    const r1 = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).rotateY(PI).translate(0, 0, .5), r2 = r1.clone().rotateZ(PI / 2), rb = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['uv', 2]]) { const A = new Float32Array(8 * s); A.set(r1.attributes[k].array); A.set(r2.attributes[k].array, 4 * s); rb.setAttribute(k, new THREE.BufferAttribute(A, s)); } const I = [...r1.index.array]; rb.setIndex([...I, ...I.map(i => i + 4)]); this.rk = new THREE.InstancedBufferAttribute(new Float32Array(8 * 4), 4); rb.setAttribute('iK', this.rk);
    this.rm = new THREE.InstancedMesh(rb, glowM('attribute vec4 iK;varying vec2 v;varying vec4 k;varying float l;void main(){v=uv;k=iK;l=length(instanceMatrix[2].xyz);gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}', 'varying vec2 v;varying vec4 k;varying float l;uniform float uTime;uniform sampler2D uN;void main(){float x=abs(v.x-.5)*2.,y=min(v.y,1.-v.y),n=texture2D(uN,vec2(v.y*l*.16-uTime*1.6,v.x*.35+k.w)).r,h=pow(max(0.,1.-x),2.),c=smoothstep(.34+n*.12,.05,x);vec3 o=k.rgb*(h*(.35+n*1.1)+c*1.7)+vec3(1.)*c*c*.55*dot(k.rgb,vec3(.4));gl_FragColor=vec4(o*smoothstep(0.,.012,y),1.);'), 8); this.rm.renderOrder = 4;
    // щит
    this.sh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), glowM('varying vec3 n,v,w;void main(){vec4 q=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-q.xyz;w=position;gl_Position=projectionMatrix*q;}', 'varying vec3 n,v,w;uniform float uTime,k,h;uniform vec3 c;uniform sampler2D uN;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),1.7),a=atan(w.x,w.z)*1.91,y=w.y*4.6;vec2 e=abs(fract(vec2(a+floor(y)*.5,y))-.5);float g=smoothstep(.4,.5,max(e.x,e.y)),s=texture2D(uN,vec2(a*.16,w.y*.4-uTime*.12)).r;gl_FragColor=vec4(c*(f*1.15+g*(.12+s*.5)+s*s*.25+h*(.6+g))*k,1.);', { k: { value: 0 }, h: { value: 0 }, c: { value: new THREE.Color('#b45cff') } }, { side: THREE.FrontSide })); this.sh.renderOrder = 5;
    // рисунки-предупреждения: сектор и полосы катящейся стены
    const tel = (fs, u) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), glowM('varying vec2 u;void main(){u=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', 'varying vec2 u;uniform float uTime,t;uniform vec3 c;' + fs, { t: { value: 0 }, c: { value: new THREE.Color(RED) }, ...u }, { blending: THREE.NormalBlending, depthTest: false })); o.renderOrder = 3; g.add(o); o.u = o.material.uniforms; return o; };
    this.sec = tel('uniform float a;void main(){float d=length(u),g=abs(atan(u.x,u.y));if(d>1.||g>a||d<.09)discard;float e=smoothstep(a-.03/max(d,.2),a,g)*.75+smoothstep(.975,.99,d)*.6;gl_FragColor=vec4(c,(.13+e+step(d,t)*.2+.1*smoothstep(.8,1.,sin(d*26.-uTime*12.)))*smoothstep(1.,.75,d*.6));', { a: { value: .7 } });
    this.lane = [0, 1].map(() => tel('uniform float g,w,s;void main(){float d=length(u);if(d>1.||u.y<s)discard;float x=abs(u.x-g)-w,k=smoothstep(.3,1.,t)*.08+.1,ch=smoothstep(.5,.62,fract(u.y*5.5+abs(fract(u.x*4.)-.5)-uTime*1.8));vec3 q=x>0.?c:vec3(.3,1.,.72);float a=x>0.?k+ch*.13:.05+ch*.12;a+=smoothstep(.02,.004,abs(x))*.8;gl_FragColor=vec4(q,a*smoothstep(0.,.15,t));', { g: { value: 0 }, w: { value: .19 }, s: { value: -2 } }));
    for (const o of [this.bm, this.pm, this.rm]) o.frustumCulled = false; g.add(this.bm, this.pm, this.rm, this.sh); this.sig = sigil('rune', X0, Z0, 3, '#c46aff'); this.sigK = 0; this.fx = [this.sec, ...this.lane, this.sh, this.sig, this.bm, this.pm, this.rm]; for (const o of this.fx) o.visible = false;
  }
  staff(rig) { rig.hold('r', 'skeleton-staff', { scale: 1.15 }); }
  // Трон снова занят, если король ещё не побеждён
  reset() {
    this.on = this.over = this.shield = this.gone = false; this.m = this.co = this.ray = null; this.f = this.eye = 1; this.B.length = this.L.length = this.wv.length = 0; this.sv = []; this.sigK = 0; this.dropCage(); for (const o of this.fx) o.visible = false;
    if (S.flags.necro) { this.doll?.dispose(); this.doll = null; return; } if (!this.doll) { const D = this.doll = new Rig('necromancer', { scale: 1.55, rim: 2.6 }); this.staff(D); D.loop('Sit_Chair_Idle', { fade: 0, speed: .5 }); D.obj.position.set(X0, -1.86, -43.32); this.g.add(D.obj); D.update(.01); } this.doll.obj.visible = true; this.doll.gm.color.set('#1c3038');
  }
  puff(x, z, n = 9) { const y = heightAt(x, z); vfx.smoke(x, y + .3, z, { n, s: 1.5, color: '#43306e', l: .8, up: 1.5, v: 1.5 }); spark(x, y + 1.2, z, COL[this.f], { n: 26, v: 3, up: 2.4, s: .34, l: .7, spread: .6 }); }

  // ---------- заставка: решётка падает, глаза загораются, король встаёт.
  *intro() {
    const D = this.doll; this.on = true; this.zone.barsM.set(true); G.cine({ x: X0, z: -43, y: -.75, dist: 6.4, pitch: .16, yaw: 0, t: 3.9 }); sfx.laugh(); yield .9; for (let i = 0; i < 12; i++) { D.gm.color.set(EYE[1]).multiplyScalar(i / 12 * 3.4); yield .04; } G.ui.title('Король костей', 'Он погасил маяк'); flash(X0, 0, -42, EYE[1], 40, 9, .5); yield .7;
    D.obj.visible = false; const m = this.m = spawnMob('necro', X0, -42.1, { rot: 0, stay: true, hp: tough() }); m.aggro = 99; m.low = m.hold = true; m.R.shot('Skeletons_Taunt_Longer', { fade: .2, speed: 1.15 }); this.puff(X0, -42.1); sfx.roar(); quake(.8); buzz(120); vfx.wave(X0, -42.1, 6, COL[2], .7); this.co = this.life(m); this.wait = 2.3;
  }
  // ---------- порядок боя: два приёма, передышка
  *life(m) {
    m.low = m.hold = false; m.go = 1; yield .5; for (;;) {
      const f = phase(m); if (f > this.f) { this.f = f; yield* this.turn(m, f); continue; }
      const deck = [, ['fan', 'chain'], ['sweep', 'cage', 'fan', 'chain'], ['spiral', 'rays', 'sweep', 'storm', 'cage']][f];
      for (let i = 0; i < 2 && phase(m) === f; i++) { if (dist2(m.x, m.z, G.player.x, G.player.z) < 2.9 && Math.random() < .75) yield* this.nova(m); const a = pick(deck.filter(k => k !== this.last && (f === 1 || k !== this.last2))); this.last2 = this.last; this.last = a; yield* this[a](m); m.go = 1; m.hold = false; yield f === 3 ? .3 : .55; }
      if (phase(m) === f) yield* this.rest(m, f === 1 ? 3 : 2.8);
    }
  }
  cast(m, c, w, o = {}) { m.st = 'wind'; m.t = 0; m.w = w; m.R.shot(c, { fade: .14, out: .25, ...o }); }
  // Устал: опускается, глаза гаснут
  *rest(m, T) { m.go = 0; m.low = true; m.st = 'chase'; m.R.shot('Skeletons_Inactive_Standing_Pose', { hold: true, fade: .3 }); this.eye = .06; text(m.x, mid(m) + 1.7, m.z, 'Устал', 'dodge'); for (let t = 0; t < T && phase(m) === this.f; t += .1) { if (Math.random() < .3) spark(m.x + rand(-.5, .5), m.y + 2.6, m.z + rand(-.5, .5), '#ffe08a', { v: .3, up: .3, s: .2, l: .6 }); yield .1; } this.eye = 1; m.low = false; m.R.shot('Skeletons_Awaken_Standing', { speed: 1.7, fade: .12 }); yield .4; m.go = 1; }
  // Исчезает в тёмном дыму; куда выйдет, видно по кругу на полу
  *blink(m, x, z, hit) { m.go = 0; sfx.teleport(); m.immune = this.gone = true; this.puff(m.x, m.z); yield .25; m.x = x; m.z = z; m.kx = m.kz = 0; ring(x, z, hit ? 2.7 : 1.5, .8, hit ? RED : '#b45cff', hit ? (a, b) => this.on && this.boom(a, b, 2.7, 18, 7) : null, !hit); yield .68; this.gone = false; this.puff(x, z); m.rot = this.aim(m); m.immune = this.shield; yield .3; }
  spot(min = 5) { const L = []; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, x = X0 + Math.sin(a) * 5.6, z = Z0 + Math.cos(a) * 5.6; if (this.obst.every(o => dist2(o.x, o.z, x, z) > o.r + 1.1) && dist2(x, z, G.player.x, G.player.z) > min) L.push([x, z]); } return pick(L) || [X0, Z0]; }
  // Удар из земли: кости торчком, искры, урон
  boom(x, z, r, dmg, n = 5) { const y = heightAt(x, z), p = G.player, c = COL[this.f]; sfx.bones(); quake(.4); buzz(35); burst(x, y + .3, z, '#e8dcc0', 9, 4.4, .13); spark(x, y + .4, z, c, { n: 14, v: r * 1.8, up: 2.4, s: .34, l: .5 }); flash(x, y + 1, z, c, 34, r * 3.2, .3); for (let i = 0; i < n; i++) { const a = i / n * 6.28 + rand(-.3, .3), d = i ? r * rand(.35, .75) : 0; this.bone(x + Math.sin(a) * d, z + Math.cos(a) * d, { s: rand(.6, .95) * (i ? 1 : 1.25), a: a - PI / 2, tilt: i ? .42 : .05, T: rand(.55, .8), up: .07 }); } if (!p.dead && dist2(p.x, p.z, x, z) < r) G.hurt(dmg, x, z, this.m); }
  bone(x, z, o) { if (this.L.length < 90) this.L.push({ x, z, y: heightAt(x, z), s: 1, a: 0, tilt: 0, t: 0, T: 1, up: .14, down: .3, ...o }); }
  bolt(a, v, dmg = 12) { const m = this.m; if (this.B.length < 200) this.B.push({ x: m.x + Math.sin(a) * .9, z: m.z + Math.cos(a) * .9, y: m.y + 1.05, a, v, dmg, t: 0 }); }
  aim(m, lead = 0) { const p = G.player; return Math.atan2(p.x + Math.sin(p.mA ?? 0) * p.v * lead - m.x, p.z + Math.cos(p.mA ?? 0) * p.v * lead - m.z); }
  mark(x, z, r, t, dmg, n) { const k = Math.min(1, (R - .8) / (dist2(x, z, X0, Z0) || 1)); ring(X0 + (x - X0) * k, Z0 + (z - Z0) * k, r, t, RED, (a, b) => this.on && this.boom(a, b, r, dmg, n)); }
  under(l = 0) { const p = G.player; return [p.x + Math.sin(p.mA ?? 0) * p.v * l, p.z + Math.cos(p.mA ?? 0) * p.v * l]; } // где герой окажется через l секунд

  // ---------- приёмы
  *fan(m) {
    if (dist2(m.x, m.z, G.player.x, G.player.z) < 4) yield* this.blink(m, ...this.spot()); m.go = 0; const f = this.f, n = 2 + f, w = f > 1 ? .8 : .62; this.cast(m, 'Ranged_Magic_Raise', .95, { speed: 1.7, to: 1.7 }); this.show(this.sec, m.x, m.z, 11, .95, { follow: m, a: w }); yield .7; m.hold = true; yield .25;
    for (let i = 0; i < n; i++) { const a = i ? this.aim(m, .25) : m.rot, k = 5 + f - i % 2; m.rot = a; m.R.shot('Ranged_Magic_Shoot', { from: .16, speed: 1.7, fade: .04 }); sfx.shoot(); flash(m.x, m.y + 1.6, m.z, COL[f], 26, 7, .2); for (let j = 0; j < k; j++) this.bolt(a + (j - (k - 1) / 2) * w * 2 / k, 8 + f * .7); m.hold = false; yield .56 - f * .03; }
  }
  *chain(m) { this.cast(m, 'Ranged_Magic_Summon', .7, { from: .3, speed: 1.25, to: 3.6 }); m.go = 1; for (let i = 0; i < 4 + this.f; i++) { this.mark(...this.under(i % 3 === 2 ? .55 : .12), 1.75, .95, 18); yield .4; } yield .6; m.R.stopShot(.25); }
  // Герой прилип вплотную: кости вокруг себя
  *nova(m) { m.go = 0; m.hold = true; this.cast(m, 'Ranged_Magic_Raise', .85, { speed: 2.1, to: 1.6 }); ring(m.x, m.z, 3.5, .85, RED, (x, z) => { if (!this.on) return; this.boom(x, z, 3.5, 20, 1); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28; this.bone(x + Math.sin(a) * 2.7, z + Math.cos(a) * 2.7, { a: a - PI / 2, tilt: .5, s: 1.05, T: .75, up: .08 }); } }); yield 1; m.hold = false; }
  // Стена костей катится через зал, в ней один проход
  *sweep(m) {
    const f = this.f, n = f === 3 ? 2 : 1; let b = Math.round(this.aim(m) / (PI / 2)) * PI / 2; for (let i = 0; i < n; i++) {
      if (!i) yield* this.blink(m, X0 - Math.sin(b) * 5.4, Z0 - Math.cos(b) * 5.4); const p = G.player, u = (p.x - X0) * Math.cos(b) - (p.z - Z0) * Math.sin(b), g = clamp(u + rand(2.4, 4.6) * (Math.abs(u) > 3 ? -Math.sign(u) : pick([-1, 1])), -5.4, 5.4), o = this.lane[i]; this.cast(m, 'Melee_2H_Attack_Slice', 1.05, { speed: .55 }); o.u.g.value = g / R; o.u.w.value = 1.75 / R; o.u.s.value = -2; this.show(o, X0, Z0, R, 9, { rot: b }); m.rot = b; m.hold = true; yield 1.15;
      sfx.bones(); quake(.4); this.wv.push({ a: b, g, o, s: -R, v: f === 3 ? 7.4 : 6.2, L: Array.from({ length: 27 }, (_, k) => (k - 13) * .7).filter(u => Math.abs(u - g) > 1.85) }); m.hold = false; if (i < n - 1) yield .55; b += PI / 2 * pick([-1, 1]); } yield f === 3 ? 1.9 : 2.5;
  }
  // Костяная клетка вокруг героя: выйти в просвет, пока круг не заполнился
  *cage(m) {
    const p = G.player, d = dist2(p.x, p.z, X0, Z0), k = Math.min(1, 5.2 / (d || 1)), x = X0 + (p.x - X0) * k, z = Z0 + (p.z - Z0) * k, r = 3.2, n = 15, ga = d > 1 ? Math.atan2(X0 - x, Z0 - z) + rand(-.8, .8) : rand(6.28), T = 1.9; m.go = 1; this.cast(m, 'Ranged_Magic_Summon', T, { from: .4, speed: 1.3, to: 3.4 }); ring(x, z, r - .3, T, RED, (a, b) => { if (!this.on) return; this.boom(a, b, r - .3, 24, 9); vfx.wave(a, b, r + 1, COL[this.f], .5); }); yield .3; sfx.bones(); quake(.35); this.cg = [];
    for (let i = 0; i < n; i++) { const a = ga + (i - (n - 1) / 2) / n * 6.283 + PI; if (Math.abs(angDiff(a, ga)) < .52) continue; const X = x + Math.sin(a) * r, Q = z + Math.cos(a) * r; this.bone(X, Q, { a: a + PI / 2, tilt: .16, s: rand(1, 1.2), T: T - .1, up: .16 }); if (dist2(X, Q, p.x, p.z) > .85) this.cg.push(this.zone.colliders.add({ x: X, z: Q, r: .42, h: 1.6 })); }
    for (let i = 0; i < 12; i++) { const e = r + rand(-.5, .5); spark(x + Math.sin(ga) * e, Y + .2, z + Math.cos(ga) * e, '#6affb8', { v: .5, up: 1.6, s: .3, l: .8, spread: .5 }); yield .13; } this.dropCage(); yield .3;
  }
  dropCage() { for (const c of this.cg || []) this.zone.colliders.remove(c); this.cg = null; }
  // Спираль осколков из середины зала
  *spiral(m) { yield* this.blink(m, X0, Z0, true); this.sigK = 1; m.hold = true; this.cast(m, 'Ranged_Magic_Summon', 1.1, { from: .3, speed: .7, to: 3.9 }); yield 1.1; const s = pick([-1, 1]); let a = rand(6); for (let i = 0; i < 44; i++) { a += (i < 22 ? s : -s) * .185; for (let k = 0; k < 4; k++) this.bolt(a + k * PI / 2, 5.7, 11); if (i % 3 === 0) sfx.shoot(); m.rot = a; yield .115; } this.sigK = 0; m.R.stopShot(.3); yield .5; }
  // Вращающиеся лучи: идти вместе с ними или прокатиться насквозь
  *rays(m) {
    yield* this.blink(m, X0, Z0, true); this.sigK = 1; m.hold = true; this.cast(m, 'Ranged_Magic_Summon', 1.25, { from: .3, speed: .6, to: 3.9 }); const r = this.ray = { n: 3, a: this.aim(m) + PI / 3, k: 0, on: 0, v: 0, s: pick([-1, 1]) }; for (let i = 0; i < 12; i++) { r.k = i / 12 * .22; yield .1; } sfx.fire(); quake(.4); r.on = 1;
    for (let i = 0; i < 50; i++) { r.v = Math.min(.62, r.v + .03); r.k = Math.min(1, r.k + .25); if (i % 13 === 12) this.mark(...this.under(), 1.6, 1, 15); yield .1; } r.on = 0; for (let i = 5; i > 0; i--) { r.k = i * .05; yield .05; } this.ray = null; this.sigK = 0; m.R.stopShot(.3); yield .3;
  }
  // Кольца осколков и шипы под ногами разом
  *storm(m) { yield* this.blink(m, ...this.spot(4)); this.cast(m, 'Ranged_Magic_Summon', .9, { from: .3, speed: .9, to: 3.7 }); ring(m.x, m.z, 2, .9, RED, null); yield .9; for (let i = 0; i < 4; i++) { for (let k = 0; k < 14; k++) this.bolt((k + i / 2) / 14 * 6.283, 5.8, 11); sfx.shoot(); this.mark(...this.under(.1), 1.75, .95, 16); yield .5; this.mark(...this.under(.3), 1.75, .95, 16); yield .45; } m.R.stopShot(.3); yield .5; }
  // Новая фаза: щит держат слуги. Разбиты все, щит лопается
  *turn(m, f) {
    this.shield = true; yield* this.blink(m, X0, -40.2); m.R.shot('Skeletons_Taunt_Longer', { fade: .15, speed: 1.1 }); sfx.laugh(); quake(.7); buzz(120); vfx.wave(m.x, m.z, 9, COL[f], .8); look.flash = .12; const pts = (f === 2 ? [-1.25, -.45, .45, 1.25] : [-.95, 0, .95]).map(a => [X0 + Math.sin(a) * 6, Z0 + .6 + Math.cos(a) * 5.2]); for (const [x, z] of pts) ring(x, z, 1.1, .9, '#b45cff', null, true); G.ui.toast(f === 2 ? 'Щит держат слуги. Разбей их!' : 'Король в ярости!'); yield .95;
    this.sv = pts.map(([x, z], i) => { const q = spawnMob(f === 2 ? 'minion' : i === 1 ? 'skelwar' : 'skelrogue', x, z, { rise: true, stay: true, hp: f === 2 ? .85 : .6, dmg: .7, elite: false }); if (q) { q.rot = this.aim(q); q.aggro = 99; } return q; }).filter(Boolean); sfx.bones(); m.go = 1;
    for (let i = 0; i < 340 && this.sv.some(q => q.hp > 0); i++) { const e = i % (f === 2 ? 30 : 24); if (i > 20 && e === 0) { this.cast(m, 'Ranged_Magic_Spellcasting', .6); this.mark(...this.under(.1), 1.7, 1, 15); } if (f === 3 && i > 20 && e === 12) for (let k = 0; k < 9; k++) this.bolt(k / 9 * 6.283 + i, 5, 10); yield .1; }
    this.shield = m.immune = false; sfx.freeze(); sfx.crit(); quake(.7); buzz(80); G.stop = .08; spark(m.x, mid(m), m.z, '#d8a0ff', { n: 60, v: 6, up: 2.5, s: .36, l: .8, spread: 1 }); burst(m.x, mid(m), m.z, '#b45cff', 18, 6, .14); vfx.wave(m.x, m.z, 5, '#d8a0ff', .5); yield* this.rest(m, 4);
  }
  // ---------- победа: замедление, свет из костей, всё рассыпается
  fall(m) {
    this.on = this.shield = false; this.over = true; this.co = this.end(m); this.wait = 0; this.ray = null; this.sigK = 0; m.low = true; m.dieT = 2.2; this.dropCage(); for (const o of [this.sec, ...this.lane]) o.visible = false; for (const b of this.B) spark(b.x, b.y, b.z, COL[3], { n: 2, v: .6, up: 1, s: .2, l: .6 }); this.B.length = this.wv.length = 0; for (const b of this.L) b.T = Math.min(b.T, b.t + .1); for (const q of this.sv) if (q.hp > 0 && mobs.includes(q)) { q.D = Object.create(q.D, { xp: { value: 0 } }); hitMob(q, 9999, 0, 0, false, { quiet: true }); }
    S.flags.necro = 1; S.xp += 400; G.save(); G.slowmo = 1.3; quake(1.1); look.flash = .3; sfx.holy(); this.doll?.dispose(); this.doll = null;
  }
  *end({ x, z }) {
    const y = heightAt(x, z); G.cine({ x, z, y: y + 1.2, dist: 7.5, pitch: .4, yaw: G.cam.yaw, t: 2.6 }); for (let i = 0; i < 26; i++) { spark(x + rand(-.6, .6), y + rand(.2, 1.4), z + rand(-.6, .6), '#ffe9a0', { n: 3, v: .7, up: 3.4, s: .3, l: 1 }); if (i % 6 === 0) { flash(x, y + 1.4, z, '#ffe3a0', 40 + i * 4, 12, .35); vfx.wave(x, z, 2 + i * .12, '#ffe9a0', .5); } yield .1; }
    look.flash = .6; sfx.level(); quake(1); buzz(200); flash(x, y + 2, z, '#fff0c0', 240, 30, 1.6); spark(x, y + 1, z, '#fff0c0', { n: 120, v: 7, up: 5, s: .5, l: 1.7 }); vfx.wave(x, z, 11, '#fff0c0', 1); this.zone.victory(true); yield .9; G.ui.title('Король повержен', 'Путь домой открыт'); yield 2.6; G.checkLevel(); // опыт уже начислен, но окно уровня ждёт конца сцены
  }

  // ---------- кадр
  show(o, x, z, r, T, { rot = 0, follow, a } = {}) { Object.assign(o, { T, k: 0, follow }); o.position.set(x, Y + .12, z); o.scale.set(r, 1, r); o.rotation.y = rot; if (a) o.u.a.value = a; o.visible = true; }
  ai(m, d, dt, time) {
    const p = G.player; m.v = 0; m.alt = damp(m.alt, m.low ? 0 : .5 + Math.sin(time * 2.2) * .13, m.low ? 7 : 3.4, dt); if (m.st === 'wind' && m.t > m.w) m.st = 'chase'; if (p.dead) { face(m, p.x, p.z, 3, dt); return; } if (!m.hold && !m.low) face(m, p.x, p.z, 6, dt);
    if (m.go) { let a = Math.atan2(m.x - p.x, m.z - p.z), s = m.D.spd; if (d > 7.5) a += PI; else if (d > 4.6) { s = 1.2; a += m.ph % 9 > 4.5 ? 1.57 : -1.57; } let x = m.x + Math.sin(a) * 2, z = m.z + Math.cos(a) * 2; const c = dist2(x, z, X0, Z0); if (c > 6.6) { x = X0 + (x - X0) / c * 6.4; z = Z0 + (z - Z0) / c * 6.4; } if (dist2(x, z, m.x, m.z) > .3) move(m, x, z, s, dt, true); m.v = 0; }
    this.run(dt); if (m.st === 'wind' && Math.random() < dt * 50) { const h = m.R.bonePos('handslotr', V); spark(h.x, h.y + .5, h.z, COL[this.f], { v: .8, up: 1.2, s: .28, l: .45 }); }
  }
  run(dt) { if (!this.co) return; this.wait -= dt; for (let i = 0; this.co && this.wait <= 0 && i < 6; i++) { const co = this.co, q = co.next(); if (this.co !== co) return; if (q.done) { this.co = null; return; } this.wait += q.value; } }
  update(dt, time) {
    const p = G.player, D = this.doll, m = this.m, near = p.z < -20 && Math.abs(p.x) < 14; this.g.visible = near || this.on || this.over; if (!this.g.visible) return;
    if (D && !this.on && !p.dead && !G.busy && p.z < -29.3 && dist2(p.x, p.z, X0, Z0) < R + 1) { this.co = this.intro(); this.wait = 0; } if (D?.obj.visible) D.update(dt); if (this.co && (!m || this.over)) this.run(dt); // заставку и финал ведёт локация, бой ведёт ai
    const live = m && m.hp > 0 && mobs.includes(m); if (live) { m.dk = damp(m.dk || 0, this.gone ? 1.02 : 0, 13, dt); m.R.dissolve(m.dk); if (m.R._r) m.R._r.visible = m.dk < .5; m.ek = damp(m.ek ?? 1, this.eye, 8, dt); m.R.gm.color.set(EYE[this.f]).multiplyScalar(.12 + m.ek * 2.6); this.guard(m, p); }
    const sh = this.sh, su = sh.material.uniforms; su.k.value = damp(su.k.value, this.shield && live && !this.gone ? 1 : 0, 9, dt); su.h.value = damp(su.h.value, 0, 8, dt); sh.visible = su.k.value > .02 && !!m; if (sh.visible) { sh.position.set(m.x, m.y + m.alt + 1.15, m.z); sh.scale.setScalar(1.75 * (.7 + su.k.value * .3) + su.h.value * .12); sh.rotation.y = time * .4; }
    const sg = this.sig; sg.k = damp(sg.k || 0, this.sigK, 5, dt); sg.visible = sg.k > .02; if (sg.visible) { sg.scale.set(sg.k * 6.4, 1, sg.k * 6.4); sg.rotation.y += dt * 1.3; }
    for (const o of [this.sec, ...this.lane]) if (o.visible) { o.k += dt; o.u.t.value = clamp(o.k / Math.min(o.T, 1.15)); if (o.follow) { o.position.x = o.follow.x; o.position.z = o.follow.z; o.rotation.y = o.follow.rot; } if (o.k > o.T) o.visible = false; }
    this.bolts(dt, p); this.waves(dt, p); this.bones(dt); this.beams(dt, p, time);
  }
  // Удар по щиту: видно и слышно, что он держит
  guard(m, p) { if (this.shield && !this.gone) { if (p.did && !this.pd && S.weapon === 'sword' && p.at < .35 && dist2(p.x, p.z, m.x, m.z) < 3.6 && Math.abs(angDiff(p.rot, Math.atan2(m.x - p.x, m.z - p.z))) < 1.2) this.clang(m); for (const s of shots) if (s.team === 'hero' && s.life > 0 && dist2(s.x, s.z, m.x, m.z) < 1.8) { s.life = 0; this.clang(m); } } this.pd = p.did; }
  clang(m) { if (this.ct > G.clock - .25) return; this.ct = G.clock; this.sh.material.uniforms.h.value = 1; text(m.x, mid(m) + 1.4, m.z, 'Щит', 'block'); sfx.mine(); spark((m.x + G.player.x) / 2, mid(m), (m.z + G.player.z) / 2, '#d8a0ff', { n: 12, v: 3, up: 1.5, s: .22, l: .4 }); }
  bolts(dt, p) {
    const B = this.B, o = this.bm, col = COL[this.f]; o.material.uniforms.c.value.set(col); for (let i = B.length - 1; i >= 0; i--) { const b = B[i]; b.t += dt; b.x += Math.sin(b.a) * b.v * dt; b.z += Math.cos(b.a) * b.v * dt; let end = dist2(b.x, b.z, X0, Z0) > R + .3 || this.obst.some(q => dist2(q.x, q.z, b.x, b.z) < q.r); if (end) spark(b.x, b.y, b.z, col, { n: 4, v: 1.6, up: 1, s: .2, l: .3 }); else if (!p.dead && !p.rolling && p.inv <= 0 && dist2(b.x, b.z, p.x, p.z) < .6) { G.hurt(b.dmg, b.x - Math.sin(b.a), b.z - Math.cos(b.a), this.m); vfx.impact('bone', b.x, b.y, b.z); end = true; } if (end) { B[i] = B[B.length - 1]; B.pop(); } }
    o.visible = B.length > 0; o.count = B.length; B.forEach((b, i) => { const s = Math.min(1, b.t * 7 + .3), c = Math.cos(b.a) * s, n = Math.sin(b.a) * s; M4.set(c, 0, n, b.x, 0, s, 0, b.y, -n, 0, c, b.z, 0, 0, 0, 1); o.setMatrixAt(i, M4); }); if (B.length) o.instanceMatrix.needsUpdate = true;
  }
  waves(dt, p) { for (let i = this.wv.length - 1; i >= 0; i--) { const w = this.wv[i], c = Math.cos(w.a), n = Math.sin(w.a), u = (p.x - X0) * c - (p.z - Z0) * n, s = (p.x - X0) * n + (p.z - Z0) * c; w.s += w.v * dt; w.o.u.s.value = w.s / R; if (!p.dead && !p.rolling && Math.abs(s - w.s) < .62 && Math.abs(u - w.g) > 1.5) G.hurt(17, p.x - n, p.z - c, this.m); if (Math.random() < dt * 40) { const k = pick(w.L), x = X0 + k * c + w.s * n, z = Z0 - k * n + w.s * c; if (dist2(x, z, X0, Z0) < R) burst(x, Y + .2, z, '#b8a888', 2, 3, .11); } if (w.s > R + .4) { w.o.visible = false; this.wv.splice(i, 1); } } }
  bones(dt) {
    const o = this.pm, L = this.L; let n = 0; for (let i = L.length - 1; i >= 0; i--) { const b = L[i]; b.t += dt; if (b.t > b.T + b.down) { L[i] = L[L.length - 1]; L.pop(); } }
    for (const b of L) { const k = b.t < b.up ? sm(b.t / b.up) * 1.08 : b.t < b.T ? 1 : 1 - sm(clamp((b.t - b.T) / b.down)); o.setMatrixAt(n++, M4.compose(V.set(b.x, b.y - (1 - k) * 2.5 * b.s, b.z), Q.setFromEuler(E.set(0, b.a, -b.tilt, 'YXZ')), W.setScalar(b.s))); }
    for (const w of this.wv) for (const u of w.L) { const x = X0 + u * Math.cos(w.a) + w.s * Math.sin(w.a), z = Z0 - u * Math.sin(w.a) + w.s * Math.cos(w.a), k = clamp((R + .1 - dist2(x, z, X0, Z0)) / .9); if (k <= 0 || n >= 90) continue; o.setMatrixAt(n++, M4.compose(V.set(x, Y - (1 - k) * 2.2 + Math.sin(w.s * 3 + u * 2) * .1, z), Q.setFromEuler(E.set(0, w.a - PI / 2 + Math.sin(u * 5) * .4, -.34, 'YXZ')), W.setScalar(1 + Math.sin(u * 7.3) * .2))); }
    o.visible = n > 0; o.count = n; if (n) o.instanceMatrix.needsUpdate = true;
  }
  beams(dt, p, time) {
    const o = this.rm, r = this.ray, m = this.m; let n = 0; const put = (x, y, z, a, tilt, w, l, col, k, s) => { o.setMatrixAt(n, M4.compose(V.set(x, y, z), Q.setFromEuler(E.set(tilt, a, 0, 'YXZ')), W.set(w, w, l))); CC.set(col); this.rk.setXYZW(n++, CC.r * k, CC.g * k, CC.b * k, s); };
    if (r && m) { r.a += r.v * r.s * dt; for (let i = 0; i < r.n; i++) { const a = r.a + i / r.n * 6.283, sn = Math.sin(a), cs = Math.cos(a); put(m.x, Y + 1.05, m.z, a, 0, r.on ? 1.5 * r.k + Math.sin(time * 30 + i) * .06 : .34, R + .2, r.on ? COL[3] : RED, r.on ? 1.15 * r.k : r.k * 2.4, i * .3); if (!r.on || r.k < .6) continue; const dx = p.x - m.x, dz = p.z - m.z, s = dx * sn + dz * cs; if (!p.dead && !p.rolling && s > .5 && s < R + .4 && Math.abs(dx * cs - dz * sn) < .55) G.hurt(16, m.x, m.z, m); if (Math.random() < dt * 24) { const q = rand(1, R); spark(m.x + sn * q, Y + .2, m.z + cs * q, COL[3], { v: .8, up: 2, s: .24, l: .5 }); } } if (r.on && Math.random() < dt * 9) flash(m.x + Math.sin(r.a) * 4, -1.2, m.z + Math.cos(r.a) * 4, COL[3], 26, 9, .25); }
    if (this.shield && m && !this.gone) for (const q of this.sv) if (q.hp > 0 && n < 8) { const y = m.y + m.alt + 1.2, h = y - q.y - q.alt - .9, dx = q.x - m.x, dz = q.z - m.z, l = Math.hypot(dx, dz) || 1; put(m.x, y, m.z, Math.atan2(dx, dz), Math.atan2(h, l), .5 + Math.sin(time * 7 + n) * .08, Math.hypot(l, h), '#b45cff', q.st === 'rise' ? .4 : .8, n * .3); } o.visible = n > 0; o.count = n; if (n) o.instanceMatrix.needsUpdate = this.rk.needsUpdate = true;
  }
}
