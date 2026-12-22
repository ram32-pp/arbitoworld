import type {
  BrakingState,
  CompoundingState,
  FrameSnapshot,
  GravityState,
  InertiaState,
  OrbitState,
  ProjectileState,
  SimEvent,
} from '@/scenarios/types';
import type {
  BrakingParams,
  CompoundingParams,
  GravityParams,
  InertiaParams,
  OrbitParams,
  UniverseRule,
  VisualOptions,
} from '@/schema/ruleSchema';
import {
  drawDashedErrorBridge,
  drawGrid,
  drawMonoTag,
  drawRibbonTrail,
  drawShockwave,
  drawStrobeDot,
  drawVector,
  MONO_FONT,
  MONO_FONT_SMALL,
} from './primitives';

export interface RenderContext {
  ctx: CanvasRenderingContext2D;
  x: number;
  y: number;
  w: number;
  h: number;
  rule: UniverseRule;
  snap: FrameSnapshot;
  visuals: VisualOptions;
  mode: 'reality' | 'wrong' | 'overlay';
  realityColor: string;
  wrongColor: string;
}

export function renderPane(rc: RenderContext): void {
  const { ctx, x, y, w, h, rule, visuals } = rc;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x, y);

  if (visuals.showGrid) {
    drawGrid(ctx, w, h, Math.max(36, Math.min(54, Math.floor(Math.min(w, h) / 10))));
  }

  switch (rule.scenarioId) {
    case 'orbit':
      renderOrbit(rc);
      break;
    case 'gravity':
      renderGravity(rc);
      break;
    case 'braking':
      renderBraking(rc);
      break;
    case 'projectile':
      renderProjectile(rc);
      break;
    case 'inertia':
      renderInertia(rc);
      break;
    case 'compounding':
      renderCompounding(rc);
      break;
  }

  ctx.restore();
}

function getLatestEvent(events: SimEvent[], universe: 'reality' | 'wrong'): SimEvent | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e && e.universe === universe) return e;
  }
  return null;
}

// --- 1. Orbital Mechanics ---
function renderOrbit(rc: RenderContext): void {
  const { ctx, w, h, snap, visuals, mode, realityColor, wrongColor, rule } = rc;
  const cx = w / 2;
  const cy = h / 2 - 4;
  const scale = Math.min(w, h) * 0.145;
  const p = rule.params as OrbitParams;
  const rState = snap.reality as OrbitState;
  const wState = snap.wrong as OrbitState;

  // Altitude reference rings
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 6]);
  for (const ring of [1.8, 2.6, 3.4]) {
    ctx.beginPath();
    ctx.arc(cx, cy, ring * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Planet body (flat architectural dark sphere with crisp rim hairline)
  const planetR = scale * 1.0;
  const grad = ctx.createRadialGradient(
    cx - planetR * 0.3,
    cy - planetR * 0.3,
    planetR * 0.1,
    cx,
    cy,
    planetR
  );
  grad.addColorStop(0, '#18202C');
  grad.addColorStop(1, '#0A0D12');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, planetR, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(cx, cy, planetR, 0, Math.PI * 2);
  ctx.stroke();

  // Inner latitude hairlines for geometric texture
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(cx, cy, planetR, planetR * 0.36, -0.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const drawBody = (st: OrbitState, color: string, label: string, isGhost = false) => {
    const px = cx + st.x * scale;
    const py = cy - st.y * scale;

    if (visuals.showTrails && st.trail.length > 1) {
      const pts = st.trail.map((pt) => ({ x: cx + pt.x * scale, y: cy - pt.y * scale }));
      drawRibbonTrail(ctx, pts, color, isGhost ? 1.5 : 2.1, isGhost);
    }

    if (visuals.showStrobe && !isGhost) {
      const stride = Math.max(8, Math.floor(st.trail.length / 8));
      for (let i = 0; i < st.trail.length - 2; i += stride) {
        const pt = st.trail[i];
        if (!pt) continue;
        drawStrobeDot(ctx, cx + pt.x * scale, cy - pt.y * scale, 2.5, color, 0.25);
      }
    }

    if (visuals.showVectors && !st.crashed && !isGhost) {
      drawVector(ctx, px, py, st.vx * 36, -st.vy * 36, color, 'v', 52);
      drawVector(ctx, px, py, st.ax * 70, -st.ay * 70, 'rgba(148,163,184,0.75)', 'g', 40);
    }

    // Spacecraft / satellite node
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, st.crashed ? 4.5 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#08090C';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    if (st.crashed) {
      const crashEvt = getLatestEvent(snap.events, label === 'R' ? 'reality' : 'wrong');
      if (crashEvt) {
        drawShockwave(ctx, px, py, snap.t - crashEvt.t, color, 52);
        drawMonoTag(ctx, crashEvt.label, px + 10, py - 10, color);
      }
    }
  };

  if (mode === 'reality') {
    drawBody(rState, realityColor, 'R');
    drawMonoTag(ctx, `R₀ = ${rState.r.toFixed(2)} R`, cx, cy + 4, '#94A3B8', 'center');
  } else if (mode === 'wrong') {
    drawBody(wState, wrongColor, 'W');
    const tag =
      p.misconceptionMode === 'thrust-required'
        ? 'THRUST = 0'
        : p.misconceptionMode === 'radial-cutoff'
          ? 'g = 0 CUTOFF'
          : `1 / r^${p.gravityExponent.toFixed(2)}`;
    drawMonoTag(ctx, tag, cx, cy + 4, wrongColor, 'center');
  } else {
    drawBody(rState, realityColor, 'R', true);
    drawBody(wState, wrongColor, 'W', false);
    drawDashedErrorBridge(
      ctx,
      cx + rState.x * scale,
      cy - rState.y * scale,
      cx + wState.x * scale,
      cy - wState.y * scale,
      wrongColor,
      `Δr ${(Math.hypot(rState.x - wState.x, rState.y - wState.y)).toFixed(2)}R`
    );
  }
}

// --- 2. Free Fall & Air Resistance ---
function renderGravity(rc: RenderContext): void {
  const { ctx, w, h, rule, snap, visuals, mode, realityColor, wrongColor } = rc;
  const p = rule.params as GravityParams;
  const r = snap.reality as GravityState;
  const wr = snap.wrong as GravityState;

  const topY = Math.max(76, h * 0.16);
  const floorY = h - Math.max(138, h * 0.22);
  const span = Math.max(120, floorY - topY);
  const hMax = p.dropHeight;
  const yOf = (meters: number) => floorY - (meters / hMax) * span;

  // Architectural drop shaft rulers
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w * 0.16, floorY + 0.5);
  ctx.lineTo(w * 0.84, floorY + 0.5);
  ctx.stroke();

  // Floor plate ticks
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.font = MONO_FONT_SMALL;
  ctx.fillStyle = '#5B6577';
  const stepM = hMax >= 80 ? 20 : 15;
  for (let m = 0; m <= hMax; m += stepM) {
    const ty = yOf(m);
    ctx.beginPath();
    ctx.moveTo(w * 0.16, ty + 0.5);
    ctx.lineTo(w * 0.185, ty + 0.5);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillText(`${m}m`, w * 0.15, ty + 3);
  }
  ctx.restore();

  const xHeavy = mode === 'overlay' ? w * 0.36 : w * 0.38;
  const xLight = mode === 'overlay' ? w * 0.64 : w * 0.66;

  // Subtle vertical drop guide lines
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.moveTo(xHeavy, topY);
  ctx.lineTo(xHeavy, floorY);
  ctx.moveTo(xLight, topY);
  ctx.lineTo(xLight, floorY);
  ctx.stroke();
  ctx.restore();

  const drawMass = (
    px: number,
    meters: number,
    vel: number,
    radius: number,
    color: string,
    label: string,
    landedAt: number | null,
    isGhost = false
  ) => {
    const py = yOf(meters);

    if (visuals.showStrobe && !isGhost) {
      // Strobe echoes spaced in height to visualize acceleration
      const steps = 6;
      for (let i = 1; i <= steps; i++) {
        const frac = i / (steps + 1);
        const sy = topY + (py - topY) * frac * frac;
        if (Math.abs(sy - py) > 10) {
          drawStrobeDot(ctx, px, sy, radius * 0.85, color, 0.2);
        }
      }
    }

    if (visuals.showVectors && landedAt === null && !isGhost) {
      drawVector(ctx, px, py, 0, Math.abs(vel) * 1.9, color, 'v', 56);
    }

    ctx.save();
    ctx.fillStyle = isGhost ? 'transparent' : color;
    ctx.strokeStyle = color;
    ctx.lineWidth = isGhost ? 1.5 : 0;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    if (isGhost) ctx.stroke();
    else ctx.fill();
    ctx.restore();

    if (!isGhost) {
      drawMonoTag(ctx, label, px, topY - 12, '#94A3B8', 'center');
      if (landedAt !== null) {
        drawShockwave(ctx, px, floorY, snap.t - landedAt, color, 34);
        drawMonoTag(ctx, `${landedAt.toFixed(2)}s`, px, floorY + 18, color, 'center');
      }
    }
  };

  if (mode === 'reality') {
    drawMass(xHeavy, r.heavyY, r.heavyV, 13, realityColor, `m₁ ${p.heavyMass}kg`, r.heavyLandedAt);
    drawMass(xLight, r.lightY, r.lightV, 7.5, realityColor, `m₂ ${p.lightMass}kg`, r.lightLandedAt);
  } else if (mode === 'wrong') {
    drawMass(xHeavy, wr.heavyY, wr.heavyV, 13, wrongColor, `m₁ ${p.heavyMass}kg`, wr.heavyLandedAt);
    drawMass(xLight, wr.lightY, wr.lightV, 7.5, wrongColor, `m₂ ${p.lightMass}kg`, wr.lightLandedAt);
  } else {
    drawMass(xHeavy, r.heavyY, r.heavyV, 13, realityColor, `m₁ ${p.heavyMass}kg`, r.heavyLandedAt, true);
    drawMass(xLight, r.lightY, r.lightV, 7.5, realityColor, `m₂ ${p.lightMass}kg`, r.lightLandedAt, true);
    drawMass(xHeavy, wr.heavyY, wr.heavyV, 13, wrongColor, '', wr.heavyLandedAt);
    drawMass(xLight, wr.lightY, wr.lightV, 7.5, wrongColor, '', wr.lightLandedAt);
    drawDashedErrorBridge(
      ctx,
      xLight + 18,
      yOf(r.lightY),
      xLight + 18,
      yOf(wr.lightY),
      wrongColor,
      `Δy ${Math.abs(r.lightY - wr.lightY).toFixed(1)}m`
    );
  }
}

// --- 3. Braking & Kinetic Energy ---
function renderBraking(rc: RenderContext): void {
  const { ctx, w, h, rule, snap, mode, realityColor, wrongColor } = rc;
  const p = rule.params as BrakingParams;
  const r = snap.reality as BrakingState;
  const wr = snap.wrong as BrakingState;

  const padX = Math.max(36, w * 0.08);
  const roadW = w - padX * 2;
  const roadY = h * 0.48;
  const v0 = p.speedKmh / 3.6;
  const realTotal = v0 * p.reactionTime + (v0 * v0) / (2 * p.frictionMu * 9.81);
  const maxMeters = Math.max(r.barrierX * 1.35, realTotal * 1.18, 60);
  const xOf = (m: number) => padX + (m / maxMeters) * roadW;

  // Roadway lane surface
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  ctx.fillRect(padX, roadY - 34, roadW, 68);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.strokeRect(padX + 0.5, roadY - 34.5, roadW, 68);

  // Center lane dashes
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.setLineDash([12, 12]);
  ctx.beginPath();
  ctx.moveTo(padX, roadY);
  ctx.lineTo(padX + roadW, roadY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Distance tick markers
  ctx.font = MONO_FONT_SMALL;
  ctx.fillStyle = '#5B6577';
  const tickStep = maxMeters > 140 ? 40 : 20;
  for (let m = 0; m <= maxMeters; m += tickStep) {
    const tx = xOf(m);
    ctx.beginPath();
    ctx.moveTo(tx, roadY + 34);
    ctx.lineTo(tx, roadY + 41);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillText(`${m}m`, tx, roadY + 53);
  }

  // Physical Obstacle Barrier at linear-intuition stopping point
  const bx = xOf(r.barrierX);
  ctx.strokeStyle = wrongColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(bx, roadY - 46);
  ctx.lineTo(bx, roadY + 42);
  ctx.stroke();
  drawMonoTag(ctx, `BARRIER ${r.barrierX.toFixed(0)}m`, bx, roadY - 52, wrongColor, 'center');
  ctx.restore();

  const drawVehicle = (st: BrakingState, yOffset: number, color: string, label: string) => {
    const cx = xOf(st.x);
    const cy = roadY + yOffset;
    const rx = xOf(st.reactionDist);

    // Reaction phase zone
    if (st.reactionDist > 0.5) {
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.08;
      ctx.fillRect(padX, cy - 11, rx - padX, 22);
      ctx.restore();
    }
    // Thermal skidmarks
    if (st.x > st.reactionDist + 0.5) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(rx, cy - 6);
      ctx.lineTo(cx, cy - 6);
      ctx.moveTo(rx, cy + 6);
      ctx.lineTo(cx, cy + 6);
      ctx.stroke();
      ctx.restore();
    }

    // Minimalist vehicle silhouette
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(cx - 18, cy - 9, 26, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#08090C';
    ctx.fillRect(cx - 6, cy - 6, 8, 12);
    ctx.restore();

    drawMonoTag(ctx, `${(st.v * 3.6).toFixed(0)} km/h`, cx, cy - 16, color, 'center');

    if (st.impactSpeedKmh > 0 && label === 'R') {
      const evt = getLatestEvent(snap.events, 'reality');
      if (evt) drawShockwave(ctx, bx, cy, snap.t - evt.t, '#F43F5E', 38);
    }
  };

  if (mode === 'reality') {
    drawVehicle(r, p.compareDoubleSpeed ? -12 : 0, realityColor, 'R');
    if (p.compareDoubleSpeed) {
      const dx = xOf(r.doubleX);
      ctx.save();
      ctx.strokeStyle = 'rgba(34,211,238,0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(dx - 12, roadY + 11, 20, 14);
      ctx.restore();
      drawMonoTag(ctx, '½× speed (¼× dist)', dx, roadY + 34, 'rgba(34,211,238,0.7)', 'center');
    }
  } else if (mode === 'wrong') {
    drawVehicle(wr, 0, wrongColor, 'W');
  } else {
    drawVehicle(r, -14, realityColor, 'R');
    drawVehicle(wr, 14, wrongColor, 'W');
    if (Math.abs(r.x - wr.x) > 1) {
      drawDashedErrorBridge(
        ctx,
        xOf(wr.x),
        roadY + 14,
        xOf(r.x),
        roadY - 14,
        wrongColor,
        `+${Math.abs(r.x - wr.x).toFixed(1)}m`
      );
    }
  }
}

// --- 4. Projectile Motion ---
function renderProjectile(rc: RenderContext): void {
  const { ctx, w, h, snap, visuals, mode, realityColor, wrongColor } = rc;
  const r = snap.reality as ProjectileState;
  const wr = snap.wrong as ProjectileState;

  const padL = Math.max(40, w * 0.08);
  const padR = Math.max(28, w * 0.06);
  // Extra bottom clearance so ground landing labels (e.g. 147.2m) never clip behind CommandDock
  const groundY = h - Math.max(142, h * 0.23);
  const topY = Math.max(72, h * 0.14);
  const maxX = Math.max(r.rangeX, wr.rangeX, r.x, wr.x, 120) * 1.15;
  const maxY = Math.max(r.apexY, wr.apexY, 45) * 1.3;

  const xOf = (m: number) => padL + (m / maxX) * (w - padL - padR);
  const yOf = (m: number) => groundY - (m / maxY) * (groundY - topY);

  // Ground line
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, groundY + 0.5);
  ctx.lineTo(w - padR, groundY + 0.5);
  ctx.stroke();

  // Origin emitter reticle
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.arc(padL, groundY, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const drawShot = (st: ProjectileState, color: string, isGhost = false) => {
    const pts = st.trail.map((pt) => ({ x: xOf(pt.x), y: yOf(pt.y) }));
    if (visuals.showTrails) {
      drawRibbonTrail(ctx, pts, color, isGhost ? 1.5 : 2.2, isGhost);
    }

    if (visuals.showStrobe && !isGhost) {
      const stride = Math.max(6, Math.floor(pts.length / 7));
      for (let i = 0; i < pts.length - 1; i += stride) {
        const pt = pts[i];
        if (pt) drawStrobeDot(ctx, pt.x, pt.y, 3, color, 0.25);
      }
    }

    const px = xOf(st.x);
    const py = yOf(st.y);

    if (visuals.showVectors && !st.landed && !isGhost) {
      drawVector(ctx, px, py, st.vx * 1.2, 0, 'rgba(148,163,184,0.65)', 'vₓ', 38);
      drawVector(ctx, px, py, 0, -st.vy * 1.2, color, 'vᵧ', 42);
    }

    // Apex caliper line
    if (st.apexY > 8 && !isGhost) {
      const ax = xOf(st.apexX);
      const ay = yOf(st.apexY);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.25;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax, groundY);
      ctx.stroke();
      ctx.restore();
      drawMonoTag(ctx, `APEX ${st.apexY.toFixed(0)}m`, ax, ay - 8, color, 'center');
    }

    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (st.landed) {
      drawMonoTag(ctx, `${st.x.toFixed(1)}m`, px, groundY + 18, color, 'center');
    }
  };

  if (mode === 'reality') {
    drawShot(r, realityColor);
  } else if (mode === 'wrong') {
    drawShot(wr, wrongColor);
  } else {
    drawShot(r, realityColor, true);
    drawShot(wr, wrongColor, false);
    drawDashedErrorBridge(
      ctx,
      xOf(r.x),
      yOf(r.y),
      xOf(wr.x),
      yOf(wr.y),
      wrongColor,
      `Δ ${Math.hypot(r.x - wr.x, r.y - wr.y).toFixed(1)}m`
    );
  }
}

// --- 5. Force & Inertia ---
function renderInertia(rc: RenderContext): void {
  const { ctx, w, h, rule, snap, visuals, mode, realityColor, wrongColor } = rc;
  const p = rule.params as InertiaParams;
  const r = snap.reality as InertiaState;
  const wr = snap.wrong as InertiaState;

  const padX = Math.max(36, w * 0.08);
  const trackY = h * 0.42;
  const maxMeters = Math.max(r.x, wr.x, 70) * 1.15;
  const xOf = (m: number) => padX + (m / maxMeters) * (w - padX * 2);

  // Track rail
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, trackY + 16.5);
  ctx.lineTo(w - padX, trackY + 16.5);
  ctx.stroke();

  // Mini v(t) oscilloscope chart at bottom rail
  const chartTop = h * 0.58;
  const chartH = Math.min(72, h * 0.16);
  const chartW = w - padX * 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.strokeRect(padX + 0.5, chartTop + 0.5, chartW, chartH);
  drawMonoTag(ctx, 'VELOCITY v(t)', padX + 6, chartTop + 12, '#5B6577');
  ctx.restore();

  const drawSpark = (st: InertiaState, color: string) => {
    if (st.trail.length < 2) return;
    const maxV = Math.max(15, (p.appliedForce / p.mass) * p.pulseDuration * 1.15);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    st.trail.forEach((pt, idx) => {
      const gx = padX + Math.min(1, pt.t / 8.5) * chartW;
      const gy = chartTop + chartH - (pt.y / maxV) * (chartH - 12);
      if (idx === 0) ctx.moveTo(gx, gy);
      else ctx.lineTo(gx, gy);
    });
    ctx.stroke();
    ctx.restore();
  };

  const drawSled = (st: InertiaState, yOff: number, color: string) => {
    const px = xOf(st.x);
    const py = trackY + yOff;

    // Thruster flame when force active
    if (st.pushing) {
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.moveTo(px - 22, py - 4);
      ctx.lineTo(px - 40 - Math.sin(snap.t * 45) * 4, py);
      ctx.lineTo(px - 22, py + 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (visuals.showVectors && st.v > 0.2) {
      drawVector(ctx, px + 18, py, st.v * 2.4, 0, color, 'v', 60);
    }

    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(px - 20, py - 10, 40, 20, 4);
    ctx.fill();
    ctx.restore();

    drawMonoTag(ctx, `${st.v.toFixed(1)} m/s`, px, py - 16, color, 'center');
  };

  if (mode === 'reality') {
    drawSled(r, 0, realityColor);
    drawSpark(r, realityColor);
  } else if (mode === 'wrong') {
    drawSled(wr, 0, wrongColor);
    drawSpark(wr, wrongColor);
  } else {
    drawSled(r, -16, realityColor);
    drawSled(wr, 10, wrongColor);
    drawSpark(r, realityColor);
    drawSpark(wr, wrongColor);
  }
}

// --- 6. Compound Growth ---
function renderCompounding(rc: RenderContext): void {
  const { ctx, w, h, rule, snap, mode, realityColor, wrongColor } = rc;
  const p = rule.params as CompoundingParams;
  const r = snap.reality as CompoundingState;
  const wr = snap.wrong as CompoundingState;

  const padL = Math.max(58, w * 0.11);
  const padR = Math.max(30, w * 0.06);
  const padT = Math.max(76, h * 0.16);
  const padB = Math.max(146, h * 0.24);
  const cw = w - padL - padR;
  const ch = Math.max(120, h - padT - padB);

  const finalReal =
    p.compoundingFreq === 'monthly'
      ? p.principal * Math.pow(1 + p.annualRatePct / 100 / 12, 12 * p.horizonYears)
      : p.principal * Math.pow(1 + p.annualRatePct / 100, p.horizonYears);
  const maxVal = Math.max(finalReal * 1.08, p.principal * 2);

  const xOf = (yr: number) => padL + (yr / p.horizonYears) * cw;
  const yOf = (val: number) => padT + ch - ((val - p.principal * 0.85) / (maxVal - p.principal * 0.85)) * ch;

  // Axes
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL + 0.5, padT);
  ctx.lineTo(padL + 0.5, padT + ch + 0.5);
  ctx.lineTo(padL + cw, padT + ch + 0.5);
  ctx.stroke();

  ctx.font = MONO_FONT_SMALL;
  ctx.fillStyle = '#5B6577';
  for (let i = 0; i <= 4; i++) {
    const yr = (p.horizonYears * i) / 4;
    ctx.textAlign = 'center';
    ctx.fillText(`Yr ${Math.round(yr)}`, xOf(yr), padT + ch + 18);
  }
  ctx.restore();

  // Shaded Intuition Gap Ribbon in overlay mode
  if (mode === 'overlay' && r.points.length > 1 && wr.points.length > 1) {
    ctx.save();
    ctx.fillStyle = wrongColor;
    ctx.globalAlpha = 0.09;
    ctx.beginPath();
    r.points.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(xOf(pt.year), yOf(pt.value));
      else ctx.lineTo(xOf(pt.year), yOf(pt.value));
    });
    for (let i = wr.points.length - 1; i >= 0; i--) {
      const pt = wr.points[i];
      if (pt) ctx.lineTo(xOf(pt.year), yOf(pt.value));
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const drawCurve = (st: CompoundingState, color: string) => {
    if (st.points.length < 2) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.25;
    ctx.beginPath();
    st.points.forEach((pt, i) => {
      if (i === 0) ctx.moveTo(xOf(pt.year), yOf(pt.value));
      else ctx.lineTo(xOf(pt.year), yOf(pt.value));
    });
    ctx.stroke();

    const lx = xOf(st.year);
    const ly = yOf(st.value);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(lx, ly, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const money =
      st.value >= 1_000_000
        ? `$${(st.value / 1_000_000).toFixed(2)}M`
        : `$${(st.value / 1000).toFixed(1)}k`;
    ctx.save();
    ctx.font = MONO_FONT;
    ctx.fillStyle = color;
    ctx.textAlign = st.year > p.horizonYears * 0.72 ? 'right' : 'left';
    const offset = st.year > p.horizonYears * 0.72 ? -10 : 10;
    ctx.fillText(money, lx + offset, ly - 8);
    ctx.restore();
  };

  if (mode === 'reality') {
    drawCurve(r, realityColor);
  } else if (mode === 'wrong') {
    drawCurve(wr, wrongColor);
  } else {
    drawCurve(r, realityColor);
    drawCurve(wr, wrongColor);
    drawDashedErrorBridge(
      ctx,
      xOf(r.year),
      yOf(r.value),
      xOf(wr.year),
      yOf(wr.value),
      wrongColor,
      `−$${Math.max(0, (r.value - wr.value) / 1000).toFixed(0)}k`
    );
  }
}
