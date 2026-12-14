// Core data types shared by the generator, solver, game and validator.
// Nothing in src/sim imports three.js or the DOM, so it also runs in Node.

export type Dir = 'up' | 'down' | 'left' | 'right';
export const DIRS: Record<Dir, { dc: number; dr: number }> = {
  up: { dc: 0, dr: 1 },
  down: { dc: 0, dr: -1 },
  left: { dc: -1, dr: 0 },
  right: { dc: 1, dr: 0 },
};
export const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

/** Row kinds, bottom (start) to top (goal). Safe rows are sidewalk, median, fence and goal. */
export type RowKind = 'sidewalk' | 'median' | 'road' | 'water' | 'fence' | 'goal';

export interface RowDef {
  kind: RowKind;
  /** Safe zone index. Increases by one after each road, so crossing a road = moving to a higher zone. */
  zone: number;
  /** Road index for road and water rows. */
  road?: number;
  /** Set on the closed construction lane of a road (no traffic, walkable, cones). */
  closed?: boolean;
  /** What crosses this road row. Missing means ordinary cars. */
  traffic?: RoadTraffic;
}

/** What a road carries. Each level features one of the non-car kinds on some of its roads. */
export type RoadTraffic = 'cars' | 'cows' | 'deer' | 'train';

export type TileKind = 'open' | 'blocked' | 'gate' | 'key' | 'button' | 'hazard' | 'oneway';
export type BlockStyle = 'cone' | 'barrier' | 'planter' | 'fence' | 'crate';

export interface HazardDef { period: number; active: number; phase: number }

export interface Tile {
  kind: TileKind;
  dir?: Dir;
  hazard?: HazardDef;
  style?: BlockStyle;
}

export type VehicleType = 'car' | 'taxi' | 'bus' | 'truck' | 'bike' | 'sports' | 'barge' | 'cow' | 'deer' | 'train';

export interface WeaveDef { rowB: number; period: number; phase: number; transition: number }

export interface VehicleDef {
  id: number;
  type: VehicleType;
  len: number;
  /** Position along the lane loop at effective time 0 (loop space, 0..loop). */
  offset: number;
  color: string;
  weave?: WeaveDef;
}

export interface LightDef { green: number; red: number; phase: number }

export interface LaneDef {
  id: number;
  row: number;
  road: number;
  kind: 'traffic' | 'water';
  dir: 1 | -1;
  /** Tiles per second for traffic. Unused for water. */
  speed: number;
  /** Seconds per one-tile barge step (water lanes only). */
  step?: number;
  loop: number;
  vehicles: VehicleDef[];
  light?: LightDef;
  buttonId?: number;
}

export interface ButtonDef { id: number; c: number; r: number; road: number; duration: number }

export type GemKind = 'heart' | 'diamond';
/** Optional bonus pickup floating over a tile. */
export interface GemDef { id: number; c: number; r: number; kind: GemKind }

export type LevelMode = 'campaign' | 'daily' | 'endless';

export interface Level {
  id: string;
  number: number;
  mode: LevelMode;
  world: number;
  theme: string;
  night: boolean;
  width: number;
  margin: number;
  rows: RowDef[];
  tiles: Tile[][];
  lanes: LaneDef[];
  start: { c: number; r: number };
  goalRow: number;
  roadCount: number;
  hasKey: boolean;
  buttons: ButtonDef[];
  gems: GemDef[];
  mechanics: string[];
  /** The level's twist: cows, deer or trains on some roads, or plain cars. */
  featured: RoadTraffic;
  parTime: number;
  solutionTime: number;
  seed: number;
}

/** Runtime state of the (single) pedestrian button of a level. */
export interface ButtonRuntime {
  /** Total red time already completed (seconds the button lanes have been frozen). */
  shift: number;
  /** Clock time the current red phase started, or null when not red. */
  redStart: number | null;
  duration: number;
}

export function isSafeRow(kind: RowKind): boolean {
  return kind === 'sidewalk' || kind === 'median' || kind === 'fence' || kind === 'goal';
}
