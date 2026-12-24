// Character reflections in wet asphalt: the same meshes and bones drawn again, flipped under the street.
import * as T from 'three';
import { G } from './shared.js';
const FLIP = new T.Matrix4().makeScale(1, -1, 1);
export class Mirror {
  constructor(scene) { this.scene = scene; this.sets = []; }
  /** own: function returning {y, on} for the character these meshes belong to */
  add(roots, own) {
    const list = []; roots.forEach(r => r.traverse(o => {
      if (!o.isMesh) return; let m;
      if (o.isSkinnedMesh) { m = new T.SkinnedMesh(o.geometry, o.material); m.bindMode = 'detached'; m.bind(o.skeleton, o.bindMatrix); m.bindMatrixInverse.identity(); m.matrixWorld.copy(FLIP); m.skinned = true; } else m = new T.Mesh(o.geometry, o.material);
      m.src = o; m.frustumCulled = false; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.renderOrder = 2; m.visible = false; this.scene.add(m); list.push(m);
    })); this.sets.push({ list, own });
  }
  update() {
    const refl = G.world.mirror.visible;
    for (const s of this.sets) { const o = s.own(), on = refl && o.on && o.y < 14; for (const m of s.list) { let vis = on; if (on) for (let p = m.src; p; p = p.parent) if (!p.visible) { vis = false; break; } m.visible = vis; if (vis) m.geometry = m.src.geometry; if (vis && !m.skinned) m.matrixWorld.multiplyMatrices(FLIP, m.src.matrixWorld); } }
  }
}
