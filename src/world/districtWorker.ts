interface Helper {
  worker: Worker;
  /** Settles as soon as it can take an order, or has failed. */
  awake: Promise<boolean>;
}

/** A browser only starts a worker while the page itself is idle, and the page is not while it builds the city. So it is woken early. */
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

export function districtWorker<Bake>(start: () => Worker, build: (detail: number) => Bake) {
  let early = wake(start);


  /**
   * A district in the running game. Its geometry comes from a worker, so the title does not wait for it: both halves of the
   * city are built at the same time. Resolves when the worker has its order, to a function that fetches the result. Without
   * workers, as in the tests, that function builds the district right here.
   */
  return async (detail: number): Promise<() => Promise<Bake>> => {
    const helper = early ?? wake(start);
    early = null;
    if (!helper) return async () => build(detail);
    const { worker, awake } = helper;
    if (!(await awake)) {
      worker.terminate();
      console.warn('The district is built without its worker');
      return async () => build(detail);
    }
    const answer = new Promise<Bake | null>((resolve) => {
      // The greeting of a slow worker may still come in between.
      worker.onmessage = ({ data }: MessageEvent<Bake | 'awake'>) => { if (data !== 'awake') resolve(data); };
      worker.onerror = (event) => { event.preventDefault(); console.warn('The district is built without its worker', event.message); resolve(null); };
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
