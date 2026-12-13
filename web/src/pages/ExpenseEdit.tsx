import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ExpenseForm } from '../components/ExpenseForm';
import { useToast } from '../components/Toast';
import { ErrorState, LoadingBlock, PageHeader } from '../components/ui';
import { useExpense, useInvalidate } from '../lib/queries';

export default function ExpenseEdit() {
  const { id } = useParams();
  const expenseId = Number(id);
  const expenseQuery = useExpense(expenseId);
  const invalidate = useInvalidate();
  const toast = useToast();
  const navigate = useNavigate();

  if (expenseQuery.isLoading) {
    return <LoadingBlock />;
  }

  // Errore solo se non c'è alcun dato: un refetch in background fallito non
  // deve svuotare la pagina, che resta con gli ultimi dati buoni.
  if (!expenseQuery.data) {
    return <ErrorState message="Spesa non trovata." onRetry={() => void expenseQuery.refetch()} />;
  }

  const expense = expenseQuery.data;

  return (
    <div>
      <Link
        to={`/spese/${expense.id}`}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Indietro
      </Link>

      <PageHeader title="Modifica spesa" subtitle="Aggiorna importo, pagatore o divisione." />

      <ExpenseForm
        initial={expense}
        submitLabel="Salva modifiche"
        onCancel={() => navigate(`/spese/${expense.id}`)}
        onSaved={(updated) => {
          invalidate();
          toast('Spesa aggiornata');
          navigate(`/spese/${updated.id}`, { replace: true });
        }}
      />
    </div>
  );
}
