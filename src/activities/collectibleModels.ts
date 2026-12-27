import { Color, MeshStandardMaterial } from 'three';
import { Builder } from '../world/kit/builder';
import { ball, bar, box } from '../world/kit/shapes';
import { bow } from '../world/parts/greenery';

export const WRAPPING = ['#C33944', '#277756', '#426FAD', '#955490'].map((hex) => new Color(hex));

export function makeCollectibleModels() {
  const paper = new Builder();
  paper.use('paint', '#ffffff', 0.88);
  box(paper, 0, 0.192, 0, 0.62, 0.384, 0.54, 0.041);
  paper.use('paint', '#ffffff');
  box(paper, 0, 0.413, 0, 0.65, 0.116, 0.57, 0.024);

  const ribbon = new Builder();
  ribbon.use('cloth', '#e9b65a');
  box(ribbon, 0, 0.243, 0, 0.091, 0.486, 0.581, 0.012);
  box(ribbon, 0, 0.243, 0, 0.661, 0.486, 0.091, 0.012);
  ribbon.at({ y: 0.498, ry: 0.58, rx: -Math.PI / 2 }, () => {
    bow(ribbon, 0, 0, 0, 0.206, '#ffcb68');
  });
  // Foil snowflakes on the wrapping. Each arm has two smaller branches near its tip.
  ribbon.use('cloth', '#efbe75', 0.74);
  for (let face = 0; face < 4; face++) {
    const depth = face % 2 === 0 ? 0.272 : 0.312;
    ribbon.at({ ry: face * Math.PI / 2 }, () => {
      for (const x of [-0.16, 0.16]) {
        for (let arm = 0; arm < 6; arm++) {
          ribbon.at({ x, y: 0.2, z: depth, rz: arm * Math.PI / 3 }, () => {
            bar(ribbon, 0, 0, 0, 0.046, 0.006, -0.003, 0);
            for (const side of [-1, 1]) ribbon.at({ x: side * 0.007, y: 0.034, rz: side * 0.7 }, () => {
              bar(ribbon, 0, -0.009, 0, 0.009, 0.005, -0.003, 0);
            });
          });
        }
      }
    });
  }

  const candy = new Builder();
  peppermint(candy);
  candy.at({ x: -0.162, y: 0.638, z: 0.074, rz: -0.14 }, () => {
    bow(candy, 0, 0, 0, 0.177, '#297a55');
  });
  candy.use('cloth', '#edb252');
  ball(candy, -0.162, 0.642, 0.105, 0.027, 10, 6);

  return {
    paper: paper.buffers.get('paint')!.toGeometry(true),
    ribbon: ribbon.buffers.get('cloth')!.toGeometry(true),
    candy: candy.buffers.get('cloth')!.toGeometry(true),
    paperMaterial: satin(0.44, 0.24),
    ribbonMaterial: new MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.21, emissive: '#54351a' }),
    candyMaterial: satin(0.31, 0.30),
  };
}

/** Give the dyes a little bounce light in dark corners while keeping the warm halo off the wrapping. */
function satin(roughness: number, fill: number) {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      `totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.77) * ${fill.toFixed(2)};`);
  };
  material.customProgramCacheKey = () => `collectible-satin/${fill}`;
  return material;
}

/** Swept sugar with rounded tips. Twisting the rings winds the red band continuously around the crook. */
function peppermint(b: Builder): void {
  const radius = 0.088, hook = 0.223, stem = 0.88, turn = 3.68;
  const length = stem + hook * turn;
  const slices = 92, sides = 10;
  for (let stripe = 0; stripe < 2; stripe++) {
    b.use('cloth', stripe ? '#bd1f32' : '#f9e9d8');
    let previous: number[] = [];
    for (let i = 0; i <= slices; i++) {
      const s = -radius + (length + 2 * radius) * i / slices;
      const a = Math.max(0, Math.min(turn, (s - stem) / hook));
      const tx = Math.sin(a), ty = Math.cos(a);
      const tail = Math.max(0, s - length);
      const x = 0.06 - Math.cos(a) * hook + tx * tail;
      const y = radius + Math.min(s, stem) + Math.sin(a) * hook + ty * tail;
      const tip = (Math.min(0, s) + tail) / radius;
      const ring = Math.sqrt(Math.max(0, 1 - tip * tip));
      const row: number[] = [];
      for (let j = 0; j <= sides; j++) {
        const theta = (j / sides + stripe) * Math.PI + s * (2 * Math.PI / 0.285);
        const u = Math.cos(theta) * ring, v = Math.sin(theta) * ring;
        const nx = ty * u + tx * tip, ny = -tx * u + ty * tip;
        row.push(b.v(x + radius * ty * u, y - radius * tx * u, radius * v, nx, ny, v, s, j / sides));
      }
      for (let j = 0; i > 0 && j < sides; j++) b.quad(previous[j], row[j], row[j + 1], previous[j + 1]);
      previous = row;
    }
  }
}
