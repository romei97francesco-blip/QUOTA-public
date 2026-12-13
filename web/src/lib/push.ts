import { api } from './api';

export type PushState = 'unsupported' | 'denied' | 'subscribed' | 'available';

interface PushConfig {
  enabled: boolean;
  publicKey: string | null;
  subscriptionCount: number;
}

function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function decodeKey(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(normalized);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function ensureRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
}

async function getSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

function subscriptionPayload(subscription: PushSubscription) {
  const json = subscription.toJSON();
  return {
    endpoint: subscription.endpoint,
    keys: {
      p256dh: json.keys?.p256dh ?? '',
      auth: json.keys?.auth ?? '',
    },
  };
}

export async function getPushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const subscription = await getSubscription();
  return subscription ? 'subscribed' : 'available';
}

/** Chiede il permesso e iscrive questo dispositivo alle notifiche. */
export async function enablePush(): Promise<void> {
  if (!pushSupported()) {
    throw new Error('Questo browser non supporta le notifiche push.');
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Permesso notifiche non concesso.');
  }

  const config = await api.get<PushConfig>('/push/config');
  if (!config.enabled || !config.publicKey) {
    throw new Error('Le notifiche non sono configurate sul server.');
  }

  const registration = await ensureRegistration();
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeKey(config.publicKey),
    });
  }
  await api.post('/push/subscribe', subscriptionPayload(subscription));
}

/** Disiscrive questo dispositivo e rimuove l'iscrizione dal server. */
export async function disablePush(): Promise<void> {
  const subscription = await getSubscription();
  if (!subscription) return;
  try {
    await api.post('/push/unsubscribe', { endpoint: subscription.endpoint });
  } finally {
    await subscription.unsubscribe();
  }
}

/**
 * Al logout rimuove l'iscrizione lato server ma conserva quella del browser:
 * al prossimo accesso `syncPush` la riassegna all'utente corrente.
 */
export async function detachPush(): Promise<void> {
  const subscription = await getSubscription();
  if (!subscription) return;
  await api.post('/push/unsubscribe', { endpoint: subscription.endpoint });
}

/**
 * Se il permesso è già stato concesso, riallinea l'iscrizione esistente con
 * l'utente attualmente autenticato (utile dopo un cambio account sul dispositivo).
 */
export async function syncPush(): Promise<void> {
  if (!pushSupported() || Notification.permission !== 'granted') return;
  const subscription = await getSubscription();
  if (!subscription) return;
  await api.post('/push/subscribe', subscriptionPayload(subscription));
}
