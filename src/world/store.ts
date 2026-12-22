import { create } from 'zustand';
import { getScenarioDef } from '@/scenarios';
import type { UniverseRule } from '@/schema/ruleSchema';

export type WorldToastTone = 'default' | 'warning' | 'error';
export type SunState = 'day' | 'countdown' | 'blackout';
export type QualityPreset = 'low' | 'balanced' | 'high';
export type PhoneTab = 'map' | 'journal' | 'settings';
export type StationId = 'pendulum' | 'observatory' | 'gantry' | 'pier' | 'billboard' | null;
export type HonestyTag = 'ESTABLISHED' | 'COUNTERFACTUAL' | 'HYPOTHESIS';

export interface JournalEntry {
  id: string;
  title: string;
  tag: HonestyTag;
  note: string;
  prediction?: string;
  assumption?: string;
  timestamp: string;
}

export interface HudSnapshot {
  speedKmh: number;
  inCar: boolean;
  playerX: number;
  playerZ: number;
  carX: number;
  carZ: number;
  headingDeg: number;
  nearPrompt: string | null;
  nearStation: StationId;
  activeZone: string;
  divergencePct: number;
  apexReality: number;
  apexWrong: number;
  rangeReality: number;
  rangeWrong: number;
  pendulumDeltaDeg: number;
  fps: number;
  drawCalls: number;
}

interface WorldStoreState {
  rule: UniverseRule;
  isCompiling: boolean;
  parseError: string | null;
  toast: string | null;
  toastTone: WorldToastTone;
  anomalyEpoch: number;
  showDevStats: boolean;

  // Phase 2 hero setpieces & systems
  sunState: SunState;
  sunCountdownSec: number;
  pendulumOffsetDeg: 0.05 | 0.2 | 2.0;
  pendulumEpoch: number;
  pendulumSlowMo: boolean;
  pendulumPredictOpen: boolean;
  realityLensActive: boolean;

  phoneOpen: boolean;
  phoneTab: PhoneTab;
  quality: QualityPreset;
  reducedMotion: boolean;
  audioMuted: boolean;
  audioVolume: number;
  teleportTarget: { x: number; z: number; yaw?: number; epoch: number } | null;
  journal: JournalEntry[];

  hud: HudSnapshot;

  setRule: (rule: UniverseRule, message?: string, tone?: WorldToastTone) => void;
  setCompiling: (compiling: boolean) => void;
  setParseError: (err: string | null) => void;
  showToast: (msg: string, tone?: WorldToastTone) => void;
  clearToast: () => void;
  triggerAnomalyReset: () => void;
  toggleDevStats: () => void;

  setSunState: (sunState: SunState, countdown?: number) => void;
  startSunCountdown: () => void;
  restoreDaylight: () => void;

  setPendulumOffset: (deg: 0.05 | 0.2 | 2.0) => void;
  setPendulumPredictOpen: (open: boolean) => void;
  submitPendulumPrediction: (prediction: string) => void;
  setRealityLensActive: (active: boolean) => void;

  setPhoneOpen: (open: boolean) => void;
  togglePhone: () => void;
  setPhoneTab: (tab: PhoneTab) => void;
  setQuality: (q: QualityPreset) => void;
  setReducedMotion: (v: boolean) => void;
  toggleAudioMuted: () => void;
  setAudioVolume: (v: number) => void;
  teleportTo: (x: number, z: number, yaw?: number) => void;
  clearTeleport: () => void;
  addJournalEntry: (entry: Omit<JournalEntry, 'timestamp'>) => void;

  pushHudSnapshot: (hud: HudSnapshot) => void;
}

const defaultWorldRule: UniverseRule = getScenarioDef('projectile').defaultRule;

export const useWorldStore = create<WorldStoreState>((set) => ({
  rule: defaultWorldRule,
  isCompiling: false,
  parseError: null,
  toast: null,
  toastTone: 'default',
  anomalyEpoch: 0,
  showDevStats: false,

  sunState: 'day',
  sunCountdownSec: 12,
  pendulumOffsetDeg: 0.2,
  pendulumEpoch: 0,
  pendulumSlowMo: false,
  pendulumPredictOpen: false,
  realityLensActive: false,

  phoneOpen: false,
  phoneTab: 'map',
  quality: 'balanced',
  reducedMotion: false,
  audioMuted: true,
  audioVolume: 0.55,
  teleportTarget: null,
  journal: [
    {
      id: 'initial-proj',
      title: 'Pier Twin-Arc Cannon',
      tag: 'COUNTERFACTUAL',
      note: 'Reality follows a smooth parabola under constant downward gravity while wrong-universe rules fracture the arc.',
      assumption: '3D world launch speed scaled to fit the 180m coastal skyline.',
      timestamp: 'Spawn',
    },
  ],

  hud: {
    speedKmh: 0,
    inCar: false,
    playerX: -7.5,
    playerZ: 42,
    carX: -4.2,
    carZ: 32,
    headingDeg: 0,
    nearPrompt: null,
    nearStation: null,
    activeZone: 'Harbor Boulevard',
    divergencePct: 0,
    apexReality: 0,
    apexWrong: 0,
    rangeReality: 0,
    rangeWrong: 0,
    pendulumDeltaDeg: 0.2,
    fps: 60,
    drawCalls: 0,
  },

  setRule: (rule, message, tone = 'default') =>
    set((s) => {
      const entryId = `rule-${rule.scenarioId}-${rule.displayName}`;
      const alreadyLogged = s.journal.some((j) => j.id === entryId);
      const nextJournal = alreadyLogged
        ? s.journal
        : [
            {
              id: entryId,
              title: rule.displayName,
              tag: (rule.source === 'preset' ? 'ESTABLISHED' : 'COUNTERFACTUAL') as HonestyTag,
              note: rule.ahaInsight,
              assumption: rule.assumption,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            },
            ...s.journal,
          ].slice(0, 14);
      return {
        rule,
        parseError: null,
        anomalyEpoch: s.anomalyEpoch + 1,
        toast: message ?? s.toast,
        toastTone: message ? tone : s.toastTone,
        journal: nextJournal,
      };
    }),

  setCompiling: (isCompiling) => set({ isCompiling }),
  setParseError: (parseError) => set({ parseError }),
  showToast: (toast, toastTone = 'default') => set({ toast, toastTone }),
  clearToast: () => set({ toast: null }),
  triggerAnomalyReset: () =>
    set((s) => ({
      anomalyEpoch: s.anomalyEpoch + 1,
      pendulumEpoch: s.pendulumEpoch + 1,
      pendulumSlowMo: false,
      pendulumPredictOpen: false,
      sunState: 'day',
      sunCountdownSec: 12,
    })),
  toggleDevStats: () => set((s) => ({ showDevStats: !s.showDevStats })),

  setSunState: (sunState, countdown) =>
    set((s) => ({
      sunState,
      sunCountdownSec: countdown !== undefined ? countdown : s.sunCountdownSec,
    })),

  startSunCountdown: () =>
    set((s) => {
      const already = s.journal.some((j) => j.id === 'sun-vanishes');
      const journal = already
        ? s.journal
        : [
            {
              id: 'sun-vanishes',
              title: 'The Sun Vanishes (Light Delay)',
              tag: 'HYPOTHESIS' as HonestyTag,
              note: 'If the Sun disappeared right now, Earth would keep receiving sunlight and gravitational pull for ~8 min 20 s (compressed here to 12 s) because both light and gravity propagate at c.',
              assumption: 'Time compression: 500 s real delay mapped to 12 s countdown.',
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            },
            ...s.journal,
          ].slice(0, 14);
      return {
        sunState: 'countdown',
        sunCountdownSec: 12,
        toast: 'Solar anomaly triggered — 12 s light-travel delay',
        toastTone: 'warning',
        journal,
      };
    }),

  restoreDaylight: () =>
    set({
      sunState: 'day',
      sunCountdownSec: 12,
      toast: 'Daylight & solar gravity restored',
      toastTone: 'default',
    }),

  setPendulumOffset: (deg) =>
    set((s) => ({
      pendulumOffsetDeg: deg,
      pendulumEpoch: s.pendulumEpoch + 1,
      pendulumSlowMo: false,
      pendulumPredictOpen: false,
      toast: `Twin Pendulum reset (${deg}° initial offset)`,
      toastTone: 'default',
    })),

  setPendulumPredictOpen: (open) =>
    set({
      pendulumPredictOpen: open,
      pendulumSlowMo: open,
    }),

  submitPendulumPrediction: (prediction) =>
    set((s) => {
      const journal = [
        {
          id: `butterfly-${Date.now()}`,
          title: 'Butterfly Effect (Double Pendulum)',
          tag: 'ESTABLISHED' as HonestyTag,
          note: 'Two deterministic RK4 double pendulums differing by a tiny angle diverge exponentially due to chaotic sensitivity to initial conditions.',
          prediction,
          assumption: `Initial offset: ${s.pendulumOffsetDeg}° (1/120 s RK4)`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...s.journal.filter((j) => !j.id.startsWith('butterfly-')),
      ].slice(0, 14);
      return {
        pendulumPredictOpen: false,
        pendulumSlowMo: false,
        journal,
        toast: 'Prediction logged — watch the trails diverge',
        toastTone: 'default',
      };
    }),

  setRealityLensActive: (realityLensActive) => set({ realityLensActive }),

  setPhoneOpen: (phoneOpen) => set({ phoneOpen }),
  togglePhone: () => set((s) => ({ phoneOpen: !s.phoneOpen })),
  setPhoneTab: (phoneTab) => set({ phoneTab }),
  setQuality: (quality) => set({ quality }),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
  toggleAudioMuted: () => set((s) => ({ audioMuted: !s.audioMuted })),
  setAudioVolume: (v) => set({ audioVolume: Math.max(0, Math.min(1, v)) }),
  teleportTo: (x, z, yaw) =>
    set((s) => ({
      teleportTarget: { x, z, yaw, epoch: (s.teleportTarget?.epoch ?? 0) + 1 },
      phoneOpen: false,
    })),
  clearTeleport: () => set({ teleportTarget: null }),
  addJournalEntry: (entry) =>
    set((s) => {
      if (s.journal.some((j) => j.id === entry.id)) return s;
      return {
        journal: [
          {
            ...entry,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
          ...s.journal,
        ].slice(0, 14),
      };
    }),

  pushHudSnapshot: (hud) => set({ hud }),
}));
