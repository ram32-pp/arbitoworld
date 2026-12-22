'use client';

import { useEffect, useRef } from 'react';
import { useWorldStore } from '@/world/store';

const STATIONS = [
  { x: -30, z: -2, color: '#22d3ee', label: 'P' }, // Pier Cannon
  { x: 4, z: -9.5, color: '#f59e0b', label: 'B' }, // Butterfly Pendulum
  { x: -13.5, z: -24, color: '#22d3ee', label: 'G' }, // Drop Gantry
  { x: 58, z: -6, color: '#fbbf24', label: 'O' }, // Observatory
];

export default function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const id = setInterval(() => {
      const c = canvasRef.current;
      if (!c) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const { hud, sunState } = useWorldStore.getState();

      const size = 128;
      ctx.fillStyle = '#08090c';
      ctx.fillRect(0, 0, size, size);

      // Map world [-72..78] x [-78..78] to [0..128]
      const mx = (wx: number) => ((wx + 72) / 150) * size;
      const mz = (wz: number) => ((wz + 78) / 156) * size;

      // Ocean
      ctx.fillStyle = '#0b1e29';
      ctx.fillRect(0, 0, mx(-30), size);
      // Pier
      ctx.fillStyle = '#334155';
      ctx.fillRect(mx(-62), mz(-8), mx(-30) - mx(-62), mz(4) - mz(-8));
      // Harbor Blvd
      ctx.fillStyle = '#1f2530';
      ctx.fillRect(mx(-7), mz(-64), mx(7) - mx(-7), mz(64) - mz(-64));
      // Plaza circle
      ctx.beginPath();
      ctx.arc(mx(4), mz(0), 11, 0, Math.PI * 2);
      ctx.fillStyle = '#2d333d';
      ctx.fill();

      // Stations
      for (const st of STATIONS) {
        ctx.fillStyle = st.label === 'O' && sunState !== 'day' ? '#f43f5e' : st.color;
        ctx.beginPath();
        ctx.arc(mx(st.x), mz(st.z), 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cruiser car dot
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(mx(hud.carX) - 2, mz(hud.carZ) - 2, 4, 4);

      // Player heading cone
      const px = mx(hud.playerX);
      const pz = mz(hud.playerZ);
      const rad = (hud.headingDeg * Math.PI) / 180;
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(px, pz, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, pz);
      ctx.lineTo(px - Math.sin(rad) * 9, pz - Math.cos(rad) * 9);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
    }, 100);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="hidden sm:block fixed bottom-[96px] left-4 z-30 pointer-events-none rounded-md overflow-hidden">
      <canvas ref={canvasRef} width={128} height={128} className="block w-[112px] h-[112px]" />
    </div>
  );
}
