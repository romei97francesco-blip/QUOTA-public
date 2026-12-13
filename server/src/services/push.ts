import { generateVAPIDKeys, sendNotification, setVapidDetails } from 'web-push';
import { config } from '../config.js';
import { db } from '../db.js';
import { nowIso } from '../lib/money.js';

export interface PushPayload {
  title: string;
  body: string;
  /** Percorso dell'app da aprire quando si tocca la notifica. */
  url?: string;
  /** Le notifiche con lo stesso tag si sostituiscono invece di accumularsi. */
  tag?: string;
}

interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

interface SubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

let vapidKeys: VapidKeys | null = null;
let configured = false;
let failed = false;

/**
 * Carica le chiavi VAPID: prima dall'ambiente, poi dal DB, altrimenti le genera
 * e le persiste. Le chiavi devono restare stabili: se cambiano, le iscrizioni
 * esistenti smettono di funzionare.
 */
function loadVapidKeys(): VapidKeys {
  if (vapidKeys) return vapidKeys;

  if (config.vapidPublicKey && config.vapidPrivateKey) {
    vapidKeys = { publicKey: config.vapidPublicKey, privateKey: config.vapidPrivateKey };
    return vapidKeys;
  }

  const row = db.prepare("SELECT value FROM settings WHERE key = 'vapid_keys'").get() as
    | { value: string }
    | undefined;
  if (row) {
    try {
      const parsed = JSON.parse(row.value) as VapidKeys;
      if (parsed.publicKey && parsed.privateKey) {
        vapidKeys = parsed;
        return vapidKeys;
      }
    } catch {
      // Chiavi corrotte: vengono rigenerate qui sotto.
    }
  }

  const generated = generateVAPIDKeys();
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('vapid_keys', ?)").run(
    JSON.stringify(generated),
  );
  vapidKeys = generated;
  return vapidKeys;
}

function ensureConfigured(): void {
  if (configured) return;
  const keys = loadVapidKeys();
  setVapidDetails(config.vapidSubject, keys.publicKey, keys.privateKey);
  configured = true;
}

export function isPushEnabled(): boolean {
  if (failed) return false;
  try {
    ensureConfigured();
    return true;
  } catch (err) {
    failed = true;
    console.error('Notifiche push non configurate:', err);
    return false;
  }
}

export function getPublicKey(): string | null {
  if (!isPushEnabled()) return null;
  return loadVapidKeys().publicKey;
}

export function saveSubscription(
  userId: number,
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  userAgent: string | null,
): void {
  const now = nowIso();
  db.prepare(
    `INSERT INTO push_subscriptions
       (user_id, endpoint, p256dh, auth, user_agent, created_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET
       user_id = excluded.user_id,
       p256dh = excluded.p256dh,
       auth = excluded.auth,
       user_agent = excluded.user_agent,
       last_seen_at = excluded.last_seen_at`,
  ).run(
    userId,
    subscription.endpoint,
    subscription.keys.p256dh,
    subscription.keys.auth,
    userAgent,
    now,
    now,
  );
}

export function removeSubscription(userId: number, endpoint: string): void {
  db.prepare('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?').run(
    userId,
    endpoint,
  );
}

export function countSubscriptions(userId: number): number {
  return (
    db.prepare('SELECT COUNT(*) AS c FROM push_subscriptions WHERE user_id = ?').get(userId) as {
      c: number;
    }
  ).c;
}

export type DeliveryResult = 'sent' | 'gone' | 'temporary' | 'permanent';

export interface DeliverySummary {
  /** Iscrizioni considerate (0 = nessun dispositivo iscritto). */
  attempted: number;
  delivered: number;
  gone: number;
  temporary: number;
  permanent: number;
}

async function sendToSubscription(
  row: SubscriptionRow,
  payload: PushPayload,
): Promise<DeliveryResult> {
  try {
    await sendNotification(
      { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
      JSON.stringify(payload),
      { TTL: 60 * 60 * 24 },
    );
    return 'sent';
  } catch (err) {
    const statusCode = (err as { statusCode?: number }).statusCode;
    // 404/410: l'iscrizione non è più valida (disinstallata o scaduta).
    if (statusCode === 404 || statusCode === 410) {
      try {
        db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(row.endpoint);
      } catch {
        // Il DB potrebbe essere già chiuso durante lo shutdown.
      }
      return 'gone';
    }
    // Errori di richiesta malformata o credenziali: ritentare non serve.
    if (statusCode === 400 || statusCode === 401 || statusCode === 403) {
      return 'permanent';
    }
    console.warn('Invio notifica push fallito:', statusCode ?? err);
    return 'temporary';
  }
}

/** Invia una notifica a tutti i dispositivi iscritti degli utenti indicati. */
export function notifyUsers(userIds: number[], payload: PushPayload): void {
  void notifyUsersAndWait(userIds, payload).catch((err) => {
    console.warn('Invio notifiche push non riuscito:', err);
  });
}

/** Come `notifyUsers`, ma attende che tutti gli invii siano terminati. */
export async function notifyUsersAndWait(
  userIds: number[],
  payload: PushPayload,
): Promise<DeliverySummary> {
  const summary: DeliverySummary = {
    attempted: 0,
    delivered: 0,
    gone: 0,
    temporary: 0,
    permanent: 0,
  };
  const ids = [...new Set(userIds)].filter((id) => Number.isInteger(id) && id > 0);
  if (ids.length === 0 || !isPushEnabled()) return summary;

  const placeholders = ids.map(() => '?').join(',');
  const rows = db
    .prepare(
      `SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id IN (${placeholders})`,
    )
    .all(...ids) as SubscriptionRow[];

  summary.attempted = rows.length;
  const results = await Promise.all(rows.map((row) => sendToSubscription(row, payload)));
  for (const result of results) {
    if (result === 'sent') summary.delivered += 1;
    else if (result === 'gone') summary.gone += 1;
    else if (result === 'permanent') summary.permanent += 1;
    else summary.temporary += 1;
  }
  return summary;
}

/** Invia una notifica a tutti gli altri membri dello spazio condiviso. */
export function notifyOthers(actorId: number, payload: PushPayload): void {
  const rows = db.prepare('SELECT id FROM users WHERE id <> ?').all(actorId) as {
    id: number;
  }[];
  notifyUsers(
    rows.map((row) => row.id),
    payload,
  );
}
