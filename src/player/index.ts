import { Vector3 } from 'three';
import type { CameraRig, GameContext, Player, Snowfolk, WorldBuild } from '../contracts';

// Placeholder player and camera, replaced by task P1.
export function createPlayer(_context: GameContext, _world: WorldBuild, body: Snowfolk): Player {
  const position = new Vector3();
  let heading = 0;
  return {
    position,
    get heading() { return heading; },
    motion: { speed: 0, turn: 0, grounded: true, verticalSpeed: 0, skating: false },
    teleport(to, facing = heading) {
      position.set(...to);
      heading = facing;
      body.root.position.copy(position);
      body.root.rotation.y = heading;
    },
    setEnabled() {},
    update() {},
    dispose() {},
  };
}

export function createCameraRig({ camera }: GameContext, player: Player): CameraRig {
  let enabled = true;
  const place = () => {
    camera.position.copy(player.position).add({ x: 0, y: 2.2, z: 4.5 });
    camera.lookAt(player.position.x, player.position.y + 1, player.position.z);
  };
  return { setEnabled: (value) => void (enabled = value), snap: place, applySettings() {}, update: () => void (enabled && place()), dispose() {} };
}
