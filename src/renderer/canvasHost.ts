import { DualUniverseEngine } from '@/engine/simulation';
import type { ScenarioTelemetry } from '@/scenarios/types';
import {
  getWrongRuleColor,
  type ViewMode,
  type VisualOptions,
} from '@/schema/ruleSchema';
import { renderPane } from './renderScenarios';

export interface CanvasHostOptions {
  canvas: HTMLCanvasElement;
  engine: DualUniverseEngine;
  getViewMode: () => ViewMode;
  getVisuals: () => VisualOptions;
  getBlindSwap: () => boolean;
  getBlindRevealed: () => boolean;
  onTelemetry: (telemetry: ScenarioTelemetry) => void;
}

const REALITY_CYAN = '#22D3EE';
const NEUTRAL_SLATE = '#CBD5E1';

/**
 * Manages high-DPI ResizeObserver scaling and the decoupled requestAnimationFrame loop.
 * Throttles React telemetry notifications to ~15Hz.
 */
export class CanvasHost {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private engine: DualUniverseEngine;
  private opts: CanvasHostOptions;
  private ro: ResizeObserver | null = null;
  private rafId: number | null = null;
  private lastTime = 0;
  private lastTelemetryTime = 0;
  private width = 800;
  private height = 500;

  constructor(opts: CanvasHostOptions) {
    this.opts = opts;
    this.canvas = opts.canvas;
    const context = this.canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.engine = opts.engine;
  }

  public start(): void {
    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.resize());
      if (this.canvas.parentElement) {
        this.ro.observe(this.canvas.parentElement);
      }
    }
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.ro) {
      this.ro.disconnect();
      this.ro = null;
    }
  }

  private resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(300, rect.width);
    this.height = Math.max(260, rect.height);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private loop = (now: number): void => {
    const dt = Math.max(0, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.engine.advance(dt);
    this.draw();

    // Throttle React telemetry to ~15Hz
    if (now - this.lastTelemetryTime >= 66) {
      this.lastTelemetryTime = now;
      this.opts.onTelemetry(this.engine.getTelemetry());
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private draw(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const snap = this.engine.getCurrentSnapshot();
    const rule = this.engine.getRule();
    const visuals = this.opts.getVisuals();
    const mode = this.opts.getViewMode();
    const blindSwap = this.opts.getBlindSwap();
    const blindRevealed = this.opts.getBlindRevealed();

    // Clear with Void obsidian background
    ctx.fillStyle = '#08090C';
    ctx.fillRect(0, 0, w, h);

    const isBlindHidden = mode === 'blind' && !blindRevealed;
    const wrongColor = isBlindHidden ? NEUTRAL_SLATE : getWrongRuleColor(snap.divergencePct);
    const realityColor = isBlindHidden ? NEUTRAL_SLATE : REALITY_CYAN;

    if (mode === 'overlay') {
      renderPane({
        ctx,
        x: 0,
        y: 0,
        w,
        h,
        rule,
        snap,
        visuals,
        mode: 'overlay',
        realityColor,
        wrongColor,
      });
      return;
    }

    // Split / Blind Mode: Responsive horizontal on desktop, stacked vertical on mobile
    const isStacked = w < 700;
    const leftMode: 'reality' | 'wrong' =
      mode === 'blind' && blindSwap ? 'wrong' : 'reality';
    const rightMode: 'reality' | 'wrong' =
      mode === 'blind' && blindSwap ? 'reality' : 'wrong';

    if (isStacked) {
      const hh = h / 2;
      renderPane({ ctx, x: 0, y: 0, w, h: hh, rule, snap, visuals, mode: leftMode, realityColor, wrongColor });
      renderPane({ ctx, x: 0, y: hh, w, h: hh, rule, snap, visuals, mode: rightMode, realityColor, wrongColor });

      // Crisp 1px horizontal divider
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, Math.floor(hh) + 0.5);
      ctx.lineTo(w, Math.floor(hh) + 0.5);
      ctx.stroke();
    } else {
      const hw = w / 2;
      renderPane({ ctx, x: 0, y: 0, w: hw, h, rule, snap, visuals, mode: leftMode, realityColor, wrongColor });
      renderPane({ ctx, x: hw, y: 0, w: hw, h, rule, snap, visuals, mode: rightMode, realityColor, wrongColor });

      // Crisp 1px vertical center rule
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.floor(hw) + 0.5, 0);
      ctx.lineTo(Math.floor(hw) + 0.5, h);
      ctx.stroke();
    }
  }
}
