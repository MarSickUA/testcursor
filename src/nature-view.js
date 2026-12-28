// Что видит камера: общий взгляд для травы, деревьев и живности. Считается перед каждой отрисовкой сцены, когда камера уже на месте, а тени ещё не рисовались
import { THREE, G } from './core.js';

const fr = new THREE.Frustum(), m = new THREE.Matrix4(), P = fr.planes, list = []; let hooked;
export const view = { x: 0, y: 0, z: 0, fx: 0, fz: 1 };
// Шар в кадре? Ближнюю и дальнюю плоскости не проверяем
export const seen = (x, y, z, r) => { for (let i = 0; i < 4; i++) { const p = P[i], n = p.normal; if (n.x * x + n.y * y + n.z * z + p.constant < -r) return false; } return true; };
export function onView(f) {
  if (!list.includes(f)) list.push(f); if (hooked && hooked === G.scene.onBeforeRender) return; const old = G.scene.onBeforeRender;
  G.scene.onBeforeRender = hooked = (r, s, cam, t) => { old.call(G.scene, r, s, cam, t); const E = cam.matrixWorld.elements, l = Math.hypot(E[8], E[10]) || 1; view.x = E[12]; view.y = E[13]; view.z = E[14]; view.fx = -E[8] / l; view.fz = -E[10] / l; fr.setFromProjectionMatrix(m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const f of list) f(cam); };
}
