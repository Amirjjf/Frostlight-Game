import type { GameContext, System, WorldBuild } from '../contracts';
import { dialogue } from '../npc/dialogue';
import type { SnowmanController } from '../player/controller';
import { gameStore } from '../state';
import { CollectibleDisplay, PICKUP_SECONDS, type DisplayItem } from './collectibleDisplay';
import { collectiblePlaces, touchesCollectible } from './collectiblePlaces';

export function createCollectibles(
  context: GameContext, world: WorldBuild, player: SnowmanController, enabled: () => boolean,
): System | null {
  const places = collectiblePlaces(world);
  if (!places.length) return null;

  const items: DisplayItem[] = places.map((place, index) => {
    // Audio snapshots the world's named spots after the player is built.
    // Publish the final pickup location so a relocated item still chimes beside Pip.
    const spot = world.spots.get(place.pickup.id)!;
    if (world.spots instanceof Map) {
      world.spots.set(spot.id, { ...spot, position: place.base, district: place.district });
    }
    const name = place.district === 'row' ? 'row-mid' : place.district === 'square' ? 'square-props' : place.district;
    const district = world.root.children.find((child) => child.name === name) ?? world.root;
    return { place, district, turn: index * 2.39996 + 0.4, wrapping: index % 4, claimed: false, hop: -1 };
  });
  const display = new CollectibleDisplay(items, world.root);
  let presents: readonly string[] | undefined;
  let candy: readonly string[] | undefined;

  return {
    update(dt, time) {
      const { phase, save, settings } = gameStore.getState();
      display.time = time;
      display.still = settings.reducedMotion;
      if (presents !== save.presents || candy !== save.candy) {
        presents = save.presents;
        candy = save.candy;
        for (let i = 0; i < items.length; i++) {
          const item = items[i], { kind, id } = item.place.pickup;
          item.claimed = (kind === 'present' ? presents : candy).includes(id);
          if (!item.claimed) item.hop = -1;
        }
      }

      const canCollect = dt > 0 && world.root.visible && phase === 'playing' && enabled()
        && !player.isHeld && !player.riding && dialogue.store.getState().talk === null;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.claimed) {
          if (item.hop >= 0) {
            item.hop += dt;
            if (item.hop >= PICKUP_SECONDS || phase === 'menu' || display.still) item.hop = -1;
          }
          continue;
        }
        if (!canCollect || !item.district.visible
          || !touchesCollectible(item.place, player.feet, player.capsuleHeight, player.capsuleRadius)) continue;
        item.claimed = true;
        item.hop = display.still ? -1 : 0;
        context.events.emit('item:collected', item.place.pickup);
      }
    },
    dispose() {
      display.dispose();
    },
  };
}
