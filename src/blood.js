// Багровая ночь: каждая пятая на первом острове. Нежить лезет гуще и злее, но если перебить сколько нужно, луна погаснет раньше и оставит камень души
import { THREE, G, clamp, smooth } from './core.js';
import { S } from './data.js';
import { SKY, defSky } from './sky.js';
import { mobs, removeMob } from './mobs.js';
import { vfx } from './vfx.js';
import { spark, quake, buzz, gain } from './fx.js';
import { look } from './post.js';
import { sfx } from './audio.js';

const DEAD = ['shade', 'minion', 'skelrogue', 'bonegolem'], EVERY = 5, killed = () => DEAD.reduce((n, k) => n + (S.stats.k?.[k] || 0), 0); let ev = null;
// Та же палитра, что у обычной ночи, только всё ушло в красный. До заката наборы совпадают, поэтому подмена не видна
const c = new THREE.Color(), to = (v, h, k) => v.clone().lerp(c.set(h), k);
defSky('blood', SKY.isle.map(r => { const k = smooth(.585, .66, r[0]) * smooth(1, .94, r[0]); return k ? [r[0], to(r[1], '#2c0714', k * .9), to(r[2], '#861f2e', k * .9), to(r[3], '#ff7a66', k * .85), r[4], to(r[5], '#c0708c', k * .75), to(r[6], '#52242e', k * .75), r[7], to(r[8], '#c23a2c', k * .9)] : r; }));

export const bloody = () => S.day % EVERY === 0 && S.tod > .575 && S.flags.blood !== S.day;
export function updateBlood() {
  if (!bloody()) { if (ev) { if (G.ui.ev === ev) G.ui.ev = null; ev = null; } return; } if (G.player.dead || S.tod < .605) return;
  if (!ev) { ev = { n: 'Багровая ночь', v: 1, s: '', k0: killed(), need: 14 + Math.min(10, S.day / EVERY * 2), big: false }; G.ui.title('Багровая ночь', 'Перебей нежить, и луна погаснет'); sfx.night(); quake(.4); buzz(90); }
  const k = killed() - ev.k0; if (k >= ev.need) return win(); ev.v = clamp(1 - k / ev.need); ev.s = `Осталось: ${ev.need - k}`; if (!G.ui.ev) G.ui.ev = ev;
}
function win() {
  const p = G.player; S.flags.blood = S.day; if (G.ui.ev === ev) G.ui.ev = null; ev = null; look.flash = .7; quake(.6); buzz(120); vfx.wave(p.x, p.z, 16, '#ffd9a0', 1); sfx.level();
  for (const m of [...mobs]) if (m.hp > 0 && DEAD.includes(m.k)) { spark(m.x, m.y + .9, m.z, '#ffd9a0', { n: 16, v: 1.6, up: 2.6, s: .4, l: 1.1 }); removeMob(m); }
  gain('soul', 1); gain('coin', 15 + S.day); G.addXp(70); if (G.ui.done) G.ui.done('Луна погасла', 'Камень души остался тебе', 'soul'); else G.ui.toast('Луна погасла. Камень души остался тебе'); G.save();
}
// put(вид, предел, от, до, где, настройки) даёт isle.js. Вернёт, через сколько секунд звать снова
export function bloodSpawn(put) {
  if (!ev) return 1; const n = mobs.reduce((n, m) => n + (m.hp > 0 && DEAD.includes(m.k)), 0), k = killed() - ev.k0; if (n >= Math.min(10, 5 + S.day / EVERY)) return .8;
  if (!ev.big && k >= ev.need * .55) { const m = put('bonegolem', 1, 11, 17, null, { rise: true, elite: 'fury' }); if (m) { ev.big = true; m.aggro = 60; quake(.6); G.ui.toast('Земля дрожит: идёт громила'); return 4; } }
  const r = Math.random(), m = r < .42 ? put('shade', 6, 15, 23) : r < .84 ? put('minion', 6, 8, 15, null, { rise: true }) : put('skelrogue', 3, 8, 15, null, { rise: true }); if (m) m.aggro = 30; return 1.3;
}
