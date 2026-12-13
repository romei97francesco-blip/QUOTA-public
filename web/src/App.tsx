import { lazy, Suspense, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Backdrop } from './components/Backdrop';
import { AppLayout } from './components/Layout';
import { ToastProvider } from './components/Toast';
import { ErrorState, LoadingBlock } from './components/ui';
import { useKeyboardInset } from './lib/keyboard';
import { SessionProvider, useSession } from './lib/session';

// Le pagine sono caricate su richiesta: il bundle iniziale resta piccolo e il
// primo paint non aspetta il codice di tutte le schermate.
const ExpenseDetail = lazy(() => import('./pages/ExpenseDetail'));
const ExpenseEdit = lazy(() => import('./pages/ExpenseEdit'));
const ExpenseNew = lazy(() => import('./pages/ExpenseNew'));
const Invite = lazy(() => import('./pages/Invite'));
const Login = lazy(() => import('./pages/Login'));
const NotFound = lazy(() => import('./pages/NotFound'));
const QuickAdd = lazy(() => import('./pages/QuickAdd'));
const SettlementNew = lazy(() => import('./pages/SettlementNew'));
const Setup = lazy(() => import('./pages/Setup'));
const Space = lazy(() => import('./pages/Space'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
  },
});

function Screen({ children }: { children: ReactNode }) {
  return (
    <div className="app-screen flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}

function AppRoutes() {
  const { phase, configured, user, error, reload } = useSession();
  const location = useLocation();

  if (phase === 'loading') {
    return (
      <Screen>
        <LoadingBlock label="Preparo il tuo spazio…" />
      </Screen>
    );
  }

  if (phase === 'error') {
    return (
      <Screen>
        <ErrorState message={error ?? undefined} onRetry={() => void reload()} />
      </Screen>
    );
  }

  const path = location.pathname;
  const isInvite = path.startsWith('/invito/');
  const isPublic = path === '/login' || path === '/setup' || isInvite;

  // Se il server è già configurato, la pagina di setup non ha senso: meglio
  // mandare al login invece di mostrare un modulo che fallirebbe.
  if (configured && path === '/setup' && !user) {
    return <Navigate to="/login" replace />;
  }

  if (!configured && path !== '/setup') {
    return <Navigate to="/setup" replace />;
  }

  if (configured && !user && path !== '/login' && !isInvite) {
    // Conserva pathname, query e hash: dopo l'accesso devono sopravvivere
    // from, to e amount delle destinazioni interne.
    const nextPath = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={`/login?next=${encodeURIComponent(nextPath)}`} replace />;
  }

  // Un utente già autenticato viene riportato all'app da login/setup, ma non
  // dalla pagina di invito: potrebbe voler accettare l'invito con un altro
  // account sullo stesso dispositivo.
  if (configured && user && isPublic && !isInvite) {
    const next = new URLSearchParams(location.search).get('next');
    return <Navigate to={next && next.startsWith('/') ? next : '/'} replace />;
  }

  return (
    <Suspense
      fallback={
        <Screen>
          <LoadingBlock label="Carico…" />
        </Screen>
      }
    >
      <Routes>
        <Route path="/setup" element={<Setup />} />
        <Route path="/login" element={<Login />} />
        <Route path="/invito/:token" element={<Invite />} />
        <Route path="/quick" element={<QuickAdd />} />

        <Route element={<AppLayout />}>
          {/* Le schede principali sono gestite dal pager persistente dentro
              AppLayout: qui basta far combaciare i percorsi. */}
          <Route index element={null} />
          <Route path="lista" element={null} />
          <Route path="attivita" element={null} />
          <Route path="profilo" element={null} />
          <Route path="spazio" element={<Space />} />
          <Route path="spese/nuova" element={<ExpenseNew />} />
          <Route path="spese/:id" element={<ExpenseDetail />} />
          <Route path="spese/:id/modifica" element={<ExpenseEdit />} />
          <Route path="saldature/nuova" element={<SettlementNew />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export default function App() {
  // Tiene il layout al passo con la tastiera virtuale (pannelli ancorati in basso).
  useKeyboardInset();

  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <ToastProvider>
            <Backdrop />
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </ToastProvider>
        </SessionProvider>
      </QueryClientProvider>
    </MotionConfig>
  );
}
