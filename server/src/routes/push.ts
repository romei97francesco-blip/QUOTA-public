import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth.js';
import { parseBody } from '../lib/validate.js';
import {
  countSubscriptions,
  getPublicKey,
  removeSubscription,
  saveSubscription,
} from '../services/push.js';

export const pushRouter = Router();
pushRouter.use(requireAuth);

pushRouter.get('/config', (req, res) => {
  const publicKey = getPublicKey();
  res.json({
    enabled: publicKey !== null,
    publicKey,
    subscriptionCount: countSubscriptions(req.user!.id),
  });
});

// Gli endpoint Web Push sono sempre HTTPS. Rifiutare altri schemi evita che un
// endpoint arbitrario venga usato per richieste verso host interni (SSRF).
const endpointSchema = z
  .string()
  .trim()
  .min(1, 'Endpoint mancante')
  .max(2048, 'Endpoint troppo lungo')
  .refine((value) => {
    try {
      return new URL(value).protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Endpoint non valido');

const subscribeSchema = z.object({
  endpoint: endpointSchema,
  keys: z.object({
    p256dh: z.string().trim().min(1).max(512),
    auth: z.string().trim().min(1).max(512),
  }),
});

pushRouter.post('/subscribe', (req, res) => {
  const data = parseBody(subscribeSchema, req.body);
  saveSubscription(req.user!.id, data, req.get('user-agent') ?? null);
  res.status(201).json({ ok: true });
});

const unsubscribeSchema = z.object({ endpoint: endpointSchema });

pushRouter.post('/unsubscribe', (req, res) => {
  const data = parseBody(unsubscribeSchema, req.body);
  removeSubscription(req.user!.id, data.endpoint);
  res.json({ ok: true });
});
