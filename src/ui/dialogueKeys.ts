/** The keys that move a conversation on: E, as for starting one, and the usual two. */
const KEYS = new Set(['KeyE', 'Space', 'Enter', 'NumpadEnter']);

export function advancesDialogue(event: Pick<KeyboardEvent, 'code' | 'repeat' | 'ctrlKey' | 'metaKey' | 'altKey'>): boolean {
  return KEYS.has(event.code) && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey;
}
