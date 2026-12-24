import { expect, test } from 'vitest';
import { advancesDialogue } from './dialogueKeys';

const key = (code: string, extra: Partial<KeyboardEvent> = {}) => ({ code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, ...extra });

test('E, Space and Enter move a conversation on; held keys and shortcuts do not', () => {
  for (const code of ['KeyE', 'Space', 'Enter', 'NumpadEnter']) expect(advancesDialogue(key(code))).toBe(true);
  for (const code of ['KeyW', 'KeyJ', 'Escape']) expect(advancesDialogue(key(code))).toBe(false);
  expect(advancesDialogue(key('KeyE', { repeat: true }))).toBe(false);
  expect(advancesDialogue(key('KeyE', { ctrlKey: true }))).toBe(false);
});
