// Creates the separate test database (signflow_test) if it does not exist yet.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { Client } = require('pg');

module.exports = async () => {
  const url = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL.replace(/\/signflow(\?|$)/, '/signflow_test$1'));
  const name = url.pathname.slice(1);
  url.pathname = '/postgres';
  url.search = '';
  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
  if (!exists.rowCount) await client.query(`CREATE DATABASE "${name}"`);
  await client.end();
};
