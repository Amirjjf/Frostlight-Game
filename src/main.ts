import type { DebugApi } from './contracts';
import { createGame } from './core/game';
import { mountUi } from './ui';

declare global {
  interface Window {
    __frost?: DebugApi;
  }
}

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const root = document.querySelector<HTMLElement>('#ui')!;
const params = new URLSearchParams(location.search);

const ui = mountUi(root, params.has('view'));
if (params.get('lookdev') === 'activities') { ui.dispose(); void import('./activities/study').then(({ mountActivityStudy }) => mountActivityStudy(canvas, root, params)).catch(console.error); } else createGame(canvas).then(
  (game) => {
    ui.connect(game.handle);
    if (import.meta.env.DEV || params.has('debug') || params.has('view')) window.__frost = game.debug;
  },
  (error: unknown) => {
    console.error(error);
    ui.fail(error instanceof Error ? error.message : String(error));
  },
);
