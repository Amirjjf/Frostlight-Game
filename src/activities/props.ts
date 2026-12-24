import {
  Group, LatheGeometry, Mesh, MeshBasicMaterial, SphereGeometry, Vector2,
  type BufferGeometry, type Material, type Scene,
} from 'three';

/** Per-system resources. Library surfaces are shared and owned by the renderer. */
export class ActivityProps {
  readonly root = new Group();
  private readonly geometries = new Set<BufferGeometry>();
  private readonly materials = new Set<Material>();

  constructor(scene: Scene) {
    scene.add(this.root);
    this.root.visible = false;
  }

  geometry<T extends BufferGeometry>(geometry: T): T {
    this.geometries.add(geometry);
    return geometry;
  }

  material<T extends Material>(material: T): T {
    this.materials.add(material);
    return material;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.clear();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.geometries.clear();
    this.materials.clear();
  }
}

export function profile(points: readonly (readonly [number, number])[], segments = 20): LatheGeometry {
  return new LatheGeometry(points.map(([radius, height]) => new Vector2(radius, height)), segments);
}

export function bulb(props: ActivityProps, color: string, radius: number) {
  return new Mesh(props.geometry(new SphereGeometry(radius, 12, 8)),
    props.material(new MeshBasicMaterial({ color })));
}
