/** What neighbours do with each other: stop for a chat, or wave in passing. */
import type { Folk } from './folk';

/** Neighbours this close may stop to chat. */
export const CHAT_RANGE = 2.3;
const GREET_RANGE = 3;

export function mingle(folk: readonly Folk[], pip: { x: number; z: number } | null, random: () => number): void {
  for (let i = 0; i < folk.length; i++) {
    for (let j = i + 1; j < folk.length; j++) {
      const a = folk[i]!;
      const b = folk[j]!;
      const distance = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
      if (distance > GREET_RANGE || a.hidden || b.hidden) continue;
      // Nobody starts a chat over Pip's head.
      const busy = pip !== null && Math.hypot(pip.x - a.position.x, pip.z - a.position.z) < 3;
      if (distance <= CHAT_RANGE && !busy && a.canChat && b.canChat) {
        const seconds = 4.5 + random() * 2.5;
        a.startChat(b, seconds, true);
        b.startChat(a, seconds, false);
        continue;
      }
      a.greet(b.config.greeting);
      b.greet(a.config.greeting);
    }
  }
}
