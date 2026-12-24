import type { QualityLevel } from '../contracts';

export interface Preset {
  readonly pixelRatio: number;
  readonly shadowSize: number;
  readonly aoSamples: number;
  readonly bloomLevels: number;
  readonly smaa: 'off' | 'medium' | 'high' | 'ultra';
  readonly snowCount: number;
}

export const presets: Record<QualityLevel, Preset> = {
  low:    { pixelRatio: 0.8,  shadowSize: 1024, aoSamples: 0,  bloomLevels: 0, smaa: 'off',    snowCount: 1200 },
  medium: { pixelRatio: 1,    shadowSize: 1024, aoSamples: 0,  bloomLevels: 4, smaa: 'medium', snowCount: 2800 },
  high:   { pixelRatio: 1.25, shadowSize: 2048, aoSamples: 8,  bloomLevels: 5, smaa: 'high',   snowCount: 5600 },
  ultra:  { pixelRatio: 2,    shadowSize: 4096, aoSamples: 16, bloomLevels: 6, smaa: 'ultra',  snowCount: 9600 },
};
