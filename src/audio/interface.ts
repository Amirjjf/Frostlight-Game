import type { Phase } from '../contracts';
import type { Play } from './cues';

const CONTROL = 'button:not([disabled]), input:not([disabled])';
const BACK = new Set(['back', 'close', 'keep', 'resume', 'quit']);

/** Delegation keeps mouse and keyboard feedback on the actual controls, including dynamically opened cards. */
export function bindInterface(root: HTMLElement, play: Play, phase: () => Phase) {
  const host = root.ownerDocument.defaultView!;
  let lastHover = -Infinity;
  let lastAction = -Infinity;
  let book: HTMLElement | null = null;
  let chapter: Element | null = null;
  const time = () => host.performance.now();
  const control = (event: Event) => event.target instanceof Element ? event.target.closest<HTMLElement>(CONTROL) : null;

  const hover = (event: Event) => {
    const item = control(event);
    if (!item || !item.closest('[data-layer]') || item.matches('.fl-chapter')) return;
    if (event instanceof PointerEvent && event.relatedTarget instanceof Node && item.contains(event.relatedTarget)) return;
    const now = time();
    if (now - lastHover < 115 || now - lastAction < 125) return;
    lastHover = now;
    play('hover');
  };
  const click = (event: MouseEvent) => {
    const item = control(event);
    if (!item || !item.closest('[data-layer]')) return;
    lastAction = time();
    const id = item.dataset.id ?? '';
    if (id === 'journal' || item.matches('.fl-chapter')) return;
    play(BACK.has(id) ? 'back' : 'choose');
  };
  const key = (event: KeyboardEvent) => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    const keyBack = event.key === 'Escape' && (phase() === 'paused' || root.querySelector('.fl-card[data-layer]'));
    if (!keyBack && !(event.code === 'KeyJ' && book)) return;
    lastAction = time();
    play('back');
  };
  const pages = new MutationObserver(() => {
    const next = root.querySelector<HTMLElement>('.fl-book');
    const active = next?.querySelector('[aria-current=true]') ?? null;
    if (next && (next !== book || active !== chapter)) {
      lastAction = time();
      play('page');
    }
    book = next;
    chapter = active;
  });
  pages.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current'] });
  root.addEventListener('focusin', hover);
  root.addEventListener('pointerover', hover);
  root.addEventListener('click', click, true);
  host.addEventListener('keydown', key, true);
  return () => {
    pages.disconnect();
    root.removeEventListener('focusin', hover);
    root.removeEventListener('pointerover', hover);
    root.removeEventListener('click', click, true);
    host.removeEventListener('keydown', key, true);
  };
}
