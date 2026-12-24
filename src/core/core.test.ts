import { expect, test } from 'vitest';
import { createEventBus } from './events';
import { createRandom } from './random';

test('random streams repeat for a seed and differ by name', () => {
  const take = (seed: number, name: string) => Array.from({ length: 4 }, createRandom(seed)(name));
  expect(take(1, 'roofs')).toEqual(take(1, 'roofs'));
  expect(take(1, 'roofs')).not.toEqual(take(1, 'trees'));
  expect(take(1, 'roofs')).not.toEqual(take(2, 'roofs'));
});

test('event handlers can remove themselves while an event is sent', () => {
  const bus = createEventBus();
  const seen: string[] = [];
  const off = bus.on('interact', ({ id }) => { seen.push(id); off(); });
  bus.on('interact', ({ id }) => seen.push(`${id}!`));
  bus.emit('interact', { id: 'a' });
  bus.emit('interact', { id: 'b' });
  expect(seen).toEqual(['a', 'a!', 'b!']);
});
