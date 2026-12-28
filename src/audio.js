// Весь звук синтезируется на лету: эффекты, прибой, ветер, сверчки и музыка
let c, master, noiseBuf, amb = {}, on = true, next = 0;
const N = { minor: [0, 3, 5, 7, 10], major: [0, 2, 4, 7, 9] };
export function initAudio() {
  if (c) { if (c.state !== 'running') c.resume().catch(() => {}); return; }
  try { c = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const comp = c.createDynamicsCompressor(); comp.connect(c.destination);
  master = c.createGain(); master.gain.value = on ? .8 : 0; master.connect(comp);
  noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(master); s.start(); return g; };
  amb.sea = loop('lowpass', 480, .4); amb.wind = loop('bandpass', 320, .8); amb.fire = loop('highpass', 2600, .3); amb.bug = loop('bandpass', 4600, 26);
  c.resume?.().catch(() => {});
}
export const vol = { sfx: 1, music: 1 }; export const setVolume = (k, v) => { vol[k] = v; }; // громкость 0..1 отдельно для эффектов и музыки
export const setSound = v => { on = v; if (master) master.gain.value = v ? .8 : 0; };
export const suspend = v => { if (c) (v ? c.suspend() : c.resume()).catch(() => {}); };
function tone(f, dur, { type = 'sine', to, v = .2, at = 0, a = .005 } = {}) {
  if (!c || !on) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + .05);
}
function hiss(f, dur, { v = .3, q = 1, type = 'bandpass', to, at = 0 } = {}) {
  if (!c || !on) return; const t = c.currentTime + at, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = noiseBuf; fl.type = type; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur); fl.Q.value = q;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(fl).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur + .02);
}
const r = () => .92 + Math.random() * .16;
const SFX = {
  swing: () => hiss(900 * r(), .16, { v: .16, to: 2600 }),
  chop: () => { hiss(700 * r(), .09, { v: .5 }); tone(170 * r(), .12, { type: 'triangle', to: 80, v: .4 }); },
  mine: () => { hiss(3200, .05, { v: .4 }); tone(880 * r(), .16, { type: 'triangle', to: 620, v: .18 }); tone(210, .07, { type: 'square', v: .08 }); },
  pick: () => { hiss(2400, .1, { v: .2 }); },
  fall: () => { hiss(300, .7, { v: .5, type: 'lowpass', to: 80 }); tone(70, .5, { to: 35, v: .5 }); },
  hit: () => { hiss(1100 * r(), .1, { v: .5 }); tone(190 * r(), .14, { type: 'square', to: 60, v: .2 }); },
  crit: () => { sfx.hit(); tone(900, .2, { type: 'triangle', to: 1500, v: .15 }); },
  hurt: () => { tone(230, .25, { type: 'sawtooth', to: 90, v: .22 }); hiss(500, .15, { v: .35 }); },
  die: () => { tone(320, .4, { type: 'square', to: 50, v: .14 }); hiss(1500, .35, { v: .25, to: 200 }); },
  roll: () => hiss(500, .25, { v: .28, to: 1500 }),
  loot: () => tone(620 * r(), .1, { type: 'triangle', to: 980, v: .1 }),
  ui: () => tone(520, .06, { type: 'triangle', v: .1 }),
  no: () => tone(180, .15, { type: 'square', to: 130, v: .07 }),
  craft: () => { [523, 659, 784].forEach((f, i) => tone(f, .22, { type: 'triangle', v: .15, at: i * .07 })); hiss(2600, .07, { v: .25 }); },
  build: () => { tone(120, .16, { type: 'triangle', to: 70, v: .5 }); hiss(800, .1, { v: .4 }); hiss(800, .08, { v: .3, at: .12 }); },
  eat: () => { hiss(1600, .07, { v: .25 }); hiss(1300, .07, { v: .25, at: .13 }); },
  level: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, .5, { type: 'triangle', v: .15, at: i * .09 })),
  night: () => [147, 139, 110].forEach((f, i) => tone(f, 1.6, { type: 'sawtooth', v: .07, at: i * .5, a: .3 })),
  dawn: () => [262, 330, 392, 523].forEach((f, i) => tone(f, 1.2, { v: .12, at: i * .22, a: .1 })),
  slam: () => { tone(90, .7, { to: 28, v: .8 }); hiss(260, .6, { v: .7, type: 'lowpass', to: 60 }); },
  roar: () => { tone(95, 1.3, { type: 'sawtooth', to: 48, v: .35, a: .1 }); hiss(400, 1.1, { v: .3, to: 120 }); },
  shoot: () => tone(980, .25, { type: 'triangle', to: 320, v: .14 }),
  step: () => hiss(420 * r(), .06, { v: .07, type: 'lowpass' }),
  draw: () => { hiss(700, .3, { v: .08, to: 1500 }); tone(140, .28, { type: 'triangle', to: 230, v: .05 }); },
  bow: () => { hiss(2200 * r(), .12, { v: .3, to: 700 }); tone(330 * r(), .14, { type: 'triangle', to: 120, v: .2 }); },
  fire: () => { hiss(500, .4, { v: .4, to: 1800 }); tone(160, .35, { type: 'sawtooth', to: 70, v: .1 }); },
  ice: () => { hiss(5200, .25, { v: .18, to: 2600 }); [1568, 2093, 2637].forEach((f, i) => tone(f * r(), .22, { type: 'triangle', v: .05, at: i * .03 })); },
  zap: () => { hiss(3800, .16, { v: .4, q: 3, to: 900 }); tone(1400 * r(), .14, { type: 'sawtooth', to: 140, v: .12 }); },
  holy: () => [659, 988, 1319].forEach((f, i) => tone(f, .55, { v: .07, at: i * .05, a: .03 })),
  freeze: () => { hiss(6400, .35, { v: .2, to: 3000 }); tone(2400, .3, { type: 'triangle', to: 1200, v: .06 }); },
  dodge: () => { tone(420, .35, { to: 1300, v: .12, a: .02 }); hiss(1800, .3, { v: .12, to: 4200 }); },
  drink: () => [0, .11, .22].forEach((at, i) => tone(300 + i * 90, .09, { to: 460 + i * 110, v: .14, at })),
  chest: () => { hiss(500, .2, { v: .2, to: 900 }); [523, 659, 784, 1047].forEach((f, i) => tone(f, .4, { type: 'triangle', v: .12, at: .12 + i * .07 })); },
};
// Звук по имени. Незнакомое имя молчит, а не роняет игру
export const sfx = new Proxy(SFX, { get: (t, k) => t[k] || (() => {}) });
// Обстановка меняется плавно, музыка подбирает лад под время суток
export function ambience({ sea, wind, night, fire, boss }) {
  if (!c || !on) return; const t = c.currentTime, w = Math.sin(t * .55) * .5 + .5;
  const set = (k, v) => amb[k].gain.setTargetAtTime(v, t, .4);
  set('sea', sea * (.05 + w * .13)); set('wind', wind * .09); set('fire', fire * .035); set('bug', night * .05 * (Math.sin(t * 28) > 0 ? 1 : .2));
  if (t < next) return; if (next < t - 5) next = t;
  if (boss) { next = t + .42; tone(pickN([55, 55, 65, 49]), .4, { type: 'sawtooth', v: .13 }); hiss(120, .1, { v: .35, type: 'lowpass' }); if (Math.random() < .4) tone(pickN([220, 262, 233]), .5, { type: 'square', v: .035 }); return; }
  next = t + 1.1 + Math.random() * 1.8; const root = night > .5 ? 110 : 130.8, sc = night > .5 ? N.minor : N.major;
  const n = root * 2 ** ((pickN(sc) + 12 * (1 + (Math.random() * 2 | 0))) / 12);
  tone(n, 2.6, { v: .05, a: .02 }); tone(n * 2, 1.6, { v: .014, a: .01 });
  if (Math.random() < .35) { const b = root * 2 ** (pickN([0, 5, 7]) / 12); tone(b, 5, { v: .05, a: 1.4 }); tone(b * 1.5, 5, { v: .03, a: 1.8 }); }
}
const pickN = a => a[Math.random() * a.length | 0];
