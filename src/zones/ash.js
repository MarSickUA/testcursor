// Пепельный остров (заготовка: рельеф и причал)
import { THREE, G, clamp, lerp, smooth, fbm, noise, dist2 } from '../core.js';
import { defZone } from '../zone.js';
import { Terrain } from '../terrain.js';
import { Field } from '../nodes.js';
import { S } from '../data.js';

const SIZE = 260, HALF = 130; let T;
defZone({
  id: 'ash', name: 'Пепельный остров', sub: 'Гнездо дракона', outdoor: true, sky: 'ash', far: 130, water: ['#6a7a80', '#33454f', '#1a2630'], grass: 0, spawns: { start: [0, 88, Math.PI], boat: [0, 88, Math.PI] }, places: { dragon: [0, -30], exit: [0, 92], boat: [0, 92] },
  heightAt: (x, z) => T.heightAt(x, z),
  async build(progress) {
    T = this.terrain = new Terrain({ size: SIZE, height(x, z) { const d = Math.hypot(x, z) / HALF + (fbm(x * .02 + 9, z * .02 + 90, 3) - .5) * .4, r = dist2(x, z, 0, -30); return -5.5 + smooth(.98, .7, d) * 7.4 + smooth(.8, .4, d) * fbm(x * .03, z * .03 + 7) * 4 + smooth(46, 14, r) * 16 - smooth(13, 6, r) * 14; }, paint(o, x, z, h, sl) { const w = noise(x * .4, z * .4), k = 34 + w * 26 + smooth(.4, .9, sl) * 24; o.c[0] = k * 1.08; o.c[1] = k * .98; o.c[2] = k; o.rock = smooth(.4, .8, sl); o.sand = 1 - o.rock; } });
    await T.build(this.group, v => progress(v * .9)); this.map = { size: SIZE, px: T.px, ts: T.ts }; this.field = new Field(this); this.field.build(); for (let z = 125; z > 40; z -= .5) if (T.heightAt(0, z) > .8) { this.spawns.start = this.spawns.boat = [0, z - 1, Math.PI]; this.places.exit = this.places.boat = [0, z + 1]; break; } progress(1);
  },
  enter() { S.flags.ash = 1; },
  interact(p) { const [x, z] = this.places.exit; if (dist2(p.x, p.z, x, z) < 3) return { t: 'Вернуться на остров маяка', f: () => G.travel('isle', 'boat') }; },
});
