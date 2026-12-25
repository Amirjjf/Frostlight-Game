/** Starts and ends conversations: picks the lines, and tells the game when they open and close. */
import type { EventBus } from '../contracts';
import { conversation, readStory, type StorySave } from '../quests/engine';
import { speech, type Speech } from '../quests/lines';
import type { Dialogue } from './dialogue';

export interface Speaker {
  id: string;
  name: string;
  /** Variations of their own, taken in the same order as the story's: the first once, then the rest in turn. */
  lines?: readonly Speech[];
}

/** What a neighbour with lines of their own says after `heard` earlier tellings. */
const own = (lines: readonly Speech[], heard: number): Speech =>
  lines[heard === 0 || lines.length === 1 ? 0 : 1 + ((heard - 1) % (lines.length - 1))]!;

export function createConversations(events: EventBus, dialogue: Dialogue, save: () => StorySave) {
  /** How often each key has been heard to its end, this session. */
  const heard = new Map<string, number>();

  return {
    /** `onEnd` runs after the last line. Returns false when there is nothing to say. */
    begin(speaker: Speaker, onEnd: () => void): boolean {
      // Story characters say what the story needs; everyone else has lines of their own.
      const key = conversation(readStory(save()), speaker.id)?.key ?? speaker.id;
      const times = heard.get(key) ?? 0;
      const said = speaker.lines ? own(speaker.lines, times) : speech(key, times);
      const lines = said.map((line) => (typeof line === 'string' ? { text: line } : { text: line[0], reply: line[1] }));
      if (!lines.length) return false;
      events.emit('dialogue:open', { npc: speaker.id });
      dialogue.open(speaker.id, speaker.name, lines, () => {
        heard.set(key, times + 1);
        onEnd();
        // Only a conversation read to its end moves the story on.
        events.emit('dialogue:close', { npc: speaker.id });
      });
      return true;
    },

    /** Everyone is a stranger again, as in a new game. */
    forget(): void {
      heard.clear();
    },
  };
}
