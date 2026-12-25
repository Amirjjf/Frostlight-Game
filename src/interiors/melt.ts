/**
 * How melted Pip is, as a pure rule: 0 is frozen, 1 is as melted as it gets. Nothing happens for a while indoors,
 * then Pip softens slowly, faster close to the fire, and freezes back quickly outside.
 */
export const GRACE_SECONDS = 20;
/** Seconds from the end of the grace to as melted as it gets, well away from the fire. */
export const MELT_SECONDS = 90;
export const FREEZE_SECONDS = 15;
export const FIRE_FACTOR = 3;
/** Metres from the fire within which it counts in full, and beyond which not at all. */
export const NEAR_FIRE = 1;
export const FAR_FIRE = 3;

/** A stage is reached at the first value and left again below the second, so it never flickers. */
const STAGE_1 = { up: 0.2, down: 0.12 } as const;
const STAGE_2 = { up: 0.9, down: 0.8 } as const;

export type MeltStage = 0 | 1 | 2;

export interface Warmth {
  indoors: boolean;
  /** Level distance to the fire in metres. Ignored outdoors. */
  fireDistance: number;
  /** Talking: nothing melts meanwhile. */
  held: boolean;
}

/** 0 far from the fire, 1 close to it. */
export function closeness(distance: number): number {
  const t = Math.max(0, Math.min(1, (FAR_FIRE - distance) / (FAR_FIRE - NEAR_FIRE)));
  return t * t * (3 - 2 * t);
}

export class Melt {
  amount = 0;
  stage: MeltStage = 0;
  /** True while Pip is actually softening. */
  melting = false;
  /** Seconds of warmth behind Pip, up to the end of the grace. */
  private warmed = 0;

  update(dt: number, { indoors, fireDistance, held }: Warmth): void {
    this.melting = false;
    if (dt <= 0) return;
    if (indoors) {
      if (held) return;
      const grace = Math.min(dt, GRACE_SECONDS - this.warmed);
      this.warmed += grace;
      const left = dt - grace;
      // More than a rounding error past the grace.
      if (left > 1e-6 && this.amount < 1) {
        const rate = (1 + (FIRE_FACTOR - 1) * closeness(fireDistance)) / MELT_SECONDS;
        this.amount = Math.min(1, this.amount + left * rate);
        this.melting = true;
      }
    } else {
      this.amount = Math.max(0, this.amount - dt / FREEZE_SECONDS);
      // Frozen solid again, so the next visit starts with the grace.
      if (this.amount === 0) this.warmed = 0;
    }
    this.settle();
  }

  reset(): void {
    this.amount = 0;
    this.stage = 0;
    this.warmed = 0;
    this.melting = false;
  }

  private settle(): void {
    if (this.stage === 0 && this.amount >= STAGE_1.up) this.stage = 1;
    if (this.stage === 1 && this.amount >= STAGE_2.up) this.stage = 2;
    if (this.stage === 2 && this.amount < STAGE_2.down) this.stage = 1;
    if (this.stage === 1 && this.amount < STAGE_1.down) this.stage = 0;
  }
}
