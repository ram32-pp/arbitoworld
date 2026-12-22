'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { instrumentAudio } from '@/engine/audio';
import { parseMisconceptionLocally } from '@/engine/parserFallback';
import { DualUniverseEngine } from '@/engine/simulation';
import { CanvasHost } from '@/renderer/canvasHost';
import { getScenarioDef, SCENARIO_LIST } from '@/scenarios';
import type { ScenarioTelemetry } from '@/scenarios/types';
import {
  decodeShareHash,
  DEFAULT_VISUAL_OPTIONS,
  encodeShareHash,
  type ScenarioId,
  type UniverseRule,
  type ViewMode,
  type VisualOptions,
} from '@/schema/ruleSchema';
import BlindGuessOverlay from './BlindGuessOverlay';
import CommandDock from './CommandDock';
import CommandPalette from './CommandPalette';
import DisclosuresModal from './DisclosuresModal';
import InspectorDrawer from './InspectorDrawer';
import StageViewport from './StageViewport';
import Toast, { type ToastTone } from './Toast';
import TopBar from './TopBar';

const SPEED_STEPS = [0.25, 0.5, 1, 2];

export default function SimulatorApp() {
  const defaultRule = getScenarioDef('orbit').defaultRule;

  const [rule, setRule] = useState<UniverseRule>(defaultRule);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [visuals, setVisuals] = useState<VisualOptions>(DEFAULT_VISUAL_OPTIONS);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [muted, setMuted] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [disclosuresOpen, setDisclosuresOpen] = useState(false);
  const [isCompiling, setIsCompiling] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<ToastTone>('default');

  // Blind Guess Mode state
  const [blindSwap, setBlindSwap] = useState(false);
  const [blindRevealed, setBlindRevealed] = useState(false);
  const [blindGuessed, setBlindGuessed] = useState<'A' | 'B' | null>(null);
  const [blindStreak, setBlindStreak] = useState(0);

  const [telemetry, setTelemetry] = useState<ScenarioTelemetry>({
    t: 0,
    duration: getScenarioDef('orbit').duration,
    divergencePct: 0,
    readouts: [],
    events: [],
    sparkline: [0],
    playheadFraction: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<DualUniverseEngine | null>(null);
  const viewModeRef = useRef<ViewMode>(viewMode);
  const visualsRef = useRef<VisualOptions>(visuals);
  const blindSwapRef = useRef(blindSwap);
  const blindRevealedRef = useRef(blindRevealed);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);
  useEffect(() => {
    visualsRef.current = visuals;
  }, [visuals]);
  useEffect(() => {
    blindSwapRef.current = blindSwap;
  }, [blindSwap]);
  useEffect(() => {
    blindRevealedRef.current = blindRevealed;
  }, [blindRevealed]);

  const showToast = useCallback((msg: string, tone: ToastTone = 'default') => {
    setToast(msg);
    setToastTone(tone);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), tone === 'error' ? 4200 : 3200);
  }, []);

  // Initialize engine & high-DPI CanvasHost once
  useEffect(() => {
    const shared = decodeShareHash(window.location.hash);
    const initialRule = shared ? shared.rule : defaultRule;
    if (shared) {
      setRule(shared.rule);
      setViewMode(shared.mode);
      if (shared.visuals) setVisuals(shared.visuals);
    }

    const engine = new DualUniverseEngine(initialRule, (ev) => {
      if (ev.severity === 'critical') instrumentAudio.playImpact(0.8);
      else if (ev.severity === 'warning') instrumentAudio.playTick(520, 0.025);
    });
    engine.setAutoLoopDelay(2.2);
    engineRef.current = engine;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const host = new CanvasHost({
      canvas,
      engine,
      getViewMode: () => viewModeRef.current,
      getVisuals: () => visualsRef.current,
      getBlindSwap: () => blindSwapRef.current,
      getBlindRevealed: () => blindRevealedRef.current,
      onTelemetry: (next) => {
        setTelemetry(next);
        setPlaying(engine.isPlaying());
      },
    });
    host.start();

    return () => {
      host.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyRule = useCallback(
    (nextRule: UniverseRule, message?: string, tone: ToastTone = 'default') => {
      setRule(nextRule);
      setBlindRevealed(false);
      setBlindGuessed(null);
      setParseError(null);
      if (engineRef.current) {
        engineRef.current.setRule(nextRule, true);
        setTelemetry(engineRef.current.getTelemetry());
        setPlaying(true);
      }
      if (message) showToast(message, tone);
    },
    [showToast]
  );

  const selectScenario = useCallback(
    (id: ScenarioId) => {
      const def = getScenarioDef(id);
      applyRule(def.defaultRule);
    },
    [applyRule]
  );

  const cycleScenario = useCallback(
    (dir: 1 | -1) => {
      const idx = SCENARIO_LIST.findIndex((s) => s.id === rule.scenarioId);
      const next = SCENARIO_LIST[(idx + dir + SCENARIO_LIST.length) % SCENARIO_LIST.length];
      if (next) selectScenario(next.id);
    },
    [rule.scenarioId, selectScenario]
  );

  const handleChangeMode = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    if (engineRef.current) {
      engineRef.current.setAutoLoopDelay(mode === 'blind' ? null : 2.2);
    }
    if (mode === 'blind') {
      setBlindSwap(Math.random() < 0.5);
      setBlindRevealed(false);
      setBlindGuessed(null);
      engineRef.current?.restart(true);
      setPlaying(true);
    }
  }, []);

  const handleTogglePlay = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = !engine.isPlaying();
    engine.setPlaying(next);
    setPlaying(next);
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.restart(true);
    setPlaying(true);
  }, []);

  const handleStepForward = useCallback(() => {
    engineRef.current?.stepFrame(1);
    setPlaying(false);
  }, []);

  const handleCycleSpeed = useCallback(() => {
    const idx = SPEED_STEPS.indexOf(speed);
    const next = SPEED_STEPS[(idx + 1) % SPEED_STEPS.length] ?? 1;
    setSpeed(next);
    engineRef.current?.setSpeed(next);
  }, [speed]);

  const handleScrub = useCallback((fraction: number) => {
    engineRef.current?.scrubToFraction(fraction);
    setPlaying(false);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      instrumentAudio.setEnabled(!next);
      return next;
    });
  }, []);

  const handleShare = useCallback(async () => {
    const hash = encodeShareHash({
      v: 1,
      mode: viewMode,
      rule,
      visuals,
    });
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, '', hash);
    try {
      await navigator.clipboard.writeText(url);
      showToast('Share link copied');
    } catch {
      showToast('URL updated for sharing');
    }
  }, [rule, viewMode, visuals, showToast]);

  const handleCompilePrompt = useCallback(
    async (promptText: string) => {
      setIsCompiling(true);
      setParseError(null);
      try {
        const res = await fetch('/api/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: promptText, currentScenario: rule.scenarioId }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          rule?: UniverseRule;
          source?: 'gemini' | 'fallback';
          assumption?: string;
          warning?: string;
          error?: string;
        };

        if (!res.ok || !data.ok || !data.rule) {
          const errMsg =
            data.error ?? 'Could not parse a physics rule from that prompt.';
          setParseError(errMsg);
          showToast(data.warning ? `${errMsg}` : errMsg, 'error');
          return;
        }

        const nextRule: UniverseRule = {
          ...data.rule,
          assumption: data.assumption ?? data.rule.assumption,
          source: data.source === 'gemini' ? 'ai' : 'fallback',
        };
        const notice = data.warning
          ? data.warning
          : data.source === 'gemini'
            ? `Gemini AI: ${nextRule.displayName}`
            : `Offline rule: ${nextRule.displayName}`;
        applyRule(nextRule, notice, data.source === 'gemini' ? 'default' : 'warning');
      } catch {
        const local = parseMisconceptionLocally(promptText, rule.scenarioId);
        if (!local.ok) {
          setParseError(local.error);
          showToast(local.error, 'error');
        } else {
          const nextRule: UniverseRule = {
            ...local.rule,
            assumption: local.assumption ?? local.rule.assumption,
            source: 'fallback',
          };
          applyRule(
            nextRule,
            local.warning ?? 'Offline parser — set GEMINI_API_KEY in .env.local',
            'warning'
          );
        }
      } finally {
        setIsCompiling(false);
      }
    },
    [rule.scenarioId, applyRule, showToast]
  );

  const handleUpdateParam = useCallback(
    (key: string, value: number | boolean | string) => {
      const nextRule: UniverseRule = {
        ...rule,
        params: {
          ...rule.params,
          [key]: value,
        },
      } as UniverseRule;
      setRule(nextRule);
      engineRef.current?.setRule(nextRule, true);
      setPlaying(true);
    },
    [rule]
  );

  const handleBlindGuess = useCallback(
    (side: 'A' | 'B') => {
      const realSide: 'A' | 'B' = blindSwap ? 'B' : 'A';
      const correct = side === realSide;
      setBlindGuessed(side);
      setBlindRevealed(true);
      setBlindStreak((s) => (correct ? s + 1 : 0));
      instrumentAudio.playReveal(correct);
      showToast(correct ? 'Correct — intuition calibrated!' : `Universe ${realSide} was real`);
    },
    [blindSwap, showToast]
  );

  const handleNextBlindRound = useCallback(() => {
    const others = SCENARIO_LIST.filter((s) => s.id !== rule.scenarioId);
    const pick = others[Math.floor(Math.random() * others.length)] ?? SCENARIO_LIST[0];
    setBlindSwap(Math.random() < 0.5);
    setBlindRevealed(false);
    setBlindGuessed(null);
    if (pick) applyRule(pick.defaultRule);
  }, [rule.scenarioId, applyRule]);

  // Global keyboard shortcuts (strictly ignoring inputs/textareas/selects)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const inInput = tag === 'input' || tag === 'textarea' || tag === 'select';

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        setPaletteOpen(false);
        setDisclosuresOpen(false);
        return;
      }
      if (inInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key.toLowerCase() === 'r') {
        handleRestart();
      } else if (e.key.toLowerCase() === 'o') {
        handleChangeMode(viewMode === 'overlay' ? 'split' : 'overlay');
      } else if (e.key.toLowerCase() === 'b') {
        handleChangeMode('blind');
      } else if (e.key.toLowerCase() === 'i') {
        setInspectorOpen((v) => !v);
      } else if (e.key === 'ArrowRight') {
        engineRef.current?.stepFrame(1);
        setPlaying(false);
      } else if (e.key === 'ArrowLeft') {
        engineRef.current?.stepFrame(-1);
        setPlaying(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleRestart, handleChangeMode, viewMode]);

  const scenario = getScenarioDef(rule.scenarioId);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#08090C] text-[#F1F5F9] overflow-hidden">
      <TopBar
        scenarioTitle={scenario.title}
        viewMode={viewMode}
        muted={muted}
        inspectorOpen={inspectorOpen}
        onPrevScenario={() => cycleScenario(-1)}
        onNextScenario={() => cycleScenario(1)}
        onOpenPalette={() => setPaletteOpen(true)}
        onChangeMode={handleChangeMode}
        onToggleMute={handleToggleMute}
        onRestart={handleRestart}
        onShare={handleShare}
        onToggleInspector={() => setInspectorOpen((v) => !v)}
        onOpenDisclosures={() => setDisclosuresOpen(true)}
      />

      <Toast message={toast} tone={toastTone} />

      <main className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
        <StageViewport
          canvasRef={canvasRef}
          viewMode={viewMode}
          blindSwap={blindSwap}
          blindRevealed={blindRevealed}
          divergencePct={telemetry.divergencePct}
          realityEquation={rule.realityEquation}
          wrongEquation={rule.wrongEquation}
          wrongDisplayName={rule.displayName}
          assumption={rule.assumption}
        >
          <BlindGuessOverlay
            visible={viewMode === 'blind'}
            revealed={blindRevealed}
            guessedSide={blindGuessed}
            blindSwap={blindSwap}
            streak={blindStreak}
            ahaInsight={rule.ahaInsight}
            realityEquation={rule.realityEquation}
            wrongEquation={rule.wrongEquation}
            onGuess={handleBlindGuess}
            onNextRound={handleNextBlindRound}
          />
        </StageViewport>

        <CommandDock
          playing={playing}
          speed={speed}
          currentTime={telemetry.t}
          duration={telemetry.duration}
          playheadFraction={telemetry.playheadFraction}
          events={telemetry.events}
          ruleSource={rule.source}
          isCompiling={isCompiling}
          parseError={parseError}
          onTogglePlay={handleTogglePlay}
          onStepForward={handleStepForward}
          onRestart={handleRestart}
          onCycleSpeed={handleCycleSpeed}
          onScrub={handleScrub}
          onCompilePrompt={handleCompilePrompt}
          onClearError={() => setParseError(null)}
        />

        <InspectorDrawer
          open={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          scenario={scenario}
          rule={rule}
          telemetry={telemetry}
          visuals={visuals}
          onUpdateParam={handleUpdateParam}
          onUpdateVisuals={(patch) => setVisuals((v) => ({ ...v, ...patch }))}
          onResetDefaults={() => applyRule(scenario.defaultRule, 'Reset to defaults')}
        />
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onSelectScenario={selectScenario}
        onSelectPreset={(presetRule) => applyRule(presetRule, presetRule.displayName)}
        onChangeMode={handleChangeMode}
        onToggleMute={handleToggleMute}
        onOpenDisclosures={() => setDisclosuresOpen(true)}
      />

      <DisclosuresModal open={disclosuresOpen} onClose={() => setDisclosuresOpen(false)} />
    </div>
  );
}
