import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, X } from 'lucide-react';
import { cx } from '../lib/cx';
import { readPref, userPrefKey, writePref } from '../lib/prefs';
import { useSession } from '../lib/session';
import { Card } from './ui';

const STORAGE_KEY = 'quota:onboarding-dismissed';

const actionClass =
  'inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

interface Step {
  key: string;
  label: string;
  done: boolean;
  action: ReactNode;
}

/**
 * Checklist "Primi passi" per chi inizia.
 *
 * Compare finché qualche passo è da fare e l'utente non l'ha nascosta. Lo stato
 * di chiusura vive in `localStorage`, così non ricompare a ogni visita; quando
 * tutti i passi sono completati sparisce da sola.
 */
export function GettingStarted({
  hasExpense,
  hasPartner,
}: {
  hasExpense: boolean;
  hasPartner: boolean;
}) {
  const session = useSession();
  const storageKey = userPrefKey(STORAGE_KEY, session.user?.id);
  const [dismissed, setDismissed] = useState(() => readPref(storageKey) === '1');

  const steps: Step[] = [
    {
      key: 'expense',
      label: 'Aggiungi la prima spesa',
      done: hasExpense,
      action: (
        <Link to="/spese/nuova" className={actionClass}>
          Aggiungi
          <ArrowRight className="h-3 w-3" aria-hidden />
        </Link>
      ),
    },
    {
      key: 'invite',
      label: 'Invita chi divide le spese',
      done: hasPartner,
      action: (
        <Link to="/profilo" className={actionClass}>
          Invita
          <ArrowRight className="h-3 w-3" aria-hidden />
        </Link>
      ),
    },
  ];

  const doneCount = steps.filter((step) => step.done).length;
  const allDone = doneCount === steps.length;
  const visible = !dismissed && !allDone;

  function dismiss() {
    writePref(storageKey, '1');
    setDismissed(true);
  }

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0, marginTop: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
          <Card className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="label uppercase">Primi passi</p>
                <h2 className="mt-1 font-display text-xl text-ink">
                  {doneCount} di {steps.length} completati
                </h2>
              </div>
              <button
                type="button"
                onClick={dismiss}
                aria-label="Nascondi i primi passi"
                className="-mr-1 -mt-1 rounded-lg p-1.5 text-muted transition-colors hover:bg-white/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full bg-[linear-gradient(90deg,var(--color-primary),var(--color-accent))] transition-[width] duration-500 ease-out"
                style={{ width: `${(doneCount / steps.length) * 100}%` }}
              />
            </div>

            <ul className="mt-3 space-y-0.5">
              {steps.map((step) => (
                <li key={step.key} className="flex items-center gap-3 rounded-xl px-1 py-2">
                  <span
                    aria-hidden
                    className={cx(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors',
                      step.done
                        ? 'border-positive/40 bg-positive-soft text-positive'
                        : 'border-line text-muted',
                    )}
                  >
                    {step.done ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    )}
                  </span>
                  <span
                    className={cx(
                      'flex-1 text-sm',
                      step.done ? 'text-muted line-through' : 'text-ink',
                    )}
                  >
                    {step.label}
                  </span>
                  {!step.done && step.action}
                </li>
              ))}
            </ul>
          </Card>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
