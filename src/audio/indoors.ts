/** The sounds of a warm room: the fire, Pip's drips, and the little sparkle of freezing solid again. */
import type { InteriorBuild } from '../contracts';
import type { Play, Point } from './cues';
import { smooth } from './dsp';
import type { SoundId } from './sounds';

export interface IndoorState {
  /** The room Pip is in, or null. */
  readonly room: InteriorBuild | null;
  /** 0 is frozen, 1 is as melted as it gets. */
  readonly melt: number;
  /** True while Pip is softening. */
  readonly melting: boolean;
}

/** Less than this melted is not worth a drip or a sparkle. */
const NOTICEABLE = 0.04;

interface Loops {
  loop(id: SoundId, gain: number, pan?: number): void;
}

export class IndoorCues {
  private nextDrip = 0;
  private softened = false;

  constructor(private readonly play: Play, private readonly random: () => number) {}

  /** A new game is not Pip freezing again. */
  reset(): void {
    this.softened = false;
    this.nextDrip = 0;
  }

  update(dt: number, { room, melt, melting }: IndoorState, feet: Point, mixer: Loops | null): void {
    if (dt <= 0) return;
    let fire = 0;
    if (room) {
      const gap = Math.hypot(feet.x - room.fire[0], feet.z - room.fire[2]);
      fire = 0.34 + 0.66 * smooth((5 - gap) / 4);
    }
    mixer?.loop('hearth', fire);

    if (melt >= NOTICEABLE) this.softened = true;
    if (this.softened && melt === 0) {
      this.softened = false;
      this.play('frost', 0.9, feet, 16);
    }
    if (!room || !melting || melt < NOTICEABLE) {
      this.nextDrip = Math.min(this.nextDrip, 0.6);
      return;
    }
    this.nextDrip -= dt;
    if (this.nextDrip > 0) return;
    // Faster the softer Pip gets, and never in a regular beat.
    this.nextDrip = 2.6 - 1.7 * melt + this.random() * 0.9;
    this.play('drip', 0.6 + 0.3 * melt, feet, 16);
  }
}
