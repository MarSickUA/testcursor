// Звук: всё синтезируется кодом, файлов нет. Рецепты и инструменты в music-synth.js, ноты в music.js, здесь шины, голоса и решения, что когда играть
//   sfx.имя()  sfx.имя(x, z)  sfx.имя('вариант', x, z)  sfx.имя(сила 0..1.5)  sfx.имя({x, z, v: громкость, r: высота, at: задержка с}); незнакомое имя молчит
//     sfx.hit('flesh' bone stone slime wood metal crystal); без материала берёт его у врага, которого только что ударили (см. hint)
//     sfx.step('grass' sand stone wood water ash); без поверхности смотрит, что под ногами героя. sfx.talk(имя): у каждого свой голос. Список имён: ключи SFX в music-synth.js
//   ambience({zone, sea, wind, night, fire, boss, fight}): ~5 раз в секунду; отсюда же тема, бой поверх темы, птицы, капли, гром по env.flash, дождь по env.rain, победа и гибель
//   music('title' | 'victory' | имя из THEMES | null): своя тема вместо выбранной; null возвращает выбор ambience. Заставка включается сама по первому касанию, пока G.title
//   initAudio() по касанию, setSound(вкл), setVolume('sfx' | 'music', 0..1), suspend(скрыта ли страница), offline(с, шаг) для проверок
import { G, clamp } from './core.js';
import { Z, heightAt } from './zone.js';
import { S, maxHp } from './data.js';
import { env } from './sky.js';
import { SFX, VOICE, ALIAS, bake, loop, note, pack } from './music-synth.js';
import { THEMES, Player, needs } from './music.js';

export const vol = { sfx: 1, music: 1 };
let C, B, P, on = true, hidden = false, test = false, wet = 0, room = '', want = null, force = null, waited = 0, heat = 0, tick0;
const rnd = (a, b) => a + Math.random() * (b - a), hyp = Math.hypot, awake = () => test || C.state === 'running' || !hidden && C.currentTime < .2; // самый первый звук ставим, не дожидаясь пробуждения

// ---------- склад образцов. Рисуются в отдельном потоке, а если браузер его не дал, понемногу в простое. id: 's:hit:bone#1' звук, 'l:sea' петля, 'n:harp:57' нота, 'd:taiko' барабан
const bank = new Map(), asked = new Set(), jobs = [], fly = new Map(); let W, idle = false, first = 0;
const draw = id => { const [k, ...r] = id.split(':'), a = r.join(':'); if (k === 's') { const [n, v] = a.split('#'); return bake(n, +v); } return k === 'l' ? loop(a) : k === 'd' ? note('drum', a) : note(r[0], +r[1]); };
const job = id => { const [k, ...r] = id.split(':'), a = r.join(':'); return k === 's' ? { id, k: 'sfx', a: a.split('#')[0], b: +a.split('#')[1] } : k === 'l' ? { id, k: 'loop', a } : k === 'd' ? { id, k: 'note', a: 'drum', b: a } : { id, k: 'note', a: r[0], b: +r[1] }; };
const got = q => { if (q.ch) bank.set(q.id, { ch: q.ch.map(pack), sr: q.sr, n: q.ch.length * q.ch[0].length * 2 }); }; // до первого проигрывания лежит в 16 битах, это вдвое меньше
const plan = () => { W = null; for (const id of fly.keys()) jobs.unshift(id); fly.clear(); pump(); }; // поток не ответил
function pump() {
  if (W === undefined) { try { W = new Worker(new URL('./music-synth.js', import.meta.url), { type: 'module' }); W.onmessage = e => { first++; fly.delete(e.data.id); got(e.data); pump(); }; W.onerror = e => { e.preventDefault?.(); W?.terminate(); plan(); }; setTimeout(() => { if (W && !first) { W.terminate(); plan(); } }, 7000); } catch { W = null; } }
  if (W) { while (fly.size < 2 && jobs.length) { const id = jobs.shift(); fly.set(id, 1); W.postMessage(job(id)); } } else if (!idle && jobs.length) { idle = true; (self.requestIdleCallback || (f => setTimeout(f, 30)))(() => { idle = false; const id = jobs.shift(); if (id) got({ id, ...draw(id) }); pump(); }); }
}
function ask(id, now) { if (asked.has(id)) { if (now) { const i = jobs.indexOf(id); if (i > 0) { jobs.splice(i, 1); jobs.unshift(id); } } return; } asked.add(id); now ? jobs.unshift(id) : jobs.push(id); pump(); }
function buf(id) { const q = bank.get(id); if (!q) return null; if (!q.b) { q.b = C.createBuffer(q.ch.length, q.ch[0].length, q.sr); q.ch.forEach((x, i) => { const d = q.b.getChannelData(i); for (let k = 0; k < d.length; k++) d[k] = x[k] / 32767; }); q.ch = null; q.n *= 2; } return q.b; }
const near = (v, n) => VOICE[v][0].reduce((a, c) => Math.abs(c - n) < Math.abs(a - n) ? c : a), sample = q => { const [v, n] = q.split(':'); return v === 'drum' ? 'd:' + n : 'n:' + v + ':' + near(v, +n); };
const parts = {}, list = (t, f = true) => parts[t + f] ||= [...new Set(needs(t, f).map(sample))], ready = t => { const L = list(t, false); return L.filter(i => bank.has(i)).length / L.length; };
const load = (t, now) => { const a = list(t, false), b = list(t); if (now) { for (const i of b) ask(i, 1); for (const i of a) ask(i, 1); } else for (const i of [...a, ...b]) ask(i); };
const rare = /^(thunder|altar|night|dawn|laugh|mimic|gate|key|geyser|lava|rockfall|howl|breath|wing|teleport|crystal|cave|owl|gull|bird|dead|chest|level|quest|fishbite|bark|pant|dig|saw|hammer|coin|talk)$/;
let stocked = false; function stock() { if (stocked) return; stocked = true; if (G.title) load('title', true); const L = Object.keys(SFX), Q = L.filter(n => !rare.test(n)).concat(L.filter(n => rare.test(n))); for (let v = 0; v < 6; v++) for (const n of Q) if (v < SFX[n][2]) ask(`s:${n}#${v}`); }
setTimeout(stock, 2500); // ещё до первого касания, чтобы первый звук не опоздал
// Музыка тем, которые сейчас не нужны, уходит из памяти
function trim() { let n = 0; for (const [id, q] of bank) if (id[0] === 'n' || id[0] === 'd') n += q.n; if (n < 34e6) return; const keep = new Set([...P.L.map(q => q.name), want, 'day', 'victory'].filter(Boolean).flatMap(t => list(t))); for (const id of [...bank.keys()]) if ((id[0] === 'n' || id[0] === 'd') && !keep.has(id)) { bank.delete(id); asked.delete(id); } }

// ---------- шины: звуки, интерфейс (без эха помещения), обстановка, музыка → компрессор → мягкий предел -1 дБ
function build(c) {
  const g = (v, to) => { const n = c.createGain(); n.gain.value = v; if (to) n.connect(to); return n; }, end = g(on ? 1 : 0, c.destination), sh = c.createWaveShaper(), N = 4097, cv = new Float32Array(N); for (let i = 0; i < N; i++) { const x = (i / (N - 1) * 2 - 1) * 3, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .62 ? a : .62 + .26 * Math.tanh((a - .62) / .26)); } sh.curve = cv; sh.connect(end);
  const pre = g(1 / 3, sh), cp = c.createDynamicsCompressor(); cp.threshold.value = -15; cp.knee.value = 10; cp.ratio.value = 3; cp.attack.value = .004; cp.release.value = .2; cp.connect(pre); const mix = g(.62, cp), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 19000; lp.Q.value = .3; lp.connect(mix);
  const duck = g(1, lp); return { c, end, mix, lp, duck, sfx: g(vol.sfx, mix), ui: g(vol.sfx, mix), amb: g(vol.sfx * .8, mix), music: g(vol.music * .8, duck), g };
}
// Хвост помещения: шум, который гаснет и глохнет, плюс первые отражения. [хвост с, задержка с, глухота, отражения]
const ROOM = { crypt: [2.1, .012, .5, [.021, .034, .052, .071]], cave: [3, .02, .32, [.04, .07, .13, .21, .34]], hills: [1.5, .16, .62, [.19, .31, .47]] }, irs = {};
function impulse(k) { if (irs[k]) return irs[k]; const [T, d0, dk, E] = ROOM[k], n = C.sampleRate * (T + d0) | 0, b = C.createBuffer(2, n, C.sampleRate); for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); let l = 0; const s = d0 * C.sampleRate | 0; for (let i = s; i < n; i++) { const t = (i - s) / C.sampleRate, a = Math.exp(-6.9 * t / T) * Math.min(1, t * 90); l += (Math.random() * 2 - 1 - l) * (1 - dk) * Math.exp(-t * .9); x[i] = l * a; } for (const e of E) { const i = (e * (c ? 1.07 : 1)) * C.sampleRate | 0; for (let q = 0; q < 60 && i + q < n; q++) x[i + q] += (Math.random() * 2 - 1) * Math.exp(-q / 14) * Math.exp(-e * 5) * .9; } } return irs[k] = b; }
function reverb(k, w) { // k: помещение, w: сколько эха
  if (!C) return; if (k !== room) { if (B.cv) { const o = B.cv; o.s.gain.setTargetAtTime(0, C.currentTime, .1); setTimeout(() => { o.s.disconnect(); o.n.disconnect(); }, 900); B.sfx.disconnect(o.s); B.amb.disconnect(o.s); B.duck.disconnect(o.m); o.m.disconnect(); B.cv = null; } room = k; if (k) { const n = C.createConvolver(); n.normalize = true; n.buffer = impulse(k); const s = B.g(0, n), m = B.g(.22, s); B.sfx.connect(s); B.amb.connect(s); B.duck.connect(m); n.connect(B.mix); B.cv = { n, s, m }; } wet = -1; }
  if (B.cv && Math.abs(w - wet) > .02) { wet = w; B.cv.s.gain.setTargetAtTime(w, C.currentTime, .25); }
}
const slow = (p, v, t = .3) => { if (Math.abs((p._v ?? -9) - v) > .004) { p._v = v; p.setTargetAtTime(v, C.currentTime, t); } };
// Музыка чуть уступает место громкому событию
let dk = 0; const duck = (v, t) => { const n = C.currentTime; if (n + t < dk) return; dk = n + t; const g = B.duck.gain; g.cancelScheduledValues(n); g.setTargetAtTime(v, n, .04); g.setTargetAtTime(1, n + t, .45); };

function start() { P = new Player(C, B.music, (v, n) => { const id = sample(v + ':' + n), b = buf(id); if (!b) { ask(id, 1); return null; } return { b, r: v === 'drum' ? 1 : 2 ** ((n - id.split(':')[2]) / 12) }; }); }
export function initAudio() {
  if (C) { if (C.state !== 'running' && on && !hidden) C.resume().catch(() => {}); return; } const K = window.AudioContext || window.webkitAudioContext; if (!K) return; try { C = new K({ latencyHint: 'interactive' }); } catch { return; }
  B = build(C); start(); stock(); if (on) C.resume?.().catch(() => {}); clearInterval(tick0); tick0 = setInterval(beat, 120); if (G.title) music('title');
}
// Телефон разрешает звук только по касанию, а после звонка усыпляет его: будим на любом касании
for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, () => { if (!C || C.state !== 'running') initAudio(); }, { capture: true, passive: true });
export const setVolume = (k, v) => { vol[k] = v; if (!C) return; const t = C.currentTime; if (k === 'music') B.music.gain.setTargetAtTime(v * .8, t, .03); else { B.sfx.gain.setTargetAtTime(v, t, .03); B.ui.gain.setTargetAtTime(v, t, .03); B.amb.gain.setTargetAtTime(v * .8, t, .03); } };
let off = 0; export const setSound = v => { on = v; if (!C) return; clearTimeout(off); B.end.gain.cancelScheduledValues(C.currentTime); B.end.gain.setTargetAtTime(v ? 1 : 0, C.currentTime, .015); if (v) { if (!hidden) C.resume().catch(() => {}); } else off = setTimeout(() => C.suspend().catch(() => {}), 150); };
export const suspend = v => { hidden = v; if (C) (v || !on ? C.suspend() : C.resume()).catch(() => {}); };

// ---------- голоса. Не больше 24 сразу: новый важный вытесняет самый старый из неважных
const live = [], last = {}, prev = {}, MAX = 24, QUIET = /^(step|draw|pant|drip|bird|gull|owl|bubble|pick|loot|page|talk|swing|dig)/;
const DRY = new Set(['ui', 'no', 'page', 'coin', 'quest', 'level', 'craft', 'talk', 'heart', 'eat', 'drink']), TONAL = new Set(['level', 'quest', 'dawn', 'night', 'altar', 'dead', 'chest', 'holy', 'no', 'crystal', 'heart', 'gull', 'owl', 'laugh']);
const DUCK = { level: [.45, 1.6], quest: [.5, 1.3], night: [.4, 2.6], dawn: [.45, 2.2], altar: [.4, 2.6], dead: [.15, 3], chest: [.6, 1.1], roar: [.6, 1], boom: [.62, .4], slam: [.68, .35], thunder: [.6, 1.2], crit: [.8, .15] };
function voice(id, { v = 1, r = 1, pan = 0, bus = B.sfx, lp = 0, at = 0, pri = 1 } = {}) {
  const b = buf(id); if (!b) return null; const now = C.currentTime + at; if (live.length >= MAX) { let w = -1; for (let i = 0; i < live.length; i++) if (live[i].pri <= pri && (w < 0 || live[i].pri < live[w].pri || live[i].pri === live[w].pri && live[i].t < live[w].t)) w = i; if (w < 0) return null; const o = live.splice(w, 1)[0]; o.g.gain.setTargetAtTime(0, C.currentTime, .008); try { o.s.stop(C.currentTime + .05); } catch { /* уже кончился */ } }
  const s = C.createBufferSource(), g = C.createGain(), N = [s, g]; s.buffer = b; s.playbackRate.value = r; g.gain.value = v; let o = s; if (lp) { const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; N.push(f); o = o.connect(f); } o = o.connect(g) || g; if (Math.abs(pan) > .02 && C.createStereoPanner) { const p = C.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); N.push(p); g.connect(p); p.connect(bus); } else g.connect(bus);
  const q = { s, g, pri, t: now }; live.push(q); s.onended = () => { const i = live.indexOf(q); if (i >= 0) live.splice(i, 1); for (const n of N) n.disconnect(); }; s.start(now); return q;
}
// Где звук относительно взгляда камеры: панорама, громкость, глухота вдали
function place(x, z) { const p = G.player, e = G.camera?.matrixWorld.elements; if (!p || !e) return { v: 1, pan: 0, lp: 0, d: 0 }; const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz), k = Math.max(0, d - 4) / 10; return { d, v: 1 / (1 + k ** 1.5), pan: d < .4 ? 0 : (dx * e[0] + dz * e[2]) / d * Math.min(1, d / 7) * .8, lp: d > 15 ? Math.max(1100, 9500 - d * 170) : 0 }; }
// Материал врага по его виду
const H = { m: null, t: 0 }; export const hint = m => { H.m = m; H.t = performance.now(); }; // fx.js говорит, кого сейчас бьют
const MATS = { guardian: 'stone', magma: 'stone', cinder: 'stone', golem: 'stone', wisp: 'crystal', mimic: 'wood', fortlord: 'metal', shade: 'flesh', queen: 'slime', spore: 'slime' }, matOf = m => MATS[m.k] || (/slime/.test(m.k) || m.D?.proc === 'slime' ? 'slime' : m.D?.und ? 'bone' : 'flesh');
function ground() {
  const p = G.player; if (!p) return 'grass'; if (!Z?.outdoor) return 'stone'; const t = Z.terrain; if (!t) return 'grass'; const h = heightAt(p.x, p.z), g = t.heightAt?.(p.x, p.z) ?? h; if (h - g > .12) return 'wood'; if (h < -.08) return 'water';
  const a = t.wmap?.image?.data; if (!a) return 'grass'; const i = clamp((p.x + t.half) / t.size * t.ts | 0, 0, t.ts - 1), j = clamp((p.z + t.half) / t.size * t.ts | 0, 0, t.ts - 1), k = (j * t.ts + i) * 4; let w = 0; for (let q = 1; q < 4; q++) if (a[k + q] > a[k + w]) w = q; return Z.id === 'ash' && w !== 2 ? 'ash' : ['grass', 'sand', 'stone', 'sand'][w];
}
const LADDER = [0, 2, 4, 7, 9, 12, 14, 16], chain = {}; // подбор подряд звенит всё выше
const hash = s => { let h = 7; for (const c of s) h = h * 31 + c.charCodeAt(0) | 0; return (h >>> 0) % 97 / 97; };
function fire(name, o = {}) {
  if (!C || !on || !awake()) return; const D = SFX[name]; if (!D) return; const now = C.currentTime; if (now - (last[name] ?? -1) < (name === 'talk' ? .075 : .04)) return;
  let k = Math.random() * D[2] | 0; if (D[2] > 1 && k === prev[name]) k = (k + 1) % D[2]; let id = `s:${name}#${k}`; if (!bank.has(id)) { ask(id, 1); id = null; for (let i = 0; i < D[2]; i++) if (bank.has(`s:${name}#${i}`)) { k = i; id = `s:${name}#${i}`; break; } if (!id) return; } last[name] = now; prev[name] = k;
  const q = o.x !== undefined ? place(o.x, o.z) : { v: 1, pan: 0, lp: 0, d: 0 }; if (q.d > 55) return; const d = DUCK[name]; if (d && q.v > .4) duck(1 - (1 - d[0]) * q.v, d[1]);
  return voice(id, { v: q.v * (o.v ?? 1), pan: o.pan ?? q.pan, lp: o.lp ?? q.lp, r: (o.r ?? 1) * (TONAL.has(name) ? 1 : rnd(.955, 1.05)), at: o.at || 0, bus: o.bus || (DRY.has(name) ? B.ui : B.sfx), pri: o.pri ?? (QUIET.test(name) ? 0 : D[1] > -15 ? 2 : 1) });
}
function call(name, a) {
  if (!C || !on) return; let m, o = {}; a = [...a]; if (typeof a[0] === 'string') m = a.shift(); if (typeof a[0] === 'number' && typeof a[1] === 'number') { o.x = a[0]; o.z = a[1]; } else if (typeof a[0] === 'number') o.v = clamp(a[0], 0, 1.5); else if (a[0] && typeof a[0] === 'object') o = { ...a[0] };
  if (name === 'victory') return music('victory'); const h = performance.now() - H.t < 40 ? H.m : null; if (h && o.x === undefined && /^(hit|crit|die|roar)$/.test(name)) { o.x = h.x; o.z = h.z; }
  if (name === 'hit' || name === 'crit') { m ||= h ? matOf(h) : 'flesh'; if (!SFX['hit:' + m]) m = 'flesh'; if (name === 'crit') { fire('crit', o); o.v = (o.v ?? 1) * .7; } return fire('hit:' + m, o); }
  if (name === 'die') { fire('die', o); const q = h && matOf(h); if (q === 'bone') fire('bones', { ...o, v: .8 }); else if (q === 'slime') fire('splat', { ...o, v: .8 }); return; }
  if (name === 'bow' && G.player?.draw >= .5) name = 'bowmax'; // тетива натянута до конца
  if (name === 'step') { m ||= ground(); return fire(SFX['step:' + m] ? 'step:' + m : 'step:grass', o); }
  if (name === 'talk') { o.r = .74 + hash(m || '') * .62; o.v ??= .85; } if (name === 'loot' || name === 'coin') { const c = chain[name] ||= { t: 0, n: 0 }, t = C.currentTime; c.n = t - c.t < .7 ? Math.min(c.n + 1, 7) : 0; c.t = t; o.r = 2 ** (LADDER[c.n] / 12); }
  return fire(ALIAS[name] || name, o);
}
const fns = {}; export const sfx = new Proxy({}, { get: (_, k) => typeof k === 'string' ? fns[k] ||= (...a) => { call(k, a); } : undefined });

// ---------- музыка
export function music(name) { force = name && THEMES[name] ? name : null; waited = 0; if (name === 'title') { load('title', true); ask('l:sea', 1); ask('l:wind'); } else if (force) load(force, true); }
function beat() {
  if (!C || C.state !== 'running' && !test) return; const now = C.currentTime; if (force === 'title') { if (G.title || test) { loopTo('sea', .5); loopTo('wind', .3); } else force = null; }
  const n = force || want, cur = P.cur; if (cur?.T.one && n !== cur.name && !THEMES[n]?.boss) { /* разовая тема доигрывает */ } else if ((cur?.name || null) !== n) {
    if (!n) P.play(null, 2.6); else { const T = THEMES[n]; load(n, waited === 0); if (T.boss && cur) P.play(null, .9); waited += .12; if (ready(n) > .92 || waited > 5) { waited = 0; P.play(n, T.boss ? .5 : 2.6); setTimeout(trim, 9000); } }
  }
  if (P.cur?.T.one && force === P.cur.name) force = null; P.heat = heat; P.tick(); weather(now);
}

// ---------- обстановка: петли и редкие звуки вокруг
const amb = {}, due = {};
function loopTo(k, v) {
  let a = amb[k]; if (!a) { if (v < .012) return; const b = buf('l:' + k); if (!b) { ask('l:' + k, 1); return; } a = amb[k] = { g: C.createGain(), s: C.createBufferSource() }; a.s.buffer = b; a.s.loop = true; a.g.gain.value = 0; a.s.connect(a.g); a.g.connect(B.amb); a.s.start(C.currentTime, Math.random() * b.duration * .9); }
  slow(a.g.gain, v < .012 ? 0 : v, .7); if (v < .012) { a.z ??= C.currentTime; if (C.currentTime - a.z > 5) { a.s.stop(); a.s.disconnect(); a.g.disconnect(); delete amb[k]; } } else a.z = undefined;
}
// Раз в a..b секунд, если k; сторона и удаление случайные
const some = (name, k, a, b, v, o = {}) => { const t = C.currentTime; if (!k) { delete due[name]; return; } if (due[name] === undefined) due[name] = t + rnd(.2, 1) * b; if (t < due[name]) return; due[name] = t + rnd(a, b); fire(o.n || name, { v: v * rnd(.5, 1), pan: rnd(-.9, .9), lp: o.lp ? rnd(...o.lp) : 0, r: rnd(.92, 1.08), bus: B.amb, pri: 0 }); };
let fl = 0, bolt = 0, M, foe = null, dead = false, cold = -99, zone = '', beatT = 0;
function weather(now) { const f = env.flash || 0; if (f > .35 && f > fl + .25 && now - bolt > .8) { bolt = now; const d = rnd(.15, 1.9); fire('thunder', { at: d, v: 1.1 - d * .32, lp: d > .7 ? 5200 - d * 1900 : 0, r: rnd(.86, 1.06), pan: rnd(-.5, .5), pri: 2 }); } fl = f; }
export function ambience(q) {
  if (!C || C.state !== 'running' && !test) return; if (force === 'title') force = null; const now = C.currentTime, { zone: z, night: n = 0, wind = 0, fire: fi = 0 } = q, out = z === 'isle' || z === 'ash', rain = out ? env.rain || 0 : 0, isle = z === 'isle', p = G.player, day = isle ? 1 - n : 0;
  if (z !== zone) { zone = z; for (const t of { isle: ['day', 'night'], crypt: ['crypt', 'necro'], ash: ['ash', 'wyvern'], cave: ['cave', 'queen'] }[z] || []) load(t); }
  if (!M) { M = {}; import('./mobs.js').then(m => { M = m; }).catch(() => {}); } const b = q.boss && M.boss?.(), over = b && (b.st === 'sleep' || b.hp <= 0), bs = q.boss && !over ? q.boss : null; if (b && !over) foe = b; else if (foe) { if (foe.hp <= 0 && !p?.dead) music('victory'); foe = null; } // спящий босс ещё не бой, а победа звучит сразу, как он упал
  if (!!p?.dead !== dead) { dead = !!p?.dead; if (dead) { fire('dead', { at: .25 }); force = null; } }
  if (q.fight && !bs) cold = now; heat = !dead && now - cold < 3.2 ? 1 : 0; const ni = isle && (want === 'night' || want === 'blood' ? n > .35 : n > .6); want = dead ? null : bs ? THEMES[bs] ? bs : 'guardian' : isle ? ni ? Z.sky === 'blood' ? 'blood' : 'night' : 'day' : THEMES[z] ? z : 'crypt';
  // помещение и приглушение: мало жизни, гибель, меню
  const low = !dead && p && S.hp > 0 && S.hp < maxHp() * .25, menu = G.ui?.paused; reverb(z === 'crypt' ? 'crypt' : z === 'cave' ? 'cave' : out && wind > .45 ? 'hills' : '', z === 'crypt' ? .42 : z === 'cave' ? .5 : clamp((wind - .45) * .5, 0, .2)); slow(B.lp.frequency, dead ? 420 : low ? 1300 : menu ? 2600 : 19000, .25);
  if (low && !menu && now > beatT) { beatT = now + .92; fire('heart', { v: 1 }); }
  const sh = isle || z === 'ash' ? Z.terrain?.D && Z.terrain.shoreAt?.(p.x, p.z) : undefined, sea = out ? sh === undefined || sh === false ? (q.sea || 0) ** 1.6 : clamp(1 - (sh - 4) / 42) ** 1.7 * .92 + .08 : 0, calm = bs ? .45 : 1;
  loopTo('sea', sea * .95 * calm); loopTo('wind', out ? (.14 + wind * .8 + (env.cloud || 0) * .22 + rain * .15) * calm : 0); loopTo('leaves', isle ? (1 - sea) * (.55 - wind * .3) * (1 - rain * .5) * calm : 0); loopTo('bugs', isle ? n * (1 - rain) * (1 - wind) * .9 * calm : 0); loopTo('fire', fi * .9); loopTo('rain', rain * .95); loopTo('crypt', z === 'crypt' ? .9 * calm : 0); loopTo('cave', z === 'cave' ? .9 * calm : 0); loopTo('lava', z === 'ash' ? .8 * calm : 0);
  const quiet = !bs && !dead; some('bird', quiet && day > .6 && rain < .3 && sea < .8, 1.8, 6.5, 1.1, { lp: [5200, 12000] }); some('gull', quiet && day > .5 && sea > .35, 7, 19, .9, { lp: [2600, 7000] }); some('owl', quiet && isle && n > .7 && rain < .4 && sea < .6, 11, 30, 1); some('howl', quiet && isle && n > .7 && !heat, 38, 85, .3, { lp: [900, 1600] });
  some('drip', !dead && (z === 'crypt' || z === 'cave'), z === 'cave' ? 1 : 2.2, z === 'cave' ? 4.5 : 8, .75); some('bones', quiet && z === 'crypt', 24, 60, .3, { lp: [900, 1800] }); some('door', quiet && z === 'crypt', 45, 110, .22, { lp: [500, 900] }); some('crystal', quiet && z === 'cave', 5, 15, .34, { lp: [3000, 9000] });
  some('crack', quiet && z === 'ash', 26, 60, .28, { lp: [300, 700] }); some('geyser', quiet && z === 'ash', 34, 80, .2, { lp: [900, 1800] }); some('far', quiet && rain > .55 && now - bolt > 9, 18, 42, .4, { n: 'thunder', lp: [260, 700] });
}

// ---------- для проверок: проигрывает звук в файл быстрее времени. шаг(t) зовётся каждые 0,1 с, внутри можно звать sfx, music и ambience. Возвращает AudioBuffer
export async function offline(sec, step, warm = []) {
  for (const id of warm) if (!bank.has(id)) { asked.add(id); got({ id, ...draw(id) }); } const old = [C, B, P, on]; const c = new OfflineAudioContext(2, sec * 48000 | 0, 48000); test = true; on = true; C = c; B = build(c); room = ''; wet = 0; start(); want = force = null; heat = 0; dk = 0; cold = -99; for (const k in last) delete last[k]; for (const k in amb) delete amb[k]; for (const k in due) delete due[k]; for (const k in irs) delete irs[k]; live.length = 0;
  for (let i = 0; i < sec * 10 - 1; i++) c.suspend(i / 10).then(() => { try { step(i / 10); beat(); } catch (e) { console.log('ошибка шага', e.message); } c.resume(); }); const r = await c.startRendering(); [C, B, P, on] = old; test = false; room = ''; for (const k in irs) delete irs[k]; for (const k in amb) delete amb[k]; live.length = 0; return r;
}
export const _bank = { bank, asked, jobs, list, live, get P() { return P; }, get C() { return C; }, get want() { return force || want; } };
