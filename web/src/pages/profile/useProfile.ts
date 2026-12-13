import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '../../components/Toast';
import { ApiError, api } from '../../lib/api';
import { disablePush, enablePush, getPushState, type PushState } from '../../lib/push';
import { useSpace } from '../../lib/queries';
import { useSession } from '../../lib/session';
import { useTabActive } from '../../lib/tabVisibility';
import type { ApiToken, CreatedApiToken, PublicUser } from '../../lib/types';
import { copyPlainText, inviteUrl, type Invite } from './helpers';

/**
 * Data layer for the profile page: session, space, tokens, push and the
 * mutations that talk to the API. Dialog visibility and other pure UI state
 * stay in the page.
 */
export function useProfile() {
  const { user, members, setUser, logout } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  // La scheda Profilo resta montata anche quando non è visibile: sappiamo quando
  // torna in primo piano per ricaricare i token e per dimenticare i segreti
  // temporanei (token appena creato, password digitate) quando la si lascia.
  const tabActive = useTabActive();

  const [name, setName] = useState(user?.name ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [savingColor, setSavingColor] = useState(false);

  const spaceQuery = useSpace();
  const [currency, setCurrency] = useState('');
  const [savingCurrency, setSavingCurrency] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const [invite, setInvite] = useState<Invite | null>(null);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copied, setCopied] = useState(false);

  const [exporting, setExporting] = useState(false);

  const [tokens, setTokens] = useState<ApiToken[]>([]);
  const [tokensLoading, setTokensLoading] = useState(true);
  const [tokenName, setTokenName] = useState('');
  const [creatingToken, setCreatingToken] = useState(false);
  const [createdToken, setCreatedToken] = useState<CreatedApiToken | null>(null);
  const [tokenCopied, setTokenCopied] = useState(false);

  const [pushStatus, setPushStatus] = useState<PushState | 'loading'>('loading');
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    if (spaceQuery.data) setCurrency(spaceQuery.data.space.currency);
  }, [spaceQuery.data]);

  useEffect(() => {
    let cancelled = false;
    void getPushState().then((state) => {
      if (!cancelled) setPushStatus(state);
    });
    // Se lo stato non arriva (permessi bloccati, browser capriccioso) non
    // lasciamo «Controllo…» per sempre: dopo qualche secondo mostriamo lo stato
    // non supportato, che l'utente può comunque riprovare ricaricando.
    const timeout = window.setTimeout(() => {
      if (!cancelled) setPushStatus((current) => (current === 'loading' ? 'unsupported' : current));
    }, 6000);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, []);

  const loadTokens = useCallback(async () => {
    try {
      const result = await api.get<{ tokens: ApiToken[] }>('/tokens');
      setTokens(result.tokens);
    } catch {
      toast('Impossibile caricare i token', 'error');
    } finally {
      setTokensLoading(false);
    }
  }, [toast]);

  // Carica i token quando la scheda diventa visibile (e al primo accesso).
  useEffect(() => {
    if (!tabActive) return;
    setTokensLoading(true);
    void loadTokens();
  }, [tabActive, loadTokens]);

  // Lasciando la scheda o cambiando utente, dimentica i segreti temporanei: un
  // token appena mostrato non deve ricomparire tornando al profilo.
  useEffect(() => {
    if (tabActive) return;
    setCreatedToken(null);
    setTokenCopied(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError(null);
    setInvite(null);
    setCopied(false);
  }, [tabActive]);

  useEffect(() => {
    setCreatedToken(null);
    setTokenCopied(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError(null);
    setInvite(null);
    setCopied(false);
    setName(user?.name ?? '');
  }, [user?.id]);

  const nowMs = Date.now();
  const isExpired = (token: ApiToken) =>
    Boolean(token.expiresAt && new Date(token.expiresAt).getTime() <= nowMs);
  const activeTokens = tokens.filter((token) => !isExpired(token));
  const expiredTokens = tokens.filter(isExpired);

  async function saveName(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Il nome non può essere vuoto');
      return;
    }
    setSavingName(true);
    setNameError(null);
    try {
      const result = await api.patch<{ user: PublicUser }>('/me', { name: trimmed });
      setUser(result.user);
      setName(result.user.name);
      // Riallinea le viste che mostrano il nome senza svuotare tutta la cache.
      void queryClient.invalidateQueries({ queryKey: ['overview'] });
      void queryClient.invalidateQueries({ queryKey: ['space'] });
      toast('Nome aggiornato');
    } catch (err) {
      setNameError(err instanceof ApiError ? err.message : 'Errore imprevisto');
    } finally {
      setSavingName(false);
    }
  }

  async function saveColor(color: string) {
    if (color === user?.color) return;
    setSavingColor(true);
    try {
      const result = await api.patch<{ user: PublicUser }>('/me', { color });
      setUser(result.user);
      void queryClient.invalidateQueries({ queryKey: ['overview'] });
      void queryClient.invalidateQueries({ queryKey: ['space'] });
      toast('Colore aggiornato');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
    } finally {
      setSavingColor(false);
    }
  }

  async function saveCurrency() {
    if (!spaceQuery.data || currency === spaceQuery.data.space.currency) return;
    setSavingCurrency(true);
    try {
      await api.patch('/space', { currency });
      void queryClient.invalidateQueries({ queryKey: ['space'] });
      void queryClient.invalidateQueries({ queryKey: ['overview'] });
      toast('Valuta aggiornata');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
      setCurrency(spaceQuery.data.space.currency);
    } finally {
      setSavingCurrency(false);
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    if (newPassword.length < 8) {
      setPasswordError('La nuova password deve avere almeno 8 caratteri');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Le due password non coincidono');
      return;
    }
    setSavingPassword(true);
    setPasswordError(null);
    try {
      await api.post('/me/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast('Password aggiornata');
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.message : 'Errore imprevisto');
    } finally {
      setSavingPassword(false);
    }
  }

  async function createInvite() {
    setCreatingInvite(true);
    try {
      const result = await api.post<Invite>('/invites');
      setInvite(result);
      setCopied(false);
      toast('Invito creato');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
    } finally {
      setCreatingInvite(false);
    }
  }

  async function copyInvite() {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(inviteUrl(invite.token));
      setCopied(true);
      toast('Link copiato');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Copia non riuscita: seleziona il link manualmente', 'error');
    }
  }

  async function exportCsv() {
    setExporting(true);
    try {
      await api.download('/export.csv');
      toast('Esportazione pronta');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
    } finally {
      setExporting(false);
    }
  }

  async function createToken(event: FormEvent) {
    event.preventDefault();
    const trimmed = tokenName.trim();
    if (!trimmed) {
      toast('Dai un nome al token', 'error');
      return;
    }
    setCreatingToken(true);
    try {
      const result = await api.post<{ token: CreatedApiToken }>('/tokens', { name: trimmed });
      setCreatedToken(result.token);
      setTokenName('');
      setTokenCopied(false);
      setTokens((current) => [
        {
          id: result.token.id,
          name: result.token.name,
          createdAt: result.token.createdAt,
          lastUsedAt: result.token.lastUsedAt,
          expiresAt: result.token.expiresAt,
        },
        ...current,
      ]);
      toast('Token creato');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
    } finally {
      setCreatingToken(false);
    }
  }

  async function copyToken() {
    if (!createdToken) return;
    try {
      await copyPlainText(createdToken.token);
      setTokenCopied(true);
      toast('Token copiato come testo semplice');
      window.setTimeout(() => setTokenCopied(false), 2000);
    } catch {
      toast('Copia non riuscita: seleziona il token manualmente', 'error');
    }
  }

  async function revokeToken(token: ApiToken): Promise<boolean> {
    try {
      await api.del(`/tokens/${token.id}`);
      setTokens((current) => current.filter((entry) => entry.id !== token.id));
      if (createdToken?.id === token.id) setCreatedToken(null);
      toast('Token revocato');
      return true;
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Errore imprevisto', 'error');
      return false;
    }
  }

  async function togglePush() {
    setPushBusy(true);
    try {
      if (pushStatus === 'subscribed') {
        await disablePush();
        toast('Notifiche disattivate');
      } else {
        await enablePush();
        toast('Notifiche attivate');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Errore imprevisto', 'error');
    } finally {
      try {
        setPushStatus(await getPushState());
      } catch {
        // Se lo stato non è leggibile, lascia quello precedente.
      }
      setPushBusy(false);
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return {
    user,
    members,
    spaceQuery,
    name,
    setName,
    nameError,
    savingName,
    savingColor,
    saveName,
    saveColor,
    currency,
    setCurrency,
    savingCurrency,
    saveCurrency,
    currentPassword,
    setCurrentPassword,
    newPassword,
    setNewPassword,
    confirmPassword,
    setConfirmPassword,
    passwordError,
    savingPassword,
    changePassword,
    invite,
    creatingInvite,
    copied,
    createInvite,
    copyInvite,
    exporting,
    exportCsv,
    tokens,
    tokensLoading,
    activeTokens,
    expiredTokens,
    tokenName,
    setTokenName,
    creatingToken,
    createdToken,
    tokenCopied,
    createToken,
    copyToken,
    revokeToken,
    pushStatus,
    pushBusy,
    togglePush,
    handleLogout,
  };
}
