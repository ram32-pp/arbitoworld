'use client';

import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

interface DisclosuresModalProps {
  open: boolean;
  onClose: () => void;
}

export default function DisclosuresModal({ open, onClose }: DisclosuresModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] rounded-lg bg-[#0E1117] border border-white/[0.12] overflow-hidden"
          >
            <div className="h-12 px-4 border-b border-white/[0.08] flex items-center justify-between">
              <h2 className="text-[13.5px] font-medium text-[#F1F5F9] tracking-tight">
                Engineering &amp; Methodology Disclosures
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="h-7 w-7 flex items-center justify-center rounded-[4px] text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#161B24]"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-[12.5px] leading-[1.6] text-[#94A3B8] max-h-[75vh] overflow-y-auto wu-scroll">
              <section>
                <h3 className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#22D3EE] mb-1.5">
                  Core Architecture
                </h3>
                <p>
                  Both universes run simultaneously inside a headless TypeScript engine using a
                  fixed timestep (<code className="font-mono text-[#F1F5F9]">1/120s</code>) with a
                  delta clamp (<code className="font-mono text-[#F1F5F9]">0.05s</code>). Orbital
                  and projectile dynamics use 4th-order Runge-Kutta (RK4); 1D drag and friction
                  systems use symplectic Euler. Frame snapshots are buffered at 60Hz for instant
                  backward and forward timeline scrubbing.
                </p>
              </section>

              <section className="pt-3 border-t border-white/[0.07]">
                <h3 className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#F59E0B] mb-1.5">
                  Zero-eval() Safety Guarantee
                </h3>
                <p>
                  Natural-language misconceptions are never executed as code. There is zero{' '}
                  <code className="font-mono text-[#F1F5F9]">eval()</code> or{' '}
                  <code className="font-mono text-[#F1F5F9]">new Function()</code> anywhere in the
                  project. Every rule compiles strictly into a bounded, Zod-validated discriminated
                  union AST (<code className="font-mono text-[#F1F5F9]">UniverseRuleSchema</code>).
                </p>
              </section>

              <section className="pt-3 border-t border-white/[0.07]">
                <h3 className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#F1F5F9] mb-1.5">
                  AI &amp; Offline Fallback
                </h3>
                <p>
                  The <code className="font-mono text-[#F1F5F9]">/api/parse</code> route optionally
                  calls the Gemini REST API (model configurable via{' '}
                  <code className="font-mono text-[#F1F5F9]">GEMINI_MODEL</code>, defaulting to{' '}
                  <code className="font-mono text-[#F1F5F9]">gemini-2.5-flash</code>) with a 6s
                  timeout and strict Zod verification. When{' '}
                  <code className="font-mono text-[#F1F5F9]">GEMINI_API_KEY</code> is absent or
                  unavailable, compilation seamlessly falls back to a deterministic local parser
                  so the lab works 100% offline.
                </p>
              </section>

              <section className="pt-3 border-t border-white/[0.07]">
                <h3 className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#F1F5F9] mb-1.5">
                  Keyboard Shortcuts
                </h3>
                <div className="grid grid-cols-2 gap-y-1.5 gap-x-4 font-mono text-[11px]">
                  <div className="flex justify-between">
                    <span>Play / Pause</span>
                    <kbd className="text-[#F1F5F9]">Space</kbd>
                  </div>
                  <div className="flex justify-between">
                    <span>Restart</span>
                    <kbd className="text-[#F1F5F9]">R</kbd>
                  </div>
                  <div className="flex justify-between">
                    <span>Toggle Overlay</span>
                    <kbd className="text-[#F1F5F9]">O</kbd>
                  </div>
                  <div className="flex justify-between">
                    <span>Blind Mode</span>
                    <kbd className="text-[#F1F5F9]">B</kbd>
                  </div>
                  <div className="flex justify-between">
                    <span>Inspector</span>
                    <kbd className="text-[#F1F5F9]">I</kbd>
                  </div>
                  <div className="flex justify-between">
                    <span>Step Frame</span>
                    <kbd className="text-[#F1F5F9]">← / →</kbd>
                  </div>
                </div>
              </section>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
