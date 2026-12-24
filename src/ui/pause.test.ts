import { describe, expect, test } from 'vitest';
import type { Phase } from '../contracts';
import { controlKeeps } from './focus';
import type { Layer } from './layers';
import { createPauseOwner, SAME_PRESS_MS } from './pause';

/** The game as the pause owner sees it. Lock events arrive only when the test sends them, as in a browser. */
function game() {
  const world = { phase: 'playing' as Phase, layer: null as Layer | null, mouse: false, talking: false, time: 1000 };
  const set = (phase: Phase) => {
    const before = world.phase;
    world.phase = phase;
    owner.phaseChanged(before);
  };
  const owner = createPauseOwner({
    phase: () => world.phase,
    layer: () => world.layer,
    closeLayer: () => void (world.layer = null),
    openJournal: () => void (world.layer = 'journal'),
    pause: () => set('paused'),
    resume: () => set('playing'),
    mouseHeld: () => world.mouse,
    talking: () => world.talking,
    now: () => world.time,
  });
  const lock = () => {
    world.mouse = true;
    owner.lockChanged();
  };
  const unlock = () => {
    world.mouse = false;
    owner.lockChanged();
  };
  /** A full press some time after whatever came before. */
  const esc = (after = 500) => {
    world.time += after;
    owner.escapeDown(false);
    owner.escapeUp();
  };
  return { world, owner, set, lock, unlock, esc };
}

describe('conversations', () => {
  test('freeing the mouse for a conversation is not a pause, and the next loss still is', () => {
    const { world, owner, lock, unlock } = game();
    lock();
    owner.conversationStarted();
    unlock();
    expect(world.phase).toBe('playing');
    lock();
    unlock();
    expect(world.phase).toBe('paused');
  });

  test('a capture that arrives during a conversation is given back without pausing', () => {
    const { world, owner, lock, unlock } = game();
    // Clicked, and talking before the browser has answered.
    world.talking = true;
    owner.conversationStarted();
    lock();
    unlock();
    expect(world.phase).toBe('playing');
    world.talking = false;
    lock();
    unlock();
    expect(world.phase).toBe('paused');
  });

  test('even when the input code has let go before the grant is heard', () => {
    const { world, owner } = game();
    world.talking = true;
    owner.conversationStarted();
    // Both events find the mouse already free.
    owner.lockChanged();
    owner.lockChanged();
    expect(world.phase).toBe('playing');
  });

  test('a conversation started with a free mouse changes nothing', () => {
    const { world, owner, lock, unlock } = game();
    owner.conversationStarted();
    lock();
    unlock();
    expect(world.phase).toBe('paused');
  });
});

describe('pausing', () => {
  test('Esc pauses and resumes', () => {
    const g = game();
    g.esc();
    expect(g.world.phase).toBe('paused');
    g.esc();
    expect(g.world.phase).toBe('playing');
  });

  test('losing the mouse pauses', () => {
    const g = game();
    g.lock();
    g.unlock();
    expect(g.world.phase).toBe('paused');
  });

  test('a release of our own is ignored, even once the game is running again', () => {
    const g = game();
    g.lock();
    g.set('paused');
    g.set('playing');
    g.unlock();
    expect(g.world.phase).toBe('playing');
    // The next capture can be lost as usual.
    g.lock();
    g.unlock();
    expect(g.world.phase).toBe('paused');
  });

  test('so is the release of a capture that arrived after the pause', () => {
    const g = game();
    g.set('paused');
    g.lock();
    g.set('playing');
    g.unlock();
    expect(g.world.phase).toBe('playing');
  });

  test('the key that freed the mouse does not resume when the browser reports it too', () => {
    const g = game();
    g.lock();
    g.unlock();
    g.world.time += 2;
    g.owner.escapeDown(false);
    g.owner.escapeUp();
    expect(g.world.phase).toBe('paused');
    g.esc(20);
    expect(g.world.phase).toBe('playing');
  });

  test('a quick second Esc counts once the first one has been released', () => {
    const g = game();
    g.lock();
    g.unlock();
    g.world.time += 30;
    g.owner.escapeUp();
    g.esc(30);
    expect(g.world.phase).toBe('playing');
  });

  test('and counts when the browser reported nothing of the first one', () => {
    const g = game();
    g.lock();
    g.unlock();
    g.esc(SAME_PRESS_MS);
    expect(g.world.phase).toBe('playing');
  });

  test('a held key does not flicker', () => {
    const g = game();
    g.esc();
    g.owner.escapeDown(true);
    expect(g.world.phase).toBe('paused');
  });

  test('Esc closes a page before it resumes', () => {
    const g = game();
    g.esc();
    g.world.layer = 'settings';
    g.esc();
    expect(g.world).toMatchObject({ phase: 'paused', layer: null });
  });
});

describe('the journal', () => {
  test.each(['J', 'Esc', 'its own button'])('opened from the game, rests it and goes back with %s', (way) => {
    const g = game();
    g.lock();
    g.owner.journalDown(false);
    expect(g.world).toMatchObject({ phase: 'paused', layer: 'journal' });
    // The game lets go of the mouse, which is not another reason to pause.
    g.unlock();
    if (way === 'J') g.owner.journalDown(false);
    else if (way === 'Esc') g.esc();
    else g.owner.close();
    expect(g.world).toMatchObject({ phase: 'playing', layer: null });
  });

  test('opened from the pause card, goes back to the card', () => {
    const g = game();
    g.esc();
    g.owner.journalDown(false);
    g.esc();
    expect(g.world).toMatchObject({ phase: 'paused', layer: null });
    g.owner.journalDown(false);
    g.owner.journalDown(false);
    expect(g.world).toMatchObject({ phase: 'paused', layer: null });
  });

  test('does not open over another page, in the menu or in a cinematic', () => {
    const g = game();
    g.esc();
    g.world.layer = 'settings';
    g.owner.journalDown(false);
    expect(g.world.layer).toBe('settings');
    g.world.layer = null;
    for (const phase of ['menu', 'cinematic', 'loading'] as const) {
      g.world.phase = phase;
      g.owner.journalDown(false);
      expect(g.world).toMatchObject({ phase, layer: null });
    }
  });

  test('a held J does not flicker', () => {
    const g = game();
    g.owner.journalDown(false);
    g.owner.journalDown(true);
    expect(g.world.layer).toBe('journal');
  });
});

test('a slider and the quality choice keep their own keys', () => {
  for (const type of ['range', 'radio']) {
    for (const key of ['ArrowUp', 'ArrowDown', 'Home', 'End']) expect(controlKeeps(key, { type })).toBe(true);
    expect(controlKeeps('Tab', { type })).toBe(false);
  }
  expect(controlKeeps('ArrowDown', { type: 'button' })).toBe(false);
  expect(controlKeeps('ArrowDown', { type: 'checkbox' })).toBe(false);
  expect(controlKeeps('End', null)).toBe(false);
});
