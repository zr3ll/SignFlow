// Runs the tests against a separate database (signflow_test) so demo data is not touched.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

process.env.NODE_ENV = 'test';
if (!process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.DATABASE_URL.replace(/\/signflow(\?|$)/, '/signflow_test$1');
} else {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}
process.env.STORAGE_DIR = path.join(__dirname, '..', 'storage-test');
