// Текстура эффектов: одна на все спрайты и пятна. Рисует её vfx-paint.js в отдельном потоке, пока грузится остров; если поток не ответил, дорисовываем здесь по чуть-чуть
import { THREE } from './core.js';
import { CELL, MARK, W, paint } from './vfx-paint.js';

export { CELL, MARK };
let tex;
export function atlas() {
  if (tex) return tex; tex = new THREE.DataTexture(null, W, W); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 2;
  let w = null, own = false; const done = px => { w?.terminate(); w = null; if (tex.ready) return; tex.image = { data: px, width: W, height: W }; tex.needsUpdate = true; tex.ready = true; };
  const here = () => { if (own || tex.ready) return; own = true; const px = new Uint8Array(W * W * 4), it = paint(px), go = () => { if (tex.ready) return; const t = performance.now(); let d; do d = it.next().done; while (!d && performance.now() - t < 8); d ? done(px) : setTimeout(go); }; go(); };
  try { w = new Worker(new URL('./vfx-paint.js', import.meta.url), { type: 'module' }); w.onmessage = e => done(e.data); w.onerror = e => { e.preventDefault?.(); here(); }; setTimeout(here, 9000); } catch { here(); } return tex;
}
