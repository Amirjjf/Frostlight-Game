import { buildMarket, marketMemory } from './districts/market';

/** Builds Merry Market while the main thread builds the rest of the city. Says that it is awake, gets the level of detail and answers once. */
const scope = self as unknown as { onmessage: ((event: MessageEvent<number>) => void) | null; postMessage(message: unknown, transfer: Transferable[]): void };
scope.onmessage = ({ data }) => {
  const market = buildMarket(data);
  scope.postMessage(market, marketMemory(market));
};
scope.postMessage('awake', []);
