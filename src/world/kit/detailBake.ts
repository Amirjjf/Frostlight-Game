interface BakeJob {
  vertices: number;
  offset: number;
  bake(from: number, to: number): void;
}

const BATCH_VERTICES = 256;
// Leave headroom for the last batch and other callbacks on the same frame.
const FRAME_BUDGET_MS = 4;

/** Shades vertices that the title camera cannot draw, in bounded batches between frames. */
export class DetailBake {
  private readonly jobs: (BakeJob | undefined)[] = [];
  private next = 0;

  get pending(): boolean {
    return this.next < this.jobs.length;
  }

  add(vertices: number, bake: BakeJob['bake']): void {
    this.jobs.push({ vertices, bake, offset: 0 });
  }

  private batch(): void {
    const job = this.jobs[this.next]!;
    const end = Math.min(job.offset + BATCH_VERTICES, job.vertices);
    job.bake(job.offset, end);
    job.offset = end;
    if (end === job.vertices) this.jobs[this.next++] = undefined;
  }

  /** Named views requested through the debug hook can finish immediately. */
  finish(): void {
    while (this.pending) this.batch();
    this.jobs.length = this.next = 0;
  }

  async run(): Promise<void> {
    if (!this.pending) return;
    await new Promise<void>((resolve) => {
      const step = () => {
        const start = performance.now();
        while (this.pending && performance.now() - start < FRAME_BUDGET_MS) this.batch();
        const duration = performance.now() - start;
        if (duration > 8) performance.measure('frost:detail-budget-overrun', { start, duration });
        if (this.pending) requestAnimationFrame(step);
        else {
          this.finish();
          resolve();
        }
      };
      requestAnimationFrame(step);
    });
  }
}
