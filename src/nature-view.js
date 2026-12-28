// Что видит камера: общий взгляд для травы, деревьев и живности. Считается перед каждой отрисовкой сцены, когда камера уже на месте, а тени ещё не рисовались
import { THREE, G, clamp } from './core.js';

const fr = new THREE.Frustum(), m = new THREE.Matrix4(), P = fr.planes, list = []; let hooked;
// k: насколько мельче всё на экране, чем у телефона стоймя (альбом около .74); zone: текущая локация, её ставит погода
export const view = { x: 0, y: 0, z: 0, fx: 0, fz: 1, k: 1, zone: null };
// Шар в кадре? Ближнюю и дальнюю плоскости не проверяем
export const seen = (x, y, z, r) => { for (let i = 0; i < 4; i++) { const p = P[i], n = p.normal; if (n.x * x + n.y * y + n.z * z + p.constant < -r) return false; } return true; };
// Видна ли тень шара (c, r) при солнце в стороне S: шар тянется от предмета до земли, куда тень падает. За кадром он, только если оба конца за одной плоскостью
export function shadowSeen(c, r, S) {
  const Z = view.zone, up = Math.max(.08, S.y); let g = Z ? Z.heightAt(c.x, c.z) : c.y - r - 4, t = Math.max(0, c.y + r - g) / up; if (Z) { g = Math.min(g, Z.heightAt(c.x - S.x * t, c.z - S.z * t)); t = Math.max(0, c.y + r - g) / up; }
  for (let i = 0; i < 4; i++) { const p = P[i], n = p.normal, u = n.x * c.x + n.y * c.y + n.z * c.z + p.constant; if (Math.max(u, u - (n.x * S.x + n.y * S.y + n.z * S.z) * t) < -r - .3) return false; } return true;
}
export function onView(f) {
  if (!list.includes(f)) list.push(f); if (hooked && hooked === G.scene.onBeforeRender) return; const old = G.scene.onBeforeRender;
  G.scene.onBeforeRender = hooked = (r, s, cam, t) => { old.call(G.scene, r, s, cam, t); const E = cam.matrixWorld.elements, l = Math.hypot(E[8], E[10]) || 1; view.x = E[12]; view.y = E[13]; view.z = E[14]; view.fx = -E[8] / l; view.fz = -E[10] / l; view.k = clamp(innerHeight * cam.projectionMatrix.elements[5] / 1386, .74, 1); fr.setFromProjectionMatrix(m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const f of list) f(cam); };
}
