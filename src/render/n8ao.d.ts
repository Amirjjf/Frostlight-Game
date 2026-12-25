declare module 'n8ao' {
  import { Pass } from 'postprocessing';
  import { Camera, Scene, ShaderMaterial } from 'three';

  interface Disposable { dispose(): void }
  interface Quad extends Disposable { material: ShaderMaterial }

  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number);
    configuration: {
      aoSamples: number;
      aoRadius: number;
      intensity: number;
      distanceFalloff: number;
      denoiseSamples: number;
      denoiseRadius: number;
      denoiseIterations: number;
      gammaCorrection: boolean;
      halfRes: boolean;
      transparencyAware: boolean;
      depthMips: boolean;
    };
    autoDetectTransparency: boolean;
    standardDenoiseMaterial: ShaderMaterial;
    depthMipAtlas: Disposable;
    depthDownsampleQuad?: Quad;
    effectShaderQuad: Disposable;
    effectCompositerQuad: Quad;
    copyQuad: Quad;
    accumulationQuad: Disposable;
  }
}
