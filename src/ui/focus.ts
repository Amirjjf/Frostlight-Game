/** Keyboard movement inside the open menu or card. */

// A radio group is one stop: only its chosen option takes part, and left and right change the choice.
const STOPS = 'button, summary, input:not([type="radio"]), input[type="radio"]:checked';

function stops(box: HTMLElement): HTMLElement[] {
  return [...box.querySelectorAll<HTMLElement>(STOPS)];
}

export function focusFirst(box: HTMLElement): void {
  (box.querySelector<HTMLElement>('[data-autofocus]') ?? stops(box)[0])?.focus();
}

/** Handles up, down, Home, End and a Tab that stays inside `box`. */
export function moveFocus(event: KeyboardEvent, box: HTMLElement): void {
  const list = stops(box);
  if (!list.length) return;
  const at = list.indexOf(document.activeElement as HTMLElement);
  const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : event.key === 'Tab' ? (event.shiftKey ? -1 : 1) : 0;
  let next: number;
  if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = list.length - 1;
  else if (step) next = at < 0 ? 0 : (at + step + list.length) % list.length;
  else return;
  event.preventDefault();
  list[next]!.focus();
}
