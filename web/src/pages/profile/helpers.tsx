import { useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import { useToast } from '../../components/Toast';
import { Button, Card, TextInput } from '../../components/ui';

export const COLORS = [
  '#c9f24d',
  '#8f7dff',
  '#5ee6a8',
  '#ff7a6b',
  '#5cc8ff',
  '#ffb86b',
  '#e879f9',
  '#ff8fb1',
];

export interface Invite {
  token: string;
  expiresAt: string;
}

export function inviteUrl(token: string): string {
  return `${window.location.origin}/invito/${token}`;
}

/**
 * Copia solo testo semplice. Su iOS la clipboard può contenere anche RTF: se
 * incollato nel campo URL di Comandi rapidi, RTF viene rifiutato con “Errore di
 * conversione”. `writeText` scrive solo `text/plain`; il textarea è un fallback
 * per i browser/PWA senza Clipboard API.
 */
export async function copyPlainText(value: string): Promise<void> {
  // `ClipboardItem` con solo `text/plain` evita che iOS aggiunga una
  // rappresentazione RTF che Comandi rapidi poi rifiuta.
  if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    try {
      const item = new ClipboardItem({
        'text/plain': new Blob([value], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return;
    } catch {
      // Prova `writeText` e poi il fallback.
    }
  }
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch {
      // Prova il fallback sotto.
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-1000px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  textarea.remove();
  if (!ok) throw new Error('copy failed');
}

export function SectionCard({
  index,
  title,
  description,
  children,
}: {
  index: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-baseline gap-2">
        <span className="font-mono text-[10px] font-medium tracking-[0.2em] text-primary">
          {index}
        </span>
        <h2 className="font-display text-2xl text-ink">{title}</h2>
      </div>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  );
}

export function CopyField({ label, value }: { label: string; value: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await copyPlainText(value);
      setCopied(true);
      toast('Copiato come testo semplice');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Copia non riuscita: seleziona il testo manualmente', 'error');
    }
  }

  return (
    <div>
      <p className="label">{label}</p>
      <div className="mt-1 flex gap-2">
        <TextInput
          readOnly
          value={value}
          onFocus={(event) => event.currentTarget.select()}
          onCopy={(event) => {
            if (!event.clipboardData) return;
            event.preventDefault();
            event.clipboardData.setData('text/plain', value);
          }}
          className="min-w-0 flex-1 font-mono text-xs"
          aria-label={label}
        />
        <Button variant="secondary" size="sm" onClick={() => void copy()}>
          {copied ? (
            <Check className="h-4 w-4" aria-hidden />
          ) : (
            <Copy className="h-4 w-4" aria-hidden />
          )}
          {copied ? 'Copiato' : 'Copia'}
        </Button>
      </div>
    </div>
  );
}
