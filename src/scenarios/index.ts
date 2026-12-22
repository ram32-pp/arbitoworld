import type { ScenarioId, UniverseRule } from '@/schema/ruleSchema';
import { brakingScenario } from './braking';
import { compoundingScenario } from './compounding';
import { gravityScenario } from './gravity';
import { inertiaScenario } from './inertia';
import { orbitScenario } from './orbit';
import { projectileScenario } from './projectile';
import type { ScenarioDefinition } from './types';

export const SCENARIOS: Record<ScenarioId, ScenarioDefinition> = {
  orbit: orbitScenario,
  gravity: gravityScenario,
  braking: brakingScenario,
  projectile: projectileScenario,
  inertia: inertiaScenario,
  compounding: compoundingScenario,
};

export const SCENARIO_LIST: ScenarioDefinition[] = [
  orbitScenario,
  gravityScenario,
  brakingScenario,
  projectileScenario,
  inertiaScenario,
  compoundingScenario,
];

export interface HistoricalPreset {
  id: string;
  label: string;
  era: string;
  summary: string;
  rule: UniverseRule;
}

export const HISTORICAL_PRESETS: HistoricalPreset[] = [
  {
    id: 'aristotle-drop',
    label: "Aristotle's Heavy Fall",
    era: '350 BCE',
    summary: 'Heavy bodies fall faster purely due to their weight.',
    rule: gravityScenario.defaultRule,
  },
  {
    id: 'feather-air',
    label: 'Feather vs. Hammer (Air)',
    era: '1589 CE',
    summary: 'Why everyday intuition gets fooled in an atmosphere.',
    rule: {
      ...gravityScenario.defaultRule,
      displayName: 'Air Drag Illusion',
      realityEquation: 'a = g − (c_d·ρ·A / 2m)·v|v|',
      wrongEquation: 'a = g · (m / m₀)^0.85',
      diffHighlight: 'Drag mimics mass-dependent gravity',
      params: {
        heavyMass: 12,
        lightMass: 0.4,
        gravity: 9.81,
        airResistance: true,
        massExponent: 0.85,
        dropHeight: 60,
      },
    } as UniverseRule,
  },
  {
    id: 'constant-thrust-orbit',
    label: 'Constant-Thrust Orbit',
    era: 'Common Myth',
    summary: 'Satellites plummet the moment their engines turn off.',
    rule: {
      ...orbitScenario.defaultRule,
      displayName: 'Constant-Thrust Orbit',
      wrongEquation: 'v_θ decays without engine thrust',
      diffHighlight: 'Tangential inertia removed',
      ahaInsight:
        'Spacecraft do not fire engines to stay in orbit. Once accelerated sideways to orbital speed, vacuum lets them coast in perpetual free fall around Earth.',
      params: {
        launchSpeedRatio: 1.0,
        altitudeKm: 650,
        gravityExponent: 2.0,
        misconceptionMode: 'thrust-required',
      },
    } as UniverseRule,
  },
  {
    id: 'inverse-linear-gravity',
    label: 'Inverse-Linear Gravity (1/r)',
    era: 'Counterfactual',
    summary: 'Gravity weakens linearly with distance instead of 1/r².',
    rule: {
      ...orbitScenario.defaultRule,
      displayName: '1/r Gravity Law',
      wrongEquation: 'a = −GM / r^1.00 · r̂',
      diffHighlight: 'Exponent p = 1.0 ≠ 2.0',
      params: {
        launchSpeedRatio: 1.05,
        altitudeKm: 700,
        gravityExponent: 1.0,
        misconceptionMode: 'inverse-power',
      },
    } as UniverseRule,
  },
  {
    id: 'medieval-impetus',
    label: 'Medieval Impetus Arc',
    era: '1340 CE',
    summary: 'Cannonballs fly straight until impetus runs out, then drop.',
    rule: projectileScenario.defaultRule,
  },
  {
    id: 'f-equals-mv',
    label: 'Impetus: F = m·v',
    era: 'Pre-Newton',
    summary: 'Constant motion requires continuous applied force.',
    rule: inertiaScenario.defaultRule,
  },
  {
    id: 'linear-braking',
    label: 'Linear Stopping Distance',
    era: 'Driver Bias',
    summary: 'Doubling speed from 50 to 100 km/h doubles braking distance.',
    rule: brakingScenario.defaultRule,
  },
  {
    id: 'black-ice-braking',
    label: 'Black Ice Overshoot',
    era: 'Road Physics',
    summary: '100 km/h linear intuition vs. μ = 0.16 winter grip.',
    rule: {
      ...brakingScenario.defaultRule,
      displayName: 'Black Ice Linear Bias',
      params: {
        speedKmh: 90,
        frictionMu: 0.16,
        reactionTime: 0.8,
        speedExponent: 1.0,
        compareDoubleSpeed: true,
      },
    } as UniverseRule,
  },
  {
    id: 'simple-linear-interest',
    label: 'Simple Linear Interest',
    era: 'Finance Bias',
    summary: 'Extrapolating 10% annual returns additively over 30 years.',
    rule: compoundingScenario.defaultRule,
  },
];

export const EXAMPLE_PROMPTS: string[] = [
  'heavier objects fall 3x faster',
  'no thrust means orbits crash',
  'doubling speed doubles braking distance',
];

export function getScenarioDef(id: ScenarioId): ScenarioDefinition {
  return SCENARIOS[id];
}
