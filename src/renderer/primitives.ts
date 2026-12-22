/**
 * Precision scientific canvas drawing primitives.
 * Flat architectural hairlines, crisp vectors, tapered trails, and subtle shockwaves.
 */

export const MONO_FONT =
  '11px "Geist Mono", "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
export const MONO_FONT_SMALL =
  '9.5px "Geist Mono", "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

export function drawGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  step = 48
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
  ctx.lineWidth = 1;

  ctx.beginPath();
  for (let x = Math.round(step / 2); x < w; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = Math.round(step / 2); y < h; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();

  // Micro intersection dots for architectural instrument feel
  ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
  for (let x = Math.round(step / 2); x < w; x += step * 2) {
    for (let y = Math.round(step / 2); y < h; y += step * 2) {
      ctx.fillRect(x - 0.5, y - 0.5, 1.5, 1.5);
    }
  }
  ctx.restore();
}

export function drawVector(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  dx: number,
  dy: number,
  color: string,
  label?: string,
  maxLen = 72
): void {
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const clampedLen = Math.min(len, maxLen);
  const scale = clampedLen / len;
  const x2 = x1 + dx * scale;
  const y2 = y1 + dy * scale;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = 6.5;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.5;

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - 0.45), y2 - head * Math.sin(angle - 0.45));
  ctx.lineTo(x2 - head * Math.cos(angle + 0.45), y2 - head * Math.sin(angle + 0.45));
  ctx.closePath();
  ctx.fill();

  if (label) {
    ctx.font = MONO_FONT_SMALL;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.fillText(label, x2 + 6 * Math.cos(angle), y2 + 6 * Math.sin(angle) + 3);
  }
  ctx.restore();
}

export function drawRibbonTrail(
  ctx: CanvasRenderingContext2D,
  points: { x: number; y: number }[],
  color: string,
  lineWidth = 2,
  dashed = false
): void {
  if (points.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (dashed) {
    ctx.setLineDash([4, 4]);
  }

  // Draw in subtle alpha segments so trail fades cleanly toward the tail
  const segments = Math.min(18, points.length - 1);
  const chunk = Math.max(1, Math.floor((points.length - 1) / segments));

  for (let i = 0; i < points.length - 1; i += chunk) {
    const endIdx = Math.min(points.length - 1, i + chunk);
    const alpha = 0.08 + 0.82 * ((i + chunk) / points.length);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth * (0.55 + 0.55 * (i / points.length));
    ctx.beginPath();
    const start = points[i];
    if (!start) continue;
    ctx.moveTo(start.x, start.y);
    for (let j = i + 1; j <= endIdx; j++) {
      const pt = points[j];
      if (pt) ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawShockwave(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  age: number,
  color: string,
  maxRadius = 46
): void {
  if (age < 0 || age > 1.1) return;
  const p = age / 1.1;
  const ease = 1 - Math.pow(1 - p, 3);
  const r = 6 + ease * maxRadius;
  const alpha = (1 - p) * 0.75;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = Math.max(0.75, 2.2 * (1 - p));
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();

  if (p < 0.55) {
    ctx.globalAlpha = (0.55 - p) * 0.8;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.52, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawStrobeDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha = 0.25
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawMonoTag(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  align: CanvasTextAlign = 'left'
): void {
  ctx.save();
  ctx.font = MONO_FONT_SMALL;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function drawDashedErrorBridge(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  label?: string
): void {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  if (dist < 10) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (label) {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    ctx.font = MONO_FONT_SMALL;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(8, 9, 12, 0.85)';
    ctx.fillRect(mx - tw / 2 - 4, my - 9, tw + 8, 14);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(label, mx, my + 1);
  }
  ctx.restore();
}
