import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

// config.ts e db.ts leggono l'ambiente all'import: va impostato prima.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quota-it-'));
process.env.DATA_DIR = dataDir;
process.env.WEB_DIST = path.join(dataDir, 'web-dist-assente');
process.env.NODE_ENV = 'test';
// In test il client si collega da loopback: disattiviamo `trust proxy` così un
// header X-Forwarded-For non può alterare req.ip (verifica anti-spoofing).
process.env.TRUST_PROXY = 'false';

const { createApp } = await import('./app.js');
const { db } = await import('./db.js');

const app = createApp();
let server: Server | undefined;
let baseUrl = '';

before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server?.address();
  if (!address || typeof address === 'string') throw new Error('Indirizzo di test non valido');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server?.close(() => resolve()));
  }
  db.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

interface ApiResult<T = any> {
  status: number;
  body: T;
  text: string;
}

class Client {
  cookie = '';
  bearer = '';

  constructor(bearer = '') {
    this.bearer = bearer;
  }

  async call<T = any>(
    method: string,
    route: string,
    body?: unknown,
    extraHeaders?: Record<string, string>,
  ): Promise<ApiResult<T>> {
    const headers: Record<string, string> = { ...extraHeaders };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (this.cookie) headers.cookie = this.cookie;
    if (this.bearer) headers.authorization = `Bearer ${this.bearer}`;

    const res = await fetch(baseUrl + route, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    for (const cookie of res.headers.getSetCookie()) {
      const pair = cookie.split(';', 1)[0];
      if (pair.startsWith('quota_sid=')) this.cookie = pair;
    }

    const text = await res.text();
    let parsed: any;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    return { status: res.status, body: parsed, text };
  }

  get<T = any>(route: string) {
    return this.call<T>('GET', route);
  }
  post<T = any>(route: string, body?: unknown) {
    return this.call<T>('POST', route, body);
  }
  postIdem<T = any>(route: string, body: unknown, key: string) {
    return this.call<T>('POST', route, body, { 'Idempotency-Key': key });
  }
  patch<T = any>(route: string, body?: unknown) {
    return this.call<T>('PATCH', route, body);
  }
  del<T = any>(route: string) {
    return this.call<T>('DELETE', route);
  }
}

let alice: Client;
let bob: Client;
let groupId = 0;
let aliceId = 0;
let bobId = 0;
let expenseId = 0;

// L'app usa un unico spazio condiviso: i test che verificano saldi esatti devono
// partire da una situazione pulita. Questa funzione azzera i movimenti contabili
// (le quote e i commenti seguono le spese per ON DELETE CASCADE).
function resetFinancials(): void {
  db.prepare('DELETE FROM expenses').run();
  db.prepare('DELETE FROM settlements').run();
  db.prepare('DELETE FROM activity').run();
  db.prepare('DELETE FROM idempotency_keys').run();
}

test('lo stato iniziale non è configurato', async () => {
  const res = await new Client().get('/api/status');
  assert.equal(res.status, 200);
  assert.equal(res.body.configured, false);
  assert.equal(res.body.memberCount, 0);
});

test('le rotte protette richiedono autenticazione', async () => {
  const res = await new Client().get('/api/overview');
  assert.equal(res.status, 401);
});

test('il setup crea utente e sessione', async () => {
  alice = new Client();
  const res = await alice.post('/api/setup', {
    currency: 'eur',
    name: 'Alice',
    username: 'alice',
    password: 'password123',
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.username, 'alice');
  assert.equal(res.body.members.length, 1);
  assert.ok(alice.cookie.startsWith('quota_sid='));
  aliceId = res.body.user.id;

  // Lo spazio condiviso è unico e viene creato alla configurazione.
  const space = db.prepare('SELECT id, currency FROM groups ORDER BY id LIMIT 1').get() as {
    id: number;
    currency: string;
  };
  assert.equal(space.currency, 'EUR');
  groupId = space.id;

  const again = await new Client().post('/api/setup', {
    currency: 'EUR',
    name: 'Eve',
    username: 'eve',
    password: 'password123',
  });
  assert.equal(again.status, 409);
});

test('credenziali errate vengono rifiutate', async () => {
  const res = await new Client().post('/api/login', { username: 'alice', password: 'sbagliata' });
  assert.equal(res.status, 401);
});

test("l'invito viene creato e accettato da Bob", async () => {
  const inv = await alice.post('/api/invites');
  assert.equal(inv.status, 201);
  const token: string = inv.body.token;
  assert.ok(token);

  const info = await new Client().get(`/api/invites/${token}`);
  assert.equal(info.status, 200);
  assert.equal(info.body.inviterName, 'Alice');
  assert.equal(info.body.valid, true);

  bob = new Client();
  const accepted = await bob.post(`/api/invites/${token}/accept`, {
    name: 'Bob',
    username: 'bob',
    password: 'password123',
  });
  assert.equal(accepted.status, 201);
  bobId = accepted.body.user.id;
  assert.ok(bob.cookie.startsWith('quota_sid='));

  // Un invito si usa una sola volta.
  const reused = await new Client().post(`/api/invites/${token}/accept`, {
    name: 'Mallory',
    username: 'mallory',
    password: 'password123',
  });
  assert.equal(reused.status, 404);
});

test('Bob accede con le proprie credenziali', async () => {
  const fresh = new Client();
  const res = await fresh.post('/api/login', { username: 'bob', password: 'password123' });
  assert.equal(res.status, 200);
  assert.equal(res.body.user.id, bobId);
});

test('una spesa equa aggiorna i saldi e i trasferimenti suggeriti', async () => {
  const res = await alice.post('/api/expenses', {
    groupId,
    description: 'Spesa settimanale',
    amount: 100,
    category: 'food',
    spentOn: '2025-01-15',
    paidBy: aliceId,
    splitType: 'equal',
    participants: [{ userId: aliceId }, { userId: bobId }],
  });
  assert.equal(res.status, 201);
  expenseId = res.body.expense.id;
  assert.equal(res.body.expense.settled, false);
  const shares = res.body.expense.shares as { shareCents: number }[];
  assert.equal(shares.length, 2);
  assert.deepEqual(
    shares.map((s) => s.shareCents).sort((a, b) => a - b),
    [5000, 5000],
  );

  const detail = await alice.get('/api/space');
  assert.equal(detail.status, 200);
  const nets = new Map<number, number>(
    (detail.body.balances.nets as { userId: number; netCents: number }[]).map((n) => [
      n.userId,
      n.netCents,
    ]),
  );
  assert.equal(nets.get(aliceId), 5000);
  assert.equal(nets.get(bobId), -5000);

  const transfers = detail.body.balances.transfers as {
    fromUserId: number;
    toUserId: number;
    amountCents: number;
  }[];
  assert.equal(transfers.length, 1);
  assert.equal(transfers[0].fromUserId, bobId);
  assert.equal(transfers[0].toUserId, aliceId);
  assert.equal(transfers[0].amountCents, 5000);
});

test('i commenti vengono salvati sulla spesa', async () => {
  const res = await bob.post(`/api/expenses/${expenseId}/comments`, { body: 'Grazie mille!' });
  assert.equal(res.status, 201);
  assert.equal(res.body.comment.body, 'Grazie mille!');

  const detail = await alice.get(`/api/expenses/${expenseId}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.expense.comments.length, 1);
});

test('la saldatura azzera i saldi', async () => {
  const res = await bob.post('/api/settlements', {
    groupId,
    fromUser: bobId,
    toUser: aliceId,
    amount: 50,
    settledOn: '2025-01-16',
  });
  assert.equal(res.status, 201);

  const detail = await alice.get('/api/space');
  for (const net of detail.body.balances.nets as { netCents: number }[]) {
    assert.equal(net.netCents, 0);
  }
  assert.equal((detail.body.balances.transfers as unknown[]).length, 0);
});

test('la saldatura segna la spesa come saldata', async () => {
  const detail = await alice.get(`/api/expenses/${expenseId}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.expense.settled, true);

  const list = await alice.get(`/api/expenses?groupId=${groupId}`);
  const item = (list.body.expenses as { id: number; settled: boolean }[]).find(
    (expense) => expense.id === expenseId,
  );
  assert.equal(item?.settled, true);

  const activity = await alice.get('/api/activity?limit=50');
  const event = (
    activity.body.activity as {
      type: string;
      payload: { expenseId?: number };
      settled?: boolean;
    }[]
  ).find((entry) => entry.type === 'expense_created' && entry.payload.expenseId === expenseId);
  assert.equal(event?.settled, true);
});

test('la divisione esatta valida la somma', async () => {
  const bad = await alice.post('/api/expenses', {
    groupId,
    description: 'Cinema',
    amount: 20,
    spentOn: '2025-01-17',
    paidBy: aliceId,
    splitType: 'exact',
    participants: [
      { userId: aliceId, value: 5 },
      { userId: bobId, value: 10 },
    ],
  });
  assert.equal(bad.status, 400);

  const ok = await alice.post('/api/expenses', {
    groupId,
    description: 'Cinema',
    amount: 20,
    spentOn: '2025-01-17',
    paidBy: aliceId,
    splitType: 'exact',
    participants: [
      { userId: aliceId, value: 5 },
      { userId: bobId, value: 15 },
    ],
  });
  assert.equal(ok.status, 201);

  const removed = await alice.del(`/api/expenses/${ok.body.expense.id}`);
  assert.equal(removed.status, 200);
});

test("l'overview riepiloga membri e spazio", async () => {
  const res = await alice.get('/api/overview');
  assert.equal(res.status, 200);
  assert.equal(res.body.members.length, 2);
  assert.equal(res.body.space.memberCount, 2);
  assert.ok(Array.isArray(res.body.overall));
});

test('lo spazio condiviso espone membri, saldi e statistiche', async () => {
  const res = await alice.get('/api/space');
  assert.equal(res.status, 200);
  assert.equal(res.body.space.currency, 'EUR');
  assert.equal(res.body.members.length, 2);
  assert.ok(Array.isArray(res.body.balances.nets));
  assert.ok(Array.isArray(res.body.stats.monthly));
});

test('la valuta dello spazio è modificabile solo senza movimenti', async () => {
  // A questo punto esistono già spese e saldature: il cambio valuta è bloccato.
  const blocked = await alice.patch('/api/space', { currency: 'USD' });
  assert.equal(blocked.status, 409);
});

test("l'esportazione CSV contiene le spese", async () => {
  const res = await alice.get('/api/export.csv');
  assert.equal(res.status, 200);
  assert.match(res.text, /Data;Descrizione/);
  assert.match(res.text, /Spesa settimanale/);
});

test('limit e offset non interi restituiscono 400 invece di 500', async () => {
  const badLimit = await alice.get('/api/expenses?limit=1.5');
  assert.equal(badLimit.status, 400);

  const badOffset = await alice.get('/api/expenses?offset=2.5');
  assert.equal(badOffset.status, 400);

  const ok = await alice.get('/api/expenses?limit=10&offset=0');
  assert.equal(ok.status, 200);
});

test('il rate-limit del login non è aggirabile con X-Forwarded-For', async () => {
  const client = new Client();
  let last: ApiResult = { status: 0, body: undefined, text: '' };
  for (let i = 0; i < 9; i += 1) {
    last = await client.post('/api/login', { username: 'ghost', password: 'password-sbagliata' });
  }
  assert.equal(last.status, 429);

  // Con `trust proxy` disattivato, l'header spoofato non cambia req.ip: resta bloccato.
  const spoofed = await fetch(baseUrl + '/api/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '9.9.9.9' },
    body: JSON.stringify({ username: 'ghost', password: 'password-sbagliata' }),
  });
  assert.equal(spoofed.status, 429);
});

test('la lista della spesa aggiunge, unisce i duplicati e si svuota', async () => {
  const added = await alice.post('/api/shopping', {
    groupId,
    name: 'Latte',
    quantity: '2 lt',
    category: 'fresh',
  });
  assert.equal(added.status, 201);
  assert.equal(added.body.item.name, 'Latte');
  assert.equal(added.body.item.quantity, '2 lt');
  assert.equal(added.body.item.category, 'fresh');
  assert.equal(added.body.item.checked, false);
  assert.equal(added.body.item.needed, true);
  assert.equal(added.body.reactivated, false);
  const itemId = added.body.item.id as number;

  // Bob aggiunge lo stesso prodotto con maiuscole e spazi diversi: nessun duplicato.
  const duplicate = await bob.post('/api/shopping', {
    groupId,
    name: '  latte ',
    category: 'fresh',
  });
  assert.equal(duplicate.status, 201);
  assert.equal(duplicate.body.item.id, itemId);

  const list = await bob.get(`/api/shopping?groupId=${groupId}`);
  assert.equal(list.status, 200);
  assert.equal(list.body.items.length, 1);

  const checked = await bob.patch(`/api/shopping/${itemId}`, { checked: true });
  assert.equal(checked.status, 200);
  assert.equal(checked.body.item.checked, true);
  assert.ok(checked.body.item.checkedAt);

  // Riaggiungere un prodotto già preso lo rimette in lista.
  const reactivated = await alice.post('/api/shopping', {
    groupId,
    name: 'Latte',
    category: 'fresh',
  });
  assert.equal(reactivated.status, 201);
  assert.equal(reactivated.body.item.id, itemId);
  assert.equal(reactivated.body.item.checked, false);
  assert.equal(reactivated.body.reactivated, true);

  await bob.patch(`/api/shopping/${itemId}`, { checked: true });
  const cleared = await alice.post('/api/shopping/clear-checked', { groupId });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.deleted, 1);
  assert.equal(cleared.body.items.length, 1);

  // I prodotti comprati non vengono eliminati: tornano nel catalogo.
  const afterClear = await alice.get(`/api/shopping?groupId=${groupId}`);
  assert.equal(afterClear.status, 200);
  const latte = (
    afterClear.body.items as { id: number; needed: boolean; checked: boolean }[]
  ).find((item) => item.id === itemId);
  assert.ok(latte);
  assert.equal(latte.needed, false);
  assert.equal(latte.checked, false);
});

test('la lista della spesa importa più prodotti e ignora groupId', async () => {
  const bulk = await alice.post('/api/shopping/bulk', {
    groupId,
    items: [
      { name: 'Pasta', quantity: '1 kg', category: 'pantry' },
      { name: 'Mele', category: 'produce' },
    ],
  });
  assert.equal(bulk.status, 201);
  assert.equal(bulk.body.added, 2);

  const list = await alice.get(`/api/shopping?groupId=${groupId}`);
  const bulkItems = list.body.items as { name: string; needed: boolean }[];
  const pasta = bulkItems.find((item) => item.name === 'Pasta');
  const mele = bulkItems.find((item) => item.name === 'Mele');
  assert.ok(pasta);
  assert.ok(mele);
  assert.equal(pasta.needed, true);
  assert.equal(mele.needed, true);

  // `groupId` è accettato per compatibilità ma ignorato: la lista è unica.
  const ignored = await alice.get('/api/shopping?groupId=999999');
  assert.equal(ignored.status, 200);

  const invalid = await alice.post('/api/shopping', {
    groupId,
    name: '   ',
    category: 'fresh',
  });
  assert.equal(invalid.status, 400);
});

test("la lista della spesa assegna i prodotti e registra l'attività", async () => {
  const added = await alice.post('/api/shopping', {
    groupId,
    name: 'Pane',
    category: 'fresh',
    assignedTo: bobId,
  });
  assert.equal(added.status, 201);
  assert.equal(added.body.item.assignedTo, bobId);
  const itemId = added.body.item.id as number;

  // Un non membro dello spazio non può essere assegnatario.
  const outsider = await alice.post('/api/shopping', {
    groupId,
    name: 'Burro',
    category: 'fresh',
    assignedTo: 999999,
  });
  assert.equal(outsider.status, 400);

  // Assegnazione rimossa passando null.
  const unassigned = await alice.patch(`/api/shopping/${itemId}`, { assignedTo: null });
  assert.equal(unassigned.status, 200);
  assert.equal(unassigned.body.item.assignedTo, null);

  // Il cambio di stato genera un solo evento, anche se ripetuto.
  const checked = await bob.patch(`/api/shopping/${itemId}`, { checked: true });
  assert.equal(checked.status, 200);
  const again = await bob.patch(`/api/shopping/${itemId}`, { checked: true });
  assert.equal(again.status, 200);

  const activity = await alice.get(`/api/activity?groupId=${groupId}`);
  assert.equal(activity.status, 200);
  const checkedEvents = (
    activity.body.activity as { type: string; payload: Record<string, unknown> }[]
  ).filter((entry) => entry.type === 'shopping_checked' && entry.payload.itemName === 'Pane');
  assert.equal(checkedEvents.length, 1);

  // Lo svuotamento restituisce i prodotti rimossi per l'annullamento.
  const cleared = await alice.post('/api/shopping/clear-checked', { groupId });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.deleted, 1);
  assert.equal(cleared.body.items.length, 1);
  assert.equal(cleared.body.items[0].name, 'Pane');
});

test('i suggerimenti derivano dalla cronologia dello spazio', async () => {
  // Aggiungiamo, spuntiamo e svuotiamo: la seconda aggiunta crea un nuovo
  // evento, quindi il prodotto risulta aggiunto due volte nella cronologia.
  const first = await alice.post('/api/shopping', {
    groupId,
    name: 'Caffè macinato',
    category: 'drinks',
  });
  assert.equal(first.status, 201);
  await alice.patch(`/api/shopping/${first.body.item.id}`, { checked: true });
  await alice.post('/api/shopping/clear-checked', { groupId });
  await alice.post('/api/shopping', { groupId, name: 'Caffè macinato', category: 'drinks' });

  const res = await alice.get(`/api/shopping/suggestions?groupId=${groupId}`);
  assert.equal(res.status, 200);
  const suggestions = res.body.suggestions as {
    name: string;
    category: string | null;
    count: number;
  }[];
  const coffee = suggestions.find((entry) => entry.name === 'Caffè macinato');
  assert.ok(coffee);
  assert.equal(coffee.category, 'drinks');
  assert.ok(coffee.count >= 2);

  const ignored = await alice.get('/api/shopping/suggestions?groupId=999999');
  assert.equal(ignored.status, 200);
});

test('la lista della spesa aggiorna e rimuove più prodotti in blocco', async () => {
  const a = await alice.post('/api/shopping', { groupId, name: 'Biscotti', category: 'pantry' });
  const b = await alice.post('/api/shopping', { groupId, name: 'Succo', category: 'drinks' });
  const ids = [a.body.item.id, b.body.item.id] as number[];

  const assigned = await alice.post('/api/shopping/bulk-update', {
    groupId,
    ids,
    assignedTo: bobId,
  });
  assert.equal(assigned.status, 200);

  let list = await alice.get(`/api/shopping?groupId=${groupId}`);
  const assignedItems = (list.body.items as { id: number; assignedTo: number | null }[]).filter(
    (item) => ids.includes(item.id),
  );
  assert.equal(assignedItems.length, 2);
  assert.ok(assignedItems.every((item) => item.assignedTo === bobId));

  const removed = await alice.post('/api/shopping/bulk-delete', { groupId, ids });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.deleted, 2);

  list = await alice.get(`/api/shopping?groupId=${groupId}`);
  assert.equal(
    (list.body.items as { id: number }[]).filter((item) => ids.includes(item.id)).length,
    0,
  );

  // Un id inesistente fa fallire l'aggiornamento in blocco.
  const invalid = await alice.post('/api/shopping/bulk-update', {
    groupId,
    ids: [999999],
    assignedTo: bobId,
  });
  assert.equal(invalid.status, 404);
});

test('il catalogo separa i prodotti da comprare e li conserva dopo la spesa', async () => {
  const created = await alice.post('/api/shopping', {
    groupId,
    name: 'Detersivo piatti',
    category: 'home',
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.item.needed, true);
  assert.equal(created.body.item.checked, false);
  const itemId = created.body.item.id as number;

  // Togliere un prodotto da "Da comprare" lo riporta nel catalogo.
  const toCatalog = await alice.patch(`/api/shopping/${itemId}`, { needed: false });
  assert.equal(toCatalog.status, 200);
  assert.equal(toCatalog.body.item.needed, false);
  assert.equal(toCatalog.body.item.checked, false);

  // Rimetterlo tra i "Da comprare" non lo duplica.
  const toNeeded = await alice.patch(`/api/shopping/${itemId}`, { needed: true });
  assert.equal(toNeeded.status, 200);
  assert.equal(toNeeded.body.item.needed, true);

  // Spuntarlo e concludere la spesa lo riporta nel catalogo senza eliminarlo.
  await alice.patch(`/api/shopping/${itemId}`, { checked: true });
  const cleared = await alice.post('/api/shopping/clear-checked', { groupId });
  assert.equal(cleared.status, 200);
  assert.ok(cleared.body.deleted >= 1);

  const list = await alice.get(`/api/shopping?groupId=${groupId}`);
  const item = (
    list.body.items as { id: number; needed: boolean; checked: boolean }[]
  ).find((entry) => entry.id === itemId);
  assert.ok(item);
  assert.equal(item.needed, false);
  assert.equal(item.checked, false);

  // Pulizia: rimuoviamo il prodotto di prova.
  const removed = await alice.del(`/api/shopping/${itemId}`);
  assert.equal(removed.status, 200);
});

test('le notifiche push espongono la chiave pubblica e gestiscono le iscrizioni', async () => {
  const anon = await new Client().get('/api/push/config');
  assert.equal(anon.status, 401);

  const config = await alice.get('/api/push/config');
  assert.equal(config.status, 200);
  assert.equal(config.body.enabled, true);
  assert.equal(typeof config.body.publicKey, 'string');
  assert.ok(config.body.publicKey.length > 20);
  assert.equal(config.body.subscriptionCount, 0);

  const endpoint = 'https://push.example.test/sub/abc';
  const subscribed = await alice.post('/api/push/subscribe', {
    endpoint,
    keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
  });
  assert.equal(subscribed.status, 201);

  // Lo stesso endpoint viene aggiornato, non duplicato.
  const again = await alice.post('/api/push/subscribe', {
    endpoint,
    keys: { p256dh: 'p256dh-key-2', auth: 'auth-key-2' },
  });
  assert.equal(again.status, 201);

  const after = await alice.get('/api/push/config');
  assert.equal(after.body.subscriptionCount, 1);

  // Un altro utente non può rimuovere l'iscrizione altrui.
  const foreign = await bob.post('/api/push/unsubscribe', { endpoint });
  assert.equal(foreign.status, 200);
  const stillThere = await alice.get('/api/push/config');
  assert.equal(stillThere.body.subscriptionCount, 1);

  const removed = await alice.post('/api/push/unsubscribe', { endpoint });
  assert.equal(removed.status, 200);
  const empty = await alice.get('/api/push/config');
  assert.equal(empty.body.subscriptionCount, 0);
});

test('le iscrizioni push rifiutano endpoint non HTTPS', async () => {
  const res = await alice.post('/api/push/subscribe', {
    endpoint: 'http://insecure.example.test/sub',
    keys: { p256dh: 'a', auth: 'b' },
  });
  assert.equal(res.status, 400);
});

test('un token API autentica le richieste e può essere revocato', async () => {
  const created = await alice.post('/api/tokens', { name: 'Scorciatoia iOS' });
  assert.equal(created.status, 201);
  const plaintext = created.body.token.token as string;
  assert.match(plaintext, /^qta_/);

  // La lista non deve mai restituire il valore in chiaro.
  const list = await alice.get('/api/tokens');
  assert.equal(list.status, 200);
  assert.equal(list.body.tokens.length, 1);
  assert.equal(list.body.tokens[0].name, 'Scorciatoia iOS');
  assert.equal('token' in list.body.tokens[0], false);

  const shortcut = new Client(plaintext);
  const me = await shortcut.get('/api/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.user.id, aliceId);

  const invalid = new Client('qta_non_valido');
  const denied = await invalid.get('/api/me');
  assert.equal(denied.status, 401);

  const revoked = await alice.del(`/api/tokens/${created.body.token.id}`);
  assert.equal(revoked.status, 200);
  const after = await shortcut.get('/api/me');
  assert.equal(after.status, 401);
});

test('la spesa rapida usa lo spazio condiviso e divide in parti uguali', async () => {
  const created = await alice.post('/api/tokens', { name: 'Scorciatoia rapida' });
  assert.equal(created.status, 201);
  const shortcut = new Client(created.body.token.token as string);

  const res = await shortcut.post('/api/quick-expense', {
    description: 'Caffè',
    amount: 2.5,
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.expense.description, 'Caffè');
  assert.equal(res.body.expense.amountCents, 250);
  assert.equal(res.body.expense.paidBy, aliceId);
  assert.equal(res.body.expense.splitType, 'equal');
  const shares = res.body.expense.shares as { userId: number; shareCents: number }[];
  assert.equal(shares.length, 2);
  assert.equal(
    shares.reduce((sum, share) => sum + share.shareCents, 0),
    250,
  );
  assert.deepEqual(
    new Set(shares.map((share) => share.userId)),
    new Set([aliceId, bobId]),
  );

  const missing = await shortcut.post('/api/quick-expense', { description: 'Senza importo' });
  assert.equal(missing.status, 400);

  await alice.del(`/api/tokens/${created.body.token.id}`);
});

test('il promemoria non segna il mese senza iscritti e non si duplica', async () => {
  const { runMonthlyReminder } = await import('./services/reminders.js');
  const now = new Date(2026, 0, 31, 18, 0);

  // La spesa rapida ha lasciato un debito aperto tra Alice e Bob, ma nessun
  // dispositivo è iscritto: non si deve dichiarare il mese come inviato.
  assert.equal(await runMonthlyReminder(now), false);
  const row = db
    .prepare("SELECT value FROM settings WHERE key = 'monthly_reminder_sent'")
    .get() as { value: string } | undefined;
  assert.equal(row, undefined);

  // Un secondo controllo non produce comunque invii.
  assert.equal(await runMonthlyReminder(now), false);
});

test('A4: le quote sono interi sicuri, distinte e sommano al totale', async () => {
  const inv = await alice.post('/api/invites');
  const dave = new Client();
  const accepted = await dave.post(`/api/invites/${inv.body.token}/accept`, {
    name: 'Dave',
    username: 'dave',
    password: 'password123',
  });
  assert.equal(accepted.status, 201);
  const daveId = accepted.body.user.id as number;

  const post = (amount: number, splitType: string, participants: unknown[]) =>
    alice.post('/api/expenses', {
      groupId,
      description: 'Quote',
      amount,
      spentOn: '2025-04-01',
      paidBy: aliceId,
      splitType,
      participants,
    });

  const cent = await post(0.01, 'percent', [
    { userId: aliceId, value: 50 },
    { userId: bobId, value: 50 },
  ]);
  assert.equal(cent.status, 201);
  const centShares = cent.body.expense.shares as { shareCents: number }[];
  assert.deepEqual(
    centShares.map((share) => share.shareCents).sort((a, b) => a - b),
    [0, 1],
  );
  assert.equal(
    centShares.reduce((sum, share) => sum + share.shareCents, 0),
    1,
  );

  const three = await post(0.03, 'percent', [
    { userId: aliceId, value: 33.34 },
    { userId: bobId, value: 33.33 },
    { userId: daveId, value: 33.33 },
  ]);
  assert.equal(three.status, 201);
  const threeShares = three.body.expense.shares as { shareCents: number }[];
  assert.deepEqual(
    threeShares.map((share) => share.shareCents).sort((a, b) => a - b),
    [1, 1, 1],
  );

  const half = await post(10.01, 'percent', [
    { userId: aliceId, value: 50 },
    { userId: bobId, value: 50 },
  ]);
  assert.equal(half.status, 201);
  const halfShares = half.body.expense.shares as { shareCents: number }[];
  assert.equal(
    halfShares.reduce((sum, share) => sum + share.shareCents, 0),
    1001,
  );

  const duplicate = await post(10, 'equal', [{ userId: aliceId }, { userId: aliceId }]);
  assert.equal(duplicate.status, 400);

  const badExact = await post(10, 'exact', [
    { userId: aliceId, value: 5 },
    { userId: bobId, value: 4 },
  ]);
  assert.equal(badExact.status, 400);

  const zeroWeight = await post(10, 'shares', [
    { userId: aliceId, value: 0 },
    { userId: bobId, value: 1 },
  ]);
  assert.equal(zeroWeight.status, 400);
});

test('C9: validazioni comuni restituiscono 400/413 e non 500', async () => {
  const fractional = await alice.get('/api/activity?limit=1.5');
  assert.equal(fractional.status, 400);
  const zero = await alice.get('/api/activity?limit=0');
  assert.equal(zero.status, 400);
  const expenseFractional = await alice.get('/api/expenses?limit=1.5');
  assert.equal(expenseFractional.status, 400);

  const boolGroup = await alice.post('/api/quick-expense', {
    description: 'Bool',
    amount: 1,
    groupId: true,
  });
  assert.equal(boolGroup.status, 400);

  const ambiguous = await alice.post('/api/quick-expense', {
    description: 'Ambigua',
    amount: '1.234,56',
  });
  assert.equal(ambiguous.status, 400);

  const comma = await alice.post('/api/quick-expense', { description: 'Virgola', amount: '12,50' });
  assert.equal(comma.status, 201);
  assert.equal(comma.body.expense.amountCents, 1250);

  const huge = await alice.post('/api/expenses', {
    groupId,
    description: 'x'.repeat(1_100_000),
    amount: 1,
    spentOn: '2025-05-01',
    paidBy: aliceId,
    splitType: 'equal',
    participants: [{ userId: aliceId }],
  });
  assert.equal(huge.status, 413);
});

test('C9: il CSV gestisce accenti, virgolette, separatori e ritorni a capo', async () => {
  const created = await alice.post('/api/expenses', {
    groupId,
    description: 'Caffè "speciale";\nriga due',
    amount: 3.5,
    spentOn: '2025-05-02',
    paidBy: aliceId,
    splitType: 'equal',
    participants: [{ userId: aliceId }, { userId: bobId }],
  });
  assert.equal(created.status, 201);

  const csv = await alice.get('/api/export.csv');
  assert.equal(csv.status, 200);
  assert.ok(csv.text.includes('Caffè'));
  assert.ok(csv.text.includes('"Caffè ""speciale"";'));
});

test('B3: operazioni in blocco oltre 100 articoli e annullamento', async () => {
  // Lo spazio è unico: svuotiamo la lista per misurare esattamente i 101 articoli.
  db.prepare('DELETE FROM shopping_items').run();

  const items = Array.from({ length: 101 }, (_, index) => ({
    name: `Articolo ${index}`,
    quantity: '',
    category: 'other',
    checked: true,
  }));
  const added = await alice.post('/api/shopping/bulk', { groupId, items });
  assert.equal(added.status, 201);
  assert.equal(added.body.added, 101);

  const cleared = await alice.post('/api/shopping/clear-checked', { groupId });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.deleted, 101);
  assert.equal(cleared.body.items.length, 101);

  const restore = await alice.post('/api/shopping/bulk', {
    groupId,
    silent: true,
    items: (cleared.body.items as { name: string; quantity: string; category: string }[]).map(
      (item) => ({
        name: item.name,
        quantity: item.quantity,
        category: item.category,
        needed: true,
        checked: false,
      }),
    ),
  });
  assert.equal(restore.status, 201);
});

test('B4: i nomi sono normalizzati e i conflitti di rinomina sono rifiutati', async () => {
  const first = await alice.post('/api/shopping', {
    groupId,
    name: 'CAFFÈ',
    category: 'drinks',
  });
  assert.equal(first.status, 201);
  const second = await alice.post('/api/shopping', {
    groupId,
    name: 'caffè',
    category: 'drinks',
  });
  assert.equal(second.status, 201);
  assert.equal(second.body.item.id, first.body.item.id);

  const latte = await alice.post('/api/shopping', {
    groupId,
    name: 'Latte',
    category: 'fresh',
  });
  const pane = await alice.post('/api/shopping', {
    groupId,
    name: 'Pane',
    category: 'pantry',
  });
  assert.equal(latte.status, 201);
  assert.equal(pane.status, 201);

  const conflict = await alice.patch(`/api/shopping/${pane.body.item.id}`, { name: 'latte' });
  assert.equal(conflict.status, 409);

  const list = await alice.get(`/api/shopping?groupId=${groupId}`);
  const names = (list.body.items as { name: string }[]).map((item) => item.name);
  assert.ok(names.includes('Latte'));
  assert.ok(names.includes('Pane'));
});

test('C8: una spesa eliminata è segnalata e i commenti non espongono il testo', async () => {
  const created = await alice.post('/api/expenses', {
    groupId,
    description: 'Da eliminare',
    amount: 4,
    spentOn: '2025-06-01',
    paidBy: aliceId,
    splitType: 'equal',
    participants: [{ userId: aliceId }, { userId: bobId }],
  });
  assert.equal(created.status, 201);
  const eid = created.body.expense.id as number;

  const comment = await alice.post(`/api/expenses/${eid}/comments`, { body: 'Testo riservato' });
  assert.equal(comment.status, 201);

  const removed = await alice.del(`/api/expenses/${eid}`);
  assert.equal(removed.status, 200);

  const activity = await alice.get(`/api/activity?groupId=${groupId}&limit=200`);
  assert.equal(activity.status, 200);
  const events = activity.body.activity as {
    type: string;
    payload: Record<string, unknown>;
    expenseDeleted?: boolean;
  }[];

  const commentEvent = events.find(
    (event) => event.type === 'comment_added' && event.payload.expenseId === eid,
  );
  assert.ok(commentEvent);
  assert.equal(typeof commentEvent.payload.commentId, 'number');
  assert.equal('body' in commentEvent.payload, false);
  assert.equal(JSON.stringify(commentEvent.payload).includes('Testo riservato'), false);

  const deletedEvent = events.find(
    (event) => event.type === 'expense_created' && event.payload.expenseId === eid,
  );
  assert.ok(deletedEvent);
  assert.equal(deletedEvent.expenseDeleted, true);
});

test('A6a: debiti incrociati si compensano e la saldatura azzera i netti', async () => {
  // Lo spazio è unico: azzeriamo i movimenti per misurare i saldi in modo esatto.
  resetFinancials();

  // Alice paga 18 per entrambi: Bob deve 9 ad Alice.
  await alice.post('/api/expenses', {
    groupId,
    description: 'Prima',
    amount: 18,
    spentOn: '2025-07-01',
    paidBy: aliceId,
    splitType: 'equal',
    participants: [{ userId: aliceId }, { userId: bobId }],
  });
  // Bob paga 8 per entrambi: Alice deve 4 a Bob.
  await alice.post('/api/expenses', {
    groupId,
    description: 'Seconda',
    amount: 8,
    spentOn: '2025-07-02',
    paidBy: bobId,
    splitType: 'equal',
    participants: [{ userId: aliceId }, { userId: bobId }],
  });

  const before = await alice.get('/api/space');
  const netsBefore = before.body.balances.nets as { userId: number; netCents: number }[];
  assert.equal(netsBefore.find((net) => net.userId === aliceId)?.netCents, 500);
  assert.equal(netsBefore.find((net) => net.userId === bobId)?.netCents, -500);
  assert.deepEqual(before.body.balances.transfers, [
    { fromUserId: bobId, toUserId: aliceId, amountCents: 500 },
  ]);

  const settled = await alice.post('/api/settlements', {
    groupId,
    fromUser: bobId,
    toUser: aliceId,
    amount: 5,
    settledOn: '2025-07-03',
  });
  assert.equal(settled.status, 201);

  const after = await alice.get('/api/space');
  assert.ok(
    (after.body.balances.nets as { netCents: number }[]).every((net) => net.netCents === 0),
  );
  assert.deepEqual(after.body.balances.transfers, []);
});

test('A6b: C paga A seguendo la compensazione suggerita', async () => {
  const inv = await alice.post('/api/invites');
  const eve = new Client();
  const accepted = await eve.post(`/api/invites/${inv.body.token}/accept`, {
    name: 'Eve',
    username: 'eve2',
    password: 'password123',
  });
  assert.equal(accepted.status, 201);
  const eveId = accepted.body.user.id as number;

  // A6a ha lasciato i saldi a zero: qui partiamo puliti.
  // Bob deve 10 ad Alice.
  await alice.post('/api/expenses', {
    groupId,
    description: 'AB',
    amount: 20,
    spentOn: '2025-08-01',
    paidBy: aliceId,
    splitType: 'equal',
    participants: [{ userId: aliceId }, { userId: bobId }],
  });
  // Eve deve 10 a Bob.
  await alice.post('/api/expenses', {
    groupId,
    description: 'BE',
    amount: 20,
    spentOn: '2025-08-02',
    paidBy: bobId,
    splitType: 'equal',
    participants: [{ userId: bobId }, { userId: eveId }],
  });

  const before = await alice.get('/api/space');
  const nets = before.body.balances.nets as { userId: number; netCents: number }[];
  assert.equal(nets.find((net) => net.userId === aliceId)?.netCents, 1000);
  assert.equal(nets.find((net) => net.userId === bobId)?.netCents, 0);
  assert.equal(nets.find((net) => net.userId === eveId)?.netCents, -1000);
  // Il suggerimento compensa: Eve paga direttamente Alice.
  assert.deepEqual(before.body.balances.transfers, [
    { fromUserId: eveId, toUserId: aliceId, amountCents: 1000 },
  ]);

  const settled = await alice.post('/api/settlements', {
    groupId,
    fromUser: eveId,
    toUser: aliceId,
    amount: 10,
    settledOn: '2025-08-03',
  });
  assert.equal(settled.status, 201);
  const after = await alice.get('/api/space');
  assert.ok(
    (after.body.balances.nets as { netCents: number }[]).every((net) => net.netCents === 0),
  );
  assert.deepEqual(after.body.balances.transfers, []);
});

// A3 — modificare solo descrizione o note non deve ricalcolare le quote: i
// centesimi di resto restano assegnati alla stessa persona, anche quando un
// client esterno rimanda le percentuali arrotondate in un ordine diverso.
test('A3: descrizione o note non spostano ordine e resti', async () => {
  const created = await alice.post('/api/expenses', {
    groupId,
    description: 'Resti percentuale',
    amount: 10.01,
    spentOn: '2025-10-01',
    paidBy: aliceId,
    splitType: 'percent',
    participants: [
      { userId: aliceId, value: 50 },
      { userId: bobId, value: 50 },
    ],
  });
  assert.equal(created.status, 201);
  const id = created.body.expense.id as number;
  const before = new Map(
    (created.body.expense.shares as { userId: number; shareCents: number }[]).map((share) => [
      share.userId,
      share.shareCents,
    ]),
  );
  assert.equal(before.get(aliceId), 501);
  assert.equal(before.get(bobId), 500);

  // Solo la descrizione cambia; le percentuali arrivano invertite.
  const patched = await alice.patch(`/api/expenses/${id}`, {
    groupId,
    description: 'Resti percentuale (nota)',
    amount: 10.01,
    spentOn: '2025-10-01',
    paidBy: aliceId,
    splitType: 'percent',
    notes: 'solo una nota',
    participants: [
      { userId: bobId, value: 50 },
      { userId: aliceId, value: 50 },
    ],
  });
  assert.equal(patched.status, 200);
  const after = new Map(
    (patched.body.expense.shares as { userId: number; shareCents: number }[]).map((share) => [
      share.userId,
      share.shareCents,
    ]),
  );
  assert.equal(after.get(aliceId), 501);
  assert.equal(after.get(bobId), 500);

  // Cambiare davvero il totale ricalcola le quote.
  const resized = await alice.patch(`/api/expenses/${id}`, {
    groupId,
    description: 'Resti percentuale (nota)',
    amount: 20,
    spentOn: '2025-10-01',
    paidBy: aliceId,
    splitType: 'percent',
    participants: [
      { userId: aliceId, value: 50 },
      { userId: bobId, value: 50 },
    ],
  });
  assert.equal(resized.status, 200);
  const resizedShares = resized.body.expense.shares as { userId: number; shareCents: number }[];
  assert.deepEqual(
    resizedShares.map((share) => share.shareCents),
    [1000, 1000],
  );
});

// A5 — concorrenza ottimistica: il secondo editor non deve riportare il totale
// al vecchio stato.
test('A5: una modifica concorrente non sovrascrive il totale aggiornato', async () => {
  const created = await alice.post('/api/expenses', {
    groupId,
    description: 'Concorrenza',
    amount: 10,
    spentOn: '2025-10-02',
    paidBy: aliceId,
    splitType: 'equal',
    participants: [{ userId: aliceId }, { userId: bobId }],
  });
  assert.equal(created.status, 201);
  const id = created.body.expense.id as number;
  const staleUpdatedAt = created.body.expense.updatedAt as string;

  await new Promise((resolve) => setTimeout(resolve, 5));
  const first = await alice.patch(`/api/expenses/${id}`, {
    groupId,
    description: 'Concorrenza',
    amount: 20,
    spentOn: '2025-10-02',
    paidBy: aliceId,
    splitType: 'equal',
    participants: [{ userId: aliceId }, { userId: bobId }],
    expectedUpdatedAt: staleUpdatedAt,
  });
  assert.equal(first.status, 200);

  const second = await alice.patch(`/api/expenses/${id}`, {
    groupId,
    description: 'Concorrenza',
    amount: 10,
    spentOn: '2025-10-02',
    paidBy: aliceId,
    splitType: 'equal',
    notes: 'bozza del secondo editor',
    participants: [{ userId: aliceId }, { userId: bobId }],
    expectedUpdatedAt: staleUpdatedAt,
  });
  assert.equal(second.status, 409);

  const current = await alice.get(`/api/expenses/${id}`);
  assert.equal(current.body.expense.amountCents, 2000);
});

// A5 — chiavi di idempotenza: un ritentativo con la stessa chiave produce una
// sola scrittura, un solo evento e un solo invio logico.
test('A5: la chiave di idempotenza evita spese duplicate', async () => {
  const body = {
    groupId,
    description: 'Idempotente spesa',
    amount: 12,
    spentOn: '2025-10-03',
    paidBy: aliceId,
    splitType: 'equal',
    participants: [{ userId: aliceId }, { userId: bobId }],
  };
  const first = await alice.postIdem('/api/expenses', body, 'expense-key-1');
  const second = await alice.postIdem('/api/expenses', body, 'expense-key-1');
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.equal(first.body.expense.id, second.body.expense.id);

  const count = db
    .prepare("SELECT COUNT(*) AS n FROM expenses WHERE description = 'Idempotente spesa'")
    .get() as { n: number };
  assert.equal(count.n, 1);
  const events = db
    .prepare(
      "SELECT COUNT(*) AS n FROM activity WHERE type = 'expense_created' AND payload LIKE '%Idempotente spesa%'",
    )
    .get() as { n: number };
  assert.equal(events.n, 1);

  // Due operazioni distinte con gli stessi campi restano possibili.
  const third = await alice.postIdem('/api/expenses', body, 'expense-key-2');
  assert.equal(third.status, 201);
  assert.notEqual(third.body.expense.id, first.body.expense.id);
});

test('A5: la chiave di idempotenza vale anche per spesa rapida e rimborsi', async () => {
  const quickBody = { description: 'Idempotente rapida', amount: '3,50' };
  const quick1 = await alice.postIdem('/api/quick-expense', quickBody, 'quick-key-1');
  const quick2 = await alice.postIdem('/api/quick-expense', quickBody, 'quick-key-1');
  assert.equal(quick1.status, 201);
  assert.equal(quick2.status, 201);
  assert.equal(quick1.body.expense.id, quick2.body.expense.id);

  const settlementBody = {
    groupId,
    fromUser: bobId,
    toUser: aliceId,
    amount: 1,
    settledOn: '2025-10-04',
  };
  const s1 = await alice.postIdem('/api/settlements', settlementBody, 'settlement-key-1');
  const s2 = await alice.postIdem('/api/settlements', settlementBody, 'settlement-key-1');
  assert.equal(s1.status, 201);
  assert.equal(s2.status, 201);
  assert.equal(s1.body.settlement.id, s2.body.settlement.id);
  const settlements = db
    .prepare('SELECT COUNT(*) AS n FROM settlements WHERE amount_cents = 100 AND settled_on = ?')
    .get('2025-10-04') as { n: number };
  assert.equal(settlements.n, 1);
});

// C7 — paginazione stabile: 101 spese e 201 eventi, senza duplicati tra pagine.
test('C7: la paginazione copre 101 spese e 201 eventi senza duplicati', async () => {
  // Lo spazio è unico: filtriamo le spese per descrizione e azzeriamo l'attività
  // per misurare esattamente 101 spese e 201 eventi.
  db.prepare('DELETE FROM activity').run();

  const now = '2026-01-01T00:00:00Z';
  const insertExpense = db.prepare(
    `INSERT INTO expenses
       (group_id, description, amount_cents, currency, category, paid_by, spent_on, split_type, created_by, created_at, updated_at)
     VALUES (?, ?, 100, 'EUR', 'general', ?, '2026-01-01', 'equal', ?, ?, ?)`,
  );
  const insertShare = db.prepare(
    'INSERT INTO expense_shares (expense_id, user_id, share_cents, weight) VALUES (?, ?, 100, 1)',
  );
  const insertActivity = db.prepare(
    `INSERT INTO activity (group_id, user_id, type, payload, created_at)
     VALUES (?, ?, 'expense_created', ?, ?)`,
  );

  db.transaction(() => {
    for (let i = 0; i < 101; i += 1) {
      const info = insertExpense.run(groupId, `Pagina ${i}`, aliceId, aliceId, now, now);
      insertShare.run(Number(info.lastInsertRowid), aliceId);
    }
    for (let i = 0; i < 201; i += 1) {
      insertActivity.run(groupId, aliceId, JSON.stringify({ description: `Evento ${i}` }), now);
    }
  })();

  // Spese: pagina da 8, 101 totali, ultima pagina da 5.
  const first = await alice.get('/api/expenses?q=Pagina&limit=8&offset=0');
  assert.equal(first.status, 200);
  assert.equal(first.body.total, 101);
  assert.equal(first.body.expenses.length, 8);

  const last = await alice.get('/api/expenses?q=Pagina&limit=8&offset=96');
  assert.equal(last.status, 200);
  assert.equal(last.body.expenses.length, 5);

  const seenExpenses = new Set<number>();
  for (let offset = 0; offset < 101; offset += 8) {
    const page = await alice.get(`/api/expenses?q=Pagina&limit=8&offset=${offset}`);
    assert.equal(page.status, 200);
    for (const expense of page.body.expenses) {
      assert.ok(!seenExpenses.has(expense.id), `spesa duplicata ${expense.id}`);
      seenExpenses.add(expense.id);
    }
  }
  assert.equal(seenExpenses.size, 101);

  // Attività: pagina da 100, 201 eventi, ultima pagina da 1.
  const actFirst = await alice.get('/api/activity?limit=100&offset=0');
  assert.equal(actFirst.status, 200);
  assert.equal(actFirst.body.activity.length, 100);

  const actLast = await alice.get('/api/activity?limit=100&offset=200');
  assert.equal(actLast.status, 200);
  assert.equal(actLast.body.activity.length, 1);

  const seenActivity = new Set<number>();
  for (let offset = 0; offset < 201; offset += 100) {
    const page = await alice.get(`/api/activity?limit=100&offset=${offset}`);
    assert.equal(page.status, 200);
    for (const item of page.body.activity) {
      assert.ok(!seenActivity.has(item.id), `evento duplicato ${item.id}`);
      seenActivity.add(item.id);
    }
  }
  assert.equal(seenActivity.size, 201);
});
