import type { EventBus, Interactable, Interactions, Player } from '../contracts';

/** How much an item behind Pip loses against one in front, in metres. */
const BEHIND_COST = 1.2;

/** Offers the best item in reach as a prompt, and reports it when the player presses E. */
export function createInteractions(events: EventBus, player: Pick<Player, 'position' | 'heading'>, pressed: () => boolean, active: () => boolean): Interactions {
  const items = new Set<Interactable>();
  let current: Interactable | null = null;
  let shown = '';

  const find = (): Interactable | null => {
    if (!active()) return null;
    const faceX = Math.sin(player.heading);
    const faceZ = Math.cos(player.heading);
    let best: Interactable | null = null;
    let bestCost = Infinity;
    for (const item of items) {
      const dx = item.position.x - player.position.x;
      const dz = item.position.z - player.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > item.radius || Math.abs(item.position.y - player.position.y) > 2 || !item.enabled()) continue;
      const front = distance > 0.01 ? (dx * faceX + dz * faceZ) / distance : 1;
      const cost = distance + (1 - front) * 0.5 * BEHIND_COST;
      if (cost < bestCost) {
        best = item;
        bestCost = cost;
      }
    }
    return best;
  };

  return {
    add(item) {
      items.add(item);
      return () => void items.delete(item);
    },
    update() {
      const next = find();
      if (next !== current || (next && next.prompt !== shown)) {
        current = next;
        shown = next?.prompt ?? '';
        events.emit('prompt', next && { id: next.id, text: next.prompt });
      }
      // Always take the key press, so an old one cannot trigger something later.
      if (pressed() && current) events.emit('interact', { id: current.id });
    },
    dispose: () => items.clear(),
  };
}
