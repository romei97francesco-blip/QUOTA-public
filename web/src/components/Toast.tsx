import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Info } from 'lucide-react';
import { cx } from '../lib/cx';
import { SuccessMark } from './SuccessMark';

type Tone = 'success' | 'error' | 'info';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

type PushToast = (message: string, tone?: Tone, action?: ToastAction) => void;

const ToastContext = createContext<PushToast>(() => {});

interface ToastItem {
  id: number;
  message: string;
  tone: Tone;
  action?: ToastAction;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const push = useCallback<PushToast>((message, tone = 'success', action) => {
    const id = Date.now() + Math.random();
    setItems((current) => [...current, { id, message, tone, action }].slice(-3));
    // Give the user more time to reach an "undo" action.
    window.setTimeout(
      () => {
        setItems((current) => current.filter((item) => item.id !== id));
      },
      action ? 8000 : 4500,
    );
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+10.5rem)] z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6"
        role="status"
        aria-live="polite"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className={cx(
                'flex w-full max-w-sm items-start gap-2 rounded-xl border border-line border-l-2 bg-surface px-3.5 py-2.5 text-sm text-ink shadow-lift',
                item.action ? 'pointer-events-auto' : 'pointer-events-none',
                item.tone === 'success' && 'border-l-positive',
                item.tone === 'error' && 'border-l-negative',
                item.tone === 'info' && 'border-l-primary',
              )}
            >
              {item.tone === 'success' ? (
                <SuccessMark className="mt-0.5 h-4 w-4 shrink-0 text-positive" />
              ) : item.tone === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-negative" aria-hidden />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              )}
              <span className="min-w-0 flex-1 leading-snug">{item.message}</span>
              {item.action && (
                <button
                  type="button"
                  onClick={() => {
                    item.action?.onClick();
                    setItems((current) => current.filter((entry) => entry.id !== item.id));
                  }}
                  className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {item.action.label}
                </button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): PushToast {
  return useContext(ToastContext);
}
