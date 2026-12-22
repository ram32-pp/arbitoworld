import { rk4Step2D } from '@/engine/integrators';
import { clamp, type OrbitParams, type UniverseRule } from '@/schema/ruleSchema';
import type {
  OrbitState,
  ReadoutItem,
  ScenarioDefinition,
  SimEvent,
  UniverseState,
} from './types';

// Normalized gravitational units: Planet radius R = 1.0, GM = 1.0
const PLANET_RADIUS = 1.0;
const GM = 1.0;

function initialOrbitRadius(altitudeKm: number): number {
  return PLANET_RADIUS + 0.8 + (altitudeKm / 1600) * 1.1;
}

export const orbitScenario: ScenarioDefinition = {
  id: 'orbit',
  title: 'Orbital Mechanics',
  shortTitle: 'Orbital Mechanics',
  subtitle: 'Kepler / Newton via RK4',
  duration: 15.0,
  defaultRule: {
    scenarioId: 'orbit',
    displayName: 'Inverse-Power Gravity (1/r¹·²⁵)',
    realityEquation: 'a = −GM / r² · r̂',
    wrongEquation: 'a = −GM / r^1.25 · r̂',
    diffHighlight: 'Gravity exponent p = 1.25 ≠ 2.0',
    ahaInsight:
      'Orbits are perpetual free fall balanced by sideways momentum. Only an exact 1/r² gravity law produces closed Kepler ellipses — change the exponent and orbits precess wildly or crash.',
    source: 'preset',
    confidence: 1,
    params: {
      launchSpeedRatio: 1.02,
      altitudeKm: 650,
      gravityExponent: 1.25,
      misconceptionMode: 'inverse-power',
    },
  },
  controls: [
    {
      key: 'launchSpeedRatio',
      label: 'Launch Speed (% of v_c)',
      unit: '×',
      min: 0.65,
      max: 1.45,
      step: 0.01,
      type: 'range',
    },
    {
      key: 'altitudeKm',
      label: 'Initial Altitude',
      unit: 'km',
      min: 250,
      max: 1500,
      step: 50,
      type: 'range',
    },
    {
      key: 'gravityExponent',
      label: 'Wrong Exponent (1/r^p)',
      unit: '',
      min: 0.6,
      max: 3.2,
      step: 0.05,
      type: 'range',
      amber: true,
    },
    {
      key: 'misconceptionMode',
      label: 'Misconception Mode',
      unit: '',
      min: 0,
      max: 1,
      step: 1,
      type: 'select',
      amber: true,
      options: [
        { value: 'inverse-power', label: 'Wrong Gravity Law (1/r^p)' },
        { value: 'thrust-required', label: 'Orbits Need Constant Thrust' },
        { value: 'radial-cutoff', label: 'Zero Gravity Above Space Line' },
      ],
    },
  ],
  createInitialState(rule: UniverseRule) {
    const p = rule.params as OrbitParams;
    const r0 = initialOrbitRadius(p.altitudeKm);
    const vc = Math.sqrt(GM / r0);
    const v0 = vc * p.launchSpeedRatio;

    const base: OrbitState = {
      kind: 'orbit',
      x: r0,
      y: 0,
      vx: 0,
      vy: v0,
      ax: -GM / (r0 * r0),
      ay: 0,
      r: r0,
      speed: v0,
      crashed: false,
      escaped: false,
      apogee: r0,
      perigee: r0,
      trail: [{ x: r0, y: 0, t: 0 }],
    };

    return {
      reality: { ...base, trail: [...base.trail] },
      wrong: { ...base, trail: [...base.trail] },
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
    const p = rule.params as OrbitParams;
    const r = { ...(realityU as OrbitState) };
    const w = { ...(wrongU as OrbitState) };

    const accelReality = (x: number, y: number) => {
      const distSq = x * x + y * y;
      const dist = Math.sqrt(distSq);
      const safeDist = Math.max(dist, 0.35);
      const mag = -GM / (safeDist * safeDist * safeDist);
      return { x: mag * x, y: mag * y };
    };

    if (!r.crashed && !r.escaped) {
      const next = rk4Step2D(r, t, dt, accelReality);
      const dist = Math.hypot(next.x, next.y);
      const a = accelReality(next.x, next.y);
      r.x = next.x;
      r.y = next.y;
      r.vx = next.vx;
      r.vy = next.vy;
      r.ax = a.x;
      r.ay = a.y;
      r.r = dist;
      r.speed = Math.hypot(next.vx, next.vy);
      r.apogee = Math.max(r.apogee, dist);
      r.perigee = Math.min(r.perigee, dist);

      if (dist <= PLANET_RADIUS) {
        r.crashed = true;
        const scale = PLANET_RADIUS / dist;
        r.x *= scale;
        r.y *= scale;
        r.r = PLANET_RADIUS;
        r.vx = 0;
        r.vy = 0;
        events.push({
          t,
          universe: 'reality',
          label: `CRASH ${t.toFixed(2)}s`,
          severity: 'critical',
          x: r.x,
          y: r.y,
        });
      } else if (dist > 6.5) {
        r.escaped = true;
        events.push({
          t,
          universe: 'reality',
          label: `ESCAPE ${t.toFixed(2)}s`,
          severity: 'info',
          x: r.x,
          y: r.y,
        });
      }
    }

    const r0 = initialOrbitRadius(p.altitudeKm);
    const accelWrong = (x: number, y: number, vx: number, vy: number) => {
      const dist = Math.max(Math.hypot(x, y), 0.35);
      if (p.misconceptionMode === 'radial-cutoff') {
        if (dist > r0 * 0.92) {
          return { x: 0, y: 0 };
        }
        const mag = -GM / (dist * dist * dist);
        return { x: mag * x, y: mag * y };
      }
      if (p.misconceptionMode === 'thrust-required') {
        // Without engine thrust, tangential momentum artificially bleeds off -> radial plummet
        const mag = -GM / (dist * dist * dist);
        const rx = x / dist;
        const ry = y / dist;
        const vDotR = vx * rx + vy * ry;
        const vtx = vx - vDotR * rx;
        const vty = vy - vDotR * ry;
        const dragT = 0.72;
        return {
          x: mag * x - dragT * vtx,
          y: mag * y - dragT * vty,
        };
      }
      // Inverse power law 1 / r^p (normalized at initial r0 so initial pull matches)
      const normFactor = Math.pow(r0, p.gravityExponent - 2);
      const aMag = (-GM * normFactor) / Math.pow(dist, p.gravityExponent);
      return { x: aMag * (x / dist), y: aMag * (y / dist) };
    };

    if (!w.crashed && !w.escaped) {
      const next = rk4Step2D(w, t, dt, accelWrong);
      const dist = Math.hypot(next.x, next.y);
      const a = accelWrong(next.x, next.y, next.vx, next.vy);
      w.x = next.x;
      w.y = next.y;
      w.vx = next.vx;
      w.vy = next.vy;
      w.ax = a.x;
      w.ay = a.y;
      w.r = dist;
      w.speed = Math.hypot(next.vx, next.vy);
      w.apogee = Math.max(w.apogee, dist);
      w.perigee = Math.min(w.perigee, dist);

      if (dist <= PLANET_RADIUS) {
        w.crashed = true;
        const scale = PLANET_RADIUS / dist;
        w.x *= scale;
        w.y *= scale;
        w.r = PLANET_RADIUS;
        w.vx = 0;
        w.vy = 0;
        events.push({
          t,
          universe: 'wrong',
          label: `CRASH ${t.toFixed(2)}s`,
          severity: 'critical',
          x: w.x,
          y: w.y,
        });
      } else if (dist > 6.5) {
        w.escaped = true;
        events.push({
          t,
          universe: 'wrong',
          label: `DRIFT LOST ${t.toFixed(2)}s`,
          severity: 'warning',
          x: w.x,
          y: w.y,
        });
      }
    }

    // Sample trail smoothly
    const lastR = r.trail[r.trail.length - 1];
    if (!lastR || t - lastR.t >= 0.05) {
      r.trail = [...r.trail.slice(-260), { x: r.x, y: r.y, t }];
      w.trail = [...w.trail.slice(-260), { x: w.x, y: w.y, t }];
    }

    const posDelta = Math.hypot(r.x - w.x, r.y - w.y);
    const radiusError = Math.abs(r.r - w.r);
    const rawDiv = ((posDelta * 0.45 + radiusError * 0.85) / Math.max(1.2, r0 * 0.9)) * 100;
    const divergencePct = clamp(w.crashed && !r.crashed ? Math.max(rawDiv, 88) : rawDiv, 0, 100);

    return { reality: r, wrong: w, divergencePct };
  },
  getReadouts(_rule, realityU, wrongU): ReadoutItem[] {
    const r = realityU as OrbitState;
    const w = wrongU as OrbitState;
    return [
      {
        label: 'Radius',
        realityValue: `${r.r.toFixed(2)} R`,
        wrongValue: w.crashed ? 'IMPACT' : `${w.r.toFixed(2)} R`,
      },
      {
        label: 'Speed',
        realityValue: `${(r.speed * 7.5).toFixed(1)} km/s`,
        wrongValue: w.crashed ? '0.0 km/s' : `${(w.speed * 7.5).toFixed(1)} km/s`,
      },
      {
        label: 'Status',
        realityValue: r.crashed ? 'Crashed' : r.escaped ? 'Escaped' : 'Stable',
        wrongValue: w.crashed ? 'Crashed' : w.escaped ? 'Escaped' : 'Unstable',
      },
    ];
  },
};
