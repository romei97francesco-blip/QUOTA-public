import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { EmptyState } from '../components/ui';

export default function NotFound() {
  return (
    <EmptyState
      icon={<Compass className="h-8 w-8" aria-hidden />}
      title="Pagina non trovata"
      description="Il collegamento che hai seguito non esiste o è stato spostato."
      action={
        <Link
          to="/"
          className="inline-flex h-10 items-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_12px_26px_-14px_rgba(201,242,77,0.75)] transition-colors hover:bg-primary-hover"
        >
          Torna alla home
        </Link>
      }
    />
  );
}
