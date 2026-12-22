'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BRAKE_ZONE_START_Z,
  calcBrakingDistances,
  clampCameraAgainstBuildings,
  createInitialPedestrians,
  createInitialProps,
  createInitialTraffic,
  createPierProjectiles,
  FIXED_DT,
  getActiveGravityMultiplier,
  getGroundHeight,
  GRAVITY_G,
  MAX_DT,
  PARKED_CAR_SPAWN,
  PIER_ORIGIN,
  pierToWorld,
  PLAYER_SPAWN,
  resolveWorldCollision,
  sampleTrafficSpline,
  stepPierProjectiles,
  type Pedestrian,
  type PierProjectile,
  type StreetProp,
  type TrafficCar,
} from '@/world/physics';
import { useWorldStore, type StationId } from '@/world/store';
import { worldAudio } from '@/world/audio';
import { getWrongRuleColor, type BrakingParams, type InertiaParams } from '@/schema/ruleSchema';
import { livePendulumDeltaDeg, OBSERVATORY_POS } from './WorldAnomalies';

interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
  jump: boolean;
  camDrag: boolean;
}

interface BrakeParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const BRAKE_DUST_COUNT = 28;
const BRAKE_VISUAL_SCALE = 0.68;

function drawArcLabel(canvas: HTMLCanvasElement, text: string, color: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(8,9,12,0.84)';
  ctx.fillRect(6, 8, canvas.width - 12, canvas.height - 16);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 8, canvas.width - 12, canvas.height - 16);
  ctx.fillStyle = color;
  ctx.font = '700 22px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);
}

export default function LivingSystems() {
  const { camera, gl } = useThree();
  const anomalyEpoch = useWorldStore((s) => s.anomalyEpoch);
  const rule = useWorldStore((s) => s.rule);

  const playerGroupRef = useRef<THREE.Group>(null);
  const playerVisorRef = useRef<THREE.MeshStandardMaterial>(null);
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);

  const cruiserGroupRef = useRef<THREE.Group>(null);
  const cruiserBrakeMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const cruiserBeamMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const flWheelRef = useRef<THREE.Mesh>(null);
  const frWheelRef = useRef<THREE.Mesh>(null);

  const trafficRefs = useRef<(THREE.Group | null)[]>([]);
  const trafficHeadlightMatsRef = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const trafficBeamMatsRef = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const pedRefs = useRef<(THREE.Group | null)[]>([]);
  const pedPhoneRefs = useRef<(THREE.Mesh | null)[]>([]);
  const propRefs = useRef<(THREE.Mesh | null)[]>([]);

  const brakingBarrierGroupRef = useRef<THREE.Group>(null);
  const brakingBarrierMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const realityCaliperGroupRef = useRef<THREE.Group>(null);

  const dustRef = useRef<THREE.InstancedMesh>(null);
  const dustPool = useRef<BrakeParticle[]>(
    Array.from({ length: BRAKE_DUST_COUNT }, () => ({
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.6,
    }))
  );
  const dustCursor = useRef(0);
  const dustDummy = useMemo(() => new THREE.Object3D(), []);

  const realBallRef = useRef<THREE.Mesh>(null);
  const wrongBallRef = useRef<THREE.Mesh>(null);
  const realSpriteRef = useRef<THREE.Sprite>(null);
  const wrongSpriteRef = useRef<THREE.Sprite>(null);

  const realTrailGeo = useMemo(() => new THREE.BufferGeometry(), []);
  const wrongTrailGeo = useMemo(() => new THREE.BufferGeometry(), []);
  const realTrailLine = useMemo(
    () =>
      new THREE.Line(
        realTrailGeo,
        new THREE.LineBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.9 })
      ),
    [realTrailGeo]
  );
  const wrongTrailLine = useMemo(
    () =>
      new THREE.Line(
        wrongTrailGeo,
        new THREE.LineBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.95 })
      ),
    [wrongTrailGeo]
  );

  // Reality Lens cyan ghost coast line ahead of Cruiser
  const coastGhostGeo = useMemo(() => new THREE.BufferGeometry(), []);
  const coastGhostBuf = useMemo(() => new Float32Array(2 * 3), []);
  const coastGhostAttr = useMemo(() => {
    const attr = new THREE.BufferAttribute(coastGhostBuf, 3);
    coastGhostGeo.setAttribute('position', attr);
    return attr;
  }, [coastGhostBuf, coastGhostGeo]);
  const coastGhostLine = useMemo(
    () =>
      new THREE.Line(
        coastGhostGeo,
        new THREE.LineBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.9 })
      ),
    [coastGhostGeo]
  );

  // Pier Cannon Apex Sprite Labels (canvas redrawn throttled at ~5 Hz)
  const realLabelCanvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 280;
    c.height = 58;
    return c;
  }, []);
  const wrongLabelCanvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 280;
    c.height = 58;
    return c;
  }, []);
  const realLabelTex = useMemo(() => {
    const t = new THREE.CanvasTexture(realLabelCanvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [realLabelCanvas]);
  const wrongLabelTex = useMemo(() => {
    const t = new THREE.CanvasTexture(wrongLabelCanvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [wrongLabelCanvas]);
  const arcLabelTimer = useRef(0);

  const inputRef = useRef<InputState>({
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false,
    jump: false,
    camDrag: false,
  });

  const player = useRef({
    x: PLAYER_SPAWN.x,
    y: 0,
    z: PLAYER_SPAWN.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: PLAYER_SPAWN.yaw,
    grounded: true,
    walkPhase: 0,
    inCar: false,
    camYaw: Math.PI + 0.14,
    camPitch: 0.24,
  });

  const car = useRef({
    x: PARKED_CAR_SPAWN.x,
    y: 0,
    z: PARKED_CAR_SPAWN.z,
    yaw: PARKED_CAR_SPAWN.yaw,
    speed: 0,
    steer: 0,
    pitch: 0,
    braking: false,
    overshootReported: false,
  });

  const trafficRef = useRef<TrafficCar[]>(createInitialTraffic());
  const pedsRef = useRef<Pedestrian[]>(createInitialPedestrians());
  const propsRef = useRef<StreetProp[]>(createInitialProps());
  const projRef = useRef<{ r: PierProjectile; w: PierProjectile; t: number }>({
    r: createPierProjectiles(rule).reality,
    w: createPierProjectiles(rule).wrong,
    t: 0,
  });

  const accumRef = useRef(0);
  const lastHudPushRef = useRef(0);
  const sunTimerRef = useRef(12);
  const teleportEpochRef = useRef(0);
  const fpsCounter = useRef({ frames: 0, last: performance.now(), fps: 60 });
  const trailBufR = useMemo(() => new Float32Array(180 * 3), []);
  const trailBufW = useMemo(() => new Float32Array(180 * 3), []);
  const trailAttrR = useMemo(() => {
    const attr = new THREE.BufferAttribute(trailBufR, 3);
    realTrailGeo.setAttribute('position', attr);
    realTrailGeo.setDrawRange(0, 0);
    return attr;
  }, [trailBufR, realTrailGeo]);
  const trailAttrW = useMemo(() => {
    const attr = new THREE.BufferAttribute(trailBufW, 3);
    wrongTrailGeo.setAttribute('position', attr);
    wrongTrailGeo.setDrawRange(0, 0);
    return attr;
  }, [trailBufW, wrongTrailGeo]);

  // Reset anomaly / projectiles / props smoothly when rule or epoch changes
  useEffect(() => {
    const fresh = createPierProjectiles(useWorldStore.getState().rule);
    projRef.current = { r: fresh.reality, w: fresh.wrong, t: 0 };
    car.current.overshootReported = false;
    propsRef.current.forEach((pr) => {
      pr.x = pr.homeX;
      pr.z = pr.homeZ;
      pr.y = getGroundHeight(pr.homeX, pr.homeZ) + pr.radius;
      pr.vx = 0;
      pr.vy = 0;
      pr.vz = 0;
    });
  }, [anomalyEpoch]);

  // Keyboard, mouse drag-orbit & optional Pointer Lock (L) listeners
  useEffect(() => {
    const isTyping = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select';
    };

    const dom = gl.domElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const code = e.code;
      if (code === 'KeyW' || code === 'ArrowUp') inputRef.current.forward = true;
      if (code === 'KeyS' || code === 'ArrowDown') inputRef.current.backward = true;
      if (code === 'KeyA' || code === 'ArrowLeft') inputRef.current.left = true;
      if (code === 'KeyD' || code === 'ArrowRight') inputRef.current.right = true;
      if (code === 'ShiftLeft' || code === 'ShiftRight') inputRef.current.sprint = true;
      if (code === 'Space') {
        e.preventDefault();
        inputRef.current.jump = true;
      }
      if (code === 'KeyF') {
        const p = player.current;
        const c = car.current;
        if (p.inCar) {
          p.inCar = false;
          p.x = c.x - Math.cos(c.yaw) * 2.1;
          p.z = c.z + Math.sin(c.yaw) * 2.1;
          p.y = getGroundHeight(p.x, p.z);
          useWorldStore.getState().showToast('Exited Cruiser');
        } else if (Math.hypot(p.x - c.x, p.z - c.z) < 4.8) {
          p.inCar = true;
          useWorldStore.getState().showToast('Driving Coastal Cruiser — [Space] Handbrake');
        }
      }
      if (code === 'KeyR') {
        useWorldStore.getState().triggerAnomalyReset();
        useWorldStore.getState().showToast('Reset active anomaly & props');
      }
      if (code === 'KeyP') {
        useWorldStore.getState().toggleDevStats();
      }
      if (code === 'Tab') {
        e.preventDefault();
        useWorldStore.getState().togglePhone();
      }
      if (code === 'KeyM') {
        const nextMuted = !useWorldStore.getState().audioMuted;
        useWorldStore.getState().toggleAudioMuted();
        worldAudio.setMuted(nextMuted);
        useWorldStore.getState().showToast(nextMuted ? 'Audio muted' : 'Audio unmuted');
      }
      if (code === 'KeyV' && !e.repeat) {
        useWorldStore.getState().setRealityLensActive(true);
        worldAudio.playRealityLensSweep();
      }
      if (code === 'KeyL' && !e.repeat) {
        try {
          if (document.pointerLockElement === dom) {
            document.exitPointerLock();
          } else {
            dom.requestPointerLock();
          }
        } catch {
          // Safely ignore environments blocking pointer lock
        }
      }
      if (code === 'KeyE') {
        const st = useWorldStore.getState();
        const near = st.hud.nearStation;
        if (near === 'pendulum') {
          st.setPendulumPredictOpen(true);
        } else if (near === 'observatory') {
          if (st.sunState === 'day') st.startSunCountdown();
          else st.restoreDaylight();
        } else if (near === 'pier') {
          st.triggerAnomalyReset();
          worldAudio.playCannonThump();
          st.showToast('Pier Cannon refired');
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'KeyW' || code === 'ArrowUp') inputRef.current.forward = false;
      if (code === 'KeyS' || code === 'ArrowDown') inputRef.current.backward = false;
      if (code === 'KeyA' || code === 'ArrowLeft') inputRef.current.left = false;
      if (code === 'KeyD' || code === 'ArrowRight') inputRef.current.right = false;
      if (code === 'ShiftLeft' || code === 'ShiftRight') inputRef.current.sprint = false;
      if (code === 'Space') inputRef.current.jump = false;
      if (code === 'KeyV') {
        useWorldStore.getState().setRealityLensActive(false);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 0 || e.button === 2) {
        inputRef.current.camDrag = true;
      }
    };
    const onMouseUp = () => {
      inputRef.current.camDrag = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      const locked = document.pointerLockElement === dom;
      if (!inputRef.current.camDrag && !locked) return;
      player.current.camYaw -= e.movementX * 0.0042;
      player.current.camPitch = Math.max(
        0.08,
        Math.min(0.75, player.current.camPitch + e.movementY * 0.0034)
      );
    };
    const onPointerLockChange = () => {
      if (document.pointerLockElement === dom) {
        useWorldStore.getState().showToast('Pointer Lock ON — press Esc or L to release');
      }
    };
    const onContext = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    dom.addEventListener('contextmenu', onContext);
    document.addEventListener('pointerlockchange', onPointerLockChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      dom.removeEventListener('contextmenu', onContext);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      realTrailGeo.dispose();
      wrongTrailGeo.dispose();
      coastGhostGeo.dispose();
      realLabelTex.dispose();
      wrongLabelTex.dispose();
    };
  }, [gl.domElement, realTrailGeo, wrongTrailGeo, coastGhostGeo, realLabelTex, wrongLabelTex]);

  useFrame((state, rawDelta) => {
    const dtFrame = Math.min(rawDelta, MAX_DT);
    accumRef.current += dtFrame;

    const storeState = useWorldStore.getState();
    const currentRule = storeState.rule;

    // Handle Fast Travel teleports from In-World Phone
    if (
      storeState.teleportTarget &&
      storeState.teleportTarget.epoch !== teleportEpochRef.current
    ) {
      teleportEpochRef.current = storeState.teleportTarget.epoch;
      player.current.inCar = false;
      player.current.x = storeState.teleportTarget.x;
      player.current.z = storeState.teleportTarget.z;
      player.current.y = getGroundHeight(player.current.x, player.current.z);
      player.current.vx = 0;
      player.current.vy = 0;
      player.current.vz = 0;
      storeState.clearTeleport();
    }

    // Handle "The Sun Vanishes" 12 s countdown timer
    if (storeState.sunState === 'countdown') {
      sunTimerRef.current -= dtFrame;
      if (sunTimerRef.current <= 0) {
        sunTimerRef.current = 12;
        storeState.setSunState('blackout', 0);
        storeState.showToast('TOTAL BLACKOUT — Light & gravity delay elapsed', 'warning');
      }
    } else if (storeState.sunState === 'day') {
      sunTimerRef.current = 12;
    }

    const gMult = getActiveGravityMultiplier(currentRule);
    const effGravity = Math.max(-6, Math.min(35, GRAVITY_G * gMult));
    const isInertia = currentRule.scenarioId === 'inertia';
    const isBraking = currentRule.scenarioId === 'braking';
    const isCustomAnomaly = currentRule.source !== 'preset';

    const brakeParams: BrakingParams = isBraking
      ? (currentRule.params as BrakingParams)
      : { speedKmh: 100, frictionMu: 0.72, reactionTime: 0.8, speedExponent: 1.0, compareDoubleSpeed: false };

    const inertiaParams: InertiaParams = isInertia
      ? (currentRule.params as InertiaParams)
      : { appliedForce: 120, mass: 10, frictionMu: 0.03, pulseDuration: 1.6, velocityDecay: 4.5, wrongMode: 'force-equals-mv' };

    const refBrakeSpeedMs = Math.max(8, brakeParams.speedKmh / 3.6);
    const brakeDist = calcBrakingDistances(
      refBrakeSpeedMs,
      brakeParams.reactionTime,
      brakeParams.frictionMu,
      brakeParams.speedExponent
    );
    const barrierZ = BRAKE_ZONE_START_Z - Math.min(48, brakeDist.wrongTotalDist * BRAKE_VISUAL_SCALE);
    const realityCaliperZ = BRAKE_ZONE_START_Z - Math.min(48, brakeDist.realTotalDist * BRAKE_VISUAL_SCALE);

    // Deterministic repeating push/coast cycle for inertia traffic demo (3.5s push -> 2.5s coast)
    const cyclePhase = state.clock.elapsedTime % 6.0;
    const trafficPushing = cyclePhase < 3.5;

    // Fixed-timestep physics loop (1/120 s)
    while (accumRef.current >= FIXED_DT) {
      const dt = FIXED_DT;
      accumRef.current -= FIXED_DT;

      const inp = inputRef.current;
      const p = player.current;
      const c = car.current;

      if (p.inCar) {
        const throttle = (inp.forward ? 1 : 0) - (inp.backward ? 1 : 0);
        const steerIn = (inp.left ? 1 : 0) - (inp.right ? 1 : 0);
        const fOverM = inertiaParams.appliedForce / Math.max(1, inertiaParams.mass);
        const maxSpd = isInertia && inertiaParams.wrongMode === 'force-equals-mv'
          ? Math.max(10, Math.min(28, fOverM * 1.45))
          : inp.sprint
            ? 28
            : 21;

        c.steer += (steerIn * 0.45 - c.steer) * Math.min(1, dt * 10);
        c.braking = inp.jump || (throttle < 0 && c.speed > 0.5);

        if (isInertia && throttle === 0) {
          if (inertiaParams.wrongMode === 'instant-stop') {
            c.speed = 0;
          } else if (inertiaParams.wrongMode === 'force-equals-mv') {
            c.speed *= Math.exp(-18 * dt);
          } else {
            c.speed *= Math.exp(-inertiaParams.velocityDecay * dt);
          }
        } else if (throttle !== 0) {
          const accel = isInertia && inertiaParams.wrongMode === 'force-equals-mv' ? fOverM * 1.8 : inp.sprint ? 19 : 13.5;
          c.speed += throttle * accel * dt;
        } else {
          // Physical Coulomb coast drag (low friction in inertia mode!)
          const mu = isInertia ? inertiaParams.frictionMu : isBraking ? brakeParams.frictionMu * 0.25 : 0.22;
          const decel = mu * GRAVITY_G;
          if (Math.abs(c.speed) <= decel * dt) c.speed = 0;
          else c.speed -= Math.sign(c.speed) * decel * dt;
        }

        // Physical braking from rule.params.frictionMu * g
        if (inp.jump) {
          const decel = (isBraking ? brakeParams.frictionMu : 0.78) * GRAVITY_G;
          if (Math.abs(c.speed) <= decel * dt) c.speed = 0;
          else c.speed -= Math.sign(c.speed) * decel * dt;
        }

        c.speed = Math.max(-8, Math.min(maxSpd, c.speed));
        if (Math.abs(c.speed) > 0.25) {
          const turnDir = c.speed >= 0 ? 1 : -1;
          c.yaw += c.steer * turnDir * (1.85 * Math.min(1, Math.abs(c.speed) / 6)) * dt;
        }

        const prevZ = c.z;
        const nx = c.x - Math.sin(c.yaw) * c.speed * dt;
        const nz = c.z - Math.cos(c.yaw) * c.speed * dt;
        const col = resolveWorldCollision(nx, nz, 1.35);
        c.x = col.x;
        c.z = col.z;
        if (col.hit) c.speed *= 0.45;
        c.y = getGroundHeight(c.x, c.z);
        c.pitch += (throttle * -0.025 - c.pitch) * Math.min(1, dt * 8);

        // Overshoot notification when braking past the amber wrong-rule barrier
        if (
          isBraking &&
          prevZ > barrierZ &&
          c.z <= barrierZ &&
          Math.abs(c.speed) > 2 &&
          Math.abs(c.x) < 7.5 &&
          !c.overshootReported
        ) {
          c.overshootReported = true;
          const deltaM = Math.max(0, brakeDist.realTotalDist - brakeDist.wrongTotalDist);
          storeState.showToast(
            `BREACHED barrier at ${Math.round(Math.abs(c.speed) * 3.6)} km/h · Real overshoot Δ +${deltaM.toFixed(1)}m`,
            'error'
          );
        }
        if (c.z > BRAKE_ZONE_START_Z + 4) {
          c.overshootReported = false;
        }

        p.x = c.x;
        p.y = c.y;
        p.z = c.z;
        p.yaw = c.yaw;
        p.camYaw += (c.yaw - p.camYaw) * Math.min(1, dt * 2.2);
      } else {
        // Articulated Third-Person Explorer movement
        const moveF = (inp.forward ? 1 : 0) - (inp.backward ? 1 : 0);
        const moveS = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
        const forwardX = -Math.sin(p.camYaw);
        const forwardZ = -Math.cos(p.camYaw);
        const rightX = Math.cos(p.camYaw);
        const rightZ = -Math.sin(p.camYaw);

        let dirX = forwardX * moveF + rightX * moveS;
        let dirZ = forwardZ * moveF + rightZ * moveS;
        const mag = Math.hypot(dirX, dirZ);
        if (mag > 0.01) {
          dirX /= mag;
          dirZ /= mag;
          const targetSpd = inp.sprint ? 9.8 : 5.6;
          p.vx += (dirX * targetSpd - p.vx) * Math.min(1, dt * 14);
          p.vz += (dirZ * targetSpd - p.vz) * Math.min(1, dt * 14);
          const targetYaw = Math.atan2(-dirX, -dirZ);
          let diff = targetYaw - p.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          p.yaw += diff * Math.min(1, dt * 12);
          p.walkPhase += dt * (inp.sprint ? 14 : 9);
        } else {
          const decel = isInertia ? 22 : 12;
          p.vx *= Math.max(0, 1 - dt * decel);
          p.vz *= Math.max(0, 1 - dt * decel);
        }

        if (inp.jump && p.grounded) {
          p.vy = 6.2;
          p.grounded = false;
        }
        p.vy -= (effGravity === 0 ? 1.5 : effGravity) * dt;
        p.y += p.vy * dt;
        const nx = p.x + p.vx * dt;
        const nz = p.z + p.vz * dt;
        const col = resolveWorldCollision(nx, nz, 0.5);
        p.x = col.x;
        p.z = col.z;
        const gh = getGroundHeight(p.x, p.z);
        if (p.y <= gh) {
          p.y = gh;
          p.vy = 0;
          p.grounded = true;
        } else if (p.y > gh + 16) {
          p.y = gh + 16;
          p.vy = -1;
        }
      }

      // Autonomous traffic cars with player, Cruiser, AND traffic-to-traffic yielding/queuing
      const traffic = trafficRef.current;
      for (let i = 0; i < traffic.length; i++) {
        const tc = traffic[i]!;
        const fwdX = Math.sin(tc.yaw);
        const fwdZ = Math.cos(tc.yaw);
        const rightX = Math.cos(tc.yaw);
        const rightZ = -Math.sin(tc.yaw);

        const isAheadInLane = (ox: number, oz: number, maxFwd: number, maxLat: number) => {
          const dx = ox - tc.x;
          const dz = oz - tc.z;
          const f = dx * fwdX + dz * fwdZ;
          const lat = Math.abs(dx * rightX + dz * rightZ);
          return f > 0.4 && f < maxFwd && lat < maxLat;
        };

        const blockedByPlayer = !p.inCar && isAheadInLane(p.x, p.z, 9.5, 2.5);
        const blockedByCruiser = isAheadInLane(c.x, c.z, 10.5, 2.7);
        let blockedByCar = false;
        for (let j = 0; j < traffic.length; j++) {
          if (i === j) continue;
          const other = traffic[j]!;
          const ds = ((other.s - tc.s) % 1 + 1) % 1;
          if (ds > 0 && ds < 0.082) {
            blockedByCar = true;
            break;
          }
        }

        const mustYield = blockedByPlayer || blockedByCruiser || blockedByCar;
        let targetS = mustYield ? 0 : tc.baseSpeed;
        if (isInertia && !trafficPushing) {
          targetS = 0;
        }
        tc.braking = mustYield || (isInertia && !trafficPushing);

        if (isInertia && !trafficPushing && !mustYield) {
          if (inertiaParams.wrongMode === 'instant-stop') {
            tc.speed = 0;
          } else if (inertiaParams.wrongMode === 'force-equals-mv') {
            tc.speed *= Math.exp(-16 * dt);
          } else {
            tc.speed *= Math.exp(-inertiaParams.velocityDecay * dt);
          }
        } else {
          const brakeRate = isBraking ? Math.max(0.7, brakeParams.frictionMu * 5.2) : 5.5;
          tc.speed += (targetS - tc.speed) * Math.min(1, dt * (targetS === 0 ? brakeRate : 4.2));
        }

        tc.s = (tc.s + tc.speed * dt) % 1;
        const sp = sampleTrafficSpline(tc.s);
        tc.x = sp.x;
        tc.z = sp.z;
        tc.yaw = sp.yaw;
        tc.y =
          gMult <= 0.1
            ? 0.45 + Math.sin(state.clock.elapsedTime * 2.2 + tc.bobPhase) * 0.35
            : 0;
      }

      // Pedestrians walking sidewalks smoothly
      const isBlackout = storeState.sunState === 'blackout';
      const peds = pedsRef.current;
      for (let i = 0; i < peds.length; i++) {
        const ped = peds[i]!;
        const nearPier = Math.hypot(ped.x - PIER_ORIGIN.x, ped.z - PIER_ORIGIN.z) < 26;
        ped.lookingAtAnomaly = isBlackout || (isCustomAnomaly && nearPier);
        if (!ped.lookingAtAnomaly) {
          ped.z += ped.dir * ped.speed * dt;
          if (ped.z > 58) ped.dir = -1;
          if (ped.z < -58) ped.dir = 1;
          ped.yaw = ped.dir > 0 ? 0 : Math.PI;
          ped.walkPhase += dt * 7;
        } else if (isBlackout) {
          ped.yaw = Math.atan2(OBSERVATORY_POS.x - ped.x, OBSERVATORY_POS.z - ped.z);
        } else {
          ped.yaw = Math.atan2(PIER_ORIGIN.x - ped.x, PIER_ORIGIN.z - ped.z);
        }
      }

      // Interactive street props (impulse from player or car, honoring inertia mode)
      const props = propsRef.current;
      const actorX = p.inCar ? c.x : p.x;
      const actorZ = p.inCar ? c.z : p.z;
      const actorR = p.inCar ? 1.45 : 0.65;
      const actorSpd = p.inCar ? Math.abs(c.speed) : Math.hypot(p.vx, p.vz);

      for (let i = 0; i < props.length; i++) {
        const pr = props[i]!;
        const dx = pr.x - actorX;
        const dz = pr.z - actorZ;
        const dist = Math.hypot(dx, dz);
        if (dist < pr.radius + actorR && dist > 0.001) {
          const push = Math.max(2.5, actorSpd * 0.9);
          pr.vx += (dx / dist) * push;
          pr.vz += (dz / dist) * push;
          pr.vy += 1.8;
        }
        pr.vy -= effGravity * dt;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.z += pr.vz * dt;
        if (isInertia) {
          if (inertiaParams.wrongMode === 'instant-stop') {
            pr.vx = 0;
            pr.vz = 0;
          } else {
            const k = inertiaParams.wrongMode === 'force-equals-mv' ? 14 : inertiaParams.velocityDecay;
            pr.vx *= Math.exp(-k * dt);
            pr.vz *= Math.exp(-k * dt);
          }
        } else {
          pr.vx *= Math.max(0, 1 - dt * 2.4);
          pr.vz *= Math.max(0, 1 - dt * 2.4);
        }
        const pgh = getGroundHeight(pr.x, pr.z) + pr.radius;
        if (pr.y < pgh) {
          pr.y = pgh;
          pr.vy = Math.abs(pr.vy) > 1.2 ? -pr.vy * 0.42 : 0;
        } else if (pr.y > 14) {
          pr.y = 14;
          pr.vy = -0.5;
        }
      }

      // Step West Pier Twin-Arc Projectile Cannon in TRUE SI meters (auto-reloads every 7.5s)
      projRef.current.t += dt;
      if (projRef.current.t > 7.5) {
        const fresh = createPierProjectiles(currentRule);
        projRef.current = { r: fresh.reality, w: fresh.wrong, t: 0 };
      } else {
        stepPierProjectiles(currentRule, projRef.current.r, projRef.current.w, projRef.current.t, dt);
      }
    }

    // Spawn & step pooled brake-dust particles when handbraking in Cruiser
    const p = player.current;
    const c = car.current;
    const pool = dustPool.current;
    if (p.inCar && c.braking && Math.abs(c.speed) > 2.5) {
      const idx = dustCursor.current % BRAKE_DUST_COUNT;
      dustCursor.current += 1;
      const side = idx % 2 === 0 ? -0.9 : 0.9;
      const dp = pool[idx]!;
      dp.x = c.x + Math.cos(c.yaw) * side + Math.sin(c.yaw) * 1.4;
      dp.y = c.y + 0.18;
      dp.z = c.z - Math.sin(c.yaw) * side + Math.cos(c.yaw) * 1.4;
      dp.vx = (Math.random() - 0.5) * 1.4;
      dp.vy = 0.8 + Math.random() * 0.9;
      dp.vz = (Math.random() - 0.5) * 1.4;
      dp.life = 0;
      dp.maxLife = 0.48 + Math.random() * 0.25;
    }
    if (dustRef.current) {
      for (let i = 0; i < BRAKE_DUST_COUNT; i++) {
        const dp = pool[i]!;
        if (dp.life < dp.maxLife && dp.y > -5) {
          dp.life += dtFrame;
          dp.x += dp.vx * dtFrame;
          dp.y += dp.vy * dtFrame;
          dp.z += dp.vz * dtFrame;
          const sc = (1 - dp.life / dp.maxLife) * 0.36;
          dustDummy.position.set(dp.x, dp.y, dp.z);
          dustDummy.scale.setScalar(Math.max(0.001, sc));
        } else {
          dustDummy.position.set(0, -20, 0);
          dustDummy.scale.setScalar(0.001);
        }
        dustDummy.updateMatrix();
        dustRef.current.setMatrixAt(i, dustDummy.matrix);
      }
      dustRef.current.instanceMatrix.needsUpdate = true;
    }

    // Apply transforms directly to Three.js refs (zero React re-renders)
    const isBlackoutVisual = storeState.sunState === 'blackout';
    const lensOn = storeState.realityLensActive;

    if (playerGroupRef.current) {
      playerGroupRef.current.visible = !p.inCar;
      playerGroupRef.current.position.set(p.x, p.y, p.z);
      playerGroupRef.current.rotation.y = p.yaw;
      const stride = Math.sin(p.walkPhase) * Math.min(1, Math.hypot(p.vx, p.vz) / 4) * 0.55;
      if (leftLegRef.current) leftLegRef.current.rotation.x = stride;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -stride;
      if (leftArmRef.current) leftArmRef.current.rotation.x = -stride * 0.7;
      if (rightArmRef.current) rightArmRef.current.rotation.x = stride * 0.7;
    }
    if (playerVisorRef.current) {
      const col = isCustomAnomaly ? '#f59e0b' : '#22d3ee';
      playerVisorRef.current.color.set(col);
      playerVisorRef.current.emissive.set(col);
    }

    if (cruiserGroupRef.current) {
      cruiserGroupRef.current.position.set(c.x, c.y + 0.55, c.z);
      cruiserGroupRef.current.rotation.set(c.pitch, c.yaw, 0);
      if (flWheelRef.current) flWheelRef.current.rotation.y = c.steer;
      if (frWheelRef.current) frWheelRef.current.rotation.y = c.steer;
    }
    if (cruiserBrakeMatRef.current) {
      cruiserBrakeMatRef.current.color.set(c.braking ? '#ff2a4b' : '#7a1929');
    }
    if (cruiserBeamMatRef.current) {
      cruiserBeamMatRef.current.opacity = isBlackoutVisual ? 0.24 : 0.06;
    }

    // Dynamic braking barrier & Reality caliper positions
    if (brakingBarrierGroupRef.current) {
      brakingBarrierGroupRef.current.position.set(0, 0, barrierZ);
    }
    if (brakingBarrierMatRef.current) {
      brakingBarrierMatRef.current.opacity = lensOn ? 0.06 : isBraking ? 0.22 : 0.12;
    }
    if (realityCaliperGroupRef.current) {
      realityCaliperGroupRef.current.visible = isBraking || lensOn;
      realityCaliperGroupRef.current.position.set(0, 0, realityCaliperZ);
    }

    // Reality Lens cyan ghost coast indicator ahead of Cruiser
    coastGhostLine.visible = lensOn;
    if (lensOn) {
      const mu = isInertia ? inertiaParams.frictionMu : isBraking ? brakeParams.frictionMu : 0.22;
      const coastLen = Math.min(24, (c.speed * c.speed) / (2 * Math.max(0.05, mu) * GRAVITY_G) + 2.5);
      const dirX = -Math.sin(c.yaw);
      const dirZ = -Math.cos(c.yaw);
      coastGhostBuf[0] = c.x;
      coastGhostBuf[1] = c.y + 0.22;
      coastGhostBuf[2] = c.z;
      coastGhostBuf[3] = c.x + dirX * coastLen;
      coastGhostBuf[4] = c.y + 0.22;
      coastGhostBuf[5] = c.z + dirZ * coastLen;
      coastGhostAttr.needsUpdate = true;
    }

    trafficRef.current.forEach((tc, i) => {
      const g = trafficRefs.current[i];
      if (!g) return;
      g.position.set(tc.x, tc.y + 0.55, tc.z);
      g.rotation.y = tc.yaw;
      const hl = trafficHeadlightMatsRef.current[i];
      if (hl) hl.color.set(isBlackoutVisual ? '#ffffff' : '#fef08a');
      const bm = trafficBeamMatsRef.current[i];
      if (bm) bm.opacity = isBlackoutVisual ? 0.2 : 0.045;
    });

    pedsRef.current.forEach((ped, i) => {
      const g = pedRefs.current[i];
      if (!g) return;
      const gy = getGroundHeight(ped.x, ped.z);
      g.position.set(ped.x, gy + Math.abs(Math.sin(ped.walkPhase)) * 0.04, ped.z);
      g.rotation.y = ped.yaw;
      const phone = pedPhoneRefs.current[i];
      if (phone) phone.visible = isBlackoutVisual;
    });

    propsRef.current.forEach((pr, i) => {
      const m = propRefs.current[i];
      if (!m) return;
      m.position.set(pr.x, pr.y, pr.z);
    });

    // Update Twin-Arc Projectile spheres, trails (mapped from true SI -> render space), and apex sprite labels
    const { r: prjR, w: prjW } = projRef.current;
    const posR = pierToWorld(prjR.x, prjR.y, prjR.zOffset);
    const posW = pierToWorld(prjW.x, prjW.y, prjW.zOffset);
    if (realBallRef.current) realBallRef.current.position.set(posR.x, posR.y, posR.z);
    if (wrongBallRef.current) wrongBallRef.current.position.set(posW.x, posW.y, posW.z);

    const lenR = Math.min(180, prjR.trail.length);
    for (let i = 0; i < lenR; i++) {
      const pt = prjR.trail[i]!;
      const wp = pierToWorld(pt.x, pt.y, prjR.zOffset);
      trailBufR[i * 3] = wp.x;
      trailBufR[i * 3 + 1] = wp.y;
      trailBufR[i * 3 + 2] = wp.z;
    }
    trailAttrR.needsUpdate = true;
    realTrailGeo.setDrawRange(0, lenR);

    const lenW = Math.min(180, prjW.trail.length);
    for (let i = 0; i < lenW; i++) {
      const pt = prjW.trail[i]!;
      const wp = pierToWorld(pt.x, pt.y, prjW.zOffset);
      trailBufW[i * 3] = wp.x;
      trailBufW[i * 3 + 1] = wp.y;
      trailBufW[i * 3 + 2] = wp.z;
    }
    trailAttrW.needsUpdate = true;
    wrongTrailGeo.setDrawRange(0, lenW);

    const distDelta = Math.hypot(prjR.x - prjW.x, prjR.y - prjW.y);
    const divPct = Math.min(100, (distDelta / 22) * 100);
    const wrongCol = getWrongRuleColor(divPct);
    (wrongTrailLine.material as THREE.LineBasicMaterial).color.set(wrongCol);
    (realTrailLine.material as THREE.LineBasicMaterial).opacity = lensOn ? 1.0 : 0.9;
    (wrongTrailLine.material as THREE.LineBasicMaterial).opacity = lensOn ? 0.25 : 0.95;

    if (realSpriteRef.current) {
      const apR = pierToWorld(prjR.apexX, Math.min(48, prjR.apexY), prjR.zOffset);
      realSpriteRef.current.position.set(apR.x, apR.y + 2.4, apR.z);
    }
    if (wrongSpriteRef.current) {
      const apW = pierToWorld(prjW.apexX, Math.min(48, prjW.apexY), prjW.zOffset);
      wrongSpriteRef.current.position.set(apW.x, apW.y + 2.4, apW.z);
      (wrongSpriteRef.current.material as THREE.SpriteMaterial).opacity = lensOn ? 0.28 : 0.96;
    }
    arcLabelTimer.current += dtFrame;
    if (arcLabelTimer.current >= 0.2) {
      arcLabelTimer.current = 0;
      drawArcLabel(realLabelCanvas, `REALITY · ${prjR.apexY.toFixed(1)}m`, '#22d3ee');
      realLabelTex.needsUpdate = true;
      drawArcLabel(wrongLabelCanvas, `YOUR RULE · ${prjW.apexY.toFixed(1)}m`, wrongCol);
      wrongLabelTex.needsUpdate = true;
    }

    // Spring-damped follow camera with pure slab AABB occlusion push-in
    const targetDist = p.inCar ? 10.5 : 7.6;
    const targetHeight = p.inCar ? 3.8 : 3.2;
    const lookX = p.x;
    const lookY = p.y + 1.55;
    const lookZ = p.z;
    const rawCamX = p.x + Math.sin(p.camYaw) * Math.cos(p.camPitch) * targetDist;
    const rawCamZ = p.z + Math.cos(p.camYaw) * Math.cos(p.camPitch) * targetDist;
    const rawCamY = p.y + targetHeight + Math.sin(p.camPitch) * targetDist * 0.65;
    const safeCam = clampCameraAgainstBuildings(lookX, lookY, lookZ, rawCamX, rawCamY, rawCamZ, 0.45);

    camera.position.lerp(new THREE.Vector3(safeCam.x, safeCam.y, safeCam.z), Math.min(1, dtFrame * 7));
    camera.lookAt(lookX, lookY, lookZ);

    // FPS measurement + throttled HUD snapshot push (<= 10 Hz)
    fpsCounter.current.frames += 1;
    const now = performance.now();
    if (now - fpsCounter.current.last >= 500) {
      fpsCounter.current.fps = Math.round(
        (fpsCounter.current.frames * 1000) / (now - fpsCounter.current.last)
      );
      fpsCounter.current.frames = 0;
      fpsCounter.current.last = now;
    }

    if (now - lastHudPushRef.current >= 100) {
      lastHudPushRef.current = now;
      if (storeState.sunState === 'countdown') {
        storeState.setSunState('countdown', Math.max(0, sunTimerRef.current));
      }
      const distCar = Math.hypot(p.x - c.x, p.z - c.z);
      const distPendulum = Math.hypot(p.x - 4, p.z - -9.5);
      const distObs = Math.hypot(p.x - 58, p.z - -6);
      const distPier = Math.hypot(p.x - -30, p.z - -2);
      const distGantry = Math.hypot(p.x - -13.5, p.z - -24);

      let nearStation: StationId = null;
      let nearPrompt: string | null = !p.inCar && distCar < 4.8 ? '[F] Drive Coastal Cruiser' : null;
      if (distPendulum < 8.5) {
        nearStation = 'pendulum';
        nearPrompt = '[E] Predict Butterfly Pendulum';
      } else if (distObs < 14) {
        nearStation = 'observatory';
        nearPrompt =
          storeState.sunState === 'day'
            ? '[E] Trigger "The Sun Vanishes" (12s)'
            : '[E] Restore Daylight';
      } else if (distPier < 9) {
        nearStation = 'pier';
        nearPrompt = '[E] Refire Pier Cannon';
      } else if (distGantry < 8) {
        nearStation = 'gantry';
      }

      const zone =
        p.x < -28
          ? 'West Seawall Pier'
          : p.x > 36
            ? 'East Hilltop Observatory'
            : Math.hypot(p.x - 4, p.z) < 14
              ? 'Clocktower Plaza'
              : 'Harbor Boulevard';

      const spdKmh = Math.round((p.inCar ? Math.abs(c.speed) : Math.hypot(p.vx, p.vz)) * 3.6);
      worldAudio.updateVehicle(p.inCar, spdKmh);

      storeState.pushHudSnapshot({
        speedKmh: spdKmh,
        inCar: p.inCar,
        playerX: p.x,
        playerZ: p.z,
        carX: c.x,
        carZ: c.z,
        headingDeg: Math.round(((p.yaw * 180) / Math.PI + 360) % 360),
        nearPrompt,
        nearStation,
        activeZone: zone,
        divergencePct: divPct,
        apexReality: prjR.apexY,
        apexWrong: prjW.apexY,
        rangeReality: prjR.range,
        rangeWrong: prjW.range,
        pendulumDeltaDeg: livePendulumDeltaDeg.value,
        fps: fpsCounter.current.fps,
        drawCalls: gl.info.render.calls,
      });
    }
  });

  return (
    <group>
      {/* Articulated Third-Person Explorer */}
      <group ref={playerGroupRef} position={[PLAYER_SPAWN.x, 0, PLAYER_SPAWN.z]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <circleGeometry args={[0.45, 16]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.42} depthWrite={false} />
        </mesh>
        <mesh ref={leftLegRef} castShadow position={[-0.14, 0.42, 0]}>
          <boxGeometry args={[0.18, 0.84, 0.2]} />
          <meshStandardMaterial color="#d8dde6" roughness={0.85} />
        </mesh>
        <mesh ref={rightLegRef} castShadow position={[0.14, 0.42, 0]}>
          <boxGeometry args={[0.18, 0.84, 0.2]} />
          <meshStandardMaterial color="#d8dde6" roughness={0.85} />
        </mesh>
        <mesh castShadow position={[0, 1.15, 0]}>
          <boxGeometry args={[0.52, 0.68, 0.28]} />
          <meshStandardMaterial color="#2c3545" roughness={0.55} />
        </mesh>
        <mesh ref={leftArmRef} castShadow position={[-0.36, 1.12, 0]}>
          <boxGeometry args={[0.15, 0.6, 0.16]} />
          <meshStandardMaterial color="#2c3545" roughness={0.55} />
        </mesh>
        <mesh ref={rightArmRef} castShadow position={[0.36, 1.12, 0]}>
          <boxGeometry args={[0.15, 0.6, 0.16]} />
          <meshStandardMaterial color="#2c3545" roughness={0.55} />
        </mesh>
        <mesh castShadow position={[0, 1.66, 0]}>
          <boxGeometry args={[0.32, 0.34, 0.32]} />
          <meshStandardMaterial color="#475569" roughness={0.45} />
        </mesh>
        <mesh position={[0, 1.67, -0.17]}>
          <boxGeometry args={[0.26, 0.1, 0.04]} />
          <meshStandardMaterial ref={playerVisorRef} color="#22d3ee" emissive="#22d3ee" emissiveIntensity={1.2} />
        </mesh>
      </group>

      {/* Drivable Coastal Cruiser (Curb bay outside northbound traffic lane) */}
      <group ref={cruiserGroupRef} position={[PARKED_CAR_SPAWN.x, 0.55, PARKED_CAR_SPAWN.z]}>
        <mesh castShadow receiveShadow position={[0, 0.2, 0]}>
          <boxGeometry args={[2.0, 0.62, 4.35]} />
          <meshStandardMaterial color="#475569" roughness={0.28} metalness={0.62} />
        </mesh>
        <mesh castShadow position={[0, 0.68, 0.25]}>
          <boxGeometry args={[1.68, 0.52, 2.15]} />
          <meshStandardMaterial color="#111827" roughness={0.2} metalness={0.8} />
        </mesh>
        <mesh position={[-0.65, 0.24, -2.19]}>
          <boxGeometry args={[0.42, 0.12, 0.05]} />
          <meshBasicMaterial color="#22d3ee" />
        </mesh>
        <mesh position={[0.65, 0.24, -2.19]}>
          <boxGeometry args={[0.42, 0.12, 0.05]} />
          <meshBasicMaterial color="#22d3ee" />
        </mesh>
        {/* Soft additive headlight cone beam */}
        <mesh position={[0, 0.06, -5.8]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[2.2, 7.2, 12, 1, true]} />
          <meshBasicMaterial
            ref={cruiserBeamMatRef}
            color="#bae6fd"
            transparent
            opacity={0.06}
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
        <mesh position={[0, 0.26, 2.19]}>
          <boxGeometry args={[1.55, 0.12, 0.05]} />
          <meshBasicMaterial ref={cruiserBrakeMatRef} color="#7a1929" />
        </mesh>
        <mesh ref={flWheelRef} position={[-1.0, -0.18, -1.3]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.36, 0.36, 0.24, 12]} />
          <meshStandardMaterial color="#0f172a" roughness={0.9} />
        </mesh>
        <mesh ref={frWheelRef} position={[1.0, -0.18, -1.3]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.36, 0.36, 0.24, 12]} />
          <meshStandardMaterial color="#0f172a" roughness={0.9} />
        </mesh>
        <mesh position={[-1.0, -0.18, 1.3]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.36, 0.36, 0.24, 12]} />
          <meshStandardMaterial color="#0f172a" roughness={0.9} />
        </mesh>
        <mesh position={[1.0, -0.18, 1.3]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.36, 0.36, 0.24, 12]} />
          <meshStandardMaterial color="#0f172a" roughness={0.9} />
        </mesh>
      </group>

      {/* Pooled Brake-Dust Particles */}
      <instancedMesh ref={dustRef} args={[undefined, undefined, BRAKE_DUST_COUNT]}>
        <dodecahedronGeometry args={[0.45, 0]} />
        <meshBasicMaterial color="#cbd5e1" transparent opacity={0.42} depthWrite={false} />
      </instancedMesh>

      {/* Reality Lens Ghost Coast Line */}
      <primitive object={coastGhostLine} />

      {/* Autonomous Traffic Cars */}
      {trafficRef.current.map((tc, i) => (
        <group
          key={tc.id}
          ref={(el) => {
            trafficRefs.current[i] = el;
          }}
          position={[tc.x, 0.55, tc.z]}
        >
          <mesh castShadow>
            <boxGeometry args={[1.85, 0.72, 3.85]} />
            <meshStandardMaterial color={tc.color} roughness={0.42} metalness={0.55} />
          </mesh>
          <mesh position={[0, 0.54, 0.1]}>
            <boxGeometry args={[1.5, 0.48, 1.85]} />
            <meshStandardMaterial color="#111827" roughness={0.2} metalness={0.75} />
          </mesh>
          <mesh position={[-0.58, 0.08, 1.94]}>
            <boxGeometry args={[0.38, 0.12, 0.04]} />
            <meshBasicMaterial
              ref={(el) => {
                trafficHeadlightMatsRef.current[i] = el;
              }}
              color="#fef08a"
            />
          </mesh>
          <mesh position={[0.58, 0.08, 1.94]}>
            <boxGeometry args={[0.38, 0.12, 0.04]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>
          <mesh position={[0, 0.02, 4.9]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[1.7, 5.8, 10, 1, true]} />
            <meshBasicMaterial
              ref={(el) => {
                trafficBeamMatsRef.current[i] = el;
              }}
              color="#fef08a"
              transparent
              opacity={0.045}
              depthWrite={false}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
          <mesh position={[0, 0.1, -1.94]}>
            <boxGeometry args={[1.4, 0.12, 0.04]} />
            <meshBasicMaterial color="#ef4444" />
          </mesh>
        </group>
      ))}

      {/* Stylized Sidewalk Pedestrians */}
      {pedsRef.current.map((ped, i) => (
        <group
          key={ped.id}
          ref={(el) => {
            pedRefs.current[i] = el;
          }}
          position={[ped.x, 0, ped.z]}
        >
          <mesh castShadow position={[0, 0.85, 0]}>
            <boxGeometry args={[0.42, 0.9, 0.28]} />
            <meshStandardMaterial color={ped.jacketColor} roughness={0.8} />
          </mesh>
          <mesh castShadow position={[0, 1.48, 0]}>
            <sphereGeometry args={[0.18, 8, 8]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.7} />
          </mesh>
          <mesh
            ref={(el) => {
              pedPhoneRefs.current[i] = el;
            }}
            visible={false}
            position={[0.24, 1.38, 0.34]}
            rotation={[-0.35, 0, 0]}
          >
            <boxGeometry args={[0.1, 0.18, 0.025]} />
            <meshBasicMaterial color="#7dd3fc" />
          </mesh>
        </group>
      ))}

      {/* Interactive Street Props */}
      {propsRef.current.map((pr, i) => (
        <mesh
          key={pr.id}
          ref={(el) => {
            propRefs.current[i] = el;
          }}
          castShadow
          position={[pr.x, pr.y, pr.z]}
        >
          {pr.kind === 'cone' ? (
            <coneGeometry args={[0.28, 0.72, 8]} />
          ) : pr.kind === 'ball' ? (
            <sphereGeometry args={[0.42, 12, 12]} />
          ) : (
            <boxGeometry args={[0.95, 0.95, 0.95]} />
          )}
          <meshStandardMaterial
            color={pr.kind === 'cone' ? '#f59e0b' : pr.kind === 'ball' ? '#22d3ee' : '#64748b'}
            roughness={0.55}
          />
        </mesh>
      ))}

      {/* West Pier Twin-Arc Projectiles + Apex Sprite Labels */}
      <mesh ref={realBallRef}>
        <sphereGeometry args={[0.55, 12, 12]} />
        <meshBasicMaterial color="#22d3ee" />
      </mesh>
      <mesh ref={wrongBallRef}>
        <sphereGeometry args={[0.58, 12, 12]} />
        <meshBasicMaterial color="#f59e0b" />
      </mesh>
      <primitive object={realTrailLine} />
      <primitive object={wrongTrailLine} />
      <sprite ref={realSpriteRef} scale={[5.6, 1.15, 1]}>
        <spriteMaterial map={realLabelTex} transparent depthWrite={false} />
      </sprite>
      <sprite ref={wrongSpriteRef} scale={[5.6, 1.15, 1]}>
        <spriteMaterial map={wrongLabelTex} transparent depthWrite={false} />
      </sprite>

      {/* Dynamic Amber Wrong-Rule Braking Barrier */}
      <group ref={brakingBarrierGroupRef} position={[0, 0, BRAKE_ZONE_START_Z - 18]}>
        <mesh position={[-7.6, 1.5, 0]}>
          <boxGeometry args={[0.28, 3.0, 0.28]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
        <mesh position={[7.6, 1.5, 0]}>
          <boxGeometry args={[0.28, 3.0, 0.28]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
        <mesh position={[0, 2.2, 0]}>
          <planeGeometry args={[15, 1.2]} />
          <meshBasicMaterial
            ref={brakingBarrierMatRef}
            color="#f59e0b"
            transparent
            opacity={0.14}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Cyan Reality Stopping-Distance Caliper */}
      <group ref={realityCaliperGroupRef} visible={false} position={[0, 0, BRAKE_ZONE_START_Z - 32]}>
        <mesh position={[0, 0.14, 0]}>
          <boxGeometry args={[14.8, 0.22, 0.32]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.85} />
        </mesh>
      </group>
    </group>
  );
}
