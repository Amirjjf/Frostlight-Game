import { createRoot } from 'react-dom/client';
import type { GameHandle } from '../contracts';
import { bindGameEvents, gameStore, saveOnPageLeave, watchOtherTabs } from '../state';
import { App } from './App';
import './styles.css';

export interface Ui {
  connect(game: GameHandle): void;
  fail(message: string): void;
  dispose(): void;
}

/** `hidden` keeps the interface out of screenshots of named views. */
export function mountUi(root: HTMLElement, hidden: boolean): Ui {
  const react = createRoot(root);
  const startup = root.ownerDocument?.getElementById('startup');
  const draw = (game: GameHandle | null, error = '') => react.render(hidden && !error ? null : <App game={game} error={error} />);
  draw(null);
  let offs: Array<() => void> = [];
  const disconnect = () => offs.splice(0).forEach((off) => off());
  return {
    connect(game) {
      disconnect();
      if (!hidden) {
        offs = [bindGameEvents(game.events, gameStore), saveOnPageLeave(gameStore), watchOtherTabs(gameStore)];
        // Stored settings reach the camera and renderer here.
        game.applySettings(gameStore.getState().settings);
      }
      draw(game);
    },
    fail(message) {
      disconnect();
      draw(null, message);
      if (startup) startup.hidden = true;
    },
    dispose() {
      disconnect();
      react.unmount();
      if (startup) startup.hidden = true;
    },
  };
}
