/**
 * Builds a district in a worker beside the city, so that the title does not wait for it. A browser only starts a worker while
 * the page itself is idle, and the page is not while it builds the city. So the workers are woken early, as soon as this code loads.
 */

interface Helper {
  worker: Worker;
  /** Settles as soon as it can take an order, or has failed. */
  awake: Promise<boolean>;
}

function wake(start: () => Worker): Helper | null {
  if (typeof Worker === 'undefined') return null;
  try {
    const worker = start();
    const awake = new Promise<boolean>((resolve) => {
      worker.onmessage = () => resolve(true);
      worker.onerror = (event) => { event.preventDefault(); resolve(false); };
      // On a slow connection the city does not wait for it any longer. It answers later then.
      setTimeout(() => resolve(true), 1500);
    });
    return { worker, awake };
  } catch { return null; }
}

/**
 * The returned function orders the district at a level of detail. It resolves when the worker has its order, to a function
 * that fetches the result. Without workers, as in the tests, that function builds the district right here.
 */
export function workshop<Bake>(name: string, start: () => Worker, build: (detail: number) => Bake): (detail: number) => Promise<() => Promise<Bake>> {
  let early = wake(start);
  return async (detail) => {
    const helper = early ?? wake(start);
    early = null;
    if (!helper) return async () => build(detail);
    const { worker, awake } = helper;
    if (!(await awake)) {
      worker.terminate();
      console.warn(`The ${name} is built without its worker`);
      return async () => build(detail);
    }
    const answer = new Promise<Bake | null>((resolve) => {
      // The greeting of a slow worker may still come in between.
      worker.onmessage = ({ data }: MessageEvent<Bake | 'awake'>) => { if (data !== 'awake') resolve(data as Bake); };
      worker.onerror = (event) => { event.preventDefault(); console.warn(`The ${name} is built without its worker`, event.message); resolve(null); };
    });
    worker.postMessage(detail);
    // The order only leaves when the page takes a breath.
    await new Promise((resolve) => setTimeout(resolve, 10));
    return async () => {
      const bake = await answer;
      worker.terminate();
      return bake ?? build(detail);
    };
  };
}

/** The other side: says that it is awake, gets the level of detail and answers once. */
export function serve<Bake>(build: (detail: number) => Bake, memory: (bake: Bake) => ArrayBuffer[]): void {
  const scope = self as unknown as { onmessage: ((event: MessageEvent<number>) => void) | null; postMessage(message: unknown, transfer: Transferable[]): void };
  scope.onmessage = ({ data }) => {
    const bake = build(data);
    scope.postMessage(bake, memory(bake));
  };
  scope.postMessage('awake', []);
}
