import type { ScenarioId, UniverseRule } from '@/schema/ruleSchema';

export interface SimEvent {
  t: number;
  universe: 'reality' | 'wrong';
  label: string;
  severity: 'info' | 'warning' | 'critical';
  x?: number;
  y?: number;
}

export interface ReadoutItem {
  label: string;
  realityValue: string;
  wrongValue: string;
  unit?: string;
}

export interface TrailPoint {
  x: number;
  y: number;
  t: number;
}

export interface GravityState {
  kind: 'gravity';
  heavyY: number; // height above floor (m)
  heavyV: number;
  heavyA: number;
  heavyLandedAt: number | null;
  lightY: number;
  lightV: number;
  lightA: number;
  lightLandedAt: number | null;
}

export interface InertiaState {
  kind: 'inertia';
  x: number; // m
  v: number; // m/s
  a: number; // m/s^2
  pushing: boolean;
  trail: TrailPoint[];
}

export interface OrbitState {
  kind: 'orbit';
  x: number; // normalized units (planet radius R = 1.0)
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  r: number;
  speed: number;
  crashed: boolean;
  escaped: boolean;
  apogee: number;
  perigee: number;
  trail: TrailPoint[];
}

export interface ProjectileState {
  kind: 'projectile';
  x: number; // m
  y: number; // m
  vx: number;
  vy: number;
  landed: boolean;
  apexY: number;
  apexX: number;
  rangeX: number;
  trail: TrailPoint[];
}

export interface BrakingState {
  kind: 'braking';
  x: number; // m
  v: number; // m/s
  a: number; // m/s^2
  phase: 'react' | 'brake' | 'stopped' | 'impact';
  reactionDist: number;
  stoppingDist: number;
  barrierX: number; // obstacle placed where wrong-rule expects to stop
  impactSpeedKmh: number;
  doubleX: number; // optional 2x speed ghost car
  doubleV: number;
  doubleStopped: boolean;
}

export interface CompoundingState {
  kind: 'compounding';
  year: number;
  value: number;
  multiple: number;
  points: { year: number; value: number }[];
}

export type UniverseState =
  | GravityState
  | InertiaState
  | OrbitState
  | ProjectileState
  | BrakingState
  | CompoundingState;

export interface FrameSnapshot {
  t: number;
  reality: UniverseState;
  wrong: UniverseState;
  divergencePct: number;
  events: SimEvent[];
}

export interface ScenarioTelemetry {
  t: number;
  duration: number;
  divergencePct: number;
  readouts: ReadoutItem[];
  events: SimEvent[];
  sparkline: number[]; // downsampled 0..100 values over run
  playheadFraction: number;
}

export interface ScenarioControlSpec {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  type: 'range' | 'boolean' | 'select';
  options?: { value: string; label: string }[];
  amber?: boolean;
}

export interface ScenarioDefinition {
  id: ScenarioId;
  title: string;
  shortTitle: string;
  subtitle: string;
  duration: number;
  defaultRule: UniverseRule;
  controls: ScenarioControlSpec[];
  createInitialState: (rule: UniverseRule) => { reality: UniverseState; wrong: UniverseState };
  step: (
    rule: UniverseRule,
    reality: UniverseState,
    wrong: UniverseState,
    t: number,
    dt: number,
    userHoldPush: boolean,
    events: SimEvent[]
  ) => { reality: UniverseState; wrong: UniverseState; divergencePct: number };
  getReadouts: (
    rule: UniverseRule,
    reality: UniverseState,
    wrong: UniverseState
  ) => ReadoutItem[];
}
