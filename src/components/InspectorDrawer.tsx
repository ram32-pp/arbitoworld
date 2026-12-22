'use client';

import { useState } from 'react';
import { Check, Copy, RotateCcw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { ScenarioDefinition, ScenarioTelemetry } from '@/scenarios/types';
import {
  getWrongRuleColor,
  type UniverseRule,
  type VisualOptions,
} from '@/schema/ruleSchema';

interface InspectorDrawerProps {
  open: boolean;
  onClose: () => void;
  scenario: ScenarioDefinition;
  rule: UniverseRule;
  telemetry: ScenarioTelemetry;
  visuals: VisualOptions;
  onUpdateParam: (key: string, value: number | boolean | string) => void;
  onUpdateVisuals: (patch: Partial<VisualOptions>) => void;
  onResetDefaults: () => void;
}

type TabId = 'controls' | 'physics' | 'ast';

export default function InspectorDrawer({
  open,
  onClose,
  scenario,
  rule,
  telemetry,
  visuals,
  onUpdateParam,
  onUpdateVisuals,
  onResetDefaults,
}: InspectorDrawerProps) {
  const [tab, setTab] = useState<TabId>('controls');
  const [copied, setCopied] = useState(false);

  const paramsObj = rule.params as unknown as Record<string, number | boolean | string>;
  const wrongColor = getWrongRuleColor(telemetry.divergencePct);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(rule, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: 340, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 340, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 38 }}
          className="fixed top-[52px] right-0 bottom-0 z-40 w-full sm:w-[340px] bg-[#0E1117] border-l border-white/[0.08] flex flex-col"
        >
          {/* Drawer Header */}
          <div className="h-11 px-4 border-b border-white/[0.08] flex items-center justify-between shrink-0">
            <span className="text-[12px] font-mono uppercase tracking-[0.06em] text-[#F1F5F9]">
              Inspector
            </span>
            <button
              type="button"
              onClick={onClose}
              title="Close inspector (I)"
              className="h-7 w-7 flex items-center justify-center rounded-[4px] text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#161B24]"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>

          {/* Tabs */}
          <div className="px-3 pt-2.5 pb-2 border-b border-white/[0.08] flex items-center gap-1 shrink-0">
            {([
              ['controls', 'Controls'],
              ['physics', 'Physics & Why'],
              ['ast', 'Rule AST'],
            ] as [TabId, string][]).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex-1 h-7 rounded-[4px] text-[11.5px] font-medium transition-colors border ${
                  tab === id
                    ? 'bg-[#161B24] border-white/[0.12] text-[#F1F5F9]'
                    : 'bg-transparent border-transparent text-[#94A3B8] hover:text-[#F1F5F9]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto wu-scroll p-4 space-y-5">
            {tab === 'controls' && (
              <>
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#5B6577]">
                      Parameters
                    </span>
                    <button
                      type="button"
                      onClick={onResetDefaults}
                      className="inline-flex items-center gap-1 text-[10.5px] font-mono text-[#94A3B8] hover:text-[#F1F5F9]"
                    >
                      <RotateCcw className="w-3 h-3" strokeWidth={1.5} />
                      Reset
                    </button>
                  </div>

                  {scenario.controls.map((ctrl) => {
                    const val = paramsObj[ctrl.key];
                    if (ctrl.type === 'boolean') {
                      const checked = Boolean(val);
                      return (
                        <div key={ctrl.key} className="flex items-center justify-between py-1">
                          <span className="text-[12.5px] text-[#94A3B8]">{ctrl.label}</span>
                          <button
                            type="button"
                            onClick={() => onUpdateParam(ctrl.key, !checked)}
                            className={`h-6 px-2.5 rounded-[4px] text-[11px] font-mono border transition-colors ${
                              checked
                                ? 'bg-[#22D3EE]/15 border-[#22D3EE]/40 text-[#22D3EE]'
                                : 'bg-[#161B24] border-white/[0.1] text-[#94A3B8]'
                            }`}
                          >
                            {checked ? 'ON' : 'OFF'}
                          </button>
                        </div>
                      );
                    }
                    if (ctrl.type === 'select' && ctrl.options) {
                      return (
                        <div key={ctrl.key} className="space-y-1.5">
                          <label className="block text-[12px] text-[#94A3B8]">{ctrl.label}</label>
                          <select
                            value={String(val ?? '')}
                            onChange={(e) => onUpdateParam(ctrl.key, e.target.value)}
                            className="w-full h-8 px-2.5 rounded-[5px] bg-[#161B24] border border-white/[0.1] text-[12px] text-[#F1F5F9] focus:outline-none focus:border-white/[0.24]"
                          >
                            {ctrl.options.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    }
                    const num = typeof val === 'number' ? val : ctrl.min;
                    return (
                      <div key={ctrl.key} className="space-y-1">
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="text-[#94A3B8]">{ctrl.label}</span>
                          <span
                            className="font-mono tabular-nums"
                            style={{ color: ctrl.amber ? '#F59E0B' : '#F1F5F9' }}
                          >
                            {num.toFixed(ctrl.step < 0.1 ? 2 : ctrl.step < 1 ? 1 : 0)}
                            {ctrl.unit}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={ctrl.min}
                          max={ctrl.max}
                          step={ctrl.step}
                          value={num}
                          onChange={(e) =>
                            onUpdateParam(ctrl.key, Number.parseFloat(e.target.value))
                          }
                          className={`wu-slider ${ctrl.amber ? 'wu-slider-amber' : ''}`}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
                  <span className="block text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#5B6577]">
                    Canvas Overlays
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      ['showVectors', 'Vectors'],
                      ['showStrobe', 'Strobe Ghosts'],
                      ['showTrails', 'Trails'],
                      ['showGrid', 'Grid'],
                    ] as [keyof VisualOptions, string][]).map(([k, label]) => {
                      const active = visuals[k];
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => onUpdateVisuals({ [k]: !active })}
                          className={`h-8 px-2.5 rounded-[5px] border text-[11.5px] font-medium transition-colors ${
                            active
                              ? 'bg-[#161B24] border-white/[0.16] text-[#F1F5F9]'
                              : 'bg-transparent border-white/[0.06] text-[#5B6577] hover:text-[#94A3B8]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {tab === 'physics' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <span className="block text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#5B6577]">
                    Equation Diff
                  </span>
                  <div className="rounded-md bg-[#08090C] border border-white/[0.08] p-3 space-y-2 font-mono text-[11.5px]">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[#5B6577] uppercase text-[9.5px] pt-0.5">Real</span>
                      <span className="text-[#22D3EE] text-right">{rule.realityEquation}</span>
                    </div>
                    <div className="border-t border-white/[0.06] pt-2 flex items-start justify-between gap-2">
                      <span className="text-[#5B6577] uppercase text-[9.5px] pt-0.5">Myth</span>
                      <span className="text-right" style={{ color: wrongColor }}>
                        {rule.wrongEquation}
                      </span>
                    </div>
                    <div className="pt-1 text-[10px] text-[#94A3B8] border-t border-white/[0.06]">
                      Broken term: <span className="text-[#F59E0B]">{rule.diffHighlight}</span>
                    </div>
                    {rule.assumption && (
                      <div className="pt-1 text-[10px] text-[#CBD5E1] border-t border-white/[0.06]">
                        {rule.assumption}
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Telemetry Readouts */}
                <div className="space-y-1.5">
                  <span className="block text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#5B6577]">
                    Live Telemetry
                  </span>
                  <div className="rounded-md bg-[#08090C] border border-white/[0.08] divide-y divide-white/[0.06]">
                    {telemetry.readouts.map((r) => (
                      <div
                        key={r.label}
                        className="px-3 py-2 flex items-center justify-between text-[11.5px] font-mono tabular-nums"
                      >
                        <span className="text-[#94A3B8]">{r.label}</span>
                        <div className="flex items-center gap-3">
                          <span className="text-[#22D3EE]">{r.realityValue}</span>
                          <span className="text-[#F59E0B]">{r.wrongValue}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Divergence Sparkline */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10.5px] font-mono">
                    <span className="uppercase tracking-[0.06em] text-[#5B6577]">
                      Divergence Trace
                    </span>
                    <span className="tabular-nums" style={{ color: wrongColor }}>
                      {telemetry.divergencePct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="rounded-md bg-[#08090C] border border-white/[0.08] p-2">
                    <Sparkline data={telemetry.sparkline} color={wrongColor} />
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/[0.08]">
                  <span className="block text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#5B6577]">
                    Why Humans Believe This
                  </span>
                  <p className="text-[12.5px] leading-[1.6] text-[#94A3B8]">{rule.ahaInsight}</p>
                </div>
              </div>
            )}

            {tab === 'ast' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-[4px] bg-[#22D3EE]/10 border border-[#22D3EE]/30 text-[10px] font-mono text-[#22D3EE]">
                    0 eval() · Zod Validated
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="h-7 px-2.5 rounded-[4px] bg-[#161B24] hover:bg-white/10 border border-white/[0.1] text-[11px] font-mono text-[#F1F5F9] inline-flex items-center gap-1"
                  >
                    {copied ? (
                      <Check className="w-3 h-3 text-[#22D3EE]" strokeWidth={1.5} />
                    ) : (
                      <Copy className="w-3 h-3" strokeWidth={1.5} />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="rounded-md bg-[#08090C] border border-white/[0.08] p-3 text-[10.5px] leading-[1.55] font-mono text-[#94A3B8] overflow-x-auto wu-scroll">
                  {JSON.stringify(rule, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function Sparkline({ data, color }: { data: number[]; color: string }) {
  const w = 276;
  const h = 54;
  const pts = data.length > 1 ? data : [0, 0];
  const d = pts
    .map((val, i) => {
      const x = (i / Math.max(1, pts.length - 1)) * w;
      const y = h - 4 - (Math.max(0, Math.min(100, val)) / 100) * (h - 8);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} className="block overflow-visible">
      <line x1="0" y1={h * 0.4} x2={w} y2={h * 0.4} stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
      <path d={d} fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
