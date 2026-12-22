'use client';

import { useEffect, useMemo, useState } from 'react';
import { HelpCircle, Layers, Search, Shuffle, Volume2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { HISTORICAL_PRESETS, SCENARIO_LIST } from '@/scenarios';
import type { ScenarioId, UniverseRule, ViewMode } from '@/schema/ruleSchema';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onSelectScenario: (id: ScenarioId) => void;
  onSelectPreset: (rule: UniverseRule) => void;
  onChangeMode: (mode: ViewMode) => void;
  onToggleMute: () => void;
  onOpenDisclosures: () => void;
}

export default function CommandPalette({
  open,
  onClose,
  onSelectScenario,
  onSelectPreset,
  onChangeMode,
  onToggleMute,
  onOpenDisclosures,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const filteredScenarios = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SCENARIO_LIST;
    return SCENARIO_LIST.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.id.includes(q)
    );
  }, [query]);

  const filteredPresets = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return HISTORICAL_PRESETS;
    return HISTORICAL_PRESETS.filter(
      (p) =>
        p.label.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.era.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/68 flex items-start justify-center pt-[12vh] px-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -6 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] rounded-lg bg-[#0E1117] border border-white/[0.14] overflow-hidden"
          >
            <div className="h-11 px-3.5 border-b border-white/[0.08] flex items-center gap-2.5">
              <Search className="w-4 h-4 text-[#5B6577] shrink-0" strokeWidth={1.5} />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to scenario, misconception, or command..."
                className="flex-1 bg-transparent text-[13px] text-[#F1F5F9] placeholder-[#5B6577] focus:outline-none"
              />
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono text-[#94A3B8] bg-white/[0.04] border border-white/[0.08] rounded-[3px]">
                ESC
              </kbd>
            </div>

            <div className="max-h-[60vh] overflow-y-auto wu-scroll p-2 space-y-3">
              {filteredScenarios.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-[0.06em] text-[#5B6577]">
                    Physics Labs
                  </div>
                  <div className="space-y-0.5">
                    {filteredScenarios.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          onSelectScenario(s.id);
                          onClose();
                        }}
                        className="w-full px-2.5 py-2 rounded-[5px] hover:bg-[#161B24] flex items-center justify-between text-left transition-colors"
                      >
                        <div>
                          <div className="text-[12.5px] font-medium text-[#F1F5F9]">
                            {s.title}
                          </div>
                          <div className="text-[11px] text-[#94A3B8]">{s.subtitle}</div>
                        </div>
                        <span className="text-[10px] font-mono uppercase text-[#5B6577]">
                          {s.id}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {filteredPresets.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-[0.06em] text-[#5B6577]">
                    Historical Misconceptions
                  </div>
                  <div className="space-y-0.5">
                    {filteredPresets.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onSelectPreset(p.rule);
                          onClose();
                        }}
                        className="w-full px-2.5 py-2 rounded-[5px] hover:bg-[#161B24] flex items-center justify-between gap-2 text-left transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-medium text-[#F1F5F9] truncate">
                            {p.label}
                          </div>
                          <div className="text-[11px] text-[#94A3B8] truncate">{p.summary}</div>
                        </div>
                        <span className="shrink-0 text-[10px] font-mono text-[#F59E0B]">
                          {p.era}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-white/[0.06]">
                <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-[0.06em] text-[#5B6577]">
                  Quick Actions
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeMode('overlay');
                      onClose();
                    }}
                    className="px-2.5 py-1.5 rounded-[5px] hover:bg-[#161B24] flex items-center gap-2 text-[12px] text-[#94A3B8] hover:text-[#F1F5F9]"
                  >
                    <Layers className="w-3.5 h-3.5" strokeWidth={1.5} />
                    Overlay Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeMode('blind');
                      onClose();
                    }}
                    className="px-2.5 py-1.5 rounded-[5px] hover:bg-[#161B24] flex items-center gap-2 text-[12px] text-[#94A3B8] hover:text-[#F1F5F9]"
                  >
                    <Shuffle className="w-3.5 h-3.5" strokeWidth={1.5} />
                    Blind Guess Quiz
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleMute();
                      onClose();
                    }}
                    className="px-2.5 py-1.5 rounded-[5px] hover:bg-[#161B24] flex items-center gap-2 text-[12px] text-[#94A3B8] hover:text-[#F1F5F9]"
                  >
                    <Volume2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    Toggle Audio
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenDisclosures();
                      onClose();
                    }}
                    className="px-2.5 py-1.5 rounded-[5px] hover:bg-[#161B24] flex items-center gap-2 text-[12px] text-[#94A3B8] hover:text-[#F1F5F9]"
                  >
                    <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
                    Disclosures
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
