import { symplecticEuler1D } from '@/engine/integrators';
import { clamp, type InertiaParams, type UniverseRule } from '@/schema/ruleSchema';
import type {
  InertiaState,
  ReadoutItem,
  ScenarioDefinition,
  SimEvent,
  UniverseState,
} from './types';

export const inertiaScenario: ScenarioDefinition = {
  id: 'inertia',
  title: 'Force & Inertia',
  shortTitle: 'Force & Inertia',
  subtitle: 'F = mv vs. Newton F = ma',
  duration: 8.5,
  defaultRule: {
    scenarioId: 'inertia',
    displayName: 'Impetus: F = m·v',
    realityEquation: 'F_net = m · a  (dv/dt = F/m)',
    wrongEquation: 'v = F / m  (F = m·v)',
    diffHighlight: 'Force sets velocity, not acceleration',
    ahaInsight:
      'A net force changes velocity; it is not needed to sustain velocity. Once pushed on low-friction ice, Newton’s First Law keeps the sled gliding steadily.',
    source: 'preset',
    confidence: 1,
    params: {
      appliedForce: 120,
      mass: 10,
      frictionMu: 0.03,
      pulseDuration: 1.6,
      velocityDecay: 4.5,
      wrongMode: 'force-equals-mv',
    },
  },
  controls: [
    { key: 'appliedForce', label: 'Applied Force (F)', unit: 'N', min: 20, max: 220, step: 5, type: 'range' },
    { key: 'mass', label: 'Sled Mass (m)', unit: 'kg', min: 2, max: 30, step: 1, type: 'range' },
    { key: 'frictionMu', label: 'Surface Friction (μ)', unit: '', min: 0, max: 0.45, step: 0.01, type: 'range' },
    { key: 'pulseDuration', label: 'Auto-Push Duration', unit: 's', min: 0.4, max: 3.5, step: 0.1, type: 'range' },
    {
      key: 'wrongMode',
      label: 'Wrong Rule Behavior',
      unit: '',
      min: 0,
      max: 1,
      step: 1,
      type: 'select',
      amber: true,
      options: [
        { value: 'force-equals-mv', label: 'F = m·v (No Coasting)' },
        { value: 'instant-stop', label: 'Instant Stop When F=0' },
        { value: 'decay', label: 'Rapid Impetus Decay' },
      ],
    },
  ],
  createInitialState() {
    const base: InertiaState = {
      kind: 'inertia',
      x: 0,
      v: 0,
      a: 0,
      pushing: true,
      trail: [{ x: 0, y: 0, t: 0 }],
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
    userHoldPush: boolean,
    events: SimEvent[]
  ) {
    const p = rule.params as InertiaParams;
    const r = { ...(realityU as InertiaState) };
    const w = { ...(wrongU as InertiaState) };

    const activePush = userHoldPush || t <= p.pulseDuration;
    const fPush = activePush ? p.appliedForce : 0;
    const prevPushing = r.pushing;
    r.pushing = activePush;
    w.pushing = activePush;

    if (prevPushing && !activePush) {
      events.push({
        t,
        universe: 'wrong',
        label: `Push ended ${t.toFixed(2)}s`,
        severity: 'warning',
      });
    }

    // Reality: Newton 2nd Law F_net = F_push - mu * m * g
    const frictionForce = r.v > 0.001 ? p.frictionMu * p.mass * 9.81 : 0;
    const fNet = fPush - frictionForce;
    let aR = fNet / p.mass;
    if (!activePush && Math.abs(r.v) < 0.05 && p.frictionMu > 0) {
      aR = 0;
      r.v = 0;
    }
    const nextR = symplecticEuler1D(r.x, r.v, aR, dt);
    r.x = nextR.pos;
    r.v = Math.max(0, nextR.vel);
    r.a = aR;

    // Wrong Rule
    if (p.wrongMode === 'instant-stop') {
      if (activePush) {
        const nextW = symplecticEuler1D(w.x, w.v, fPush / p.mass, dt);
        w.x = nextW.pos;
        w.v = nextW.vel;
        w.a = fPush / p.mass;
      } else {
        w.v = 0;
        w.a = 0;
      }
    } else if (p.wrongMode === 'force-equals-mv') {
      const targetV = fPush / p.mass;
      const dv = (targetV - w.v) * Math.min(1, dt * 16);
      w.a = dv / Math.max(dt, 1e-4);
      w.v = Math.max(0, w.v + dv);
      w.x = w.x + w.v * dt;
    } else {
      // Rapid impetus decay
      if (activePush) {
        const nextW = symplecticEuler1D(w.x, w.v, fPush / p.mass, dt);
        w.x = nextW.pos;
        w.v = nextW.vel;
        w.a = fPush / p.mass;
      } else {
        const decayA = -p.velocityDecay * w.v;
        const nextW = symplecticEuler1D(w.x, w.v, decayA, dt);
        w.x = nextW.pos;
        w.v = Math.max(0, nextW.vel);
        w.a = decayA;
      }
    }

    // Keep compact velocity-time trail for sparkline overlay (x=t, y=v)
    const lastR = r.trail[r.trail.length - 1];
    if (!lastR || t - lastR.t >= 0.08) {
      r.trail = [...r.trail.slice(-110), { x: r.x, y: r.v, t }];
      w.trail = [...w.trail.slice(-110), { x: w.x, y: w.v, t }];
    }

    const posDiff = Math.abs(r.x - w.x);
    const refScale = Math.max(25, r.x * 0.6 + 20);
    const divergencePct = clamp((posDiff / refScale) * 100, 0, 100);

    return { reality: r, wrong: w, divergencePct };
  },
  getReadouts(_rule, realityU, wrongU): ReadoutItem[] {
    const r = realityU as InertiaState;
    const w = wrongU as InertiaState;
    return [
      { label: 'Distance', realityValue: `${r.x.toFixed(1)}m`, wrongValue: `${w.x.toFixed(1)}m` },
      { label: 'Velocity', realityValue: `${r.v.toFixed(1)}m/s`, wrongValue: `${w.v.toFixed(1)}m/s` },
      { label: 'Accel', realityValue: `${r.a.toFixed(1)}m/s²`, wrongValue: `${w.a.toFixed(1)}m/s²` },
    ];
  },
};
