import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ExpenseForm } from '../components/ExpenseForm';
import { useToast } from '../components/Toast';
import { ErrorState, LoadingBlock, PageHeader } from '../components/ui';
import { celebrate } from '../lib/celebrate';
import { useInvalidate, useSpace } from '../lib/queries';

export default function ExpenseNew() {
  const spaceQuery = useSpace();
  const invalidate = useInvalidate();
  const toast = useToast();
  const navigate = useNavigate();

  return (
    <div>
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Indietro
      </Link>

      <PageHeader title="Nuova spesa" subtitle="Registra chi ha pagato e come dividerla." />

      {spaceQuery.isLoading ? (
        <LoadingBlock />
      ) : spaceQuery.isError && !spaceQuery.data ? (
        <ErrorState onRetry={() => void spaceQuery.refetch()} />
      ) : (
        <ExpenseForm
          submitLabel="Salva spesa"
          onCancel={() => navigate(-1)}
          onSaved={(expense) => {
            invalidate();
            celebrate('small');
            toast('Spesa salvata');
            navigate(`/spese/${expense.id}`, { replace: true });
          }}
        />
      )}
    </div>
  );
}
