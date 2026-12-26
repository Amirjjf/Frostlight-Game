import { describe, expect, test } from 'vitest';
import type { ColliderDesc } from '../contracts';
import { createRandom } from '../core/random';
import { mingle } from './crowd';
import { Folk, PIP_SPACE, type FolkConfig, type PipState, type Surroundings, type Task } from './folk';
import { createObstacles, wrapAngle } from './steering';

const DT = 1 / 60;

function person(id: string, x: number, z: number, routine: readonly Task[], extra: Partial<FolkConfig> = {}): Folk {
  return new Folk({ id, height: 1.4, speed: 1, home: { x, z }, heading: 0, routine, ...extra }, createRandom(7)(id));
}

const still: Task[] = [{ do: 'stand', time: [100, 100], heading: 0 }];

function around(folk: Folk[], pip: PipState | null = null, colliders: ColliderDesc[] = []): Surroundings {
  return { pip, folk, obstacles: createObstacles(colliders) };
}

/** Runs the crowd for some seconds, calling `each` after every frame. */
function run(scene: Surroundings, seconds: number, each: () => void = () => {}) {
  for (let t = 0; t < seconds; t += DT) {
    for (const folk of scene.folk) folk.update(DT, scene);
    each();
  }
}

describe('walking a path', () => {
  const route: Task[] = [{ go: [{ x: 0, z: 4 }, { x: 3, z: 4 }] }, { do: 'stand', time: [100, 100] }];

  test('passes the points, stops at the end and reports the speed it really moved', () => {
    const walker = person('a', 0, 0, route);
    const scene = around([walker]);
    let fastest = 0;
    let steepest = 0;
    let before = 0;
    let x = 0;
    let z = 0;
    run(scene, 12, () => {
      const moved = Math.hypot(walker.position.x - x, walker.position.z - z) / DT;
      expect(walker.motion.speed).toBeCloseTo(moved, 6);
      fastest = Math.max(fastest, walker.motion.speed);
      steepest = Math.max(steepest, Math.abs(walker.motion.speed - before) / DT);
      expect(Math.abs(walker.motion.turn)).toBeLessThan(3.7);
      before = walker.motion.speed;
      x = walker.position.x;
      z = walker.position.z;
    });
    expect(Math.hypot(walker.position.x - 3, walker.position.z - 4)).toBeLessThan(0.15);
    expect(walker.activity).toBe('stand');
    expect(walker.motion.speed).toBeLessThan(0.01);
    expect(fastest).toBeGreaterThan(0.85);
    expect(fastest).toBeLessThan(1.15);
    // Speeds up and slows down, rather than jumping between standing and walking.
    expect(steepest).toBeLessThan(2.6);
  });

  test('moves the way it faces, turning first when the goal is behind', () => {
    const walker = person('a', 0, 0, [{ go: [{ x: 0, z: -3 }] }, ...still]);
    const scene = around([walker]);
    let x = 0;
    let z = 0;
    run(scene, 8, () => {
      const dx = walker.position.x - x;
      const dz = walker.position.z - z;
      if (Math.hypot(dx, dz) > 0.002) expect(Math.abs(wrapAngle(Math.atan2(dx, dz) - walker.heading))).toBeLessThan(0.01);
      x = walker.position.x;
      z = walker.position.z;
    });
    expect(walker.position.z).toBeCloseTo(-3, 0);
  });

  test('does not walk through a collider', () => {
    const walker = person('a', 0, 0, [{ go: [{ x: 0, z: 6 }] }, ...still]);
    const post: ColliderDesc = { shape: 'cylinder', position: [0.05, 1, 3], radius: 0.4, halfHeight: 1 };
    const scene = around([walker], null, [post]);
    run(scene, 14, () => expect(Math.hypot(walker.position.x - 0.05, walker.position.z - 3)).toBeGreaterThan(0.69));
    expect(walker.position.z).toBeGreaterThan(5.5);
  });

  test('two walkers meeting head on pass each other', () => {
    const a = person('a', 0, 0, [{ go: [{ x: 0, z: 6 }] }, ...still]);
    const b = person('b', 0, 6, [{ go: [{ x: 0, z: 0 }] }, ...still], { heading: Math.PI });
    const scene = around([a, b]);
    run(scene, 12, () => expect(Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z)).toBeGreaterThan(0.6));
    expect(a.position.z).toBeGreaterThan(5.5);
    expect(b.position.z).toBeLessThan(0.5);
  });
});

describe('the routine', () => {
  test('loops, playing the gestures of each pause', () => {
    const folk = person('a', 0, 0, [{ do: 'work', time: [2, 2], gestures: ['work'] }, { do: 'stand', time: [2, 2], mood: 'sad' }]);
    const scene = around([folk]);
    const seen: string[] = [];
    const gestures = new Set<string>();
    run(scene, 9, () => {
      const gesture = folk.takeGesture();
      if (gesture) gestures.add(gesture);
      const state = `${folk.activity}:${folk.mood}`;
      if (seen[seen.length - 1] !== state) seen.push(state);
    });
    expect(seen.slice(0, 4)).toEqual(['work:neutral', 'stand:sad', 'work:neutral', 'stand:sad']);
    expect(gestures).toEqual(new Set(['work']));
  });
});

describe('Pip', () => {
  test('is noticed, greeted and faced, then the day goes on', () => {
    const folk = person('a', 0, 0, still);
    const pip = { x: 2.6, z: 0, speed: 0 };
    const scene = around([folk], pip);
    const activities = new Set<string>();
    const gestures: string[] = [];
    run(scene, 1.2, () => {
      activities.add(folk.activity);
      const gesture = folk.takeGesture();
      if (gesture) gestures.push(gesture);
    });
    expect(activities).toContain('notice');
    expect(gestures.length).toBe(1);
    expect(['wave', 'nod']).toContain(gestures[0]);
    expect(folk.heading).toBeCloseTo(Math.PI / 2, 1);
    expect(folk.looking).toBe(true);
    expect(folk.look.x).toBeCloseTo(2.6);
    run(scene, 3);
    expect(folk.activity).toBe('stand');
    expect(folk.heading).toBeCloseTo(0, 1);
  });

  test('a walker waits for Pip standing near, but not for ever', () => {
    const walker = person('a', 0, 0, [{ go: [{ x: 0, z: 20 }] }, ...still]);
    const pip = { x: 1.5, z: 1, speed: 0 };
    const scene = around([walker], pip);
    run(scene, 4);
    expect(walker.activity).toBe('notice');
    expect(walker.position.z).toBeLessThan(1);
    run(scene, 8);
    expect(walker.position.z).toBeGreaterThan(3);
  });

  test('a standing person steps aside for Pip and comes back afterwards', () => {
    const folk = person('a', 0, 0, still);
    const pip = { x: 0.3, z: 0, speed: 2 };
    const scene = around([folk], pip);
    run(scene, 2);
    expect(Math.hypot(folk.position.x - pip.x, folk.position.z - pip.z)).toBeGreaterThan(0.78);
    pip.x = 30;
    run(scene, 6);
    expect(Math.hypot(folk.position.x, folk.position.z)).toBeLessThan(0.4);
  });

  test('walkers keep clear of Pip even when greetings are off and the route aims straight through', () => {
    const walker = person('a', 0, 0, [{ go: [{ x: 0, z: 8 }], hold: 'parcel' }, ...still]);
    const pip = { x: 0, z: 3, speed: 0, greetings: false };
    const scene = around([walker], pip);
    run(scene, 14, () => {
      expect(Math.hypot(walker.position.x - pip.x, walker.position.z - pip.z)).toBeGreaterThanOrEqual(PIP_SPACE - 1e-8);
    });
    expect(walker.position.z).toBeGreaterThan(7.7);
  });

  test('makes room if Pip is placed at the same spot and the straight retreat is blocked', () => {
    const folk = person('a', 0, 0, still);
    const pip = { x: 0, z: 0, speed: 5.4 };
    const post: ColliderDesc = { shape: 'cylinder', position: [0, 1, -1.1], radius: 0.4, halfHeight: 1 };
    const scene = around([folk], pip, [post]);
    folk.update(0.1, scene);
    expect(Math.hypot(folk.position.x, folk.position.z)).toBeGreaterThanOrEqual(PIP_SPACE);
    expect(scene.obstacles.clearance(folk.position.x, folk.position.z)).toBeGreaterThan(0.3);
  });

  test('talking holds the speaker, facing Pip at a comfortable distance', () => {
    const walker = person('a', 0, 0, [{ go: [{ x: 0, z: 20 }] }, ...still]);
    const pip = { x: 0, z: -0.9, speed: 0 };
    const scene = around([walker], pip);
    walker.beginTalk();
    run(scene, 4);
    expect(walker.talking).toBe(true);
    expect(walker.activity).toBe('talk');
    expect(Math.abs(wrapAngle(walker.heading - Math.PI))).toBeLessThan(0.05);
    expect(walker.position.z - pip.z).toBeGreaterThan(1.15);
    walker.endTalk();
    expect(walker.takeGesture()).toBe('wave');
    run(scene, 8);
    expect(walker.position.z).toBeGreaterThan(3);
  });
});

describe('a snowball', () => {
  /** Runs for a while, noting each gesture as it starts and each face the snowball puts on. */
  function watch(scene: Surroundings, folk: Folk, seconds: number) {
    const gestures: string[] = [];
    const faces: string[] = [];
    run(scene, seconds, () => {
      const gesture = folk.takeGesture();
      if (gesture) gestures.push(gesture);
      const face = folk.snowballMood ?? 'none';
      if (faces[faces.length - 1] !== face) faces.push(face);
    });
    return { gestures, faces };
  }

  const sweeping: Task[] = [{ do: 'work', time: [100, 100], heading: 0, gestures: ['work'], mood: 'sad' }];

  test('surprises, is brushed off and laughed at, and the day goes on', () => {
    const folk = person('a', 0, 0, sweeping);
    const scene = around([folk], { x: 8, z: 0, speed: 0 });
    run(scene, 4);
    folk.takeGesture();
    folk.hit();
    const { gestures, faces } = watch(scene, folk, 3);
    expect(faces).toEqual(['surprised', 'happy']);
    expect(gestures.slice(0, 2)).toEqual(['nod', 'work']);
    expect(['cheer', 'wave']).toContain(gestures[2]);
    expect(folk.activity).toBe('react');
    // Turned to whoever threw it.
    expect(folk.heading).toBeCloseTo(Math.PI / 2, 1);
    run(scene, 3);
    expect(folk.activity).toBe('work');
    expect(folk.mood).toBe('sad');
    expect(folk.snowballMood).toBeNull();
    expect(folk.heading).toBeCloseTo(0, 1);
  });

  test('a walker stops for it and then walks on to the same place', () => {
    const walker = person('a', 0, 0, [{ go: [{ x: 0, z: 8 }] }, ...still]);
    const scene = around([walker]);
    run(scene, 3);
    walker.hit();
    run(scene, 1);
    const stopped = walker.position.z;
    run(scene, 1.5);
    expect(walker.position.z).toBeCloseTo(stopped, 6);
    run(scene, 14);
    expect(walker.position.z).toBeCloseTo(8, 0);
    expect(walker.activity).toBe('stand');
  });

  test('children throw their arms up, without brushing anything off', () => {
    const child = person('a', 0, 0, still, { child: true });
    const scene = around([child]);
    run(scene, 1);
    child.takeGesture();
    child.hit();
    const { gestures, faces } = watch(scene, child, 3);
    expect(gestures).toEqual(['nod', 'cheer']);
    expect(faces).toEqual(['surprised', 'happy', 'none']);
  });

  test('a hail of them never pins anyone down', () => {
    const walker = person('a', 0, 0, [{ go: [{ x: 0, z: 12 }] }, ...still]);
    const scene = around([walker]);
    let halted = 0;
    let longest = 0;
    let blinked = false;
    let frame = 0;
    run(scene, 40, () => {
      // Five a second.
      if (frame++ % 12 === 0) walker.hit();
      halted = walker.activity === 'react' ? halted + DT : 0;
      longest = Math.max(longest, halted);
      if (walker.activity === 'walk' && walker.snowballMood === 'surprised') blinked = true;
    });
    expect(longest).toBeLessThan(3.5);
    expect(blinked).toBe(true);
    expect(walker.position.z).toBeCloseTo(12, 0);
  });

  test('ends a chat for both, who can chat again later', () => {
    const a = person('a', 0, 0, still);
    const b = person('b', 1.6, 0, still);
    a.startChat(b, 20, true);
    b.startChat(a, 20, false);
    const scene = around([a, b]);
    run(scene, 1);
    a.hit();
    run(scene, 0.1);
    expect(a.activity).toBe('react');
    expect(b.activity).toBe('stand');
    expect(a.canChat).toBe(false);
    run(scene, 80);
    expect(a.canChat).toBe(true);
    expect(b.canChat).toBe(true);
  });

  test('does not break off a conversation with Pip', () => {
    const folk = person('a', 0, 0, still);
    const pip = { x: 0, z: -1.2, speed: 0 };
    const scene = around([folk], pip);
    folk.beginTalk();
    run(scene, 1);
    folk.takeGesture();
    for (let i = 0; i < 6; i++) folk.hit();
    const { gestures } = watch(scene, folk, 3);
    expect(folk.talking).toBe(true);
    expect(folk.activity).toBe('talk');
    // No goodbye wave in the middle of a sentence.
    expect(gestures).toEqual(['nod', 'work']);
    folk.endTalk();
    run(scene, 0.1);
    expect(folk.activity).toBe('stand');
  });

  test('is forgotten the moment Pip starts to talk', () => {
    const folk = person('a', 0, 0, still);
    const scene = around([folk], { x: 0, z: -1.2, speed: 0 });
    folk.hit();
    folk.beginTalk();
    expect(folk.snowballMood).toBeNull();
    folk.takeGesture();
    const { gestures } = watch(scene, folk, 3);
    expect(gestures).toEqual([]);
    expect(folk.activity).toBe('talk');
  });
});

describe('neighbours', () => {
  test('stop for a chat, take turns and part again', () => {
    const a = person('a', 0, 0, still);
    const b = person('b', 1.6, 0, still);
    const scene = around([a, b]);
    const random = createRandom(1)('chat');
    const spoken = { a: new Set<string>(), b: new Set<string>() };
    let chatted = false;
    run(scene, 40, () => {
      mingle(scene.folk, null, random);
      if (a.activity !== 'chat') return;
      chatted = true;
      expect(b.activity).toBe('chat');
      for (const [name, folk] of [['a', a], ['b', b]] as const) {
        const gesture = folk.takeGesture();
        if (gesture) spoken[name].add(gesture);
      }
    });
    expect(chatted).toBe(true);
    expect(spoken.a).toContain('talk');
    expect(spoken.b).toContain('nod');
    expect(a.activity).toBe('stand');
    expect(b.activity).toBe('stand');
  });

  test('starting to talk to Pip ends a chat for both', () => {
    const a = person('a', 0, 0, still);
    const b = person('b', 1.6, 0, still);
    a.startChat(b, 5, true);
    b.startChat(a, 5, false);
    a.beginTalk();
    run(around([a, b]), 0.1);
    expect(a.activity).toBe('talk');
    expect(b.activity).toBe('stand');
  });
});
