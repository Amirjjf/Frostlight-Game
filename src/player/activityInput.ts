import type { EventBus, GameEvents, Interactable } from '../contracts';
import { dialogue } from '../npc/dialogue';
import { gameStore } from '../state';
import type { SnowmanController } from './controller';
import type { ActivityInteractions } from '../activities/activity';

/** Lets activities created with Pip participate in the same E key and HUD prompt as the city. */
export function createActivityInput(events: EventBus, player: SnowmanController) {
  const items = new Set<Interactable>();
  const interactions: ActivityInteractions = {
    add(item) {
      items.add(item);
      return () => void items.delete(item);
    },
  };
  let native: GameEvents['prompt'] = null;
  let current: Interactable | undefined;
  let shown = '';
  let sending = false;
  let promptChanged = false;
  let justClosedTalk = false;
  const offPrompt = events.on('prompt', (prompt) => {
    if (sending) return;
    native = prompt;
    promptChanged = true;
  });
  const offTalk = events.on('dialogue:close', () => { justClosedTalk = true; });

  function offer(override: (native: GameEvents['prompt']) => Interactable | undefined) {
    if (gameStore.getState().phase !== 'playing') return;
    if (player.isHeld || dialogue.store.getState().talk !== null) return;
    const priority = override(native);
    if (priority || native || player.riding || !player.motion.grounded) return priority;
    let best: Interactable | undefined;
    let cost = Infinity;
    const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
    for (const item of items) {
      const dx = item.position.x - player.position.x, dz = item.position.z - player.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > item.radius || Math.abs(item.position.y - player.position.y) >= 2 || !item.enabled()) continue;
      const ahead = distance > 0.01 ? (dx * fx + dz * fz) / distance : 1;
      const weight = distance + (1 - ahead) * 0.6;
      if (weight >= cost) continue;
      best = item;
      cost = weight;
    }
    return best;
  }

  return {
    interactions,
    interact(pressed: boolean, override: Parameters<typeof offer>[0]): boolean {
      const next = offer(override);
      if (next !== current || (next && (promptChanged || next.prompt !== shown))) {
        current = next;
        shown = next?.prompt ?? '';
        sending = true;
        events.emit('prompt', next ? { id: next.id, text: shown } : native);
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
    dispose() {
      offPrompt();
      offTalk();
      items.clear();
    },
  };
}
