import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  BellOff,
  Check,
  Copy,
  Download,
  KeyRound,
  LogOut,
  Smartphone,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { Avatar } from '../components/Avatar';
import { CurrencySelect } from '../components/inputs';
import { Reveal } from '../components/Reveal';
import { TiltCard } from '../components/TiltCard';
import { Badge, Button, Card, Field, TextInput } from '../components/ui';
import { cx } from '../lib/cx';
import { formatDateTime, readableText } from '../lib/format';
import type { ApiToken } from '../lib/types';
import { COLORS, SectionCard, inviteUrl } from './profile/helpers';
import { LogoutDialog, QuickAddGuideDialog, RevokeTokenDialog } from './profile/dialogs';
import { useProfile } from './profile/useProfile';

export default function Profile() {
  const {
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
  } = useProfile();

  const navigate = useNavigate();
  const [guideOpen, setGuideOpen] = useState(false);
  const [pendingRevoke, setPendingRevoke] = useState<ApiToken | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  if (!user) return null;

  const quickAddUrl = `${window.location.origin}/quick`;

  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const iosHint = isIos && !isStandalone;

  async function handleRevoke() {
    if (!pendingRevoke) return;
    setRevoking(true);
    const ok = await revokeToken(pendingRevoke);
    setRevoking(false);
    if (ok) setPendingRevoke(null);
  }

  return (
    <Reveal className="space-y-5">
      <TiltCard radius="1.5rem">
        <Card glyph={user.name.charAt(0).toUpperCase()} className="rounded-3xl p-5">
          <div className="relative flex items-center gap-4">
            <Avatar
              user={user}
              size="lg"
              className="h-20 w-20 text-2xl ring-2 ring-primary/60 ring-offset-2 ring-offset-surface"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate font-display text-3xl leading-none text-ink">{user.name}</p>
                <Badge tone="primary">Tu</Badge>
              </div>
              <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
                @{user.username}
              </p>
            </div>
          </div>
        </Card>
      </TiltCard>

      <SectionCard index="01" title="I tuoi dati">
        <form onSubmit={saveName} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[12rem] flex-1">
            <Field label="Nome" htmlFor="profile-name" error={nameError}>
              <TextInput
                id="profile-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={60}
                autoComplete="name"
              />
            </Field>
          </div>
          <Button type="submit" loading={savingName}>
            Salva nome
          </Button>
        </form>

        <div className="mt-5">
          <p className="label">Colore</p>
          <p className="mt-1 text-xs text-muted">Compare accanto alle tue spese e ai tuoi saldi.</p>
          <div className="mt-2.5 grid grid-cols-4 gap-2 sm:grid-cols-8">
            {COLORS.map((color) => {
              const active = color === user.color;
              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => void saveColor(color)}
                  disabled={savingColor}
                  aria-label={`Colore ${color}`}
                  aria-pressed={active}
                  className={cx(
                    'flex h-9 w-full items-center justify-center rounded-lg transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
                    active ? 'ring-2 ring-ink/40' : 'hover:scale-105',
                    savingColor && 'cursor-not-allowed opacity-60',
                  )}
                  style={{ backgroundColor: color }}
                >
                  {active && (
                    <Check className="h-4 w-4" style={{ color: readableText(color) }} aria-hidden />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        index="02"
        title="Valuta"
        description="La valuta dello spazio condiviso. Puoi cambiarla finché non registri movimenti."
      >
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[12rem] flex-1">
            <Field label="Valuta" htmlFor="profile-currency">
              <CurrencySelect id="profile-currency" value={currency} onChange={setCurrency} />
            </Field>
          </div>
          <Button
            loading={savingCurrency}
            disabled={!spaceQuery.data || currency === spaceQuery.data.space.currency}
            onClick={() => void saveCurrency()}
          >
            Salva valuta
          </Button>
        </div>
      </SectionCard>

      <SectionCard
        index="03"
        title="Membri"
        description="Tutte le persone che condividono le spese con te."
      >
        <ul className="divide-y divide-line">
          {members.map((member) => (
            <li key={member.id} className="flex items-center gap-3 py-2.5">
              <Avatar user={member} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{member.name}</p>
                <p className="truncate font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                  @{member.username}
                </p>
              </div>
              {member.id === user.id && <Badge tone="primary">Tu</Badge>}
            </li>
          ))}
        </ul>
      </SectionCard>

      <SectionCard
        index="04"
        title="Invita qualcuno"
        description="Genera un link valido per 7 giorni. Chi lo apre crea il proprio account e condivide le spese con te."
      >
        {invite ? (
          <div className="space-y-3">
            <Field label="Link d'invito" htmlFor="profile-invite">
              <div className="flex flex-wrap gap-2">
                <TextInput
                  id="profile-invite"
                  readOnly
                  value={inviteUrl(invite.token)}
                  onFocus={(event) => event.currentTarget.select()}
                  className="min-w-[12rem] flex-1"
                />
                <Button variant="secondary" onClick={() => void copyInvite()}>
                  {copied ? (
                    <Check className="h-4 w-4" aria-hidden />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden />
                  )}
                  {copied ? 'Copiato' : 'Copia'}
                </Button>
              </div>
            </Field>
            <p className="text-xs text-muted">Scade il {formatDateTime(invite.expiresAt)}.</p>
            <Button
              variant="ghost"
              size="sm"
              loading={creatingInvite}
              onClick={() => void createInvite()}
            >
              Genera un nuovo link
            </Button>
          </div>
        ) : (
          <Button loading={creatingInvite} onClick={() => void createInvite()}>
            <UserPlus className="h-4 w-4" aria-hidden />
            Crea link d'invito
          </Button>
        )}
      </SectionCard>

      <SectionCard
        index="05"
        title="Password"
        description="Cambiala quando vuoi: le altre sessioni verranno disconnesse."
      >
        <form onSubmit={changePassword} className="space-y-4">
          <Field label="Password attuale" htmlFor="profile-current-password">
            <TextInput
              id="profile-current-password"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nuova password" htmlFor="profile-new-password" hint="Almeno 8 caratteri.">
              <TextInput
                id="profile-new-password"
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                required
              />
            </Field>
            <Field label="Conferma password" htmlFor="profile-confirm-password">
              <TextInput
                id="profile-confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                required
              />
            </Field>
          </div>
          {passwordError && (
            <p className="text-sm text-negative" role="alert">
              {passwordError}
            </p>
          )}
          <Button type="submit" loading={savingPassword}>
            <KeyRound className="h-4 w-4" aria-hidden />
            Aggiorna password
          </Button>
        </form>
      </SectionCard>

      <SectionCard
        index="06"
        title="Notifiche"
        description="Ricevi un avviso su questo dispositivo quando qualcuno aggiunge una spesa, una saldatura o un prodotto alla lista, e un promemoria di fine mese con i debiti ancora aperti."
      >
        {pushStatus === 'loading' ? (
          <p className="text-sm text-muted">Controllo…</p>
        ) : pushStatus === 'unsupported' ? (
          <p className="text-sm text-muted">
            {iosHint
              ? 'Su iPhone e iPad aggiungi Quota alla schermata Home per ricevere le notifiche.'
              : 'Questo browser non supporta le notifiche push.'}
          </p>
        ) : pushStatus === 'denied' ? (
          <p className="text-sm text-muted">
            Le notifiche sono bloccate per questo sito. Riattivale dalle impostazioni del browser.
          </p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-ink-soft">
              {pushStatus === 'subscribed' ? (
                <Bell className="h-4 w-4 text-primary" aria-hidden />
              ) : (
                <BellOff className="h-4 w-4 text-muted" aria-hidden />
              )}
              <span>
                {pushStatus === 'subscribed'
                  ? 'Attive su questo dispositivo'
                  : 'Non attive su questo dispositivo'}
              </span>
            </div>
            <Button
              variant={pushStatus === 'subscribed' ? 'secondary' : 'primary'}
              loading={pushBusy}
              onClick={() => void togglePush()}
            >
              {pushStatus === 'subscribed' ? 'Disattiva' : 'Attiva notifiche'}
            </Button>
          </div>
        )}
      </SectionCard>

      <SectionCard
        index="07"
        title="Token API"
        description="Crea un token per collegare Scorciatoie iOS o altri strumenti. Vale come la tua password: mostralo una volta e conservalo in un posto sicuro."
      >
        <form onSubmit={createToken} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[12rem] flex-1">
            <Field label="Nome del token" htmlFor="profile-token-name">
              <TextInput
                id="profile-token-name"
                value={tokenName}
                onChange={(event) => setTokenName(event.target.value)}
                placeholder="Scorciatoia iOS"
                maxLength={60}
              />
            </Field>
          </div>
          <Button type="submit" loading={creatingToken}>
            <Smartphone className="h-4 w-4" aria-hidden />
            Crea token
          </Button>
        </form>

        {createdToken && (
          <div className="mt-4 rounded-xl border border-primary/30 bg-primary-soft p-3">
            <p className="label text-primary-ink">Token creato · copialo ora</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <TextInput
                readOnly
                value={createdToken.token}
                onFocus={(event) => event.currentTarget.select()}
                onCopy={(event) => {
                  if (!event.clipboardData) return;
                  event.preventDefault();
                  event.clipboardData.setData('text/plain', createdToken.token);
                }}
                className="min-w-[12rem] flex-1 font-mono text-xs"
                aria-label="Token appena creato"
              />
              <Button variant="secondary" onClick={() => void copyToken()}>
                {tokenCopied ? (
                  <Check className="h-4 w-4" aria-hidden />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden />
                )}
                {tokenCopied ? 'Copiato' : 'Copia'}
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted">
              Non sarà più visibile dopo aver lasciato questa pagina.
            </p>
          </div>
        )}

        <div className="mt-5">
          <p className="label">Token attivi</p>
          {tokensLoading ? (
            <p className="mt-2 text-sm text-muted">Carico…</p>
          ) : activeTokens.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Nessun token attivo.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {activeTokens.map((token) => (
                <li key={token.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{token.name}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      Creato il {formatDateTime(token.createdAt)}
                      {token.lastUsedAt
                        ? ` · ultimo uso ${formatDateTime(token.lastUsedAt)}`
                        : ' · mai usato'}
                      {token.expiresAt ? ` · scade il ${formatDateTime(token.expiresAt)}` : ''}
                    </p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setPendingRevoke(token)}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                    Revoca
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {!tokensLoading && expiredTokens.length > 0 && (
            <div className="mt-5">
              <p className="label">Scaduti</p>
              <ul className="mt-2 divide-y divide-line">
                {expiredTokens.map((token) => (
                  <li key={token.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 truncate text-sm font-medium text-muted">
                        {token.name}
                        <Badge tone="neutral">Scaduto</Badge>
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        Creato il {formatDateTime(token.createdAt)}
                        {token.expiresAt ? ` · scaduto il ${formatDateTime(token.expiresAt)}` : ''}
                      </p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setPendingRevoke(token)}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                      Elimina
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </SectionCard>

      <SectionCard
        index="08"
        title="Spesa rapida"
        description="Un'icona sulla Home di iPhone che apre un modulo essenziale: scrivi la spesa e l'importo, salvi, fatto. Non serve configurare Comandi rapidi."
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">Icona sulla Home</p>
            <p className="mt-0.5 text-xs text-muted">
              Aggiungi la pagina di inserimento rapido alla schermata Home di iOS.
            </p>
          </div>
          <Button variant="secondary" onClick={() => setGuideOpen(true)}>
            <Smartphone className="h-4 w-4" aria-hidden />
            Come installarlo
          </Button>
        </div>
      </SectionCard>

      <SectionCard index="09" title="Dati" description="Scarica una copia delle spese in formato CSV.">
        <Button variant="secondary" loading={exporting} onClick={() => void exportCsv()}>
          <Download className="h-4 w-4" aria-hidden />
          Esporta CSV
        </Button>
      </SectionCard>

      <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <p className="font-medium text-ink">Esci da Quota</p>
          <p className="text-sm text-muted">Dovrai accedere di nuovo su questo dispositivo.</p>
        </div>
        <Button variant="danger" onClick={() => setConfirmLogout(true)}>
          <LogOut className="h-4 w-4" aria-hidden />
          Esci
        </Button>
      </Card>

      <LogoutDialog
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          void handleLogout();
        }}
      />

      <RevokeTokenDialog
        token={pendingRevoke}
        revoking={revoking}
        onClose={() => setPendingRevoke(null)}
        onConfirm={() => void handleRevoke()}
      />

      <QuickAddGuideDialog
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        quickAddUrl={quickAddUrl}
        onOpenQuick={() => {
          setGuideOpen(false);
          navigate('/quick');
        }}
      />
    </Reveal>
  );
}
