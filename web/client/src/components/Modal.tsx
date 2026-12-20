import { useEffect, type ReactNode } from 'react';
import { motion } from 'motion/react';

interface ModalProps {
  title: string;
  children: ReactNode;
  onClose?: () => void;
  wide?: boolean;
}

/** Centered sheet with a dimmed backdrop. Escape and backdrop taps close it when `onClose` is set. */
export function Modal({ title, children, onClose, wide }: ModalProps) {
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <motion.div
      className="modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className={`modal ${wide ? 'modal--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ y: 40, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 20, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal__header">
          <h2>{title}</h2>
          {onClose && (
            <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
              ✕
            </button>
          )}
        </header>
        <div className="modal__body">{children}</div>
      </motion.div>
    </motion.div>
  );
}
