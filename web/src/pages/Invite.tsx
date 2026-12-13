import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AuthShell } from '../components/AuthShell';
import { Button, Field, LoadingBlock, TextInput } from '../components/ui';
import { ApiError, api } from '../lib/api';
import { useSession } from '../lib/session';
import type { PublicUser } from '../lib/types';

interface InviteInfo {
  valid: boolean;
  inviterName: string;
}

interface AcceptResponse {
  user: PublicUser;
  members: PublicUser[];
}

export default function Invite() {
  const { token = '' } = useParams();
  const { signIn, user } = useSession();
  const navigate = useNavigate();

  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    api
      .get<InviteInfo>(`/invites/${encodeURIComponent(token)}`)
      .then((result) => {
        if (active) setInfo(result);
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof ApiError ? err.message : 'Invito non valido o scaduto');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const result = await api.post<AcceptResponse>(`/invites/${encodeURIComponent(token)}/accept`, {
        name: name.trim(),
        username: username.trim(),
        password,
      });
      signIn({ user: result.user, members: result.members });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Errore imprevisto');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <AuthShell title="Invito">
        <LoadingBlock label="Verifico l'invito…" />
      </AuthShell>
    );
  }

  if (loadError || !info) {
    return (
      <AuthShell title="Invito non valido" subtitle={loadError ?? 'Questo invito non è più disponibile.'}>
        <p className="text-sm text-muted">
          Chiedi un nuovo link a chi ti ha invitato, oppure{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            accedi
          </Link>{' '}
          se hai già un account.
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Sei stato invitato"
      subtitle={`${info.inviterName} ti invita in Quota.`}
    >
      <form onSubmit={submit} className="space-y-4">
        <p className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-muted">
          Accettando crei il tuo account e condividi le spese con chi ti ha invitato.
        </p>
        {user && (
          <p className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-muted">
            Sei già connesso come <span className="font-medium text-ink">{user.name}</span>.
            Accettando l'invito creerai un nuovo account e la sessione corrente verrà sostituita.
          </p>
        )}
        <Field label="Il tuo nome" htmlFor="invite-name">
          <TextInput
            id="invite-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            maxLength={60}
            autoFocus
            required
          />
        </Field>

        <Field
          label="Nome utente"
          htmlFor="invite-username"
          hint="Lettere, numeri, punto, trattino o underscore."
        >
          <TextInput
            id="invite-username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
        </Field>

        <Field label="Password" htmlFor="invite-password" hint="Almeno 8 caratteri.">
          <TextInput
            id="invite-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            required
          />
        </Field>

        {error && (
          <p className="text-sm text-negative" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" block loading={saving}>
          Accetta l'invito
        </Button>
      </form>
    </AuthShell>
  );
}
