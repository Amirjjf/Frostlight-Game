import { createRoot } from 'react-dom/client';
import { useStore } from 'zustand';
import type { GameHandle } from '../contracts';
import { gameStore } from '../state';

export interface Ui {
  connect(game: GameHandle): void;
  fail(message: string): void;
}

// Placeholder interface, replaced by task U1.
function App({ game, error }: { game: GameHandle | null; error: string }) {
  const phase = useStore(gameStore, (state) => state.phase);
  if (error) return <p style={{ color: 'white' }}>{error}</p>;
  if (phase !== 'menu' || !game) return null;
  return <button style={{ pointerEvents: 'auto' }} onClick={() => game.start(true)}>Start game</button>;
}

/** `hidden` keeps the interface out of screenshots of named views. */
export function mountUi(root: HTMLElement, hidden: boolean): Ui {
  const react = createRoot(root);
  const draw = (game: GameHandle | null, error = '') => react.render(hidden && !error ? null : <App game={game} error={error} />);
  draw(null);
  return { connect: (game) => draw(game), fail: (message) => draw(null, message) };
}
