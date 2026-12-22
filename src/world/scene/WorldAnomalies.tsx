'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { rk4Step2D } from '@/engine/integrators';
import { worldAudio } from '@/world/audio';
import { useWorldStore } from '@/world/store';
import type { CompoundingParams, GravityParams, OrbitParams } from '@/schema/ruleSchema';

// --- Fixed-timestep RK4 Double Pendulum state ---
interface DPState {
  th1: number;
  th2: number;
  w1: number;
  w2: number;
}

const G_DP = 9.81;
const L1 = 3.2;
const L2 = 2.8;
const M1 = 1.0;
const M2 = 1.0;

function dpDeriv(s: DPState): DPState {
  const delta = s.th1 - s.th2;
  const denom = 2 * M1 + M2 - M2 * Math.cos(2 * delta);
  const w1d =
    (-G_DP * (2 * M1 + M2) * Math.sin(s.th1) -
      M2 * G_DP * Math.sin(s.th1 - 2 * s.th2) -
      2 * Math.sin(delta) * M2 * (s.w2 * s.w2 * L2 + s.w1 * s.w1 * L1 * Math.cos(delta))) /
    (L1 * denom);
  const w2d =
    (2 *
      Math.sin(delta) *
      (s.w1 * s.w1 * L1 * (M1 + M2) +
        G_DP * (M1 + M2) * Math.cos(s.th1) +
        s.w2 * s.w2 * L2 * M2 * Math.cos(delta))) /
    (L2 * denom);
  return { th1: s.w1, th2: s.w2, w1: w1d, w2: w2d };
}

function stepDoublePendulumRK4(s: DPState, dt: number): DPState {
  const k1 = dpDeriv(s);
  const s2 = {
    th1: s.th1 + 0.5 * dt * k1.th1,
    th2: s.th2 + 0.5 * dt * k1.th2,
    w1: s.w1 + 0.5 * dt * k1.w1,
    w2: s.w2 + 0.5 * dt * k1.w2,
  };
  const k2 = dpDeriv(s2);
  const s3 = {
    th1: s.th1 + 0.5 * dt * k2.th1,
    th2: s.th2 + 0.5 * dt * k2.th2,
    w1: s.w1 + 0.5 * dt * k2.w1,
    w2: s.w2 + 0.5 * dt * k2.w2,
  };
  const k3 = dpDeriv(s3);
  const s4 = {
    th1: s.th1 + dt * k3.th1,
    th2: s.th2 + dt * k3.th2,
    w1: s.w1 + dt * k3.w1,
    w2: s.w2 + dt * k3.w2,
  };
  const k4 = dpDeriv(s4);

  return {
    th1: s.th1 + (dt / 6) * (k1.th1 + 2 * k2.th1 + 2 * k3.th1 + k4.th1),
    th2: s.th2 + (dt / 6) * (k1.th2 + 2 * k2.th2 + 2 * k3.th2 + k4.th2),
    w1: s.w1 + (dt / 6) * (k1.w1 + 2 * k2.w1 + 2 * k3.w1 + k4.w1),
    w2: s.w2 + (dt / 6) * (k1.w2 + 2 * k2.w2 + 2 * k3.w2 + k4.w2),
  };
}

export const PENDULUM_POS = { x: 4, y: 0.28, z: -9.5 };
export const GANTRY_POS = { x: -13.5, y: 0, z: -24 };
export const OBSERVATORY_POS = { x: 58, y: 6.2, z: -6 };
export const livePendulumDeltaDeg = { value: 0.2 };

export default function WorldAnomalies() {
  const pendulumEpoch = useWorldStore((s) => s.pendulumEpoch);
  const anomalyEpoch = useWorldStore((s) => s.anomalyEpoch);
  const rule = useWorldStore((s) => s.rule);

  // Double Pendulum refs
  const dpArm1ARef = useRef<THREE.Mesh>(null);
  const dpArm2ARef = useRef<THREE.Mesh>(null);
  const dpBobARef = useRef<THREE.Mesh>(null);
  const dpArm1BRef = useRef<THREE.Mesh>(null);
  const dpArm2BRef = useRef<THREE.Mesh>(null);
  const dpBobBRef = useRef<THREE.Mesh>(null);

  const dpGeoA = useMemo(() => new THREE.BufferGeometry(), []);
  const dpGeoB = useMemo(() => new THREE.BufferGeometry(), []);
  const dpLineA = useMemo(
    () =>
      new THREE.Line(
        dpGeoA,
        new THREE.LineBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.9 })
      ),
    [dpGeoA]
  );
  const dpLineB = useMemo(
    () =>
      new THREE.Line(
        dpGeoB,
        new THREE.LineBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.9 })
      ),
    [dpGeoB]
  );
  const dpBufA = useMemo(() => new Float32Array(120 * 3), []);
  const dpBufB = useMemo(() => new Float32Array(120 * 3), []);
  const dpAttrA = useMemo(() => {
    const attr = new THREE.BufferAttribute(dpBufA, 3);
    dpGeoA.setAttribute('position', attr);
    dpGeoA.setDrawRange(0, 0);
    return attr;
  }, [dpBufA, dpGeoA]);
  const dpAttrB = useMemo(() => {
    const attr = new THREE.BufferAttribute(dpBufB, 3);
    dpGeoB.setAttribute('position', attr);
    dpGeoB.setDrawRange(0, 0);
    return attr;
  }, [dpBufB, dpGeoB]);
  const dpPtsA = useRef<{ x: number; y: number; z: number }[]>([]);
  const dpPtsB = useRef<{ x: number; y: number; z: number }[]>([]);
  const dpStateA = useRef<DPState>({ th1: 2.05, th2: 1.72, w1: 0, w2: 0 });
  const dpStateB = useRef<DPState>({ th1: 2.05 + (0.2 * Math.PI) / 180, th2: 1.72, w1: 0, w2: 0 });
  const dpAccum = useRef(0);

  // Free-Fall Crane Gantry refs
  const anvilRef = useRef<THREE.Mesh>(null);
  const sphereRef = useRef<THREE.Mesh>(null);
  const gantryRingRef = useRef<THREE.Mesh>(null);
  const gantryState = useRef({ yA: 12, vA: 0, yS: 12, vS: 0, t: 0, ringAge: 2 });

  // Giant Sky Orrery refs
  const orrerySunRef = useRef<THREE.Mesh>(null);
  const orreryRealRef = useRef<THREE.Mesh>(null);
  const orreryWrongRef = useRef<THREE.Mesh>(null);
  const orreryWaveRef = useRef<THREE.Mesh>(null);
  const orreryRealState = useRef({ x: 11, y: 0, vx: 0, vy: 5.1 });
  const orreryWrongState = useRef({ x: 11, y: 0, vx: 0, vy: 5.1 });
  const blackoutWaveAge = useRef(-1);
  const prevSunState = useRef<'day' | 'countdown' | 'blackout'>('day');

  // Reality Lens expanding scan-wave sphere ref
  const lensSphereRef = useRef<THREE.Mesh>(null);
  const lensScale = useRef(0.01);

  // Live Research Facade LED Billboard (<canvas> texture)
  const billboardCanvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    return c;
  }, []);
  const billboardTex = useMemo(() => {
    const tex = new THREE.CanvasTexture(billboardCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [billboardCanvas]);
  const billboardTimer = useRef(0);

  // Compact always-visible live Δθ sprite readout below the double pendulum pivot (throttled ~8 Hz)
  const dpLabelCanvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    return c;
  }, []);
  const dpLabelTex = useMemo(() => {
    const tex = new THREE.CanvasTexture(dpLabelCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [dpLabelCanvas]);
  const dpLabelTimer = useRef(0);

  const drawPendulumLabel = (deltaDeg: number) => {
    const ctx = dpLabelCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 256, 64);
    const accent = deltaDeg > 45 ? '#f43f5e' : '#f59e0b';
    ctx.fillStyle = 'rgba(8,9,12,0.82)';
    ctx.fillRect(18, 10, 220, 44);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(18, 10, 220, 44);
    ctx.fillStyle = accent;
    ctx.font = '700 24px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Δθ = ${deltaDeg.toFixed(1)}°`, 128, 33);
    dpLabelTex.needsUpdate = true;
  };

  // Draw live exponential vs linear compounding chart onto facade canvas
  const drawBillboard = (t: number) => {
    const ctx = billboardCanvas.getContext('2d');
    if (!ctx) return;
    const activeRule = useWorldStore.getState().rule;
    const p: CompoundingParams =
      activeRule.scenarioId === 'compounding'
        ? (activeRule.params as CompoundingParams)
        : {
            principal: 10000,
            annualRatePct: 10,
            horizonYears: 30,
            perceivedExponent: 1.0,
            compoundingFreq: 'annual',
          };

    ctx.fillStyle = '#08090c';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, 500, 244);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 13px monospace';
    ctx.fillText('MERIDIAN RESEARCH · EXPONENTIAL VS LINEAR', 22, 30);

    const progress = (Math.sin(t * 0.45) * 0.5 + 0.5) * 0.25 + 0.75;
    const maxY = p.horizonYears * progress;
    const padL = 34;
    const padR = 24;
    const padT = 56;
    const padB = 38;
    const cw = 512 - padL - padR;
    const ch = 256 - padT - padB;
    const r = p.annualRatePct / 100;
    const finalReal = p.principal * Math.pow(1 + r, p.horizonYears);
    const finalLin = p.principal * (1 + r * p.horizonYears);

    const xOf = (yr: number) => padL + (yr / p.horizonYears) * cw;
    const yOf = (val: number) => padT + ch - (val / Math.max(1, finalReal * 1.08)) * ch;

    // Shaded gap polygon
    ctx.fillStyle = 'rgba(245,158,11,0.15)';
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const yr = (maxY * i) / 24;
      const val = p.principal * Math.pow(1 + r, yr);
      if (i === 0) ctx.moveTo(xOf(yr), yOf(val));
      else ctx.lineTo(xOf(yr), yOf(val));
    }
    for (let i = 24; i >= 0; i--) {
      const yr = (maxY * i) / 24;
      const val = p.principal * (1 + r * yr);
      ctx.lineTo(xOf(yr), yOf(val));
    }
    ctx.closePath();
    ctx.fill();

    // Exponential curve (Cyan)
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const yr = (maxY * i) / 28;
      const val = p.principal * Math.pow(1 + r, yr);
      if (i === 0) ctx.moveTo(xOf(yr), yOf(val));
      else ctx.lineTo(xOf(yr), yOf(val));
    }
    ctx.stroke();

    // Linear curve (Amber)
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(xOf(0), yOf(p.principal));
    ctx.lineTo(xOf(maxY), yOf(p.principal * (1 + r * maxY)));
    ctx.stroke();

    const gap = finalReal - finalLin;
    ctx.fillStyle = '#22d3ee';
    ctx.font = '600 18px monospace';
    ctx.fillText(`Exp: $${(finalReal / 1000).toFixed(1)}k`, 22, 236);
    ctx.fillStyle = '#f59e0b';
    ctx.fillText(`Lin: $${(finalLin / 1000).toFixed(1)}k`, 185, 236);
    ctx.fillStyle = '#f43f5e';
    ctx.fillText(`Gap: −$${(gap / 1000).toFixed(1)}k`, 345, 236);

    billboardTex.needsUpdate = true;
  };

  // Reset Double Pendulum on epoch/offset change
  useEffect(() => {
    const offRad = (useWorldStore.getState().pendulumOffsetDeg * Math.PI) / 180;
    dpStateA.current = { th1: 2.08, th2: 1.72, w1: 0, w2: 0 };
    dpStateB.current = { th1: 2.08 + offRad, th2: 1.72, w1: 0, w2: 0 };
    dpPtsA.current = [];
    dpPtsB.current = [];
  }, [pendulumEpoch]);

  // Reset Gantry & Orrery when rule changes
  useEffect(() => {
    gantryState.current = { yA: 12, vA: 0, yS: 12, vS: 0, t: 0, ringAge: 2 };
    orreryRealState.current = { x: 11, y: 0, vx: 0, vy: 5.1 };
    orreryWrongState.current = { x: 11, y: 0, vx: 0, vy: 5.1 };
    drawBillboard(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anomalyEpoch, rule.scenarioId]);

  useEffect(() => {
    return () => {
      dpGeoA.dispose();
      dpGeoB.dispose();
      billboardTex.dispose();
      dpLabelTex.dispose();
    };
  }, [dpGeoA, dpGeoB, billboardTex, dpLabelTex]);

  useFrame((state, rawDelta) => {
    const dtFrame = Math.min(rawDelta, 0.05);
    const store = useWorldStore.getState();

    // --- 1. Twin Double Pendulum (RK4 1/120s, optional 0.2x slow-mo during Predict) ---
    const timeScale = store.pendulumSlowMo ? 0.2 : 1.0;
    dpAccum.current += dtFrame * timeScale;
    const FIXED = 1 / 120;
    while (dpAccum.current >= FIXED) {
      dpAccum.current -= FIXED;
      dpStateA.current = stepDoublePendulumRK4(dpStateA.current, FIXED);
      dpStateB.current = stepDoublePendulumRK4(dpStateB.current, FIXED);
    }

    const pivotY = PENDULUM_POS.y + 8.6;
    const updateArm = (
      s: DPState,
      zOff: number,
      arm1: THREE.Mesh | null,
      arm2: THREE.Mesh | null,
      bob: THREE.Mesh | null,
      pts: { x: number; y: number; z: number }[]
    ) => {
      const x1 = PENDULUM_POS.x + Math.sin(s.th1) * L1;
      const y1 = pivotY - Math.cos(s.th1) * L1;
      const x2 = x1 + Math.sin(s.th2) * L2;
      const y2 = y1 - Math.cos(s.th2) * L2;

      if (arm1) {
        arm1.position.set((PENDULUM_POS.x + x1) / 2, (pivotY + y1) / 2, PENDULUM_POS.z + zOff);
        arm1.rotation.z = s.th1;
      }
      if (arm2) {
        arm2.position.set((x1 + x2) / 2, (y1 + y2) / 2, PENDULUM_POS.z + zOff);
        arm2.rotation.z = s.th2;
      }
      if (bob) {
        bob.position.set(x2, y2, PENDULUM_POS.z + zOff);
      }
      pts.push({ x: x2, y: y2, z: PENDULUM_POS.z + zOff });
      if (pts.length > 118) pts.shift();
    };

    updateArm(dpStateA.current, -0.35, dpArm1ARef.current, dpArm2ARef.current, dpBobARef.current, dpPtsA.current);
    updateArm(dpStateB.current, 0.35, dpArm1BRef.current, dpArm2BRef.current, dpBobBRef.current, dpPtsB.current);

    for (let i = 0; i < dpPtsA.current.length; i++) {
      const p = dpPtsA.current[i]!;
      dpBufA[i * 3] = p.x;
      dpBufA[i * 3 + 1] = p.y;
      dpBufA[i * 3 + 2] = p.z;
    }
    dpAttrA.needsUpdate = true;
    dpGeoA.setDrawRange(0, dpPtsA.current.length);

    for (let i = 0; i < dpPtsB.current.length; i++) {
      const p = dpPtsB.current[i]!;
      dpBufB[i * 3] = p.x;
      dpBufB[i * 3 + 1] = p.y;
      dpBufB[i * 3 + 2] = p.z;
    }
    dpAttrB.needsUpdate = true;
    dpGeoB.setDrawRange(0, dpPtsB.current.length);

    const dTh1 = Math.abs(dpStateA.current.th1 - dpStateB.current.th1);
    const dTh2 = Math.abs(dpStateA.current.th2 - dpStateB.current.th2);
    livePendulumDeltaDeg.value = ((dTh1 + dTh2) * 180) / Math.PI;
    dpLabelTimer.current += dtFrame;
    if (dpLabelTimer.current >= 0.125) {
      dpLabelTimer.current = 0;
      drawPendulumLabel(livePendulumDeltaDeg.value);
    }

    // --- 2. Free-Fall Crane Gantry (Anvil vs Hollow Sphere) ---
    const gs = gantryState.current;
    gs.t += dtFrame;
    gs.ringAge += dtFrame;
    const gParams: GravityParams | null =
      store.rule.scenarioId === 'gravity' ? (store.rule.params as GravityParams) : null;
    const baseG = gParams?.gravity ?? 9.81;
    const exp = gParams?.massExponent ?? 0.85;
    if (gs.t > 4.2) {
      gs.yA = 12;
      gs.vA = 0;
      gs.yS = 12;
      gs.vS = 0;
      gs.t = 0;
    } else {
      if (gs.yA > 0.65) {
        gs.vA -= baseG * dtFrame;
        gs.yA += gs.vA * dtFrame;
        if (gs.yA <= 0.65) {
          gs.yA = 0.65;
          gs.ringAge = 0;
          if (Math.hypot(store.hud.playerX - GANTRY_POS.x, store.hud.playerZ - GANTRY_POS.z) < 26) {
            worldAudio.playAnvilClang();
          }
        }
      }
      if (gs.yS > 0.65) {
        const scaleS = gParams ? Math.pow(0.18, exp) : 0.48;
        gs.vS -= baseG * Math.max(0.18, Math.min(1.6, scaleS)) * dtFrame;
        gs.yS += gs.vS * dtFrame;
        if (gs.yS <= 0.65) gs.yS = 0.65;
      }
    }
    if (anvilRef.current) anvilRef.current.position.set(GANTRY_POS.x - 1.5, gs.yA, GANTRY_POS.z);
    if (sphereRef.current) sphereRef.current.position.set(GANTRY_POS.x + 1.5, gs.yS, GANTRY_POS.z);
    if (gantryRingRef.current) {
      const s = 0.2 + gs.ringAge * 5.2;
      gantryRingRef.current.visible = gs.ringAge < 0.85;
      gantryRingRef.current.scale.set(s, s, 1);
    }

    // --- 3. Giant Sky Orrery + "The Sun Vanishes" blackout wave ---
    const isBlackout = store.sunState === 'blackout';
    if (prevSunState.current !== 'blackout' && isBlackout) {
      blackoutWaveAge.current = 0;
      worldAudio.playBlackoutDrop();
    }
    prevSunState.current = store.sunState;

    const oParams: OrbitParams | null =
      store.rule.scenarioId === 'orbit' ? (store.rule.params as OrbitParams) : null;
    const GM = 286;
    const accelR = (x: number, y: number) => {
      if (isBlackout) return { x: 0, y: 0 }; // Sun vanished: Earth leaves orbit tangentially!
      const r = Math.max(3.5, Math.hypot(x, y));
      const m = -GM / (r * r * r);
      return { x: m * x, y: m * y };
    };
    const nextOR = rk4Step2D(orreryRealState.current, 0, dtFrame, accelR);
    if (Math.hypot(nextOR.x, nextOR.y) > 28) {
      orreryRealState.current = { x: 11, y: 0, vx: 0, vy: 5.1 };
    } else {
      orreryRealState.current = nextOR;
    }

    const pExp = oParams?.gravityExponent ?? 1.25;
    const accelW = (x: number, y: number, vx: number, vy: number) => {
      if (oParams?.misconceptionMode === 'thrust-required') {
        const r = Math.max(3.5, Math.hypot(x, y));
        const m = -GM / (r * r * r);
        return { x: m * x - vx * 0.45, y: m * y - vy * 0.45 };
      }
      const r = Math.max(3.5, Math.hypot(x, y));
      const m = (-GM * Math.pow(11, pExp - 2)) / Math.pow(r, pExp);
      return { x: m * (x / r), y: m * (y / r) };
    };
    const nextOW = rk4Step2D(orreryWrongState.current, 0, dtFrame, accelW);
    if (Math.hypot(nextOW.x, nextOW.y) < 3.6 || Math.hypot(nextOW.x, nextOW.y) > 28) {
      orreryWrongState.current = { x: 11, y: 0, vx: 0, vy: 5.1 };
    } else {
      orreryWrongState.current = nextOW;
    }

    if (orrerySunRef.current) {
      orrerySunRef.current.visible = !isBlackout;
    }
    if (orreryRealRef.current) {
      orreryRealRef.current.position.set(
        OBSERVATORY_POS.x + orreryRealState.current.x,
        OBSERVATORY_POS.y + 18,
        OBSERVATORY_POS.z + orreryRealState.current.y
      );
    }
    if (orreryWrongRef.current) {
      orreryWrongRef.current.position.set(
        OBSERVATORY_POS.x + orreryWrongState.current.x,
        OBSERVATORY_POS.y + 18,
        OBSERVATORY_POS.z + orreryWrongState.current.y
      );
    }
    if (orreryWaveRef.current) {
      if (blackoutWaveAge.current >= 0 && blackoutWaveAge.current < 3.2) {
        blackoutWaveAge.current += dtFrame;
        const sc = 1 + blackoutWaveAge.current * 24;
        orreryWaveRef.current.visible = true;
        orreryWaveRef.current.scale.set(sc, sc, 1);
      } else {
        orreryWaveRef.current.visible = false;
      }
    }

    // --- 4. Live Compounding LED Billboard refresh (~2 Hz) ---
    billboardTimer.current += dtFrame;
    if (billboardTimer.current >= 0.5) {
      billboardTimer.current = 0;
      drawBillboard(state.clock.elapsedTime);
    }

    // --- 5. Reality Lens Expanding Cyan Scan Sphere (Hold V) ---
    if (lensSphereRef.current) {
      const targetScale = store.realityLensActive ? 52 : 0.01;
      lensScale.current += (targetScale - lensScale.current) * Math.min(1, dtFrame * 7);
      lensSphereRef.current.visible = lensScale.current > 0.25;
      lensSphereRef.current.position.set(store.hud.playerX, 1.5, store.hud.playerZ);
      lensSphereRef.current.scale.setScalar(lensScale.current);
    }
  });

  return (
    <group>
      {/* 1. Twin 14m Steel Double Pendulum ("Butterfly Effect") */}
      <group>
        <mesh castShadow position={[PENDULUM_POS.x, PENDULUM_POS.y + 4.6, PENDULUM_POS.z - 2.6]}>
          <boxGeometry args={[0.45, 9.2, 0.45]} />
          <meshStandardMaterial color="#1f2937" roughness={0.5} metalness={0.7} />
        </mesh>
        <mesh castShadow position={[PENDULUM_POS.x, PENDULUM_POS.y + 4.6, PENDULUM_POS.z + 2.6]}>
          <boxGeometry args={[0.45, 9.2, 0.45]} />
          <meshStandardMaterial color="#1f2937" roughness={0.5} metalness={0.7} />
        </mesh>
        <mesh castShadow position={[PENDULUM_POS.x, PENDULUM_POS.y + 9.0, PENDULUM_POS.z]}>
          <boxGeometry args={[0.7, 0.55, 5.6]} />
          <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.75} />
        </mesh>

        {/* Pendulum A (Cyan) */}
        <mesh ref={dpArm1ARef}>
          <boxGeometry args={[0.14, L1, 0.14]} />
          <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={0.4} />
        </mesh>
        <mesh ref={dpArm2ARef}>
          <boxGeometry args={[0.12, L2, 0.12]} />
          <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={0.4} />
        </mesh>
        <mesh ref={dpBobARef}>
          <sphereGeometry args={[0.38, 12, 12]} />
          <meshBasicMaterial color="#22d3ee" />
        </mesh>

        {/* Pendulum B (Amber) */}
        <mesh ref={dpArm1BRef}>
          <boxGeometry args={[0.14, L1, 0.14]} />
          <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.4} />
        </mesh>
        <mesh ref={dpArm2BRef}>
          <boxGeometry args={[0.12, L2, 0.12]} />
          <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.4} />
        </mesh>
        <mesh ref={dpBobBRef}>
          <sphereGeometry args={[0.38, 12, 12]} />
          <meshBasicMaterial color="#f59e0b" />
        </mesh>

        <primitive object={dpLineA} />
        <primitive object={dpLineB} />
        {/* Always-visible compact Δθ readout below pivot */}
        <sprite position={[PENDULUM_POS.x, PENDULUM_POS.y + 7.2, PENDULUM_POS.z]} scale={[4.0, 1.0, 1]}>
          <spriteMaterial map={dpLabelTex} transparent depthWrite={false} />
        </sprite>
      </group>

      {/* 2. Free-Fall Crane Gantry */}
      <group>
        <mesh castShadow position={[GANTRY_POS.x - 3.2, 6.8, GANTRY_POS.z]}>
          <boxGeometry args={[0.5, 13.6, 0.5]} />
          <meshStandardMaterial color="#334155" roughness={0.6} metalness={0.6} />
        </mesh>
        <mesh castShadow position={[GANTRY_POS.x + 3.2, 6.8, GANTRY_POS.z]}>
          <boxGeometry args={[0.5, 13.6, 0.5]} />
          <meshStandardMaterial color="#334155" roughness={0.6} metalness={0.6} />
        </mesh>
        <mesh castShadow position={[GANTRY_POS.x, 13.4, GANTRY_POS.z]}>
          <boxGeometry args={[7.2, 0.65, 0.8]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.45} metalness={0.5} />
        </mesh>
        {/* Drop Pad */}
        <mesh receiveShadow position={[GANTRY_POS.x, 0.12, GANTRY_POS.z]}>
          <boxGeometry args={[6.4, 0.24, 3.6]} />
          <meshStandardMaterial color="#181f29" roughness={0.6} />
        </mesh>
        {/* Iron Anvil vs Hollow Polymer Sphere */}
        <mesh ref={anvilRef} castShadow>
          <boxGeometry args={[1.05, 0.85, 0.85]} />
          <meshStandardMaterial color="#64748b" roughness={0.35} metalness={0.85} />
        </mesh>
        <mesh ref={sphereRef} castShadow>
          <sphereGeometry args={[0.55, 14, 14]} />
          <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={0.35} />
        </mesh>
        <mesh ref={gantryRingRef} rotation={[-Math.PI / 2, 0, 0]} position={[GANTRY_POS.x - 1.5, 0.26, GANTRY_POS.z]}>
          <ringGeometry args={[0.7, 0.92, 24]} />
          <meshBasicMaterial color="#f59e0b" transparent opacity={0.7} />
        </mesh>
      </group>

      {/* 3. Giant Sky Orrery above East Hilltop Observatory */}
      <group>
        <mesh ref={orrerySunRef} position={[OBSERVATORY_POS.x, OBSERVATORY_POS.y + 18, OBSERVATORY_POS.z]}>
          <sphereGeometry args={[2.1, 18, 18]} />
          <meshBasicMaterial color="#fbbf24" />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[OBSERVATORY_POS.x, OBSERVATORY_POS.y + 18, OBSERVATORY_POS.z]}>
          <ringGeometry args={[10.85, 11.15, 48]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.35} side={THREE.DoubleSide} />
        </mesh>
        <mesh ref={orreryRealRef}>
          <sphereGeometry args={[0.9, 14, 14]} />
          <meshBasicMaterial color="#22d3ee" />
        </mesh>
        <mesh ref={orreryWrongRef}>
          <sphereGeometry args={[0.92, 14, 14]} />
          <meshBasicMaterial color="#f59e0b" />
        </mesh>
        {/* Blackout Photon / Gravity Wave Ring */}
        <mesh
          ref={orreryWaveRef}
          visible={false}
          rotation={[Math.PI / 2, 0, 0]}
          position={[OBSERVATORY_POS.x, OBSERVATORY_POS.y + 18, OBSERVATORY_POS.z]}
        >
          <ringGeometry args={[0.85, 1.0, 48]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.75} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* 4. Meridian Research Lab Live Compounding LED Billboard */}
      <mesh position={[15.75, 14.5, -17]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[14.0, 7.0]} />
        <meshBasicMaterial map={billboardTex} />
      </mesh>

      {/* 5. Reality Lens Expanding Cyan Scan Sphere (Hold V) */}
      <mesh ref={lensSphereRef} visible={false}>
        <sphereGeometry args={[1, 24, 18]} />
        <meshBasicMaterial
          color="#22d3ee"
          transparent
          opacity={0.11}
          side={THREE.DoubleSide}
          wireframe={false}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
