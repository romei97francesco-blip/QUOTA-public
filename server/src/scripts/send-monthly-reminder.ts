import { db } from '../db.js';
import { buildReminderMessages } from '../lib/reminders.js';
import { openTransfers } from '../services/balances.js';
import { countSubscriptions, notifyUsersAndWait } from '../services/push.js';

// Comando di prova: invia subito lo stesso promemoria che partirebbe a fine
// mese, senza segnare il mese come già inviato.
// Uso: DATA_DIR=/var/lib/quota node_modules/.bin/tsx src/scripts/send-monthly-reminder.ts [--dry-run]

const dryRun = process.argv.includes('--dry-run');

const byCurrency = openTransfers();
const users = db.prepare('SELECT id, name FROM users').all() as { id: number; name: string }[];
const messages = buildReminderMessages(byCurrency, users);

if (messages.size === 0) {
  console.log('Nessun debito aperto: il promemoria automatico non invierebbe nulla.');
  db.close();
  process.exit(0);
}

for (const [userId, payload] of messages) {
  const name = users.find((user) => user.id === userId)?.name ?? `utente ${userId}`;
  const subscriptions = countSubscriptions(userId);
  console.log(`\n→ ${name} (${subscriptions} dispositivi iscritti)`);
  console.log(`  Titolo: ${payload.title}`);
  console.log(`  Testo:  ${payload.body}`);
  if (!dryRun) {
    await notifyUsersAndWait([userId], payload);
  }
}

console.log(dryRun ? '\nDry-run: nessuna notifica inviata.' : '\nNotifiche inviate.');
db.close();
