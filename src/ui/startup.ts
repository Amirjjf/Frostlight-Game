/** Drives the loading card that is already in the document before JavaScript runs. */
export function updateStartup(value: number, stage: string, still: boolean): void {
  const card = document.getElementById('startup');
  if (!card) return;
  const progress = card.querySelector('progress')!;
  progress.value = value;
  progress.setAttribute('aria-valuetext', stage);
  card.toggleAttribute('data-still', still);
}

export function showStartup(): void {
  const card = document.getElementById('startup');
  if (!card) return;
  card.removeAttribute('data-leaving');
  card.hidden = false;
}

export function hideStartup(immediate = false): void {
  const card = document.getElementById('startup');
  if (!card || card.hidden) return;
  if (immediate || card.hasAttribute('data-still') || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    card.hidden = true;
    return;
  }
  card.setAttribute('data-leaving', '');
  setTimeout(() => {
    if (card.hasAttribute('data-leaving')) card.hidden = true;
  }, 480);
}
