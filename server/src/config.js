const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const ROOT = path.join(__dirname, '..');

const config = {
  port: Number(process.env.PORT || 4000),
  env: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  appUrl: (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, ''),
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'SignFlow <no-reply@asu.edu.jo>',
  },
  puppeteerPath: process.env.PUPPETEER_EXECUTABLE_PATH || '',
  certPassword: process.env.CERT_PASSWORD || 'signflow-cert',
  storageDir: process.env.STORAGE_DIR || path.join(ROOT, 'storage'),
  otp: { length: 6, ttlMinutes: 5, maxAttempts: 3 },
  login: { maxFailed: 5, lockMinutes: 15 },
  university: {
    name: 'Applied Science Private University',
    nameAr: 'جامعة العلوم التطبيقية الخاصة',
    faculty: 'Faculty of Information Technology',
    facultyAr: 'كلية تكنولوجيا المعلومات',
  },
};

module.exports = config;
