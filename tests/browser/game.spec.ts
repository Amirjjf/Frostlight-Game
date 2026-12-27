import { expect, test as base, type Page } from '@playwright/test';
import type { QuestId, Vec3 } from '../../src/contracts';
import type { GameDebug } from '../../src/core/game';
import { advance } from '../../src/quests/engine';
import type { StoryEvent } from '../../src/quests/types';
import { newSave } from '../../src/state/save';
import { createRandom } from '../../src/core/random';
import { generateLightPuzzle } from '../../src/activities/light-graph';
import { lakeTrailPattern } from '../../src/activities/ice-rules';
import { CAROUSEL } from '../../src/world/marketPlan';
import laneFacts from '../../src/world/facts/lane.json' with { type: 'json' };
import hillFacts from '../../src/world/facts/hill.json' with { type: 'json' };
import { BEACONS, rim, STAIRS } from '../../src/world/hillPlan';
import { HUT, pier } from '../../src/world/lakePlan';
import { doorX, homePoint, LANE, LANE_HOMES } from '../../src/world/lanePlan';
import { groundHeight } from '../../src/world/terrain';
import { SAVE_KEY } from '../../src/state/storage';
import { audioTargets, heard, watchAudio } from './audio';

const test = base.extend<{ consoleIssues: string[] }>({
  consoleIssues: [async ({ page }, use) => {
    const issues: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'warning' || message.type() === 'error') {
        issues.push(`${message.type()}: ${message.text()}`);
      }
    });
    page.on('pageerror', (error) => issues.push(error.message));
    await use(issues);
    expect(issues, 'Chrome console warnings and errors').toEqual([]);
  }, { auto: true }],
});

const position = (page: Page) => page.evaluate(() => window.__frost!.playerPosition());
const motion = (page: Page) => page.evaluate(() => window.__frost!.playerMotion());
const shots = (page: Page) => page.evaluate(() => (window.__frost as GameDebug).snowballState());
const menu = (page: Page) => page.getByRole('navigation', { name: 'Main menu' });
const pause = (page: Page) => page.getByRole('navigation', { name: 'Pause menu' });
const horizontalDistance = (first: Vec3, second: Vec3) => Math.hypot(first[0] - second[0], first[2] - second[2]);

async function newGame(page: Page, allRooms = true) {
  const response = await page.goto('/?quality=low&debug', { waitUntil: 'commit' });
  expect(response?.ok()).toBe(true);
  const loading = page.getByText('Lighting the lamps of the city…');
  // Building the city blocks the page for a while, longer on a busy computer. Load time has its own measurement.
  await expect(loading).toBeVisible({ timeout: 32_000 });
  await expect(menu(page)).toBeVisible({ timeout: 32_000 });
  await menu(page).getByRole('button', { name: 'New game' }).click();
  await expect(menu(page)).toBeHidden();
  if (allRooms) await page.evaluate(() => window.__frost!.ready);
}

test('loads, walks, runs, jumps and continues at the saved position after reload', async ({ page }) => {
  await watchAudio(page);
  await newGame(page);
  await expect.poll(() => page.evaluate(() => window.audioProbe.running)).toBe(true);
  await expect.poll(async () => (await motion(page)).grounded).toBe(true);
  const start = await position(page);

  await page.keyboard.down('w');
  await expect.poll(async () => horizontalDistance(start, await position(page))).toBeGreaterThan(0.6);
  // Pip is still speeding up at first, and longer on a busy computer.
  await expect.poll(async () => (await motion(page)).speed).toBeGreaterThan(1.7);
  const walkSpeed = (await motion(page)).speed;
  expect(walkSpeed).toBeLessThan(3.2);

  await page.keyboard.down('Shift');
  const runStart = await position(page);
  try {
    await expect.poll(async () => (await motion(page)).speed).toBeGreaterThan(walkSpeed * 1.5);
    await expect.poll(async () => horizontalDistance(runStart, await position(page))).toBeGreaterThan(0.8);
    await expect.poll(() => heard(page, 'snow', 'cobble')).toBeGreaterThan(0);
  } finally {
    await page.keyboard.up('Shift');
    await page.keyboard.up('w');
  }

  await expect.poll(async () => (await motion(page)).speed).toBeLessThan(0.1);
  const ground = await position(page);
  await page.keyboard.down('Space');
  try {
    await page.waitForFunction((y) => window.__frost!.playerPosition()[1] > y + 0.35, ground[1]);
  } finally {
    await page.keyboard.up('Space');
  }
  await expect.poll(async () => (await motion(page)).grounded).toBe(true);
  const saved = await position(page);
  expect(horizontalDistance(start, saved)).toBeGreaterThan(1.4);

  await page.reload();
  const menu = page.getByRole('navigation', { name: 'Main menu' });
  await menu.getByRole('button', { name: 'Continue' }).click();
  await expect(menu).toBeHidden();
  await expect.poll(async () => horizontalDistance(saved, await position(page))).toBeLessThan(0.05);
  expect((await position(page))[1]).toBeCloseTo(saved[1], 1);
});

test('walking collects a cane and a present and Continue keeps both gone', async ({ page }) => {
  test.setTimeout(110_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await watchAudio(page);
  await newGame(page, false);
  const targets = [
    { list: 'candy', id: 'candy.01', x: 1.9, z: 86.8, approach: -1, middle: 0.68 },
    { list: 'presents', id: 'present.02', x: -3.4, z: 77.9, approach: 1, middle: 0.47 },
  ] as const;
  const save = () => page.evaluate(() => window.__frost!.save());
  const capture = async ({ x, z, approach, middle }: typeof targets[number]) => {
    const height = groundHeight(x, z);
    await page.evaluate(async ({ x, z, approach, y }) => {
      const debug = window.__frost!;
      debug.teleport([0, 0, 88], Math.PI);
      debug.freeze(2);
      debug.setCamera([x + 2.8 * approach, y + 0.68, z + 0.52], [x, y, z], 42);
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    }, { x, z, approach, y: height + middle });
    const { width, height: viewHeight } = page.viewportSize()!;
    return (await page.screenshot({ clip: { x: width / 2 - 32, y: viewHeight / 2 - 36, width: 64, height: 72 } })).toString('base64');
  };
  const difference = (first: string, second: string) => page.evaluate(async ([a, b]) => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 72;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    const pixels = async (value: string) => {
      const img = new Image();
      img.src = `data:image/png;base64,${value}`;
      await img.decode();
      context.drawImage(img, 0, 0);
      return context.getImageData(0, 0, canvas.width, canvas.height).data;
    };
    const one = await pixels(a), two = await pixels(b);
    let changed = 0;
    for (let i = 0; i < one.length; i += 4) {
      if (Math.abs(one[i] - two[i]) + Math.abs(one[i + 1] - two[i + 1]) + Math.abs(one[i + 2] - two[i + 2]) > 48) changed++;
    }
    return changed / (one.length / 4);
  }, [first, second]);

  const original: string[] = [];
  for (const target of targets) {
    original.push(await capture(target));
    const x = target.x + 2 * target.approach;
    await page.evaluate(({ x, y, z, heading }) => {
      window.__frost!.freeze(null);
      window.__frost!.teleport([x, y, z], heading);
    }, { x, y: groundHeight(x, target.z), z: target.z, heading: -target.approach * Math.PI / 2 });
    expect((await save())[target.list]).toEqual([]);
    await page.keyboard.down('w');
    try {
      await expect.poll(async () => (await save())[target.list]).toEqual([target.id]);
    } finally {
      await page.keyboard.up('w');
    }
    await expect(page.locator(`[data-counter="${target.list}"] b`)).toHaveText('1');
    await expect.poll(() => heard(page, target.list === 'candy' ? 'candy' : 'present')).toBeGreaterThan(0);
  }
  const picked = [await capture(targets[0]), await capture(targets[1])];
  for (let i = 0; i < targets.length; i++) expect(await difference(original[i], picked[i]), targets[i].id).toBeGreaterThan(0.1);

  await page.reload();
  await menu(page).getByRole('button', { name: 'Continue' }).click({ timeout: 32_000 });
  await expect(menu(page)).toBeHidden();
  const checkSave = async () => {
    const current = await save();
    for (const target of targets) expect(current[target.list]).toEqual([target.id]);
  };
  await checkSave();
  for (let i = 0; i < targets.length; i++) {
    expect(await difference(picked[i], await capture(targets[i])), targets[i].id).toBeLessThan(0.09);
  }

  await page.keyboard.press('Escape');
  const tally = page.getByRole('dialog', { name: 'Paused' }).getByRole('listitem');
  await expect(tally.filter({ hasText: /Presents\s*1 of 12/ })).toBeVisible();
  await expect(tally.filter({ hasText: /Candy canes\s*1 of 30/ })).toBeVisible();
  await pause(page).getByRole('button', { name: 'Return to main menu' }).click();
  await menu(page).getByRole('button', { name: 'Continue' }).click();
  await expect(menu(page)).toBeHidden();
  await checkSave();
  for (let i = 0; i < targets.length; i++) {
    expect(await difference(picked[i], await capture(targets[i])), targets[i].id).toBeLessThan(0.09);
  }
  await page.keyboard.press('Escape');
  await pause(page).getByRole('button', { name: 'Return to main menu' }).click();
  await menu(page).getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Start anew' }).click();
  await expect.poll(async () => (await save()).candy).toEqual([]);
  expect((await save()).presents).toEqual([]);
  for (let i = 0; i < targets.length; i++) {
    expect(await difference(original[i], await capture(targets[i])), targets[i].id).toBeLessThan(0.09);
  }
});

test('Esc pauses and resumes with or without capture, and settings apply in place', async ({ page }) => {
  await watchAudio(page);
  await newGame(page);
  const pause = page.getByRole('navigation', { name: 'Pause menu' });
  const canvas = page.locator('#scene');

  expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(pause).toBeVisible();
  await expect.poll(() => audioTargets(page)).toContain(0.16);
  await page.keyboard.press('Escape');
  await expect(pause).toBeHidden();
  await expect.poll(() => audioTargets(page)).toContain(1);

  const lock = async () => {
    await canvas.click();
    await page.waitForFunction(() => document.pointerLockElement?.id === 'scene');
  };
  await lock();
  await page.keyboard.press('Escape');
  await expect(pause).toBeVisible();
  await page.waitForFunction(() => document.pointerLockElement === null);

  await pause.getByRole('button', { name: 'Settings' }).click();
  const low = page.getByRole('radio', { name: 'Low' });
  const medium = page.getByRole('radio', { name: 'Medium' });
  expect(await page.evaluate(() => window.__frost!.quality())).toBe('low');
  await medium.check();
  await expect(medium).toBeChecked();
  expect(await page.evaluate(() => window.__frost!.quality())).toBe('medium');
  await low.check();
  await expect(low).toBeChecked();
  expect(await page.evaluate(() => window.__frost!.quality())).toBe('low');
  const volume = page.getByRole('slider', { name: 'Sound volume' });
  await volume.press('End');
  await expect(volume).toHaveValue('1');
  await expect.poll(() => audioTargets(page)).toContain(0.95);
  await page.getByRole('checkbox', { name: 'Mute sound' }).check();
  await expect.poll(() => audioTargets(page)).toContain(0);
  await page.getByRole('checkbox', { name: 'Mute sound' }).uncheck();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(pause).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pause).toBeHidden();

  await lock();
  await page.keyboard.down('w');
  try {
    await expect.poll(async () => (await motion(page)).speed).toBeGreaterThan(1);
    // Headless Chrome can deliver Esc through the page, so also exercise lock loss without a keydown.
    await page.evaluate(() => document.exitPointerLock());
    await expect(pause).toBeVisible();
    const stopped = await position(page);
    await pause.getByRole('button', { name: 'Resume' }).click();
    await expect(pause).toBeHidden();
    const resumed = await page.evaluate(async () => {
      for (let frame = 0; frame < 5; frame++) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
      return window.__frost!.playerPosition();
    });
    expect(horizontalDistance(stopped, resumed)).toBeLessThan(0.03);
  } finally {
    await page.keyboard.up('w');
  }
});

test('walks into the bakery, melts a little by waiting, and freezes again outside', async ({ page }) => {
  await watchAudio(page);
  let releaseBakery!: () => void;
  const bakeryDownload = new Promise<void>((resolve) => { releaseBakery = resolve; });
  await page.route('**/assets/bakery-*.js', async (route) => {
    await bakeryDownload;
    await route.continue();
  });
  const inside = () => page.evaluate(() => (window.__frost as GameDebug).interiorState());
  const pass = (seconds: number) => page.evaluate((s) => (window.__frost as GameDebug).passTime(s), seconds);
  const prompt = (text: string) => page.getByText(text, { exact: true });
  const fade = page.locator('.fl-fade');
  // Two metres out in the street from the bakery door, facing it.
  const door: Vec3 = [-5.71, 0, 87.17];
  const facing = 1.863;
  // Where Pip comes out again: a step past the lamp post.
  const doorstep: Vec3 = [door[0] + Math.sin(facing), 0, door[2] + Math.cos(facing)];
  try {
    await newGame(page, false);
    await page.evaluate(({ door, facing }) => {
      window.__frost!.teleport([door[0] + Math.sin(facing) * 2, door[1], door[2] + Math.cos(facing) * 2], facing + Math.PI);
    }, { door, facing });
    await page.keyboard.down('w');
    try {
      await expect(prompt('Go into the bakery')).toBeVisible();
    } finally {
      await page.keyboard.up('w');
    }

    await page.keyboard.press('e');
    await expect.poll(() => page.locator('.fl-gold').evaluate((veil) => Number(getComputedStyle(veil).opacity))).toBeCloseTo(0.62, 3);
    expect((await inside()).id).toBeNull();
  } finally {
    releaseBakery();
  }
  await expect.poll(async () => (await inside()).id).toBe('bakery');
  await expect(page.locator('.fl-gold')).toBeHidden();
  await expect(fade).toBeHidden();
  await expect.poll(() => heard(page, 'shopBell')).toBeGreaterThan(0);
  expect((await inside()).melt).toBe(0);
  await pass(45);
  const warm = (await inside()).melt;
  expect(warm).toBeGreaterThan(0.2);
  await expect(page.getByText('Pip is getting a little soft.')).toBeVisible();
  await expect.poll(async () => (await inside()).melt).toBeGreaterThan(warm);
  // The saved street position is the fallback for a build without the room.
  await page.keyboard.press('Escape');
  await expect(pause(page)).toBeVisible();
  const insidePosition = await position(page);
  const stored = await page.evaluate(() => window.__frost!.save().position);
  expect(horizontalDistance(stored, doorstep)).toBeLessThan(0.1);
  await page.reload({ waitUntil: 'commit' });
  await expect(menu(page)).toBeVisible({ timeout: 32_000 });
  await menu(page).getByRole('button', { name: 'Continue' }).click();
  await expect.poll(async () => (await inside()).id).toBe('bakery');
  await expect.poll(async () => horizontalDistance(await position(page), insidePosition)).toBeLessThan(0.3);
  await pass(45);

  // Turn round and walk back to the door.
  await page.keyboard.down('s');
  try {
    await expect(prompt('Go outside')).toBeVisible();
  } finally {
    await page.keyboard.up('s');
  }
  await page.keyboard.press('e');
  await expect.poll(async () => (await inside()).id).toBeNull();
  await expect(fade).toBeHidden();
  // The room is left halfway through the walk, so Pip still has some steps to go.
  await expect.poll(async () => horizontalDistance(await position(page), doorstep)).toBeLessThan(0.3);
  const left = (await inside()).melt;
  await expect.poll(async () => (await inside()).melt).toBeLessThan(left);
  await pass(15);
  expect((await inside()).melt).toBe(0);
  await expect.poll(() => heard(page, 'frost')).toBeGreaterThan(0);
});

test('exposes an indoor named view on direct navigation', async ({ page }) => {
  await page.goto('/?view=bakery-inside&quality=low&freeze=1', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__frost, null, { timeout: 32_000 });
  await page.evaluate(() => window.__frost!.ready);
  expect(await page.evaluate(() => (window.__frost as GameDebug).interiorState().id)).toBe('bakery');
  expect(await page.evaluate(() => window.__frost!.views())).toContain('christmas-inside');
});

async function approach(page: Page, id: string, distance = 1.4) {
  await page.evaluate(({ id, distance }) => {
    const game = window.__frost as GameDebug;
    const [x, y, z] = game.snowfolkPosition(id)!;
    // Both actors' routes stay open on the street side of their starting positions.
    const east = id === 'baker';
    game.teleport(east ? [x + distance, y, z] : [x, y, z + distance], east ? -Math.PI / 2 : Math.PI);
  }, { id, distance });
}

async function talkTo(page: Page, name: string) {
  await expect(page.getByText(`Talk to ${name}`, { exact: true })).toBeVisible();
  await page.keyboard.press('e');
  const dialogue = page.getByRole('dialog', { name });
  await expect(dialogue).toBeVisible();
  return dialogue;
}

test('reads every line of the baker conversation with real input and dialogue sound', async ({ page }) => {
  await watchAudio(page);
  await newGame(page);
  await approach(page, 'baker');
  const talk = await talkTo(page, 'Baker Crumble');
  for (const [index, text] of ['Oh! A customer.', 'No? Good.', 'I am Crumble.'].entries()) {
    await expect(talk.locator('.fl-sr')).toContainText(text);
    if (index === 0) await expect.poll(() => heard(page, 'mumble')).toBeGreaterThan(0);
    await expect(talk.locator('.fl-talk-more')).toHaveClass(/is-ready/);
    if (index === 0) await page.mouse.click(100, 100);
    else await page.keyboard.press('e');
  }
  await expect(talk).toBeHidden();
  expect((await shots(page)).throws).toBe(0);
});

test('finishes the mayor briefing and continues with the chapter unlocked after reload', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await newGame(page);
  await approach(page, 'mayor');
  const talk = await talkTo(page, 'Mayor Marzipan');
  for (const line of ['Oh, Pip!', 'burst into five pieces', 'ribbon-cutting', 'all need help', 'Splendid.']) {
    await expect(talk.locator('.fl-sr')).toContainText(line);
    await page.keyboard.press('e');
  }
  await expect(talk).toBeHidden();
  const progress = () => page.evaluate(() => window.__frost!.save().quests.parcels);
  await expect.poll(async () => (await progress()).status).toBe('available');
  const unlocked = await progress();
  await page.reload();
  await menu(page).getByRole('button', { name: 'Continue' }).click();
  await expect(menu(page)).toBeHidden();
  expect(await progress()).toEqual(unlocked);
  // Continue may still wait on the loading screen for the last details of the city.
  await page.evaluate(() => window.__frost!.ready);
  await page.keyboard.press('j');
  await expect(page.getByRole('button', { name: /The Missing Parcels.*waiting for you/ })).toBeVisible();
});

test('opens the journal by key, changes chapter by mouse and closes back to play', async ({ page }) => {
  await newGame(page);
  await page.keyboard.press('j');
  const journal = page.getByRole('dialog', { name: 'Pip’s journal' });
  await expect(journal).toBeVisible();
  await journal.getByRole('button', { name: /Snowball Champion/ }).click();
  await expect(journal.getByRole('heading', { name: 'Snowball Champion' })).toBeVisible();
  await journal.getByRole('button', { name: 'Close the book' }).click();
  await expect(journal).toBeHidden();
  await expect(pause(page)).toBeHidden();
  await expect(page.locator('#scene')).toBeFocused();
});

test('aims and lands snowballs with both mouse modes and reserves the capture click', async ({ page }) => {
  await watchAudio(page);
  await newGame(page);
  // Mrs. Plum shops at the bread stand, and her way home crosses the line of the throw.
  await page.waitForFunction(() => {
    const game = window.__frost as GameDebug;
    const [x, , z] = game.snowfolkPosition('plum')!;
    const [bakerX, , bakerZ] = game.snowfolkPosition('baker')!;
    return Math.hypot(x - bakerX, z - bakerZ) > 3.5;
  });
  await approach(page, 'baker', 3);
  // Capture can fail in Chrome during a lock transition. The release must
  // still throw, even when it relies on the window's pointerup event.
  await page.locator('#scene').evaluate((canvas) => {
    const element = canvas as HTMLCanvasElement;
    const capture = element.setPointerCapture;
    element.setPointerCapture = () => {
      element.setPointerCapture = capture;
      throw new DOMException('Pointer retired', 'InvalidStateError');
    };
  });
  // Hold at the projected centre of the baker while the mouse is free.
  await page.mouse.move(400, 236);
  await page.mouse.down();
  // The stationary hold crosses the game's 180 ms aim threshold.
  await page.waitForTimeout(230);
  await page.mouse.up();
  await expect.poll(() => shots(page)).toMatchObject({ throws: 1, hits: 1, target: 'baker' });
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
  await expect.poll(() => heard(page, 'scarf')).toBeGreaterThan(0);

  await page.mouse.click(400, 225);
  await page.waitForFunction(() => document.pointerLockElement?.id === 'scene');
  expect((await shots(page)).throws).toBe(1);
  await page.evaluate(() => window.__frost!.teleport([0, 0, -9.6], 0));
  await page.mouse.click(400, 225);
  await expect.poll(() => shots(page)).toMatchObject({ throws: 2, hits: 2, target: null });
  const [, y, z] = (await shots(page)).position!;
  expect(y).toBeGreaterThan(0.3);
  // The fence or the trunk of the Great Tree, both ahead of Pip.
  expect(z).toBeGreaterThan(-9.2);
  expect(z).toBeLessThan(-4);

  await page.keyboard.press('Escape');
  await expect(pause(page)).toBeVisible();
  await page.waitForFunction(() => document.pointerLockElement === null);
  await pause(page).getByRole('button', { name: 'Resume' }).click();
  await page.evaluate(() => window.__frost!.showView('square-south'));
  await page.mouse.click(400, 225);
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
  expect((await shots(page)).throws).toBe(2);
});

test('restoring Star Square raises the intensity of the rendered lamps', async ({ page }) => {
  await newGame(page);
  await page.keyboard.press('j');
  await expect(page.getByRole('dialog', { name: 'Pip’s journal' })).toBeVisible();
  await page.keyboard.press('Escape');
  const light = (value: number) => page.evaluate(async (restoration) => {
    const game = window.__frost as GameDebug;
    // Both bulbs of this double lamp are dormant before restoration.
    game.setCamera([1, 2.8, -24.5], [0, 2.6, -21]);
    game.freeze(1);
    game.setRestoration('square', restoration);
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return game.lampIntensity(0, -21);
  }, value);
  const dim = await light(0);
  expect(dim).toBe(0);
  expect(await light(1)).toBeGreaterThan(0);
});

/** A journey one step from its end: everything done but setting the star on the tree, with Pip standing below it. */
function eveOfTheEnding() {
  const save = newSave();
  const talk = (npc: string): StoryEvent => ({ on: 'talk', npc });
  const use = (id: string): StoryEvent => ({ on: 'interact', id });
  const act = (activity: 'lightPuzzle' | 'snowballRange' | 'iceTrail' | 'beacons'): StoryEvent => ({ on: 'activity', activity });
  for (const event of [
    talk('mayor'), talk('clove'), use('parcel.sled'), use('door.holly'), use('parcel.musicbox'), use('door.bell'), use('parcel.cat'), use('door.candle'), talk('clove'),
    talk('bram'), act('lightPuzzle'), talk('bram'), talk('juniper'), act('snowballRange'), talk('juniper'), talk('nettle'), act('iceTrail'), use('ice.fragment'),
    talk('mayor'), use('flame.lantern'), act('beacons'), use('fragment.hill'),
  ]) save.quests = advance(save, event).story!;
  save.position = [0, 0, 5.6];
  return JSON.stringify(save);
}

test('sets the star, skips the ending, keeps playing and comes back to the finished city', async ({ page }) => {
  await page.addInitScript((save) => {
    if (!localStorage.getItem('frostlight.save')) localStorage.setItem('frostlight.save', save);
  }, eveOfTheEnding());
  await page.goto('/?quality=low&debug', { waitUntil: 'commit' });
  await menu(page).getByRole('button', { name: 'Continue' }).click({ timeout: 32_000 });
  await page.evaluate(() => window.__frost!.ready);
  await expect(page.getByText('Set the star on the Great Tree')).toBeVisible();
  await page.keyboard.press('e');

  const finale = () => page.evaluate(() => (window.__frost as GameDebug).finaleState().screen);
  await expect(page.getByText('to skip')).toBeVisible();
  expect(await finale()).toBe('scene');
  await page.keyboard.down('Escape');
  const end = page.getByRole('dialog', { name: 'The End' });
  await expect(end).toBeVisible();
  await page.keyboard.up('Escape');
  await expect(end.getByRole('button', { name: 'Keep playing' })).toBeFocused();
  await expect(end.getByText('0 of 12')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(end.getByRole('button', { name: 'Title screen' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(end).toBeHidden();
  expect(await finale()).toBe('none');
  await expect.poll(async () => (await motion(page)).grounded).toBe(true);
  await page.keyboard.down('s');
  await expect.poll(async () => (await motion(page)).speed).toBeGreaterThan(0.5);
  await page.keyboard.up('s');

  await page.reload();
  await menu(page).getByRole('button', { name: 'Continue' }).click({ timeout: 32_000 });
  await expect(page.getByText('The star is home')).toBeVisible();
  await expect(page.getByText('Set the star on the Great Tree')).toBeHidden();
  expect(await finale()).toBe('none');
  expect(await page.evaluate(() => window.__frost!.save().finished)).toBe(true);
});

test('three returns to the menu and fresh starts keep renderer memory stable', async ({ page }) => {
  await newGame(page);
  const counts = () => page.evaluate(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return (window.__frost as GameDebug).rendererMemory();
  });
  const initial = await counts();
  expect(initial.geometries).toBeGreaterThan(0);
  for (let restart = 0; restart < 3; restart++) {
    await page.keyboard.press('Escape');
    await pause(page).getByRole('button', { name: 'Return to main menu' }).click();
    await menu(page).getByRole('button', { name: 'New game' }).click();
    await page.getByRole('button', { name: 'Start anew' }).click();
    await expect(menu(page)).toBeHidden();
    expect(await counts()).toEqual(initial);
  }
});

async function enterPreparedGame(page: Page, at: Vec3) {
  const save = newSave();
  save.quests = advance(save, { on: 'talk', npc: 'mayor' }).story!;
  save.position = at;
  await page.addInitScript((data) => {
    if (!localStorage.getItem('frostlight.save')) localStorage.setItem('frostlight.save', JSON.stringify(data));
  }, save);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?quality=low&debug', { waitUntil: 'commit' });
  await continuePreparedGame(page);
}

async function continuePreparedGame(page: Page) {
  await menu(page).getByRole('button', { name: 'Continue' }).click({ timeout: 45_000 });
  await expect(menu(page)).toBeHidden();
  await expect.poll(async () => (await motion(page)).grounded, { timeout: 20_000 }).toBe(true);
}

async function marketWaypoint(page: Page, at: Vec3, heading: number) {
  await page.evaluate(({ at, heading }) => window.__frost!.teleport(at, heading), { at, heading });
}

async function marketTalk(page: Page, name: string) {
  await finishTalk(page, name, 2);
}

async function finishTalk(page: Page, name: string, lines: number) {
  const card = await talkTo(page, name);
  for (let i = 0; i < lines; i++) {
    await expect(card.locator('.fl-talk-more')).toHaveClass(/is-ready/);
    await page.keyboard.press('e');
  }
  await expect(card).toBeHidden();
  // The dialogue stage restores the controls and heading on the next game frame.
  await gameFrame(page);
}

async function gameFrame(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

async function useMarketPrompt(page: Page, title: string) {
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await page.keyboard.press('e');
  await gameFrame(page);
}

async function runMarketLeg(page: Page, x: number, z: number) {
  const at = await position(page);
  // Set just the heading for this leg. The keyboard covers the whole distance.
  await marketWaypoint(page, at, Math.atan2(x - at[0], z - at[2]));
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(([x, z]) => {
      const [px, , pz] = window.__frost!.playerPosition();
      return Math.hypot(px - x, pz - z) < 0.6;
    }, [x, z], { timeout: 14_000, polling: 'raf' });
  } catch (error) {
    throw new Error(`Could not run from ${at} to ${x},${z}. Stopped at ${await position(page)}.`, { cause: error });
  } finally {
    await page.keyboard.up('w');
    await page.keyboard.up('Shift');
  }
}

const marketQuest = (page: Page, id: QuestId) =>
  page.evaluate((id) => window.__frost!.save().quests[id], id);

test('skates Nettle’s trail, resumes the saved trace and lifts the Mirror Lake fragment', async ({ page }) => {
  test.setTimeout(110_000);
  await watchAudio(page);
  const [deckX, deckZ] = pier(1, 2.2);
  const [startX, startZ] = pier(0, 13);
  const pattern = lakeTrailPattern([startX, 0, startZ], HUT.ry);
  await enterPreparedGame(page, [deckX, 0.16, deckZ]);
  // The deck stays walkable while Nettle tells Pip about the glow.
  expect((await motion(page)).skating).toBe(false);
  await marketTalk(page, 'Nettle');
  await expect.poll(async () => (await marketQuest(page, 'ice')).step).toBe(1);
  const [pierX, pierZ] = pier(0, 2.8);
  await runMarketLeg(page, pierX, pierZ);
  await runMarketLeg(page, startX, startZ);
  expect((await motion(page)).skating).toBe(true);
  const released = await position(page);
  await expect.poll(async () => horizontalDistance(await position(page), released)).toBeGreaterThan(0.35);
  await expect.poll(() => heard(page, 'ice')).toBeGreaterThan(0);

  const follow = async (from: number, to: number) => {
    for (const [x, , z] of pattern.slice(from, to)) await runMarketLeg(page, x, z);
  };
  await follow(2, 5);
  await page.keyboard.press('Escape');
  await expect(pause(page)).toBeVisible();
  const saved = await marketQuest(page, 'ice');
  const count = Object.keys(saved.flags).find((key) => key.startsWith('lk3.trace.'));
  expect(Number(count?.split('.').at(-1))).toBeGreaterThan(3);
  const before = await position(page);
  await page.reload({ waitUntil: 'commit' });
  await continuePreparedGame(page);
  expect(horizontalDistance(await position(page), before)).toBeLessThan(0.3);
  expect((await marketQuest(page, 'ice')).flags[count!]).toBe(true);
  await follow(5, pattern.length);
  await expect.poll(async () => (await marketQuest(page, 'ice')).step).toBe(2);
  await useMarketPrompt(page, 'Lift the fragment');
  await expect.poll(async () => (await marketQuest(page, 'ice')).status).toBe('done');
  await expect(page.locator('[data-counter=fragments] b')).toHaveText('1');
  await expect.poll(() => heard(page, 'fragment')).toBeGreaterThan(0);
  await expect.poll(() => heard(page, 'restoration')).toBeGreaterThan(0);
});

async function atSpot(page: Page, id: string, district = laneFacts) {
  const { position: [x, y, z], facing } = district.spots.find((spot) => spot.id === id)!;
  await marketWaypoint(page, [x, y, z], facing);
}

async function climbCatRoof(page: Page) {
  const cat = LANE_HOMES.find((lot) => lot.id === 'cat')!;
  const [startX, startZ] = homePoint(cat, 7.9, 0.72);
  const climbHeading = cat.ry - Math.PI / 2;
  await marketWaypoint(page, [startX, groundHeight(startX, startZ), startZ], climbHeading);
  await expect.poll(async () => (await motion(page)).grounded).toBe(true);
  for (const [across, rise] of [[6.95, 0.72], [5.98, 1.4], [4.93, 2.06], [doorX(cat) + 1.2, 2.8]]) {
    const [targetX, targetZ] = homePoint(cat, across, 0.72);
    await page.keyboard.down('w');
    await page.keyboard.down('Space');
    try {
      await page.waitForFunction(([x, y, z]) => {
        const [px, py, pz] = window.__frost!.playerPosition();
        return py > y && Math.hypot(x - px, z - pz) < 0.2;
      }, [targetX, cat.y + rise - 0.05, targetZ]);
    } finally {
      await page.keyboard.up('Space');
      await page.keyboard.up('w');
    }
    await expect.poll(async () => (await motion(page)).grounded).toBe(true);
    await expect.poll(async () => (await position(page))[1]).toBeCloseTo(cat.y + rise, 1);
  }
}

test('finds and delivers Clove’s missing parcels across a save and reload', async ({ page }) => {
  test.setTimeout(110_000);
  await watchAudio(page);
  const prompt = (title: string) => page.getByText(title, { exact: true });
  const progress = () => page.evaluate(() => window.__frost!.save().quests.parcels);
  const clove = 'Postmistress Clove';
  const finishTalk = async (card: ReturnType<Page['getByRole']>, lines: number) => {
    for (let i = 0; i < lines; i++) {
      await expect(card.locator('.fl-talk-more')).toHaveClass(/is-ready/);
      await page.keyboard.press('e');
    }
    await expect(card).toBeHidden();
    // Let the dialogue camera restore the walking heading before setting a waypoint.
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  };
  const deliver = async (door: string) => {
    await atSpot(page, `door.${door}`);
    await useMarketPrompt(page, 'Deliver the parcel');
  };

  const [x, y, z] = laneFacts.spots.find((item) => item.id === 'npc.clove')!.position;
  await enterPreparedGame(page, [x, y, z + 1.25]);
  const request = await talkTo(page, clove);
  await expect(request.locator('.fl-sr')).toContainText('Three parcels, gone.');
  await finishTalk(request, 3);
  await expect.poll(async () => (await progress()).step).toBe(1);

  await atSpot(page, 'clue.sledTracks');
  await runMarketLeg(page, -67, -9.6);
  await runMarketLeg(page, -69.6, -12.9);
  await useMarketPrompt(page, 'Pick up the parcel');
  await deliver('holly');
  await expect.poll(async () => (await progress()).flags['deliver.sled.1']).toBe(true);

  await atSpot(page, 'clue.musicbox');
  await expect.poll(() => page.evaluate(() => window.audioProbe.music.at(-1))).toBeLessThan(0.1);
  await useMarketPrompt(page, 'Pick up the humming parcel');
  await expect.poll(async () => (await progress()).flags['deliver.musicbox.0']).toBe(true);
  await expect.poll(() => page.evaluate(() => window.audioProbe.music.at(-1))).toBeGreaterThan(0.1);
  const before = await progress();
  await page.keyboard.press('Escape');
  await expect(pause(page)).toBeVisible();
  await page.reload({ waitUntil: 'commit' });
  await continuePreparedGame(page);
  expect(await progress()).toEqual(before);
  await expect(prompt('Pick up the humming parcel')).toBeHidden();
  await deliver('bell');

  await atSpot(page, 'clue.cat');
  await expect(prompt('Ask the cat for the parcel')).toBeHidden();
  await climbCatRoof(page);
  await useMarketPrompt(page, 'Ask the cat for the parcel');
  await deliver('candle');
  await expect.poll(async () => (await progress()).step).toBe(2);

  await approach(page, 'clove', 1.3);
  await finishTalk(await talkTo(page, clove), 2);
  await expect.poll(async () => (await progress()).status).toBe('done');
  await expect(page.locator('[data-counter=fragments] b')).toHaveText('1');
  await expect.poll(() => heard(page, 'fragment')).toBeGreaterThan(0);
  await expect.poll(() => heard(page, 'restoration')).toBeGreaterThan(0);
});

test('walks through the east arch, rides and saves safely from the carousel', async ({ page }) => {
  test.setTimeout(110_000);
  const entry: Vec3 = [CAROUSEL.x - CAROUSEL.base - 0.75, 0, CAROUSEL.z + 0.9];
  await enterPreparedGame(page, [28, 0, 0]);
  // Continue faces north. Hold the sideways key to keep the direction east without auto-alignment.
  await page.keyboard.down('Shift');
  await page.keyboard.down('d');
  try {
    await page.waitForFunction((x) => window.__frost!.playerPosition()[0] > x, entry[0] - 0.7,
      { timeout: 20_000, polling: 'raf' });
  } finally {
    await page.keyboard.up('d');
    await page.keyboard.up('Shift');
  }
  await useMarketPrompt(page, 'Ride the carousel');
  await expect(page.getByText('Hop off the carousel')).toBeVisible();
  const board = await position(page);
  expect(board[1]).toBeGreaterThan(1.5);
  await page.waitForFunction((p) => Math.hypot(window.__frost!.playerPosition()[0] - p[0],
    window.__frost!.playerPosition()[2] - p[2]) > 0.6, board);
  await page.mouse.move(400, 225);
  await page.mouse.down();
  await page.mouse.move(560, 260, { steps: 4 });
  await page.mouse.up();
  await useMarketPrompt(page, 'Hop off the carousel');
  await expect.poll(async () => horizontalDistance(await position(page), entry)).toBeLessThan(0.8);
  await useMarketPrompt(page, 'Ride the carousel');
  await expect(page.getByText('Hop off the carousel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pause(page)).toBeVisible();
  expect(horizontalDistance(await page.evaluate(() => window.__frost!.save().position), entry)).toBeLessThan(0.8);
  await page.reload({ waitUntil: 'commit' });
  await continuePreparedGame(page);
  expect(horizontalDistance(await position(page), entry)).toBeLessThan(0.8);
  await expect(page.getByText('Ride the carousel', { exact: true })).toBeVisible();
  for (const [x, z] of [[70.45, 5.15], [75.4, 7.2], [80.35, 5.15], [82.4, 0.2], [80.35, -4.75],
    [75.4, -6.8], [70.45, -4.75], [68.4, 0.2], [28, 0]]) await runMarketLeg(page, x, z);
  // The house gaps at the east edge are closed by the snow-capped walls.
  for (const z of [-3.4, 6.7]) {
    await marketWaypoint(page, [95.3, 0, z], Math.PI / 2);
    await page.keyboard.down('Shift');
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(() => window.__frost!.playerPosition()[0] > 97
        && window.__frost!.playerMotion().speed < 0.1);
      expect((await position(page))[0]).toBeLessThan(98);
    } finally {
      await page.keyboard.up('w');
      await page.keyboard.up('Shift');
    }
  }
});

test('mends Bram’s real circuit, resumes a turned lantern and restores the market', async ({ page }) => {
  test.setTimeout(110_000);
  await enterPreparedGame(page, [82, 0, -12.4]);
  await marketTalk(page, 'Tinker Bram');
  expect((await marketQuest(page, 'market')).step).toBe(1);
  await marketWaypoint(page, [85.85, 0, -12.65], -Math.PI / 2);
  await useMarketPrompt(page, 'Start the lantern circuit');
  const layout = generateLightPuzzle(createRandom(1224)('market:lantern-grid'), [84.8, 0, -10.6]);
  const turn = async (index: number, count: number) => {
    const [x, y, z] = layout.nodes[index].position;
    await marketWaypoint(page, [x, y, z + 0.85], Math.PI);
    for (let i = 0; i < count; i++) await useMarketPrompt(page, 'Turn lantern');
  };
  await turn(1, 1);
  await page.keyboard.press('Escape');
  await expect(pause(page)).toBeVisible();
  const checkpoint = Object.keys((await marketQuest(page, 'market')).flags).find((key) => key.startsWith('mm3.v1.'));
  expect(checkpoint).toContain(`mm3.v1.0${(layout.nodes[1].initialTurn + 1) % 4}`);
  await page.reload({ waitUntil: 'commit' });
  await continuePreparedGame(page);
  await expect(page.getByText('Turn lantern', { exact: true })).toBeVisible();
  for (let i = 1; i <= 6; i++) {
    const before = layout.nodes[i].initialTurn + Number(i === 1);
    await turn(i, (4 - before % 4) % 4);
  }
  await expect.poll(async () => (await marketQuest(page, 'market')).step).toBe(2);
  const lamp = () => page.evaluate(() => (window.__frost as GameDebug).lampIntensity(68.2, -8.4));
  const frameLamp = () => page.evaluate(async () => {
    window.__frost!.setCamera([68.2, 2.8, -6.4], [68.2, 2.5, -8.4]);
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  await frameLamp();
  expect(await lamp()).toBe(0);
  await marketWaypoint(page, [82, 0, -12.4], Math.PI / 2);
  await marketTalk(page, 'Tinker Bram');
  await expect.poll(async () => (await marketQuest(page, 'market')).status).toBe('done');
  await frameLamp();
  expect(await lamp()).toBeLessThan(15);
  await expect.poll(lamp, { timeout: 10_000 }).toBeGreaterThan(15);
});

test('throws at Juniper’s real targets, continues mid-range and claims the fragment', async ({ page }) => {
  test.setTimeout(125_000);
  await enterPreparedGame(page, [83.05, 0, 9.4]);
  await marketTalk(page, 'Juniper');
  expect((await marketQuest(page, 'snowballs')).step).toBe(1);
  await marketWaypoint(page, [84.5, 0, 13.2], Math.PI / 2);
  await useMarketPrompt(page, 'Start the snowball range');
  const throwAt = async (x: number, y: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(220);
    await page.mouse.up();
  };
  await throwAt(330, 225);
  await expect.poll(() => shots(page)).toMatchObject({ throws: 1, hits: 1, target: 'market.range.0.0' });
  await page.keyboard.press('Escape');
  await expect(pause(page)).toBeVisible();
  const checkpoint = Object.keys((await marketQuest(page, 'snowballs')).flags).find((key) => key.startsWith('mm3.v1.'));
  expect(checkpoint).toMatch(/^mm3\.v1\.0-\d+-0-1000000$/);
  await page.reload({ waitUntil: 'commit' });
  await continuePreparedGame(page);
  await throwAt(469, 225);
  await expect.poll(() => shots(page)).toMatchObject({ throws: 1, hits: 1, target: 'market.range.0.1' });
  const progress = (done: number) => expect(page.locator('.fl-objective')).toContainText(
    `Play three rounds at the snowball range (${done} of 3)`, { timeout: 20_000 });
  await progress(1);
  await page.waitForTimeout(1450);
  await throwAt(375, 225);
  await expect.poll(async () => (await shots(page)).target).toMatch(/^market\.range\.1\./);
  await progress(2);
  await page.waitForTimeout(4700);
  for (const [index, x] of [288, 400, 503].entries()) {
    await throwAt(x, 225);
    await expect.poll(async () => (await shots(page)).target).toBe(`market.range.2.${index}`);
  }
  await expect.poll(async () => (await marketQuest(page, 'snowballs')).step).toBe(2);
  expect(await page.evaluate(() => window.__frost!.save().unlocked)).toContain('market-champion-mittens');
  await marketWaypoint(page, [83.05, 0, 9.4], Math.PI / 2);
  await marketTalk(page, 'Juniper');
  await expect.poll(async () => (await marketQuest(page, 'snowballs')).status).toBe('done');
});

test('plays all five quests from New Game to the closing screen with real input', async ({ page }) => {
  test.setTimeout(300_000);
  const step = (id: QuestId, value: number) => expect.poll(async () => (await marketQuest(page, id)).step).toBe(value);
  const done = (id: QuestId) => expect.poll(async () => (await marketQuest(page, id)).status).toBe('done');
  const use = (prompt: string) => useMarketPrompt(page, prompt);
  const talk = async (id: string, name: string, lines = 2) => {
    await approach(page, id, 1.25);
    await finishTalk(page, name, lines);
  };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await newGame(page);
  await talk('mayor', 'Mayor Marzipan', 5);
  await expect.poll(async () => (await marketQuest(page, 'parcels')).status).toBe('available');

  await test.step('Deliver Clove’s parcels', async () => {
    await talk('clove', 'Postmistress Clove', 3);
    await atSpot(page, 'clue.sledTracks');
    await runMarketLeg(page, -67, -9.6);
    await runMarketLeg(page, -69.6, -12.9);
    await use('Pick up the parcel');
    await atSpot(page, 'door.holly');
    await use('Deliver the parcel');

    await atSpot(page, 'clue.musicbox');
    await use('Pick up the humming parcel');
    await atSpot(page, 'door.bell');
    await use('Deliver the parcel');

    await climbCatRoof(page);
    await use('Ask the cat for the parcel');
    await atSpot(page, 'door.candle');
    await use('Deliver the parcel');
    await step('parcels', 2);
    await talk('clove', 'Postmistress Clove');
    await done('parcels');
  });

  await test.step('Solve Bram’s lantern circuit', async () => {
    await marketWaypoint(page, [82, 0, -12.4], Math.PI / 2);
    await marketTalk(page, 'Tinker Bram');
    await marketWaypoint(page, [85.85, 0, -12.65], -Math.PI / 2);
    await use('Start the lantern circuit');
    const layout = generateLightPuzzle(createRandom(1224)('market:lantern-grid'), [84.8, 0, -10.6]);
    for (const { kind, initialTurn, position: [x, y, z] } of layout.nodes) {
      if (kind !== 'junction' || initialTurn === 0) continue;
      await marketWaypoint(page, [x, y, z + 0.85], Math.PI);
      for (let turn = initialTurn; turn < 4; turn++) await use('Turn lantern');
    }
    await step('market', 2);
    await marketWaypoint(page, [82, 0, -12.4], Math.PI / 2);
    await marketTalk(page, 'Tinker Bram');
    await done('market');
  });

  await test.step('Play all three of Juniper’s rounds', async () => {
    await marketWaypoint(page, [83.05, 0, 9.4], Math.PI / 2);
    await marketTalk(page, 'Juniper');
    await marketWaypoint(page, [84.5, 0, 13.2], Math.PI / 2);
    await use('Start the snowball range');
    for (let round = 0; round < 3; round++) {
      await expect(page.locator('.fl-objective')).toContainText(`(${round} of 3)`, { timeout: 20_000 });
      if (round > 0) await page.waitForTimeout(round === 1 ? 1450 : 3500);
      await page.mouse.move(round === 0 ? 330 : 400, 225);
      await page.mouse.down();
      await page.waitForTimeout(220);
      await page.mouse.up();
      await expect.poll(async () => (await shots(page)).throws).toBe(round + 1);
    }
    await expect.poll(async () => (await marketQuest(page, 'snowballs')).step, { timeout: 20_000 }).toBe(2);
    await marketWaypoint(page, [83.05, 0, 9.4], Math.PI / 2);
    await marketTalk(page, 'Juniper');
    await done('snowballs');
  });

  await test.step('Skate Nettle’s trail and lift the fragment', async () => {
    const [deckX, deckZ] = pier(1, 2.2);
    const [startX, startZ] = pier(0, 13);
    await marketWaypoint(page, [deckX, 0.16, deckZ], HUT.ry);
    await marketTalk(page, 'Nettle');
    await step('ice', 1);
    await runMarketLeg(page, ...pier(0, 2.8));
    await runMarketLeg(page, startX, startZ);
    for (const [x, , z] of lakeTrailPattern([startX, 0, startZ], HUT.ry).slice(2)) await runMarketLeg(page, x, z);
    await step('ice', 2);
    await use('Lift the fragment');
    await done('ice');
  });

  const star = () => marketQuest(page, 'star');
  async function continueStar(reload = false) {
    const before = await star();
    const at = await position(page);
    await page.keyboard.press('Escape');
    await expect(pause(page)).toBeVisible();
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).quests.star, SAVE_KEY);
    expect(stored).toEqual(before);
    if (reload) await page.reload({ waitUntil: 'commit' });
    else await pause(page).getByRole('button', { name: 'Return to main menu' }).click();
    await continuePreparedGame(page);
    expect(await star()).toEqual(before);
    expect(horizontalDistance(await position(page), at)).toBeLessThan(0.35);
  }

  await test.step('Carry the flame up the hill, relighting the four beacons across saves', async () => {
    expect((await star()).status).toBe('available');
    await continueStar();
    await talk('mayor', 'Mayor Marzipan', 3);
    await step('star', 1);
    await continueStar();
    await atSpot(page, 'flame.lantern', hillFacts);
    await use('Take a flame');
    await step('star', 2);
    await continueStar();
    await expect(page.locator('.fl-objective')).toContainText('(0 of 4)');
    for (const [x, z] of STAIRS.slice(2)) await runMarketLeg(page, x, z);
    expect((await position(page))[1]).toBeCloseTo(14, 0);
    await page.screenshot({ path: test.info().outputPath('carrying-flame.jpg') });

    for (const [index, angle] of [322, 80, 150, 256].entries()) {
      const [x, z] = rim(angle, Math.hypot(BEACONS[index][0] + 70, BEACONS[index][1] + 97) - 1.45);
      await marketWaypoint(page, [x, 14, z], angle * Math.PI / 180);
      await use('Light beacon');
      if (index < 3) {
        await expect(page.locator('.fl-objective')).toContainText(`(${index + 1} of 4)`);
        if (index === 0) await page.screenshot({ path: test.info().outputPath('first-beacon.jpg') });
        await continueStar(index === 1);
        await expect(page.locator('.fl-objective')).toContainText(`(${index + 1} of 4)`);
        await expect(page.getByText('Light beacon', { exact: true })).toBeHidden();
      }
    }
    await step('star', 3);
    await page.waitForTimeout(2_400);
    await page.screenshot({ path: test.info().outputPath('beacon-handoff.jpg') });
    await continueStar();
    const fragment = hillFacts.spots.find(({ id }) => id === 'fragment.hill')!;
    const [x, y, z] = fragment.position;
    await marketWaypoint(page, [x - 1.4, y, z - 0.45], fragment.facing);
    await expect(page.getByText('Take the last fragment', { exact: true })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath('hill-fragment.jpg') });
    await use('Take the last fragment');
    await step('star', 4);
    await expect(page.locator('[data-counter=fragments] b')).toHaveText('5');
    await continueStar();
  });

  await test.step('Return the star to the Great Tree, watch the ending and keep playing', async () => {
    for (const [x, z] of [[-66, -90], [-72, -91], ...STAIRS.slice().reverse()]) await runMarketLeg(page, x, z);
    expect((await position(page))[1]).toBeCloseTo(4, 0);
    const throughLane = [...LANE.slice(0, 21)].reverse();
    for (const [x, z] of [...throughLane, [-22, 0], [-16.5, 0], [-14.3, 8.25], [-8.25, 14.3], [0, 16.5], [0, 5.6]]) {
      await runMarketLeg(page, x, z);
    }
    await use('Set the star on the Great Tree');
    await done('star');
    const end = page.getByRole('dialog', { name: 'The End' });
    await expect(end).toBeVisible({ timeout: 45_000 });
    await page.screenshot({ path: test.info().outputPath('closing-screen.jpg') });
    await end.getByRole('button', { name: 'Keep playing' }).click();
    await expect(end).toBeHidden();
    await expect(page.getByText('The star is home')).toBeVisible();
    await continueStar(true);
    expect(await page.evaluate(() => window.__frost!.save().finished)).toBe(true);
    const [, , z] = await position(page);
    await runMarketLeg(page, 0, z + 2.5);
  });
});
