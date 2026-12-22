'use client';

import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  PanelRight,
  RotateCcw,
  Search,
  Share2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { motion } from 'framer-motion';
import type { ViewMode } from '@/schema/ruleSchema';

interface TopBarProps {
  scenarioTitle: string;
  viewMode: ViewMode;
  muted: boolean;
  inspectorOpen: boolean;
  onPrevScenario: () => void;
  onNextScenario: () => void;
  onOpenPalette: () => void;
  onChangeMode: (mode: ViewMode) => void;
  onToggleMute: () => void;
  onRestart: () => void;
  onShare: () => void;
  onToggleInspector: () => void;
  onOpenDisclosures: () => void;
}

const MODES: { id: ViewMode; label: string }[] = [
  { id: 'split', label: 'Split' },
  { id: 'overlay', label: 'Overlay' },
  { id: 'blind', label: 'Blind' },
];

export default function TopBar({
  scenarioTitle,
  viewMode,
  muted,
  inspectorOpen,
  onPrevScenario,
  onNextScenario,
  onOpenPalette,
  onChangeMode,
  onToggleMute,
  onRestart,
  onShare,
  onToggleInspector,
  onOpenDisclosures,
}: TopBarProps) {
  return (
    <header className="h-[52px] shrink-0 w-full bg-[#08090C] border-b border-white/[0.08] px-3 sm:px-4 flex items-center justify-between gap-2 z-30 select-none">
      {/* Left: Brand Mark */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-6 h-6 flex items-center justify-center shrink-0">
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2.5 14.5C6.5 14.5 9.5 6.5 17.5 4.5"
              stroke="#22D3EE"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <path
              d="M2.5 14.5C8 14.5 12 12 17.5 15.5"
              stroke="#F59E0B"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <circle cx="2.5" cy="14.5" r="1.75" fill="#F1F5F9" />
          </svg>
        </div>
        <span className="text-[14px] font-medium tracking-[-0.015em] text-[#F1F5F9] truncate hidden sm:inline">
          Wrong-Universe
        </span>
      </div>

      {/* Center: Scenario Switcher Pill */}
      <div className="flex items-center gap-0.5 bg-[#0E1117] border border-white/[0.08] rounded-md p-0.5 max-w-[260px] sm:max-w-[340px]">
        <button
          type="button"
          onClick={onPrevScenario}
          title="Previous scenario"
          className="h-7 w-7 flex items-center justify-center rounded-[4px] text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#161B24] transition-colors shrink-0"
        >
          <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={onOpenPalette}
          className="h-7 px-2.5 flex items-center gap-2 rounded-[4px] hover:bg-[#161B24] transition-colors min-w-0"
          title="Open scenario palette (⌘K)"
        >
          <Search className="w-3 h-3 text-[#5B6577] shrink-0 hidden sm:block" strokeWidth={1.5} />
          <span className="text-[12.5px] font-medium text-[#F1F5F9] truncate">
            {scenarioTitle}
          </span>
          <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-[#94A3B8] bg-white/[0.05] border border-white/[0.08] rounded-[3px] shrink-0">
            ⌘K
          </kbd>
        </button>
        <button
          type="button"
          onClick={onNextScenario}
          title="Next scenario"
          className="h-7 w-7 flex items-center justify-center rounded-[4px] text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#161B24] transition-colors shrink-0"
        >
          <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </div>

      {/* Right: Mode Switcher + Instrument Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div
          className="flex items-center bg-[#0E1117] border border-white/[0.08] rounded-md p-0.5"
          role="tablist"
          aria-label="View mode"
        >
          {MODES.map((m) => {
            const active = viewMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeMode(m.id)}
                className={`relative h-7 px-2 sm:px-2.5 text-[12px] font-medium rounded-[4px] transition-colors ${
                  active ? 'text-[#F1F5F9]' : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="viewModePill"
                    transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                    className="absolute inset-0 bg-[#161B24] border border-white/[0.12] rounded-[4px]"
                  />
                )}
                <span className="relative z-10">{m.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          title={muted ? 'Unmute instrument audio' : 'Mute instrument audio'}
          className="hidden sm:flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#161B24] hover:border-white/[0.08] transition-colors"
        >
          {muted ? (
            <VolumeX className="w-4 h-4" strokeWidth={1.5} />
          ) : (
            <Volume2 className="w-4 h-4 text-[#22D3EE]" strokeWidth={1.5} />
          )}
        </button>

        <button
          type="button"
          onClick={onRestart}
          title="Restart simulation (R)"
          className="hidden md:flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#161B24] hover:border-white/[0.08] transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>

        <button
          type="button"
          onClick={onShare}
          title="Copy shareable link"
          className="hidden sm:flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#161B24] hover:border-white/[0.08] transition-colors"
        >
          <Share2 className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>

        <button
          type="button"
          onClick={onToggleInspector}
          title="Toggle inspector drawer (I)"
          className={`h-8 px-2.5 flex items-center gap-1.5 rounded-md border text-[12px] font-medium transition-colors ${
            inspectorOpen
              ? 'bg-[#161B24] border-white/[0.18] text-[#F1F5F9]'
              : 'bg-[#0E1117] border-white/[0.08] text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#161B24]'
          }`}
        >
          <PanelRight className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span className="hidden lg:inline">Inspect</span>
        </button>

        <button
          type="button"
          onClick={onOpenDisclosures}
          title="Engineering notes & disclosures"
          className="hidden sm:flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#161B24] hover:border-white/[0.08] transition-colors"
        >
          <HelpCircle className="w-4 h-4" strokeWidth={1.5} />
        </button>

        <Link
          href="/world"
          className="h-8 px-2.5 flex items-center rounded-md bg-[#22D3EE]/12 hover:bg-[#22D3EE]/20 border border-[#22D3EE]/35 text-[11.5px] font-medium text-[#22D3EE] transition-colors whitespace-nowrap"
        >
          Enter 3D World →
        </Link>
      </div>
    </header>
  );
}
