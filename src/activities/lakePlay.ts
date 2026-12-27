import { ExtrudeGeometry, Mesh, MeshStandardMaterial, Shape } from 'three';
import type { GameContext, QuestProgress, SaveData, Vec3, WorldBuild } from '../contracts';
import { dialogue } from '../npc/dialogue';
import type { SnowmanController } from '../player/controller';
import { gameStore } from '../state';
import { lakeTrailPattern } from './ice-rules';
import { createIceTrail } from './iceTrail';
import { ActivityProps } from './props';

const FLAG = 'lk3.trace.';
const FRAGMENT = 'ice.fragment';
const LIFT = { id: FRAGMENT, text: 'Lift the fragment' };
const COLLECT = { id: FRAGMENT };

function savedCount(quest: QuestProgress): number {
  for (const key in quest.flags) {
    if (key.startsWith(FLAG) && quest.flags[key]) {
      const count = Number(key.slice(FLAG.length));
      if (Number.isSafeInteger(count) && count >= 0) return count;
    }
  }
  return 0;
}

function makeFragment(props: ActivityProps, at: Vec3) {
  const shape = new Shape();
  shape.moveTo(-0.15, -0.15);
  shape.lineTo(-0.10, 0.06);
  shape.lineTo(0.04, 0.24);
  shape.lineTo(0.10, 0.05);
  shape.lineTo(0.22, -0.015);
  shape.lineTo(0.02, -0.062);
  shape.closePath();
  const geometry = props.geometry(new ExtrudeGeometry(shape, {
    depth: 0.06, bevelThickness: 0.03, bevelSize: 0.032, bevelSegments: 2, steps: 1,
  }));
  geometry.translate(0, 0, -0.03);
  const material = props.material(new MeshStandardMaterial({
    color: '#ffc577', emissive: '#ff9c4c', emissiveIntensity: 1.4, metalness: 0.36, roughness: 0.29,
  }));
  const piece = new Mesh(geometry, material);
  piece.position.fromArray(at);
  piece.name = 'Mirror Lake star fragment';
  props.root.add(piece);
  return piece;
}

export function createLakePlay(context: GameContext, world: WorldBuild, player: SnowmanController, enabled: () => boolean) {
  const start = world.spots.get('activity.iceTrail');
  if (!start) return null;
  const { events } = context;
  const pattern = lakeTrailPattern(start.position, start.facing);
  const end = pattern[pattern.length - 1], previous = pattern[pattern.length - 2];
  const dx = end[0] - previous[0], dz = end[2] - previous[2];
  const side = 1.05 / Math.hypot(dx, dz);
  const fragmentSpot = world.spots.get(FRAGMENT);
  const at: Vec3 = fragmentSpot?.position ?? [end[0] + dz * side, end[1], end[2] - dx * side];
  const canPlay = () => enabled() && gameStore.getState().phase === 'playing'
    && !player.isHeld && dialogue.store.getState().talk === null;
  const reducedMotion = () => gameStore.getState().settings.reducedMotion;
  const trail = createIceTrail({ ...context, canPlay, reducedMotion }, {
    player, pattern, tolerance: 1.05, teleportCount: () => player.teleportCount,
  });
  const props = new ActivityProps(context.scene);
  const piece = makeFragment(props, at);
  let rise = 0;
  let stage = -1;
  let checkpoint = savedCount(gameStore.getState().save.quests.ice);
  let restore = true;

  const off = gameStore.subscribe((state, before) => {
    const ice = state.save.quests.ice;
    if (ice.flags !== before.save.quests.ice.flags) {
      const next = savedCount(ice);
      restore ||= next !== checkpoint && next !== trail.done;
      checkpoint = next;
    }
    if (state.phase === 'menu' && before.phase !== 'menu') {
      trail.stop();
      props.root.visible = false;
      stage = -1;
      restore = true;
    }
  });

  return {
    saveCheckpoint(save: SaveData): SaveData {
      const ice = save.quests.ice;
      if (ice.status !== 'active' || ice.step !== 1 || !trail.running || restore || checkpoint === trail.done) return save;
      const flags = { ...ice.flags };
      for (const key in flags) if (key.startsWith(FLAG)) delete flags[key];
      flags[FLAG + trail.done] = true;
      return { ...save, quests: { ...save.quests, ice: { ...ice, flags } } };
    },
    update(dt: number, time: number) {
      const { phase, save } = gameStore.getState();
      if (phase !== 'playing') return;
      const ice = save.quests.ice;
      const next = ice.status === 'active' ? ice.step : -1;
      if (next !== stage || restore) {
        if (next === 1 && !canPlay()) return;
        if (next === 1) trail.startAt(checkpoint);
        else trail.stop();
        if (next === 2) rise = stage === 1 && !restore ? 0 : 1;
        props.root.visible = next === 2;
        restore = false;
        stage = next;
      }
      trail.update(dt, time);
      if (!props.root.visible || dt <= 0) return;
      const still = reducedMotion();
      rise = still ? 1 : Math.min(1, rise + dt * 1.55);
      const lifted = 1 - (1 - rise) ** 3;
      piece.position.x = end[0] + (at[0] - end[0]) * lifted;
      piece.position.z = end[2] + (at[2] - end[2]) * lifted;
      piece.position.y = at[1] - 0.16 + 1.08 * lifted + (still ? 0 : Math.sin(time * 2.1) * 0.055);
      piece.rotation.y = still ? 0.65 : time * 0.82;
    },
    interact(pressed: boolean): boolean {
      if (fragmentSpot) return false;
      const { prompt, save } = gameStore.getState();
      const { x, y, z } = player.position;
      const ice = save.quests.ice;
      const reach = canPlay() && ice.status === 'active' && ice.step === 2 && rise >= 0.65
        && player.motion.skating && Math.hypot(x - at[0], z - at[2]) < 1.8 && Math.abs(y - at[1]) < 0.35;
      if (reach && (!prompt || prompt.id === FRAGMENT)) {
        if (!prompt) events.emit('prompt', LIFT);
        if (pressed) events.emit('interact', COLLECT);
        return pressed;
      }
      if (prompt?.id === FRAGMENT) events.emit('prompt', null);
      return false;
    },
    dispose() {
      off();
      trail.dispose();
      props.dispose();
    },
  };
}
