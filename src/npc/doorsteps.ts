/**
 * The three doors of the parcel quest. When Pip has delivered a parcel its door opens, somebody steps out, picks the
 * parcel up and is delighted, and stays on the step until Pip has wandered off. They are only about for that, so they
 * cost nothing otherwise.
 */
import { type BufferGeometry, type Object3D, type Scene, Vector3 } from 'three';
import { createSnowfolk } from '../character';
import type { MaterialLibrary, Motion, SnowfolkLook, WorldBuild } from '../contracts';
import { gameStore } from '../state';
import { doorX, homePoint, LANE_HOMES, type LaneHome } from '../world/lanePlan';
import { simplify } from './detail';
import { findArms } from './pose';
import type { createBubbles } from './props/bubbles';
import type { LaneProps } from './props/lane';
import { shapesIn } from './props/warm';

interface Household {
  parcel: 'sled' | 'musicbox' | 'cat';
  home: string;
  thanks: string;
  paper: string;
  ribbon: string;
  look: SnowfolkLook;
}

const HOUSEHOLDS: readonly Household[] = [
  {
    parcel: 'sled', home: 'holly', thanks: 'My parcel! Oh, thank you!', paper: '#2f5f9e', ribbon: '#f0b63c',
    look: { height: 1.42, roundness: 0.85, hat: 'bonnet', hatColor: '#6A2F3A', wrap: 'shawl', wrapColor: '#EFE3C8', wrapAccent: '#1F5B43', mittenColor: '#1F5B43' },
  },
  {
    parcel: 'musicbox', home: 'bell', thanks: 'It hums! Bless you!', paper: '#f0e6d0', ribbon: '#b3262e',
    look: { height: 1.55, roundness: 0.55, hat: 'earmuffs', hatColor: '#1F5B43', wrap: 'apron', wrapColor: '#486388', wrapAccent: '#EFE3C8', mittenColor: '#E2B04A' },
  },
  {
    parcel: 'cat', home: 'candle', thanks: 'Mine! Every bow of it!', paper: '#2f7a4a', ribbon: '#f0b63c',
    look: { height: 1.02, roundness: 0.75, hat: 'pompom', hatColor: '#C8303A', wrap: 'scarf', wrapColor: '#E2B04A', wrapAccent: '#C8303A', mittenColor: '#C8303A' },
  },
];

export const THANKS = HOUSEHOLDS.map((each) => each.thanks);

/** How high the threshold lies above the garden, as the houses are built. */
const THRESHOLD = 0.32;
/** The open door and its room stand just proud of the shut one. */
const PROUD = 0.11;
/** Pip this far from the door has left, and it closes behind whoever opened it. */
const LEFT = 9;
/** Seconds into the visit: the door is open, they are out, they have the parcel, they wave. */
const OPEN = 0.6, OUT = 1.6, TAKEN = 2.7, WAVES = 5;

export interface Doorsteps {
  /** Everything that may ever be drawn here, for loading ahead. */
  readonly shapes: ReadonlySet<BufferGeometry>;
  /** Those about just now, for hiding indoors. */
  readonly roots: ReadonlySet<Object3D>;
  update(dt: number, time: number, pip: { x: number; z: number }): void;
  dispose(): void;
}

export function createDoorsteps(
  materials: MaterialLibrary,
  scene: Scene,
  ground: WorldBuild['groundHeight'],
  props: LaneProps,
  bubbles: ReturnType<typeof createBubbles>,
): Doorsteps {
  const shapes = new Set<BufferGeometry>();
  const roots = new Set<Object3D>();
  const gaze = new Vector3();

  const visits = HOUSEHOLDS.map((household) => {
    const lot: LaneHome = LANE_HOMES.find((home) => home.id === household.home)!;
    const across = doorX(lot);
    const [x, z] = homePoint(lot, across, PROUD);
    const frame = props.doorway(lot.spec.door);
    frame.root.name = 'lane-doorstep';
    frame.root.position.set(x, lot.y + THRESHOLD, z);
    frame.root.rotation.y = lot.ry;

    const body = createSnowfolk(materials, household.look, 'npc');
    const motion: Motion = { speed: 0, turn: 0, grounded: true, verticalSpeed: 0, skating: false };
    body.setMotion(motion);
    body.setMood('happy');
    const detail = simplify(body.root);
    detail.setDistance(0);
    const arms = findArms(body.root);
    const held = props.parcel(household.paper, household.ribbon);
    held.position.set(0, 0.2, 0.46);
    held.visible = false;
    arms?.chest.add(held);

    shapesIn(body.root, shapes);
    for (const shape of detail.shapes) shapes.add(shape);
    shapesIn(frame.root, shapes);

    return {
      household, lot, across, frame, body, motion, detail, arms, held,
      /** The parcel as the world leaves it on the step. */
      left: [] as Object3D[],
      /** Seconds since the door began to open, or below zero while it is shut. */
      since: -1,
      done: false,
    };
  });
  type Visit = (typeof visits)[number];

  const taken = (visit: Visit) => {
    const quest = gameStore.getState().save.quests.parcels;
    return quest?.status === 'done' || quest?.flags[`deliver.${visit.household.parcel}.1`] === true;
  };

  /** Takes the parcel on the step out of the picture. The world shows it whenever the quest changes. */
  const lift = (visit: Visit) => {
    if (!visit.left.length) {
      const name = `parcel-${visit.household.parcel}-1`;
      scene.traverse((each) => {
        if (each.name === name) visit.left.push(each);
      });
    }
    for (let i = 0; i < visit.left.length; i++) visit.left[i]!.visible = false;
  };

  const shut = (visit: Visit) => {
    visit.since = -1;
    visit.held.visible = false;
    scene.remove(visit.body.root, visit.frame.root);
    roots.delete(visit.body.root);
    roots.delete(visit.frame.root);
  };

  /** Where they stand, `out` from the wall and `aside` from the middle of the door. */
  const place = (visit: Visit, aside: number, out: number) => {
    const [x, z] = homePoint(visit.lot, visit.across + aside, out);
    // Two steps lead down from the threshold.
    const step = out < 0.34 ? THRESHOLD : out < 0.68 ? THRESHOLD / 2 : 0;
    visit.body.root.position.set(x, Math.max(visit.lot.y + step, ground(x, z)), z);
  };

  const open = (visit: Visit) => {
    visit.since = 0;
    visit.frame.swing(0);
    place(visit, 0, 0.5);
    visit.body.root.rotation.y = visit.lot.ry;
    scene.add(visit.body.root, visit.frame.root);
    roots.add(visit.body.root).add(visit.frame.root);
  };

  const live = (visit: Visit, dt: number, time: number, pip: { x: number; z: number }) => {
    const before = visit.since;
    const now = (visit.since += dt);
    const { body, lot, motion } = visit;
    const at = (mark: number) => before < mark && now >= mark;
    visit.frame.swing(Math.min(1, now / OPEN));
    // Out of the door and over towards the parcel.
    const k = Math.min(1, Math.max(0, (now - OPEN) / (OUT - OPEN)));
    motion.speed = k > 0 && k < 1 ? 0.6 : 0;
    if (now < TAKEN) place(visit, 0.42 * k, 0.5 + 0.3 * k);
    const [px, pz] = homePoint(lot, visit.across + 0.95, 0.72);
    const { position } = body.root;
    const toParcel = Math.atan2(px - position.x, pz - position.z);
    const toPip = Math.atan2(pip.x - position.x, pip.z - position.z);
    const facing = now < OUT ? lot.ry : now < TAKEN ? toParcel : toPip;
    const turn = Math.atan2(Math.sin(facing - body.root.rotation.y), Math.cos(facing - body.root.rotation.y));
    body.root.rotation.y += turn * Math.min(1, dt * 7);
    if (at(OUT)) body.play('pickup');
    if (at(TAKEN)) {
      visit.held.visible = true;
      bubbles.say(visit.household.thanks, body.root, visit.household.look.height, 0);
    }
    if (at(TAKEN + 0.3)) body.play('cheer');
    if (now >= WAVES && Math.floor((now - WAVES) / 4) !== Math.floor((before - WAVES) / 4)) body.play('wave');
    if (now >= TAKEN) body.lookAt(gaze.set(pip.x, ground(pip.x, pip.z) + 0.95, pip.z));
    else body.lookAt(now > OUT - 0.2 ? gaze.set(px, lot.y + 0.3, pz) : null);
    body.update(dt, time);
    visit.arms?.apply(now >= TAKEN ? 'carry' : null, time, dt, false);
    if (visit.held.visible) lift(visit);
  };

  // Who has their parcel already when the game is taken up has long since taken it in.
  let started = false;
  return {
    shapes,
    roots,
    update(dt, time, pip) {
      const { phase } = gameStore.getState();
      // Behind the menu and on loading, nothing has just happened.
      if (phase !== 'playing' && phase !== 'cinematic') {
        if (phase === 'menu') started = false;
        return;
      }
      for (let i = 0; i < visits.length; i++) {
        const visit = visits[i]!;
        const has = taken(visit);
        if (!has) {
          if (visit.since >= 0) shut(visit);
          visit.done = false;
          continue;
        }
        if (!started) visit.done = true;
        if (!visit.done) {
          visit.done = true;
          open(visit);
        }
        if (visit.since < 0) {
          lift(visit);
          continue;
        }
        const { x, z } = visit.frame.root.position;
        if (visit.since > TAKEN && Math.hypot(pip.x - x, pip.z - z) > LEFT) {
          shut(visit);
          lift(visit);
        } else live(visit, dt, time, pip);
      }
      started = true;
    },
    dispose() {
      for (const visit of visits) {
        shut(visit);
        visit.held.removeFromParent();
        visit.detail.dispose();
        visit.body.dispose();
      }
    },
  };
}
