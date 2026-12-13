import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AuthShell } from '../components/AuthShell';
import { Button, Field, TextInput } from '../components/ui';
import { ApiError, api } from '../lib/api';
import { useSession } from '../lib/session';
import type { PublicUser } from '../lib/types';

interface LoginResponse {
  user: PublicUser;
  members: PublicUser[];
}

export default function Login() {
  const { signIn } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const next = new URLSearchParams(location.search).get('next');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const result = await api.post<LoginResponse>('/login', {
        username: username.trim(),
        password,
      });
      signIn({ user: result.user, members: result.members });
      navigate(next && next.startsWith('/') ? next : '/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Errore imprevisto');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthShell title="Bentornato" subtitle="Accedi per vedere le vostre spese.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome utente" htmlFor="login-username">
          <TextInput
            id="login-username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            required
          />
        </Field>

        <Field label="Password" htmlFor="login-password">
          <TextInput
            id="login-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
        </Field>

        {error && (
          <p className="text-sm text-negative" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" block loading={saving}>
          Accedi
        </Button>
      </form>
    </AuthShell>
  );
}
