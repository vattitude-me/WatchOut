// Grid to world conversion. Columns run along x, rows go "up" toward -z.
import type { Level } from '../sim/types';
import themesJson from '../config/themes.json';

export const colX = (level: Level, c: number): number => c - (level.width - 1) / 2;
export const rowZ = (r: number): number => -r;
/** Roads sit a little lower than sidewalks so curbs read clearly. */
export const ROAD_Y = -0.06;
export function groundY(level: Level, r: number): number {
  const k = level.rows[r]?.kind;
  return k === 'road' ? ROAD_Y : k === 'water' ? -0.02 : 0;
}

export interface Theme {
  sky: string; fog: string; fogNear: number; fogFar: number;
  hemiSky: string; hemiGround: string; hemi: number;
  sun: string; sunIntensity: number; sunDir: [number, number, number];
  sidewalk: string; sidewalkAlt: string; median: string; curb: string;
  road: string; lane: string; center: string; water: string; grass: string;
  buildings: string[]; accents: string[]; trees: string[]; tall: boolean;
}
export const THEMES = themesJson as unknown as Record<string, Theme>;
export const themeFor = (name: string): Theme => THEMES[name] ?? THEMES.morning;
