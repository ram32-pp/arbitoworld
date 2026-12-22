/**
 * High-precision numerical integrators for fixed-timestep simulation.
 * Guarantees deterministic trajectories across 60Hz, 120Hz, and 144Hz displays.
 */

export const FIXED_DT = 1 / 120; // 120Hz physics tick
export const MAX_FRAME_DELTA = 0.05; // clamp tab-switch spikes
export const SNAPSHOT_RATE = 60; // ring buffer sampling rate (Hz)
export const SNAPSHOT_INTERVAL = 1 / SNAPSHOT_RATE;

export interface Vec2 {
  x: number;
  y: number;
}

export interface State2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export type AccelFn2D = (x: number, y: number, vx: number, vy: number, t: number) => Vec2;

/**
 * 4th-order Runge-Kutta (RK4) integrator for coupled 2nd-order ODEs.
 * Essential for energy-conserving orbital mechanics and smooth trajectories.
 */
export function rk4Step2D(
  state: State2D,
  t: number,
  dt: number,
  accel: AccelFn2D
): State2D {
  const a1 = accel(state.x, state.y, state.vx, state.vy, t);
  const k1x = state.vx;
  const k1y = state.vy;
  const k1vx = a1.x;
  const k1vy = a1.y;

  const x2 = state.x + 0.5 * dt * k1x;
  const y2 = state.y + 0.5 * dt * k1y;
  const vx2 = state.vx + 0.5 * dt * k1vx;
  const vy2 = state.vy + 0.5 * dt * k1vy;
  const a2 = accel(x2, y2, vx2, vy2, t + 0.5 * dt);
  const k2x = vx2;
  const k2y = vy2;
  const k2vx = a2.x;
  const k2vy = a2.y;

  const x3 = state.x + 0.5 * dt * k2x;
  const y3 = state.y + 0.5 * dt * k2y;
  const vx3 = state.vx + 0.5 * dt * k2vx;
  const vy3 = state.vy + 0.5 * dt * k2vy;
  const a3 = accel(x3, y3, vx3, vy3, t + 0.5 * dt);
  const k3x = vx3;
  const k3y = vy3;
  const k3vx = a3.x;
  const k3vy = a3.y;

  const x4 = state.x + dt * k3x;
  const y4 = state.y + dt * k3y;
  const vx4 = state.vx + dt * k3vx;
  const vy4 = state.vy + dt * k3vy;
  const a4 = accel(x4, y4, vx4, vy4, t + dt);
  const k4x = vx4;
  const k4y = vy4;
  const k4vx = a4.x;
  const k4vy = a4.y;

  return {
    x: state.x + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x),
    y: state.y + (dt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y),
    vx: state.vx + (dt / 6) * (k1vx + 2 * k2vx + 2 * k3vx + k4vx),
    vy: state.vy + (dt / 6) * (k1vy + 2 * k2vy + 2 * k3vy + k4vy),
  };
}

/**
 * Semi-implicit (symplectic) Euler integrator for 1D motion.
 * Better stability than explicit Euler for drag & friction systems.
 */
export function symplecticEuler1D(
  pos: number,
  vel: number,
  acc: number,
  dt: number
): { pos: number; vel: number } {
  const nextVel = vel + acc * dt;
  const nextPos = pos + nextVel * dt;
  return { pos: nextPos, vel: nextVel };
}
