// Склеп под старым кладбищем (заготовка: одна комната)
import { G, dist2 } from '../core.js';
import { defZone } from '../zone.js';
import { need, Batch, fadeMat } from '../assets.js';
import { needRig } from '../rig.js';
import { addChest } from '../props.js';
import { S } from '../data.js';
import { spawnMob } from '../mobs.js';

defZone({
  id: 'crypt', name: 'Склеп', sub: 'Здесь давно никто не молится', outdoor: false, sky: 'crypt', far: 46, cam: { pitch: .82, dist: 9 }, spawns: { start: [0, 6, Math.PI] }, places: { crypt: [0, -7], exit: [0, 8.4] },
  heightAt: () => 0,
  async build(progress) {
    await Promise.all([need('dungeon', 'grave'), needRig('minion', 'skelwar', 'skelmage', 'skelrogue')]); progress(.6); const B = new Batch(22), W = new Batch(22), N = 4;
    for (let i = -N; i < N; i++) for (let k = -N; k < N; k++) B.add('floor-tile-large', i * 2.8 + 1.4, 0, k * 2.8 + 1.4);
    for (let i = -N; i < N; i++) { const q = i * 2.8 + 1.4, e = N * 2.8; for (const [x, z, a] of [[q, -e, 0], [q, e, Math.PI], [-e, q, Math.PI / 2], [e, q, -Math.PI / 2]]) { W.add('wall', x, 0, z, a); this.colliders.add({ x, z, hx: 1.4, hz: .35, a, wall: true, h: 2.8 }); } }
    for (const [x, z] of [[-6, -10.8], [6, -10.8], [-10.8, 0], [10.8, 0]]) { const a = Math.abs(x) > 8 ? (x > 0 ? -1 : 1) * Math.PI / 2 : 0; W.add('torch-mounted', x, 1.6, z, a); this.lamps.push({ x: x * .93, y: 2.2, z: z * .93, c: '#ffa050', p: 26, r: 13 }); }
    addChest(this, { id: 'crypt:first', x: 0, z: -9, kind: 'chest-gold', loot: { coin: 12, potion: 1 }, f: () => { S.flags.crypt = 1; } }); B.build(this.group, undefined, { cast: false }); W.build(this.group, fadeMat()); progress(1);
  },
  enter() { S.flags.crypt = 1; spawnMob('minion', -3, -5, { sleep: 6 }); spawnMob('skelwar', 4, -5); spawnMob('skelmage', 0, -7); },
  interact(p) { if (dist2(p.x, p.z, 0, 9) < 2.4) return { t: 'Подняться наверх', f: () => G.travel('isle', 'crypt') }; },
});
