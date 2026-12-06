import type { TemperatureModel } from './terrainTemperature';

export interface WorldMeta {
  seed: number;
  width: number;
  height: number;
  chunkSize: number;
  wrapMode: 'toroidal';
  temperatureModel?: TemperatureModel;
  terrain: { minHeight: number; maxHeight: number; seaLevel: number };
  simulation: { tickMs: number; ticksPerDay?: number };
}

export type Layer = 'height' | 'groundType' | 'waterDepth';

export interface CarriedFruit {
  kind: 'fruit';
  sourceId: string;
  definitionId: string | null;
  pickedTick: number;
}

export interface Chunk {
  cx: number;
  cy: number;
  size: number;
  layers: Partial<Record<Layer, number[] | string[]>>;
}

export interface Agent {
  id: string;
  type: 'agent';
  x: number;
  y: number;
  state: string;
  currentAction?: string | null;
  behavior?: { id: string; startedTick: number; stepIndex: number; stepTicksLeft: number } | null;
  dead?: boolean;
  currentGoal?: { type: string; targetX: number; targetY: number } | null;
  hunger?: number;
  thirst?: number;
  tiredness?: number;
  age?: number;
  ageDays?: number;
  birthTick?: number;
  lifeStage?: 'juvenile' | 'adult' | 'elder';
  species?: string;
  templateId?: string;
  lifespanDays?: number;
  parentIds?: string[];
  lastBirthTick?: number | null;
  sex?: string;
  facing?: number;
  path?: { x: number; y: number }[];
  movementStartPos?: { x: number; y: number } | null;
  targetPos?: { x: number; y: number } | null;
  movementStartTick?: number | null;
  currentTick?: number;
  isMoving?: boolean;
  moveCellsPerStep?: number;
  timelineTickAt?: number;
  pathRemaining?: number;
  traits?: Record<string, number | string | boolean>;
  effectiveVisionRange?: number;
  temperatureC?: number;
  airHumidityPct?: number;
  soilMoisturePct?: number | null;
  memory?: { kind?: string; type?: string; x?: number; y?: number; confidence?: number }[];
  inventory?: CarriedFruit[];
}

export interface WorldObject {
  id: string;
  type: 'tree' | 'rock' | 'food' | 'water_source' | 'rest_spot';
  x: number;
  y: number;
  definitionId?: string;
}

export interface FoodState {
  stock: number;
  capacity: number;
  depleted: boolean;
  ticksUntilRegrow: number;
  expiresAt?: number | null;
  ticksUntilExpiry?: number | null;
}

export interface WorldObjectDetail extends WorldObject {
  food?: FoodState;
}

export interface ObjectDefinition {
  id: string;
  name: string;
  category: string;
  behavior: WorldObject['type'];
  color: string;
  sprite: string;
  spawn?: {
    strategy: string;
    preferredGroundTypes?: string[];
    minHeight?: number;
    maxHeight?: number;
    candidatesPerChunk?: number;
  };
  lifecycle?: { dynamicLifetimeTicks: number };
}

export interface ObjectCatalog {
  definitions: ObjectDefinition[];
}

export interface ViewRect { x: number; y: number; w: number; h: number }
export interface Camera { cx: number; cy: number; ppc: number }
