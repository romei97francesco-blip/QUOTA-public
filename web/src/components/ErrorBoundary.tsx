import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Rete di sicurezza dell'app.
 *
 * Senza un error boundary, un errore non gestito durante il render (per esempio
 * un chunk di pagina che non si carica) fa smontare l'intero albero React: resta
 * solo lo sfondo scuro del body, cioè una schermata nera. Qui invece mostriamo
 * un messaggio leggibile con un pulsante per ricaricare.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Errore non gestito:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="app-screen fixed inset-0 z-[100] flex min-h-dvh items-center justify-center overflow-y-auto bg-canvas px-4">
        <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 text-center">
          <h1 className="font-display text-2xl text-ink">Qualcosa è andato storto</h1>
          <p className="mt-2 text-sm text-muted">
            L'app ha incontrato un errore imprevisto. I tuoi dati sono al sicuro: ricarica per
            continuare.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            Ricarica
          </button>
        </div>
      </div>
    );
  }
}
