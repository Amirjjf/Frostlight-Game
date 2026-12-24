import { SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Gesture, Snowfolk, SnowfolkLook } from '../contracts';
import { WinterMaterials } from '../render/materials';
import { createSnowfolk, PIP } from './index';

function meshes(snowman: Snowfolk) {
  const result: SkinnedMesh[] = [];
  snowman.root.traverse(node => { if (node instanceof SkinnedMesh) result.push(node); });
  return result;
}

const hats: SnowfolkLook['hat'][] = ['pompom', 'bonnet', 'earmuffs', 'beret', 'baker', 'postal', 'none', 'tophat'];
const wraps: SnowfolkLook['wrap'][] = ['scarf', 'shawl', 'bowtie', 'apron', 'none'];
const props: SnowfolkLook['prop'][] = ['basket', 'mug', 'wrench', 'broom', 'lantern', 'parcel', 'telescope'];
const gestures: Gesture[] = ['cheer', 'wave', 'point', 'work', 'throw', 'talk', 'think', 'pickup', 'nod'];

describe('Pip and the townsfolk', () => {
  for (const detail of ['hero', 'npc'] as const) {
    it('keeps ' + detail + ' within budget including the heaviest wardrobe combination', () => {
      const library = new WinterMaterials();
      const p = createSnowfolk(library, PIP, detail);
      const cost = () => meshes(p).reduce((sum, m) => sum + m.geometry.index!.count / 3, 0);
      const pip = cost();
      let max = 0, calls = 0;
      // The four independently cached parts add linearly.
      for (const group of [hats.map(hat => ({ hat })), wraps.map(wrap => ({ wrap })), props.map(prop => ({ prop }))]) {
        let extra = 0;
        for (const change of group) {
          p.setLook({ ...PIP, ...change });
          extra = Math.max(extra, cost() - pip);
          calls = Math.max(calls, meshes(p).length);
        }
        max += extra;
      }
      console.log(detail, { pip, max: pip + max, calls });
      expect(pip + max).toBeLessThanOrEqual(detail === 'hero' ? 60000 : 15000);
      expect(calls * 2).toBeLessThanOrEqual(detail === 'hero' ? 14 : 8);
      p.dispose();
      library.dispose();
    });
  }

  it('shares geometry and fabric, with independent rigs and last-user disposal', () => {
    const lib = new WinterMaterials();
    const a = createSnowfolk(lib, PIP, 'npc'), b = createSnowfolk(lib, { ...PIP, height: 1.6 }, 'npc');
    const one = meshes(a), two = meshes(b);
    let freed = 0;
    for (let i = 0; i < one.length; i++) {
      expect(one[i].geometry).toBe(two[i].geometry);
      expect(one[i].material).toBe(two[i].material);
      expect(one[i].skeleton).not.toBe(two[i].skeleton);
      one[i].geometry.addEventListener('dispose', () => { freed++; });
    }
    a.dispose();
    expect(freed).toBe(0);
    b.dispose();
    expect(freed).toBe(one.length);
    lib.dispose();
  });

  it('keeps a finite pose through jump, ice, gestures, targeting and a costume change', () => {
    const lib = new WinterMaterials();
    const p = createSnowfolk(lib, PIP, 'npc');
    const target = new Vector3(1, 2, 1);
    p.lookAt(target);
    for (let i = 0; i < 360; i++) {
      if (i % 40 === 0) p.play(gestures[i / 40]);
      if (i === 180) p.setLook({ ...PIP, wrap: 'apron', hat: 'baker', prop: 'basket' });
      if (i === 260) p.lookAt(null);
      p.setMotion({ speed: i % 6, skating: i > 140, grounded: i % 50 > 10, verticalSpeed: 6 - i % 11, turn: 8 });
      p.update(i % 3 === 0 ? 0.1 : 1 / 60, i / 30);
      p.root.updateMatrixWorld(true);
      const skeleton = meshes(p)[0].skeleton;
      skeleton.update();
      expect(skeleton.boneMatrices!.every(Number.isFinite)).toBe(true);
    }
    expect(target.toArray()).toEqual([1, 2, 1]);
    p.dispose();
    lib.dispose();
  });
});
