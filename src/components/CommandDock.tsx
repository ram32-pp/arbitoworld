'use client';

import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  StepForward,
} from 'lucide-react';
import { EXAMPLE_PROMPTS } from '@/scenarios';
import type { SimEvent } from '@/scenarios/types';
import type { RuleSource } from '@/schema/ruleSchema';

interface CommandDockProps {
  playing: boolean;
  speed: number;
  currentTime: number;
  duration: number;
  playheadFraction: number;
  events: SimEvent[];
  ruleSource: RuleSource;
  isCompiling: boolean;
  parseError?: string | null;
  onTogglePlay: () => void;
  onStepForward: () => void;
  onRestart: () => void;
  onCycleSpeed: () => void;
  onScrub: (fraction: number) => void;
  onCompilePrompt: (prompt: string) => void;
  onClearError?: () => void;
}

export default function CommandDock({
  playing,
  speed,
  currentTime,
  duration,
  playheadFraction,
  events,
  ruleSource,
  isCompiling,
  parseError,
  onTogglePlay,
  onStepForward,
  onRestart,
  onCycleSpeed,
  onScrub,
  onCompilePrompt,
  onClearError,
}: CommandDockProps) {
  const [prompt, setPrompt] = useState('');
  const [focused, setFocused] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isCompiling) return;
    onClearError?.();
    onCompilePrompt(trimmed);
    setPrompt('');
  };

  const sourceLabel = isCompiling
    ? 'PARSING...'
    : ruleSource === 'ai'
      ? 'AI'
      : ruleSource === 'fallback' || ruleSource === 'local-parser'
        ? 'FALLBACK'
        : ruleSource === 'custom'
          ? 'CUSTOM'
          : 'PRESET';

  const badgeClass = isCompiling
    ? 'border-[#22D3EE]/45 text-[#22D3EE] bg-[#22D3EE]/12 animate-pulse'
    : ruleSource === 'ai'
      ? 'border-[#22D3EE]/35 text-[#22D3EE] bg-[#22D3EE]/10'
      : ruleSource === 'fallback' || ruleSource === 'local-parser' || ruleSource === 'custom'
        ? 'border-[#F59E0B]/40 text-[#F59E0B] bg-[#F59E0B]/10'
        : 'border-white/[0.1] text-[#94A3B8] bg-white/[0.03]';

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-24px)] max-w-[780px]">
      {parseError && (
        <div className="mb-1.5 px-3 py-1.5 rounded-md bg-[#161B24]/95 border border-[#F43F5E]/40 text-[11px] font-mono text-[#F43F5E] flex items-center justify-between gap-2">
          <span className="truncate">{parseError}</span>
          {onClearError && (
            <button
              type="button"
              onClick={onClearError}
              className="shrink-0 text-[#94A3B8] hover:text-[#F1F5F9] text-[10px] uppercase"
            >
              Dismiss
            </button>
          )}
        </div>
      )}
      <div className="rounded-lg bg-[#0E1117]/95 border border-white/[0.1] backdrop-blur-sm overflow-hidden">
        {/* Row 1: AI Misconception Prompt Bar */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 px-3 h-10 border-b border-white/[0.07]"
        >
          <span
            className={`shrink-0 px-1.5 py-0.5 rounded-[3px] text-[9.5px] font-mono uppercase tracking-[0.05em] border ${badgeClass}`}
          >
            {sourceLabel}
          </span>

          <input
            type="text"
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              if (parseError) onClearError?.();
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Type a wrong rule you believe..."
            maxLength={300}
            className="flex-1 min-w-0 bg-transparent text-[12.5px] text-[#F1F5F9] placeholder-[#5B6577] focus:outline-none"
          />

          {/* Subtle one-click example pills when empty & unfocused on desktop */}
          {!prompt && !focused && (
            <div className="hidden lg:flex items-center gap-1 shrink-0">
              {EXAMPLE_PROMPTS.slice(0, 2).map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => onCompilePrompt(ex)}
                  className="px-2 py-0.5 rounded-[4px] text-[10.5px] text-[#94A3B8] hover:text-[#F1F5F9] bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] transition-colors whitespace-nowrap"
                >
                  {ex}
                </button>
              ))}
            </div>
          )}

          <button
            type="submit"
            disabled={!prompt.trim() || isCompiling}
            title="Compile misconception into dual simulation"
            className="shrink-0 h-7 w-7 flex items-center justify-center rounded-[4px] bg-[#161B24] hover:bg-white/10 disabled:opacity-40 border border-white/[0.1] text-[#F1F5F9] transition-colors"
          >
            {isCompiling ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#22D3EE]" strokeWidth={1.5} />
            ) : (
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            )}
          </button>
        </form>

        {/* Row 2: Transport + Interactive Timeline Scrubber */}
        <div className="flex items-center gap-2 px-3 h-10">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onTogglePlay}
              title={playing ? 'Pause (Space)' : 'Play (Space)'}
              className="h-7 w-7 flex items-center justify-center rounded-[4px] bg-[#161B24] hover:bg-white/10 border border-white/[0.1] text-[#F1F5F9] transition-colors"
            >
              {playing ? (
                <Pause className="w-3.5 h-3.5" strokeWidth={1.5} />
              ) : (
                <Play className="w-3.5 h-3.5 translate-x-[0.5px]" strokeWidth={1.5} />
              )}
            </button>
            <button
              type="button"
              onClick={onStepForward}
              title="Step forward (→)"
              className="h-7 w-7 flex items-center justify-center rounded-[4px] hover:bg-[#161B24] text-[#94A3B8] hover:text-[#F1F5F9] transition-colors"
            >
              <StepForward className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={onRestart}
              title="Restart (R)"
              className="h-7 w-7 flex items-center justify-center rounded-[4px] hover:bg-[#161B24] text-[#94A3B8] hover:text-[#F1F5F9] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>

          {/* Interactive Timeline Scrubber with Event Notches */}
          <div className="relative flex-1 flex items-center h-6 mx-1">
            <input
              type="range"
              min={0}
              max={1}
              step={0.002}
              value={playheadFraction}
              onChange={(e) => onScrub(Number.parseFloat(e.target.value))}
              aria-label="Simulation timeline scrubber"
              className="wu-slider relative z-10"
            />
            {events.map((ev, idx) => {
              const frac = Math.max(0, Math.min(1, ev.t / Math.max(0.1, duration)));
              return (
                <span
                  key={`${ev.label}-${idx}`}
                  title={`${ev.label}`}
                  className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[3px] h-2.5 rounded-full z-0"
                  style={{
                    left: `${frac * 100}%`,
                    backgroundColor:
                      ev.severity === 'critical'
                        ? '#F43F5E'
                        : ev.universe === 'wrong'
                          ? '#F59E0B'
                          : '#22D3EE',
                  }}
                />
              );
            })}
          </div>

          {/* Mono Clock + Speed Pill */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-mono tabular-nums text-[#94A3B8] whitespace-nowrap">
              <span className="text-[#F1F5F9]">{currentTime.toFixed(2)}s</span>
              <span className="hidden sm:inline text-[#5B6577]"> / {duration.toFixed(1)}s</span>
            </span>
            <button
              type="button"
              onClick={onCycleSpeed}
              title="Change playback speed"
              className="h-6 px-1.5 rounded-[4px] bg-[#161B24] hover:bg-white/10 border border-white/[0.08] text-[10.5px] font-mono tabular-nums text-[#F1F5F9] transition-colors"
            >
              {speed}×
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
