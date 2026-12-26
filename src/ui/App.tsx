import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import type { GameHandle, Settings } from '../contracts';
import { dialogue } from '../npc/dialogue';
import { defaultSummary, gameStore } from '../state';
import { FoilDefs } from './art/Ornaments';
import { Dialogue } from './Dialogue';
import { Fade } from './Fade';
import { focusFirst, moveFocus } from './focus';
import { Hud } from './Hud';
import { Journal } from './Journal';
import type { Layer } from './layers';
import { MainMenu } from './MainMenu';
import { ConfirmNewGame, ControlsPage, SettingsPage } from './Pages';
import { createPauseOwner } from './pause';
import { PauseMenu } from './PauseMenu';
import { ErrorScreen, LoadingScreen } from './Screens';

const LOADING_FADE_MS = 900;

export function App({ game, error }: { game: GameHandle | null; error: string }) {
  const still = useStore(gameStore, (state) => state.settings.reducedMotion);
  return (
    <div className={`fl-ui ${still ? 'fl-still' : ''}`}>
      <FoilDefs />
      {error ? <ErrorScreen message={error} /> : <Screens game={game} />}
    </div>
  );
}

function Screens({ game }: { game: GameHandle | null }) {
  const phase = useStore(gameStore, (state) => state.phase);
  const save = useStore(gameStore, (state) => state.save);
  const hasSave = useStore(gameStore, (state) => state.hasSave);
  const saveOk = useStore(gameStore, (state) => state.saveOk);
  const movedOn = useStore(gameStore, (state) => state.movedOn);
  const settings = useStore(gameStore, (state) => state.settings);
  const questSummary = useStore(gameStore, (state) => state.questSummary);
  const talking = useStore(dialogue.store, (state) => state.talk !== null);
  const [layer, setLayer] = useState<Layer | null>(null);
  const [loaded, setLoaded] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const opener = useRef<string | null>(null);
  const layerRef = useRef(layer);
  layerRef.current = layer;
  const pauseRef = useRef<ReturnType<typeof createPauseOwner> | null>(null);

  const open = (next: Layer, from: string) => {
    opener.current = from;
    setLayer(next);
  };
  const close = () => pauseRef.current?.close();

  useEffect(() => {
    if (!game) return;
    const timer = setTimeout(() => setLoaded(true), LOADING_FADE_MS);
    return () => clearTimeout(timer);
  }, [game]);

  // A new phase closes the pages of the old one. The journal opens together with the pause.
  useEffect(() => {
    if (phase === 'paused' && layerRef.current === 'journal') return;
    opener.current = null;
    setLayer(null);
  }, [phase]);

  // Focus follows the top layer, returns to the line that opened a card, and goes back to the game after.
  useLayoutEffect(() => {
    if (!game) return;
    const box = root.current?.querySelector<HTMLElement>('[data-layer]');
    if (!box) {
      document.querySelector<HTMLElement>('#scene')?.focus();
      return;
    }
    const back = !layer && opener.current ? box.querySelector<HTMLElement>(`[data-id="${opener.current}"]`) : null;
    if (back) back.focus();
    else focusFirst(box);
  }, [game, phase, layer]);

  useEffect(() => {
    if (!game) return;
    const pausing = createPauseOwner({
      phase: () => gameStore.getState().phase,
      layer: () => layerRef.current,
      // The ref is set too, so that a second key before the next render sees the change.
      closeLayer: () => setLayer((layerRef.current = null)),
      openJournal: () => setLayer((layerRef.current = 'journal')),
      pause: () => game.pause(),
      resume: () => game.resume(),
      mouseHeld: () => document.pointerLockElement !== null,
      talking: () => dialogue.store.getState().talk !== null,
      now: () => performance.now(),
    });
    pauseRef.current = pausing;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') return pausing.escapeDown(event.repeat);
      if (event.code === 'KeyJ' && !event.ctrlKey && !event.metaKey && !event.altKey) return pausing.journalDown(event.repeat);
      const box = root.current?.querySelector<HTMLElement>('[data-layer]');
      if (!box) return;
      moveFocus(event, box);
      // Space already toggles a checkbox. Enter should too, as it does everywhere else here.
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement && event.target.type === 'checkbox') event.target.click();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === 'Escape') pausing.escapeUp();
    };
    const offPhase = gameStore.subscribe((state, before) => {
      if (state.phase !== before.phase) pausing.phaseChanged(before.phase);
    });
    const offTalk = dialogue.store.subscribe((state, before) => {
      if (state.talk && !before.talk) pausing.conversationStarted();
    });
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKeyUp);
    // With the mouse captured, the browser keeps Esc for itself, so losing the capture is the pause signal.
    document.addEventListener('pointerlockchange', pausing.lockChanged);
    return () => {
      offTalk();
      offPhase();
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKeyUp);
      document.removeEventListener('pointerlockchange', pausing.lockChanged);
    };
  }, [game]);

  if (!game) return <LoadingScreen leaving={false} />;

  const change = (patch: Partial<Settings>) => game.applySettings(gameStore.getState().updateSettings(patch));
  const place = phase === 'menu' ? 'side' : 'centre';
  const inGame = phase === 'playing' || phase === 'paused' || phase === 'cinematic';

  return (
    <div ref={root}>
      {phase === 'menu' && (
        <MainMenu
          hasSave={hasSave}
          saveOk={saveOk}
          movedOn={movedOn}
          covered={layer !== null}
          onContinue={() => game.start(false)}
          onNewGame={() => (hasSave ? open('confirm', 'new') : game.start(true))}
          onSettings={() => open('settings', 'settings')}
          onControls={() => open('controls', 'controls')}
        />
      )}
      {/* Over the game's picture, under its cards, the pause card and its pages. */}
      {inGame && <Fade />}
      {inGame && <Hud visible={phase === 'playing' && !talking} />}
      {phase === 'playing' && <Dialogue />}
      {phase === 'paused' && <div className="fl-scrim" />}
      {phase === 'paused' && !layer && (
        <PauseMenu
          save={save}
          summary={questSummary ?? defaultSummary(save)}
          saveOk={saveOk}
          movedOn={movedOn}
          onResume={() => game.resume()}
          onJournal={() => open('journal', 'journal')}
          onSettings={() => open('settings', 'settings')}
          onControls={() => open('controls', 'controls')}
          onQuit={() => {
            gameStore.getState().autosave();
            game.quitToMenu();
          }}
        />
      )}
      {layer === 'settings' && <SettingsPage settings={settings} onChange={change} place={place} onBack={close} />}
      {layer === 'controls' && <ControlsPage place={place} onBack={close} />}
      {layer === 'journal' && phase === 'paused' && <Journal save={save} onClose={close} />}
      {layer === 'confirm' && phase === 'menu' && <ConfirmNewGame onKeep={close} onReplace={() => game.start(true)} />}
      {!loaded && <LoadingScreen leaving />}
    </div>
  );
}
