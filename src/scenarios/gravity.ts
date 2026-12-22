import { symplecticEuler1D } from '@/engine/integrators';
import { clamp, type GravityParams, type UniverseRule } from '@/schema/ruleSchema';
import type {
  GravityState,
  ReadoutItem,
  ScenarioDefinition,
  SimEvent,
  UniverseState,
} from './types';

function dragAccel(mass: number, v: number, enabled: boolean): number {
  if (!enabled) return 0;
  // Realistic physical contrast: heavy compact sphere vs light wide feather-like body
  // Drag factor scales inversely with sqrt(m) for cross-section realism
  const cDA = mass > 4 ? 0.015 : 0.14;
  const rho = 1.225;
  const force = 0.5 * rho * cDA * v * Math.abs(v);
  return force / Math.max(0.05, mass);
}

export const gravityScenario: ScenarioDefinition = {
  id: 'gravity',
  title: 'Free Fall & Air Resistance',
  shortTitle: 'Free Fall',
  subtitle: 'Aristotle vs. Galileo',
  duration: 6.5,
  defaultRule: {
    scenarioId: 'gravity',
    displayName: "Aristotle's Heavy Drop",
    realityEquation: 'a = g  (independent of m)',
    wrongEquation: 'a = g · (m / m₀)^0.85',
    diffHighlight: 'Mass exponent k = 0.85 ≠ 0',
    ahaInsight:
      'Gravity pulls harder on heavier objects, but their inertia resists acceleration by the exact same factor, so mass cancels out. Only air drag separates a feather from a hammer.',
    source: 'preset',
    confidence: 1,
    params: {
      heavyMass: 12,
      lightMass: 1,
      gravity: 9.81,
      airResistance: false,
      massExponent: 0.85,
      dropHeight: 60,
    },
  },
  controls: [
    { key: 'heavyMass', label: 'Heavy Mass (m₁)', unit: 'kg', min: 1, max: 60, step: 0.5, type: 'range' },
    { key: 'lightMass', label: 'Light Mass (m₂)', unit: 'kg', min: 0.1, max: 10, step: 0.1, type: 'range' },
    { key: 'gravity', label: 'Gravity (g)', unit: 'm/s²', min: 1.6, max: 24.8, step: 0.1, type: 'range' },
    { key: 'airResistance', label: 'Atmosphere Drag', unit: '', min: 0, max: 1, step: 1, type: 'boolean' },
    {
      key: 'massExponent',
      label: 'Wrong Mass Exponent (k)',
      unit: '',
      min: -1.0,
      max: 1.6,
      step: 0.05,
      type: 'range',
      amber: true,
    },
  ],
  createInitialState(rule: UniverseRule) {
    const p = rule.params as GravityParams;
    const h = p.dropHeight;
    const base: GravityState = {
      kind: 'gravity',
      heavyY: h,
      heavyV: 0,
      heavyA: -p.gravity,
      heavyLandedAt: null,
      lightY: h,
      lightV: 0,
      lightA: -p.gravity,
      lightLandedAt: null,
    };
    return {
      reality: { ...base },
      wrong: { ...base },
    };
  },
  step(
    rule: UniverseRule,
    realityU: UniverseState,
    wrongU: UniverseState,
    t: number,
    dt: number,
    _userHoldPush: boolean,
    events: SimEvent[]
  ) {
    const p = rule.params as GravityParams;
    const r = { ...(realityU as GravityState) };
    const w = { ...(wrongU as GravityState) };
    const g = p.gravity;
    const mRef = Math.max(0.5, Math.sqrt(p.heavyMass * p.lightMass));

    // Reality: a = -g + drag/m (when air drag toggled on)
    if (r.heavyLandedAt === null) {
      const a = -g + dragAccel(p.heavyMass, -r.heavyV, p.airResistance);
      r.heavyA = a;
      const next = symplecticEuler1D(r.heavyY, r.heavyV, a, dt);
      if (next.pos <= 0) {
        r.heavyY = 0;
        r.heavyV = 0;
        r.heavyLandedAt = t;
        events.push({
          t,
          universe: 'reality',
          label: `m₁ impact ${t.toFixed(2)}s`,
          severity: 'info',
        });
      } else {
        r.heavyY = next.pos;
        r.heavyV = next.vel;
      }
    }

    if (r.lightLandedAt === null) {
      const a = -g + dragAccel(p.lightMass, -r.lightV, p.airResistance);
      r.lightA = a;
      const next = symplecticEuler1D(r.lightY, r.lightV, a, dt);
      if (next.pos <= 0) {
        r.lightY = 0;
        r.lightV = 0;
        r.lightLandedAt = t;
        events.push({
          t,
          universe: 'reality',
          label: `m₂ impact ${t.toFixed(2)}s`,
          severity: 'info',
        });
      } else {
        r.lightY = next.pos;
        r.lightV = next.vel;
      }
    }

    // Wrong Rule: a = -g * (m / mRef)^k (clamped so it stays numerically finite & legible)
    const heavyScale = clamp(Math.pow(p.heavyMass / mRef, p.massExponent), 0.12, 4.5);
    const lightScale = clamp(Math.pow(p.lightMass / mRef, p.massExponent), 0.12, 4.5);

    if (w.heavyLandedAt === null) {
      const a = -g * heavyScale + dragAccel(p.heavyMass, -w.heavyV, p.airResistance);
      w.heavyA = a;
      const next = symplecticEuler1D(w.heavyY, w.heavyV, a, dt);
      if (next.pos <= 0) {
        w.heavyY = 0;
        w.heavyV = 0;
        w.heavyLandedAt = t;
        events.push({
          t,
          universe: 'wrong',
          label: `m₁ hit ${t.toFixed(2)}s`,
          severity: 'warning',
        });
      } else {
        w.heavyY = next.pos;
        w.heavyV = next.vel;
      }
    }

    if (w.lightLandedAt === null) {
      const a = -g * lightScale + dragAccel(p.lightMass, -w.lightV, p.airResistance);
      w.lightA = a;
      const next = symplecticEuler1D(w.lightY, w.lightV, a, dt);
      if (next.pos <= 0) {
        w.lightY = 0;
        w.lightV = 0;
        w.lightLandedAt = t;
        events.push({
          t,
          universe: 'wrong',
          label: `m₂ hit ${t.toFixed(2)}s`,
          severity: 'critical',
        });
      } else {
        w.lightY = next.pos;
        w.lightV = next.vel;
      }
    }

    const diffHeavy = Math.abs(r.heavyY - w.heavyY);
    const diffLight = Math.abs(r.lightY - w.lightY);
    const divergencePct = clamp(((diffHeavy + diffLight) / (p.dropHeight * 0.9)) * 100, 0, 100);

    return { reality: r, wrong: w, divergencePct };
  },
  getReadouts(rule, realityU, wrongU): ReadoutItem[] {
    const r = realityU as GravityState;
    const w = wrongU as GravityState;
    const p = rule.params as GravityParams;
    const rGap =
      r.heavyLandedAt !== null && r.lightLandedAt !== null
        ? `${Math.abs(r.lightLandedAt - r.heavyLandedAt).toFixed(2)}s`
        : `${Math.abs(r.heavyY - r.lightY).toFixed(1)}m`;
    const wGap =
      w.heavyLandedAt !== null && w.lightLandedAt !== null
        ? `${Math.abs(w.lightLandedAt - w.heavyLandedAt).toFixed(2)}s`
        : `${Math.abs(w.heavyY - w.lightY).toFixed(1)}m`;
    return [
      {
        label: 'm₁ height',
        realityValue: `${r.heavyY.toFixed(1)}m`,
        wrongValue: `${w.heavyY.toFixed(1)}m`,
      },
      {
        label: 'm₂ height',
        realityValue: `${r.lightY.toFixed(1)}m`,
        wrongValue: `${w.lightY.toFixed(1)}m`,
      },
      {
        label: p.airResistance ? 'Gap (Air On)' : 'Gap (Vacuum)',
        realityValue: rGap,
        wrongValue: wGap,
      },
    ];
  },
};
