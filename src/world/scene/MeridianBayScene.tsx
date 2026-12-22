'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { createOceanMaterial, createSkyMaterial } from '@/world/shaders';
import { createWorldTextures } from '@/world/textures';
import {
  createInitialFountain,
  getActiveGravityMultiplier,
  type FountainDrop,
} from '@/world/physics';
import { useWorldStore } from '@/world/store';

const LAMP_POSITIONS: [number, number][] = [];
for (let z = -54; z <= 54; z += 18) {
  LAMP_POSITIONS.push([-9.2, z], [9.2, z]);
}

const TREE_POSITIONS: [number, number, number][] = [
  [-13, 0, -24],
  [-13, 0, -14],
  [-13, 0, 12],
  [-13, 0, 22],
  [-22, 0, -18],
  [-22, 0, 16],
  [13, 0, -18],
  [13, 0, 24],
  [44, 2.2, -16],
  [48, 3.6, 8],
  [54, 5.2, -22],
  [56, 5.6, 12],
  [-19, 0, 28],
  [-19, 0, -28],
];

const BOLLARD_POSITIONS: [number, number][] = [];
for (let z = -26; z <= 26; z += 6.5) {
  BOLLARD_POSITIONS.push([-28.2, z]);
}

export default function MeridianBayScene() {
  const textures = useMemo(() => createWorldTextures(), []);
  const skyMat = useMemo(() => createSkyMaterial(), []);
  const oceanMat = useMemo(() => createOceanMaterial(), []);

  const lampPoleRef = useRef<THREE.InstancedMesh>(null);
  const lampHeadRef = useRef<THREE.InstancedMesh>(null);
  const lampPoolRef = useRef<THREE.InstancedMesh>(null);
  const treeTrunkRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownRef = useRef<THREE.InstancedMesh>(null);
  const bollardRef = useRef<THREE.InstancedMesh>(null);
  const gullRef = useRef<THREE.InstancedMesh>(null);
  const fountainRef = useRef<THREE.InstancedMesh>(null);

  const fountainDrops = useRef<FountainDrop[]>(createInitialFountain());
  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const ambientLightRef = useRef<THREE.AmbientLight>(null);
  const rimLightRef = useRef<THREE.DirectionalLight>(null);
  const facadeMatsRef = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  // Populate static InstancedMeshes once
  useEffect(() => {
    LAMP_POSITIONS.forEach(([x, z], i) => {
      dummy.position.set(x, 3.2, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampPoleRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x + (x < 0 ? 0.55 : -0.55), 6.35, z);
      dummy.updateMatrix();
      lampHeadRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x + (x < 0 ? 0.65 : -0.65), 0.04, z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampPoolRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (lampPoleRef.current) lampPoleRef.current.instanceMatrix.needsUpdate = true;
    if (lampHeadRef.current) lampHeadRef.current.instanceMatrix.needsUpdate = true;
    if (lampPoolRef.current) lampPoolRef.current.instanceMatrix.needsUpdate = true;

    TREE_POSITIONS.forEach(([x, y, z], i) => {
      dummy.position.set(x, y + 2.6, z);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      treeTrunkRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 5.7, z);
      dummy.scale.set(0.95 + (i % 3) * 0.14, 1.15, 0.95 + (i % 3) * 0.14);
      dummy.updateMatrix();
      treeCrownRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (treeTrunkRef.current) treeTrunkRef.current.instanceMatrix.needsUpdate = true;
    if (treeCrownRef.current) treeCrownRef.current.instanceMatrix.needsUpdate = true;

    BOLLARD_POSITIONS.forEach(([x, z], i) => {
      dummy.position.set(x, 0.5, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bollardRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (bollardRef.current) bollardRef.current.instanceMatrix.needsUpdate = true;

    return () => {
      textures.dispose();
      skyMat.dispose();
      oceanMat.dispose();
    };
  }, [dummy, textures, skyMat, oceanMat]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;

    skyMat.uniforms.uTime!.value = t;
    oceanMat.uniforms.uTime!.value = t;

    // Live "The Sun Vanishes" blackout lighting & starfield response
    const sunState = useWorldStore.getState().sunState;
    const isBlackout = sunState === 'blackout';
    skyMat.uniforms.uStarFade!.value = isBlackout ? 1.0 : 0.35;
    if (sunLightRef.current) {
      sunLightRef.current.intensity = isBlackout ? 0.04 : 2.5;
    }
    if (hemiLightRef.current) {
      hemiLightRef.current.intensity = isBlackout ? 0.35 : 1.35;
    }
    if (ambientLightRef.current) {
      ambientLightRef.current.intensity = isBlackout ? 0.12 : 0.3;
    }
    if (rimLightRef.current) {
      rimLightRef.current.intensity = isBlackout ? 0.14 : 0.45;
    }
    state.scene.environmentIntensity = isBlackout ? 0.18 : 1.0;
    facadeMatsRef.current.forEach((mat) => {
      if (mat) mat.emissiveIntensity = isBlackout ? 1.65 : 0.85;
    });

    // Flocking gulls over the bay
    if (gullRef.current) {
      for (let i = 0; i < 12; i++) {
        const ang = t * (0.28 + (i % 3) * 0.05) + i * 0.55;
        const rad = 18 + (i % 4) * 7;
        const gx = -48 + Math.cos(ang) * rad;
        const gz = Math.sin(ang) * rad * 1.4;
        const gy = 14 + Math.sin(t * 1.4 + i) * 2.2 + (i % 3) * 2.5;
        dummy.position.set(gx, gy, gz);
        dummy.rotation.set(0, -ang, Math.sin(t * 6.5 + i) * 0.25);
        dummy.scale.set(1, 0.25, 0.55);
        dummy.updateMatrix();
        gullRef.current.setMatrixAt(i, dummy.matrix);
      }
      gullRef.current.instanceMatrix.needsUpdate = true;
    }

    // Animated Plaza Fountain droplets obeying live gravityMultiplier!
    if (fountainRef.current) {
      const rule = useWorldStore.getState().rule;
      const gMult = getActiveGravityMultiplier(rule);
      const effG = 9.81 * gMult;
      const drops = fountainDrops.current;
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i]!;
        d.life += dt;
        d.vy -= effG * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.life > 1.35 || d.y < 0.45 || d.y > 16) {
          const ang = ((i * 2.399 + t) % (Math.PI * 2));
          d.x = 4 + Math.cos(ang) * 0.35;
          d.y = 1.4;
          d.z = Math.sin(ang) * 0.35;
          d.vx = Math.cos(ang) * (1.2 + (i % 3) * 0.35);
          d.vy = 4.4 + (i % 4) * 0.5;
          d.vz = Math.sin(ang) * (1.2 + (i % 3) * 0.35);
          d.life = 0;
        }
        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        fountainRef.current.setMatrixAt(i, dummy.matrix);
      }
      fountainRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Zero-download Procedural IBL (bakes once on mount) */}
      <Environment resolution={64} frames={1}>
        <Lightformer
          form="rect"
          color="#64748b"
          intensity={1.4}
          position={[0, 12, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[28, 28, 1]}
        />
        <Lightformer
          form="circle"
          color="#f59e0b"
          intensity={1.8}
          position={[-18, 6, -16]}
          rotation={[0, Math.PI / 4, 0]}
          scale={[16, 16, 1]}
        />
        <Lightformer
          form="rect"
          color="#475569"
          intensity={0.8}
          position={[18, 4, 16]}
          rotation={[0, (-3 * Math.PI) / 4, 0]}
          scale={[20, 12, 1]}
        />
      </Environment>

      {/* Atmosphere & Dusk Lighting */}
      <fogExp2 attach="fog" args={['#202836', 0.0052]} />
      <ambientLight ref={ambientLightRef} args={['#8ba3be', 0.3]} />
      <hemisphereLight ref={hemiLightRef} args={['#8ba5cc', '#3b3540', 1.35]} />
      <directionalLight
        ref={rimLightRef}
        castShadow={false}
        position={[62, 26, 58]}
        intensity={0.45}
        color="#93b4e0"
      />
      <directionalLight
        ref={sunLightRef}
        castShadow
        position={[-68, 36, -62]}
        intensity={2.5}
        color="#f6ad6d"
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-68}
        shadow-camera-right={68}
        shadow-camera-top={68}
        shadow-camera-bottom={-68}
        shadow-camera-near={10}
        shadow-camera-far={220}
        shadow-bias={-0.0006}
      />

      {/* Custom GLSL Sky Dome */}
      <mesh material={skyMat} scale={[260, 260, 260]}>
        <sphereGeometry args={[1, 28, 18]} />
      </mesh>

      {/* Animated Coastal Ocean */}
      <mesh
        material={oceanMat}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[-95, -0.95, 0]}
      >
        <planeGeometry args={[220, 260, 48, 48]} />
      </mesh>

      {/* Headland Ground Base (Concrete/Travertine urban terrace) */}
      <mesh
        receiveShadow
        rotation={[-Math.PI / 2, 0, 0]}
        position={[24, -0.02, 0]}
      >
        <planeGeometry args={[110, 180]} />
        <meshStandardMaterial
          map={textures.concrete.map}
          roughnessMap={textures.concrete.roughnessMap}
          bumpMap={textures.concrete.bumpMap}
          bumpScale={0.08}
          roughness={0.88}
          metalness={0.06}
        />
      </mesh>

      {/* West Seawall Edge */}
      <mesh receiveShadow castShadow position={[-30, -0.35, 0]}>
        <boxGeometry args={[2.2, 2.2, 168]} />
        <meshStandardMaterial
          map={textures.concrete.map}
          roughness={0.9}
          color="#3a414c"
        />
      </mesh>

      {/* Harbor Boulevard Asphalt Straightaway */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={[14.5, 152]} />
        <meshStandardMaterial
          map={textures.asphalt.map}
          roughnessMap={textures.asphalt.roughnessMap}
          bumpMap={textures.asphalt.bumpMap}
          bumpScale={0.04}
          roughness={0.78}
          metalness={0.14}
        />
      </mesh>

      {/* Central Clocktower Plaza (Travertine hub + recessed cyan/amber conduits) */}
      <mesh receiveShadow position={[4, 0.14, 0]}>
        <cylinderGeometry args={[13.5, 14.2, 0.28, 36]} />
        <meshStandardMaterial
          map={textures.travertine.map}
          roughnessMap={textures.travertine.roughnessMap}
          bumpMap={textures.travertine.bumpMap}
          bumpScale={0.06}
          roughness={0.8}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[4, 0.295, 0]}>
        <ringGeometry args={[8.4, 8.65, 48]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.65} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[4, 0.295, 0]}>
        <ringGeometry args={[4.2, 4.42, 48]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={0.7} />
      </mesh>

      {/* Central Plaza Water Fountain Basin */}
      <mesh receiveShadow castShadow position={[4, 0.65, 0]}>
        <cylinderGeometry args={[3.1, 3.3, 0.72, 24]} />
        <meshStandardMaterial color="#373e49" roughness={0.65} />
      </mesh>
      <mesh position={[4, 0.88, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.75, 24]} />
        <meshStandardMaterial color="#0b3446" roughness={0.12} metalness={0.4} />
      </mesh>
      <instancedMesh ref={fountainRef} args={[undefined, undefined, 42]}>
        <sphereGeometry args={[0.11, 6, 6]} />
        <meshBasicMaterial color="#67e8f9" />
      </instancedMesh>

      {/* West Seawall Pier & Trajectory Cannon Rail */}
      <mesh receiveShadow castShadow position={[-46, 0.35, -2]}>
        <boxGeometry args={[34, 0.65, 11.5]} />
        <meshStandardMaterial
          map={textures.concrete.map}
          roughness={0.86}
          color="#3b3630"
        />
      </mesh>
      {/* Pier Cannon Emitter Base */}
      <group position={[-30, 0.65, -2]}>
        <mesh castShadow position={[0, 0.85, 0]}>
          <boxGeometry args={[2.6, 1.7, 3.6]} />
          <meshStandardMaterial color="#181f29" roughness={0.5} metalness={0.45} />
        </mesh>
        <mesh position={[0.9, 1.55, -0.8]} rotation={[0, 0, -Math.PI / 4]}>
          <cylinderGeometry args={[0.26, 0.32, 2.2, 12]} />
          <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={0.45} />
        </mesh>
        <mesh position={[0.9, 1.55, 0.8]} rotation={[0, 0, -Math.PI / 4]}>
          <cylinderGeometry args={[0.26, 0.32, 2.2, 12]} />
          <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.45} />
        </mesh>
      </group>
      {/* Harbor Rail Sign */}
      <mesh position={[-36, 3.2, 4.1]} rotation={[0, Math.PI * 0.15, 0]}>
        <planeGeometry args={[6.4, 1.6]} />
        <meshBasicMaterial map={textures.signs.rail} />
      </mesh>

      {/* East Hilltop Observatory Ramp & Sleek Concrete Dome */}
      <mesh receiveShadow position={[48, 2.9, -6]} rotation={[0, 0, 0.24]}>
        <boxGeometry args={[30, 0.9, 24]} />
        <meshStandardMaterial map={textures.concrete.map} roughness={0.88} />
      </mesh>
      <group position={[58, 6.2, -6]}>
        <mesh castShadow receiveShadow position={[0, 3.5, 0]}>
          <cylinderGeometry args={[7.2, 7.8, 7, 24]} />
          <meshStandardMaterial color="#2e3540" roughness={0.78} />
        </mesh>
        <mesh castShadow position={[0, 7.0, 0]}>
          <sphereGeometry args={[7.1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#424b59" roughness={0.5} metalness={0.25} />
        </mesh>
        {/* Subtle Observatory rim ring */}
        <mesh position={[0, 7.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[7.12, 7.38, 36]} />
          <meshBasicMaterial color="#22d3ee" side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Low-to-mid-rise Architectural Blocks with Lit Window Atlases */}
      {[
        { pos: [25, 9, -42] as [number, number, number], size: [18, 18, 20] as [number, number, number], fi: 0 },
        { pos: [26, 11, -17] as [number, number, number], size: [20, 22, 18] as [number, number, number], fi: 1 },
        { pos: [28, 8, 21] as [number, number, number], size: [20, 16, 18] as [number, number, number], fi: 2 },
        { pos: [25, 10, 46] as [number, number, number], size: [18, 20, 20] as [number, number, number], fi: 0 },
        { pos: [-20, 5.5, -44] as [number, number, number], size: [12, 11, 20] as [number, number, number], fi: 2 },
        { pos: [-20, 5, 45] as [number, number, number], size: [12, 10, 18] as [number, number, number], fi: 1 },
      ].map((b, idx) => {
        const f = textures.facades[b.fi]!;
        return (
          <mesh key={idx} castShadow receiveShadow position={b.pos}>
            <boxGeometry args={b.size} />
            <meshStandardMaterial
              ref={(el) => {
                facadeMatsRef.current[idx] = el;
              }}
              map={f.map}
              emissive="#ffffff"
              emissiveMap={f.emissiveMap}
              emissiveIntensity={0.85}
              roughnessMap={f.roughnessMap}
              roughness={0.62}
              metalness={0.18}
            />
          </mesh>
        );
      })}

      {/* Diegetic Swiss Signage on Facades */}
      <mesh position={[15.55, 6.2, -17]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[9.6, 2.4]} />
        <meshBasicMaterial map={textures.signs.solaris} />
      </mesh>
      <mesh position={[17.85, 5.2, 21]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[8.4, 2.1]} />
        <meshBasicMaterial map={textures.signs.coffee} />
      </mesh>
      <mesh position={[-13.85, 4.4, 45]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[8.4, 2.1]} />
        <meshBasicMaterial map={textures.signs.transit} />
      </mesh>

      {/* Instanced Streetlamps + Cheap Ground Light-Decal Pools */}
      <instancedMesh ref={lampPoleRef} args={[undefined, undefined, LAMP_POSITIONS.length]} castShadow>
        <cylinderGeometry args={[0.09, 0.13, 6.4, 8]} />
        <meshStandardMaterial color="#1f2530" roughness={0.6} metalness={0.6} />
      </instancedMesh>
      <instancedMesh ref={lampHeadRef} args={[undefined, undefined, LAMP_POSITIONS.length]}>
        <boxGeometry args={[1.1, 0.14, 0.36]} />
        <meshBasicMaterial color="#fde68a" />
      </instancedMesh>
      <instancedMesh ref={lampPoolRef} args={[undefined, undefined, LAMP_POSITIONS.length]}>
        <planeGeometry args={[7.2, 7.2]} />
        <meshBasicMaterial
          map={textures.lampPool}
          transparent
          opacity={0.48}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Instanced Stylized Coastal Trees */}
      <instancedMesh ref={treeTrunkRef} args={[undefined, undefined, TREE_POSITIONS.length]} castShadow>
        <cylinderGeometry args={[0.18, 0.28, 5.2, 6]} />
        <meshStandardMaterial color="#3b3129" roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={treeCrownRef} args={[undefined, undefined, TREE_POSITIONS.length]} castShadow>
        <icosahedronGeometry args={[2.1, 1]} />
        <meshStandardMaterial color="#274238" roughness={0.85} />
      </instancedMesh>

      {/* Instanced Seawall Bollards */}
      <instancedMesh ref={bollardRef} args={[undefined, undefined, BOLLARD_POSITIONS.length]}>
        <cylinderGeometry args={[0.16, 0.18, 1.0, 8]} />
        <meshStandardMaterial color="#475569" roughness={0.75} />
      </instancedMesh>

      {/* Instanced Ambient Gulls */}
      <instancedMesh ref={gullRef} args={[undefined, undefined, 12]}>
        <coneGeometry args={[0.45, 1.2, 4]} />
        <meshBasicMaterial color="#e2e8f0" />
      </instancedMesh>
    </group>
  );
}
