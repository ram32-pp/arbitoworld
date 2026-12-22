import { clamp, type ProjectileParams, type UniverseRule } from '@/schema/ruleSchema';

/**
 * Deterministic Meridian Bay 3D Physics Solver.
 * Zero WASM, zero eval(), FIXED_DT = 1/120 s (accumulator clamped <= 0.05 s).
 */

export const FIXED_DT = 1 / 120;
export const MAX_DT = 0.05;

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

export interface PierProjectile {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  landed: boolean;
  apexY: number;
  range: number;
  trail: { x: number; y: number; z: number }[];
}

// Building footprints for swept circle-vs-AABB collision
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
export const PARKED_CAR_SPAWN = { x: -4.2, z: 32.0, yaw: 0 };
export const PLAYER_SPAWN = { x: -7.5, z: 42.0, yaw: 0.2 };

/**
 * Continuous elevation heightfield across Meridian Bay (180x180m).
 * Supports flat boulevard, raised circular plaza, west pier deck, and east hilltop ramp.
 */
export function getGroundHeight(x: number, z: number): number {
  // West Seawall Pier jutting over ocean
  if (x <= -30 && x >= -62 && z >= -8 && z <= 4) {
    return 0.65;
  }
  // Open ocean seabed west of seawall
  if (x < -30) {
    return -1.4;
  }
  // Central Clocktower Plaza slight raised stone hub
  const distPlaza = Math.hypot(x - 4, z - 0);
  if (distPlaza < 14) {
    return distPlaza < 12 ? 0.28 : 0.28 * (1 - (distPlaza - 12) / 2);
  }
  // East Hilltop Observatory gentle incline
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

  // Keep player/car on headland or pier deck (cannot walk into deep ocean)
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
 * Closed rectangular boulevard spline for 9 autonomous traffic cars.
 */
export function sampleTrafficSpline(s: number): { x: number; z: number; yaw: number } {
  const t = ((s % 1) + 1) % 1;
  // North-South straightaway on Harbor Blvd (x = -3.8 heading north, x = 3.8 heading south)
  if (t < 0.45) {
    const u = t / 0.45;
    return { x: -3.2, z: 62 - u * 124, yaw: Math.PI };
  }
  if (t < 0.5) {
    const u = (t - 0.45) / 0.05;
    const ang = Math.PI - u * Math.PI;
    return { x: Math.cos(ang) * 3.2, z: -62 + Math.sin(ang) * 3.2, yaw: ang };
  }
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
  // Breakaway traffic cones flanking the Harbor Blvd braking zone
  for (let i = 0; i < 6; i++) {
    const z = 8 + i * 4.2;
    props.push({
      id: id++,
      kind: 'cone',
      x: -6.8,
      y: 0.35,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 0.38,
      homeX: -6.8,
      homeZ: z,
    });
  }
  // Soccer balls & crates on Central Plaza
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
 */
export function getActiveGravityMultiplier(rule: UniverseRule): number {
  if (rule.scenarioId === 'projectile') {
    const p = rule.params as ProjectileParams;
    if (p.wrongMode === 'constant-speed') return 0;
    return p.gravityMultiplier ?? 1.0;
  }
  if (rule.scenarioId === 'gravity') {
    return clamp(rule.params.gravity / 9.81, 0.15, 3.0);
  }
  return 1.0;
}

/**
 * Helper: Build a fresh twin-projectile shot launched eastward from the West Seawall Pier
 * out over the bay skyline. Scaled cleanly so even `linear-velocity-height` is unmistakably readable.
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
        launchSpeed: 28,
        impetusCutoff: 0.65,
        gravity: 9.81,
        airDrag: false,
        wrongMode: 'sharp-drop',
        gravityMultiplier: 1,
        dragCoeff: 0,
        heightVelocityCoupling: 1,
        speedScale: 1,
      };

  // Visual 3D launch speed scaled to fit the 180m district skyline cleanly
  const scale = 0.56;
  const rad = (p.launchAngleDeg * Math.PI) / 180;
  const v0R = p.launchSpeed * scale;
  const vxR = v0R * Math.cos(rad);
  const vyR = v0R * Math.sin(rad);

  const wRad = ((p.angleOverrideDeg ?? p.launchAngleDeg) * Math.PI) / 180;
  const v0W = p.launchSpeed * scale * (p.speedScale ?? 1);
  const vxW = v0W * Math.cos(wRad);
  const vyW = v0W * Math.sin(wRad);

  const reality: PierProjectile = {
    x: PIER_ORIGIN.x,
    y: PIER_ORIGIN.y,
    z: PIER_ORIGIN.z - 0.8,
    vx: vxR,
    vy: vyR,
    vz: 0,
    landed: false,
    apexY: PIER_ORIGIN.y,
    range: 0,
    trail: [{ x: PIER_ORIGIN.x, y: PIER_ORIGIN.y, z: PIER_ORIGIN.z - 0.8 }],
  };

  const wrong: PierProjectile = {
    x: PIER_ORIGIN.x,
    y: PIER_ORIGIN.y,
    z: PIER_ORIGIN.z + 0.8,
    vx: vxW,
    vy: vyW,
    vz: 0,
    landed: false,
    apexY: PIER_ORIGIN.y,
    range: 0,
    trail: [{ x: PIER_ORIGIN.x, y: PIER_ORIGIN.y, z: PIER_ORIGIN.z + 0.8 }],
  };

  return { reality, wrong };
}

export function stepPierProjectiles(
  rule: UniverseRule,
  r: PierProjectile,
  w: PierProjectile,
  t: number,
  dt: number
): void {
  const isProj = rule.scenarioId === 'projectile';
  const p = isProj ? (rule.params as ProjectileParams) : null;
  const baseG = p ? p.gravity : 9.81;
  const gMult = p ? p.gravityMultiplier ?? 1.0 : 1.0;
  const dragC = p ? p.dragCoeff ?? 0 : 0;
  const mode = p ? p.wrongMode : 'sharp-drop';
  const cutoffT = 1.65 * (p?.impetusCutoff ?? 0.65);

  if (!r.landed) {
    r.vy -= baseG * dt;
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    r.apexY = Math.max(r.apexY, r.y);
    if (r.y <= 0.4 && t > 0.15) {
      r.y = 0.4;
      r.landed = true;
      r.range = r.x - PIER_ORIGIN.x;
    } else if (r.trail.length < 180 && (t * 60) % 2 < 1) {
      r.trail.push({ x: r.x, y: r.y, z: r.z });
    }
  }

  if (!w.landed) {
    if (mode === 'constant-speed') {
      const decay = dragC > 0 ? Math.max(0, 1 - dragC * dt * 0.5) : 1;
      w.vx *= decay;
      w.vy *= decay;
      w.x += w.vx * dt;
      w.y += w.vy * dt;
    } else if (mode === 'ballistic') {
      const speed = Math.hypot(w.vx, w.vy);
      const k = dragC * 0.04;
      w.vx -= k * speed * w.vx * dt;
      w.vy -= (baseG * gMult + k * speed * w.vy) * dt;
      w.x += w.vx * dt;
      w.y += w.vy * dt;
    } else if (mode === 'linear-velocity-height') {
      // Visually bold scale so the speed-proportional-to-height climb is unmistakable over the bay
      const k = clamp(p?.heightVelocityCoupling ?? 1.0, 0.2, 5.0);
      const hGain = Math.max(0, w.y - PIER_ORIGIN.y);
      const targetS = clamp(Math.max(8.5, 8.5 + k * hGain * 1.15), 8.5, 38);
      const curS = Math.hypot(w.vx, w.vy);
      if (curS > 0.01) {
        const blend = curS + (targetS - curS) * Math.min(1, dt * 6);
        w.vx = (w.vx / curS) * blend;
        w.vy = (w.vy / curS) * blend - baseG * dt * 0.35;
      }
      w.x += w.vx * dt;
      w.y += w.vy * dt;
    } else if (mode === 'sharp-drop') {
      if (t < cutoffT) {
        w.x += w.vx * dt;
        w.y += w.vy * dt;
      } else {
        w.vx = 0;
        w.vy -= baseG * 1.45 * dt;
        w.y += w.vy * dt;
      }
    } else if (mode === 'linear-fall') {
      if (t < cutoffT) {
        w.x += w.vx * dt;
        w.y += w.vy * 0.78 * dt;
      } else {
        w.x += w.vx * 0.8 * dt;
        w.y -= 10.5 * dt;
      }
    } else {
      // upward-curve -> stall
      if (t < cutoffT) {
        w.vy += 6.2 * dt;
        w.x += w.vx * dt;
        w.y += w.vy * dt;
      } else {
        w.vx = 0;
        w.vy -= baseG * 1.5 * dt;
        w.y += w.vy * dt;
      }
    }

    w.apexY = Math.max(w.apexY, w.y);
    // Keep out-of-bounds sky shots cleanly capped inside world frustum
    if (w.y > 46 || w.x > 62) {
      w.landed = true;
      w.range = w.x - PIER_ORIGIN.x;
    } else if (w.y <= 0.4 && t > 0.15) {
      w.y = 0.4;
      w.landed = true;
      w.range = w.x - PIER_ORIGIN.x;
    } else if (w.trail.length < 180 && (t * 60) % 2 < 1) {
      w.trail.push({ x: w.x, y: w.y, z: w.z });
    }
  }
}
