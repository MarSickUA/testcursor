// Подсказки новичку: по одной, когда случилось то, о чём подсказка. Выученное помнит S.flags.hint_*
import { G, dist2, angDiff } from './core.js';
import { Z, near } from './zone.js';
import { KIND } from './nodes.js';
import { S, FOOD, QUESTS, maxHp } from './data.js';
import { mobs, boss } from './mobs.js';
import { $, icons, src, set, tog } from './ui-kit.js';
import { craftable } from './ui-sheet.js';

// Про клавиши говорим тому, у кого они есть: нажал хоть одну или сидит за большим экраном с мышью
let keys = false; addEventListener('keydown', () => { keys = true; }, { once: true }); const desk = () => keys || matchMedia('(pointer:fine)').matches && Math.min(innerWidth, innerHeight) > 560, s = { way: 0, yaw: 0, foe: null, x: null }, gears = () => Object.values(S.gear).reduce((a, b) => a + b, 0), meds = () => (S.inv.bandage || 0) + (S.inv.potion || 0);
// on: пора показать; ok(o): выучил (o = снимок на момент показа); f: годится в бою
const L = [
  { k: 'move', el: '#joy', t: () => desk() ? 'Ходи клавишами W, A, S, D' : `Веди пальцем по ${G.opt.left ? 'правой' : 'левой'} половине экрана, чтобы идти`, on: () => true, ok: () => s.way > 3.5 },
  { k: 'cam', t: () => desk() ? 'Зажми правую кнопку мыши и осмотрись' : `Веди пальцем по ${G.opt.left ? 'левой' : 'правой'} половине, чтобы осмотреться`, on: () => s.way > 6, ok: () => s.yaw > .9 },
  { k: 'chop', el: '#hit', ic: () => icons.wood, t: 'Подойди к дереву и держи эту кнопку', on: () => !S.stats.wood && Z.outdoor && (s.way > 14 || tree()), ok: () => S.stats.wood > 0 },
  { k: 'fight', f: 1, el: '#hit', ic: () => icons[S.weapon + S.gear[S.weapon]] || icons.k_sword, t: 'Враг! Жми удар, герой сам повернётся к нему', on: () => s.foe && s.foe.d < 9, at: () => S.stats.kills, ok: o => S.stats.kills > o },
  { k: 'roll', f: 1, el: '#roll', t: 'Враг краснеет перед ударом. Уходи кувырком', on: () => s.foe && s.foe.d < 5 && (s.foe.m.st === 'wind' || S.hp < maxHp() * .8), ok: () => G.player.rolling },
  { k: 'heal', f: 1, el: '#heal', ic: () => icons.bandage, t: 'Раны лечат этой кнопкой', on: () => S.hp < maxHp() * .5 && meds(), at: meds, ok: o => meds() < o },
  { k: 'craft', el: '#bag', ic: () => icons.t_craft, t: 'Материалов хватает. Открой рюкзак и сделай вещь', on: () => craftable().some(r => r.gear), at: gears, ok: o => gears() > o },
  { k: 'quest', el: '#quest', ic: () => icons.t_main, t: 'Стрелка ведёт к цели. Нажми на задание, и откроется журнал', on: () => QUESTS[S.quest]?.at && s.way > 20, ok: (o, t) => t > 9 },
  { k: 'aim', f: 1, el: '#hit', ic: () => icons[S.weapon + S.gear[S.weapon]], t: () => desk() ? 'Целься мышью, стреляй левой кнопкой' : 'Потяни кнопку удара в сторону, чтобы целиться самому', on: () => S.weapon !== 'sword' && s.foe && s.foe.d < 16, ok: () => G.aim !== null && G.aim !== undefined },
  { k: 'swap', el: '#swap', t: 'Эта кнопка меняет оружие', on: () => G.player.owned().length > 1 && s.way > 60, at: () => S.weapon, ok: o => S.weapon !== o },
  { k: 'eat', el: '#eat', ic: () => icons.berry, t: 'Живот урчит. Перекуси', on: () => S.food < 45 && Object.keys(FOOD).some(k => S.inv[k]), at: () => S.food, ok: o => S.food > o + 4 },
  { k: 'skill', f: 1, el: '#skill', t: 'Сильный приём бьёт всех вокруг. Потом ему нужно остыть', on: () => S.stats.kills > 2 && s.foe && s.foe.d < 6 && S.st > 40, ok: () => Object.values(G.player.cds).some(v => v > 0) },
];
const tree = () => { let q = false; near(G.player.x, G.player.z, 6, n => { q ||= KIND[n.kind].tool === 'axe'; }); return q; };
let cur = null, snap, t = 0, gap = 2, off = 0, vet = '', last = 0, pitch = 0, tick = 0; const done = k => S.flags['hint_' + k];
function hide(learned) { if (!cur) return; tog($('#hint'), 'on', false); if (cur.el) $(cur.el).classList.remove('pulse'); if (learned) S.flags['hint_' + cur.k] = 1; cur = null; gap = learned ? 1.6 : 6; }

export function hints(dt) {
  const p = G.player, c = G.cam; if (s.x !== null) { const d = dist2(p.x, p.z, s.x, s.z); if (d < 3) s.way += d; } s.x = p.x; s.z = p.z; s.yaw += Math.abs(angDiff(last, c.yaw) + (G.turn || 0) * .75 * dt) + Math.abs(c.pitch - pitch); last = c.yaw; pitch = c.pitch;
  if (vet !== S) { vet = S; hide(); s.way = s.yaw = 0; if (S.lvl > 3 || S.stats.kills > 12) for (const h of L) S.flags['hint_' + h.k] ??= 1; } // бывалым не подсказываем
  if (++tick % 6 && !cur) return; const B = document.body.classList; if (p.dead || G.ui.paused || B.contains('cine') || B.contains('placing') || B.contains('fishing') || boss()) { hide(); return; } if (document.body._named || document.body._said || document.body._noted) return;
  s.foe = null; let bd = 1e9; for (const m of mobs) if (m.hp > 0 && m.D.dmg && !m.D.calm) { const d = dist2(m.x, m.z, p.x, p.z); if (d < bd && (m.aggro > 0 || d < m.D.see)) { bd = d; s.foe = { m, d }; } }
  if (cur) { t += dt; if (cur.ok(snap, t)) return hide(true); off = cur.on() && (cur.f || !s.foe) ? 0 : off + dt; if (off > 1.5) return hide(); if (t > 20) { const k = 'hintn_' + cur.k; S.flags[k] = (S.flags[k] || 0) + 1; return hide(S.flags[k] > 1); } return; }
  gap -= dt * 6; if (gap > 0) return; const h = L.find(h => !done(h.k) && (h.f || !s.foe) && h.on()); if (!h || h.el && $(h.el).hidden) return; cur = h; t = off = 0; snap = h.at?.(); set($('#hint span'), typeof h.t === 'function' ? h.t() : h.t); src($('#hint img'), h.ic?.()); tog($('#hint'), 'on', true); if (h.el) $(h.el).classList.add('pulse');
}
