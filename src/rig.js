// Персонажи со скелетом: список моделей, плавные переходы, удары поверх бега, оружие в руках
import { THREE, clamp, damp, mat } from './core.js';
import { loadGlb, instance, clips, texture, loadTexture, prop, propMat } from './assets.js';

// lib: общая библиотека движений; без lib клипы лежат в самом файле. h: примерный рост в метрах
const K = (glb, tex, o = {}) => ({ glb, tex, lib: 'anim', h: 1.75, ...o }), B = (n, k, h) => ({ glb: 'beast/' + n, k, h });
export const MODELS = {
  ranger: K('hero/ranger', 'hero/ranger'), rogue: K('hero/rogue', 'hero/rogue'), knight: K('hero/knight', 'hero/knight'), mage: K('hero/mage', 'hero/mage'), barbarian: K('hero/barbarian', 'hero/barbarian'), druid: K('hero/druid', 'hero/druid'), engineer: K('hero/engineer', 'hero/engineer'),
  minion: K('mob/skeleton-minion', 'mob/skeleton-a'), skelrogue: K('mob/skeleton-rogue', 'mob/skeleton-a'), skelwar: K('mob/skeleton-warrior', 'mob/skeleton-a'), skelmage: K('mob/skeleton-mage', 'mob/skeleton-a'), necromancer: K('mob/necromancer', 'mob/skeleton-a'),
  bonegolem: K('mob/skeleton-golem', 'mob/skeleton-a', { lib: 'anim-large', h: 3 }), giant: K('mob/barbarian-large', 'hero/barbarian', { lib: 'anim-large', h: 2.6 }),
  wolf: B('wolf', .5, 1.2), fox: B('fox', .42, .8), stag: B('stag', .42, 2.2), deer: B('deer', .42, 1.8), bat: B('bat', .5, 1), wyvern: B('wyvern', 1.5, 5),
};
export async function needRig(...ids) { await Promise.all(ids.flatMap(id => { const M = MODELS[id]; return [loadGlb(`assets/${M.glb}.glb`).then(g => { M.g = g; }), M.lib && loadGlb(`assets/${M.lib}.glb`).then(g => { M.L = g; }), M.tex && loadTexture(`assets/${M.tex}.png`)]; })); }
export const rigReady = id => !!MODELS[id].g;

const LOW = /^(root|hips|upperleg|lowerleg|foot|toes)/, halves = new Map();
function half(clip) { let c = halves.get(clip); if (!c) { c = new THREE.AnimationClip(clip.name + '|верх', clip.duration, clip.tracks.filter(t => !LOW.test(t.name))); halves.set(clip, c); } return c; }

export class Rig {
  // tex: путь палитры без .png; tint: домножить цвет; rim, dis: см. mat(); scale: доп. размер
  constructor(id, { tex, tint, scale = 1, rim = 1.15, dis = '#ff8a3a', emissive, glowColor, hide } = {}) {
    const M = MODELS[id]; if (!M?.g) throw new Error('Модель не загружена: ' + id); this.id = id; this.M = M; this.clips = clips(M.L || M.g);
    const t = M.tex && texture(`assets/${tex || M.tex}.png`); this.m = mat({ ...(t ? { map: t } : {}), soft: .35, rim, dis }); if (tint) this.m.color.set(tint); if (emissive) this.m.emissive.set(emissive); this.baseEm = this.m.emissive.clone();
    this.gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(glowColor || '#8ff4ff').multiplyScalar(2.2) });
    const { root, meshes } = instance(M.g, n => n === 'Glow' ? this.gm : this.m, hide); this.obj = new THREE.Group(); this.body = root; root.scale.setScalar((M.k || 1) * scale); this.obj.add(root); this.meshes = meshes;
    this.bones = {}; root.traverse(o => { if (o.isBone || /^handslot/.test(o.name)) this.bones[o.name] = o; }); this.unit = 1 / ((M.k || 1) * (M.lib ? .7 : 1));
    this.mix = new THREE.AnimationMixer(root); this.acts = new Map(); this.L = []; this.over = null; this.cur = ''; this.flash = 0; this.fc = new THREE.Color('#fff'); this.dead = false;
  }
  has(n) { return this.clips.has(n); }
  dur(n) { return this.clips.get(n)?.duration || 1; }
  act(n, upper) { const k = n + (upper ? '^' : ''); let a = this.acts.get(k); if (!a) { const c = this.clips.get(n); if (!c) { console.warn('Нет клипа', this.id, n); return null; } a = this.mix.clipAction(upper ? half(c) : c); this.acts.set(k, a); } return a; }
  // Основное движение по кругу: стойка, шаг, бег. Повторный вызов с тем же именем меняет только скорость
  loop(n, { fade = .2, speed = 1, sync } = {}) {
    if (this.cur === n) { this.L[0]?.a.setEffectiveTimeScale(speed); return; } const a = this.act(n); if (!a) return; const old = this.L[0]; this.cur = n; const ex = this.L.find(l => l.a === a); if (ex) this.L.splice(this.L.indexOf(ex), 1); else { a.reset(); a.setLoop(THREE.LoopRepeat, Infinity); a.play(); if (sync && old) a.time = old.a.time / old.a.getClip().duration * a.getClip().duration; }
    a.setEffectiveTimeScale(speed); this.L.unshift({ a, w: ex ? ex.w : old ? 0 : 1, f: fade });
  }
  // Разовое движение поверх основного. upper: только верх тела (ноги продолжают бежать); hold: замереть на последнем кадре; from/to в секундах клипа
  shot(n, { fade = .07, out = .18, speed = 1, from = 0, to, upper = false, hold = false, loop = false, done } = {}) {
    const a = this.act(n, upper); if (!a) { done?.(); return 0; } if (this.over && this.over.a !== a) this.fading = { a: this.over.a, f: this.over.f, out: Math.max(.08, fade) }; if (this.fading?.a === a) this.fading = null;
    a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1); a.clampWhenFinished = true; a.time = from; a.setEffectiveTimeScale(speed); a.play(); const end = to ?? a.getClip().duration; this.over = { a, n, f: fade <= 0 ? 1 : 0, fade, out, end, speed, hold, loop, done, upper }; return (end - from) / speed;
  }
  stopShot(out = .15) { if (this.over) { this.over.out = out; this.over.stop = true; } }
  busy(n) { return !!this.over && !this.over.stop && (!n || this.over.n === n); }
  update(dt) {
    const L = this.L; if (L.length) { const k = L[0].f <= 0 ? 1 : dt / L[0].f; L[0].w = Math.min(1, L[0].w + k); for (let i = L.length - 1; i > 0; i--) { L[i].w -= k; if (L[i].w <= 0) { L[i].a.stop(); L.splice(i, 1); } } let s = 0; for (const l of L) s += l.w; for (const l of L) l.a.setEffectiveWeight(l.w / (s || 1)); }
    const W = f => Math.min(40, f / (1.0001 - f)), o = this.over;
    if (o) { if (!o.loop && !o.stop && !o.hold && o.a.time >= o.end - o.out * o.speed) o.stop = true; if (o.hold && o.a.time >= o.end) { o.a.time = o.end; o.a.setEffectiveTimeScale(0); } o.f = clamp(o.f + (o.stop ? -dt / Math.max(.001, o.out) : dt / Math.max(.001, o.fade))); o.a.setEffectiveWeight(W(o.f)); if (!o.fired && (o.a.time >= o.end - .02 || o.stop)) { o.fired = true; o.done?.(); } if (o.stop && o.f <= 0) { o.a.stop(); if (this.over === o) this.over = null; } }
    const d = this.fading; if (d) { d.f -= dt / d.out; if (d.f <= 0) { d.a.stop(); this.fading = null; } else d.a.setEffectiveWeight(W(Math.min(d.f, .92))); }
    this.mix.update(dt); if (this.flash > 0) { this.flash -= dt; this.m.emissive.copy(this.fc); this.m.emissiveIntensity = (this.fk ?? .55) * clamp(this.flash / .05); } else { this.m.emissive.copy(this.baseEm); this.m.emissiveIntensity = 1; }
  }
  hit(color = '#fff', t = .1, k = .55) { this.fc.set(color); this.flash = t; this.fk = k; } // k: яркость вспышки, у боссов слабее, иначе они всё время белые
  // Предмет в руку: 'r' или 'l'. o: имя из набора weapons/items или готовый Object3D; null = убрать
  hold(side, o, { pos, rot, scale = 1, m } = {}) {
    const b = this.bones['handslot' + side]; if (!b) return null; const old = this['_' + side]; if (old) b.remove(old); this['_' + side] = null; if (!o) return null; const x = typeof o === 'string' ? new THREE.Mesh(prop(o), m || propMat()) : o; x.traverse(q => { if (q.isMesh) q.castShadow = true; }); x.scale.setScalar(this.unit * scale); if (pos) x.position.set(pos[0] * this.unit, pos[1] * this.unit, pos[2] * this.unit); if (rot) x.rotation.set(...rot); b.add(x); return this['_' + side] = x;
  }
  // Предмет на любую кость (за спину: bones.chest). pos в метрах, в осях кости
  attachTo(bone, o, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1) { const x = typeof o === 'string' ? new THREE.Mesh(prop(o), propMat()) : o; x.castShadow = true; x.scale.setScalar(this.unit * scale); x.position.set(...pos).multiplyScalar(this.unit); x.rotation.set(...rot); bone.add(x); return x; }
  bonePos(n, v = new THREE.Vector3()) { const b = this.bones[n]; return b ? b.getWorldPosition(v) : this.obj.getWorldPosition(v); }
  dissolve(v) { this.m.dis?.(v); if (v > .75) for (const s of ['_l', '_r']) if (this[s]) this[s].visible = false; }
  dispose() { this.mix.stopAllAction(); this.obj.removeFromParent(); this.m.dispose(); this.gm.dispose(); for (const o of this.meshes) if (o.skeleton) { o.skeleton.dispose(); break; } }
}
