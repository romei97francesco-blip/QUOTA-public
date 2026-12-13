import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, type Variants } from 'motion/react';
import { AuthShell } from '../components/AuthShell';
import { CurrencySelect } from '../components/inputs';
import { useToast } from '../components/Toast';
import { Button, Field, TextInput } from '../components/ui';
import { ApiError, api } from '../lib/api';
import { celebrate } from '../lib/celebrate';
import { useSession } from '../lib/session';
import type { PublicUser } from '../lib/types';

interface SetupResponse {
  user: PublicUser;
  members: PublicUser[];
}

const formContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.2 } },
};

const formItem: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] } },
};

export default function Setup() {
  const { signIn } = useSession();
  const navigate = useNavigate();
  const toast = useToast();

  const [currency, setCurrency] = useState('EUR');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const result = await api.post<SetupResponse>('/setup', {
        currency,
        name: name.trim(),
        username: username.trim(),
        password,
      });
      signIn({ user: result.user, members: result.members });
      celebrate('big');
      toast('Benvenuto in Quota!', 'success', {
        label: 'Aggiungi spesa',
        onClick: () => navigate('/spese/nuova'),
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Errore imprevisto');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthShell title="Benvenuto in Quota" subtitle="Crea il tuo account.">
      <motion.form
        onSubmit={submit}
        className="space-y-4"
        initial="hidden"
        animate="show"
        variants={formContainer}
      >
        <motion.div variants={formItem}>
          <Field label="Valuta" htmlFor="setup-currency">
            <CurrencySelect id="setup-currency" value={currency} onChange={setCurrency} />
          </Field>
        </motion.div>

        <motion.div variants={formItem} className="space-y-4 border-t border-line pt-4">
          <Field label="Il tuo nome" htmlFor="setup-name">
            <TextInput
              id="setup-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              maxLength={60}
              required
            />
          </Field>

          <Field
            label="Nome utente"
            htmlFor="setup-username"
            hint="Lettere, numeri, punto, trattino o underscore."
          >
            <TextInput
              id="setup-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
            />
          </Field>

          <Field label="Password" htmlFor="setup-password" hint="Almeno 8 caratteri.">
            <TextInput
              id="setup-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              required
            />
          </Field>
        </motion.div>

        {error && (
          <p className="text-sm text-negative" role="alert">
            {error}
          </p>
        )}

        <motion.div variants={formItem}>
          <Button type="submit" block loading={saving}>
            Crea il mio spazio
          </Button>
        </motion.div>
      </motion.form>
    </AuthShell>
  );
}
