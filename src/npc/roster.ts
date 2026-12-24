/** Where everyone is right now, for tests and later for the journal or a map. */
export interface Whereabouts {
  name: string;
  x: number;
  z: number;
  activity: string;
}

export const roster = new Map<string, Whereabouts>();
