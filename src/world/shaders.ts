import * as THREE from 'three';

/**
 * Custom GLSL Dusk Sky Dome Shader.
 * Horizon: slate -> warm burnt terracotta -> golden sunset azimuth,
 * fading cleanly to deep obsidian zenith with procedural twinkling stars.
 */
export function createSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.62, 0.19, -0.76).normalize() },
      uStarFade: { value: 0.35 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uStarFade;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        vec3 horizonSlate = vec3(0.118, 0.161, 0.231);   // #1e293b
        vec3 terracotta   = vec3(0.486, 0.247, 0.173);   // #7c3f2c
        vec3 golden       = vec3(0.898, 0.576, 0.322);   // #e59352
        vec3 zenith       = vec3(0.024, 0.035, 0.067);   // #060911

        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float horizBand = exp(-h * 5.2);
        float midBand = exp(-h * 2.1);

        vec3 col = mix(zenith, horizonSlate, midBand);
        col = mix(col, terracotta, horizBand * (0.45 + 0.55 * pow(sunDot, 1.4)));
        col = mix(col, golden, horizBand * pow(sunDot, 3.2) * 0.92);

        // Crisp sun disc + subtle atmospheric halo (no heavy post bloom needed)
        float sunDisc = smoothstep(0.9986, 0.9993, sunDot);
        float sunHalo = pow(sunDot, 42.0) * 0.55 + pow(sunDot, 10.0) * 0.18;
        col += vec3(1.0, 0.78, 0.48) * sunHalo;
        col += vec3(1.0, 0.92, 0.76) * sunDisc * 1.6;

        // Subtle procedural twinkling stars in upper dome
        if (dir.y > 0.08) {
          vec2 starUv = floor(dir.xz / max(0.12, dir.y) * 90.0);
          float n = hash21(starUv);
          if (n > 0.9945) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.8 + n * 120.0);
            float vis = smoothstep(0.08, 0.45, dir.y) * (1.0 - sunDot * 0.8);
            col += vec3(0.82, 0.90, 1.0) * vis * twinkle * uStarFade * 0.9;
          }
        }

        // Below horizon ocean bounce
        if (dir.y < 0.0) {
          col = mix(horizonSlate * 0.55, vec3(0.02, 0.04, 0.06), clamp(-dir.y * 4.0, 0.0, 1.0));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Animated Coastal Ocean Shader with layered sine swells,
 * Fresnel golden-hour sky reflection, and subtle seawall foam edge.
 */
export function createOceanMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.62, 0.19, -0.76).normalize() },
      uFogColor: { value: new THREE.Color('#202836') },
      uFogDensity: { value: 0.0052 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.11 + uTime * 1.15) * 0.18;
        float w2 = cos(wp.z * 0.14 - uTime * 0.88) * 0.14;
        float w3 = sin((wp.x + wp.z) * 0.07 + uTime * 0.65) * 0.12;
        wp.y += w1 + w2 + w3;

        float dx = cos(wp.x * 0.11 + uTime * 1.15) * 0.11 * 0.18 + cos((wp.x + wp.z) * 0.07 + uTime * 0.65) * 0.07 * 0.12;
        float dz = -sin(wp.z * 0.14 - uTime * 0.88) * 0.14 * 0.14 + cos((wp.x + wp.z) * 0.07 + uTime * 0.65) * 0.07 * 0.12;
        vNormalW = normalize(vec3(-dx * 1.8, 1.0, -dz * 1.8));
        vWorldPos = wp.xyz;

        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
        vec3 deepWater = vec3(0.025, 0.085, 0.125);
        vec3 duskReflect = vec3(0.28, 0.34, 0.44);
        vec3 col = mix(deepWater, duskReflect, fresnel * 0.85);

        // Specular golden sunset shimmer path
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 96.0);
        float specBroad = pow(max(dot(N, H), 0.0), 14.0);
        col += vec3(0.95, 0.62, 0.34) * (spec * 1.45 + specBroad * 0.16);

        // Seawall shore foam edge along x = -30 (west seawall)
        float distWall = abs(vWorldPos.x + 30.0);
        if (vWorldPos.x < -29.2 && vWorldPos.z > -92.0 && vWorldPos.z < 92.0) {
          float wave = 0.5 + 0.5 * sin(vWorldPos.z * 0.42 + uTime * 1.9);
          float foam = smoothstep(2.4, 0.15, distWall + wave * 0.65);
          col = mix(col, vec3(0.68, 0.78, 0.86), foam * 0.45);
        }

        // Exponential fog match
        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
