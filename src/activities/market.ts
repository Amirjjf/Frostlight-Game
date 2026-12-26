import { Vector3 } from 'three';
import type { GameContext, GameEvents, Interactable, QuestId, SaveData, WorldBuild } from '../contracts';
import { dialogue } from '../npc/dialogue';
import { CarouselPassenger } from '../player/carousel';
import type { SnowmanController } from '../player/controller';
import { gameStore } from '../state';
import type { ActivityContext, ActivityInteractions } from './activity';
import { createLightPuzzle, generateLightPuzzle } from './lightPuzzle';
import { marketGuide } from './market-guides';
import { marketRounds } from './market-layout';
import { marketWalls } from './market-walls';
import { createSnowballRange, type SnowballRange } from './snowballRange';
import type { SnowballThrowing } from './snowballs';

const RIDE = 'market-carousel';
const LIGHT = 'activity.lightPuzzle';
const RANGE = 'activity.snowballRange';
const PREFIX = 'mm3.v1.';
const CHAMPION_SCORE = 100;
const PRIZE = 'market-champion-mittens';
const RANGE_PITCH = 0.13;

function stored(save: SaveData, id: QuestId): string | undefined {
  const { flags } = save.quests[id];
  const flag = Object.keys(flags).find((key) => flags[key] && key.startsWith(PREFIX));
  return flag?.slice(PREFIX.length);
}

/** Save the last useful activity state inside the quest's existing extensible flags. */
function saveCheckpoint(save: SaveData, id: QuestId, checkpoint?: string): SaveData {
  if (stored(save, id) === checkpoint) return save;
  const quest = save.quests[id];
  const flags = { ...quest.flags };
  for (const key of Object.keys(flags)) if (key.startsWith(PREFIX)) delete flags[key];
  if (checkpoint) flags[PREFIX + checkpoint] = true;
  return { ...save, quests: { ...save.quests, [id]: { ...quest, flags } } };
}

export function createMarketPlay(
  context: GameContext, world: WorldBuild, player: SnowmanController, aim: (heading: number, pitch?: number) => void,
  awardMittens: (look: SaveData['look']) => void,
) {
  const ride = world.rides?.get(RIDE);
  const lightSpot = world.spots.get(LIGHT);
  const rangeSpot = world.spots.get(RANGE);
  if (!ride || !lightSpot || !rangeSpot) return null;
  const { events, physics } = context;
  const passenger = new CarouselPassenger(ride);
  const entry = new Vector3(...ride.entry);
  const line = new Vector3(...rangeSpot.position);
  const items: Interactable[] = [];
  const interactions: ActivityInteractions = {
    add(item) {
      items.push(item);
      return () => {
        const index = items.indexOf(item);
        if (index >= 0) items.splice(index, 1);
      };
    },
  };
  const canPlay = () => gameStore.getState().phase === 'playing'
    && !player.isHeld && !player.riding && dialogue.store.getState().talk === null;
  const reducedMotion = () => gameStore.getState().settings.reducedMotion;
  const atRange = () => player.position.x >= line.x - 3.2 && player.position.x < line.x + 0.6
    && Math.abs(player.position.z - line.z) < 3.5 && Math.abs(player.position.y - line.y) < 1;
  const activity: ActivityContext = { ...context, canPlay, reducedMotion };
  const layout = generateLightPuzzle(context.random('market:lantern-grid'), lightSpot.position, lightSpot.facing);
  const puzzle = createLightPuzzle(activity, layout, interactions, 'market.light', true);
  const clearProps = physics.addColliders(layout.nodes.map(({ position: [x, y, z], kind }) => kind === 'generator'
    ? { shape: 'box', position: [x, y + 0.35, z - 0.24], halfSize: [0.53, 0.35, 0.45] }
    : { shape: 'box', position: [x, y + 0.37, z], halfSize: [0.36, 0.37, 0.34] }));
  const rounds = marketRounds(world, rangeSpot.position);
  let range: SnowballRange | undefined;
  let pendingRestore = true;
  let rideSave: (() => void) | undefined;
  let nativePrompt: GameEvents['prompt'] = null;
  let sending = false;
  let promptChanged = false;
  let justClosedTalk = false;
  let current: Interactable | undefined;
  const guides = (['bram', 'juniper'] as const).flatMap((id) => {
    const spot = world.spots.get(`npc.${id}`);
    return spot ? [marketGuide(context, interactions, player, spot, id, id === 'bram' ? 'Tinker Bram' : 'Juniper')] : [];
  });
  const quest = (id: QuestId) => gameStore.getState().save.quests[id];
  const waiting = (id: QuestId) => quest(id).status === 'active' && quest(id).step === 1;
  const reach = 1.65;
  const exit: Interactable = { id: `${RIDE}.leave`, position: player.position, radius: 0,
    prompt: 'Hop off the carousel', enabled: () => true };
  const boarding: Interactable = { id: RIDE, position: entry, radius: reach, prompt: 'Ride the carousel', enabled: () => true };
  interactions.add(boarding);
  interactions.add({ id: RANGE, position: line, radius: 1.75, prompt: 'Start the snowball range',
    enabled: () => !!range && !range.running && atRange()
      && (waiting('snowballs') || quest('snowballs').status === 'done') });
  interactions.add({ id: LIGHT, position: new Vector3(...lightSpot.position).add(new Vector3(0, 0, -2.35)), radius: reach,
    prompt: 'Start the lantern circuit', enabled: () => waiting('market') && !puzzle.running });

  const landingFree = () => passenger.findLanding((x, y, z) => player.standClear(x, y, z), world.groundHeight);
  const off = [
    clearProps,
    marketWalls(context, world),
    gameStore.getState().addSaveSource(() => {
      const { save } = gameStore.getState();
      const lit = saveCheckpoint(save, 'market', puzzle.running ? puzzle.checkpoint() : undefined);
      const next = saveCheckpoint(lit, 'snowballs', range?.running ? range.checkpoint() : undefined);
      return next === save ? {} : { quests: next.quests };
    }),
    events.on('prompt', (prompt) => {
      if (sending) return;
      nativePrompt = prompt;
      promptChanged = true;
    }),
    events.on('dialogue:close', () => { justClosedTalk = true; }),
    events.on('interact', ({ id }) => {
      if (id === exit.id && player.riding) {
        if (landingFree()) {
          player.dismount(!reducedMotion());
          rideSave?.();
          rideSave = undefined;
        }
      } else if (id === RIDE && canPlay() && landingFree()) {
        passenger.begin(reducedMotion());
        player.mount(passenger);
        aim(0);
        // The city's position source runs first. This source is scoped to the ride session.
        rideSave = gameStore.getState().addSaveSource(() => player.riding ? { position: [...passenger.landing] } : {});
      } else if (id === LIGHT && canPlay()) puzzle.start();
      else if (id === RANGE && canPlay() && atRange()) {
        aim(rangeSpot.facing, RANGE_PITCH);
        range?.start();
      }
    }),
    events.on('activity:complete', ({ activity, score }) => {
      if (activity !== 'snowballRange' || score < CHAMPION_SCORE) return;
      const state = gameStore.getState();
      if (state.save.unlocked.includes(PRIZE)) return;
      state.updateSave((save) => ({
        ...save, unlocked: [...save.unlocked, PRIZE], look: { ...save.look, mittenColor: '#547995' },
      }));
      awardMittens(gameStore.getState().save.look);
    }),
    gameStore.subscribe((state, before) => {
      if (state.phase === 'menu' && before.phase !== 'menu') {
        puzzle.stop();
        range?.stop();
        pendingRestore = true;
      }
    }),
  ];

  function offer(): Interactable | undefined {
    if (gameStore.getState().phase !== 'playing') return;
    if (player.riding) return exit;
    if (!canPlay() || !player.motion.grounded) return;
    // Whoever strolls past the entry must not keep Pip from boarding.
    if (nativePrompt) return player.position.distanceTo(entry) < reach ? boarding : undefined;
    let best: Interactable | undefined;
    let cost = Infinity;
    const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const dx = item.position.x - player.position.x, dz = item.position.z - player.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > item.radius || !item.enabled()) continue;
      const ahead = distance > 0.01 ? (dx * fx + dz * fz) / distance : 1;
      const weight = distance + (1 - ahead) * 0.6;
      if (weight >= cost) continue;
      best = item;
      cost = weight;
    }
    return best;
  }

  return {
    interact(pressed: boolean): boolean {
      const next = offer();
      if (next !== current || (next && promptChanged)) {
        current = next;
        sending = true;
        events.emit('prompt', next ? { id: next.id, text: next.prompt } : nativePrompt);
        sending = false;
      }
      promptChanged = false;
      const closing = justClosedTalk;
      justClosedTalk = false;
      if (closing && pressed) return true;
      if (!pressed || !next) return false;
      events.emit('interact', { id: next.id });
      return true;
    },
    setThrower(thrower: SnowballThrowing | null) {
      range?.dispose();
      range = thrower ? createSnowballRange(activity, {
        rounds, thrower, facing: rangeSpot.facing + Math.PI, idPrefix: 'market.range', inPosition: atRange,
      }) : undefined;
    },
    update(dt: number, time: number) {
      if (rideSave && !player.riding) {
        rideSave();
        rideSave = undefined;
      }
      if (pendingRestore && canPlay() && range) {
        pendingRestore = false;
        const { save } = gameStore.getState();
        const turns = waiting('market') && stored(save, 'market');
        if (quest('market').step >= 2) puzzle.showCompleted();
        else if (turns) puzzle.startAt(turns);
        else puzzle.showIdle();
        const checkpoint = (waiting('snowballs') || quest('snowballs').status === 'done') && stored(save, 'snowballs');
        if (checkpoint) {
          if (atRange()) aim(rangeSpot.facing, RANGE_PITCH);
          range.startAt(checkpoint);
        }
      }
      for (let i = 0; i < guides.length; i++) guides[i].update(dt, time);
      player.riding?.update(dt);
      puzzle.update(dt, time);
      range?.update(dt, time);
    },
    dispose() {
      for (const remove of off) remove();
      rideSave?.();
      for (const guide of guides) guide.dispose();
      puzzle.dispose();
      range?.dispose();
    },
  };
}
