'use client';

import dynamic from 'next/dynamic';

const MeridianBayClient = dynamic(() => import('./MeridianBayClient'), {
  ssr: false,
  loading: () => (
    <div className="h-screen w-screen bg-[#08090C] flex flex-col items-center justify-center gap-2 font-mono text-[12px] text-[#94A3B8]">
      <span className="text-[#F1F5F9] tracking-tight text-[13.5px]">Meridian Bay</span>
      <span className="text-[#5B6577]">Compiling procedural coastal world…</span>
    </div>
  ),
});

export default function MeridianBayLoader() {
  return <MeridianBayClient />;
}
