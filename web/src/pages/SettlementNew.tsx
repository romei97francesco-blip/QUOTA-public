import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, HandCoins } from 'lucide-react';
import { useToast } from '../components/Toast';
import { AmountInput } from '../components/inputs';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  LoadingBlock,
  PageHeader,
  Select,
  TextInput,
  Textarea,
} from '../components/ui';
import { ApiError, api } from '../lib/api';
import { celebrate } from '../lib/celebrate';
import { parseAmount, todayISO } from '../lib/format';
import { useInvalidate, useSpace } from '../lib/queries';
import { useSession } from '../lib/session';

export default function SettlementNew() {
  const [params] = useSearchParams();
  const spaceQuery = useSpace();
  const navigate = useNavigate();
  const invalidate = useInvalidate();
  const toast = useToast();
  const { user } = useSession();
  const currentUserId = user?.id ?? 0;

  const paramFrom = Number(params.get('from')) || 0;
  const paramTo = Number(params.get('to')) || 0;

  const [fromUser, setFromUser] = useState(paramFrom);
  const [toUser, setToUser] = useState(paramTo);
  const [amount, setAmount] = useState(params.get('amount') ?? '');
  const [settledOn, setSettledOn] = useState(todayISO());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const members = spaceQuery.data?.members ?? [];
  const currency = spaceQuery.data?.space.currency ?? 'EUR';

  const initializedRef = useRef('');
  useEffect(() => {
    if (!spaceQuery.data) return;
    const ids = spaceQuery.data.members.map((member) => member.id);
    if (ids.length < 2) return;
    const signature = ids.join(',');
    if (initializedRef.current === signature) return;
    initializedRef.current = signature;

    const initialFrom =
      paramFrom && ids.includes(paramFrom)
        ? paramFrom
        : ids.includes(currentUserId)
          ? currentUserId
          : ids[0];
    const initialTo =
      paramTo && ids.includes(paramTo) && paramTo !== initialFrom
        ? paramTo
        : ids.find((id) => id !== initialFrom) ?? ids[0];
    setFromUser(initialFrom);
    setToUser(initialTo);
  }, [spaceQuery.data, paramFrom, paramTo, currentUserId]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (fromUser === toUser) {
      setError('Scegli due persone diverse');
      return;
    }
    const amountValue = parseAmount(amount);
    if (amountValue === null || amountValue <= 0) {
      setError('Inserisci un importo valido');
      return;
    }

    setSaving(true);
    try {
      await api.post('/settlements', {
        fromUser,
        toUser,
        amount: amountValue,
        settledOn,
        note: note.trim() ? note.trim() : null,
      });
      invalidate();
      celebrate('big');
      toast('Saldatura registrata');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Errore imprevisto');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Indietro
      </Link>

      <PageHeader title="Registra saldatura" subtitle="Segna un pagamento fatto per pareggiare i conti." />

      {spaceQuery.isLoading ? (
        <LoadingBlock />
      ) : spaceQuery.isError && !spaceQuery.data ? (
        <ErrorState onRetry={() => void spaceQuery.refetch()} />
      ) : members.length < 2 ? (
        <EmptyState
          icon={<HandCoins className="h-8 w-8" aria-hidden />}
          title="Servono almeno due persone"
          description="Invita qualcuno dallo spazio per registrare una saldatura."
        />
      ) : (
        <Card className="p-4 sm:p-5">
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Chi paga" htmlFor="settle-from">
                <Select
                  id="settle-from"
                  value={String(fromUser)}
                  onChange={(event) => setFromUser(Number(event.target.value))}
                >
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.id === currentUserId ? 'Tu' : member.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="A chi" htmlFor="settle-to">
                <Select
                  id="settle-to"
                  value={String(toUser)}
                  onChange={(event) => setToUser(Number(event.target.value))}
                >
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.id === currentUserId ? 'Tu' : member.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Importo" htmlFor="settle-amount" className="min-w-0">
                <AmountInput id="settle-amount" value={amount} onChange={setAmount} currency={currency} />
              </Field>
              <Field label="Data" htmlFor="settle-date" className="min-w-0">
                <TextInput
                  id="settle-date"
                  type="date"
                  value={settledOn}
                  onChange={(event) => setSettledOn(event.target.value)}
                  required
                />
              </Field>
            </div>

            <Field label="Nota (facoltativa)" htmlFor="settle-note">
              <Textarea
                id="settle-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Es. bonifico, contanti…"
                maxLength={500}
              />
            </Field>

            {error && (
              <p className="text-sm text-negative" role="alert">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => navigate(-1)}>
                Annulla
              </Button>
              <Button type="submit" loading={saving} disabled={members.length < 2}>
                Registra saldatura
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
