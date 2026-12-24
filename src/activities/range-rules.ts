import type { Vec3 } from '../contracts';

export type RangeTarget = { position: Vec3; radius?: number } & (
  | { kind: 'standing' }
  | { kind: 'moving'; travel: Vec3; period?: number }
  | { kind: 'surprise'; delay: number }
);

export interface RangeRound {
  seconds: number;
  targets: readonly RangeTarget[];
}

export type RangeRounds = readonly [RangeRound, RangeRound, RangeRound];

const points = { standing: 10, moving: 20, surprise: 30 };

export class RangeRules {
  readonly hitTargets: readonly Uint8Array[];
  round = 0;
  elapsed = 0;
  score = 0;
  roundsFinished = 0;
  private hits = 0;
  private breakLeft = 0;

  constructor(readonly rounds: RangeRounds) {
    for (const { seconds, targets } of rounds) {
      if (!Number.isFinite(seconds) || seconds <= 0 || !targets.length) throw new Error('Empty range round');
      for (const target of targets) {
        if (target.kind === 'surprise' && !(target.delay >= 0 && target.delay < seconds)) {
          throw new Error('A surprise target must appear during its round');
        }
      }
    }
    this.hitTargets = rounds.map(({ targets }) => new Uint8Array(targets.length));
  }

  get complete() { return this.roundsFinished === this.rounds.length; }
  get shooting() { return !this.complete && this.breakLeft === 0; }

  reset(): void {
    this.round = this.elapsed = this.score = this.roundsFinished = this.hits = this.breakLeft = 0;
    for (const targets of this.hitTargets) targets.fill(0);
  }

  present(round: number, target: number): boolean {
    if (round !== this.round || this.complete) return false;
    const data = this.rounds[round].targets[target];
    return data.kind !== 'surprise' || this.elapsed >= data.delay;
  }

  hit(round: number, target: number): boolean {
    if (!this.shooting || !this.present(round, target) || this.hitTargets[round][target]) return false;
    this.hitTargets[round][target] = 1;
    this.score += points[this.rounds[round].targets[target].kind];
    if (++this.hits === this.rounds[round].targets.length) this.finishRound();
    return true;
  }

  update(dt: number): void {
    if (dt <= 0 || this.complete) return;
    if (this.breakLeft > 0) {
      this.breakLeft -= dt;
      if (this.breakLeft > 0) return;
      dt = -this.breakLeft;
      this.breakLeft = 0;
      this.round++;
      this.elapsed = 0;
      this.hits = 0;
    }
    this.elapsed = Math.min(this.rounds[this.round].seconds, this.elapsed + dt);
    if (this.elapsed >= this.rounds[this.round].seconds) this.finishRound();
  }

  private finishRound() {
    this.roundsFinished++;
    this.breakLeft = this.complete ? 0 : 1.15;
  }
}
