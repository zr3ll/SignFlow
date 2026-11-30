// One-time setup: creates server/.env, creates the database, builds the tables and loads demo data.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const serverDir = path.join(__dirname, '..', 'server');
const envFile = path.join(serverDir, '.env');
const exampleFile = path.join(serverDir, '.env.example');

function log(msg) { console.log(`\n> ${msg}`); }

(async () => {
  if (!fs.existsSync(envFile)) {
    fs.copyFileSync(exampleFile, envFile);
    log('Created server/.env from .env.example.');
    console.log('  If your PostgreSQL password is not "postgres", open server/.env, change DATABASE_URL, then run "npm run setup" again.');
  }
  require(path.join(serverDir, 'node_modules', 'dotenv')).config({ path: envFile });
  const { Client } = require(path.join(serverDir, 'node_modules', 'pg'));
  const url = new URL(process.env.DATABASE_URL);
  const dbName = url.pathname.replace('/', '');
  const adminUrl = new URL(url.toString());
  adminUrl.pathname = '/postgres';
  adminUrl.search = '';

  log(`Connecting to PostgreSQL at ${url.hostname}:${url.port || 5432} ...`);
  const client = new Client({ connectionString: adminUrl.toString() });
  try {
    await client.connect();
  } catch (e) {
    console.error(`\n  Could not connect to PostgreSQL: ${e.message}`);
    console.error('  - Is PostgreSQL installed and running?');
    console.error('  - Is the password in server/.env (DATABASE_URL) correct?\n');
    process.exit(1);
  }
  const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
  if (!exists.rowCount) {
    await client.query(`CREATE DATABASE "${dbName}"`);
    log(`Created database "${dbName}".`);
  } else {
    log(`Database "${dbName}" already exists.`);
  }
  await client.end();

  log('Downloading the Chrome engine used to create PDFs ...');
  try {
    execSync('npx puppeteer browsers install chrome', { cwd: serverDir, stdio: 'inherit' });
  } catch {
    console.log('  (Could not download it; SignFlow will use Chrome or Edge installed on this computer instead.)');
  }

  log('Creating tables and loading demo data ...');
  execSync('npx knex migrate:latest && npx knex seed:run', { cwd: serverDir, stdio: 'inherit' });
  log('Setup complete! Start SignFlow with:  npm run dev');
  console.log('  Then open http://localhost:5173  (demo password for every account: Password123!)\n');
})();
