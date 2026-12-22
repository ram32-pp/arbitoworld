'use client';

import type { ReactNode } from 'react';
import { getWrongRuleColor, type ViewMode } from '@/schema/ruleSchema';

interface StageViewportProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  viewMode: ViewMode;
  blindSwap: boolean;
  blindRevealed: boolean;
  divergencePct: number;
  realityEquation: string;
  wrongEquation: string;
  wrongDisplayName: string;
  assumption?: string;
  children?: ReactNode;
}

export default function StageViewport({
  canvasRef,
  viewMode,
  blindSwap,
  blindRevealed,
  divergencePct,
  realityEquation,
  wrongEquation,
  wrongDisplayName,
  assumption,
  children,
}: StageViewportProps) {
  const isBlindHidden = viewMode === 'blind' && !blindRevealed;
  const wrongColor = getWrongRuleColor(divergencePct);

  const leftIsReality = !(viewMode === 'blind' && blindSwap);

  return (
    <div className="relative flex-1 w-full min-h-[68vh] bg-[#08090C] overflow-hidden select-none">
      {/* Live high-DPI canvas */}
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Top corner semantic identity HUD tags */}
      {viewMode === 'overlay' ? (
        <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#0E1117]/88 border border-white/[0.08] text-[10.5px] font-mono tracking-[0.06em] uppercase text-[#F1F5F9]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#22D3EE]" />
              Actual Reality
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#0E1117]/88 border border-white/[0.08] text-[10.5px] font-mono tracking-[0.06em] uppercase text-[#F1F5F9]">
              <span
                className="w-1.5 h-1.5 rounded-full transition-colors duration-150"
                style={{ backgroundColor: wrongColor }}
              />
              {wrongDisplayName}
            </span>
          </div>
          <DivergencePill pct={divergencePct} color={wrongColor} />
        </div>
      ) : (
        <>
          {/* Left / Top pane tag */}
          <div className="pointer-events-none absolute top-3 left-3 z-10">
            {isBlindHidden ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#0E1117]/88 border border-white/[0.08] text-[10.5px] font-mono tracking-[0.06em] uppercase text-[#CBD5E1]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#94A3B8]" />
                Universe A
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#0E1117]/88 border border-white/[0.08] text-[10.5px] font-mono tracking-[0.06em] uppercase text-[#F1F5F9]">
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{
                    backgroundColor: leftIsReality ? '#22D3EE' : wrongColor,
                  }}
                />
                {leftIsReality ? 'Actual Reality' : 'Your Rule'}
              </span>
            )}
          </div>

          {/* Right pane tag + live Divergence readout */}
          <div className="pointer-events-none absolute top-3 right-3 sm:left-[calc(50%+12px)] z-10 flex items-center justify-between gap-2">
            {isBlindHidden ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#0E1117]/88 border border-white/[0.08] text-[10.5px] font-mono tracking-[0.06em] uppercase text-[#CBD5E1]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#94A3B8]" />
                Universe B
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#0E1117]/88 border border-white/[0.08] text-[10.5px] font-mono tracking-[0.06em] uppercase text-[#F1F5F9]">
                <span
                  className="w-1.5 h-1.5 rounded-full transition-colors duration-150"
                  style={{
                    backgroundColor: leftIsReality ? wrongColor : '#22D3EE',
                  }}
                />
                {leftIsReality ? 'Your Rule' : 'Actual Reality'}
              </span>
            )}
          </div>

          {!isBlindHidden && (
            <div className="pointer-events-none hidden sm:block absolute top-3 right-3 z-10">
              <DivergencePill pct={divergencePct} color={wrongColor} />
            </div>
          )}

          {/* Subtle bottom corner compact equation readouts (above CommandDock) */}
          {!isBlindHidden && (
            <>
              <div className="pointer-events-none hidden md:flex flex-col items-start gap-1 absolute bottom-[112px] left-4 z-10 max-w-[46%]">
                <span
                  className="text-[11px] font-mono tracking-tight px-2 py-0.5 rounded-[4px] bg-[#08090C]/82 border border-white/[0.06]"
                  style={{ color: leftIsReality ? '#22D3EE' : wrongColor }}
                >
                  {leftIsReality ? realityEquation : wrongEquation}
                </span>
                {!leftIsReality && assumption && (
                  <span className="text-[10px] font-mono text-[#94A3B8] px-2 py-0.5 rounded-[4px] bg-[#08090C]/82 border border-white/[0.05] truncate max-w-full">
                    {assumption}
                  </span>
                )}
              </div>
              <div className="pointer-events-none hidden md:flex flex-col items-start gap-1 absolute bottom-[112px] left-[calc(50%+16px)] z-10 max-w-[46%]">
                <span
                  className="text-[11px] font-mono tracking-tight px-2 py-0.5 rounded-[4px] bg-[#08090C]/82 border border-white/[0.06]"
                  style={{ color: leftIsReality ? wrongColor : '#22D3EE' }}
                >
                  {leftIsReality ? wrongEquation : realityEquation}
                </span>
                {leftIsReality && assumption && (
                  <span className="text-[10px] font-mono text-[#94A3B8] px-2 py-0.5 rounded-[4px] bg-[#08090C]/82 border border-white/[0.05] truncate max-w-full">
                    {assumption}
                  </span>
                )}
              </div>
            </>
          )}
        </>
      )}

      {children}
    </div>
  );
}

function DivergencePill({ pct, color }: { pct: number; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#0E1117]/88 border border-white/[0.08] text-[10.5px] font-mono tracking-[0.04em] tabular-nums">
      <span className="text-[#94A3B8]">Δ DIVERGENCE</span>
      <span style={{ color }} className="font-medium transition-colors duration-150">
        {pct.toFixed(0)}%
      </span>
    </span>
  );
}
