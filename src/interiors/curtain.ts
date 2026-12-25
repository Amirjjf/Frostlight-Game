/**
 * The soft fade at a door. It closes, changes everything behind itself, holds a moment for the lamps to come up,
 * and opens again. It runs on game time, so a pause holds it where it is.
 */
export const CLOSE_SECONDS = 0.35;
export const HOLD_SECONDS = 0.3;
export const OPEN_SECONDS = 0.35;

const ease = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};

export class Curtain {
  /** 0 is open, 1 is closed. */
  amount = 0;
  private elapsed = 0;
  private change: (() => void) | null = null;
  private done: (() => void) | null = null;

  get busy(): boolean {
    return this.done !== null;
  }

  /** Returns false, and does nothing, while an earlier fade is still going. */
  start(change: () => void, done: () => void): boolean {
    if (this.busy) return false;
    this.elapsed = 0;
    this.change = change;
    this.done = done;
    return true;
  }

  update(dt: number): void {
    if (!this.done || dt <= 0) return;
    this.elapsed += dt;
    if (this.change) {
      this.amount = ease(this.elapsed / CLOSE_SECONDS);
      if (this.elapsed < CLOSE_SECONDS) return;
      const change = this.change;
      this.change = null;
      // The change is drawn at least once fully closed, however long the frame was.
      this.elapsed = CLOSE_SECONDS;
      this.amount = 1;
      change();
      return;
    }
    this.amount = 1 - ease((this.elapsed - CLOSE_SECONDS - HOLD_SECONDS) / OPEN_SECONDS);
    if (this.elapsed < CLOSE_SECONDS + HOLD_SECONDS + OPEN_SECONDS) return;
    const done = this.done;
    this.done = null;
    this.amount = 0;
    done();
  }

  /** Drops the fade where it is. Nothing more is changed or reported. */
  cancel(): void {
    this.change = this.done = null;
    this.amount = 0;
  }
}
