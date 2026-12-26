import { Vector3 } from 'three';
import { createSnowfolk, PIP } from '../character';
import type { GameContext, Spot } from '../contracts';
import { createConversations } from '../npc/conversations';
import { dialogue } from '../npc/dialogue';
import { roster } from '../npc/roster';
import { gameStore } from '../state';
import type { ActivityInteractions } from './activity';

interface Visitor {
  position: Vector3;
  setHeld(held: boolean): void;
}

/** Station hosts for builds where the town cast has not reached the market yet. */
export function marketGuide(
  context: GameContext, interactions: ActivityInteractions, player: Visitor, spot: Spot,
  id: 'bram' | 'juniper', name: string,
) {
  const position = new Vector3(...spot.position);
  const gaze = new Vector3();
  const conversations = createConversations(context.events, dialogue, () => gameStore.getState().save);
  const body = createSnowfolk(context.materials, id === 'bram'
    ? { ...PIP, height: 1.53, hat: 'earmuffs', hatColor: '#B88442', wrap: 'apron', wrapColor: '#496D68', prop: 'wrench' }
    : { ...PIP, height: 1.30, hat: 'beret', hatColor: '#B3262E', wrap: 'shawl', wrapColor: '#EFE3C8' }, 'npc');
  context.scene.add(body.root);
  body.root.position.copy(position);
  body.root.rotation.y = spot.facing;
  body.root.visible = false;
  body.setMood('happy');
  let speaking = false;
  const local = () => (roster.get(id)?.x ?? 0) < 45;
  const item = { id: `market-guide.${id}`, position, radius: 1.85, prompt: `Talk to ${name}`, enabled: local };
  const remove = interactions.add(item);
  const off = context.events.on('interact', ({ id: interaction }) => {
    if (interaction !== item.id || dialogue.store.getState().talk) return;
    speaking = conversations.begin({ id, name }, () => {
      speaking = false;
      player.setHeld(false);
    });
    if (speaking) {
      player.setHeld(true);
      body.play('talk');
    }
  });
  return {
    update(dt: number, time: number) {
      if (speaking) {
        if (gameStore.getState().phase === 'menu' || !dialogue.store.getState().talk) {
          dialogue.abandon();
          speaking = false;
          player.setHeld(false);
        } else dialogue.tick(dt);
      }
      body.root.visible = local() && position.distanceToSquared(player.position) < 42 * 42;
      if (body.root.visible) {
        gaze.copy(player.position);
        gaze.y += 0.95;
        body.lookAt(speaking ? gaze : null);
        body.update(dt, time);
      }
    },
    dispose() {
      if (speaking) {
        dialogue.abandon();
        player.setHeld(false);
      }
      off();
      remove();
      body.dispose();
    },
  };
}
