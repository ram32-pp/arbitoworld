import * as THREE from 'three';

/**
 * Custom GLSL Dusk Sky Dome Shader.
 * Horizon: slate -> warm burnt terracotta -> golden sunset azimuth,
 * fading cleanly to deep obsidian zenith with procedural twinkling stars.
 * uBlackout (0..1) hides the sun disc, halo, and warm horizon for "The Sun Vanishes".
 */
export function createSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.62, 0.19, -0.76).normalize() },
      uStarFade: { value: 0.35 },
      uBlackout: { value: 0.0 },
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
      uniform float uBlackout;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        float b = smoothstep(0.0, 1.0, uBlackout);
        float dayFactor = 1.0 - b;

        vec3 horizonSlate = vec3(0.118, 0.161, 0.231);   // #1e293b
        vec3 terracotta   = vec3(0.486, 0.247, 0.173);   // #7c3f2c
        vec3 golden       = vec3(0.898, 0.576, 0.322);   // #e59352
        vec3 zenith       = vec3(0.024, 0.035, 0.067);   // #060911

        vec3 nightHorizon = vec3(0.035, 0.067, 0.133);   // #091122
        vec3 nightZenith  = vec3(0.020, 0.031, 0.067);   // #050811

        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float horizBand = exp(-h * 5.2);
        float midBand = exp(-h * 2.1);

        vec3 duskCol = mix(zenith, horizonSlate, midBand);
        duskCol = mix(duskCol, terracotta, horizBand * (0.45 + 0.55 * pow(sunDot, 1.4)) * dayFactor);
        duskCol = mix(duskCol, golden, horizBand * pow(sunDot, 3.2) * 0.92 * dayFactor);

        vec3 nightCol = mix(nightZenith, nightHorizon, midBand);
        vec3 col = mix(duskCol, nightCol, b);

        // Crisp sun disc + subtle atmospheric halo (hidden completely during blackout)
        float sunDisc = smoothstep(0.9986, 0.9993, sunDot);
        float sunHalo = pow(sunDot, 42.0) * 0.55 + pow(sunDot, 10.0) * 0.18;
        col += vec3(1.0, 0.78, 0.48) * sunHalo * dayFactor;
        col += vec3(1.0, 0.92, 0.76) * sunDisc * 1.6 * dayFactor;

        // Crisp procedural twinkling stars (revealed dynamically during blackout)
        if (dir.y > 0.04) {
          vec2 starUv = floor(dir.xz / max(0.12, dir.y) * 90.0);
          float n = hash21(starUv);
          if (n > 0.9935) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.8 + n * 120.0);
            float vis = smoothstep(0.04, 0.38, dir.y) * (1.0 - sunDot * 0.8 * dayFactor);
            float starGain = mix(uStarFade, 1.35, b);
            col += vec3(0.84, 0.91, 1.0) * vis * twinkle * starGain * 0.95;
          }
        }

        // Below horizon ocean bounce
        if (dir.y < 0.0) {
          vec3 bounce = mix(horizonSlate * 0.55, nightHorizon * 0.45, b);
          col = mix(bounce, vec3(0.016, 0.028, 0.048), clamp(-dir.y * 4.0, 0.0, 1.0));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Animated Coastal Ocean Shader with layered sine swells,
 * Fresnel golden-hour sky reflection, and subtle seawall foam edge.
 * uBlackout (0..1) attenuates warm solar shimmer for "The Sun Vanishes".
 */
export function createOceanMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.62, 0.19, -0.76).normalize() },
      uFogColor: { value: new THREE.Color('#202836') },
      uFogDensity: { value: 0.0052 },
      uBlackout: { value: 0.0 },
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
      uniform float uBlackout;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        float b = smoothstep(0.0, 1.0, uBlackout);
        float dayFactor = 1.0 - b;

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
        vec3 deepWater = mix(vec3(0.025, 0.085, 0.125), vec3(0.012, 0.032, 0.056), b);
        vec3 duskReflect = mix(vec3(0.28, 0.34, 0.44), vec3(0.06, 0.10, 0.18), b);
        vec3 col = mix(deepWater, duskReflect, fresnel * 0.85);

        // Specular golden sunset shimmer path (vanishes cleanly on blackout)
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 96.0);
        float specBroad = pow(max(dot(N, H), 0.0), 14.0);
        col += vec3(0.95, 0.62, 0.34) * (spec * 1.45 + specBroad * 0.16) * dayFactor;

        // Subtle cool starlight glint during blackout
        float starGlint = pow(max(dot(N, normalize(vec3(0.1, 0.9, 0.2) + V)), 0.0), 48.0);
        col += vec3(0.45, 0.62, 0.88) * starGlint * 0.22 * b;

        // Seawall shore foam edge along x = -30 (west seawall)
        float distWall = abs(vWorldPos.x + 30.0);
        if (vWorldPos.x < -29.2 && vWorldPos.z > -92.0 && vWorldPos.z < 92.0) {
          float wave = 0.5 + 0.5 * sin(vWorldPos.z * 0.42 + uTime * 1.9);
          float foam = smoothstep(2.4, 0.15, distWall + wave * 0.65);
          vec3 foamCol = mix(vec3(0.68, 0.78, 0.86), vec3(0.22, 0.30, 0.42), b);
          col = mix(col, foamCol, foam * 0.45);
        }

        // Exponential fog match (shifts darker at night)
        vec3 activeFog = mix(uFogColor, vec3(0.035, 0.055, 0.098), b);
        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, activeFog, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
