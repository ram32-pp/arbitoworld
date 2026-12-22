import {
  FIXED_DT,
  MAX_FRAME_DELTA,
  SNAPSHOT_INTERVAL,
} from '@/engine/integrators';
import { SCENARIOS } from '@/scenarios';
import type {
  FrameSnapshot,
  ScenarioDefinition,
  ScenarioTelemetry,
  SimEvent,
  UniverseState,
} from '@/scenarios/types';
import { clamp, type UniverseRule } from '@/schema/ruleSchema';

/**
 * Headless decoupled Dual-Universe Physics Engine.
 * - Fixed timestep (1/120s) with accumulator clamped to 0.05s.
 * - Stores immutable frame snapshots at 60Hz for instant timeline scrubbing.
 * - Zero React dependencies or setState inside the loop.
 */
export class DualUniverseEngine {
  private scenario: ScenarioDefinition;
  private rule: UniverseRule;
  private t = 0;
  private accumulator = 0;
  private lastSnapshotTime = -1;
  private playing = true;
  private speed = 1.0;
  private userHoldPush = false;
  private autoLoopDelay: number | null = null;
  private autoLoopTimer = 0;

  private realityState: UniverseState;
  private wrongState: UniverseState;
  private divergencePct = 0;
  private events: SimEvent[] = [];
  private snapshots: FrameSnapshot[] = [];
  private viewIndex: number | null = null; // non-null while scrubbing history
  private maxSnapshots: number;

  private onEvent?: (event: SimEvent) => void;

  constructor(initialRule: UniverseRule, onEvent?: (event: SimEvent) => void) {
    this.rule = initialRule;
    this.scenario = SCENARIOS[initialRule.scenarioId];
    this.onEvent = onEvent;
    this.maxSnapshots = Math.ceil(this.scenario.duration / SNAPSHOT_INTERVAL) + 5;

    const init = this.scenario.createInitialState(this.rule);
    this.realityState = init.reality;
    this.wrongState = init.wrong;
    this.recordSnapshot(true);
  }

  public getRule(): UniverseRule {
    return this.rule;
  }

  public getScenario(): ScenarioDefinition {
    return this.scenario;
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public getSpeed(): number {
    return this.speed;
  }

  public setSpeed(speed: number): void {
    this.speed = clamp(speed, 0.25, 2.0);
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
    if (playing && this.viewIndex !== null) {
      // Resume from scrubbed position by trimming future history
      this.snapshots = this.snapshots.slice(0, this.viewIndex + 1);
      const snap = this.snapshots[this.snapshots.length - 1];
      if (snap) {
        this.t = snap.t;
        this.realityState = snap.reality;
        this.wrongState = snap.wrong;
        this.divergencePct = snap.divergencePct;
        this.events = [...snap.events];
        this.lastSnapshotTime = snap.t;
      }
      this.viewIndex = null;
    }
    if (playing && this.t >= this.scenario.duration - 0.01) {
      this.restart();
    }
  }

  public setUserHoldPush(holding: boolean): void {
    this.userHoldPush = holding;
  }

  public setAutoLoopDelay(seconds: number | null): void {
    this.autoLoopDelay = seconds;
    this.autoLoopTimer = 0;
  }

  public setRule(rule: UniverseRule, autoPlay = true): void {
    this.rule = rule;
    this.scenario = SCENARIOS[rule.scenarioId];
    this.maxSnapshots = Math.ceil(this.scenario.duration / SNAPSHOT_INTERVAL) + 5;
    this.restart(autoPlay);
  }

  public restart(autoPlay = true): void {
    this.t = 0;
    this.accumulator = 0;
    this.lastSnapshotTime = -1;
    this.autoLoopTimer = 0;
    this.events = [];
    this.snapshots = [];
    this.viewIndex = null;
    this.divergencePct = 0;
    const init = this.scenario.createInitialState(this.rule);
    this.realityState = init.reality;
    this.wrongState = init.wrong;
    this.playing = autoPlay;
    this.recordSnapshot(true);
  }

  public scrubToFraction(fraction: number): void {
    const f = clamp(fraction, 0, 1);
    const targetT = f * this.scenario.duration;

    // If scrubbing ahead of simulated history, fast-forward simulation deterministically
    if (targetT > this.t) {
      this.viewIndex = null;
      const stepsNeeded = Math.ceil((targetT - this.t) / FIXED_DT);
      const maxSteps = 2000;
      for (let i = 0; i < Math.min(stepsNeeded, maxSteps); i++) {
        this.stepPhysicsOnce();
        if (this.t >= targetT) break;
      }
      this.playing = false;
      this.recordSnapshot(true);
      return;
    }

    // Scrub backward within recorded snapshots
    this.playing = false;
    let bestIdx = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < this.snapshots.length; i++) {
      const snap = this.snapshots[i];
      if (!snap) continue;
      const d = Math.abs(snap.t - targetT);
      if (d < bestDiff) {
        bestDiff = d;
        bestIdx = i;
      }
    }
    this.viewIndex = bestIdx;
  }

  public stepFrame(direction: 1 | -1): void {
    this.playing = false;
    if (direction === -1) {
      const currentIdx = this.viewIndex ?? this.snapshots.length - 1;
      const nextIdx = Math.max(0, currentIdx - 2);
      this.viewIndex = nextIdx;
      return;
    }
    // Forward step
    if (this.viewIndex !== null && this.viewIndex < this.snapshots.length - 1) {
      this.viewIndex = Math.min(this.snapshots.length - 1, this.viewIndex + 2);
      return;
    }
    this.viewIndex = null;
    if (this.t < this.scenario.duration) {
      for (let i = 0; i < 4; i++) {
        this.stepPhysicsOnce();
      }
      this.recordSnapshot(true);
    }
  }

  public advance(realDeltaSeconds: number): void {
    if (!this.playing) return;
    if (this.t >= this.scenario.duration) {
      if (this.autoLoopDelay !== null) {
        this.autoLoopTimer += Math.min(realDeltaSeconds, MAX_FRAME_DELTA);
        if (this.autoLoopTimer >= this.autoLoopDelay) {
          this.restart(true);
        }
      } else {
        this.playing = false;
      }
      return;
    }

    const clampedDelta = Math.min(realDeltaSeconds, MAX_FRAME_DELTA) * this.speed;
    this.accumulator += clampedDelta;

    while (this.accumulator >= FIXED_DT) {
      this.stepPhysicsOnce();
      this.accumulator -= FIXED_DT;
      if (this.t >= this.scenario.duration) {
        this.t = this.scenario.duration;
        this.recordSnapshot(true);
        break;
      }
    }
  }

  private stepPhysicsOnce(): void {
    const prevEventCount = this.events.length;
    const result = this.scenario.step(
      this.rule,
      this.realityState,
      this.wrongState,
      this.t,
      FIXED_DT,
      this.userHoldPush,
      this.events
    );
    this.realityState = result.reality;
    this.wrongState = result.wrong;
    this.divergencePct = result.divergencePct;
    this.t += FIXED_DT;

    if (this.events.length > prevEventCount && this.onEvent) {
      for (let i = prevEventCount; i < this.events.length; i++) {
        const evt = this.events[i];
        if (evt) this.onEvent(evt);
      }
    }

    if (this.t - this.lastSnapshotTime >= SNAPSHOT_INTERVAL) {
      this.recordSnapshot(false);
    }
  }

  private recordSnapshot(force: boolean): void {
    if (!force && this.snapshots.length >= this.maxSnapshots) return;
    this.lastSnapshotTime = this.t;
    this.snapshots.push({
      t: this.t,
      reality: this.realityState,
      wrong: this.wrongState,
      divergencePct: this.divergencePct,
      events: [...this.events],
    });
  }

  public getCurrentSnapshot(): FrameSnapshot {
    if (this.viewIndex !== null) {
      const snap = this.snapshots[this.viewIndex];
      if (snap) return snap;
    }
    return {
      t: this.t,
      reality: this.realityState,
      wrong: this.wrongState,
      divergencePct: this.divergencePct,
      events: this.events,
    };
  }

  public getTelemetry(): ScenarioTelemetry {
    const snap = this.getCurrentSnapshot();
    const readouts = this.scenario.getReadouts(this.rule, snap.reality, snap.wrong);
    const maxPts = 48;
    const step = Math.max(1, Math.floor(this.snapshots.length / maxPts));
    const sparkline: number[] = [];
    for (let i = 0; i < this.snapshots.length; i += step) {
      const s = this.snapshots[i];
      if (s) sparkline.push(s.divergencePct);
    }
    if (sparkline.length === 0) sparkline.push(0);

    return {
      t: snap.t,
      duration: this.scenario.duration,
      divergencePct: snap.divergencePct,
      readouts,
      events: snap.events,
      sparkline,
      playheadFraction: clamp(snap.t / this.scenario.duration, 0, 1),
    };
  }
}
