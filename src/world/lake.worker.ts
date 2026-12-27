import { buildLake } from './districts/lake';
import { memoryOf } from './kit/scene';

const scope = self as unknown as { onmessage: (event: MessageEvent<number>) => void; postMessage(message: unknown, transfer: Transferable[]): void };
scope.onmessage = ({ data }) => {
  const lake = buildLake(data);
  scope.postMessage(lake, memoryOf(lake.town));
};
scope.postMessage('awake', []);
