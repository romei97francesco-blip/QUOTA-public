import cookieParser from 'cookie-parser';
import compression from 'compression';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { attachUser } from './auth.js';
import { config } from './config.js';
import { HttpError } from './lib/errors.js';
import { authRouter } from './routes/auth.js';
import { expensesRouter } from './routes/expenses.js';
import { miscRouter } from './routes/misc.js';
import { overviewRouter } from './routes/overview.js';
import { pushRouter } from './routes/push.js';
import { quickExpenseRouter } from './routes/quickExpense.js';
import { settlementsRouter } from './routes/settlements.js';
import { shoppingRouter } from './routes/shopping.js';
import { spaceRouter } from './routes/space.js';
import { tokensRouter } from './routes/tokens.js';

// L'app è interamente self-hosted: tutto è servito dalla stessa origine.
// `style-src` include 'unsafe-inline' perché `index.html` usa uno <style> di
// splash e React/motion impostano attributi style inline; gli script restano
// limitati a 'self' (nessuno script inline nel bundle di produzione).
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use((_req, res, next) => {
    res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(compression());

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(attachUser);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api', authRouter);
  app.use('/api/space', spaceRouter);
  app.use('/api/expenses', expensesRouter);
  app.use('/api/settlements', settlementsRouter);
  app.use('/api/shopping', shoppingRouter);
  app.use('/api/overview', overviewRouter);
  app.use('/api/push', pushRouter);
  app.use('/api/quick-expense', quickExpenseRouter);
  app.use('/api/tokens', tokensRouter);
  app.use('/api', miscRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Risorsa non trovata' });
  });

  const indexPath = path.join(config.webDist, 'index.html');
  const hasWeb = fs.existsSync(indexPath);

  if (hasWeb) {
    app.use(
      express.static(config.webDist, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );

    // La pagina di inserimento rapido ha un HTML dedicato con il manifest
    // `start_url: "/quick"`: così l'icona aggiunta alla Home apre direttamente
    // il modulo invece della dashboard.
    app.get('/quick', (_req, res) => {
      const quickIndex = path.join(config.webDist, 'quick.html');
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(fs.existsSync(quickIndex) ? quickIndex : indexPath);
    });

    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      if (req.path === '/api' || req.path.startsWith('/api/')) return next();
      if (path.extname(req.path)) return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexPath);
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    if (
      typeof err === 'object' &&
      err !== null &&
      'type' in err &&
      (err as { type?: string }).type === 'entity.parse.failed'
    ) {
      res.status(400).json({ error: 'Richiesta non valida' });
      return;
    }
    if (
      typeof err === 'object' &&
      err !== null &&
      'type' in err &&
      (err as { type?: string }).type === 'entity.too.large'
    ) {
      res.status(413).json({ error: 'Richiesta troppo grande' });
      return;
    }
    if (typeof err === 'object' && err !== null && 'code' in err) {
      const code = (err as { code?: string }).code;
      if (code?.startsWith('SQLITE_CONSTRAINT')) {
        res.status(409).json({ error: 'Operazione non consentita' });
        return;
      }
    }
    console.error(err);
    res.status(500).json({ error: 'Errore interno del server' });
  });

  return app;
}
