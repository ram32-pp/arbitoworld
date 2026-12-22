import { symplecticEuler1D } from '@/engine/integrators';
import { clamp, type BrakingParams, type UniverseRule } from '@/schema/ruleSchema';
import type {
  BrakingState,
  ReadoutItem,
  ScenarioDefinition,
  SimEvent,
  UniverseState,
} from './types';

const G = 9.81;

function calcWrongStoppingDist(vMs: number, reactionTime: number, mu: number, exponent: number): number {
  const react = vMs * reactionTime;
  const vRef = 50 / 3.6; // anchor at 50 km/h where intuition is calibrated
  const baseBrakeAtRef = (vRef * vRef) / (2 * mu * G);
  const wrongBrake = baseBrakeAtRef * Math.pow(vMs / vRef, exponent);
  return react + wrongBrake;
}

export const brakingScenario: ScenarioDefinition = {
  id: 'braking',
  title: 'Braking & Kinetic Energy',
  shortTitle: 'Braking Distance',
  subtitle: 'Linear Intuition vs. v² Reality',
  duration: 9.0,
  defaultRule: {
    scenarioId: 'braking',
    displayName: 'Linear Stopping Intuition',
    realityEquation: 'd = v·t_r + v² / (2·μ·g)',
    wrongEquation: 'd = v·t_r + k · v^1.0',
    diffHighlight: 'Velocity exponent 1.0 ≠ 2.0',
    ahaInsight:
      'Kinetic energy grows with the square of speed (½mv²). Doubling speed from 50 to 100 km/h quadruples braking distance — placing the barrier where linear intuition expects to stop causes a brutal impact.',
    source: 'preset',
    confidence: 1,
    params: {
      speedKmh: 100,
      frictionMu: 0.72,
      reactionTime: 0.8,
      speedExponent: 1.0,
      compareDoubleSpeed: false,
    },
  },
  controls: [
    { key: 'speedKmh', label: 'Vehicle Speed', unit: 'km/h', min: 30, max: 160, step: 5, type: 'range' },
    { key: 'frictionMu', label: 'Road Grip (μ)', unit: '', min: 0.15, max: 0.9, step: 0.03, type: 'range' },
    { key: 'reactionTime', label: 'Reaction Time', unit: 's', min: 0.3, max: 1.8, step: 0.1, type: 'range' },
    { key: 'speedExponent', label: 'Wrong Exponent (k)', unit: '', min: 0.6, max: 2.0, step: 0.1, type: 'range', amber: true },
    { key: 'compareDoubleSpeed', label: '2× Speed Ghost Compare', unit: '', min: 0, max: 1, step: 1, type: 'boolean' },
  ],
  createInitialState(rule: UniverseRule) {
    const p = rule.params as BrakingParams;
    const v0 = p.speedKmh / 3.6;
    const barrierX = calcWrongStoppingDist(v0, p.reactionTime, p.frictionMu, p.speedExponent);

    const base: BrakingState = {
      kind: 'braking',
      x: 0,
      v: v0,
      a: 0,
      phase: 'react',
      reactionDist: 0,
      stoppingDist: 0,
      barrierX,
      impactSpeedKmh: 0,
      doubleX: 0,
      doubleV: v0 * 0.5, // compare half/double cleanly
      doubleStopped: false,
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
    const p = rule.params as BrakingParams;
    const r = { ...(realityU as BrakingState) };
    const w = { ...(wrongU as BrakingState) };
    const v0 = p.speedKmh / 3.6;
    const realDecel = p.frictionMu * G;

    // Reality braking physics
    if (r.phase !== 'stopped') {
      if (t < p.reactionTime) {
        r.phase = 'react';
        r.a = 0;
        r.x += r.v * dt;
        r.reactionDist = r.x;
      } else {
        const next = symplecticEuler1D(r.x, r.v, -realDecel, dt);
        r.a = -realDecel;
        if (next.vel <= 0) {
          r.v = 0;
          r.phase = 'stopped';
          r.stoppingDist = r.x;
          events.push({
            t,
            universe: 'reality',
            label: `Stopped ${r.x.toFixed(1)}m`,
            severity: 'info',
            x: r.x,
          });
        } else {
          // Record impact speed when passing linear-intuition barrier
          if (r.x < r.barrierX && next.pos >= r.barrierX && r.impactSpeedKmh === 0) {
            r.impactSpeedKmh = next.vel * 3.6;
            events.push({
              t,
              universe: 'reality',
              label: `BREACH ${r.impactSpeedKmh.toFixed(0)} km/h`,
              severity: 'critical',
              x: r.barrierX,
            });
          }
          r.x = next.pos;
          r.v = next.vel;
          r.phase = 'brake';
          r.stoppingDist = r.x;
        }
      }
    }

    // Wrong rule braking physics (calibrated to wrong stopping distance)
    const wrongTotalDist = calcWrongStoppingDist(v0, p.reactionTime, p.frictionMu, p.speedExponent);
    const wrongBrakeDist = Math.max(1, wrongTotalDist - v0 * p.reactionTime);
    const wrongDecel = (v0 * v0) / (2 * wrongBrakeDist);

    if (w.phase !== 'stopped') {
      if (t < p.reactionTime) {
        w.phase = 'react';
        w.a = 0;
        w.x += w.v * dt;
        w.reactionDist = w.x;
      } else {
        const next = symplecticEuler1D(w.x, w.v, -wrongDecel, dt);
        w.a = -wrongDecel;
        if (next.vel <= 0) {
          w.v = 0;
          w.phase = 'stopped';
          w.stoppingDist = w.x;
          events.push({
            t,
            universe: 'wrong',
            label: `Assumed stop ${w.x.toFixed(1)}m`,
            severity: 'warning',
            x: w.x,
          });
        } else {
          w.x = next.pos;
          w.v = next.vel;
          w.phase = 'brake';
          w.stoppingDist = w.x;
        }
      }
    }

    // Half-speed comparison car (shows 4x ratio visually)
    if (!r.doubleStopped) {
      if (t < p.reactionTime) {
        r.doubleX += r.doubleV * dt;
      } else {
        const nextD = symplecticEuler1D(r.doubleX, r.doubleV, -realDecel, dt);
        if (nextD.vel <= 0) {
          r.doubleV = 0;
          r.doubleStopped = true;
        } else {
          r.doubleX = nextD.pos;
          r.doubleV = nextD.vel;
        }
      }
    }

    const diff = Math.abs(r.x - w.x);
    const realTotal = v0 * p.reactionTime + (v0 * v0) / (2 * realDecel);
    const divergencePct = clamp((diff / Math.max(15, realTotal * 0.55)) * 100, 0, 100);

    return { reality: r, wrong: w, divergencePct };
  },
  getReadouts(rule, realityU, wrongU): ReadoutItem[] {
    const p = rule.params as BrakingParams;
    const r = realityU as BrakingState;
    const w = wrongU as BrakingState;
    const v0 = p.speedKmh / 3.6;
    const realFinal = v0 * p.reactionTime + (v0 * v0) / (2 * p.frictionMu * G);
    const wrongFinal = calcWrongStoppingDist(v0, p.reactionTime, p.frictionMu, p.speedExponent);
    const overshoot = Math.max(0, realFinal - wrongFinal);
    return [
      { label: 'Stop Dist', realityValue: `${realFinal.toFixed(1)}m`, wrongValue: `${wrongFinal.toFixed(1)}m` },
      { label: 'Overshoot', realityValue: `+${overshoot.toFixed(1)}m`, wrongValue: '0.0m (assumed)' },
      {
        label: 'At Barrier',
        realityValue: r.impactSpeedKmh > 0 ? `${r.impactSpeedKmh.toFixed(0)} km/h` : 'Safe',
        wrongValue: `${w.v === 0 ? '0' : (w.v * 3.6).toFixed(0)} km/h`,
      },
    ];
  },
};
