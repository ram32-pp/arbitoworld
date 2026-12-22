'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { ArrowLeft, ArrowRight, Loader2, RotateCcw } from 'lucide-react';
import MeridianBayScene from './scene/MeridianBayScene';
import LivingSystems from './scene/LivingSystems';
import WorldAnomalies from './scene/WorldAnomalies';
import InWorldPhone from './components/InWorldPhone';
import Minimap from './components/Minimap';
import { useWorldStore } from './store';
import { decodeShareHash, encodeShareHash, getWrongRuleColor, type UniverseRule } from '@/schema/ruleSchema';
import { parseMisconceptionLocally } from '@/engine/parserFallback';

export default function MeridianBayClient() {
  const rule = useWorldStore((s) => s.rule);
  const isCompiling = useWorldStore((s) => s.isCompiling);
  const parseError = useWorldStore((s) => s.parseError);
  const toast = useWorldStore((s) => s.toast);
  const toastTone = useWorldStore((s) => s.toastTone);
  const showDevStats = useWorldStore((s) => s.showDevStats);
  const realityLensActive = useWorldStore((s) => s.realityLensActive);
  const sunState = useWorldStore((s) => s.sunState);
  const sunCountdownSec = useWorldStore((s) => s.sunCountdownSec);
  const pendulumPredictOpen = useWorldStore((s) => s.pendulumPredictOpen);
  const pendulumOffsetDeg = useWorldStore((s) => s.pendulumOffsetDeg);
  const quality = useWorldStore((s) => s.quality);
  const hud = useWorldStore((s) => s.hud);

  const [prompt, setPrompt] = useState('');
  const dprSetting: [number, number] =
    quality === 'low' ? [1, 1] : quality === 'high' ? [1, 2] : [1, 1.5];

  // Load shared #u= hash rule cleanly if navigated from 2D Lab
  useEffect(() => {
    const shared = decodeShareHash(window.location.hash);
    if (shared) {
      useWorldStore.getState().setRule(shared.rule, `Loaded: ${shared.rule.displayName}`);
    }
  }, []);

  // Auto-dismiss transient toast
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => useWorldStore.getState().clearToast(), toastTone === 'error' ? 4200 : 3000);
    return () => clearTimeout(t);
  }, [toast, toastTone]);

  const submitRulePrompt = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isCompiling) return;
      const store = useWorldStore.getState();
      store.setCompiling(true);
      store.setParseError(null);

      try {
        const res = await fetch('/api/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: trimmed, currentScenario: rule.scenarioId }),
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
          const msg = data.error ?? 'Could not parse a physics rule from that prompt.';
          store.setParseError(msg);
          store.showToast(msg, 'error');
          return;
        }

        const nextRule: UniverseRule = {
          ...data.rule,
          assumption: data.assumption ?? data.rule.assumption,
          source: data.source === 'gemini' ? 'ai' : 'fallback',
        };
        store.setRule(
          nextRule,
          data.warning ?? (data.source === 'gemini' ? `Gemini AI: ${nextRule.displayName}` : `Offline rule: ${nextRule.displayName}`),
          data.source === 'gemini' ? 'default' : 'warning'
        );
        setPrompt('');
      } catch {
        const local = parseMisconceptionLocally(trimmed, rule.scenarioId);
        if (!local.ok) {
          store.setParseError(local.error);
          store.showToast(local.error, 'error');
        } else {
          store.setRule(
            { ...local.rule, assumption: local.assumption ?? local.rule.assumption, source: 'fallback' },
            local.warning ?? 'Offline parser — set GEMINI_API_KEY in .env.local',
            'warning'
          );
          setPrompt('');
        }
      } finally {
        store.setCompiling(false);
      }
    },
    [isCompiling, rule.scenarioId]
  );

  const handleCompile = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      await submitRulePrompt(prompt);
    },
    [prompt, submitRulePrompt]
  );

  const QUICK_CHIPS = [
    { label: 'Zero gravity', prompt: 'zero gravity after launch' },
    { label: '2× gravity', prompt: 'gravity is twice as strong' },
    { label: 'F = mv', prompt: 'F = mv constant force needed to keep moving' },
    { label: 'Braking v²', prompt: 'stopping distance scales linearly with speed' },
    { label: 'Velocity = Height', prompt: 'velocity is equals to the height it gains' },
  ];

  const exportHash = encodeShareHash({ v: 1, mode: 'split', rule });
  const wrongColor = getWrongRuleColor(hud.divergencePct);

  const sourceLabel = isCompiling
    ? 'PARSING...'
    : rule.source === 'ai'
      ? 'AI'
      : rule.source === 'fallback' || rule.source === 'local-parser'
        ? 'FALLBACK'
        : rule.source === 'custom'
          ? 'CUSTOM'
          : 'PRESET';

  return (
    <div className="relative h-screen w-screen bg-[#08090C] overflow-hidden select-none">
      {/* Live R3F 3D Viewport */}
      <Canvas
        shadows={quality !== 'low'}
        dpr={dprSetting}
        camera={{ fov: 56, near: 0.25, far: 420, position: [-5.5, 4.2, 50] }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.2,
        }}
      >
        <MeridianBayScene />
        <WorldAnomalies />
        <LivingSystems />
      </Canvas>

      {/* Lightweight Reality Lens Tint Overlay (Hold V — zero heavy post-processing) */}
      {realityLensActive && (
        <div className="pointer-events-none fixed inset-0 z-20 bg-[#0b2a36]/22 border border-[#22D3EE]/35 transition-opacity">
          <div className="absolute top-[64px] left-1/2 -translate-x-1/2 px-3 py-1 rounded-md bg-[#08090C]/90 border border-[#22D3EE]/45 text-[11px] font-mono text-[#22D3EE] tabular-nums">
            REALITY LENS ACTIVE · Δ {hud.divergencePct.toFixed(0)}% · APEX R {hud.apexReality.toFixed(1)}m vs W {hud.apexWrong.toFixed(1)}m
          </div>
        </div>
      )}

      {/* "The Sun Vanishes" 12 s Light-Travel Countdown Banner */}
      {sunState === 'countdown' && (
        <div className="pointer-events-none fixed top-[64px] left-1/2 -translate-x-1/2 z-30">
          <div className="px-3.5 py-1.5 rounded-md bg-[#161B24]/95 border border-[#F59E0B]/50 text-[12px] font-mono tabular-nums text-[#F59E0B]">
            SOLAR BLACKOUT IN {sunCountdownSec.toFixed(1)}s (LIGHT-TRAVEL DELAY)
          </div>
        </div>
      )}

      {/* Double Pendulum Predict Prompt (0.2× Slow Motion) */}
      {pendulumPredictOpen && (
        <div className="fixed inset-x-0 top-[22vh] flex justify-center z-40 px-4">
          <div className="w-full max-w-[440px] rounded-xl bg-[#0E1117]/96 border border-white/[0.14] p-4 space-y-3 backdrop-blur-md">
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-[0.06em] text-[#22D3EE]">
              <span>0.2× Slow Motion · Butterfly Effect ({pendulumOffsetDeg}°)</span>
              <span className="tabular-nums text-[#F59E0B]">Δθ {hud.pendulumDeltaDeg.toFixed(1)}°</span>
            </div>
            <p className="text-[12.5px] leading-[1.5] text-[#F1F5F9]">
              Predict what happens to the two steel pendulums over the next 10 seconds:
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {[
                'They stay nearly synchronized',
                'They diverge completely into unrelated paths',
                'One stops while the other speeds up',
              ].map((choice) => (
                <button
                  key={choice}
                  type="button"
                  onClick={() => useWorldStore.getState().submitPendulumPrediction(choice)}
                  className="px-3 py-2 rounded-md bg-[#08090C] hover:bg-[#161B24] border border-white/[0.1] text-left text-[12px] text-[#F1F5F9]"
                >
                  {choice}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
              <div className="flex items-center gap-1">
                {([0.05, 0.2, 2.0] as const).map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => useWorldStore.getState().setPendulumOffset(deg)}
                    className={`h-6 px-2 rounded-[4px] text-[10.5px] font-mono border ${
                      pendulumOffsetDeg === deg
                        ? 'bg-[#F59E0B]/15 border-[#F59E0B]/45 text-[#F59E0B]'
                        : 'border-white/[0.1] text-[#94A3B8]'
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => useWorldStore.getState().setPendulumPredictOpen(false)}
                className="text-[11px] font-mono text-[#94A3B8] hover:text-[#F1F5F9]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <InWorldPhone />
      <Minimap />

      {/* Top Minimal Instrument Bar */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 h-[52px] px-4 flex items-center justify-between gap-2 z-30">
        <div className="pointer-events-auto flex items-center gap-2">
          <Link
            href={`/${exportHash}`}
            className="h-8 px-2.5 rounded-md bg-[#0E1117]/88 border border-white/[0.1] hover:bg-[#161B24] text-[12px] font-medium text-[#F1F5F9] inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#22D3EE]" strokeWidth={1.5} />
            2D Lab
          </Link>
          <span className="hidden sm:inline-flex items-center h-8 px-3 rounded-md bg-[#0E1117]/82 border border-white/[0.08] text-[11px] font-mono uppercase tracking-[0.06em] text-[#94A3B8]">
            Meridian Bay · {hud.activeZone}
          </span>
        </div>

        {/* Active Rule Status Pill + Assumption Subtitle */}
        <div className="pointer-events-auto hidden md:flex flex-col items-end">
          <div className="h-8 px-3 rounded-md bg-[#0E1117]/88 border border-white/[0.08] flex items-center gap-2 text-[11px] font-mono tabular-nums">
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: wrongColor }} />
            <span className="text-[#F1F5F9]">{rule.displayName}</span>
            <span className="text-[#5B6577]">·</span>
            <span style={{ color: wrongColor }}>Δ {hud.divergencePct.toFixed(0)}%</span>
          </div>
          {rule.assumption && (
            <span className="mt-1 px-2 py-0.5 rounded-[4px] bg-[#08090C]/82 border border-white/[0.06] text-[10px] font-mono text-[#94A3B8] max-w-[380px] truncate">
              {rule.assumption}
            </span>
          )}
        </div>
      </header>

      {/* Transient Toast */}
      {toast && (
        <div className="fixed top-[62px] left-1/2 -translate-x-1/2 z-40 pointer-events-none max-w-[92vw]">
          <div
            className={`px-3.5 py-1.5 rounded-md bg-[#161B24]/95 border text-[12px] font-mono truncate ${
              toastTone === 'error'
                ? 'border-[#F43F5E]/45 text-[#F43F5E]'
                : toastTone === 'warning'
                  ? 'border-[#F59E0B]/40 text-[#F59E0B]'
                  : 'border-white/[0.14] text-[#F1F5F9]'
            }`}
          >
            {toast}
          </div>
        </div>
      )}

      {/* Optional Dev FPS / Draw-Call Readout (Toggle with P) */}
      {showDevStats && (
        <div className="fixed top-[62px] left-4 z-30 pointer-events-none px-2.5 py-1.5 rounded-md bg-[#08090C]/85 border border-white/[0.08] font-mono text-[10.5px] tabular-nums text-[#94A3B8] space-y-0.5">
          <div>FPS: <span className="text-[#22D3EE]">{hud.fps}</span></div>
          <div>Calls: <span className="text-[#F1F5F9]">{hud.drawCalls}</span></div>
          <div>Pos: {hud.playerX.toFixed(1)}, {hud.playerZ.toFixed(1)}</div>
        </div>
      )}

      {/* Context Interaction Prompt */}
      {hud.nearPrompt && (
        <div className="fixed bottom-[98px] left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div className="px-3 py-1 rounded-md bg-[#0E1117]/92 border border-[#22D3EE]/40 text-[11.5px] font-mono text-[#22D3EE]">
            {hud.nearPrompt}
          </div>
        </div>
      )}

      {/* Bottom Live Prompt Dock + Compact Telemetry */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-24px)] max-w-[760px]">
        {parseError && (
          <div className="mb-1.5 px-3 py-1.5 rounded-md bg-[#161B24]/95 border border-[#F43F5E]/40 text-[11px] font-mono text-[#F43F5E] flex items-center justify-between gap-2">
            <span className="truncate">{parseError}</span>
            <button
              type="button"
              onClick={() => useWorldStore.getState().setParseError(null)}
              className="shrink-0 text-[#94A3B8] hover:text-[#F1F5F9] text-[10px] uppercase"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* 6 One-Click Anomaly Chips */}
        <div className="mb-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={isCompiling}
              onClick={() => void submitRulePrompt(chip.prompt)}
              className="shrink-0 h-6 px-2.5 rounded-full bg-[#0E1117]/88 hover:bg-[#161B24] border border-white/[0.12] hover:border-[#22D3EE]/45 text-[10.5px] font-mono text-[#E2E8F0] transition-colors whitespace-nowrap disabled:opacity-45"
            >
              {chip.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              const st = useWorldStore.getState();
              if (st.sunState === 'day') {
                st.teleportTo(44, -4);
                st.startSunCountdown();
              } else {
                st.restoreDaylight();
              }
            }}
            className={`shrink-0 h-6 px-2.5 rounded-full border text-[10.5px] font-mono transition-colors whitespace-nowrap ${
              sunState === 'day'
                ? 'bg-[#F59E0B]/12 hover:bg-[#F59E0B]/22 border-[#F59E0B]/45 text-[#F59E0B]'
                : 'bg-[#F43F5E]/18 hover:bg-[#F43F5E]/28 border-[#F43F5E]/50 text-[#F43F5E]'
            }`}
          >
            {sunState === 'day' ? 'Sun Vanishes' : 'Restore Sun'}
          </button>
        </div>

        <div className="rounded-lg bg-[#0E1117]/92 border border-white/[0.1] backdrop-blur-sm overflow-hidden">
          <form onSubmit={handleCompile} className="flex items-center gap-2 px-3 h-10 border-b border-white/[0.07]">
            <span
              className={`shrink-0 px-1.5 py-0.5 rounded-[3px] text-[9.5px] font-mono uppercase tracking-[0.05em] border ${
                isCompiling
                  ? 'border-[#22D3EE]/45 text-[#22D3EE] bg-[#22D3EE]/10 animate-pulse'
                  : rule.source === 'ai'
                    ? 'border-[#22D3EE]/35 text-[#22D3EE] bg-[#22D3EE]/10'
                    : rule.source === 'preset'
                      ? 'border-white/[0.1] text-[#94A3B8] bg-white/[0.03]'
                      : 'border-[#F59E0B]/40 text-[#F59E0B] bg-[#F59E0B]/10'
              }`}
            >
              {sourceLabel}
            </span>
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder='Fracture physics live — e.g. "zero gravity after launch" or "gravity is twice as strong"'
              maxLength={300}
              className="flex-1 min-w-0 bg-transparent text-[12.5px] text-[#F1F5F9] placeholder-[#5B6577] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!prompt.trim() || isCompiling}
              className="h-7 w-7 flex items-center justify-center rounded-[4px] bg-[#161B24] hover:bg-white/10 disabled:opacity-40 border border-white/[0.1] text-[#F1F5F9]"
            >
              {isCompiling ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#22D3EE]" strokeWidth={1.5} />
              ) : (
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              )}
            </button>
          </form>

          <div className="flex items-center justify-between gap-2 px-3 h-8 text-[10.5px] font-mono text-[#94A3B8] tabular-nums">
            <div className="flex items-center gap-3">
              <span>{hud.inCar ? 'CRUISER' : 'ON FOOT'} · <strong className="text-[#F1F5F9]">{hud.speedKmh} km/h</strong></span>
              <span className="hidden sm:inline text-[#5B6577]">[WASD] Move</span>
              <span className="hidden sm:inline text-[#5B6577]">[F] Drive</span>
              <span className="hidden md:inline text-[#5B6577]">[Space] {hud.inCar ? 'Brake' : 'Jump'}</span>
              <span className="hidden md:inline text-[#5B6577]">[V] Lens</span>
              <span className="hidden md:inline text-[#5B6577]">[Tab] Phone</span>
              <span className="hidden lg:inline text-[#5B6577]">[M] Audio</span>
              <span className="hidden lg:inline text-[#5B6577]">[L] Lock</span>
              <span className="hidden md:inline text-[#5B6577]">[P] Stats</span>
            </div>
            <button
              type="button"
              onClick={() => useWorldStore.getState().triggerAnomalyReset()}
              className="inline-flex items-center gap-1 text-[#94A3B8] hover:text-[#F1F5F9]"
              title="Reset active anomaly & props (R)"
            >
              <RotateCcw className="w-3 h-3" strokeWidth={1.5} />
              Reset [R]
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
