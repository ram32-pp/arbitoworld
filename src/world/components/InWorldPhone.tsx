'use client';

import Link from 'next/link';
import { ExternalLink, MapPin, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { worldAudio } from '@/world/audio';
import { useWorldStore, type QualityPreset } from '@/world/store';
import { encodeShareHash } from '@/schema/ruleSchema';

const FAST_TRAVEL_PINS = [
  { id: 'pier', label: 'Pier Cannon', desc: 'West Seawall · Projectile', x: -34, z: -2 },
  { id: 'pendulum', label: 'Twin Pendulum', desc: 'Plaza · Butterfly Effect', x: 4, z: -4 },
  { id: 'gantry', label: 'Drop Gantry', desc: 'Plaza North · Free Fall', x: -13.5, z: -18 },
  { id: 'braking', label: 'Braking Blvd', desc: 'Harbor Blvd · v² Zone', x: -4, z: 24 },
  { id: 'observatory', label: 'Observatory', desc: 'East Hill · Sky Orrery', x: 52, z: -6 },
];

export default function InWorldPhone() {
  const open = useWorldStore((s) => s.phoneOpen);
  const tab = useWorldStore((s) => s.phoneTab);
  const rule = useWorldStore((s) => s.rule);
  const journal = useWorldStore((s) => s.journal);
  const quality = useWorldStore((s) => s.quality);
  const reducedMotion = useWorldStore((s) => s.reducedMotion);
  const audioMuted = useWorldStore((s) => s.audioMuted);
  const audioVolume = useWorldStore((s) => s.audioVolume);

  if (!open) return null;

  const exportHash = encodeShareHash({ v: 1, mode: 'split', rule });

  return (
    <div className="fixed right-4 top-[62px] bottom-[96px] w-[300px] z-40 rounded-xl bg-[#0E1117]/96 border border-white/[0.14] flex flex-col overflow-hidden backdrop-blur-md select-none">
      {/* Header */}
      <div className="h-11 px-3.5 border-b border-white/[0.08] flex items-center justify-between shrink-0">
        <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#F1F5F9]">
          Meridian Field Unit
        </span>
        <button
          type="button"
          onClick={() => useWorldStore.getState().setPhoneOpen(false)}
          className="h-7 w-7 flex items-center justify-center rounded-[4px] text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#161B24]"
          title="Close (Tab)"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </div>

      {/* Tabs */}
      <div className="px-2.5 py-2 border-b border-white/[0.07] grid grid-cols-3 gap-1 shrink-0">
        {(['map', 'journal', 'settings'] as const).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => useWorldStore.getState().setPhoneTab(id)}
            className={`h-7 rounded-[4px] text-[11px] font-medium capitalize border transition-colors ${
              tab === id
                ? 'bg-[#161B24] border-white/[0.14] text-[#F1F5F9]'
                : 'border-transparent text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
          >
            {id}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto wu-scroll p-3 space-y-2.5">
        {tab === 'map' && (
          <>
            <div className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#5B6577] px-1">
              Fast Travel Pins
            </div>
            {FAST_TRAVEL_PINS.map((pin) => (
              <button
                key={pin.id}
                type="button"
                onClick={() => {
                  useWorldStore.getState().teleportTo(pin.x, pin.z);
                  useWorldStore.getState().showToast(`Fast traveled to ${pin.label}`);
                }}
                className="w-full p-2.5 rounded-md bg-[#08090C] hover:bg-[#161B24] border border-white/[0.08] flex items-center justify-between text-left transition-colors"
              >
                <div>
                  <div className="text-[12px] font-medium text-[#F1F5F9]">{pin.label}</div>
                  <div className="text-[10.5px] font-mono text-[#94A3B8]">{pin.desc}</div>
                </div>
                <MapPin className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" strokeWidth={1.5} />
              </button>
            ))}
          </>
        )}

        {tab === 'journal' && (
          <div className="space-y-2">
            {journal.map((entry) => (
              <div
                key={entry.id}
                className="p-2.5 rounded-md bg-[#08090C] border border-white/[0.08] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-medium text-[#F1F5F9] truncate">
                    {entry.title}
                  </span>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded-[3px] text-[8.5px] font-mono border ${
                      entry.tag === 'ESTABLISHED'
                        ? 'border-[#22D3EE]/40 text-[#22D3EE] bg-[#22D3EE]/10'
                        : entry.tag === 'HYPOTHESIS'
                          ? 'border-[#F43F5E]/40 text-[#F43F5E] bg-[#F43F5E]/10'
                          : 'border-[#F59E0B]/40 text-[#F59E0B] bg-[#F59E0B]/10'
                    }`}
                  >
                    {entry.tag}
                  </span>
                </div>
                <p className="text-[11px] leading-[1.45] text-[#94A3B8]">{entry.note}</p>
                {entry.prediction && (
                  <p className="text-[10px] font-mono text-[#22D3EE]">
                    Your prediction: {entry.prediction}
                  </p>
                )}
                {entry.assumption && (
                  <p className="text-[10px] font-mono text-[#5B6577]">{entry.assumption}</p>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'settings' && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#5B6577]">
                Graphics Quality
              </span>
              <div className="grid grid-cols-3 gap-1">
                {(['low', 'balanced', 'high'] as QualityPreset[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => useWorldStore.getState().setQuality(q)}
                    className={`h-7 rounded-[4px] text-[11px] font-medium capitalize border ${
                      quality === q
                        ? 'bg-[#161B24] border-[#22D3EE]/45 text-[#22D3EE]'
                        : 'bg-[#08090C] border-white/[0.08] text-[#94A3B8]'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between py-1 border-t border-white/[0.07]">
              <span className="text-[12px] text-[#94A3B8]">Reduced Motion</span>
              <button
                type="button"
                onClick={() => useWorldStore.getState().setReducedMotion(!reducedMotion)}
                className={`h-6 px-2.5 rounded-[4px] text-[10.5px] font-mono border ${
                  reducedMotion
                    ? 'bg-[#22D3EE]/15 border-[#22D3EE]/40 text-[#22D3EE]'
                    : 'bg-[#161B24] border-white/[0.1] text-[#94A3B8]'
                }`}
              >
                {reducedMotion ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="space-y-2 pt-2 border-t border-white/[0.07]">
              <div className="flex items-center justify-between">
                <span className="text-[12px] text-[#94A3B8]">Procedural Audio</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = !audioMuted;
                    useWorldStore.getState().toggleAudioMuted();
                    worldAudio.setMuted(next);
                  }}
                  className="h-7 px-2 rounded-[4px] bg-[#161B24] border border-white/[0.1] text-[#F1F5F9] inline-flex items-center gap-1 text-[11px] font-mono"
                >
                  {audioMuted ? (
                    <VolumeX className="w-3.5 h-3.5 text-[#94A3B8]" strokeWidth={1.5} />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-[#22D3EE]" strokeWidth={1.5} />
                  )}
                  {audioMuted ? 'Muted' : 'On'}
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audioVolume}
                onChange={(e) => {
                  const v = Number.parseFloat(e.target.value);
                  useWorldStore.getState().setAudioVolume(v);
                  worldAudio.setVolume(v);
                }}
                className="wu-slider"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                useWorldStore.getState().triggerAnomalyReset();
                useWorldStore.getState().showToast('World reset cleanly');
              }}
              className="w-full h-8 rounded-md bg-[#161B24] hover:bg-white/10 border border-white/[0.12] text-[11.5px] font-medium text-[#F1F5F9] inline-flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
              Reset World &amp; Daylight
            </button>
          </div>
        )}
      </div>

      {/* Footer: Open in 2D Lab ↗ */}
      <div className="p-2.5 border-t border-white/[0.08] shrink-0">
        <Link
          href={`/${exportHash}`}
          className="w-full h-8 rounded-md bg-[#22D3EE]/12 hover:bg-[#22D3EE]/20 border border-[#22D3EE]/35 text-[11.5px] font-medium text-[#22D3EE] inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          Open in 2D Lab
          <ExternalLink className="w-3 h-3" strokeWidth={1.5} />
        </Link>
      </div>
    </div>
  );
}
