import { describe, expect, test } from 'vitest';
import type { GameEvents } from '../contracts';
import { createEventBus } from '../core/events';
import { PROLOGUE, QUESTS } from '../quests/data';
import { conversation, readStory } from '../quests/engine';
import { LINES, speech } from '../quests/lines';
import { createQuests } from '../quests/system';
import { createGameStore } from '../state/store';
import { createConversations } from './conversations';
import { CHARS_PER_SECOND, createDialogue } from './dialogue';

const STREET = ['baker', 'lamplighter', 'pim', 'dot', 'cocoa', 'stroller'];

describe('the typed card', () => {
  const lines = [{ text: 'Hello there, Pip.', reply: 'wave' as const }, { text: 'Goodbye.' }];

  test('types at a steady rate and is completed, then turned, by presses', () => {
    const dialogue = createDialogue();
    let finished = 0;
    dialogue.open('baker', 'Baker', lines, () => finished++);
    const talk = () => dialogue.store.getState().talk;
    expect(talk()).toMatchObject({ npc: 'baker', name: 'Baker', line: 0, lines: 2, shown: 0 });

    dialogue.tick(5 / CHARS_PER_SECOND);
    expect(talk()!.shown).toBe(5);
    // The first press finishes the line; nothing is skipped.
    dialogue.press();
    expect(talk()).toMatchObject({ line: 0, shown: lines[0]!.text.length });
    expect(dialogue.takeReply()).toBeNull();

    dialogue.press();
    expect(talk()).toMatchObject({ line: 1, shown: 0 });
    expect(dialogue.takeReply()).toBe('wave');
    expect(dialogue.takeReply()).toBeNull();

    dialogue.tick(10);
    expect(finished).toBe(0);
    dialogue.press();
    expect(talk()).toBeNull();
    expect(finished).toBe(1);
    // Pip answers the last line even when it names no gesture.
    expect(dialogue.takeReply()).toBe('nod');
    dialogue.press();
    expect(finished).toBe(1);
  });

  test('shows each line at once when asked, and finishes nothing when abandoned', () => {
    const dialogue = createDialogue();
    let finished = 0;
    dialogue.open('dot', 'Dot', lines, () => finished++, true);
    expect(dialogue.store.getState().talk!.shown).toBe(lines[0]!.text.length);
    dialogue.abandon();
    expect(dialogue.store.getState().talk).toBeNull();
    dialogue.press();
    expect(finished).toBe(0);
  });
});

describe('typing and the store', () => {
  const lines = [{ text: 'A fine evening for it.' }, { text: 'Goodbye.' }];

  test('publishes a line and its completion, while the count stays readable in between', () => {
    const dialogue = createDialogue();
    let published = 0;
    dialogue.store.subscribe(() => published++);
    dialogue.open('baker', 'Baker', lines, () => {});
    const seen: number[] = [];
    const off = dialogue.watch((talk) => seen.push(talk.shown));
    for (let i = 1; i < lines[0]!.text.length; i++) {
      dialogue.tick(1 / CHARS_PER_SECOND + 1e-9);
      // Sound and gestures read this each frame.
      expect(dialogue.store.getState().talk!.shown).toBe(i);
    }
    expect(published).toBe(1);
    dialogue.tick(1);
    expect(published).toBe(2);
    expect(seen).toEqual(Array.from({ length: lines[0]!.text.length + 1 }, (_, i) => i));

    off();
    dialogue.press();
    dialogue.tick(1);
    expect(seen).toHaveLength(lines[0]!.text.length + 1);
  });

  test('follows the reduced motion setting as it changes', () => {
    let still = false;
    const dialogue = createDialogue(() => still);
    dialogue.open('baker', 'Baker', lines, () => {});
    const talk = () => dialogue.store.getState().talk!;
    dialogue.tick(3 / CHARS_PER_SECOND);
    expect(talk().shown).toBe(3);
    still = true;
    dialogue.tick(0);
    expect(talk().shown).toBe(lines[0]!.text.length);
    dialogue.press();
    expect(talk()).toMatchObject({ line: 1, shown: lines[1]!.text.length });
  });
});

/** The talking and the story joined as in the game. */
function boot() {
  const events = createEventBus();
  const store = createGameStore(null);
  const heard: Array<[keyof GameEvents, unknown]> = [];
  for (const type of ['dialogue:open', 'dialogue:close', 'quest:changed'] as const) events.on(type, (payload) => heard.push([type, payload]));
  createQuests({ events, lights: { setRestoration() {} } }, { spots: new Map() }, { add: () => () => {} }, store);
  store.setState({ phase: 'playing' });
  const dialogue = createDialogue();
  const conversations = createConversations(events, dialogue, () => store.getState().save);
  const say = (id: string) => {
    let ended = false;
    conversations.begin({ id, name: id }, () => (ended = true));
    const texts: string[] = [];
    while (dialogue.store.getState().talk) {
      texts.push(dialogue.store.getState().talk!.text);
      dialogue.press();
      dialogue.press();
    }
    return { texts, ended };
  };
  return { events, store, heard, dialogue, conversations, say };
}

describe('conversations', () => {
  test('open and close are announced, and reading the mayor to the end opens the chapters', () => {
    const game = boot();
    game.conversations.begin({ id: 'mayor', name: 'Mayor Marzipan' }, () => {});
    expect(game.heard).toEqual([['dialogue:open', { npc: 'mayor' }]]);
    expect(game.dialogue.store.getState().talk!.text).toContain('Oh, Pip!');
    expect(game.store.getState().save.quests.parcels.status).toBe('locked');

    while (game.dialogue.store.getState().talk) game.dialogue.press();
    expect(game.heard.filter(([type]) => type === 'dialogue:close')).toEqual([['dialogue:close', { npc: 'mayor' }]]);
    expect(game.store.getState().save.quests.parcels.status).toBe('available');
    // Next time the mayor is on to the star.
    expect(game.say('mayor').texts).toEqual(speech('star.locked', 0).map((line) => (typeof line === 'string' ? line : line[0])));
  });

  test('an abandoned conversation closes nothing and is heard again from the start', () => {
    const game = boot();
    game.conversations.begin({ id: 'mayor', name: 'Mayor Marzipan' }, () => {});
    const first = game.dialogue.store.getState().talk!.text;
    game.dialogue.abandon();
    expect(game.heard.some(([type]) => type === 'dialogue:close')).toBe(false);
    expect(game.store.getState().save.quests.parcels.status).toBe('locked');
    expect(game.say('mayor').texts[0]).toBe(first);
  });

  test('townsfolk say something new after the first meeting and take turns', () => {
    const game = boot();
    const heard = Array.from({ length: 5 }, () => game.say('baker').texts.join(' '));
    expect(new Set(heard.slice(0, 4)).size).toBe(4);
    expect(heard[4]).toBe(heard[1]);
    game.conversations.forget();
    expect(game.say('baker').texts.join(' ')).toBe(heard[0]);
  });
});

describe('the lines', () => {
  test('every townsperson has two to four variations', () => {
    for (const id of STREET) {
      expect(LINES[id]!.length, id).toBeGreaterThanOrEqual(2);
      expect(LINES[id]!.length, id).toBeLessThanOrEqual(4);
    }
  });

  test('every key the story can ask for is written', () => {
    const keys = [
      PROLOGUE.dialogue,
      ...QUESTS.flatMap((quest) => quest.steps.flatMap((step) => step.parts.flatMap((part) => part.chain)))
        .flatMap((link) => (link.on === 'talk' ? [link.dialogue] : [])),
      ...QUESTS.flatMap((quest) => ['locked', 'remind', 'after'].map((mood) => `${quest.id}.${mood}`)),
    ];
    expect(keys.filter((key) => !LINES[key]?.length)).toEqual([]);
  });

  test('lines are short, and the mayor always has a story key', () => {
    for (const [key, variations] of Object.entries(LINES)) {
      for (const line of variations.flat()) expect((typeof line === 'string' ? line : line[0]).length, key).toBeLessThanOrEqual(110);
    }
    expect(conversation(readStory(boot().store.getState().save), 'mayor')?.key).toBe('mayor.welcome');
  });
});
