// Сундуки и прочая обстановка, одинаковая для всех локаций
import { THREE, damp } from './core.js';
import { prop, part, propMat } from './assets.js';
import { Z } from './zone.js';
import { S } from './data.js';

// kind: chest, chest-gold, chest-large, chest-large-gold, chest-mimic. Замок смотрит на +z
export function chestMesh(kind = 'chest') {
  const g = new THREE.Group(), id = kind.replaceAll('-', '_') + '_lid', L = part(kind, id, [.5, 0, 0]), b = new THREE.Mesh(prop(kind, id), propMat()), lid = new THREE.Mesh(L.geo, propMat()); lid.position.copy(L.pos); b.castShadow = b.receiveShadow = lid.castShadow = true; g.add(b, lid); g.userData.lid = lid; return g;
}
// o: {id: уникален во всей игре, x, z, a: поворот, kind, loot: {предмет: сколько}, lock: какой флаг нужен, need: подсказка у запертого, f(): что случится при открытии}
export function addChest(z, o) { const g = chestMesh(o.kind); g.position.set(o.x, z.heightAt(o.x, o.z), o.z); g.rotation.y = o.a || 0; z.group.add(g); z.chests.push(Object.assign(o, { g, lid: g.userData.lid })); z.colliders.add({ x: o.x, z: o.z, r: .6, h: .9 }); return o; }
export function updateChests(dt) { for (const c of Z.chests) c.lid.rotation.x = damp(c.lid.rotation.x, S.chests[c.id] ? -1.9 : 0, 6, dt); }
