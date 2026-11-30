const app = require('./app');
const config = require('./config');
const db = require('./db');
const { ensureCertificate } = require('./services/cert');
const { sendOverdueReminders } = require('./services/reminders');

async function main() {
  try {
    await db.raw('SELECT 1');
  } catch (e) {
    console.error('\n  Cannot connect to PostgreSQL. Check DATABASE_URL in server/.env and that PostgreSQL is running.');
    console.error(`  (${e.message})\n`);
    process.exit(1);
  }
  ensureCertificate();
  app.listen(config.port, () => {
    console.log(`\n  SignFlow API running on http://localhost:${config.port}`);
    console.log(`  Web app: ${config.appUrl}\n`);
  });
  // Check for overdue requests every 15 minutes.
  setInterval(() => sendOverdueReminders().catch((e) => console.error('Reminder job failed:', e.message)), 15 * 60 * 1000);
}

main();
