import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createEventBus } from './events';
import { createInteractions } from './interactions';

test('prompts for the best item in reach and reports a key press once', () => {
  const events = createEventBus();
  const log: string[] = [];
  events.on('prompt', (p) => log.push(p ? `show ${p.id}` : 'hide'));
  events.on('interact', ({ id }) => log.push(`use ${id}`));
  let key = false;
  let active = true;
  const player = { position: new Vector3(), heading: 0 };
  const list = createInteractions(events, player, () => key && !(key = false), () => active);
  const item = (id: string, z: number) => ({ id, position: new Vector3(0, 0, z), radius: 2, prompt: id, enabled: () => true });

  key = true;
  list.update(0, 0); // nothing in reach: the press is dropped
  const removeFront = list.add(item('front', 1.5));
  list.add(item('back', -1.2));
  list.update(0, 0);
  list.update(0, 0);
  key = true;
  list.update(0, 0);
  removeFront();
  list.update(0, 0);
  active = false;
  key = true;
  list.update(0, 0);
  expect(log).toEqual(['show front', 'use front', 'show back', 'hide']);
});
