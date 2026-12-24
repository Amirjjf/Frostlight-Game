import { LOD, Vector3, type Box3, type Camera, type Object3D } from 'three';

const eye = new Vector3();

/**
 * Shows a chunk in its fine or coarse version by the distance from the camera to the chunk's box. Rows of houses are
 * long and thin, so the usual distance to their centre would keep whole streets fine that nobody stands near.
 */
export class BoxLevels extends LOD {
  constructor(
    private readonly near: Object3D,
    private readonly far: Object3D,
    private readonly box: Box3,
    private readonly distance: number,
    /** Parts of the coarse version that disappear beyond a second distance. */
    private readonly minor: readonly Object3D[],
    private readonly minorDistance: number,
  ) {
    super();
    this.add(near, far);
    far.visible = false;
  }

  override update(camera: Camera): void {
    eye.setFromMatrixPosition(camera.matrixWorld);
    // A chunk that is already coarse turns fine a little later, so that it does not flicker at the border.
    const limit = this.distance * (this.near.visible ? 1 : 0.95);
    const distance = this.box.distanceToPoint(eye), coarse = distance > limit;
    this.near.visible = !coarse;
    this.far.visible = coarse;
    const small = distance < this.minorDistance;
    for (let i = 0; i < this.minor.length; i++) this.minor[i].visible = small;
  }
}
