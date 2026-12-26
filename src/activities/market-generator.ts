import { Mesh, TorusGeometry, type Group } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { MaterialLibrary } from '../contracts';
import { type ActivityProps, profile } from './props';

/** The lantern on top doubles as the generator's pilot light. */
export function bramGenerator(props: ActivityProps, root: Group, materials: MaterialLibrary): void {
  const enamel = materials.surface('paint', { color: '#315f55' });
  const brass = materials.surface('metal', { color: '#b79355' });
  const iron = materials.surface('metal', { color: '#5d5364' });
  const wood = materials.surface('timber', { color: '#624538' });
  const snow = materials.surface('snow');
  const main = new Mesh(props.geometry(new RoundedBoxGeometry(1.05, 0.62, 0.78, 3, 0.13)), enamel);
  main.position.set(0, 0.38, -0.29);
  root.add(main);
  const skid = props.geometry(new RoundedBoxGeometry(0.18, 0.18, 0.98, 2, 0.07));
  const seam = props.geometry(new RoundedBoxGeometry(0.064, 0.55, 0.026, 2, 0.012));
  for (const x of [-0.37, 0.37]) {
    const foot = new Mesh(skid, wood);
    foot.position.set(x, 0.09, -0.24);
    const trim = new Mesh(seam, brass);
    trim.position.set(x, 0.37, 0.106);
    root.add(foot, trim);
  }
  const cap = new Mesh(props.geometry(new RoundedBoxGeometry(0.91, 0.14, 0.63, 3, 0.065)), snow);
  cap.position.set(-0.02, 0.68, -0.34);
  cap.rotation.y = 0.035;
  const wheel = new Mesh(props.geometry(new TorusGeometry(0.177, 0.031, 8, 24)), brass);
  wheel.position.set(0.29, 0.43, 0.145);
  const shaft = new Mesh(props.geometry(profile([[0, -0.035], [0.062, -0.035], [0.071, 0.02], [0, 0.05]], 16)), brass);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.copy(wheel.position);
  const spoke = props.geometry(new RoundedBoxGeometry(0.026, 0.33, 0.035, 2, 0.013));
  for (let i = 0; i < 3; i++) {
    const part = new Mesh(spoke, brass);
    part.position.copy(wheel.position);
    part.rotation.z = i * Math.PI / 3;
    root.add(part);
  }
  const vent = props.geometry(new RoundedBoxGeometry(0.14, 0.023, 0.016, 2, 0.008));
  for (let i = 0; i < 5; i++) {
    const louvre = new Mesh(vent, iron);
    louvre.position.set(-0.21, 0.49 - i * 0.052, 0.109);
    root.add(louvre);
  }
  root.add(cap, wheel, shaft);
}
