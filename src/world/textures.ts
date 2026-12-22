import * as THREE from 'three';

/**
 * Procedural offscreen-canvas PBR texture suite.
 * Zero external assets, instant boot, full GPU disposal helper.
 */

export interface PBRSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export interface FacadeSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface WorldTextureBundle {
  asphalt: PBRSet;
  travertine: PBRSet;
  concrete: PBRSet;
  facades: FacadeSet[];
  signs: Record<string, THREE.CanvasTexture>;
  lampPool: THREE.CanvasTexture;
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function configureTex(canvas: HTMLCanvasElement, repeatX: number, repeatY: number, isColor = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildAsphalt(): PBRSet {
  const size = 512;
  const rng = mulberry32(1337);
  const cMap = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cRough.width = cBump.width = size;
  cMap.height = cRough.height = cBump.height = size;
  const ctx = cMap.getContext('2d')!;
  const rtx = cRough.getContext('2d')!;
  const btx = cBump.getContext('2d')!;

  ctx.fillStyle = '#343c4b';
  ctx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#c8c8c8';
  rtx.fillRect(0, 0, size, size);
  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, size, size);

  // Darker tire-wear tracks (slightly smoother roughness so dusk sunlight glints!)
  for (const tx of [120, 200, 312, 392]) {
    ctx.fillStyle = 'rgba(20,24,32,0.28)';
    ctx.fillRect(tx - 24, 0, 48, size);
    rtx.fillStyle = 'rgba(110,110,110,0.48)';
    rtx.fillRect(tx - 22, 0, 44, size);
  }

  // Fine aggregate mineral grain
  for (let i = 0; i < 6500; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const lum = 46 + Math.floor(rng() * 34);
    ctx.fillStyle = `rgb(${lum},${lum + 6},${lum + 16})`;
    ctx.fillRect(x, y, 2, 2);

    const b = 95 + Math.floor(rng() * 75);
    btx.fillStyle = `rgb(${b},${b},${b})`;
    btx.fillRect(x, y, 2, 2);
  }

  // Damp oil-stain roughness patches
  for (let i = 0; i < 14; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 18 + rng() * 44;
    const g = rtx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, 'rgba(65,65,65,0.75)');
    g.addColorStop(1, 'rgba(180,180,180,0)');
    rtx.fillStyle = g;
    rtx.beginPath();
    rtx.arc(x, y, rad, 0, Math.PI * 2);
    rtx.fill();
  }

  // Faded dashed centerline
  ctx.fillStyle = 'rgba(226, 204, 146, 0.55)';
  for (let y = 16; y < size; y += 96) {
    ctx.fillRect(size / 2 - 4, y, 8, 52);
  }

  // Crisp subtle edge lines
  ctx.fillStyle = 'rgba(220, 228, 236, 0.28)';
  ctx.fillRect(14, 0, 5, size);
  ctx.fillRect(size - 19, 0, 5, size);

  return {
    map: configureTex(cMap, 1, 10, true),
    roughnessMap: configureTex(cRough, 1, 10, false),
    bumpMap: configureTex(cBump, 1, 10, false),
  };
}

function buildTravertine(): PBRSet {
  const size = 256;
  const rng = mulberry32(4201);
  const cMap = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cRough.width = cBump.width = size;
  cMap.height = cRough.height = cBump.height = size;
  const ctx = cMap.getContext('2d')!;
  const rtx = cRough.getContext('2d')!;
  const btx = cBump.getContext('2d')!;

  ctx.fillStyle = '#4a4f5c';
  ctx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#b8b8b8';
  rtx.fillRect(0, 0, size, size);
  btx.fillStyle = '#909090';
  btx.fillRect(0, 0, size, size);

  const tiles = 4;
  const step = size / tiles;
  for (let r = 0; r < tiles; r++) {
    for (let c = 0; c < tiles; c++) {
      const tone = Math.floor(84 + (rng() - 0.5) * 18);
      ctx.fillStyle = `rgb(${tone}, ${tone + 5}, ${tone + 14})`;
      ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);

      const rr = Math.floor(145 + rng() * 55);
      rtx.fillStyle = `rgb(${rr},${rr},${rr})`;
      rtx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);

      btx.strokeStyle = '#303030';
      btx.lineWidth = 3;
      btx.strokeRect(c * step + 0.5, r * step + 0.5, step - 1, step - 1);
    }
  }

  for (let i = 0; i < 1400; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,244,230,0.06)' : 'rgba(10,12,18,0.12)';
    ctx.fillRect(x, y, 2, 1);
  }

  return {
    map: configureTex(cMap, 8, 8, true),
    roughnessMap: configureTex(cRough, 8, 8, false),
    bumpMap: configureTex(cBump, 8, 8, false),
  };
}

function buildConcrete(): PBRSet {
  const size = 256;
  const rng = mulberry32(9001);
  const cMap = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cRough.width = cBump.width = size;
  cMap.height = cRough.height = cBump.height = size;
  const ctx = cMap.getContext('2d')!;
  const rtx = cRough.getContext('2d')!;
  const btx = cBump.getContext('2d')!;

  ctx.fillStyle = '#475060';
  ctx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#d4d4d4';
  rtx.fillRect(0, 0, size, size);
  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, size, size);

  // Horizontal formwork seams
  for (let y = 0; y < size; y += 64) {
    ctx.fillStyle = 'rgba(20,24,34,0.28)';
    ctx.fillRect(0, y, size, 2);
    btx.fillStyle = '#404040';
    btx.fillRect(0, y, size, 2);
  }

  for (let i = 0; i < 1800; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const shade = 64 + Math.floor(rng() * 28);
    ctx.fillStyle = `rgba(${shade},${shade + 7},${shade + 18},0.4)`;
    ctx.fillRect(x, y, 2, 2);
  }

  return {
    map: configureTex(cMap, 4, 2, true),
    roughnessMap: configureTex(cRough, 4, 2, false),
    bumpMap: configureTex(cBump, 4, 2, false),
  };
}

function buildFacade(seed: number, baseHex: string, cols: number, rows: number): FacadeSet {
  const w = 256;
  const h = 256;
  const rng = mulberry32(seed);
  const cMap = document.createElement('canvas');
  const cEmissive = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  cMap.width = cEmissive.width = cRough.width = w;
  cMap.height = cEmissive.height = cRough.height = h;
  const ctx = cMap.getContext('2d')!;
  const etx = cEmissive.getContext('2d')!;
  const rtx = cRough.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);
  etx.fillStyle = '#000000';
  etx.fillRect(0, 0, w, h);
  rtx.fillStyle = '#c8c8c8';
  rtx.fillRect(0, 0, w, h);

  const cw = w / cols;
  const rh = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = c * cw + cw * 0.16;
      const py = r * rh + rh * 0.2;
      const pw = cw * 0.68;
      const ph = rh * 0.62;

      const litRoll = rng();
      if (litRoll > 0.56) {
        const isWarm = rng() > 0.32;
        const color = isWarm ? '#f5b971' : '#7dd3fc';
        ctx.fillStyle = isWarm ? '#3a2c22' : '#1b2f3c';
        ctx.fillRect(px, py, pw, ph);
        etx.fillStyle = color;
        etx.globalAlpha = 0.55 + rng() * 0.4;
        etx.fillRect(px, py, pw, ph);
        etx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#141922';
        ctx.fillRect(px, py, pw, ph);
      }
      // Smooth glass pane roughness
      rtx.fillStyle = '#383838';
      rtx.fillRect(px, py, pw, ph);
    }
  }

  return {
    map: configureTex(cMap, 1, 1, true),
    emissiveMap: configureTex(cEmissive, 1, 1, true),
    roughnessMap: configureTex(cRough, 1, 1, false),
  };
}

function buildSign(title: string, subtitle: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0e1117';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 120);

  ctx.fillStyle = accent;
  ctx.fillRect(24, 30, 6, 68);

  ctx.fillStyle = '#f1f5f9';
  ctx.font = '600 42px system-ui, -apple-system, sans-serif';
  ctx.fillText(title, 48, 68);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 20px monospace';
  ctx.fillText(subtitle, 48, 98);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildLampPool(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, 2, half, half, half);
  g.addColorStop(0, 'rgba(253, 224, 138, 0.72)');
  g.addColorStop(0.35, 'rgba(245, 158, 11, 0.34)');
  g.addColorStop(0.7, 'rgba(245, 158, 11, 0.09)');
  g.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createWorldTextures(): WorldTextureBundle {
  const asphalt = buildAsphalt();
  const travertine = buildTravertine();
  const concrete = buildConcrete();
  const facades = [
    buildFacade(101, '#2d3544', 4, 6),
    buildFacade(202, '#3d4759', 5, 5),
    buildFacade(303, '#333d4e', 6, 4),
  ];
  const signs: Record<string, THREE.CanvasTexture> = {
    transit: buildSign('MERIDIAN TRANSIT', 'BOULEVARD LINE · 01', '#22d3ee'),
    solaris: buildSign('SOLARIS LAB', 'PHYSICS RESEARCH WING', '#f59e0b'),
    coffee: buildSign('VEKTOR COFFEE', 'HARBOR PROMENADE', '#f59e0b'),
    rail: buildSign('HARBOR RAIL', 'TRAJECTORY PIER · WEST', '#22d3ee'),
  };
  const lampPool = buildLampPool();

  const dispose = () => {
    for (const p of [asphalt, travertine, concrete]) {
      p.map.dispose();
      p.roughnessMap.dispose();
      p.bumpMap.dispose();
    }
    for (const f of facades) {
      f.map.dispose();
      f.emissiveMap.dispose();
      f.roughnessMap.dispose();
    }
    Object.values(signs).forEach((t) => t.dispose());
    lampPool.dispose();
  };

  return { asphalt, travertine, concrete, facades, signs, lampPool, dispose };
}
