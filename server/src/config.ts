import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// Determina quanto fidarsi di X-Forwarded-For. Il default `loopback` è sicuro sia
// in accesso diretto (un client remoto non è loopback, quindi l'header è ignorato)
// sia dietro `tailscale serve` (il proxy parla da 127.0.0.1 e l'header è attendibile).
// Accetta `true`/`false`, un numero di hop oppure una stringa (es. `loopback`, un IP/CIDR).
function parseTrustProxy(raw: string | undefined): boolean | number | string {
  const value = raw?.trim();
  if (!value) return 'loopback';
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 8787),
  dataDir: process.env.DATA_DIR ?? path.resolve(here, '../data'),
  webDist: process.env.WEB_DIST ? path.resolve(process.env.WEB_DIST) : path.resolve(here, '../../web/dist'),
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  sessionDays: Number(process.env.SESSION_DAYS ?? 30),
  isProd: process.env.NODE_ENV === 'production',
  maxMembers: Number(process.env.MAX_MEMBERS ?? 20),
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  // Fuso orario usato per la data civile di "oggi" e per i confini di mese dei
  // promemoria. Non dipende dal fuso del processo: impostando `QUOTA_TIMEZONE`
  // (default Europe/Rome) la data scelta dall'utente resta stabile anche se il
  // server gira in UTC. Non modifica la configurazione reale della VPS.
  timeZone: process.env.QUOTA_TIMEZONE?.trim() || 'Europe/Rome',
  // Web Push: se le chiavi non sono fornite vengono generate al primo avvio e
  // salvate nella tabella `settings`, così restano valide tra i riavvii.
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY?.trim() || undefined,
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY?.trim() || undefined,
  // Apple rifiuta `localhost` come subject VAPID (403 BadJwtToken): il default
  // usa un dominio valido; in produzione conviene impostare l'URL HTTPS dell'app
  // o un indirizzo email reale.
  vapidSubject: process.env.VAPID_SUBJECT?.trim() || 'mailto:quota@example.com',
};

export const SESSION_COOKIE = 'quota_sid';
