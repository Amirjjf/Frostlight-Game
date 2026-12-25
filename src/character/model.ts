import { Group, Matrix4, SkinnedMesh, Sphere, Vector3, type BufferGeometry } from 'three';
import type { MaterialLibrary, SnowfolkLook } from '../contracts';
import { sculptBody } from './body';
import { carry, wrap } from './accessories';
import { makeMaterial } from './material';
import { makeRig } from './rig';
import { Sculpt } from './sculpt';
import { hat, mittens } from './wool';

class Cast {
  readonly fabric: ReturnType<typeof makeMaterial>;
  readonly parts = new Map<string, { geometry: BufferGeometry; count: number }>();
  constructor(library: MaterialLibrary) {
    this.fabric = makeMaterial(library);
  }
}
const casts = new WeakMap<MaterialLibrary, Cast>();

export function makeModel(library: MaterialLibrary, look: SnowfolkLook, small: boolean) {
  const cast = casts.get(library) ?? new Cast(library);
  casts.set(library, cast);
  const rig = makeRig();
  // Pip changes independently of the shared cast (including snowball snow).
  const hero = small ? null : makeMaterial(library, true);
  const group = new Group();
  group.add(rig.bones[rig.base]);
  const keys: string[] = [];
  function part(id: string, draw: (g: Sculpt) => void) {
    const key = (small ? 'npc-' : 'hero-') + id;
    let entry = cast.parts.get(key);
    if (!entry) {
      const g = new Sculpt(small);
      draw(g);
      entry = { geometry: g.build(), count: 0 };
      cast.parts.set(key, entry);
    }
    entry.count++;
    keys.push(key);
    const mesh = new SkinnedMesh(entry.geometry, (hero ?? cast.fabric).material);
    mesh.name = key;
    // The moon map caches stationary geometry. Moving contact and the
    // player's projected moon shadow are resolved against scene depth.
    mesh.receiveShadow = true;
    mesh.bind(rig.skeleton, new Matrix4());
    mesh.boundingSphere = new Sphere(new Vector3(0, 0.7, 0), 1.53);
    group.add(mesh);
  }
  part('snow', g => sculptBody(g, rig));
  if (look.hat !== 'none') {
    part([look.hat, look.hatColor, look.hat === 'tophat' ? look.wrapAccent : ''].join('/'), g => hat(g, rig, look));
  }
  if (look.wrap !== 'none') {
    part([look.wrap, look.wrapColor, look.wrapAccent].join('/'), g => wrap(g, rig, look));
  }
  part(['arms', look.mittenColor, look.prop].join('/'), g => {
    mittens(g, rig, look);
    carry(g, rig, look.prop);
  });
  const size = look.height / 1.38;
  const width = size * (1 + (look.roundness - 0.6) * 0.34);
  group.scale.set(width, size, width);
  return {
    rig, group, wetness: hero?.wetness,
    dispose() {
      group.removeFromParent();
      rig.skeleton.dispose();
      hero?.dispose();
      for (const key of keys) {
        const part = cast.parts.get(key)!;
        if (--part.count === 0) {
          cast.parts.delete(key);
          part.geometry.dispose();
        }
      }
      if (!cast.parts.size) {
        casts.delete(library);
        cast.fabric.dispose();
      }
    },
  };
}
