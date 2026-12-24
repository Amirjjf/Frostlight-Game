import { init } from '@dimforge/rapier3d-compat';
import { RapierWorld } from './world';

let initialization: Promise<void> | undefined;

export async function createPhysics(): Promise<RapierWorld> {
  await (initialization ??= init());
  return new RapierWorld();
}
