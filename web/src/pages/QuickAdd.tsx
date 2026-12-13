import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, Check, Plus } from 'lucide-react';
import { AuthShell } from '../components/AuthShell';
import { useToast } from '../components/Toast';
import { Button, Field, TextInput } from '../components/ui';
import { ApiError, api } from '../lib/api';
import { formatMoney } from '../lib/format';
import { enablePush, getPushState, type PushState } from '../lib/push';
import type { Expense } from '../lib/types';

/**
 * Pagina essenziale pensata per l'icona sulla Home di iOS: due campi e un
 * pulsante. Usa la sessione del browser (nessun token), quindi basta aver
 * fatto l'accesso una volta perché resti memorizzata.
 */
export default function QuickAdd() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Expense | null>(null);
  const [pushState, setPushState] = useState<PushState | 'loading'>('loading');
  const [enablingPush, setEnablingPush] = useState(false);
  const descriptionRef = useRef<HTMLInputElement>(null);

  // In produzione il server serve un `quick.html` con il manifest dedicato
  // (start_url `/quick`). In sviluppo Vite serve sempre `index.html`, quindi
  // aggiorniamo qui il manifest così l'icona apre comunque questa pagina.
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!link) return;
    const previous = link.getAttribute('href');
    link.setAttribute('href', '/quick.webmanifest');
    return () => {
      if (previous) link.setAttribute('href', previous);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getPushState()
      .then((state) => {
        if (!cancelled) setPushState(state);
      })
      .catch(() => {
        if (!cancelled) setPushState('unsupported');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!saved) descriptionRef.current?.focus();
  }, [saved]);

  async function enableNotifications() {
    setEnablingPush(true);
    try {
      await enablePush();
      setPushState('subscribed');
      toast('Notifica di conferma attivata');
    } catch (err) {
      if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
        setPushState('denied');
      }
      toast(err instanceof Error ? err.message : 'Impossibile attivare le notifiche', 'error');
    } finally {
      setEnablingPush(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const trimmed = description.trim();
    if (!trimmed) {
      setError('Scrivi che spesa è');
      return;
    }
    if (!amount.trim()) {
      setError('Inserisci l\u2019importo');
      return;
    }
    setSaving(true);
    try {
      const result = await api.post<{ expense: Expense }>('/quick-expense', {
        description: trimmed,
        amount: amount.trim(),
      });
      setSaved(result.expense);
      setDescription('');
      setAmount('');
      // Riallinea solo le viste interessate: la spesa rapida cambia saldi,
      // attività e dettagli, non l'intera cache.
      void queryClient.invalidateQueries({ queryKey: ['overview'] });
      void queryClient.invalidateQueries({ queryKey: ['space'] });
      void queryClient.invalidateQueries({ queryKey: ['expenses'] });
      void queryClient.invalidateQueries({ queryKey: ['expense-feed'] });
      void queryClient.invalidateQueries({ queryKey: ['activity'] });
      void queryClient.invalidateQueries({ queryKey: ['activity-feed'] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Errore imprevisto');
    } finally {
      setSaving(false);
    }
  }

  if (saved) {
    return (
      <AuthShell title="Spesa salvata" subtitle="Registrata in Quota.">
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-positive-soft text-positive">
            <Check className="h-7 w-7" aria-hidden />
          </span>
          <div>
            <p className="font-display text-2xl text-ink">{saved.description}</p>
            <p className="mt-1 font-mono text-sm text-muted">
              {formatMoney(saved.amountCents, saved.currency)}
            </p>
          </div>
          {pushState === 'subscribed' && (
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <Bell className="h-3.5 w-3.5" aria-hidden />
              Notifica di conferma inviata
            </p>
          )}
          <Button block onClick={() => setSaved(null)}>
            <Plus className="h-4 w-4" aria-hidden />
            Aggiungi un&apos;altra
          </Button>
          <Link
            to="/"
            className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            Apri Quota
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Spesa rapida" subtitle="Scrivi che spesa è e quanto hai speso.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Spesa" htmlFor="quick-description">
          <TextInput
            id="quick-description"
            ref={descriptionRef}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Es. Pranzo"
            maxLength={200}
            autoFocus
            enterKeyHint="next"
            required
          />
        </Field>

        <Field label="Importo" htmlFor="quick-amount">
          <TextInput
            id="quick-amount"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="0,00"
            inputMode="decimal"
            enterKeyHint="done"
            required
          />
        </Field>

        {error && (
          <p className="text-sm text-negative" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" block loading={saving}>
          Salva spesa
        </Button>
      </form>

      {pushState !== 'loading' && pushState !== 'unsupported' && (
        <div className="mt-4 border-t border-line pt-4">
          {pushState === 'subscribed' ? (
            <p className="flex items-center gap-2 text-xs text-muted">
              <Bell className="h-3.5 w-3.5" aria-hidden />
              Notifica di conferma attiva su questo dispositivo.
            </p>
          ) : pushState === 'denied' ? (
            <p className="text-xs text-muted">
              Notifiche bloccate: abilitale da Impostazioni → Quota → Notifiche.
            </p>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              block
              loading={enablingPush}
              onClick={() => void enableNotifications()}
            >
              <Bell className="h-4 w-4" aria-hidden />
              Attiva notifica di conferma
            </Button>
          )}
        </div>
      )}
    </AuthShell>
  );
}
