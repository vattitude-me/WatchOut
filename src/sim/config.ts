// Typed access to gameConfig.json. All balancing numbers live in the JSON file.
import raw from '../config/gameConfig.json';
import type { RoadTraffic, VehicleType } from './types';

export interface AnimalTheme { speedFactor: number; gapFactor: number; mix: Partial<Record<VehicleType, number>>; colors: string[] }

export interface MusicDef { bpm: number; root: number; scale: string; progression: number[]; lead: OscillatorType; swing: number }

export interface WorldDef {
  id: number;
  name: string;
  levels: [number, number];
  theme: string;
  lanes: [number, number];
  roads: [number, number];
  baseSpeed: number;
  speedPerLevel: number;
  gap: [number, number];
  mix: Partial<Record<VehicleType, number>>;
  maxMechanics: number;
  night: boolean;
  sportsLaneChance?: number;
  weaveChance?: number;
  lightChance?: number;
  mazeMedians?: boolean;
  music: MusicDef;
}

export interface MechanicDef { id: string; introLevel: number; chance: number; name: string; desc: string }

export interface StoreItemDef {
  id: string;
  tab: 'hints' | 'powerups' | 'skins' | 'hats' | 'trails' | 'effects';
  slot?: 'skin' | 'hat' | 'trail' | 'hitFx' | 'celebFx';
  name: string;
  price: number;
  grant?: Partial<Record<InventoryKey, number>>;
  desc?: string;
  unlockLevel?: number;
}

export type InventoryKey = 'peek' | 'arrow' | 'ghost' | 'shield' | 'slowmo';

export interface AchievementDef { id: string; name: string; desc: string; stat: string; goal: number }

export type Range = [number, number];

export interface GameConfig {
  version: number;
  seedSalt: number;
  levelCount: number;
  grid: { width: number; offscreenMargin: number; visualHalfWidth: number };
  player: { hopTime: number; hitRadius: number; respawnDelay: number; shieldInvulnerability: number; spawnInvulnerability: number };
  planner: { horizon: number; safetyMargin: number; bargeLandingGuard: number; maxAttempts: number; parFactor: number; parBonusSeconds: number };
  camera: { fov: number; height: number; distance: number; lookAhead: number; followLerp: number; portraitHeightBoost: number; portraitHalfWidth: number; peekPadding: number; shakeNearMiss: number; shakeHit: number };
  traffic: {
    maxSpeed: number; nearMissDistance: number; nearMissCooldown: number; hornDistance: number; hornCooldown: number;
    vehicles: Record<Exclude<VehicleType, 'barge' | 'train'>, { len: number; weight: number }>;
    carColors: string[]; sportsColors: string[]; busColors: string[]; truckColors: string[];
  };
  worlds: WorldDef[];
  mechanics: MechanicDef[];
  mechanicTuning: {
    barrierFill: Range; closedLaneChance: number; buttonDuration: number; buttonGapFactor: number; buttonSpeedFactor: number;
    hazardCount: Range; hazardPeriod: Range; hazardActive: Range; onewayRun: Range; lightGreen: Range; lightRed: Range;
    lightGapFactor: number; weavePeriod: Range; weaveTransition: number; bargeStep: Range; bargeLen: Range; bargeGap: Range;
    riverLanes: Range; mazeHeight: Range;
  };
  difficulty: { relaxSpeedFactor: number; relaxGapBonus: number };
  stars: { hitsForTwo: number; parSlackForTwo: number };
  economy: { pointsPerCrossing: number; starBonusPerNewStar: number; dailyChallengeBonus: number; dailyRewards: number[]; startingPoints: number };
  hints: {
    pulseAfterFails: number;
    peek: { cost: number; duration: number };
    arrow: { cost: number; steps: number; duration: number; replanInterval: number };
    ghost: { cost: number };
  };
  powerups: { slowmo: { factor: number; duration: number; unlockLevel: number }; shield: { unlockLevel: number } };
  collectibles: {
    heart: { points: number }; diamond: { points: number }; repeatPoints: number;
    diamondFromLevel: number; edgeColumns: number; endlessHeartChance: number;
  };
  roadThemes: {
    fromLevel: number; cycle: RoadTraffic[]; share: number;
    cows: AnimalTheme; deer: AnimalTheme;
    train: { tracks: Range; speedFactor: number; minSpeed: number; cars: Range; locoLen: number; carLen: number; loop: number; warnSeconds: number; colors: string[] };
    endless: Record<RoadTraffic, number>; endlessFrom: number;
    intro: Record<Exclude<RoadTraffic, 'cars'>, { title: string; tip: string }>;
  };
  endless: { unlockLevel: number; startSpeed: number; speedPerScore: number; lanes: Range; lookAheadRows: number; keepBehindRows: number };
  daily: { baseLevel: number };
  store: { items: StoreItemDef[] };
  achievements: AchievementDef[];
}

export const CONFIG = raw as unknown as GameConfig;

export function worldForLevel(n: number): WorldDef {
  for (const w of CONFIG.worlds) if (n >= w.levels[0] && n <= w.levels[1]) return w;
  return CONFIG.worlds[CONFIG.worlds.length - 1];
}

export function mechanicDef(id: string): MechanicDef | undefined {
  return CONFIG.mechanics.find((m) => m.id === id);
}
