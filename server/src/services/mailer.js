const nodemailer = require('nodemailer');
const config = require('../config');

let transporter = null;
if (config.smtp.host) {
  transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });
}

/** Sends an e-mail. Without SMTP settings the message is printed to the console instead. */
async function sendMail(to, subject, text) {
  if (!transporter) {
    if (config.env !== 'test') console.log(`\n[mail:dev] To: ${to}\n[mail:dev] Subject: ${subject}\n[mail:dev] ${text.replace(/\n/g, '\n[mail:dev] ')}\n`);
    return { dev: true };
  }
  try {
    return await transporter.sendMail({ from: config.smtp.from, to, subject, text });
  } catch (e) {
    console.error('E-mail could not be sent:', e.message);
    return { error: e.message };
  }
}

module.exports = { sendMail, smtpEnabled: () => Boolean(transporter) };
