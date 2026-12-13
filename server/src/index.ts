import { createApp } from './app.js';
import { config } from './config.js';
import { db } from './db.js';
import { startMonthlyReminder } from './services/reminders.js';

const app = createApp();

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`Quota in ascolto su http://0.0.0.0:${config.port}`);
});

const stopMonthlyReminder = startMonthlyReminder();

function shutdown() {
  stopMonthlyReminder();
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
