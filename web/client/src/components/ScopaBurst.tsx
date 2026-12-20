import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

const SPARKS = 14;

/** Full-screen "SCOPA!" celebration when someone sweeps the table. */
export function ScopaBurst({ trigger, who }: { trigger: { key: number } | null; who: string }) {
  const [visibleKey, setVisibleKey] = useState<number | null>(null);

  useEffect(() => {
    if (!trigger) return;
    setVisibleKey(trigger.key);
    navigator.vibrate?.(60);
    const timer = setTimeout(() => setVisibleKey(null), 1700);
    return () => clearTimeout(timer);
  }, [trigger]);

  return (
    <AnimatePresence>
      {visibleKey !== null && (
        <motion.div
          key={visibleKey}
          className="burst"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          aria-live="assertive"
        >
          {Array.from({ length: SPARKS }, (_, i) => {
            const angle = (i / SPARKS) * Math.PI * 2;
            return (
              <motion.span
                key={i}
                className="burst__spark"
                initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
                animate={{ x: Math.cos(angle) * 170, y: Math.sin(angle) * 120, scale: 1, opacity: 0 }}
                transition={{ duration: 1.1, ease: 'easeOut' }}
              />
            );
          })}
          <motion.div
            className="burst__text"
            initial={{ scale: 0.3, rotate: -8 }}
            animate={{ scale: 1, rotate: -4 }}
            transition={{ type: 'spring', stiffness: 420, damping: 14 }}
          >
            Scopa!
            <span className="burst__who">{who} swept the table · +1</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
