import { rk4Step2D } from '@/engine/integrators';
import { clamp, type ProjectileParams, type UniverseRule } from '@/schema/ruleSchema';
import type {
  ProjectileState,
  ReadoutItem,
  ScenarioDefinition,
  SimEvent,
  UniverseState,
} from './types';

export const projectileScenario: ScenarioDefinition = {
  id: 'projectile',
  title: 'Projectile Motion',
  shortTitle: 'Projectiles',
  subtitle: 'Medieval Impetus vs. Parabola',
  duration: 8.0,
  defaultRule: {
    scenarioId: 'projectile',
    displayName: 'Medieval Impetus Drop',
    realityEquation: 'x = v₀x·t,  y = v₀y·t − ½gt²',
    wrongEquation: 'Straight line, then vertical drop',
    diffHighlight: 'Gravity delayed until impetus runs out',
    ahaInsight:
      'Before Galileo, scholars believed projectiles flew straight until their impetus ran out, then plunged vertically. In reality, gravity acts from t = 0 while horizontal speed stays constant.',
    source: 'preset',
    confidence: 1,
    params: {
      launchAngleDeg: 45,
      launchSpeed: 38,
      impetusCutoff: 0.65,
      gravity: 9.81,
      airDrag: false,
      wrongMode: 'sharp-drop',
      gravityMultiplier: 1.0,
      dragCoeff: 0,
      heightVelocityCoupling: 1.0,
      speedScale: 1.0,
    },
  },
  controls: [
    { key: 'launchAngleDeg', label: 'Launch Angle (θ)', unit: '°', min: 15, max: 80, step: 1, type: 'range' },
    { key: 'launchSpeed', label: 'Launch Speed (v₀)', unit: 'm/s', min: 18, max: 58, step: 1, type: 'range' },
    { key: 'impetusCutoff', label: 'Impetus Cutoff', unit: '', min: 0.3, max: 0.9, step: 0.05, type: 'range', amber: true },
    { key: 'gravity', label: 'Gravity (g)', unit: 'm/s²', min: 2.0, max: 20.0, step: 0.2, type: 'range' },
    {
      key: 'gravityMultiplier',
      label: 'Wrong Gravity Mult',
      unit: '×',
      min: -1.5,
      max: 4.0,
      step: 0.1,
      type: 'range',
      amber: true,
    },
    {
      key: 'dragCoeff',
      label: 'Wrong Drag Coeff',
      unit: '',
      min: 0,
      max: 1.5,
      step: 0.05,
      type: 'range',
      amber: true,
    },
    {
      key: 'heightVelocityCoupling',
      label: 'Height-Speed Coupling (k)',
      unit: '',
      min: 0,
      max: 3.0,
      step: 0.1,
      type: 'range',
      amber: true,
    },
    { key: 'airDrag', label: 'Air Drag', unit: '', min: 0, max: 1, step: 1, type: 'boolean' },
    {
      key: 'wrongMode',
      label: 'Path Law',
      unit: '',
      min: 0,
      max: 1,
      step: 1,
      type: 'select',
      amber: true,
      options: [
        { value: 'sharp-drop', label: 'Straight Line → Vertical Drop' },
        { value: 'linear-fall', label: 'Linear Diagonal Fall' },
        { value: 'upward-curve', label: 'Upward Curve → Stall' },
        { value: 'ballistic', label: 'Parametric Ballistic (g× / drag)' },
        { value: 'linear-velocity-height', label: 'Speed ∝ Height Gained (|v| = k·h)' },
        { value: 'constant-speed', label: 'Constant Velocity (Zero-g Coast)' },
      ],
    },
  ],
  createInitialState(rule: UniverseRule) {
    const p = rule.params as ProjectileParams;
    const rad = (p.launchAngleDeg * Math.PI) / 180;
    const vx = p.launchSpeed * Math.cos(rad);
    const vy = p.launchSpeed * Math.sin(rad);

    const wAngleDeg = p.angleOverrideDeg ?? p.launchAngleDeg;
    const wRad = (wAngleDeg * Math.PI) / 180;
    const wSpeed = p.launchSpeed * (p.speedScale ?? 1.0);
    const wvx = wSpeed * Math.cos(wRad);
    const wvy = wSpeed * Math.sin(wRad);

    const baseR: ProjectileState = {
      kind: 'projectile',
      x: 0,
      y: 0,
      vx,
      vy,
      landed: false,
      apexX: 0,
      apexY: 0,
      rangeX: 0,
      trail: [{ x: 0, y: 0, t: 0 }],
    };
    const baseW: ProjectileState = {
      kind: 'projectile',
      x: 0,
      y: 0,
      vx: wvx,
      vy: wvy,
      landed: false,
      apexX: 0,
      apexY: 0,
      rangeX: 0,
      trail: [{ x: 0, y: 0, t: 0 }],
    };
    return {
      reality: { ...baseR, trail: [...baseR.trail] },
      wrong: { ...baseW, trail: [...baseW.trail] },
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
    const p = rule.params as ProjectileParams;
    const r = { ...(realityU as ProjectileState) };
    const w = { ...(wrongU as ProjectileState) };

    const rad = (p.launchAngleDeg * Math.PI) / 180;
    const v0x = p.launchSpeed * Math.cos(rad);
    const v0y = p.launchSpeed * Math.sin(rad);
    const idealFlightTime = (2 * v0y) / p.gravity;
    const idealRange = v0x * idealFlightTime;

    // Reality: RK4 parabolic + optional quadratic drag
    if (!r.landed) {
      const accel = (_x: number, _y: number, vx: number, vy: number) => {
        if (!p.airDrag) return { x: 0, y: -p.gravity };
        const speed = Math.hypot(vx, vy);
        const k = 0.008;
        return { x: -k * speed * vx, y: -p.gravity - k * speed * vy };
      };
      const next = rk4Step2D(r, t, dt, accel);
      r.x = next.x;
      r.y = next.y;
      r.vx = next.vx;
      r.vy = next.vy;
      if (r.y > r.apexY) {
        r.apexY = r.y;
        r.apexX = r.x;
      }
      if (r.y <= 0 && t > 0.1) {
        r.y = 0;
        r.landed = true;
        r.rangeX = r.x;
        events.push({
          t,
          universe: 'reality',
          label: `Range ${r.x.toFixed(1)}m`,
          severity: 'info',
          x: r.x,
          y: 0,
        });
      }
    }

    // Wrong Rule: Composable zero-eval parametric laws
    if (!w.landed) {
      const cutoffT = idealFlightTime * p.impetusCutoff * 0.72;
      const gMult = p.gravityMultiplier ?? 1.0;
      const wGravity = p.gravity * gMult;
      const dragC = p.dragCoeff ?? 0;

      if (p.wrongMode === 'ballistic') {
        const accelW = (_x: number, _y: number, vx: number, vy: number) => {
          const speed = Math.hypot(vx, vy);
          const k = dragC * 0.04;
          return { x: -k * speed * vx, y: -wGravity - k * speed * vy };
        };
        const nextW = rk4Step2D(w, t, dt, accelW);
        w.x = clamp(nextW.x, -400, 420);
        w.y = clamp(nextW.y, -2, 220);
        w.vx = nextW.vx;
        w.vy = nextW.vy;
      } else if (p.wrongMode === 'constant-speed') {
        // Zero gravity straight-line coast at launch velocity (with optional drag)
        const dragDecay = dragC > 0 ? Math.max(0, 1 - dragC * dt * 0.8) : 1;
        w.vx *= dragDecay;
        w.vy *= dragDecay;
        w.x = clamp(w.x + w.vx * dt, 0, 420);
        w.y = clamp(w.y + w.vy * dt, -2, 220);
      } else if (p.wrongMode === 'linear-velocity-height') {
        // Non-physical rule: speed magnitude scales with height gained: |v| = k * max(0, y)
        // Small floor speed prevents getting trapped at exact y=0 at launch
        const k = clamp(p.heightVelocityCoupling ?? 1.0, 0.1, 5.0);
        const hGained = Math.max(0, w.y);
        const targetSpeed = clamp(Math.max(4.0, k * hGained), 4.0, 95);
        const curSpeed = Math.hypot(w.vx, w.vy);
        if (curSpeed > 0.01) {
          const dirX = w.vx / curSpeed;
          const dirY = w.vy / curSpeed;
          // Smoothly steer speed toward k*h while gravity curves direction
          const blended = curSpeed + (targetSpeed - curSpeed) * Math.min(1, dt * 8);
          w.vx = dirX * blended;
          w.vy = dirY * blended - wGravity * dt * 0.65;
        }
        // Apply optional drag
        if (dragC > 0) {
          const f = Math.max(0.2, 1 - dragC * dt * 0.4);
          w.vx *= f;
          w.vy *= f;
        }
        w.x = clamp(w.x + w.vx * dt, 0, 420);
        w.y = clamp(w.y + w.vy * dt, -2, 220);
      } else if (p.wrongMode === 'sharp-drop') {
        if (t < cutoffT) {
          w.vx = v0x;
          w.vy = v0y;
          w.x += w.vx * dt;
          w.y += w.vy * dt;
        } else {
          if (w.vx !== 0) {
            events.push({
              t,
              universe: 'wrong',
              label: `Impetus spent ${t.toFixed(2)}s`,
              severity: 'warning',
              x: w.x,
              y: w.y,
            });
          }
          w.vx = 0;
          w.vy -= p.gravity * Math.max(0.2, Math.abs(gMult)) * 1.45 * dt;
          w.y += w.vy * dt;
        }
      } else if (p.wrongMode === 'linear-fall') {
        if (t < cutoffT) {
          w.vx = v0x;
          w.vy = v0y * 0.85;
          w.x += w.vx * dt;
          w.y += w.vy * dt;
        } else {
          w.vx = v0x * 0.85;
          w.vy = -v0y * 1.05;
          w.x += w.vx * dt;
          w.y += w.vy * dt;
        }
      } else {
        // upward-curve -> stall
        if (t < cutoffT) {
          w.vx = v0x * 0.92;
          w.vy = v0y + 4.5 * t;
          w.x += w.vx * dt;
          w.y += w.vy * dt;
        } else {
          w.vx = 0;
          w.vy -= p.gravity * 1.6 * dt;
          w.y += w.vy * dt;
        }
      }

      if (w.y > w.apexY) {
        w.apexY = w.y;
        w.apexX = w.x;
      }
      if (w.y <= 0 && t > 0.1) {
        w.y = 0;
        w.landed = true;
        w.rangeX = w.x;
        events.push({
          t,
          universe: 'wrong',
          label: `Drop ${w.x.toFixed(1)}m`,
          severity: 'critical',
          x: w.x,
          y: 0,
        });
      }
    }

    const lastR = r.trail[r.trail.length - 1];
    if (!lastR || t - lastR.t >= 0.05) {
      r.trail = [...r.trail.slice(-180), { x: r.x, y: r.y, t }];
      w.trail = [...w.trail.slice(-180), { x: w.x, y: w.y, t }];
    }

    const posDiff = Math.hypot(r.x - w.x, r.y - w.y);
    const divergencePct = clamp((posDiff / Math.max(20, idealRange * 0.45)) * 100, 0, 100);

    return { reality: r, wrong: w, divergencePct };
  },
  getReadouts(_rule, realityU, wrongU): ReadoutItem[] {
    const r = realityU as ProjectileState;
    const w = wrongU as ProjectileState;
    return [
      { label: 'Range (x)', realityValue: `${r.x.toFixed(1)}m`, wrongValue: `${w.x.toFixed(1)}m` },
      { label: 'Apex (y)', realityValue: `${r.apexY.toFixed(1)}m`, wrongValue: `${w.apexY.toFixed(1)}m` },
      { label: 'v_x', realityValue: `${r.vx.toFixed(1)}m/s`, wrongValue: `${w.vx.toFixed(1)}m/s` },
    ];
  },
};
