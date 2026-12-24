import { createRoot } from 'react-dom/client';
import type { GameHandle } from '../contracts';
import { bindGameEvents, gameStore, QUALITY_LEVELS, saveOnPageLeave } from '../state';
import { App } from './App';
import './styles.css';

export interface Ui {
  connect(game: GameHandle): void;
  fail(message: string): void;
}

/** `hidden` keeps the interface out of screenshots of named views. */
export function mountUi(root: HTMLElement, hidden: boolean): Ui {
  const react = createRoot(root);
  const draw = (game: GameHandle | null, error = '') => react.render(hidden && !error ? null : <App game={game} error={error} />);
  draw(null);
  return {
    connect(game) {
      if (!hidden) {
        bindGameEvents(game.events, gameStore);
        saveOnPageLeave(gameStore);
        // Stored settings reach the camera and renderer here. A `?quality=` in the address still wins.
        const settings = gameStore.getState().settings;
        const asked = new URLSearchParams(location.search).get('quality');
        game.applySettings({ ...settings, quality: QUALITY_LEVELS.find((level) => level === asked) ?? settings.quality });
      }
      draw(game);
    },
    fail: (message) => draw(null, message),
  };
}
