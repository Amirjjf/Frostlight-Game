import { Vector3 } from 'three';
import type { GameContext, LampDesc, Player, Snowfolk, System, WorldBuild } from '../contracts';
import { dialogue } from '../npc/dialogue';
import type { Npcs } from '../npc';
import { roster } from '../npc/roster';
import { gameStore } from '../state';
import { HUM } from '../world/lanePlan';
import { CityCues, ListenerSpace, point } from './city';
import { bindSnowballCues, bindStoryCues, DialogueCues, PipCues, type Play, type Point } from './cues';
import { smooth } from './dsp';
import { IndoorCues, type IndoorState } from './indoors';
import { bindInterface } from './interface';
import { Mixer, type AudioSettings } from './mixer';
import { MusicBox } from './music';
import { soundIds, sounds, type SoundId } from './sounds';

export interface AudioSystem extends System {
  applySettings(settings: AudioSettings): void;
}

export function createAudio(
  { camera, events, random, lights }: GameContext,
  world: WorldBuild,
  player: Player & { readonly teleportCount: number },
  pip: Snowfolk,
  npcs: Npcs,
  lamps: readonly LampDesc[],
  indoors: IndoorState,
): AudioSystem {
  const chance = random('audio:variation');
  const listener = new ListenerSpace(camera);
  const parcelHum = world.spots.has('clue.musicbox')
    ? new Vector3(HUM.x, world.groundHeight(HUM.x, HUM.z) + 0.35, HUM.z)
    : null;
  const variants = {} as Record<SoundId, number>;
  for (const id of soundIds) variants[id] = Math.floor(chance() * sounds[id].variants);
  let context: AudioContext | null = null;
  let mixer: Mixer | null = null;
  let music: MusicBox | null = null;
  let settings: AudioSettings = gameStore.getState().settings;
  let hidden = document.hidden;
  let paused = gameStore.getState().phase === 'paused';
  let disposed = false;
  let resuming = false;
  const active = () => {
    const phase = gameStore.getState().phase;
    return phase === 'playing' || phase === 'cinematic';
  };
  const play: Play = (id, gain = 1, at, reach = 16, pitch = 1) => {
    if (!mixer || hidden || settings.muted || settings.volume === 0) return;
    if (paused && sounds[id].bus !== 'interface') return;
    let pan = 0;
    if (at) {
      listener.locate(at, reach);
      gain *= listener.gain;
      if (gain < 0.008) return;
      pan = listener.pan;
    }
    const variable = sounds[id].variants > 1;
    const rate = variable ? pitch * (0.945 + 0.11 * chance()) : pitch;
    const level = variable ? gain * (0.86 + chance() * 0.14) : gain;
    if (mixer.play(id, level, pan, rate, variants[id])) variants[id] = (variants[id] + 1) % sounds[id].variants;
  };

  const city = new CityCues(world, lamps, roster, camera, listener, (district) => lights.getRestoration(district), play, random('audio:city'));
  const room = new IndoorCues(play, random('audio:indoors'));
  const storySpots = new Map<string, Point>();
  for (const [id, spot] of world.spots) storySpots.set(id, point(spot.position));
  const setPaused = (next: boolean) => {
    if (paused === next) return;
    paused = next;
    mixer?.pause(paused);
  };
  const offs = [
    bindStoryCues(events, play, active, (id) => storySpots.get(id),
      (district, seconds, origin) => city.restore(district, seconds, origin), setPaused, player.position),
    bindSnowballCues(events, play, active, (x, z) => world.groundHeight(x, z)),
    gameStore.subscribe((state, before) => {
      if (state.phase === 'menu' && before.phase !== 'menu') {
        city.reset();
        room.reset();
        music?.reset();
      }
    }),
  ];

  const pipCues = new PipCues(play, player.position, (x, z) => world.groundKind(x, z));
  const dialogueCues = new DialogueCues(play, random('audio:dialogue'));
  const speaker = new Vector3();
  const animatePip = pip.update;
  const gesturePip = pip.play;
  const updatePip: Snowfolk['update'] = (dt, time) => {
    animatePip.call(pip, dt, time);
    const look = gameStore.getState().save.look;
    pipCues.update(dt, player.motion, look.height, look.wrap === 'scarf', player.teleportCount, active());
  };
  const playGesture: Snowfolk['play'] = (gesture) => {
    gesturePip.call(pip, gesture);
    pipCues.gesture(gesture, gameStore.getState().save.look.wrap === 'scarf');
  };
  pip.update = updatePip;
  pip.play = playGesture;

  const visibility = () => {
    hidden = document.hidden;
    mixer?.hidden(hidden);
  };
  const unlock = (event: Event) => {
    if (disposed || hidden || !event.isTrusted || resuming || context?.state === 'running') return;
    if (event instanceof KeyboardEvent && event.repeat) return;
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    try {
      context ??= new AudioContext({ latencyHint: 'interactive' });
      // Both creation and resume happen inside the trusted event, before doing any synthesis.
      resuming = true;
      const resumed = context.resume();
      void resumed.catch(() => undefined).finally(() => { resuming = false; });
      mixer ??= new Mixer(context, settings, hidden, paused);
      music ??= new MusicBox(context, mixer.music);
    } catch {
      resuming = false;
      if (context) void context.close().catch(() => undefined);
      context = null;
    }
  };
  const leave = (event: PageTransitionEvent) => { if (!event.persisted) dispose(); };
  function dispose() {
    if (disposed) return;
    disposed = true;
    window.removeEventListener('keydown', unlock, true);
    window.removeEventListener('click', unlock, true);
    window.removeEventListener('pagehide', leave);
    document.removeEventListener('visibilitychange', visibility);
    for (const off of offs) off();
    if (pip.update === updatePip) pip.update = animatePip;
    if (pip.play === playGesture) pip.play = gesturePip;
    city.reset();
    mixer?.dispose();
    mixer = null;
    music = null;
    if (context) void context.close().catch(() => undefined);
    context = null;
  }
  window.addEventListener('keydown', unlock, true);
  window.addEventListener('click', unlock, true);
  window.addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', visibility);
  const ui = document.querySelector<HTMLElement>('#ui');
  if (ui) offs.push(bindInterface(ui, play, () => gameStore.getState().phase));

  return {
    update(dt) {
      if (disposed) return;
      const inGame = active();
      if (mixer && parcelHum) {
        const quest = gameStore.getState().save.quests.parcels;
        const searching = quest.status === 'active' && quest.step === 1 && !quest.flags['deliver.musicbox.0'];
        const gain = searching && inGame && !hidden && indoors.room === null
          ? 1 - smooth((player.position.distanceTo(parcelHum) - 1.2) / 6)
          : 0;
        if (gain > 0) listener.locate(parcelHum, 8);
        mixer.loop('parcelHum', gain, gain > 0 ? listener.pan : 0);
        mixer.duckMusic(0.8 * gain);
      }
      music?.update(inGame && !hidden);
      if (paused || dt <= 0) return;
      city.update(dt, mixer, player.position, player.motion, inGame, indoors.room !== null);
      room.update(dt, indoors, player.position, mixer);
      const from = npcs.speaker;
      if (from && inGame) {
        speaker.set(from.x, from.y + from.height * 0.72, from.z);
        dialogueCues.update(dt, dialogue.store.getState().talk, speaker);
      } else {
        dialogueCues.update(dt, null, speaker);
      }
    },
    applySettings(next) {
      settings = next;
      mixer?.settings(settings);
    },
    dispose,
  };
}
