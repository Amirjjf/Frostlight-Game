/**
 * The graphics card loads a shape or a picture the first time it is drawn, which for a townsperson's coarse shapes,
 * the things they pick up and their greeting cards would be somewhere in the middle of the evening. These stand-ins
 * have it all loaded in the first frames instead, so that nothing hitches later and memory stays level.
 */
import { BufferGeometry, Group, Line, Mesh, MeshBasicMaterial, type Object3D, Points, Sprite, type SpriteMaterial } from 'three';

/** Frames the stand-ins stay: more than enough for one to have been drawn. */
const FRAMES = 10;

export interface Primer {
  readonly root: Object3D;
  /** Once a frame. The stand-ins take themselves away when they have done their work. */
  update(): void;
}

/** Every shape at or below `root`, whether or not it is showing. */
export function shapesIn(root: Object3D, into: Set<BufferGeometry>): void {
  root.traverse((part) => {
    if (part instanceof Mesh || part instanceof Points || part instanceof Line) into.add(part.geometry as BufferGeometry);
  });
}

export function createPrimer(shapes: ReadonlySet<BufferGeometry>, cards: readonly SpriteMaterial[]): Primer {
  const root = new Group();
  root.name = 'primer';
  // A shape whose material is hidden is loaded but not drawn.
  const unseen = new MeshBasicMaterial({ visible: false });
  for (const shape of shapes) {
    const mesh = new Mesh(shape, unseen);
    mesh.frustumCulled = false;
    root.add(mesh);
  }
  // A picture is only loaded by drawing it, so each card is drawn once, far too small to see.
  for (const card of cards) {
    const sprite = new Sprite(card);
    sprite.scale.setScalar(1e-4);
    sprite.frustumCulled = false;
    root.add(sprite);
  }
  let left = FRAMES;
  return {
    root,
    update() {
      if (left <= 0 || --left > 0) return;
      root.removeFromParent();
      root.clear();
      unseen.dispose();
    },
  };
}
