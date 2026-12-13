import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from './api';
import { detachPush, syncPush } from './push';
import type { PublicUser, SessionPayload, Status } from './types';

type Phase = 'loading' | 'ready' | 'error';

interface SessionValue {
  phase: Phase;
  configured: boolean;
  user: PublicUser | null;
  members: PublicUser[];
  error: string | null;
  signIn: (payload: { user: PublicUser; members: PublicUser[] }) => void;
  setUser: (user: PublicUser) => void;
  refresh: () => Promise<void>;
  /** Ricarica l'intero stato iniziale (/status + /me), usato dal retry. */
  reload: () => Promise<void>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [phase, setPhase] = useState<Phase>('loading');
  const [configured, setConfigured] = useState(false);
  const [user, setUserState] = useState<PublicUser | null>(null);
  const [members, setMembers] = useState<PublicUser[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Cambio sessione: annulla le richieste in volo e svuota la cache, così una
  // risposta della sessione precedente non può sovrascrivere quella nuova.
  const resetQueries = useCallback(() => {
    void queryClient.cancelQueries();
    queryClient.clear();
  }, [queryClient]);

  const load = useCallback(async () => {
    setPhase('loading');
    setError(null);
    // Un errore di rete (fetch fallita, es. Tailscale che si riconnette
    // all'apertura della PWA) è spesso transitorio: ritentiamo qualche volta
    // prima di mostrare la schermata di errore, così l'app si riprende da sola.
    const maxAttempts = 4;
    for (let attempt = 1; ; attempt++) {
      try {
        const status = await api.get<Status>('/status');
        if (!status.configured) {
          setConfigured(false);
          setUserState(null);
          setMembers([]);
          setPhase('ready');
          return;
        }
        setConfigured(true);
        try {
          const me = await api.get<SessionPayload>('/me');
          setUserState(me.user);
          setMembers(me.members);
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) {
            setUserState(null);
            setMembers([]);
          } else {
            throw err;
          }
        }
        setPhase('ready');
        return;
      } catch (err) {
        const isNetworkError = !(err instanceof ApiError);
        if (isNetworkError && attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
          continue;
        }
        setError(err instanceof ApiError ? err.message : 'Impossibile contattare il server');
        setPhase('error');
        return;
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Se l'app era in errore per assenza di rete, riprova quando torna la
  // connessione o quando la PWA torna in primo piano (momento in cui la VPN
  // del telefono di solito si è riconnessa).
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    const retryIfErrored = () => {
      if (phaseRef.current === 'error') void load();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') retryIfErrored();
    };
    window.addEventListener('online', retryIfErrored);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', retryIfErrored);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  useEffect(() => {
    const onUnauthorized = () => {
      resetQueries();
      setUserState(null);
      setMembers([]);
    };
    window.addEventListener('quota:unauthorized', onUnauthorized);
    return () => window.removeEventListener('quota:unauthorized', onUnauthorized);
  }, [resetQueries]);

  // Se il dispositivo aveva già attivato le notifiche, riallinea l'iscrizione
  // con l'utente che ha appena effettuato l'accesso.
  useEffect(() => {
    if (user) void syncPush().catch(() => {});
  }, [user]);

  const signIn = useCallback(
    (payload: { user: PublicUser; members: PublicUser[] }) => {
      resetQueries();
      setConfigured(true);
      setUserState(payload.user);
      setMembers(payload.members);
      setPhase('ready');
      setError(null);
    },
    [resetQueries],
  );

  const setUser = useCallback((next: PublicUser) => {
    setUserState(next);
    setMembers((current) => current.map((member) => (member.id === next.id ? next : member)));
  }, []);

  const refresh = useCallback(async () => {
    try {
      const me = await api.get<SessionPayload>('/me');
      setUserState(me.user);
      setMembers(me.members);
      setError(null);
      setPhase('ready');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUserState(null);
        setMembers([]);
        setError(null);
        setPhase('ready');
        return;
      }
      // Errori diversi dall'autenticazione non vanno ignorati: la schermata di
      // errore usa `refresh` come retry, quindi lo stato deve riflettere l'esito.
      setError(err instanceof ApiError ? err.message : 'Impossibile contattare il server');
      setPhase('error');
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await detachPush();
    } catch {
      // La disiscrizione push non deve bloccare il logout.
    }
    try {
      await api.post('/logout');
    } finally {
      resetQueries();
      setUserState(null);
      setMembers([]);
    }
  }, [resetQueries]);

  const value = useMemo<SessionValue>(
    () => ({ phase, configured, user, members, error, signIn, setUser, refresh, reload: load, logout }),
    [phase, configured, user, members, error, signIn, setUser, refresh, load, logout],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession deve essere usato dentro SessionProvider');
  return context;
}
