const bcrypt = require('bcryptjs');
const db = require('../db');
const config = require('../config');
const { randomCode } = require('../utils/helpers');
const { sendMail, smtpEnabled } = require('./mailer');
const { HttpError } = require('../utils/errors');

const PURPOSE_TEXT = {
  LOGIN: 'log in to SignFlow',
  SIGN: 'approve and sign a request',
  SIGNATURE_UPDATE: 'update your signature',
};

/** Creates a one-time code, e-mails it, and in development also returns it so the demo works without e-mail. */
async function issueOtp(user, purpose) {
  const code = randomCode(config.otp.length);
  await db('otp_codes').where({ user_id: user.id, purpose }).whereNull('used_at').update({ used_at: db.fn.now() });
  await db('otp_codes').insert({
    user_id: user.id,
    purpose,
    code_hash: await bcrypt.hash(code, 8),
    expires_at: new Date(Date.now() + config.otp.ttlMinutes * 60 * 1000),
  });
  await sendMail(
    user.email,
    `SignFlow verification code: ${code}`,
    `Your code to ${PURPOSE_TEXT[purpose]} is ${code}.\nIt expires in ${config.otp.ttlMinutes} minutes. If you did not request it, ignore this e-mail.`,
  );
  return { devOtp: !config.isProd && !smtpEnabled() ? code : undefined };
}

/** Checks a code; throws if it is wrong, expired or used too many times. */
async function verifyOtp(userId, purpose, code) {
  const otp = await db('otp_codes').where({ user_id: userId, purpose }).whereNull('used_at').orderBy('id', 'desc').first();
  if (!otp || new Date(otp.expires_at) < new Date()) throw new HttpError(400, 'The code has expired. Please request a new one.');
  if (otp.attempts >= config.otp.maxAttempts) throw new HttpError(400, 'Too many wrong codes. Please request a new one.');
  const ok = await bcrypt.compare(String(code || ''), otp.code_hash);
  if (!ok) {
    const attempts = otp.attempts + 1;
    await db('otp_codes').where({ id: otp.id }).update({ attempts, used_at: attempts >= config.otp.maxAttempts ? db.fn.now() : null });
    throw new HttpError(400, 'Wrong verification code');
  }
  await db('otp_codes').where({ id: otp.id }).update({ used_at: db.fn.now() });
  return true;
}

module.exports = { issueOtp, verifyOtp };
