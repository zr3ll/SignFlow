const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const audit = require('../services/audit');
const { issueOtp, verifyOtp } = require('../services/otp');
const { sendMail } = require('../services/mailer');
const { requireAuth, signToken, loadUser, publicUser } = require('../middleware/auth');
const { HttpError, asyncHandler } = require('../utils/errors');
const { clientIp } = require('../utils/helpers');

const router = express.Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: config.env === 'test' ? 1000 : 50, standardHeaders: true, legacyHeaders: false });

const challengeFor = (user) => jwt.sign({ sub: user.id, purpose: 'login-otp' }, config.jwtSecret, { expiresIn: '10m' });
function readChallenge(token) {
  try {
    const p = jwt.verify(token, config.jwtSecret);
    if (p.purpose !== 'login-otp') throw new Error();
    return p.sub;
  } catch {
    throw new HttpError(401, 'Your login session expired. Please log in again.');
  }
}

// Step 1: e-mail + password -> a one-time code is sent
router.post('/login', limiter, asyncHandler(async (req, res) => {
  const { email, password } = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
  const user = await db('users').whereRaw('LOWER(email) = ?', [email.toLowerCase()]).first();
  if (!user || user.status !== 'ACTIVE') throw new HttpError(401, 'Wrong e-mail or password');
  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    throw new HttpError(423, 'Too many failed attempts. The account is locked for 15 minutes.');
  }
  if (!(await bcrypt.compare(password, user.password_hash))) {
    const failed = user.failed_logins + 1;
    const lock = failed >= config.login.maxFailed ? new Date(Date.now() + config.login.lockMinutes * 60000) : null;
    await db('users').where({ id: user.id }).update({ failed_logins: lock ? 0 : failed, locked_until: lock });
    await audit.record({ userId: user.id, action: 'LOGIN_FAILED', ip: clientIp(req) });
    throw new HttpError(401, lock ? 'Too many failed attempts. The account is locked for 15 minutes.' : 'Wrong e-mail or password');
  }
  await db('users').where({ id: user.id }).update({ failed_logins: 0, locked_until: null });
  const { devOtp } = await issueOtp(user, 'LOGIN');
  res.json({ challenge: challengeFor(user), email: user.email, devOtp });
}));

// Step 2: one-time code -> session token
router.post('/verify-otp', limiter, asyncHandler(async (req, res) => {
  const { challenge, code } = z.object({ challenge: z.string(), code: z.string() }).parse(req.body);
  const userId = readChallenge(challenge);
  await verifyOtp(userId, 'LOGIN', code);
  const user = await loadUser(userId);
  await audit.record({ userId, action: 'LOGIN', ip: clientIp(req) });
  res.json({ token: signToken(user), user: publicUser(user) });
}));

router.post('/resend-otp', limiter, asyncHandler(async (req, res) => {
  const userId = readChallenge(req.body.challenge);
  const user = await db('users').where({ id: userId }).first();
  const { devOtp } = await issueOtp(user, 'LOGIN');
  res.json({ ok: true, devOtp });
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const profile = await db('student_profiles as p').leftJoin('users as a', 'a.id', 'p.advisor_id').where('p.user_id', req.user.id)
    .first('p.*', 'a.full_name as advisor_name');
  const dept = req.user.department_id ? await db('departments').where({ id: req.user.department_id }).first() : null;
  const hasSignature = !!(await db('signatures').where({ user_id: req.user.id, is_active: true }).first());
  res.json({ user: { ...publicUser(req.user), profile, department: dept, hasSignature } });
}));

router.post('/change-password', requireAuth, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = z.object({ currentPassword: z.string(), newPassword: z.string().min(8) }).parse(req.body);
  if (!(await bcrypt.compare(currentPassword, req.user.password_hash))) throw new HttpError(400, 'Current password is wrong');
  await db('users').where({ id: req.user.id }).update({ password_hash: await bcrypt.hash(newPassword, 10) });
  await audit.record({ userId: req.user.id, action: 'PASSWORD_CHANGED', ip: clientIp(req) });
  res.json({ ok: true });
}));

// Password reset by e-mail link (the link is valid for 30 minutes and only until the password changes)
router.post('/forgot-password', limiter, asyncHandler(async (req, res) => {
  const { email } = z.object({ email: z.string().email() }).parse(req.body);
  const user = await db('users').whereRaw('LOWER(email) = ?', [email.toLowerCase()]).first();
  let devLink;
  if (user) {
    const token = jwt.sign({ sub: user.id, purpose: 'reset', h: user.password_hash.slice(-10) }, config.jwtSecret, { expiresIn: '30m' });
    const link = `${config.appUrl}/reset-password?token=${token}`;
    await sendMail(user.email, 'SignFlow password reset', `Open this link within 30 minutes to choose a new password:\n${link}`);
    if (!config.isProd) devLink = link;
  }
  res.json({ ok: true, devLink }); // same answer whether or not the e-mail exists
}));

router.post('/reset-password', limiter, asyncHandler(async (req, res) => {
  const { token, password } = z.object({ token: z.string(), password: z.string().min(8) }).parse(req.body);
  let p;
  try {
    p = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new HttpError(400, 'The reset link is invalid or has expired');
  }
  const user = await db('users').where({ id: p.sub }).first();
  if (p.purpose !== 'reset' || !user || user.password_hash.slice(-10) !== p.h) throw new HttpError(400, 'The reset link is invalid or has already been used');
  await db('users').where({ id: user.id }).update({ password_hash: await bcrypt.hash(password, 10), failed_logins: 0, locked_until: null });
  await audit.record({ userId: user.id, action: 'PASSWORD_RESET', ip: clientIp(req) });
  res.json({ ok: true });
}));

module.exports = router;
