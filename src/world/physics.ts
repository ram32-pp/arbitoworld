import { rk4Step2D } from '@/engine/integrators';
import { clamp, type ProjectileParams, type UniverseRule } from '@/schema/ruleSchema';

/**
 * Deterministic Meridian Bay 3D Physics Solver.
 * Zero WASM, zero eval(), FIXED_DT = 1/120 s (accumulator clamped <= 0.05 s).
 * Pier projectile and braking math run in true SI meters for 2D <-> 3D parity.
 */

export const FIXED_DT = 1 / 120;
export const MAX_DT = 0.05;
export const GRAVITY_G = 9.81;
export const BRAKE_REF_SPEED_MS = 50 / 3.6;
/** Pure render-space scale mapping true SI projectile meters onto the 180m coastal pier. */
export const PROJECTILE_RENDER_SCALE = 0.42;

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface TrafficCar {
  id: number;
  s: number; // progress along loop 0..1
  baseSpeed: number;
  speed: number;
  laneOffset: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  braking: boolean;
  bobPhase: number;
  color: string;
}

export interface Pedestrian {
  id: number;
  s: number;
  dir: 1 | -1;
  speed: number;
  x: number;
  z: number;
  yaw: number;
  walkPhase: number;
  jacketColor: string;
  lookingAtAnomaly: boolean;
}

export interface StreetProp {
  id: number;
  kind: 'cone' | 'ball' | 'crate';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  homeX: number;
  homeZ: number;
}

export interface FountainDrop {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

/** True SI projectile state (meters & m/s) matching src/scenarios/projectile.ts. */
export interface PierProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  zOffset: number;
  landed: boolean;
  apexY: number;
  apexX: number;
  range: number;
  trail: { x: number; y: number }[];
}

// Building footprints for swept circle-vs-AABB collision & camera occlusion
export const WORLD_COLLIDERS: AABB[] = [
  // East side buildings along Harbor Blvd
  { minX: 16, maxX: 34, minZ: -52, maxZ: -32, height: 18 },
  { minX: 16, maxX: 36, minZ: -26, maxZ: -8, height: 22 },
  { minX: 18, maxX: 38, minZ: 12, maxZ: 30, height: 16 },
  { minX: 16, maxX: 34, minZ: 36, maxZ: 56, height: 20 },
  // West waterfront low blocks (leaving open view to pier & bay!)
  { minX: -26, maxX: -14, minZ: -54, maxZ: -34, height: 11 },
  { minX: -26, maxX: -14, minZ: 36, maxZ: 54, height: 10 },
  // East Hilltop Observatory dome base
  { minX: 50, maxX: 66, minZ: -14, maxZ: 2, height: 10 },
];

export const PIER_ORIGIN = { x: -30, y: 2.2, z: -2 };
/** Curb bay outside the northbound traffic lane (x = -3.2) and clear of cones (z <= 29) & lamps (x = -9.2). */
export const PARKED_CAR_SPAWN = { x: -6.0, z: 32.0, yaw: 0 };
export const PLAYER_SPAWN = { x: -7.8, z: 42.0, yaw: 0.18 };
/** Harbor Blvd braking zone reference line where brake testing begins (driving south toward -Z or north). */
export const BRAKE_ZONE_START_Z = 28.0;

/**
 * Shared exact SI braking calculation matching src/scenarios/braking.ts.
 * d_brake,real(v) = v^2 / (2 * mu * g)
 * d_brake,wrong(v) = v_ref^(2-k) * v^k / (2 * mu * g)
 */
export function calcBrakingDistances(
  vMs: number,
  reactionTime: number,
  mu: number,
  exponent: number
): {
  reactDist: number;
  realBrakeDist: number;
  wrongBrakeDist: number;
  realTotalDist: number;
  wrongTotalDist: number;
} {
  const safeMu = Math.max(0.05, mu);
  const reactDist = vMs * reactionTime;
  const realBrakeDist = (vMs * vMs) / (2 * safeMu * GRAVITY_G);
  const wrongBrakeDist =
    (Math.pow(BRAKE_REF_SPEED_MS, 2 - exponent) * Math.pow(Math.max(0, vMs), exponent)) /
    (2 * safeMu * GRAVITY_G);
  return {
    reactDist,
    realBrakeDist,
    wrongBrakeDist,
    realTotalDist: reactDist + realBrakeDist,
    wrongTotalDist: reactDist + wrongBrakeDist,
  };
}

/**
 * Continuous elevation heightfield across Meridian Bay (180x180m).
 * Supports flat boulevard, raised circular plaza, west pier deck, and east hilltop ramp.
 */
export function getGroundHeight(x: number, z: number): number {
  if (x <= -30 && x >= -62 && z >= -8 && z <= 4) {
    return 0.65;
  }
  if (x < -30) {
    return -1.4;
  }
  const distPlaza = Math.hypot(x - 4, z - 0);
  if (distPlaza < 14) {
    return distPlaza < 12 ? 0.28 : 0.28 * (1 - (distPlaza - 12) / 2);
  }
  if (x > 34) {
    const t = clamp((x - 34) / 26, 0, 1);
    const smooth = t * t * (3 - 2 * t);
    const northSouthFade = 1 - clamp((Math.abs(z + 6) - 24) / 22, 0, 1);
    return smooth * 6.5 * northSouthFade;
  }
  return 0;
}

/**
 * Resolve circle vs. world AABB collisions and headland bounds cleanly.
 */
export function resolveWorldCollision(
  x: number,
  z: number,
  radius: number
): { x: number; z: number; hit: boolean } {
  let rx = x;
  let rz = z;
  let hit = false;

  const onPier = rz >= -7.4 && rz <= 3.4;
  const minX = onPier ? -61 + radius : -29.2 + radius;
  if (rx < minX) {
    rx = minX;
    hit = true;
  }
  rx = clamp(rx, minX, 78);
  rz = clamp(rz, -78, 78);

  for (const box of WORLD_COLLIDERS) {
    const closestX = clamp(rx, box.minX, box.maxX);
    const closestZ = clamp(rz, box.minZ, box.maxZ);
    const dx = rx - closestX;
    const dz = rz - closestZ;
    const dSq = dx * dx + dz * dz;
    if (dSq < radius * radius) {
      hit = true;
      const d = Math.sqrt(dSq);
      if (d > 0.0001) {
        const push = radius - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
      } else {
        rx = box.minX - radius;
      }
    }
  }

  return { x: rx, z: rz, hit };
}

/**
 * Pure slab intersection test clamping camera segment against building AABBs.
 * Zero THREE.Raycaster allocation per frame.
 */
export function clampCameraAgainstBuildings(
  tx: number,
  ty: number,
  tz: number,
  cx: number,
  cy: number,
  cz: number,
  margin = 0.45
): { x: number; y: number; z: number } {
  const dx = cx - tx;
  const dy = cy - ty;
  const dz = cz - tz;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.05) return { x: cx, y: cy, z: cz };

  let bestT = 1.0;

  for (const b of WORLD_COLLIDERS) {
    const minX = b.minX - margin;
    const maxX = b.maxX + margin;
    const minY = -1;
    const maxY = b.height + margin;
    const minZ = b.minZ - margin;
    const maxZ = b.maxZ + margin;

    let tmin = 0;
    let tmax = bestT;

    const axes: [number, number, number, number][] = [
      [tx, dx, minX, maxX],
      [ty, dy, minY, maxY],
      [tz, dz, minZ, maxZ],
    ];
    let hit = true;
    for (const [origin, dir, lo, hi] of axes) {
      if (Math.abs(dir) < 1e-6) {
        if (origin < lo || origin > hi) {
          hit = false;
          break;
        }
      } else {
        let t1 = (lo - origin) / dir;
        let t2 = (hi - origin) / dir;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) {
          hit = false;
          break;
        }
      }
    }

    if (hit && tmin > 0.02 && tmin < bestT) {
      bestT = Math.max(0.18, tmin);
    }
  }

  return {
    x: tx + dx * bestT,
    y: ty + dy * bestT,
    z: tz + dz * bestT,
  };
}

/**
 * Closed rectangular boulevard spline for 9 autonomous traffic cars.
 */
export function sampleTrafficSpline(s: number): { x: number; z: number; yaw: number } {
  const t = ((s % 1) + 1) % 1;
  // Northbound lane on Harbor Blvd (x = -3.2, heading toward -Z)
  if (t < 0.45) {
    const u = t / 0.45;
    return { x: -3.2, z: 62 - u * 124, yaw: Math.PI };
  }
  if (t < 0.5) {
    const u = (t - 0.45) / 0.05;
    const ang = Math.PI - u * Math.PI;
    return { x: Math.cos(ang) * 3.2, z: -62 + Math.sin(ang) * 3.2, yaw: ang };
  }
  // Southbound lane on Harbor Blvd (x = +3.2, heading toward +Z)
  if (t < 0.95) {
    const u = (t - 0.5) / 0.45;
    return { x: 3.2, z: -62 + u * 124, yaw: 0 };
  }
  const u = (t - 0.95) / 0.05;
  const ang = -u * Math.PI;
  return { x: Math.cos(ang) * 3.2, z: 62 + Math.sin(ang) * 3.2, yaw: ang + Math.PI };
}

export function createInitialTraffic(): TrafficCar[] {
  const palette = ['#cbd5e1', '#94a3b8', '#475569', '#64748b', '#e2e8f0', '#334155'];
  return Array.from({ length: 9 }, (_, i) => {
    const s = (i / 9) * 0.96;
    const pt = sampleTrafficSpline(s);
    return {
      id: i,
      s,
      baseSpeed: 0.042 + (i % 3) * 0.008,
      speed: 0.042,
      laneOffset: 0,
      x: pt.x,
      y: 0,
      z: pt.z,
      yaw: pt.yaw,
      braking: false,
      bobPhase: i * 1.3,
      color: palette[i % palette.length] ?? '#cbd5e1',
    };
  });
}

export function createInitialPedestrians(): Pedestrian[] {
  const jackets = ['#334155', '#475569', '#1e293b', '#64748b', '#52525b'];
  return Array.from({ length: 18 }, (_, i) => {
    const side = i % 2 === 0 ? -9.4 : 11.2;
    const z = -56 + (i / 18) * 112;
    return {
      id: i,
      s: z,
      dir: i % 3 === 0 ? -1 : 1,
      speed: 1.2 + (i % 4) * 0.25,
      x: side,
      z,
      yaw: i % 3 === 0 ? Math.PI : 0,
      walkPhase: i * 0.9,
      jacketColor: jackets[i % jackets.length] ?? '#334155',
      lookingAtAnomaly: false,
    };
  });
}

export function createInitialProps(): StreetProp[] {
  const props: StreetProp[] = [];
  let id = 0;
  for (let i = 0; i < 6; i++) {
    const z = 8 + i * 4.2;
    props.push({
      id: id++,
      kind: 'cone',
      x: -7.1,
      y: 0.35,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 0.38,
      homeX: -7.1,
      homeZ: z,
    });
  }
  props.push(
    { id: id++, kind: 'ball', x: 2.5, y: 0.7, z: 6.5, vx: 0, vy: 0, vz: 0, radius: 0.42, homeX: 2.5, homeZ: 6.5 },
    { id: id++, kind: 'ball', x: 6.2, y: 0.7, z: -5.4, vx: 0, vy: 0, vz: 0, radius: 0.42, homeX: 6.2, homeZ: -5.4 },
    { id: id++, kind: 'crate', x: 8.5, y: 0.8, z: 3.2, vx: 0, vy: 0, vz: 0, radius: 0.55, homeX: 8.5, homeZ: 3.2 },
    { id: id++, kind: 'crate', x: -12.0, y: 0.55, z: -2.0, vx: 0, vy: 0, vz: 0, radius: 0.55, homeX: -12.0, homeZ: -2.0 }
  );
  return props;
}

export function createInitialFountain(): FountainDrop[] {
  return Array.from({ length: 42 }, (_, i) => {
    const ang = (i / 42) * Math.PI * 2;
    return {
      x: 4 + Math.cos(ang) * 0.4,
      y: 1.5,
      z: Math.sin(ang) * 0.4,
      vx: Math.cos(ang) * (1.2 + (i % 3) * 0.35),
      vy: 4.5 + (i % 4) * 0.6,
      vz: Math.sin(ang) * (1.2 + (i % 3) * 0.35),
      life: (i / 42) * 1.4,
    };
  });
}

/**
 * Helper: Extract effective gravity multiplier from any active UniverseRule.
 * Avoids double-multiplying base gravity.
 */
export function getActiveGravityMultiplier(rule: UniverseRule): number {
  if (rule.scenarioId === 'projectile') {
    const p = rule.params as ProjectileParams;
    if (p.wrongMode === 'constant-speed') return 0;
    return p.gravityMultiplier ?? 1.0;
  }
  if (rule.scenarioId === 'gravity') {
    return clamp(rule.params.gravity / GRAVITY_G, 0.15, 3.0);
  }
  return 1.0;
}

/**
 * Build a fresh twin-projectile shot in TRUE SI meters (100% parity with src/scenarios/projectile.ts).
 */
export function createPierProjectiles(rule: UniverseRule): {
  reality: PierProjectile;
  wrong: PierProjectile;
} {
  const isProj = rule.scenarioId === 'projectile';
  const p: ProjectileParams = isProj
    ? (rule.params as ProjectileParams)
    : {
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
      };

  const rad = (p.launchAngleDeg * Math.PI) / 180;
  const vxR = p.launchSpeed * Math.cos(rad);
  const vyR = p.launchSpeed * Math.sin(rad);

  const wRad = ((p.angleOverrideDeg ?? p.launchAngleDeg) * Math.PI) / 180;
  const v0W = p.launchSpeed * (p.speedScale ?? 1.0);
  const vxW = v0W * Math.cos(wRad);
  const vyW = v0W * Math.sin(wRad);

  return {
    reality: {
      x: 0,
      y: 0,
      vx: vxR,
      vy: vyR,
      zOffset: -0.8,
      landed: false,
      apexY: 0,
      apexX: 0,
      range: 0,
      trail: [{ x: 0, y: 0 }],
    },
    wrong: {
      x: 0,
      y: 0,
      vx: vxW,
      vy: vyW,
      zOffset: 0.8,
      landed: false,
      apexY: 0,
      apexX: 0,
      range: 0,
      trail: [{ x: 0, y: 0 }],
    },
  };
}

/**
 * Exact SI-unit step matching src/scenarios/projectile.ts (RK4 reality + composable wrong modes).
 */
export function stepPierProjectiles(
  rule: UniverseRule,
  r: PierProjectile,
  w: PierProjectile,
  t: number,
  dt: number
): void {
  const isProj = rule.scenarioId === 'projectile';
  const p: ProjectileParams = isProj
    ? (rule.params as ProjectileParams)
    : {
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
      };

  const rad = (p.launchAngleDeg * Math.PI) / 180;
  const v0x = p.launchSpeed * Math.cos(rad);
  const v0y = p.launchSpeed * Math.sin(rad);
  const idealFlightTime = (2 * v0y) / p.gravity;
  const cutoffT = idealFlightTime * p.impetusCutoff * 0.72;
  const gMult = p.gravityMultiplier ?? 1.0;
  const wGravity = p.gravity * gMult;
  const dragC = p.dragCoeff ?? 0;

  // Reality: RK4 parabolic + optional quadratic drag (exact match with 2D Lab)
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
      r.range = r.x;
    } else if (r.trail.length < 180 && (t * 60) % 2 < 1) {
      r.trail.push({ x: r.x, y: r.y });
    }
  }

  // Wrong Rule: exact match with src/scenarios/projectile.ts
  if (!w.landed) {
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
      const dragDecay = dragC > 0 ? Math.max(0, 1 - dragC * dt * 0.8) : 1;
      w.vx *= dragDecay;
      w.vy *= dragDecay;
      w.x = clamp(w.x + w.vx * dt, 0, 420);
      w.y = clamp(w.y + w.vy * dt, -2, 220);
    } else if (p.wrongMode === 'linear-velocity-height') {
      const k = clamp(p.heightVelocityCoupling ?? 1.0, 0.1, 5.0);
      const hGained = Math.max(0, w.y);
      const targetSpeed = clamp(Math.max(4.0, k * hGained), 4.0, 95);
      const curSpeed = Math.hypot(w.vx, w.vy);
      if (curSpeed > 0.01) {
        const dirX = w.vx / curSpeed;
        const dirY = w.vy / curSpeed;
        const blended = curSpeed + (targetSpeed - curSpeed) * Math.min(1, dt * 8);
        w.vx = dirX * blended;
        w.vy = dirY * blended - wGravity * dt * 0.65;
      }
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
      w.range = w.x;
    } else if (w.trail.length < 180 && (t * 60) % 2 < 1) {
      w.trail.push({ x: w.x, y: w.y });
    }
  }
}

/** Map true SI projectile coords (m) cleanly into 3D world space. */
export function pierToWorld(siX: number, siY: number, zOffset: number): { x: number; y: number; z: number } {
  return {
    x: PIER_ORIGIN.x + siX * PROJECTILE_RENDER_SCALE,
    y: PIER_ORIGIN.y + siY * PROJECTILE_RENDER_SCALE,
    z: PIER_ORIGIN.z + zOffset,
  };
}
