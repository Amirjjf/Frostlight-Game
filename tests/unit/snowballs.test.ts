import {
  Group, InstancedMesh, Matrix4, MeshStandardMaterial, Object3D, PerspectiveCamera, Scene, Vector3,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SNOWBALL_RADIUS, SnowballFlight, type SnowballImpact, type SnowballTarget } from '../../src/activities/ballistics';
import { ActivityProps } from '../../src/activities/props';
import { landingTime, SnowballEffects } from '../../src/activities/snowballEffects';
import { createSnowballThrowing } from '../../src/activities/snowballs';
import { trackSnowfolk } from '../../src/activities/snowfolkTargets';
import { createSnowfolk, PIP } from '../../src/character';
import { createEventBus } from '../../src/core/events';
import { createRandom } from '../../src/core/random';
import { createPhysics } from '../../src/physics';
import { SnowmanController } from '../../src/player/controller';

function fixture() {
  const events = createEventBus();
  const scene = new Scene();
  const material = new MeshStandardMaterial();
  const materials = { surface: () => material, window: () => material, sparks: () => material, glow: () => material };
  const host = new EventTarget();
  const document = Object.assign(new EventTarget(), { defaultView: host, pointerLockElement: null });
  const canvas = Object.assign(new EventTarget(), { ownerDocument: document }) as unknown as HTMLCanvasElement;
  const camera = new PerspectiveCamera(50);
  camera.position.set(0, 0.9, -3);
  camera.lookAt(0, 0.9, 6);
  const event = (type: 'pointerdown' | 'pointerup') => Object.assign(new Event(type), {
    button: 0, pointerType: 'mouse', pointerId: 1,
  });
  const press = () => canvas.dispatchEvent(event('pointerdown'));
  const release = () => host.dispatchEvent(event('pointerup'));
  const batch = (name: string) => scene.getObjectByName(name) as InstancedMesh;
  return { events, scene, material, materials, canvas, camera, press, release, batch };
}

function instancePosition(mesh: InstancedMesh, index = 0) {
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  return new Vector3().setFromMatrixPosition(matrix);
}

describe('packed snow contact', () => {
  it('uses the Rapier surface normal and witness on a rotated wall struck at an angle', async () => {
    const physics = await createPhysics();
    try {
      const angle = Math.PI / 7;
      physics.addColliders([{ shape: 'box', position: [0, 1, 0], halfSize: [0.2, 2, 2], rotationY: angle }]);
      const wallNormal = new Vector3(-Math.cos(angle), 0, Math.sin(angle));
      const hit = vi.fn<(impact: SnowballImpact, point: Vector3) => void>();
      const pool = new SnowballFlight(1, [], physics.sphereCast.bind(physics), hit);
      pool.launch(new Vector3(-2, 1, -0.5), new Vector3(14, 0, 7));
      pool.update(0.25);
      expect(hit).toHaveBeenCalledTimes(1);
      const [impact, point] = hit.mock.calls[0];
      expect(new Vector3(...impact.normal).distanceTo(wallNormal)).toBeLessThan(0.002);
      expect(wallNormal.dot(point)).toBeCloseTo(0.2, 3);
      expect(new Vector3(...impact.position).sub(point).dot(wallNormal)).toBeCloseTo(SNOWBALL_RADIUS, 3);
    } finally { physics.dispose(); }
  });

  it('lies against the slope of the snow and keeps the shallow raised rim close to the ground', () => {
    const env = fixture();
    const props = new ActivityProps(env.scene);
    const height = (x: number, z: number) => 0.25 * x - 0.16 * z;
    const ground = { groundHeight: height, groundKind: () => 'snow' as const };
    const effect = new SnowballEffects(env, props, createRandom(1)('test'), ground);
    const n = new Vector3(0, 1, 0);
    try {
      effect.hit(new Vector3(2, height(2, 1), 1), n, new Vector3(4, -7, 1), null, false);
      effect.update(0.07);
      effect.draw(false);
      expect(n.distanceTo(new Vector3(-0.25, 1, 0.16).normalize())).toBeLessThan(0.001);
      expect(env.batch('Snow dents').count).toBe(1);
      const p = instancePosition(env.batch('Snow dents'));
      expect(p.y - height(p.x, p.z)).toBeGreaterThan(0);
      expect(p.y - height(p.x, p.z)).toBeLessThan(0.02);
      expect(env.batch('Stuck snow').count).toBe(0);
    } finally { effect.dispose(); props.dispose(); env.material.dispose(); }
  });

  it('takes the normal from the moving snowfolk sphere and carries snow on the reaction pose', () => {
    const env = fixture();
    const props = new ActivityProps(env.scene);
    const bone = new Group();
    env.scene.add(bone);
    const person: SnowballTarget = {
      id: 'folk', radius: 0.4, position: new Vector3(1, 1, 0.12), previous: new Vector3(1, 1, 0.4),
      active: true, anchor: bone,
    };
    const effect = new SnowballEffects(env, props, createRandom(1)('test'), {});
    const hit = vi.fn((impact: SnowballImpact, point: Vector3, normal: Vector3, velocity: Vector3,
      target: SnowballTarget | null) => {
      effect.hit(point, normal, velocity, target, false);
    });
    try {
      const pool = new SnowballFlight(1, [person], (_from, _direction, distance) => distance, hit);
      pool.launch(new Vector3(0, 1, 0.28), new Vector3(10, 0, 0));
      pool.update(0.1);
      const [event, point] = hit.mock.calls[0];
      const time = event.position[0] / 10;
      const centre = person.previous!.clone().lerp(person.position, time / 0.1);
      const expected = new Vector3(...event.position).sub(centre).normalize();
      expect(event.target).toBe('folk');
      expect(new Vector3(...event.normal).distanceTo(expected)).toBeLessThan(0.002);
      expect(point.distanceTo(centre)).toBeCloseTo(person.radius, 3);
      effect.draw(false);
      const patch = env.batch('Snow on snowfolk');
      expect(patch.count).toBe(1);
      const before = instancePosition(patch);
      bone.position.set(0.26, 0.12, -0.49);
      bone.rotation.y = 0.47;
      effect.update(0.15);
      effect.draw(false);
      expect(bone.worldToLocal(instancePosition(patch)).distanceTo(before)).toBeLessThan(0.001);
      effect.update(0.7);
      effect.draw(false);
      expect(patch.count).toBe(0);
    } finally { effect.dispose(); props.dispose(); env.material.dispose(); }
  });
});

describe('snow in the air', () => {
  it('works out when a grain lands, against air drag', () => {
    for (const [drop, rise, drag] of [[1.4, 1.8, 5.5], [0.02, 2.5, 9], [1.7, -0.4, 0.7], [0.05, 0.1, 12]]) {
      let y = drop, v = rise, time = 0;
      const dt = 1e-5;
      while (y > 0) {
        v += (-9.8 - drag * v) * dt;
        y += v * dt;
        time += dt;
      }
      expect(landingTime(drop, rise, drag)).toBeCloseTo(time, 2);
    }
    expect(landingTime(-0.01, -1, 4)).toBe(0);
  });

  it('throws many fine grains and a few lumps, and empties the air while the snow on the wall stays', () => {
    const env = fixture();
    const props = new ActivityProps(env.scene);
    const effect = new SnowballEffects(env, props, createRandom(4)('test'), { groundHeight: () => 0 });
    const matrix = new Matrix4();
    try {
      effect.hit(new Vector3(0, 1.4, 0), new Vector3(0, 0, 1), new Vector3(0, -1, -14), null, false);
      effect.draw(false);
      const grains = env.batch('Snow grains');
      const sizes = Array.from({ length: grains.count }, (_, i) => {
        grains.getMatrixAt(i, matrix);
        return 2000 * new Vector3().setFromMatrixColumn(matrix, 0).length();
      });
      const fine = sizes.filter(size => size <= 8).length;
      expect(fine).toBeGreaterThan(60);
      expect(sizes.filter(size => size >= 15).length).toBeGreaterThanOrEqual(2);
      expect(sizes.filter(size => size >= 15).length).toBeLessThanOrEqual(3);
      expect(Math.max(...sizes)).toBeLessThan(25);
      // Everything that flies ends at or after its landing, on the ground.
      const fall = grains.geometry.getAttribute('fall');
      for (let i = 0; i < grains.count; i++) expect(fall.getZ(i)).toBeGreaterThan(fall.getY(i));
      for (let i = 0; i < 100; i++) effect.update(0.05);
      effect.draw(false);
      expect(grains.count).toBe(0);
      expect(env.batch('Snow powder').count).toBe(0);
      expect(env.batch('Stuck snow').count).toBe(1);
      for (let i = 0; i < 800; i++) effect.update(0.05);
      effect.draw(false);
      expect(env.batch('Stuck snow').count).toBe(0);
    } finally { effect.dispose(); props.dispose(); env.material.dispose(); }
  });

  it('lights snow on somebody like their body, and drops it from there', () => {
    const env = fixture();
    const props = new ActivityProps(env.scene);
    const effect = new SnowballEffects(env, props, createRandom(4)('test'), { groundHeight: () => 0 });
    const anchor = new Object3D();
    const target: SnowballTarget = { id: 'baker', position: new Vector3(0, 0.6, 0), radius: 0.4, active: true, anchor };
    try {
      effect.hit(new Vector3(0, 0.6, 0.4), new Vector3(0, 0, 1), new Vector3(0, -1, -14), target, false);
      effect.update(0.05);
      effect.draw(false);
      expect(env.batch('Snow on snowfolk').count).toBe(1);
      expect(env.batch('Stuck snow').count).toBe(0);
      expect(env.batch('Snow grains').count).toBe(0);
      const burst = env.batch('Snow off snowfolk').count;
      expect(burst).toBeGreaterThan(40);
      for (let i = 0; i < 12; i++) effect.update(0.05);
      effect.draw(false);
      expect(env.batch('Snow off snowfolk').count).toBeGreaterThan(burst);
      for (let i = 0; i < 100; i++) effect.update(0.05);
      effect.draw(false);
      expect(env.batch('Snow on snowfolk').count).toBe(0);
      expect(env.batch('Snow off snowfolk').count).toBe(0);
    } finally { effect.dispose(); props.dispose(); env.material.dispose(); }
  });

  it('keeps to a mark and a little powder with reduced motion', () => {
    const env = fixture();
    const props = new ActivityProps(env.scene);
    const effect = new SnowballEffects(env, props, createRandom(4)('test'), {});
    try {
      effect.hit(new Vector3(0, 1.4, 0), new Vector3(0, 0, 1), new Vector3(0, -1, -14), null, true);
      effect.update(0.05);
      effect.draw(true);
      expect(env.batch('Snow grains').count).toBe(0);
      expect(env.batch('Snow powder').count).toBe(3);
      expect(env.batch('Stuck snow').count).toBe(1);
    } finally { effect.dispose(); props.dispose(); env.material.dispose(); }
  });
});

describe('snowfolk as targets', () => {
  const AWAY = -1000;
  function town() {
    const env = fixture();
    const person = (id: string, x: number, z: number) => {
      const body = createSnowfolk(env.materials, PIP, 'npc');
      return { id, x, z, body: body.root, model: body };
    };
    const targets: SnowballTarget[] = [];
    const thrower = { addTarget(target: SnowballTarget) { targets.push(target); return () => {}; } };
    const of = (id: string) => targets.filter(target => target.id === id);
    return { env, person, thrower, of };
  }
  const owner = (part: Object3D) => {
    let node = part;
    while (node.name !== 'Snowfolk') node = node.parent!;
    return node;
  };

  it('gives everyone their own body, also those still parked together before they arrive', () => {
    const { env, person, thrower, of } = town();
    const folk = ['holly', 'ivy', 'sage'].map(id => person(id, AWAY, AWAY));
    try {
      const track = trackSnowfolk(thrower, new Map(folk.map(each => [each.id, each])), () => 0);
      for (const each of folk) {
        const [chest, head] = of(each.id);
        expect(owner(chest.anchor!)).toBe(each.body);
        expect(owner(head.anchor!)).toBe(each.body);
        expect(chest.active || head.active).toBe(false);
      }
      const [holly, ivy] = folk;
      ivy.x = 3;
      ivy.z = 4;
      ivy.body.position.set(3, 0, 4);
      env.scene.add(ivy.body);
      track();
      const [chest] = of('ivy');
      expect(chest.active).toBe(true);
      expect(Math.hypot(chest.position.x - 3, chest.position.z - 4)).toBeLessThan(0.15);
      // Coming out is not a sweep across the city.
      expect(chest.previous!.distanceTo(chest.position)).toBe(0);
      expect(of('holly')[0].active).toBe(false);
      ivy.body.position.x += 0.1;
      track();
      expect(chest.previous!.distanceTo(chest.position)).toBeCloseTo(0.1, 5);
      ivy.body.removeFromParent();
      track();
      expect(chest.active).toBe(false);
      expect(holly.body.parent).toBeNull();
    } finally { folk.forEach(each => each.model.dispose()); env.material.dispose(); }
  });

  it('lifts the target with somebody who sits on a bench', () => {
    const { env, person, thrower, of } = town();
    const folk = [person('baker', 1, 2), person('fennel', 5, 2)];
    try {
      folk[0].body.position.set(1, 0.2, 2);
      folk[1].body.position.set(5, 0.7, 2);
      for (const each of folk) env.scene.add(each.body);
      const track = trackSnowfolk(thrower, new Map(folk.map(each => [each.id, each])), () => 0.2);
      track();
      for (const part of [0, 1]) {
        expect(of('fennel')[part].position.y - of('baker')[part].position.y).toBeCloseTo(0.5, 5);
      }
      expect(of('baker')[0].position.y).toBeGreaterThan(0.6);
      expect(of('baker')[0].position.y).toBeLessThan(0.85);
      expect(of('baker')[1].position.y).toBeGreaterThan(1.05);
      expect(of('baker')[1].position.y).toBeLessThan(1.35);
    } finally { folk.forEach(each => each.model.dispose()); env.material.dispose(); }
  });
});

describe('snowball throw timing and resources', () => {
  it('shows the ball in the throwing mitten and releases at that socket after wind-up', async () => {
    const env = fixture();
    const physics = await createPhysics();
    const pip = createSnowfolk(env.materials, PIP);
    env.scene.add(pip.root);
    const player = new SnowmanController(physics, { groundKind: () => 'snow', spots: new Map() }, pip, {
      moveX: 0, moveZ: 0, running: false, jumpHeld: false, takeJump: () => false,
    });
    player.teleport([0, 0, 0], Math.PI / 2);
    const onThrow = vi.fn();
    const thrower = createSnowballThrowing(env, { ...env, player,
      castStatic: (_from, _direction, distance) => distance, onThrow });
    const advance = (n: number) => {
      for (let frame = 0; frame < n; frame++) thrower.update(0.01, frame * 0.01);
    };
    const hand = new Vector3();
    try {
      const balls = env.batch('Packed snowballs');
      thrower.start();
      env.press();
      env.release();
      advance(22);
      expect(onThrow).not.toHaveBeenCalled();
      expect(balls.count).toBe(1);
      pip.snowballHand(hand);
      expect(instancePosition(balls).distanceTo(hand)).toBeLessThan(0.0001);
      advance(2);
      expect(onThrow).toHaveBeenCalledTimes(1);
      pip.snowballHand(hand);
      expect(instancePosition(balls).distanceTo(hand)).toBeLessThan(0.0001);
      expect(pip.root.worldToLocal(hand).x).toBeLessThan(-0.22);
      expect(Math.abs(player.heading)).toBeLessThan(0.03);
      thrower.replay();
      env.press();
      advance(22);
      env.release();
      advance(6);
      expect(onThrow).toHaveBeenCalledTimes(1);
      advance(2);
      expect(onThrow).toHaveBeenCalledTimes(2);
    } finally { thrower.dispose(); player.dispose(); pip.dispose(); physics.dispose(); env.material.dispose(); }
  });

  it('clears flying, settled and pending shots across pause, dialogue, stop and replay with fixed buffers', () => {
    const env = fixture();
    let allowed = true;
    const onThrow = vi.fn();
    const thrower = createSnowballThrowing({ ...env, canPlay: () => allowed }, {
      ...env, player: { position: new Vector3(), heading: 0 },
      castStatic: (_from, _direction, distance) => distance, onThrow,
    });
    const advance = (n: number) => {
      for (let frame = 0; frame < n; frame++) thrower.update(0.01, frame * 0.01);
    };
    const click = () => { env.press(); env.release(); };
    thrower.addTarget({ id: 'target', radius: 0.52, position: new Vector3(0, 0.9, 2), active: true, anchor: new Group() });
    const effects = env.scene.getObjectByName('Pip snowballs')!;
    const meshes = [...effects.children] as InstancedMesh[];
    const buffers = meshes.map(mesh => mesh.instanceMatrix.array);
    thrower.start();
    try {
      for (let i = 0; i < 80; i++) {
        click();
        advance(43);
        expect(meshes.every((mesh, index) => mesh.count * 16 <= buffers[index].length)).toBe(true);
      }
      expect(onThrow).toHaveBeenCalledTimes(80);
      expect(env.batch('Snow on snowfolk').count).toBeGreaterThan(0);
      for (const reset of [
        () => { env.events.emit('pause', { paused: true }); env.events.emit('pause', { paused: false }); },
        () => { env.events.emit('dialogue:open', { npc: 'target' }); allowed = false; advance(1); allowed = true; },
        () => { thrower.stop(); thrower.start(); },
        () => thrower.replay(),
      ]) {
        click();
        advance(29);
        expect(env.batch('Packed snowballs').count).toBe(1);
        click();
        advance(3);
        reset();
        expect(meshes.every(mesh => mesh.count === 0)).toBe(true);
        const throws = onThrow.mock.calls.length;
        advance(100);
        expect(onThrow).toHaveBeenCalledTimes(throws);
      }
      expect(effects.children).toHaveLength(meshes.length);
      for (let i = 0; i < meshes.length; i++) {
        expect(effects.children[i]).toBe(meshes[i]);
        expect(meshes[i].instanceMatrix.array).toBe(buffers[i]);
      }
    } finally { thrower.dispose(); env.material.dispose(); }
  });
});
