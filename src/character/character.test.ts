import { Box3, Group, InstancedBufferGeometry, Mesh, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Gesture, Snowfolk, SnowfolkLook } from '../contracts';
import { WinterMaterials } from '../render/materials';
import { createSnowfolk, PIP } from './index';
import { Movement } from './movement';
import { makeRig } from './rig';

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
  it('settles toward the sole and recovers without changing the other snowfolk', () => {
    const lib = new WinterMaterials();
    const pip = createSnowfolk(lib, PIP), baker = createSnowfolk(lib, PIP, 'npc');
    const bounds = (folk: typeof pip, heat: number) => {
      folk.setMelt(heat);
      // Sample after the idle flake has fallen below the pompom. Its
      // tiny hidden vertices would otherwise define the top of the box.
      folk.update(0, 16);
      folk.root.updateMatrixWorld(true);
      const box = new Box3();
      for (const mesh of meshes(folk)) {
        mesh.computeBoundingBox();
        box.union(mesh.boundingBox!.clone().applyMatrix4(mesh.matrixWorld));
      }
      return box;
    };
    const cold = bounds(pip, 0), half = bounds(pip, 0.5), wet = bounds(pip, 1);
    expect(Math.abs(wet.max.y / cold.max.y - 0.88)).toBeLessThan(0.015);
    expect(half.max.y).toBeLessThan(cold.max.y);
    expect(half.max.y).toBeGreaterThan(wet.max.y);
    expect(wet.min.y).toBeCloseTo(cold.min.y, 2);
    expect(wet.max.x - wet.min.x).toBeGreaterThan(cold.max.x - cold.min.x);
    expect(bounds(pip, 0)).toEqual(cold);
    expect(bounds(baker, 1)).toEqual(bounds(baker, 0));
    expect(baker.root.getObjectByName('Meltwater')).toBeUndefined();
    pip.dispose();
    baker.dispose();
    lib.dispose();
  });

  it('leaves a shrinking pool behind, sparkles on cooling, and releases the batch', () => {
    const lib = new WinterMaterials(), pip = createSnowfolk(lib, PIP);
    const water = pip.root.getObjectByName('Meltwater') as Mesh<InstancedBufferGeometry>;
    const { shape, centre } = water.geometry.attributes;
    expect(water.visible).toBe(false);
    pip.root.position.set(400, 0, 1);
    pip.setMelt(1);
    pip.update(0, 1);
    const radius = shape.getX(0);
    expect(shape.getZ(0)).toBe(0);
    expect(shape.getZ(1)).toBe(1);
    pip.setMotion({ speed: 2, turn: 0, grounded: true, verticalSpeed: 0, skating: false });
    pip.root.position.x += 2;
    pip.root.rotation.y = Math.PI;
    pip.setMelt(0);
    pip.update(1 / 60, 1);
    expect(shape.getZ(1)).toBe(2);
    for (let i = 1; i < 60; i++) pip.update(0.1, 1 + i / 10);
    expect(centre.getX(0)).toBe(400);
    expect(centre.getZ(0)).toBe(1);
    expect(shape.getX(0)).toBeLessThan(radius);
    expect(water.geometry.instanceCount).toBe(1);
    for (let i = 60; i < 140; i++) pip.update(0.1, 1 + i / 10);
    expect(water.visible).toBe(false);
    let freed = false;
    water.geometry.addEventListener('dispose', () => { freed = true; });
    pip.dispose();
    expect(freed).toBe(true);
    lib.dispose();
  });

  it('hangs the mittens below the elbows and brings them together around a mug', () => {
    const r = makeRig(), movement = new Movement(), root = new Group();
    const pose = (prop?: SnowfolkLook['prop']) => {
      for (let i = 0; i < 36; i++) movement.update(root, r, { ...PIP, prop }, 1 / 60, i / 60);
      r.bones[r.base].updateMatrixWorld(true);
    };
    const position = (bone: number) => r.bones[bone].getWorldPosition(new Vector3());
    pose();
    for (const { arm, elbow, hand } of r.arms) {
      expect(Math.abs(position(arm).x)).toBeLessThan(0.3);
      expect(position(hand).y).toBeLessThan(position(elbow).y - 0.1);
    }
    movement.play('warm');
    pose('mug');
    const left = position(r.arms[0].hand), right = position(r.arms[1].hand);
    expect(left.distanceTo(right)).toBeCloseTo(0.28, 1);
    expect(left.z).toBeGreaterThan(0.4);
    expect(right.z).toBeGreaterThan(0.4);
    // The mug inherits the breathing motion, but not the extra arm reach.
    const chestScale = r.bones[r.chest].getWorldScale(new Vector3());
    expect(r.bones[r.prop].getWorldScale(new Vector3()).y).toBeCloseTo(chestScale.y);
    r.skeleton.dispose();
  });

  it('sweeps the broom across the ground in front of the apron', () => {
    const r = makeRig(), movement = new Movement(), root = new Group();
    const look = { ...PIP, prop: 'broom' } as const;
    movement.play('sweep');
    const tip = () => {
      r.bones[r.base].updateMatrixWorld(true);
      return new Vector3(-0.041, -0.544, 0).applyMatrix4(r.bones[r.prop].matrixWorld);
    };
    for (let i = 0; i < 38; i++) movement.update(root, r, look, 1 / 60, i / 60);
    const inward = tip();
    for (let i = 38; i < 66; i++) movement.update(root, r, look, 1 / 60, i / 60);
    const outward = tip();
    expect(inward.z).toBeGreaterThan(0.46);
    expect(outward.x - inward.x).toBeGreaterThan(0.4);
    expect(Math.max(Math.abs(inward.y), Math.abs(outward.y))).toBeLessThan(0.09);
    r.skeleton.dispose();
  });

  for (const detail of ['hero', 'npc'] as const) {
    it('keeps ' + detail + ' within budget including the heaviest wardrobe combination', () => {
      const library = new WinterMaterials();
      const p = createSnowfolk(library, PIP, detail);
      const cost = () => meshes(p).reduce((sum, m) => sum + m.geometry.index!.count / 3, 0);
      const pip = cost();
      let max = 0, calls = 0;
      // The four parts contribute independently to the triangle count.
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
      expect(calls).toBeLessThanOrEqual(detail === 'hero' ? 1 : 4);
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

  it.each(['hero', 'npc'] as const)('keeps %s finite through melt, jump, ice, gestures and a costume change', detail => {
    const lib = new WinterMaterials();
    const p = createSnowfolk(lib, PIP, detail);
    const target = new Vector3(1, 2, 1);
    p.lookAt(target);
    for (let i = 0; i < 360; i++) {
      p.setMelt(1 - Math.abs(i - 180) / 180);
      if (i % 40 === 0) p.play(gestures[i / 40]);
      if (i === 180) p.setLook({ ...PIP, wrap: 'apron', hat: 'baker', prop: 'basket' });
      if (i === 260) p.lookAt(null);
      p.setMotion({ speed: i % 6, skating: i > 140, grounded: i % 50 > 10, verticalSpeed: 6 - i % 11, turn: 8 });
      p.update(i % 3 === 0 ? 0.1 : 1 / 60, i / 30);
      p.root.updateMatrixWorld(true);
      const skeleton = meshes(p)[0].skeleton;
      skeleton.update();
      expect(skeleton.boneMatrices!.every(Number.isFinite)).toBe(true);
      if (detail === 'hero') {
        const water = p.root.getObjectByName('Meltwater') as Mesh<InstancedBufferGeometry>;
        const { shape, centre } = water.geometry.attributes;
        expect(water.geometry.instanceCount).toBeLessThanOrEqual(shape.count);
        expect(shape.array.every(Number.isFinite) && centre.array.every(Number.isFinite)).toBe(true);
      }
    }
    expect(target.toArray()).toEqual([1, 2, 1]);
    p.dispose();
    lib.dispose();
  });
});
