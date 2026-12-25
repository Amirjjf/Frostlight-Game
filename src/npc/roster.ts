import type { Object3D } from 'three';

/** Where everyone is right now, for tests and later for the journal or a map. */
export interface Whereabouts {
  name: string;
  x: number;
  z: number;
  activity: string;
  /** The model. It is in the scene only while this person is out of doors. */
  body?: Object3D;
}

export const roster = new Map<string, Whereabouts>();
