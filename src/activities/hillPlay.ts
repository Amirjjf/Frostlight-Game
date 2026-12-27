import type { GameContext, QuestProgress, WorldBuild } from '../contracts';
import { dialogue } from '../npc/dialogue';
import type { SnowmanController } from '../player/controller';
import { gameStore } from '../state';
import type { ActivityInteractions } from './activity';
import { createBeacons } from './beacons';
import { ActivityProps } from './props';
import { makeStarFragment } from './starFragment';

const FLAGS = ['hl3.beacon.1', 'hl3.beacon.2', 'hl3.beacon.3', 'hl3.beacon.4'] as const;
const maskOf = ({ flags }: QuestProgress) => FLAGS.reduce((mask, flag, i) => mask | (flags[flag] ? 1 << i : 0), 0);

export function createHillPlay(
  context: GameContext, world: WorldBuild, player: SnowmanController, interactions: ActivityInteractions, enabled: () => boolean,
  holdLantern: (carrying: boolean) => void,
) {
  const spots = world.spots;
  const one = spots.get('beacon.1'), two = spots.get('beacon.2');
  const three = spots.get('beacon.3'), four = spots.get('beacon.4');
  const fragment = spots.get('fragment.hill');
  if (!one || !two || !three || !four || !fragment) return null;

  const shelters = [1, 2, 3, 4].flatMap((i) => {
    const spot = spots.get(`hill-shelter-${i}`);
    return spot ? [{ position: spot.position, radius: 1.5 }] : [];
  });
  const canPlay = () => enabled() && gameStore.getState().phase === 'playing'
    && !player.isHeld && !player.riding && dialogue.store.getState().talk === null;
  const reducedMotion = () => gameStore.getState().settings.reducedMotion;
  const beacons = createBeacons({ ...context, canPlay, reducedMotion }, {
    player, positions: [one.position, two.position, three.position, four.position], shelters, interactions, idPrefix: 'beacon',
    carriedByPlayer: true,
    worldFire: () => context.lights.getRestoration('hill'),
    onLight(index) {
      gameStore.getState().updateSave((save) => {
        const star = save.quests.star;
        const flags = { ...star.flags, [FLAGS[index]]: true };
        return { ...save, quests: { ...save.quests, star: { ...star, flags } } };
      });
    },
  });
  const props = new ActivityProps(context.scene);
  const piece = makeStarFragment(props, fragment.position);
  piece.name = 'Observatory Hill star fragment';
  const height = fragment.position[1] + 1.05;
  piece.position.y = height;
  let checkpoint = maskOf(gameStore.getState().save.quests.star);
  let carrying = false;
  function carry(next: boolean) {
    if (carrying === next) return;
    carrying = next;
    holdLantern(next);
  }

  const off = gameStore.subscribe((state, before) => {
    const star = state.save.quests.star;
    if (star !== before.save.quests.star) checkpoint = maskOf(star);
    if (state.phase === 'menu' && before.phase !== 'menu') {
      beacons.stop();
      props.root.visible = false;
      carry(false);
    }
  });

  return {
    update(dt: number, time: number) {
      const { phase, save } = gameStore.getState();
      if (phase !== 'playing') return;
      const star = save.quests.star;
      const lighting = star.status === 'active' && star.step === 2;
      carry(lighting);
      if (lighting) {
        if (canPlay() && (!beacons.running || beacons.mask !== checkpoint)) beacons.startAt(checkpoint);
      } else if (beacons.running || star.step < 2) {
        beacons.stop();
      }
      beacons.update(dt, time);
      props.root.visible = star.status === 'active' && star.step === 3;
      if (!props.root.visible) return;
      const still = reducedMotion();
      piece.rotation.y = still ? 0.65 : time * 0.82;
      piece.position.y = height + (still ? 0 : Math.sin(time * 2.1) * 0.055);
    },
    dispose() {
      off();
      beacons.dispose();
      props.dispose();
    },
  };
}
