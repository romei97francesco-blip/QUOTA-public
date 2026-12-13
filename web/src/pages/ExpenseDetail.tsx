import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { ArrowLeft, MessageCircle, Pencil, Trash2 } from 'lucide-react';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { Avatar } from '../components/Avatar';
import { Dialog } from '../components/Dialog';
import { useToast } from '../components/Toast';
import { Badge, Button, Card, ErrorState, LoadingBlock, Textarea } from '../components/ui';
import { ApiError, api } from '../lib/api';
import { categoryOf } from '../lib/categories';
import { cx } from '../lib/cx';
import { formatDate, formatMoney, relativeTime } from '../lib/format';
import { useExpense, useInvalidate } from '../lib/queries';
import { useSession } from '../lib/session';

const SPLIT_LABELS: Record<string, string> = {
  equal: 'Parti uguali',
  exact: 'Importi esatti',
  percent: 'Percentuali',
  shares: 'Quote',
};

export default function ExpenseDetail() {
  const { id } = useParams();
  const expenseId = Number(id);
  const expenseQuery = useExpense(expenseId);
  const { user, members } = useSession();
  const invalidate = useInvalidate();
  const toast = useToast();
  const navigate = useNavigate();

  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [commentsRef] = useAutoAnimate<HTMLUListElement>({ duration: 220, easing: 'ease-out' });

  if (expenseQuery.isLoading) return <LoadingBlock />;
  // Errore solo se non c'è alcun dato: un refetch in background fallito non
  // deve svuotare la pagina, che resta con gli ultimi dati buoni.
  if (!expenseQuery.data) {
    return <ErrorState message="Spesa non trovata." onRetry={() => void expenseQuery.refetch()} />;
  }

  const expense = expenseQuery.data;
  const category = categoryOf(expense.category);
  const Icon = category.icon;
  const currentUserId = user?.id ?? 0;
  const memberById = new Map(members.map((member) => [member.id, member]));
  const payerName = expense.paidBy === currentUserId ? 'te' : expense.payer.name;

  async function addComment(event: FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    setCommentError(null);
    try {
      await api.post(`/expenses/${expense.id}/comments`, { body: body.trim() });
      setBody('');
      invalidate();
      toast('Commento aggiunto');
    } catch (err) {
      setCommentError(err instanceof ApiError ? err.message : 'Errore imprevisto');
    } finally {
      setSending(false);
    }
  }

  async function removeComment(commentId: number) {
    try {
      await api.del(`/expenses/${expense.id}/comments/${commentId}`);
      invalidate();
      toast('Commento eliminato');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
    }
  }

  async function deleteExpense() {
    setDeleting(true);
    try {
      await api.del(`/expenses/${expense.id}`);
      // Chiude il dialog prima di cambiare pagina: l'overlay a schermo intero
      // non deve restare sopra la transizione verso la Home.
      setConfirmOpen(false);
      invalidate();
      toast('Spesa eliminata');
      navigate('/', { replace: true });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <Link
        to="/"
        className="inline-flex items-center gap-1 text-sm text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Home
      </Link>

      <Card className="p-5">
        <div className="flex items-start gap-3">
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: category.soft,
              color: category.color,
              boxShadow: `inset 0 0 0 1px ${category.color}33`,
            }}
          >
            <Icon className="h-6 w-6" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h1 className="font-display text-2xl text-balance text-ink">{expense.description}</h1>
                <p className="mt-1 text-sm text-muted">
                  {category.label} · {formatDate(expense.spentOn)}
                </p>
              </div>
              <p
                className={cx(
                  'font-display text-2xl tnum text-ink',
                  expense.settled && 'line-through decoration-ink/60',
                )}
                aria-label={
                  expense.settled
                    ? `${formatMoney(expense.amountCents, expense.currency)} (saldata)`
                    : undefined
                }
              >
                {expense.settled ? (
                  formatMoney(expense.amountCents, expense.currency)
                ) : (
                  <AnimatedNumber value={expense.amountCents} currency={expense.currency} />
                )}
              </p>
            </div>
            <p className="mt-3 text-sm text-ink-soft">
              Pagato da{' '}
              <span className="font-medium text-ink">
                {expense.paidBy === currentUserId ? 'te' : payerName}
              </span>
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Link
            to={`/spese/${expense.id}/modifica`}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-white/5 px-3 text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-white/10"
          >
            <Pencil className="h-4 w-4" aria-hidden />
            Modifica
          </Link>
          <Button variant="ghost" size="sm" onClick={() => setConfirmOpen(true)}>
            <Trash2 className="h-4 w-4" aria-hidden />
            Elimina
          </Button>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg text-ink">Divisione</h2>
          <Badge tone="primary">{SPLIT_LABELS[expense.splitType] ?? expense.splitType}</Badge>
        </div>
        <ul className="mt-3 divide-y divide-line">
          {expense.shares.map((share) => {
            const member = memberById.get(share.userId);
            return (
              <li key={share.userId} className="flex items-center gap-3 py-2.5">
                {member ? (
                  <Avatar user={member} size="sm" />
                ) : (
                  <span className="h-8 w-8 rounded-full bg-surface-muted" aria-hidden />
                )}
                <span className="flex-1 text-sm text-ink">
                  {share.userId === currentUserId ? 'Tu' : member?.name ?? `Utente #${share.userId}`}
                </span>
                <span className="font-display text-base tnum text-ink">
                  {formatMoney(share.shareCents, expense.currency)}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>

      {expense.notes && (
        <Card className="p-5">
          <h2 className="font-display text-lg text-ink">Note</h2>
          <p className="mt-2 whitespace-pre-line text-sm text-ink-soft">{expense.notes}</p>
        </Card>
      )}

      <Card className="p-5">
        <h2 className="flex items-center gap-2 font-display text-lg text-ink">
          <MessageCircle className="h-5 w-5 text-muted" aria-hidden />
          Commenti
          {expense.comments.length > 0 && (
            <span className="text-sm font-normal text-muted">({expense.comments.length})</span>
          )}
        </h2>

        {expense.comments.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Ancora nessun commento.</p>
        ) : (
          <ul ref={commentsRef} className="mt-3 space-y-3">
            {expense.comments.map((comment) => (
              <li key={comment.id} className="flex items-start gap-3">
                <Avatar user={comment.user} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <span className="font-medium text-ink-soft">
                      {comment.user.id === currentUserId ? 'Tu' : comment.user.name}
                    </span>
                    <span>{relativeTime(comment.createdAt)}</span>
                  </p>
                  <p className="mt-0.5 whitespace-pre-line break-words text-sm text-ink">{comment.body}</p>
                </div>
                {comment.user.id === currentUserId && (
                  <button
                    type="button"
                    onClick={() => void removeComment(comment.id)}
                    aria-label="Elimina commento"
                    className="rounded-full p-1.5 text-muted transition-colors hover:bg-negative-soft hover:text-negative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={addComment} className="mt-4 space-y-2">
          <Textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Scrivi un commento…"
            maxLength={1000}
          />
          {commentError && (
            <p className="text-sm text-negative" role="alert">
              {commentError}
            </p>
          )}
          <div className="flex justify-end">
            <Button type="submit" size="sm" loading={sending} disabled={!body.trim()}>
              Invia
            </Button>
          </div>
        </form>
      </Card>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Eliminare la spesa?"
        description="La spesa verrà rimossa dai saldi. L'operazione non può essere annullata."
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
            Annulla
          </Button>
          <Button variant="danger" loading={deleting} onClick={() => void deleteExpense()}>
            Elimina
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
