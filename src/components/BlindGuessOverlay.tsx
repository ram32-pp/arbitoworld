'use client';

import { ArrowRight, CheckCircle2, XCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

interface BlindGuessOverlayProps {
  visible: boolean;
  revealed: boolean;
  guessedSide: 'A' | 'B' | null;
  blindSwap: boolean;
  streak: number;
  ahaInsight: string;
  realityEquation: string;
  wrongEquation: string;
  onGuess: (side: 'A' | 'B') => void;
  onNextRound: () => void;
}

export default function BlindGuessOverlay({
  visible,
  revealed,
  guessedSide,
  blindSwap,
  streak,
  ahaInsight,
  realityEquation,
  wrongEquation,
  onGuess,
  onNextRound,
}: BlindGuessOverlayProps) {
  if (!visible) return null;

  const realSide: 'A' | 'B' = blindSwap ? 'B' : 'A';
  const isCorrect = guessedSide === realSide;

  return (
    <div className="pointer-events-none absolute top-[48px] left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 px-4 w-full max-w-[540px]">
      {!revealed ? (
        <div className="pointer-events-auto flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0E1117]/95 border border-white/[0.12]">
          <span className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#94A3B8] mr-1">
            Which is real?
          </span>
          <button
            type="button"
            onClick={() => onGuess('A')}
            className="h-7 px-3 rounded-[4px] bg-[#161B24] hover:bg-white/10 border border-white/[0.14] text-[12px] font-mono text-[#F1F5F9] transition-colors"
          >
            A is Real
          </button>
          <button
            type="button"
            onClick={() => onGuess('B')}
            className="h-7 px-3 rounded-[4px] bg-[#161B24] hover:bg-white/10 border border-white/[0.14] text-[12px] font-mono text-[#F1F5F9] transition-colors"
          >
            B is Real
          </button>
          {streak > 0 && (
            <span className="ml-1.5 text-[11px] font-mono tabular-nums text-[#22D3EE]">
              {streak} streak
            </span>
          )}
        </div>
      ) : (
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="pointer-events-auto w-full rounded-lg bg-[#0E1117]/95 border border-white/[0.14] p-3.5"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                {isCorrect ? (
                  <CheckCircle2 className="w-4 h-4 text-[#22D3EE]" strokeWidth={1.5} />
                ) : (
                  <XCircle className="w-4 h-4 text-[#F43F5E]" strokeWidth={1.5} />
                )}
                <span className="text-[13px] font-medium text-[#F1F5F9]">
                  {isCorrect
                    ? `Correct — Universe ${realSide} obeys actual physics.`
                    : `Fooled — Universe ${realSide} is actual reality.`}
                </span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
                Streak: {streak}
              </span>
            </div>
            <p className="text-[12px] leading-[1.55] text-[#94A3B8] mb-2.5">
              {ahaInsight}
            </p>
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/[0.08]">
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                <span className="text-[#22D3EE]">Real: {realityEquation}</span>
                <span className="text-[#F59E0B]">Myth: {wrongEquation}</span>
              </div>
              <button
                type="button"
                onClick={onNextRound}
                className="shrink-0 h-7 px-2.5 rounded-[4px] bg-[#161B24] hover:bg-white/10 border border-white/[0.14] text-[11.5px] font-medium text-[#F1F5F9] flex items-center gap-1 transition-colors"
              >
                Next
                <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
              </button>
            </div>
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}
