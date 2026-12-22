'use client';

import { AnimatePresence, motion } from 'framer-motion';

export type ToastTone = 'default' | 'warning' | 'error';

interface ToastProps {
  message: string | null;
  tone?: ToastTone;
}

export default function Toast({ message, tone = 'default' }: ToastProps) {
  const toneClass =
    tone === 'error'
      ? 'border-[#F43F5E]/45 text-[#F43F5E]'
      : tone === 'warning'
        ? 'border-[#F59E0B]/40 text-[#F59E0B]'
        : 'border-white/14 text-[#F1F5F9]';

  return (
    <AnimatePresence>
      {message && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="fixed top-[64px] left-1/2 -translate-x-1/2 z-50 pointer-events-none max-w-[92vw]"
        >
          <div
            className={`px-3.5 py-1.5 rounded-md bg-[#161B24] border text-[12px] font-mono tracking-tight truncate ${toneClass}`}
          >
            {message}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
