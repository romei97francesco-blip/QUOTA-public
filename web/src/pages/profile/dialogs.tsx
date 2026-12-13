import { Smartphone } from 'lucide-react';
import { Dialog } from '../../components/Dialog';
import { Button } from '../../components/ui';
import type { ApiToken } from '../../lib/types';
import { CopyField } from './helpers';

export function LogoutDialog({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Uscire da Quota?"
      description="Dovrai accedere di nuovo su questo dispositivo. Le spese e i dati restano al sicuro."
    >
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Annulla
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          Esci
        </Button>
      </div>
    </Dialog>
  );
}

export function RevokeTokenDialog({
  token,
  revoking,
  onClose,
  onConfirm,
}: {
  token: ApiToken | null;
  revoking: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      open={token !== null}
      onClose={onClose}
      title="Revocare il token?"
      description={token ? `“${token.name}” smetterà di funzionare immediatamente.` : undefined}
    >
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Annulla
        </Button>
        <Button variant="danger" loading={revoking} onClick={onConfirm}>
          Revoca
        </Button>
      </div>
    </Dialog>
  );
}

export function QuickAddGuideDialog({
  open,
  onClose,
  quickAddUrl,
  onOpenQuick,
}: {
  open: boolean;
  onClose: () => void;
  quickAddUrl: string;
  onOpenQuick: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Spesa rapida dalla Home"
      description="Un'icona che apre un modulo essenziale: scrivi la spesa e l'importo, salvi, fatto."
    >
      <ol className="space-y-5 text-sm">
        <li>
          <p className="font-medium text-ink">1. Apri la pagina in Safari</p>
          <p className="mt-1 text-xs text-muted">
            Copia l'indirizzo e aprilo in Safari sul telefono.
          </p>
          <div className="mt-2">
            <CopyField label="Indirizzo" value={quickAddUrl} />
          </div>
          <Button className="mt-2" variant="secondary" onClick={onOpenQuick}>
            <Smartphone className="h-4 w-4" aria-hidden />
            Apri spesa rapida
          </Button>
        </li>

        <li>
          <p className="font-medium text-ink">2. Aggiungi alla Home</p>
          <p className="mt-1 text-xs text-muted">
            In Safari tocca <span className="text-ink">Condividi</span> (il quadrato con la
            freccia), poi <span className="text-ink">Aggiungi alla schermata Home</span> e conferma{' '}
            <span className="text-ink">Aggiungi</span>.
          </p>
        </li>

        <li>
          <p className="font-medium text-ink">3. Usala</p>
          <p className="mt-1 text-xs text-muted">
            Tocca l'icona «Spesa», scrivi che spesa è e l'importo, poi
            <span className="text-ink"> Salva spesa</span>. Finisce nello spazio condiviso, pagata
            da te e divisa in parti uguali.
          </p>
        </li>

        <li>
          <p className="font-medium text-ink">4. Notifica di conferma</p>
          <p className="mt-1 text-xs text-muted">
            Nella pagina rapida tocca <span className="text-ink">Attiva notifica di conferma</span>:
            dopo ogni salvataggio ricevi un avviso con spesa e importo.
          </p>
        </li>
      </ol>

      <p className="mt-4 rounded-xl border border-line bg-white/[0.02] p-3 text-xs text-muted">
        Se l'icona apre la pagina di accesso, accedi una volta: la sessione resta memorizzata sul
        dispositivo.
      </p>

      <div className="mt-4 flex justify-end">
        <Button onClick={onClose}>Fatto</Button>
      </div>
    </Dialog>
  );
}
